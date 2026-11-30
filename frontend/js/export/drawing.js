// Turns a plan into what an exported file shows. Pure: no DOM. Shapes are in plan centimetres (y grows downward).
import { FURNITURE_BY_TYPE } from "../catalog.js";
import { metres, openingSegment, roomArea, roomLabelPoint, wallLength } from "../plan.js";
import { UNITS } from "../strings.js";

export const PAPERS = { A4: [210, 297], A3: [297, 420] }; // millimetres, portrait
export const MARGIN = { side: 10, top: 18, bottom: 16, labels: 8 }; // millimetres
const DPI = 300;
const MIN_DIMENSIONED_WALL = 80; // cm, as on the editor canvas

export const isEmptyPlan = (plan) =>
  plan.walls.length === 0 && plan.furniture.length === 0 && !plan.rooms.some((room) => room.outline);

const usable = (shape) =>
  (shape.points ? shape.points.flat() : Object.values(shape).filter((value) => typeof value === "number")).every(Number.isFinite);

// The stretches of a wall (distances from its start) that no opening covers.
function solidStretches(length, openings) {
  const cuts = openings
    .map((o) => [Math.max(0, o.offset), Math.min(length, o.offset + o.width)])
    .filter(([from, to]) => to > from)
    .sort((a, b) => a[0] - b[0]);
  const solid = [];
  let at = 0;
  for (const [from, to] of cuts) {
    if (from > at) solid.push([at, from]);
    at = Math.max(at, to);
  }
  if (at < length) solid.push([at, length]);
  return solid;
}

// A wall piece as a rectangle. At the wall's own ends it reaches half a thickness further, closing the corners.
function wallPieces(wall, openings) {
  const length = wallLength(wall);
  const ux = (wall.x2 - wall.x1) / length;
  const uy = (wall.y2 - wall.y1) / length;
  const half = wall.thickness / 2;
  return solidStretches(length, openings).map(([from, to]) => {
    const a = from === 0 ? -half : from;
    const b = to === length ? length + half : to;
    const corner = (along, side) => [wall.x1 + ux * along - uy * half * side, wall.y1 + uy * along + ux * half * side];
    return { type: "polygon", layer: "WALLS", role: wall.kind, points: [corner(a, 1), corner(a, -1), corner(b, -1), corner(b, 1)] };
  });
}

function openingShapes(wall, opening) {
  const s = openingSegment(wall, opening);
  const nx = -s.uy;
  const ny = s.ux;
  const line = (x1, y1, x2, y2) => ({ type: "line", layer: "OPENINGS", x1, y1, x2, y2 });
  if (opening.type === "window") {
    return [1, -1].map((side) => {
      const shift = (side * wall.thickness) / 4;
      return line(s.x1 + nx * shift, s.y1 + ny * shift, s.x2 + nx * shift, s.y2 + ny * shift);
    });
  }
  // The leaf standing open at 90 degrees, and the quarter circle it sweeps. `from` is the angle of the closed leaf.
  const tip = [s.x1 + nx * opening.width, s.y1 + ny * opening.width];
  const from = (Math.atan2(s.uy, s.ux) * 180) / Math.PI;
  return [
    line(s.x1, s.y1, ...tip),
    { type: "arc", layer: "OPENINGS", cx: s.x1, cy: s.y1, r: opening.width, from, x1: tip[0], y1: tip[1], x2: s.x2, y2: s.y2 },
  ];
}

function furniturePolygon(item) {
  const angle = ((item.rotation ?? 0) * Math.PI) / 180;
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const points = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => {
    const x = (i * item.w) / 2;
    const y = (j * item.d) / 2;
    return [item.x + x * cos - y * sin, item.y + x * sin + y * cos];
  });
  return { type: "polygon", layer: "FURNITURE", role: "furniture", points };
}

function dimensionLabels(walls) {
  const seen = new Set(); // two rooms sharing a wall are labelled once
  return walls.flatMap((wall) => {
    const length = wallLength(wall);
    const x = (wall.x1 + wall.x2) / 2;
    const y = (wall.y1 + wall.y2) / 2;
    const key = `${Math.round(x)}:${Math.round(y)}`;
    if (length < MIN_DIMENSIONED_WALL || seen.has(key)) return [];
    seen.add(key);
    const away = { x: (wall.y2 - wall.y1) / length, y: -(wall.x2 - wall.x1) / length };
    const edge = { x: x + (away.x * wall.thickness) / 2, y: y + (away.y * wall.thickness) / 2 };
    return [{ role: "dimension", text: `${metres(length)} ${UNITS.m}`, ...edge, away }];
  });
}

function boundsOf(shapes) {
  const points = shapes.flatMap((s) => (s.points ? s.points : [[s.x1, s.y1], [s.x2, s.y2]]));
  if (points.length === 0) return { x: 0, y: 0, w: 0, h: 0 };
  // Not Math.min(...list): a full plan has too many points to pass as arguments.
  const [minX, minY, maxX, maxY] = points.reduce(
    ([a, b, c, d], [x, y]) => [Math.min(a, x), Math.min(b, y), Math.max(c, x), Math.max(d, y)],
    [Infinity, Infinity, -Infinity, -Infinity],
  );
  return { x: minX, y: minY, w: maxX - minX, h: maxY - minY };
}

export function buildDrawing(plan) {
  const outlined = plan.rooms.filter((room) => room.outline);
  const shapes = [
    ...outlined.map((room) => ({ type: "polygon", layer: "ROOMS", role: "room", points: room.outline })),
    ...plan.furniture.map(furniturePolygon),
    ...plan.walls.flatMap((wall) => wallPieces(wall, plan.openings.filter((o) => o.wallId === wall.id))),
    ...plan.openings.flatMap((opening) => {
      const wall = plan.walls.find((candidate) => candidate.id === opening.wallId);
      return wall ? openingShapes(wall, opening) : [];
    }),
  ].filter(usable);
  const labels = [
    ...plan.furniture.map((item) => ({
      role: "furniture", text: FURNITURE_BY_TYPE.get(item.type)?.label ?? item.type, x: item.x, y: item.y, fit: Math.min(item.w, item.d),
    })),
    ...dimensionLabels(plan.walls),
    ...plan.rooms.flatMap((room) => {
      const at = roomLabelPoint(plan, room);
      if (!at) return [];
      return [
        { role: "room", text: room.name, x: at.x, y: at.y },
        { role: "area", text: `${roomArea(plan, room).toFixed(1)} ${UNITS.m2}`, x: at.x, y: at.y },
      ];
    }),
  ].filter((label) => Number.isFinite(label.x) && Number.isFinite(label.y));
  return { shapes, labels, bounds: boundsOf(shapes) };
}

// Fits the drawing on one page, turned to its proportions. A point (x, y) in cm lands at
// (x * scale + dx, y * scale + dy) millimetres.
export function pageLayout(bounds, paper) {
  const [short, long] = PAPERS[paper] ?? PAPERS.A4;
  const landscape = bounds.w > bounds.h;
  const width = landscape ? long : short;
  const height = landscape ? short : long;
  const left = MARGIN.side + MARGIN.labels;
  const top = MARGIN.top + MARGIN.labels;
  const roomW = width - 2 * left;
  const roomH = height - top - MARGIN.bottom - MARGIN.labels;
  const scale = Math.min(roomW / Math.max(bounds.w, 1), roomH / Math.max(bounds.h, 1));
  return {
    width, height, scale,
    dx: left + (roomW - bounds.w * scale) / 2 - bounds.x * scale,
    dy: top + (roomH - bounds.h * scale) / 2 - bounds.y * scale,
  };
}

export const pixelSize = ({ width, height }) => ({ width: Math.round((width / 25.4) * DPI), height: Math.round((height / 25.4) * DPI) });

const crc = (bytes) => {
  let value = 0xffffffff;
  for (const byte of bytes) {
    value ^= byte;
    for (let bit = 0; bit < 8; bit++) value = (value >>> 1) ^ (0xedb88320 & -(value & 1));
  }
  return (value ^ 0xffffffff) >>> 0;
};

// Records the resolution in a PNG (a pHYs chunk after the header), so it prints at the page size.
export function withDpi(png, dpi) {
  const HEADER_END = 33; // signature (8) + IHDR chunk (25)
  if (png.length < HEADER_END || png[0] !== 137 || png[1] !== 80) return png;
  const chunk = new Uint8Array(21);
  const view = new DataView(chunk.buffer);
  const perMetre = Math.round(dpi / 0.0254);
  view.setUint32(0, 9);
  chunk.set([112, 72, 89, 115], 4); // "pHYs"
  view.setUint32(8, perMetre);
  view.setUint32(12, perMetre);
  chunk[16] = 1; // unit: metre
  view.setUint32(17, crc(chunk.subarray(4, 17)));
  const result = new Uint8Array(png.length + chunk.length);
  result.set(png.subarray(0, HEADER_END));
  result.set(chunk, HEADER_END);
  result.set(png.subarray(HEADER_END), HEADER_END + chunk.length);
  return result;
}

// The project name as a file name: no path or reserved characters, no control or direction marks.
export function fileName(project, extension, date) {
  const name = String(project)
    .replace(/[\\/:*?"<>|\p{Cc}\p{Cf}]+/gu, " ")
    .replace(/\s+/g, " ")
    .slice(0, 60)
    .replace(/^[. ]+|[. ]+$/g, "");
  const two = (n) => String(n).padStart(2, "0");
  return `${name || "תוכנית"}-${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}.${extension}`;
}
