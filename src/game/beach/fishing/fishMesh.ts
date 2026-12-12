import { BufferGeometry, Color, Float32BufferAttribute, Vector3 } from "three";
import type { Fish } from "./angling";

// The body follows a curved spine in its sagittal plane. A station describes
// the centre, dorsoventral radius and depth. All dimensions are in metres.
export type Station = [x: number, y: number, height: number, depth: number];
export type Point = [number, number, number];
export type Species = Fish["id"];
export const patterns = {
  badut: 0, buntal: 1, pari: 2, marlin: 3, koi: 4,
  sungut: 5, arwana: 6, kuda: 7, naga: 8, feniks: 9,
} as const satisfies Record<Species, number>;

export const surface = { trunk: 0, membrane: 1, eye: 2, solid: 3, glow: 4 } as const;
const { abs, cos, sin, sqrt, min, max, PI } = Math;

function sample(path: (Point | Station)[], u: number, axis: number) {
  const count = path.length - 1, p = min(1, max(0, u)) * count;
  const i = min(count - 1, Math.floor(p)), t = p - i;
  const a = path[Math.max(0, i - 1)][axis], b = path[i][axis];
  const c = path[i + 1][axis], d = path[min(count, i + 2)][axis];
  return b + 0.5 * t * (c - a + t * (2*a - 5*b + 4*c - d + t * (3*(b - c) + d - a)));
}

const vector = (p: Point) => new Vector3(...p);

// Every anatomical part feeds the same indexed mesh. The extra four
// components identify its local coordinates, tissue type and species, so
// scales, irises and fin rays can be painted in the same draw without textures.
export class FishMesh {
  private readonly xyz: number[] = [];
  private readonly rgb: number[] = [];
  private readonly channels: number[] = [];
  private readonly indices: number[] = [];
  private readonly paint = new Color();

  constructor(private readonly id: Species, private readonly spine: Station[], private readonly low: boolean) {}

  private add(p: Point, tint: Color | string, kind: number, u = 0, v = 0) {
    const c = typeof tint === "string" ? this.paint.set(tint) : tint;
    this.rgb.push(c.r, c.g, c.b);
    this.channels.push(u, v, kind, patterns[this.id]);
    this.xyz.push(...p);
    return this.xyz.length / 3 - 1;
  }

  private strip(a: number, b: number, n: number, closed = true) {
    for (let i = 0; i < (closed ? n : n - 1); i++) {
      const j = (i + 1) % n;
      this.indices.push(a + i, a + j, b + i, a + j, b + j, b + i);
    }
  }

  // Local transverse frame keeps rings perpendicular around the curled
  // seahorse and the serpentine spine. Fins and gill seams sample this, too.
  private section(t: number) {
    const s = this.spine;
    const dx = sample(s, t + 0.001, 0) - sample(s, t - 0.001, 0);
    const dy = sample(s, t + 0.001, 1) - sample(s, t - 0.001, 1);
    const r = max(0.0007, sample(s, t, 2)) / max(1e-6, Math.hypot(dx, dy));
    return { x: sample(s,t,0), y: sample(s,t,1), nx: -r*dy, ny: r*dx, z: max(0.0007, sample(s,t,3)) };
  }

  flank(t: number, y: number, side: number, relief = 0): Point {
    const s = this.section(t);
    return [s.x + y*s.nx, s.y + y*s.ny, side * (s.z * sqrt(max(0, 1-y*y)) + relief)];
  }

  trunk(back: string, flank: string, belly: string) {
    const dark = new Color(back), light = new Color(belly), base = new Color(flank);
    const n = this.low ? 10 : 22, steps = (this.spine.length - 1) * (this.low ? 1 : 3);
    const c = new Color();
    for (let i = 0; i <= steps; i++) {
      const t = i / steps, s = this.section(t), start = this.xyz.length / 3;
      for (let j = 0; j < n; j++) {
        const angle = 2 * PI * j / n, y = cos(angle), z = sin(angle);
        const shade = this.id === "pari" ? 1 - abs(z) : y;
        c.copy(base).lerp(shade > 0 ? dark : light, Math.min(1, abs(shade) ** 1.7));
        this.add([s.x + s.nx*y, s.y + s.ny*y, s.z*z], c, surface.trunk, t, y);
      }
      if (i) this.strip(start - n, start, n);
      if (i === 0 || i === steps) {
        for (let j = 1; j < n - 1; j++) {
          if (i) this.indices.push(start, start + j, start + j + 1);
          else this.indices.push(start, start + j + 1, start + j);
        }
      }
    }
  }

  // A flexible fin is a curved grid between two roots and a scalloped
  // outer edge. Ray coordinates remain continuous across the whole web.
  web(left: Point, right: Point, edge: Point[], color: string, rim: string, curve = 0.012,
    root?: (t: number) => Point) {
    const segments = (edge.length - 1) * (this.low ? 2 : 4), rows = this.low ? 2 : 4;
    const rootTint = new Color(color), edgeTint = new Color(rim), tint = new Color();
    for (let i = 0; i <= segments; i++) {
      const u = i / segments, start = this.xyz.length / 3;
      const x = sample(edge,u,0), y = sample(edge,u,1), z = sample(edge,u,2);
      const [a, b, c] = root ? root(u) : [
        left[0] + (right[0] - left[0]) * u,
        left[1] + (right[1] - left[1]) * u,
        left[2] + (right[2] - left[2]) * u,
      ];
      for (let j = 0; j <= rows; j++) {
        const v = j / rows, arch = sin(PI * v);
        const fold = curve * (arch + 0.18 * sin(u * 19) * v);
        tint.copy(rootTint).lerp(edgeTint, v * v);
        this.add([a + (x-a)*v - curve * arch * 0.25, b + (y-b)*v, c + (z-c)*v + fold],
          tint, surface.membrane, u, v);
      }
      if (i) this.strip(start - rows - 1, start, rows + 1, false);
    }
  }

  // Tapered spines, raised operculum seams and flexible whiskers. A parallel
  // transported basis avoids twists on the anglerfish's recurved filament.
  cord(path: Point[], from: number, to: number, color: string, end = color) {
    const sides = this.low ? 4 : 6, segments = (path.length - 1) * (this.low || path.length === 2 ? 1 : path.length > 4 ? 4 : 2);
    const p = new Vector3(), axis = new Vector3(), side = new Vector3(), up = new Vector3();
    const a = new Color(color), b = new Color(end), c = new Color();
    for (let i = 0; i <= segments; i++) {
      const t = i / segments, start = this.xyz.length / 3;
      axis.set(
        sample(path,t+0.001,0) - sample(path,t-0.001,0),
        sample(path,t+0.001,1) - sample(path,t-0.001,1),
        sample(path,t+0.001,2) - sample(path,t-0.001,2),
      ).normalize();
      if (!i) side.set(0,0,1);
      side.projectOnPlane(axis);
      if (side.lengthSq() < 0.001) side.set(1,0,0).projectOnPlane(axis);
      side.normalize();
      up.crossVectors(axis, side);
      const x = sample(path,t,0), y = sample(path,t,1), z = sample(path,t,2);
      const r = from + (to-from)*t;
      c.copy(a).lerp(b, t);
      for (let k = 0; k < sides; k++) {
        const theta = k * 2 * PI / sides;
        p.set(x,y,z).addScaledVector(side, cos(theta)*r).addScaledVector(up, sin(theta)*r);
        this.add([p.x,p.y,p.z], c, surface.solid);
      }
      if (i) this.strip(start - sides, start, sides);
    }
  }

  eye(t: number, y: number, radius: number, sign: number, iris: string) {
    const center = vector(this.flank(t,y,sign,0.001));
    const u = vector(this.flank(t+0.006,y,sign)).sub(vector(this.flank(t-0.006,y,sign))).normalize();
    const v = vector(this.flank(t,y+0.012,sign)).sub(vector(this.flank(t,y-0.012,sign))).projectOnPlane(u).normalize();
    const n = new Vector3().crossVectors(u, v).multiplyScalar(sign);
    const p = new Vector3(), sides = this.low ? 8 : 18;
    const rings = this.low ? [1.08,0.8,0.001] : [1.08,0.98,0.78,0.44,0.001];
    for (let i = 0; i < rings.length; i++) {
      const r = rings[i], start = this.xyz.length / 3;
      for (let j = 0; j < sides; j++) {
        const angle = 2 * PI * j / sides, x = cos(angle) * r, y = sin(angle) * r;
        p.copy(center).addScaledVector(u, radius*x).addScaledVector(v, radius*y)
          .addScaledVector(n, radius * (0.58 - r*r*0.68));
        this.add([p.x,p.y,p.z], iris, surface.eye, x, y);
      }
      if (i) this.strip(start - sides, start, sides);
    }
  }

  pearl(center: Point, r: number) {
    const n = this.low ? 6 : 12, levels = this.low ? 4 : 9;
    for (let i = 0; i <= levels; i++) {
      const a = 0.001 + (PI - 0.002) * i / levels, start = this.xyz.length / 3;
      for (let j = 0; j < n; j++) {
        const b = 2*PI*j/n;
        this.add([center[0] + r*sin(a)*cos(b), center[1] + r*cos(a), center[2] + r*sin(a)*sin(b)],
          "#ffe792", surface.glow);
      }
      if (i) this.strip(start - n, start, n);
    }
  }

  finish() {
    const g = new BufferGeometry();
    g.setAttribute("position", new Float32BufferAttribute(this.xyz, 3));
    g.setAttribute("color", new Float32BufferAttribute(this.rgb, 3));
    g.setAttribute("fishDetail", new Float32BufferAttribute(this.channels, 4));
    g.setIndex(this.indices);
    g.computeVertexNormals();
    return g;
  }
}
