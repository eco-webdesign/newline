import { THREE, GLTFLoader, MeshoptDecoder, RoomEnvironment, gsap as bundledGsap, ScrollTrigger as bundledScrollTrigger } from './vendor/newfit40-deps.js';

import { createOrbitalMotion, orbitCameraDistance, orbitHalfHeight } from './newfit40-orbita.js';

import { createStory, createProfileFlight, createGroupFlight, profileKey, flatCurveKey, verticalCurveKey,
  overheadProfileKey, connectionKeys, accessoryKeys, moduleKeys, chapterPanels } from './newfit40-detalhes.js';
import { createAssembly, createAssemblyCamera } from './newfit40-montagem.js';

const gsap = (typeof window !== 'undefined' && window.gsap && window.ScrollTrigger) ? window.gsap : bundledGsap;
const ScrollTrigger = (typeof window !== 'undefined' && window.gsap && window.ScrollTrigger) ? window.ScrollTrigger : bundledScrollTrigger;
gsap.registerPlugin(ScrollTrigger);

const assetURL = new URL('./modelos/newfit40.glb', import.meta.url);
const radiansToDegrees = THREE.MathUtils.radToDeg;
const mix = THREE.MathUtils.lerp;
const smooth = THREE.MathUtils.smoothstep;
const target = new THREE.Vector3(0, 1.14, -.08);
const view = new THREE.Vector3(.54497, .53021, .64953).normalize();
const openingSize = 4.98;
const openingLift = -.59;
const usesVerticalLayout = (width, height) => width <= 767 || width / height <= .8;
function getGroup(scene, name) {
  const group = scene?.getObjectByName(name);
  if (!group?.children.length) throw new Error(`Grupo ausente no GLB: ${name}`);
  return group;
}

function groupRoomSections(room) {
  const pairs = [
    ['Parede_lateral_esquerda', 'Rodapé_lateral'],
    ['Parede_com_vãos_e_nicho', 'Rodapé_do_fundo'],
    ['Esquadria_|_Janela_direita_|_Web', 'Vidro_|_Janela_direita_|_Web'],
    ['Esquadria_|_Janela_esquerda_|_Web', 'Vidro_|_Janela_esquerda_|_Web'],
  ];
  for (const [body, detail] of pairs) {
    const main = room.children.find((child) => child.name === body);
    const trim = room.children.find((child) => child.name === detail);
    if (!main || !trim) throw new Error(`Parte da maquete ausente: ${body} / ${detail}`);
    const group = new THREE.Group();
    group.name = body;
    room.add(group);
    group.attach(main);
    group.attach(trim);
  }
}

function registerPart(node, layer, world, key = node.userData.key ?? node.name) {
  const box = new THREE.Box3().setFromObject(node, true);
  if (box.isEmpty()) throw new Error(`Peça sem geometria: ${key}`);
  const home = box.getCenter(new THREE.Vector3());
  const pivot = new THREE.Group();
  pivot.name = key;
  pivot.position.copy(home);
  world.add(pivot);
  pivot.attach(node);
  const bounds = box.translate(home.clone().negate());
  node.traverse((child) => {
    if (child.isMesh && layer !== 'catalog' && !child.material.transparent) {
      child.castShadow = true;
      child.receiveShadow = true;
    }
  });
  return { key, layer, pivot, home, bounds };
}

function createLighting(scene, right, up) {
  const ambient = new THREE.HemisphereLight(0xfff7e9, 0xd2bfa4, 1.85);
  scene.add(ambient);
  const key = new THREE.DirectionalLight(0xfff9ee, 2.35);
  key.position.set(-3.8, 7.8, 5.4);
  key.castShadow = true;
  const shadow = key.shadow;
  const bounds = 5.1;
  Object.assign(shadow.camera, { left: -bounds, right: bounds, bottom: -bounds, top: bounds, near: .1, far: 19 });
  shadow.camera.updateProjectionMatrix();
  shadow.mapSize.set(1024, 1024);
  shadow.bias = -.0007;
  shadow.normalBias = .016;
  shadow.radius = 3.8;
  shadow.intensity = .5;
  scene.add(key, key.target);
  const bounce = new THREE.DirectionalLight(0xfff7ed, .45);
  bounce.position.set(5, 4, -6);
  const productFill = new THREE.PointLight(0xffe2bc, 0, 46, 2);
  productFill.position.copy(target).addScaledVector(view, 6.8).addScaledVector(right, -5.2).addScaledVector(up, 6.4);
  const productRim = new THREE.PointLight(0xe7edff, 0, 35, 2);
  productRim.position.copy(target).addScaledVector(view, 1.75).addScaledVector(right, 6.9).addScaledVector(up, 2.94);
  const foregroundLift = new THREE.DirectionalLight(0xfff3dd, 0);
  foregroundLift.position.set(3.0, 2.0, 8.0);
  scene.add(bounce, productFill, productRim, foregroundLift);
  return { key, ambient, productFill, productRim, foregroundLift };
}

function addStudioReflections(scene, renderer) {
  const generator = new THREE.PMREMGenerator(renderer);
  const studio = new RoomEnvironment();
  const reflection = generator.fromScene(studio, .045);
  studio.dispose();
  generator.dispose();
  scene.environment = reflection.texture;
  scene.environmentIntensity = 0;
  return reflection;
}

function addOrbitalShadow(scene) {
  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(42, 42),
    new THREE.ShadowMaterial({ color: 0x544235, opacity: 0, depthWrite: false }),
  );
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -3.45;
  floor.receiveShadow = true;
  floor.visible = false;
  scene.add(floor);
  return floor;
}

function addContactShadow(scene) {
  const image = document.createElement('canvas');
  image.width = image.height = 96;
  const context = image.getContext('2d');
  const gradient = context.createRadialGradient(48, 48, 5, 48, 48, 47);
  gradient.addColorStop(0, 'rgba(58,45,29,0.35)');
  gradient.addColorStop(.59, 'rgba(58,45,29,0.24)');
  gradient.addColorStop(1, 'rgba(58,45,29,0)');
  context.fillStyle = gradient;
  context.fillRect(0, 0, 96, 96);
  const map = new THREE.CanvasTexture(image);
  map.colorSpace = THREE.SRGBColorSpace;
  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(11.6, 10.9),
    new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false, opacity: .94 }),
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.set(-.24, -.324, .4);
  scene.add(shadow);
  return shadow;
}

function createForegroundPass(renderer, scene) {
  const layer = 1;
  const backgroundInterval = 1 / 16;
  const target = new THREE.WebGLRenderTarget(1, 1, {
    type: renderer.extensions.has('EXT_color_buffer_float') ? THREE.HalfFloatType : THREE.UnsignedByteType,
  });
  const shader = new THREE.ShaderMaterial({
    uniforms: { source: { value: target.texture }, radius: { value: new THREE.Vector2() } },
    transparent: true,
    depthTest: false,
    depthWrite: false,
    vertexShader: `
      varying vec2 tex;
      void main() {
        tex = uv;
        gl_Position = vec4(position.xy, 0.0, 1.0);
      }
    `,
    fragmentShader: `
      uniform sampler2D source;
      uniform vec2 radius;
      varying vec2 tex;
      void main() {
        const vec2 offsets[12] = vec2[](
          vec2(0.31,0.26), vec2(-0.48,0.19), vec2(0.14,-0.45), vec2(0.78,-0.24),
          vec2(-0.72,-0.46), vec2(0.65,0.64), vec2(-0.35,0.83), vec2(0.07,-0.88),
          vec2(-0.98,0.13), vec2(0.27,0.96), vec2(0.98,0.23), vec2(0.55,-0.78));
        vec4 blurred = texture2D(source, tex) * 0.18;
        for (int i = 0; i < 12; i++) blurred += texture2D(source, tex + offsets[i] * radius) * (0.82 / 12.0);
        gl_FragColor = vec4(blurred.rgb / max(blurred.a, 0.0001), blurred.a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });
  const geometry = new THREE.PlaneGeometry(2, 2);
  const overlay = new THREE.Scene();
  const quad = new THREE.Mesh(geometry, shader);
  quad.frustumCulled = false;
  overlay.add(quad);
  const screen = new THREE.Camera();
  const soft = new THREE.WebGLRenderTarget(1, 1, { type: target.texture.type, depthBuffer: false });
  const blur = new THREE.ShaderMaterial({
    uniforms: {
      source: { value: target.texture }, stepSize: { value: new THREE.Vector2() },
      veil: { value: 0 }, finish: { value: false },
    },
    transparent: true,
    depthTest: false,
    depthWrite: false,
    vertexShader: shader.vertexShader,
    fragmentShader: `
      uniform sampler2D source;
      uniform vec2 stepSize;
      uniform float veil;
      uniform bool finish;
      varying vec2 tex;
      void main() {
        vec2 a = stepSize * 1.384615;
        vec2 b = stepSize * 3.230769;
        vec4 rgba = texture2D(source, tex) * .227027
          + (texture2D(source, tex + a) + texture2D(source, tex - a)) * .316216
          + (texture2D(source, tex + b) + texture2D(source, tex - b)) * .070270;
        gl_FragColor = rgba;
        if (finish) {
          vec3 color = rgba.rgb / max(rgba.a, 0.0001);
          gl_FragColor = vec4(mix(color, vec3(0.67, 0.56, 0.44), veil), rgba.a);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }
      }
    `,
  });
  const blend = new THREE.ShaderMaterial({
    uniforms: { previous: { value: null }, current: { value: null }, weight: { value: 0 } },
    depthTest: false,
    depthWrite: false,
    vertexShader: shader.vertexShader,
    fragmentShader: `
      uniform sampler2D previous;
      uniform sampler2D current;
      uniform float weight;
      varying vec2 tex;
      void main() {
        gl_FragColor = mix(texture2D(previous, tex), texture2D(current, tex), weight);
      }
    `,
  });
  const frontProjection = new THREE.Matrix4();
  const corner = new THREE.Vector4();
  const frontBounds = new THREE.Box2();
  const frontPoint = new THREE.Vector2();
  const clip = new THREE.Vector4();
  let width = 1;
  let height = 1;
  let alternate;
  let backgroundFrame = soft;
  let lastBackgroundTime;
  let backgroundSpan = 0;
  scene.traverse((item) => {
    if (!item.isLight) return;
    item.layers.enable(layer);
  });

  function resize(w, h, still) {
    width = w;
    height = h;
    const scale = still ? Math.min(.33, Math.sqrt(230000 / (w * h))) : .48;
    const bufferWidth = Math.max(1, Math.round(width * scale));
    const bufferHeight = Math.max(1, Math.round(height * scale));
    target.setSize(bufferWidth, bufferHeight);
    soft.setSize(bufferWidth, bufferHeight);
    alternate?.setSize(bufferWidth, bufferHeight);
    lastBackgroundTime = undefined;
  }

  function captureBackground(camera, subjects, stride) {
    const pivots = subjects?.pivots ?? [];
    const visibility = pivots.map((pivot) => pivot.visible);
    for (const pivot of pivots) pivot.visible = false;
    try {
      renderer.setRenderTarget(target);
      renderer.render(scene, camera);
    } finally {
      pivots.forEach((pivot, index) => { pivot.visible = visibility[index]; });
    }
    quad.material = blur;
    blur.uniforms.source.value = target.texture;
    blur.uniforms.stepSize.value.set(stride / width, 0);
    blur.uniforms.finish.value = false;
    blur.blending = THREE.NoBlending;
    renderer.setRenderTarget(backgroundFrame);
    renderer.render(overlay, screen);
  }

  function backgroundTexture(camera, subjects, stride, time) {
    if (time == null) {
      lastBackgroundTime = undefined;
      backgroundFrame = soft;
      captureBackground(camera, subjects, stride);
      return soft.texture;
    }

    alternate ??= new THREE.WebGLRenderTarget(soft.width, soft.height, {
      type: soft.texture.type, depthBuffer: false,
    });
    const elapsed = time - lastBackgroundTime;
    if (lastBackgroundTime == null || elapsed < 0 || elapsed > 2 * backgroundInterval) {
      backgroundSpan = 0;
      captureBackground(camera, subjects, stride);
      lastBackgroundTime = time;
    } else if (elapsed >= backgroundInterval || (elapsed > 0 && renderer.shadowMap.needsUpdate)) {
      backgroundFrame = backgroundFrame === soft ? alternate : soft;
      captureBackground(camera, subjects, stride);
      backgroundSpan = elapsed;
      lastBackgroundTime = time;
    } else if (renderer.shadowMap.needsUpdate) {
      captureBackground(camera, subjects, stride);
    }

    const weight = backgroundSpan ? Math.min(1, (time - lastBackgroundTime) / backgroundSpan) : 1;
    if (weight === 1) return backgroundFrame.texture;
    const previous = (backgroundFrame === soft ? alternate : soft).texture;
    if (weight === 0) return previous;
    // Interpolate the two blurred captures at their native resolution before compositing.
    quad.material = blend;
    blend.uniforms.previous.value = previous;
    blend.uniforms.current.value = backgroundFrame.texture;
    blend.uniforms.weight.value = weight;
    renderer.setRenderTarget(target);
    renderer.render(overlay, screen);
    return target.texture;
  }

  function renderBackground(camera, focus, subjects, time) {
    const stride = .42 + 4.1 * focus;
    try {
      const background = backgroundTexture(camera, subjects, stride, time);
      quad.material = blur;
      blur.uniforms.source.value = background;
      blur.uniforms.stepSize.value.set(0, stride / height);
      blur.uniforms.veil.value = .31 * focus;
      blur.uniforms.finish.value = true;
      blur.blending = THREE.NormalBlending;
      renderer.setRenderTarget(null);
      renderer.render(overlay, screen);
      if (subjects) {
        renderer.autoClear = false;
        camera.layers.set(subjects.layer);
        renderer.render(scene, camera);
      }
    } finally {
      camera.layers.set(0);
      renderer.autoClear = true;
      quad.material = shader;
      renderer.setRenderTarget(null);
    }
  }

  function foregroundClip(camera, items, diameter) {
    frontBounds.makeEmpty();
    for (const { part: { pivot, bounds: { min, max } } } of items) {
      frontProjection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).multiply(pivot.matrixWorld);
      for (const x of [min.x, max.x]) {
        for (const y of [min.y, max.y]) {
          for (const z of [min.z, max.z]) {
            corner.set(x, y, z, 1).applyMatrix4(frontProjection);
            if (corner.w <= 0) return null;
            frontPoint.set((corner.x / corner.w + 1) * width / 2, (corner.y / corner.w + 1) * height / 2);
            frontBounds.expandByPoint(frontPoint);
          }
        }
      }
    }
    // Include the shader's outer taps and filtering at the edges of the capture.
    const margin = diameter + 2 * Math.max(width / target.width, height / target.height);
    const left = Math.max(0, Math.floor(frontBounds.min.x - margin));
    const bottom = Math.max(0, Math.floor(frontBounds.min.y - margin));
    const right = Math.min(width, Math.ceil(frontBounds.max.x + margin));
    const top = Math.min(height, Math.ceil(frontBounds.max.y + margin));
    return clip.set(left, bottom, right - left, top - bottom);
  }

  function render(camera, items) {
    lastBackgroundTime = undefined;
    if (!items.length) {
      renderer.render(scene, camera);
      return;
    }
    const meshLayers = [];
    let strength = 0;
    for (const { part, blur } of items) {
      strength = Math.max(strength, blur);
      part.pivot.traverse((mesh) => {
        if (!mesh.isMesh) return;
        meshLayers.push([mesh, mesh.layers.mask]);
        mesh.layers.set(layer);
      });
    }
    try {
      renderer.render(scene, camera);
      const diameter = 2 + 12 * strength;
      const region = foregroundClip(camera, items, diameter);
      if (region && (region.z <= 0 || region.w <= 0)) return;
      renderer.setRenderTarget(target);
      camera.layers.set(layer);
      renderer.render(scene, camera);
      renderer.setRenderTarget(null);
      camera.layers.set(0);
      shader.uniforms.radius.value.set(diameter / width, diameter / height);
      renderer.autoClear = false;
      if (region) {
        renderer.setScissor(region);
        renderer.setScissorTest(true);
      }
      renderer.render(overlay, screen);
    } finally {
      renderer.setScissorTest(false);
      renderer.autoClear = true;
      camera.layers.set(0);
      renderer.setRenderTarget(null);
      for (const [mesh, mask] of meshLayers) mesh.layers.mask = mask;
    }
  }

  function dispose() {
    target.dispose();
    soft.dispose();
    alternate?.dispose();
    blur.dispose();
    blend.dispose();
    shader.dispose();
    geometry.dispose();
  }
  function markSubjects(pivots, focusLayer) {
    for (const pivot of pivots) {
      pivot.traverse((item) => { if (item.isMesh) item.layers.enable(focusLayer); });
    }
    scene.traverse((item) => { if (item.isLight) item.layers.enable(focusLayer); });
    return { pivots, layer: focusLayer };
  }

  return { resize, render, renderBackground, markSubjects, dispose };
}

function createStage(canvas, model) {
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(35, 1, .6, 215);
  camera.position.copy(target).addScaledVector(view, orbitCameraDistance);
  camera.lookAt(target);
  camera.updateMatrixWorld(true);
  const homeCamera = camera.position.clone();
  const right = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 0);
  const up = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 1);
  const gltfRoom = getGroup(model.scene, 'NF40_ROOM');
  const roomNodes = gltfRoom.children.length;
  groupRoomSections(gltfRoom);
  const gltfInstalled = getGroup(model.scene, 'NF40_INSTALLED');
  const composition = gltfInstalled.children[0]?.children.find((node) => node.name.startsWith('NewFit40'));
  if (!composition?.children.length) throw new Error('Composição aérea ausente no GLB.');
  const library = model.scenes.find((entry) => entry.name === 'NF40_LIBRARY');
  const gltfCatalog = getGroup(library, 'NF40_CATALOG');
  const vertical = getGroup(model.scenes.find((entry) => entry.name === 'NF40_DETAIL'), 'NF40_DETAIL')
    .getObjectByName('NF40_CURVA_TETO_PAREDE');
  const catalog = [...gltfCatalog.children].map((node) => registerPart(node, 'catalog', scene));
  const verticalOrbit = registerPart(vertical, 'catalog', scene, verticalCurveKey);
  const installed = [...composition.children].map((node) => registerPart(node, 'installed', scene));
  const room = [...gltfRoom.children].map((node) => registerPart(node, 'room', scene));
  const parts = [...catalog, verticalOrbit, ...installed, ...room];

  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'low-power' });
  renderer.setClearColor(0x000000, 0);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.shadowMap.autoUpdate = false;
  renderer.shadowMap.needsUpdate = true;
  const { key: light, ambient, productFill, productRim, foregroundLift } = createLighting(scene, right, up);
  scene.fog = new THREE.Fog(0xe5d8c8, 190, 207);
  const reflection = addStudioReflections(scene, renderer);
  const shadow = addContactShadow(scene);
  const orbitalShadow = addOrbitalShadow(scene);
  const initialLight = light.position.clone();
  const orbitalLight = target.clone().addScaledVector(view, 7.4)
    .addScaledVector(up, 8.8).addScaledVector(right, -5.7);
  const foreground = createForegroundPass(renderer, scene);
  const byKey = new Map(parts.map((part) => [part.key, part]));
  const profileOrbit = byKey.get(profileKey);
  const flight = createProfileFlight(profileOrbit.pivot, homeCamera, target, view, right, up);
  const profileFocus = foreground.markSubjects([profileOrbit.pivot], 2);
  const details = [
    { panel: 'curvas', travel: 'curveTravel', keys: [flatCurveKey, verticalCurveKey],
      framing: { rotations: [[.03, -.19, .08], [.045, -.39, -.084]] } },
    { panel: 'sobrepor', travel: 'overheadTravel', keys: [overheadProfileKey],
      framing: { rotations: [[.045, -.11, .035]], studioEye: [.46, -.34, .82], minDistance: 3.25,
        bow: .78, width: 1.67, height: 1.22, shiftY: -.065, labels: false } },
    { panel: 'conexoes', travel: 'connectionTravel', keys: connectionKeys,
      framing: { rotations: [[-.08, .25, -.02], [.03, -.12, .12], [.03, .14, .03],
        [.13, .42, -.14], [-.08, -.08, .06]], studioEye: [3, -5, 7],
        minDistance: 3.2, spacing: 2.3, bow: .68, width: 1.74, height: 1.42, shiftY: -.04 } },
    { panel: 'acessorios', travel: 'accessoryTravel', keys: accessoryKeys,
      framing: { rotations: [[-.04, .18, -.20], [.95, -.15, .07], [-.51, .13, -.11]], studioEye: [1, -2.1, 7],
        minDistance: 3.0, spacing: 2.08, bow: .77, width: 1.87, height: 1.52, shiftY: -.045 } },
    { panel: 'modulos', travel: 'moduleTravel', keys: moduleKeys,
      framing: { rotations: [[-.92, Math.PI / 2, .20, 'ZXY'], [-.91, Math.PI / 2, .22, 'ZXY'],
        [-1.04, Math.PI / 2, .18, 'ZXY'],
        [-.56, -.18, -.20], [-.49, .19, .17],
        [-.06, -.22, .20], [-.22, .05, -.16], [-.13, -.25, -.16],
        [-1.12, .06, .11], [-.89, -.20, -.11], [.08, -.17, .09], [.13, .20, -.11],
        [.12, -.24, -.20], [-.05, .13, .11], [.15, -.19, -.15], [-.05, .21, .19]],
        studioEye: [1.8, -2.85, 7], minDistance: 5.4, spacing: 1.35, bow: .75,
        width: 1.82, height: 1.70, shiftY: -.025, labels: false, fitBox: true, screenAligned: 3 } },
  ].map((chapter, index) => {
    const subjects = chapter.keys.map((key) => {
      const part = byKey.get(key);
      if (!part) throw new Error(`Peça em destaque ausente no GLB: ${key}`);
      return part;
    });
    return { ...chapter, cameraFlight: createGroupFlight(subjects, flight.arrival, chapter.framing),
      focus: foreground.markSubjects(subjects.map(({ pivot }) => pivot), index + 3) };
  });
  const ortho = new THREE.Matrix4();
  const motion = createOrbitalMotion(parts, { right, up, front: view, target });
  const assembly = createAssembly(installed);
  const assemblyCamera = createAssemblyCamera(room, installed, { target, view, direction: flight.arrival,
    distance: orbitCameraDistance, openingSize, openingLift });
  const backdrop = canvas.parentElement;
  let aspect = 1;
  let opening = assemblyCamera.openingFrame(aspect, false);
  let previousWidth = 0;
  let previousHeight = 0;
  let previousMode;
  let shadowTime = -1;
  let shadowSpread = -1;
  let shadowAssembly = -1;
  let shadowCadence = .125;
  let assembling = false;
  let lastStaticLayer;
  let previousFrame;

  function resize(width, height, mode) {
    if (width === previousWidth && height === previousHeight && mode === previousMode) return;
    const still = mode === 'static';
    previousWidth = width;
    previousHeight = height;
    previousMode = mode;
    const portrait = usesVerticalLayout(width, height);
    aspect = width / height;
    opening = assemblyCamera.openingFrame(aspect, portrait);
    const limit = still ? Math.min(1, Math.sqrt(921600 / (width * height))) : portrait ? 1.25 : 1.5;
    const pixelRatio = Math.min(devicePixelRatio, limit);
    if (renderer.getPixelRatio() !== pixelRatio) renderer.setPixelRatio(pixelRatio);
    renderer.setSize(width, height, false);
    foreground.resize(width, height, still);
    const shadowSize = still ? 512 : 1024;
    if (light.shadow.mapSize.x !== shadowSize) {
      light.shadow.dispose();
      light.shadow.map = null;
      light.shadow.mapPass = null;
      light.shadow.mapSize.set(shadowSize, shadowSize);
      renderer.shadowMap.needsUpdate = true;
    }
    motion.arrange(aspect, portrait, still);
    lastStaticLayer = undefined;
  }

  function render({ reveal, spread, mode, detail }, time, frames) {
    const isStatic = mode === 'static';
    const exploded = isStatic ? Number(spread >= .5) : spread;
    const returning = isStatic ? Number(detail.returnTravel >= .5) : detail.returnTravel;
    const restore = isStatic ? Number(detail.restoreView >= .5) : detail.restoreView;
    const assemblyZoom = isStatic ? 1 : smooth(detail.assembly, .61, .995);
    const closing = isStatic ? Number(detail.closing >= .5) : detail.closing;
    const sceneSpread = exploded * (1 - smooth(returning, .24, .97));
    canvas.style.opacity = (reveal * detail.fade).toFixed(4);
    backdrop.style.setProperty('--nf40-orbit-opacity', (smooth(sceneSpread, .035, .94) *
      (isStatic ? detail.fade : 1)).toFixed(3));
    const assemblyFrame = isStatic && returning ? assembly.frameAt(detail.assembly) : null;
    if (isStatic) {
      const chapter = detail[detail.panel] ? detail.panel : '';
      const frame = frames[closing ? 'encerramento' : chapter];
      const key = `${exploded}/${chapter}/${returning}/${assemblyFrame}/${restore}/${closing}/` +
        `${frame?.x}/${frame?.width}/${frame?.y}/${frame?.height}`;
      if (lastStaticLayer === key) return previousFrame;
      lastStaticLayer = key;
    } else {
      lastStaticLayer = undefined;
    }

    const openingHeight = isStatic ? opening.size : mix(opening.size + (5.36 - openingSize), opening.size, reveal);
    const halfH = mix(openingHeight, orbitHalfHeight, smooth(exploded, .1, 1));
    const lift = mix(opening.lift, 0, smooth(exploded, 0, .96));
    const distance = orbitCameraDistance;
    camera.position.copy(homeCamera);
    camera.lookAt(target);
    camera.fov = radiansToDegrees(2 * Math.atan(halfH / distance));
    camera.near = .6;
    camera.aspect = aspect;
    camera.updateProjectionMatrix();
    const projection = smooth(exploded, .02, .82);
    if (projection < 1) {
      const halfW = halfH * aspect;
      ortho.makeOrthographic(-halfW, halfW, halfH + lift, -halfH + lift, camera.near, camera.far);
      const matrix = camera.projectionMatrix.elements;
      for (let i = 0; i < matrix.length; i++) matrix[i] = mix(ortho.elements[i], matrix[i] / distance, projection);
      camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
    }

    const atmosphere = smooth(sceneSpread, .06, .89);
    renderer.toneMappingExposure = mix(1.05, 1.085, atmosphere);
    const approachDepth = smooth(detail.approach, 0, 1) * (1 - returning);
    scene.fog.near = distance - 12 * approachDepth + mix(22, .35, atmosphere);
    scene.fog.far = distance - 14 * approachDepth + mix(39, 34.0, atmosphere);
    scene.environmentIntensity = .76 * atmosphere;
    ambient.intensity = mix(1.85, .69, atmosphere);
    light.intensity = mix(2.35, 2.82, atmosphere);
    productFill.intensity = 107 * atmosphere;
    productRim.intensity = 145 * atmosphere;
    foregroundLift.intensity = .58 * atmosphere;
    light.position.lerpVectors(initialLight, orbitalLight, atmosphere);
    light.target.position.set(0, .55 * atmosphere, 0);
    light.shadow.intensity = mix(.5, .63, atmosphere);
    light.shadow.radius = mix(3.8, 5.8, atmosphere);
    const radius = mix(5.1, 13.4, atmosphere);
    const shadowCamera = light.shadow.camera;
    Object.assign(shadowCamera, { left: -radius, right: radius, bottom: -radius, top: radius,
      far: mix(19, 46, atmosphere) });
    shadowCamera.updateProjectionMatrix();

    shadow.visible = sceneSpread < .58;
    shadow.material.opacity = .94 * (1 - smooth(sceneSpread, 0, .58));
    orbitalShadow.visible = sceneSpread > .34;
    orbitalShadow.material.opacity = .245 * smooth(sceneSpread, .34, .90);
    const orbitTime = isStatic ? 0 : time;
    if (!returning && assembling) assembly.restore();
    assembling = returning > 0;
    let pose = motion.render(returning === 1 ? 0 : exploded, orbitTime);
    let focus = null;
    let sceneLabels = null;
    if (returning < 1) {
      flight.move(camera, detail, frames.perfil);
      if (detail.perfil > .025) focus = profileFocus;
      for (let i = 0; i < details.length; i++) {
        const { panel, travel, cameraFlight, focus: group } = details[i];
        const next = details[i + 1]?.travel;
        const anchors = cameraFlight.move(camera, detail[travel], next ? detail[next] : returning, frames[panel]);
        if (anchors) sceneLabels = { panel, anchors };
        if (detail[panel] > .025) focus = group;
      }
    }
    let assemblyState = null;
    if (assembling) {
      assemblyCamera.move(camera, returning, assemblyZoom, restore, closing, frames.encerramento, opening);
      if (sceneSpread !== exploded && returning < 1) {
        pose = motion.render(sceneSpread, orbitTime);
        focus = null;
      }
      assemblyState = assemblyFrame == null ? assembly.render(detail.assembly) : assembly.renderFrame(assemblyFrame);
    }
    if (pose.frontPasses.length !== Number(canvas.dataset.nf40Foreground ?? 0)) {
      canvas.dataset.nf40Foreground = pose.frontPasses.length;
    }
    const modulesAtRest = !isStatic && detail.moduleTravel === 1 && detail.background === 1 && !returning;
    const orbitAtRest = !isStatic && sceneSpread === 1 && !detail.approach && !pose.frontPasses.length;
    const cadence = orbitAtRest || modulesAtRest ? .24 : .125;
    const installation = assemblyFrame ?? detail.assembly;
    if (shadowSpread !== sceneSpread || shadowAssembly !== installation || shadowCadence !== cadence ||
        time < shadowTime || time - shadowTime >= cadence) {
      renderer.shadowMap.needsUpdate = true;
      shadowSpread = sceneSpread;
      shadowAssembly = installation;
      shadowCadence = cadence;
      shadowTime = time;
    }
    if (detail.background > .025) {
      foreground.renderBackground(camera, detail.background, focus,
        modulesAtRest && !pose.frontPasses.length ? time : undefined);
    } else {
      foreground.render(camera, pose.frontPasses);
    }
    previousFrame = { visible: pose.catalogVisible, sceneLabels, assemblyState };
    return previousFrame;
  }

  function dispose() {
    assembly.dispose();
    const geometry = new Set();
    const materials = new Set();
    scene.traverse((object) => {
      if (!object.isMesh) return;
      geometry.add(object.geometry);
      for (const material of [object.material].flat()) materials.add(material);
    });
    const textures = new Set();
    for (const material of materials) {
      for (const value of Object.values(material)) if (value?.isTexture) textures.add(value);
      material.dispose();
    }
    for (const item of geometry) item.dispose();
    for (const item of textures) item.dispose();
    light.shadow.dispose();
    foreground.dispose();
    reflection.dispose();
    renderer.dispose();
  }

  return { resize, render, total: catalog.length, shown: motion.shown, modelCount: motion.modelCount, roomNodes, roomCount: motion.roomCount, clearance: motion.clearance, dispose };
}

export async function mountNewFit40(section, options = {}) {
  const pinned = section.querySelector('[data-newfit40-stage]');
  const canvas = pinned?.querySelector('canvas[data-newfit40-canvas]');
  if (!canvas) throw new Error('O canvas do New Fit40 é obrigatório.');
  const media = matchMedia('(prefers-reduced-motion: reduce)');
  const query = new URLSearchParams(window.location.search);
  const configuredMotion = options.motion ?? query.get('motion') ?? section.dataset.motion;
  const desktopFrame = { x: .025, width: .53, overflow: 0 };
  const portraitFrame = { x: .045, width: .91, y: .055, height: .46, overflow: 0 };
  const mode = () => configuredMotion === 'static' || media.matches ? 'static' : 'animated';
  section.dataset.newfit40State = 'loading';
  let stage, observer, viewport, timeline, frameRequest;

  try {
    const loader = new GLTFLoader();
    loader.setMeshoptDecoder(MeshoptDecoder);
    stage = createStage(canvas, await loader.loadAsync(options.modelURL ?? assetURL.href));
    let version = 0;
    let sized = false;
    let inView = true;
    let orbitTime = 0;
    let lastFrame = 0;
    let published;
    let story;
    let frames;
    const playhead = { value: 0 };

    function draw(now) {
      frameRequest = 0;
      const activeMode = mode();
      const values = story.read(playhead.value, activeMode);
      const ambient = activeMode === 'animated' && values.spread > .77 && values.detail.returnTravel < .97 && inView && !document.hidden;
      const elapsed = (now - lastFrame) / 1000;
      const changed = !published || published.stops !== story.stops || published.progress !== values.progress || published.mode !== activeMode;
      if (changed || !ambient || elapsed >= 1 / 31) {
        if (ambient && lastFrame) orbitTime += Math.min(elapsed, .08);
        if (values.spread <= .69) orbitTime = 0;
        const { visible, sceneLabels, assemblyState } = stage.render({ ...values, mode: activeMode }, orbitTime, frames);
        lastFrame = now;
        const labelsMoved = sceneLabels?.anchors.some(({ x, y }, index) => {
          const previous = published?.sceneLabels?.anchors[index];
          return !previous || Math.abs(previous.x - x) > .002 || Math.abs(previous.y - y) > .002;
        });
        if (changed || published.visible !== visible || labelsMoved) {
          const curveLabels = sceneLabels?.panel === 'curvas' ? sceneLabels.anchors : null;
          published = { ...values, mode: activeMode, parts: stage.total, visible, curveLabels, sceneLabels, assemblyState, stops: story.stops, start: timeline?.scrollTrigger?.start ?? 0,
            shown: stage.shown, modelCount: stage.modelCount, roomNodes: stage.roomNodes, roomCount: stage.roomCount, routeClearance: stage.clearance(), version: ++version };
          section.dispatchEvent(new CustomEvent('newfit40:progress', { detail: published }));
        }
      }
      if (ambient) schedule();
    }

    function schedule() {
      if (sized && !frameRequest) frameRequest = requestAnimationFrame(draw);
    }

    function onVisibilityChange() {
      lastFrame = 0;
      if (!document.hidden && inView) schedule();
    }

    function goToStep(step, { view } = {}) {
      const offset = story?.stepOffset(step, view);
      const trigger = timeline?.scrollTrigger;
      if (!trigger || !Number.isFinite(offset)) return false;
      trigger.refresh();
      window.scrollTo({ top: trigger.start + offset, behavior: 'instant' });
      ScrollTrigger.update();
      trigger.getTween()?.progress(1);
      timeline.totalProgress(trigger.progress);
      schedule();
      return true;
    }

    function resize() {
      const { clientWidth, clientHeight } = pinned;
      if (clientWidth && clientHeight) {
        stage.resize(clientWidth, clientHeight, mode());
        const defaultFrame = usesVerticalLayout(clientWidth, clientHeight) ? portraitFrame : desktopFrame;
        frames = Object.fromEntries(chapterPanels.map((id) => [id, options.getDetailLayout?.(id) ?? defaultFrame]));
        frames.encerramento = options.getClosingLayout?.() ?? defaultFrame;
        const previousLength = story?.length;
        story = createStory(clientHeight, (id) => frames[id]);
        if (previousLength !== story.length) timeline?.scrollTrigger?.refresh();
        sized = true;
        schedule();
      }
    }
    resize();
    section.dataset.newfit40State = 'ready';
    timeline = gsap.timeline({
      defaults: { ease: 'none' },
      onUpdate: schedule,
      scrollTrigger: {
        trigger: section,
        pin: pinned,
        start: 'top top',
        end: () => `+=${story.length}`,
        scrub: .45,
        anticipatePin: 1,
        invalidateOnRefresh: true,
      },
    }).to(playhead, { value: 1, duration: 1 });

    observer = new ResizeObserver(resize);
    observer.observe(pinned);
    for (const item of options.detailElements ?? []) observer.observe(item);
    viewport = new IntersectionObserver(([entry]) => {
      inView = entry.isIntersecting;
      onVisibilityChange();
    });
    viewport.observe(pinned);
    document.addEventListener('visibilitychange', onVisibilityChange);
    media.addEventListener('change', resize);
    goToStep(query.get('passo'), { view: query.get('vista') });
    schedule();
    return Object.assign(() => {
      cancelAnimationFrame(frameRequest);
      media.removeEventListener('change', resize);
      observer.disconnect();
      viewport.disconnect();
      document.removeEventListener('visibilitychange', onVisibilityChange);
      timeline.scrollTrigger.kill();
      timeline.kill();
      timeline = undefined;
      stage.dispose();
    }, { goToStep });
  } catch (error) {
    cancelAnimationFrame(frameRequest);
    observer?.disconnect();
    viewport?.disconnect();
    timeline?.scrollTrigger?.kill();
    timeline?.kill();
    stage?.dispose();
    section.dataset.newfit40State = 'fallback';
    section.dispatchEvent(new CustomEvent('newfit40:error', { detail: error }));
    throw error;
  }
}
