import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { BackSide, Color, Mesh, ShaderMaterial } from "three";
import { useGameStore } from "@/store/gameStore";
import { SUN_VISUAL, sky } from "./environment";
import { useRenderProfile, type RenderProfile } from "./renderProfile";

const skyNoiseGLSL = /* glsl */ `
float hash12(vec2 p){
  vec3 q = fract(p.xyx * vec3(0.1031, 0.1030, 0.0973));
  q += dot(q, q.yzx + 31.32);
  return fract((q.x + q.y) * q.z);
}
float vnoise(vec2 p){
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash12(i), hash12(i + vec2(1,0)), f.x),
             mix(hash12(i + vec2(0,1)), hash12(i + vec2(1,1)), f.x), f.y);
}
float fbm(vec2 p){
  float v = 0.0, a = 0.5;
  for (int i = 0; i < 5; i++) { v += a * vnoise(p); p = mat2(1.78,1.02,-1.02,1.78)*p + 8.42; a *= 0.5; }
  return v;
}`;

// Preserve the existing Portal's noise; only the sky uses the new cloud pattern.
export const noiseGLSL = skyNoiseGLSL
  .replace(/float hash12\(vec2 p\)\{[\s\S]*?\n\}/, "float hash12(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453); }")
  .replace("p = mat2(1.78,1.02,-1.02,1.78)*p + 8.42;", "p *= 2.03;");

// Uniform waktu dibagi semua material langit; dimutasi di useFrame (level modul).
const skyTime = { value: 0 };

export function createSkyMaterial(profile: RenderProfile = "full") {
  return new ShaderMaterial({
    side: BackSide,
    depthWrite: false,
    // p.xyww menempatkan langit di far plane. Uji kedalaman setelah objek
    // padat supaya piksel tertutup dinding tidak perlu menghitung awan.
    depthTest: true,
    fog: false,
    uniforms: {
      uTime: skyTime,
      uSun: { value: SUN_VISUAL.clone() },
      uZenith: { value: new Color(sky.zenith) },
      uUpper: { value: new Color(sky.upper) },
      uHorizon: { value: new Color(sky.horizon) },
      uHorizonSun: { value: new Color(sky.horizonSun) },
      uSunColor: { value: new Color(sky.sun) },
      uCloudLit: { value: new Color(sky.cloudLit) },
      uCloudDark: { value: new Color(sky.cloudDark) },
    },
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        gl_Position = p.xyww;
      }`,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uSun, uZenith, uUpper, uHorizon, uHorizonSun, uSunColor, uCloudLit, uCloudDark;
      varying vec3 vDir;
      ${skyNoiseGLSL.replace("i < 5", profile === "software" ? "i < 1" : profile === "light" ? "i < 3" : "i < 5")}
      void main() {
        vec3 d = normalize(vDir);
        float h = d.y;
        float sunDot = dot(d, uSun);
        float s = max(sunDot, 0.0);
        float az = dot(normalize(d.xz + 1e-5), normalize(uSun.xz)) * 0.5 + 0.5;
        vec3 horizon = mix(uHorizon, uHorizonSun, pow(az, 3.0));
        vec3 col = mix(horizon, uUpper, smoothstep(0.0, 0.3, h));
        col = mix(col, uZenith, smoothstep(0.26, 0.85, h));
        col = mix(col, horizon * 0.75, 1.0 - smoothstep(-0.2, 0.0, h));
        col += uSunColor * (pow(s, 5.0) * 0.24 + pow(s, 45.0) * 0.58);
        col += uSunColor * smoothstep(0.99955, 0.99974, sunDot) * 6.4;
        if (h > -0.015) {
          vec2 drift = vec2(uTime * 0.008, -uTime * 0.003);
          vec2 uv = d.xz / (max(h, 0.0) + 0.14);
          vec2 layer = uv * vec2(1.0, 1.38) + drift;
          float field = fbm(layer);
          float band = smoothstep(0.005, 0.13, h) * (1.0 - smoothstep(0.61, 0.91, h));
          float cover = smoothstep(0.36, 0.63, field) * band;
          float gap = 1.0 - smoothstep(0.32, 0.48, field);
          float lit = pow(s, 5.0) * 0.79 + 0.14;
          float rim = smoothstep(0.35, 0.48, field) - smoothstep(0.49, 0.60, field);
          ${profile === "full" ? `float upperSheet = vnoise(uv * vec2(4.4, 0.68) - drift * 0.68);
          col = mix(col, uCloudLit, smoothstep(0.51, 0.77, upperSheet) * band * (0.11 + pow(s, 7.0) * 0.24));
          float backField = vnoise(layer + normalize(uSun.xz) * 0.16);
          lit *= 0.60 + 0.60 * clamp((backField - field) * 3.0 + 0.55, 0.0, 1.0);` : ""}
          vec3 cloud = mix(uCloudDark * (0.7 + field * 0.42), uCloudLit, lit);
          cloud += uSunColor * pow(s, 6.0) * rim * 0.54;
          col = mix(col, cloud, cover * 0.98);
          col += uSunColor * pow(s, 19.0) * gap * exp(-max(h, 0.0) * 5.2) * 0.17;
        }
        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}

/** Kubah langit sunset yang mengikuti kamera. */
export function SkyDome({ follow = true }: { follow?: boolean }) {
  const mesh = useRef<Mesh>(null);
  const profile = useRenderProfile();
  const material = useMemo(() => createSkyMaterial(profile), [profile]);
  useEffect(() => () => material.dispose(), [material]);
  useFrame(({ camera, clock }) => {
    if (follow && !useGameStore.getState().reducedMotion) skyTime.value = clock.elapsedTime;
    if (follow && mesh.current) mesh.current.position.copy(camera.position);
  });
  return (
    <mesh ref={mesh} material={material} renderOrder={10} frustumCulled={false}>
      <sphereGeometry args={[500, 32, 16]} />
    </mesh>
  );
}
