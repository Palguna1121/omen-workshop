import {
  BufferGeometry, Color, Euler, Float32BufferAttribute, Quaternion, Vector3,
} from "three";

export type P = [number, number, number];
export type Ring = [y: number, rx: number, rz?: number, dz?: number, tint?: string];
const tau = 2 * Math.PI;

// One indexed, vertex-painted mesh. Profiles share edge vertices, whereas
// board faces meet at a hard edge. No per-prop materials, lights or textures.
export class ShopMesh {
  protected readonly xyz: number[] = [];
  protected readonly tint: number[] = [];
  protected readonly faces: number[] = [];
  protected readonly paints = new Map<string, Color>();

  protected point(p: P, paint: string | Color) {
    let c: Color;
    if (typeof paint === "string") {
      c = this.paints.get(paint) ?? new Color(paint);
      this.paints.set(paint, c);
    } else c = paint;
    this.xyz.push(...p);
    this.tint.push(c.r, c.g, c.b);
    return this.xyz.length / 3 - 1;
  }

  patch(c: string, ...p: P[]) {
    const start = this.xyz.length / 3;
    for (const v of p) this.point(v, c);
    for (let i = 2; i < p.length; i++) this.faces.push(start, start + i - 1, start + i);
  }

  box(c: string, [x, y, z]: P, [w, h, d]: P, rotation?: P) {
    const q = rotation && new Quaternion().setFromEuler(new Euler(...rotation, "YXZ"));
    const v: P[] = [];
    for (let i = 0; i < 8; i++) {
      const p = new Vector3((i & 1 ? w : -w) / 2, (i & 2 ? h : -h) / 2, (i & 4 ? d : -d) / 2);
      if (q) p.applyQuaternion(q);
      v.push([p.x + x, p.y + y, p.z + z]);
    }
    for (const [a,b,d,e] of [[4,5,7,6], [1,0,2,3], [0,4,6,2], [5,1,3,7], [6,7,3,2], [0,1,5,4]]) {
      this.patch(c, v[a], v[b], v[d], v[e]);
    }
  }

  protected bridge(a: number, b: number, n: number) {
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      this.faces.push(a+i, a+j, b+i, a+j, b+j, b+i);
    }
  }

  // Revolve an elliptical profile; each section has its own centre and colour.
  profile(c: string, x: number, z: number, rings: Ring[], n = 12) {
    let previous = 0;
    for (let i = 0; i < rings.length; i++) {
      const [y, rx, rz = rx, dz = 0, color = c] = rings[i];
      const start = this.xyz.length / 3;
      for (let j = 0; j < n; j++) {
        const a = tau * j / n;
        this.point([x + rx * Math.sin(a), y, z + dz + rz * Math.cos(a)], color);
      }
      if (i) this.bridge(previous, start, n);
      previous = start;
      if (i === 0 || i === rings.length - 1) {
        const center = this.point([x, y, z + dz], color);
        for (let j = 0; j < n; j++) {
          const p = start + j, q = start + (j + 1) % n;
          this.faces.push(center, i ? p : q, i ? q : p);
        }
      }
    }
  }

  oval(c: string, [x,y,z]: P, [w,h,d]: P, n = 10, steps = 5) {
    const rings: Ring[] = [];
    for (let i = 0; i < steps; i++) {
      const angle = Math.PI * ((i + .5) / steps - .5);
      rings.push([y + h * Math.sin(angle), w * Math.cos(angle), d * Math.cos(angle)]);
    }
    this.profile(c, x, z, rings, n);
  }

  // Transport a perpendicular frame along the path so elbows, ropes and the
  // rims of the reading glasses keep a round cross section around bends.
  tube(c: string, path: P[], radius: number | number[], n = 6) {
    const axis = new Vector3(), across = new Vector3(), depth = new Vector3();
    const first = this.xyz.length / 3;
    for (let i = 0; i < path.length; i++) {
      const a = path[Math.max(i - 1, 0)], b = path[Math.min(i + 1, path.length - 1)];
      axis.set(b[0]-a[0], b[1]-a[1], b[2]-a[2]).normalize();
      if (!i) across.set(Math.abs(axis.x) < .93 ? 1 : 0, Math.abs(axis.x) < .93 ? 0 : 1, 0);
      across.addScaledVector(axis, -axis.dot(across)).normalize();
      depth.crossVectors(across, axis);
      const [x,y,z] = path[i];
      const r = typeof radius === "number" ? radius : radius[i];
      for (let j = 0; j < n; j++) {
        const u = r * Math.sin(tau * j / n), v = r * Math.cos(tau * j / n);
        this.point([x + across.x*u + depth.x*v, y + across.y*u + depth.y*v, z + across.z*u + depth.z*v], c);
      }
      if (i) this.bridge(first + (i-1)*n, first + i*n, n);
    }
    const last = first + (path.length - 1) * n;
    for (let i = 2; i < n; i++) this.faces.push(first, first + i, first + i-1, last, last + i-1, last + i);
  }

  rod(g: BufferGeometry, origin: P, tilt: number) {
    const a = g.getAttribute("position"), c = g.getAttribute("color");
    const first = this.xyz.length / 3;
    const v = new Vector3();
    const q = new Quaternion().setFromAxisAngle(new Vector3(0,0,1), tilt);
    for (let i = 0; i < a.count; i++) {
      v.fromBufferAttribute(a, i).applyQuaternion(q);
      this.xyz.push(v.x + origin[0], v.y + origin[1], v.z + origin[2]);
      this.tint.push(c.getX(i), c.getY(i), c.getZ(i));
    }
    const index = g.index;
    for (let i = 0; i < (index?.count ?? a.count); i++) this.faces.push(first + (index ? index.getX(i) : i));
    g.dispose();
  }

  protected indexedGeometry() {
    const geometry = new BufferGeometry();
    geometry.setIndex(this.faces);
    geometry.setAttribute("position", new Float32BufferAttribute(this.xyz, 3));
    geometry.computeVertexNormals();
    return geometry;
  }

  finish(center: number) {
    const geometry = this.indexedGeometry();
    const normals = geometry.getAttribute("normal");
    // Soft key from the left, cool reflected water and amber spill beneath
    // the pendant lights. Baked once, including on low graphics settings.
    for (let i = 0; i < normals.count; i++) {
      const j = 3 * i;
      const x = this.xyz[j], y = this.xyz[j+1], z = this.xyz[j+2];
      const nx = normals.getX(i), ny = normals.getY(i), nz = normals.getZ(i);
      const sun = Math.max(0, -.52 * nx + .72 * ny + .45 * nz);
      const front = Math.max(0, nz);
      const lamp = .52 * Math.exp(-3 * ((Math.abs(x)-1.48)**2 + (y-1.91)**2 + (z-.63)**2));
      const light = .49 + .42*sun + .26*front + .13*ny + lamp;
      this.tint[j] *= light + .055 * sun;
      this.tint[j+1] *= light - .24 * lamp;
      this.tint[j+2] *= .22 + .77 * light - .42 * lamp;
    }
    geometry.setAttribute("color", new Float32BufferAttribute(this.tint, 3));
    geometry.translate(center, 0, 0);
    geometry.computeBoundingSphere();
    return geometry;
  }
}
