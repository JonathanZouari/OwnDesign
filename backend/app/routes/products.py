from fastapi import APIRouter, Depends

from app.auth import CurrentUser, current_user
from app.products import CATEGORIES, PRODUCT_TYPES
from app.responses import ok

router = APIRouter(prefix="/v1/products")


@router.get("")
def list_products(user: CurrentUser = Depends(current_user)):
    # Read with the caller's own JWT, like every other read in this app: RLS (products_select_all)
    # is what actually governs visibility, not this route.
    # The whole catalog in one call (today under 100 rows, a few KB): search, filtering, the
    # price range and same-type comparison are all instant client-side operations over this
    # cached array, the same way the frontend already holds GET /v1/catalog's styles/materials.
    products = user.db.table("products").select("*").order("product_type, name").execute().data
    return ok({"products": products, "categories": CATEGORIES, "product_types": PRODUCT_TYPES})
