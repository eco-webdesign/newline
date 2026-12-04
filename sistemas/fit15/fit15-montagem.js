import { THREE } from './vendor/fit15-deps.js';
import { assemblyGroups } from './fit15-pecas.js';

const { lerp, smoothstep } = THREE.MathUtils;
const upright = new THREE.Vector3(0, 1, 0);
const rest = new THREE.Quaternion();

export function createAssembly(parts) {
  const byKey = new Map(parts.map((part) => [part.key, part]));
  const requirePart = (id) => {
    const part = byKey.get(`F15 ${id}`);
    if (!part) throw new Error(`Peça da montagem ausente: ${id}`);
    return part;
  };
  const rails = assemblyGroups.forma.filter(([id]) => id.startsWith('perfil-')).map(([id]) => requirePart(id));

  const center = new THREE.Vector3();
  for (const rail of rails) center.add(rail.home);
  center.divideScalar(rails.length);

  function trajectory(part, type, index, connectionRail) {
    const preceding = connectionRail ? connectionRail.home : center;
    const radial = part.home.clone().sub(preceding).setY(0).normalize();
    if (connectionRail) {
      if (Math.abs(radial.x) > Math.abs(radial.z)) radial.set(Math.sign(radial.x), 0, 0);
      else radial.set(0, 0, Math.sign(radial.z));
    }
    const tangent = new THREE.Vector3().crossVectors(upright, radial);
    const side = index % 2 === 0 ? 1 : -1;
    const at = (out, y, across = 0) => part.home.clone()
      .addScaledVector(radial, out).addScaledVector(upright, y).addScaledVector(tangent, across);
    const starts = {
      forma: connectionRail ? [.63, .10, 0] : [1.18, .75, .20 * side],
      hastes: [.10, .62, .04 * side],
      canoplas: [.32, .82, -.08],
      modulos: [.41, -.86, .095 * side],
    };
    const controls = {
      // Cada curva avança pela extremidade aberta do perfil que vem antes dela.
      forma: connectionRail ? [[.39, .07, 0], [.12, 0, 0]] : [[.78, .54, .12 * side], [.18, .060, 0]],
      hastes: [[.07, .32, 0], [0, .095, 0]],
      canoplas: [[.24, .52, -.10], [.05, .12, -.017]],
      modulos: [[.28, -.58, .060 * side], [.030, -.16, 0]],
    };
    const [a, b] = controls[type];
    const tilt = new THREE.Quaternion().setFromAxisAngle(tangent, {
      forma: connectionRail ? .05 : .27, hastes: .039, canoplas: .09, modulos: -.18,
    }[type]);
    tilt.premultiply(new THREE.Quaternion().setFromAxisAngle(upright, (type === 'forma' && !connectionRail ? .22 : .045) * side));
    return { path: new THREE.CubicBezierCurve3(at(...starts[type]), at(...a), at(...b), part.home), tilt };
  }

  function configure(stage, first, spacing, duration) {
    return assemblyGroups[stage].map(([id, , rail], index) => {
      const part = requirePart(id);
      return { part, stage, start: first + spacing * index, duration,
        ...trajectory(part, stage, index, rail ? requirePart(rail) : null), meshes: null };
    });
  }

  const ordered = [
    ...configure('forma', .003, .0585, .067),
    ...configure('hastes', .55, .026, .046),
    ...configure('canoplas', .711, .033, .041),
    ...configure('modulos', .825, .019, .04),
  ];
  if (new Set(ordered.map(({ part }) => part)).size !== parts.length) {
    throw new Error('A montagem deve usar as 25 peças da composição em U aberto.');
  }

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
