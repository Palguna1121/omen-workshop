import {
  BoxGeometry, BufferGeometry, Color, CylinderGeometry, DodecahedronGeometry, Euler,
  Float32BufferAttribute, Matrix4, OctahedronGeometry, PlaneGeometry, Quaternion, Vector3,
} from "three";
import { destinations, fire, shore } from "./navigation";
import { spots } from "./spots";
import { buildKiosk } from "./kiosk";
import { sandEdge, sandSlope } from "./coastline";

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
    geom.computeVertexNormals();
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
  const sand = new Color("#b99577"), shade = new Color("#605970"), wet = new Color("#777184");
  const warm = new Color("#ffa255"), light = new Color("#ffc577"), dark = new Color("#5d3656");
  const rgb = [];
  for (let i = 0; i < points.count; i++) {
    const x = points.getX(i), z = points.getZ(i);
    points.setY(i, Math.min(0, sandEdge(x, z) * sandSlope));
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
  const planks = ["#9c7867", "#876357", "#ae8b72", "#99705b", "#927467"];
  for (let i = 0; i < 21; i++) {
    const z = -2.56 - i * 0.36;
    b.box(planks[i % 5], [0, -0.032, z], [2.87 + 0.055 * Math.sin(i * 2.35), 0.13, 0.345]);
    for (const s of sides) {
      b.post("#45303a", [s * 1.03, 0.038, z], 0.023, 0.01);
      b.post("#c69d77", [s * 1.03, 0.044, z], 0.013, 0.007);
      if ((i + (s === 1 ? 5 : 0)) % 6 === 0) {
        const x = s * (0.38 + 0.3 * Math.sin(i * 7));
        b.rock("#805747", [x, 0.0335, z + 0.027], [0.16, 0.008, 0.047], [0, 0.2, 0]);
        b.rock("#634840", [x + 0.02, 0.039, z + 0.024], [0.073, 0.006, 0.024], [0, 0.2, 0]);
      }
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

function shop() {
  return buildKiosk(destinations.shop.x);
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
  // Splintered volcanic headlands: cooler silhouettes first, warm mist only
  // through the sunset gap. Fine seams share the original horizon batch.
  for (const side of sides) {
    for (let i = 0; i < 15; i++) {
      const x = (i * 4.6 + 10.6) * side + 6;
      const y = (.20 + random() * .62) * Math.min(i + 1.7, 7);
      const z = -65 + random() * 5;
      b.rock(i % 2 ? "#735c72" : "#76657b", [x, -0.68, z], [4.5 + random() * 6, y, 6], [.04, i * 1.2, .035]);
    }
  }
  for (const side of sides) {
    const q = side * 19.5;
    b.rock("#384a65", [q, -.63, -31], [8.65, 2.63, 4.38], [0,side * .22,0]);
    b.rock("#465971", [q + side * 4.2, -.08, -31.7], [7.92, 3.26, 4.1], [.17,side * .23,side * .18]);
    for (let i = 0; i < 12; i++) {
      const u = i / 11;
      const x = q + (u - .5) * 14;
      const depth = .58 + random() * .89;
      const y = .62 + (Math.sin(Math.PI * u) ** 1.6) * (1.6 + random() * 2.6);
      const z = -29.83 - random() * 2;
      const lean = side * (.18 + random() * .16);
      b.rock(i % 2 ? "#48576d" : "#35475f", [x, y * .32,z], [1.19, y,depth], [.07, i * 1.36,lean]);
      b.rock(i % 2 ? "#637287" : "#536379", [x + .13,y * .06,z + depth * .64], [1.19,.12 + random() * .14,.34], [0,.11,lean * .47]);
      if (i % 3 === 0) b.rock("#677685", [x - .48,-.245,z + depth], [1.13,.34,.71], [0,.52,.12]);
    }
  }
  // Striped lighthouse on the headland, a single lit cabin and roof.
  const x = 13;
  b.rock("#4e5c6b", [x, -0.41, -26], [3.08, 1.27, 3]);
  for (let i = 0; i < 7; i++) {
    const a = .54 * i;
    b.rock(i % 2 ? "#5b6c7c" : "#485767", [x + 2.12 * Math.cos(a), -.35, -26 + 2.07 * Math.sin(a)],
      [1.26, .38 + random() * .45, .79], [.13, a, .06]);
  }
  for (let i = 0; i < 4; i++) b.post(i % 2 ? "#ae526d" : "#ffc298", [x, 1.16 + i * 0.75, -26], 0.73 - i * 0.042, 0.78);
  b.post(ink, [x, 3.89, -26], 0.83, 0.21);
  b.post(cream, [x, 4.3, -26], 0.49, 0.63);
  b.cone("#cb5064", [x, 4.98, -26], 0.852, 0.76);
  for (const sign of sides) b.post(ink, [x + sign * 0.45, 4.26, -25.76], 0.051, 0.68);
  return b.finish();
}

export const BAY_BOAT_X = -7.58;
export const BAY_BOAT_Z = -16;

export function sailboat() {
  const b = new Batch();
  // A light timber jukung: taper at both stems, open ribs, planked skin,
  // fitted gunwale, carved bow and balancing bamboo float.
  const ribs = 18;
  const width = (u: number) => .49*(.024+.976*Math.pow(Math.max(0,1-u*u),.72));
  const sheer = (u: number) => .214 + .27*Math.abs(u)**3 + .077*Math.max(0,u);
  const hull = (u: number, side: number, layer: number, inset = 0): XYZ => [
    1.83*u + .047*Math.sin(u*2.8), -.283 + (sheer(u)+.283)*layer + .29*Math.abs(u)**4*(1-layer)+inset,
    side*Math.max(.003,width(u)*(.15+.85*Math.sin(layer*1.57))-inset*.68),
  ];
  const plankTones = ["#44303b","#68443e","#915a48","#ac6b49","#bc8b60"];
  for (const side of sides) {
    for (let i=0; i<ribs; i++) {
      const u = 2*i/ribs-1, v = 2*(i+1)/ribs-1;
      for (let row=0; row<5; row++) {
        const k = row/5, h = (row+1)/5;
        const color = plankTones[row];
        const p = hull(u,side,k), q = hull(v,side,k);
        const r = hull(u,side,h), t = hull(v,side,h);
        // Double-sided material also reads as an open, ribbed interior.
        if (side === 1) { b.tri(color,p,q,r); b.tri(color,q,t,r); }
        else { b.tri(color,p,r,q); b.tri(color,q,r,t); }
        if (row===4) b.pole("#e1aa70",r,t,.029);
        if (row===2) b.pole("#7d4d40",r,t,.011);
      }
    }
    for (let n=-4; n<=4; n++) {
      const u = n*.179;
      b.pole("#7e513e",hull(u,side,.45,.019), hull(u,side,.98,.018),.023);
      b.pole("#5f3e37",hull(u,side,.18,.021), hull(u,side,.45,.019),.018);
    }
    for (const u of [-.89,.89]) b.pole("#e2ae71",hull(u,side,.28),hull(u,side,1.04),.026);
  }
  for (let i=0; i<ribs; i++) {
    const u=2*i/ribs-1, v=2*(i+1)/ribs-1;
    const [a,c] = [hull(u,-1,0),hull(u,1,0)];
    const [d,e] = [hull(v,-1,0),hull(v,1,0)];
    b.tri("#44303b",a,c,d); b.tri("#44303b",d,c,e);
  }
  for (let i=-2; i<=2; i++) b.box(i%2 ? "#83523e":"#ae7d53",[0,-.062,i*.091],[2.34,.047,.086]);
  for (const u of [-.59,.11,.6]) {
    const [x,y,z] = hull(u,1,.78,.02);
    b.box("#b98253",[x,y,0],[.186,.061,2*z+.017],[0,0,.012]);
    for (const side of sides) b.post("#d0a26b",[x,y+.034,side*z*.85],.017,.01);
  }
  for (const side of sides) {
    const x = side*1.02;
    b.pole("#d3a06e",[x,.26,-.34],[x,.21,.62],.036);
    b.pole("#bc8456",[x,.21,.62],[x,-.092,1.08],.032);
    for (let k=0; k<4; k++) {
      b.post("#c4aa78",[x+.018*k,.218,.425+(k%2)*.033],.047,.012,[Math.PI/2,0,0]);
      b.post("#9f7853",[x+.013*k,-.097,1.08],.09,.01,[0,0,Math.PI/2]);
    }
  }
  b.pole("#a08c5f",[-1.31,-.12,1.08],[1.30,-.12,1.08],.076);
  b.pole("#af8f60",[1.24,-.12,1.08],[1.49,-.025,1.08],.049);
  b.pole("#af8f60",[-1.36,-.068,1.08],[-1.23,-.12,1.08],.051);
  b.pole("#835741",[-1.67,.36,-.036],[-1.37,.49,-.036],.03); // tiller
  b.box("#684943",[-1.71,.02,-.037],[.23,.50,.049],[0,0,-.24]); // rudder
  for (const x of [-1.29,1.16]) b.post("#76483d",[x,.333,-.19],.046,.22);
  lamp(b,.93,.40,.225,.077);
  b.pole("#9d7450",[.28,.25,-.13],[1.17,.35,.12],.025); // stowed oar
  b.box("#b08258",[1.24,.372,.145],[.27,.043,.144],[0,-.29,.08]);
  b.post("#624437",[-1.98,.35,0],.047,.02,[0,0,Math.PI/2]); // eye at stem

  const mastZ = -.095;
  b.pole("#956745",[-.16,.077,mastZ],[-.07,3.09,mastZ],.041);
  b.pole("#4f3540",[-.14,.38,mastZ],[-.11,.97,mastZ],.052);
  b.pole("#7c5840",[-.12,.61,mastZ],[-1.59,.61,-.002],.027);
  for (const [x,z] of [[1.74,0],[-1.6,-.07],[-.61,.44],[-.61,-.44]])
    b.pole("#d0ae7e",[-.079,2.94,mastZ],[x,.28,z],.009);
  for (const side of sides) {
    const high = side < 0 ? 2.87 : 2.39, foot = side < 0 ? .61 : .69;
    const dx = side < 0 ? 1.53 : 1.67, dy = side < 0 ? 0 : -.20;
    const cloth = side < 0 ? ["#eee0b7","#e3c99f"] : ["#bd7969","#ca8775"];
    const divisions = 12;
    function panel(u: number, v: number): XYZ {
      return [-.095+side*(.021+dx*u),foot+dy*u+(high-foot)*(1-u)*v,
        mastZ+.116*u+.248*Math.sin(u*Math.PI)*Math.sin(v*Math.PI*.81)];
    }
    for (let i=0; i<divisions; i++) {
      const u=i/divisions,v=(i+1)/divisions;
      for (let j=0;j<5;j++) {
        const h=j/5,k=(j+1)/5;
        const p=panel(u,h),q=panel(v,h),r=panel(u,k),w=panel(v,k);
        b.tri(cloth[j%2],p,q,r);
        if(i<divisions-1) b.tri(cloth[j%2],r,q,w);
        if(j===0 || j===2 || j===4)
          b.pole(side<0 ? "#d7bd96":"#a66557",j===4?r:p,j===4?w:q,.004);
      }
    }
  }
  return b.finish();
}

export function buildLandscape() {
  return { sand: sand(), horizon: horizon(), boat: sailboat(), coast: coast(), shop: shop(), dock: pier(), camp: camp(), outposts: satelliteSpots() };
}
