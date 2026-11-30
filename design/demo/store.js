// Stands in for backend/app/routes/favorites.py, entirely in the browser: same rules, same
// shapes, no server and no Supabase. State lives in localStorage so it survives a reload but
// never leaves this browser. This file is for the standalone demo only; the real app always
// computes costs and totals on the server (frontend/js/pages/favorites.js).

const ITEMS_KEY = "atelier-catalog-demo:favorites:v1";
const ROLE_KEY = "atelier-catalog-demo:role:v1";

function load(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}
function save(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* storage may be unavailable (private mode, quota); the demo still works for this load */
  }
}

let items = load(ITEMS_KEY, []);

const byId = (id) => items.find((item) => item.id === id);

export function listFavorites() {
  return items;
}

// Mirrors add_favorite: default quantity 1, no duplicate product per "project" (there is only
// one project in this demo).
export function addFavorite(productId) {
  if (items.some((item) => item.product_id === productId)) {
    return { error: "This product is already in your favorites." };
  }
  const row = {
    id: crypto.randomUUID(),
    product_id: productId,
    quantity: 1,
    approval_status: "pending",
    approved_at: null,
    created_at: new Date().toISOString(),
  };
  items = [...items, row];
  save(ITEMS_KEY, items);
  return { row };
}

export function removeFavorite(favoriteId) {
  items = items.filter((item) => item.id !== favoriteId);
  save(ITEMS_KEY, items);
}

// Mirrors update_quantity + the favorites_enforce_rules trigger: changing the quantity of an
// approved favorite returns it to pending.
export function setQuantity(favoriteId, quantity) {
  let statusReset = false;
  items = items.map((item) => {
    if (item.id !== favoriteId) return item;
    const changed = Number(item.quantity) !== Number(quantity);
    const wasApproved = item.approval_status === "approved";
    if (changed && wasApproved) statusReset = true;
    return {
      ...item,
      quantity,
      approval_status: changed && wasApproved ? "pending" : item.approval_status,
      approved_at: changed && wasApproved ? null : item.approved_at,
    };
  });
  save(ITEMS_KEY, items);
  return { row: byId(favoriteId), statusReset };
}

// Mirrors the optimistic check in approve_favorite/unapprove_favorite (PRD 10.3): approval
// applies to the quantity the caller currently sees.
function setApproval(favoriteId, expectedQuantity, approved) {
  const item = byId(favoriteId);
  if (!item) return { error: "Favorite not found." };
  if (Number(item.quantity) !== Number(expectedQuantity)) {
    return { error: "The quantity changed since you loaded this list. Please reload and try again." };
  }
  items = items.map((row) =>
    row.id === favoriteId
      ? { ...row, approval_status: approved ? "approved" : "pending", approved_at: approved ? new Date().toISOString() : null }
      : row,
  );
  save(ITEMS_KEY, items);
  return { row: byId(favoriteId) };
}
export const approveFavorite = (favoriteId, expectedQuantity) => setApproval(favoriteId, expectedQuantity, true);
export const unapproveFavorite = (favoriteId, expectedQuantity) => setApproval(favoriteId, expectedQuantity, false);

// Costs in integer cents throughout, like backend/app/routes/favorites.py's Decimal arithmetic,
// so repeated multiplication and summation never drifts the way plain floats can.
function lineCostCents(price, quantity) {
  const priceCents = Math.round(price * 100);
  const qtyHundredths = Math.round(quantity * 100); // quantity has at most 2 decimal places
  return Math.round((priceCents * qtyHundredths) / 100);
}

export function lineCost(product, quantity) {
  return lineCostCents(product.price, quantity) / 100;
}

export function totals(rows, productsById) {
  let allCents = 0;
  let approvedCents = 0;
  for (const row of rows) {
    const product = productsById.get(row.product_id);
    if (!product) continue;
    const cost = lineCostCents(product.price, row.quantity);
    allCents += cost;
    if (row.approval_status === "approved") approvedCents += cost;
  }
  return { all_favorites: allCents / 100, approved: approvedCents / 100 };
}

export function getRole() {
  const role = load(ROLE_KEY, "client");
  return role === "designer" ? "designer" : "client";
}
export function setRole(role) {
  save(ROLE_KEY, role === "designer" ? "designer" : "client");
}

export function resetDemo() {
  items = [];
  save(ITEMS_KEY, items);
}
