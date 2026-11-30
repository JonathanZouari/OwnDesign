// Decorative brick figure in the home page hero. It walks back and forth across its box and, without
// stopping, bursts apart and builds itself again on the move (walk and timeline in bricks-logic.js).
// three.js is loaded only here, from the vendored copy.
//
// The box `.hero-bricks` is removed when WebGL 2 is missing or anything fails, so the hero falls back to
// text only. The animation pauses while the tab is hidden or the box is off screen, and stays assembled
// and still under prefers-reduced-motion. The state is mirrored in data-state for the browser tests:
// running, paused or static. Losing the WebGL context releases everything and removes the box.
import { apartnessAt, brickCentre, brickRanks, figureBricks, LIMB_PIVOT, PLATE, scatterOffsets, WALK, walkAt } from "./bricks-logic.js";

const THREE_URL = "../vendor/three-0.180.0.module.min.js";
const SEED = 20261130;
const STUD_RADIUS = 0.3;
const STUD_HEIGHT = 0.18;
const GAP = 0.025; // between neighbouring bricks, so their edges read
const BEVEL = 0.045;
const REST_TURN = -0.42; // radians; the angle of the still figure

const box = document.querySelector(".hero-bricks");
if (box) start(box).catch(() => box.remove());

async function start(container) {
  const canvas = document.createElement("canvas");
  canvas.setAttribute("aria-hidden", "true");
  const gl = canvas.getContext("webgl2", { antialias: true, alpha: true, premultipliedAlpha: true, powerPreference: "low-power" });
  if (!gl) {
    container.remove();
    return;
  }
  const THREE = await import(THREE_URL);
  const figure = buildFigure(THREE);

  const renderer = new THREE.WebGLRenderer({ canvas, context: gl, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setClearColor(0x000000, 0);
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const camera = new THREE.PerspectiveCamera(26, 1, 1, 200);
  container.append(canvas);

  const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
  let elapsed = 0;
  let last = null;
  let raf = 0;
  let onScreen = true;
  let track = 0; // world width the figure may walk across, set by frameCamera

  const setState = (state) => {
    if (container.dataset.state !== state) container.dataset.state = state;
  };
  const draw = () => {
    figure.pose(motion.matches ? 0 : elapsed, motion.matches, track);
    renderer.render(figure.scene, camera);
  };
  const frame = (now) => {
    raf = requestAnimationFrame(frame);
    elapsed += last === null ? 0 : Math.min(Math.max((now - last) / 1000, 0), 0.1);
    last = now;
    draw();
    setState("running");
  };
  const stop = () => {
    if (raf) cancelAnimationFrame(raf);
    raf = 0;
  };
  const update = () => {
    if (motion.matches) {
      stop();
      draw();
      setState("static");
    } else if (onScreen && !document.hidden) {
      if (!raf) {
        last = null;
        raf = requestAnimationFrame(frame);
      }
    } else {
      stop();
      setState("paused");
    }
  };

  const resize = () => {
    const width = Math.max(container.clientWidth, 1);
    const height = Math.max(container.clientHeight, 1);
    renderer.setSize(width, height, false);
    track = frameCamera(camera, figure, width / height);
    if (!raf) draw(); // a paused or still figure must not show a stretched frame
  };
  const resizing = new ResizeObserver(resize);
  const watching = new IntersectionObserver((entries) => {
    onScreen = entries.some((entry) => entry.isIntersecting);
    update();
  });

  const teardown = () => {
    stop();
    resizing.disconnect();
    watching.disconnect();
    document.removeEventListener("visibilitychange", update);
    motion.removeEventListener("change", update);
    figure.dispose();
    renderer.dispose();
    container.remove();
  };
  canvas.addEventListener("webglcontextlost", teardown, { once: true });

  resizing.observe(container);
  watching.observe(container);
  document.addEventListener("visibilitychange", update);
  motion.addEventListener("change", update);
  resize();
  update();
}

// Fits the figure's height, with room for the burst, and returns the world width visible at the figure's
// depth: the track it walks across. A tall narrow box is widened to hold at least the figure and its burst.
function frameCamera(camera, figure, aspect) {
  const halfHeight = Math.max(figure.height * 0.78, (WALK.margin * 1.05) / aspect);
  const distance = halfHeight / Math.tan(((camera.fov / 2) * Math.PI) / 180);
  const elevation = 0.24;
  const target = figure.height * 0.56;
  camera.aspect = aspect;
  camera.position.set(0, target + Math.sin(elevation) * distance, Math.cos(elevation) * distance);
  camera.lookAt(0, target, 0);
  camera.updateProjectionMatrix();
  return 2 * halfHeight * aspect;
}

function roundedRect(THREE, width, depth, radius) {
  const shape = new THREE.Shape();
  const x = -width / 2;
  const y = -depth / 2;
  shape.moveTo(x + radius, y);
  shape.lineTo(x + width - radius, y);
  shape.quadraticCurveTo(x + width, y, x + width, y + radius);
  shape.lineTo(x + width, y + depth - radius);
  shape.quadraticCurveTo(x + width, y + depth, x + width - radius, y + depth);
  shape.lineTo(x + radius, y + depth);
  shape.quadraticCurveTo(x, y + depth, x, y + depth - radius);
  shape.lineTo(x, y + radius);
  shape.quadraticCurveTo(x, y, x + radius, y);
  return shape;
}

// A brick body centred on the origin, with softened edges so the light picks them out.
function brickGeometry(THREE, w, d, height) {
  const width = w - GAP - 2 * BEVEL;
  const depth = d - GAP - 2 * BEVEL;
  const extrude = Math.max(height - GAP - 2 * BEVEL, 0.01);
  const geometry = new THREE.ExtrudeGeometry(roundedRect(THREE, width, depth, 0.04), {
    depth: extrude,
    bevelEnabled: true,
    bevelThickness: BEVEL,
    bevelSize: BEVEL,
    bevelSegments: 3,
    curveSegments: 3,
  });
  geometry.rotateX(-Math.PI / 2);
  geometry.center();
  return geometry;
}

function studGeometry(THREE) {
  const r = STUD_RADIUS;
  const h = STUD_HEIGHT;
  const profile = [
    new THREE.Vector2(0, 0),
    new THREE.Vector2(r, 0),
    new THREE.Vector2(r, h - 0.04),
    new THREE.Vector2(r - 0.015, h - 0.012),
    new THREE.Vector2(r - 0.045, h),
    new THREE.Vector2(0, h),
  ];
  return new THREE.LatheGeometry(profile, 28);
}

// A soft dark ellipse under the feet, drawn once into a small texture.
function contactShadow(THREE) {
  const size = 128;
  const paint = document.createElement("canvas");
  paint.width = paint.height = size;
  const ctx = paint.getContext("2d");
  const gradient = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  gradient.addColorStop(0, "rgba(48, 36, 28, 0.42)");
  gradient.addColorStop(0.45, "rgba(48, 36, 28, 0.2)");
  gradient.addColorStop(1, "rgba(48, 36, 28, 0)");
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, size, size);
  const texture = new THREE.CanvasTexture(paint);
  texture.colorSpace = THREE.SRGBColorSpace;
  const material = new THREE.MeshBasicMaterial({ map: texture, transparent: true, depthWrite: false, toneMapped: false });
  const disc = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), material);
  disc.rotation.x = -Math.PI / 2;
  disc.renderOrder = -1;
  return disc;
}

function buildFigure(THREE) {
  const bricks = figureBricks();
  const scatter = scatterOffsets(bricks, SEED);
  const ranks = brickRanks(bricks);

  const xs = bricks.flatMap((b) => [b.x, b.x + b.w]);
  const zs = bricks.flatMap((b) => [b.z, b.z + b.d]);
  const middleX = (Math.min(...xs) + Math.max(...xs)) / 2;
  const middleZ = 1; // the body's depth, so the figure turns about its spine rather than its hat brim
  const height = Math.max(...bricks.map((b) => (b.y + b.h) * PLATE));
  const width = Math.max(...xs) - Math.min(...xs);

  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight(0xfff8ee, 0xcbb8a6, 1.5));
  const key = new THREE.DirectionalLight(0xfff3e4, 2.6);
  key.position.set(9, 20, 14);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  key.shadow.camera.left = key.shadow.camera.bottom = -26; // covers the whole walk
  key.shadow.camera.right = key.shadow.camera.top = 26;
  key.shadow.camera.near = 1;
  key.shadow.camera.far = 70;
  key.shadow.bias = -0.0004;
  key.shadow.normalBias = 0.03;
  key.shadow.radius = 4;
  key.target.position.set(0, height / 2, 0);
  scene.add(key, key.target);
  const fill = new THREE.DirectionalLight(0xe6efff, 0.7);
  fill.position.set(-12, 8, 6);
  const rim = new THREE.DirectionalLight(0xffffff, 1.1);
  rim.position.set(-6, 14, -14);
  scene.add(fill, rim);

  const turntable = new THREE.Group();
  scene.add(turntable);
  const shadow = contactShadow(THREE);
  shadow.position.set(0, 0.005, 0.3);
  turntable.add(shadow); // turns with the figure, so the ellipse follows its shoulders
  const material = new THREE.MeshStandardMaterial({ roughness: 0.36, metalness: 0 });

  // One instanced mesh per brick size, and one for every stud: a dozen draw calls for the whole figure.
  const bySize = new Map();
  bricks.forEach((brick, index) => {
    const key = `${brick.w}x${brick.d}x${brick.h}`;
    if (!bySize.has(key)) bySize.set(key, { sample: brick, members: [] });
    bySize.get(key).members.push(index);
  });
  const slots = new Array(bricks.length);
  const meshes = [];
  for (const { sample, members } of bySize.values()) {
    const mesh = new THREE.InstancedMesh(brickGeometry(THREE, sample.w, sample.d, sample.h * PLATE), material, members.length);
    members.forEach((index, slot) => {
      slots[index] = { mesh, slot };
      mesh.setColorAt(slot, new THREE.Color(bricks[index].color));
    });
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.frustumCulled = false; // instances fly out of the bounds computed at rest
    turntable.add(mesh);
    meshes.push(mesh);
  }

  const studLocal = [];
  bricks.forEach((brick, index) => {
    for (let i = 0; i < brick.w; i++) {
      for (let k = 0; k < brick.d; k++) {
        const offset = new THREE.Matrix4().makeTranslation(i + 0.5 - brick.w / 2, (brick.h * PLATE) / 2 - GAP / 2 - 0.005, k + 0.5 - brick.d / 2);
        studLocal.push({ index, offset });
      }
    }
  });
  const studs = new THREE.InstancedMesh(studGeometry(THREE), material, studLocal.length);
  studLocal.forEach(({ index }, slot) => studs.setColorAt(slot, new THREE.Color(bricks[index].color)));
  studs.castShadow = studs.receiveShadow = true;
  studs.frustumCulled = false;
  turntable.add(studs);

  const homes = bricks.map((brick) => {
    const c = brickCentre(brick);
    return new THREE.Vector3(c.x - middleX, c.y, c.z - middleZ);
  });
  const axes = scatter.map((s) => new THREE.Vector3(s.ax, s.ay, s.az));
  const matrices = bricks.map(() => new THREE.Matrix4());
  const position = new THREE.Vector3();
  const turn = new THREE.Quaternion();
  const unit = new THREE.Vector3(1, 1, 1);
  const studMatrix = new THREE.Matrix4();
  const limbMatrix = new THREE.Matrix4();
  const pivots = {
    leg: new THREE.Vector3(0, LIMB_PIVOT.leg.y, LIMB_PIVOT.leg.z - middleZ),
    arm: new THREE.Vector3(0, LIMB_PIVOT.arm.y, LIMB_PIVOT.arm.z - middleZ),
  };
  const swung = new THREE.Vector3();
  const limbs = bricks.map((brick) => (brick.limb ? { side: brick.limb.startsWith("left") ? 1 : -1, kind: brick.limb.split("-")[1] } : null));

  // Each brick: its place in the burst (home plus offset, spun), then its limb's swing about the hip or
  // shoulder, faded out while it is apart. The whole figure walks, turns and bobs as one group.
  function pose(time, still, track) {
    const walk = still ? { x: 0, facing: REST_TURN, legSwing: 0, armSwing: 0, bob: 0 } : walkAt(time, track);
    let spread = 0;
    bricks.forEach((brick, index) => {
      const apart = still ? 0 : apartnessAt(time, ranks[index], scatter[index].jitter);
      spread += apart;
      const s = scatter[index];
      const drift = Math.sin(time * 2.1 + s.jitter * 6.28) * 0.15 * apart;
      position.set(homes[index].x + s.dx * apart, homes[index].y + s.dy * apart + drift, homes[index].z + s.dz * apart);
      turn.setFromAxisAngle(axes[index], s.angle * apart);
      matrices[index].compose(position, turn, unit);
      const limb = limbs[index];
      if (limb && apart < 1) {
        const angle = limb.side * (limb.kind === "leg" ? walk.legSwing : walk.armSwing) * (1 - apart);
        const pivot = pivots[limb.kind];
        limbMatrix.makeRotationX(angle);
        swung.copy(pivot).applyMatrix4(limbMatrix);
        limbMatrix.setPosition(pivot.x - swung.x, pivot.y - swung.y, pivot.z - swung.z);
        matrices[index].premultiply(limbMatrix);
      }
      const { mesh, slot } = slots[index];
      mesh.setMatrixAt(slot, matrices[index]);
    });
    studLocal.forEach(({ index, offset }, slot) => studs.setMatrixAt(slot, studMatrix.multiplyMatrices(matrices[index], offset)));
    for (const mesh of meshes) mesh.instanceMatrix.needsUpdate = true;
    studs.instanceMatrix.needsUpdate = true;

    turntable.position.set(walk.x, walk.bob, 0);
    turntable.rotation.y = walk.facing;
    shadow.position.y = 0.005 - walk.bob; // the shadow stays on the floor while the body dips
    const scattered = spread / bricks.length;
    shadow.scale.set(width * (1.25 + scattered * 0.5), 5.2 * (1 + scattered * 0.5), 1); // plane space: y is depth
    shadow.material.opacity = 1 - scattered * 0.55;
  }

  // Releases every GPU resource the figure holds.
  function dispose() {
    const seen = new Set();
    scene.traverse((object) => {
      for (const item of [object.geometry, object.material, object.material?.map]) {
        if (item && !seen.has(item)) {
          seen.add(item);
          item.dispose();
        }
      }
      if (object.isInstancedMesh) object.dispose();
    });
  }

  return { scene, pose, dispose, height, width };
}
