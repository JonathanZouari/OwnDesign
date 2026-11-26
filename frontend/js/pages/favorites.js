// Shared project favorites (?project=<id>): quantities, client approval and cost totals.
// Costs and totals are never computed here: they always come straight from the API.
import { api, requireSession, signOut } from "../api.js";
import * as L from "../products-logic.js";
import { $, h, run, showStudio, toast } from "../ui.js";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const requested = new URLSearchParams(location.search).get("project");
const projectId = UUID.test(requested ?? "") ? requested : null;
const base = `/v1/projects/${encodeURIComponent(projectId)}`;
const favoritesUrl = (suffix = "") => `${base}/favorites${suffix}`;

const state = { items: [], totals: { all_favorites: 0, approved: 0 }, isClient: false };

const icon = (name) => h("span", { class: "icon", "aria-hidden": "true" }, name);

async function reload() {
  const data = await api(favoritesUrl());
  state.items = data.items;
  state.totals = data.totals;
  render();
}

function statusChip(status) {
  const approved = status === "approved";
  return h("span", { class: `chip ${approved ? "ok" : "caution"}` }, icon(approved ? "check_circle" : "hourglass_empty"), approved ? "Approved" : "Pending approval");
}

// ---- row actions ----------------------------------------------------------------------------------

async function removeItem(item, button) {
  const name = item.product.name;
  if (!confirm(`Remove "${name}" from favorites? This cannot be undone.`)) return;
  button.disabled = true;
  try {
    await api(favoritesUrl(`/${encodeURIComponent(item.id)}`), { method: "DELETE" });
    toast(`${name} removed from favorites.`);
    await reload();
  } catch (error) {
    button.disabled = false;
    toast(error.message || "Something went wrong.", "error");
  }
}

async function setApproval(item, approve, button) {
  button.disabled = true;
  try {
    await api(favoritesUrl(`/${encodeURIComponent(item.id)}/${approve ? "approve" : "unapprove"}`), {
      method: "POST",
      body: { expected_quantity: item.quantity },
    });
    toast(approve ? `${item.product.name} approved.` : `Approval removed for ${item.product.name}.`);
    await reload();
  } catch (error) {
    button.disabled = false;
    toast(error.message === undefined ? "Something went wrong." : error.message, "error");
  }
}

function saveQuantity(item, input, status, button) {
  if (button.disabled) return; // a save for this row is already in flight (e.g. a repeated Enter key)
  const { value, error } = L.validateQuantity(input.value, item.product.price_unit);
  if (error) {
    status.textContent = error;
    status.classList.add("error");
    return;
  }
  button.disabled = true;
  status.textContent = "Working…";
  status.classList.remove("error");
  const wasApproved = item.approval_status === "approved";
  api(favoritesUrl(`/${encodeURIComponent(item.id)}`), { method: "PUT", body: { quantity: value } })
    .then((updated) => {
      toast(wasApproved && updated.status_reset ? `Quantity updated. ${item.product.name} needs the client's approval again.` : `Quantity updated for ${item.product.name}.`);
      return reload();
    })
    .catch((error) => {
      status.textContent = error.message || "Something went wrong.";
      status.classList.add("error");
      button.disabled = false;
    });
}

// ---- render -----------------------------------------------------------------------------------------

function favoriteRow(item) {
  const product = item.product;
  const step = product.price_unit === "sqm" ? "0.01" : "1";
  const input = h("input", { type: "number", min: "0.01", step, value: String(item.quantity), "aria-label": `Quantity for ${product.name}, in ${L.UNIT_LABEL[product.price_unit]}` });
  const status = h("p", { class: "status small", role: "status", "aria-live": "polite" });
  const saveButton = h("button", { type: "button", class: "ghost" }, "Update");
  saveButton.addEventListener("click", () => saveQuantity(item, input, status, saveButton));
  input.addEventListener("keydown", (event) => {
    if (event.key === "Enter") {
      event.preventDefault();
      saveQuantity(item, input, status, saveButton);
    }
  });

  const removeButton = h("button", { type: "button", class: "danger ghost", "aria-label": `Remove ${product.name} from favorites` }, icon("delete"));
  removeButton.addEventListener("click", () => removeItem(item, removeButton));

  const approvalControl = (() => {
    if (!state.isClient) return null;
    const approved = item.approval_status === "approved";
    const button = h("button", { type: "button", class: "ghost" }, approved ? "Undo approval" : "Approve");
    button.addEventListener("click", () => setApproval(item, !approved, button));
    return button;
  })();

  return h(
    "tr",
    {},
    h(
      "td",
      {},
      h("div", { class: "favorite-product" }, h("img", { src: product.image_url, alt: "", loading: "lazy" }), h("div", {}, h("strong", {}, product.name), h("p", { class: "chip" }, product.product_type.replaceAll("_", " ")))),
    ),
    h("td", { class: "mono" }, L.formatPrice(product)),
    h("td", {}, h("div", { class: "qty-cell" }, input, saveButton, status)),
    h("td", { class: "mono" }, L.formatMoney(item.cost)),
    h("td", {}, statusChip(item.approval_status)),
    h("td", {}, h("div", { class: "row-actions" }, approvalControl, removeButton)),
  );
}

function render() {
  $("#list-status").textContent = "";
  const empty = state.items.length === 0;
  $("#empty").hidden = !empty;
  $("#list-body").hidden = empty;
  if (empty) return;
  $("#favorites-rows").replaceChildren(...state.items.map(favoriteRow));
  $("#total-all").textContent = L.formatMoney(state.totals.all_favorites);
  $("#total-approved").textContent = L.formatMoney(state.totals.approved);
}

// ---- start --------------------------------------------------------------------------------------------

run(async () => {
  if (!projectId) return location.replace("projects.html");
  await requireSession();
  $("#sign-out").addEventListener("click", signOut);

  const [project, favorites] = await Promise.all([api(base), api(favoritesUrl())]);
  state.items = favorites.items;
  state.totals = favorites.totals;
  state.isClient = project.my_role !== "designer";

  const query = `?project=${encodeURIComponent(projectId)}`;
  document.title = `${project.name} · Favorites`;
  $("#project-name").textContent = project.name;
  $("#crumb-name").textContent = project.name;
  $("#role-note").textContent = state.isClient
    ? "You can approve or undo approval for any item. Changing a quantity returns an approved item to pending."
    : "Only the project's client can approve items. You can still add, remove and change quantities.";
  showStudio(project.studio.name);
  $("#nav-projects").href = project.my_role === "designer" ? "studio.html" : "projects.html";
  for (const page of ["editor", "design", "consultant", "products"]) $(`#nav-${page}`).href = `${page}.html${query}`;

  render();
  $("#favorites").hidden = false;
});
