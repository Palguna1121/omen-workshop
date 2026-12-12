import assert from "node:assert/strict";
import test from "node:test";
import { contactDepth, sandEdge, sandSlope, seaLevel, swashReach } from "./coastline";
import { gullGeometry } from "./gulls";
import { sailboat } from "./landscape";

test("waterline follows the actual sand bank without a seam", () => {
  for (let x=-13; x<=13; x+=.125) {
    const z = -(2.49 + contactDepth) + .15*Math.cos(x*1.6);
    assert.ok(Math.abs(sandEdge(x,z)*sandSlope-seaLevel)<1e-9);
  }
  assert.ok(swashReach(0,0) > 0);
  assert.ok(swashReach(1,1) > 3.5*swashReach(0,0));
});

test("flock and hull use bounded single-batch geometry", () => {
  const birds = gullGeometry(6), boat = sailboat();
  try {
    assert.equal(birds.attributes.position.count,6*11*3);
    assert.equal(birds.attributes.bird.getX(5*11*3),5);
    assert.ok(boat.attributes.position.count / 3 < 11_000);
    boat.computeBoundingBox();
    const box = boat.boundingBox!;
    assert.ok(box.min.x < -1.9 && box.max.x > 1.8 && box.max.y > 3.05 && box.max.z > 1.12);
  } finally { birds.dispose(); boat.dispose(); }
});
