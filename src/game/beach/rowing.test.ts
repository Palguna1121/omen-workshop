import assert from "node:assert/strict";
import test from "node:test";
import { Mesh, MeshBasicMaterial, Raycaster, Vector3 } from "three";
import { buildFishingBoat, buildOar } from "./boatArt";
import { bladeDistance, gripDistance, makeRowRig, rowSeat, stepRowRig } from "./rowing";
import { boatDeck, boatSeatZ } from "./seaBoat";

test("rowboat replaces the outboard; Omen sits on the thwart, boots on the deck", () => {
  for (const low of [true, false]) {
    const hull = new Mesh(buildFishingBoat(low,true),new MeshBasicMaterial());
    const oar = buildOar(low);
    try {
      const height = (x: number, z: number) => new Raycaster(new Vector3(x,3,z),new Vector3(0,-1,0))
        .intersectObject(hull,false)[0]?.point.y;
      assert.equal(rowSeat.z,boatSeatZ);
      assert.ok(Math.abs(height(0,rowSeat.z)-rowSeat.y)<.001);
      assert.ok(Math.abs(height(.44,.227)-.663)<.002);
      for (const x of [-.13,.13]) assert.ok(Math.abs(height(x,-.067)-boatDeck)<.011);
      assert.equal(height(.48,1.64),undefined);
      assert.ok(hull.geometry.index && oar.index);
      assert.ok((hull.geometry.index.count + 2*oar.index.count)/3 < (low ? 2600 : 4900));
      oar.computeBoundingBox();
      assert.ok(Math.abs(oar.boundingBox!.max.x-bladeDistance)<1e-6);
      assert.ok(oar.boundingBox!.min.x < -gripDistance);
    } finally { hull.geometry.dispose(); hull.material.dispose(); oar.dispose(); }
  }
});

test("both palms can follow a complete stroke without stretching the GLB arms", () => {
  // Measurements: omen-character.glb, calibrated at 1.65 m, sit clip +.50 s.
  // SeatedOars targets the wrist 64 mm back from the centre of each grip.
  const rig = makeRowRig(false);
  const arms = [
    { oar:rig.left, shoulder:new Vector3(-.19444,.95786,.18068), reach:.3008 },
    { oar:rig.right, shoulder:new Vector3(.17350,.95244,.19728), reach:.3071 },
  ];
  const point = new Vector3(), direction = new Vector3();
  for (const drive of [1,-1,.16]) {
    let lowest = Infinity, highest = -Infinity;
    for (let frame=0; frame<240; frame++) {
      stepRowRig(rig,1/60,drive,0);
      for (const { oar, shoulder, reach } of arms) {
        direction.set(oar.side*.25,.19,-1).normalize();
        point.copy(oar.grip).addScaledVector(direction,-.064);
        assert.ok(point.distanceTo(shoulder)<reach);
        assert.ok(Math.abs(oar.grip.distanceTo(oar.blade)-gripDistance-bladeDistance)<1e-6);
        assert.ok(Math.abs(oar.grip.distanceTo(oar.pivot)-gripDistance)<1e-6);
        if (frame>60) {
          lowest = Math.min(lowest,oar.blade.y);
          highest = Math.max(highest,oar.blade.y);
        }
      }
    }
    assert.ok(lowest < -.04 && highest > .1);
  }
});

test("wet sweep propels forward and reverses; turns counter-row; pause, rest and fishing stay still", () => {
  for (const fps of [15,60,120]) {
    const rig = makeRowRig(false);
    for (const drive of [1,-1]) {
      let strokes = 0;
      for (let i=0; i<fps*4; i++) {
        const last = rig.left.blade.z;
        stepRowRig(rig,1/fps,drive,0);
        if (i>fps && rig.left.splash>.16) {
          assert.ok((rig.left.blade.z-last)*drive>0);
          assert.ok(rig.left.blade.y<0);
          strokes++;
        }
      }
      assert.ok(strokes>0);
    }
    for (let i=0; i<fps; i++) stepRowRig(rig,1/fps,0,1);
    assert.ok(rig.left.power<0 && rig.right.power>0);
    const grip = rig.left.grip.clone();
    stepRowRig(rig,0,1,-1);
    assert.ok(grip.equals(rig.left.grip));
    for (const stowed of [false,true]) {
      for (let i=0; i<fps; i++) stepRowRig(rig,1/fps,0,0,stowed);
      const phase = rig.phase;
      grip.copy(rig.left.grip);
      for (let i=0; i<fps; i++) stepRowRig(rig,1/fps,0,0,stowed);
      assert.equal(rig.phase, phase);
      assert.ok(grip.equals(rig.left.grip));
      assert.equal(rig.left.splash+rig.right.splash,0);
    }
    for (const oar of [rig.left,rig.right]) {
      assert.ok(Math.abs(oar.grip.x)>.69 && Math.abs(oar.blade.x)<.95);
      assert.ok(oar.blade.y>.6 && oar.blade.z>1.4);
    }
  }
});
