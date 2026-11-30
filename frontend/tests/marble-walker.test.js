import assert from "node:assert/strict";
import { test } from "node:test";
import {
  CYCLE, FIGURE_BOX, JOINT, MAX_STEP, PHASES, STRIDE,
  createMarbles, createRng, createSimulation, fitFigure, marbleCountFor, marbleTargets, phaseAt, settle, stepSimulation, walkPose,
} from "../js/marble-walker.js";

const near = (actual, expected, tolerance = 1e-6) =>
  assert.ok(Math.abs(actual - expected) <= tolerance, `${actual} is not ${expected}`);
const finite = (values, what) => {
  for (const value of values) assert.ok(Number.isFinite(value), `${what} holds ${value}`);
};
const simulation = (count, seed = 7, halfWidth = 1.2) => createSimulation({ count, rng: createRng(seed), halfWidth });
const run = (sim, seconds, dt = 1 / 60) => {
  for (let i = 0; i < Math.round(seconds / dt); i++) stepSimulation(sim, dt);
  return sim;
};
// The largest distance between a marble and its place on the body.
const worstGap = (sim) => {
  let worst = 0;
  for (let i = 0; i < sim.count; i++) {
    worst = Math.max(worst, Math.hypot(sim.x[i] - sim.targets[2 * i], sim.y[i] - sim.targets[2 * i + 1]));
  }
  return worst;
};
const startOf = (name) => {
  let time = 0;
  for (const [phase, seconds] of PHASES) {
    if (phase === name) return time;
    time += seconds;
  }
  throw new Error(`no phase ${name}`);
};

test("the same seed gives the same random numbers, in [0, 1)", () => {
  const a = createRng(42);
  const b = createRng(42);
  const other = createRng(43);
  const values = Array.from({ length: 50 }, () => a());
  assert.deepEqual(values, Array.from({ length: 50 }, () => b()));
  assert.notDeepEqual(values, Array.from({ length: 50 }, () => other()));
  for (const value of values) assert.ok(value >= 0 && value < 1);
});

test("the walk cycle is periodic", () => {
  for (const phase of [0, 0.13, 0.5, 0.99]) {
    const pose = walkPose(phase);
    for (const same of [phase + 1, phase + 7, phase - 3]) {
      const again = walkPose(same);
      for (let i = 0; i < pose.length; i++) near(again[i], pose[i], 1e-4);
    }
  }
});

test("the legs swing in opposition, and each arm swings against the leg on its side", () => {
  for (const phase of [0.05, 0.2, 0.25, 0.4, 0.6, 0.75, 0.9]) {
    const pose = walkPose(phase);
    const x = (joint) => pose[2 * joint] - pose[2 * JOINT.hip];
    assert.ok(x(JOINT.nearKnee) * x(JOINT.farKnee) < 0, `knees are on the same side at ${phase}`);
    assert.ok((x(JOINT.nearHand) - x(JOINT.farHand)) * (x(JOINT.nearKnee) - x(JOINT.farKnee)) < 0, `arms follow the legs at ${phase}`);
  }
  // At full stride the feet are far apart, the near one in front, then the far one.
  const feet = (phase) => walkPose(phase)[2 * JOINT.nearAnkle] - walkPose(phase)[2 * JOINT.farAnkle];
  assert.ok(feet(0.25) > 0.2 && feet(0.75) < -0.2);
  // Half a cycle later the two sides have swapped places.
  const a = walkPose(0.2);
  const b = walkPose(0.7);
  for (const [near_, far] of [["nearKnee", "farKnee"], ["nearAnkle", "farAnkle"], ["nearHand", "farHand"]]) {
    near(a[2 * JOINT[near_]], b[2 * JOINT[far]], 1e-4);
    near(a[2 * JOINT[near_] + 1], b[2 * JOINT[far] + 1], 1e-4);
  }
});

test("a foot is always on the ground and the body bobs a little", () => {
  const hips = [];
  for (let step = 0; step < 100; step++) {
    const pose = walkPose(step / 100);
    const lowest = Math.max(pose[2 * JOINT.nearAnkle + 1], pose[2 * JOINT.farAnkle + 1], pose[2 * JOINT.nearToe + 1], pose[2 * JOINT.farToe + 1]);
    assert.ok(lowest <= FIGURE_BOX.maxY && lowest > FIGURE_BOX.maxY - 0.05, `lowest foot at ${lowest}`);
    hips.push(pose[2 * JOINT.hip + 1]);
  }
  const bob = Math.max(...hips) - Math.min(...hips);
  assert.ok(bob > 0.005 && bob < 0.08, `bob ${bob}`);
});

test("an odd walk phase still gives a finite pose", () => {
  for (const phase of [NaN, Infinity, -Infinity, undefined, 1e12, -1e12]) finite(walkPose(phase), `pose at ${phase}`);
});

test("every marble's place lies inside the figure's box, in every pose", () => {
  for (const count of [1, 2, 40, 240, 600]) {
    const marbles = createMarbles(count, createRng(3));
    assert.equal(marbles.count, count);
    const targets = new Float32Array(2 * count);
    for (let step = 0; step < 64; step++) {
      marbleTargets(marbles, walkPose(step / 64), targets);
      for (let i = 0; i < count; i++) {
        const r = marbles.size[i];
        const [x, y] = [targets[2 * i], targets[2 * i + 1]];
        assert.ok(x - r >= FIGURE_BOX.minX && x + r <= FIGURE_BOX.maxX, `x ${x} of marble ${i}/${count} at step ${step}`);
        assert.ok(y - r >= FIGURE_BOX.minY && y + r <= FIGURE_BOX.maxY, `y ${y} of marble ${i}/${count} at step ${step}`);
      }
    }
  }
});

test("marbles cover the whole body: head, torso, both arms and both legs", () => {
  const marbles = createMarbles(240, createRng(3));
  const parts = new Set(marbles.part);
  assert.equal(parts.size, 12);
  assert.ok(marbles.radius > 0.005 && marbles.radius < 0.03);
});

test("odd marble counts are brought into range", () => {
  for (const count of [0, -5, NaN, undefined, 0.4]) assert.equal(createMarbles(count, createRng(1)).count, 0);
  assert.equal(createMarbles(12.7, createRng(1)).count, 12);
  assert.equal(createMarbles(1e9, createRng(1)).count, 2000);
  finite([createMarbles(0, createRng(1)).radius], "radius of no marbles");
});

test("the timeline names the right phase at every boundary", () => {
  assert.deepEqual(PHASES.map(([name]) => name), ["walking", "scattering", "apart", "gathering"]);
  near(PHASES.reduce((sum, [, seconds]) => sum + seconds, 0), CYCLE);
  assert.deepEqual(phaseAt(0), { phase: "walking", progress: 0 });
  for (const [name] of PHASES) {
    const at = phaseAt(startOf(name));
    assert.equal(at.phase, name); // exactly on a boundary the new phase has begun
    near(at.progress, 0);
  }
  assert.equal(phaseAt(startOf("scattering") - 1e-6).phase, "walking");
  assert.equal(phaseAt(startOf("gathering") - 1e-6).phase, "apart");
  const last = phaseAt(CYCLE - 1e-6);
  assert.equal(last.phase, "gathering");
  assert.ok(last.progress > 0.999 && last.progress < 1);
  assert.equal(phaseAt(CYCLE).phase, "walking");
  assert.equal(phaseAt(CYCLE * 1000 + startOf("apart") + 0.01).phase, "apart");
  for (const time of [-1, -CYCLE * 3, NaN, Infinity, -Infinity, undefined]) {
    assert.deepEqual(phaseAt(time), { phase: "walking", progress: 0 });
  }
});

test("progress runs from 0 to 1 inside each phase", () => {
  for (let time = 0; time < CYCLE * 2; time += 0.05) {
    const { progress } = phaseAt(time);
    assert.ok(progress >= 0 && progress < 1, `progress ${progress} at ${time}`);
  }
});

test("while walking every marble sits exactly on the body", () => {
  const sim = run(simulation(200), 1);
  assert.equal(sim.phase, "walking");
  near(worstGap(sim), 0);
});

test("scattering throws the marbles off the body and keeps them in the box", () => {
  const sim = run(simulation(200), startOf("apart") + 0.1);
  assert.equal(sim.phase, "apart");
  let away = 0;
  for (let i = 0; i < sim.count; i++) {
    if (Math.hypot(sim.x[i] - sim.targets[2 * i], sim.y[i] - sim.targets[2 * i + 1]) > 0.1) away++;
    assert.ok(Math.abs(sim.x[i]) <= sim.halfWidth + 1e-6, `marble ${i} left the box sideways`);
    assert.ok(sim.y[i] <= FIGURE_BOX.maxY + 1e-6, `marble ${i} fell through the floor`);
  }
  assert.ok(away > sim.count * 0.9, `${away} of ${sim.count} marbles left the body`);
});

test("marbles come to rest while apart", () => {
  const sim = run(simulation(200), startOf("gathering") - 0.05);
  let moving = 0;
  for (let i = 0; i < sim.count; i++) if (Math.hypot(sim.vx[i], sim.vy[i]) > 0.6) moving++;
  assert.ok(moving < sim.count * 0.1, `${moving} marbles still fly`);
});

test("after scattering and a full gathering every marble is back on its place", () => {
  const sim = run(simulation(200), CYCLE - 0.02);
  assert.equal(sim.phase, "gathering");
  assert.ok(worstGap(sim) < 0.02, `gap ${worstGap(sim)} just before the end`);
  run(sim, 0.1);
  assert.equal(sim.phase, "walking");
  near(worstGap(sim), 0);
  // And again after several more cycles.
  run(sim, CYCLE * 3);
  assert.equal(sim.phase, "walking");
  near(worstGap(sim), 0);
});

test("the gathering never jumps: a marble moves a little each frame", () => {
  const sim = run(simulation(120), startOf("gathering") - 0.1);
  const before = new Float32Array(sim.count * 2);
  for (let frame = 0; frame < 60 * 3; frame++) {
    for (let i = 0; i < sim.count; i++) [before[2 * i], before[2 * i + 1]] = [sim.x[i], sim.y[i]];
    stepSimulation(sim, 1 / 60);
    for (let i = 0; i < sim.count; i++) {
      const moved = Math.hypot(sim.x[i] - before[2 * i], sim.y[i] - before[2 * i + 1]);
      assert.ok(moved < 0.25, `marble ${i} jumped ${moved} in ${sim.phase}`);
    }
  }
});

test("the same seed gives the same simulation, another seed a different one", () => {
  const snapshot = (seed) => {
    const sim = run(simulation(150, seed), startOf("apart") + 0.5);
    return [...sim.x, ...sim.y];
  };
  assert.deepEqual(snapshot(11), snapshot(11));
  assert.notDeepEqual(snapshot(11), snapshot(12));
});

test("no marbles and a single marble run a whole cycle", () => {
  for (const count of [0, 1]) {
    const sim = run(simulation(count), CYCLE + 1, 1 / 30);
    assert.equal(sim.count, count);
    assert.equal(sim.phase, "walking");
    finite([...sim.x, ...sim.y, ...sim.vx, ...sim.vy, sim.time], `state of ${count}`);
  }
});

test("a zero, negative, huge or broken time step is harmless", () => {
  const sim = run(simulation(80), 1);
  const time = sim.time;
  for (const dt of [0, -1, NaN, undefined, -Infinity]) stepSimulation(sim, dt);
  near(sim.time, time);
  stepSimulation(sim, 3600); // coming back to a tab after an hour
  near(sim.time, time + MAX_STEP);
  stepSimulation(sim, Infinity);
  near(sim.time, time + 2 * MAX_STEP);
  assert.equal(sim.phase, "walking");
  // Huge steps all through a scatter: nothing explodes.
  for (let i = 0; i < 2000; i++) stepSimulation(sim, 1e9);
  finite([...sim.x, ...sim.y, ...sim.vx, ...sim.vy], "state after huge steps");
  for (let i = 0; i < sim.count; i++) assert.ok(Math.abs(sim.x[i]) <= sim.halfWidth + 1e-6 && sim.y[i] <= FIGURE_BOX.maxY + 1e-6);
});

test("a box with no width keeps the marbles finite", () => {
  for (const halfWidth of [0, -1, NaN, undefined, Infinity]) {
    const sim = run(createSimulation({ count: 30, rng: createRng(5), halfWidth }), CYCLE, 1 / 30);
    finite([...sim.x, ...sim.y], `state with half width ${halfWidth}`);
  }
});

test("settle puts every marble on a still pose", () => {
  const sim = run(simulation(100), startOf("apart"));
  settle(sim, 0.3);
  near(worstGap(sim), 0);
  const pose = walkPose(0.3);
  for (let i = 0; i < pose.length; i++) near(sim.pose[i], pose[i]);
  finite([...sim.vx, ...sim.vy], "velocities");
  assert.ok(sim.vx.every((v) => v === 0) && sim.vy.every((v) => v === 0));
});

test("the figure fits its canvas, and an empty canvas gives zeros", () => {
  const fit = fitFigure(420, 340);
  assert.ok(fit.scale > 0);
  assert.ok(fit.top >= 0, "the head is inside the canvas");
  assert.ok(fit.top + FIGURE_BOX.maxY * fit.scale <= 340, "the feet are inside the canvas");
  near(fit.centre, 210);
  near(fit.halfWidth * fit.scale, 210);
  // A narrow canvas: the figure's box still fits sideways.
  const narrow = fitFigure(60, 400);
  assert.ok((FIGURE_BOX.maxX - FIGURE_BOX.minX) * narrow.scale <= 60 + 1e-6);
  for (const [width, height] of [[0, 0], [0, 300], [300, 0], [-5, 20], [NaN, 100], [100, undefined], [Infinity, Infinity]]) {
    const empty = fitFigure(width, height);
    finite(Object.values(empty), `fit of ${width} x ${height}`);
    assert.equal(empty.scale, 0);
  }
});

test("the marble count follows the figure's size and stays bounded", () => {
  assert.equal(marbleCountFor(0), 0);
  assert.equal(marbleCountFor(NaN), 0);
  assert.equal(marbleCountFor(-10), 0);
  const [small, large, huge] = [marbleCountFor(130), marbleCountFor(320), marbleCountFor(1e6)];
  assert.ok(small > 0 && small < large && large <= huge);
  assert.ok(huge <= 320);
  assert.ok(marbleCountFor(1) >= 1);
});

test("a stride takes about a second", () => {
  assert.ok(STRIDE > 0.7 && STRIDE < 1.6);
});
