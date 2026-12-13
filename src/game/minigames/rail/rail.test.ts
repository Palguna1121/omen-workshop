import test from "node:test";
import assert from "node:assert/strict";
import { at, BRIDGE, course, LANES, sample, tracks } from "./course";
import { action, bendSignal, LAPS, newDuel, pause, start, step, activateNitro } from "./rules";
function racing(){
  const d=newDuel(course);start(d);for(let h=0;h<181;h++)step(d,1/60,true);
  assert.equal(d.phase,"race");return d;
}
function trigger(index=0,gas=true){
  const d=racing();
  d.you.next=index;d.you.distance=course.cues[index].at-.20;d.you.speed=16;
  step(d,1/60,gas);
  assert.equal(d.qte?.cue.kind,course.cues[index].kind);return d;
}
test("track closes, loop inverts, and both rails keep their separation and continuous frames",()=>{
  const a=sample(0),b=sample(course.length-.005);
  assert(a.p.distanceTo(b.p)<.018);
  assert(a.tangent.dot(b.tangent)>.98);
  assert(sample(at(.424)).normal.y<-.5);
  assert(sample(at(.424)).p.y>sample(at(.390)).p.y+7);
  for(let d=0;d<course.length;d+=.8){
    const player=sample(d,LANES[0]),rival=sample(d,LANES[1]);
    assert(Math.abs(player.p.distanceTo(rival.p)-4.9)<.01);
    assert(Math.abs(player.tangent.dot(player.normal))<.0001);
  }
  assert(BRIDGE[1]>BRIDGE[0]);
});
test("two swipes must be in order; stunt slows both cars; Perfect refills Nitro",()=>{
  const d=trigger();const s=d.you.distance;
  step(d,.09,true);assert(d.you.distance-s<1.02);
  assert.equal(action(d,"right"),false);
  assert(action(d,"up"));step(d,.10,true);step(d,.10,true);assert(action(d,"right"));
  assert.equal(d.perfect,1);assert.equal(d.qte,null);assert(d.nitro>.35);
});
test("bridge accepts three taps; timeout is penalized; bank accepts early coasting",()=>{
  const bridge=trigger(3);
  assert(action(bridge,"tap"));assert(action(bridge,"tap"));assert(bridge.qte);assert(action(bridge,"tap"));
  assert.equal(bridge.good,1);
  const loop=trigger(2);
  for(let i=0;i<16;i++)step(loop,.10,true);
  assert.equal(loop.missed,1);assert.equal(loop.qte,null);assert(loop.you.recovery>0);
  const bank=trigger(4,false);
  step(bank,.10,false);step(bank,.10,false);assert.equal(bank.perfect,1);
});
test("pedal release avoids a spin; full throttle on sharp bend loses speed",()=>{
  const bad=racing(), safe=racing(), bend=course.bends[0];
  for(const d of [bad,safe]){d.you.distance=bend.at-8;d.you.speed=25;d.you.next=2;}
  assert(bendSignal(bad));
  for(let i=0;i<30;i++){step(bad,1/60,true);step(safe,1/60,false);}
  assert(bad.you.recovery>0);assert.equal(safe.you.recovery,0);
});
test("Nitro requires a full meter; pause freezes a stunt",()=>{
  const d=racing();
  assert.equal(activateNitro(d),false);
  d.nitro=1;assert(activateNitro(d));assert.equal(d.nitro,0);
  assert(d.boost>0);
  const q=trigger();pause(q);
  const old=q.qte?.age;step(q,.1,true);
  assert.equal(old,q.qte?.age);assert.equal(action(q,"up"),false);
  pause(q);step(q,.1,true);assert.notEqual(old,q.qte?.age);
});
test("complete two laps against AI, keep same-race winner, finish faster with correct inputs",()=>{
  function simulate(skilled:boolean) {
    const d=racing();
    for(let i=0;i<9800&&d.phase==="race";i++){
      const q=d.qte;
      if(q&&skilled&&q.age-q.starts>.28&&q.cue.actions[q.step]!=="release"){action(d,q.cue.actions[q.step]);}
      const bend=bendSignal(d);
      if(skilled&&d.nitro>=.999&&!bend&&!q)activateNitro(d);
      step(d,1/120,!(skilled&&(bend==="brake"||bend==="warm"||q?.cue.kind==="bank")));
    }
    assert.equal(d.phase,"result");
    assert(d.winner);
    return d;
  }
  const smooth=simulate(true), rough=simulate(false);
  assert.equal(smooth.winner,"you");
  assert.equal(rough.winner,"ai");
  assert.equal(smooth.you.distance,course.length*LAPS);
  assert(smooth.you.finish!==null && smooth.perfect>=6);
});
test("a dedicated brake overrides locked/full gas and slows harder than coasting",()=>{
  const brake=racing(), coast=racing();
  brake.you.speed=25;coast.you.speed=25;
  step(brake,.1,true,true);step(coast,.1,false);
  assert.equal(brake.gas,false);
  assert(brake.you.speed<coast.you.speed-1.5);
});
test("each layout is distinct, keeps the real loop, and has ordered timing gates",()=>{
  assert.equal(new Set(tracks.map(t=>Math.floor(t.length))).size,3);
  assert.equal(new Set(tracks.map(t=>t.theme.biome)).size,3);
  for(const t of tracks) {
    assert(t.sample(t.at(.424)).normal.y<-.5,t.id);
    assert(t.sample(t.length-.01).p.distanceTo(t.sample(0).p)<.028,t.id);
    assert.deepEqual(t.cues.map(q=>q.kind),["ramp","apex","loop","bridge","bank"]);
    assert(t.cues.every((q,i)=>i===0||t.cues[i-1].at<q.at));
  }
});
test("hitting the apex just behind the rival earns a pass bonus, without a position jump",()=>{
  const d=trigger(1);
  d.ai.distance=d.you.distance+3;
  step(d,.09,true);step(d,.10,true);step(d,.07,true);
  const before=d.you.distance;
  assert(action(d,"tap"));
  assert.equal(d.callout,"pass");assert.equal(d.you.distance,before);assert(d.you.burst>1.6);
});
