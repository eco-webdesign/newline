import { THREE } from "./vendor/click-deps.js";

export function centerClickMount(part) {
  if (part.name !== "MS1915PT") return part;
  // The catalog model is centered on the optic. Use the machined plate as
  // the mounting datum and keep the tube's inclination relative to it.
  const plate = part.children.find((node) => node.material?.name?.startsWith("Placa plana do spot"));
  const center = new THREE.Box3().setFromObject(plate, true).getCenter(new THREE.Vector3());
  part.position.x -= center.x;
  part.position.z -= center.z;
  const mount = new THREE.Group();
  mount.add(part);
  return mount;
}

export function makeDriverMark() {
  const label = document.createElement("canvas");
  label.width = 256;
  label.height = 104;
  const drawing = label.getContext("2d");
  drawing.fillStyle = "#383631";
  drawing.font = "600 36px sans-serif";
  drawing.textAlign = "center";
  drawing.textBaseline = "middle";
  drawing.fillText("DRIVER", 128, 55);
  const texture = new THREE.CanvasTexture(label);
  texture.colorSpace = THREE.SRGBColorSpace;
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(.017, .007), new THREE.MeshBasicMaterial({
    map: texture, transparent: true, depthWrite: false, toneMapped: false,
  }));
  mesh.rotation.x = Math.PI / 2;
  mesh.position.y = -.00752;
  return mesh;
}

const segmentCount = 28;
const sideCount = 10;
const outline = Array.from({ length: sideCount }, (_, index) => {
  const angle = 2 * Math.PI * index / sideCount;
  return [Math.cos(angle), Math.sin(angle)];
});

// Reuse the tube's vertex buffers while the cable is pulled, plugged and released.
export function makeCable(parent, material, radius) {
  const positions = new Float32Array((segmentCount + 1) * sideCount * 3);
  const normals = new Float32Array(positions.length);
  const indices = new Uint16Array(segmentCount * sideCount * 6);
  let offset = 0;
  for (let segment = 0; segment < segmentCount; segment++) {
    for (let side = 0; side < sideCount; side++) {
      const start = segment * sideCount;
      const a = start + side;
      const b = start + (side + 1) % sideCount;
      const c = b + sideCount;
      const d = a + sideCount;
      indices.set([a,b,d,b,c,d], offset);
      offset += 6;
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setIndex(new THREE.BufferAttribute(indices, 1));
  const positionAttribute = new THREE.BufferAttribute(positions, 3).setUsage(THREE.DynamicDrawUsage);
  const normalAttribute = new THREE.BufferAttribute(normals, 3).setUsage(THREE.DynamicDrawUsage);
  geometry.setAttribute("position", positionAttribute);
  geometry.setAttribute("normal", normalAttribute);
  const mesh = new THREE.Mesh(geometry, material);
  mesh.frustumCulled = false;
  parent.add(mesh);

  const path = new THREE.CatmullRomCurve3();
  const center = new THREE.Vector3();
  const axis = new THREE.Vector3();
  const normal = new THREE.Vector3();
  const side = new THREE.Vector3();
  const radial = new THREE.Vector3();
  let previous;

  function update(points) {
    if (previous?.every((point, index) => point.every((coordinate, component) =>
      Math.abs(coordinate - points[index][component]) < .00003))) return;
    previous = points;
    if (!path.points.length) path.points = points.map(() => new THREE.Vector3());
    points.forEach((point, index) => path.points[index].set(...point));
    let vertex = 0;
    for (let segment = 0; segment <= segmentCount; segment++) {
      const sample = segment / segmentCount;
      path.getPoint(sample, center);
      path.getTangent(sample, axis);
      if (segment === 0) normal.set(Math.abs(axis.x) > .88 ? 0 : 1, Math.abs(axis.x) > .88 ? 1 : 0, 0);
      normal.addScaledVector(axis, -normal.dot(axis)).normalize();
      side.crossVectors(axis, normal).normalize();
      for (const [cos, sin] of outline) {
        radial.copy(normal).multiplyScalar(cos).addScaledVector(side, sin);
        normals.set([radial.x, radial.y, radial.z], vertex);
        positions.set([
          center.x + radius * radial.x, center.y + radius * radial.y, center.z + radius * radial.z,
        ], vertex);
        vertex += 3;
      }
    }
    positionAttribute.needsUpdate = normalAttribute.needsUpdate = true;
  }

  return { mesh, update };
}
