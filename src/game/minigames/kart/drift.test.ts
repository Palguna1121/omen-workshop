import assert from "node:assert/strict";
import test from "node:test";
import { advance,controls,DRIFT_MIN_SPEED,newRace,NOS_TICKS,STEP,togglePause } from "./race";
import { DrivePad } from "./drivePad";
import { trackList } from "./track";

test("a second thumb on the opposite side drifts in the original direction",()=>{
  for(const [first,second] of [["left","right"],["right","left"]] as const){
    const pad=new DrivePad();
    pad.setAutoGas(true);
    assert.equal(pad.input.gas,true);
    pad.steerDown(1,first);
    pad.step(.11);
    pad.steerDown(2,second);
    assert.equal(pad.input[first],true);
    assert.equal(pad.input[second],false);
    assert.equal(pad.input.drift,true);
    pad.steerUp(2);
    pad.step(.13);
    assert.equal(pad.input[first],true);
    assert.equal(pad.input.drift,true);
    pad.steerUp(1,true);
    assert.equal(pad.input.drift,false);
    assert.equal(pad.input[first],false);
    assert.equal(pad.input.gas,true);
  }
});

test("two rapid sequential taps can drift, but a late tap changes direction normally",()=>{
  const pad=new DrivePad();
  pad.setAutoGas(true);
  pad.steerDown(10,"right");
  pad.steerUp(10);
  pad.step(.10);
  pad.steerDown(11,"left");
  assert.ok(pad.input.right && pad.input.drift && !pad.input.left);
  pad.reset();
  pad.steerDown(10,"right");
  pad.steerUp(10);
  pad.step(.12);
  pad.step(.12);
  pad.steerDown(11,"left");
  assert.ok(pad.input.left && !pad.input.drift && !pad.input.right);
  pad.reset();
  assert.deepEqual(pad.input,{...controls(),gas:true,touchAssist:true});
});

test("real drift yaws the kart and gradually tops up NOS; brake, pause and low speed stop it",()=>{
  const race=newRace();
  race.phase="racing";
  race.diluc.distance=120;
  race.you.distance=22;
  race.you.offset=0;
  race.you.speed=16;
  race.you.nos=400;
  const input={...controls(),right:true,drift:true,gas:true,touchAssist:true};
  for(let i=0;i<65;i++)advance(race,input,STEP);
  assert.ok(race.you.drifting && race.you.driftSide===1 && race.you.heading>0);
  assert.ok(race.you.nos>400 && race.you.nos<430,JSON.stringify(race.you));
  const fuel=race.you.nos;
  togglePause(race);
  advance(race,input,.12);
  assert.equal(race.you.nos,fuel);
  togglePause(race);
  input.brake=true;
  advance(race,input,STEP);
  assert.equal(race.you.drifting,false);
  assert.equal(race.you.nos,fuel);
  input.brake=false;
  race.you.speed=DRIFT_MIN_SPEED-1;
  advance(race,input,STEP);
  assert.equal(race.you.drifting,false);
});

test("all revised tracks offer a wider drift line and a longer lap",()=>{
  for(const [index,t] of trackList.entries()){
    assert.ok(t.width >= [6.4,7,7][index]);
    assert.ok(t.length >= [350,520,550][index],String(t.length));
  }
  assert.ok(NOS_TICKS===600);
});
