// Draws the marble figure on the home page. A click sends the marbles toward the viewer and rebuilds the figure.
import { createFigure, place, project, timeline } from "../marble-logic.js";

const TURN_PER_MS = 0.00045; // idle rotation, radians per millisecond
const MAX_STEP_MS = 50; // after a stall the animation goes on from where it was instead of jumping
const TONES = ["--primary", "--primary-bright", "--secondary", "--outline"];

const button = document.querySelector("#marbles");
const canvas = button?.querySelector("canvas");
const context = canvas?.getContext("2d");

// One glossy ball per colour, painted once and then only scaled.
function sprite(colour) {
  const size = 64;
  const ball = Object.assign(document.createElement("canvas"), { width: size, height: size });
  const paint = ball.getContext("2d");
  const circle = () => {
    paint.beginPath();
    paint.arc(size / 2, size / 2, size / 2, 0, Math.PI * 2);
    paint.fill();
  };
  paint.fillStyle = colour;
  circle();
  const light = paint.createRadialGradient(size * 0.34, size * 0.3, 1, size * 0.5, size * 0.5, size * 0.52);
  light.addColorStop(0, "rgb(255 255 255 / 0.9)");
  light.addColorStop(0.28, "rgb(255 255 255 / 0.2)");
  light.addColorStop(0.62, "rgb(0 0 0 / 0)");
  light.addColorStop(1, "rgb(0 0 0 / 0.45)");
  paint.fillStyle = light;
  circle();
  return ball;
}

function start() {
  const styles = getComputedStyle(document.documentElement);
  const balls = TONES.map((token) => sprite(styles.getPropertyValue(token).trim()));
  const figure = createFigure();
  const stillness = matchMedia("(prefers-reduced-motion: reduce)");
  let angle = 0.35;
  let elapsed = null; // milliseconds since the click, or null while idle
  let frame = 0;
  let before = 0;

  function draw() {
    const { width, height } = canvas;
    const { amount } = elapsed === null ? { amount: 0 } : timeline(elapsed);
    context.clearRect(0, 0, width, height);
    figure
      .map((marble) => ({ marble, at: place(marble, angle, amount) }))
      .sort((a, b) => a.at.z - b.at.z) // far marbles first, so near ones cover them
      .forEach(({ marble, at }) => {
        const point = project(at, width, height);
        const radius = marble.radius * point.scale * point.unit;
        context.drawImage(balls[marble.tone], point.x - radius, point.y - radius, radius * 2, radius * 2);
      });
  }

  function tick(now) {
    const step = Math.min(MAX_STEP_MS, Math.max(0, now - before));
    before = now;
    if (elapsed === null) {
      angle += step * TURN_PER_MS;
    } else {
      elapsed += step;
      const { phase } = timeline(elapsed);
      button.dataset.state = phase;
      if (phase === "idle") elapsed = null;
    }
    draw();
    frame = requestAnimationFrame(tick);
  }

  // The loop runs only while there is something to move and someone to see it.
  function run() {
    cancelAnimationFrame(frame);
    if (stillness.matches) {
      elapsed = null;
      button.dataset.state = "idle";
      draw();
    } else if (!document.hidden) {
      before = performance.now();
      frame = requestAnimationFrame(tick);
    }
  }

  function resize() {
    const ratio = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.round(canvas.clientWidth * ratio);
    canvas.height = Math.round(canvas.clientHeight * ratio);
    draw();
  }

  button.addEventListener("click", () => {
    if (stillness.matches || elapsed !== null) return;
    elapsed = 0;
    button.dataset.state = "burst";
  });
  stillness.addEventListener("change", run);
  document.addEventListener("visibilitychange", run);
  button.hidden = false;
  new ResizeObserver(resize).observe(canvas);
  resize();
  button.dataset.state = "idle";
  run();
}

if (context) start();
