import {
  MeshBasicMaterial,
  MeshLambertMaterial,
  ShaderChunk,
  type Group,
  type Material,
  type Mesh,
  type MeshStandardMaterial,
} from "three";
import type { RenderProfile } from "./renderProfile";

// Three r186 memanggil BRDF setiap lentera walaupun kontribusinya nol.
// Pertahankan shader asli (termasuk shadow) di dalam radius, lewatkan
// perhitungan hanya di luar jangkauan. Bila pola Three berubah, no-op.
const rangedLights = ShaderChunk.lights_fragment_begin.replace(
  /(getPointLightInfo\(\s*pointLight,\s*geometryPosition,\s*directLight\s*\);[\s\S]*?RE_Direct\(\s*directLight,[^;]*?\);)/,
  `{
    vec3 omLightOffset = pointLight.position - geometryPosition;
    if (pointLight.distance <= 0.0 || dot(omLightOffset, omLightOffset) < pointLight.distance * pointLight.distance) {
      $1
    }
  }`,
);
const prepared = new WeakSet<MeshStandardMaterial>();

function prepareLights(material: MeshStandardMaterial) {
  if (prepared.has(material) || rangedLights === ShaderChunk.lights_fragment_begin) return;
  prepared.add(material);
  const compile = material.onBeforeCompile;
  const key = material.customProgramCacheKey();
  material.onBeforeCompile = function (shader, renderer) {
    compile.call(this, shader, renderer);
    shader.fragmentShader = shader.fragmentShader.replace("#include <lights_fragment_begin>", rangedLights);
  };
  material.customProgramCacheKey = () => key + "|omen-local-lights-v1";
  material.needsUpdate = true;
}

// SwiftShader/llvmpipe mengeksekusi shader di CPU. Perkirakan pencahayaan
// senja dan semburat lentera sekali per vertex, bukan BRDF per lampu/piksel.
// Normal tetap mengikuti rotasi objek dan setiap instance tanaman.
const vertexLight = /* glsl */ `
  #include <project_vertex>
  vec3 omN = normal;
  #ifdef USE_INSTANCING
    omN = mat3(instanceMatrix) * omN;
  #endif
  omN = normalize((normalMatrix * omN) * mat3(viewMatrix));
  vec3 omP = cameraPosition + mvPosition.xyz * mat3(viewMatrix);
  float omSun = max(dot(omN, normalize(vec3(-0.72, 0.42, -0.55))), 0.0);
  float omFill = max(dot(omN, normalize(vec3(26., 16., 34.))), 0.0);
  vec3 omLamp = omP - vec3(0., 2.7, 1.9);
  vOmenLight = vec3(0.245, 0.165, 0.265) + vec3(0.065, 0.045, 0.095) * omN.y
    + vec3(0.76, 0.29, 0.09) * omSun + vec3(0.35, 0.195, 0.095) * omFill
    + vec3(0.68, 0.34, 0.10) / (1.0 + 0.16 * dot(omLamp, omLamp));
`;

function affordableMaterial(source: MeshStandardMaterial, profile: RenderProfile) {
  const common = {
    color: source.color,
    map: source.map,
    vertexColors: source.vertexColors,
    alphaMap: source.alphaMap,
    alphaTest: source.alphaTest,
    side: source.side,
    transparent: source.transparent,
    opacity: source.opacity,
    depthWrite: source.depthWrite,
    toneMapped: source.toneMapped,
    fog: source.fog,
  };
  if (profile === "light") {
    const diffuse = new MeshLambertMaterial({
      ...common, emissive: source.emissive, emissiveIntensity: source.emissiveIntensity,
    });
    diffuse.onBeforeCompile = source.onBeforeCompile;
    diffuse.customProgramCacheKey = () => source.customProgramCacheKey();
    return diffuse;
  }
  const baked = new MeshBasicMaterial(common);
  baked.customProgramCacheKey = () => "omen-dusk-vertex-1";
  baked.onBeforeCompile = (shader) => {
    const varying = "varying vec3 vOmenLight;\n";
    shader.vertexShader = varying + shader.vertexShader.replace("#include <project_vertex>", vertexLight);
    shader.fragmentShader = varying + shader.fragmentShader.replace(
      "#include <color_fragment>",
      "#include <color_fragment>\n diffuseColor.rgb *= vOmenLight;",
    );
  };
  return baked;
}

/**
 * Hanya properti dunia: karakter, bahan transparan khusus, neon dan portal
 * tetap memiliki shader sendiri. Preset bisa diganti tanpa memuat ulang aset.
 */
export function applyMaterialBudget(root: Group, profile: RenderProfile) {
  const cache = new Map<MeshStandardMaterial, Material>();
  const originals = new Map<Mesh, MeshStandardMaterial>();
  root.traverse((node) => {
    const mesh = node as Mesh;
    const material = mesh.material as MeshStandardMaterial;
    if (!mesh.isMesh || !material?.isMeshStandardMaterial || material.transparent) return;
    // Sekali per bahan, sebelum pemasangan atlas dan pembuatan salinan hemat.
    prepareLights(material);
    if (profile === "full") return;
    // Pertahankan pantulan pada logam/glossy jarak dekat untuk GPU normal.
    if (profile === "light" && (material.metalness > 0.2 || material.roughness < 0.5)) return;
    const replacement = cache.get(material) ?? affordableMaterial(material, profile);
    cache.set(material, replacement);
    originals.set(mesh, material);
    mesh.material = replacement;
  });
  return () => {
    originals.forEach((material, mesh) => {
      if (mesh.material === cache.get(material)) mesh.material = material;
    });
    cache.forEach((material) => material.dispose());
  };
}
