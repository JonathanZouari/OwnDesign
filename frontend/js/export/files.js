// Builds the files the editor exports: an SVG page that becomes a PNG or goes to the print dialog, and a DXF.
// User text (project and room names) only ever enters the SVG as text nodes.
import { svg } from "../editor/render.js";
import { EXPORT } from "../strings.js";
import { MARGIN, buildDrawing, fileName, pageLayout, pixelSize, withDpi } from "./drawing.js";
import { toDxf } from "./dxf.js";

const FONT = "Heebo, Arial, sans-serif"; // an image rendered from SVG sees only installed fonts
const INK = "#1b1c1a";
const SOFT = "#57423b";
const STYLE = {
  room: { fill: "#f6e7e2", stroke: "none" },
  furniture: { fill: "#ffffff", stroke: "#242523", "stroke-width": 0.25 },
  exterior: { fill: "#242523", stroke: "#242523", "stroke-width": 0.1 },
  partition: { fill: "#6b6d69", stroke: "#6b6d69", "stroke-width": 0.1 },
};
const TEXT_MM = { room: 3.8, area: 2.8, dimension: 2.5, furniture: 2.4 };

const text = (value, x, y, size, extra = {}) =>
  svg("text", { x, y, "font-size": size, "font-family": FONT, fill: INK, "text-anchor": "middle", ...extra }, value);

function shapeNode(shape, layout) {
  const X = (x) => x * layout.scale + layout.dx;
  const Y = (y) => y * layout.scale + layout.dy;
  if (shape.type === "polygon") {
    return svg("polygon", { points: shape.points.map(([x, y]) => `${X(x)},${Y(y)}`).join(" "), ...STYLE[shape.role] });
  }
  const pen = { stroke: "#242523", "stroke-width": 0.3, fill: "none" };
  if (shape.type === "line") return svg("line", { x1: X(shape.x1), y1: Y(shape.y1), x2: X(shape.x2), y2: Y(shape.y2), ...pen });
  const r = shape.r * layout.scale;
  return svg("path", { d: `M${X(shape.x1)} ${Y(shape.y1)} A${r} ${r} 0 0 0 ${X(shape.x2)} ${Y(shape.y2)}`, ...pen, "stroke-dasharray": "1.2 1.2" });
}

function labelNode(label, layout) {
  let x = label.x * layout.scale + layout.dx;
  let y = label.y * layout.scale + layout.dy;
  let size = TEXT_MM[label.role];
  if (label.role === "furniture") size = Math.min(size, label.fit * layout.scale * 0.28); // stays inside the item
  if (label.role === "area") y += TEXT_MM.room * 1.1;
  if (label.role === "dimension") {
    x += label.away.x * size * 1.1;
    y += label.away.y * size * 1.1;
  }
  const colour = label.role === "room" ? INK : SOFT;
  // A white edge keeps a label readable where it crosses a line.
  const halo = label.role === "furniture" ? {} : { stroke: "#ffffff", "stroke-width": size * 0.22, "paint-order": "stroke" };
  return text(label.text, x, y + size * 0.35, size, { fill: colour, "font-weight": label.role === "room" ? 600 : 400, ...halo });
}

// `meta` holds the already worded title lines: { project, version, date }.
export function buildSvg(plan, paper, meta) {
  const drawing = buildDrawing(plan);
  const layout = pageLayout(drawing.bounds, paper);
  const { width, height } = layout;
  const right = width - MARGIN.side;
  const rtl = (value, y, size, extra) => text(value, right, y, size, { direction: "rtl", "text-anchor": "start", ...extra });
  return svg(
    "svg",
    { xmlns: "http://www.w3.org/2000/svg", viewBox: `0 0 ${width} ${height}`, width: `${width}mm`, height: `${height}mm` },
    svg("rect", { x: 0, y: 0, width, height, fill: "#ffffff" }),
    drawing.shapes.map((shape) => shapeNode(shape, layout)),
    drawing.labels.map((label) => labelNode(label, layout)),
    rtl(meta.project, MARGIN.top - 5, 6, { "font-weight": 600 }),
    rtl(`${meta.version} · ${meta.date}`, MARGIN.top, 3.2, { fill: SOFT }),
    rtl(EXPORT.notice, height - MARGIN.bottom + 7, 3.2),
    rtl(EXPORT.scaleNote, height - MARGIN.bottom + 12, 3, { fill: SOFT }),
  );
}

function download(blob, name) {
  const url = URL.createObjectURL(blob);
  const link = Object.assign(document.createElement("a"), { href: url, download: name });
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000); // the browser reads the file after the click returns
}

async function downloadPng(plan, paper, meta) {
  const page = buildSvg(plan, paper, meta);
  const [, , width, height] = page.getAttribute("viewBox").split(" ").map(Number);
  const pixels = pixelSize({ width, height });
  page.setAttribute("width", pixels.width);
  page.setAttribute("height", pixels.height);
  const url = URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(page)], { type: "image/svg+xml" }));
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const canvas = Object.assign(document.createElement("canvas"), pixels);
    const paint = canvas.getContext("2d");
    paint.fillStyle = "#ffffff";
    paint.fillRect(0, 0, pixels.width, pixels.height);
    paint.drawImage(image, 0, 0, pixels.width, pixels.height);
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/png"));
    if (!blob) throw new Error(EXPORT.failed);
    const bytes = withDpi(new Uint8Array(await blob.arrayBuffer()), 300);
    download(new Blob([bytes], { type: "image/png" }), fileName(meta.project, "png", meta.day));
  } finally {
    URL.revokeObjectURL(url);
  }
}

let cleanPrint = () => {};

// The page is added to the document, everything else is hidden by the print style sheet, and the browser's
// own dialog saves it as a PDF. Vector lines and Hebrew text come out as the browser draws them.
function printPage(plan, paper, meta) {
  cleanPrint();
  const page = buildSvg(plan, paper, meta);
  const [, , width, height] = page.getAttribute("viewBox").split(" ").map(Number);
  const sheet = Object.assign(document.createElement("div"), { id: "print-sheet" });
  sheet.append(page);
  const size = document.createElement("style");
  size.textContent = `@page { size: ${width}mm ${height}mm; margin: 0; }`;
  const title = document.title;
  cleanPrint = () => {
    sheet.remove();
    size.remove();
    document.body.classList.remove("printing-plan");
    document.title = title;
    window.removeEventListener("afterprint", cleanPrint);
    cleanPrint = () => {};
  };
  document.head.append(size);
  document.body.append(sheet);
  document.body.classList.add("printing-plan");
  document.title = fileName(meta.project, "pdf", meta.day).replace(/\.pdf$/, ""); // the suggested file name
  window.addEventListener("afterprint", cleanPrint);
  window.print();
}

export async function exportPlan(format, plan, paper, meta) {
  if (format === "dxf") {
    download(new Blob([toDxf(buildDrawing(plan))], { type: "application/dxf" }), fileName(meta.project, "dxf", meta.day));
  } else if (format === "pdf") {
    printPage(plan, paper, meta);
  } else {
    await downloadPng(plan, paper, meta);
  }
}
