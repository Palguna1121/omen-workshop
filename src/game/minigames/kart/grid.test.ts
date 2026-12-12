import test from "node:test";
import assert from "node:assert/strict";
import { advance,begin,controls,newRace,standings,STEP } from "./race";
import { LAPS,SECTORS,trackList,tracks } from "./track";

test("three distinct closed circuits keep at least one open lane at each prop",()=>{
  assert.equal(trackList.length,3);
  assert.ok(tracks.ascent.length>tracks.senja.length*1.35);
  assert.ok(tracks.icebox.length>tracks.senja.length*1.35);
  for(const track of trackList){
    const p=track.sample(0),q=track.sample(track.length);
    assert.deepEqual(p,q);
    for(let i=0;i<1000;i++) assert.ok(Math.abs(track.bend(i*track.length/1000))*track.width<.6);
    for(const o of track.obstacles){
      const bypass=[-track.limit+.35,0,track.limit-.35].some(lane=>Math.abs(o.lane-lane)>o.halfX+.95);
      assert.ok(bypass);
      assert.ok(track.pickups.every(p=>Math.abs(track.gap(p.distance-o.distance))>o.halfS+2 || Math.abs(p.lane-o.lane)>o.halfX+1.45));
    }
  }
  assert.deepEqual(trackList.map(t=>t.obstacles.length),[0,4,4]);
});
test("all three CPU karts finish every track automatically and are ranked by actual crossing time",()=>{
  for(const track of trackList){
    const race=newRace(track,3), input=controls();
    begin(race);
    assert.equal(race.racers.length,4);
    assert.equal(race.track,track);
    const grid=race.racers.map(d=>d.distance);
    assert.deepEqual(grid,[-8,-8,-13.3,-13.3]);
    for(let n=0;n<60*120&&race.phase!=="finish";n++) advance(race,input,1/60);
    assert.equal(race.phase,"finish");
    for(const d of race.bots){
      assert.ok(d.finishAt!==null && d.distance>=race.end && d.obstacleHits<=3,JSON.stringify(d));
      assert.equal(d.checkpoint,LAPS*SECTORS);
    }
    const ranks=standings(race);
    assert.equal(ranks[0].id,race.winner);
    assert.ok(ranks[0].finishAt!<ranks[1].finishAt!&&ranks[1].finishAt!<ranks[2].finishAt!);
    assert.equal(ranks[3].id,"you");
    assert.equal(ranks[3].finishAt,null);
    begin(race);
    assert.equal(race.track,track);
    assert.deepEqual(race.racers.map(d=>d.distance),grid);
    assert.ok(race.racers.every(d=>d.finishAt===null));
  }
});
test("visible obstacle applies one hit on its exact lane, while the opposite lane stays free",()=>{
  for(const track of [tracks.ascent,tracks.icebox]){
    const o=track.obstacles[0];
    for(const hit of [true,false]){
      const r=newRace(track,3);
      r.phase="racing";
      const lane=hit?o.lane:-o.lane;
      Object.assign(r.you,{distance:o.distance-o.halfS-1.17,offset:lane,speed:17});
      for(let i=0;i<20;i++)advance(r,{...controls(),gas:true},STEP);
      assert.equal(r.you.obstacleHits,Number(hit));
      assert.equal(r.impact?.word,hit?"BRAK!":undefined);
      assert.ok(Math.abs(r.you.offset)<=track.limit);
    }
  }
});
