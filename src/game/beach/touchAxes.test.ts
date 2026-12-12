import assert from "node:assert/strict";
import test from "node:test";
import { BeachWalk, destinations, shore } from "./navigation";
import { SeaBoat, boatMooring, canSail } from "./seaBoat";
import { TouchAxes } from "./touchAxes";

test("centre dead zone, invalid events and oversized thumb drags stay safe", () => {
  const stick = new TouchAxes();
  for (const [x,y] of [[0,0],[.08,-.06],[Number.NaN,.8],[1,Infinity]]) {
    stick.set(x,y);
    assert.equal(stick.active,false);
  }
  stick.set(6,-8);
  assert.ok(stick.active);
  assert.ok(Math.abs(stick.x-.6)<1e-6 && Math.abs(stick.y+.8)<1e-6);
  stick.clear();
  assert.equal(stick.active,false);
});

test("a thumb cancels a shortcut, walks relative to the camera and sprints only near the rim", () => {
  const player = new BeachWalk();
  player.go(destinations.boat,"boat");
  player.stick.set(0,-.55);
  const z = player.z;
  player.look(Math.PI/2,0,false);
  player.step(1/30);
  assert.ok(player.x>0 && player.z===z);
  assert.ok(player.speed>1 && player.speed<4);
  assert.equal(player.target,null);
  assert.equal(player.path.length,0);
  player.stick.set(0,-1);
  player.step(1/30);
  assert.ok(Math.abs(player.speed-5)<1e-6);
  player.stop();
  const x = player.x;
  player.step(1/30);
  assert.equal(player.x,x);
  assert.equal(player.stick.active,false);
  player.seated = true;
  player.stick.set(.7,.7);
  player.step(1/30);
  assert.equal(player.seated,false);
  player.go(destinations.fish,"fish");
  assert.equal(player.stick.active,false);
  assert.equal(player.target,"fish");
});

test("a full tilt respects the coast and releasing it preserves separate keyboard state", () => {
  for (const fps of [20,30,60,120]) {
    const player = new BeachWalk();
    player.x=1.88;
    player.stick.set(0,-2);
    for (let i=0;i<3*fps;i++) player.step(1/fps);
    assert.ok(player.z>=shore && player.z<shore+.26);
    player.keys.add("KeyS");
    player.stick.clear();
    const z = player.z;
    player.step(1/fps);
    assert.ok(player.z>z && player.keys.has("KeyS"));
  }
});

test("one thumb can steer and accelerate together; anchoring or docking clears the helm", () => {
  const boat = new SeaBoat();
  const keys = new Set<string>();
  boat.board();
  boat.stick.set(-.33,-.92);
  for (let i=0;i<24;i++) boat.step(1/30,keys);
  assert.ok(boat.heading>0 && boat.x<boatMooring.x && boat.z<boatMooring.z);
  const heading = boat.heading;
  boat.stick.set(.04,-1);
  for (let i=0;i<100;i++) {
    boat.step(1/30,keys);
    assert.ok(canSail(boat.x,boat.z));
  }
  assert.ok(Math.abs(boat.heading-heading)<1e-6);
  assert.ok(boat.ready && boat.anchor());
  assert.equal(boat.stick.active,false);
  assert.equal(boat.speed,0);
  boat.liftAnchor();
  boat.stick.set(0,1);
  boat.step(1/30,keys);
  assert.ok(boat.speed<0 && boat.returnToPier());
  assert.equal(boat.stick.active,false);
});
