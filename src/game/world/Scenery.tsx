import { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import {
  BufferAttribute,
  BufferGeometry,
  RingGeometry,
  Color,
  DoubleSide,
  DynamicDrawUsage,
  InstancedMesh,
  Matrix4,
  MeshStandardMaterial,
  PlaneGeometry,
  ShaderMaterial,
  Sphere,
  SphereGeometry,
  Vector3,
} from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { useGameStore } from "@/store/gameStore";
import { useRenderProfile } from "./renderProfile";
import { FOG, PLOT, SEA_LEVEL, SUN_VISUAL, sky } from "./environment";
import { cullStaticInstances, KitInstances, type KitItem, type KitName } from "./Kit";
import { glow, palette, surface } from "./palette";
import { StaticBatch } from "./StaticBatch";

function hash(x: number, y: number) {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return s - Math.floor(s);
}
function noise(x: number, y: number) {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const a = hash(ix, iy);
  const b = hash(ix + 1, iy);
  const c = hash(ix, iy + 1);
  const d = hash(ix + 1, iy + 1);
  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}
function fbm(x: number, y: number) {
  let v = 0;
  let a = 0.5;
  for (let i = 0; i < 4; i++) {
    v += a * noise(x, y);
    x *= 2.03;
    y *= 2.03;
    a *= 0.5;
  }
  return v;
}

const SEA_DIR = { x: -0.86, z: -0.5 };
const BACK_DIR = { x: 0.35, z: -0.94 };

/** Tinggi lanskap: plateau plot, bukit di belakang, lembah depan, pantai ke arah matahari. */
export function terrainHeight(x: number, z: number) {
  const ox = x - PLOT.x;
  const oz = z - PLOT.z;
  const dx = Math.max(Math.abs(ox) - PLOT.halfX, 0);
  const dz = Math.max(Math.abs(oz) - PLOT.halfZ, 0);
  const d = Math.hypot(dx, dz);
  const len = Math.hypot(ox, oz) || 1;
  const nx = ox / len;
  const nz = oz / len;
  const wSea = Math.max(0, nx * SEA_DIR.x + nz * SEA_DIR.z);
  const wBack = Math.max(0, nx * BACK_DIR.x + nz * BACK_DIR.z);
  const n = fbm(x * 0.025, z * 0.025);
  let target = -21 + (n - 0.5) * 10;
  target += (24 + n * 26) * Math.pow(wBack, 1.4);
  target = target + (-36 - target) * Math.pow(wSea, 1.1);
  // Lereng landai dulu (taman di bawah tembok), lalu turun ke lembah/laut.
  const t = 1 - Math.exp(-((d / 13) ** 2));
  return -0.35 + (target + 0.35) * t + (n - 0.5) * 6 * t;
}

// Mesh rapat di sekitar plot, lalu 6 m dan 12 m jauh di kabut. Semua
// bidang memakai sumbu yang sama: tak ada retakan di batas resolusi.
const positive = [
  ...Array.from({ length: 20 }, (_, i) => 4 * (i + 1)),
  ...Array.from({ length: 16 }, (_, i) => 80 + 6 * (i + 1)),
  ...Array.from({ length: 17 }, (_, i) => 176 + 12 * (i + 1)),
];
const sparse = positive.filter((distance, i) =>
  distance <= 32 || (distance <= 80 ? i % 3 === 1 : i % 4 === 0) || i === positive.length - 1,
);

function makeLandscape(software: boolean) {
  const distances = software ? sparse : positive;
  const axis = [...distances.map(x => -x).reverse(), 0, ...distances];
  const width = axis.length;
  const g = new PlaneGeometry(760, 760, width - 1, width - 1);
  g.deleteAttribute("uv");
  const pos = g.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const grass = new Color("#2c4a31");
  const grassLight = new Color("#4f6f37");
  const rock = new Color("#5b4552");
  const sand = new Color("#c8916e");
  const c = new Color();
  for (let i = 0; i < pos.count; i++) {
    const x = axis[i % width];
    const z = axis[Math.floor(i / width)];
    const y = terrainHeight(x, z);
    pos.setXYZ(i, x, y, z);
    const slope = Math.abs(terrainHeight(x + 1.5, z) - y) + Math.abs(terrainHeight(x, z + 1.5) - y);
    c.copy(grass).lerp(grassLight, noise(x * 0.08, z * 0.08) * 0.7);
    if (slope > 2.2) c.lerp(rock, Math.min((slope - 2.2) / 2, 1));
    if (y < SEA_LEVEL + 2.5) c.lerp(sand, Math.min((SEA_LEVEL + 2.5 - y) / 2.5, 1));
    c.toArray(colors, i * 3);
  }
  g.setAttribute("color", new BufferAttribute(colors, 3));
  g.computeVertexNormals();
  // Permukaan laut opak; hanya sisakan segitiga yang menyentuh pantai/daratan.
  const index = g.index!.array;
  const land: number[] = [];
  for (let i = 0; i < index.length; i += 3) {
    const a = index[i], b = index[i + 1], d = index[i + 2];
    if (Math.max(pos.getY(a), pos.getY(b), pos.getY(d)) >= SEA_LEVEL) land.push(a, b, d);
  }
  g.setIndex(land);

  // Ikuti dua segitiga tiap sel PlaneGeometry, bukan tinggi noise ideal.
  // Pohon dan lampu jauh tetap menapak walau resolusi grid berubah.
  function heightAt(x: number, z: number) {
    const ix = axis.findIndex(t => t >= x) - 1;
    const iz = axis.findIndex(t => t >= z) - 1;
    if (ix < 0 || iz < 0) return terrainHeight(x, z);
    const u = (x - axis[ix]) / (axis[ix + 1] - axis[ix]);
    const v = (z - axis[iz]) / (axis[iz + 1] - axis[iz]);
    const a = iz * width + ix;
    const b = pos.getY(a + width), d = pos.getY(a + 1);
    return u + v <= 1
      ? (1 - u - v) * pos.getY(a) + v * b + u * d
      : (u + v - 1) * pos.getY(a + width + 1) + (1 - u) * b + (1 - v) * d;
  }
  return { geometry: g, heightAt };
}

type HeightAt = (x: number, z: number) => number;

function Terrain() {
  const software = useRenderProfile() === "software";
  const { geometry, heightAt } = useMemo(() => makeLandscape(software), [software]);
  const material = useMemo(
    () => new MeshStandardMaterial({ vertexColors: true, roughness: 1 }),
    [],
  );
  return (
    <>
      {/* Gambar latar setelah bangunan agar early-Z menolak piksel tertutup. */}
      <mesh geometry={geometry} material={material} renderOrder={2} position={[0, -0.02, 0]} receiveShadow />
      <Jungle heightAt={heightAt} />
      <TownLights heightAt={heightAt} />
    </>
  );
}

const seaTime = { value: 0 };

function Sea() {
  const profile = useRenderProfile();
  const material = useMemo(
    () =>
      new ShaderMaterial({
        fog: false,
        uniforms: {
          uTime: seaTime,
          uSun: { value: SUN_VISUAL.clone() },
          uDeep: { value: new Color("#0e2634") },
          uMid: { value: new Color("#537784") },
          uHorizon: { value: new Color(sky.horizon) },
          uHorizonSun: { value: new Color(sky.horizonSun) },
          uSunColor: { value: new Color(sky.sun) },
        },
        vertexShader: /* glsl */ `
          uniform float uTime;
          varying vec3 vWorld;
          void main() {
            vec4 w = modelMatrix * vec4(position, 1.0);
            ${profile === "software" ? "" : `float ease = 1.0 - smoothstep(300.0, 680.0, length(w.xz));
            w.y += ease * (sin(dot(w.xz, vec2(0.046, 0.085)) - uTime * 0.72) * 0.34
              + sin(dot(w.xz, vec2(-0.093, 0.059)) - uTime * 1.13) * 0.18);`}
            vWorld = w.xyz;
            gl_Position = projectionMatrix * viewMatrix * w;
          }`,
        fragmentShader: /* glsl */ `
          uniform float uTime;
          uniform vec3 uSun, uDeep, uMid, uHorizon, uHorizonSun, uSunColor;
          varying vec3 vWorld;
          // Derivative-faded short waves preserve highlights without subpixel shimmer.
          vec2 slope(vec2 p, vec2 k, float time, float strength) {
            float phase = dot(p, k) - time;
            return k * (cos(phase) * strength * (1.0 - smoothstep(0.78, 2.4, fwidth(phase))));
          }
          void main() {
            vec3 viewDir = normalize(cameraPosition - vWorld);
            float dist = length(vWorld.xz - cameraPosition.xz);
            vec2 p = vWorld.xz;
            float t = uTime;
            vec2 grad = slope(p, vec2(0.13,0.19), t*1.08, 0.32)
                      + slope(p, vec2(-0.26,0.14), t*1.47, 0.23)
                      + slope(p, vec2(0.36,0.51), t*1.81, 0.11);
            ${profile !== "software" ? `grad += slope(p, vec2(-0.72,0.32), t*2.16, 0.063)
                                                   + slope(p, vec2(0.31,0.88), t*2.69, 0.043);` : ""}
            ${profile === "full" ? `grad += slope(p, vec2(1.45,1.01), t*3.17, 0.032)
                                               + slope(p, vec2(-0.66,2.19), t*3.81, 0.024)
                                               + slope(p, vec2(2.86,1.67), t*4.24, 0.012);` : ""}
            vec3 n = normalize(vec3(-grad.x, 1.0, -grad.y));
            vec3 reflected = reflect(-viewDir,n);
            vec3 planar = normalize(vec3(reflected.x, 0.0, reflected.z) + vec3(1e-5));
            float az = dot(planar, normalize(vec3(uSun.x, 0.0, uSun.z))) * 0.5 + 0.5;
            vec3 horizon = mix(uHorizon, uHorizonSun, pow(az, 3.0));
            float fresnel = 0.02 + 0.98 * pow(clamp(1.0 - dot(viewDir,n),0.0,1.0), 5.0);
            vec3 col = mix(uDeep, uMid, 0.28 + n.x * 0.7 + n.z * 0.6);
            vec3 ambientReflection = mix(horizon, uMid, smoothstep(0.015, 0.36, reflected.y));
            col = mix(col, ambientReflection, min(1.0, fresnel * 1.45));
            float sunDot = max(dot(reflected,uSun),0.0);
            col += uSunColor * (pow(sunDot, 46.0) * 0.28 + pow(sunDot, 140.0) * 1.85);
            col = mix(col, horizon * 0.86, smoothstep(215.0, 770.0, dist));
            gl_FragColor = vec4(col, 1.0);
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
          }`,
      }),
    [profile],
  );
  useEffect(() => () => material.dispose(), [material]);
  useFrame(({ clock }) => {
    if (!useGameStore.getState().reducedMotion) seaTime.value = clock.elapsedTime;
  });
  const geometry = useMemo(() => {
    // One draw: tightly spaced terrain-facing rings, wide rings at the horizon.
    const slices = profile === "software" ? 36 : 64;
    const rings = profile === "software" ? 1 : 15;
    const g = new RingGeometry(.02, 900, slices, rings);
    const pos = g.attributes.position;
    for (let row = 0; row <= rings; row++) {
      const raw = .02 + (900 - .02) * row / rings;
      const radius = .02 + (900 - .02) * (row / rings) ** 2.5;
      const k = radius / raw;
      for (let col = 0; col <= slices; col++) {
        const i = row * (slices + 1) + col;
        pos.setXY(i, pos.getX(i) * k, pos.getY(i) * k);
      }
    }
    g.rotateX(-Math.PI / 2);
    return g;
  }, [profile]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  return <mesh geometry={geometry} material={material} renderOrder={5} position={[0, SEA_LEVEL, 0]} />;
}

function scatter(
  heightAt: HeightAt,
  count: number,
  seed: number,
  accept: (x: number, z: number, h: number) => boolean,
  radius: [number, number],
) {
  const points: [number, number, number][] = [];
  let i = 0;
  while (points.length < count && i < count * 40) {
    i++;
    const a = hash(seed + i, i * 0.37) * Math.PI * 2;
    const r = radius[0] + hash(i * 1.7, seed) * (radius[1] - radius[0]);
    const x = PLOT.x + Math.cos(a) * r;
    const z = PLOT.z + Math.sin(a) * r;
    const h = terrainHeight(x, z);
    if (accept(x, z, h)) points.push([x, heightAt(x, z), z]);
  }
  return points;
}

const jungleKinds: KitName[] = ["palm_tall", "tree_round", "palm_bend", "tree_oak", "palm_tall", "tree_round"];

/** Hutan tropis jauh dari pohon kit; tanpa bayangan, satu draw call per jenis bagian. */
function Jungle({ heightAt }: { heightAt: HeightAt }) {
  const profile = useRenderProfile();
  const groups = useMemo(() => {
    const points = scatter(
      heightAt,
      520,
      3,
      (x, z, h) => {
        const dx = Math.max(Math.abs(x - PLOT.x) - PLOT.halfX, 0);
        const dz = Math.max(Math.abs(z - PLOT.z) - PLOT.halfZ, 0);
        return Math.hypot(dx, dz) > 9 && h > SEA_LEVEL + 3;
      },
      [24, 240],
    );
    const result = new Map<KitName, KitItem[]>();
    points.forEach(([x, y, z], i) => {
      const kind = jungleKinds[Math.floor(hash(i, 21) * jungleKinds.length)];
      const list = result.get(kind) ?? [];
      list.push({ position: [x, y - 0.3, z], rotation: hash(i, 2) * 6.28, scale: 1.2 + hash(i, 9) * 0.9 });
      result.set(kind, list);
    });
    const stride = profile === "software" ? 6 : profile === "light" ? 2 : 1;
    return [...result].map(([name, items]) => [
      name, stride > 1 ? items.filter((_, i) => i % stride === 0) : items,
    ] as const);
  }, [heightAt, profile]);
  return (
    <>
      {groups.map(([name, items]) => (
        <KitInstances
          key={name}
          name={name}
          items={items}
          cullInstances
          castShadow={false}
          receiveShadow={false}
        />
      ))}
    </>
  );
}

/** Lampu desa di lembah: memberi rasa ada kehidupan di kejauhan. */
function TownLights({ heightAt }: { heightAt: HeightAt }) {
  const ref = useRef<InstancedMesh>(null);
  const points = useMemo(
    () =>
      scatter(
        heightAt,
        220,
        11,
        (x, z, h) => {
          const ox = x - PLOT.x;
          const oz = z - PLOT.z;
          const front = oz > 10 || ox * SEA_DIR.x + oz * SEA_DIR.z > 20;
          return front && h > SEA_LEVEL + 0.8 && h < -8;
        },
        [30, 220],
      ),
    [heightAt],
  );
  const profile = useRenderProfile();
  const geometry = useMemo(
    () => profile === "software" ? new SphereGeometry(0.35, 4, 2) : new SphereGeometry(0.35, 6, 4),
    [profile],
  );
  useLayoutEffect(() => {
    const mesh = ref.current;
    if (!mesh) return;
    const m = new Matrix4();
    points.forEach(([x, y, z], i) => {
      const s = 0.6 + hash(i, 3) * 0.9;
      m.makeScale(s, s, s).setPosition(x, y + 0.6, z);
      mesh.setMatrixAt(i, m);
    });
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
    return cullStaticInstances(mesh);
  }, [points, geometry]);
  return (
    <instancedMesh
      ref={ref}
      renderOrder={3}
      args={[geometry, glow(palette.amber, 6), points.length]}
    />
  );
}

/** Karst berlapis di cakrawala. Bentuk/pigmen dibangun sekali, satu draw call. */
const karstStacks = [
  [-150, -95, 14, 32, 0.3], [-169, -120, 8, 35, 1.1], [-129, -70, 5, 17, 2],
  [-215, -60, 23, 25, 0.7], [-240, -150, 12, 26, 2.4], [-109, -151, 8, 17, 1.6],
  [-144, -88, 6, 15, 2.1], [-160, -97, 7, 10, 3.1], [-207, -52, 13, 10, 0.9],
  [-226, -65, 10, 14, 2.8], [-243, -145, 8, 12, 0.2], [-115, -147, 3.5, 8, 0.4],
] as const;

function coastKarst(full: boolean) {
  const stone = new Color("#445259");
  const mica = new Color("#8b8f88");
  const dark = new Color("#243137");
  const moss = new Color("#45583b");
  const pigment = new Color();
  const chunks = karstStacks.map(([x,z,r,h,yaw],id) => {
    const geo = new SphereGeometry(1, full ? 19 : 11, full ? 14 : 9);
    const p = geo.attributes.position;
    const colors = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) {
      const vx = p.getX(i), vy = p.getY(i), vz = p.getZ(i);
      const a = Math.atan2(vz, vx);
      const y = (vy + 1) * .5;
      const cracks = fbm(2.4 * vx + id * 3, 2.9 * vz + y * .93);
      const striation = Math.sin(4 * a - y * 1.9 + id) * .11 + Math.sin(9 * a + y * 11 + id) * .037;
      const bulge = 1.0 + .22 * Math.exp(-(((y - .26) * 5.7) ** 2));
      const rad = bulge * (.75 + cracks * .65 + striation) * (1.16 - y * .35);
      const bench = Math.min(.94, y + Math.sin(a + id) * .06 * (1 - Math.abs(vy)));
      p.setXYZ(i, vx * r * rad + (y - .5) * r * .27, bench * h, vz * r * rad * .8);
      const layer = Math.sin(y * 84 + a * 2 + cracks * 8) * .23 + cracks * .48;
      pigment.copy(stone).lerp(mica, Math.max(0,layer));
      if (y < .19) pigment.lerp(dark, (.19 - y) * 4.75);
      if (y > .56) pigment.lerp(moss, Math.min(.9, (y - .56) * 1.7 + Math.max(0, cracks - .58) * .8));
      pigment.toArray(colors, i * 3);
    }
    geo.setAttribute("color", new BufferAttribute(colors,3));
    geo.computeVertexNormals();
    geo.rotateY(yaw);
    geo.translate(x, SEA_LEVEL - 2, z);
    return geo;
  });
  const geometry = mergeGeometries(chunks);
  chunks.forEach((geo) => geo.dispose());
  if (!geometry) throw new Error("Karst tidak dapat digabung");
  geometry.computeBoundingSphere();
  return geometry;
}

function Islands() {
  const profile = useRenderProfile();
  const full = profile === "full";
  const geometry = useMemo(() => coastKarst(full), [full]);
  const stone = useMemo(() => new MeshStandardMaterial({ vertexColors:true, roughness:.91 }), []);
  useEffect(() => () => geometry.dispose(), [geometry]);
  useEffect(() => () => stone.dispose(), [stone]);
  const roof = surface({ color: "#25252d", roughness: 0.88 });
  const wall = surface({ color: "#8b634d", roughness: 0.9 });
  return (
    <group>
      <mesh geometry={geometry} material={stone} renderOrder={3} />
      <group position={[-215.5, SEA_LEVEL + 21, -60]}>
        <StaticBatch castShadow={false} receiveShadow={false}>
          {[0, 1, 2, 3].map((tier) => (
            <group key={tier} position={[0, 2 + tier * 3.2, 0]}>
              <mesh material={wall} position={[0, 0.9, 0]}>
                <boxGeometry args={[5.5 - tier, 2, 5.5 - tier]} />
              </mesh>
              <mesh material={roof} position={[0, 2.2, 0]} rotation={[0, Math.PI / 4, 0]}>
                <coneGeometry args={[(7.4 - tier * 1.2) * 0.75, 1.6, 4]} />
              </mesh>
              <mesh material={glow(palette.amber, 5)} position={[0, 0.9, (5.5 - tier) / 2 + 0.02]}>
                <planeGeometry args={[1.2, 1]} />
              </mesh>
            </group>
          ))}
          <mesh material={roof} position={[0, 16, 0]}>
            <coneGeometry args={[0.4, 4, 6]} />
          </mesh>
        </StaticBatch>
      </group>
    </group>
  );
}

/** Satu siluet kawanan. Ujung sayap menyusul siku saat burung mengepak. */
const flock = Array.from({ length: 7 }, (_, i) => ({
  radius: 60 + hash(i, 2) * 50,
  height: 22 + hash(i, 5) * 14,
  speed: 0.05 + hash(i, 7) * 0.04,
  phase: hash(i, 9) * Math.PI * 2,
}));

function positionBirds(g: BufferGeometry, t: number) {
  const p = g.attributes.position;
  for (let i = 0; i < flock.length; i++) {
    const b = flock[i];
    const a = b.phase + t * b.speed;
    const c = Math.cos(a), s = Math.sin(a);
    const x = -70 + c * b.radius, z = -60 + s * b.radius;
    const y = b.height + Math.sin(t * 0.5 + i) * 2;
    const flap = t * (7 + i * 0.35) + i * 2;
    const elbow = y + 0.12 + Math.sin(flap) * 0.32;
    const tip = y + Math.sin(flap - 0.45) * 0.78;
    const k = 6 * i;
    p.setXYZ(k, x - 1.6 * c + 0.27 * s, tip, z - 1.6 * s - 0.27 * c);
    p.setXYZ(k + 1, x - 0.73 * c - 0.25 * s, elbow, z - 0.73 * s + 0.25 * c);
    p.setXYZ(k + 2, x - 0.4 * s, y, z + 0.4 * c);
    p.setXYZ(k + 3, x + 0.46 * s, y, z - 0.46 * c);
    p.setXYZ(k + 4, x + 0.73 * c - 0.25 * s, elbow, z + 0.73 * s + 0.25 * c);
    p.setXYZ(k + 5, x + 1.6 * c + 0.27 * s, tip, z + 1.6 * s - 0.27 * c);
  }
  p.needsUpdate = true;
}

function Birds() {
  const geometry = useMemo(() => {
    const g = new BufferGeometry();
    g.setAttribute("position", new BufferAttribute(new Float32Array(flock.length * 18), 3).setUsage(DynamicDrawUsage));
    g.setIndex(flock.flatMap((_, i) => [0, 1, 3, 1, 2, 3, 2, 4, 3, 3, 4, 5].map(k => 6 * i + k)));
    g.boundingSphere = new Sphere(new Vector3(-70, 29, -60), 114);
    positionBirds(g, 0); // tetap di angkasa bila reduced-motion aktif sejak awal
    return g;
  }, []);
  useFrame(({ clock }) => {
    if (!useGameStore.getState().reducedMotion) positionBirds(geometry, clock.elapsedTime);
  });
  return <mesh geometry={geometry} material={glow("#2a1c34", 1, DoubleSide)} />;
}

export function Scenery() {
  return (
    <group>
      <Terrain />
      <Sea />
      <Islands />
      <Birds />
    </group>
  );
}

export { FOG };
