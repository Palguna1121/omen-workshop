import {
  BoxGeometry, BufferGeometry, Color, CylinderGeometry, Euler,
  Float32BufferAttribute, Matrix4, PlaneGeometry, Quaternion, Vector3,
} from "three";
import { destinations, fire, shore } from "./navigation";
import { camp } from "./camp";
import { horizon } from "./headland";
import { pier, satelliteSpots } from "./jetties";
import { coast } from "./shoreFlora";
import { rng, sides } from "./shoreMesh";
import { buildKiosk } from "./kiosk";
import { sandEdge, sandSlope } from "./coastline";

type XYZ = [number, number, number];
const ink = "#36263f";

// The jukung keeps hard-edged face normals for its cloth and planking.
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
  private log = new CylinderGeometry(1, 1, 1, 8);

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

  post(c: string, center: XYZ, r: number, height: number, rotation?: XYZ) {
    this.stamp(this.log, c, center, [r, height, r], rotation);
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
    for (const shape of [this.log, this.boxShape]) shape.dispose();
    return geom;
  }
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

function lamp(b: Batch, x: number, y: number, z: number, r = 0.17) {
  b.post("#ff9151", [x, y, z], r, r * 2.35);
  b.post("#ffe49b", [x, y, z], r * 1.02, r * 1.68);
  for (const sign of sides) b.post(ink, [x, y + sign * 1.22 * r, z], r * 0.84, r * 0.25);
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

export function buildLandscape(low = false) {
  return {
    sand: sand(), horizon: horizon(low), boat: sailboat(), coast: coast(low),
    shop: buildKiosk(destinations.shop.x), dock: pier(low), camp: camp(low), outposts: satelliteSpots(low),
  };
}
