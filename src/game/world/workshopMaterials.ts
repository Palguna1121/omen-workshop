import { Vector4, type Mesh, type MeshStandardMaterial, type Object3D, type Texture } from "three";
import type { RenderProfile } from "./renderProfile";

// Rect in bottom-up texture UV, tangent response, roughness response, tiling.
// Packed normal XY + roughness share one mip chain and one texture lookup.
const finishes = {
  paving:  [0,.5,.5, .87,.81,1],
  timber:  [.5,.5,.5, .67,.49,1],
  plaster: [0,0,.5, .63,.48,1],
  stone:   [0,0,.5, .92,.57,1.5],
  roof:    [.5,.25,.25, .95,.57,1],
  cloth:   [.75,.25,.25, .67,.43,1],
  steel:   [.5,0,.25, .76,.58,1],
  oak:     [.75,0,.25, .59,.5,1],
  soil:    [0,0,.5, 1.14,.45,2],
} as const;
export type Finish = keyof typeof finishes;

export function textureTier(profile: RenderProfile, tier: string, limited: boolean, maxSize:number, prefer4k = false) {
  if (profile!=="full" || tier==="low" || maxSize<1024) return 0;
  if (prefer4k && maxSize>=4096) return 4096;
  if (limited || maxSize<2048) return 1024;
  if (tier==="high" && maxSize>=4096) return 4096;
  return 2048;
}

export function finishFor(color:string, metalness:number, map?:Texture|null): Finish | undefined {
  if (map) {
    if (map.name.startsWith("planks-")) return "timber";
    if (map.name.startsWith("rug-") || map.name==="banner") return "cloth";
    if (map.name==="stonewall") return "stone";
    if (map.name==="stucco") return "plaster";
    if (map.name==="carved") return "oak";
    if (map.name==="roof" || map.name==="paving") return map.name;
    return;
  }
  if (metalness>=.12) return "steel";
  switch (color) {
    case "#3f271d": case "#6e4430": case "#9a6440": case "#c08a5a":
    case "#8a5634": case "#b88a5c": case "#c28a55": case "#c69a62": return "oak";
    case "#3a3946": case "#6d6b7a": case "#17141e": case "#2b2633": case "#16131d": return "steel";
    case "#e9d8c0": case "#efe1c8": case "#d8c4a6": case "#d2962c":
    case "#b23a3a": case "#2e3561": case "#2a2433": return "cloth";
    case "#8b7676": case "#5b4a52": case "#b39f98": return "stone";
    case "#4a3329": case "#38552f": return "soil";
    case "#7a2c36": case "#b0603f": case "#8a4632": return "plaster";
  }
}

const sampling = /* glsl */ `
  vec2 omUv = vNormalMapUv * omResponse.z;
  vec2 omDx = dFdx(omUv), omDy = dFdy(omUv);
  float omFade = 1. - smoothstep(.021,.071,max(length(omDx),length(omDy)));
  float roughnessFactor = clamp(roughness,.11,.99);
  vec2 omSlope = vec2(0.);
  // No texture fetch if the relief is already fully faded. Compute gradients
  // before the branch, so distant or grazing triangles do not shimmer.
  if (omFade > 0.) {
    vec2 omCoord = omTile.xy + omTile.zw * ((1. + 62. * fract(omUv)) / 64.);
    vec2 omStep = omTile.zw * (62./64.);
    vec3 omRelief = textureGrad(normalMap,omCoord,omDx*omStep,omDy*omStep).rgb;
    omSlope = (omRelief.rb * 2. - 1.) * omResponse.x * omFade;
    float omWear = (omRelief.g-.5) * omFade;
    roughnessFactor = clamp(roughness + omWear*omResponse.y,.11,.99);
    diffuseColor.rgb *= 1. - .27*omWear - .16*dot(omSlope,omSlope);
  }
`;

// Install only on explicitly tagged environment materials. The player, moving
// vehicles, holograms, screens, alpha-tested spreads and hand-authored maps stay intact.
export type ReliefBinding = (() => void) & { replace: (atlas: Texture) => void };

export function installWorkshopAtlas(root:Object3D, atlas:Texture): ReliefBinding {
  const restore = new Map<MeshStandardMaterial,()=>void>();
  root.traverse(node=>{
    const mesh=node as Mesh;
    if (!mesh.isMesh || !mesh.geometry.attributes.uv || Array.isArray(mesh.material)) return;
    const m=mesh.material as MeshStandardMaterial;
    const key=m.userData?.workshopFinish as Finish | undefined;
    if (!key || !m.isMeshStandardMaterial || m.transparent || m.alphaTest || m.normalMap ||
      m.roughnessMap || m.bumpMap || m.flatShading || restore.has(m)) return;
    const [x,y,w,slope,wear,scale]=finishes[key];
    const tile = new Vector4(x,y,w,w);
    const response = new Vector4(slope,wear,scale,Number(Boolean(m.userData.workshopProject)));
    const compile=m.onBeforeCompile, cache=m.customProgramCacheKey;
    const prior=cache.call(m);
    m.normalMap=atlas;
    m.roughnessMap=atlas;
    m.customProgramCacheKey=()=>prior+"|workshop-relief-v2";
    m.onBeforeCompile=function(shader,renderer) {
      compile.call(this,shader,renderer);
      // A budget Lambert clone can briefly inherit the hook during a preset change.
      if (!shader.fragmentShader.includes("#include <roughnessmap_fragment>")) return;
      shader.uniforms.omTile={value:tile};
      shader.uniforms.omResponse={value:response};
      shader.vertexShader = "uniform vec4 omResponse;\n"+shader.vertexShader.replace("#include <uv_vertex>",`
        #include <uv_vertex>
        // Palette UVs on the kit only encode colour. Project in object space
        // before instancing instead, so manufactured props keep their grain.
        if (omResponse.w>.5) {
          vNormalMapUv=vec2(position.x+.63*position.z,position.y+.49*position.z);
        }
      `);
      shader.fragmentShader="uniform vec4 omTile, omResponse;\n"+shader.fragmentShader
        .replace("#include <roughnessmap_fragment>",sampling)
        .replace("#include <normal_fragment_maps>","if (omFade > 0.) normal = normalize(tbn * normalize(vec3(omSlope,1.)));");
    };
    m.needsUpdate=true;
    restore.set(m,()=>{
      m.onBeforeCompile=compile; m.customProgramCacheKey=cache;
      m.normalMap=null; m.roughnessMap=null;
      m.needsUpdate=true;
    });
  });
  return Object.assign(
    () => { for (const undo of restore.values()) undo(); restore.clear(); },
    {
      // Same texture class/UV channel: switching size is a uniform change,
      // not a shader rebuild or loss of relief while the new file loads.
      replace(next: Texture) {
        for (const m of restore.keys()) {
          m.normalMap = next;
          m.roughnessMap = next;
        }
      },
    },
  );
}
