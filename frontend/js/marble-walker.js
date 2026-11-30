// The landing page's walking figure made of marbles: pose, marble places, timeline and particle step.
// Pure functions, no DOM. Units are figure heights: x is 0 at the hips and grows forwards, y is 0 above
// the head and 1 on the ground. Randomness only comes from the generator handed in.

export const FIGURE_BOX = { minX: -0.36, maxX: 0.36, minY: 0, maxY: 1 };
export const PHASES = [["walking", 5], ["scattering", 1.75], ["apart", 1], ["gathering", 2]]; // seconds
export const CYCLE = PHASES.reduce((sum, [, seconds]) => sum + seconds, 0);
export const STRIDE = 1.1; // seconds for one full walk cycle (two steps)
export const MAX_STEP = 0.05; // seconds; a longer frame (a tab that was away) is cut to this
const MAX_MARBLES = 2000;

const clamp = (value, min, max) => Math.min(Math.max(value, min), max);
const TAU = Math.PI * 2;

// mulberry32: small, fast, and the same sequence for the same seed.
export function createRng(seed = 1) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Where in the cycle a moment falls. Time before the start, or not a number, counts as the start.
export function phaseAt(time, out = {}) {
  const t = Number.isFinite(time) && time > 0 ? time % CYCLE : 0;
  let start = 0;
  for (const [phase, seconds] of PHASES) {
    if (t < start + seconds) {
      out.phase = phase;
      out.progress = (t - start) / seconds;
      return out;
    }
    start += seconds;
  }
  out.phase = PHASES[0][0]; // rounding put t on the very end of the cycle
  out.progress = 0;
  return out;
}

/* ---------- skeleton ---------- */

export const JOINT = {
  head: 0, neck: 1, hip: 2, shoulder: 3, nearElbow: 4, nearHand: 5, farElbow: 6, farHand: 7,
  nearKnee: 8, nearAnkle: 9, nearToe: 10, farKnee: 11, farAnkle: 12, farToe: 13,
};
const JOINTS = 14;
const LENGTH = { thigh: 0.235, shin: 0.235, foot: 0.07, torso: 0.29, upperArm: 0.16, forearm: 0.15 };
const HEAD_RADIUS = 0.072;
const SOLE = FIGURE_BOX.maxY - 0.032; // height of the ankle of a standing foot
const LEAN = 0.06; // radians the torso leans into the walk
const SWING = 0.36; // radians a thigh swings either way

// Writes knee, ankle and toe relative to a hip at (0, 0); returns how far below the hip the foot reaches.
function leg(pose, knee, ankle, toe, angle) {
  const swing = Math.sin(angle);
  const lift = Math.max(0, Math.cos(angle + 0.35)); // the knee folds while the leg swings forwards
  const thigh = 0.04 + SWING * swing;
  const shin = thigh - 0.12 - 0.95 * lift * lift;
  const pitch = 0.55 * lift * lift - 0.22 * Math.max(0, swing); // toes down in the air, up before the heel lands
  pose[2 * knee] = LENGTH.thigh * Math.sin(thigh);
  pose[2 * knee + 1] = LENGTH.thigh * Math.cos(thigh);
  pose[2 * ankle] = pose[2 * knee] + LENGTH.shin * Math.sin(shin);
  pose[2 * ankle + 1] = pose[2 * knee + 1] + LENGTH.shin * Math.cos(shin);
  pose[2 * toe] = pose[2 * ankle] + LENGTH.foot * Math.cos(pitch);
  pose[2 * toe + 1] = pose[2 * ankle + 1] + LENGTH.foot * Math.sin(pitch);
  return Math.max(pose[2 * ankle + 1], pose[2 * toe + 1]);
}

function arm(pose, elbow, hand, legAngle) {
  const swing = Math.sin(legAngle); // of the leg on the same side: the arm goes the other way
  const upper = 0.05 - 0.5 * swing;
  const lower = upper + 0.2 + 0.3 * Math.max(0, -swing);
  pose[2 * elbow] = pose[2 * JOINT.shoulder] + LENGTH.upperArm * Math.sin(upper);
  pose[2 * elbow + 1] = pose[2 * JOINT.shoulder + 1] + LENGTH.upperArm * Math.cos(upper);
  pose[2 * hand] = pose[2 * elbow] + LENGTH.forearm * Math.sin(lower);
  pose[2 * hand + 1] = pose[2 * elbow + 1] + LENGTH.forearm * Math.cos(lower);
}

// Joint positions (x, y pairs indexed by JOINT) for a walk phase; one full cycle per unit of phase.
export function walkPose(phase, out = new Float32Array(2 * JOINTS)) {
  const cycle = Number.isFinite(phase) ? phase - Math.floor(phase) : 0;
  const near = cycle * TAU;
  const far = near + Math.PI;
  const reach = Math.max(
    leg(out, JOINT.nearKnee, JOINT.nearAnkle, JOINT.nearToe, near),
    leg(out, JOINT.farKnee, JOINT.farAnkle, JOINT.farToe, far),
  );
  // The lower foot stands on the ground, which is what makes the body rise and fall.
  const hipY = SOLE - reach;
  for (let joint = JOINT.nearKnee; joint <= JOINT.farToe; joint++) out[2 * joint + 1] += hipY;
  out[2 * JOINT.hip] = 0;
  out[2 * JOINT.hip + 1] = hipY;
  out[2 * JOINT.neck] = LENGTH.torso * Math.sin(LEAN);
  out[2 * JOINT.neck + 1] = hipY - LENGTH.torso * Math.cos(LEAN);
  out[2 * JOINT.head] = out[2 * JOINT.neck] + 0.018;
  out[2 * JOINT.head + 1] = out[2 * JOINT.neck + 1] - 0.082;
  out[2 * JOINT.shoulder] = out[2 * JOINT.neck] - 0.002;
  out[2 * JOINT.shoulder + 1] = out[2 * JOINT.neck + 1] + 0.035;
  arm(out, JOINT.nearElbow, JOINT.nearHand, near);
  arm(out, JOINT.farElbow, JOINT.farHand, far);
  return out;
}

/* ---------- marbles on the body ---------- */

export const TINT = { body: 0, near: 1, far: 2, light: 3 };
const HEAD = 6;
// Body parts in drawing order, far side first: [from joint, to joint, half width at each end, rest length, tint].
const PARTS = [
  [JOINT.shoulder, JOINT.farElbow, 0.027, 0.023, LENGTH.upperArm, TINT.far],
  [JOINT.farElbow, JOINT.farHand, 0.023, 0.02, LENGTH.forearm, TINT.far],
  [JOINT.hip, JOINT.farKnee, 0.046, 0.034, LENGTH.thigh, TINT.far],
  [JOINT.farKnee, JOINT.farAnkle, 0.032, 0.024, LENGTH.shin, TINT.far],
  [JOINT.farAnkle, JOINT.farToe, 0.024, 0.019, LENGTH.foot, TINT.far],
  [JOINT.neck, JOINT.hip, 0.068, 0.058, LENGTH.torso, TINT.body],
  [JOINT.head, JOINT.head, HEAD_RADIUS, HEAD_RADIUS, 0, TINT.body],
  [JOINT.hip, JOINT.nearKnee, 0.046, 0.034, LENGTH.thigh, TINT.near],
  [JOINT.nearKnee, JOINT.nearAnkle, 0.032, 0.024, LENGTH.shin, TINT.near],
  [JOINT.nearAnkle, JOINT.nearToe, 0.024, 0.019, LENGTH.foot, TINT.near],
  [JOINT.shoulder, JOINT.nearElbow, 0.027, 0.023, LENGTH.upperArm, TINT.near],
  [JOINT.nearElbow, JOINT.nearHand, 0.023, 0.02, LENGTH.forearm, TINT.near],
];
const AREAS = PARTS.map(([, , a, b, length], part) => (part === HEAD ? Math.PI * a * a : length * (a + b)));
const BODY_AREA = AREAS.reduce((sum, area) => sum + area, 0);
const FILL = 0.8; // share of the body's area the marbles cover
const MAX_SIZE = 0.03;
const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5));

// How many marbles each part gets: by area, the rounding left-overs going to the largest remainders.
function shares(count) {
  const exact = AREAS.map((area) => (count * area) / BODY_AREA);
  const given = exact.map(Math.floor);
  let left = count - given.reduce((sum, n) => sum + n, 0);
  const order = exact.map((value, part) => [value - given[part], part]).sort((a, b) => b[0] - a[0]);
  for (let i = 0; left > 0; i = (i + 1) % order.length, left--) given[order[i][1]]++;
  return given;
}

// Marbles bound to the body: each knows its part and its place on that part, so it follows every pose.
export function createMarbles(count, rng) {
  const n = Number.isFinite(count) ? clamp(Math.floor(count), 0, MAX_MARBLES) : 0;
  const radius = clamp(Math.sqrt((FILL * BODY_AREA) / (Math.max(n, 1) * Math.PI)), 0.006, 0.028);
  const marbles = {
    count: n, radius,
    part: new Uint8Array(n), along: new Float32Array(n), across: new Float32Array(n),
    size: new Float32Array(n), tint: new Uint8Array(n),
    release: new Float32Array(n), // 0..1: when it lets go in the scatter
    arrive: new Float32Array(n), // 0..1: when it sets off in the gathering
    depth: new Float32Array(n), // 0..1: how far back on the floor it comes to rest
  };
  let i = 0;
  shares(n).forEach((inPart, part) => {
    const [, , widthA, widthB, , tint] = PARTS[part];
    const rows = clamp(Math.round((widthA + widthB) / 2 / radius), 1, 8);
    const columns = Math.ceil(inPart / rows);
    for (let k = 0; k < inPart; k++, i++) {
      marbles.part[i] = part;
      if (part === HEAD) {
        marbles.along[i] = Math.sqrt((k + 0.5) / inPart); // sunflower packing fills the disc evenly
        marbles.across[i] = k * GOLDEN_ANGLE;
      } else {
        const row = k % rows;
        const stagger = rows > 1 ? (row % 2 ? 0.25 : -0.25) : 0;
        marbles.along[i] = (Math.floor(k / rows) + 0.5 + stagger) / columns;
        marbles.across[i] = rows > 1 ? (row / (rows - 1)) * 2 - 1 : 0;
      }
      marbles.size[i] = Math.min(radius * (0.84 + 0.3 * rng()), MAX_SIZE);
      marbles.tint[i] = tint !== TINT.far && rng() < 0.07 ? TINT.light : tint;
      marbles.depth[i] = rng();
    }
  });
  // The figure comes apart from the head down and is rebuilt from the feet up.
  const standing = marbleTargets(marbles, walkPose(0), new Float32Array(2 * n));
  for (let k = 0; k < n; k++) {
    const height = clamp(1 - standing[2 * k + 1], 0, 1);
    marbles.release[k] = 0.6 * (1 - height) + 0.4 * rng();
    marbles.arrive[k] = 0.7 * height + 0.3 * rng();
  }
  return marbles;
}

// Writes each marble's place (x, y pairs) for a pose.
export function marbleTargets(marbles, pose, out) {
  for (let i = 0; i < marbles.count; i++) {
    const part = PARTS[marbles.part[i]];
    const size = marbles.size[i];
    const ax = pose[2 * part[0]];
    const ay = pose[2 * part[0] + 1];
    if (marbles.part[i] === HEAD) {
      const reach = marbles.along[i] * Math.max(0, HEAD_RADIUS - size);
      out[2 * i] = ax + reach * Math.cos(marbles.across[i]);
      out[2 * i + 1] = ay + reach * Math.sin(marbles.across[i]);
      continue;
    }
    const dx = pose[2 * part[1]] - ax;
    const dy = pose[2 * part[1] + 1] - ay;
    const length = Math.hypot(dx, dy) || 1;
    const along = marbles.along[i];
    const offset = (marbles.across[i] * Math.max(0, part[2] + (part[3] - part[2]) * along - size)) / length;
    out[2 * i] = ax + dx * along - dy * offset;
    out[2 * i + 1] = ay + dy * along + dx * offset;
  }
  return out;
}

/* ---------- simulation ---------- */

const GRAVITY = 3.2; // figure heights per second squared: slower than the real thing, so the fall can be read
const BOUNCE = 0.5;
const RELEASE_SPAN = 0.55; // seconds over which the marbles let go
const GATHER_STAGGER = 0.4; // share of the gathering over which the marbles set off
const FLOOR_BAND = 0.13; // the floor has a little depth, so resting marbles do not form one line
const WALK_SPEED = 0.6; // figure heights per second the ground slides by

export function createSimulation({ count, rng, halfWidth }) {
  const marbles = createMarbles(count, rng);
  const n = marbles.count;
  const sim = {
    count: n, marbles, rng,
    halfWidth: Number.isFinite(halfWidth) ? Math.max(halfWidth, FIGURE_BOX.maxX) : FIGURE_BOX.maxX,
    time: 0, phase: "walking", progress: 0, clock: {},
    since: 0, // seconds since the scatter began
    pace: 1, // 1 while the figure walks, easing to 0 while it is apart
    travel: 0, // distance walked, for the ground marks
    pose: new Float32Array(2 * JOINTS), targets: new Float32Array(2 * n),
    x: new Float32Array(n), y: new Float32Array(n), vx: new Float32Array(n), vy: new Float32Array(n),
    fromX: new Float32Array(n), fromY: new Float32Array(n), // where the gathering picked each marble up
    loose: new Uint8Array(n),
  };
  return settle(sim, 0);
}

// Puts every marble on the body in a still pose (used at the start and for reduced motion).
export function settle(sim, stridePhase) {
  walkPose(stridePhase, sim.pose);
  marbleTargets(sim.marbles, sim.pose, sim.targets);
  for (let i = 0; i < sim.count; i++) {
    sim.x[i] = sim.targets[2 * i];
    sim.y[i] = sim.targets[2 * i + 1];
    // Also where a gathering in progress picks up from, or the marbles would jump on resume.
    sim.fromX[i] = sim.x[i];
    sim.fromY[i] = sim.y[i];
    sim.vx[i] = sim.vy[i] = 0;
    sim.loose[i] = 0;
  }
  return sim;
}

const easeInOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);

function fly(sim, i, dt) {
  const size = sim.marbles.size[i];
  const floor = FIGURE_BOX.maxY - size - sim.marbles.depth[i] * FLOOR_BAND;
  const wall = Math.max(0, sim.halfWidth - size);
  sim.vy[i] += GRAVITY * dt;
  sim.x[i] += sim.vx[i] * dt;
  sim.y[i] += sim.vy[i] * dt;
  if (sim.y[i] >= floor) {
    sim.y[i] = floor;
    sim.vy[i] = sim.vy[i] > 0.35 ? -sim.vy[i] * BOUNCE : 0; // too slow to bounce: it rolls
    sim.vx[i] *= Math.exp(-4 * dt);
  }
  if (Math.abs(sim.x[i]) > wall) {
    sim.x[i] = Math.sign(sim.x[i]) * wall;
    sim.vx[i] *= -0.5;
  }
}

// Advances the animation by dt seconds (cut to MAX_STEP; a bad dt counts as none).
export function stepSimulation(sim, dt) {
  const step = Number.isFinite(dt) || dt === Infinity ? clamp(dt, 0, MAX_STEP) : 0;
  sim.time += step;
  const before = sim.phase;
  const { phase, progress } = phaseAt(sim.time, sim.clock);
  sim.phase = phase;
  sim.progress = progress;
  sim.pace += ((phase === "walking" ? 1 : 0) - sim.pace) * Math.min(1, step * 5);
  sim.travel += WALK_SPEED * sim.pace * step;
  walkPose(sim.time / STRIDE, sim.pose);
  const { targets, marbles } = sim;
  marbleTargets(marbles, sim.pose, targets);

  if (phase !== before) {
    if (phase === "scattering") sim.since = 0;
    if (phase === "gathering") {
      sim.fromX.set(sim.x);
      sim.fromY.set(sim.y);
    }
  }
  if (phase === "scattering" || phase === "apart") sim.since += step;

  for (let i = 0; i < sim.count; i++) {
    const tx = targets[2 * i];
    const ty = targets[2 * i + 1];
    if (phase === "gathering") {
      const t = clamp((progress - marbles.arrive[i] * GATHER_STAGGER) / (1 - GATHER_STAGGER), 0, 1);
      const eased = easeInOut(t);
      sim.x[i] = sim.fromX[i] + (tx - sim.fromX[i]) * eased;
      sim.y[i] = sim.fromY[i] + (ty - sim.fromY[i]) * eased - 0.16 * Math.sin(Math.PI * eased) * (0.4 + 0.6 * marbles.depth[i]);
      sim.vx[i] = sim.vy[i] = 0;
      sim.loose[i] = 0;
    } else if (phase !== "walking" && sim.loose[i]) {
      fly(sim, i, step);
    } else if (phase !== "walking" && sim.since >= marbles.release[i] * RELEASE_SPAN) {
      // Lets go: thrown outwards and a little upwards, never the same twice. The low ones hop, the high ones just fall.
      sim.loose[i] = 1;
      sim.vx[i] = tx * 0.7 + (sim.rng() - 0.5) * 0.9;
      sim.vy[i] = -(0.25 + sim.rng()) * (0.35 + 0.65 * ty);
    } else {
      sim.x[i] = tx;
      sim.y[i] = ty;
      sim.vx[i] = sim.vy[i] = 0;
      sim.loose[i] = 0;
    }
  }
  return sim;
}

/* ---------- fitting a canvas ---------- */

// Maps figure units to a canvas of the given CSS size: x = centre + unit * scale, y = top + unit * scale.
export function fitFigure(width, height) {
  if (!(Number.isFinite(width) && Number.isFinite(height) && width > 0 && height > 0)) {
    return { scale: 0, top: 0, centre: 0, halfWidth: 0 };
  }
  const scale = Math.min(height / 1.07, width / (FIGURE_BOX.maxX - FIGURE_BOX.minX));
  return { scale, top: height - scale * 1.03, centre: width / 2, halfWidth: width / 2 / scale };
}

// A bounded number of marbles: fewer for a small figure, so they stay visible and cheap.
export function marbleCountFor(figureHeight) {
  if (!(Number.isFinite(figureHeight) && figureHeight > 0)) return 0;
  return clamp(Math.round(figureHeight * 0.55), 1, 320);
}
