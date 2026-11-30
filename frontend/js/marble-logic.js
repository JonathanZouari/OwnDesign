// Geometry and timing of the marble figure on the home page. Pure functions: no DOM, no randomness at run time.
// Model space: x right, y up, z toward the viewer; the figure stands roughly between y = -1 and y = 1.

export const COUNT = { min: 120, default: 620, max: 900 };
export const BURST_MS = 900;
const HOLD_MS = 250;
const REBUILD_MS = 1400;
export const DURATION_MS = BURST_MS + HOLD_MS + REBUILD_MS;
export const CAMERA = 4.2; // distance of the eye from the origin, along z
const NEAREST = 0.5; // a point closer to the eye than this is drawn as if it were this far

const GOLDEN = Math.PI * (3 - Math.sqrt(5));

// Each part is a capsule from `from` to `to`; a capsule of zero length is a sphere. `depth` flattens it front to back.
const PARTS = [
  { part: "head", from: [0, 0.76, 0], to: [0, 0.76, 0], r: 0.21, depth: 1 },
  { part: "torso", from: [0, 0.34, 0], to: [0, -0.06, 0], r: 0.23, depth: 0.62 },
  { part: "arm-left", from: [-0.29, 0.4, 0], to: [-0.55, -0.14, 0.04], r: 0.075, depth: 1 },
  { part: "arm-right", from: [0.29, 0.4, 0], to: [0.55, -0.14, 0.04], r: 0.075, depth: 1 },
  { part: "leg-left", from: [-0.13, -0.28, 0], to: [-0.22, -0.95, 0], r: 0.095, depth: 1 },
  { part: "leg-right", from: [0.13, -0.28, 0], to: [0.22, -0.95, 0], r: 0.095, depth: 1 },
];

const length = ({ from, to }) => Math.hypot(to[0] - from[0], to[1] - from[1], to[2] - from[2]);
const area = (part) => 2 * Math.PI * part.r * (length(part) + 2 * part.r);

// A repeatable value in [0, 1) for marble `index`; `salt` gives independent sequences.
const noise = (index, salt) => {
  const value = Math.sin(index * 12.9898 + salt * 78.233) * 43758.5453;
  return value - Math.floor(value);
};

// Evenly spread points on a capsule: equal steps along the axis cover equal area, on the caps as well.
function onCapsule(shape, n) {
  const { from, to, r, depth } = shape;
  const span = length(shape);
  const axis = span ? [0, 1, 2].map((i) => (to[i] - from[i]) / span) : [0, -1, 0];
  // Two directions at right angles to the axis (no part runs along z).
  const flat = Math.hypot(axis[0], axis[1]);
  const side = [-axis[1] / flat, axis[0] / flat, 0];
  const front = [
    axis[1] * side[2] - axis[2] * side[1],
    axis[2] * side[0] - axis[0] * side[2],
    axis[0] * side[1] - axis[1] * side[0],
  ];
  return Array.from({ length: n }, (_, i) => {
    const s = -r + ((i + 0.5) / n) * (span + 2 * r);
    const beyond = s < 0 ? s : Math.max(0, s - span);
    const ring = Math.sqrt(Math.max(0, r * r - beyond * beyond));
    const angle = i * GOLDEN;
    const [x, y, z] = [0, 1, 2].map(
      (k) => from[k] + axis[k] * s + side[k] * ring * Math.cos(angle) + front[k] * ring * Math.sin(angle),
    );
    return { x, y, z: z * depth };
  });
}

export function createFigure(count) {
  const wanted = Number.isFinite(count) ? Math.min(COUNT.max, Math.max(COUNT.min, Math.floor(count))) : COUNT.default;
  const total = PARTS.reduce((sum, part) => sum + area(part), 0);
  const shares = PARTS.map((part) => Math.floor((wanted * area(part)) / total));
  shares[1] += wanted - shares.reduce((sum, n) => sum + n, 0); // the rounding remainder goes to the torso
  const radius = Math.sqrt(total / wanted) * 0.5;
  const figure = PARTS.flatMap((part, p) => onCapsule(part, shares[p]).map((point) => ({ ...point, part: part.part })));
  return figure.map((marble, i) => ({
    ...marble,
    radius: radius * (0.85 + noise(i, 1) * 0.35),
    tone: Math.floor(noise(i, 2) * 4),
    delay: noise(i, 3) * 0.45,
    burst: { x: (noise(i, 4) - 0.5) * 1.1, y: (noise(i, 5) - 0.5) * 0.8, z: 0.9 + noise(i, 6) * 1.8 },
  }));
}

const clamp01 = (value) => Math.min(1, Math.max(0, value));
const ease = (t) => t * t * (3 - 2 * t);

// Where the animation stands `ms` after a click. `amount` is 0 for the whole figure and 1 for fully burst.
export function timeline(ms) {
  if (!Number.isFinite(ms) || ms >= DURATION_MS) return { phase: "idle", amount: 0 };
  if (ms <= BURST_MS) return { phase: "burst", amount: clamp01(ms / BURST_MS) };
  return { phase: "rebuild", amount: 1 - clamp01((ms - BURST_MS - HOLD_MS) / REBUILD_MS) };
}

export function rotateY({ x, y, z }, angle) {
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  return { x: x * cos + z * sin, y, z: z * cos - x * sin };
}

// A marble's position on screen axes: its turned home, pushed toward the viewer by `amount`.
export function place(marble, angle, amount) {
  const home = rotateY(marble, angle);
  const t = ease(clamp01(amount * (1 + marble.delay) - marble.delay)); // each marble leaves at its own moment
  if (t === 0) return home;
  const { x, y, z } = marble.burst;
  return { x: home.x + (home.x * 0.5 + x) * t, y: home.y + (home.y * 0.25 + y) * t, z: home.z + z * t };
}

// Perspective projection onto a canvas of width x height. `unit` is the size in pixels of one model unit at z = 0.
export function project({ x, y, z }, width, height) {
  const unit = Math.min(width / 1.55, height / 2.35);
  const scale = CAMERA / Math.max(NEAREST, CAMERA - z);
  return { x: width / 2 + x * scale * unit, y: height / 2 - y * scale * unit, scale, unit };
}
