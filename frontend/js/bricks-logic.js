// Pure logic of the brick figure on the home page: the figure, its scatter and the loop timeline.
// No three.js and no DOM, so node tests can import it.
//
// Grid: x and z count studs (1 = one stud pitch), y counts plates (a brick is 3 plates tall).
// A brick's x, y, z is its minimum corner; w, d are its footprint in studs, h its height in plates.

/** World height of one plate, in stud pitches. */
export const PLATE = 0.4;
export const BRICK = 3;

/** Bright toy colours, tuned to sit next to the site's terracotta and moss. */
export const PALETTE = Object.freeze({
  red: "#d64b3a",
  yellow: "#f2b33d",
  blue: "#3a72c9",
  green: "#4f9a5f",
  cream: "#f3ece0",
  charcoal: "#2e3035",
});

// [part, colour, x, y, z, w, d, h]. y in plates; h defaults to a full brick.
const LAYOUT = [
  ["foot", "charcoal", 0, 0, 0, 2, 3],
  ["foot", "charcoal", 4, 0, 0, 2, 3],
  ["leg", "blue", 0, 3, 0, 2, 2],
  ["leg", "blue", 4, 3, 0, 2, 2],
  ["leg", "blue", 0, 6, 0, 2, 2],
  ["leg", "blue", 4, 6, 0, 2, 2],
  ["belt", "yellow", 0, 9, 0, 4, 2],
  ["belt", "yellow", 4, 9, 0, 2, 2],
  ["hand", "cream", -1, 9, 0, 1, 2],
  ["hand", "cream", 6, 9, 0, 1, 2],
  ["torso", "red", 0, 12, 0, 2, 2],
  ["torso", "red", 2, 12, 0, 4, 2],
  ["torso", "red", 0, 15, 0, 4, 2],
  ["torso", "red", 4, 15, 0, 2, 2],
  ["torso", "red", 0, 18, 0, 2, 2],
  ["torso", "yellow", 2, 18, 0, 2, 2],
  ["torso", "red", 4, 18, 0, 2, 2],
  ["arm", "red", -1, 12, 0, 1, 2],
  ["arm", "red", 6, 12, 0, 1, 2],
  ["arm", "red", -1, 15, 0, 1, 2],
  ["arm", "red", 6, 15, 0, 1, 2],
  ["arm", "red", -1, 18, 0, 1, 2],
  ["arm", "red", 6, 18, 0, 1, 2],
  ["torso", "red", -1, 21, 0, 8, 2],
  ["neck", "cream", 2, 24, 0, 2, 2],
  ["head", "cream", 1, 27, 0, 2, 2],
  ["head", "cream", 3, 27, 0, 2, 2],
  ["head", "cream", 1, 30, 0, 1, 1],
  ["eye", "charcoal", 1, 30, 1, 1, 1],
  ["head", "cream", 2, 30, 0, 2, 2],
  ["head", "cream", 4, 30, 0, 1, 1],
  ["eye", "charcoal", 4, 30, 1, 1, 1],
  ["head", "cream", 1, 33, 0, 4, 2],
  ["hat", "green", 0, 36, -1, 6, 4, 1],
  ["hat", "green", 1, 37, 0, 4, 2],
  ["hat", "green", 2, 40, 0, 2, 2],
  ["hat", "yellow", 2, 43, 0, 2, 2, 1],
];

// Detail names in LAYOUT that belong to a larger body part.
const PART_OF = { eye: "head", neck: "head", belt: "torso", hand: "arm" };
const LIMB_OF = { foot: "leg", leg: "leg", arm: "arm", hand: "arm" };
const BODY_MIDDLE = 3; // x of the figure's spine: left of it is the left side

/** Where the legs and arms swing from: y in world units, z in studs across the body's depth. */
export const LIMB_PIVOT = Object.freeze({ leg: Object.freeze({ y: 9 * 0.4, z: 1 }), arm: Object.freeze({ y: 21 * 0.4 - 0.2, z: 1 }) });

/** The figure's bricks, as a fresh array of plain objects. */
export function figureBricks() {
  return LAYOUT.map(([part, colour, x, y, z, w, d, h = BRICK], i) => ({
    id: `${part}-${i}`,
    part: PART_OF[part] ?? part,
    detail: part,
    limb: LIMB_OF[part] ? `${x + w / 2 < BODY_MIDDLE ? "left" : "right"}-${LIMB_OF[part]}` : null,
    color: PALETTE[colour],
    x, y, z, w, d, h,
  }));
}

/** Centre of a brick in world units (stud pitches), before any centring of the figure. */
export function brickCentre(brick) {
  return { x: brick.x + brick.w / 2, y: (brick.y + brick.h / 2) * PLATE, z: brick.z + brick.d / 2 };
}

// mulberry32: small, fast and good enough for scattering bricks.
function prng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function normalise(x, y, z) {
  const length = Math.hypot(x, y, z);
  return length > 1e-9 ? [x / length, y / length, z / length] : [0, 1, 0];
}

/**
 * Where each brick flies to when the figure bursts, and how it spins: offsets in world units from its
 * home, a unit spin axis, a spin angle in radians, and a 0..1 jitter for the stagger. Same seed, same scatter.
 */
export function scatterOffsets(bricks, seed) {
  if (!Array.isArray(bricks) || bricks.length === 0) return [];
  const number = Number(seed);
  const random = prng(Number.isFinite(number) ? Math.floor(number) % 4294967296 : 0);
  const centres = bricks.map(brickCentre);
  const middle = centres.reduce((sum, c) => ({ x: sum.x + c.x, y: sum.y + c.y, z: sum.z + c.z }), { x: 0, y: 0, z: 0 });
  for (const key of ["x", "y", "z"]) middle[key] /= centres.length;
  return centres.map((c) => {
    // Mostly sideways and towards the viewer, so the burst stays inside the frame.
    const [ox, oy, oz] = normalise(c.x - middle.x, (c.y - middle.y) * 0.3, c.z - middle.z + 0.6);
    const [rx, ry, rz] = normalise(random() * 2 - 1, random() * 2 - 1, random() * 2 - 1);
    const [dx, dy, dz] = normalise(ox + rx * 0.55, oy + ry * 0.45 + 0.1, oz + rz * 0.55);
    const distance = 1.6 + random() * 1.4; // compact: the figure walks across a small box
    const [ax, ay, az] = normalise(random() * 2 - 1, random() * 2 - 1, random() * 2 - 1);
    return {
      dx: dx * distance,
      dy: Math.max(dy * distance, PLATE - c.y), // never through the floor
      dz: dz * distance,
      ax, ay, az,
      angle: Math.PI * (0.5 + random()),
      jitter: random(),
    };
  });
}

/** 0 for the lowest brick up to 1 for the highest, by the height of each brick's centre. */
export function brickRanks(bricks) {
  if (!Array.isArray(bricks) || bricks.length === 0) return [];
  const heights = bricks.map((b) => b.y + b.h / 2);
  const low = Math.min(...heights);
  const span = Math.max(...heights) - low;
  return heights.map((h) => (span > 0 ? (h - low) / span : 0));
}

/** Loop length in seconds and the start of each phase. */
export const LOOP = 8;
export const PHASES = Object.freeze({ hold: 0, burst: 3.0, float: 4.0, assemble: 4.9, rest: 7.15 });
const ORDER = ["hold", "burst", "float", "assemble", "rest"];

const clamp01 = (value) => (Number.isFinite(value) ? Math.min(1, Math.max(0, value)) : 0);

function loopTime(t) {
  const number = typeof t === "number" ? t : Number(t);
  if (!Number.isFinite(number)) return 0;
  const time = ((number % LOOP) + LOOP) % LOOP;
  return time >= 0 && time < LOOP ? time : 0;
}

/** The phase at time t (seconds, any number): its name, the time within the loop, and 0..1 progress through it. */
export function phaseAt(t) {
  const time = loopTime(t);
  let index = ORDER.length - 1;
  while (index > 0 && time < PHASES[ORDER[index]]) index--;
  const start = PHASES[ORDER[index]];
  const end = index + 1 < ORDER.length ? PHASES[ORDER[index + 1]] : LOOP;
  return { name: ORDER[index], time, progress: clamp01((time - start) / (end - start)) };
}

const easeOutCubic = (p) => 1 - (1 - p) ** 3;
const easeInOutCubic = (p) => (p < 0.5 ? 4 * p ** 3 : 1 - (-2 * p + 2) ** 3 / 2);

// Landing: glide home, touch down at 70 %, hop a little and settle.
const HOP = 0.07;
function landing(p) {
  if (p >= 1) return 1;
  if (p < 0.7) return easeInOutCubic(p / 0.7);
  return 1 - HOP * Math.sin((Math.PI * (p - 0.7)) / 0.3);
}

const BURST_SPREAD = 0.25;
const BURST_JITTER = 0.15;
const BURST_TIME = 0.6;
const LAND_SPREAD = 1.3;
const LAND_JITTER = 0.1;
const LAND_TIME = 0.85;

/**
 * How far a brick is from home at time t: 0 = home, 1 = fully scattered. The top bursts first and the
 * bottom lands first. rank is the brick's 0..1 height in the figure, jitter its 0..1 random stagger.
 */
export function apartnessAt(t, rank, jitter = 0) {
  const time = loopTime(t);
  const r = clamp01(rank);
  const j = clamp01(jitter);
  if (time < PHASES.assemble) {
    const start = PHASES.burst + (1 - r) * BURST_SPREAD + j * BURST_JITTER;
    return clamp01(easeOutCubic(clamp01((time - start) / BURST_TIME)));
  }
  const start = PHASES.assemble + r * LAND_SPREAD + j * LAND_JITTER;
  return clamp01(1 - landing(clamp01((time - start) / LAND_TIME)));
}

/**
 * The walk: speed in world units a second, one gait cycle (two steps) in seconds, the turn at each edge in
 * seconds, the margin kept clear at each side of the box (half the figure plus its burst), the facing angle
 * while walking right (a three-quarter view: mostly side-on, a little towards the viewer), and the largest
 * leg and arm swing in radians.
 */
export const WALK = Object.freeze({ speed: 4, step: 1, turn: 0.45, margin: 8, side: Math.PI / 2 - 0.4, leg: 0.36, arm: 0.42 });

const finite = (value) => {
  const number = typeof value === "number" ? value : Number(value);
  return Number.isFinite(number) ? number : 0;
};
const wrap = (value, period) => {
  const result = ((value % period) + period) % period;
  return Number.isFinite(result) && result < period ? result : 0;
};
const smoothstep = (p) => p * p * (3 - 2 * p);

/**
 * The walking figure at time t (seconds) in a box `width` world units wide: x of its spine (0 = middle),
 * facing (radians about the vertical; positive faces +x), leg and arm swing (radians, left side; the right
 * side mirrors them), and bob (world units, never above 0: the body dips as the legs spread so both feet
 * stay on the ground). It starts in the middle heading right, walks to an edge, turns towards the viewer,
 * walks back, and so on. A box too narrow for a track walks on the spot. Any input gives finite values.
 */
export function walkAt(t, width) {
  const time = finite(t);
  const span = Math.max(finite(width) - 2 * WALK.margin, 0);
  const gait = (wrap(time, WALK.step) / WALK.step) * Math.PI * 2;
  const swing = Math.sin(gait);
  const legSwing = WALK.leg * swing;
  const pose = { legSwing, armSwing: -WALK.arm * swing, bob: -LIMB_PIVOT.leg.y * (1 - Math.cos(legSwing)) };
  if (span < 0.5) return { x: 0, facing: WALK.side, ...pose };

  const half = span / 2;
  const leg = span / WALK.speed;
  const p = wrap(time + leg / 2, 2 * (leg + WALK.turn));
  let x;
  let facing;
  if (p < leg) {
    x = -half + WALK.speed * p;
    facing = WALK.side;
  } else if (p < leg + WALK.turn) {
    x = half;
    facing = WALK.side * (1 - 2 * smoothstep((p - leg) / WALK.turn));
  } else if (p < 2 * leg + WALK.turn) {
    x = half - WALK.speed * (p - leg - WALK.turn);
    facing = -WALK.side;
  } else {
    x = -half;
    facing = -WALK.side * (1 - 2 * smoothstep(Math.min((p - 2 * leg - WALK.turn) / WALK.turn, 1)));
  }
  return { x: Math.min(half, Math.max(-half, x)), facing, ...pose };
}
