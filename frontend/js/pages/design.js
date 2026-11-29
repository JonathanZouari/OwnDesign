// Design brief, finishes and moodboard for one saved project (?project=<id>). Everything shown comes from the API.
import { api, requireSession, signOut } from "../api.js";
import * as L from "../design-logic.js";
import { $, h, run, showStudio } from "../ui.js";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const requested = new URLSearchParams(location.search).get("project");
const projectId = UUID.test(requested ?? "") ? requested : null; // anything else (like "..") is not used in an API path
const base = `/v1/projects/${encodeURIComponent(projectId)}`;
const SURFACE_LABEL = { floor: "Floor", walls: "Walls", ceiling: "Ceiling", cabinets: "Cabinets" };
const KIND_LABEL = { inspiration: "Inspiration", existing_item: "Item I own" };
const TABS = ["brief", "finishes", "moodboard"];

const state = {
  catalog: { styles: [], materials: [], surfaces: [] },
  styles: [], // brief: chosen style ids
  colors: [], // brief: chosen hex colours
  rooms: [], // rooms of the latest saved plan
  finishes: {}, // finishKey -> material id
  assets: [],
  board: [],
};

const icon = (name) => h("span", { class: "icon", "aria-hidden": "true" }, name);

function setStatus(node, message, kind = "ok") {
  node.textContent = message;
  node.classList.toggle("error", kind === "error");
}

// Runs a save / upload: the button is disabled while busy and the outcome is announced beside it.
async function busy(button, status, work, done) {
  button.disabled = true;
  setStatus(status, "Working…");
  try {
    await work();
    setStatus(status, done);
  } catch (error) {
    setStatus(status, error.message || "Something went wrong.", "error");
  } finally {
    button.disabled = false;
  }
}

const swatch = (color) => {
  const node = h("span", { class: "swatch-dot", "aria-hidden": "true" });
  node.style.backgroundColor = L.swatchColor(color);
  return node;
};

const styleById = (id) => state.catalog.styles.find((style) => style.id === id);
const materialById = (id) => state.catalog.materials.find((material) => material.id === id);
const assetById = (id) => state.assets.find((asset) => asset.id === id);

// ---- tabs -------------------------------------------------------------------------------------------

function showTab(name, focus = false) {
  for (const tab of TABS) {
    const button = $(`#tab-${tab}`);
    const selected = tab === name;
    button.setAttribute("aria-selected", String(selected));
    button.tabIndex = selected ? 0 : -1;
    $(`#panel-${tab}`).hidden = !selected;
    if (selected && focus) button.focus();
  }
  history.replaceState(null, "", `#${name}`);
  if (name === "moodboard") refreshImageLinks();
}

// Signed image links expire after 10 minutes, so they are renewed whenever the Moodboard tab is shown.
async function refreshImageLinks() {
  try {
    state.assets = await api(`${base}/assets`);
    renderAssets();
    renderBoard();
  } catch {
    /* the images already on screen stay as they are */
  }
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
  showTab(TABS.includes(wanted) ? wanted : "brief");
}

// ---- brief ------------------------------------------------------------------------------------------

function renderBriefStyles() {
  const full = state.styles.length >= L.MAX_STYLES;
  $("#style-count").textContent = `${state.styles.length} / ${L.MAX_STYLES}`;
  const focused = document.activeElement?.dataset?.style;
  $("#brief-styles").replaceChildren(
    ...state.catalog.styles.map((style) => {
      const chosen = state.styles.includes(style.id);
      return h(
        "button",
        {
          type: "button",
          class: "style-chip",
          "data-style": style.id,
          "aria-pressed": String(chosen),
          disabled: full && !chosen,
          onclick: () => {
            state.styles = L.toggleStyle(state.styles, style.id);
            renderBriefStyles();
          },
        },
        h("span", {}, style.label),
        h("small", {}, style.description),
      );
    }),
  );
  if (focused) $(`#brief-styles [data-style="${CSS.escape(focused)}"]`)?.focus();
}

function renderBriefColors() {
  $("#color-count").textContent = `${state.colors.length} / ${L.MAX_COLORS}`;
  $("#color-add").disabled = state.colors.length >= L.MAX_COLORS;
  $("#brief-colors").replaceChildren(
    ...state.colors.map((color) =>
      h(
        "li",
        {},
        swatch(color),
        h("span", { class: "mono" }, color),
        h(
          "button",
          {
            type: "button",
            class: "ghost",
            "aria-label": `Remove colour ${color}`,
            onclick: () => {
              state.colors = state.colors.filter((item) => item !== color);
              renderBriefColors();
              $("#color-pick").focus();
            },
          },
          icon("close"),
        ),
      ),
    ),
  );
}

function fillBrief(brief) {
  const known = new Set(state.catalog.styles.map((style) => style.id));
  state.styles = (brief.styles ?? []).filter((id) => known.has(id));
  state.colors = (brief.colors ?? []).reduce((colors, color) => L.addColor(colors, color), []);
  const form = $("#brief-form").elements; // `.elements`: form.children would be the DOM child list
  form.budget_min.value = brief.budget_min ?? "";
  form.budget_max.value = brief.budget_max ?? "";
  form.currency.value = brief.currency ?? "USD";
  form.adults.value = brief.adults ?? 1;
  form.children.value = brief.children ?? 0;
  form.pets.checked = Boolean(brief.pets);
  for (const key of ["lifestyle", "needs", "constraints", "existing_items"]) form[key].value = brief[key] ?? "";
  renderBriefStyles();
  renderBriefColors();
}

function initBrief() {
  $("#color-add").addEventListener("click", () => {
    const next = L.addColor(state.colors, $("#color-pick").value);
    setStatus($("#brief-status"), next === state.colors ? "That colour is already in the list." : "");
    state.colors = next;
    renderBriefColors();
  });
  $("#brief-form").addEventListener("submit", (event) => {
    event.preventDefault();
    const form = event.currentTarget.elements;
    const { payload, error } = L.buildBriefPayload({
      styles: state.styles,
      colors: state.colors,
      budget_min: form.budget_min.value,
      budget_max: form.budget_max.value,
      currency: form.currency.value,
      adults: form.adults.value,
      children: form.children.value,
      pets: form.pets.checked,
      lifestyle: form.lifestyle.value,
      needs: form.needs.value,
      constraints: form.constraints.value,
      existing_items: form.existing_items.value,
    });
    if (error) return setStatus($("#brief-status"), error, "error");
    busy($("#brief-save"), $("#brief-status"), async () => fillBrief((await api(`${base}/brief`, { method: "PUT", body: payload })).brief), "Brief saved.");
  });
}

// ---- finishes ---------------------------------------------------------------------------------------

function surfacePicker(room, surface) {
  const key = L.finishKey(room.id, surface);
  const name = `finish-${key}`;
  const option = (value, label, color) =>
    h(
      "label",
      { class: "swatch" },
      h("input", {
        type: "radio",
        name,
        value,
        checked: (state.finishes[key] ?? "") === value,
        onchange: () => {
          state.finishes = { ...state.finishes, [key]: value };
          setStatus($("#finishes-status"), "Unsaved changes.");
        },
      }),
      color === null ? h("span", { class: "swatch-dot none", "aria-hidden": "true" }) : swatch(color),
      label,
    );
  return h(
    "fieldset",
    { class: "surface" },
    h("legend", {}, SURFACE_LABEL[surface] ?? surface),
    h("div", { class: "swatches" }, option("", "Not chosen", null), L.materialsForSurface(state.catalog.materials, surface).map((material) => option(material.id, material.label, material.color))),
  );
}

function renderFinishes() {
  const hasRooms = state.rooms.length > 0;
  $("#finishes-empty").hidden = hasRooms;
  $("#finishes-body").hidden = !hasRooms;
  $("#finishes-rooms").replaceChildren(
    ...state.rooms.map((room) =>
      h(
        "section",
        { class: "card room-finishes", "aria-label": `Materials for ${room.name}` },
        h("div", { class: "row between" }, h("h2", {}, room.name), room.type && h("span", { class: "chip" }, room.type.replaceAll("_", " "))),
        h("div", { class: "surfaces" }, state.catalog.surfaces.map((surface) => surfacePicker(room, surface))),
      ),
    ),
  );
}

function initFinishes() {
  $("#finishes-save").addEventListener("click", () =>
    busy(
      $("#finishes-save"),
      $("#finishes-status"),
      async () => {
        const selections = L.finishSelections(state.rooms, state.catalog.surfaces, state.catalog.materials, state.finishes);
        state.finishes = L.finishesToMap(await api(`${base}/finishes`, { method: "PUT", body: { selections } }));
      },
      "Materials saved.",
    ),
  );
}

// ---- moodboard --------------------------------------------------------------------------------------

function boardChanged(message = "Unsaved changes.") {
  renderBoard();
  renderBoardSources();
  renderAssets();
  setStatus($("#board-status"), message);
}

function boardView(item) {
  if (item.kind === "style") {
    const style = styleById(item.ref);
    return { title: style?.label ?? item.ref, kind: "Style", preview: h("div", { class: "preview" }, icon("style")) };
  }
  if (item.kind === "material") {
    const material = materialById(item.ref);
    const preview = h("div", { class: "preview" });
    preview.style.backgroundColor = L.swatchColor(material?.color);
    return { title: material?.label ?? item.ref, kind: "Material", preview };
  }
  const asset = assetById(item.ref);
  const url = L.safeImageUrl(item.url || asset?.url);
  const title = asset?.caption || KIND_LABEL[asset?.kind] || "Image";
  return { title, kind: "Image", preview: url ? h("img", { class: "preview", src: url, alt: "", loading: "lazy" }) : h("div", { class: "preview" }, icon("image")) };
}

function renderBoard() {
  $("#board-count").textContent = `${state.board.length} / ${L.MAX_BOARD_ITEMS}`;
  $("#board-empty").hidden = state.board.length > 0;
  $("#board").replaceChildren(
    ...state.board.map((item, index) => {
      const view = boardView(item);
      const noteId = `note-${index}`;
      const move = (delta) => () => {
        state.board = L.moveItem(state.board, index, delta);
        boardChanged(`${view.title} moved to position ${index + delta + 1} of ${state.board.length}. Unsaved changes.`);
        // Keep the keyboard on the moved item; at either end the pressed button is disabled, so use the other one.
        const row = $("#board").children[index + delta];
        (row.querySelector(`[data-move="${delta}"]:not(:disabled)`) ?? row.querySelector("[data-move]:not(:disabled)"))?.focus();
      };
      return h(
        "li",
        { class: "board-item" },
        view.preview,
        h(
          "div",
          { class: "board-text" },
          h("div", { class: "row between" }, h("strong", {}, view.title), h("span", { class: "chip" }, view.kind)),
          h("label", { for: noteId, class: "sr-only" }, `Note for ${view.title}`),
          h("input", {
            id: noteId,
            value: item.note ?? "",
            maxLength: L.MAX_NOTE,
            placeholder: "Add a note",
            oninput: (event) => {
              state.board = L.setBoardNote(state.board, item.kind, item.ref, event.target.value);
              setStatus($("#board-status"), "Unsaved changes.");
            },
          }),
        ),
        h(
          "div",
          { class: "board-actions" },
          h("button", { type: "button", "data-move": "-1", disabled: index === 0, "aria-label": `Move ${view.title} up`, onclick: move(-1) }, icon("arrow_upward")),
          h("button", { type: "button", "data-move": "1", disabled: index === state.board.length - 1, "aria-label": `Move ${view.title} down`, onclick: move(1) }, icon("arrow_downward")),
          h(
            "button",
            {
              type: "button",
              class: "danger",
              "aria-label": `Remove ${view.title} from the board`,
              onclick: () => {
                state.board = L.removeBoardItem(state.board, item.kind, item.ref);
                boardChanged(`${view.title} removed. Unsaved changes.`);
                $("#board-save").focus();
              },
            },
            icon("close"),
          ),
        ),
      );
    }),
  );
}

function addToBoard(kind, ref, title) {
  const next = L.addBoardItem(state.board, kind, ref);
  if (next === state.board) return setStatus($("#board-status"), `The board holds at most ${L.MAX_BOARD_ITEMS} items.`, "error");
  state.board = next;
  boardChanged(`${title} added to the board. Unsaved changes.`);
}

function renderBoardSources() {
  const source = (kind, ref, label, lead) =>
    h("button", { type: "button", class: "swatch", disabled: L.onBoard(state.board, kind, ref), "aria-label": `Add ${label} to the board`, onclick: () => addToBoard(kind, ref, label) }, lead, label);
  $("#board-styles").replaceChildren(...state.catalog.styles.map((style) => source("style", style.id, style.label, icon("add"))));
  $("#board-materials").replaceChildren(...state.catalog.materials.map((material) => source("material", material.id, material.label, swatch(material.color))));
}

function renderAssets() {
  $("#asset-count").textContent = String(state.assets.length);
  $("#assets-empty").hidden = state.assets.length > 0;
  $("#assets").replaceChildren(
    ...state.assets.map((asset) => {
      const name = asset.caption || KIND_LABEL[asset.kind] || "Image";
      const url = L.safeImageUrl(asset.url);
      const remove = h("button", { type: "button", class: "danger", "aria-label": `Delete image ${name}` }, icon("delete"));
      remove.addEventListener("click", () => {
        if (!confirm(`Delete the image "${name}"? This cannot be undone.`)) return;
        busy(
          remove,
          $("#upload-status"),
          async () => {
            await api(`${base}/assets/${encodeURIComponent(asset.id)}`, { method: "DELETE" });
            state.assets = state.assets.filter((item) => item.id !== asset.id);
            state.board = L.removeBoardItem(state.board, "asset", asset.id);
            renderAssets();
            renderBoard();
            $("#upload-file").focus();
          },
          "Image deleted.",
        );
      });
      return h(
        "li",
        { class: "asset" },
        url ? h("img", { src: url, alt: name, loading: "lazy" }) : h("div", { class: "preview" }, icon("image")),
        h("span", { class: "chip" }, KIND_LABEL[asset.kind] ?? asset.kind),
        asset.caption && h("span", { class: "small caption" }, asset.caption),
        h(
          "div",
          { class: "board-actions" },
          h("button", { type: "button", "data-board": asset.id, disabled: L.onBoard(state.board, "asset", asset.id), "aria-label": `Add image ${name} to the board`, onclick: () => addToBoard("asset", asset.id, name) }, icon("add"), "Board"),
          asset.kind !== "cutout" &&
            h("button", { type: "button", "data-cut": asset.id, "aria-label": `Cut out pieces from image ${name}`, onclick: (event) => openCut(asset, event.currentTarget) }, icon("content_cut"), "Cut out"),
          remove,
        ),
      );
    }),
  );
}

function initMoodboard() {
  $("#board-save").addEventListener("click", () =>
    busy(
      $("#board-save"),
      $("#board-status"),
      async () => {
        state.board = await api(`${base}/moodboard`, { method: "PUT", body: L.boardPayload(state.board) });
        renderBoard();
        renderBoardSources();
        renderAssets();
      },
      "Moodboard saved.",
    ),
  );
  $("#upload-form").addEventListener("submit", (event) => {
    event.preventDefault();
    const form = event.currentTarget;
    const file = form.file.files[0];
    const problem = L.validateImageFile(file);
    if (problem) return setStatus($("#upload-status"), problem, "error");
    const body = new FormData();
    body.append("file", file);
    body.append("kind", form.kind.value);
    body.append("caption", form.caption.value.trim());
    busy(
      $("#upload-send"),
      $("#upload-status"),
      async () => {
        await api(`${base}/assets`, { method: "POST", body });
        form.reset(); // the upload worked; a failed list refresh below must not invite a duplicate upload
        state.assets = await api(`${base}/assets`); // the upload answer has no link; the list carries signed links
        renderAssets();
      },
      "Image uploaded. Use its Board button to add it to the moodboard.",
    );
  });
}

// ---- start ------------------------------------------------------------------------------------------

// ---- cut out a piece from a photo -------------------------------------------------------------------------------
// The dialog works on one photo at a time. A cutout is saved by the server as soon as it is cut; "Try another"
// and "Close" delete it again, "Keep cutout" leaves it in the image list.

const SVG_NS = "http://www.w3.org/2000/svg";
const cut = {
  trigger: null, // the "Cut out" button that opened the dialog; focus returns there
  asset: null, // the photo being cut
  session: 0, // bumped on open and close, so answers to an older session are ignored
  detections: [],
  loaded: false, // detection has answered (successfully or not)
  selected: -1, // index into detections, -1 for none
  tapMode: false,
  marker: null, // [x, y] of the photo, 0..1, in tap mode
  created: null, // the cutout the last successful cut saved, until it is kept or discarded
  locked: false, // true after a daily limit or quota answer: only Close works
  busy: false,
};

const assetName = (asset) => asset.caption || KIND_LABEL[asset.kind] || "Image";
const pieceName = (label) => label.charAt(0).toUpperCase() + label.slice(1);
const percent = (value) => `${Math.round(value * 100)}%`;
const clamp01 = (value) => Math.min(1, Math.max(0, value));

function svgEl(tag, attrs = {}) {
  const node = document.createElementNS(SVG_NS, tag);
  for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, String(value));
  return node;
}

function cutStatus(message, kind = "ok") {
  setStatus($("#cutout-status"), message, kind);
}

// Disables what cannot be used right now: while a request runs, and after a daily limit or quota answer.
function updateCutControls() {
  const off = cut.busy || cut.locked;
  const stage = $("#cutout-stage");
  $("#cutout-body").setAttribute("aria-busy", String(cut.busy));
  $("#cutout-tapmode").disabled = off || !cut.loaded;
  $("#cutout-tapmode").setAttribute("aria-pressed", String(cut.tapMode));
  $("#cutout-cut").disabled = off || cut.selected < 0;
  $("#cutout-marker-cut").hidden = !cut.tapMode;
  $("#cutout-marker-cut").disabled = off || !cut.marker;
  stage.classList.toggle("is-tap", cut.tapMode);
  for (const button of $("#cutout-pieces").querySelectorAll("button")) button.disabled = off;
}

function renderStage() {
  const stage = $("#cutout-stage");
  const url = L.safeImageUrl(cut.asset.url);
  const photo = url
    ? h("img", { src: url, alt: `Photo: ${assetName(cut.asset)}` })
    : h("div", { class: "preview" }, icon("image"));
  const marker = h("div", { class: "cutout-marker", "aria-hidden": "true", hidden: true });
  stage.replaceChildren(photo, svgEl("svg", { class: "cutout-overlay", viewBox: "0 0 1 1", preserveAspectRatio: "none", "aria-hidden": "true" }), marker);
}

function drawOverlay() {
  const overlay = $("#cutout-stage").querySelector(".cutout-overlay");
  if (!overlay) return;
  const picked = cut.selected >= 0 ? cut.detections[cut.selected] : null;
  const defs = svgEl("defs");
  const mask = svgEl("mask", { id: "cutout-mask" });
  mask.append(svgEl("rect", { x: 0, y: 0, width: 1, height: 1, fill: "#fff" }));
  if (picked) {
    const [x1, y1, x2, y2] = picked.box;
    mask.append(svgEl("rect", { x: x1, y: y1, width: x2 - x1, height: y2 - y1, fill: "#000" }));
  }
  defs.append(mask);
  const shapes = [defs];
  if (picked) shapes.push(svgEl("rect", { class: "cutout-scrim", x: 0, y: 0, width: 1, height: 1, mask: "url(#cutout-mask)" }));
  cut.detections.forEach((item, index) => {
    const [x1, y1, x2, y2] = item.box;
    const box = { x: x1, y: y1, width: x2 - x1, height: y2 - y1 };
    const selected = index === cut.selected;
    shapes.push(svgEl("rect", { class: `cutout-box-outer${selected ? " is-selected" : ""}`, ...box }));
    const inner = svgEl("rect", { class: `cutout-box-inner${selected ? " is-selected" : ""}`, ...box });
    inner.addEventListener("click", () => selectPiece(index));
    shapes.push(inner);
  });
  overlay.replaceChildren(...shapes);
  // Tags sit above the outline; they are decoration, the piece list carries the same names.
  for (const tag of $("#cutout-stage").querySelectorAll(".cutout-tag")) tag.remove();
  cut.detections.forEach((item) => {
    const [x1, y1] = item.box;
    const top = y1 < 0.06 ? y1 : y1 - 0.05;
    const tag = h("span", { class: "cutout-tag", "aria-hidden": "true" }, pieceName(item.label));
    tag.style.left = `${x1 * 100}%`;
    tag.style.top = `${top * 100}%`;
    $("#cutout-stage").append(tag);
  });
}

function drawMarker() {
  const marker = $("#cutout-stage").querySelector(".cutout-marker");
  if (!marker) return;
  marker.hidden = !(cut.tapMode && cut.marker);
  if (cut.marker) {
    marker.style.left = `${cut.marker[0] * 100}%`;
    marker.style.top = `${cut.marker[1] * 100}%`;
  }
}

function renderPieces() {
  const list = $("#cutout-pieces");
  $("#cutout-none").hidden = !(cut.loaded && cut.detections.length === 0);
  list.replaceChildren(
    ...cut.detections.map((item, index) => {
      const name = pieceName(item.label);
      return h(
        "li",
        {},
        h(
          "button",
          { type: "button", "aria-pressed": String(index === cut.selected), "aria-label": `${name}, ${percent(item.score)} match`, onclick: () => selectPiece(index) },
          h("span", {}, name),
          h("span", { class: "mono small muted", "aria-hidden": "true" }, percent(item.score)),
        ),
      );
    }),
  );
}

function refreshSelectView() {
  drawOverlay();
  drawMarker();
  renderPieces();
  updateCutControls();
}

function selectPiece(index) {
  cut.selected = cut.selected === index ? -1 : index; // pressing the selected piece again clears it
  if (cut.selected >= 0) {
    cut.tapMode = false;
    cut.marker = null;
    cutStatus(`${pieceName(cut.detections[cut.selected].label)} selected.`);
  } else {
    cutStatus("Choose a piece to cut out.");
  }
  refreshSelectView();
}

function setMarker(point, announce) {
  cut.marker = point;
  drawMarker();
  updateCutControls();
  if (announce) cutStatus(`Marker at ${percent(point[0])} across, ${percent(point[1])} down.`);
}

// Tap mode clears the piece selection, so it is never unclear what "cut" will cut.
function setTapMode(on, { focus = true } = {}) {
  cut.tapMode = on;
  cut.selected = -1;
  cut.marker = on ? cut.marker ?? [0.5, 0.5] : null;
  const stage = $("#cutout-stage");
  if (on) stage.tabIndex = 0;
  else stage.removeAttribute("tabindex");
  refreshSelectView();
  if (on) {
    cutStatus("Tap a piece on the photo. Arrow keys move the marker.");
    if (focus) stage.focus();
  }
}

function startCut(prompt, message) {
  const body = L.cutBody(prompt);
  if (!body) return cutStatus("Choose a piece or place the marker first.", "error");
  const session = cut.session;
  cut.busy = true;
  cutStatus(message);
  refreshSelectView();
  return (async () => {
    try {
      const created = await api(`${base}/assets/${encodeURIComponent(cut.asset.id)}/cutout`, { method: "POST", body });
      if (session !== cut.session) return discardCutout(created.id); // the dialog closed while the cut ran
      cut.created = created;
      state.assets = await api(`${base}/assets`); // the list carries the signed link of the new cutout
      showConfirm();
    } catch (error) {
      if (session !== cut.session) return;
      if (error.status === 429 || error.status === 409) cut.locked = true;
      cutStatus(error.status ? L.cutErrorMessage(error.status) : error.message, "error");
    } finally {
      if (session === cut.session) {
        cut.busy = false;
        refreshSelectView();
      }
    }
  })();
}

function cutSelection() {
  if (cut.selected < 0) return;
  const item = cut.detections[cut.selected];
  return startCut({ box: item.box }, `Cutting out the ${pieceName(item.label).toLowerCase()}…`);
}

function cutAtMarker() {
  if (!cut.marker) return;
  return startCut({ point: cut.marker }, "Cutting out the piece at the marker…");
}

async function discardCutout(id) {
  await api(`${base}/assets/${encodeURIComponent(id)}`, { method: "DELETE" });
  state.assets = state.assets.filter((asset) => asset.id !== id);
  state.board = L.removeBoardItem(state.board, "asset", id);
}

function showConfirm() {
  const created = state.assets.find((asset) => asset.id === cut.created.id) ?? cut.created;
  const original = L.safeImageUrl(cut.asset.url);
  const result = L.safeImageUrl(created.url);
  $("#cutout-select").hidden = true;
  $("#cutout-confirm").hidden = false;
  $("#cutout-title").textContent = "Keep this cutout?";
  $("#cutout-original").replaceChildren(original ? h("img", { src: original, alt: `Original photo: ${assetName(cut.asset)}` }) : h("div", { class: "preview" }, icon("image")));
  $("#cutout-result").replaceChildren(result ? h("img", { src: result, alt: "Cutout" }) : h("div", { class: "preview" }, icon("image")));
  cutStatus("Here is your cutout. Keep it to add it to your images.");
  $("#cutout-title").focus();
}

async function tryAnother() {
  const created = cut.created;
  cut.created = null;
  try {
    if (created) await discardCutout(created.id);
  } catch (error) {
    cutStatus(error.message, "error");
  }
  $("#cutout-select").hidden = false;
  $("#cutout-confirm").hidden = true;
  $("#cutout-title").textContent = "Cut out a piece";
  refreshSelectView();
  cutStatus("Try another piece, or move the marker.");
  const back = cut.selected >= 0 ? $("#cutout-pieces").querySelectorAll("button")[cut.selected] : $("#cutout-stage");
  back?.focus();
}

// Close and Escape: nothing from this session is kept unless the user chose "Keep cutout".
async function closeCut({ keep = false } = {}) {
  const dialog = $("#cutout-dialog");
  if (!dialog.open) return;
  const created = cut.created;
  const assetId = cut.asset.id;
  const trigger = cut.trigger;
  cut.session += 1;
  cut.created = null;
  dialog.close();
  document.body.classList.remove("has-modal");
  if (created && !keep) {
    try {
      await discardCutout(created.id);
    } catch {
      // The cutout stays in the list; the user can delete it there.
    }
  }
  renderAssets();
  const target = keep && created ? document.querySelector(`[data-board="${created.id}"]`) : document.querySelector(`[data-cut="${assetId}"]`) ?? trigger;
  target?.focus();
}

async function detectPieces(session, asset) {
  try {
    const found = await api(`${base}/assets/${encodeURIComponent(asset.id)}/detect`, { method: "POST" });
    if (session !== cut.session) return;
    cut.detections = found;
    cut.loaded = true;
    refreshSelectView();
    if (found.length === 0) {
      setTapMode(true, { focus: false });
      cutStatus("No furniture found. Tap the piece you want on the photo, then choose Cut at marker.");
    } else {
      cutStatus(found.length === 1 ? "Found 1 piece. Choose it to cut out." : `Found ${found.length} pieces. Choose one to cut out.`);
    }
  } catch (error) {
    if (session !== cut.session) return;
    cut.loaded = true;
    if (error.status === 503) {
      setTapMode(true, { focus: false });
      cutStatus("Furniture detection is not available right now. You can still tap a piece on the photo to cut it out.", "error");
    } else {
      cutStatus(error.message, "error");
    }
  } finally {
    if (session === cut.session) {
      cut.busy = false;
      refreshSelectView();
    }
  }
}

function openCut(asset, trigger) {
  cut.session += 1;
  Object.assign(cut, { trigger, asset, detections: [], loaded: false, selected: -1, tapMode: false, marker: null, created: null, locked: false, busy: true });
  $("#cutout-select").hidden = false;
  $("#cutout-confirm").hidden = true;
  $("#cutout-title").textContent = "Cut out a piece";
  $("#cutout-subtitle").textContent = `From "${assetName(asset)}"`;
  $("#cutout-stage").removeAttribute("tabindex");
  renderStage();
  $("#cutout-pieces").replaceChildren();
  cutStatus("Looking for furniture in this photo…");
  const dialog = $("#cutout-dialog");
  dialog.showModal();
  document.body.classList.add("has-modal");
  $("#cutout-title").focus(); // focus stays on the heading when results arrive
  refreshSelectView();
  detectPieces(cut.session, asset);
}

function initCutout() {
  const dialog = $("#cutout-dialog");
  $("#cutout-close").addEventListener("click", () => closeCut());
  dialog.addEventListener("cancel", (event) => {
    event.preventDefault(); // Escape closes through the same path as Close
    closeCut();
  });
  $("#cutout-tapmode").addEventListener("click", () => setTapMode(!cut.tapMode));
  $("#cutout-cut").addEventListener("click", cutSelection);
  $("#cutout-marker-cut").addEventListener("click", cutAtMarker);
  $("#cutout-try").addEventListener("click", tryAnother);
  $("#cutout-keep").addEventListener("click", () => closeCut({ keep: true }));

  const stage = $("#cutout-stage");
  stage.addEventListener("pointerdown", (event) => {
    if (!cut.tapMode || cut.busy) return;
    const photo = stage.querySelector("img");
    const box = photo?.getBoundingClientRect();
    const point = box && L.tapToPoint(event.clientX - box.left, event.clientY - box.top, box.width, box.height);
    if (point) setMarker(point, false);
  });
  stage.addEventListener("keydown", (event) => {
    if (!cut.tapMode || cut.busy || !cut.marker) return;
    const step = event.shiftKey ? 0.1 : 0.02;
    const moves = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] };
    if (moves[event.key]) {
      event.preventDefault();
      const [dx, dy] = moves[event.key];
      setMarker([clamp01(cut.marker[0] + dx), clamp01(cut.marker[1] + dy)], true);
    } else if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      cutAtMarker();
    }
  });
}

run(async () => {
  if (!projectId) return location.replace("projects.html");
  await requireSession();
  $("#sign-out").addEventListener("click", signOut);

  const [project, catalog, brief, versions, finishes, assets, board] = await Promise.all([
    api(base),
    api("/v1/catalog"),
    api(`${base}/brief`),
    api(`${base}/versions`),
    api(`${base}/finishes`),
    api(`${base}/assets`),
    api(`${base}/moodboard`),
  ]);
  state.catalog = catalog;
  state.rooms = versions.length ? (await api(`${base}/versions/latest`)).geometry.rooms : [];
  state.finishes = L.finishesToMap(finishes);
  state.assets = assets;
  state.board = board;

  const query = `?project=${encodeURIComponent(projectId)}`;
  document.title = `${project.name} · Brief & materials`;
  $("#project-name").textContent = project.name;
  $("#crumb-name").textContent = project.name;
  showStudio(project.studio.name);
  $("#nav-projects").href = project.my_role === "designer" ? "studio.html" : "projects.html";
  $("#nav-editor").href = `editor.html${query}`;
  $("#finishes-editor-link").href = `editor.html${query}`;
  $("#nav-design").href = `design.html${query}`;
  $("#nav-consultant").href = `consultant.html${query}`;

  initTabs();
  initBrief();
  initFinishes();
  initMoodboard();
  initCutout();
  fillBrief(brief.brief);
  renderFinishes();
  renderBoard();
  renderBoardSources();
  renderAssets();
  $("#design").hidden = false;
});
