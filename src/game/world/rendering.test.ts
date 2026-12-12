import assert from "node:assert/strict";
import test from "node:test";
import {
  Box3, BoxGeometry, Frustum, Group, Matrix4, Mesh, MeshBasicMaterial,
  MeshLambertMaterial, MeshStandardMaterial, OrthographicCamera, PerspectiveCamera,
  InstancedMesh, Scene, ShaderLib, Sphere, Texture, Vector3,
} from "three";
import { defaults, presets } from "@/store/settingsStore";
import { attachGarageView, GarageView } from "./garageView";
import { GARAGE } from "./layout";
import { buildStaticBatches } from "./StaticBatch";
import { applyMaterialBudget } from "./budgetMaterials";
import { renderDpr, renderProfile, softwareRenderer } from "./renderProfile";
import { limitCatchUp, PixelBudget } from "./frameBudget";
import { packWorkshopDraws } from "./drawPackets";
import { cullStaticInstances } from "./Kit";
import { installWorkshopAtlas } from "./workshopMaterials";

function lookFrom(eye: number[], target: number[], aspect = 1.6) {
  const camera = new PerspectiveCamera(56, aspect, 0.1, 1200);
  camera.position.fromArray(eye);
  camera.lookAt(new Vector3().fromArray(target));
  camera.updateMatrixWorld();
  const view = new GarageView();
  view.update(camera);
  const frustum = new Frustum().setFromProjectionMatrix(
    new Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse),
  );
  return { camera, view, frustum };
}

function prop(x: number, y: number, z: number) {
  const mesh = new Mesh(new BoxGeometry(0.12, 0.12, 0.12));
  mesh.position.set(x, y, z);
  mesh.updateMatrixWorld();
  return mesh;
}

test("garasi membuang latar di balik dinding, tanpa memotong kamera bayangan", () => {
  const { view, frustum } = lookFrom([0, 2.5, 2.6], [0, 1.5, -1]);
  const tree = prop(0, 2, -11);
  assert.ok(frustum.intersectsObject(tree));
  assert.equal(view.allows("outdoor", tree, frustum), false);
  assert.ok(view.allows("indoor", prop(0, 1, -3), frustum));
  const sun = new OrthographicCamera(-26, 26, 22, -22, 5, 110);
  assert.ok(view.allows("outdoor", tree, new Frustum().setFromProjectionMatrix(sun.projectionMatrix)));
  view.update(null); // cubemap atau kamera sekunder
  assert.ok(view.allows("outdoor", tree, frustum));
});

test("atap, belakang dan sisi luar tidak melihat isi garasi menembus dinding", () => {
  const desk = prop(-3.3, 1.5, -4.3);
  for (const eye of [[0, 6, 1], [0, 2, -8], [8, 1.9, 3], [-8, 2, 0]]) {
    const { view, frustum } = lookFrom(eye, desk.position.toArray());
    assert.ok(frustum.intersectsObject(desk));
    assert.equal(view.allows("indoor", desk, frustum), false);
    assert.ok(view.allows("outdoor", prop(7, 1, 3), frustum));
  }
});

test("sudut pintu menyaring objek di balik pilar, bukan benda yang tampak di ambang", () => {
  const { view, frustum } = lookFrom([0, 2, 13], [0, 2, 0]);
  const hidden = prop(5.6, 2, 4.6);
  assert.ok(frustum.intersectsObject(hidden));
  assert.equal(view.allows("indoor", hidden, frustum), false);
  assert.ok(view.allows("indoor", prop(5.6, 2, -4), frustum));
  for (const z of [4.8, 5, 5.2]) {
    const transition = lookFrom([0, 2, z], [0, 1, -2]);
    assert.ok(transition.view.allows("indoor", hidden, transition.frustum));
    assert.ok(transition.view.allows("outdoor", prop(0, 1, 8), transition.frustum));
  }
});

test("objek pada sinar melewati tepi bukaan tetap tampak dari dua arah dan rasio layar", () => {
  for (const aspect of [0.45, 1.6, 2.35]) {
    for (const eye of [[0, 2, 12.95], [8, 3, 14], [-3, 2.4, -2]]) {
      for (const x of [-GARAGE.doorHalf, 0, GARAGE.doorHalf]) {
        for (const y of [0.1, 1.8, GARAGE.doorTop]) {
          const door = [x, y, GARAGE.maxZ];
          const { view, frustum } = lookFrom(eye, door, aspect);
          const p = new Vector3().fromArray(eye).lerp(new Vector3().fromArray(door), 1.05);
          const zone = eye[2] > GARAGE.maxZ ? "indoor" : "outdoor";
          assert.ok(view.allows(zone, prop(p.x, p.y, p.z), frustum));
        }
      }
    }
  }
});

test("batch statis tetap terindeks, bentuk dan bayangan asli terjaga", () => {
  const source = new Group();
  const wood = new MeshStandardMaterial();
  const a = new Mesh(new BoxGeometry(1, 2, 3), wood);
  const b = new Mesh(new BoxGeometry(1, 1, 1).toNonIndexed(), wood);
  const lamp = new Mesh(new BoxGeometry(), new MeshBasicMaterial({ toneMapped: false }));
  const shelf = new Group();
  shelf.position.set(3, 2, -5);
  shelf.rotation.y = 0.4;
  a.position.x = 0.8;
  b.position.x = -0.8;
  shelf.add(a, b);
  source.add(shelf, lamp);
  const [batch, emitter] = buildStaticBatches(source, true, true);
  assert.equal(batch.geometry.index?.count, 72);
  assert.equal(batch.geometry.attributes.position.count, 24 + 36);
  assert.equal(b.geometry.index, null); // Data sumber tidak diubah.
  const expected = new Box3().setFromObject(shelf);
  assert.ok(expected.min.distanceTo(batch.geometry.boundingBox!.min) < 1e-5);
  assert.ok(expected.max.distanceTo(batch.geometry.boundingBox!.max) < 1e-5);
  assert.ok(batch.castShadow && batch.receiveShadow);
  assert.ok(!emitter.castShadow && !emitter.receiveShadow);
});

test("box kelompok panjang di luar layar lebih ketat daripada bola pembungkus", () => {
  const source = new Group();
  const beam = new Mesh(new BoxGeometry(40, 0.1, 0.1));
  beam.position.set(0, 10, -3);
  source.add(beam);
  const [batch] = buildStaticBatches(source, false, false);
  const { frustum } = lookFrom([0, 0, 0], [0, 0, -1]);
  assert.ok(frustum.intersectsObject(batch));
  assert.equal(batch.intersectsFrustum(frustum), false);
});

test("Ringan mengenali renderer CPU tanpa menimpa pilihan kualitas yang lebih tinggi", () => {
  assert.ok(softwareRenderer("ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero)))"));
  assert.ok(softwareRenderer("llvmpipe (LLVM 20.1.2, 256 bits)"));
  assert.equal(softwareRenderer("AMD Radeon 780M (RADV PHOENIX)"), false);
  assert.equal(softwareRenderer(""), false);
  const low = { ...defaults.graphics, ...presets.low, preset: "low" as const };
  assert.equal(renderProfile(low, false), "light");
  assert.equal(renderProfile(low, true), "software");
  assert.equal(renderProfile({ ...low, preset: "custom", resolution: 0.6 }, true), "software");
  assert.equal(renderProfile({ ...low, preset: "custom", shadows: true }, true), "full");
  assert.equal(renderProfile(defaults.graphics, true), "full");
  assert.equal(renderDpr("light", 1.5, 0.75), 1);
  assert.equal(renderDpr("software", 1, 0.75), 0.55);
  assert.equal(renderDpr("full", 2, 1), 1.5);
});

test("pergantian profil menjaga tekstur, neon, dan mengembalikan bahan asli", () => {
  const room = new Group();
  const original = new MeshStandardMaterial({ map: new Texture(), roughness: 0.8 });
  const metal = new MeshStandardMaterial({ metalness: 0.8 });
  const neon = new MeshBasicMaterial({ toneMapped: false });
  const wall = new Mesh(new BoxGeometry(), original);
  const trim = new Mesh(new BoxGeometry(), metal);
  const bulb = new Mesh(new BoxGeometry(), neon);
  room.add(wall, trim, bulb);
  const restore = applyMaterialBudget(room, "light");
  assert.ok(wall.material instanceof MeshLambertMaterial);
  assert.equal(wall.material.map, original.map);
  assert.equal(trim.material, metal);
  assert.equal(bulb.material, neon);
  restore?.();
  assert.equal(wall.material, original);
  const reset = applyMaterialBudget(room, "software");
  assert.ok(wall.material instanceof MeshBasicMaterial);
  assert.ok(trim.material instanceof MeshBasicMaterial);
  assert.equal(bulb.material, neon);
  reset?.();
  assert.equal(wall.material, original);
  assert.equal(trim.material, metal);
});

test("keluar Ringan tidak memasang lagi pemadat instance yang sudah dilepas", () => {
  const scene = new Scene();
  const outdoor = new Group();
  const bush = prop(5, 1, 1);
  outdoor.add(bush);
  const native = bush.intersectsFrustum;
  bush.intersectsFrustum = () => false; // Pemadat instance milik Kit.
  const detach = attachGarageView(scene, new PerspectiveCamera(), new Group(), outdoor);
  bush.intersectsFrustum = native; // Cleanup layout anak lebih dulu.
  detach();
  assert.equal(bush.intersectsFrustum, native);
});

test("hanya objek sepenuhnya di balik bangunan yang ditolak, bukan tajuk yang tampak", () => {
  const sphere = (x: number, y: number, z: number, r = 0.3) => new Sphere(new Vector3(x, y, z), r);
  const { view } = lookFrom([0, 2, 13], [0, 2, 0]);
  assert.equal(view.allowsOutdoorSphere(sphere(0, 1, -12)), false);
  assert.ok(view.allowsOutdoorSphere(sphere(0, 1, 6))); // Pot di depan pintu.
  assert.ok(view.allowsOutdoorSphere(sphere(0, 8, -12, 3)));
  assert.ok(view.allowsOutdoorSphere(sphere(0, 2, -4))); // Di dalam, bukan di belakang.
  const porch = lookFrom([-12, 2, 9], [-12, 2, 1]);
  assert.equal(porch.view.allowsOutdoorSphere(sphere(-12, 1, -10)), false);
  assert.ok(porch.view.allowsOutdoorSphere(sphere(-12, 1, 5)));
  const side = lookFrom([10, 2, 1], [0, 2, 1]);
  assert.equal(side.view.allowsOutdoorSphere(sphere(-10, 2, 1)), false);
  view.update(null);
  assert.ok(view.allowsOutdoorSphere(sphere(0, 1, -12))); // Bukan kamera mata.
});

test("pemadatan tampilan menyisakan semua transform untuk bayangan setelah putaran 360°", () => {
  const n = 36;
  const mesh = new InstancedMesh(new BoxGeometry(0.4, 0.6, 0.4), new MeshStandardMaterial(), n);
  mesh.castShadow = true;
  const origins = Array.from({ length: n }, (_, i) =>
    new Vector3(10 * Math.sin(i * Math.PI / 18), 0, 10 * Math.cos(i * Math.PI / 18)));
  origins.forEach((p, i) => mesh.setMatrixAt(i, new Matrix4().makeTranslation(p)));
  mesh.computeBoundingSphere();
  const original = mesh.instanceMatrix.array.slice();
  const undo = cullStaticInstances(mesh);
  const sun = new OrthographicCamera(-26, 26, 22, -22, 1, 110);
  sun.position.z = 25;
  sun.updateMatrixWorld();
  const shadow = new Frustum().setFromProjectionMatrix(
    new Matrix4().multiplyMatrices(sun.projectionMatrix, sun.matrixWorldInverse),
  );
  const pos = new Vector3(), transform = new Matrix4();
  const ids = () => Array.from({ length: mesh.count }, (_, i) => {
    mesh.getMatrixAt(i, transform);
    pos.setFromMatrixPosition(transform);
    return origins.findIndex(p => pos.distanceTo(p) < 1e-5);
  });
  for (const target of origins) {
    const { frustum } = lookFrom([0, 0, 0], target.toArray());
    assert.ok(mesh.intersectsFrustum(frustum));
    const seen = ids();
    assert.ok(seen.length > 0 && seen.length < n / 2);
    assert.deepEqual(seen, origins.flatMap((p, i) =>
      frustum.intersectsSphere(new Sphere(p, mesh.geometry.boundingSphere!.radius)) ? [i] : []));
    assert.ok(mesh.intersectsFrustum(shadow));
    Reflect.apply(mesh.onBeforeShadow, mesh, []);
    assert.equal(mesh.count, n);
    assert.deepEqual(ids().sort((a, b) => a - b), origins.map((_, i) => i));
    Reflect.apply(mesh.onAfterShadow, mesh, []);
    assert.deepEqual(ids(), seen);
  }
  undo();
  assert.equal(mesh.count, n);
  assert.deepEqual(mesh.instanceMatrix.array, original);
});

test("anggaran piksel mengabaikan lonjakan, turun saat beban menetap, lalu pulih perlahan", () => {
  const budget = new PixelBudget(1.5);
  for (let i = 0; i < 240; i++) assert.equal(budget.sample(i % 47 === 0 ? 0.15 : 1 / 60), 1.5);
  let dpr = 1.5;
  for (let i = 0; i < 60; i++) dpr = budget.sample(1 / 30);
  assert.ok(dpr < 1.5 && dpr >= 1);
  const reduced = dpr;
  for (let i = 0; i < 120; i++) assert.equal(budget.sample(1 / 60), reduced);
  for (let i = 0; i < 1000; i++) dpr = budget.sample(1 / 60);
  assert.equal(dpr, 1.5);
});

test("jika browser dibatasi 15 Hz dan DPR tidak menolong, gambar dipulihkan", () => {
  const budget = new PixelBudget(1);
  const values = Array.from({ length: 150 }, () => budget.sample(1 / 15));
  assert.ok(Math.min(...values) < 1);
  assert.ok(values.slice(80).every(v => v === 1));
  assert.equal(budget.sample(2), 1); // Jeda panjang bukan satu frame lambat.
});

test("seusai shader tersendat, fisika mengejar maksimal 8 langkah, tanpa mengubah 15–144 Hz", () => {
  for (const hz of [15, 30, 60, 90, 144]) assert.equal(limitCatchUp(600, 600 + 1000 / hz), 600);
  assert.equal(4500 - limitCatchUp(600, 4500), 125);
});

test("paket warna dan kedalaman menghormati visibilitas, transform bergerak, dan pergantian material", () => {
  const root = new Group(), parent = new Group();
  root.add(parent);
  const a = prop(0, 0, -2), b = prop(1, 0, -2), hidden = prop(0, 0, 3);
  const count = a.geometry.index!.count;
  const native = a.intersectsFrustum;
  (a.material as MeshBasicMaterial).color.setRGB(4, 2, 1);
  (b.material as MeshBasicMaterial).color.setRGB(1, 3, 2);
  a.castShadow = b.castShadow = hidden.castShadow = true;
  root.add(a, hidden); parent.add(b);
  const cleanup = packWorkshopDraws(root);
  const { frustum } = lookFrom([0,0,0], [0,0,-1]);
  const sun = new OrthographicCamera(-10, 10, 10, -10, .1, 40);
  sun.position.z = 10;
  sun.updateMatrixWorld();
  const shadow = new Frustum().setFromProjectionMatrix(
    new Matrix4().multiplyMatrices(sun.projectionMatrix, sun.matrixWorldInverse));
  const packets = root.children.filter(o => o.name.startsWith("Omen ·")) as Mesh[];
  assert.equal(packets.length, 2);
  const eye = packets.find(m => !m.castShadow)!;
  const depth = packets.find(m => m.castShadow)!;
  assert.ok(eye.intersectsFrustum(frustum));
  assert.equal(eye.geometry.drawRange.count, count * 2);
  assert.equal(eye.geometry.attributes.color.getY(0), 3);
  assert.ok(!a.intersectsFrustum(frustum));
  assert.ok(depth.intersectsFrustum(shadow));
  assert.equal(depth.geometry.drawRange.count, count * 3);
  assert.ok(!eye.intersectsFrustum(shadow) && !depth.intersectsFrustum(frustum));
  parent.position.x = -0.7;
  root.updateMatrixWorld();
  assert.ok(eye.intersectsFrustum(frustum));
  assert.ok(Math.abs(eye.geometry.attributes.position.getX(0) - b.geometry.attributes.position.getX(0) - .3) < .00001);
  parent.visible = false;
  assert.ok(eye.intersectsFrustum(frustum));
  assert.equal(eye.geometry.drawRange.count, count);
  a.material = new MeshBasicMaterial({color: "#ca5e11"});
  assert.ok(a.intersectsFrustum(frustum));
  assert.ok(!eye.intersectsFrustum(frustum));
  cleanup();
  assert.equal(a.intersectsFrustum, native);
  assert.equal(root.children.length, 3);
});

test("paket tidak mengubah pintu, atlas UV atau tekstur proyeksi kit", () => {
  const root = new Group(), scene = new Scene(), indoor = new Group(), outdoor = new Group();
  const { camera, frustum } = lookFrom([0, 2, 13], [0, 2, 0]);
  scene.add(root);
  root.add(indoor, outdoor);
  const paint = new MeshStandardMaterial({ map: new Texture() });
  paint.userData.workshopFinish = "timber";
  const model = () => new Mesh(new BoxGeometry(.12,.12,.12), paint);
  const seen = model(), hidden = model(), local = model();
  local.material = paint.clone();
  local.material.userData.workshopProject = true;
  seen.position.set(0, 2, 4.6);
  hidden.position.set(5.6, 2, 4.6);
  local.position.set(-1, 2, 4.6);
  indoor.add(seen, hidden, local);
  const view = new GarageView();
  const detach = attachGarageView(scene, camera, indoor, outdoor, view);
  const unpack = packWorkshopDraws(root);
  view.update(camera);
  const packed = root.children.find(o => o.name.startsWith("Omen ·")) as Mesh<BoxGeometry, MeshStandardMaterial>;
  assert.ok(packed.intersectsFrustum(frustum));
  assert.equal(packed.geometry.drawRange.count, seen.geometry.index!.count);
  assert.equal(packed.material.map, paint.map);
  assert.equal(packed.geometry.attributes.uv.getY(3), seen.geometry.attributes.uv.getY(3));
  assert.ok(local.intersectsFrustum(frustum));
  const atlas = new Texture(), undoAtlas = installWorkshopAtlas(root, atlas);
  assert.equal(packed.material.normalMap, atlas);
  undoAtlas(); unpack(); detach();
});

test("uji jangkauan lampu tetap aktif melewati pemasangan dan pelepasan tekstur detail", () => {
  const room = new Group();
  const wood = new MeshStandardMaterial();
  wood.userData.workshopFinish = "oak";
  room.add(new Mesh(new BoxGeometry(), wood));
  const compile = () => {
    type Args = Parameters<typeof wood.onBeforeCompile>;
    const s = { ...ShaderLib.standard, uniforms: {} } as Args[0];
    wood.onBeforeCompile(s, {} as Args[1]);
    return s.fragmentShader;
  };
  applyMaterialBudget(room, "full");
  const key = wood.customProgramCacheKey();
  const restore = installWorkshopAtlas(room, new Texture());
  assert.match(compile(), /textureGrad\(normalMap/);
  assert.match(compile(), /pointLight.distance <= 0.0/);
  restore();
  applyMaterialBudget(room, "full");
  assert.equal(wood.customProgramCacheKey(), key);
  assert.equal(compile().match(/vec3 omLightOffset/g)?.length, 1);
  assert.match(compile(), /getDirectionalLightInfo/);
});
