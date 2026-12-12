import assert from "node:assert/strict";
import { test } from "node:test";
import { species } from "./angling";
import { fishBody, fishFinish } from "./fishBody";
import { patterns, surface } from "./fishMesh";

test("all catches use one finite indexed mesh with anatomy and a smaller Ringan LOD", () => {
  const silhouettes = new Set<string>();
  for (const { id } of species) {
    const high = fishBody(id, false), low = fishBody(id, true);
    assert.ok(low.index!.count < high.index!.count / 2, id);
    for (const mesh of [high, low]) {
      const { position, normal, color, fishDetail } = mesh.attributes;
      assert.equal(mesh.groups.length, 0, id);
      assert.equal(mesh.index!.count % 3, 0);
      assert.ok(mesh.index!.count / 3 <= (mesh === low ? 900 : 5000), id);
      assert.ok(mesh.index!.array.every(i => i < position.count));
      assert.equal(fishDetail.itemSize, 4);
      for (const attr of [position, normal, color, fishDetail]) {
        assert.equal(attr.count, position.count, id);
        assert.ok(attr.array.every(Number.isFinite), id);
      }
      const eyes = new Set<number>(), parts = new Set<number>();
      let lip = Infinity;
      for (let i = 0; i < position.count; i++) {
        assert.equal(fishDetail.getW(i), patterns[id]);
        const part = fishDetail.getZ(i);
        parts.add(part);
        if (part === surface.eye) eyes.add(Math.sign(position.getZ(i)));
        if (part === surface.trunk && fishDetail.getX(i) === 0) {
          lip = Math.min(lip, Math.hypot(position.getX(i), position.getY(i), position.getZ(i)));
        }
      }
      assert.ok(lip < .04, id + " must retain the mouth near the hook socket");
      assert.deepEqual(eyes, new Set([-1, 1]), id);
      assert.ok(parts.has(surface.membrane) && parts.has(surface.solid), id);
      assert.equal(parts.has(surface.glow), id === "sungut");
      mesh.computeBoundingBox();
      const box = mesh.boundingBox!;
      assert.ok(box.max.x > .52 && box.max.x < 1 && box.min.x > -.09, id);
      if (mesh === high) silhouettes.add([box.max.x, box.max.y, box.max.z].join("/"));
      mesh.dispose();
    }
  }
  assert.equal(silhouettes.size, species.length);
});

test("both fish finishes expose the existing tail control with no texture dependencies", () => {
  const detailed = fishFinish(false), compact = fishFinish(true);
  for (const mat of [detailed, compact]) {
    assert.deepEqual(Object.keys(mat.uniforms), ["wag"]);
    assert.equal(mat.uniforms.wag.value, 0);
    assert.doesNotMatch(mat.fragmentShader, /sampler2D/);
    mat.dispose();
  }
  assert.equal(compact.defines.ECONOMY, 1);
  assert.equal(detailed.defines.ECONOMY, undefined);
});
