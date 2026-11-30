// Pure helpers for the product catalog and favorites pages (PRD sections 8-11). No DOM, no
// network: search, filtering, the price range and same-type comparison are all client-side,
// and quantity limits mirror backend/app/schemas.py so a mistake is reported before the request
// is sent. Costs and totals are never recomputed here: GET .../favorites already returns the
// server's `cost` per item and `totals`, which stay the single source of truth.

export const MAX_COMPARE = 4;
export const MIN_COMPARE = 2;

const haystack = (product) => [product.name, product.category, product.product_type, product.color, product.material, product.description].join(" \u0000 ").toLowerCase();

// ---- search and filters ----------------------------------------------------------------------------

export function matchesSearch(product, query) {
  const text = String(query ?? "").trim().toLowerCase();
  return text === "" || haystack(product).includes(text);
}

// `filters`: { category, productType, priceMin, priceMax } - any of them may be empty/null.
export function matchesFilters(product, filters = {}) {
  const { category, productType, priceMin, priceMax } = filters;
  if (category && product.category !== category) return false;
  if (productType && product.product_type !== productType) return false;
  if (priceMin != null && product.price < priceMin) return false;
  if (priceMax != null && product.price > priceMax) return false;
  return true;
}

export function filterProducts(products, { search = "", ...filters } = {}) {
  return products.filter((product) => matchesSearch(product, search) && matchesFilters(product, filters));
}

// Price range validity (PRD 9.2): neither bound negative, min not greater than max. Returns an
// error message for the user, or null when the range (each bound optional) may be applied.
export function priceRangeError(min, max) {
  const lo = min === "" || min == null ? null : Number(min);
  const hi = max === "" || max == null ? null : Number(max);
  if (lo != null && (!Number.isFinite(lo) || lo < 0)) return "Minimum price cannot be negative.";
  if (hi != null && (!Number.isFinite(hi) || hi < 0)) return "Maximum price cannot be negative.";
  if (lo != null && hi != null && lo > hi) return "Minimum price cannot be greater than maximum price.";
  return null;
}

// Product types that belong to the chosen category, or all types when no category is chosen.
export const typesForCategory = (productTypes, category) => (category ? productTypes.filter((t) => t.category === category) : productTypes);

// ---- comparison (PRD 8.4: 2-4 products of the same product_type, temporary, in-memory) -------------

// Adds or removes `productId` from the current compare selection. Returns { selected, error }:
// selected is always the list to use next (unchanged on error); error is a message for the user
// or null. Removing is always allowed; adding is refused past MAX_COMPARE or across product types.
export function toggleCompare(selected, productId, productsById) {
  if (selected.includes(productId)) {
    return { selected: selected.filter((id) => id !== productId), error: null };
  }
  const product = productsById.get(productId);
  if (!product) return { selected, error: "That product is no longer available." };
  if (selected.length >= MAX_COMPARE) {
    return { selected, error: `You can compare at most ${MAX_COMPARE} products at a time.` };
  }
  const firstType = selected.length ? productsById.get(selected[0])?.product_type : null;
  if (firstType && product.product_type !== firstType) {
    return { selected, error: "You can only compare products of the same type. Clear the comparison to start a new one." };
  }
  return { selected: [...selected, productId], error: null };
}

export const canCompare = (selected) => selected.length >= MIN_COMPARE;

// ---- quantities (PRD 11.1): a whole number for a unit-priced product, up to two decimal places
// for an area-priced (sqm) one. Neither zero, negative nor non-numeric. ----------------------------

export function validateQuantity(raw, priceUnit) {
  const text = String(raw ?? "").trim();
  if (text === "") return { error: "Enter a quantity." };
  const value = Number(text);
  if (!Number.isFinite(value)) return { error: "Quantity must be a number." };
  if (value <= 0) return { error: "Quantity must be greater than zero." };
  if (priceUnit === "unit" && !Number.isInteger(value)) return { error: "Quantity must be a whole number for this product." };
  if (priceUnit === "sqm" && Math.round(value * 100) / 100 !== value) return { error: "Quantity accepts at most two decimal places." };
  return { value };
}

// ---- display ----------------------------------------------------------------------------------------

export const UNIT_LABEL = { unit: "unit", sqm: "m²" };

const money = new Intl.NumberFormat("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export const formatMoney = (amount) => `₪${money.format(amount)}`;

export const formatPrice = (product) => `${formatMoney(product.price)} / ${UNIT_LABEL[product.price_unit] ?? product.price_unit}`;

// `dimensions` keys vary by product type (see the products migration); whichever keys are
// present are shown, in a fixed, readable order, and a field that does not apply is simply
// absent rather than shown blank (PRD 7.1).
const DIMENSION_LABELS = [
  ["length_cm", "Length"],
  ["width_cm", "Width"],
  ["depth_cm", "Depth"],
  ["diameter_cm", "Diameter"],
  ["height_cm", "Height"],
  ["plank_length_cm", "Plank length"],
  ["plank_width_cm", "Plank width"],
];

export function formatDimensions(dimensions) {
  if (!dimensions) return "";
  return DIMENSION_LABELS.filter(([key]) => dimensions[key] != null)
    .map(([key, label]) => `${label} ${dimensions[key]} cm`)
    .join(" · ");
}
