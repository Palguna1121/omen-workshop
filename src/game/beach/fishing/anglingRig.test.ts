import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { AnimationMixer, Group, Texture, Vector3 } from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";
import { boatDeck, boatSeatZ } from "../seaBoat";
import { boatPickupDuration, cast, durations, restoreBag } from "./angling";
import { AnglingRig, waterLevel } from "./anglingRig";
import { defaultFishingPose, type FishingPose } from "./pose";

test("offshore: real seated rig fetches the rod from its cradle, winds and lands without moving the feet", async () => {
  // Use the production skinned arm lengths and seated animation. No WebGL
  // context or bitmap decoding is needed to test joint/prop contact.
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
    .register(() => ({ name: "skipImages", loadTexture: async () => new Texture() }));
  const bytes = Uint8Array.from(readFileSync("public/models/omen-character.glb"));
  const { scene, animations } = await loader.parseAsync(bytes.buffer, "");
  scene.scale.setScalar(1.65);
  const mixer = new AnimationMixer(scene);
  mixer.clipAction(animations.find(clip => clip.name === "sit")!).play();
  mixer.setTime(.5);

  const actor = new Group(), stage = new Group();
  actor.add(scene, stage);
  actor.position.set(3, .04, -34);
  actor.rotation.set(.09, Math.PI, -.11);
  const surface = (x: number, z: number) => -.29 + .06 * Math.sin(.8*x + z);
  const pose = defaultFishingPose();
  pose.spot = "offshore";
  const rig = new AnglingRig(scene, true);
  const bone = (name: string) => scene.getObjectByName("mixamorig"+name)!;
  const original = bone("RightArm").quaternion.clone();
  const foot = bone("RightFoot").getWorldPosition(new Vector3());
  function frame(phase: FishingPose["phase"], elapsed: number) {
    Object.assign(pose, { phase, elapsed });
    rig.update(stage, pose, 1/60, true, surface);
    assert.ok(bone("RightFoot").getWorldPosition(new Vector3()).distanceTo(foot) < 1e-6);
  }
  function rightGripError() {
    const p = bone("RightHandMiddle1").getWorldPosition(new Vector3());
    p.lerp(bone("RightHand").getWorldPosition(new Vector3()), .16);
    actor.worldToLocal(p).x += .018;
    return p.distanceTo(rig.grip);
  }

  frame("ready", 0);
  const rack = rig.grip.clone();
  const butt = new Vector3(0, 0, -.24).applyQuaternion(rig.rotation).add(rack);
  const cradle = new Vector3(-butt.x, boatDeck + butt.y, boatSeatZ - butt.z);
  assert.ok(cradle.distanceTo(new Vector3(.44, .677, .227)) < .005);
  assert.ok(rightGripError() > .1);
  frame("baiting", boatPickupDuration * .465);
  assert.ok(rack.equals(rig.grip) && rightGripError() < .002);
  assert.ok(!rig.showBait);
  frame("baiting", boatPickupDuration + durations.baiting * .61);
  assert.ok(rig.showBait && rig.grip.distanceTo(rack) > .2);
  assert.ok(rig.bait.distanceTo(rig.palm) < .012);
  frame("casting", .35);
  const tip = rig.tip.clone();
  frame("casting", .69);
  assert.ok(tip.y - rig.tip.y > 1 && rig.tip.z - tip.z > 1);
  frame("waiting", .1);
  assert.ok(rig.bobber.z >= 4.19 && rig.showWater);
  const splash = rig.ripple.clone().applyMatrix4(stage.matrixWorld);
  assert.ok(Math.abs(splash.y - surface(splash.x, splash.z) - .018) < .001);

  for (let i=0; i<120; i++) {
    pose.pulling = i%22 < 11;
    pose.progress = .22 + i/119 * .78;
    frame("reeling", i/60);
    assert.ok(rightGripError() < .002);
    if (i>30) assert.ok(rig.palm.distanceTo(rig.reel) < .015);
  }
  assert.ok(rig.crank > 8 && rig.bobber.z < 2.5);
  const end = rig.bobber.clone();
  frame("landing", 0);
  assert.ok(rig.bobber.distanceTo(end) < .001 && rig.showFish);
  frame("caught", 0);
  assert.ok(rig.fish.y > .9 && !rig.showWater);
  const raised = rig.grip.clone();
  frame("baiting", 0);
  assert.ok(raised.distanceTo(rig.grip) < .01 && rightGripError() < .002);
  rig.restore();
  assert.ok(original.equals(bone("RightArm").quaternion));
});

test("only seated throws reserve time for pickup; shore casts retain their original waterline", () => {
  for (const spot of ["pier", "cove", "reef", "offshore", "bluewater"] as const) {
    const { run } = cast(restoreBag(), () => .5, spot);
    const seated = spot === "offshore" || spot === "bluewater";
    for (let i=0; i<70; i++) run.step(1/60, false);
    assert.equal(run.phase, seated ? "baiting" : "casting");
    const rig = new AnglingRig(new Group());
    const pose = { ...defaultFishingPose(), spot, phase: "baiting" as const, elapsed: .25 };
    const root = new Group();
    rig.update(root, pose, .016, true);
    assert.equal(rig.showBait, !seated);
    rig.update(root, { ...pose, phase: "waiting" }, .016, true);
    assert.ok(Math.abs(rig.bobber.y - waterLevel - .054) < 1e-6);
  }
});
