import {
  BoxGeometry, BufferGeometry, Color, CylinderGeometry, Euler, Float32BufferAttribute,
  Matrix4, Quaternion, Vector3,
} from "three";
import { LANE_WIDTH, type Obstacle } from "./simulation";

type Point = [number, number, number];

// Bake the pier, scenery and each prop into vertex-coloured batches once. The
// runner only has to change a handful of instance matrices as the course scrolls.
class Batch {
  private positions: number[] = [];
  private colours: number[] = [];
  private point = new Vector3();
  private normal = new Vector3();
  private colour = new Color();
  private matrix = new Matrix4();
  private rotation = new Quaternion();
  private angles = new Euler();
  private scale = new Vector3();
  private cube = new BoxGeometry();
  private post = new CylinderGeometry(1, 1, 1, 8);
  private cone = new CylinderGeometry(0.1, 1, 1, 7);

  private add(
    shape: BufferGeometry, colour: string, x: number, y: number, z: number,
    w: number, h: number, d: number, roll: number, yaw: number, pitch: number,
  ) {
    this.colour.set(colour);
    this.rotation.setFromEuler(this.angles.set(pitch, yaw, roll, "YXZ"));
    this.matrix.compose(this.point.set(x, y, z), this.rotation, this.scale.set(w, h, d));
    const { position, normal } = shape.attributes;
    const indices = shape.index;
    for (let i = 0; i < (indices?.count ?? position.count); i++) {
      const j = indices ? indices.getX(i) : i;
      const p = this.point.fromBufferAttribute(position, j).applyMatrix4(this.matrix);
      this.positions.push(p.x, p.y, p.z);
      const n = this.normal.fromBufferAttribute(normal, j).applyQuaternion(this.rotation);
      const v = 0.83 + n.y * 0.24 + n.z * 0.12 + n.x * 0.19;
      const c = this.colour;
      this.colours.push(v * c.r, v * c.g, v * c.b);
    }
  }

  box(c: string, x: number, y: number, z: number, w: number, h: number, d: number, roll = 0, yaw = 0, pitch = 0) {
    this.add(this.cube, c, x, y, z, w, h, d, roll, yaw, pitch);
  }

  cylinder(c: string, x: number, y: number, z: number, r: number, h: number, roll = 0) {
    this.add(this.post, c, x, y, z, r, h, r, roll, 0, 0);
  }

  peak(c: string, x: number, y: number, z: number, r: number, h: number, skew = 0) {
    this.add(this.cone, c, x, y, z, r, h, r, skew, 0, 0);
  }

  triangle(a: Point, b: Point, c: Point, ca: string, cb = ca, cc = ca) {
    this.positions.push(...a, ...b, ...c);
    for (const tone of [ca, cb, cc]) {
      this.colour.set(tone);
      this.colours.push(this.colour.r, this.colour.g, this.colour.b);
    }
  }

  finish() {
    const geometry = new BufferGeometry();
    geometry.setAttribute("position", new Float32BufferAttribute(this.positions, 3));
    geometry.setAttribute("color", new Float32BufferAttribute(this.colours, 3));
    geometry.computeBoundingSphere();
    this.cube.dispose();
    this.post.dispose();
    this.cone.dispose();
    return geometry;
  }
}

const signs = [-1, 1];
const steel = "#171e36";
const amber = "#ff8852";
const cyan = "#5af5ef";
const lavender = "#d49cff";

export const SECTION_LENGTH = 24;

function makePier() {
  const b = new Batch();
  const edge = LANE_WIDTH * 1.5;
  b.box("#111931", 0, -0.19, -12, 7.15, 0.3, 24);
  // Maintenance panels with recessed joins and broken lane stripes. No textures.
  for (let i = 0; i < 12; i++) {
    const z = -(i + 0.5) * 2;
    b.box(i % 3 === 2 ? "#354260" : "#313d5b", 0, -0.045, z, 6.34, 0.09, 1.978);
    for (const side of signs) {
      b.box("#849ab7", side * LANE_WIDTH / 2, 0.005, z, 0.044, 0.012, 0.94);
      b.box("#25304c", side * (edge - 0.22), 0.001, z, 0.23, 0.005, 1.91);
      b.box(i % 4 ? "#75a3c6" : cyan, side * (edge - 0.22), 0.006, z, 0.062, 0.008, 0.7);
      if (i % 6 === 0) b.box("#53769d", side * 0.33, 0.006, z, 0.79, 0.008, 0.1, 0, -side * 0.52);
    }
  }

  for (const side of signs) {
    const x = side * 3.57;
    b.box(steel, side * 3.29, 0.035, -12, 0.23, 0.1, 24);
    b.box("#84e8f2", side * edge, 0.03, -12, 0.044, 0.06, 24);
    b.box("#445774", x, 0.56, -12, 0.1, 0.12, 24);
    b.box(steel, x, 0.23, -12, 0.087, 0.065, 24);
    for (let i = 0; i < 8; i++) {
      const z = -1 - i * 3;
      b.box(steel, x, -0.76, z, 0.22, 3.1, 0.22);
      b.box("#647893", x, 0.72, z, 0.26, 0.1, 0.26);
      b.box(i % 2 === 0 ? cyan : "#fb805b", x, 0.8, z, 0.19, 0.06, 0.19);
      if (i % 2) b.box("#4bc6e9", side * 3.28, 0.095, z, 0.08, 0.025, 1.55);
    }
    for (const z of [-3.8, -15.8]) {
      // Broken checkpoint canopy: keep the middle open to see the next gate.
      b.box("#1e2948", x, 1.68, z, 0.36, 3.5, 0.42);
      b.box("#364565", x, 1.1, z + 0.2, 0.41, 2.05, 0.11);
      b.box("#344c70", x - side * 0.35, 3.55, z, 0.35, 1.19, 0.42, side * 0.85);
      b.box(steel, x - side * 0.9, 3.89, z, 1.16, 0.29, 0.58);
      b.box("#acffff", x - side * 0.91, 3.74, z, 0.91, 0.06, 0.51);
      b.box("#5cbbd2", x - side * 0.2, 1.32, z + 0.26, 0.063, 1.65, 0.059);
      b.cylinder("#fc5975", x, 3.51, z, 0.115, 0.25);
      for (const dy of [-0.2, 0, 0.2]) b.box("#eea161", x, 0.8 + dy, z + 0.27, 0.32, 0.09, 0.035, -side * 0.46);
      b.box("#233755", x, 2.57, z + 0.25, 0.69, 0.63, 0.07);
      for (const d of signs) b.box("#78f8e8", x + d * 0.1, 2.57, z + 0.3, 0.32, 0.078, 0.05, -d * 0.88);
      // Baked pools of reflected light along the outside of the lanes.
      b.box("#395572", side * 2.67, 0.003, z - 0.31, 0.93, 0.005, 0.19, 0, -side * 0.35);
    }
    // Each cable segment meets its neighbour at the next mast.
    for (let i = 0; i < 12; i++) {
      const phase = (i % 6 + 0.5) * Math.PI / 6;
      const z = -4.8 - i * 2;
      const h = 3.28 - 0.78 * Math.sin(phase);
      b.box(steel, x + side * 0.185, h, z, 0.053, 0.064, 2.1, 0, 0, -0.199 * Math.cos(phase));
      if (i % 3 === 1) b.box("#fa8c78", x + side * 0.185, h, z, 0.077, 0.083, 0.51);
    }
  }
  return b.finish();
}

function makeIsland() {
  const b = new Batch();
  for (const side of signs) {
    for (let i = 0; i < 6; i++) {
      const x = (14 + i * 9) * side;
      const z = -46 + Math.cos(i * 3 + side) * 11;
      const h = 7.5 + Math.sin(i * 73 + side) * 3.5;
      b.peak("#533568", x, -2.1 + h * 0.5, z - 16, 14, h, 0.11 * side);
      b.peak("#36315c", x + 2, -4.4 + h * 0.45, z, 11, h, -0.12 * side);
    }
    // Container stacks, relay towers and two asymmetric dock cranes.
    for (let i = 0; i < 5; i++) {
      const x = (11.6 + i * 6.8) * side;
      const z = -23 + Math.sin(i * 3 + side) * 5;
      const h = 1.4 + i % 3;
      b.box("#111d38", x, -1, z, 7.3, 2.3, 7);
      b.box("#212e50", x, h / 2, z, 5.8, h, 5.85);
      b.box(i % 3 === 1 ? "#466182" : "#282b4a", x - side * 0.55, h + 0.29, z + 1, 3, 0.6, 3);
      for (let j = 0; j < 6; j++) {
        b.box(j % 3 ? "#77bdd6" : "#ec816a", x - 2.28 + j * 0.92, h - 0.46, z + 2.94, 0.52, 0.23, 0.06);
      }
      if (i % 2 === 0) {
        b.cylinder(steel, x + side * 1.53, h + 1.2, z, 0.17, 3.1);
        b.box("#ff5366", x + side * 1.53, h + 2.83, z, 0.19, 0.18, 0.2);
      }
    }
    const x = side * (side === 1 ? 14 : 10);
    const z = side > 0 ? -35 : -28;
    const h = side > 0 ? 8 : 6.5;
    b.box("#172440", x, 0, z, 8, 2, 6);
    for (const d of signs) {
      b.box(steel, x + d * 0.82, h / 2, z, 0.33, h, 0.72, d * 0.135);
      b.box(steel, x - side * 1.3, h + d * 0.21, z, 10, 0.21, 0.38, -0.06 * side);
    }
    b.box("#223051", x, h + 0.53, z, 1.64, 1.72, 1.56);
    b.box("#eead86", x, h + 0.61, z + 0.79, 1.28, 0.39, 0.058);
    b.box("#ff4974", x, h + 1.51, z, 0.21, 0.29, 0.2);
    b.box("#1a223c", x - side * 5.21, h - 1.41, z, 0.055, 3.3, 0.055);
    b.box("#242442", x - side * 5.21, h - 3.1, z, 0.63, 0.41, 0.4);
    b.box("#f88076", x - side * 5.21, h - 3.25, z + 0.21, 0.43, 0.06, 0.1);
  }
  return b.finish();
}

function makeWaves() {
  const b = new Batch();
  for (const side of signs) {
    for (let i = 0; i < 55; i++) {
      const x = side * (3.7 + ((i * 137 + 17) % 23));
      const z = -((i * 97.67) % SECTION_LENGTH);
      const c = i % 5 === 0 ? "#ac628d" : i % 2 === 0 ? "#396a83" : "#2d476e";
      b.box(c, x, -1.52, z, 0.55 + (i % 6) * 0.59, 0.04, 0.1 + (i % 3) * 0.08, 0, 0.025);
    }
  }
  return b.finish();
}

// Each mint lens is a field of split diamonds with just a few white facets.
// Vertex gradients and a narrow revealed seam replace a texture and bloom pass.
function lens(b: Batch, point: (u: number, v: number, depth: number) => Point, partial: boolean) {
  const shades = ["#419e76", "#5fc090", "#6cdaa3", "#77edaf", "#86ffc1"];
  const corners = [[1, 0], [0, 1], [-1, 0], [0, -1]];
  for (let y = -3; y <= 3; y++) {
    for (let x = -3; x <= 3; x++) {
      if ((x + y) % 2 !== 0) continue;
      const centre = point(x / 3, y / 3, 0.003);
      const value = Math.max(1, 4 - Math.floor(Math.hypot(x, y)));
      for (let i = 0; i < 4; i++) {
        const [ax, ay] = corners[i];
        const [bx, by] = corners[(i + 1) % 4];
        if (Math.max(Math.abs(x + ax), Math.abs(x + bx), Math.abs(y + ay), Math.abs(y + by)) > 3) continue;
        const light = (x === 0 && Math.abs(y) === 2 && (i === 0 || i === 3)) ||
          (x === -2 && y === 0 && i < 2);
        const a = point((x + ax * 0.972) / 3, (y + ay * 0.972) / 3, 0.003);
        const d = point((x + bx * 0.972) / 3, (y + by * 0.972) / 3, 0.003);
        const edge = light ? "#cfffd6" : shades[Math.max(0, value - 1 - i % 2)];
        b.triangle(centre, a, d, light ? "#e1ffeb" : shades[value], edge, edge);
      }
    }
  }
  if (partial) b.triangle(point(-1, -1, 0.01), point(1, 1, 0.01), point(-1, 1, 0.01), "#29383f", "#425356", "#233043");
}

function makeCargo() {
  const b = new Batch();
  function block(x: number, y: number, z: number) {
    b.box("#1b2d37", x, y, z, 0.92, 0.97, 0.94);
    lens(b, (u, v, d) => [x + u * 0.411, y + v * 0.434, z + 0.47 + d], false);
    lens(b, (u, v, d) => [x + u * 0.411, y + 0.485 + d, z - v * 0.42], true);
    for (const sign of signs) {
      if (y > 1 || x * sign > 0) {
        lens(b, (u, v, d) => [x + sign * (0.46 + d), y + v * 0.434, z - u * sign * 0.42], true);
      }
      b.box("#42545b", x + sign * 0.439, y, z + 0.471, 0.039, 0.94, 0.027);
      b.box("#354650", x, y + sign * 0.464, z + 0.474, 0.91, 0.037, 0.03);
      b.box("#253642", x + sign * 0.34, y - sign * 0.405, z + 0.485, 0.135, 0.092, 0.035);
    }
    b.box("#21313d", x, y, z + 0.486, 1.18, 0.062, 0.023, -0.811);
    b.box("#425558", x, y + 0.013, z + 0.5, 1.17, 0.014, 0.013, -0.811);
    b.box("#1d2e39", x, y + 0.497, z, 1.18, 0.019, 0.06, 0, 0.79);
  }
  // Offset the third cube in depth to expose both lower lids. All three are
  // baked together and still occupy one blocked lane / one draw batch.
  b.box("#142233", 0, 0.059, 0.19, 1.886, 0.118, 1.25);
  b.box("#334652", 0, 0.087, 0.828, 1.87, 0.036, 0.032);
  block(-0.464, 0.602, 0.319);
  block(0.464, 0.602, 0.319);
  block(0.115, 1.579, 0.099);
  return b.finish();
}

function makeGate(duck: boolean) {
  const b = new Batch();
  const c = duck ? lavender : amber;
  const y = duck ? 1.58 : 0.43;
  for (const side of signs) {
    b.box("#253348", side * 0.92, y / 2, 0, 0.118, y, 0.25);
    b.box("#485e73", side * 0.92, 0.09, 0, 0.19, 0.18, 0.42);
    b.box(c, side * 0.92, 0.092, 0.216, 0.14, 0.043, 0.027);
    if (duck) {
      // Segmented dock shutter guides, well outside the slide opening.
      b.box("#8298a5", side * 0.925, 0.68, 0.136, 0.032, 1.09, 0.018);
      b.box(c, side * 0.92, 1.125, 0.157, 0.109, 0.071, 0.021);
    }
  }
  b.box("#302142", 0, y, 0, 1.98, 0.64, 0.32);
  b.box(duck ? "#6939a4" : "#b84932", 0, y, 0.15, 1.85, 0.48, 0.07);
  for (const side of signs) {
    b.box(c, 0, y + side * 0.291, 0.17, 1.97, 0.05, 0.07);
    b.box("#fff5c9", side * 0.137, y, 0.21, 0.38, 0.101, 0.06, side * (duck ? 1 : -1) * 0.68);
    b.box(steel, side * 0.665, y, 0.193, 0.46, 0.41, 0.014);
    for (const x of [0.54, 0.775]) b.box(c, x * side, y, 0.208, 0.095, 0.36, 0.026, side * (duck ? 1 : -1) * 0.42);
  }
  return b.finish();
}

// The pickup is a decorative light sculpted in silhouette. All facets, the
// cyan lens highlight, rim and handle share a single instanced geometry.
function makeSpike() {
  const b = new Batch();
  const dark = "#08141f";
  const luminous = "#29fff5";
  const arc = (a: number, r: number, y: number): Point => [Math.sin(a) * r, y, Math.cos(a) * r];
  const lens = ["#72fffe", "#28fafa", "#00dadd", "#00bdbf", "#01aeaf", "#02c2c1", "#11e9e2", "#52fffd",
    "#a3ffff", "#51fff4", "#09d7d1", "#0dbabd", "#00babe", "#00d4d6", "#05fdf2", "#bcffff"];
  function band(y: number, radius: number, top: number, rim: number, colours: string[]) {
    for (let i = 0; i < 16; i++) {
      const a = i * Math.PI / 8;
      const end = (i + 1) * Math.PI / 8;
      const v1 = arc(a, radius, y), v2 = arc(end, radius, y);
      const v3 = arc(end, rim, top), v4 = arc(a, rim, top);
      const left = colours[i % colours.length], right = colours[(i + 1) % colours.length];
      b.triangle(v1, v2, v3, left, right, right);
      if (rim !== 0) b.triangle(v1, v3, v4, left, right, left);
    }
  }
  band(-0.303, 0.131, 0.328, 0.145, lens);
  band(-0.019, 0.145, 0.007, 0.145, [dark]);
  band(0.309, 0.144, 0.336, 0.174, ["#0a2530"]);
  band(0.336, 0.174, 0.352, 0.174, [dark]);
  band(0.352, 0.169, 0.381, 0.169, lens);
  band(0.381, 0.174, 0.402, 0.174, [dark]);
  band(0.402, 0.174, 0.432, 0.128, ["#142c36", "#102330", "#243748", dark]);
  band(0.432, 0.128, 0.432, 0, ["#192734"]);
  b.box(dark, 0, 0.506, 0, 0.147, 0.022, 0.056);
  for (const side of signs) b.box(dark, side * 0.067, 0.467, 0, 0.024, 0.092, 0.056, side * 0.16);

  // Three clipped corners and luminous seams around a low, faceted plinth.
  const rim: Point[] = [];
  for (let i = 0; i < 3; i++) {
    const a = 0.506 + i * Math.PI * 2 / 3;
    for (const angle of [-0.228, -0.031, 0.031, 0.228, Math.PI / 3 - 0.04, Math.PI / 3 + 0.04]) {
      rim.push(arc(a + angle, Math.abs(angle) < 0.3 ? 0.31 : 0.188, 0));
    }
    const x = Math.sin(a), z = Math.cos(a);
    b.box(dark, x * 0.145, 0.011, z * 0.145, 0.053, 0.644, 0.026, 0, a);
    for (const y of [-0.269, 0.286]) b.box("#122432", x * 0.146, y, z * 0.146, 0.078, 0.071, 0.032, 0, a);
  }
  const scale = ([x, , z]: Point, size: number, y: number): Point => [x * size, y, z * size];
  const inner = ([x, , z]: Point) => scale([x, 0, z], 0.146 / Math.hypot(x, z), -0.284);
  for (let i = 0; i < rim.length; i++) {
    const a = rim[i], b2 = rim[(i + 1) % rim.length];
    const edge = i % 3 === 1;
    const bottomA = scale(a, 0.96, -0.506), bottomB = scale(b2, 0.96, -0.506);
    const topA = scale(a, 1, -0.404), topB = scale(b2, 1, -0.404);
    b.triangle(bottomA, bottomB, topB, edge ? luminous : dark);
    b.triangle(bottomA, topB, topA, edge ? luminous : "#0c1925");
    b.triangle(topA, topB, inner(b2), edge ? luminous : "#132331", edge ? luminous : "#1b3a49", edge ? luminous : "#235b64");
    b.triangle(topA, inner(b2), inner(a), edge ? luminous : "#22404e", edge ? luminous : "#327680", edge ? luminous : "#132836");
    b.triangle(inner(a), inner(b2), [0, -0.284, 0], "#142e3d");
  }
  return b.finish();
}

// Falloff is baked into vertex alpha. The shared discs give the pickups a
// halo and cast light on the deck without dynamic lights or full-screen bloom.
function makeGlow() {
  const positions = [0, 0, 0], rgba = [1, 1, 1, 1], indices: number[] = [];
  const edges = 14;
  for (let i = 0; i < edges; i++) {
    const a = Math.PI * 2 * i / edges;
    const x = Math.cos(a), y = Math.sin(a);
    positions.push(0.46 * x, 0.46 * y, 0, x, y, 0);
    rgba.push(1, 1, 1, 0.32, 1, 1, 1, 0);
    const j = 1 + i * 2, next = 1 + ((i + 1) % edges) * 2;
    indices.push(0, j, next, j, j + 1, next + 1, j, next + 1, next);
  }
  const g = new BufferGeometry();
  g.setAttribute("position", new Float32BufferAttribute(positions, 3));
  g.setAttribute("color", new Float32BufferAttribute(rgba, 4));
  g.setIndex(indices);
  return g;
}

function makeImpact() {
  const b = new Batch();
  for (let i = 0; i < 10; i++) {
    const angle = i * Math.PI / 5;
    b.box(i % 2 === 0 ? "#fff5c9" : "#ff965f", Math.sin(angle) * 0.55, Math.cos(angle) * 0.55, 0,
      0.048, 0.115 + 0.14 * (i % 2), 0.044, -angle);
  }
  return b.finish();
}

export function buildCourse() {
  const obstacles: Record<Obstacle, BufferGeometry> = {
    cargo: makeCargo(), hurdle: makeGate(false), lintel: makeGate(true),
  };
  return {
    pier: makePier(), islands: makeIsland(), waves: makeWaves(),
    spike: makeSpike(), glow: makeGlow(), impact: makeImpact(), ...obstacles,
  };
}
