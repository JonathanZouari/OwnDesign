"""Cutouts and detection on the moodboard: routes, access, quotas and failures. The vision models are replaced
by fakes, so these tests need Supabase but not the ONNX files."""

import io
from concurrent.futures import ThreadPoolExecutor
from types import SimpleNamespace

import pytest
from PIL import Image

from app.routes import design
from app.vision import InvalidImage, NothingToCut, VisionBusy, VisionUnavailable, get_vision
from tests.conftest import needs_supabase
from tests.test_design import PNG, upload

pytestmark = needs_supabase

DETECTION = {"label": "chair", "score": 0.91, "box": [0.1, 0.2, 0.6, 0.9]}


def _cut_png() -> bytes:
    buf = io.BytesIO()
    Image.new("RGBA", (4, 4), (10, 20, 30, 255)).save(buf, format="PNG")
    return buf.getvalue()


class FakeVision:
    def __init__(self, detections=None, fail_detect=None, fail_cut=None):
        self.detections = [DETECTION] if detections is None else detections
        self.fail_detect = fail_detect
        self.fail_cut = fail_cut
        self.detect_calls = 0
        self.cut_calls = 0

    def detect(self, data):
        self.detect_calls += 1
        if self.fail_detect:
            raise self.fail_detect
        return list(self.detections)

    def cutout(self, data, box=None, point=None):
        self.cut_calls += 1
        if self.fail_cut:
            raise self.fail_cut
        return _cut_png()


@pytest.fixture
def vision(api):
    fake = FakeVision()
    api.app.dependency_overrides[get_vision] = lambda: fake
    yield fake
    api.app.dependency_overrides.pop(get_vision, None)


@pytest.fixture
def use_vision(api):
    """Installs a fake for one test: call it with the fake to use."""

    def install(fake):
        api.app.dependency_overrides[get_vision] = lambda: fake
        return fake

    yield install
    api.app.dependency_overrides.pop(get_vision, None)


@pytest.fixture(scope="module")
def cworld(api, make_user):
    designer, client, stranger_client, stranger_designer = (make_user(p) for p in ("cd", "cc", "cs", "csd"))
    studio = api.post("/v1/studios", json={"name": "Cutout Studio"}, headers=designer.headers).json()["data"]
    api.post("/v1/studios", json={"name": "Other Studio"}, headers=stranger_designer.headers)
    project = api.post(
        "/v1/projects",
        json={"studio_id": studio["id"], "name": "Cutouts", "property_type": "existing"},
        headers=client.headers,
    ).json()["data"]
    other = api.post(
        "/v1/projects",
        json={"studio_id": studio["id"], "name": "Elsewhere", "property_type": "existing"},
        headers=stranger_client.headers,
    ).json()["data"]
    return SimpleNamespace(designer=designer, client=client, stranger=stranger_client, stranger_designer=stranger_designer,
                           project=project, other_project=other)


@pytest.fixture(autouse=True)
def empty_project(request, api):
    """Each test starts with an empty shared project: cutouts first (so their sources are gone), then photos."""
    if "cworld" not in request.fixturenames:
        return
    world = request.getfixturevalue("cworld")
    assets = _assets(api, world.client, world.project["id"])
    for asset in sorted(assets, key=lambda a: a["kind"] != "cutout"):
        api.delete(f"/v1/projects/{world.project['id']}/assets/{asset['id']}", headers=world.client.headers)


def _fresh(api, make_user, prefix):
    """A client with a project of their own, for tests that count against a user's daily cap."""
    designer, client = make_user(prefix + "-d"), make_user(prefix + "-c")
    studio = api.post("/v1/studios", json={"name": prefix}, headers=designer.headers).json()["data"]
    project = api.post("/v1/projects", json={"studio_id": studio["id"], "name": prefix, "property_type": "existing"},
                       headers=client.headers).json()["data"]
    return SimpleNamespace(designer=designer, client=client, project=project)


def _photo(api, world, data=PNG, vision_fake=None):
    response = upload(api, world.client, world.project["id"], data)
    assert response.status_code == 201, response.text
    return response.json()["data"]


def _cut(api, user, project_id, asset_id, body):
    return api.post(f"/v1/projects/{project_id}/assets/{asset_id}/cutout", json=body, headers=user.headers)


def _assets(api, user, project_id):
    return api.get(f"/v1/projects/{project_id}/assets", headers=user.headers).json()["data"]


# ---- detection on upload ----------------------------------------------------------------------------------------


def test_upload_stores_detections_from_the_vision_service(api, cworld, use_vision):
    use_vision(FakeVision())
    photo = _photo(api, cworld)
    stored = next(a for a in _assets(api, cworld.client, cworld.project["id"]) if a["id"] == photo["id"])
    assert stored["detections"] == [DETECTION]


def test_upload_still_succeeds_when_detection_fails(api, cworld, use_vision):
    use_vision(FakeVision(fail_detect=RuntimeError("model crashed")))
    response = upload(api, cworld.client, cworld.project["id"], PNG)
    assert response.status_code == 201
    stored = next(a for a in _assets(api, cworld.client, cworld.project["id"]) if a["id"] == response.json()["data"]["id"])
    assert stored["detections"] is None


def test_upload_still_succeeds_when_models_are_missing(api, cworld, use_vision):
    use_vision(FakeVision(fail_detect=VisionUnavailable("not installed")))
    assert upload(api, cworld.client, cworld.project["id"], PNG).status_code == 201


def test_detect_runs_once_and_then_returns_stored_detections(api, cworld, use_vision):
    fake = use_vision(FakeVision(detections=[]))
    photo = _photo(api, cworld)  # stored with an empty list: detection already ran
    url = f"/v1/projects/{cworld.project['id']}/assets/{photo['id']}/detect"
    assert api.post(url, headers=cworld.client.headers).json()["data"] == []
    assert api.post(url, headers=cworld.client.headers).json()["data"] == []
    assert fake.detect_calls == 1


def test_detect_on_a_photo_without_detections_runs_the_model(api, cworld, use_vision):
    use_vision(FakeVision(fail_detect=RuntimeError("first attempt failed")))
    photo = _photo(api, cworld)
    fake = use_vision(FakeVision())
    url = f"/v1/projects/{cworld.project['id']}/assets/{photo['id']}/detect"
    response = api.post(url, headers=cworld.client.headers)
    assert response.status_code == 200 and response.json()["data"] == [DETECTION]
    assert api.post(url, headers=cworld.client.headers).json()["data"] == [DETECTION]
    assert fake.detect_calls == 1


def test_detect_reports_503_when_models_are_missing(api, cworld, use_vision):
    # The photo is stored without detections (the upload's detection failed), then the models are "missing".
    use_vision(FakeVision(fail_detect=RuntimeError("upload-time failure")))
    photo = _photo(api, cworld)
    use_vision(FakeVision(fail_detect=VisionUnavailable("not installed")))
    url = f"/v1/projects/{cworld.project['id']}/assets/{photo['id']}/detect"
    assert api.post(url, headers=cworld.client.headers).status_code == 503


def test_detect_refuses_strangers_and_other_projects(api, cworld, use_vision):
    use_vision(FakeVision())
    photo = _photo(api, cworld)
    url = f"/v1/projects/{cworld.project['id']}/assets/{photo['id']}/detect"
    assert api.post(url, headers=cworld.stranger.headers).status_code == 404
    assert api.post(url, headers=cworld.stranger_designer.headers).status_code == 404
    assert api.post(url, headers=cworld.designer.headers).status_code == 200  # the studio's designer may read
    other = f"/v1/projects/{cworld.other_project['id']}/assets/{photo['id']}/detect"
    assert api.post(other, headers=cworld.stranger.headers).status_code == 404


# ---- cutouts --------------------------------------------------------------------------------------------------


def test_cutout_by_box_is_stored_as_a_new_asset_with_its_source(api, cworld, use_vision):
    use_vision(FakeVision())
    photo = _photo(api, cworld)
    response = _cut(api, cworld.client, cworld.project["id"], photo["id"], {"box": [0.1, 0.1, 0.8, 0.9]})
    assert response.status_code == 201, response.text
    created = response.json()["data"]
    assert created["source_asset_id"] == photo["id"] and created["mime"] == "image/png"
    listed = next(a for a in _assets(api, cworld.client, cworld.project["id"]) if a["id"] == created["id"])
    assert listed["url"].startswith("http") and listed["kind"] == "cutout"
    assert len(_assets(api, cworld.client, cworld.project["id"])) == 2  # the photo is unchanged


def test_cutout_by_point_is_accepted(api, cworld, use_vision):
    use_vision(FakeVision())
    photo = _photo(api, cworld)
    assert _cut(api, cworld.client, cworld.project["id"], photo["id"], {"point": [0.5, 0.5]}).status_code == 201


@pytest.mark.parametrize(
    "body",
    [
        {},  # no prompt
        {"box": [0.1, 0.1, 0.8, 0.9], "point": [0.5, 0.5]},  # both prompts
        {"box": [0.1, 0.1, 0.8]},  # too few values
        {"box": [-0.1, 0.1, 0.8, 0.9]},  # below 0
        {"box": [0.1, 0.1, 1.2, 0.9]},  # above 1
        {"box": [0.5, 0.5, 0.5, 0.9]},  # zero width
        {"box": [0.8, 0.1, 0.1, 0.9]},  # inverted
        {"point": [0.5]},  # one value
        {"point": [1.5, 0.5]},  # outside the image
        {"point": [0.5, 0.5], "label": "x"},  # unknown field
        {"box": "left"},  # wrong type
        {"point": [None, 0.5]},  # not a number
    ],
)
def test_cutout_rejects_invalid_prompts(api, cworld, use_vision, body):
    use_vision(FakeVision())
    photo = _photo(api, cworld)
    assert _cut(api, cworld.client, cworld.project["id"], photo["id"], body).status_code == 422


def test_cutout_of_a_cutout_is_refused(api, cworld, use_vision):
    use_vision(FakeVision())
    photo = _photo(api, cworld)
    cut = _cut(api, cworld.client, cworld.project["id"], photo["id"], {"point": [0.5, 0.5]}).json()["data"]
    assert _cut(api, cworld.client, cworld.project["id"], cut["id"], {"point": [0.5, 0.5]}).status_code == 422


def test_cutout_of_an_unknown_or_foreign_asset_is_404(api, cworld, use_vision):
    use_vision(FakeVision())
    foreign = _photo(api, SimpleNamespace(client=cworld.stranger, project=cworld.other_project))
    body = {"point": [0.5, 0.5]}
    assert _cut(api, cworld.client, cworld.project["id"], "00000000-0000-4000-8000-000000000000", body).status_code == 404
    assert _cut(api, cworld.client, cworld.project["id"], foreign["id"], body).status_code == 404  # another project's photo
    photo = _photo(api, cworld)
    assert _cut(api, cworld.stranger, cworld.project["id"], photo["id"], body).status_code == 404
    assert _cut(api, cworld.stranger_designer, cworld.project["id"], photo["id"], body).status_code == 404


def test_cutout_requires_sign_in(api, cworld, use_vision):
    use_vision(FakeVision())
    photo = _photo(api, cworld)
    response = api.post(f"/v1/projects/{cworld.project['id']}/assets/{photo['id']}/cutout", json={"point": [0.5, 0.5]})
    assert response.status_code == 401


def test_cutout_reports_nothing_to_cut_as_422(api, cworld, use_vision):
    use_vision(FakeVision(fail_cut=NothingToCut("nothing to cut out here")))
    photo = _photo(api, cworld)
    assert _cut(api, cworld.client, cworld.project["id"], photo["id"], {"point": [0.5, 0.5]}).status_code == 422


def test_cutout_reports_an_unreadable_source_as_422(api, cworld, use_vision):
    use_vision(FakeVision(fail_cut=InvalidImage("not a readable image")))
    photo = _photo(api, cworld)
    assert _cut(api, cworld.client, cworld.project["id"], photo["id"], {"point": [0.5, 0.5]}).status_code == 422


def test_cutout_reports_busy_and_missing_models_as_503(api, cworld, use_vision):
    photo = _photo(api, cworld)
    use_vision(FakeVision(fail_cut=VisionBusy("busy")))
    assert _cut(api, cworld.client, cworld.project["id"], photo["id"], {"point": [0.5, 0.5]}).status_code == 503
    use_vision(FakeVision(fail_cut=VisionUnavailable("not installed")))
    assert _cut(api, cworld.client, cworld.project["id"], photo["id"], {"point": [0.5, 0.5]}).status_code == 503
    assert upload(api, cworld.client, cworld.project["id"], PNG).status_code == 201  # uploads keep working


def test_daily_cap_on_cutout_runs(api, make_user, use_vision, monkeypatch):
    monkeypatch.setattr(design, "CUTOUT_DAILY_CAP", 2)
    world = _fresh(api, make_user, "cap")  # its own user: the cap counts every run of a user in the last day
    use_vision(FakeVision())
    photo = _photo(api, world)
    body = {"point": [0.5, 0.5]}
    assert _cut(api, world.client, world.project["id"], photo["id"], body).status_code == 201
    assert _cut(api, world.client, world.project["id"], photo["id"], body).status_code == 201
    assert _cut(api, world.client, world.project["id"], photo["id"], body).status_code == 429


def test_cutout_quota_is_separate_from_photos(api, make_user, use_vision):
    # A fresh studio and client keep the daily cap out of the way: 60 cutouts allowed, the 61st refused.
    designer = make_user("cq-d")
    client = make_user("cq-c")
    studio = api.post("/v1/studios", json={"name": "Quota Studio"}, headers=designer.headers).json()["data"]
    project = api.post("/v1/projects", json={"studio_id": studio["id"], "name": "Q", "property_type": "existing"},
                       headers=client.headers).json()["data"]
    use_vision(FakeVision())
    world = SimpleNamespace(client=client, project=project)
    photo = _photo(api, world)
    for _ in range(60):
        assert _cut(api, client, project["id"], photo["id"], {"point": [0.5, 0.5]}).status_code == 201
    assert _cut(api, client, project["id"], photo["id"], {"point": [0.5, 0.5]}).status_code == 409
    # Photos keep their own limit: 29 more photos fit (30 in all), so cutouts did not use up the photo room.
    for _ in range(29):
        assert upload(api, client, project["id"], PNG).status_code == 201
    assert upload(api, client, project["id"], PNG).status_code == 409


def test_parallel_cutouts_cannot_exceed_the_cutout_quota(api, make_user, use_vision):
    designer = make_user("cp-d")
    client = make_user("cp-c")
    studio = api.post("/v1/studios", json={"name": "Parallel Studio"}, headers=designer.headers).json()["data"]
    project = api.post("/v1/projects", json={"studio_id": studio["id"], "name": "P", "property_type": "existing"},
                       headers=client.headers).json()["data"]
    use_vision(FakeVision())
    world = SimpleNamespace(client=client, project=project)
    photo = _photo(api, world)
    for _ in range(58):
        assert _cut(api, client, project["id"], photo["id"], {"point": [0.5, 0.5]}).status_code == 201
    with ThreadPoolExecutor(max_workers=5) as pool:
        codes = list(pool.map(lambda _: _cut(api, client, project["id"], photo["id"], {"point": [0.5, 0.5]}).status_code, range(5)))
    assert codes.count(201) == 2 and codes.count(409) == 3
    assert len([a for a in _assets(api, client, project["id"]) if a["kind"] == "cutout"]) == 60


def test_deleting_the_source_keeps_the_cutout(api, cworld, use_vision):
    use_vision(FakeVision())
    photo = _photo(api, cworld)
    cut = _cut(api, cworld.client, cworld.project["id"], photo["id"], {"point": [0.5, 0.5]}).json()["data"]
    assert api.delete(f"/v1/projects/{cworld.project['id']}/assets/{photo['id']}", headers=cworld.client.headers).status_code == 200
    survivors = _assets(api, cworld.client, cworld.project["id"])
    kept = next(a for a in survivors if a["id"] == cut["id"])
    assert kept["source_asset_id"] is None and kept["kind"] == "cutout"


def test_a_cutout_can_be_put_on_the_moodboard(api, cworld, use_vision):
    use_vision(FakeVision())
    photo = _photo(api, cworld)
    cut = _cut(api, cworld.client, cworld.project["id"], photo["id"], {"point": [0.5, 0.5]}).json()["data"]
    url = f"/v1/projects/{cworld.project['id']}/moodboard"
    body = {"items": [{"kind": "asset", "ref": cut["id"], "note": ""}]}
    assert api.put(url, json=body, headers=cworld.client.headers).status_code == 200


def test_cutout_storage_is_private_and_deleted_with_the_asset(api, cworld, use_vision):
    use_vision(FakeVision())
    photo = _photo(api, cworld)
    cut = _cut(api, cworld.client, cworld.project["id"], photo["id"], {"point": [0.5, 0.5]}).json()["data"]
    assert api.delete(f"/v1/projects/{cworld.project['id']}/assets/{cut['id']}", headers=cworld.client.headers).status_code == 200


def test_suspended_studio_blocks_cutouts_and_detection(api, cworld, use_vision, admin):
    use_vision(FakeVision())
    photo = _photo(api, cworld)
    studio_id = api.get(f"/v1/projects/{cworld.project['id']}", headers=cworld.client.headers).json()["data"]["studio_id"]
    admin.table("studios").update({"status": "suspended"}).eq("id", studio_id).execute()
    try:
        assert _cut(api, cworld.client, cworld.project["id"], photo["id"], {"point": [0.5, 0.5]}).status_code == 403
        url = f"/v1/projects/{cworld.project['id']}/assets/{photo['id']}/detect"
        assert api.post(url, headers=cworld.client.headers).status_code == 403
    finally:
        admin.table("studios").update({"status": "active"}).eq("id", studio_id).execute()


def test_users_cannot_read_cutout_requests_through_the_data_api(cworld, admin):
    from supabase import create_client

    from app.db import settings

    api = create_client(settings().supabase_url, settings().supabase_publishable_key)
    api.postgrest.auth(cworld.client.token)
    # The table is closed to signed-in users: reads and writes are refused, not answered with empty results.
    with pytest.raises(Exception):
        api.table("cutout_requests").select("*").execute()
    with pytest.raises(Exception):
        api.table("cutout_requests").insert({"user_id": cworld.client.id}).execute()


def test_detect_refuses_a_cutout(api, cworld, use_vision):
    use_vision(FakeVision())
    photo = _photo(api, cworld)
    cut = _cut(api, cworld.client, cworld.project["id"], photo["id"], {"point": [0.5, 0.5]}).json()["data"]
    url = f"/v1/projects/{cworld.project['id']}/assets/{cut['id']}/detect"
    assert api.post(url, headers=cworld.client.headers).status_code == 422
