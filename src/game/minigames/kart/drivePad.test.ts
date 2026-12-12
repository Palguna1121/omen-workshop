import assert from "node:assert/strict";
import test from "node:test";
import { DrivePad } from "./drivePad";
import { advance, controls, newRace, STEP } from "./race";

test("each thumb owns its control until release, cancellation, or lost capture", () => {
  const pad = new DrivePad();
  pad.press(11, "gas");
  pad.press(12, "left");
  assert.deepEqual(pad.input, { ...controls(), gas: true, left: true });
  assert.ok(pad.move(12, "right"));
  assert.equal(pad.move(12, "brake"), false);
  assert.equal(pad.move(12, "pulse"), false);
  assert.deepEqual(pad.input, { ...controls(), gas: true, right: true });
  assert.ok(pad.release(12));
  assert.equal(pad.release(12), false);
  assert.equal(pad.move(12, "left"), false);
  assert.deepEqual(pad.input, { ...controls(), gas: true });
  assert.ok(pad.release(11));
  assert.deepEqual(pad.input, controls());
});

test("overlapping contacts and keyboard presses don't clobber each other", () => {
  const pad = new DrivePad();
  pad.press(8, "left");
  pad.press(9, "left");
  pad.release(8);
  assert.equal(pad.input.left, true);
  pad.keyboard("left", true);
  pad.release(9);
  assert.ok(!pad.held("left") && pad.input.left);
  pad.press(9, "left");
  pad.keyboard("left", false);
  assert.equal(pad.input.left, true);
  pad.release(9);
  assert.equal(pad.input.left, false);
  pad.keyboard("right", true);
  pad.press(7, "gas");
  pad.press(9, "pulse");
  pad.reset();
  assert.deepEqual(pad.input, controls());
  assert.equal(pad.move(7, "brake"), false);
  assert.equal(pad.release(7), false);
  assert.equal(pad.held("gas"), false);
});

test("one thumb can slide to NOS, back to gas at zero, then brake while steering", () => {
  const pad = new DrivePad(), race = newRace();
  race.phase = "racing";
  race.you.nos = 1;
  pad.press(1, "gas");
  pad.press(2, "left");
  assert.ok(pad.move(1, "nos"));
  assert.deepEqual(pad.input, { ...controls(), nos: true, left: true });
  advance(race, pad.input, STEP);
  assert.equal(race.you.nos, 0);
  assert.ok(pad.move(1, "gas"));
  assert.equal(pad.input.nos, false);
  const before = race.you.speed;
  advance(race, pad.input, STEP);
  assert.ok(race.you.speed > before);
  assert.ok(pad.move(1, "brake"));
  advance(race, pad.input, STEP);
  assert.ok(race.you.speed < before);
  assert.deepEqual(pad.input, { ...controls(), brake: true, left: true });
});

test("Pulse survives a short tap, but never repeats on a drag or release", () => {
  const pad = new DrivePad(), race = newRace();
  race.phase = "racing";
  race.you.charged = true;
  pad.press(1, "pulse");
  pad.release(1);
  assert.equal(pad.input.pulse, true);
  advance(race, pad.input, STEP);
  assert.ok(race.you.boost > 0 && !pad.input.pulse);
  pad.press(2, "right");
  pad.move(2, "pulse");
  pad.release(2);
  assert.equal(pad.input.pulse, false);
});
