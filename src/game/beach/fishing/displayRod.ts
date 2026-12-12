import { BufferGeometry, Color, Float32BufferAttribute } from "three";
import type { Rod } from "./angling";

export type RodId = Rod["id"];
export type Point = [number, number, number];
export type Profile = [number, number, string][]; // axial position, radius, enamel

// Common palette and silhouette for Pak Ranu's rack and the moving tackle.
// No gallery or HUD imports here: the rack is part of the island's static batch.
export const finishes = {
  bambu:  { blank: "#86b257", edge: "#deffa1", metal: "#eebe6c", grip: "#875037", wrap: "#274d39" },
  karang: { blank: "#219e9d", edge: "#99ffea", metal: "#ff9973", grip: "#46395a", wrap: "#15435c" },
  angin:  { blank: "#ec8741", edge: "#ffe09e", metal: "#f7d797", grip: "#552c35", wrap: "#8c3521" },
  bulan:  { blank: "#9a5ceb", edge: "#f7c4ff", metal: "#ffcf84", grip: "#30214d", wrap: "#422779" },
} as const;

export class TackleMesh {
  private readonly xyz: number[] = [];
  private readonly rgb: number[] = [];
  private readonly index: number[] = [];
  private readonly color = new Color();

  point(x: number, y: number, z: number, tint: string, shade = 1) {
    const c = this.color.set(tint);
    this.rgb.push(c.r * shade, c.g * shade, c.b * shade);
    this.xyz.push(x, y, z);
    return this.xyz.length / 3 - 1;
  }

  tri(a: number, b: number, c: number) { this.index.push(a, b, c); }

  bridge(a: number, b: number, sides: number) {
    for (let i = 0; i < sides; i++) {
      const j = (i + 1) % sides;
      this.tri(a + i, a + j, b + i);
      this.tri(a + j, b + j, b + i);
    }
  }

  // Lathed sections share vertices, including their baked glint. A metal
  // ferrule costs two extra rings, never a new material or another draw.
  turn(stops: Profile, sides: number, axis: "x" | "z" = "z", [ox, oy, oz]: Point = [0, 0, 0]) {
    for (let s = 0; s < stops.length; s++) {
      const [d, r, tint] = stops[s], start = this.xyz.length / 3;
      for (let i = 0; i < sides; i++) {
        const a = 2 * Math.PI * i / sides;
        const c = Math.cos(a), h = Math.sin(a);
        const light = axis === "z" ? h * 0.65 - c * 0.76 : c * 0.7 + h * 0.71;
        const value = 0.78 + 0.36 * light + 0.56 * Math.max(0, light) ** 19;
        if (axis === "z") this.point(ox + c * r, oy + h * r, oz + d, tint, value);
        else this.point(ox + d, oy + c * r, oz + h * r, tint, value);
      }
      if (s) this.bridge(start - sides, start, sides);
    }
  }

  // Creased leaf, coral tip, feather or fin. All four faces meet at a ridge.
  foil(base: Point, end: Point, width: number, tint: string, vein: string) {
    const [x, y, z] = base, [u, v, w] = end;
    const mx = (x + u) / 2, my = (y + v) / 2, mz = (z + w) / 2;
    const scale = width / Math.max(0.001, Math.hypot(v - y, w - z));
    const dy = (w - z) * scale, dz = (y - v) * scale;
    const a = this.point(x, y, z, tint, 0.55), b = this.point(u, v, w, vein);
    const l = this.point(mx, my + dy, mz + dz, tint), r = this.point(mx, my - dy, mz - dz, tint, 0.74);
    for (const sign of [-1, 1]) {
      const top = this.point(mx + sign * width * 0.46, my, mz, vein);
      const i = sign === 1 ? l : r, j = sign === 1 ? r : l;
      this.tri(a, i, top); this.tri(top, i, b);
      this.tri(a, top, j); this.tri(j, top, b);
    }
  }

  finish() {
    const geo = new BufferGeometry();
    geo.setAttribute("position", new Float32BufferAttribute(this.xyz, 3));
    geo.setAttribute("color", new Float32BufferAttribute(this.rgb, 3));
    geo.setIndex(this.index);
    geo.computeVertexNormals();
    return geo;
  }
}

export function crest(mesh: TackleMesh, id: RodId) {
  const f = finishes[id];
  const leaves = { bambu: 2, karang: 3, angin: 3, bulan: 4 }[id];
  for (let i = 0; i < leaves; i++) {
    const t = i / (leaves - 1);
    const reach = id === "angin" ? 0.145 - t * 0.078 : id === "bulan" ? 0.063 + Math.sin(2.8 * t) * 0.05 : 0.072 + t * 0.027;
    const rise = id === "angin" || id === "bulan" ? -0.103 + t * 0.04 : 0.061 - t * 0.084;
    const z = 0.173 + t * 0.094;
    mesh.foil([0, 0.018, z], [0, reach, z + rise], 0.021, i % 2 ? f.metal : f.blank, f.edge);
  }
}

// Shop LOD: +Y, butt on the floor, reel outward (+Z); fewer than 500 triangles.
export function buildDisplayRod(id: RodId) {
  const m = new TackleMesh(), f = finishes[id];
  m.turn([
    [-0.24, 0.044, f.metal], [-0.213, 0.046, f.metal], [-0.209, 0.04, f.grip],
    [-0.11, 0.035, f.grip], [-0.103, 0.041, f.metal], [-0.091, 0.041, f.metal],
    [-0.087, 0.038, f.wrap], [0.125, 0.038, f.grip], [0.132, 0.04, f.metal],
    [0.165, 0.036, f.metal], [0.18, 0.031, f.blank], [0.48, 0.026, f.blank],
    [0.49, 0.032, f.metal], [0.534, 0.03, f.metal], [0.54, 0.025, f.blank],
    [1.02, 0.019, f.blank], [1.035, 0.021, f.edge], [1.063, 0.021, f.edge],
    [1.075, 0.018, f.blank], [1.575, 0.012, f.blank], [1.586, 0.014, f.metal], [1.62, 0.011, f.edge],
  ], 6);
  m.turn([
    [-0.05, 0.012, f.metal], [-0.047, 0.084, f.wrap], [-0.034, 0.09, f.metal],
    [-0.029, 0.058, f.blank], [0.037, 0.058, f.edge], [0.04, 0.091, f.metal],
    [0.06, 0.086, f.wrap], [0.065, 0.055, f.wrap], [0.068, 0.039, f.metal], [0.069, 0.001, f.metal],
  ], 8, "x", [0, -0.065, 0]);
  for (const z of [0.51, 1.05, 1.59]) {
    m.foil([0, -0.01, z - 0.026], [0, -0.083 + z * 0.026, z], 0.014, f.wrap, f.metal);
  }
  crest(m, id);
  return m.finish().rotateX(-Math.PI / 2).rotateY(-Math.PI / 2).translate(0, 0.24, 0);
}
