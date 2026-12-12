import assert from "node:assert/strict";
import test from "node:test";
import { boatLanding, boatMooring, boatLookout, canSail, offshoreZ, returnCourse, SeaBoat } from "./seaBoat";
import { crossDeck } from "./boatTransfer";
import { seaLevel } from "./coastline";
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
    assert.deepEqual([boat.x,boat.z,boat.heading,boat.mode],[boatMooring.x,boatMooring.z,Math.PI,"ashore"]);
    assert.ok(boat.bowIn);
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

test("the entire return route stays navigable from both outer corners and the edges of the cove", () => {
  for (let x = -34; x<=34; x+=.85) for (let z:number = boatMooring.z; z>=boatLookout.minZ; z-=.8) {
    if (!canSail(x,z)) continue;
    let from = { x,z };
    const route = returnCourse(from);
    assert.deepEqual(route.at(-1),boatMooring);
    for (const goal of route) {
      if (goal===boatMooring) {
        assert.equal(from.x,goal.x);
        assert.ok(from.z<goal.z);
      }
      for (let j=1;j<40;j++) {
        const px=from.x+(goal.x-from.x)*j/40, pz=from.z+(goal.z-from.z)*j/40;
        assert.ok(canSail(px,pz),`unsafe route from ${x},${z} at ${px},${pz}`);
      }
      from = goal;
    }
  }
});

test("steer with opposing blades, approach bow first, stow both blades and turn out on the next trip", () => {
  const held = new Set(["KeyW","KeyD"]);
  for (const fps of [15,30,60,120]) for (const [x,z] of [
    [-33,-74],[33,-49],[-11.7,-15.999],[-11.7,-16],[-7.58,-12.54],[8.8,-30],[8.8,-12.54],
  ]) {
    const boat = new SeaBoat(), dt=1/fps;
    boat.x=x;boat.z=z;boat.heading=.83;
    boat.board();boat.seated(true);boat.returnToPier();
    let stroke=false, counter=false, advanced=false;
    for (let i=0;i<fps*35 && boat.mode==="returning";i++) {
      const { x:prevX,z:prevZ,heading } = boat;
      boat.sea(dt,.85,"storm",false);
      boat.step(dt,held);
      const dx=boat.x-prevX,dz=boat.z-prevZ;
      const turn=boat.heading-heading;
      assert.ok(Math.abs(Math.atan2(Math.sin(turn),Math.cos(turn)))<=2.231*dt);
      assert.ok(boat.wakeSpeed>=0);
      assert.ok(canSail(boat.x,boat.z));
      assert.ok(!boat.ready);
      if (boat.row.left.power*boat.row.right.power<-.1) counter=true;
      if (Math.hypot(dx,dz)<1e-9) continue;
      // A correct wake sign alone would not prove the hull isn't reversing.
      assert.ok(-dx*Math.sin(boat.heading)-dz*Math.cos(boat.heading)>Math.hypot(dx,dz)-1e-8);
      if (boat.row.left.power>.1 && boat.row.right.power>.1) stroke=true;
      if (boat.z>boatMooring.z-1 && dz>0 && boat.x===boatMooring.x) {
        assert.equal(boat.heading,Math.PI);
        advanced=true;
      }
    }
    assert.ok(stroke && counter && advanced);
    assert.equal(boat.mode,"ashore");
    for (let i=0;i<fps;i++) boat.sea(dt,.85,"storm",false);
    assert.ok(boat.bowIn && !boat.sitting && boat.row.stowed===1);
    assert.ok(boat.board());
    boat.seated(true);
    let pivots=0;
    while (boat.turningOut && pivots<fps*3) {
      assert.ok(boat.boarding);
      assert.equal(boat.z,boatMooring.z);
      boat.step(dt,new Set());
      pivots++;
    }
    assert.ok(pivots>fps && pivots<3*fps);
    assert.ok(!boat.bowIn && !boat.boarding);
    assert.equal(boat.heading,0);
    boat.step(dt,new Set(["KeyW"]));
    assert.ok(boat.z<boatMooring.z);
  }
});

test("the disembarkation crosses the high stem and hands the player back facing land", () => {
  let lastZ=-Infinity, cleared=false;
  for (let i=0;i<=120;i++) {
    const p = crossDeck(1-i/120,true,true);
    const z = boatLanding.z+(boatMooring.z-p.z-boatLanding.z)*p.onHull;
    const y = .08+(seaLevel+p.y-.08)*p.onHull+p.lift;
    assert.ok(z>=lastZ-1e-8 && p.yaw===0);
    if (Math.abs(z-(boatMooring.z+1.84))<.04) {
      assert.ok(y>.54);
      cleared=true;
    }
    lastZ = z;
  }
  assert.ok(cleared);
  assert.equal(lastZ,boatLanding.z);
  assert.ok(crossDeck(1,true,true).sits);
  assert.ok(crossDeck(.54,true,true).walking);
  assert.equal(crossDeck(0,true,false).yaw,-Math.PI);
  const walk = new BeachWalk();
  walk.shoreLanding();
  assert.equal(walk.heading,0);
  walk.keys.add("KeyW");
  walk.step(1/30);
  assert.ok(walk.z>boatLanding.z && canStand(walk.x,walk.z));
});

test("reduced motion still returns forward and can sail again without a cinematic turn", () => {
  const boat = new SeaBoat();
  boat.board();
  boat.sea(1/30,0,"clear",true);
  boat.returnToPier();
  for (let i=0;i<300 && boat.mode==="returning";i++) boat.step(1/30,new Set());
  assert.ok(boat.bowIn && boat.heading===Math.PI);
  assert.ok(boat.board());
  boat.step(1/30,new Set(["KeyW"]));
  assert.ok(!boat.turningOut && !boat.boarding);
  assert.equal(boat.heading,0);
  assert.ok(boat.z<boatMooring.z);
});
