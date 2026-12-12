import {
  BoxGeometry, BufferGeometry, Color, CylinderGeometry, DodecahedronGeometry, Euler,
  Float32BufferAttribute, Matrix4, OctahedronGeometry, PlaneGeometry, Quaternion, Vector3,
} from "three";
import { destinations, fire, shore } from "./navigation";
import { spots } from "./spots";

type XYZ = [number, number, number];
const turn = Math.PI * 2;
const sides = [-1, 1];
const ink = "#36263f";
const timber = "#674052";
const beam = "#a65e52";
const brass = "#ffc27a";
const cream = "#fff1ba";

// Bake facet lighting and all the little props into one draw per landmark.
// Only the shore, fire, sea and player need to change after construction.
class Batch {
  private xyz: number[] = [];
  private rgb: number[] = [];
  private position = new Vector3();
  private normal = new Vector3();
  private color = new Color();
  private matrix = new Matrix4();
  private angles = new Euler();
  private rotation = new Quaternion();
  private scale = new Vector3();
  private boxShape = new BoxGeometry();
  private stone = new DodecahedronGeometry();
  private spindle = new OctahedronGeometry();
  private log = new CylinderGeometry(1, 1, 1, 8);
  private tip = new CylinderGeometry(0.06, 1, 1, 10);

  private stamp(
    shape: BufferGeometry, color: string, center: XYZ, size: XYZ, rotation: XYZ = [0, 0, 0],
  ) {
    this.color.set(color);
    this.rotation.setFromEuler(this.angles.set(...rotation, "YXZ"));
    this.matrix.compose(this.position.set(...center), this.rotation, this.scale.set(...size));
    const { position, normal } = shape.attributes;
    const indices = shape.index;
    for (let i = 0; i < (indices?.count ?? position.count); i++) {
      const j = indices ? indices.getX(i) : i;
      const p = this.position.fromBufferAttribute(position, j).applyMatrix4(this.matrix);
      this.xyz.push(p.x, p.y, p.z);
      const n = this.normal.fromBufferAttribute(normal, j).applyQuaternion(this.rotation);
      const light = 0.86 + n.y * 0.21 + n.x * 0.19 - n.z * 0.08;
      this.rgb.push(this.color.r * light, this.color.g * light, this.color.b * (light * 0.7 + 0.27));
    }
  }

  box(c: string, center: XYZ, size: XYZ, rotation?: XYZ) {
    this.stamp(this.boxShape, c, center, size, rotation);
  }

  rock(c: string, center: XYZ, size: XYZ, rotation?: XYZ) {
    this.stamp(this.stone, c, center, size, rotation);
  }

  gem(c: string, center: XYZ, size: XYZ, rotation?: XYZ) {
    this.stamp(this.spindle, c, center, size, rotation);
  }

  post(c: string, center: XYZ, r: number, height: number, rotation?: XYZ) {
    this.stamp(this.log, c, center, [r, height, r], rotation);
  }

  cone(c: string, center: XYZ, r: number, height: number, rotation?: XYZ) {
    this.stamp(this.tip, c, center, [r, height, r], rotation);
  }

  pole(c: string, [x, y, z]: XYZ, [a, b, d]: XYZ, r: number) {
    const dx = a - x, dy = b - y, dz = d - z;
    const length = Math.hypot(dx, dy, dz);
    this.post(c, [x + dx / 2, y + dy / 2, z + dz / 2], r, length,
      [Math.atan2(Math.hypot(dx, dz), dy), Math.atan2(dx, dz), 0]);
  }

  tri(c: string, ...points: [XYZ, XYZ, XYZ]) {
    this.color.set(c);
    for (const p of points) {
      this.xyz.push(...p);
      this.rgb.push(this.color.r, this.color.g, this.color.b);
    }
  }

  finish() {
    const geom = new BufferGeometry();
    geom.setAttribute("position", new Float32BufferAttribute(this.xyz, 3));
    geom.setAttribute("color", new Float32BufferAttribute(this.rgb, 3));
    geom.computeBoundingSphere();
    for (const shape of [this.log, this.tip, this.boxShape, this.stone, this.spindle]) shape.dispose();
    return geom;
  }
}

function rng(seed: number) {
  return () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

function sand() {
  const random = rng(39);
  const geometry = new PlaneGeometry(38, 20, 114, 68).rotateX(-Math.PI / 2).translate(0, 0, 5);
  const points = geometry.getAttribute("position");
  const color = new Color();
  const sand = new Color("#d28d7e"), shade = new Color("#664367"), wet = new Color("#ad6e84");
  const warm = new Color("#ffa255"), light = new Color("#ffc577"), dark = new Color("#5d3656");
  const rgb = [];
  for (let i = 0; i < points.count; i++) {
    const x = points.getX(i), z = points.getZ(i);
    const edge = Math.min(0, z - shore - 0.15 * Math.cos(x * 1.6) - 0.16,
      13.34 - z + 0.31 * Math.cos(x), 15.26 - Math.abs(x) + 0.37 * Math.sin(z));
    points.setY(i, Math.min(0, edge * 0.53));
    color.copy(sand).lerp(shade, Math.min(1, 0.29 + 0.006 * x ** 2 + 0.008 * z ** 2));
    color.lerp(wet, Math.min(1, Math.max(0, (shore - z + 1.5) * 0.72)));
    const shopDistance = (x + 4.35) ** 2 * 0.4 + (z - 0.8) ** 2;
    color.lerp(dark, 0.85 * Math.exp(-0.8 * shopDistance));
    color.lerp(light, 0.42 * Math.exp(-0.58 * ((x + 4.35) ** 2 * 0.7 + (z - 1.7) ** 2)));
    const fireDistance = (x - fire.x) ** 2 + (z - fire.z) ** 2;
    color.lerp(warm, Math.exp(-0.29 * fireDistance));
    color.lerp(light, 0.72 * Math.exp(-0.74 * fireDistance));
    color.lerp(dark, Math.exp(-1.8 * fireDistance));
    color.lerp(dark, 0.72 * Math.exp(-1.5 * ((x - 2.55) ** 2 + (z - 2.28) ** 2)));
    color.multiplyScalar(0.935 + random() * 0.13);
    rgb.push(color.r, color.g, color.b);
  }
  geometry.setAttribute("color", new Float32BufferAttribute(rgb, 3));
  return geometry;
}

function palm(b: Batch, x: number, z: number, h: number, lean: number) {
  const at = (t: number): XYZ => [x + lean * (t * 1.7 - t * t * 0.7), t * h, z + 0.34 * t];
  for (let i = 0; i < 8; i++) {
    b.pole(i % 2 ? "#754152" : "#633749", at(i / 8), at((i + 1) / 8 + 0.008), h * (0.04 - i * 0.0027));
    if (i % 2 === 0) b.post("#945657", at(i / 8), h * (0.042 - i * 0.0027), 0.05);
  }
  const [cx, , cz] = at(1);
  const greens = ["#28535a", "#21716b", "#143444", "#286265"];
  for (let i = 0; i < 10; i++) {
    const a = i * 2.4;
    const s = Math.sin(a), c = Math.cos(a);
    const size = (i % 3 ? 0.42 : 0.32) * h;
    const leaf = (t: number, side: number): XYZ => {
      const width = Math.sin(t * Math.PI) * size * 0.14 * side;
      return [
        cx + c * size * t + s * width,
        h + size * (t * 0.85 - t * t * (0.86 + 0.5 * Math.sin(i)) - Math.abs(width) * 0.16),
        cz + s * size * t - c * width,
      ];
    };
    for (const side of sides) {
      const col = greens[(i + (side === 1 ? 1 : 0)) % 4];
      for (let j = 0; j < 4; j++) {
        const u = j / 4, v = (j + 1) / 4;
        if (j > 0) b.tri(col, leaf(u, 0), leaf(u, side), leaf(v, 0));
        if (j < 3) b.tri(col, leaf(v, side), leaf(u + 0.035, side), leaf(v, 0));
      }
    }
  }
  for (const side of sides) b.rock("#633e48", [cx + side * 0.19, h - 0.14, cz + 0.1], [0.17, 0.22, 0.18]);
}

function lamp(b: Batch, x: number, y: number, z: number, r = 0.17) {
  b.post("#ff9151", [x, y, z], r, r * 2.35);
  b.post("#ffe49b", [x, y, z], r * 1.02, r * 1.68);
  for (const sign of sides) b.post(ink, [x, y + sign * 1.22 * r, z], r * 0.84, r * 0.25);
}

function pier() {
  const b = new Batch();
  const planks = ["#b97761", "#985a59", "#b7715c", "#ae685a", "#9f5c52"];
  for (let i = 0; i < 21; i++) {
    const z = -2.56 - i * 0.36;
    b.box(planks[i % 5], [0, -0.032, z], [2.87 + 0.055 * Math.sin(i * 2.35), 0.13, 0.345]);
    for (const s of sides) {
      b.box(timber, [s * 1.03, 0.036, z], [0.05, 0.008, 0.05]);
      if (i % 2) b.box("#da8a67", [s * 0.73, 0.035, z - 0.124], [0.9, 0.011, 0.016]);
    }
  }
  for (const sign of sides) {
    const x = sign * 1.35;
    b.box(timber, [x, -0.13, -6.16], [0.22, 0.23, 7.7]);
    // Leave the casting side clear: a tall rail here hides the float on phones.
    const postCount = sign === 1 ? 4 : 5;
    for (let i = 0; i < postCount; i++) {
      const z = -2.77 - i * 1.73;
      b.post(timber, [x, -0.18, z], 0.125, 1.37);
      b.post(beam, [x, 0.5, z], 0.131, 0.08);
      for (const dy of [0.27, 0.35]) b.post("#f7b969", [x, dy, z], 0.13, 0.049);
      if (i % 2 === 0) lamp(b, x, 0.7, z, 0.126);
      if (i + 1 === postCount) continue;
      for (let j = 0; j < 4; j++) {
        const knot = (t: number): XYZ => [x, 0.34 - 0.17 * Math.sin(Math.PI * t), z - t * 1.73];
        b.pole(brass, knot(j * 0.25), knot((j + 1) * 0.25), 0.02);
      }
    }
  }
  return b.finish();
}

function satelliteSpots() {
  const b = new Batch();
  const { cove, reef } = spots;
  // A quiet moon shrine reached by an indigo bamboo footbridge.
  const span = shore + 0.25 - cove.end + 0.19;
  for (let i = 0; i < 15; i++) {
    const z = shore + 0.25 - (i + 0.5) * span / 15;
    b.box(["#655882", "#7b6093", "#685180"][i % 3], [cove.x, -0.041, z], [1.87, 0.15, span / 15 - 0.011]);
    for (const side of sides) {
      b.box("#d6a771", [cove.x + side * 0.7, 0.037, z], [0.086, 0.009, span / 15 - 0.011]);
    }
  }
  for (const side of sides) {
    const x = cove.x + side * 0.86;
    for (let i = 0; i < 4; i++) {
      const z = shore - (span - 0.5) * i / 3;
      b.post(ink, [x, -0.19, z], 0.094, 1.01);
      b.post("#b290dc", [x, 0.31, z], 0.105, 0.09);
      b.gem("#86ffe1", [x, 0.47, z], [0.09, 0.12, 0.086]);
    }
  }
  const moonX = cove.x - 1.49;
  b.rock("#4f4363", [moonX, -0.2, cove.z], [0.91, 0.44, 0.77]);
  b.post("#6e5377", [moonX, 0.85, cove.z], 0.074, 1.71);
  b.post(brass, [moonX, 1.64, cove.z], 0.19, 0.12);
  for (let i = 0; i < 11; i++) {
    const arc = (j: number): XYZ => {
      const a = Math.PI * (0.4 + 1.26 * j / 11);
      return [moonX + 0.36 * Math.cos(a), 2.06 + 0.36 * Math.sin(a), cove.z];
    };
    b.pole("#ffde94", arc(i), arc(i + 1), 0.044 + 0.066 * Math.sin(Math.PI * i / 10));
  }
  b.gem("#8bfff4", [moonX + 0.11, 2.13, cove.z], [0.098, 0.18, 0.098]);
  for (let i = 0; i < 6; i++) {
    const t = i * 2.51;
    const x = cove.x + 2.3 * Math.sin(t);
    const z = cove.z - 2.41 + Math.cos(t);
    if (Math.abs(x - cove.x - 1) < 1.3) continue;
    b.rock("#376d80", [x, -0.28, z], [0.34, 0.045, 0.22]);
    for (let j = 0; j < 4; j++) b.gem("#a5ffd9", [x + Math.sin(j * 1.57) * 0.062, -0.2, z + Math.cos(j * 1.57) * 0.06],
      [0.069, 0.112, 0.076], [0, j * 1.57, 0.57]);
  }

  // A local basalt outcrop with a broken red coral garden instead of planks.
  const length = shore + 0.26 - reef.end + 0.17;
  for (let i = 0; i < 7; i++) {
    const z = shore + 0.26 - (i + 0.5) * length / 7;
    b.box(i % 2 ? "#746383" : "#816e90", [reef.x, -0.23, z], [2.1 + 0.12 * Math.sin(i), 0.53, length / 7 - 0.018]);
    for (const sign of sides) {
      const x = reef.x + sign * 1.17;
      b.rock(i % 2 ? "#66506a" : "#534766", [x, -0.21, z], [0.38, 0.4 + 0.18 * Math.sin(i), 0.47]);
    }
  }
  for (let i = 0; i < 12; i++) {
    const s = i % 2 ? 1 : -1;
    const x = reef.x + (1.49 + 0.7 * Math.cos(i * 0.97) ** 2) * s;
    const z = shore - 0.75 - i * 0.53;
    const y = 0.16 + 0.23 * Math.sin(3.34 * i);
    const hue = ["#f6607b", "#fb836a", "#d55183"][i % 3];
    b.rock("#554664", [x, -0.32, z], [0.36, 0.202, 0.31]);
    b.pole(hue, [x, -0.34, z], [x + 0.038, y + 0.37, z], 0.076);
    for (const side of sides) {
      const p = y + 0.34 + 0.131 * Math.sin(i * 2.03 + side);
      const fork: XYZ = [x + side * 0.19, p - 0.19, z + 0.06];
      const top: XYZ = [x + side * 0.27, p, z + side * 0.09];
      b.pole(hue, [x, y - 0.12, z], fork, 0.059);
      b.pole(hue, fork, top, 0.043);
      b.pole(hue, fork, [x + side * 0.145, p - 0.035, z + 0.09], 0.039);
      b.gem("#ffb892", top, [0.053, 0.078, 0.055]);
    }
  }
  return b.finish();
}

function vendor(b: Batch, x: number, z: number) {
  b.rock("#218987", [x, 1.04, z], [0.44, 0.59, 0.33]);
  b.box("#fcc170", [x, 1.24, z + 0.32], [0.26, 0.36, 0.04]);
  b.rock("#352337", [x, 1.62, z - 0.06], [0.43, 0.46, 0.42]);
  b.rock("#f7a46e", [x, 1.62, z + 0.12], [0.4, 0.41, 0.36]);
  for (const side of sides) {
    b.rock(ink, [x + 0.144 * side, 1.64, z + 0.42], [0.038, 0.07, 0.041]);
    b.rock("#e77762", [x + 0.206 * side, 1.56, z + 0.395], [0.068, 0.04, 0.03]);
    b.pole("#38a299", [x + side * 0.26, 1.21, z + 0.11], [x + side * 0.41, 1.02, z + 0.55], 0.118);
    b.rock("#ffc488", [x + side * 0.4, 1.01, z + 0.59], [0.123, 0.118, 0.15]);
  }
  b.cone("#e89847", [x, 2.01, z], 0.68, 0.35);
  b.post("#ffcf72", [x, 1.865, z], 0.69, 0.047);
  b.cone("#ffbb58", [x, 2.046, z], 0.505, 0.287);
  b.post("#c25455", [x, 2.123, z], 0.235, 0.068);
  b.gem("#ffc86e", [x, 2.204, z], [0.048, 0.045, 0.046]);
}

function shop() {
  const b = new Batch();
  const x = destinations.shop.x;
  b.box(timber, [x, 0.16, -0.5], [3.67, 0.32, 2.2]);
  b.box(ink, [x, 1.13, -1.57], [3.61, 2.16, 0.13]);
  for (let i = 0; i < 9; i++) b.box(i % 2 ? "#914855" : "#844250", [x + (i - 4) * 0.4, 0.46, 0.59], [0.38, 0.86, 0.21]);
  for (const y of [0.13, 0.91]) b.box("#f0995c", [x, y, 0.62], [3.76, 0.104, 0.42]);
  for (let i = 0; i < 6; i++) b.box(beam, [x + (i - 2.5) * 0.61, 1.23, -1.47], [0.57, 1.95, 0.1]);
  for (const side of sides) {
    const tx = x + side * 1.69;
    for (const z of [0.44, -1.42]) b.post("#603246", [tx, 1.37, z], 0.095, 2.74);
    lamp(b, tx + side * 0.16, 1.94, 0.75, 0.195);
    b.post(ink, [tx + side * 0.16, 2.38, 0.75], 0.024, 0.41);
    b.box("#233451", [x, 2.8, -0.48 + side * 0.72], [4.38, 0.21, 1.58], [side * 0.4, 0, 0]);
  }
  b.box("#ffcc75", [x, 3.19, -0.49], [4.52, 0.136, 0.21]);
  for (let i = 0; i < 11; i++) {
    const dx = x + (i - 5) * 0.388;
    const c = i % 2 ? "#1b7b87" : "#259299";
    b.box(c, [dx, 2.914, 0.32], [0.38, 0.052, 1.6], [0.4, 0, 0]);
    b.box(c, [dx, 2.476, 1.04], [0.38, 0.192, 0.069]);
    b.tri(c, [dx - 0.19, 2.39, 1.075], [dx + 0.19, 2.39, 1.075], [dx, 2.29, 1.075]);
    b.box("#f3b969", [dx, 2.51, 1.076], [0.38, 0.036, 0.014]);
  }
  // Shop crest: carved golden fish on a deep-blue oval.
  b.rock("#223352", [x, 2.96, 0.84], [0.96, 0.54, 0.14]);
  b.rock("#ffcc74", [x + 0.06, 2.96, 1], [0.49, 0.227, 0.07]);
  b.tri("#f29356", [x - 0.62, 2.7, 1], [x - 0.62, 3.21, 1], [x - 0.26, 2.96, 1]);
  b.rock(ink, [x + 0.31, 3.02, 1.047], [0.045, 0.044, 0.042]);
  vendor(b, x, 0.13);
  for (const sign of sides) {
    for (let i = 0; i < 4; i++) {
      const px = x + sign * (0.87 + i * 0.16);
      const py = 1.13 + 0.03 * Math.sin(i);
      b.post(sign === 1 ? "#78d8bc" : "#fc7062", [px, py, 0.6], 0.077, 0.28);
      b.post(cream, [px, py + 0.15, 0.6], 0.081, 0.05);
    }
    b.box(timber, [x + sign * 1.1, 1.025, 0.76], [0.72, 0.15, 0.08]);
  }
  b.post("#704451", [x - 1.8, 0.37, 0.76], 0.37, 0.76);
  for (const y of [0.1, 0.64]) b.post("#349297", [x - 1.8, y, 0.76], 0.378, 0.085);
  for (let i = 0; i < 3; i++) {
    const tail: XYZ = [x - 1.87 + i * 0.105, 0.63, 0.83];
    const head: XYZ = [x - 3.47 + i * 0.53, 2.47 + 0.22 * i, 0.86];
    b.pole(["#ffaf56", "#67b8cf", "#d272ad"][i], tail, head, 0.032);
    b.pole(cream, head, [head[0], head[1] - 0.65, head[2]], 0.007);
    b.gem("#ec525f", [head[0], head[1] - 0.7, head[2]], [0.057, 0.125, 0.057]);
  }
  return b.finish();
}

function camp() {
  const b = new Batch();
  const { x, z } = fire;
  b.post("#392437", [x, 0.022, z], 0.8, 0.04);
  for (let i = 0; i < 12; i++) {
    const t = turn * i / 12;
    b.rock(i % 2 ? "#9e6d70" : "#814b59", [x + 0.82 * Math.cos(t), 0.147, z + 0.82 * Math.sin(t)],
      [0.247, 0.188 + 0.065 * Math.sin(i * 4), 0.242], [0, t, 0]);
  }
  for (let i = 0; i < 5; i++) {
    const a = i * Math.PI * 0.4;
    b.pole(i % 2 ? timber : "#833d39", [x + Math.cos(a) * 0.71, 0.17, z + 0.71 * Math.sin(a)],
      [x - Math.cos(a) * 0.23, 0.57, z - Math.sin(a) * 0.23], 0.115);
  }
  const seat = destinations.fire;
  b.post(timber, [seat.x, 0.16, seat.z - 0.18], 0.4, 0.32);
  b.post("#c7795b", [seat.x, 0.333, seat.z - 0.18], 0.374, 0.041);
  b.post("#e19b70", [seat.x, 0.364, seat.z - 0.18], 0.264, 0.029);
  for (let i = 0; i < 3; i++) {
    const y = i === 2 ? 0.38 : 0.14;
    const x1 = 4.57 + (i === 2 ? 0.14 : i * 0.29);
    b.post("#734049", [x1, y, 1.64], 0.144, 1.13, [Math.PI / 2, 0, 0]);
    b.post("#efa369", [x1, y, 2.21], 0.109, 0.027, [Math.PI / 2, 0, 0]);
  }
  return b.finish();
}

function coast() {
  const b = new Batch();
  const random = rng(571);
  // Frame the shore without putting any tall props on the player's path.
  palm(b, -8.82, -1.98, 5.65, 0.73);
  palm(b, -9.82, 3.09, 5.2, -0.71);
  palm(b, 8.78, -1.02, 5.2, -2.03);
  palm(b, 10.47, -2.16, 3.83, 0.83);
  // A full 360° camera can see the inland side of the cove, too.
  for (const side of sides) {
    palm(b, 8.63 * side, 10.79, 4.93, -side * 1.11);
    palm(b, 4.78 * side, 11.26, 4.06, side * 0.74);
    for (let i = 0; i < 14; i++) {
      const x = side * (i + 0.36);
      const z = 10.77 + Math.cos(i * 1.8);
      b.rock(i % 2 ? "#49354f" : "#644064", [x, 0.05, z], [1.58, 0.52 + 0.46 * Math.sin(i) ** 2, 0.88]);
      for (let k = -1; k <= 1; k++) {
        b.gem(k ? "#205568" : "#287772", [x + 0.14 * k, 0.42, z - 0.6], [0.14, 0.65, 0.27], [0, 0, k * 0.66]);
      }
    }
  }
  for (const s of sides) {
    for (let i = 0; i < 32; i++) {
      const x = s * (9.25 + random() * 2.9);
      const z = -2.82 + random() * 12;
      b.rock(i % 2 ? "#49344e" : "#654062", [x, 0, z],
        [0.57 + random() * 0.73, 0.25 + random() * 0.8, 0.62 + random()]);
      for (let j = -2; j <= 2; j++) {
        b.gem(j % 2 ? "#318083" : "#1d5367", [x - s * 0.76, 0.34, z + j * 0.093],
          [0.133, random() * 0.75 + 0.42, 0.19], [0, 0, j * 0.43]);
      }
    }
    for (let i = 0; i < 18; i++) {
      const t = i / 17;
      const x = s * (10 + 26 * t);
      const z = -4.4 - t * 7 + random();
      b.rock(i % 2 ? "#55405f" : "#474364", [x, -0.3, z], [2.4, 1.36 * (1 + Math.sin(i * 2.3)), 2.03]);
    }
  }
  // Beachcomber details: shells, little five-pointed stars, wet pebbles.
  for (let i = 0; i < 160; i++) {
    const x = random() * 18 - 9;
    const z = random() * 11 + shore;
    if (z < -1.94 && Math.abs(x) < 1.5) continue;
    const r = random() * 0.09 + 0.025;
    if (i % 9 === 0) {
      for (let j = 0; j < 5; j++) {
        const t = turn * j / 5;
        b.gem("#f59268", [x + 0.093 * Math.cos(t), 0.036, z + 0.093 * Math.sin(t)],
          [0.133, 0.04, 0.047], [0, -t, 0]);
      }
    } else {
      b.gem(i % 3 ? "#8e5970" : "#ffc6a1", [x, 0.009, z], [r, r * 0.34, r * 0.62], [0, i, 0]);
    }
  }
  return b.finish();
}

function horizon() {
  const b = new Batch();
  const random = rng(7021);
  // Layered, faceted volcanic silhouettes leave a channel for the setting sun.
  for (const side of sides) {
    for (let i = 0; i < 18; i++) {
      const x = (i * 4.6 + 9.5) * side + 8;
      const y = (0.16 + random() * 0.74) * Math.min(i + 1.7, 8);
      b.rock(i % 2 ? "#ad567d" : "#bf637d", [x, -0.6, -61 + random() * 5], [4.5 + random() * 6, y, 6]);
    }
  }
  for (const side of sides) {
    const x = side * 18;
    b.rock("#624067", [x, -0.48, -31], [8.3, 2.78, 4.2]);
    b.rock("#754571", [x + side * 6, -1.47, -32], [8, 5.62, 4.1]);
    b.rock("#714365", [x + side * 8, -1.47, -31], [9.2, 3.85, 4.1]);
    for (let i = 0; i < 10; i++) {
      b.cone("#543b62", [x + i * 0.92 - 4, 2.23, -29 - random()], 0.78, 1.2 + random() * 2.1);
    }
  }
  // Striped lighthouse on the headland, a single lit cabin and roof.
  const x = 13;
  b.rock("#54436b", [x, -0.35, -26], [3.08, 1.33, 3]);
  for (let i = 0; i < 4; i++) b.post(i % 2 ? "#ae526d" : "#ffc298", [x, 1.16 + i * 0.75, -26], 0.73 - i * 0.042, 0.78);
  b.post(ink, [x, 3.89, -26], 0.83, 0.21);
  b.post(cream, [x, 4.3, -26], 0.49, 0.63);
  b.cone("#cb5064", [x, 4.98, -26], 0.852, 0.76);
  for (const sign of sides) b.post(ink, [x + sign * 0.45, 4.26, -25.76], 0.051, 0.68);
  // Gull silhouettes against the sun.
  for (let i = 0; i < 5; i++) {
    const px = -4.9 + i * 1.35;
    const py = 4.19 + 0.49 * Math.sin(i * 1.93) + i * 0.34;
    for (const side of sides) {
      b.tri("#74425d", [px, py, -28], [px + side * 0.21, py + 0.23, -28], [px + side * 0.58, py + 0.18, -28]);
    }
  }
  return b.finish();
}

function sailboat() {
  const b = new Batch();
  // A small traditional sailboat.
  const u = -7.58;
  b.rock("#6b3751", [u, -0.14, -16], [1.88, 0.42, 0.64]);
  b.box("#ffa267", [u, 0.11, -16], [3.26, 0.114, 0.58]);
  b.post(ink, [u, 1.57, -16.1], 0.051, 3.28);
  b.tri("#ffca8e", [u - 0.08, 3.04, -16], [u - 0.08, 0.58, -16], [u - 1.62, 0.46, -16]);
  b.tri("#e67368", [u + 0.09, 2.58, -16], [u + 0.08, 0.53, -16], [u + 1.33, 0.51, -16]);
  b.tri("#9a4f76", [u, 3.24, -16], [u, 2.91, -16], [u + 0.61, 3.12, -16]);
  b.pole(cream, [u - 1.31, 0.02, -15.82], [u - 1.31, -0.12, -15], 0.026);
  b.pole(cream, [u + 1.31, 0.02, -15.82], [u + 1.31, -0.12, -15], 0.026);
  b.pole(beam, [u - 1.41, -0.14, -15], [u + 1.41, -0.14, -15], 0.078);
  return b.finish();
}

export function buildLandscape() {
  return { sand: sand(), horizon: horizon(), boat: sailboat(), coast: coast(), shop: shop(), dock: pier(), camp: camp(), outposts: satelliteSpots() };
}
