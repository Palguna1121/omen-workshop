import assert from "node:assert/strict";
import test from "node:test";
import { crabMesh } from "./crabMesh";
import { destinations, onDeck, shore } from "./navigation";
import { SandCrab, SandTrail, onFooting, printLifetime } from "./shoreMotion";
import { spots } from "./spots";

function traverse(fps: number, speed = 3) {
  const trail = new SandTrail();
  for (let i=0; i<=2*fps; i++) trail.follow({ x: -3+i*speed/fps, z: 5, speed, seated: false },false);
  return trail.prints.filter(p => p.opacity > 0);
}

test("alternate treads follow actual travel, with a longer stride when running at any framerate", () => {
  const normal = traverse(60);
  assert.equal(normal.length,11);
  for (const fps of [15,24,30,60,120]) {
    const prints = traverse(fps);
    assert.equal(prints.length,normal.length);
    prints.forEach(({ x,z,side,dz,dx },i) => {
      assert.ok(Math.abs(x-normal[i].x)<1e-8);
      assert.equal(side,i%2 ? -1 : 1);
      assert.equal(z,5-.112*side);
      assert.ok(dx>.99 && dz*side < 0);
    });
    const fast = traverse(fps,5);
    assert.ok(Math.abs(fast[1].x-fast[0].x-.76)<1e-8);
  }
});

test("sitting, teleporting, walking on decks and sailing never lay a track", () => {
  for (const site of [...Object.values(spots),destinations.boat]) {
    assert.equal(onFooting(site.x,site.z),false);
    assert.equal(onFooting(site.x,shore+.21),false);
  }
  const trail = new SandTrail();
  for (let i=0; i<=30; i++) {
    const move = { x: i*.1, z: 5, seated: false, speed: 3 };
    trail.follow(move,true);
    trail.follow({ ...move, seated: true },false);
    trail.follow({ ...move, x: 0, z: shore-i*.13 },false);
    trail.follow({ ...move, z: -15 },false);
  }
  for (let i=0; i<70; i++) trail.follow({ x: i%2, z: 5, speed: 0, seated: false },false);
  assert.ok(trail.prints.every(p => !p.opacity));
});

test("wet prints wash away for good; dry tracks fade out and reuse their fixed pool", () => {
  const trail = new SandTrail(6);
  for (const z of [-2.52,5]) {
    for (let i=0; i<=15; i++) trail.follow({ x: 2.7+i*.1, z, speed: 3, seated: false },false);
  }
  const wet = trail.prints.filter(p => p.z < 0);
  assert.equal(wet.length,3);
  for (let i=1; i<=360; i++) {
    const previous = wet.map(p => p.opacity);
    trail.fade(1/60,i/60,1,1);
    assert.ok(wet.every((p,j) => p.opacity <= previous[j]));
  }
  assert.ok(wet.some(p => !p.opacity));
  assert.ok(trail.prints.some(p => Math.abs(p.z-5)<.15 && p.opacity>.6));
  trail.fade(printLifetime,22,0,0);
  assert.ok(trail.prints.every(p => !p.opacity));
  for (let i=0; i<120; i++) trail.follow({ x: -6+i*.1, z: 5, speed: 3, seated: false },false);
  assert.equal(trail.prints.length,6);
  assert.ok(trail.prints.every(p => p.x>2 && p.opacity === 1));
});

test("crabs scuttle and rest without crossing the decks, and flee an approaching foot", () => {
  for (const id of [0,1,2]) {
    const crab = new SandCrab(id);
    let walked = false, stopped = false;
    for (let i=0; i<1800; i++) {
      const { x,z } = crab;
      crab.step(1/30,null);
      assert.ok(crab.z>shore && !onDeck(crab.x,crab.z));
      assert.ok(Math.hypot(crab.x-x,crab.z-z) < .042);
      if (crab.stride>.9) walked = true;
      if (walked && crab.stride<.08) stopped = true;
    }
    assert.ok(walked && stopped);
  }
  const crab = new SandCrab(0), x = crab.x;
  for (let i=0; i<16; i++) crab.step(1/60,{ x: x+.18, z: crab.z });
  assert.ok(crab.x<x-.1);
});

test("all crabs share one lightweight instanced mesh", () => {
  const mesh = crabMesh(3);
  try {
    assert.ok(mesh.isInstancedBufferGeometry);
    assert.equal(mesh.attributes.pose.count,3);
    assert.equal(mesh.attributes.position.count,mesh.attributes.part.count);
    assert.ok(mesh.attributes.position.count/3<550);
  } finally { mesh.dispose(); }
});
