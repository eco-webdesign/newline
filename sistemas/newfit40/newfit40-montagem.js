import { THREE } from './vendor/newfit40-deps.js';

const { lerp, smoothstep } = THREE.MathUtils;
const upright = new THREE.Vector3(0, 1, 0);
const rest = new THREE.Quaternion();

const readableName = ({ key }) => key.normalize('NFD').replace(/\p{M}/gu, '').replaceAll('_', ' ');

export function createAssembly(parts) {
  const requirePart = (pattern) => {
    const part = parts.find((item) => pattern.test(readableName(item)));
    if (!part) throw new Error(`Peça da montagem ausente: ${pattern.source}`);
    return part;
  };
  const tag = (prefix, index) => new RegExp(`^${prefix} 0${(index % 6) + 1}\\b`, 'i');
  const rails = Array.from({ length: 6 }, (_, i) => requirePart(tag('Perfil aereo', i)));
  const shape = rails.flatMap((rail, i) => [rail, requirePart(tag('Conexao V 120°', i + 1))]);
  const cables = parts.filter((item) => readableName(item).startsWith('Suspensao'))
    .sort((a, b) => readableName(a).localeCompare(readableName(b), 'pt-BR', { numeric: true }));
  const power = requirePart(/^Canopla para gesso/i);
  const modules = [
    /^Difusor 580.*Frontal/i,
    /^Modulo Foco 65 mm 02/i, /^Spot Lisse I lateral 02/i,
    /^Modulo Foco 65 mm 03/i, /^Spot Lisse I lateral 03/i,
    /^Difusor 580.*Traseiro/i,
    /^Modulo Foco 65 mm 05/i, /^Spot Lisse I lateral 05/i,
    /^Modulo Foco 65 mm 06/i, /^Spot Lisse I lateral 06/i,
  ].map(requirePart);
  if (cables.length !== 12 || new Set([...shape, ...cables, power, ...modules]).size !== parts.length) {
    throw new Error('A montagem deve usar todos os componentes originais do hexágono.');
  }

  const center = new THREE.Vector3();
  for (const rail of rails) center.add(rail.home);
  center.divideScalar(rails.length);

  function trajectory(part, type, index) {
    const isConnection = type === 'forma' && index % 2 === 1;
    const preceding = isConnection ? rails[(index - 1) / 2].home : center;
    const radial = part.home.clone().sub(preceding).setY(0).normalize();
    const tangent = new THREE.Vector3().crossVectors(upright, radial);
    const side = index % 2 === 0 ? 1 : -1;
    const at = (out, y, across = 0) => part.home.clone()
      .addScaledVector(radial, out).addScaledVector(upright, y).addScaledVector(tangent, across);
    const starts = {
      forma: isConnection ? [1.12, .19, 0] : [1.48, .97, .20 * side],
      cabos: [.17, .75, .065 * side],
      alimentacao: [.52, .91, -.15],
      modulos: [.41, -.86, .095 * side],
    };
    const controls = {
      // Cada curva avança pela extremidade aberta do perfil que vem antes dela.
      forma: isConnection ? [[.69, .14, 0], [.20, 0, 0]] : [[.87, .63, .12 * side], [.18, .060, 0]],
      cabos: [[.13, .44, 0], [0, .095, 0]],
      alimentacao: [[.37, .65, -.13], [.05, .12, -.017]],
      modulos: [[.28, -.58, .060 * side], [.030, -.16, 0]],
    };
    const [a, b] = controls[type];
    const tilt = new THREE.Quaternion().setFromAxisAngle(tangent, {
      forma: isConnection ? .08 : .31, cabos: .039, alimentacao: .09, modulos: -.18,
    }[type]);
    tilt.premultiply(new THREE.Quaternion().setFromAxisAngle(upright, (type === 'forma' && !isConnection ? .22 : .052) * side));
    return { path: new THREE.CubicBezierCurve3(at(...starts[type]), at(...a), at(...b), part.home), tilt };
  }

  function configure(items, stage, first, spacing, duration) {
    return items.map((part, index) => ({
      part, stage, start: first + spacing * index, duration, ...trajectory(part, stage, index),
      meshes: null,
    }));
  }

  const ordered = [
    ...configure(shape, 'forma', .002, .0446, .067),
    ...configure(cables, 'cabos', .567, .01035, .036),
    ...configure([power], 'alimentacao', .722, 0, .065),
    ...configure(modules, 'modulos', .791, .01745, .047),
  ];

  function opacity(cue, amount) {
    // Os materiais da maquete e da órbita podem ser compartilhados com as peças.
    if (!cue.meshes && amount > .003 && amount < .997) {
      const copies = new Map();
      cue.meshes = [];
      cue.part.pivot.traverse((mesh) => {
        if (!mesh.isMesh) return;
        const clone = (material) => {
          if (!copies.has(material)) copies.set(material, material.clone());
          return copies.get(material);
        };
        const original = mesh.material;
        const faded = Array.isArray(original) ? original.map(clone) : clone(original);
        cue.meshes.push({ mesh, original, faded });
      });
      cue.materials = [...copies.values()];
    }
    if (!cue.meshes) return;
    const fading = amount > .003 && amount < .997;
    for (const { mesh, original, faded } of cue.meshes) mesh.material = fading ? faded : original;
    if (fading) {
      for (const material of cue.materials) {
        material.opacity = amount;
        material.transparent = true;
        material.depthWrite = false;
      }
    }
  }

  function render(progress) {
    let visible = 0;
    let settled = 0;
    let stage = 'forma';
    for (const cue of ordered) {
      const { part } = cue;
      const time = THREE.MathUtils.clamp((progress - cue.start) / cue.duration, 0, 1);
      const alpha = smoothstep(time, 0, .38);
      opacity(cue, alpha);
      part.pivot.visible = alpha > .003;
      if (!part.pivot.visible) continue;
      visible++;
      if (time === 1) settled++;
      stage = cue.stage;
      if (time === 1) {
        part.pivot.position.copy(part.home);
        part.pivot.quaternion.identity();
      } else {
        const travel = smoothstep(time, 0, 1);
        cue.path.getPoint(travel, part.pivot.position);
        part.pivot.quaternion.slerpQuaternions(cue.tilt, rest, travel);
      }
      part.pivot.scale.setScalar(1);
    }
    return { visible, settled, stage, total: ordered.length };
  }

  function frameAt(progress) {
    const upcoming = ordered.findIndex(({ start }) => progress < start);
    return upcoming === -1 ? ordered.length : upcoming;
  }

  function renderFrame(count) {
    for (const [index, cue] of ordered.entries()) {
      const { part } = cue;
      opacity(cue, 1);
      part.pivot.visible = index < count;
      if (!part.pivot.visible) continue;
      part.pivot.position.copy(part.home);
      part.pivot.quaternion.identity();
      part.pivot.scale.setScalar(1);
    }
    return { visible: count, settled: count, stage: ordered[count - 1]?.stage ?? 'forma', total: ordered.length };
  }

  function restore() {
    for (const cue of ordered) opacity(cue, 1);
  }

  function dispose() {
    restore();
    for (const cue of ordered) {
      for (const material of cue.materials ?? []) material.dispose();
    }
  }

  return { render, frameAt, renderFrame, restore, dispose };
}

export function createAssemblyCamera(room, installed, { target, view, direction, distance, openingSize, openingLift }) {
  const origin = new THREE.Vector3();
  const assemblyBasis = new THREE.Matrix4().lookAt(direction, origin, upright);
  const openingBasis = new THREE.Matrix4().lookAt(view, origin, upright);
  const assemblyFacing = new THREE.Quaternion().setFromRotationMatrix(assemblyBasis);
  const openingFacing = new THREE.Quaternion().setFromRotationMatrix(openingBasis);
  const openingRight = new THREE.Vector3().setFromMatrixColumn(openingBasis, 0);
  const world = new THREE.Vector3();
  const framePoint = new THREE.Vector2();
  function framing(parts, basis) {
    const horizontal = new THREE.Vector3().setFromMatrixColumn(basis, 0);
    const vertical = new THREE.Vector3().setFromMatrixColumn(basis, 1);
    const limits = new THREE.Box2();
    for (const { home, bounds } of parts) {
      for (const x of [bounds.min.x, bounds.max.x]) {
        for (const y of [bounds.min.y, bounds.max.y]) {
          for (const z of [bounds.min.z, bounds.max.z]) {
            world.set(x, y, z).add(home).sub(target);
            limits.expandByPoint(framePoint.set(world.dot(horizontal), world.dot(vertical)));
          }
        }
      }
    }
    const center = limits.getCenter(new THREE.Vector2());
    return { center, half: limits.getSize(new THREE.Vector2()).multiplyScalar(.5),
      worldCenter: target.clone().addScaledVector(horizontal, center.x).addScaledVector(vertical, center.y) };
  }
  const product = framing(installed, assemblyBasis);
  const fullRoom = framing([...room, ...installed], openingBasis);
  const detailEye = product.worldCenter.clone().addScaledVector(direction, distance);
  const openingEye = target.clone().addScaledVector(view, distance);
  const orthographic = new THREE.Matrix4();
  const endEye = new THREE.Vector3();
  const offset = new THREE.Vector3();

  function openingFrame(aspect, vertical) {
    if (!vertical) return { size: openingSize, lift: openingLift };
    const size = Math.max(openingSize, (fullRoom.half.x + Math.abs(fullRoom.center.x)) / (aspect * .90));
    return { size, lift: fullRoom.center.y - .15 * size };
  }

  function move(camera, returning, zoom, restore, closing, closingFrame, opening) {
    const approach = smoothstep(returning, 0, 1);
    const reset = smoothstep(restore, 0, 1);
    const expand = smoothstep(closing, 0, .79);
    const slide = smoothstep(closing, .17, .96);
    const vertical = closingFrame.height != null;
    const closeSize = Math.max(1.82, product.half.y / .62, product.half.x / (camera.aspect * (vertical ? .88 : .72)));
    const endSize = Math.max(opening.size, fullRoom.half.y / (vertical ? closingFrame.height * .91 : .81),
      fullRoom.half.x / (camera.aspect * closingFrame.width * .91));
    const halfH = lerp(lerp(closeSize * lerp(1.16, 1, zoom), opening.size, reset), endSize, expand);
    const halfW = halfH * camera.aspect;
    const endLift = fullRoom.center.y + (vertical ? (2 * closingFrame.y + closingFrame.height - 1) * endSize : 0);
    const lift = lerp(opening.lift * reset, endLift, expand);
    const shift = halfW * (1 - 2 * closingFrame.x - closingFrame.width) + fullRoom.center.x;
    endEye.lerpVectors(detailEye, openingEye, reset).addScaledVector(view, .52 * expand)
      .addScaledVector(openingRight, shift * slide);
    camera.position.lerp(endEye, approach);
    if (returning === 1) camera.quaternion.slerpQuaternions(assemblyFacing, openingFacing, reset);
    orthographic.makeOrthographic(-halfW, halfW, halfH + lift, -halfH + lift, .6, camera.far);
    const perspectiveDistance = Math.max(1, offset.copy(camera.position).sub(product.worldCenter).dot(direction));
    const matrix = camera.projectionMatrix.elements;
    for (let i = 0; i < matrix.length; i++) {
      matrix[i] = lerp(matrix[i] / perspectiveDistance, orthographic.elements[i], approach);
    }
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
  }

  return { move, openingFrame };
}
