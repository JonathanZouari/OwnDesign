from decimal import ROUND_HALF_UP, Decimal
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException
from postgrest.exceptions import APIError

from app.auth import CurrentUser, current_user
from app.db import audit, service
from app.responses import ok
from app.routes.design import _writable_project
from app.routes.projects import UNIQUE_VIOLATION, _project_or_404
from app.schemas import FavoriteApproval, FavoriteCreate, FavoriteQuantityUpdate

router = APIRouter(prefix="/v1/projects/{project_id}/favorites")

INVALID_QUANTITY = "P0001"  # raised by the favorites_enforce_rules trigger (defense in depth; see _validate_quantity)
ITEM_COLUMNS = "id, product_id, quantity, approval_status, added_by, approved_by, approved_at, created_at, updated_at"
ITEM_COLUMN_LIST = ITEM_COLUMNS.split(", ")
CENTS = Decimal("0.01")


def _validate_quantity(quantity: Decimal, price_unit: str) -> None:
    # The database trigger enforces this too (so a write that reaches the table by any other
    # means still can't leave an invalid quantity), but validating here first means a bad request
    # fails cleanly at the API boundary with a normal 422, not by parsing a trigger's error text.
    if price_unit == "unit" and quantity != quantity.to_integral_value():
        raise HTTPException(422, "Invalid input (quantity): quantity must be a whole number for this product")
    if price_unit == "sqm" and quantity != quantity.quantize(CENTS):
        raise HTTPException(422, "Invalid input (quantity): quantity accepts at most two decimal places")


def _money(value: Decimal) -> float:
    return float(value.quantize(CENTS, rounding=ROUND_HALF_UP))


def _line_cost(row: dict) -> Decimal:
    return Decimal(str(row["product"]["price"])) * Decimal(str(row["quantity"]))


def _totals(rows: list[dict]) -> dict:
    all_total = Decimal("0")
    approved_total = Decimal("0")
    for row in rows:
        cost = _line_cost(row)
        all_total += cost
        if row["approval_status"] == "approved":
            approved_total += cost
    return {"all_favorites": _money(all_total), "approved": _money(approved_total)}


def _favorite_or_404(project_id: str, favorite_id: UUID, columns: str = ITEM_COLUMNS) -> dict:
    # A service-role, project-scoped lookup: avoids leaking whether a favorite id exists at all
    # outside this project (the caller's project access was already checked by the route).
    rows = (
        service()
        .table("project_favorites")
        .select(columns)
        .eq("id", str(favorite_id))
        .eq("project_id", project_id)
        .execute()
        .data
    )
    if not rows:
        raise HTTPException(404, "Favorite not found")
    return rows[0]


@router.get("")
def list_favorites(project_id: UUID, user: CurrentUser = Depends(current_user)):
    _project_or_404(user, project_id)
    rows = (
        user.db.table("project_favorites")
        .select(f"{ITEM_COLUMNS}, product:products(*)")
        .eq("project_id", str(project_id))
        .order("created_at")
        .execute()
        .data
    )
    items = [{**{k: v for k, v in row.items() if k != "product"}, "product": row["product"], "cost": _money(_line_cost(row))} for row in rows]
    return ok({"items": items, "totals": _totals(rows)})


@router.post("", status_code=201)
def add_favorite(project_id: UUID, body: FavoriteCreate, user: CurrentUser = Depends(current_user)):
    project = _writable_project(user, project_id)
    product = service().table("products").select("id").eq("id", body.product_id).execute().data
    if not product:
        raise HTTPException(404, "Product not found")
    try:
        row = (
            service()
            .table("project_favorites")
            .insert({"project_id": project["id"], "product_id": body.product_id, "quantity": "1", "added_by": user.id})
            .execute()
            .data[0]
        )
    except APIError as error:
        if error.code == UNIQUE_VIOLATION:
            raise HTTPException(409, "This product is already in your favorites.") from None
        raise
    audit("favorite.added", user.id, studio_id=project["studio_id"], project_id=project["id"], product_id=body.product_id)
    return ok({key: row[key] for key in ITEM_COLUMN_LIST})


@router.put("/{favorite_id}")
def update_quantity(project_id: UUID, favorite_id: UUID, body: FavoriteQuantityUpdate, user: CurrentUser = Depends(current_user)):
    project = _writable_project(user, project_id)
    before = _favorite_or_404(project["id"], favorite_id, "id, approval_status, product_id")
    product = service().table("products").select("price_unit").eq("id", before["product_id"]).execute().data[0]
    _validate_quantity(body.quantity, product["price_unit"])
    try:
        row = (
            service()
            .table("project_favorites")
            .update({"quantity": str(body.quantity)})
            .eq("id", str(favorite_id))
            .execute()
            .data[0]
        )
    except APIError as error:
        if error.code == INVALID_QUANTITY:
            raise HTTPException(422, f"Invalid input (quantity): {error.message}") from None
        raise
    audit("favorite.quantity_changed", user.id, studio_id=project["studio_id"], project_id=project["id"], favorite_id=str(favorite_id))
    was_approved = before["approval_status"] == "approved"
    return ok({**{key: row[key] for key in ITEM_COLUMN_LIST}, "status_reset": was_approved and row["approval_status"] == "pending"})


def _approve_or_unapprove(project_id: UUID, favorite_id: UUID, body: FavoriteApproval, user: CurrentUser, approve: bool) -> dict:
    project = _writable_project(user, project_id)
    if user.id != project["client_user_id"]:
        raise HTTPException(403, "Only the project's client can approve products")
    _favorite_or_404(project["id"], favorite_id, "id")  # confirms the favorite belongs to this project before anything else
    update = (
        {"approval_status": "approved", "approved_by": user.id, "approved_at": "now()"}
        if approve
        else {"approval_status": "pending", "approved_by": None, "approved_at": None}
    )
    # Optimistic check (PRD 10.3): approval applies to the quantity the client currently sees.
    # If the quantity changed underneath them, this filter matches no row and the update is a no-op.
    rows = (
        service()
        .table("project_favorites")
        .update(update)
        .eq("id", str(favorite_id))
        .eq("quantity", str(body.expected_quantity))
        .execute()
        .data
    )
    if not rows:
        # Re-check the CURRENT row rather than trust the quantity read above: if it changed again
        # between that read and this update (or was removed), a stale comparison could answer the
        # wrong one of "quantity changed" (409) vs "favorite not found" (404).
        current = service().table("project_favorites").select("id").eq("id", str(favorite_id)).eq("project_id", project["id"]).execute().data
        if not current:
            raise HTTPException(404, "Favorite not found")
        raise HTTPException(409, "The quantity changed since you loaded this list. Please reload and try again.")
    audit(
        "favorite.approved" if approve else "favorite.unapproved",
        user.id,
        studio_id=project["studio_id"],
        project_id=project["id"],
        favorite_id=str(favorite_id),
    )
    return ok({key: rows[0][key] for key in ITEM_COLUMN_LIST})


@router.post("/{favorite_id}/approve")
def approve_favorite(project_id: UUID, favorite_id: UUID, body: FavoriteApproval, user: CurrentUser = Depends(current_user)):
    return _approve_or_unapprove(project_id, favorite_id, body, user, approve=True)


@router.post("/{favorite_id}/unapprove")
def unapprove_favorite(project_id: UUID, favorite_id: UUID, body: FavoriteApproval, user: CurrentUser = Depends(current_user)):
    return _approve_or_unapprove(project_id, favorite_id, body, user, approve=False)


@router.delete("/{favorite_id}")
def remove_favorite(project_id: UUID, favorite_id: UUID, user: CurrentUser = Depends(current_user)):
    project = _writable_project(user, project_id)
    _favorite_or_404(project["id"], favorite_id, "id")
    service().table("project_favorites").delete().eq("id", str(favorite_id)).execute()
    audit("favorite.removed", user.id, studio_id=project["studio_id"], project_id=project["id"], favorite_id=str(favorite_id))
    return ok({"id": str(favorite_id)})
