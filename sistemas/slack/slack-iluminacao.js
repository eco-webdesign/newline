import { THREE, RoomEnvironment } from "./vendor/slack-deps.js";

const bays = [
  { key: "cintas", x: -5.94, falloff: 1.76, light: 8, origin: [-6.52, 2.14, 1.12], target: [-5.93, 1.05, .61] },
  { key: "luminarias-1", x: -3.98, falloff: 1.8, light: 23, target: [-3.98, 1.94, .29] },
  { key: "luminarias-2", x: -1.72, falloff: 1.91, light: 22, target: [-1.72, 1.59, .03] },
  { key: "lineares", x: .38, falloff: 2.2, light: 23, target: [.38, 1.92, 0] },
  { key: "fixacao", x: 3.94, falloff: 3.05, light: 25 },
  { key: "fontes", x: 6.88, falloff: 2.03, light: 9, origin: [6.63, 2.48, .93], target: [6.86, .99, 0] },
];

function bakedMaterial(source, controls) {
  const material = new THREE.MeshBasicMaterial({
    map: source.map,
    toneMapped: Boolean(source.emissiveMap),
    dithering: Boolean(source.emissiveMap),
  });
  if (!source.emissiveMap) return material;

  material.onBeforeCompile = (shader) => {
    shader.uniforms.slackWarmAtlas = { value: source.emissiveMap };
    shader.uniforms.slackFocus = controls;
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vSlackWorld;")
      .replace("#include <begin_vertex>", `
        #include <begin_vertex>
        vSlackWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;
      `);
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", `
        #include <common>
        uniform sampler2D slackWarmAtlas;
        uniform vec3 slackFocus;
        varying vec3 vSlackWorld;
      `)
      .replace("#include <map_fragment>", `
        vec3 ambient = texture2D(map, vMapUv).rgb;
        vec3 lit = texture2D(slackWarmAtlas, vMapUv).rgb;
        float offset = abs(vSlackWorld.x - slackFocus.x);
        float weight = 1.0 - smoothstep(slackFocus.y * 0.38, slackFocus.y, offset);
        float backdrop = 1.0 - smoothstep(-1.76, -1.42, vSlackWorld.z);
        vec3 subdued = ambient * 2.45;
        vec3 warm = lit * vec3(1.39, 1.23, 1.03) * mix(1.0, 0.22, backdrop);
        diffuseColor.rgb *= mix(subdued, warm, weight * slackFocus.z);
      `);
  };
  return material;
}

export function prepareSlackLighting(scene, renderer, model, resources) {
  const studio = new RoomEnvironment();
  const generator = new THREE.PMREMGenerator(renderer);
  const environment = generator.fromScene(studio, .08, .1, 60, { size: 128 });
  scene.environment = environment.texture;
  scene.environmentRotation.y = -.39;
  resources.add(environment);
  studio.dispose();
  generator.dispose();
  scene.add(new THREE.HemisphereLight(0xefeee8, 0x777576, .47));

  // A single local fill gives highlights to the PBR surfaces. The two atlases
  // carry the architectural shadows, interreflection and warm pools of light.
  const key = new THREE.SpotLight(0xffdfb5, 0, 5.5, .76, .86, 2);
  scene.add(key, key.target);
  const controls = { value: new THREE.Vector3(0, 1, 0) };
  const frustum = new THREE.Frustum();
  const matrix = new THREE.Matrix4();
  const zones = [];
  const lamps = new Map();
  const architecture = new Map();
  const maxAnisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());

  model.updateMatrixWorld(true);
  model.traverse((node) => {
    if (node.userData.slackSection) {
      zones.push({ node, bounds: new THREE.Box3().setFromObject(node) });
    }
    if (!node.isMesh) return;
    resources.add(node.geometry);
    const updateMaterial = (material) => {
      resources.add(material);
      for (const texture of Object.values(material)) {
        if (texture?.isTexture) resources.add(texture);
      }
      for (const map of [material.map, material.normalMap, material.roughnessMap, material.emissiveMap]) {
        if (map) map.anisotropy = maxAnisotropy;
      }
      if (material.name.startsWith("Luz difusa da galeria")) {
        if (!architecture.has(material)) {
          const atlas = bakedMaterial(material, controls);
          resources.add(atlas);
          architecture.set(material, atlas);
        }
        return architecture.get(material);
      }
      if (!/^(Lentes|Acrílico opalino) · 2700 K/.test(material.name)) return material;
      let parent = node.parent;
      while (parent && !parent.userData.slackSection) parent = parent.parent;
      let chapter = parent?.userData.slackSection;
      if (!chapter) {
        const x = node.matrixWorld.elements[12];
        chapter = bays.slice(1, 4).reduce((nearest, bay) =>
          Math.abs(x - bay.x) < Math.abs(x - nearest.x) ? bay : nearest).key;
      }
      if (!lamps.has(chapter)) lamps.set(chapter, new Map());
      const sources = lamps.get(chapter);
      if (!sources.has(material)) {
        const lamp = material.clone();
        lamp.emissive.g *= .93;
        lamp.emissive.b *= .78;
        lamp.emissiveIntensity = 0;
        sources.set(material, lamp);
        resources.add(lamp);
      }
      return sources.get(material);
    };
    node.material = Array.isArray(node.material)
      ? node.material.map(updateMaterial) : updateMaterial(node.material);
  });

  let focused;
  function update(camera, step, level) {
    const bay = bays[step - 1];
    controls.value.set(bay?.x ?? 0, bay?.falloff ?? 1, level);
    scene.environmentIntensity = .32 + level * .13;
    key.intensity = (bay?.light ?? 0) * level;
    if (bay !== focused) {
      if (focused) {
        for (const lamp of lamps.get(focused.key)?.values() ?? []) lamp.emissiveIntensity = 0;
      }
      if (bay) {
        key.position.fromArray(bay.origin ?? [bay.x - .61, 2.72, 1.85]);
        key.target.position.fromArray(bay.target ?? [bay.x + .16, 1.39, 0]);
      }
      focused = bay;
    }
    // A compensation for tone mapping keeps the visible fade progressive.
    const emission = .67 * level ** 2.1;
    for (const [source, lamp] of lamps.get(bay?.key) ?? []) {
      lamp.emissiveIntensity = source.emissiveIntensity * emission;
    }

    matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    frustum.setFromProjectionMatrix(matrix);
    for (const { node, bounds } of zones) node.visible = frustum.intersectsBox(bounds);
  }

  return { update };
}
