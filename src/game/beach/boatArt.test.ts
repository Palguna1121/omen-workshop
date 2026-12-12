import assert from "node:assert/strict";
import test from "node:test";
import { Mesh, MeshBasicMaterial, Raycaster, Vector3 } from "three";
import { buildBoatLanding, buildFishingBoat } from "./boatArt";
import { boatDeck, boatLanding, boatMooring } from "./seaBoat";
import { deckHeight } from "./navigation";
import { seaLevel } from "./coastline";

// Use the renderer's default front-face culling. A board drawn upside down
// must fail this check, even if a double-sided material hid it in a preview.
function ground(mesh: Mesh, x: number, z: number) {
  const ray = new Raycaster(new Vector3(x, 3, z), new Vector3(0, -1, 0));
  const top = ray.intersectObject(mesh, false)[0]?.point;
  assert.ok(top, `Missing footing at ${x}, ${z}`);
  return top.y;
}

test("skiff and landing are two bounded, vertex-painted draws at either quality", () => {
  for (const low of [true, false]) for (const build of [buildFishingBoat, buildBoatLanding]) {
    const g = build(low);
    try {
      const {position, normal, color} = g.attributes;
      assert.equal(g.groups.length, 0);
      assert.ok(g.index && g.index.count / 3 <= (low ? 2400 : 4300));
      assert.ok(g.boundingSphere && Number.isFinite(g.boundingSphere.radius));
      assert.equal(position.count, normal.count);
      assert.equal(color.count, position.count);
      for (const a of [position, normal, color]) assert.ok(a.array.every(Number.isFinite));
      const n = new Vector3();
      for (let i=0; i<normal.count; i++) assert.ok(Math.abs(n.fromBufferAttribute(normal,i).length()-1)<.001);
    } finally { g.dispose(); }
  }
});

test("the open cockpit, transom notch and boarding step clear an angler on both LODs", () => {
  for (const low of [true, false]) {
    const boat = new Mesh(buildFishingBoat(low), new MeshBasicMaterial());
    try {
      boat.geometry.computeBoundingBox();
      const box = boat.geometry.boundingBox!;
      const size = box.getSize(new Vector3());
      assert.ok(size.x >= 1.5 && size.x <= 1.9);
      assert.ok(size.z >= 3.2 && size.z <= 3.8);
      assert.ok(box.min.y < 0 && box.max.y > boatDeck);
      for (const x of [-.19, 0, .19]) {
        for (const z of [-.62, -.28, .14, .54, .98, 1.295, 1.495, 1.635, 1.775]) {
          assert.ok(Math.abs(ground(boat,x,z) - boatDeck) < .011);
        }
      }
      const gap = boatLanding.end - (boatMooring.z + box.max.z);
      assert.ok(gap > .02 && gap < .18);
      assert.ok(Math.abs(seaLevel + boatDeck - deckHeight(boatLanding.x,boatLanding.end)) < .07);
    } finally { boat.geometry.dispose(); boat.material.dispose(); }
  }
});

test("walkable jetty leads from sand to the stern, with no rail across either end", () => {
  for (const low of [true, false]) {
    const landing = new Mesh(buildBoatLanding(low), new MeshBasicMaterial());
    try {
      for (const x of [boatLanding.x-boatLanding.halfWidth, boatLanding.x, boatLanding.x+boatLanding.halfWidth]) {
        for (const z of [-2.51, -4.04, -6.21, -8.34, boatLanding.z, boatLanding.end+.035]) {
          assert.ok(Math.abs(ground(landing,x,z) - deckHeight(x,z)) < .005);
        }
      }
      const p = landing.geometry.getAttribute("position");
      for (let i=0; i<p.count; i++) {
        if (p.getY(i) > .095) assert.ok(Math.abs(p.getX(i) - boatLanding.x) > boatLanding.halfWidth);
      }
    } finally { landing.geometry.dispose(); landing.material.dispose(); }
  }
});
