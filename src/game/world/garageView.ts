import { createContext } from "react";
import { Box3, Frustum, Matrix4, Plane, Vector3, type Camera, type Group, type Mesh, type Scene, type Sphere } from "three";
import { GARAGE, GROUND_TOP, HOUSE } from "./layout";

type Zone = "indoor" | "outdoor";

// Garasi hanya punya satu bukaan. Beri kelonggaran pada kusen dan jangan
// membuang apa pun ketika kamera menembus area ambang/dinding.
const margin = 0.35;
const doorZ = GARAGE.maxZ;
const half = GARAGE.doorHalf + margin;
const top = GARAGE.doorTop + margin;
const bottom = GROUND_TOP - margin;
const aperture = new Box3(new Vector3(-half, bottom, doorZ - margin), new Vector3(half, top, doorZ + margin));
const center = aperture.getCenter(new Vector3());
const corners = [
  new Vector3(-half, bottom, doorZ), new Vector3(half, bottom, doorZ),
  new Vector3(half, top, doorZ), new Vector3(-half, top, doorZ),
];

// Hanya untuk benda luar ruangan. Kontur sempit pada dinding terdekat
// menutup objek di belakang bangunan. Di mulut garasi sinar bisa masuk,
// tetapi tak bisa keluar lagi tanpa mengenai dinding, lantai, atau plafon.
// Batas yang menyentuh bangunan atau tepi proyeksi selalu dipertahankan.
class BuildingMask {
  private readonly edges = Array.from({ length: 4 }, () => new Plane());
  private readonly points = Array.from({ length: 4 }, () => new Vector3());
  private readonly center = new Vector3();
  private readonly behind = new Plane();
  private enabled = false;

  constructor(private readonly box: Box3) {}

  update(eye: Vector3) {
    const { min, max } = this.box;
    const dx = Math.max(eye.x - max.x, min.x - eye.x);
    const dz = Math.max(eye.z - max.z, min.z - eye.z);
    this.enabled = Math.max(dx, dz) > margin;
    if (!this.enabled) return;
    const xFace = dx > dz;
    const axis = xFace ? "x" : "z";
    const sign = eye[axis] > max[axis] ? -1 : 1;
    const position = sign < 0 ? max[axis] : min[axis];
    this.behind.setComponents(xFace ? sign : 0, 0, xFace ? 0 : sign, -sign * position);
    this.box.getCenter(this.center)[axis] = position;
    for (let i = 0; i < 4; i++) {
      const edge = i === 1 || i === 2 ? max : min;
      this.points[i].set(edge.x, i < 2 ? min.y : max.y, edge.z)[axis] = position;
    }
    for (let i = 0; i < 4; i++) {
      const plane = this.edges[i].setFromCoplanarPoints(eye, this.points[i], this.points[(i + 1) % 4]);
      if (plane.distanceToPoint(this.center) < 0) plane.negate();
    }
  }

  hides(sphere: Sphere) {
    const { center, radius } = sphere;
    if (!this.enabled || this.behind.distanceToPoint(center) <= radius) return false;
    for (let i = 0; i < 4; i++)
      if (this.edges[i].distanceToPoint(center) <= radius) return false;
    return !this.box.intersectsSphere(sphere);
  }
}

export const OutdoorView = createContext<GarageView | null>(null);

/**
 * Volume yang terlihat lewat pintu dihitung sekali sesudah kamera bergerak.
 * Jangan set group.visible: lampu dan bayangan dari luar layar tetap penting.
 */
export class GarageView {
  private readonly garage = new BuildingMask(new Box3(
    new Vector3(GARAGE.minX + 0.2, GROUND_TOP + 0.08, GARAGE.minZ + 0.2),
    new Vector3(GARAGE.maxX - 0.2, GARAGE.ceiling - 0.2, doorZ - 0.2),
  ));
  private readonly house = new BuildingMask(new Box3(
    new Vector3(HOUSE.minX + 0.15, GROUND_TOP + 0.08, HOUSE.minZ + 0.15),
    new Vector3(HOUSE.maxX - 0.15, HOUSE.eave - 0.2, HOUSE.maxZ - 0.15),
  ));
  private primary = false;
  private readonly projection = new Matrix4();
  private readonly eye = new Vector3();
  private readonly screen = new Frustum();
  private readonly doorway = new Frustum();
  private restricted: Zone | null = null;
  private open = false;

  update(camera: Camera | null) {
    this.restricted = null;
    this.primary = !!camera && "isPerspectiveCamera" in camera;
    if (!camera || !this.primary) return;
    const eye = this.eye.setFromMatrixPosition(camera.matrixWorld);
    this.garage.update(eye);
    this.house.update(eye);
    const { x, y, z } = eye;
    const { minX, maxX, minZ, ceiling } = GARAGE;
    const inside = x > minX + margin && x < maxX - margin &&
      y > GROUND_TOP + 0.15 && y < ceiling - margin &&
      z > minZ + margin && z < doorZ - margin;
    const behindWall = z < doorZ - margin &&
      (x < minX - margin || x > maxX + margin || y > ceiling + margin || z < minZ - margin);
    if (!inside && !behindWall && z <= doorZ + margin) return;

    this.restricted = inside ? "outdoor" : "indoor";
    this.projection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    this.screen.setFromProjectionMatrix(this.projection, camera.coordinateSystem, camera.reversedDepth);
    this.open = !behindWall && this.screen.intersectsBox(aperture);
    if (!this.open) return;

    const planes = this.doorway.planes;
    for (let i = 0; i < 4; i++) {
      const plane = planes[i].setFromCoplanarPoints(eye, corners[i], corners[(i + 1) % 4]);
      if (plane.distanceToPoint(center) < 0) plane.negate();
    }
    // Hanya benda di sisi seberang bukaan; batas jauh tetap milik kamera.
    const dir = inside ? 1 : -1;
    planes[4].setComponents(0, 0, dir, -dir * doorZ + margin);
    planes[5].copy(planes[4]);
  }

  allowsOutdoorSphere(sphere: Sphere) {
    if (!this.primary) return true;
    if (this.restricted === "outdoor" && (!this.open || !this.doorway.intersectsSphere(sphere))) return false;
    return !this.garage.hides(sphere) && !this.house.hides(sphere);
  }

  allows(zone: Zone, mesh: Mesh, frustum: Frustum) {
    if (zone !== this.restricted) return true;
    // Three r186 juga memanggil intersectsFrustum untuk kamera shadow map.
    // Hanya saring proyeksi kamera utama, tak menyentuh shadow atau cubemap.
    if (!frustum.planes[0].equals(this.screen.planes[0]) ||
        !frustum.planes[1].equals(this.screen.planes[1])) return true;
    return this.open && this.doorway.intersectsObject(mesh);
  }
}

/** Pasang setelah layout statis selesai, lalu pulihkan callback jika scene dibongkar. */
export function attachGarageView(scene: Scene, camera: Camera, indoor: Group, outdoor: Group, view = new GarageView()) {
  const previous = scene.onBeforeRender;
  scene.onBeforeRender = function (...args) {
    previous.apply(this, args);
    view.update(args[2] === camera ? camera : null);
  };
  const cleanups: (() => void)[] = [];
  const register = (root: Group, zone: Zone) => {
    root.traverse((object) => {
      const mesh = object as Mesh;
      if (!mesh.isMesh || !mesh.frustumCulled) return;
      const test = mesh.intersectsFrustum;
      const check: Mesh["intersectsFrustum"] = (frustum) =>
        (!("planes" in frustum) || view.allows(zone, mesh, frustum)) && test.call(mesh, frustum);
      mesh.intersectsFrustum = check;
      cleanups.push(() => {
        // Kit dapat melepas culler instance lebih dulu saat ganti preset.
        // Jangan pasang lagi callback lama yang sudah kehilangan datanya.
        if (mesh.intersectsFrustum === check) mesh.intersectsFrustum = test;
      });
    });
  };
  register(indoor, "indoor");
  register(outdoor, "outdoor");
  return () => {
    scene.onBeforeRender = previous;
    cleanups.forEach((cleanup) => cleanup());
  };
}
