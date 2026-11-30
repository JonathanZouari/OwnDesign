import test from "node:test";
import assert from "node:assert/strict";
import {
  BURST_MS, CAMERA, COUNT, DURATION_MS, createFigure, place, project, rotateY, timeline,
} from "../js/marble-logic.js";

const finite = (object) => Object.values(object).filter((value) => typeof value === "number").every(Number.isFinite);

test("builds the requested number of marbles", () => {
  assert.equal(createFigure(300).length, 300);
});

test("keeps the count inside its limits", () => {
  assert.equal(createFigure(0).length, COUNT.min);
  assert.equal(createFigure(-50).length, COUNT.min);
  assert.equal(createFigure(1e9).length, COUNT.max);
  assert.equal(createFigure(COUNT.min).length, COUNT.min);
  assert.equal(createFigure(COUNT.max).length, COUNT.max);
  assert.equal(createFigure(200.7).length, 200);
});

test("falls back to the default count on invalid input", () => {
  for (const bad of [undefined, null, NaN, Infinity, "500", {}]) {
    assert.equal(createFigure(bad).length, COUNT.default, String(bad));
  }
});

test("the figure is the same every time and every value is finite", () => {
  const figure = createFigure();
  assert.deepEqual(figure, createFigure());
  for (const marble of figure) {
    assert.ok(finite(marble) && finite(marble.burst) && marble.radius > 0);
  }
});

test("the figure has a head on top, two arms and two legs", () => {
  const figure = createFigure();
  const parts = new Set(figure.map((marble) => marble.part));
  assert.deepEqual([...parts].sort(), ["arm-left", "arm-right", "head", "leg-left", "leg-right", "torso"]);
  const heights = (part) => figure.filter((marble) => marble.part === part).map((marble) => marble.y);
  assert.ok(Math.min(...heights("head")) > Math.max(...heights("leg-left")));
  assert.ok(figure.filter((m) => m.part === "arm-left").every((m) => m.x < 0));
  assert.ok(figure.filter((m) => m.part === "arm-right").every((m) => m.x > 0));
  assert.ok(figure.every((m) => Math.abs(m.x) <= 1 && Math.abs(m.y) <= 1.1));
});

test("timeline runs idle, burst, rebuild and back to idle", () => {
  assert.deepEqual(timeline(0), { phase: "burst", amount: 0 });
  assert.equal(timeline(BURST_MS / 2).phase, "burst");
  assert.equal(timeline(BURST_MS).amount, 1);
  assert.equal(timeline(DURATION_MS - 1).phase, "rebuild");
  assert.deepEqual(timeline(DURATION_MS), { phase: "idle", amount: 0 });
  assert.deepEqual(timeline(DURATION_MS * 10), { phase: "idle", amount: 0 });
});

test("timeline stays between 0 and 1 and treats bad time safely", () => {
  for (let ms = 0; ms <= DURATION_MS; ms += 7) {
    const { amount } = timeline(ms);
    assert.ok(amount >= 0 && amount <= 1, `${ms}: ${amount}`);
  }
  assert.deepEqual(timeline(-100), { phase: "burst", amount: 0 });
  for (const bad of [NaN, undefined, Infinity]) assert.deepEqual(timeline(bad), { phase: "idle", amount: 0 });
});

test("a marble is exactly home at amount 0 and comes toward the viewer at amount 1", () => {
  for (const marble of createFigure()) {
    const home = rotateY(marble, 0.7);
    assert.deepEqual(place(marble, 0.7, 0), home);
    const out = place(marble, 0.7, 1);
    assert.ok(out.z > home.z + 0.5 && out.z < CAMERA, `${out.z}`);
  }
});

test("rotating a full turn returns to the start and keeps height", () => {
  const point = { x: 0.3, y: 0.5, z: -0.2 };
  const turned = rotateY(point, Math.PI * 2);
  for (const axis of ["x", "y", "z"]) assert.ok(Math.abs(turned[axis] - point[axis]) < 1e-9);
  assert.equal(rotateY(point, 1.2).y, point.y);
});

test("projection centres the origin and enlarges near marbles", () => {
  const middle = project({ x: 0, y: 0, z: 0 }, 400, 500);
  assert.deepEqual([middle.x, middle.y], [200, 250]);
  assert.ok(project({ x: 0, y: 0, z: 2 }, 400, 500).scale > middle.scale);
});

test("projection never produces unusable numbers", () => {
  for (const point of [{ x: 1, y: 1, z: CAMERA }, { x: 1, y: 1, z: CAMERA * 3 }, { x: 0, y: 0, z: -100 }]) {
    const result = project(point, 400, 500);
    assert.ok(finite(result) && result.scale > 0);
  }
  assert.ok(finite(project({ x: 1, y: 1, z: 0 }, 0, 0)));
});
