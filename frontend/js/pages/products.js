// Product catalog for one saved project (?project=<id>): search, filters, product detail and
// comparison. Everything shown comes from the API; adding to favorites is the only write this
// page performs (favorites.html owns quantities, approval and totals).
import { api, requireSession, signOut } from "../api.js";
import * as L from "../products-logic.js";
import { $, h, run, showStudio, toast } from "../ui.js";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const requested = new URLSearchParams(location.search).get("project");
const projectId = UUID.test(requested ?? "") ? requested : null;
const base = `/v1/projects/${encodeURIComponent(projectId)}`;

const state = {
  products: [],
  byId: new Map(),
  categories: [],
  productTypes: [],
  favoriteProductIds: new Set(),
  filters: { search: "", category: "", productType: "", priceMin: "", priceMax: "" },
  compare: [],
};

const icon = (name) => h("span", { class: "icon", "aria-hidden": "true" }, name);
const categoryLabel = (id) => state.categories.find((c) => c.id === id)?.label ?? id;
const typeLabel = (id) => state.productTypes.find((t) => t.id === id)?.label ?? id;

function setFavoritesCount() {
  $("#nav-favorites-count").textContent = state.favoriteProductIds.size ? `(${state.favoriteProductIds.size})` : "";
}

// ---- add to favorites, shared by the grid, the detail dialog and the compare dialog --------------

async function addToFavorites(product, button) {
  if (state.favoriteProductIds.has(product.id)) return;
  await api(`${base}/favorites`, { method: "POST", body: { product_id: product.id } });
  state.favoriteProductIds.add(product.id);
  setFavoritesCount();
  toast(`${product.name} added to favorites.`);
  renderGrid();
  if (button) refreshFavoriteButton(button, product);
}

function favoriteButton(product) {
  const already = state.favoriteProductIds.has(product.id);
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
  if (!already) {
    button.addEventListener("click", async () => {
      button.disabled = true;
      try {
        await addToFavorites(product, button); // leaves the button disabled on success (now "In favorites")
      } catch (error) {
        button.disabled = false;
        toast(error.message || "Something went wrong.", "error");
      }
    });
  }
  return button;
}

function refreshFavoriteButton(button, product) {
  button.className = "";
  button.disabled = true;
  button.setAttribute("aria-label", `${product.name} is already in favorites`);
  button.replaceChildren(icon("check"), "In favorites");
}

// ---- comparison (PRD 8.4): 2-4 products of the same type, temporary, in-memory -------------------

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

function openCompareDialog() {
  const products = state.compare.map((id) => state.byId.get(id)).filter(Boolean);
  $("#compare-hint").textContent = `Comparing ${products.length} ${typeLabel(products[0]?.product_type)} products.`;
  const table = $("#compare-table");
  table.replaceChildren(
    h(
      "tr",
      {},
      h("th", { scope: "col" }, h("span", { class: "sr-only" }, "Attribute")),
      ...products.map((product) => h("th", { scope: "col" }, product.name)),
    ),
    h("tr", {}, h("td", {}), ...products.map((product) => h("td", {}, h("img", { class: "compare-thumb", src: product.image_url, alt: "", loading: "lazy" })))),
    h("tr", {}, h("th", { scope: "row" }, "Price"), ...products.map((product) => h("td", { class: "mono" }, L.formatPrice(product)))),
    h("tr", {}, h("th", { scope: "row" }, "Dimensions"), ...products.map((product) => h("td", {}, L.formatDimensions(product.dimensions)))),
    h("tr", {}, h("th", { scope: "row" }, "Color"), ...products.map((product) => h("td", {}, product.color))),
    h("tr", {}, h("th", { scope: "row" }, "Material"), ...products.map((product) => h("td", {}, product.material))),
    h("tr", {}, h("th", { scope: "row" }, "Description"), ...products.map((product) => h("td", {}, product.description))),
    h(
      "tr",
      {},
      h("td", {}),
      ...products.map((product) => h("td", {}, favoriteButton(product))),
    ),
  );
  $("#compare-dialog").showModal();
}

// ---- product detail dialog -------------------------------------------------------------------------

function openDetail(product) {
  $("#detail-dialog").setAttribute("aria-labelledby", "detail-title");
  $("#detail-body").replaceChildren(
    h("h2", { id: "detail-title" }, product.name),
    h("img", { class: "detail-image", src: product.image_url, alt: "", loading: "lazy" }),
    h("p", { class: "chip" }, `${categoryLabel(product.category)} · ${typeLabel(product.product_type)}`),
    h("p", { class: "mono" }, L.formatPrice(product)),
    h("dl", { class: "detail-facts" },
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
  const card = h(
    "li",
    { class: "product-card" },
    h(
      "button",
      { type: "button", class: "ghost product-card-open", "aria-label": `View details for ${product.name}`, onclick: () => openDetail(product) },
      h("img", { src: product.image_url, alt: "", loading: "lazy" }),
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
  return card;
}

function renderGrid() {
  const error = L.priceRangeError(state.filters.priceMin, state.filters.priceMax);
  $("#filter-status").textContent = error ?? "";
  $("#filter-status").classList.toggle("error", Boolean(error));
  const priceMin = !error && state.filters.priceMin !== "" ? Number(state.filters.priceMin) : null;
  const priceMax = !error && state.filters.priceMax !== "" ? Number(state.filters.priceMax) : null;
  const results = L.filterProducts(state.products, {
    search: state.filters.search,
    category: state.filters.category,
    productType: state.filters.productType,
    priceMin,
    priceMax,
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

function clearFilters() {
  state.filters = { search: "", category: "", productType: "", priceMin: "", priceMax: "" };
  $("#search").value = "";
  $("#filter-category").value = "";
  $("#price-min").value = "";
  $("#price-max").value = "";
  renderTypeOptions();
  renderGrid();
}

function initFilters() {
  $("#filter-category").replaceChildren(
    h("option", { value: "" }, "All categories"),
    ...state.categories.map((c) => h("option", { value: c.id }, c.label)),
  );
  renderTypeOptions();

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
  $("#price-min").addEventListener("input", (event) => {
    state.filters.priceMin = event.target.value;
    renderGrid();
  });
  $("#price-max").addEventListener("input", (event) => {
    state.filters.priceMax = event.target.value;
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

// ---- start --------------------------------------------------------------------------------------------

run(async () => {
  if (!projectId) return location.replace("projects.html");
  await requireSession();
  $("#sign-out").addEventListener("click", signOut);

  const [project, catalog, favorites] = await Promise.all([api(base), api("/v1/products"), api(`${base}/favorites`)]);
  state.products = catalog.products;
  state.byId = new Map(state.products.map((p) => [p.id, p]));
  state.categories = catalog.categories;
  state.productTypes = catalog.product_types;
  state.favoriteProductIds = new Set(favorites.items.map((item) => item.product_id));

  const query = `?project=${encodeURIComponent(projectId)}`;
  document.title = `${project.name} · Products`;
  $("#project-name").textContent = project.name;
  $("#crumb-name").textContent = project.name;
  showStudio(project.studio.name);
  $("#nav-projects").href = project.my_role === "designer" ? "studio.html" : "projects.html";
  for (const page of ["editor", "design", "consultant", "favorites"]) $(`#nav-${page}`).href = `${page}.html${query}`;

  setFavoritesCount();
  initFilters();
  initDialogs();
  renderGrid();
  renderCompareTray();
  $("#products").hidden = false;
});
