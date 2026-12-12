import { Box3, Frustum, Matrix4, Vector3, type Camera, type Group, type Mesh, type Scene } from "three";
import { GARAGE, GROUND_TOP } from "./layout";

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

/**
 * Volume yang terlihat lewat pintu dihitung sekali sesudah kamera bergerak.
 * Jangan set group.visible: lampu dan bayangan dari luar layar tetap penting.
 */
export class GarageView {
  private readonly projection = new Matrix4();
  private readonly eye = new Vector3();
  private readonly screen = new Frustum();
  private readonly doorway = new Frustum();
  private restricted: Zone | null = null;
  private open = false;

  update(camera: Camera | null) {
    this.restricted = null;
    if (!camera || !("isPerspectiveCamera" in camera)) return;
    const eye = this.eye.setFromMatrixPosition(camera.matrixWorld);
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
export function attachGarageView(scene: Scene, camera: Camera, indoor: Group, outdoor: Group) {
  const view = new GarageView();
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
