import logging
import uuid
from typing import Literal
from uuid import UUID

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile
from postgrest.exceptions import APIError

from app.auth import CurrentUser, current_user
from app.catalog import MATERIALS, STYLES, SURFACES
from app.db import audit, service
from app.responses import ok
from app.routes.projects import _project_or_404
from app.schemas import Brief, CutoutBody, FinishesBody, MoodboardBody
from app.vision import (
    InvalidImage,
    InvalidPrompt,
    NothingToCut,
    Vision,
    VisionBusy,
    VisionUnavailable,
    get_vision,
)

log = logging.getLogger(__name__)

catalog_router = APIRouter(prefix="/v1/catalog")
router = APIRouter(prefix="/v1/projects/{project_id}")


def _writable_project(user: CurrentUser, project_id: UUID) -> dict:
    # Every service-role write path goes through here: nothing is written for a suspended studio.
    project = _project_or_404(user, project_id)
    if project["studio"]["status"] != "active":
        raise HTTPException(403, "This studio is not active")
    return project


@catalog_router.get("")
def get_catalog(_: CurrentUser = Depends(current_user)):
    return ok({"styles": STYLES, "materials": MATERIALS, "surfaces": list(SURFACES)})


@router.get("/brief")
def get_brief(project_id: UUID, user: CurrentUser = Depends(current_user)):
    _project_or_404(user, project_id)
    rows = user.db.table("project_briefs").select("brief, updated_at").eq("project_id", str(project_id)).execute().data
    return ok(rows[0] if rows else {"brief": Brief().model_dump(), "updated_at": None})


@router.put("/brief")
def put_brief(project_id: UUID, body: Brief, user: CurrentUser = Depends(current_user)):
    project = _writable_project(user, project_id)
    row = (
        service()
        .table("project_briefs")
        .upsert({"project_id": project["id"], "brief": body.model_dump(), "updated_by": user.id, "updated_at": "now()"})
        .execute()
        .data[0]
    )
    audit("brief.saved", user.id, studio_id=project["studio_id"], project_id=project["id"])
    return ok({"brief": row["brief"], "updated_at": row["updated_at"]})


# ---- finishes ----------------------------------------------------------------------------------------------------


@router.get("/finishes")
def get_finishes(project_id: UUID, user: CurrentUser = Depends(current_user)):
    _project_or_404(user, project_id)
    rows = user.db.table("finish_selections").select("room_id, surface, material_id").eq("project_id", str(project_id)).execute().data
    return ok(rows)


@router.put("/finishes")
def put_finishes(project_id: UUID, body: FinishesBody, user: CurrentUser = Depends(current_user)):
    project = _writable_project(user, project_id)
    plan = user.db.table("plan_versions").select("geometry").eq("project_id", project["id"]).order("version_no", desc=True).limit(1).execute().data
    rooms = {room["id"] for room in plan[0]["geometry"]["rooms"]} if plan else set()
    if any(item.room_id not in rooms for item in body.selections):
        raise HTTPException(422, "Invalid input (selections): a room is not part of the saved plan")
    # ponytail: delete-then-insert is not atomic; a crash in between leaves the project without finishes, and the client can save again.
    service().table("finish_selections").delete().eq("project_id", project["id"]).execute()
    if body.selections:
        rows = [{**item.model_dump(), "project_id": project["id"], "updated_by": user.id} for item in body.selections]
        service().table("finish_selections").insert(rows).execute()
    audit("finishes.saved", user.id, studio_id=project["studio_id"], project_id=project["id"], count=len(body.selections))
    return get_finishes(project_id, user)


# ---- inspiration assets ------------------------------------------------------------------------------------------

BUCKET = "project-assets"
MAX_ASSET_BYTES = 5 * 1024 * 1024
MAX_ASSETS_PER_PROJECT = 30
SIGNED_URL_SECONDS = 600
CUTOUT_DAILY_CAP = 100  # cutout runs per user per day, across all projects (enforced by reserve_cutout)
ASSET_COLUMNS = "id, kind, mime, size_bytes, caption, created_at, source_asset_id, detections"


def _sniff(data: bytes) -> tuple[str, str] | None:
    """Mime type and extension from the file's own bytes; the client's declared type is never trusted."""
    if data.startswith(b"\x89PNG\r\n\x1a\n"):
        return "image/png", "png"
    if data.startswith(b"\xff\xd8\xff"):
        return "image/jpeg", "jpg"
    if data[:4] == b"RIFF" and data[8:12] == b"WEBP":
        return "image/webp", "webp"
    return None


def _signed_urls(paths: list[str]) -> dict[str, str]:
    if not paths:
        return {}
    results = service().storage.from_(BUCKET).create_signed_urls(paths, SIGNED_URL_SECONDS)
    return {item["path"]: item["signedURL"] for item in results if item.get("signedURL")}


def _drain_storage_deletions() -> None:
    """Removes files whose asset rows are gone (deleted asset, or cascade from a project or user)."""
    queued = [row["path"] for row in service().table("storage_deletions").select("path").limit(100).execute().data]
    if queued:
        service().storage.from_(BUCKET).remove(queued)
        service().table("storage_deletions").delete().in_("path", queued).execute()


@router.get("/assets")
def list_assets(project_id: UUID, user: CurrentUser = Depends(current_user)):
    _project_or_404(user, project_id)
    rows = user.db.table("inspiration_assets").select(f"{ASSET_COLUMNS}, storage_path").eq("project_id", str(project_id)).order("created_at").execute().data
    urls = _signed_urls([row["storage_path"] for row in rows])
    return ok([{**{k: v for k, v in row.items() if k != "storage_path"}, "url": urls.get(row["storage_path"], "")} for row in rows])


def _detections_or_none(vision: Vision, data: bytes) -> list | None:
    """Detection never blocks an upload: a failure is logged by type only and the photo is stored without detections."""
    try:
        return vision.detect(data)
    except Exception as error:
        log.warning("furniture detection skipped: %s", type(error).__name__)
        return None


@router.post("/assets", status_code=201)
def add_asset(
    project_id: UUID,
    file: UploadFile = File(...),
    kind: Literal["inspiration", "existing_item"] = Form(...),
    caption: str = Form("", max_length=200),
    user: CurrentUser = Depends(current_user),
    vision: Vision = Depends(get_vision),
):
    project = _writable_project(user, project_id)
    data = file.file.read(MAX_ASSET_BYTES + 1)
    if not data:
        raise HTTPException(422, "The file is empty")
    if len(data) > MAX_ASSET_BYTES:
        raise HTTPException(413, "Images can be at most 5 MB")
    sniffed = _sniff(data)
    if sniffed is None:
        raise HTTPException(415, "Only JPEG, PNG and WebP images are accepted")
    # Photos only: cutouts have their own limit (60, enforced by the database trigger).
    existing = user.db.table("inspiration_assets").select("id").eq("project_id", project["id"]).neq("kind", "cutout").execute().data
    if len(existing) >= MAX_ASSETS_PER_PROJECT:
        raise HTTPException(409, "This project has reached its limit of images")
    mime, extension = sniffed
    detections = _detections_or_none(vision, data)
    path = f"{project['id']}/{uuid.uuid4()}.{extension}"
    service().storage.from_(BUCKET).upload(path, data, {"content-type": mime})
    # Omit the key when there is no result: a JSON null would be stored as the jsonb value 'null', not SQL NULL.
    extra = {"detections": detections} if detections is not None else {}
    try:
        row = (
            service()
            .table("inspiration_assets")
            .insert({"project_id": project["id"], "kind": kind, "storage_path": path, "mime": mime, "size_bytes": len(data), "caption": caption.strip(), "uploaded_by": user.id, **extra})
            .execute()
            .data[0]
        )
    except Exception as error:
        service().storage.from_(BUCKET).remove([path])
        if getattr(error, "code", None) == "P0001":  # the database quota trigger: parallel uploads raced past the check above
            raise HTTPException(409, "This project has reached its limit of images") from None
        raise
    audit("asset.added", user.id, studio_id=project["studio_id"], project_id=project["id"], asset_id=row["id"])
    return ok({key: row[key] for key in ASSET_COLUMNS.split(", ")})


@router.delete("/assets/{asset_id}")
def delete_asset(project_id: UUID, asset_id: UUID, user: CurrentUser = Depends(current_user)):
    project = _writable_project(user, project_id)
    found = user.db.table("inspiration_assets").select("id").eq("project_id", project["id"]).eq("id", str(asset_id)).execute().data
    if not found:
        raise HTTPException(404, "Image not found")
    service().table("inspiration_assets").delete().eq("id", str(asset_id)).execute()  # the trigger queues the file
    _drain_storage_deletions()
    audit("asset.removed", user.id, studio_id=project["studio_id"], project_id=project["id"], asset_id=str(asset_id))
    return ok({"id": str(asset_id)})


# ---- furniture detection and cutouts ------------------------------------------------------------------------------


def _own_asset(user: CurrentUser, project: dict, asset_id: UUID, columns: str) -> dict:
    """The asset, read through the caller's RLS. Another project's or a stranger's asset is simply not found."""
    rows = user.db.table("inspiration_assets").select(columns).eq("project_id", project["id"]).eq("id", str(asset_id)).execute().data
    if not rows:
        raise HTTPException(404, "Image not found")
    return rows[0]


def _download(path: str) -> bytes:
    # The path always comes from the database row, never from the request.
    return service().storage.from_(BUCKET).download(path)


@router.post("/assets/{asset_id}/detect")
def detect_asset(project_id: UUID, asset_id: UUID, user: CurrentUser = Depends(current_user), vision: Vision = Depends(get_vision)):
    project = _writable_project(user, project_id)
    asset = _own_asset(user, project, asset_id, "id, kind, storage_path, detections")
    if asset["kind"] == "cutout":
        raise HTTPException(422, "Only photos can be analysed")
    if asset["detections"] is not None:  # already analysed: no model run
        return ok(asset["detections"])
    try:
        found = vision.detect(_download(asset["storage_path"]))
    except (VisionBusy, VisionUnavailable):
        raise HTTPException(503, "Furniture detection is not available right now. Try again shortly.") from None
    except InvalidImage:
        raise HTTPException(422, "The photo cannot be read") from None
    service().table("inspiration_assets").update({"detections": found}).eq("id", asset["id"]).execute()
    return ok(found)


@router.post("/assets/{asset_id}/cutout", status_code=201)
def create_cutout(
    project_id: UUID,
    asset_id: UUID,
    body: CutoutBody,
    user: CurrentUser = Depends(current_user),
    vision: Vision = Depends(get_vision),
):
    project = _writable_project(user, project_id)
    source = _own_asset(user, project, asset_id, "id, kind, storage_path")
    if source["kind"] == "cutout":
        raise HTTPException(422, "A cutout cannot be cut again")
    # The daily cap is reserved before the CPU work, so failed runs count too (see the migration).
    try:
        service().rpc("reserve_cutout", {"p_user": user.id, "p_cap": CUTOUT_DAILY_CAP}).execute()
    except APIError as error:
        if error.code == "P0001":
            raise HTTPException(429, "Daily cutout limit reached. Please come back tomorrow.") from None
        raise
    try:
        png = vision.cutout(
            _download(source["storage_path"]),
            box=tuple(body.box) if body.box is not None else None,
            point=tuple(body.point) if body.point is not None else None,
        )
    except NothingToCut:
        raise HTTPException(422, "Nothing to cut out here") from None
    except InvalidImage:
        raise HTTPException(422, "The photo cannot be read") from None
    except InvalidPrompt:
        raise HTTPException(422, "Invalid cutout selection") from None
    except (VisionBusy, VisionUnavailable):
        raise HTTPException(503, "Cutouts are not available right now. Try again shortly.") from None
    path = f"{project['id']}/{uuid.uuid4()}.png"
    service().storage.from_(BUCKET).upload(path, png, {"content-type": "image/png"})
    try:
        row = (
            service()
            .table("inspiration_assets")
            .insert({
                "project_id": project["id"], "kind": "cutout", "storage_path": path, "mime": "image/png",
                "size_bytes": len(png), "caption": "Cutout", "uploaded_by": user.id, "source_asset_id": str(source["id"]),
            })
            .execute()
            .data[0]
        )
    except Exception as error:
        service().storage.from_(BUCKET).remove([path])
        if getattr(error, "code", None) == "P0001":  # the cutout quota trigger
            raise HTTPException(409, "This project has reached its limit of cutouts") from None
        raise
    audit("asset.cutout", user.id, studio_id=project["studio_id"], project_id=project["id"], asset_id=row["id"])
    return ok({key: row[key] for key in ASSET_COLUMNS.split(", ")})


# ---- moodboard ---------------------------------------------------------------------------------------------------


@router.get("/moodboard")
def get_moodboard(project_id: UUID, user: CurrentUser = Depends(current_user)):
    _project_or_404(user, project_id)
    items = user.db.table("moodboard_items").select("kind, ref, note, position").eq("project_id", str(project_id)).order("position").execute().data
    assets = {
        row["id"]: row["storage_path"]
        for row in user.db.table("inspiration_assets").select("id, storage_path").eq("project_id", str(project_id)).execute().data
    }
    urls = _signed_urls([assets[i["ref"]] for i in items if i["kind"] == "asset" and i["ref"] in assets])
    result = []
    for item in items:
        entry = {"kind": item["kind"], "ref": item["ref"], "note": item["note"]}
        if item["kind"] == "asset":
            entry["url"] = urls.get(assets.get(item["ref"], ""), "")
        result.append(entry)
    return ok(result)


@router.put("/moodboard")
def put_moodboard(project_id: UUID, body: MoodboardBody, user: CurrentUser = Depends(current_user)):
    project = _writable_project(user, project_id)
    mine = {row["id"] for row in user.db.table("inspiration_assets").select("id").eq("project_id", project["id"]).execute().data}
    if any(item.kind == "asset" and item.ref not in mine for item in body.items):
        raise HTTPException(422, "Invalid input (items): an image is not part of this project")
    # ponytail: delete-then-insert is not atomic; the board can be saved again if it fails in between.
    service().table("moodboard_items").delete().eq("project_id", project["id"]).execute()
    if body.items:
        rows = [
            {"project_id": project["id"], "kind": item.kind, "ref": item.ref, "note": item.note, "position": index,
             "asset_id": item.ref if item.kind == "asset" else None}
            for index, item in enumerate(body.items)
        ]
        service().table("moodboard_items").insert(rows).execute()
    audit("moodboard.saved", user.id, studio_id=project["studio_id"], project_id=project["id"], count=len(body.items))
    return get_moodboard(project_id, user)
