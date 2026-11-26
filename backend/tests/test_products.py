"""Product catalog and project favorites: integration tests against the real dev Supabase
project configured in backend/.env. Each logical group below uses its own product id so tests
do not depend on the order they run in (the `world` fixture and its favorites are module-scoped).
"""

from collections import Counter
from concurrent.futures import ThreadPoolExecutor
from decimal import Decimal
from types import SimpleNamespace

import pytest

from tests.conftest import needs_supabase

pytestmark = needs_supabase

# Seeded by supabase/migrations/20261126090500_products_seed.sql.
SOFA = "sofa-01"  # 2400.00 / unit
ARMCHAIR = "armchair-01"  # 1450.00 / unit
LAMP = "table-lamp-02"  # 95.00 / unit
APPROVAL_PRODUCT = "bed-01"  # 1200.00 / unit
UNIT_QTY_PRODUCT = "dresser-01"  # 950.00 / unit
PARQUET = "wood-parquet-01"  # 120.00 / sqm
QTY_RESET_PRODUCT = "coffee-table-01"  # 1200.00 / unit
REMOVE_PRODUCT = "mirror-01"  # 950.00 / unit
READD_PRODUCT = "rug-01"  # 450.00 / unit


@pytest.fixture(scope="module")
def world(api, make_user):
    designer_a, client_a, other_client_a, designer_b = (make_user(p) for p in ("pd-a", "pc-a", "pc2-a", "pd-b"))
    studio_a = api.post("/v1/studios", json={"name": "Products Studio A"}, headers=designer_a.headers).json()["data"]
    api.post("/v1/studios", json={"name": "Products Studio B"}, headers=designer_b.headers)

    def project(user, name):
        body = {"studio_id": studio_a["id"], "name": name, "property_type": "existing"}
        return api.post("/v1/projects", json=body, headers=user.headers).json()["data"]

    return SimpleNamespace(
        designer_a=designer_a,
        client_a=client_a,
        other_client_a=other_client_a,
        designer_b=designer_b,
        studio_a=studio_a,
        project=project(client_a, "Favorites project"),
        other_project=project(other_client_a, "Theirs"),
    )


def url(project_id, suffix=""):
    return f"/v1/projects/{project_id}/favorites{suffix}"


def add(api, user, project_id, product_id):
    return api.post(url(project_id), json={"product_id": product_id}, headers=user.headers)


def favorite_id(api, user, project_id, product_id):
    items = api.get(url(project_id), headers=user.headers).json()["data"]["items"]
    return next(item["id"] for item in items if item["product_id"] == product_id)


# ---- catalog --------------------------------------------------------------------------------------


def test_products_requires_sign_in(api):
    assert api.get("/v1/products").status_code == 401


def test_products_list_has_every_type_with_at_least_five(api, world):
    data = api.get("/v1/products", headers=world.client_a.headers).json()["data"]
    assert len(data["categories"]) == 6
    assert len(data["product_types"]) == 17
    products = data["products"]
    assert len(products) >= 85
    counts = Counter(p["product_type"] for p in products)
    for product_type in data["product_types"]:
        assert counts[product_type["id"]] >= 5, product_type
    assert all(p["is_demo"] for p in products)
    parquet_types = {"laminate_parquet", "wood_parquet"}
    assert {p["price_unit"] for p in products if p["product_type"] in parquet_types} == {"sqm"}
    assert {p["price_unit"] for p in products if p["product_type"] not in parquet_types} == {"unit"}


# ---- add / duplicate -------------------------------------------------------------------------------


def test_add_favorite_requires_sign_in_and_project_access(api, world):
    assert add(api, SimpleNamespace(headers={}), world.project["id"], SOFA).status_code == 401
    assert add(api, world.other_client_a, world.project["id"], SOFA).status_code == 404
    assert add(api, world.designer_b, world.project["id"], SOFA).status_code == 404


def test_unknown_product_is_rejected(api, world):
    assert add(api, world.client_a, world.project["id"], "not-a-real-product").status_code == 404


def test_add_favorite_visible_to_client_and_designer(api, world):
    resp = add(api, world.designer_a, world.project["id"], SOFA)
    assert resp.status_code == 201
    row = resp.json()["data"]
    assert float(row["quantity"]) == 1
    assert row["approval_status"] == "pending"
    for user in (world.client_a, world.designer_a):
        items = api.get(url(world.project["id"]), headers=user.headers).json()["data"]["items"]
        assert any(item["product_id"] == SOFA for item in items)


def test_duplicate_favorite_rejected_with_no_new_row(api, world):
    before = len(api.get(url(world.project["id"]), headers=world.client_a.headers).json()["data"]["items"])
    assert add(api, world.client_a, world.project["id"], SOFA).status_code == 409
    after = len(api.get(url(world.project["id"]), headers=world.client_a.headers).json()["data"]["items"])
    assert after == before


def test_adding_concurrently_creates_exactly_one_row(api, world):
    pid = world.project["id"]
    with ThreadPoolExecutor(5) as pool:
        codes = list(pool.map(lambda _: add(api, world.client_a, pid, ARMCHAIR).status_code, range(5)))
    assert sorted(codes) == [201] + [409] * 4
    items = api.get(url(pid), headers=world.client_a.headers).json()["data"]["items"]
    assert sum(1 for item in items if item["product_id"] == ARMCHAIR) == 1


# ---- approval ---------------------------------------------------------------------------------------


def test_only_client_can_approve_designer_gets_403(api, world):
    add(api, world.client_a, world.project["id"], APPROVAL_PRODUCT)
    fid = favorite_id(api, world.client_a, world.project["id"], APPROVAL_PRODUCT)
    approve_url = url(world.project["id"], f"/{fid}/approve")
    assert api.post(approve_url, json={"expected_quantity": "1"}, headers=world.designer_a.headers).status_code == 403
    resp = api.post(approve_url, json={"expected_quantity": "1"}, headers=world.client_a.headers)
    assert resp.status_code == 200
    assert resp.json()["data"]["approval_status"] == "approved"


def test_designer_cannot_unapprove_client_can(api, world):
    fid = favorite_id(api, world.client_a, world.project["id"], APPROVAL_PRODUCT)
    unapprove_url = url(world.project["id"], f"/{fid}/unapprove")
    assert api.post(unapprove_url, json={"expected_quantity": "1"}, headers=world.designer_a.headers).status_code == 403
    resp = api.post(unapprove_url, json={"expected_quantity": "1"}, headers=world.client_a.headers)
    assert resp.status_code == 200
    assert resp.json()["data"]["approval_status"] == "pending"
    # re-approve so the next test starts from a known, approved state
    api.post(url(world.project["id"], f"/{fid}/approve"), json={"expected_quantity": "1"}, headers=world.client_a.headers)


def test_approve_with_stale_quantity_conflicts(api, world):
    fid = favorite_id(api, world.client_a, world.project["id"], APPROVAL_PRODUCT)
    approve_url = url(world.project["id"], f"/{fid}/approve")
    assert api.post(approve_url, json={"expected_quantity": "99"}, headers=world.client_a.headers).status_code == 409


def test_approve_nonexistent_favorite_is_404_not_409(api, world):
    missing = "00000000-0000-0000-0000-000000000000"
    approve_url = url(world.project["id"], f"/{missing}/approve")
    assert api.post(approve_url, json={"expected_quantity": "1"}, headers=world.client_a.headers).status_code == 404


# ---- quantity validation -----------------------------------------------------------------------------


@pytest.mark.parametrize("quantity", ["0", "-1", "abc", "1.5"])
def test_invalid_quantity_rejected_for_unit_product(api, world, quantity):
    add(api, world.client_a, world.project["id"], UNIT_QTY_PRODUCT)
    fid = favorite_id(api, world.client_a, world.project["id"], UNIT_QTY_PRODUCT)
    resp = api.put(url(world.project["id"], f"/{fid}"), json={"quantity": quantity}, headers=world.client_a.headers)
    assert resp.status_code == 422


def test_whole_number_quantity_accepted_for_unit_product(api, world):
    fid = favorite_id(api, world.client_a, world.project["id"], UNIT_QTY_PRODUCT)
    resp = api.put(url(world.project["id"], f"/{fid}"), json={"quantity": "3"}, headers=world.client_a.headers)
    assert resp.status_code == 200
    assert float(resp.json()["data"]["quantity"]) == 3


@pytest.mark.parametrize("quantity", ["0", "-1", "abc", "1.234"])
def test_invalid_quantity_rejected_for_sqm_product(api, world, quantity):
    add(api, world.client_a, world.project["id"], PARQUET)
    fid = favorite_id(api, world.client_a, world.project["id"], PARQUET)
    resp = api.put(url(world.project["id"], f"/{fid}"), json={"quantity": quantity}, headers=world.client_a.headers)
    assert resp.status_code == 422


def test_two_decimal_quantity_accepted_for_sqm_product(api, world):
    fid = favorite_id(api, world.client_a, world.project["id"], PARQUET)
    resp = api.put(url(world.project["id"], f"/{fid}"), json={"quantity": "20.25"}, headers=world.client_a.headers)
    assert resp.status_code == 200
    assert float(resp.json()["data"]["quantity"]) == 20.25


def test_parquet_cost_is_price_times_sqm(api, world):
    fid = favorite_id(api, world.client_a, world.project["id"], PARQUET)
    api.put(url(world.project["id"], f"/{fid}"), json={"quantity": "20"}, headers=world.client_a.headers)
    items = api.get(url(world.project["id"]), headers=world.client_a.headers).json()["data"]["items"]
    item = next(i for i in items if i["id"] == fid)
    assert item["product"]["price"] in (120.0, "120.00", 120)
    assert item["cost"] == 2400.00


# ---- quantity change resets approval --------------------------------------------------------------


def test_quantity_change_resets_approval_via_the_api(api, world):
    pid = world.project["id"]
    add(api, world.client_a, pid, QTY_RESET_PRODUCT)
    fid = favorite_id(api, world.client_a, pid, QTY_RESET_PRODUCT)
    api.post(url(pid, f"/{fid}/approve"), json={"expected_quantity": "1"}, headers=world.client_a.headers)

    resp = api.put(url(pid, f"/{fid}"), json={"quantity": "2"}, headers=world.designer_a.headers)
    assert resp.status_code == 200
    body = resp.json()["data"]
    assert body["approval_status"] == "pending"
    assert body["status_reset"] is True


def test_quantity_change_resets_approval_even_via_direct_write(api, world, admin):
    # Proves the database trigger enforces this, not just the Python route.
    pid = world.project["id"]
    fid = favorite_id(api, world.client_a, pid, QTY_RESET_PRODUCT)
    api.post(url(pid, f"/{fid}/approve"), json={"expected_quantity": "2"}, headers=world.client_a.headers)
    admin.table("project_favorites").update({"quantity": "5"}).eq("id", fid).execute()
    row = admin.table("project_favorites").select("approval_status, approved_by, approved_at").eq("id", fid).execute().data[0]
    assert row == {"approval_status": "pending", "approved_by": None, "approved_at": None}


# ---- remove / re-add -------------------------------------------------------------------------------


def test_remove_approved_favorite_drops_it_from_approved_total(api, world):
    pid = world.project["id"]
    add(api, world.client_a, pid, REMOVE_PRODUCT)
    fid = favorite_id(api, world.client_a, pid, REMOVE_PRODUCT)
    api.post(url(pid, f"/{fid}/approve"), json={"expected_quantity": "1"}, headers=world.client_a.headers)
    before = api.get(url(pid), headers=world.client_a.headers).json()["data"]["totals"]["approved"]

    assert api.delete(url(pid, f"/{fid}"), headers=world.designer_a.headers).status_code == 200
    after = api.get(url(pid), headers=world.client_a.headers).json()["data"]
    assert all(item["id"] != fid for item in after["items"])
    assert after["totals"]["approved"] == pytest.approx(before - 950.00)


def test_readd_removed_product_starts_pending(api, world):
    pid = world.project["id"]
    add(api, world.client_a, pid, READD_PRODUCT)
    fid = favorite_id(api, world.client_a, pid, READD_PRODUCT)
    api.post(url(pid, f"/{fid}/approve"), json={"expected_quantity": "1"}, headers=world.client_a.headers)
    api.delete(url(pid, f"/{fid}"), headers=world.client_a.headers)

    resp = add(api, world.client_a, pid, READD_PRODUCT)
    assert resp.status_code == 201
    assert resp.json()["data"]["approval_status"] == "pending"


# ---- isolation and direct Data-API access --------------------------------------------------------


def test_favorites_isolated_between_projects(api, world):
    add(api, world.client_a, world.project["id"], "vase-01")
    other_items = api.get(url(world.other_project["id"]), headers=world.other_client_a.headers).json()["data"]["items"]
    assert all(item["product_id"] != "vase-01" for item in other_items)


def test_stranger_and_signed_out_blocked(api, world):
    pid = world.project["id"]
    assert api.get(url(pid), headers={}).status_code == 401
    assert api.get(url(pid), headers=world.other_client_a.headers).status_code == 404
    assert add(api, world.other_client_a, pid, "vase-02").status_code == 404
    assert add(api, world.designer_b, pid, "vase-02").status_code == 404


def test_strangers_cannot_read_or_write_favorites_through_the_data_api(world, admin):
    from supabase import create_client

    from app.db import settings

    client = create_client(settings().supabase_url, settings().supabase_publishable_key)
    client.postgrest.auth(world.other_client_a.token)
    assert client.table("project_favorites").select("*").eq("project_id", world.project["id"]).execute().data == []
    with pytest.raises(Exception):
        client.table("project_favorites").insert({"project_id": world.project["id"], "product_id": SOFA}).execute()
    with pytest.raises(Exception):
        client.table("products").insert({"id": "hacked-product", "category": "rugs", "product_type": "rug"}).execute()


def test_suspended_studio_blocks_favorite_writes(api, world, admin):
    studio_id = world.studio_a["id"]
    admin.table("studios").update({"status": "suspended"}).eq("id", studio_id).execute()
    try:
        assert add(api, world.client_a, world.project["id"], "vase-03").status_code == 403
    finally:
        admin.table("studios").update({"status": "active"}).eq("id", studio_id).execute()
