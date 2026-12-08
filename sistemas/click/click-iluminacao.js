import { THREE } from "./vendor/click-deps.js";

function light(scene, color, power, point) {
  const lamp = new THREE.DirectionalLight(color, power);
  lamp.position.set(...point);
  scene.add(lamp);
  return lamp;
}

const finishes = [
  [/Alumínio pintado|Placa plana do spot/, {
    color:"#303030", roughness:.40, metalness:.14, specularIntensity:.43, white:"#ffffff", planar:true,
    coating:[.085,.055,.000095],
  }],
  [/Poliacetal preto/, {
    color:"#252525", roughness:.59, metalness:.03, specularIntensity:.25, planar:true,
    coating:[.08,.065,.000080],
  }],
  [/Corpo preto acetinado do spot/, {
    color:"#1c1c1c", roughness:.50, metalness:.13, specularIntensity:.30, white:"#f4f4f4",
    coating:[.06,.040,.000070],
  }],
  [/Refletor preto anodizado|Aro interno preto do spot/, {
    color:"#171717", roughness:.52, metalness:.08, specularIntensity:.22,
  }],
  [/Óptica dos spots|Lente refrativa do spot|Fósforo do LED/, {
    color:"#747474", roughness:.48, metalness:.06, specularIntensity:.27, emissiveIntensity:0,
  }],
  [/Difusor opalino/, {
    color:"#dcdcdc", roughness:.52, metalness:0, specularIntensity:.24,
  }],
];

function makeCoatingTexture() {
  const size = 64;
  const grain = new Uint8Array(size**3);
  let state = 40821;
  for (let index = 0; index < grain.length; index++) {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    grain[index] = state >>> 24;
  }
  const texture = new THREE.Data3DTexture(grain, size, size, size);
  texture.format = THREE.RedFormat;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.wrapS = texture.wrapT = texture.wrapR = THREE.RepeatWrapping;
  texture.generateMipmaps = true;
  texture.needsUpdate = true;
  return texture;
}

function finishShader(material, planar, coating, profile) {
  material.customProgramCacheKey = () => `click-finish/${planar}/${Boolean(profile)}`;
  material.onBeforeCompile = (shader) => {
    // Keep the baked contact detail without letting it compete with the studio light.
    shader.vertexShader = shader.vertexShader.replace("#include <color_vertex>", [
      "#include <color_vertex>",
      "#if defined(USE_COLOR_ALPHA) || defined(USE_COLOR)",
      "  vColor.rgb = mix(vec3(1.0), vColor.rgb, 0.58);",
      "#endif",
    ].join("\n"));

    const vertexVars = [];
    const vertexInit = [];
    const fragmentVars = [];
    const normal = [];
    if (planar) {
      vertexVars.push("varying vec3 vClickFront;");
      fragmentVars.push("varying vec3 vClickFront;");
      vertexInit.push("vClickFront = normalize(mat3(modelViewMatrix) * vec3(0.0, -1.0, 0.0));");
      normal.push(
        "vec3 clickFace = normalize(cross(dFdx(vViewPosition), dFdy(vViewPosition)));",
        "float clickPlanar = smoothstep(0.977, 0.998, dot(clickFace, normalize(vClickFront)));",
        "normal = normalize(mix(normal, clickFace, clickPlanar));",
      );
    }
    if (profile) {
      shader.uniforms.clickCoating = { value: coating };
      shader.uniforms.clickCoatingProfile = { value: profile };
      vertexVars.push("varying vec3 vClickSurface;");
      fragmentVars.push("varying vec3 vClickSurface;", "uniform highp sampler3D clickCoating;", "uniform vec3 clickCoatingProfile;");
      // Recover a product-space metric despite the scale used for glTF quantization.
      vertexInit.push(
        "vec3 clickMetric = vec3(length(modelMatrix[0].xyz), length(modelMatrix[1].xyz), length(modelMatrix[2].xyz));",
        "vClickSurface = transformed * clickMetric * 0.1;",
      );
      shader.fragmentShader = shader.fragmentShader.replace("#include <roughnessmap_fragment>", [
        "#include <roughnessmap_fragment>",
        "float clickFine = texture(clickCoating, vClickSurface * 29.0).r - 0.5;",
        "float clickCloud = texture(clickCoating, vClickSurface * 4.1 + vec3(0.27)).r - 0.5;",
        "roughnessFactor = clamp(roughnessFactor + (clickFine * 0.45 + clickCloud) * clickCoatingProfile.x, 0.18, 1.0);",
        "diffuseColor.rgb *= 1.0 + (clickFine * 0.30 + clickCloud) * clickCoatingProfile.y;",
      ].join("\n"));
      normal.push(
        "float clickHeight = clickFine * clickCoatingProfile.z;",
        "vec3 clickDx = dFdx(-vViewPosition);",
        "vec3 clickDy = dFdy(-vViewPosition);",
        "vec3 clickRx = cross(clickDy, normal);",
        "vec3 clickRy = cross(normal, clickDx);",
        "float clickArea = dot(clickDx, clickRx);",
        "vec3 clickGrad = sign(clickArea) * (dFdx(clickHeight) * clickRx + dFdy(clickHeight) * clickRy);",
        "normal = normalize(max(abs(clickArea), 1e-9) * normal - clickGrad);",
      );
    }
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", ["#include <common>", ...vertexVars].join("\n"))
      .replace("#include <begin_vertex>", ["#include <begin_vertex>", ...vertexInit].join("\n"));
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", ["#include <common>", ...fragmentVars].join("\n"))
      .replace("#include <normal_fragment_begin>", ["#include <normal_fragment_begin>", ...normal].join("\n"));
  };
}

export function makeClickFinishes() {
  const coating = makeCoatingTexture();
  const materials = new Map();
  const planarHousings = new Set(["38248E0C", "F649FA48693524"]);

  function finishMaterial(source, white, housing, opticalProfile) {
    const finish = finishes.find(([pattern]) => pattern.test(source.name))?.[1];
    const lightPaint = white && finish?.white;
    const planar = Boolean(finish?.planar && !housing && !opticalProfile);
    const key = [source.uuid, Boolean(lightPaint), housing, planar, Boolean(opticalProfile)].join("/");
    if (!materials.has(key)) {
      const material = source.clone();
      if (finish) {
        const { color, white: whiteColor, roughness, metalness, specularIntensity, emissiveIntensity } = finish;
        material.color.set(lightPaint ? whiteColor : color);
        material.roughness = roughness;
        material.metalness = metalness;
        if (material.isMeshPhysicalMaterial) material.specularIntensity = specularIntensity;
        if (emissiveIntensity !== undefined) material.emissiveIntensity = emissiveIntensity;
      }
      material.flatShading ||= housing;
      material.dithering = true;
      const strength = lightPaint || opticalProfile ? .38 : 1;
      const profile = finish?.coating ? new THREE.Vector3(...finish.coating).multiplyScalar(strength) : null;
      finishShader(material, planar, coating, profile);
      materials.set(key, material);
    }
    return materials.get(key);
  }

  return {
    apply(model, { white = false, mosaic = false } = {}) {
      model.traverse((node) => {
        if (mosaic && node.userData.componente_skp === "3DED1DA3") node.visible = false;
        if (!node.isMesh) return;
        const housing = planarHousings.has(node.userData.componente_skp);
        const finish = (source) => finishMaterial(source, white, housing, node.userData.perfil_optico);
        node.material = Array.isArray(node.material) ? node.material.map(finish) : finish(node.material);
        node.castShadow = node.receiveShadow = true;
      });
    },
    dispose() {
      coating.dispose();
    },
  };
}

function makeStudioReflections(renderer) {
  const studio = new THREE.Scene();
  studio.background = new THREE.Color().setScalar(.25);
  const cards = [
    { position:[-2.6,-1.25,3.9], size:[2.65,5.6], color:[2.85,2.73,2.56] },
    { position:[-1.45,4.2,2.45], size:[3.65,4.6], color:[3.95,3.80,3.63] },
    { position:[3.7,.3,1.9], size:[1.55,4.8], color:[2.6,2.72,2.82] },
    { position:[.2,-4.2,-1.85], size:[4.4,2.0], color:[1.15,1.16,1.17] },
    { position:[1.25,1.1,-4.1], size:[3.9,2.25], color:[.77,.79,.82] },
  ].map(({ position, size, color }) => {
    const material = new THREE.MeshBasicMaterial({
      color: new THREE.Color().setRGB(...color), toneMapped: false,
    });
    const card = new THREE.Mesh(new THREE.PlaneGeometry(...size), material);
    card.position.set(...position);
    card.lookAt(0,0,0);
    studio.add(card);
    return card;
  });
  const pmrem = new THREE.PMREMGenerator(renderer);
  const reflections = pmrem.fromScene(studio, .055, .10, 20, { size: 128 });
  pmrem.dispose();
  for (const { geometry, material } of cards) {
    geometry.dispose();
    material.dispose();
  }
  return reflections;
}

export function prepareClickLighting(scene, renderer) {
  const environment = makeStudioReflections(renderer);
  scene.environment = environment.texture;
  scene.environmentRotation.y = -.26;

  const key = light(scene, "#fff8f0", 1.88, [-3.25, -5.6, 5.3]);
  const filterableShadows = renderer.extensions.has("EXT_color_buffer_float");
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = filterableShadows ? THREE.VSMShadowMap : THREE.PCFShadowMap;
  key.castShadow = true;
  key.shadow.mapSize.set(1536, 1536);
  key.shadow.camera.left = key.shadow.camera.bottom = -4.2;
  key.shadow.camera.right = key.shadow.camera.top = 4.2;
  key.shadow.camera.far = 17;
  key.shadow.normalBias = .007;
  key.shadow.bias = -.00022;
  key.shadow.radius = filterableShadows ? 6.5 : 8;
  key.shadow.blurSamples = 12;
  key.shadow.intensity = .55;

  const fill = light(scene, "#f1f2f3", .26, [4, -4.6, -2.5]);
  const rim = light(scene, "#f0f4fa", .92, [3.6, 2.7, 4.6]);
  const room = new THREE.HemisphereLight("#f3f2ef", "#c1bdb8", .29);
  const accent = new THREE.SpotLight("#fff4e9", 0, 10, .64, .89, 2);
  accent.position.set(-1.90, -2.25, 2.85);
  accent.target.position.set(.10, -.31, .02);
  const rake = new THREE.SpotLight("#f4f6fb", 0, 8, .52, .94, 2);
  rake.position.set(1.75, 1.40, 2.75);
  rake.target.position.set(.03, -.21, .03);
  scene.add(room, accent, accent.target, rake, rake.target);

  let board;
  return {
    update(mosaic) {
      if (board === mosaic) return;
      board = mosaic;
      // Uma fonte larga e oblíqua dá gradação às faces brancas coplanares do mosaico.
      // O recorte e o preenchimento baixo mantêm legíveis as peças no lado oposto.
      renderer.toneMappingExposure = mosaic ? 1.26 : 1.23;
      scene.environmentIntensity = mosaic ? .48 : .62;
      key.intensity = mosaic ? .92 : 1.88;
      key.color.set(mosaic ? "#fafafa" : "#fff8f0");
      rim.intensity = mosaic ? .71 : 1.09;
      room.intensity = mosaic ? .32 : .29;
      fill.intensity = mosaic ? .22 : .26;
      accent.intensity = mosaic ? 18.5 : 23;
      accent.color.set(mosaic ? "#fdfbf7" : "#fff4e9");
      accent.position.set(...(mosaic ? [-1.8, -2.6, 2.3] : [-1.90, -2.25, 2.85]));
      accent.target.position.set(...(mosaic ? [-.45, 0, .40] : [.10, -.31, .02]));
      accent.angle = mosaic ? .93 : .64;
      rake.intensity = mosaic ? 8 : 19;
      rake.position.set(...(mosaic ? [2.90, -3.50, -2.55] : [1.75, 1.40, 2.75]));
      rake.target.position.set(...(mosaic ? [.5, 0, -.28] : [.03, -.21, .03]));
      rake.angle = mosaic ? .93 : .52;
      rake.distance = mosaic ? 12 : 8;
    },
    dispose() {
      scene.environment = null;
      environment.dispose();
      key.shadow.dispose();
    },
  };
}
