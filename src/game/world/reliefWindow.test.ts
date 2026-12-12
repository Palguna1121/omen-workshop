import assert from "node:assert/strict";
import test from "node:test";
import { ReliefWindow, type ReliefSample } from "./reliefWindow";

const sample = (now:number, overrides:Partial<ReliefSample> = {}):ReliefSample =>
  ({now, visible:true, phase:"playing", covered:false, speed:0, yaw:0, pitch:0, ...overrides});

test("movement or camera drag prevents detail upload; a sustained rest allows it", () => {
  const gate = new ReliefWindow();
  assert.equal(gate.allows(sample(0,{speed:2.6})),false);
  assert.equal(gate.allows(sample(300,{speed:6})),false);
  assert.equal(gate.allows(sample(800,{yaw:.35})),false);
  assert.equal(gate.allows(sample(915,{yaw:.35})),false);
  assert.equal(gate.allows(sample(1250,{yaw:.35})),false);
  assert.equal(gate.allows(sample(1400,{yaw:.35})),true);
  assert.equal(gate.allows(sample(1440,{yaw:.35,pitch:.06})),false);
});

test("hidden and cinematic frames are skipped; open menus and ready screens are safe", () => {
  const gate = new ReliefWindow();
  assert.equal(gate.allows(sample(0,{visible:false,covered:true})),false);
  assert.equal(gate.allows(sample(10,{phase:"ready"})),true);
  assert.equal(gate.allows(sample(20,{phase:"intro"})),false);
  assert.equal(gate.allows(sample(40,{covered:true})),true);
  assert.equal(gate.allows(sample(80)),false);
  assert.equal(gate.allows(sample(560)),false);
  assert.equal(gate.allows(sample(1000)),true);
});
