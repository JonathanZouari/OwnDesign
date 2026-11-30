import test from "node:test";
import assert from "node:assert/strict";
import { PAPERS, buildDrawing, fileName, isEmptyPlan, pageLayout, pixelSize, withDpi } from "../js/export/drawing.js";
import { toDxf } from "../js/export/dxf.js";
import { addFurniture, addOpening, addWall, emptyPlan } from "../js/plan.js";

function samplePlan() {
  let plan = addWall(emptyPlan(), { x: 0, y: 0 }, { x: 600, y: 0 }, "exterior");
  plan = addWall(plan, { x: 600, y: 0 }, { x: 600, y: 400 }, "partition");
  plan = addOpening(plan, plan.walls[0].id, "door", 200);
  plan = addOpening(plan, plan.walls[1].id, "window", 200);
  return addFurniture(plan, { type: "sofa", w: 200, d: 90 }, 300, 250);
}

// DXF is a list of (group code, value) line pairs.
function pairs(dxf) {
  const lines = dxf.trimEnd().split("\r\n");
  assert.equal(lines.length % 2, 0, "every code has a value");
  return Array.from({ length: lines.length / 2 }, (_, i) => [Number(lines[2 * i]), lines[2 * i + 1]]);
}

function entities(dxf) {
  const all = pairs(dxf);
  const start = all.findIndex(([code, value]) => code === 2 && value === "ENTITIES");
  const found = [];
  for (const [code, value] of all.slice(start + 1)) {
    if (code === 0) {
      if (value === "ENDSEC") break;
      found.push({ type: value });
    } else found.at(-1)[code] = code === 8 || code === 1 ? value : Number(value);
  }
  return found;
}

test("knows when there is nothing to export", () => {
  assert.equal(isEmptyPlan(emptyPlan()), true);
  assert.equal(isEmptyPlan(samplePlan()), false);
  assert.equal(isEmptyPlan({ ...emptyPlan(), rooms: [{ id: "r", name: "x", outline: [[0, 0], [100, 0], [0, 100]] }] }), false);
  // A room with neither walls nor an outline draws nothing.
  assert.equal(isEmptyPlan({ ...emptyPlan(), rooms: [{ id: "r", name: "x" }] }), true);
});

test("a wall is cut where it has an opening", () => {
  const { shapes } = buildDrawing(samplePlan());
  assert.equal(shapes.filter((s) => s.layer === "WALLS").length, 4); // two walls, each in two pieces
  const first = shapes.find((s) => s.layer === "WALLS");
  assert.deepEqual(first.points, [[-10, 10], [-10, -10], [160, -10], [160, 10]]);
});

test("a door has a leaf and a quarter arc, a window two lines", () => {
  const openings = buildDrawing(samplePlan()).shapes.filter((s) => s.layer === "OPENINGS");
  assert.equal(openings.filter((s) => s.type === "arc").length, 1);
  assert.equal(openings.filter((s) => s.type === "line").length, 3);
  const arc = openings.find((s) => s.type === "arc");
  assert.deepEqual([arc.cx, arc.cy, arc.r], [160, 0, 80]);
});

test("an opening without its wall is ignored, and openings that overlap cut once", () => {
  const plan = samplePlan();
  const wall = plan.walls[0];
  const odd = {
    ...plan,
    openings: [
      { id: "ghost", wallId: "none", type: "door", offset: 0, width: 80 },
      { id: "a", wallId: wall.id, type: "window", offset: 100, width: 200 },
      { id: "b", wallId: wall.id, type: "window", offset: 150, width: 200 },
    ],
  };
  const { shapes } = buildDrawing(odd);
  assert.equal(shapes.filter((s) => s.layer === "WALLS").length, 3);
  assert.equal(shapes.filter((s) => s.layer === "OPENINGS").length, 4);
});

test("rotated furniture and diagonal walls keep their size", () => {
  let plan = addWall(emptyPlan(), { x: 0, y: 0 }, { x: 300, y: 300 }, "exterior");
  plan = { ...plan, furniture: [{ id: "f", type: "unknown-thing", x: 100, y: 100, w: 200, d: 100, rotation: 90 }] };
  const { shapes, labels } = buildDrawing(plan);
  const item = shapes.find((s) => s.layer === "FURNITURE").points.map(([x, y]) => [Math.round(x) || 0, Math.round(y) || 0]);
  assert.deepEqual(item, [[150, 0], [150, 200], [50, 200], [50, 0]]);
  assert.ok(labels.some((label) => label.text === "unknown-thing"));
});

test("labels carry room names, areas and wall lengths", () => {
  const plan = { ...samplePlan(), rooms: [{ id: "r", name: "<script>alert(1)</script>", outline: [[0, 0], [600, 0], [600, 400], [0, 400]] }] };
  const texts = buildDrawing(plan).labels.map((label) => label.text);
  assert.ok(texts.includes("<script>alert(1)</script>"), "kept as plain text");
  assert.ok(texts.some((text) => text.startsWith("24.0 ")));
  assert.ok(texts.some((text) => text.startsWith("6.00 ")));
});

test("the page turns to fit the plan and the plan stays inside it", () => {
  for (const paper of Object.keys(PAPERS)) {
    for (const bounds of [{ x: -50, y: -50, w: 900, h: 300 }, { x: 0, y: 0, w: 300, h: 900 }, { x: -99000, y: -99000, w: 198000, h: 198000 }, { x: 5, y: 5, w: 0, h: 0 }]) {
      const page = pageLayout(bounds, paper);
      assert.equal(page.width > page.height, bounds.w > bounds.h, `${paper} ${bounds.w}x${bounds.h}`);
      assert.ok(Number.isFinite(page.scale) && page.scale > 0);
      const left = bounds.x * page.scale + page.dx;
      const top = bounds.y * page.scale + page.dy;
      assert.ok(left >= 0 && left + bounds.w * page.scale <= page.width + 1e-6);
      assert.ok(top >= 0 && top + bounds.h * page.scale <= page.height + 1e-6);
    }
  }
});

test("unknown paper falls back to A4", () => {
  assert.equal(pageLayout({ x: 0, y: 0, w: 10, h: 20 }, "A0").width, 210);
});

test("PNG sizes are 300 DPI", () => {
  assert.deepEqual(pixelSize({ width: 210, height: 297 }), { width: 2480, height: 3508 });
  assert.deepEqual(pixelSize({ width: 420, height: 297 }), { width: 4961, height: 3508 });
});

test("a PNG gets its resolution written after the header", () => {
  const header = new Uint8Array(45);
  header.set([137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 13, 73, 72, 68, 82]);
  const result = withDpi(header, 300);
  assert.equal(result.length, header.length + 21);
  assert.equal(String.fromCharCode(...result.slice(37, 41)), "pHYs");
  assert.equal(new DataView(result.buffer).getUint32(41), 11811);
  assert.deepEqual(withDpi(new Uint8Array([1, 2, 3]), 300), new Uint8Array([1, 2, 3]));
});

test("file names are safe", () => {
  const day = new Date(2026, 10, 30);
  assert.equal(fileName("הדירה שלי", "dxf", day), "הדירה שלי-2026-11-30.dxf");
  assert.equal(fileName('a/b\\c:d*e?f"g<h>i|j', "png", day), "a b c d e f g h i j-2026-11-30.png");
  assert.equal(fileName("../..", "png", day), "תוכנית-2026-11-30.png");
  assert.equal(fileName("", "png", day), "תוכנית-2026-11-30.png");
  assert.equal(fileName("x‮gnp.exe\n", "dxf", day), "x gnp.exe-2026-11-30.dxf");
  assert.ok(fileName("a".repeat(500), "dxf", day).length < 80);
});

test("DXF has the four layers, centimetres and an end marker", () => {
  const dxf = toDxf(buildDrawing(samplePlan()));
  const all = pairs(dxf);
  assert.deepEqual(all.at(-1), [0, "EOF"]);
  const layers = all.flatMap(([code, value], i) => (code === 0 && value === "LAYER" ? [all[i + 1][1]] : []));
  assert.deepEqual(layers, ["WALLS", "OPENINGS", "FURNITURE", "NOTES"]);
  assert.ok(dxf.includes("$INSUNITS\r\n70\r\n5"));
  assert.ok(/^[\x20-\x7e\r\n]*$/.test(dxf), "ASCII only");
});

test("DXF entities sit on their layers with the Y axis pointing up", () => {
  const found = entities(toDxf(buildDrawing(samplePlan())));
  const on = (layer) => found.filter((e) => e[8] === layer);
  assert.equal(on("WALLS").length, 16);
  assert.equal(on("FURNITURE").length, 4);
  assert.equal(on("OPENINGS").length, 4);
  assert.ok(on("FURNITURE").every((e) => e[20] <= -205 && e[20] >= -295), "plan y 250 is drawn at -250");
  const note = on("NOTES")[0];
  assert.equal(note.type, "TEXT");
  assert.equal(note[1], "Conceptual plan only. Not for construction.");
  const arc = on("OPENINGS").find((e) => e.type === "ARC");
  // The door on a wall running right swings downward on screen: the lower right quadrant in CAD.
  assert.deepEqual([arc[10], arc[20], arc[40], arc[50], arc[51]], [160, 0, 80, 270, 0]);
});

test("DXF never contains unusable numbers or room names", () => {
  const plan = { ...samplePlan(), rooms: [{ id: "r", name: "SECRET-ROOM", outline: [[0, 0], [600, 0], [600, 400]] }] };
  plan.furniture = [...plan.furniture, { id: "bad", type: "chair", x: NaN, y: 0, w: 10, d: 10, rotation: 0 }];
  const dxf = toDxf(buildDrawing(plan));
  assert.ok(!/NaN|Infinity|SECRET/.test(dxf));
  assert.equal(entities(dxf).filter((e) => e[8] === "FURNITURE").length, 4);
});
