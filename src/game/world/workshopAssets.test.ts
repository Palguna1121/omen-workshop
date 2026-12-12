import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import {
  Box3, BoxGeometry, Group, Mesh, MeshStandardMaterial, ShaderLib, Texture, Triangle, Vector3,
} from "three";
import { workshopDressing } from "./dressing";
import { GARAGE, HOUSE } from "./layout";
import { finishFor, installWorkshopAtlas, textureTier } from "./workshopMaterials";

test("relief 4K mengikuti preset, pilihan desktop, dan kemampuan GPU", () => {
  assert.equal(textureTier("full", "high", false, 16384), 4096);
  assert.equal(textureTier("full", "medium", false, 16384), 2048);
  assert.equal(textureTier("full", "high", false, 2048), 2048);
  assert.equal(textureTier("full", "high", true, 16384), 1024);
  assert.equal(textureTier("full", "high", false, 1024), 1024);
  assert.equal(textureTier("full", "high", false, 512), 0);
  assert.equal(textureTier("full", "low", false, 8192), 0);
  assert.equal(textureTier("light", "custom", false, 8192), 0);
  assert.equal(textureTier("software", "high", false, 8192), 0);
  assert.equal(textureTier("full", "medium", true, 16384, true), 4096);
  assert.equal(textureTier("full", "medium", true, 2048, true), 1024);
  assert.equal(textureTier("full", "low", false, 16384, true), 0);
  assert.equal(textureTier("software", "high", false, 16384, true), 0);
});

test("setiap tier punya berkas WebP fisik dengan ukuran dan anggaran yang benar", () => {
  for (const [size, bytes] of [[1024, 260_000], [2048, 810_000], [4096, 1_700_000]]) {
    const data = readFileSync(`public/textures/workshop/relief-v1-${size}.webp`);
    assert.ok(data.length <= bytes);
    assert.equal(data.toString("ascii", 8, 16), "WEBPVP8 ");
    assert.equal(data.readUInt16LE(26) & 0x3fff, size);
    assert.equal(data.readUInt16LE(28) & 0x3fff, size);
  }
});

test("atlas dibagi, menjaga shader lama dan tidak mengganti normal buatan atau layar", () => {
  const root = new Group(), atlas = new Texture(), priorNormal = new Texture();
  const geo = new BoxGeometry();
  const wood = new MeshStandardMaterial(), sign = new MeshStandardMaterial();
  const skin = new MeshStandardMaterial({ normalMap: priorNormal });
  const pane = new MeshStandardMaterial({ transparent: true });
  const board = new Texture();
  board.name = "monitor";
  assert.equal(finishFor("#6e4430", 0, board), undefined);
  for (const material of [wood, skin, pane]) material.userData.workshopFinish = "oak";
  let calls = 0;
  const base = () => { calls++; };
  wood.onBeforeCompile = base;
  const key = wood.customProgramCacheKey();
  for (const material of [wood, wood, sign, skin, pane]) root.add(new Mesh(geo, material));
  const restore = installWorkshopAtlas(root, atlas);
  assert.equal(wood.normalMap, atlas);
  assert.equal(wood.roughnessMap, atlas);
  assert.equal(skin.normalMap, priorNormal);
  assert.equal(pane.normalMap, null);
  assert.equal(sign.normalMap, null);
  assert.notEqual(wood.customProgramCacheKey(), key);
  type Compile = Parameters<typeof wood.onBeforeCompile>;
  const shader = { ...ShaderLib.standard, uniforms: {} } as Compile[0];
  wood.onBeforeCompile(shader, {} as Compile[1]);
  assert.equal(calls, 1);
  assert.match(shader.vertexShader, /vNormalMapUv=vec2/);
  assert.match(shader.fragmentShader, /textureGrad\(normalMap/);
  assert.doesNotMatch(shader.fragmentShader, /#include <normal_fragment_maps>/);
  assert.match(shader.fragmentShader, /if \(omFade > 0\.\) \{[\s\S]*?textureGrad/);
  const upgraded = new Texture();
  const version = wood.version;
  restore.replace(upgraded);
  assert.equal(wood.normalMap, upgraded);
  assert.equal(wood.roughnessMap, upgraded);
  assert.equal(wood.version, version, "same shader after changing atlas size");
  restore();
  assert.equal(wood.normalMap, null);
  assert.equal(wood.roughnessMap, null);
  assert.equal(wood.onBeforeCompile, base);
  assert.equal(wood.customProgramCacheKey(), key);
  for (const resource of [wood, sign, skin, pane, geo, board, atlas, priorNormal]) resource.dispose();
});

function passage(x: number, z: number, y: number, width: number, depth: number) {
  return new Box3(new Vector3(x - width / 2, y, z - depth / 2),
    new Vector3(x + width / 2, y + 1.82, z + depth / 2));
}

test("dekorasi tidak menutup jalur garasi, pintu rumah, tangga, atau portal pulang-pergi", () => {
  const step = HOUSE.stairs.depth / HOUSE.stairs.steps;
  const corridor = [
    passage(0, GARAGE.maxZ, .12, 8.42, 2.8),
    passage(4.2, -.9, .12, 1.03, 1.14),
    passage(2.2, 3.4, 4.51, 1.03, 1.15),
    passage(-3.3, -2.18, 4.51, 1.18, 1.22),
    passage(HOUSE.stairs.x, 4.55, 1.213, 1.82, 2.22),
    ...Array.from({ length: HOUSE.stairs.steps }, (_, i) =>
      passage(HOUSE.stairs.x, HOUSE.porch.maxZ + (i + .5) * step,
        HOUSE.floor - i * (HOUSE.floor - .08) / HOUSE.stairs.steps + .018, 1.82, step - .005)),
  ];
  const tri = new Triangle();
  for (const low of [true, false]) {
    let total = 0;
    for (const zone of ["porch", "garage", "interior"] as const) {
      const geometry = workshopDressing(zone, low);
      const { index, attributes: { position, normal, color, uv } } = geometry;
      assert.ok(index);
      assert.equal(geometry.groups.length, 0);
      total += index.count / 3;
      for (const a of [position, normal, color, uv]) {
        assert.equal(a.count, position.count);
        assert.ok(a.array.every(Number.isFinite));
      }
      assert.ok(index.array.every(i => i < position.count));
      const direction = new Vector3();
      for (let i = 0; i < normal.count; i++)
        assert.ok(direction.fromBufferAttribute(normal, i).lengthSq() > .98);
      for (let i = 0; i < index.count; i += 3) {
        tri.a.fromBufferAttribute(position, index.getX(i));
        tri.b.fromBufferAttribute(position, index.getX(i + 1));
        tri.c.fromBufferAttribute(position, index.getX(i + 2));
        assert.ok(!corridor.some(box => box.intersectsTriangle(tri)), `${zone}: jalur tertutup pada segitiga ${i / 3}`);
      }
      geometry.dispose();
    }
    assert.ok(total < (low ? 6400 : 10400));
  }
});
