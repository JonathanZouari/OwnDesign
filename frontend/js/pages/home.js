// Landing page: the walking figure made of marbles. Decorative only; the logic is in ../marble-walker.js.
import { FIGURE_BOX, createRng, createSimulation, fitFigure, marbleCountFor, settle, stepSimulation } from "../marble-walker.js";
import { $ } from "../ui.js";

const TINT_TOKENS = ["--primary", "--primary-bright", "--outline", "--primary-tint"]; // indexed by the logic's TINT
const SEED = 1130;
const STILL_POSE = 0.2; // the stride shown when motion is reduced
const FACING = -1; // the figure walks towards the headline
const TICK_SPACING = 0.25; // figure heights between the ground marks

const canvas = $("#marble-walker");
const ctx = canvas.getContext("2d");
const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");

let sim = null;
let fit = fitFigure(0, 0);
let width = 0;
let height = 0;
let ratio = 1;
let sprites = [];
let groundColour = "";
let frame = 0;
let last = 0;
let onScreen = true;

const token = (name) => getComputedStyle(canvas).getPropertyValue(name).trim();

// One glass marble per colour, painted once; frames only copy it.
function marbleSprite(colour, radius) {
  const sprite = document.createElement("canvas");
  sprite.width = sprite.height = 2 * radius + 2;
  const g = sprite.getContext("2d");
  const mid = radius + 1;
  const glow = (x, y, inner, outer, stops) => {
    const gradient = g.createRadialGradient(mid + x * radius, mid + y * radius, inner * radius, mid + x * radius, mid + y * radius, outer * radius);
    for (const [at, shade] of stops) gradient.addColorStop(at, shade);
    g.fillStyle = gradient;
    g.fillRect(0, 0, sprite.width, sprite.height);
  };
  g.fillStyle = colour;
  g.beginPath();
  g.arc(mid, mid, radius, 0, Math.PI * 2);
  g.fill();
  g.globalCompositeOperation = "source-atop"; // the shading stays inside the marble
  glow(-0.25, -0.3, 0.2, 1.2, [[0, "rgb(0 0 0 / 0)"], [0.65, "rgb(0 0 0 / 0.1)"], [1, "rgb(0 0 0 / 0.45)"]]); // darker rim
  glow(0.3, 0.36, 0, 0.6, [[0, "rgb(255 255 255 / 0.4)"], [1, "rgb(255 255 255 / 0)"]]); // light coming through the glass
  glow(-0.34, -0.4, 0, 0.36, [[0, "rgb(255 255 255 / 0.95)"], [0.4, "rgb(255 255 255 / 0.8)"], [1, "rgb(255 255 255 / 0)"]]); // highlight
  return sprite;
}

function resize() {
  width = canvas.clientWidth;
  height = canvas.clientHeight;
  ratio = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.round(width * ratio);
  canvas.height = Math.round(height * ratio);
  fit = fitFigure(width, height);
  const count = marbleCountFor(fit.scale);
  if (!sim || sim.count !== count) {
    const time = sim ? sim.time : 0;
    sim = createSimulation({ count, rng: createRng(SEED), halfWidth: fit.halfWidth });
    sim.time = time;
  }
  sim.halfWidth = Math.max(fit.halfWidth, FIGURE_BOX.maxX);
  const radius = Math.max(1, Math.ceil(sim.marbles.radius * 1.14 * fit.scale * ratio));
  sprites = TINT_TOKENS.map((name) => marbleSprite(token(name), radius));
  groundColour = token("--outline");
  canvas.dataset.marbles = String(count);
  if (reducedMotion.matches) settle(sim, STILL_POSE);
  draw();
}

function draw() {
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  ctx.clearRect(0, 0, width, height);
  if (!fit.scale) return;
  const { scale, top, centre } = fit;

  // The ground: a dimension line whose marks slide by while the figure walks.
  const ground = Math.round(top + scale * FIGURE_BOX.maxY) + 0.5;
  const spacing = TICK_SPACING * scale;
  ctx.fillStyle = groundColour;
  ctx.globalAlpha = 0.45;
  ctx.fillRect(0, ground, width, 1);
  for (let x = (((centre - FACING * sim.travel * scale) % spacing) + spacing) % spacing; x < width; x += spacing) {
    ctx.fillRect(Math.round(x), ground + 1, 1, 5);
  }
  ctx.globalAlpha = 1;

  const { size, tint } = sim.marbles;
  for (let i = 0; i < sim.count; i++) {
    const r = size[i] * scale;
    ctx.drawImage(sprites[tint[i]], centre + FACING * sim.x[i] * scale - r, top + sim.y[i] * scale - r, 2 * r, 2 * r);
  }
}

const showPhase = (phase) => {
  if (canvas.dataset.phase !== phase) canvas.dataset.phase = phase;
};

function tick(now) {
  stepSimulation(sim, (now - last) / 1000); // the logic cuts a long gap down to one short step
  last = now;
  draw();
  showPhase(sim.phase);
  frame = requestAnimationFrame(tick);
}

// Runs the loop only while it can be seen and motion is welcome.
function play() {
  if (reducedMotion.matches) {
    pause();
    settle(sim, STILL_POSE);
    draw();
    showPhase("static");
    return;
  }
  if (frame || document.hidden || !onScreen) return;
  showPhase(sim.phase);
  last = performance.now();
  frame = requestAnimationFrame(tick);
}

function pause() {
  cancelAnimationFrame(frame);
  frame = 0;
}

resize();
new ResizeObserver(resize).observe(canvas);
new IntersectionObserver((entries) => {
  onScreen = entries[entries.length - 1].isIntersecting;
  if (onScreen) play();
  else pause();
}).observe(canvas);
document.addEventListener("visibilitychange", () => (document.hidden ? pause() : play()));
reducedMotion.addEventListener("change", play);
play();
