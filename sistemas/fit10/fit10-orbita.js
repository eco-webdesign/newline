import { THREE, OBB } from './vendor/fit10-deps.js';

const { Box3, CubicBezierCurve3, Euler, MathUtils, Matrix3, Matrix4, Quaternion, Vector3 } = THREE;
const { clamp, lerp, smoothstep } = MathUtils;
export const orbitDistance = 20.5;
export const orbitHeight = 5.25;
const sphereRadius = 7.25;
const neutral = new Quaternion();
const front = new Vector3(0, 0, 1);
const vertical = new Vector3(0, 1, 0);

// Posições projetadas, profundidade e rotação de cada peça no campo aberto.
// Os comprimentos e tamanhos continuam proporcionais ao modelo.
const productSlots = {
  microborda: [-4.76, 1.47, 1.25, -.64, .72, .41],
  'microborda-plano': [-2.51, 2.87, .60, .71, -.38, -.83],
  'microborda-vertical': [1.18, 3.74, 1.76, -.39, .59, .49],
  sobrepor: [4.12, 2.12, -2.22, .25, 1.06, -.54],
  'sobrepor-plano': [5.76, .46, -.96, .18, .62, .64],
  'sobrepor-vertical': [-.71, .46, -1.24, -.36, -.31, -.48],
  travessa: [2.54, 1.43, -.07, .43, .89, .42],
  'driver-meio': [3.62, -.42, 1.93, -.87, -.57, .47],
  'driver-final': [-.92, 3.64, -2.66, .36, .94, 1.00],
  'cabo-aco': [-2.83, -.48, .61, .94, -.37, .28],
  canopla: [1.94, -.71, 3.40, -.26, -.62, -.59],
  'canopla-sobrepor': [-5.49, -1.32, -3.90, -.41, .75, .53],
  indireto: [.82, -2.47, .24, .74, .88, .41],
  'haste-10': [5.19, -1.41, 2.34, .24, .34, -.86],
  'haste-25': [-2.05, 1.59, -3.76, -.53, -.59, .73],
  'canopla-haste': [.18, -3.96, 1.23, .43, .81, .42],
  duo: [-3.68, -2.97, -.37, .48, -1.06, -.81],
  'duo-plano': [5.63, -2.86, .48, .51, -.59, -.37],
  difuso: [3.51, -2.98, -3.45, -.38, -.81, .36],
  grid: [-1.91, -3.61, -1.84, -.92, .65, .83],
  'grid-articulavel': [2.54, 3.65, -3.50, -.10, -.71, -.63],
  spot: [-1.31, -1.66, 2.80, -.77, -.51, -.67],
  'spot-couro': [.73, 1.30, 1.35, -.361, 1.22, -.92],
  'iluminado-plano': [-4.27, 3.72, -2.79, .51, .48, -.22],
  'iluminado-vertical': [4.24, -4.12, -1.12, .11, -.89, .73],
};

// A órbita externa alterna volumes nas bordas e peças menores mais ao fundo.
const roomSlots = {
  piso: [-2.45, -5.61, 20.5, .67, -.49, .36],
  'parede-fundo': [7.87, 2.64, 20.3, -.33, .49, .51],
  'parede-esquerda': [-7.69, 3.06, 19.5, .42, -.65, .19],
  cama: [-7.12, -3.25, 19.75, -.23, -.28, -.42],
  edredom: [3.44, 4.89, 19.4, .41, .54, -.30],
  manta: [-1.12, 4.91, 17.5, .37, -.52, .26],
  'travesseiro-1': [-5.84, 3.13, 16.4, .23, -.52, .59],
  'travesseiro-2': [4.74, -.77, 17.8, .57, .24, -.46],
  'almofada-cama': [-.45, -.85, 16.9, -.48, .27, .29],
  criado: [6.51, 1.84, 18.55, -.31, .56, .37],
  'arranjo-criado': [6.08, 4.09, 17.2, -.33, -.21, .36],
  tapete: [7.67, -5.31, 20.3, .69, -.58, .45],
  espelho: [-6.86, .43, 18.0, -.57, .64, .46],
  pufe: [3.12, -4.53, 18.4, .38, -.29, .51],
  poltrona: [7.24, -1.89, 18.85, -.33, .53, -.34],
  'almofada-poltrona': [6.38, -2.51, 16.7, .37, -.25, -.24],
  estante: [-6.54, 4.35, 19.4, -.42, .57, .27],
  'jarra-alta': [-5.12, .66, 16.25, .57, .47, -.37],
  'jarra-baixa': [1.23, 2.66, 16.4, .29, .35, -.48],
  'vaso-redondo': [5.8, 2.92, 16.2, -.21, -.35, .49],
  ceramicas: [.94, -4.7, 17.2, .63, -.43, -.28],
  livros: [4.83, 3.59, 16.9, -.44, .45, .26],
  'arranjo-alto': [-6.01, -1.23, 17.2, .32, -.47, -.35],
  'arranjo-baixo': [-3.54, 1.16, 18.1, -.32, -.48, .50],
  cadeira: [-5.21, -3.80, 18.9, .49, -.24, -.21],
};

const passes = {
  poltrona: [1, 10.6], 'travesseiro-1': [29, 11.2], espelho: [57, 10.1],
  cadeira: [85, 11.35],
};

function seed(key) {
  let hash = 2166136261;
  for (const char of key) hash = Math.imul(hash ^ char.charCodeAt(0), 16777619);
  return (hash >>> 0) / 4294967295;
}

function farDepth(x, y, radius) {
  const square = orbitDistance ** 2;
  const ray = square + x * x + y * y;
  return orbitDistance * (1 - (square + Math.sqrt(Math.max(0, square ** 2 -
    ray * (square - radius ** 2)))) / ray);
}

function poseAt(part, spread, pose) {
  const linear = clamp((spread - part.delay) / (1 - part.delay), 0, 1);
  const ease = (value) => 1 - (1 - value) ** part.release;
  const lift = part.lift;
  const t = part.layer === 'catalog' ? ease(linear) :
    linear < lift ? .23 * (linear / lift) ** 2.6 : .23 + .77 * ease((linear - lift) / (1 - lift));
  part.path.getPoint(t, pose.position);
  pose.angle.slerpQuaternions(part.startTurn, part.turn, clamp(t + Math.sin(t * Math.PI) * part.spin, 0, 1));
  pose.scale.setScalar(part.layer === 'room' ? 1 : part.size * smoothstep(t, .08, .70));
}

export function createOrbit({ catalog, room, installed }) {
  const moving = [...room, ...catalog];
  const scratch = new Matrix4();
  const pose = { position: new Vector3(), angle: new Quaternion(), scale: new Vector3() };
  const spin = new Quaternion();
  const sweep = new Quaternion();
  const tilt = new Quaternion();
  const previous = new Vector3();
  const slots = Object.keys(roomSlots);
  if (slots.length !== room.length || room.some(({ key }) => !roomSlots[key]) ||
      Object.keys(productSlots).length !== catalog.length || catalog.some(({ key }) => !productSlots[key])) {
    throw new Error('Cada peça de apresentação precisa de uma posição orbital.');
  }
  const mounts = new Map();
  const selectors = {
    duo: 'Perfil Duo | Frente', 'duo-plano': 'Canto 90° Duo | fundo direita',
    'haste-25': 'Haste de 25 cm | 02', difuso: 'Módulo difuso | Fundo',
    'grid-articulavel': 'Grid articulável | Lateral', spot: 'Spot | Cama',
  };
  for (const [key, prefix] of Object.entries(selectors)) {
    const piece = installed.find((item) => item.key.startsWith(prefix));
    if (piece) mounts.set(key, piece.home);
  }
  for (const part of moving) {
    const value = seed(part.key);
    const weight = seed(part.key + '/massa');
    part.phase = 2 * Math.PI * value;
    part.rate = lerp(.085, .227, value);
    part.spin = lerp(-.22, .24, value);
    part.release = lerp(2.45, 3.9, weight);
    part.lift = lerp(.15, .30, weight);
    part.axis = new Vector3(Math.cos(part.phase), lerp(-.8, .8, weight), Math.sin(part.phase)).normalize();
    part.half = part.bounds.getSize(new Vector3()).multiplyScalar(.5);
    part.startTurn = part.layer === 'room' ? neutral :
      new Quaternion().setFromEuler(new Euler(-.31 - value * .52, lerp(-.61, .77, weight), lerp(-.44, .49, value)));
    part.baseDelay = part.layer === 'room' ?
      (part.key === 'piso' ? .13 : .015 + value * .22) : .135 + value * .26;
    part.closePass = passes[part.key];
  }

  const samples = Array.from({ length: 30 }, (_, i) => .24 + i * .76 / 29);
  const lanes = [
    [0, 0, 0], [1.1, .65, .03], [-1.1, -.85, .058], [2.1, -.63, -.035], [-2.0, .60, .072],
    [3.2, 1.22, -.07], [-3.2, -.98, .103], [1.35, -1.95, .09], [-1.55, 2.20, -.08],
  ];
  const roomLanes = [...lanes, [2.6, 3.75, .07], [-1.8, -3.8, .15], [3.7, 2.15, -.05]];

  function arrange(aspect, portrait, still) {
    const used = (still ? [1] : samples).map(() => []);
    const fit = portrait ? clamp(aspect / 1.22, .32, .71) : clamp(aspect / 1.62, .67, 1.25);
    // Primeiro se reservam os destinos de catálogo, que ancoram a navegação das tabelas.
    for (const part of [...catalog, ...room]) {
      const inRoom = part.layer === 'room';
      const slot = inRoom ? roomSlots[part.key] : productSlots[part.key];
      const [x, y, depth] = slot;
      part.turn = new Quaternion().setFromEuler(new Euler(...slot.slice(3), 'YXZ'));
      const radial = new Vector3(x * fit, y, 0).normalize();
      const tangent = new Vector3(-radial.y, radial.x, 0);
      const maxZ = Math.sqrt(Math.max(4, sphereRadius ** 2 - (x * fit) ** 2 - y ** 2));
      const side = part.phase > Math.PI ? 1 : -1;
      let best;
      for (const [depthOffset, bow, timing] of inRoom ? roomLanes : lanes) {
        const z = inRoom ?
          farDepth(x * fit, y, clamp(depth + depthOffset, 13.8, orbitDistance)) :
          clamp(depth + depthOffset * .78, -maxZ, Math.min(maxZ, 4.75));
        const projection = 1 - z / orbitDistance;
        const end = new Vector3(x * fit * projection, y * projection, z);
        const start = inRoom ? part.home : mounts.get(part.key) ??
          end.clone().multiplyScalar(.26).addScaledVector(front, lerp(-1.8, -.20, seed(part.key + '/origem')));
        const a = start.clone().addScaledVector(radial, inRoom ? .75 : .45)
          .addScaledVector(tangent, side * (lerp(.5, 1.46, part.lift / .30) + bow))
          .addScaledVector(front, inRoom ? -2.3 + depthOffset * .78 : .85 + depthOffset);
        const b = end.clone().addScaledVector(radial, -.37)
          .addScaledVector(tangent, side * (inRoom ? 1.9 + bow : 1.12 + bow))
          .addScaledVector(front, .16 + depthOffset * .35);
        part.path = new CubicBezierCurve3(start, a, b, end);
        part.delay = clamp(part.baseDelay + timing, .012, .54);
        const current = still ? [1] : samples;
        let score = Math.abs(depthOffset) * .007 + Math.abs(bow) * .009 + Math.abs(timing) * .04;
        const boxes = current.map((spread, index) => {
          poseAt(part, spread, pose);
          if (pose.scale.x < .005 || (inRoom && spread < .40)) return null;
          const transform = scratch.compose(pose.position, pose.angle, pose.scale);
          const box = part.bounds.clone().applyMatrix4(transform);
          const tight = new OBB(pose.position.clone(), part.half.clone().multiplyScalar(pose.scale.x),
            new Matrix3().setFromMatrix4(scratch.makeRotationFromQuaternion(pose.angle)));
          for (const other of used[index]) {
            if (!box.intersectsBox(other.box) || !tight.intersectsOBB(other.tight)) continue;
            const overlap = new Box3().copy(box).intersect(other.box).getSize(new Vector3());
            score += Math.min(.35, overlap.x, overlap.y, overlap.z) * (spread >= .84 ? 2.4 : 1);
          }
          return { box, tight };
        });
        if (!best || score < best.score) best = { score, boxes, path: part.path, delay: part.delay };
        if (score === 0) break;
      }
      part.path = best.path;
      part.delay = best.delay;
      part.base.copy(part.path.v3);
      best.boxes.forEach((box, i) => { if (box) used[i].push(box); });
      part.pivot.position.copy(part.base);
      part.pivot.quaternion.copy(part.turn);
      part.pivot.scale.setScalar(part.size);
    }
  }

  function render(spread, time, placement, closePassWeight) {
    const ambient = smoothstep(spread, .75, 1);
    sweep.setFromAxisAngle(vertical, Math.sin(time * .135) * .066 * ambient);
    tilt.setFromAxisAngle(front, Math.sin(time * .171) * .053 * ambient);
    sweep.multiply(tilt);
    const foreground = [];
    for (const part of moving) {
      poseAt(part, spread, pose);
      const { pivot } = part;
      pivot.visible = pose.scale.x > .003;
      if (!pivot.visible) continue;
      const drift = ambient;
      if (time && drift > 0) {
        const phase = time * part.rate + part.phase;
        const wave = Math.sin(phase) - Math.sin(part.phase);
        pose.position.applyQuaternion(sweep);
        pose.position.x += wave * drift * .092;
        pose.position.y += (Math.cos(phase * .78) - Math.cos(part.phase * .78)) * drift * .083;
        pose.position.z += (Math.sin(phase * .62) - Math.sin(part.phase * .62)) * drift * .12;
        spin.setFromAxisAngle(part.axis, wave * drift * .13);
        pose.angle.premultiply(sweep).multiply(spin);
        if (part.closePass && closePassWeight > 0) {
          const [start, depth] = part.closePass;
          const cycle = ((time - start) % 112 + 112) % 112;
          const envelope = smoothstep(cycle, 0, 9.8) * (1 - smoothstep(cycle, 11.6, 23.5));
          const z = lerp(pose.position.z, depth, envelope * drift * closePassWeight);
          const scale = (orbitDistance - z) / (orbitDistance - pose.position.z);
          previous.copy(pose.position).multiplyScalar(scale);
          pose.position.set(previous.x, previous.y, z);
          if (z > 7.8) foreground.push({ part, blur: smoothstep(z, 7.8, 12.1) });
        }
      }
      const focus = placement(part);
      if (focus) {
        const { position, rotation, size, blend } = focus;
        previous.subVectors(position, pose.position);
        const lift = Math.sin(blend * Math.PI) * Math.min(.81, previous.length() * .17);
        pose.position.lerp(position, blend);
        pose.position.y += lift * Math.cos(part.phase);
        pose.position.z += lift * Math.sin(part.phase);
        pose.angle.slerp(rotation, blend);
        pose.scale.setScalar(lerp(pose.scale.x, size, blend));
      }
      pivot.position.copy(pose.position);
      pivot.quaternion.copy(pose.angle);
      pivot.scale.copy(pose.scale);
    }
    for (const part of installed) {
      const delay = seed(part.key) * .075;
      const t = smoothstep(spread, delay, .41 + delay);
      const scale = 1 - smoothstep(t, .10, 1);
      part.pivot.visible = scale > .003;
      part.pivot.position.copy(part.home).addScaledVector(part.home.clone().multiplyScalar(.29), t);
      part.pivot.position.y += .48 * t;
      part.pivot.quaternion.setFromAxisAngle(vertical, t * (delay - .035) * 8);
      part.pivot.scale.setScalar(scale);
    }
    return foreground;
  }

  return { arrange, render };
}
