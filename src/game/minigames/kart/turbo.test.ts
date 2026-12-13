import test from "node:test";
import assert from "node:assert/strict";
import { PerspectiveCamera } from "three";
import { advance, begin, controls, COUNTDOWN, LIMIT, newRace, NOS_TICKS, setControl, STEP, togglePause } from "./race";
import { consumeCues } from "./audio";
import { createChaseCamera } from "./camera";
import { renderTheme, SAMPLE_RATE } from "./music";
import { pickups } from "./track";

test("NOS is full at the grid, drives on one touch, stops on release and freezes on pause", () => {
  const race = newRace(), keys = controls();
  begin(race);
  setControl(keys, "nos", true);
  for (let i = 0; i < COUNTDOWN / STEP; i++) advance(race, keys, STEP);
  assert.equal(race.you.nos, NOS_TICKS);
  assert.equal(race.you.speed, 0);
  advance(race, keys, 0.1);
  assert.ok(race.you.nitro && race.you.speed > 0 && !keys.gas);
  assert.equal(race.you.nos, NOS_TICKS - 12);
  setControl(keys, "nos", false);
  advance(race, keys, STEP);
  assert.equal(race.you.nitro, false);
  assert.equal(race.you.nos, NOS_TICKS - 12);
  setControl(keys, "nos", true);
  advance(race, keys, STEP);
  togglePause(race);
  for (let i = 0; i < 90; i++) advance(race, keys, 1 / 30);
  assert.equal(race.you.nos, NOS_TICKS - 13);
  assert.equal(race.you.nitro, false);
  togglePause(race);
  advance(race, keys, STEP);
  assert.equal(race.you.nos, NOS_TICKS - 14);
});

test("only active NOS burns the tank; empty cannot trigger again, Pulse stays separate, reset refills", () => {
  const race = newRace(), keys = { ...controls(), nos: true };
  race.phase = "racing";
  race.diluc.distance += 85;
  keys.brake = true;
  advance(race, keys, STEP);
  assert.equal(race.you.nos, NOS_TICKS);
  keys.brake = false;
  for (let i = 0; i < NOS_TICKS; i++) advance(race, keys, STEP);
  assert.equal(race.you.nos, 0);
  assert.equal(race.you.nitro, false);
  assert.equal(race.you.boost, 0);
  const previous = race.you.speed;
  setControl(keys, "nos", false);
  advance(race, keys, STEP);
  setControl(keys, "nos", true);
  advance(race, keys, STEP);
  assert.ok(race.you.speed < previous);
  assert.equal(race.you.nos, 0);
  race.you.charged = true;
  keys.pulse = true;
  advance(race, keys, STEP);
  assert.ok(race.you.boost > 0 && !race.you.charged);
  assert.ok(!race.you.nitro && race.you.nos === 0);
  begin(race);
  assert.equal(race.you.nos, NOS_TICKS);
});

test("one contact plus a simultaneous pickup preserves each cue exactly once, even over repaint/restart", () => {
  const race = newRace();
  race.phase = "racing";
  for (const kart of [race.you, race.diluc]) {
    kart.distance = pickups[0].distance;
    kart.offset = pickups[0].lane;
  }
  advance(race, controls(), STEP);
  assert.equal(race.impact?.word, "BRUK!");
  const list: string[] = [];
  const play = (name: string) => list.push(name);
  let previous = consumeCues(race, 0, play);
  assert.deepEqual(list, ["bump", "pickup"]);
  for (let i = 0; i < 180; i++) {
    for (const kart of [race.you, race.diluc]) {
      kart.distance = pickups[0].distance;
      kart.offset = pickups[0].lane;
      kart.sideSpeed = kart.speed = 0;
    }
    advance(race, controls(), STEP);
    previous = consumeCues(race, previous, play);
  }
  assert.equal(race.you.bumps, 1);
  assert.deepEqual(list, ["bump", "pickup"]);
  begin(race);
  previous = consumeCues(race, previous, play);
  consumeCues(race, previous, play);
  assert.deepEqual(list, ["bump", "pickup", "tick"]);
});

test("Pulse contact cannot immediately double-hit; a rail impact is stamped on the correct side", () => {
  const race = newRace();
  race.phase = "racing";
  race.countdown = 0;
  race.you.charged = true;
  race.diluc.offset = race.you.offset;
  advance(race, { ...controls(), pulse: true }, STEP);
  assert.equal(race.impact?.word, "BAM!");
  assert.equal(race.you.bumps, 1);
  assert.deepEqual(race.events.map((event) => event.sound), ["bump", "pulse"]);
  const follow = createChaseCamera();
  const camera = new PerspectiveCamera();
  for (const side of [-1, 1]) {
    const wall = newRace();
    wall.phase = "racing";
    wall.countdown = 0;
    wall.you.offset = side * LIMIT;
    wall.you.sideSpeed = side * 8;
    advance(wall, controls(), STEP);
    assert.equal(wall.impact?.word, "BRAK!");
    follow(camera, wall, 390, 844, false);
    assert.ok(wall.impact && side * (wall.impact.screenX - 0.5) > 0);
    for (let i = 0; i < 180; i++) {
      wall.you.offset = side * LIMIT;
      wall.you.sideSpeed = side * 8;
      advance(wall, controls(), STEP);
    }
    assert.equal(wall.events.filter((event) => event.sound === "bump").length, 1);
    wall.you.offset = 0;
    wall.you.sideSpeed = 0;
    for (let i = 0; i < 80; i++) advance(wall, controls(), STEP);
    wall.you.offset = side * LIMIT;
    wall.you.sideSpeed = side * 8;
    advance(wall, controls(), STEP);
    assert.equal(wall.events.filter((event) => event.sound === "bump").length, 2);
  }
});

test("the original loop has a clean seam, headroom and energy in every bar", () => {
  const samples = renderTheme();
  assert.equal(samples.length, 25.6 * SAMPLE_RATE);
  assert.ok(Math.abs(samples[0] - samples[samples.length - 1]) < 0.015);
  let peak = 0;
  for (let bar = 0; bar < 16; bar++) {
    const size = samples.length / 16;
    let sum = 0;
    for (let i = bar * size; i < (bar + 1) * size; i++) {
      sum += samples[i] ** 2;
      peak = Math.max(peak, Math.abs(samples[i]));
    }
    assert.ok(Math.sqrt(sum / size) > 0.08);
  }
  assert.ok(peak < 0.95);
});
