import assert from "node:assert/strict";
import { test } from "node:test";

import * as B from "../js/bricks-logic.js";

const overlaps = (a, b) =>
  a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h && a.z < b.z + b.d && b.z < a.z + a.d;

const inUnit = (value) => Number.isFinite(value) && value >= 0 && value <= 1;

test("the figure has a sensible number of bricks, each a whole-stud box in a palette colour", () => {
  const bricks = B.figureBricks();
  assert.ok(bricks.length >= 30 && bricks.length <= 80, `${bricks.length} bricks`);
  const colours = new Set(Object.values(B.PALETTE));
  assert.ok(colours.size >= 5 && colours.size <= 6, "a palette of five or six colours");
  for (const brick of bricks) {
    for (const key of ["x", "y", "z", "w", "h", "d"]) assert.ok(Number.isInteger(brick[key]), `${brick.id}.${key} is an integer`);
    assert.ok(brick.w >= 1 && brick.d >= 1 && brick.h >= 1, `${brick.id} has a size`);
    assert.ok(colours.has(brick.color), `${brick.id} colour ${brick.color} is in the palette`);
  }
  assert.equal(new Set(bricks.map((b) => b.id)).size, bricks.length, "ids are unique");
  assert.deepEqual(new Set(bricks.map((b) => b.color)), colours, "every palette colour is used");
});

test("the figure has legs, torso, arms, head and a hat", () => {
  const parts = new Set(B.figureBricks().map((b) => b.part));
  for (const part of ["foot", "leg", "torso", "arm", "head", "hat"]) assert.ok(parts.has(part), part);
});

test("no two bricks overlap at home and the figure stands on y = 0", () => {
  const bricks = B.figureBricks();
  for (let i = 0; i < bricks.length; i++) {
    for (let j = i + 1; j < bricks.length; j++) {
      assert.ok(!overlaps(bricks[i], bricks[j]), `${bricks[i].id} overlaps ${bricks[j].id}`);
    }
  }
  assert.equal(Math.min(...bricks.map((b) => b.y)), 0);
});

test("the bricks clutch together into one piece, as real stud bricks would", () => {
  const bricks = B.figureBricks();
  const clutched = (a, b) =>
    (a.y + a.h === b.y || b.y + b.h === a.y) && a.x < b.x + b.w && b.x < a.x + a.w && a.z < b.z + b.d && b.z < a.z + a.d;
  const reached = new Set([0]);
  const queue = [0];
  while (queue.length) {
    const i = queue.pop();
    bricks.forEach((other, j) => {
      if (!reached.has(j) && clutched(bricks[i], other)) {
        reached.add(j);
        queue.push(j);
      }
    });
  }
  const loose = bricks.filter((_, i) => !reached.has(i)).map((b) => b.id);
  assert.deepEqual(loose, [], "every brick is joined to the figure through studs");
});

test("figureBricks returns a fresh copy each time", () => {
  const first = B.figureBricks();
  first[0].x = 999;
  assert.notEqual(B.figureBricks()[0].x, 999);
});

test("scatter is deterministic per seed and differs across seeds", () => {
  const bricks = B.figureBricks();
  const a = B.scatterOffsets(bricks, 7);
  assert.deepEqual(B.scatterOffsets(bricks, 7), a);
  assert.notDeepEqual(B.scatterOffsets(bricks, 8), a);
  assert.equal(a.length, bricks.length);
  for (const s of a) {
    for (const key of ["dx", "dy", "dz", "ax", "ay", "az", "angle", "jitter"]) assert.ok(Number.isFinite(s[key]), key);
    const distance = Math.hypot(s.dx, s.dy, s.dz);
    assert.ok(distance > 1 && distance < 12, `scatter distance ${distance}`);
    assert.ok(Math.abs(Math.hypot(s.ax, s.ay, s.az) - 1) < 1e-9, "spin axis is a unit vector");
    assert.ok(inUnit(s.jitter));
  }
});

test("scatter tolerates odd seeds and inputs without throwing", () => {
  const bricks = B.figureBricks();
  for (const seed of [0, -1, 1.5, 2 ** 40, NaN, Infinity, undefined, "x"]) {
    const offsets = B.scatterOffsets(bricks, seed);
    assert.equal(offsets.length, bricks.length);
    assert.ok(offsets.every((s) => Number.isFinite(s.dx + s.dy + s.dz + s.angle)), String(seed));
  }
  assert.deepEqual(B.scatterOffsets([], 1), []);
  assert.deepEqual(B.scatterOffsets(undefined, 1), []);
});

test("phaseAt walks the loop: hold, burst, float, assemble, rest", () => {
  const P = B.PHASES;
  assert.equal(B.phaseAt(0).name, "hold");
  assert.equal(B.phaseAt(0).progress, 0);
  assert.equal(B.phaseAt(P.burst).name, "burst");
  assert.equal(B.phaseAt(P.float).name, "float");
  assert.equal(B.phaseAt(P.assemble).name, "assemble");
  assert.equal(B.phaseAt(P.rest).name, "rest");
  assert.equal(B.phaseAt(B.LOOP).name, "hold", "the loop end wraps to the start");
  assert.equal(B.phaseAt(B.LOOP - 1e-6).name, "rest");
  assert.ok(B.phaseAt(P.burst - 1e-6).name === "hold");
  assert.ok(B.LOOP >= 6 && B.LOOP <= 8);
});

test("phaseAt and apartnessAt stay finite and in 0..1 for any t", () => {
  const P = B.PHASES;
  const times = [0, P.burst, P.float, P.assemble, P.rest, B.LOOP, -1, -B.LOOP * 3.5, 1e12, -1e12, 1e300, NaN, Infinity, -Infinity, undefined, null, "3"];
  for (let t = -2; t < 16; t += 0.01) times.push(t);
  for (const t of times) {
    const phase = B.phaseAt(t);
    assert.ok(inUnit(phase.progress), `progress at ${t}`);
    assert.ok(Number.isFinite(phase.time) && phase.time >= 0 && phase.time < B.LOOP, `time at ${t}`);
    for (const rank of [0, 0.5, 1, -3, 7, NaN]) {
      for (const jitter of [0, 1, NaN]) assert.ok(inUnit(B.apartnessAt(t, rank, jitter)), `apartness at t=${t} rank=${rank}`);
    }
  }
});

test("bricks are home while holding, apart while floating, and home again at rest", () => {
  const P = B.PHASES;
  for (const rank of [0, 0.3, 1]) {
    assert.equal(B.apartnessAt(0, rank), 0);
    assert.equal(B.apartnessAt(P.burst - 0.01, rank), 0);
    assert.equal(B.apartnessAt((P.float + P.assemble) / 2, rank), 1);
    assert.equal(B.apartnessAt(P.rest + 0.01, rank), 0);
    assert.equal(B.apartnessAt(B.LOOP, rank), 0);
  }
});

test("reassembly runs bottom-up: low bricks land before high ones", () => {
  const P = B.PHASES;
  const mid = P.assemble + (P.rest - P.assemble) * 0.45;
  assert.ok(B.apartnessAt(mid, 0) < B.apartnessAt(mid, 1), "the bottom brick is nearer home");
  const landed = (rank) => {
    for (let t = P.assemble; t <= P.rest; t += 0.005) if (B.apartnessAt(t, rank) === 0) return t;
    return Infinity;
  };
  assert.ok(landed(0) < landed(0.5) && landed(0.5) < landed(1));
});

test("brickRanks orders bricks bottom-up in 0..1", () => {
  const bricks = B.figureBricks();
  const ranks = B.brickRanks(bricks);
  assert.equal(ranks.length, bricks.length);
  assert.ok(ranks.every(inUnit));
  const lowest = bricks.findIndex((b) => b.y === 0);
  const highest = bricks.reduce((best, b, i) => (b.y > bricks[best].y ? i : best), 0);
  assert.ok(ranks[lowest] < ranks[highest]);
  assert.deepEqual(B.brickRanks([]), []);
});
