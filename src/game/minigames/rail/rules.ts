export type Action = "up" | "left" | "right" | "tap" | "release";
export type Kind = "ramp" | "loop" | "bridge" | "bank" | "apex";
export type Cue = { kind: Kind; at: number; actions: Action[]; window: number };
export type Course = { length: number; cues: Cue[]; bends: { at: number; length: number; limit: number }[] };
type Phase = "ready" | "countdown" | "race" | "paused" | "result";
type Contestant = { distance: number; speed: number; next: number; recovery: number; burst: number; finish: number | null; slip: number };
interface Challenge { cue: Cue; step: number; age: number; starts: number; before: number }
export interface Duel {
  course: Course; phase: Phase; countdown: number; time: number; you: Contestant; ai: Contestant;
  qte: Challenge | null; nitro: number; boost: number; bestCombo: number; combo: number;
  perfect: number; good: number; missed: number; winner: "you" | "ai" | null;
  callout: "perfect" | "good" | "miss" | "spin" | "nitro" | "pass" | "counter" | null; callUntil: number; serial: number;
  gas: boolean;
}
export const LAPS = 2;
const clamp = (n: number, a: number, b: number) => Math.min(b, Math.max(a, n));
export const wrap = (n: number, length: number) => ((n % length) + length) % length;
export const ahead = (d: Duel, distance: number, at: number) => wrap(at - distance,d.course.length);
const car = (): Contestant => ({distance:0,speed:0,next:0,recovery:0,burst:0,finish:null,slip:0});
export function newDuel(course: Course): Duel {
  return {course,phase:"ready",countdown:3,time:0,you:car(),ai:car(),qte:null,nitro:0,boost:0,bestCombo:0,combo:0,
    perfect:0,good:0,missed:0,winner:null,callout:null,callUntil:0,serial:0,gas:false};
}
export function start(d: Duel) { if(d.phase==="ready")d.phase="countdown"; }
export function pause(d: Duel) {
  if(d.phase==="race") {d.phase="paused"; d.gas=false;}
  else if(d.phase==="paused")d.phase="race";
}
function announce(d: Duel, cue: Duel["callout"]) {
  d.callout=cue; d.callUntil=d.time+1.15; d.serial++;
}
function fail(d: Duel) {
  const kind=d.qte?.cue.kind;
  d.missed++; d.combo=0;
  d.you.speed*= kind==="bank"?.42:kind==="apex"?.73:.58;
  d.you.slip=kind==="bank"?1.2:.7; d.you.recovery=kind==="bank"?1.35:.85;
  const gap=d.you.distance-d.ai.distance;
  const counter=gap>=0&&gap<9&&d.ai.finish===null;
  if(counter)d.ai.burst=Math.max(d.ai.burst,.78);
  d.qte=null; announce(d,counter?"counter":"miss");
}
function succeed(d:Duel,q:Challenge) {
  const mark = q.age - q.starts;
  const perfect=mark>=.12 && mark<=.54;
  const gain=perfect?(.37 + Math.min(d.combo,3)*.018):.24;
  d.nitro=clamp(d.nitro+gain,0,1);
  d.you.burst=perfect?1.25:.76; d.you.speed=Math.max(d.you.speed, q.before * .88, 13)+(perfect?6:3);
  if(perfect)d.perfect++;else d.good++;
  d.combo++; d.bestCombo=Math.max(d.bestCombo,d.combo);
  const gap=d.ai.distance-d.you.distance;
  // An earned timing bonus when nose-to-tail can be the difference at the line.
  // No forced position change and no contact across lanes.
  const sling=perfect&&gap>0&&gap<8&&q.cue.kind==="apex"&&d.ai.finish===null;
  if(sling){d.you.burst=1.65;d.you.speed+=2.5;}
  d.qte=null;announce(d,sling?"pass":perfect?"perfect":"good");
}
export function action(d:Duel, a:Action) {
  const q=d.qte;
  if(d.phase!=="race" || !q || q.age>q.cue.window || a!==q.cue.actions[q.step])return false;
  q.step++;
  if(q.step>=q.cue.actions.length)succeed(d,q);
  else q.starts=q.age;
  return true;
}
export function activateNitro(d:Duel) {
  if(d.phase!=="race" || d.qte || d.nitro<.999 || d.boost>0 || d.you.finish!==null)return false;
  d.nitro=0;d.boost=2.65;announce(d,"nitro");return true;
}
export function bendSignal(d:Duel) {
  if(d.you.recovery>.45)return "recover";
  for(const b of d.course.bends) {
    const to=ahead(d,d.you.distance,b.at);
    const into=ahead(d,b.at,d.you.distance);
    if(into<b.length || to<Math.max(9,d.you.speed*.60))return to>6&&into>=b.length?"warm":"brake";
  }
  return null;
}
export function cueAt(d:Duel, c:Contestant) {
  const {cues,length}=d.course;
  return c.next<LAPS*cues.length ? Math.floor(c.next/cues.length)*length+cues[c.next%cues.length].at : Number.POSITIVE_INFINITY;
}
export function step(d:Duel, seconds:number, gas:boolean, brake=false) {
  const dt=clamp(seconds,0,.1);
  if(d.phase==="countdown"){
    d.countdown=Math.max(0,d.countdown-dt);
    if(d.countdown<1e-6)d.phase="race";
    return;
  }
  if(d.phase!=="race"||!dt)return;
  d.time+=dt;d.boost=Math.max(0,d.boost-dt);
  gas=gas&&!brake;
  if(d.gas && !gas)action(d,"release");
  d.gas=gas;
  if(d.qte) {
    d.qte.age+=dt;
    // Coasting early before the bank is valid; don't force a re-press just to trigger it.
    if(d.qte.cue.kind==="bank"&&!gas&&d.qte.age>=.19)action(d,"release");
    if(d.qte && d.qte.age>d.qte.cue.window)fail(d);
  }
  const delta=dt*(d.qte ? (d.qte.cue.kind==="bank"?.47:.40) : 1);
  drive(d,d.you,delta,gas,false,brake);
  drive(d,d.ai,delta,true,true);
  if(!d.winner && (d.you.finish!==null || d.ai.finish!==null)) {
    d.winner=(d.you.finish??Infinity)<=(d.ai.finish??Infinity)?"you":"ai";
  }
  if(d.you.finish!==null || (d.ai.finish!==null && d.time>d.ai.finish+16)) {
    d.phase="result";d.qte=null;
  }
}
function drive(d:Duel,c:Contestant,dt:number,gas:boolean,ai:boolean,brake=false) {
  if(c.finish!==null)return;
  c.recovery=Math.max(0,c.recovery-dt);c.slip=Math.max(0,c.slip-dt);c.burst=Math.max(0,c.burst-dt);
  const {length}=d.course;
  const started=c.distance;
  const bend=d.course.bends.find(b=>ahead(d,b.at,started)<b.length);
  const approach=d.course.bends.find(b=>ahead(d,started,b.at)<Math.max(6,c.speed*.61));
  // Catch-up is capped, never teleports or swaps lanes.
  const aid=ai?clamp((d.you.distance-c.distance)*.065,-1.65,3.2):0;
  const maximum=ai ? (approach||bend?15.5:24.6+aid) : (d.boost>0?41:29.5);
  const boost=c.burst>0?6:0;
  const target=brake?2:c.recovery>0?9:(gas ? maximum+boost : 7+boost*.45);
  const decel=brake?36:ai?16:gas?14:17;
  const accel=ai?17.8:20.5;
  c.speed=target<c.speed?Math.max(target,c.speed-decel*dt):Math.min(target,c.speed+accel*dt);
  if(bend && !ai && c.speed>bend.limit && c.recovery===0 && c.burst<=0) {
    c.speed*=.38;c.recovery=1.45;c.slip=1.35;d.combo=0;announce(d,"spin");
  }
  // The road moves a little in a stunt, but the prompt remains in front of the driver.
  if(!ai && d.qte)c.speed=Math.min(c.speed,16);
  const distance=started+c.speed*dt;
  const gate=cueAt(d,c);
  if(distance>=gate){
    const cue=d.course.cues[c.next%d.course.cues.length];c.next++;
    if(ai){
      if(c.next%5===3){c.speed*=.79;c.recovery=.42;c.slip=.45;}
      else {c.burst=.69;c.speed+=2.8;}
    } else if(!d.qte) {
      d.qte={cue,step:0,age:0,starts:0,before:c.speed};
    }
  }
  const finish=length*LAPS;
  if(distance>=finish) {
    const ratio=(finish-started)/Math.max(.001,distance-started);
    c.finish=d.time-dt*(1-clamp(ratio,0,1));c.distance=finish;c.speed=0;
  }else c.distance=distance;
}
