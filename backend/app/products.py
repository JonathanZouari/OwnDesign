"""Product catalog taxonomy: the single source of truth for GET /v1/products' category/type
list. The ~85 products themselves live in the database (seeded by migration), not here, since
`project_favorites` rows reference them by foreign key. Nothing posted by a client is validated
against these lists today (category/product_type are never write inputs), so this stays a plain
lookup for the frontend's dependent category -> type filter, not a validation layer."""

CATEGORIES = [
    {"id": "furniture", "label": "Furniture"},
    {"id": "lighting", "label": "Lighting"},
    {"id": "rugs", "label": "Rugs"},
    {"id": "textiles", "label": "Home textiles"},
    {"id": "decor_accessories", "label": "Decor accessories"},
    {"id": "parquet", "label": "Parquet"},
]

# Each type belongs to exactly one category; order here drives the UI's grouping.
PRODUCT_TYPES = [
    {"id": "sofa", "label": "Sofas", "category": "furniture"},
    {"id": "armchair", "label": "Armchairs", "category": "furniture"},
    {"id": "coffee_table", "label": "Coffee tables", "category": "furniture"},
    {"id": "bed", "label": "Beds", "category": "furniture"},
    {"id": "dresser", "label": "Dressers", "category": "furniture"},
    {"id": "ceiling_lamp", "label": "Ceiling lamps", "category": "lighting"},
    {"id": "floor_lamp", "label": "Floor lamps", "category": "lighting"},
    {"id": "table_lamp", "label": "Table lamps", "category": "lighting"},
    {"id": "rug", "label": "Rugs", "category": "rugs"},
    {"id": "curtain", "label": "Curtains", "category": "textiles"},
    {"id": "throw_pillow", "label": "Throw pillows", "category": "textiles"},
    {"id": "blanket", "label": "Blankets", "category": "textiles"},
    {"id": "mirror", "label": "Mirrors", "category": "decor_accessories"},
    {"id": "wall_art", "label": "Wall art", "category": "decor_accessories"},
    {"id": "vase", "label": "Vases", "category": "decor_accessories"},
    {"id": "laminate_parquet", "label": "Laminate parquet", "category": "parquet"},
    {"id": "wood_parquet", "label": "Wood parquet", "category": "parquet"},
]

CATEGORY_IDS = frozenset(category["id"] for category in CATEGORIES)
PRODUCT_TYPE_IDS = frozenset(product_type["id"] for product_type in PRODUCT_TYPES)
