import {
  BoxGeometry,
  BufferGeometry,
  Color,
  CylinderGeometry,
  DodecahedronGeometry,
  Euler,
  Float32BufferAttribute,
  IcosahedronGeometry,
  Matrix4,
  Quaternion,
  Vector3,
} from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";

export type XYZ = [number, number, number];

// Primitive templates stay CPU-only. Each sector/car is uploaded as one colored
// vertex buffer rather than issuing one draw call for each bulb, slat and stripe.
const shapes = {
  box: new BoxGeometry(),
  round: new RoundedBoxGeometry(1, 1, 1, 1, 0.19),
  rock: new DodecahedronGeometry(0.5),
  bud: new IcosahedronGeometry(0.5),
  drum: new CylinderGeometry(0.5, 0.5, 1, 10),
  post: new CylinderGeometry(0.5, 0.5, 1, 6),
  roof: new CylinderGeometry(0.18, 0.5, 1, 4).rotateY(Math.PI / 4),
  peak: new CylinderGeometry(0.05, 0.5, 1, 8),
};
const colors = new Map<string, Color>();
function tint(hex: string) {
  if (!colors.has(hex)) colors.set(hex, new Color(hex));
  return colors.get(hex)!;
}

export class Batch {
  private positions: number[] = [];
  private colors: number[] = [];
  private base = new Matrix4();
  private matrix = new Matrix4();
  private transform = new Matrix4();
  private point = new Vector3();
  private orientation = new Quaternion();
  private dimensions = new Vector3();

  at(x: number, y: number, z: number, yaw = 0) {
    this.base.makeRotationY(yaw).setPosition(x, y, z);
  }

  private vertex(point: Vector3, color: Color) {
    this.positions.push(point.x, point.y, point.z);
    this.colors.push(color.r, color.g, color.b);
  }

  private add(shape: keyof typeof shapes, color: string) {
    const template = shapes[shape];
    const vertices = template.getAttribute("position");
    const indices = template.index;
    const c = tint(color);
    const count = indices ? indices.count : vertices.count;
    this.transform.compose(this.point, this.orientation, this.dimensions);
    this.matrix.multiplyMatrices(this.base, this.transform);
    for (let i = 0; i < count; i++) {
      this.point.fromBufferAttribute(vertices, indices ? indices.getX(i) : i).applyMatrix4(this.matrix);
      this.vertex(this.point, c);
    }
  }

  shape(kind: keyof typeof shapes, color: string, point: XYZ, dimensions: XYZ, rotation?: XYZ) {
    this.point.set(...point);
    this.dimensions.set(...dimensions);
    if (rotation) this.orientation.setFromEuler(new Euler(...rotation, "YXZ"));
    else this.orientation.identity();
    this.add(kind, color);
  }

  box(color: string, point: XYZ, size: XYZ, rotation?: XYZ) {
    this.shape("box", color, point, size, rotation);
  }

  rod(color: string, a: XYZ, b: XYZ, width: number, square = false) {
    const dy = this.dimensions.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    const height = dy.length();
    this.orientation.setFromUnitVectors(this.point.set(0, 1, 0), dy.normalize());
    this.dimensions.set(width, height, width);
    this.point.set((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2);
    this.add(square ? "box" : "post", color);
  }

  face(color: string, a: XYZ, b: XYZ, c: XYZ, d?: XYZ) {
    const col = tint(color);
    this.vertex(this.point.set(...a).applyMatrix4(this.base), col);
    this.vertex(this.point.set(...b).applyMatrix4(this.base), col);
    this.vertex(this.point.set(...c).applyMatrix4(this.base), col);
    if (d) {
      this.vertex(this.point.set(...a).applyMatrix4(this.base), col);
      this.vertex(this.point.set(...c).applyMatrix4(this.base), col);
      this.vertex(this.point.set(...d).applyMatrix4(this.base), col);
    }
  }

  geometry() {
    const geo = new BufferGeometry();
    geo.setAttribute("position", new Float32BufferAttribute(this.positions, 3));
    geo.setAttribute("color", new Float32BufferAttribute(this.colors, 3));
    geo.computeVertexNormals();
    geo.computeBoundingSphere();
    return geo;
  }
}
