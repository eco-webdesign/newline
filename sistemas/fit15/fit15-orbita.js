import { THREE, OBB, gsap } from './vendor/fit15-deps.js';
import { profileKey, overheadKeys, connectionKeys, accessoryKeys, moduleKeys } from './fit15-pecas.js';

const { CubicBezierCurve3, Euler, Matrix3, Matrix4, Quaternion, Vector3, MathUtils } = THREE;
const { clamp, smoothstep, lerp } = MathUtils;
const noTurn = new Quaternion();
const accelerate = gsap.parseEase('power2.in');
const release = gsap.parseEase('power3.out');

export const orbitCameraDistance = 20.5;
const productRadius = 6.85;
const scaleReferenceDistance = 17.6;
export const orbitHalfHeight = 5.25;

// Dois campos de profundidade. As peças sem diferença de forma ficam disponíveis no GLB.
function slots(keys, placements) {
  return keys.map((key, i) => [key, ...placements[i]]);
}

const productLayout = [
  [profileKey, .12, 2.87, -1.75, 1.9, .60, -.16, -.88],
  ['F15 perfil-04', -4.1, 1.55, .75, 2.50, -.37, .42, .36],
  ...slots(overheadKeys, [
    [-1.85, -2.05, .4, 1.80, .27, .37, -.43],
    [.22, -2.95, .26, 1.85, -.5, .42, .38],
  ]),
  ...slots(connectionKeys, [
    [2.62, 1.8, -1.2, .95, .48, .7, -.43],
    [4.48, 2.45, -.28, 1.05, .61, -.53, -.35],
    [3.62, .35, -.9, 1.0, -.41, .69, .51],
    [1.55, .48, .45, .88, -.52, .38, .29],
    [5.3, .7, -1.5, .94, .37, -.42, -.53],
    [2.72, -1.35, -1.1, .82, -.40, .32, .48],
    [4.92, -1.81, -1.86, .70, .68, .50, -.47],
  ]),
  ...slots(accessoryKeys, [
    [-4.68, .28, -4.3, 1.69, .43, -.18, .31],
    [-2.87, -.50, -3.9, 1.14, -.40, .35, -.27],
    [-1.12, -.80, -3.6, 1.47, .60, -.18, -.54],
    [-3.8, -1.95, -3.43, 1.43, -.25, -.38, -.46],
    [.62, -.87, -3.53, 1.51, .42, .32, .20],
  ]),
  ...slots(moduleKeys, [
    [-5.60, 3.27, -1.2, .81, -.32, .50, .30],
    [-2.53, 3.84, .05, 1.02, .28, -.63, -.36],
    [2.06, 3.9, .53, 1.82, -.36, .54, .28],
    [4.70, 3.52, .34, 1.0, .52, -.36, -.41],
    [-5.65, 1.95, -1.5, .98, .24, .30, -.51],
    [-1.45, 1.83, .61, 1.04, -.07, -.37, .30],
    [-2.02, 1.02, -1.15, 1.19, .28, -.46, -.42],
    [4.13, 1.20, 1.20, 1.39, -.76, -.27, .38],
    [.20, .49, .31, 1.14, -.70, -.41, .39],
    [1.48, -.37, 1.0, 1.05, -.68, -.25, -.22],
    [-1.25, -.33, .97, .57, .52, .52, -.33],
    [2.17, -1.52, .65, .59, -.28, -.34, .38],
    [-3.04, -1.12, .29, .72, .31, .52, -.13],
    [-4.69, -2.93, -1.22, 1.50, .37, -.35, .32],
    [-1.56, -3.66, .72, 1.54, .44, .22, -.31],
    [1.94, -3.53, .94, 1.52, -.37, -.45, .26],
    [5.37, -2.90, -.81, .94, .36, .50, -.43],
    [4.20, -3.40, .31, 1.48, -.43, .21, .30],
  ]),
  ['Aereo/Perfis/S_Barra90', 5.72, -.15, 1.7, 1.54, -.45, -.72, .34],
  ['Aereo/Perfis/S_Barra120', -5.02, -1.07, -2.85, 1.27, .64, .38, -.43],
  ['Aereo/Perfis/S_Cima_Barra1T', 5.17, 3.49, -2.7, .99, .62, -.21, .56, true],
  ['Aereo/Perfis/S_Barra2Cruz', -5.03, 2.88, -3.9, .99, .36, .51, -.81, true],
  ['Aereo/Perfis/S_Barra1T120', -1.37, 3.43, -4.25, .93, -.34, .58, .31, true],
];
const moduleKeySet = new Set(moduleKeys);
const pairedProfiles = new Set(overheadKeys);
const horizontalDetail = new Set([...connectionKeys, ...accessoryKeys]);

const roomLayout = slots([
  'Piso', 'Parede fundo', 'Parede direita', 'Apoio de pes', 'Chaise', 'Ficus', 'Mesa baixa', 'Mesa mineral',
  'Mesinha de canto', 'Carro', 'Veleiro', 'Poltrona', 'Prateleira', 'Sofa', 'Quadro', 'Livros da mesinha',
  'Livros da mesa', 'Tapete', 'Almofada decorativa', 'Almofada chaise 1', 'Almofada chaise 2',
  'Almofada chaise 3', 'Almofada sofa 1', 'Almofada sofa 2', 'Almofada sofa 3', 'Almofada sofa 4',
].map((key) => `F15 ${key}`), [
  [-.38, -5.35, 20.5, 1, .43, .18, -.14], [-7.34, 2.40, 20, 1, -.16, -.41, -.27],
  [7.96, 2.45, 20.1, 1, .12, .50, .24], [5.95, -4.6, 17.3, 1, -.15, .31, .46],
  [-7.25, -2.83, 19.4, 1, .25, -.34, -.24], [6.85, 3.57, 17.5, 1, -.25, .43, .31],
  [-4.43, -4.1, 18.6, 1, .27, -.52, .34], [3.63, -4.9, 19.9, 1, -.48, -.42, -.38],
  [-5.32, .76, 16.7, 1, .30, -.21, -.31], [5.75, 4.29, 16.2, 1, -.32, -.27, .47],
  [7.15, -.72, 16.9, 1, -.24, .37, -.27], [6.74, -2.67, 18.5, 1, .19, -.31, .40],
  [4.06, 4.48, 19.3, 1, .32, .30, .11], [-7.05, 4.29, 19.1, 1, -.31, -.41, .20],
  [-7.23, -1.14, 16.8, 1, -.47, .59, .34], [-6.98, 3.25, 15.9, 1, .32, -.19, .44],
  [-3.82, -4.82, 16.3, 1, -.59, .32, .65], [2.06, -5.25, 19.6, 1, .18, -.54, .26],
  [7.7, -4.14, 18.9, 1, .45, .58, .42], [-6.68, 4.80, 18.1, 1, .37, -.23, .50],
  [-1.65, -4.16, 17.9, 1, -.45, -.53, .56], [-7.81, -4.30, 18.9, 1, .30, .25, -.34],
  [-2.50, 4.86, 17.5, 1, .46, .38, -.25], [1.82, 4.92, 18.4, 1, .21, -.37, -.55],
  [6.2, -3.63, 16.9, 1, -.18, -.38, -.62], [7.51, -.15, 18.1, 1, .14, .43, .52],
]);
const roomLaunch = {
  'F15 Piso': [0, -1.7, 0], 'F15 Parede fundo': [-1.9, .6, -2.4], 'F15 Parede direita': [1.65, .62, -2.2],
  'F15 Chaise': [-1.6, 1.20, 2.4], 'F15 Sofa': [-2.22, .93, 1.78],
  'F15 Poltrona': [1.45, 1.24, 3.74], 'F15 Quadro': [-2.62, 2.15, .22],
  'F15 Tapete': [.55, -.84, 4.80], 'F15 Ficus': [2.7, 2.35, 2.16],
  'F15 Almofada chaise 3': [-.61, 2.58, 2.82], 'F15 Almofada decorativa': [1.72, 1.09, -.12],
};
const closePasses = {
  'F15 Poltrona': { start: 1, depth: 11.3 },
  'F15 Almofada chaise 3': { start: 14, depth: 12.1 },
  'F15 Ficus': { start: 27, depth: 11.9 },
  'F15 Quadro': { start: 40, depth: 12.3 },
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
  const byKey = new Map(parts.map((part) => [part.key, part]));
  const moving = [...productLayout, ...roomLayout].map(([key, x, y, depth, size, pitch, yaw, roll, secondary]) => {
    const part = byKey.get(key);
    if (!part) throw new Error(`Peça da órbita ausente: ${key}`);
    if (selected.has(part)) throw new Error(`Peça repetida na órbita: ${key}`);
    selected.add(part);
    part.slot = { x, y, depth, size };
    part.fixedPresentationScale = moduleKeys.slice(0, 3).includes(key) ? 1.76 : pairedProfiles.has(key) ? 2.85 : null;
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
    if (key === 'F15 Poltrona') part.delay = .014;
    if (key === 'F15 Ficus') part.delay = .128;
    if (key === 'F15 Tapete') part.delay = .190;
    if (key === 'F15 Mesa mineral') part.delay = .017;
    if (key === 'F15 Chaise') part.delay = .012;
    if (key === 'F15 Quadro') part.delay = .133;
    part.initialDelay = part.delay;
    part.followThrough = (random() - .5) * .28;
    part.phase = random() * Math.PI * 2;
    part.rate = .115 + random() * .14;
    part.drift = .046 + random() * .071;
    part.half = part.bounds.getSize(new Vector3()).multiplyScalar(.5);
    part.launch = roomLaunch[key] ?? null;
    part.closePass = closePasses[key] ?? null;
    part.structure = key.startsWith('F15 Parede') || key === 'F15 Piso';
    part.spinAxis = shape(random() - .5, random() - .5, random() - .5).normalize();
    return part;
  });

  const fixedCables = parts.filter((part) => part.layer === 'installed' && part.key.startsWith('F15 haste-'));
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
      const horizontalFit = vertical && horizontalDetail.has(part.key) ? 1.55 : portraitModule ? 1.32 : 1;
      const xFit = x * width * (room ? 1 : .85) * horizontalFit;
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

  return { arrange, render, shown: moving.length, modelCount: productLayout.length, roomCount, clearance: () => routeClearance };
}
