import test from "node:test";
import assert from "node:assert/strict";
import { advance, begin, controls, END, LIMIT, newRace, setControl, STEP, togglePause } from "./race";
import { bendAt, HALF_WIDTH, LAPS, LENGTH, pickups, sample, SECTORS } from "./track";

test("track closes without a seam and keeps the inner lane facing forward", () => {
  for (let i = 0; i < 1000; i++) {
    const s = i * LENGTH / 1000;
    const p = sample(s);
    const q = sample(s - LENGTH);
    assert.ok(Math.hypot(p.x - q.x, p.y - q.y, p.z - q.z) < 1e-8);
    assert.ok(Math.abs(bendAt(s)) * HALF_WIDTH < 0.6);
  }
});

test("countdown, pause, resume and replay do not leak distance, laps or input", () => {
  const race = newRace();
  const keys = { ...controls(), gas: true };
  begin(race);
  for (let i = 0; i < 60; i++) advance(race, keys, 1 / 60);
  assert.equal(race.phase, "countdown");
  assert.equal(race.you.distance, -8);
  togglePause(race);
  const frozen = JSON.stringify(race);
  for (let i = 0; i < 300; i++) advance(race, keys, 1 / 30);
  assert.equal(JSON.stringify(race), frozen);
  togglePause(race);
  for (let i = 0; i < 300; i++) advance(race, keys, 1 / 60);
  assert.ok(race.you.distance > 0);
  begin(race);
  assert.deepEqual(race.you, newRace().you);
  assert.equal(race.time, 0);
  assert.equal(race.winner, null);
});

test("crystals recharge one pulse; a close rival gets pushed away and no double charge", () => {
  const race = newRace();
  race.phase = "racing";
  race.you.distance = pickups[0].distance;
  race.you.offset = pickups[0].lane;
  race.diluc.distance = race.you.distance + 3.5;
  advance(race, controls(), STEP);
  assert.equal(race.you.charged, true);
  advance(race, { ...controls(), pulse: true }, STEP);
  assert.equal(race.you.charged, false);
  assert.ok(race.you.boost > 0);
  assert.ok(race.diluc.stunned > 0 && race.diluc.sideSpeed > 0);
  assert.ok(race.cooldown[0] > 0);
  const previous = race.you.boost;
  advance(race, { ...controls(), pulse: true }, STEP);
  assert.ok(race.you.boost < previous);
});

test("bumper collisions wrap at the line and both karts stay on the track", () => {
  const race = newRace();
  race.phase = "racing";
  race.you.offset = LIMIT;
  race.diluc.offset = LIMIT - 0.05;
  race.you.distance = LENGTH - 0.12;
  race.diluc.distance = 0.12;
  advance(race, controls(), STEP);
  assert.ok(race.you.bumps === 1 && race.diluc.bumps === 1);
  assert.ok(Math.abs(race.you.offset - race.diluc.offset) > 1.95);
  assert.ok(Math.abs(race.you.offset) <= LIMIT && Math.abs(race.diluc.offset) <= LIMIT);
});

test("a complete three-lap race can be won by steering and using pulses; idle loses", () => {
  for (const play of [true, false]) {
    const race = newRace();
    begin(race);
    const keys = { ...controls(), gas: play };
    for (let i = 0; i < 60 * 100 && race.phase !== "finish"; i++) {
      if (play && i % 6 === 0) {
        const kart = race.you;
        const target = bendAt(kart.distance + 4) * 9 - 0.55 * kart.offset - kart.sideSpeed * 0.08;
        keys.left = target < -1;
        keys.right = target > 1;
        keys.pulse = kart.charged;
      }
      advance(race, keys, 1 / 60);
      assert.ok(Math.abs(race.you.offset) <= LIMIT);
    }
    assert.equal(race.winner, play ? "you" : "diluc");
    const winner = play ? race.you : race.diluc;
    assert.ok(winner.distance >= END);
    assert.equal(winner.checkpoint, LAPS * SECTORS);
    const finished = JSON.stringify(race);
    advance(race, keys, 0.1);
    assert.equal(JSON.stringify(race), finished);
  }
});

test("simulation is independent of refresh rate and never skips an entire lap after tab stalls", () => {
  const simulate = (hz: number) => {
    const race = newRace();
    race.phase = "racing";
    const keys = { ...controls(), gas: true };
    for (let i = 0; i < 12 * hz; i++) advance(race, keys, 1 / hz);
    return race;
  };
  const smooth = simulate(120);
  const slow = simulate(20);
  assert.ok(Math.abs(smooth.you.distance - slow.you.distance) < 0.25);
  advance(slow, controls(), 100);
  assert.ok(slow.time < 12.16);
});

test("a quick tap between two frames queues exactly one pulse", () => {
  const race = newRace();
  race.phase = "racing";
  race.you.charged = true;
  const keys = controls();
  setControl(keys, "gas", true);
  setControl(keys, "pulse", true);
  setControl(keys, "pulse", false);
  advance(race, keys, 1 / 60);
  assert.equal(keys.gas, true);
  assert.equal(keys.pulse, false);
  assert.ok(race.you.boost > 0);
  setControl(keys, "gas", false);
  assert.equal(keys.gas, false);
});

test("a close finish is decided by crossing time rather than update order", () => {
  const race = newRace();
  race.phase = "racing";
  Object.assign(race.you, { distance: END - 0.06, speed: 10 });
  Object.assign(race.diluc, { distance: END - 0.075, speed: 18 });
  advance(race, controls(), STEP);
  assert.ok(race.you.distance > END && race.diluc.distance > END);
  assert.equal(race.winner, "diluc");
});
