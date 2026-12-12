import assert from "node:assert/strict";
import test from "node:test";
import { PerspectiveCamera, Vector3 } from "three";
import { boatOrbit, boatTilt } from "./boatCamera";
import { lighthouseX } from "./headland";
import { SeaBoat } from "./seaBoat";

function lens(shot: ReturnType<typeof boatOrbit>, portrait: number) {
  const camera = new PerspectiveCamera(shot.fov,portrait ? 390/844 : 16/9,.075,160);
  camera.position.set(shot.x,shot.y,shot.z);
  camera.rotation.set(-shot.pitch,shot.yaw,0,"YXZ");
  camera.updateMatrixWorld();
  return camera;
}

test("all input devices have the same pitch stops and R recentres on the current bow", () => {
  const boat = new SeaBoat();
  assert.ok(boatTilt(-12)>-.13 && boatTilt(12)<.4);
  for (const heading of [-3.1,-1.7,0,.4,1.85,3.1]) {
    const shot = boatOrbit(boat,heading,{yaw:0,tilt:0},0,0);
    assert.equal(shot.yaw,heading);
    const angle = Math.atan2(shot.x-boat.x,shot.z-boat.z);
    assert.ok(Math.abs(angle-heading)<1e-8);
    assert.equal(boatOrbit(boat,heading,{yaw:0,tilt:0},0,1).yaw,heading+.48);
  }
});

test("orbit clears the mercusuar and always aims at the skiff, without camera roll", () => {
  const boat = new SeaBoat();
  boat.x=11.7; boat.z=-26;
  for (const portrait of [0,1]) for (let i=0; i<120; i++) {
    const yaw = Math.PI*i/60;
    const shot = boatOrbit(boat,0,{yaw,tilt: i%2 ? -.15 : .44},portrait,0);
    const camera = lens(shot,portrait);
    const axis = new Vector3(boat.x,boat.height+.8,boat.z).project(camera);
    assert.ok(Math.hypot(axis.x,axis.y)<1e-6);
    assert.equal(camera.rotation.z,0);
    for (let j=0; j<=20; j++) {
      const x = boat.x+(shot.x-boat.x)*j/20;
      const z = boat.z+(shot.z-boat.z)*j/20;
      assert.ok(Math.hypot(x-lighthouseX,z+26)>1.1);
    }
    for (const end of [-1.84,1.55]) {
      const bow = new Vector3(boat.x,boat.height+.4,boat.z+end).project(camera);
      assert.ok(Math.max(Math.abs(bow.x),Math.abs(bow.y))<1);
    }
  }
});

test("lowest orbit stays above the swell in the protected bay and the open sea", () => {
  const boat = new SeaBoat();
  boat.wind=boat.cover=1;
  for (const z of [-18,-25,-37,-49,-56,-75]) {
    boat.z=z;
    for (let i=0; i<180; i++) {
      boat.time=i*.13;
      boat.x=Math.cos(i*.1)*10.5;
      boat.height=boat.surface(boat.x,boat.z);
      const shot = boatOrbit(boat,i*.37,{yaw:i*.021,tilt:-1},i%2,i%3===0 ? 1 : 0);
      assert.ok(shot.y>=boat.surface(shot.x,shot.z)+.63);
      assert.ok(shot.pitch>0 && shot.pitch<Math.PI*.5);
    }
  }
});

test("cruising exposes the horizon while fishing retains the original sightline", () => {
  const boat = new SeaBoat();
  boat.z = -33;
  for (const coverage of [0,.62,1]) for (const portrait of [0,1]) {
    boat.cover=coverage;
    const view={yaw:0,tilt:0};
    const sailing=boatOrbit(boat,0,view,portrait,0);
    const fishing=boatOrbit(boat,0,view,portrait,1);
    assert.ok(sailing.pitch < (portrait ? .29 : .24));
    assert.ok(Math.abs(fishing.pitch-(.264+.035*coverage))<1e-7);
    const horizon=new Vector3(boat.x,0,boat.z-100).project(lens(sailing,portrait));
    assert.ok(horizon.y>0 && horizon.y<.55);
  }
});
