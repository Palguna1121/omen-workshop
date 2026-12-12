import assert from "node:assert/strict";
import test from "node:test";
import { Matrix4, PerspectiveCamera, Vector3 } from "three";
import { buildKiosk } from "./kiosk";
import { destinations } from "./navigation";
import { joint, RanuPose } from "./ranuPose";

const x = destinations.shop.x;
const guest = { x, z: 1.75, target: null };
const phone = new PerspectiveCamera(55, 390 / 844, .075, 160);
phone.position.set(-4.08, 1.68, 2.18);
phone.lookAt(-4.39, 1.46, .24);
phone.updateMatrixWorld();

function palm(rig: RanuPose) {
  return new Vector3(x - .245, 1.047, .593).applyMatrix4(rig.joints[joint.waveHand]);
}

test("the existing kiosk stays a single indexed draw with two bytes per skin binding", () => {
  const g = buildKiosk(x);
  const skin = g.getAttribute("ranuSkin");
  assert.ok(g.index && g.index.count / 3 < 20500);
  assert.equal(g.groups.length, 0);
  assert.equal(skin.array.byteLength, g.attributes.position.count * 2);
  const used = new Set<number>();
  for (let i = 0; i < skin.count; i++) used.add(skin.getX(i));
  assert.deepEqual(used, new Set(Object.values(joint)));
  g.dispose();
});

test("one wave on approach, no repeated wave while waiting, then a new greeting after returning", () => {
  for (const hz of [15, 24, 60]) {
    const actor = new RanuPose();
    let raised = false, waves = 0, blinks = 0;
    for (let i = 0; i < 22 * hz; i++) {
      const t = i / hz;
      const approaching = t < 1;
      const walk = t >= 18 && t < 20 ? { ...guest, z: 6.5 }
        : approaching ? { x: x + 3, z: 3, target: "shop" as const } : guest;
      actor.step(1 / hz, walk, t >= 1 && t < 9 ? "merchant" : null, phone.position, false, true);
      const high = palm(actor).y > 1.36;
      if (high && !raised) waves++;
      if (actor.joints[joint.eye].determinant() < .32) blinks++;
      if (t >= 2.3 && t < 20) assert.ok(!high);
      if (t > .7 && t < .92) assert.ok(high);
      raised = high;
    }
    assert.equal(waves, 2);
    assert.ok(blinks >= 3);
  }
});

test("a phone sees the greeting; the hand meets the turning reel without entering it or the counter", () => {
  const g = buildKiosk(x);
  const { position, ranuSkin } = g.attributes;
  const moving = Array.from({ length: position.count }, (_, i) => i)
    .filter(i => ranuSkin.getX(i) === joint.reachHand || ranuSkin.getX(i) === joint.waveHand);
  const actor = new RanuPose(), p = new Vector3(), spool = new Vector3();
  let distance = 1, sweep = 0, turn = 0;
  for (let frame = 0; frame < 60 * 15; frame++) {
    actor.step(1 / 60, guest, "merchant", phone.position, false, true);
    spool.set(x + .017, 1.125, .489).applyMatrix4(actor.joints[joint.reel]);
    turn = Math.max(turn, Math.abs(actor.joints[joint.reel].elements[2]));
    for (const i of moving) {
      const id = ranuSkin.getX(i);
      p.fromBufferAttribute(position, i).applyMatrix4(actor.joints[id]);
      assert.ok(p.y >= 1);
      if (id === joint.waveHand) {
        sweep = Math.min(sweep, p.x - x);
        if (frame < 128 && p.y > 1.29) assert.ok(Math.abs(p.project(phone).x) < .98);
      } else if (Math.hypot(p.x - spool.x, p.z - spool.z) < .083) {
        distance = Math.min(distance, p.y - spool.y);
      }
    }
  }
  assert.ok(distance >= 0 && distance < .0025);
  assert.ok(turn > .6 && sweep < -.54);
  g.dispose();
});

test("reduced motion and a hidden canopy return to bind pose, without a separate animation clock", () => {
  const actor = new RanuPose();
  const idle = new Matrix4();
  for (let i = 0; i < 23; i++) actor.step(.04, guest, "merchant", phone.position, false, true);
  assert.ok(palm(actor).y > 1.38);
  for (let i = 0; i < 30; i++) {
    actor.step(.08, guest, "merchant", phone.position, true, true);
    assert.ok(actor.joints.every(m => m.equals(idle)));
  }
  actor.step(45, guest, null, phone.position, false, true);
  assert.ok(palm(actor).y < 1.1);
  actor.step(.04, guest, null, phone.position, false, false);
  assert.ok(actor.joints.every(m => m.equals(idle)));
});
