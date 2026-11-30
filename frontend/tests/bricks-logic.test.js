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

// ---- Walking ----

const W = B.WALK;
const legTime = (width) => (width - 2 * W.margin) / W.speed;

test("legs and arms belong to a limb, everything else to the body", () => {
  for (const brick of B.figureBricks()) {
    const centre = brick.x + brick.w / 2;
    if (brick.detail === "foot" || brick.detail === "leg") assert.equal(brick.limb, centre < 3 ? "left-leg" : "right-leg", brick.id);
    else if (brick.detail === "arm" || brick.detail === "hand") assert.equal(brick.limb, centre < 3 ? "left-arm" : "right-arm", brick.id);
    else assert.equal(brick.limb, null, brick.id);
  }
  assert.ok(B.LIMB_PIVOT.leg.y > 0 && B.LIMB_PIVOT.arm.y > B.LIMB_PIVOT.leg.y);
});

test("walkAt keeps the figure inside its track", () => {
  for (const width of [2 * W.margin + 1, 20, 28.7, 35, 80]) {
    const limit = width / 2 - W.margin + 1e-9;
    for (let t = -40; t < 80; t += 0.037) {
      const walk = B.walkAt(t, width);
      assert.ok(walk.x >= -limit && walk.x <= limit, `x ${walk.x} at t=${t}, width ${width}`);
    }
  }
});

test("walkAt starts in the middle heading right, and turns round at each edge", () => {
  const width = 30;
  const half = width / 2 - W.margin;
  const start = B.walkAt(0, width);
  assert.ok(Math.abs(start.x) < 1e-9);
  assert.ok(start.facing > 0, "facing +x");
  const atEdge = legTime(width) / 2;
  assert.ok(Math.abs(B.walkAt(atEdge, width).x - half) < 1e-6, "reaches the right edge");
  assert.ok(B.walkAt(atEdge - 0.5, width).facing > 0);
  const back = atEdge + W.turn + 0.5;
  assert.ok(B.walkAt(back, width).facing < 0, "faces -x after the turn");
  assert.ok(B.walkAt(back, width).x < half, "and walks back");
  assert.ok(Math.abs(B.walkAt(atEdge + W.turn / 2, width).facing) < 0.2, "turns through facing the viewer");
  const leftEdge = atEdge + W.turn + legTime(width);
  assert.ok(Math.abs(B.walkAt(leftEdge, width).x + half) < 1e-6, "reaches the left edge");
  assert.ok(B.walkAt(leftEdge + W.turn + 0.5, width).facing > 0, "and turns right again");
});

test("walkAt is continuous: no jumps between close times", () => {
  const width = 30;
  let previous = B.walkAt(-5, width);
  for (let t = -5 + 0.01; t < 40; t += 0.01) {
    const walk = B.walkAt(t, width);
    assert.ok(Math.abs(walk.x - previous.x) <= W.speed * 0.01 + 1e-6, `x jumps at ${t}`);
    assert.ok(Math.abs(walk.facing - previous.facing) < 0.1, `facing jumps at ${t}`);
    assert.ok(Math.abs(walk.legSwing - previous.legSwing) < 0.05, `legs jump at ${t}`);
    assert.ok(Math.abs(walk.armSwing - previous.armSwing) < 0.05, `arms jump at ${t}`);
    assert.ok(Math.abs(walk.bob - previous.bob) < 0.02, `bob jumps at ${t}`);
    previous = walk;
  }
});

test("legs swing alternately with arms opposite, within limits, and the body dips as the legs spread", () => {
  let seenForward = false;
  let seenBack = false;
  for (let t = 0; t < 5; t += 0.013) {
    const walk = B.walkAt(t, 30);
    assert.ok(Math.abs(walk.legSwing) <= W.leg + 1e-9);
    assert.ok(Math.abs(walk.armSwing) <= W.arm + 1e-9);
    assert.ok(walk.legSwing * walk.armSwing <= 1e-12, "arms swing against the legs");
    assert.ok(walk.bob <= 0 && walk.bob >= -0.4, `bob ${walk.bob}`);
    if (walk.legSwing > W.leg * 0.9) seenForward = true;
    if (walk.legSwing < -W.leg * 0.9) seenBack = true;
  }
  assert.ok(seenForward && seenBack, "a full swing both ways");
});

test("walkAt returns finite, bounded values for any time and width", () => {
  const times = [0, -1, -1e6, 1e12, -1e12, 1e300, NaN, Infinity, -Infinity, undefined, null, "2"];
  const widths = [0, 1e-9, 1, 2 * W.margin, 2 * W.margin + 0.1, 30, 1e6, 1e300, -5, NaN, Infinity, undefined, "x"];
  for (const t of times) {
    for (const width of widths) {
      const walk = B.walkAt(t, width);
      for (const key of ["x", "facing", "legSwing", "armSwing", "bob"]) assert.ok(Number.isFinite(walk[key]), `${key} at t=${t} width=${width}`);
      assert.ok(Math.abs(walk.facing) <= Math.PI / 2 + 1e-9);
      assert.ok(Math.abs(walk.legSwing) <= W.leg + 1e-9 && walk.bob <= 0 && walk.bob >= -0.4);
      const w = Number(width);
      const limit = Number.isFinite(w) && w > 2 * W.margin ? w / 2 - W.margin : 0;
      assert.ok(Math.abs(walk.x) <= limit * (1 + 1e-12) + 1e-9, `x ${walk.x} at t=${t} width=${width}`);
    }
  }
});

test("a box too narrow for a track walks on the spot", () => {
  for (const width of [0, 1, 2 * W.margin]) {
    assert.equal(B.walkAt(3.3, width).x, 0);
    assert.notEqual(B.walkAt(0.2, width).legSwing, B.walkAt(0.5, width).legSwing);
  }
});

test("the assembled spell is long enough to read as walking", () => {
  assert.ok(B.PHASES.burst + (B.LOOP - B.PHASES.rest) >= 3, "at least three seconds assembled per loop");
});
