import { THREE, GLTFLoader, MeshoptDecoder, gsap as bundledGsap, ScrollTrigger as bundledScrollTrigger } from "./vendor/slack-deps.js";
import { percursoSlack } from "./slack-percurso.js";
import { capitulos, posesRetrato } from "./slack-enquadramentos.js";
import { prepareSlackLighting } from "./slack-iluminacao.js";

const gsap = (typeof window !== "undefined" && window.gsap && window.ScrollTrigger) ? window.gsap : bundledGsap;
const ScrollTrigger = (typeof window !== "undefined" && window.gsap && window.ScrollTrigger) ? window.ScrollTrigger : bundledScrollTrigger;
gsap.registerPlugin(ScrollTrigger);

const layout = percursoSlack;
const worldPoint = ([x, y, z]) => new THREE.Vector3(x, z, -y);
const smooth = (x) => {
  const t = THREE.MathUtils.clamp(x, 0, 1);
  return t * t * (3 - 2 * t);
};

export async function mountSlack(root, {
  modelURL = root.dataset.slackModel,
  mobileModelURL = root.dataset.slackModelMobile,
} = {}) {
  const stage = root.querySelector("[data-slack-stage]");
  const canvas = root.querySelector("[data-slack-canvas]");
  if (!stage || !canvas) throw new Error("O Slack precisa de um palco e um canvas.");
  if (!modelURL) throw new Error("Informe a URL pública do modelo Slack.");
  const scene = new THREE.Scene();
  scene.background = new THREE.Color("#494342");
  const camera = new THREE.PerspectiveCamera(38, 1, .025, 155);
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "low-power" });
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.08;
  const mobileAsset = stage.clientWidth <= 760 || matchMedia("(pointer: coarse) and (max-width: 1024px)").matches;

  let gltf;
  try {
    const selectedModel = mobileAsset && mobileModelURL ? mobileModelURL : modelURL;
    gltf = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(String(selectedModel));
  } catch (error) {
    renderer.dispose();
    throw error;
  }
  const resources = new Set();
  scene.add(gltf.scene);
  const lighting = prepareSlackLighting(scene, renderer, gltf.scene, resources);

  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  const preparePoses = (poses) => poses.map(({ eye, aim, fov, shift = 0 }) => ({
    eye: worldPoint(eye), aim: worldPoint(aim), fov, shift,
  }));
  const widePoses = preparePoses(layout.poses);
  const portraitPoses = preparePoses(posesRetrato);
  const anchors = Object.fromEntries(["fixacao", "fontes"].map((name) => [
    name, Object.entries(layout[name]).map(([code, point]) => [code, worldPoint(point)]),
  ]));
  const last = widePoses.length - 1;
  const aim = new THREE.Vector3();
  const projected = new THREE.Vector3();
  const upright = new THREE.Vector3(0, 1, 0);
  const tabletopUp = new THREE.Vector3(-1, 0, 0);
  let goal = 0;
  let current = 0;
  let frame = 0;
  let width = 0;
  let height = 0;
  let lastTime = 0;
  let portrait = false;
  let sceneOpacity;
  let inView = true;

  function paint(time) {
    frame = 0;
    const dt = lastTime ? Math.min((time - lastTime) / 1000, .05) : .025;
    lastTime = time;
    current = motion.matches ? goal : THREE.MathUtils.damp(current, goal, 11, dt);
    if (Math.abs(current - goal) < .0007) current = goal;

    const index = Math.min(Math.floor(current), last - 1);
    const local = current - index;
    const active = Math.round(current);
    const t = motion.matches ? Number(local >= .5) : smooth((local - .16) / .68);
    const poses = portrait ? portraitPoses : widePoses;
    const a = poses[index];
    const b = poses[index + 1];
    camera.position.copy(a.eye).lerp(b.eye, t);
    aim.copy(a.aim).lerp(b.aim, t);
    const fov = THREE.MathUtils.lerp(a.fov, b.fov, t);
    const horizontalFit = Math.max(1, 1.28 / camera.aspect);
    camera.fov = THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(fov) / 2) * horizontalFit));
    const shift = THREE.MathUtils.lerp(a.shift, b.shift, t);
    const closingPan = !portrait && current > last - 0.55
      ? Math.min(1, Math.max(0, (current - (last - 0.55)) / 0.45)) * 0.24
      : 0;
    if (portrait) camera.setViewOffset(width, height, 0, shift * height, width, height);
    else if (closingPan > 0.001) camera.setViewOffset(width, height, width * closingPan, 0, width, height);
    else camera.clearViewOffset();
    camera.up.copy(upright);
    if (portrait && index === last - 1) camera.up.lerp(tabletopUp, t).normalize();
    camera.lookAt(aim);
    camera.updateMatrixWorld();
    const distance = Math.abs(current - active);
    /* Abertura: base de estudio (nao zerar). Demais passos: falloff por distancia. */
    const lightLevel = motion.matches || active === 0 ? 1
      : 1 - THREE.MathUtils.smootherstep(distance, .025, .5);
    lighting.update(camera, active, lightLevel);
    renderer.render(scene, camera);

    if (sceneOpacity !== 1) {
      sceneOpacity = 1;
      stage.style.setProperty("--slack-scene-opacity", "1");
    }
    /* Fit pattern: Abertura (0) + Encerramento (last) keep scene lit but ficha opacity 0. */
    const opacity = (active === 0 || active === last)
      ? 0
      : motion.matches ? 1 : 1 - smooth((distance - .16) / .28);
    const group = active === 5 ? "fixacao" : active === 6 ? "fontes" : null;
    const points = group ? anchors[group].map(([code, point]) => {
      projected.copy(point).project(camera);
      return [code, (projected.x + 1) * width / 2, (1 - projected.y) * height / 2];
    }) : [];
    root.dispatchEvent(new CustomEvent("slack:progress", {
      bubbles: true,
      detail: {
        step: active + 1, chapter: capitulos[active], progress: current / last,
        opacity, sceneOpacity, lightLevel, layout: portrait ? "portrait" : "wide", points,
      },
    }));
    if (current !== goal) queueFrame();
  }

  function queueFrame() {
    if (!frame && width && height && inView && !document.hidden) frame = requestAnimationFrame(paint);
  }

  const trigger = ScrollTrigger.create({
    trigger: root,
    start: () => "top " + (Number.parseFloat(getComputedStyle(stage).top) || 0) + "px",
    end: () => "+=" + Math.max(1, root.offsetHeight - stage.offsetHeight),
    onUpdate(self) {
      goal = self.progress * last;
      queueFrame();
    },
    onRefresh(self) {
      goal = self.progress * last;
      queueFrame();
    },
  });

  function resize() {
    const nextWidth = stage.clientWidth;
    const nextHeight = stage.clientHeight;
    if (!nextWidth || !nextHeight || (width === nextWidth && height === nextHeight)) return;
    width = nextWidth;
    height = nextHeight;
    camera.aspect = width / height;
    portrait = camera.aspect <= .85;
    stage.dataset.slackLayout = portrait ? "portrait" : "wide";
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    renderer.setSize(width, height, false);
    trigger.refresh();
    queueFrame();
  }

  const observer = new ResizeObserver(resize);
  observer.observe(stage);
  const visibility = new IntersectionObserver(([entry]) => {
    inView = entry.isIntersecting;
    if (inView) queueFrame();
    else {
      cancelAnimationFrame(frame);
      frame = 0;
      current = goal;
    }
  });
  visibility.observe(stage);
  document.addEventListener("visibilitychange", queueFrame);
  motion.addEventListener("change", queueFrame);
  resize();

  function goToStep(step, { animated = true } = {}) {
    if (!Number.isInteger(step) || step < 1 || step > last + 1) return false;
    const index = step - 1;
    const top = Math.round(THREE.MathUtils.lerp(trigger.start, trigger.end, index / last));
    if (!animated || motion.matches) {
      current = goal = index;
      window.scrollTo({ top, behavior: "instant" });
      queueFrame();
    } else {
      window.scrollTo({ top, behavior: "smooth" });
    }
    return true;
  }

  function destroy() {
    observer.disconnect();
    visibility.disconnect();
    document.removeEventListener("visibilitychange", queueFrame);
    motion.removeEventListener("change", queueFrame);
    trigger.kill();
    cancelAnimationFrame(frame);
    for (const resource of resources) resource.dispose();
    renderer.dispose();
    delete stage.dataset.slackLayout;
    stage.style.removeProperty("--slack-scene-opacity");
  }

  return { goToStep, destroy };
}

