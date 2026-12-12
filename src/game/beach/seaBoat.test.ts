import assert from "node:assert/strict";
import test from "node:test";
import { boatLanding, boatMooring, boatLookout, canSail, offshoreZ, SeaBoat } from "./seaBoat";
import { BeachWalk, canStand, deckHeight } from "./navigation";

test("Omen can walk to the edge of the new pier, not beyond it", () => {
  const walk = new BeachWalk();
  walk.go(boatLanding,"boat");
  assert.ok(walk.path.length);
  for(let i=0;i<240;i++) {
    const arrived = walk.step(1/30);
    assert.ok(canStand(walk.x,walk.z));
    if (arrived) {
      assert.equal(arrived,"boat");
      assert.equal(deckHeight(walk.x,walk.z),.08);
      assert.equal(canStand(walk.x,boatLanding.end-.02),false);
      return;
    }
  }
  assert.fail("pier did not resolve");
});

test("drive offshore by key or touch, anchor, coast to a dock safely", () => {
  for(const fps of [15,30,60,120]) {
    const boat = new SeaBoat();
    const keys = new Set<string>();
    const step = (t: number) => {
      for(let f=0;f<t*fps;f++) {
        boat.step(1/fps,keys);
        assert.ok(canSail(boat.x,boat.z));
      }
    };
    assert.ok(boat.board());
    assert.equal(boat.anchor(),false);
    boat.touch.add("KeyW");
    step(2.75); boat.touch.clear();
    assert.equal(boat.ready,true);
    assert.ok(boat.z < offshoreZ);
    assert.ok(boat.anchor());
    const z = boat.z, x=boat.x;
    keys.add("KeyW"); step(.3);
    assert.deepEqual([boat.x,boat.z,boat.speed],[x,z,0]);
    boat.liftAnchor();
    keys.clear();
    assert.ok(boat.returnToPier());
    step(20);
    assert.deepEqual([boat.x,boat.z,boat.heading,boat.mode],[boatMooring.x,boatMooring.z,0,"ashore"]);
  }
});

test("automatic return navigates around the jukung and never exits the bay", () => {
  for(let x=-11; x<=11; x+=1.75) for(let z=-38; z<=-12.55; z+=1.5) {
    if (!canSail(x,z)) continue;
    const boat = new SeaBoat();
    boat.x=x; boat.z=z; boat.heading=1.6;
    boat.board();
    boat.returnToPier();
    for(let i=0;i<960 && boat.mode==="returning";i++){
      boat.step(1/30,new Set());
      assert.ok(canSail(boat.x,boat.z));
    }
    assert.equal(boat.mode,"ashore",`failed: ${x},${z}, saw ${boat.x},${boat.z}`);
  }
});

test("offshore buoyancy responds to waves without swimming through geometry", () => {
  const boat = new SeaBoat();
  boat.x=2; boat.z=-23;
  const heights = [];
  for(let i=0;i<180;i++){
    boat.sea(1/30,.9,"storm",false);
    heights.push(boat.height);
    assert.ok(Math.abs(boat.roll)<=.32 && Math.abs(boat.pitch)<=.29);
  }
  assert.ok(Math.max(...heights)-Math.min(...heights) > .3);
});

test("sailing width opens progressively into the outer sea; return works from its corners", () => {
  assert.equal(canSail(20,-30),false);
  assert.equal(canSail(33,-49),true);
  assert.equal(canSail(34.1,-75),false);
  assert.equal(canSail(0,boatLookout.minZ-.1),false);
  for(const [x,z] of [[-33,-74],[33,-49],[25,-44],[-14,-40]]) {
    const boat = new SeaBoat();
    assert.ok(canSail(x,z));
    boat.x=x; boat.z=z;
    boat.board(); boat.returnToPier();
    for(let i=0;i<1200 && boat.mode==="returning";i++){
      boat.step(1/30,new Set());
      assert.ok(canSail(boat.x,boat.z));
    }
    assert.equal(boat.mode,"ashore");
  }
});
