import { THREE, OBB, gsap } from './vendor/newfit40-deps.js';
import { flatCurveKey, verticalCurveKey, overheadProfileKey, connectionKeys, accessoryKeys,
  moduleKeys } from './newfit40-detalhes.js';

const { CubicBezierCurve3, Euler, Matrix3, Matrix4, Quaternion, Vector3, MathUtils } = THREE;
const { clamp, smoothstep, lerp } = MathUtils;
const noTurn = new Quaternion();
const accelerate = gsap.parseEase('power2.in');
const release = gsap.parseEase('power3.out');

export const orbitCameraDistance = 20.5;
const productRadius = 6.85;
const scaleReferenceDistance = 17.6;
export const orbitHalfHeight = 5.25;

// Cada posição é medida no plano focal. A profundidade é medida em direção à câmera.
const productLayout = [
  ['Perfil aereo 02',     -4.07,  1.65,  1.60, 2.30, -.33,  .44,  .42],
  [overheadProfileKey,      -.91, -1.92,  1.50, 2.41,  .27,  .37, -.31],
  ['Aereo/Perfis/S_Barra120_OP',      4.55,  3.35, -1.22, 1.24,  .52, -.45,  .38],
  ['Embutido/Perfis/E_Corte_BarraFrente', .02, 3.55, -2.8, 1.68, .58, -.16, -.88],
  ['Aereo/Perfis/S_Barra90',         5.27, -1.20, 1.40, 1.58, -.44, -.72, .36],
  [connectionKeys[0],                     2.27,  1.48, -.88, 1.05, .48, .7, -.54],
  [connectionKeys[1],                     4.57,  1.54, -1.57, 1.16, .6, -.53, -.38],
  [connectionKeys[2],                     3.48,   .12, -.91, 1.10, -.31, .69, .53],
  [connectionKeys[3],                     2.35, -1.23, -.25, 1.10, -.51, .36, .29],
  [connectionKeys[4],                     4.47, -1.36, -1.94, 1.18, .37, -.42, -.52],
  [flatCurveKey,                          -3.45, 3.28, -2.74, .86, -.51, -.62, .75],
  [accessoryKeys[0],                     -3.72,  -.55, -3.75, 1.70,  .29, -.18,  .32],
  [accessoryKeys[1],                     -1.32,  -.99, -4.28, 1.58, -.39,  .35, -.29],
  [accessoryKeys[2],                      1.07,  -.61, -3.65, 1.64,  .42,  .32,  .20],
  ['Embutido/Perfis/E_Corte_BarraDir',             1.21, -.98, -2.56, 1.22, -.53, .53, -.43],
  [verticalCurveKey,                      -3.15, 2.04, -3.23, .84, .30, -.41, -.28],
];

// Os módulos ocupam o mesmo campo na explosão e no close, com espaço para suas silhuetas.
const moduleLayout = [
  [-5.52,  3.10, -1.40, 1.61, -.32,  .50,  .30],
  [-2.70,  3.72,   .10, 1.72,  .28, -.63, -.36],
  [  .29,  3.34,   .60, 1.83, -.36,  .54,  .28],
  [ 3.03,  3.54,   .48, 1.29,  .52, -.36, -.41],
  [ 5.19,  3.06, -1.40, 1.39, -.42,  .30, -.51],
  [-4.81,  1.46,   .34, 1.37, -.07, -.37,  .30],
  [-1.03,  1.27, -1.29, 1.43,  .28, -.46, -.42],
  [ 3.85,  1.04,   .98, 1.34, -.76, -.27,  .38],
  [-3.07,  -.57,   .69,  .88, -.70, -.41,  .39],
  [ -.60,  -.72,   .41,  .82, -.68, -.25, -.22],
  [ 1.69,  -.88,  1.32,  .92,  .52,  .52, -.33],
  [ 4.76,  -.93,   .80,  .88, -.28, -.34,  .38],
  [-4.66, -2.91, -1.22, 1.47,  .37, -.35,  .32],
  [-1.90, -3.35,   .73, 1.49,  .44,  .22, -.31],
  [ 1.48, -3.46,  1.00, 1.59, -.37, -.45,  .26],
  [ 4.73, -3.14,  -.83, 1.48,  .36,  .50, -.43],
];
productLayout.push(...moduleLayout.map((slot, index) => [moduleKeys[index], ...slot]));
const moduleKeySet = new Set(moduleKeys);

// A composição instalada pode fornecer o exemplar que se desprende do trilho.
const installedModels = {
  'Perfil aereo 02': 'S_Barra120',
};

const connectionAliases = {
  S_Conexao90_OP: 'S_Conexao90', S_Conexao120_OP: 'S_Conexao120',
  S_Dir_ConexaoT: 'S_Cima_ConexaoT', S_Esq_ConexaoT: 'S_Cima_ConexaoT',
};

// Coordenadas no enquadramento e raio da órbita externa. A câmera está no limite em z.
const roomLayout = [
  ['Laje da maquete',             -.44, -4.90, 20.5, 1,  .33,  .18, -.14],
  ['Parede lateral esquerda',    -7.13,  1.95, 20.4, 1, -.16, -.41, -.27],
  ['Parede com vaos e nicho',      7.06,  1.91, 20.2, 1,  .12,  .50,  .24],
  ['NF40 Banco',                  -4.72, -4.30, 18.4, 1,  .13, -.41, -.22],
  ['NF40 Almofada',                7.75, -3.55, 18.8, 1, -.43,  .62,  .34],
  ['Mesa de centro redonda',       5.50, -4.74, 20.3, 1, -.21,  .35, -.31],
  ['Poltrona esquerda',           -7.16, -3.27, 19.7, 1,  .26, -.47, -.25],
  ['Poltrona direita',             5.95, -3.11, 17.0, 1,  .33,  .48, -.27],
  ['Planta de piso',               7.60,  3.31, 18.2, 1,  .25,  .22,  .26],
  ['Tapete',                       2.76, -4.68, 19.1, 1, -.22, -.56,  .31],
  ['Esquadria Janela direita',     4.61,  3.81, 16.4, 1,  .23, -.54,  .24],
  ['Esquadria Janela esquerda',   -4.50,  3.47, 17.2, 1,  .13,  .46, -.30],
  ['NF40 Quadro grande',          -7.17,  -.77, 15.1, 1, -.43,  .56, -.37],
  ['NF40 Quadro pequeno 01',      -6.88,  3.98, 18.1, 1,  .51, -.49,  .16],
  ['NF40 Quadro pequeno 02',       7.12,  -.42, 16.8, 1, -.26,  .48, -.28],
  ['NF40 Quadro nicho',            1.02,  4.58, 16.6, 1,  .22, -.64,  .38],
  ['Nicho e decoracao',           -2.59,  4.13, 17.8, 1,  .16,  .69, -.24],
];

const roomLaunch = {
  'Laje da maquete': [0, -1.72, 0],
  'Parede lateral esquerda': [-2.00, .3, -1.23],
  'Parede com vaos e nicho': [1.5, .64, -2.01],
  'NF40 Banco': [-2.3, -.89, -2.85],
  'NF40 Almofada': [-.66, 1.11, 2.50],
  'NF40 Quadro grande': [-2.6, 1.27, -1.25],
  'NF40 Quadro pequeno 01': [-.47, 2.22, 1.20],
  'NF40 Quadro pequeno 02': [2.91, .23, 4.62],
  'NF40 Quadro nicho': [2.08, 1.50, 1.01],
  'Mesa de centro redonda': [1.47, 3.06, 2.42],
  'Poltrona esquerda': [-1.15, 1.38, 4.63],
  'Poltrona direita': [1.42, .91, 4.37],
  'Planta de piso': [-2.93, 3.88, -1.62],
  'Tapete': [.72, -.86, 5.32],
  'Esquadria Janela direita': [1.44, 2.92, -.32],
  'Esquadria Janela esquerda': [-1.82, 2.25, 3.78],
  'Nicho e decoracao': [-.87, .73, -3.74],
};

const closePasses = {
  'Poltrona esquerda': { start: 1, depth: 11.25 },
  'NF40 Almofada': { start: 14, depth: 12.3 },
  'Planta de piso': { start: 27, depth: 11.85 },
  'NF40 Quadro pequeno 01': { start: 40, depth: 12.5 },
};

function farSide(x, y, radius) {
  const distanceSquared = orbitCameraDistance ** 2;
  const raySquared = distanceSquared + x * x + y * y;
  const alongRay = (distanceSquared + Math.sqrt(Math.max(0,
    distanceSquared ** 2 - raySquared * (distanceSquared - radius ** 2)))) / raySquared;
  return orbitCameraDistance * (1 - alongRay);
}

function randomFrom(key) {
  let state = 2166136261;
  for (const ch of key) state = Math.imul(state ^ ch.charCodeAt(0), 16777619);
  return () => {
    state = (state + 0x6D2B79F5) | 0;
    let n = Math.imul(state ^ (state >>> 15), state | 1);
    n ^= n + Math.imul(n ^ (n >>> 7), n | 61);
    return ((n ^ (n >>> 14)) >>> 0) / 4294967296;
  };
}

function lookup(parts, key) {
  if (key.includes('/')) return parts.find((part) => part.key === key);
  const normalize = (name) => name.normalize('NFD').replace(/\p{M}/gu, '')
    .replace(/[|_]+/g, ' ').replace(/\s+/g, ' ').trim();
  return parts.find((part) => normalize(part.key).startsWith(key));
}

function catalogueName(key) {
  const name = key.split('/').at(-1);
  return name.endsWith('_caboDeAco') ? 'Cabo de aço' : connectionAliases[name] ?? name;
}

function supplementalLayout(parts) {
  const byModel = new Map();
  const displayedModules = new Set(moduleKeys.map(catalogueName));
  for (const part of parts) {
    if (part.layer !== 'catalog') continue;
    const model = catalogueName(part.key);
    if (part.key.includes('/Modulos/') && !displayedModules.has(model)) continue;
    if (!byModel.has(model)) byModel.set(model, part.key);
  }
  const sectorOf = (x, y) => {
    const angle = Math.atan2(y / 4.24, x / 6.59) + Math.PI;
    return Math.min(7, Math.floor(angle * 4 / Math.PI));
  };
  const sectors = Array(8).fill(0);
  const placed = productLayout.map(([, x, y, , size]) => {
    sectors[sectorOf(x, y)]++;
    return { x, y, radius: size * .42 };
  });
  const inUse = productLayout.map(([key]) => installedModels[key] ?? catalogueName(key));
  const occupied = new Set(inUse);
  if (occupied.size !== productLayout.length || inUse.some((model) => !byModel.has(model))) {
    throw new Error('A órbita deve mostrar um exemplar de cada peça do catálogo.');
  }

  const generated = [];
  for (const [model, key] of byModel) {
    if (occupied.has(model)) continue;
    const random = randomFrom(key);
    const profile = key.includes('/Perfis/');
    const size = profile ? .63 + random() * .34 : .49 + random() * .48;
    const radius = size * .48;
    let best;
    for (let i = 0; i < 450; i++) {
      const angle = random() * Math.PI * 2;
      const shell = Math.sqrt(.14 + random() * .815);
      const x = Math.cos(angle) * 6.62 * shell;
      const y = Math.sin(angle) * 4.34 * shell;
      const sector = sectorOf(x, y);
      const clearance = Math.min(...placed.map((item) => Math.hypot(x - item.x, y - item.y) - item.radius - radius));
      const silhouette = -.21 * Math.abs(shell - .84);
      const score = Math.min(clearance, .42) * 1.47 - sectors[sector] * .10 + silhouette + .075 * random();
      if (!best || score > best.score) best = { x, y, radius, shell, score, sector };
    }
    placed.push(best);
    sectors[best.sector]++;
    occupied.add(model);
    const rear = generated.length % 3 !== 0;
    const depth = Math.sqrt(1 - best.shell * best.shell) * (rear ? -5.7 : 3.55) + (random() - .5) * .9;
    generated.push([key, best.x, best.y, depth, size, (random() - .5) * 2.1,
      (random() - .5) * 1.9, (random() - .5) * 1.85, true]);
  }
  return { generated, count: occupied.size };
}

function progressFor(part, spread) {
  if (part.layer === 'catalog') {
    return release(clamp((spread - part.delay) / (1 - part.delay), 0, 1));
  }
  const t = clamp((spread - part.delay) / (1 - part.delay), 0, 1);
  return t < .23 ? .29 * accelerate(t / .23) : .29 + .71 * release((t - .23) / .77);
}

function scaleFor(part, t) {
  if (part.layer === 'catalog') return part.size * smoothstep(t, .04, .63);
  return lerp(1, part.size, t);
}

function flightPose(part, spread, result) {
  const t = progressFor(part, spread);
  part.path.getPoint(t, result.position);
  const spin = t + Math.sin(t * Math.PI) * part.followThrough;
  result.angle.slerpQuaternions(noTurn, part.turn, clamp(spin, 0, 1));
  const scale = scaleFor(part, t);
  result.scale.setScalar(scale);
  return result;
}

function projectedSize(bounds, angle, right, up) {
  let w = 0, h = 0;
  const corner = new Vector3();
  for (const x of [bounds.min.x, bounds.max.x]) {
    for (const y of [bounds.min.y, bounds.max.y]) {
      for (const z of [bounds.min.z, bounds.max.z]) {
        corner.set(x, y, z).applyQuaternion(angle);
        w = Math.max(w, Math.abs(corner.dot(right)));
        h = Math.max(h, Math.abs(corner.dot(up)));
      }
    }
  }
  return Math.max(w, h) * 2;
}

function flightBounds(part, pose, matrix, padding) {
  if (pose.scale.lengthSq() < .0001) return null;
  const rotation = new Matrix3().setFromMatrix4(matrix.makeRotationFromQuaternion(pose.angle));
  const half = part.half.clone().multiply(pose.scale).addScalar(padding);
  const tight = new OBB(pose.position.clone(), half, rotation);
  const box = part.bounds.clone().applyMatrix4(matrix.compose(pose.position, pose.angle, pose.scale))
    .expandByScalar(padding * 2);
  return { box, tight };
}

function overlaps(a, b) {
  const x = Math.min(a.max.x, b.max.x) - Math.max(a.min.x, b.min.x);
  const y = Math.min(a.max.y, b.max.y) - Math.max(a.min.y, b.min.y);
  const z = Math.min(a.max.z, b.max.z) - Math.max(a.min.z, b.min.z);
  return x > 0 && y > 0 && z > 0 ? Math.min(x, y, z) : 0;
}

export function createOrbitalMotion(parts, axes) {
  const { right, up, front, target } = axes;
  const screen = new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(right, up, front));
  const inverseScreen = screen.clone().invert();
  const selected = new Set();
  const point = (x, y, z) => target.clone().addScaledVector(right, x)
    .addScaledVector(up, y).addScaledVector(front, z);
  const shape = (x, y, z) => new Vector3().addScaledVector(right, x).addScaledVector(up, y).addScaledVector(front, z);
  const { generated, count } = supplementalLayout(parts);
  const moving = [...productLayout, ...roomLayout, ...generated].map(([key, x, y, depth, size, pitch, yaw, roll, secondary]) => {
    const part = lookup(parts, key);
    if (!part) throw new Error(`Peça da órbita ausente: ${key}`);
    selected.add(part);
    part.slot = { x, y, depth, size };
    part.fixedPresentationScale = key.includes('/Modulos/Difusor-') ? 1.62 : null;
    part.secondary = Boolean(secondary);
    if (part.layer !== 'room') {
      part.pivot.traverse((item) => {
        if (item.isMesh && !item.material.transparent) {
          item.receiveShadow = true;
          if (part.layer === 'catalog') item.castShadow = !secondary && depth >= -.25;
        }
      });
    }
    part.turn = screen.clone().multiply(new Quaternion().setFromEuler(new Euler(pitch, yaw, roll, 'YXZ')))
      .multiply(inverseScreen);
    const random = randomFrom(key);
    part.delay = part.layer === 'catalog'
      ? (secondary ? .39 + random() * .16 : .247 + random() * .13)
      : .02 + random() * .13;
    if (key === 'Poltrona esquerda') part.delay = .014;
    if (key === 'Planta de piso') part.delay = .128;
    if (key === 'Tapete') part.delay = .190;
    if (key === 'Mesa de centro redonda') part.delay = .017;
    if (key === 'Esquadria Janela esquerda') part.delay = .012;
    if (key === 'NF40 Quadro pequeno 02') part.delay = .133;
    part.initialDelay = part.delay;
    part.followThrough = (random() - .5) * .28;
    part.phase = random() * Math.PI * 2;
    part.rate = .115 + random() * .14;
    part.drift = .046 + random() * .071;
    part.half = part.bounds.getSize(new Vector3()).multiplyScalar(.5);
    part.launch = roomLaunch[key] ?? null;
    part.closePass = closePasses[key] ?? null;
    part.structure = key.startsWith('Parede') || key.startsWith('Laje');
    part.spinAxis = shape(random() - .5, random() - .5, random() - .5).normalize();
    return part;
  });

  const fixedCables = parts.filter((part) => part.layer === 'installed' && part.key.startsWith('Suspens'));
  const cableMaterials = new Map();
  for (const cable of fixedCables) {
    selected.add(cable);
    cable.pivot.traverse((mesh) => {
      if (!mesh.isMesh) return;
      const clone = (original) => {
        if (!cableMaterials.has(original)) {
          const material = original.clone();
          material.transparent = true;
          cableMaterials.set(original, material);
        }
        return cableMaterials.get(original);
      };
      mesh.material = Array.isArray(mesh.material) ? mesh.material.map(clone) : clone(mesh.material);
    });
  }

  const roomCount = parts.filter((part) => part.layer === 'room').length;
  if (moving.filter((part) => part.layer === 'room').length !== roomCount) {
    throw new Error('Todos os elementos da maquete devem participar da órbita externa.');
  }
  const retiring = parts.filter((part) => !selected.has(part) && part.layer === 'installed').map((part) => {
    const random = randomFrom(part.key);
    const offset = part.home.clone().sub(target);
    const direction = shape(offset.dot(right) * .42, .38 + random() * .62, -.34 - random() * .47);
    part.exit = part.home.clone().add(direction);
    part.exitTurn = new Quaternion().setFromAxisAngle(
      shape(.36 + random(), .4, .65).normalize(), (random() - .5) * .92,
    );
    part.delay = random() * .08;
    return part;
  });
  const hidden = parts.filter((part) => !selected.has(part) && part.layer === 'catalog');
  for (const part of hidden) part.pivot.visible = false;

  const pose = { position: new Vector3(), angle: new Quaternion(), scale: new Vector3() };
  const matrix = new Matrix4();
  const flightSamples = [
    ...Array.from({ length: 83 }, (_, i) => ({ spread: .18 + i * .01, time: 0 })),
    ...Array.from({ length: 39 }, (_, i) => ({ spread: 1, time: i * 1.5 })),
  ];
  const orbit = new Quaternion();
  const tilt = new Quaternion();
  const float = new Quaternion();
  const relative = new Vector3();
  const driftOffset = new Vector3();
  const outerTurn = new Quaternion();
  const radialPoint = new Vector3();
  const frontPasses = [];
  let routeClearance = 0;

  function setOrbit(time, ambient) {
    orbit.setFromAxisAngle(up, Math.sin(time * .135) * .074 * ambient);
    tilt.setFromAxisAngle(front, Math.sin(time * .17) * .057 * ambient);
    orbit.multiply(tilt);
  }

  function driftPose(part, time, ambient) {
    const phase = time * part.rate + part.phase;
    relative.copy(pose.position).sub(target).applyQuaternion(orbit).add(target);
    driftOffset.copy(right).multiplyScalar(Math.sin(phase) - Math.sin(part.phase))
      .addScaledVector(up, .76 * (Math.cos(phase * .78) - Math.cos(part.phase * .78)))
      .addScaledVector(front, .8 * (Math.sin(phase * .66) - Math.sin(part.phase * .66)));
    pose.position.copy(relative).addScaledVector(driftOffset, part.drift * ambient);
    float.setFromAxisAngle(part.spinAxis, (Math.sin(phase) - Math.sin(part.phase)) * .145 * ambient);
    pose.angle.premultiply(orbit).multiply(float);
    if (part.layer !== 'room') return 0;

    const rotation = .072 * Math.sin(time * .084) * ambient;
    outerTurn.setFromAxisAngle(front, rotation);
    radialPoint.copy(pose.position).sub(target).applyQuaternion(outerTurn);
    pose.angle.premultiply(outerTurn);
    let close = 0;
    if (part.closePass) {
      const cycle = ((time - part.closePass.start) % 54 + 54) % 54;
      const envelope = smoothstep(cycle, 0, 4.3) * (1 - smoothstep(cycle, 5.7, 10.8));
      const originalDepth = radialPoint.dot(front);
      const depth = lerp(originalDepth, part.closePass.depth, envelope * ambient);
      radialPoint.addScaledVector(front, -originalDepth)
        .multiplyScalar((orbitCameraDistance - depth) / (orbitCameraDistance - originalDepth))
        .addScaledVector(front, depth);
      close = smoothstep(depth, 5.85, 11.5);
    }
    pose.position.copy(target).add(radialPoint);
    return close;
  }

  function arrange(aspect, vertical, still = false) {
    const width = vertical ? clamp(aspect / 1.16, .35, 1.10) : clamp(aspect / 1.58, .68, 1.26);
    // No modo estático só há colisões a conferir na pose final.
    const samples = still ? [{ spread: 1, time: 0 }] : flightSamples;
    const placed = samples.map(() => []);
    routeClearance = 0;
    for (const part of moving) {
      const { x, y, depth, size } = part.slot;
      const room = part.layer === 'room';
      const portraitModule = vertical && moduleKeySet.has(part.key);
      const xFit = x * width * (room ? 1 : .85) * (portraitModule ? 1.24 : 1);
      const yFit = y * (room ? 1 : .92) * (portraitModule ? .76 : 1);
      const stored = projectedSize(part.bounds, part.turn, right, up);
      const radial = shape(xFit, yFit, 0).normalize();
      const tangent = shape(-yFit, xFit, 0).normalize();
      const side = part.phase > Math.PI ? 1 : -1;
      const delay = part.initialDelay;
      let best;
      // Reserve clearance at each sampled pose. Try other depths and launch directions
      // when the original route moves too close to a part already given a trajectory.
      const lanes = [[0, 1, 0, 0], [.65, .75, 1.7, -.033], [-.65, 1.15, -1.42, .03],
        [1.18, -.82, .22, -.060], [-1.18, -.85, .52, .077], [1.9, .43, 2.7, .045],
        [-1.9, .48, -2.41, -.053], [2.65, -.43, -1.55, .024], [-2.65, -.45, 3.75, -.065],
        [3.35, 1.3, 4.1, .06], [-3.4, -1.02, -4.0, .04], [.97, 1.67, 2.4, .12],
        [-.97, -1.78, 2.15, .14]];
      if (room) {
        lanes.push(
          [0, 1.44, 2.6, -.09, -1.9, 2.8], [-1.1, -1.25, -3.1, .12, -3.2, 1.4],
          [1.3, 1.45, 3.2, .07, 1.6, 2.45], [0, 1.5, 0, .11, 3.7, 1.2],
          [.65, -1.4, 5.1, -.07, -2.7, 2.2], [-.8, 1.25, 2.3, -.06, -4.1, -.64],
          [1.35, -.88, -2.5, .16, 2.6, 3.9], [-1.05, .82, -5.5, -.06, -1.9, 1.3],
          [1.56, 1.12, 2.7, -.10, .55, 5.2], [-1.7, -.93, -2.3, .18, -3.6, -.95],
          [.63, -1.24, 4.1, .08, 3.4, -.65], [-2.1, 1.2, 1.8, .14, -.72, 4.6],
        );
      }
      for (const [lane, curve, lift, delayOffset, across = 0, rise = 0] of lanes) {
        const innerLimit = Math.sqrt(Math.max(5, productRadius ** 2 - xFit ** 2 - yFit ** 2));
        const z = room
          ? farSide(xFit, yFit, clamp(depth + lane * .95, 13.7, orbitCameraDistance))
          : clamp(depth + lane, -innerLimit, Math.min(innerLimit, 4.65));
        const perspective = 1 - z / orbitCameraDistance;
        const end = point(xFit * perspective, yFit * perspective, z);
        const start = part.layer === 'catalog'
          ? point(xFit * (part.secondary ? .69 : .54), yFit * (part.secondary ? .67 : .54), z * .73 - .5)
          : part.home.clone();
        const controlA = start.clone().addScaledVector(radial, .65 + Math.abs(lane) * .15)
          .addScaledVector(front, (room ? -.8 : .38) + lift)
          .addScaledVector(up, lift * .17);
        if (part.launch) controlA.add(shape(...part.launch));
        controlA.addScaledVector(right, across).addScaledVector(up, rise);
        if (part.structure) controlA.lerp(end, .16);
        const controlB = end.clone().addScaledVector(radial, -.33)
          .addScaledVector(tangent, (room ? .70 : 1.36) * side * curve)
          .addScaledVector(front, .22 + lane * .36);
        part.path = new CubicBezierCurve3(start, controlA, controlB, end);
        // A escala de apresentação é fixa, mesmo se outra profundidade evitar uma colisão.
        // Os três difusores compartilham a escala para manter a proporção entre os comprimentos.
        part.size = part.fixedPresentationScale ?? (room ? 1 : size * (1 - depth / scaleReferenceDistance) / Math.max(stored, .001));
        part.delay = clamp(delay + delayOffset, .006, .55);
        let penetration = 0;
        let score = Math.abs(lane) * .009 + Math.abs(curve - 1) * .005 + Math.abs(delayOffset) * .13 + (Math.abs(rise) + Math.abs(across)) * .008;
        const boxes = samples.map(({ spread, time }, index) => {
          const ambient = smoothstep(spread, .77, 1);
          flightPose(part, spread, pose);
          if (time) {
            setOrbit(time, ambient);
            driftPose(part, time, ambient);
          }
          const result = flightBounds(part, pose, matrix, spread > .81 ? .073 : .020);
          if (!result) return null;
          for (const previous of placed[index]) {
            const overlap = overlaps(result.box, previous.box);
            if (!overlap || !result.tight.intersectsOBB(previous.tight)) continue;
            penetration = Math.max(penetration, overlap);
            score += Math.min(.25, overlap) * (spread > .80 ? 3 : 1);
          }
          return result;
        });
        if (!best || score < best.score) best = { score, penetration, boxes,
          delay: part.delay, size: part.size, path: part.path };
        if (!penetration) break;
      }
      part.path = best.path;
      part.size = best.size;
      part.delay = best.delay;
      best.boxes.forEach((bounds, index) => { if (bounds) placed[index].push(bounds); });
      routeClearance = Math.max(routeClearance, best.penetration);
    }
  }

  function render(spread, time) {
    const ambient = smoothstep(spread, .77, 1);
    setOrbit(time, ambient);
    let catalogVisible = 0;
    frontPasses.length = 0;
    for (const part of moving) {
      flightPose(part, spread, pose);
      const catalog = part.layer === 'catalog';
      part.pivot.visible = !catalog || pose.scale.lengthSq() > .00004;
      if (!part.pivot.visible) continue;
      if (catalog) catalogVisible++;
      const blur = time && ambient ? driftPose(part, time, ambient) : 0;
      if (blur > .28) frontPasses.push({ part, blur });
      part.pivot.position.copy(pose.position);
      part.pivot.quaternion.copy(pose.angle);
      part.pivot.scale.copy(pose.scale);
    }

    // Os tirantes da montagem se apagam no lugar antes de surgir o cabo de catálogo.
    const installedCableOpacity = 1 - smoothstep(spread, .018, .211);
    for (const cable of fixedCables) cable.pivot.visible = installedCableOpacity > .003;
    for (const material of cableMaterials.values()) {
      material.opacity = installedCableOpacity;
      material.depthWrite = installedCableOpacity >= .999;
    }
    for (const part of retiring) {
      const t = smoothstep(spread, part.delay, .48);
      const size = 1 - smoothstep(t, .06, 1);
      part.pivot.visible = size > .003;
      if (!part.pivot.visible) continue;
      part.pivot.position.copy(part.home).lerp(part.exit, t);
      part.pivot.quaternion.slerpQuaternions(noTurn, part.exitTurn, t);
      part.pivot.scale.setScalar(size);
    }
    return { catalogVisible, frontPasses };
  }

  return { arrange, render, shown: moving.length, modelCount: count, roomCount, clearance: () => routeClearance };
}
