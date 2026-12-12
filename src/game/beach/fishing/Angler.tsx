import { useEffect, useMemo } from "react";
import { useFrame } from "@react-three/fiber";
import {
  BoxGeometry, BufferGeometry, Color, ConeGeometry, CylinderGeometry, DoubleSide, DynamicDrawUsage, Float32BufferAttribute,
  Group, Mesh, MeshBasicMaterial, RingGeometry, SphereGeometry, Vector3, type Object3D,
} from "three";
import { useGameStore } from "@/store/gameStore";
import { AnglingRig } from "./anglingRig";
import type { FishingPose, LiveFishing } from "./pose";
import type { Bait, Fish, Rod } from "./angling";

const halfPi = Math.PI / 2;
type Point = [number, number, number];

// Bake small props to a vertex-coloured batch per moving part. One material,
// no textures, no shadows, no new WebGL context or loader.
function batch() {
  const xyz: number[] = [], rgb: number[] = [];
  const c = new Color(), normal = new Vector3();
  const light = new Vector3(0.25, 0.85, 0.45).normalize();
  function paint(geo: BufferGeometry, color: string, pos: Point) {
    const vertex = geo.getAttribute("position"), normals = geo.getAttribute("normal");
    c.set(color);
    const n = geo.index?.count ?? vertex.count;
    for (let i = 0; i < n; i++) {
      const j = geo.index ? geo.index.getX(i) : i;
      const v = 0.83 + normal.fromBufferAttribute(normals, j).dot(light) * 0.25;
      xyz.push(pos[0] + vertex.getX(j), pos[1] + vertex.getY(j), pos[2] + vertex.getZ(j));
      rgb.push(c.r * v, c.g * v, c.b * v);
    }
    geo.dispose();
  }
  return {
    paint,
    sphere(pos: Point, size: Point, color: string, angle = 0) {
      paint(new SphereGeometry(1, 10, 6).scale(...size).rotateZ(angle), color, pos);
    },
    finish() {
      return new BufferGeometry().setAttribute("position", new Float32BufferAttribute(xyz, 3))
        .setAttribute("color", new Float32BufferAttribute(rgb, 3));
    },
  };
}

function handle(rod: Rod) {
  const b = batch();
  const tube = (r: number, len: number) => new CylinderGeometry(r, r, len, 9);
  b.paint(tube(0.035, 0.396).rotateX(halfPi), "#5b3253", [0, 0, -0.045]);
  for (const z of [-0.236, -0.178, -0.12, 0.09, 0.133]) b.paint(tube(0.04, 0.025).rotateX(halfPi), "#f9c377", [0, 0, z]);
  b.paint(tube(0.092, 0.081).rotateZ(halfPi), rod.color, [0.047, -0.05, 0]);
  b.paint(tube(0.069, 0.1).rotateZ(halfPi), "#472450", [0.047, -0.05, 0]);
  b.paint(tube(0.036, 0.12).rotateZ(halfPi), "#ffd78f", [0.047, -0.05, 0]);
  const petals = { bambu: 2, karang: 3, angin: 4, bulan: 5 }[rod.id];
  for (let i = 0; i < petals; i++) {
    const theta = -0.98 + i * (1.96 / (petals - 1));
    const y = 0.073 * Math.cos(theta), z = 0.073 * Math.sin(theta) + 0.21;
    b.paint(new ConeGeometry(0.039, 0.153, 5).rotateX(theta), i % 2 ? rod.color : "#ffce73", [0, y, z]);
  }
  return b.finish();
}

function lure(id: Bait["id"]) {
  const b = batch();
  if (id === "udang") {
    for (let i = 0; i < 4; i++) b.sphere([0, i * 0.028 - 0.04, 0.055 * Math.sin(i)], [0.046, 0.036, 0.039], i % 2 ? "#ff7142" : "#ffb481");
  } else if (id === "mutiara") {
    b.sphere([0, 0, 0], [0.069, 0.069, 0.069], "#53d8ff");
    b.sphere([-0.045, 0.038, 0], [0.027, 0.027, 0.027], "#e5ffff");
  } else {
    b.paint(new BoxGeometry(0.104, 0.093, 0.119).rotateZ(0.33), "#ffbe51", [0, 0, 0]);
    b.sphere([0, 0.038, 0], [0.063, 0.047, 0.069], "#fff0b6", -0.18);
  }
  return b.finish();
}

const palettes: Record<Fish["id"], [string, string]> = {
  badut: ["#ff8236", "#fff3d0"], buntal: ["#bef53f", "#fff8a1"],
  marlin: ["#279be9", "#9dfcff"], pari: ["#4585ee", "#78efff"],
  koi: ["#be69ff", "#ffcbf1"], sungut: ["#8456f0", "#fff27d"],
  kuda: ["#ffb138", "#fff2a4"], arwana: ["#feac36", "#ffe497"],
  naga: ["#ee3140", "#ffb53e"], feniks: ["#ff4548", "#fff283"],
};

function fishBody(id: Fish["id"]) {
  const b = batch();
  const [main, accent] = palettes[id];
  const high = id === "buntal" ? 0.265 : id === "marlin" ? 0.124 : 0.18;
  b.sphere([0.29, 0, 0], [0.301, high, 0.137], main);
  b.sphere([0.29, -high * 0.53, 0], [0.226, high * 0.5, 0.12], "#ffead3");
  for (const sign of [-1, 1]) {
    b.sphere([0.128, high * 0.27, sign * 0.108], [0.047, 0.047, 0.033], "#fffbdf");
    b.sphere([0.115, high * 0.28, sign * 0.129], [0.03, 0.033, 0.022], "#221632");
    b.sphere([0.614, sign * 0.067, 0], [0.131, 0.054, 0.037], accent, sign * 0.66);
    b.sphere([0.364, -0.013, sign * 0.141], [0.113, 0.067, id === "pari" ? 0.172 : 0.038], accent, -0.42);
    if (id === "badut" || id === "koi") b.sphere([0.245, 0, sign * 0.116], [0.052, high * 0.83, 0.034], accent, 0.15);
  }
  const spines = id === "buntal" || id === "naga" ? 6 : 3;
  for (let i = 0; i < spines; i++) {
    const x = 0.21 + i * 0.251 / (spines - 1);
    b.paint(new ConeGeometry(0.052, id === "feniks" ? 0.31 : 0.145, 5).rotateZ(-0.48), accent, [x, high * 0.86, 0]);
  }
  if (id === "marlin") b.paint(new ConeGeometry(0.044, 0.21, 6).rotateZ(halfPi), accent, [-0.076, 0, 0]);
  if (id === "sungut") b.sphere([0, 0.18, 0], [0.069, 0.069, 0.069], accent);
  return b.finish();
}

// A small dynamic tube avoids hardware-dependent 1 px WebGL line widths.
function rodTube(sides: number, segments: number, radius: number, tip: number) {
  const points = new Float32BufferAttribute(new Float32Array((segments + 1) * sides * 3), 3);
  points.setUsage(DynamicDrawUsage);
  const indices: number[] = [], colors: number[] = [];
  const ring = Array.from({ length: sides }, (_, i) => [Math.cos(i * 2 * Math.PI / sides), Math.sin(i * 2 * Math.PI / sides)]);
  for (let s = 0; s <= segments; s++) {
    for (let j = 0; j < sides; j++) {
      const a = s * sides + j, b = s * sides + (j + 1) % sides;
      if (s < segments) indices.push(a, b, a + sides, b, b + sides, a + sides);
      const c = (s % 6 === 0 ? 0.62 : 1.13) * (0.89 + 0.12 * ring[j][1]);
      colors.push(c, c, c);
    }
  }
  const geo = new BufferGeometry().setAttribute("position", points)
    .setAttribute("color", new Float32BufferAttribute(colors, 3)).setIndex(indices);
  const dir = new Vector3(), side = new Vector3(), up = new Vector3();
  return {
    geo,
    reshape(start: Vector3, end: Vector3, sag: number) {
      dir.subVectors(end, start);
      side.set(dir.z, 0, -dir.x);
      if (side.lengthSq() < 0.0001) side.set(1, 0, 0);
      side.normalize();
      up.crossVectors(dir, side).normalize();
      for (let i = 0; i <= segments; i++) {
        const t = i / segments, r = radius + (tip - radius) * t;
        const x = start.x + dir.x * t, z = start.z + dir.z * t;
        const y = start.y + dir.y * t - 4 * sag * t * (1 - t);
        for (let j = 0; j < sides; j++) {
          const a = ring[j][0] * r, b = ring[j][1] * r;
          points.setXYZ(i * sides + j, x + side.x * a + up.x * b, y + up.y * b, z + side.z * a + up.z * b);
        }
      }
      points.needsUpdate = true;
    },
  };
}

function buildTackle() {
  const stage = new Group();
  const mat = new MeshBasicMaterial({ vertexColors: true, toneMapped: false, side: DoubleSide });
  const shaftMat = mat.clone(), shadowMat = new MeshBasicMaterial({ color: "#21455d", toneMapped: false });
  const part = (geometry: BufferGeometry, material = mat) => {
    const mesh = new Mesh(geometry, material);
    mesh.frustumCulled = false;
    stage.add(mesh);
    return mesh;
  };
  const shaft = rodTube(7, 24, 0.03, 0.013), line = rodTube(4, 14, 0.008, 0.006);
  part(shaft.geo, shaftMat);
  part(line.geo);
  const handleBatch = part(new BufferGeometry()), bait = part(new BufferGeometry()), fish = part(new BufferGeometry());
  let rodId: Rod["id"] | undefined, baitId: Bait["id"] | undefined, fishId: Fish["id"] | undefined;
  const reel = batch();
  reel.paint(new BoxGeometry(0.03, 0.061, 0.02), "#e6a448", [0.112, 0.023, 0]);
  reel.sphere([0.137, 0.047, 0], [0.047, 0.025, 0.027], "#ffeeae");
  const crank = part(reel.finish());
  const bob = batch();
  bob.sphere([0, 0, 0], [0.091, 0.094, 0.091], "#fff8d0");
  bob.sphere([0, 0.04, 0], [0.091, 0.082, 0.091], "#ff4a27");
  bob.paint(new CylinderGeometry(0.015, 0.019, 0.1, 6), "#ffe78e", [0, 0.143, 0]);
  const bobber = part(bob.finish());
  const rings = batch();
  rings.paint(new RingGeometry(0.22, 0.248, 28).rotateX(-halfPi), "#bafaff", [0, 0, 0]);
  rings.paint(new RingGeometry(0.363, 0.382, 28).rotateX(-halfPi), "#87eadd", [0, 0, 0]);
  const ripple = part(rings.finish());
  const drops = batch();
  for (let j = 0; j < 9; j++) {
    const a = j * 2 * Math.PI / 9;
    drops.sphere([0.34 * Math.cos(a), (j % 3) * 0.096, 0.34 * Math.sin(a)], [0.031, 0.068, 0.03], "#d3fffa");
  }
  const spray = part(drops.finish());
  const alarm = batch();
  alarm.paint(new ConeGeometry(0.107, 0.29, 6).rotateZ(Math.PI), "#ffdb43", [0, 0.213, 0]);
  alarm.sphere([0, 0, 0], [0.057, 0.057, 0.057], "#fffadc");
  const bang = part(alarm.finish());
  const anchor = new Vector3();
  let time = 0;
  return {
    stage,
    animate(rig: AnglingRig, pose: FishingPose, dt: number, reduced: boolean) {
      if (!pose.paused && !reduced) time += Math.min(dt, 0.08);
      if (rodId !== pose.rod.id) {
        handleBatch.geometry.dispose();
        handleBatch.geometry = handle(pose.rod);
        rodId = pose.rod.id;
        shaftMat.color.set(pose.rod.color);
      }
      if (baitId !== pose.bait.id) {
        bait.geometry.dispose();
        bait.geometry = lure(pose.bait.id);
        baitId = pose.bait.id;
      }
      if (pose.fish && fishId !== pose.fish.id) {
        fish.geometry.dispose();
        fish.geometry = fishBody(pose.fish.id);
        fishId = pose.fish.id;
      }
      handleBatch.position.copy(rig.grip);
      handleBatch.quaternion.copy(rig.rotation);
      shaft.reshape(rig.grip, rig.tip, -0.25 * rig.bend);
      line.reshape(rig.tip, rig.bobber, rig.slack);
      crank.position.set(0, -0.05, 0).applyQuaternion(rig.rotation).add(rig.grip);
      crank.quaternion.copy(rig.rotation);
      crank.rotateX(rig.crank);
      bobber.position.copy(rig.bobber);
      bait.visible = rig.showBait;
      bait.position.copy(rig.bait);
      bait.rotation.y = time * 3;
      ripple.visible = rig.showWater;
      ripple.position.copy(rig.ripple);
      ripple.scale.setScalar((pose.phase === "bite" ? 1.35 : 0.96) + 0.22 * Math.sin(time * 5.6));
      bang.visible = pose.phase === "bite";
      bang.position.copy(rig.bobber);
      bang.position.y += 0.42 + 0.04 * Math.sin(time * 12);
      spray.visible = !reduced && rig.splash >= 0 && rig.splash < 0.55;
      if (spray.visible) {
        const t = rig.splash / 0.55;
        spray.position.copy(rig.ripple);
        spray.position.y += 0.36 * Math.sin(Math.PI * t);
        spray.scale.set(0.24 + t * 1.15, 1 - t, 0.24 + t * 1.15);
      }
      const landed = pose.phase === "landing" || pose.phase === "caught";
      fish.visible = rig.showFish && !!pose.fish;
      fish.material = landed ? mat : shadowMat;
      fish.position.copy(rig.fish);
      if (landed) {
        fish.rotation.set(0, 1.01 + 0.21 * Math.sin(time * 5), rig.fishAngle, "YXZ");
        fish.scale.setScalar(rig.fishScale);
        fish.position.add(anchor.set(-0.04, 0.048, 0.016));
      } else {
        fish.rotation.set(0, 1.75 + 0.47 * Math.sin(time * 5), 0);
        fish.scale.set(rig.fishScale * 1.38, 0.033, rig.fishScale);
      }
    },
    dispose() {
      stage.traverse(o => { if (o instanceof Mesh) o.geometry.dispose(); });
      mat.dispose();
      shaftMat.dispose();
      shadowMat.dispose();
    },
  };
}

export function Angler({ model, live }: { model: Object3D; live: LiveFishing }) {
  const reduced = useGameStore(state => state.reducedMotion);
  const rig = useMemo(() => new AnglingRig(model), [model]);
  const tackle = useMemo(() => buildTackle(), []);
  useFrame((_, delta) => {
    rig.update(tackle.stage, live.current, delta, reduced);
    tackle.animate(rig, live.current, delta, reduced);
  });
  useEffect(() => () => { rig.restore(); }, [rig]);
  useEffect(() => () => tackle.dispose(), [tackle]);
  return <primitive object={tackle.stage} dispose={null} />;
}
