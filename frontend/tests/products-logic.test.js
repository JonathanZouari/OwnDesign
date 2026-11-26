import assert from "node:assert/strict";
import { test } from "node:test";
import * as L from "../js/products-logic.js";

const PRODUCTS = [
  { id: "sofa-01", category: "furniture", product_type: "sofa", name: "Harlow 3-Seat Sofa", price: 2400, price_unit: "unit", color: "Oatmeal beige", material: "Linen upholstery", description: "A relaxed sofa." },
  { id: "sofa-02", category: "furniture", product_type: "sofa", name: "Linden Loveseat", price: 1899, price_unit: "unit", color: "Ivory white", material: "Boucle fabric", description: "A compact loveseat." },
  { id: "lamp-01", category: "lighting", product_type: "table_lamp", name: "Dune Ceramic Lamp", price: 180, price_unit: "unit", color: "Sand beige", material: "Ceramic", description: "A ceramic table lamp." },
  { id: "parquet-01", category: "parquet", product_type: "wood_parquet", name: "Essential Oak Parquet", price: 120, price_unit: "sqm", color: "Natural oak", material: "Solid oak", description: "Entry-level oak parquet." },
];
const BY_ID = new Map(PRODUCTS.map((p) => [p.id, p]));

// ---- search and filters ------------------------------------------------------------------------

test("matchesSearch matches across name, category, type, color, material and description", () => {
  assert.equal(L.matchesSearch(PRODUCTS[0], "harlow"), true);
  assert.equal(L.matchesSearch(PRODUCTS[0], "FURNITURE"), true);
  assert.equal(L.matchesSearch(PRODUCTS[0], "linen"), true);
  assert.equal(L.matchesSearch(PRODUCTS[0], "relaxed"), true);
  assert.equal(L.matchesSearch(PRODUCTS[0], "mirror"), false);
  assert.equal(L.matchesSearch(PRODUCTS[0], ""), true);
  assert.equal(L.matchesSearch(PRODUCTS[0], "   "), true);
});

test("matchesFilters narrows by category, type and price range", () => {
  assert.equal(L.matchesFilters(PRODUCTS[0], { category: "furniture" }), true);
  assert.equal(L.matchesFilters(PRODUCTS[0], { category: "lighting" }), false);
  assert.equal(L.matchesFilters(PRODUCTS[0], { productType: "sofa" }), true);
  assert.equal(L.matchesFilters(PRODUCTS[0], { productType: "armchair" }), false);
  assert.equal(L.matchesFilters(PRODUCTS[0], { priceMin: 2000, priceMax: 3000 }), true);
  assert.equal(L.matchesFilters(PRODUCTS[0], { priceMin: 2500 }), false);
  assert.equal(L.matchesFilters(PRODUCTS[0], { priceMax: 2000 }), false);
  assert.equal(L.matchesFilters(PRODUCTS[0], {}), true);
});

test("filterProducts combines free text with category/type/price filters", () => {
  const result = L.filterProducts(PRODUCTS, { search: "sofa", priceMax: 2000 });
  assert.deepEqual(result.map((p) => p.id), ["sofa-02"]);
});

test("priceRangeError rejects negative bounds and min greater than max", () => {
  assert.equal(L.priceRangeError("", ""), null);
  assert.equal(L.priceRangeError("100", "500"), null);
  assert.equal(L.priceRangeError("-1", ""), "Minimum price cannot be negative.");
  assert.equal(L.priceRangeError("", "-1"), "Maximum price cannot be negative.");
  assert.equal(L.priceRangeError("500", "100"), "Minimum price cannot be greater than maximum price.");
  assert.equal(L.priceRangeError("100", "100"), null);
});

test("typesForCategory filters by category, or returns everything with no category", () => {
  const types = [{ id: "sofa", category: "furniture" }, { id: "rug", category: "rugs" }];
  assert.deepEqual(L.typesForCategory(types, "furniture"), [types[0]]);
  assert.deepEqual(L.typesForCategory(types, ""), types);
});

// ---- comparison ---------------------------------------------------------------------------------

test("toggleCompare adds and removes products", () => {
  let result = L.toggleCompare([], "sofa-01", BY_ID);
  assert.deepEqual(result, { selected: ["sofa-01"], error: null });
  result = L.toggleCompare(result.selected, "sofa-01", BY_ID);
  assert.deepEqual(result, { selected: [], error: null });
});

test("toggleCompare rejects a different product type with a message, selection unchanged", () => {
  const result = L.toggleCompare(["sofa-01"], "lamp-01", BY_ID);
  assert.deepEqual(result.selected, ["sofa-01"]);
  assert.match(result.error, /same type/);
});

test("toggleCompare allows up to four of the same type and then refuses a fifth", () => {
  const byId = new Map([
    ["a", { id: "a", product_type: "sofa" }],
    ["b", { id: "b", product_type: "sofa" }],
    ["c", { id: "c", product_type: "sofa" }],
    ["d", { id: "d", product_type: "sofa" }],
    ["e", { id: "e", product_type: "sofa" }],
  ]);
  let selected = [];
  for (const id of ["a", "b", "c", "d"]) {
    const result = L.toggleCompare(selected, id, byId);
    assert.equal(result.error, null);
    selected = result.selected;
  }
  assert.equal(selected.length, 4);
  const fifth = L.toggleCompare(selected, "e", byId);
  assert.deepEqual(fifth.selected, selected);
  assert.match(fifth.error, /at most 4/);
});

test("canCompare needs at least two selected products", () => {
  assert.equal(L.canCompare([]), false);
  assert.equal(L.canCompare(["a"]), false);
  assert.equal(L.canCompare(["a", "b"]), true);
});

// ---- quantity validation -------------------------------------------------------------------------

test("validateQuantity requires a whole number for a unit-priced product", () => {
  assert.deepEqual(L.validateQuantity("3", "unit"), { value: 3 });
  assert.equal(L.validateQuantity("0", "unit").error, "Quantity must be greater than zero.");
  assert.equal(L.validateQuantity("-1", "unit").error, "Quantity must be greater than zero.");
  assert.equal(L.validateQuantity("abc", "unit").error, "Quantity must be a number.");
  assert.equal(L.validateQuantity("1.5", "unit").error, "Quantity must be a whole number for this product.");
  assert.equal(L.validateQuantity("", "unit").error, "Enter a quantity.");
});

test("validateQuantity allows up to two decimals for an sqm product", () => {
  assert.deepEqual(L.validateQuantity("20", "sqm"), { value: 20 });
  assert.deepEqual(L.validateQuantity("20.25", "sqm"), { value: 20.25 });
  assert.equal(L.validateQuantity("20.255", "sqm").error, "Quantity accepts at most two decimal places.");
  assert.equal(L.validateQuantity("0", "sqm").error, "Quantity must be greater than zero.");
  assert.equal(L.validateQuantity("abc", "sqm").error, "Quantity must be a number.");
});

// ---- display --------------------------------------------------------------------------------------

test("formatPrice shows the unit or square-metre label", () => {
  assert.equal(L.formatPrice(PRODUCTS[0]), "₪2,400.00 / unit");
  assert.equal(L.formatPrice(PRODUCTS[3]), "₪120.00 / m²");
});

test("formatDimensions shows only the keys present, in a fixed order", () => {
  assert.equal(L.formatDimensions({ width_cm: 220, depth_cm: 95, height_cm: 85 }), "Width 220 cm · Depth 95 cm · Height 85 cm");
  assert.equal(L.formatDimensions({ length_cm: 200, width_cm: 140 }), "Length 200 cm · Width 140 cm");
  assert.equal(L.formatDimensions({ diameter_cm: 20, height_cm: 45 }), "Diameter 20 cm · Height 45 cm");
  assert.equal(L.formatDimensions({}), "");
  assert.equal(L.formatDimensions(null), "");
});
