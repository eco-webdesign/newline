import { THREE, GLTFLoader, MeshoptDecoder, gsap as bundledGsap, ScrollTrigger as bundledScrollTrigger } from "./vendor/click-deps.js";
import { roteiroClick } from "./click-roteiro.js";
import { makeClickFinishes, prepareClickLighting } from "./click-iluminacao.js";
import { prepareMovement, segment } from "./click-movimento.js";
import { prepareMosaic } from "./click-mosaico.js";

const gsap = (typeof window !== "undefined" && window.gsap && window.ScrollTrigger) ? window.gsap : bundledGsap;
const ScrollTrigger = (typeof window !== "undefined" && window.gsap && window.ScrollTrigger) ? window.ScrollTrigger : bundledScrollTrigger;
gsap.registerPlugin(ScrollTrigger);

const last = roteiroClick.length - 1;
const mosaicStart = last-1;
const mosaicTravel = 3.4;
const scrollLength = mosaicStart+mosaicTravel;
const mosaicHandoff = .23;
const mix = THREE.MathUtils.lerp;
const up = new THREE.Vector3(0, 1, 0);

function disposeResources(...scenes) {
  const resources = new Set();
  for (const scene of scenes) scene.traverse(({ geometry, material }) => {
    if (geometry) resources.add(geometry);
    if (!material) return;
    for (const item of [].concat(material)) {
      resources.add(item);
      for (const value of Object.values(item)) if (value?.isTexture) resources.add(value);
    }
  });
  for (const resource of resources) resource.dispose();
}

export async function mountClick(root, { modelURL = root.dataset.clickModel } = {}) {
  const stage = root.querySelector("[data-click-stage]");
  const canvas = root.querySelector("[data-click-canvas]");
  if (!stage || !canvas || !modelURL) {
    throw new Error("A cena Click precisa de um palco, um canvas e a URL do GLB.");
  }

  const renderer = new THREE.WebGLRenderer({
    canvas, alpha: true, antialias: true, powerPreference: "high-performance",
  });
  renderer.toneMapping = THREE.ACESFilmicToneMapping;

  let gltf;
  try {
    gltf = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(String(modelURL));
  } catch (error) {
    renderer.dispose();
    throw error;
  }

  const scene = new THREE.Scene();
  const catalog = new THREE.Group();
  catalog.scale.setScalar(10);
  scene.add(catalog);

  const camera = new THREE.PerspectiveCamera(31,1,.025,180);
  const parts = new Map(gltf.scene.children.map(node=>[node.name,node]));
  const finishParts = makeClickFinishes();
  const copyPart = (sku, finish) => {
    const source = parts.get(sku);
    if (!source) throw new Error("Peça ausente no GLB da Click: " + sku);
    const part = source.clone();
    finishParts.apply(part, finish);
    return part;
  };

  const lighting = prepareClickLighting(scene,renderer);
  const movement = prepareMovement(catalog,copyPart,roteiroClick);
  const mosaic = prepareMosaic(catalog,copyPart);
  const canvasLabel = canvas.getAttribute("aria-label");
  let showingMosaic = false;
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const aim = new THREE.Vector3();
  const endVector = new THREE.Vector3();
  const space = {
    entry: 0, leftExit: 0, rightExit: 0,
    view: new THREE.Vector3(),
    right: new THREE.Vector3(),
    up: new THREE.Vector3(),
  };
  const direct = new URLSearchParams(location.search).get("passo");
  let requested = 0;
  let displayed = 0;
  let velocity = 0;
  let frame = 0;
  let previousTime = 0;
  let entryTime = null;
  let finishedEntry = Number(direct) > 1 || reduced.matches;
  let width = 0;
  let height = 0;
  let visible = true;
  let disposed = false;
  let pixelRatio = 1;
  let fullPixelRatio = 1;
  let frameAverage = 1/60;
  let lastQualityChange = -Infinity;
  let lastMovement = -Infinity;

  function adjustResolution(time,delta,inMotion) {
    if (inMotion) {
      if (time-lastMovement > 220) frameAverage=1/60;
      lastMovement=time;
      frameAverage = mix(frameAverage,delta,.26);
      if (frameAverage > .026 && time-lastQualityChange > 160) {
        const nextRatio = Math.max(.56,pixelRatio*.81);
        if (nextRatio < pixelRatio-.015) {
          pixelRatio=nextRatio;
          renderer.setPixelRatio(pixelRatio);
          lastQualityChange=time;
        }
      }
    } else if (pixelRatio !== fullPixelRatio && time-lastMovement >= 170) {
      pixelRatio=fullPixelRatio;
      renderer.setPixelRatio(pixelRatio);
      frameAverage=1/60;
    }
  }

  function easeScroll(delta) {
    if (reduced.matches) {
      displayed = requested;
      velocity = 0;
      return;
    }
    // A critically damped response follows wheel, touch and direction changes
    // using elapsed time. The resulting position remains on the scroll track.
    const frequency = 22;
    const difference = displayed-requested;
    const correction = (velocity+frequency*difference)*delta;
    const decay = Math.exp(-frequency*delta);
    displayed = THREE.MathUtils.clamp(requested+(difference+correction)*decay,0,scrollLength);
    velocity = (velocity-frequency*correction)*decay;
    if (Math.abs(displayed-requested) < .00045 && Math.abs(velocity) < .009) {
      displayed = requested;
      velocity = 0;
    }
  }

  function frameCamera(a,b,raw,portrait,entry) {
    const longPendant = a !== b && b.model === "MP1917PT";
    const blend = segment(raw,.025,longPendant ? .70 : .965);
    const arc = Math.sin(Math.PI*blend)**2;
    const p=a.pose;
    const q=b.pose;
    const aspect = width/height;
    const moduleView = portrait ? mix(Number(a.kind === "module"), Number(b.kind === "module"), blend) : 0;
    const cardSpace = width <= 350 ? 318 : 294;
    const productSpace = THREE.MathUtils.clamp((height-cardSpace)/(height*.65),.54,1);
    const formatScale = portrait ? mix(p.portrait,q.portrait,blend)/mix(1,productSpace,moduleView) : 1;
    const pan = portrait ? 0 : mix(p.shift,q.shift,blend) - .042*arc;
    const crane = portrait ? mix(p.lift,q.lift,blend)+.36*(1-productSpace)*moduleView : mix(p.desktopLift,q.desktopLift,blend);
    const framing = Math.max(mix(p.height,q.height,blend), mix(p.width,q.width,blend)/aspect);
    const opening = a.kind === "installed" ? (1-entry)*(1-blend) : 0;
    const span = framing * formatScale * (1 + .110*opening + .066*arc);

    space.view.set(...p.view).normalize();
    endVector.set(...q.view).normalize();
    space.view.lerp(endVector,blend).normalize().applyAxisAngle(up, -.105*arc);
    space.right.crossVectors(up,space.view).normalize();
    space.up.crossVectors(space.view,space.right).normalize();
    const roll = mix(p.roll,q.roll,blend) + .038*arc;
    space.up.applyAxisAngle(space.view,roll);
    space.right.applyAxisAngle(space.view,roll);

    aim.set(...p.aim);
    endVector.set(...q.aim);
    aim.lerp(endVector,blend);
    aim.addScaledVector(space.right,.06*arc);
    aim.addScaledVector(space.up,.075*arc);

    const fov = mix(p.fov,q.fov,blend);
    const distance = span / (2*Math.tan(THREE.MathUtils.degToRad(fov/2)));
    camera.fov = fov;
    camera.up.copy(space.up);
    camera.position.copy(aim).addScaledVector(space.view,distance);
    camera.lookAt(aim);
    camera.setViewOffset(width,height,width*pan,height*crane,width,height);
    camera.updateMatrixWorld();

    // Leave the actual viewport through either edge, including in portrait.
    const screenWidth = span*aspect/10;
    space.leftExit = screenWidth*(.5-pan)+.119;
    space.rightExit = screenWidth*(.5+pan)+.119;
  }

  function paint(time) {
    frame = 0;
    if (disposed || !width || !height) return;
    const delta = previousTime ? Math.min((time-previousTime)/1000,.11) : .018;
    previousTime = time;
    easeScroll(delta);

    if (entryTime === null) entryTime = time;
    if (reduced.matches || time-entryTime >= 1040 || displayed >= .32) finishedEntry = true;
    space.entry = finishedEntry ? 1 : 1-(1-Math.min(1,(time-entryTime+45)/1085))**3.3;

    const ending = Math.max(0,(displayed-mosaicStart)/mosaicTravel);
    const mosaicVisible = ending>=mosaicHandoff;
    const value = ending>0 ? mosaicStart+ending : displayed;
    const controlled = reduced.matches ? (mosaicVisible ? last : Math.min(mosaicStart,Math.round(value))) : value;
    const start = Math.floor(controlled);
    const raw = controlled-start;
    const index = mosaicVisible ? last : Math.min(mosaicStart,Math.round(controlled));
    const current = roteiroClick[index];
    const portrait = width <= height;
    const inMotion = !reduced.matches && (!finishedEntry || Math.abs(displayed-requested)>.005 || Math.abs(velocity)>.03);

    if (showingMosaic!==mosaicVisible) {
      showingMosaic=mosaicVisible;
      stage.toggleAttribute("data-click-mosaic",mosaicVisible);
      if (mosaicVisible) {
        canvas.setAttribute("aria-label","Mosaico 3D da Click com onze combinações de molduras e módulos.");
      } else if (canvasLabel) {
        canvas.setAttribute("aria-label",canvasLabel);
      } else {
        canvas.removeAttribute("aria-label");
      }
    }

    adjustResolution(time,delta,inMotion);
    const a = mosaicVisible ? current : roteiroClick[start];
    const b = mosaicVisible ? current : roteiroClick[Math.min(start+1,last)];
    const cameraPhase = b.kind === "mosaic" && !mosaicVisible ? segment(raw,.025,mosaicHandoff) : raw;
    frameCamera(a,b,cameraPhase,portrait,space.entry);
    movement(a,b,raw,space);
    const mosaicCount=mosaic.draw(mosaicVisible
      ? (reduced.matches ? 1 : Math.min(1,(ending-mosaicHandoff)/(.96-mosaicHandoff)))
      : -1,space);
    lighting.update(mosaicVisible);
    renderer.render(scene,camera);

    const local = Math.abs(value-index);
    const opacity = reduced.matches ? 1 : 1-(ending>0 ? segment(ending,.035,.17) : segment(local,.13,.42));
    root.dispatchEvent(new CustomEvent("click:progress", {
      bubbles: true,
      detail: {
        step:index+1, progress:value/last, opacity, model:current.model ?? null,
        kind:current.kind, layout:portrait ? "portrait" : "wide",
        mosaicCount,
      },
    }));
    if (displayed !== requested || !finishedEntry || pixelRatio !== fullPixelRatio) schedule();
  }

  function schedule() {
    if (!frame && visible && !disposed && !document.hidden) frame=requestAnimationFrame(paint);
  }

  root.style.setProperty("--click-transitions",scrollLength);
  const trigger = ScrollTrigger.create({
    trigger:root,
    start:()=>"top "+(parseFloat(getComputedStyle(stage).top)||0)+"px",
    end:()=>"+="+Math.max(1,root.offsetHeight-stage.offsetHeight),
    onUpdate(self) { requested=self.progress*scrollLength; schedule(); },
    onRefresh(self) { requested=self.progress*scrollLength; schedule(); },
  });

  function resize() {
    if (!stage.clientWidth || !stage.clientHeight) return;
    width=stage.clientWidth;
    height=stage.clientHeight;
    fullPixelRatio = Math.min(window.devicePixelRatio||1,width <= height ? 1.30 : 1.50,1900/width);
    pixelRatio=fullPixelRatio;
    renderer.setPixelRatio(pixelRatio);
    renderer.setSize(width,height,false);
    trigger.refresh();
    schedule();
  }

  const sizeObserver = new ResizeObserver(resize);
  sizeObserver.observe(stage);
  const intersection = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    if (visible) schedule();
    else {
      cancelAnimationFrame(frame);
      frame=0;
      previousTime=0;
    }
  });
  intersection.observe(stage);
  document.addEventListener("visibilitychange",schedule);
  reduced.addEventListener("change",schedule);

  function goToStep(step,{ animated=false }={}) {
    const value=Number(step);
    if (!Number.isInteger(value) || value<1 || value>roteiroClick.length || disposed) return false;
    const position=value===roteiroClick.length ? scrollLength : value-1;
    const target=trigger.start+(trigger.end-trigger.start)*position/scrollLength;
    if (!animated || reduced.matches) {
      window.scrollTo({ top:Math.round(target),behavior:"instant" });
      ScrollTrigger.update();
      requested=displayed=position;
      velocity=0;
      if (value>1) finishedEntry=true;
      schedule();
    } else {
      window.scrollTo({ top:Math.round(target),behavior:"smooth" });
    }
    return true;
  }

  resize();
  if (direct !== null) goToStep(direct);
  return {
    goToStep,
    destroy() {
      disposed=true;
      cancelAnimationFrame(frame);
      trigger.kill();
      sizeObserver.disconnect();
      intersection.disconnect();
      document.removeEventListener("visibilitychange",schedule);
      reduced.removeEventListener("change",schedule);
      stage.removeAttribute("data-click-mosaic");
      if (canvasLabel) canvas.setAttribute("aria-label",canvasLabel);
      else canvas.removeAttribute("aria-label");
      lighting.dispose();
      finishParts.dispose();
      disposeResources(scene,gltf.scene);
      renderer.dispose();
      root.style.removeProperty("--click-transitions");
    },
  };
}

