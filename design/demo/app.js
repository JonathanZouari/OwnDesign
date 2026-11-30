// Standalone catalog + favorites demo: the same UI and rules as frontend/products.html and
// frontend/favorites.html, but backed by store.js (localStorage) instead of the real API, so it
// runs with no backend and no sign-in. Reuses the real pure logic (products-logic.js) and DOM
// helpers (ui.js) as-is.
import * as L from "../../frontend/js/products-logic.js";
import { $, h, run, toast } from "../../frontend/js/ui.js";
import { PRODUCTS, CATEGORIES, PRODUCT_TYPES } from "./products-data.js";
import * as store from "./store.js";

const state = {
  products: PRODUCTS,
  byId: new Map(PRODUCTS.map((p) => [p.id, p])),
  categories: CATEGORIES,
  productTypes: PRODUCT_TYPES,
  filters: { search: "", category: "", productType: "", priceMin: "", priceMax: "" },
  compare: [],
  favorites: [],
  role: store.getRole(),
};

const icon = (name) => h("span", { class: "icon", "aria-hidden": "true" }, name);
const TABS = ["catalog", "favorites"];

// Demo-only: a simple illustration per category, shown instead of the one generic placeholder
// every product's own `image_url` points to (the real app keeps the single generic image, per
// the PRD; this is just a friendlier visual for browsing the demo).
const CATEGORY_IMAGE = Object.fromEntries(CATEGORIES.map((c) => [c.id, `img/category-${c.id}.svg`]));
const categoryImage = (product) => CATEGORY_IMAGE[product.category] ?? product.image_url;

// ---- shared state --------------------------------------------------------------------------------

function favoriteProductIds() {
  return new Set(state.favorites.map((item) => item.product_id));
}

function refreshFavorites() {
  state.favorites = store.listFavorites();
  $("#favorites-count").textContent = state.favorites.length ? `(${state.favorites.length})` : "";
}

// ---- tabs -----------------------------------------------------------------------------------------

function showTab(name, focus = false) {
  for (const tab of TABS) {
    const button = $(`#tab-${tab}`);
    const selected = tab === name;
    button.setAttribute("aria-selected", String(selected));
    button.tabIndex = selected ? 0 : -1;
    $(`#panel-${tab}`).hidden = !selected;
    if (selected && focus) button.focus();
  }
  if (name === "favorites") renderFavorites();
  history.replaceState(null, "", `#${name}`);
}

function initTabs() {
  for (const tab of TABS) $(`#tab-${tab}`).addEventListener("click", () => showTab(tab));
  $(".tablist").addEventListener("keydown", (event) => {
    const current = TABS.findIndex((tab) => $(`#tab-${tab}`).getAttribute("aria-selected") === "true");
    const next = { ArrowRight: current + 1, ArrowLeft: current - 1, Home: 0, End: TABS.length - 1 }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    showTab(TABS[(next + TABS.length) % TABS.length], true);
  });
  const wanted = location.hash.slice(1);
  showTab(TABS.includes(wanted) ? wanted : "catalog");
}

// ---- role switch (there is no real sign-in, so this stands in for "the client" vs "a designer") ---

function renderRole() {
  $("#role-client").setAttribute("aria-pressed", String(state.role === "client"));
  $("#role-designer").setAttribute("aria-pressed", String(state.role === "designer"));
  $("#role-note").textContent =
    state.role === "client"
      ? "Viewing as the client: you can approve or undo approval for any item. Changing a quantity returns an approved item to pending."
      : "Viewing as a designer: only the client can approve items. You can still add, remove and change quantities.";
  renderFavorites();
}

function initRoleSwitch() {
  $("#role-client").addEventListener("click", () => {
    state.role = "client";
    store.setRole("client");
    renderRole();
  });
  $("#role-designer").addEventListener("click", () => {
    state.role = "designer";
    store.setRole("designer");
    renderRole();
  });
  $("#reset-demo").addEventListener("click", () => {
    if (!confirm("Reset the demo? This clears every favorite saved in this browser.")) return;
    store.resetDemo();
    refreshFavorites();
    renderGrid();
    renderFavorites();
    toast("Demo data reset.");
  });
}

// ---- add to favorites, shared by the grid, the detail dialog and the compare dialog ----------------

function addToFavorites(product, button) {
  const { error } = store.addFavorite(product.id);
  if (error) {
    toast(error, "error");
    return;
  }
  refreshFavorites();
  toast(`${product.name} added to favorites.`);
  renderGrid();
  if (button) refreshFavoriteButton(button, product);
}

function favoriteButton(product) {
  const already = favoriteProductIds().has(product.id);
  const button = h(
    "button",
    {
      type: "button",
      class: already ? "" : "primary",
      disabled: already,
      "aria-label": already ? `${product.name} is already in favorites` : `Add ${product.name} to favorites`,
    },
    icon(already ? "check" : "favorite"),
    already ? "In favorites" : "Add to favorites",
  );
  if (!already) button.addEventListener("click", () => addToFavorites(product, button));
  return button;
}

function refreshFavoriteButton(button, product) {
  button.className = "";
  button.disabled = true;
  button.setAttribute("aria-label", `${product.name} is already in favorites`);
  button.replaceChildren(icon("check"), "In favorites");
}

// ---- comparison -------------------------------------------------------------------------------------

function compareButton(product) {
  const selected = state.compare.includes(product.id);
  return h(
    "button",
    {
      type: "button",
      class: "ghost",
      "aria-pressed": String(selected),
      "aria-label": selected ? `Remove ${product.name} from comparison` : `Add ${product.name} to comparison`,
      onclick: () => toggleCompare(product.id),
    },
    icon("compare_arrows"),
    selected ? "Comparing" : "Compare",
  );
}

function toggleCompare(productId) {
  const { selected, error } = L.toggleCompare(state.compare, productId, state.byId);
  state.compare = selected;
  if (error) toast(error, "error");
  renderGrid();
  renderCompareTray();
}

function renderCompareTray() {
  const tray = $("#compare-tray");
  tray.hidden = state.compare.length === 0;
  $("#compare-tray-count").textContent = `${state.compare.length} selected`;
  $("#compare-tray-open").disabled = !L.canCompare(state.compare);
}

function typeLabel(id) {
  return state.productTypes.find((t) => t.id === id)?.label ?? id;
}
function categoryLabel(id) {
  return state.categories.find((c) => c.id === id)?.label ?? id;
}

function openCompareDialog() {
  const products = state.compare.map((id) => state.byId.get(id)).filter(Boolean);
  $("#compare-hint").textContent = `Comparing ${products.length} ${typeLabel(products[0]?.product_type)} products.`;
  const table = $("#compare-table");
  table.replaceChildren(
    h("tr", {}, h("th", { scope: "col" }, h("span", { class: "sr-only" }, "Attribute")), ...products.map((p) => h("th", { scope: "col" }, p.name))),
    h("tr", {}, h("td", {}), ...products.map((p) => h("td", {}, h("img", { class: "compare-thumb", src: categoryImage(p), alt: "", loading: "lazy" })))),
    h("tr", {}, h("th", { scope: "row" }, "Price"), ...products.map((p) => h("td", { class: "mono" }, L.formatPrice(p)))),
    h("tr", {}, h("th", { scope: "row" }, "Dimensions"), ...products.map((p) => h("td", {}, L.formatDimensions(p.dimensions)))),
    h("tr", {}, h("th", { scope: "row" }, "Color"), ...products.map((p) => h("td", {}, p.color))),
    h("tr", {}, h("th", { scope: "row" }, "Material"), ...products.map((p) => h("td", {}, p.material))),
    h("tr", {}, h("th", { scope: "row" }, "Description"), ...products.map((p) => h("td", {}, p.description))),
    h("tr", {}, h("td", {}), ...products.map((p) => h("td", {}, favoriteButton(p)))),
  );
  $("#compare-dialog").showModal();
}

// ---- product detail dialog -------------------------------------------------------------------------

function openDetail(product) {
  $("#detail-body").replaceChildren(
    h("h2", { id: "detail-title" }, product.name),
    h("img", { class: "detail-image", src: categoryImage(product), alt: "", loading: "lazy" }),
    h("p", { class: "chip" }, `${categoryLabel(product.category)} · ${typeLabel(product.product_type)}`),
    h("p", { class: "mono" }, L.formatPrice(product)),
    h(
      "dl",
      { class: "detail-facts" },
      h("div", {}, h("dt", {}, "Dimensions"), h("dd", {}, L.formatDimensions(product.dimensions) || "—")),
      h("div", {}, h("dt", {}, "Color"), h("dd", {}, product.color)),
      h("div", {}, h("dt", {}, "Material"), h("dd", {}, product.material)),
    ),
    h("p", {}, product.description),
  );
  const favoriteBtn = favoriteButton(product);
  $("#detail-favorite").replaceWith(favoriteBtn);
  favoriteBtn.id = "detail-favorite";
  const compareBtn = $("#detail-compare");
  const refreshCompareLabel = () => {
    const selected = state.compare.includes(product.id);
    compareBtn.setAttribute("aria-pressed", String(selected));
    compareBtn.textContent = selected ? "Remove from comparison" : "Add to comparison";
  };
  compareBtn.onclick = () => {
    toggleCompare(product.id);
    refreshCompareLabel();
  };
  refreshCompareLabel();
  $("#detail-dialog").showModal();
}

// ---- grid, search and filters -----------------------------------------------------------------------

function productCard(product) {
  return h(
    "li",
    { class: "product-card" },
    h(
      "button",
      { type: "button", class: "ghost product-card-open", "aria-label": `View details for ${product.name}`, onclick: () => openDetail(product) },
      h("img", { src: categoryImage(product), alt: "", loading: "lazy" }),
    ),
    h(
      "div",
      { class: "product-card-body" },
      h("button", { type: "button", class: "link product-card-title", onclick: () => openDetail(product) }, product.name),
      h("p", { class: "chip" }, `${categoryLabel(product.category)} · ${typeLabel(product.product_type)}`),
      h("p", { class: "mono" }, L.formatPrice(product)),
      h("div", { class: "product-card-actions" }, favoriteButton(product), compareButton(product)),
    ),
  );
}

function renderGrid() {
  const results = L.filterProducts(state.products, {
    search: state.filters.search,
    category: state.filters.category,
    productType: state.filters.productType,
    priceMin: state.filters.priceMin,
    priceMax: state.filters.priceMax,
  });
  $("#result-count").textContent = `${results.length} of ${state.products.length} products`;
  $("#no-results").hidden = results.length > 0;
  $("#product-grid").hidden = results.length === 0;
  $("#product-grid").replaceChildren(...results.map(productCard));
}

function renderTypeOptions() {
  const select = $("#filter-type");
  const current = state.filters.productType;
  const types = L.typesForCategory(state.productTypes, state.filters.category);
  select.replaceChildren(h("option", { value: "" }, "All types"), ...types.map((t) => h("option", { value: t.id }, t.label)));
  select.value = types.some((t) => t.id === current) ? current : "";
  state.filters.productType = select.value;
}

// Price range slider: two overlapping <input type="range"> sharing one visual track (PRD 9.2's
// min/max filter, as a slider instead of two number fields). Bounds come from the catalog itself.
const PRICE_MIN = 0;
const PRICE_MAX = Math.ceil(Math.max(...state.products.map((p) => p.price)) / 100) * 100;
const PRICE_STEP = 10;

function renderPriceSlider() {
  const minInput = $("#price-min-range");
  const maxInput = $("#price-max-range");
  const minPct = ((state.filters.priceMin - PRICE_MIN) / (PRICE_MAX - PRICE_MIN)) * 100;
  const maxPct = ((state.filters.priceMax - PRICE_MIN) / (PRICE_MAX - PRICE_MIN)) * 100;
  minInput.value = state.filters.priceMin;
  maxInput.value = state.filters.priceMax;
  $("#price-slider-fill").style.left = `${minPct}%`;
  $("#price-slider-fill").style.right = `${100 - maxPct}%`;
  $("#price-min-label").textContent = L.formatMoney(state.filters.priceMin);
  $("#price-max-label").textContent = state.filters.priceMax >= PRICE_MAX ? `${L.formatMoney(state.filters.priceMax)}+` : L.formatMoney(state.filters.priceMax);
}

function initPriceSlider() {
  for (const input of [$("#price-min-range"), $("#price-max-range")]) {
    Object.assign(input, { min: PRICE_MIN, max: PRICE_MAX, step: PRICE_STEP });
  }
  $("#price-min-range").addEventListener("input", (event) => {
    state.filters.priceMin = Math.min(Number(event.target.value), state.filters.priceMax - PRICE_STEP);
    renderPriceSlider();
    renderGrid();
  });
  $("#price-max-range").addEventListener("input", (event) => {
    state.filters.priceMax = Math.max(Number(event.target.value), state.filters.priceMin + PRICE_STEP);
    renderPriceSlider();
    renderGrid();
  });
}

function clearFilters() {
  state.filters = { search: "", category: "", productType: "", priceMin: PRICE_MIN, priceMax: PRICE_MAX };
  $("#search").value = "";
  $("#filter-category").value = "";
  renderPriceSlider();
  renderTypeOptions();
  renderGrid();
}

function initFilters() {
  $("#filter-category").replaceChildren(h("option", { value: "" }, "All categories"), ...state.categories.map((c) => h("option", { value: c.id }, c.label)));
  renderTypeOptions();
  state.filters.priceMin = PRICE_MIN;
  state.filters.priceMax = PRICE_MAX;
  initPriceSlider();
  renderPriceSlider();

  $("#search").addEventListener("input", (event) => {
    state.filters.search = event.target.value;
    renderGrid();
  });
  $("#filter-category").addEventListener("change", (event) => {
    state.filters.category = event.target.value;
    renderTypeOptions();
    renderGrid();
  });
  $("#filter-type").addEventListener("change", (event) => {
    state.filters.productType = event.target.value;
    renderGrid();
  });
  $("#clear-filters").addEventListener("click", clearFilters);
  $("#no-results-clear").addEventListener("click", clearFilters);
}

function initDialogs() {
  $("#detail-close").addEventListener("click", () => $("#detail-dialog").close());
  $("#compare-tray-open").addEventListener("click", openCompareDialog);
  $("#compare-tray-clear").addEventListener("click", () => {
    state.compare = [];
    renderGrid();
    renderCompareTray();
  });
  $("#compare-clear").addEventListener("click", () => {
    state.compare = [];
    $("#compare-dialog").close();
    renderGrid();
    renderCompareTray();
  });
  $("#compare-close").addEventListener("click", () => $("#compare-dialog").close());
}

// ---- favorites tab ------------------------------------------------------------------------------------

function statusChip(status) {
  const approved = status === "approved";
  return h("span", { class: `chip ${approved ? "ok" : "caution"}` }, icon(approved ? "check_circle" : "hourglass_empty"), approved ? "Approved" : "Pending approval");
}

function removeFavoriteRow(item) {
  const product = state.byId.get(item.product_id);
  if (!confirm(`Remove "${product?.name ?? "this product"}" from favorites? This cannot be undone.`)) return;
  store.removeFavorite(item.id);
  refreshFavorites();
  renderGrid();
  renderFavorites();
  toast(`${product?.name ?? "Item"} removed from favorites.`);
}

function setApprovalRow(item, approve) {
  const result = approve ? store.approveFavorite(item.id, item.quantity) : store.unapproveFavorite(item.id, item.quantity);
  if (result.error) {
    toast(result.error, "error");
    return;
  }
  refreshFavorites();
  renderFavorites();
  const product = state.byId.get(item.product_id);
  toast(approve ? `${product?.name ?? "Item"} approved.` : `Approval removed for ${product?.name ?? "item"}.`);
}

function saveQuantityRow(item, input, status, button) {
  if (button.disabled) return;
  const product = state.byId.get(item.product_id);
  const { value, error } = L.validateQuantity(input.value, product?.price_unit);
  if (error) {
    status.textContent = error;
    status.classList.add("error");
    return;
  }
  button.disabled = true;
  status.textContent = "Working…";
  status.classList.remove("error");
  const wasApproved = item.approval_status === "approved";
  const { statusReset } = store.setQuantity(item.id, value);
  refreshFavorites();
  renderFavorites();
  toast(wasApproved && statusReset ? `Quantity updated. ${product?.name ?? "This item"} needs the client's approval again.` : `Quantity updated for ${product?.name ?? "item"}.`);
  button.disabled = false;
}

function favoriteRow(item) {
  const product = state.byId.get(item.product_id);
  if (!product) return null;
  const step = product.price_unit === "sqm" ? "0.01" : "1";
  const input = h("input", { type: "number", min: "0.01", step, value: String(item.quantity), "aria-label": `Quantity for ${product.name}, in ${L.UNIT_LABEL[product.price_unit]}` });
  const status = h("p", { class: "status small", role: "status", "aria-live": "polite" });
  const saveButton = h("button", { type: "button", class: "ghost" }, "Update");
  saveButton.addEventListener("click", () => saveQuantityRow(item, input, status, saveButton));
  input.addEventListener("keydown", (event) => {
    if (event.key === "Enter") {
      event.preventDefault();
      saveQuantityRow(item, input, status, saveButton);
    }
  });

  const removeButton = h("button", { type: "button", class: "danger ghost", "aria-label": `Remove ${product.name} from favorites` }, icon("delete"));
  removeButton.addEventListener("click", () => removeFavoriteRow(item));

  const approvalControl = (() => {
    if (state.role !== "client") return null;
    const approved = item.approval_status === "approved";
    const button = h("button", { type: "button", class: "ghost" }, approved ? "Undo approval" : "Approve");
    button.addEventListener("click", () => setApprovalRow(item, !approved));
    return button;
  })();

  return h(
    "tr",
    {},
    h("td", {}, h("div", { class: "favorite-product" }, h("img", { src: categoryImage(product), alt: "", loading: "lazy" }), h("div", {}, h("strong", {}, product.name), h("p", { class: "chip" }, product.product_type.replaceAll("_", " "))))),
    h("td", { class: "mono" }, L.formatPrice(product)),
    h("td", {}, h("div", { class: "qty-cell" }, input, saveButton, status)),
    h("td", { class: "mono" }, L.formatMoney(store.lineCost(product, item.quantity))),
    h("td", {}, statusChip(item.approval_status)),
    h("td", {}, h("div", { class: "row-actions" }, approvalControl, removeButton)),
  );
}

function renderFavorites() {
  $("#list-status").textContent = "";
  const empty = state.favorites.length === 0;
  $("#empty").hidden = !empty;
  $("#list-body").hidden = empty;
  if (empty) return;
  $("#favorites-rows").replaceChildren(...state.favorites.map(favoriteRow).filter(Boolean));
  const t = store.totals(state.favorites, state.byId);
  $("#total-all").textContent = L.formatMoney(t.all_favorites);
  $("#total-approved").textContent = L.formatMoney(t.approved);
}

// ---- start --------------------------------------------------------------------------------------------

run(async () => {
  refreshFavorites();
  initFilters();
  initDialogs();
  initTabs();
  initRoleSwitch();
  renderRole();
  renderGrid();
  renderCompareTray();
});
