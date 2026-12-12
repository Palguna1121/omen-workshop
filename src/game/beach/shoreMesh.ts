import { type Color, Int8BufferAttribute, Uint16BufferAttribute } from "three";
import { fire } from "./navigation";
import { ShopMesh, type P } from "./shopMesh";

export const turn = Math.PI * 2;
export const sides = [-1, 1];

export function rng(seed: number) {
  return () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

/** Indexed surfaces, with sky light, salt stains and fire spill baked at creation. */
export class ShoreMesh extends ShopMesh {
  constructor(readonly low: boolean, private readonly byFire = false) { super(); }

  // Triangulated rock strata: the upper and lower rings share fractures.
  // A slanted, off-centre crown keeps the stones from looking like gemstones.
  stone(x: number, y: number, z: number, w: number, h: number, d: number,
    base: string, top: string, n = 7) {
    const random = rng((x*19873 + z*2097 + d*1139) | 0);
    const start = this.xyz.length / 3;
    const angle = random();
    const sx = (random()-.5)*.53, sz = (random()-.5)*.43;
    const columns = Array.from({length:n}, (_,i) => {
      const a = angle + turn*(i + .42*random())/n;
      const r = .82+random()*.31;
      return [r*Math.sin(a), r*Math.cos(a), .54 + random()*.33];
    });
    for (let j=0; j<3; j++) {
      const scale = [.81,1,.68][j];
      for (const [u,v,t] of columns) {
        const elevation = j===0 ? -.85 : j===1 ? t-.55 : t;
        this.point([x+w*(u*scale+sx*elevation), y+h*elevation,
          z+d*(v*scale+sz*elevation)], j===2 ? top : base);
      }
      if (j) this.bridge(start+(j-1)*n, start+j*n, n);
    }
    const crown = this.point([x+w*sx*.85, y+h*.96, z+d*sz*.85], top);
    for (let i=0; i<n; i++) this.faces.push(crown,start+2*n+i,start+2*n+(i+1)%n);
    // The cut bottom is buried under sand or below the waterline.
  }

  /** Shared normals along a weathered stone sheet. Keep each sharp lip separate. */
  stainedSheet(rows: { p: P; paint: Color }[][], flip = false) {
    const start = this.xyz.length / 3, cols = rows[0].length;
    for (const row of rows) for (const {p,paint} of row) this.point(p,paint);
    for (let y=0;y<rows.length-1;y++) for(let x=0;x<cols-1;x++){
      const a=start+y*cols+x, b=a+1, c=a+cols+1, d=a+cols;
      if(flip) this.faces.push(a,c,b,a,d,c);
      else this.faces.push(a,b,c,a,c,d);
    }
  }

  // Curved tapered ribbon. Vertex colour shades the root and picks out a sun tip.
  blade(base: P, mid: P, tip: P, dx: number, dz: number, shade: string, sun: string) {
    const a = this.point([base[0]-dx, base[1], base[2]-dz], shade);
    this.point([base[0]+dx, base[1], base[2]+dz], shade);
    this.point([mid[0]-.67*dx, mid[1], mid[2]-.67*dz], sun);
    this.point([mid[0]+.67*dx, mid[1], mid[2]+.67*dz], sun);
    this.point(tip, sun);
    this.faces.push(a,a+1,a+2, a+2,a+1,a+3, a+2,a+3,a+4);
  }

  // Low-sided tapered post, path or rope; end caps are in the same batch.
  rodBetween(c: string, p: P, q: P, r: number, tip = r, n = 5) {
    this.tube(c,[p,q],[r,tip],n);
  }

  finish() {
    const geometry = this.indexedGeometry();
    const normals = geometry.getAttribute("normal");
    const packed = new Int8BufferAttribute(this.xyz.length, 3, true);
    const paint = new Uint16BufferAttribute(this.tint.length, 3, true);
    for (let i=0; i<normals.count; i++) {
      const j = 3*i;
      const nx = normals.getX(i), ny = normals.getY(i), nz = normals.getZ(i);
      const sun = Math.max(0, .42*nx+.72*ny-.54*nz);
      const sky = .73 + .17*ny + .35*sun;
      let warm = 0;
      if (this.byFire) {
        const x = this.xyz[j]-fire.x, y = this.xyz[j+1]-.57, z = this.xyz[j+2]-fire.z;
        const facing = Math.max(0, -x*nx-y*ny-z*nz);
        warm = (.23+.88*facing) / (.56+x*x+y*y+z*z);
      }
      packed.setXYZ(i,nx,ny,nz);
      paint.setXYZ(i, Math.min(1,this.tint[j]*(sky+.95*warm)+.15*warm),
        Math.min(1,this.tint[j+1]*(sky+.31*warm)+.041*warm),
        Math.min(1,this.tint[j+2]*(.24+.75*sky)+.006*warm));
    }
    // 21 B/vertex instead of 36 B, while retaining high precision for dark paint.
    geometry.setAttribute("normal", packed);
    geometry.setAttribute("color", paint);
    geometry.computeBoundingSphere();
    return geometry;
  }
}
