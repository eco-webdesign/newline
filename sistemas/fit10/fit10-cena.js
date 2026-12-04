import { THREE, GLTFLoader, MeshoptDecoder, RoomEnvironment, gsap as bundledGsap, ScrollTrigger as bundledScrollTrigger } from './vendor/fit10-deps.js';
import { chapters, pieces } from './fit10-roteiro.js';
import { makeStory } from './fit10-tempo.js';
import { createOrbit, orbitDistance, orbitHeight } from './fit10-orbita.js';

const gsap = (typeof window !== 'undefined' && window.gsap && window.ScrollTrigger) ? window.gsap : bundledGsap;
const ScrollTrigger = (typeof window !== 'undefined' && window.gsap && window.ScrollTrigger) ? window.ScrollTrigger : bundledScrollTrigger;
gsap.registerPlugin(ScrollTrigger);
const { lerp, degToRad, radToDeg, smoothstep } = THREE.MathUtils;
const asset = new URL('./modelos/fit10.glb', import.meta.url);

// Posições relativas usadas quando a câmera chega à seção da peça.
const details = {
  microborda: [0, 0, 0, 2.60],
  'microborda-plano': [-.80, .19, .15, 1.38], 'microborda-vertical': [.83, -.35, -.28, 1.42],
  sobrepor: [0, 0, 0, 2.65],
  'sobrepor-plano': [-.74, .27, .18, 1.38], 'sobrepor-vertical': [.83, -.31, -.29, 1.42],
  travessa: [0, 0, 0, 1.36],
  'driver-meio': [-.52, .62, .24, 2.36], 'driver-final': [.48, -.62, -.32, 2.15],
  'cabo-aco': [-1.36, .72, -.28, .97], canopla: [0, .83, .12, 1.31],
  'canopla-sobrepor': [1.33, .76, -.02, 1.48],
  indireto: [0, 0, 0, 2.50],
  'haste-10': [-1.24, -.68, .12, .62], 'haste-25': [0, -.78, -.22, .87],
  'canopla-haste': [1.22, -.68, .08, .73],
  duo: [0, 0, 0, 2.80], 'duo-plano': [0, 0, 0, 1.46],
  difuso: [-.08, .98, -.34, 2.13],
  grid: [-1.19, .19, -.28, .60], 'grid-articulavel': [1.24, .32, -.12, .69],
  spot: [-.82, -.19, .12, .71], 'spot-couro': [.36, -.22, .32, 1.02],
  'iluminado-plano': [-1.12, -.91, -.22, .69], 'iluminado-vertical': [1.24, -.77, -.25, .70],
};

const angles = {
  rail: [-.47, .80, .18], 'rail-up': [.42, -.84, -.18], corner: [.65, .13, -.31],
  driver: [.56, -.87, .15],
  vertical: [.19, -.52, .24], bracket: [.42, .88, -.23], coil: [1.10, -.12, -.19],
  suspension: [.13, .65, -.074], spot: [-.70, -.19, -.22], leather: [-.916, 1.148, .138],
  grid: [-.69, -.59, .09],
};

function backgroundPass(renderer, scene) {
  const layer = 1;
  const interval = 1 / 16;
  const surface = new THREE.WebGLRenderTarget(1, 1, {
    type: renderer.extensions.has('EXT_color_buffer_float') ? THREE.HalfFloatType : THREE.UnsignedByteType,
  });
  const screen = new THREE.Camera();
  const plane = new THREE.PlaneGeometry(2, 2);
  const material = new THREE.ShaderMaterial({
    uniforms: { source: { value: surface.texture }, spread: { value: new THREE.Vector2() }, opacity: { value: .58 } },
    transparent: true, depthTest: false, depthWrite: false,
    vertexShader: `
      varying vec2 tex;
      void main() { tex = uv; gl_Position = vec4(position.xy, 0., 1.); }
    `,
    fragmentShader: `
      uniform sampler2D source;
      uniform vec2 spread;
      uniform float opacity;
      varying vec2 tex;
      void main() {
        vec4 c = texture2D(source, tex) * .24;
        c += texture2D(source, tex + spread * vec2(.88,.23)) * .095;
        c += texture2D(source, tex + spread * vec2(-.88,-.23)) * .095;
        c += texture2D(source, tex + spread * vec2(.24,.92)) * .095;
        c += texture2D(source, tex + spread * vec2(-.24,-.92)) * .095;
        c += texture2D(source, tex + spread * vec2(.64,-.68)) * .095;
        c += texture2D(source, tex + spread * vec2(-.64,.68)) * .095;
        c += texture2D(source, tex + spread * vec2(.23,-.41)) * .095;
        c += texture2D(source, tex + spread * vec2(-.23,.41)) * .095;
        gl_FragColor = vec4(c.rgb / max(c.a, .0001), c.a * opacity);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });
  const overlay = new THREE.Scene();
  const quad = new THREE.Mesh(plane, material);
  quad.frustumCulled = false;
  overlay.add(quad);
  const blend = new THREE.ShaderMaterial({
    uniforms: { previous: { value: null }, current: { value: null }, weight: { value: 0 } },
    depthTest: false, depthWrite: false,
    vertexShader: material.vertexShader,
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
  scene.traverse((item) => { if (item.isLight) item.layers.enable(layer); });
  const projection = new THREE.Matrix4();
  const corner = new THREE.Vector4();
  const point = new THREE.Vector2();
  const bounds = new THREE.Box2();
  const scissor = new THREE.Vector4();
  let width, height;
  let alternate, blended;
  let capture = surface;
  let capturedAt, span = 0;

  function foregroundClip(camera, foreground, blur) {
    bounds.makeEmpty();
    for (const { part: { pivot, bounds: { min, max } } } of foreground) {
      projection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).multiply(pivot.matrixWorld);
      for (const x of [min.x, max.x]) {
        for (const y of [min.y, max.y]) {
          for (const z of [min.z, max.z]) {
            corner.set(x, y, z, 1).applyMatrix4(projection);
            if (corner.w <= 0) return null;
            point.set((corner.x / corner.w + 1) * width / 2, (corner.y / corner.w + 1) * height / 2);
            bounds.expandByPoint(point);
          }
        }
      }
    }
    const margin = blur + 2 * Math.max(width / surface.width, height / surface.height);
    const left = Math.max(0, Math.floor(bounds.min.x - margin));
    const bottom = Math.max(0, Math.floor(bounds.min.y - margin));
    const right = Math.min(width, Math.ceil(bounds.max.x + margin));
    const top = Math.min(height, Math.ceil(bounds.max.y + margin));
    return scissor.set(left, bottom, right - left, top - bottom);
  }

  function captureBackground(camera, subjects) {
    const visibility = subjects.map(({ pivot }) => pivot.visible);
    for (const { pivot } of subjects) pivot.visible = false;
    try {
      renderer.setRenderTarget(capture);
      renderer.render(scene, camera);
    } finally {
      subjects.forEach(({ pivot }, i) => { pivot.visible = visibility[i]; });
    }
  }

  function backgroundTexture(camera, subjects, time) {
    if (time == null) {
      capturedAt = undefined;
      capture = surface;
      captureBackground(camera, subjects);
      return surface.texture;
    }
    alternate ??= new THREE.WebGLRenderTarget(surface.width, surface.height, { type: surface.texture.type });
    blended ??= new THREE.WebGLRenderTarget(surface.width, surface.height, {
      type: surface.texture.type, depthBuffer: false,
    });
    const elapsed = time - capturedAt;
    if (capturedAt == null || elapsed < 0 || elapsed > 2 * interval) {
      span = 0;
      captureBackground(camera, subjects);
      capturedAt = time;
    } else if (elapsed >= interval) {
      capture = capture === surface ? alternate : surface;
      captureBackground(camera, subjects);
      span = elapsed;
      capturedAt = time;
    }

    const weight = span ? Math.min(1, (time - capturedAt) / span) : 1;
    if (weight === 1) return capture.texture;
    const previous = (capture === surface ? alternate : surface).texture;
    if (weight === 0) return previous;
    quad.material = blend;
    blend.uniforms.previous.value = previous;
    blend.uniforms.current.value = capture.texture;
    blend.uniforms.weight.value = weight;
    renderer.setRenderTarget(blended);
    renderer.render(overlay, screen);
    return blended.texture;
  }

  return {
    resize(w, h, still) {
      width = w;
      height = h;
      const ratio = still ? .27 : .38;
      surface.setSize(Math.max(1, Math.round(width * ratio)), Math.max(1, Math.round(height * ratio)));
      alternate?.setSize(surface.width, surface.height);
      blended?.setSize(surface.width, surface.height);
      capturedAt = undefined;
    },
    draw(camera, subjects, foreground, time) {
      if (!subjects.length) {
        capturedAt = undefined;
        const masks = [];
        for (const { part } of foreground) part.pivot.traverse((item) => {
          if (item.isMesh) {
            masks.push([item, item.layers.mask]);
            item.layers.set(layer);
          }
        });
        try {
          renderer.render(scene, camera);
          if (masks.length) {
            const blur = 5 + Math.max(...foreground.map(({ blur }) => blur)) * 8;
            const clip = foregroundClip(camera, foreground, blur);
            if (clip && (clip.z <= 0 || clip.w <= 0)) return;
            camera.layers.set(layer);
            renderer.setRenderTarget(surface);
            renderer.render(scene, camera);
            renderer.setRenderTarget(null);
            material.uniforms.source.value = surface.texture;
            material.uniforms.spread.value.set(blur / width, blur / height);
            material.uniforms.opacity.value = 1;
            renderer.autoClear = false;
            if (clip) {
              renderer.setScissor(clip);
              renderer.setScissorTest(true);
            }
            renderer.render(overlay, screen);
          }
        } finally {
          renderer.setScissorTest(false);
          renderer.setRenderTarget(null);
          camera.layers.set(0);
          renderer.autoClear = true;
          for (const [item, mask] of masks) item.layers.mask = mask;
        }
        return;
      }
      const masks = [];
      try {
        material.uniforms.source.value = backgroundTexture(camera, subjects, time);
        material.uniforms.spread.value.set(10 / width, 10 / height);
        material.uniforms.opacity.value = .58;
        quad.material = material;
        renderer.setRenderTarget(null);
        renderer.render(overlay, screen);
        for (const { pivot } of subjects) pivot.traverse((item) => {
          if (!item.isMesh) return;
          masks.push([item, item.layers.mask]);
          item.layers.enable(layer);
        });
        camera.layers.set(layer);
        renderer.autoClear = false;
        renderer.render(scene, camera);
      } finally {
        renderer.setRenderTarget(null);
        camera.layers.set(0);
        renderer.autoClear = true;
        quad.material = material;
        for (const [item, mask] of masks) item.layers.mask = mask;
      }
    },
    dispose() {
      surface.dispose();
      alternate?.dispose();
      blended?.dispose();
      plane.dispose();
      material.dispose();
      blend.dispose();
    },
  };
}

function register(node, scene, layer) {
  const box = new THREE.Box3().setFromObject(node, true);
  if (box.isEmpty()) throw new Error(`Peça vazia: ${node.name}`);
  const home = box.getCenter(new THREE.Vector3());
  const pivot = new THREE.Group();
  const key = node.userData.key ?? node.name;
  pivot.name = key;
  pivot.position.copy(home);
  scene.add(pivot);
  pivot.attach(node);
  node.traverse((item) => {
    if (item.isMesh && layer !== 'catalog') item.castShadow = item.receiveShadow = true;
  });
  return { key, pivot, home, layer, bounds: box.translate(home.clone().negate()),
    base: new THREE.Vector3(), size: 1 };
}

function studioFloor(scene, data) {
  const normal = new THREE.Vector3().fromArray(data.floorNormal).normalize();
  const position = new THREE.Vector3().fromArray(data.floorPoint);
  const orientation = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), normal);
  const receiver = new THREE.Mesh(new THREE.PlaneGeometry(25, 25),
    new THREE.ShadowMaterial({ color: 0x735f4d, opacity: .17, depthWrite: false }));
  receiver.position.copy(position);
  receiver.quaternion.copy(orientation);
  receiver.receiveShadow = true;
  receiver.renderOrder = -1;
  scene.add(receiver);
  const image = document.createElement('canvas');
  image.width = image.height = 96;
  const ctx = image.getContext('2d');
  const gradient = ctx.createRadialGradient(48, 48, 4, 48, 48, 47);
  gradient.addColorStop(0, 'rgba(58,45,29,.34)');
  gradient.addColorStop(.54, 'rgba(58,45,29,.24)');
  gradient.addColorStop(1, 'rgba(58,45,29,0)');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 96, 96);
  const map = new THREE.CanvasTexture(image);
  map.colorSpace = THREE.SRGBColorSpace;
  const contact = new THREE.Mesh(new THREE.PlaneGeometry(10.8, 10.3),
    new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false, opacity: 0 }));
  contact.position.copy(position).addScaledVector(normal, -.008);
  contact.quaternion.copy(orientation);
  contact.renderOrder = -2;
  scene.add(contact);
  return { update(opacity) {
    receiver.visible = contact.visible = opacity > 0;
    contact.material.opacity = opacity * .97;
  }, dispose() { map.dispose(); } };
}

function createStage(canvas, model) {
  const data = model.scene.getObjectByName('FIT10_PECAS');
  const assembledRoom = model.scene.getObjectByName('FIT10_MAQUETE');
  const assembledFit10 = model.scene.getObjectByName('FIT10_INSTALADO');
  if (!data?.children.length || !assembledRoom?.children.length || !assembledFit10?.children.length) {
    throw new Error('O GLB do Fit10 precisa incluir o catálogo, a maquete e o Duo instalado.');
  }
  const native = new Map(data?.children.map((node) => [node.userData.key, node]));
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(42, 1, .32, 125);
  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'low-power' });
  renderer.setClearColor(0x000000, 0);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.03;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.shadowMap.autoUpdate = false;
  const sky = new THREE.HemisphereLight(0xfff6e7, 0xbaa486, 1.14);
  sky.position.fromArray(assembledRoom.userData.floorNormal);
  scene.add(sky);
  const key = new THREE.DirectionalLight(0xfff7e9, 2.00);
  key.position.fromArray(assembledRoom.userData.keyPosition);
  const openingLight = key.position.clone();
  const orbitalLight = new THREE.Vector3(-5.5, 8.8, 7.4);
  Object.assign(key.shadow.camera, { left: -5.8, right: 5.8, top: 5.8, bottom: -5.8, near: .1, far: 42 });
  key.shadow.camera.updateProjectionMatrix();
  key.shadow.normalBias = .017;
  key.shadow.bias = -.00058;
  key.shadow.radius = 3.8;
  const rim = new THREE.DirectionalLight(0xedf1ff, .35);
  rim.position.set(5.2, 1.7, -5.6);
  const fill = new THREE.PointLight(0xffe2bc, 0, 44, 2);
  fill.position.set(-5.2, 6.15, 7.2);
  const edge = new THREE.PointLight(0xe7edff, 0, 36, 2);
  edge.position.set(6.9, 2.94, 1.75);
  scene.add(key, key.target, rim, fill, edge);
  const ground = studioFloor(scene, assembledRoom.userData);
  scene.fog = new THREE.Fog(0xe9ddcd, 55, 75);
  const studio = new RoomEnvironment();
  const generator = new THREE.PMREMGenerator(renderer);
  const reflections = generator.fromScene(studio, .065);
  scene.environment = reflections.texture;
  scene.environmentIntensity = .14;
  studio.dispose();
  generator.dispose();

  const part = new Map();
  const size = new THREE.Vector3();
  const orient = new THREE.Euler();
  const bounds = new THREE.Box3();
  for (const [key, { style }] of Object.entries(pieces)) {
    const node = native.get(key);
    if (!node) throw new Error(`Peça ausente no GLB: ${key}`);
    const item = register(node, scene, 'catalog');
    const { pivot } = item;
    pivot.rotation.copy(orient.set(...angles[style]));
    bounds.setFromObject(pivot, true);
    bounds.getSize(size);
    item.detailSize = details[key][3] / Math.max(size.x, size.y);
    item.detailTurn = pivot.quaternion.clone();
    part.set(key, item);
  }
  const room = [...assembledRoom.children].map((node) => register(node, scene, 'room'));
  const installed = [...assembledFit10.children].map((node) => register(node, scene, 'installed'));
  const motion = createOrbit({ catalog: [...part.values()], room, installed });
  const roomBounds = new THREE.Box3();
  for (const item of [...room, ...installed]) {
    roomBounds.union(bounds.copy(item.bounds).translate(item.home));
  }

  const backdrop = backgroundPass(renderer, scene);
  const shots = new Map();
  const left = new THREE.Box3(), scratch = new THREE.Box3();
  const center = new THREE.Vector3();
  const projected = new THREE.Box2(), p = new THREE.Vector3(), uv = new THREE.Vector2();
  const lens = new THREE.PerspectiveCamera(42, 1, .32, 125);
  const halfAngle = Math.tan(degToRad(lens.fov) / 2);
  const ortho = new THREE.Matrix4();
  const eye = new THREE.Vector3(0, 0, orbitDistance);
  const orbitPose = { eye, zoom: halfAngle * orbitDistance / orbitHeight, x: 0, y: 0 };
  let openingPose;
  let arrangeWidth, arrangeHeight, arrangeStill;
  let marker, saved, lastFrame, lastT, viewportWidth, viewportHeight, viewportStill;

  function fitRoom(frame) {
    roomBounds.getSize(size);
    roomBounds.getCenter(center);
    const halfH = Math.max(size.y / frame.height, size.x / (camera.aspect * frame.width)) * .52;
    return { eye, zoom: halfAngle * orbitDistance / halfH,
      x: center.x / (halfH * camera.aspect) + 1 - 2 * frame.x - frame.width,
      y: center.y / halfH + 2 * frame.y + frame.height - 1 };
  }

  function cameraPose(subjects, frame) {
    left.makeEmpty();
    for (const { pivot } of subjects) left.union(scratch.setFromObject(pivot, false));
    left.getCenter(center);
    const distance = 7.8;
    const eye = center.clone().setZ(left.max.z + distance);
    lens.position.copy(eye);
    lens.updateMatrixWorld(true);
    projected.makeEmpty();
    // Projeta todos os limites para reservar espaço ao painel HTML, sem esticar modelos.
    for (const { pivot } of subjects) {
      const box = scratch.setFromObject(pivot, true);
      for (const x of [box.min.x, box.max.x]) for (const y of [box.min.y, box.max.y]) for (const z of [box.min.z, box.max.z]) {
        p.set(x, y, z).project(lens);
        uv.set(p.x, p.y);
        projected.expandByPoint(uv);
      }
    }
    projected.getSize(uv);
    const zoom = Math.min(frame.width * 1.76 / uv.x, frame.height * 1.68 / uv.y);
    projected.getCenter(uv);
    return { eye, zoom, x: uv.x * zoom + 1 - 2 * frame.x - frame.width,
      y: uv.y * zoom + 2 * frame.y + frame.height - 1 };
  }

  function detailShot(keys, frame, portrait) {
    const anchorKey = keys.includes('spot-couro') ? 'spot-couro' : keys.includes('canopla') ? 'canopla' : keys[0];
    const anchor = part.get(anchorKey);
    const [originX, originY, originZ] = details[anchorKey];
    const horizontal = portrait ? .87 : 1;
    const placement = new Map();
    for (const key of keys) {
      const item = part.get(key);
      const [x, y, z] = details[key];
      const position = anchor.base.clone().add(p.set((x - originX) * horizontal, y - originY, z - originZ));
      placement.set(item, { position, rotation: item.detailTurn, size: item.detailSize });
      item.pivot.position.copy(position);
      item.pivot.quaternion.copy(item.detailTurn);
      item.pivot.scale.setScalar(item.detailSize);
    }
    return { ...cameraPose(keys.map((key) => part.get(key)), frame), placement };
  }

  function resize(width, height, still, frames, closing) {
    camera.aspect = width / height;
    lens.aspect = camera.aspect;
    lens.updateProjectionMatrix();
    const portrait = frames[0].height < .72;
    if (viewportWidth !== width || viewportHeight !== height || viewportStill !== still) {
      const cap = still ? Math.min(1, Math.sqrt(921600 / (width * height))) : (portrait ? 1.25 : 1.5);
      renderer.setPixelRatio(Math.min(devicePixelRatio, cap));
      renderer.setSize(width, height, false);
      backdrop.resize(width, height, still);
      key.shadow.map?.dispose();
      key.shadow.map = null;
      key.shadow.mapSize.setScalar(still ? 512 : 1024);
      renderer.shadowMap.needsUpdate = true;
      viewportWidth = width;
      viewportHeight = height;
      viewportStill = still;
    }
    if (width !== arrangeWidth || height !== arrangeHeight || still !== arrangeStill) {
      for (const item of part.values()) {
        item.size = item.detailSize * (portrait ? .77 : .94);
      }
      motion.arrange(camera.aspect, portrait, still);
      arrangeWidth = width;
      arrangeHeight = height;
      arrangeStill = still;
    }
    openingPose = fitRoom({ x: .045, y: portrait ? .14 : .045, width: .91, height: portrait ? .61 : .73 });
    orbitPose.zoom = halfAngle * orbitDistance / (orbitHeight + (portrait ? .45 : 0));
    shots.set(-1, orbitPose);
    for (const [index, { keys }] of chapters.entries()) shots.set(index, detailShot(keys, frames[index], portrait));
    shots.set(chapters.length, fitRoom(closing));
    marker = undefined;
    lastFrame = 0;
  }

  function render(state, time, still) {
    const { from, to, t, chapter, alpha, phase } = state;
    const chosen = t < .5 ? from : to;
    const spread = still ? Number(state.spread >= .5) : state.spread;
    const shadowOpacity = spread > 0 ? 0 :
      still ? Number(phase === 'opening' || chosen === chapters.length) : (state.roomShadow ?? 0);
    const frame = phase === 'opening' ? `opening-${spread}-${shadowOpacity}` : `${phase}-${chosen}`;
    canvas.style.opacity = alpha.toFixed(4);
    canvas.parentElement.style.setProperty('--fit10-orbit-opacity', (smoothstep(spread, .08, .89) *
      (still ? alpha : 1)).toFixed(3));
    if (still && frame === marker) return saved;
    if (!still && time >= lastFrame && time - lastFrame < .032 && frame === marker && t === lastT) return saved;
    marker = frame;
    lastT = t;
    lastFrame = time;
    const start = phase === 'opening' ? openingPose : shots.get(still ? chosen : from);
    const end = phase === 'opening' ? orbitPose : shots.get(still ? chosen : to);
    const mix = phase === 'opening' ? smoothstep(spread, 0, .94) : t;
    const subjects = phase === 'detail' ? chapters[chosen]?.keys.map((key) => part.get(key)) ?? [] : [];
    const leaving = 1 - smoothstep(t, .04, phase === 'closing' ? .26 : .61);
    const entering = smoothstep(t, .22, .90);
    const closePassWeight = phase === 'opening' ? 1 :
      phase === 'detail' && from < 0 ? 1 - smoothstep(t, .02, .34) : 0;
    const foreground = motion.render(spread, still ? 0 : time, (item) => {
      const previous = start.placement?.get(item);
      const next = end.placement?.get(item);
      if (still) return next && { ...next, blend: 1 };
      if (next && entering > 0) return { ...next, blend: entering };
      if (previous && leaving > 0) return { ...previous, blend: leaving };
    }, closePassWeight);
    camera.position.lerpVectors(start.eye, end.eye, mix);
    const zoom = lerp(start.zoom, end.zoom, mix);
    camera.fov = radToDeg(2 * Math.atan(halfAngle / zoom));
    camera.updateProjectionMatrix();
    const x = lerp(start.x, end.x, mix), y = lerp(start.y, end.y, mix);
    camera.projectionMatrix.elements[8] += x;
    camera.projectionMatrix.elements[9] += y;
    const perspective = phase === 'opening' ? smoothstep(spread, .02, .86) :
      phase === 'closing' ? 1 - smoothstep(still ? Number(chosen === chapters.length) : t, .34, .99) : 1;
    if (perspective < 1) {
      const halfH = halfAngle * orbitDistance / zoom;
      const halfW = halfH * camera.aspect;
      ortho.makeOrthographic(-halfW, halfW, halfH, -halfH, camera.near, camera.far);
      ortho.elements[12] = -x;
      ortho.elements[13] = -y;
      const projection = camera.projectionMatrix.elements;
      for (let i = 0; i < projection.length; i++) {
        projection[i] = lerp(ortho.elements[i], projection[i] / orbitDistance, perspective);
      }
    }
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
    camera.updateMatrixWorld(true);
    const atmosphere = smoothstep(spread, .07, .91);
    const detail = phase === 'detail' && chosen >= 0;
    key.position.lerpVectors(openingLight, orbitalLight, atmosphere);
    key.intensity = lerp(2.0, detail ? 3.1 : 2.64, atmosphere);
    sky.intensity = lerp(1.14, detail ? 1.05 : .79, atmosphere);
    rim.intensity = lerp(.35, detail ? 1.4 : .71, atmosphere);
    scene.environmentIntensity = lerp(.14, detail ? .53 : .69, atmosphere);
    fill.intensity = 118 * atmosphere;
    edge.intensity = 139 * atmosphere;
    ground.update(shadowOpacity);
    if (shadowOpacity > 0 && !key.castShadow) renderer.shadowMap.needsUpdate = true;
    key.castShadow = shadowOpacity > 0;
    key.shadow.intensity = .52 * shadowOpacity;
    scene.fog.near = lerp(55, detail ? Math.max(10, camera.position.z + 1) : 21.3, atmosphere);
    scene.fog.far = lerp(75, detail ? camera.position.z + 33 : 55, atmosphere);
    const modulesAtRest = !still && detail && chosen === chapters.length - 1 && t === 1;
    backdrop.draw(camera, subjects, foreground, modulesAtRest ? time : undefined);
    const names = chapters[chapter]?.keys;
    const labels = chapter === chapters.length - 1 ? ['spot-couro'] : names;
    saved = phase !== 'detail' || !labels || chosen !== chapter || names.length === 1
      ? [] : labels.map((key) => {
        const item = part.get(key);
        const box = scratch.setFromObject(item.pivot, true);
        p.copy(item.pivot.position).setY(box.min.y - .05).project(camera);
        return { key, x: (p.x + 1) / 2, y: (1 - p.y) / 2 };
      });
    return saved;
  }

  return { resize, render, dispose() {
    backdrop.dispose();
    ground.dispose();
    reflections.dispose();
    renderer.dispose();
    const geometries = new Set(), materials = new Set();
    model.scene.traverse((object) => {
      if (!object.isMesh) return;
      geometries.add(object.geometry);
      for (const mat of [object.material].flat()) materials.add(mat);
    });
    scene.traverse((object) => {
      if (!object.isMesh) return;
      geometries.add(object.geometry);
      for (const mat of [object.material].flat()) materials.add(mat);
    });
    for (const item of [...geometries, ...materials]) item.dispose();
    key.shadow.dispose();
  } };
}

export async function mountFit10(section, options = {}) {
  const pin = section.querySelector('[data-fit10-stage]');
  const canvas = pin?.querySelector('[data-fit10-canvas]');
  if (!canvas) throw new Error('Canvas do Fit10 ausente.');
  const media = matchMedia('(prefers-reduced-motion: reduce)');
  const query = new URLSearchParams(window.location.search);
  const still = () => (options.motion ?? query.get('motion') ?? section.dataset.motion) === 'static' || media.matches;
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  section.dataset.fit10State = 'loading';
  let stage, timeline, resizeObserver, intersection, raf, story, visible = true, previous, lastTime;
  let orbitTime = 0;
  const progress = { value: 0 };

  function draw(time) {
    raf = undefined;
    const state = story.read(progress.value * story.length, still());
    if (state.spread <= .7) orbitTime = 0;
    else if (lastTime !== undefined) orbitTime += Math.min((time - lastTime) / 1000, .08);
    lastTime = time;
    const labels = stage.render(state, orbitTime, still());
    if (previous !== progress.value) {
      previous = progress.value;
      section.dispatchEvent(new CustomEvent('fit10:progress', { detail: { ...state, labels, isStatic: still(),
        start: timeline?.scrollTrigger?.start ?? 0, stops: story.stops, orbitStop: story.orbit,
        closingStop: story.closing } }));
    }
    if (!still() && visible && !document.hidden) schedule();
  }
  function schedule() {
    if (story && raf == null) raf = requestAnimationFrame(draw);
  }
  function goToStep(step) {
    const offset = story?.stepOffset(step);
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
    const { clientWidth: width, clientHeight: height } = pin;
    if (!width || !height) return;
    const portrait = width <= 767 || width / height <= .8;
    const defaults = portrait
      ? { x: .035, width: .93, y: .034, height: .43, overflow: 0 }
      : { x: .035, width: .50, y: .08, height: .81, overflow: 0 };
    const frames = chapters.map((_, i) => ({ ...defaults, ...options.getDetailLayout?.(i) }));
    const closeFrame = { ...defaults, ...options.getClosingLayout?.() };
    stage.resize(width, height, still(), frames, closeFrame);
    const before = story?.length;
    story = makeStory(height, (i) => frames[i]);
    if (before !== story.length) timeline?.scrollTrigger?.refresh();
    previous = undefined;
    schedule();
  }
  function dispose() {
    cancelAnimationFrame(raf);
    media.removeEventListener('change', resize);
    document.removeEventListener('visibilitychange', schedule);
    resizeObserver?.disconnect();
    intersection?.disconnect();
    timeline?.scrollTrigger?.kill();
    timeline?.kill();
    timeline = undefined;
    stage?.dispose();
  }

  try {
    stage = createStage(canvas, await loader.loadAsync(options.modelURL ?? asset.href));
    resize();
    timeline = gsap.timeline({ onUpdate: schedule, defaults: { ease: 'none' },
      scrollTrigger: { trigger: section, pin, start: 'top top', end: () => `+=${story.length}`, scrub: .42,
        anticipatePin: 1, invalidateOnRefresh: true } }).to(progress, { value: 1 });
    section.dataset.fit10State = 'ready';
    resizeObserver = new ResizeObserver(resize);
    resizeObserver.observe(pin);
    for (const element of options.layoutElements ?? []) resizeObserver.observe(element);
    intersection = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      if (visible) schedule();
    });
    intersection.observe(pin);
    media.addEventListener('change', resize);
    document.addEventListener('visibilitychange', schedule);
    goToStep(query.get('passo'));
    schedule();
    return Object.assign(dispose, { goToStep });
  } catch (error) {
    dispose();
    section.dataset.fit10State = 'fallback';
    throw error;
  }
}
