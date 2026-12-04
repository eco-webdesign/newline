import { THREE } from './vendor/newfit40-deps.js';

const { lerp, clamp, smoothstep } = THREE.MathUtils;

export const profileKey = 'Embutido/Perfis/E_Corte_BarraFrente';
export const flatCurveKey = 'Embutido/Conexoes/E_Corte_ConexaoEsq';
export const verticalCurveKey = 'Embutido/Conexoes/SE40001';
export const overheadProfileKey = 'Aereo/Perfis/S_BarraReta';
export const connectionKeys = [
  'Aereo/Conexoes/S_Conexao90',
  'Aereo/Conexoes/S_Cima_ConexaoT',
  'Aereo/Conexoes/S_ConexaoCruz',
  'Aereo/Conexoes/S_Conexao120',
  'Aereo/Conexoes/S_ConexaoT120',
];
export const accessoryKeys = [
  'Aereo/Suspensao/S_BarraReta_caboDeAco',
  'Aereo/Suspensao/Canopla-Gesso',
  'Aereo/Suspensao/Canopla-Laje-4-vias',
];
export const moduleKeys = [
  'Difusor-580', 'Difusor-1140', 'Difusor-1700', 'Foco-65', 'Foco-120',
  'Spot-Snello', 'Spot-Lisse-I-MiniDic', 'Spot-Lisse-II-PAR20',
  'Filtro-Honeycomb-Lisse-I', 'Filtro-Honeycomb-Snello', 'Plafon-Palla', 'Esfera-Up',
  'Pendente-Snello', 'Pendente-Lisse-I-MiniDic', 'Pendente-Lisse-I-PAR16', 'Pendente-Palla',
].map((name) => `${name === 'Esfera-Up' || name === 'Spot-Lisse-II-PAR20' ? 'Sobrepor' : 'Aereo'}/Modulos/${name}`);

const chapters = [
  { panel: 'perfil', motion: 'approach', distance: 1.28 },
  { panel: 'curvas', motion: 'curveTravel', distance: 1.18 },
  { panel: 'sobrepor', motion: 'overheadTravel', distance: 1.18 },
  { panel: 'conexoes', motion: 'connectionTravel', distance: 1.21 },
  { panel: 'acessorios', motion: 'accessoryTravel', distance: 1.24 },
  { panel: 'modulos', motion: 'moduleTravel', distance: 1.30 },
];
export const chapterPanels = chapters.map(({ panel }) => panel);
const emptyView = {
  ...Object.fromEntries(chapters.flatMap(({ panel, motion }) => [[panel, 0], [motion, 0]])),
  background: 0, fade: 1, panel: null, panelOpacity: 0, tableOffset: 0, tableProgress: 0,
  returnTravel: 0, assembly: 0, restoreView: 0, closing: 0, ctaOpacity: 0,
};
const frameOpacity = (progress) => smoothstep(Math.abs(progress * 2 - 1), 0, .72);

export function createStory(height, layout) {
  const introEnd = Math.round(height * 2.7);
  const tableDelay = height * .14;
  let scroll = introEnd;
  const sections = chapters.map(({ panel, motion, distance }) => {
    const start = scroll;
    const flight = height * distance;
    const arrival = start + flight;
    const overflow = Math.max(0, layout(panel).overflow || 0);
    scroll = arrival + tableDelay + overflow + height * .43;
    return { panel, motion, start, flight, arrival, overflow };
  });
  const returnStart = scroll;
  const returnLength = height * 1.52;
  const assemblyStart = returnStart + returnLength;
  const assemblyLength = height * 4.15;
  const assembledAt = assemblyStart + assemblyLength;
  const restoreStart = assembledAt + height * .29;
  const restoreLength = height * 1.06;
  const restoredAt = restoreStart + restoreLength;
  const closingStart = restoredAt + height * .25;
  const closingLength = height * 1.21;
  const length = Math.ceil(closingStart + closingLength + height * .65);
  const stops = { abertura: introEnd * .29, orbita: introEnd * .91 };
  for (const section of sections) stops[section.panel] = section.arrival + tableDelay * .5;
  stops.montagem = assemblyStart + height * .035;
  stops.montado = assembledAt;
  stops.vistaOriginal = restoredAt + height * .09;
  stops.encerramento = closingStart + closingLength + height * .12;

  function read(progress, mode) {
    const y = progress * length;
    const introProgress = clamp(y / introEnd, 0, 1);
    const spread = smoothstep(introProgress, .398, .843);
    const staticMode = mode === 'static';
    const detail = { ...emptyView };
    if (y > introEnd) {
      const travels = sections.map(({ start, flight }) => clamp((y - start) / flight, 0, 1));
      let active = 0;
      let background = 0;
      for (let i = 0; i < sections.length; i++) {
        const { panel, motion } = sections[i];
        const t = travels[i];
        const next = travels[i + 1] ?? 0;
        const focus = smoothstep(t, i === 0 ? .38 : .52, .96);
        const leaving = smoothstep(next, .06, .47);
        if (t >= .5) active = i;
        detail[motion] = staticMode ? Number(t >= .5) : t;
        detail[panel] = staticMode ? Number(t >= .5 && next < .5) : focus * (1 - leaving);
        if (t > 0 && t < 1 && staticMode) detail.fade = frameOpacity(t);
        if (i === 0) background = focus;
        else if (t > 0) {
          const departure = smoothstep(t, .06, .47);
          background = 1 - .78 * departure * (1 - focus);
        }
      }
      const { panel, arrival, overflow } = sections[active];
      detail.panel = panel;
      detail.panelOpacity = smoothstep(travels[active], active === 0 ? .81 : .82, 1) *
        (1 - smoothstep(travels[active + 1] ?? 0, 0, .41));
      if (staticMode) detail.panelOpacity = detail[panel] ? detail.fade : 0;
      detail.tableOffset = clamp(y - arrival - tableDelay, 0, overflow);
      detail.tableProgress = overflow ? detail.tableOffset / overflow : Number(y >= arrival);
      detail.background = staticMode ? Number(travels[0] >= .5) : background;
      if (y > returnStart) {
        const returning = clamp((y - returnStart) / returnLength, 0, 1);
        const restore = clamp((y - restoreStart) / restoreLength, 0, 1);
        const closing = clamp((y - closingStart) / closingLength, 0, 1);
        detail.returnTravel = returning;
        detail.assembly = clamp((y - assemblyStart) / assemblyLength, 0, 1);
        detail.restoreView = restore;
        detail.closing = closing;
        detail.ctaOpacity = smoothstep(closing, staticMode ? .54 : .49, .99);
        if (staticMode) {
          detail.fade = frameOpacity(closing || restore || returning);
          const atAssembly = returning >= .5;
          detail.modulos = detail.background = Number(!atAssembly);
          detail.panelOpacity = atAssembly ? 0 : detail.fade;
          if (atAssembly) detail.panel = null;
        } else {
          const staying = 1 - smoothstep(returning, 0, .43);
          detail.modulos *= staying;
          detail.panelOpacity *= staying;
          detail.background *= 1 - smoothstep(returning, .02, .67);
          if (returning >= .45) detail.panel = null;
        }
      }
    }
    if (staticMode) detail.fade *= frameOpacity(spread);
    return {
      progress,
      introProgress,
      reveal: lerp(.13, 1, smoothstep(introProgress, 0, .235)),
      title: smoothstep(introProgress, .154, .27) * (1 - smoothstep(introProgress, .328, .402)),
      spread,
      detail,
    };
  }

  const numbered = ['abertura', 'orbita', 'perfil', 'curvas', 'sobrepor',
    'conexoes', 'acessorios', 'modulos', 'montagem', 'encerramento'];
  function stepOffset(step, view) {
    const key = String(step);
    if (key === '9' && view === 'detalhe') return stops.montado;
    if (key === '10' && view === 'original') return stops.vistaOriginal;
    if (/^(?:[1-9]|10)$/.test(key)) return stops[numbered[Number(key) - 1]];
  }

  return { length, read, stops, stepOffset };
}

export function createProfileFlight(pivot, home, target, view, right, up) {
  const closeEye = new THREE.Vector3(.396, .235, .742);
  const arrival = view.clone().addScaledVector(right, .14).addScaledVector(up, -.06).normalize();
  const basis = new THREE.Matrix4();
  const facing = new THREE.Quaternion().setFromRotationMatrix(basis.lookAt(arrival, new THREE.Vector3(), pivot.up));
  const localFacing = new THREE.Quaternion().setFromRotationMatrix(basis.lookAt(closeEye, new THREE.Vector3(), pivot.up));
  const displayAngle = facing.multiply(localFacing.invert())
    .multiply(new THREE.Quaternion().setFromAxisAngle(pivot.up, -.12));
  const lens = new THREE.PerspectiveCamera(43, 1, .015, 20);
  lens.position.copy(closeEye);
  lens.lookAt(0, 0, 0);
  lens.updateMatrixWorld(true);
  const points = new THREE.Box2();
  const point = new THREE.Vector2();
  const vertex = new THREE.Vector3();
  const originalAngle = new THREE.Quaternion().setFromAxisAngle(pivot.up, -.12);
  pivot.updateMatrixWorld(true);
  const local = pivot.matrixWorld.clone().invert();
  pivot.traverse((mesh) => {
    if (!mesh.isMesh) return;
    const matrix = new THREE.Matrix4().multiplyMatrices(local, mesh.matrixWorld);
    const count = mesh.geometry.getAttribute('position').count;
    for (let i = 0; i < count; i++) {
      mesh.getVertexPosition(i, vertex).applyMatrix4(matrix).applyQuaternion(originalAngle).project(lens);
      points.expandByPoint(point.set(vertex.x, vertex.y));
    }
  });
  const center = points.getCenter(new THREE.Vector2());
  const size = points.getSize(new THREE.Vector2());
  const closeDistance = closeEye.length();
  const halfAngle = Math.tan(THREE.MathUtils.degToRad(lens.fov) / 2);
  const ray = new THREE.CubicBezierCurve3(home, home.clone().addScaledVector(view, -6),
    new THREE.Vector3(), new THREE.Vector3());
  const eye = new THREE.Vector3();
  const aim = new THREE.Vector3();

  function move(camera, detail, frame) {
    if (!detail.approach) return;
    const t = smoothstep(detail.approach, 0, 1);
    const scale = pivot.scale.x;
    const distance = closeDistance * scale;
    ray.v3.copy(pivot.position).addScaledVector(arrival, distance);
    ray.v2.copy(ray.v3).addScaledVector(arrival, Math.min(5.3, distance * 2.2));
    ray.getPoint(t, eye);
    aim.lerpVectors(target, pivot.position, smoothstep(detail.approach, .01, .72));
    camera.position.copy(eye);
    camera.lookAt(aim);
    const zoom = Math.min(1.70 * frame.width * camera.aspect / size.x, 1.22 * (frame.height ?? 1) / size.y);
    const closeFov = THREE.MathUtils.radToDeg(2 * Math.atan(halfAngle / zoom));
    const settle = smoothstep(detail.approach, .34, 1);
    camera.fov = lerp(camera.fov, closeFov, settle);
    camera.near = lerp(camera.near, .09, t);
    camera.updateProjectionMatrix();
    camera.projectionMatrix.elements[8] += (center.x * zoom / camera.aspect + 1 - 2 * frame.x - frame.width) * settle;
    const shiftY = frame.height == null ? -.07 : 2 * frame.y + frame.height - 1;
    camera.projectionMatrix.elements[9] += (center.y * zoom + shiftY) * settle;
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
    // Gira apenas o perfil no próprio eixo. Sua trajetória e sua escala continuam vindo da órbita.
    const release = 1 - smoothstep(detail.curveTravel, .05, .58);
    pivot.quaternion.slerp(displayAngle, smoothstep(detail.approach, .51, .95) * release);
  }

  return { move, arrival };
}

export function createGroupFlight(parts, arrival, {
  rotations, studioEye = [4, -4, 4], minDistance = 2.2, spacing = 2.8,
  bow = .52, width = 1.54, height = 1.51, shiftY = .055, labels = true, fitBox = false, screenAligned = 0,
}) {
  const basis = new THREE.Matrix4();
  const origin = new THREE.Vector3();
  const worldUp = new THREE.Vector3(0, 1, 0);
  const viewInStudio = new THREE.Vector3(...studioEye);
  const studio = new THREE.Quaternion().setFromRotationMatrix(basis.lookAt(viewInStudio, origin, worldUp));
  const facing = new THREE.Quaternion().setFromRotationMatrix(basis.lookAt(arrival, origin, worldUp));
  const angles = rotations
    .map((rotation, index) => {
      const display = facing.clone();
      if (index >= screenAligned) display.multiply(studio.clone().invert());
      return display.multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(...rotation)));
    });
  const lens = new THREE.PerspectiveCamera(36, 1, .09, 215);
  const center = new THREE.Vector3();
  const eye = new THREE.Vector3();
  const midpoint = new THREE.Vector2();
  const size = new THREE.Vector2();
  const limits = new THREE.Box2();
  const point = new THREE.Vector2();
  const relative = new THREE.Vector3();
  const halfAngle = Math.tan(THREE.MathUtils.degToRad(lens.fov) / 2);
  const modelMatrix = new THREE.Matrix4();
  const projection = new THREE.Matrix4();
  const vertices = parts.map(({ pivot, bounds }) => {
    const points = [];
    if (fitBox) {
      for (const x of [bounds.min.x, bounds.max.x]) {
        for (const y of [bounds.min.y, bounds.max.y]) {
          for (const z of [bounds.min.z, bounds.max.z]) points.push(new THREE.Vector3(x, y, z));
        }
      }
      return points;
    }
    pivot.updateMatrixWorld(true);
    const inverse = pivot.matrixWorld.clone().invert();
    pivot.traverse((mesh) => {
      if (!mesh.isMesh) return;
      const matrix = new THREE.Matrix4().multiplyMatrices(inverse, mesh.matrixWorld);
      const count = mesh.geometry.getAttribute('position').count;
      for (let i = 0; i < count; i++) {
        points.push(mesh.getVertexPosition(i, new THREE.Vector3()).applyMatrix4(matrix));
      }
    });
    return points;
  });

  function projectBounds(index, camera, angle, output) {
    const { pivot } = parts[index];
    output.makeEmpty();
    modelMatrix.compose(pivot.position, angle, pivot.scale);
    projection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).multiply(modelMatrix);
    for (const vertex of vertices[index]) {
      relative.copy(vertex).applyMatrix4(projection);
      output.expandByPoint(point.set(relative.x, relative.y));
    }
  }

  const boxes = parts.map(() => new THREE.Box2());

  function move(camera, progress, departure, frame) {
    if (!progress) return null;
    const t = smoothstep(progress, 0, 1);
    center.set(0, 0, 0);
    for (const { pivot } of parts) center.add(pivot.position);
    center.divideScalar(parts.length);
    let radius = 0;
    for (const { pivot } of parts) radius = Math.max(radius, center.distanceTo(pivot.position));
    const distance = Math.max(minDistance, radius * spacing);
    eye.copy(center).addScaledVector(arrival, distance);
    lens.position.copy(eye);
    lens.quaternion.copy(camera.quaternion);
    lens.aspect = camera.aspect;
    lens.updateProjectionMatrix();
    lens.updateMatrixWorld(true);
    limits.makeEmpty();
    for (let i = 0; i < parts.length; i++) {
      projectBounds(i, lens, angles[i], boxes[i]);
      limits.union(boxes[i]);
    }
    limits.getSize(size);
    limits.getCenter(midpoint);
    const zoom = Math.min(width * frame.width / size.x, height * (frame.height ?? 1) / size.y);
    const endFov = THREE.MathUtils.radToDeg(2 * Math.atan(halfAngle / zoom));
    const shiftX = camera.projectionMatrix.elements[8];
    const previousShiftY = camera.projectionMatrix.elements[9];
    camera.position.lerp(eye, t).addScaledVector(arrival, bow * Math.sin(Math.PI * t) ** 2);
    camera.fov = lerp(camera.fov, endFov, t);
    camera.updateProjectionMatrix();
    camera.projectionMatrix.elements[8] += lerp(shiftX, midpoint.x * zoom + 1 - 2 * frame.x - frame.width, t);
    const frameShiftY = frame.height == null ? shiftY : 2 * frame.y + frame.height - 1;
    camera.projectionMatrix.elements[9] += lerp(previousShiftY, midpoint.y * zoom + frameShiftY, t);
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
    camera.updateMatrixWorld(true);

    const face = smoothstep(progress, .33, .93) * (1 - smoothstep(departure, .05, .58));
    for (let i = 0; i < parts.length; i++) parts[i].pivot.quaternion.slerp(angles[i], face);
    if (!labels || departure >= .5 || progress < .8) return null;
    return parts.map(({ pivot }, i) => {
      projectBounds(i, camera, pivot.quaternion, boxes[i]);
      const { min, max } = boxes[i];
      return { x: (min.x + max.x + 2) / 4, y: (1 - min.y) / 2 + .016 };
    });
  }

  return { move };
}
