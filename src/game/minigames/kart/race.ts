import { defaultTrack, HALF_WIDTH, LAPS, LENGTH, SECTORS, type Track } from "./track";

export type Phase = "ready" | "countdown" | "racing" | "paused" | "finish";
export const grid = [
  {id:"you",name:"Omen (kamu)",color:"#57f0d3"},
  {id:"diluc",name:"Diluc",color:"#fa775c"},
  {id:"raiden",name:"Raiden",color:"#be9aff"},
  {id:"yae",name:"Yae",color:"#ff9fcc"},
] as const;
export type DriverId = typeof grid[number]["id"];
export type Result = DriverId | null;
export type Cue = "tick" | "go" | "pickup" | "pulse" | "bump" | "lap" | "win" | "lose";
export const STEP = 1 / 120;
export const COUNTDOWN = 3;
// An integer tick reservoir has an exact empty state at every refresh rate.
export const NOS_TICKS = 5 / STEP;
export const IMPACT_TIME = 0.52;
export const DRIFT_MIN_SPEED = 9.4;
// NOS rises by 7% of tank per second of actual sliding, with an integer fuel reserve.
const DRIFT_REFILL = NOS_TICKS * .07 * STEP;
type Impact = {
  word: "BRUK!" | "BRAK!" | "BAM!";
  at: number; distance: number; offset: number;
  screenX: number; screenY: number; projected: boolean;
};
export const END = LENGTH * LAPS;
export const LIMIT = HALF_WIDTH - 1.04;

const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));
export const controls = () => ({ left: false, right: false, gas: false, brake: false, pulse: false, nos: false, drift: false, touchAssist: false });
export type Controls = ReturnType<typeof controls>;
export type Driver = ReturnType<typeof driver>;

// Continuous controls follow key state. A tap, even shorter than one frame,
// leaves a pulse queued until the simulation has a chance to consume it.
export function setControl(input: Controls, command: keyof Controls, pressed: boolean) {
  if (pressed || command !== "pulse") input[command] = pressed;
}

function driver(id: DriverId, offset: number, nos = 0, distance = -8) {
  return {
    id, distance, offset, speed: 0, sideSpeed: 0, steer: 0, heading: 0,
    checkpoint: 0, charged: false, chargeTime: 0, boost: 0, wall: 0, scraping: false,
    pulse: 0, shake: 0, stunned: 0, bumps: 0, drifting: false, driftBlend: 0, driftSide: 0, driftFuel: 0, nos, nitro: false, thrust: 0, finishAt: null as number | null, obstacleHits: 0,
  };
}

export function newRace(track: Track = defaultTrack, opponents: 1 | 3 = 1) {
  const you = driver("you", -1.75, NOS_TICKS), diluc = driver("diluc", 1.75);
  const bots = opponents === 1 ? [diluc] : [diluc, driver("raiden", -1.75, 0, -13.3), driver("yae", 1.75, 0, -13.3)];
  return {
    track, opponents, racers: [you, ...bots], bots, you, diluc,
    phase: "ready" as Phase,
    resume: "countdown" as "countdown" | "racing",
    winner: null as Result, time: 0, countdown: COUNTDOWN, accumulator: 0,
    cooldown: track.pickups.map(() => 0), end: track.length * LAPS,
    contact: 0, pairs: {} as Record<string,{rubbing:boolean; last:number}>,
    cueId: 0, events: [] as { id: number; sound: Cue }[],
    impact: null as Impact | null, message: "", messageUntil: 0, split: 0, bestLap: 0,
  };
}
export type Race = ReturnType<typeof newRace>;
export function standings(race: Race) {
  return race.racers.slice().sort((a,b)=>{
    if (a.finishAt !== null || b.finishAt !== null) return (a.finishAt ?? Infinity) - (b.finishAt ?? Infinity);
    return b.distance - a.distance;
  });
}
export const lap = (d: Driver) => Math.min(LAPS, 1 + Math.floor(d.checkpoint / SECTORS));

function cue(race: Race, sound: Cue, message?: string) {
  // Preserve simultaneous events (e.g. a crystal collected during a bump).
  race.events.push({ id: ++race.cueId, sound });
  if (race.events.length > 8) race.events.shift();
  if (message) {
    race.message = message;
    race.messageUntil = race.time + 1.15;
  }
}

function impact(race: Race, word: Impact["word"], distance: number, offset: number) {
  if (race.impact && race.time - race.impact.at < IMPACT_TIME) return;
  race.impact = { word, at: race.time, distance, offset, screenX: 0.5, screenY: 0.5, projected: false };
  cue(race, "bump");
}

export function begin(race: Race) {
  const serial = race.cueId;
  Object.assign(race, newRace(race.track, race.opponents));
  race.cueId = serial;
  race.phase = "countdown";
  cue(race, "tick");
}

export function togglePause(race: Race) {
  if (race.phase === "paused") race.phase = race.resume;
  else if (race.phase === "countdown" || race.phase === "racing") {
    race.resume = race.phase;
    race.phase = "paused";
    race.you.nitro = false;
    race.you.drifting = false;
    race.you.driftBlend = 0;
    race.impact = null;
  }
  race.accumulator = 0;
}

function activatePulse(race: Race, racer: Driver, target: Driver) {
  if (!racer.charged || racer.stunned > 0) return;
  racer.charged = false;
  racer.boost = 1.65;
  racer.pulse = 0.48;
  racer.speed = Math.max(racer.speed, 16);
  const ahead = race.track.gap(target.distance - racer.distance);
  const close = target.finishAt === null && target !== racer && Math.hypot(ahead, racer.offset - target.offset) < 7.5;
  if (close) {
    target.sideSpeed = (target.offset < racer.offset ? -1 : 1) * 11;
    target.speed *= 0.72;
    target.shake = 0.4;
    target.stunned = 0.32;
    target.boost = 0;
    racer.bumps++;
    race.contact = 0.45;
    impact(race, "BAM!", target.distance, target.offset);
  }
  if (racer === race.you) cue(race, "pulse", close ? grid.find(g=>g.id===target.id)?.name+" terpental!" : "Pulse!");
  else if (close && target===race.you) cue(race, "pulse", "Kena Pulse lawan!");
}

function drive(race: Race, d: Driver, steer: number, gas: boolean, brake: boolean, nos = false, limitSpeed?: number, driftInput = 0) {
  const bot = d !== race.you;
  const { limit, width, length } = race.track;
  const bend = race.track.bend(d.distance);
  d.boost = Math.max(0, d.boost - STEP);
  d.pulse = Math.max(0, d.pulse - STEP);
  d.wall = Math.max(0, d.wall - STEP);
  d.shake = Math.max(0, d.shake - STEP);
  d.stunned = Math.max(0, d.stunned - STEP);
  if (d.charged) d.chargeTime += STEP;
  const speedLimit = limitSpeed ?? (bot ? 17.1 + 0.8 * Math.sin(d.distance / 19) : 20.1);
  const fired = nos && d.nos > 0 && !brake && !d.stunned;
  if (fired) d.nos--;
  d.nitro = fired && d.nos > 0;
  const sliding = driftInput !== 0 && d.speed >= DRIFT_MIN_SPEED && !fired && !brake &&
    d.stunned <= 0 && d.wall <= 0 && Math.abs(d.offset) < limit - .21;
  d.drifting = sliding;
  if (sliding) d.driftSide = Math.sign(driftInput);
  d.driftBlend += ((sliding ? 1 : 0) - d.driftBlend) * (1 - Math.exp(-(sliding ? 8 : 12) * STEP));
  d.thrust += ((d.nitro ? 1 : 0) - d.thrust) * (1 - Math.exp(-12 * STEP));
  // NOS supplies its own throttle, so one thumb can steer while the other
  // holds it. The separate crystal pulse still works with an empty tank.
  const top = fired ? (d.boost ? 31 : 28.5) : d.boost > 0 ? 27 : speedLimit * (sliding ? .93 : 1);
  if (brake) d.speed = Math.max(0, d.speed - 22 * STEP);
  else if ((gas || fired) && !d.stunned) {
    if (d.speed < top) d.speed = Math.min(top, d.speed + (fired ? 22 : d.boost ? 16 : 8.4) * STEP);
    else d.speed = Math.max(top, d.speed - 8 * STEP);
  } else d.speed = Math.max(0, d.speed - 6 * STEP);
  d.steer += ((d.stunned ? 0 : steer) - d.steer) * (1 - Math.exp(-11 * STEP));
  // Drift follows corner curvature; steering into a bend holds a tighter line.
  const slip = clamp(bend * d.speed * d.speed * 0.98, -24, 24);
  const grip = Math.min(1, d.speed / 5);
  // Steering points the nose into the slide while momentum retains a slight outward bias.
  const counter = (sliding ? d.driftSide * 5.7 : 0) * d.driftBlend;
  d.sideSpeed += (grip * d.steer * (34 - d.driftBlend * 5) - slip - counter -
    (3.3 - d.driftBlend * .22) * d.sideSpeed) * STEP;
  d.offset += d.sideSpeed * STEP;
  if (Math.abs(d.offset) < limit - 0.64) d.scraping = false;
  if (Math.abs(d.offset) >= limit) {
    const sign = Math.sign(d.offset);
    d.offset = sign * limit;
    if (d.sideSpeed * sign > 0) {
      d.sideSpeed = -sign * Math.max(3.8, Math.abs(d.sideSpeed) * 0.66);
      if (d.wall <= 0) {
        d.speed *= 0.75;
        d.wall = 0.53;
        d.shake = 0.19;
        if (!bot && !d.scraping) impact(race, "BRAK!", d.distance, sign * width);
        d.scraping = true;
      }
    }
  }
  const velocityHeading = clamp(d.sideSpeed / (d.speed + 5), -0.45, 0.45);
  d.heading = clamp(velocityHeading * (1 - .36 * d.driftBlend) +
    d.driftSide * .45 * d.driftBlend, -.73, .73);
  if (sliding && d.wall <= 0 && d.driftBlend > .31 &&
    (Math.abs(d.sideSpeed) > .65 || Math.abs(bend) > .010)) {
    if (d.nos < NOS_TICKS) {
      d.driftFuel += DRIFT_REFILL;
      const refill = Math.floor(d.driftFuel);
      d.driftFuel -= refill;
      d.nos = Math.min(NOS_TICKS, d.nos + refill);
    } else d.driftFuel = 0;
  }
  d.distance += (d.speed * STEP * Math.cos(velocityHeading)) / clamp(1 - d.offset * bend, 0.82, 1.18);
  const next = (d.checkpoint + 1) * length / SECTORS;
  if (d.finishAt === null && d.distance >= next) {
    d.checkpoint++;
    if (!bot && d.checkpoint % SECTORS === 0) {
      const split = race.time - race.split;
      race.split = race.time;
      race.bestLap = race.bestLap ? Math.min(race.bestLap, split) : split;
      if (d.checkpoint < LAPS * SECTORS) cue(race, "lap", lap(d) === LAPS ? "Putaran terakhir!" : "Putaran " + lap(d));
    }
  }
}

const cpuSkill: Record<DriverId,number> = { you:20.1, diluc:17.25, raiden:18.45, yae:16.8 };
function steerBot(race: Race, bot: Driver, index: number) {
  const track = race.track;
  const curve = track.bend(bot.distance + 5);
  const desired = clamp(curve * 39,-1.8,1.8) + Math.sin(bot.distance/12 + index*2.1)*.54;
  let line=desired;
  if (!bot.charged) {
    for (let i=0;i<track.pickups.length;i++) {
      const p=track.pickups[i], gap=track.gap(p.distance-bot.distance);
      if (gap>0 && gap<16 && !race.cooldown[i] && (i+index)%3===1) { line=p.lane; break; }
    }
  }
  // Keep side-by-side drivers apart. Look farther ahead at race speed.
  const preview = 13 + Math.min(16,bot.speed*.8);
  const obstruction=track.obstacles.find(o=>{
    const gap=track.gap(o.distance-bot.distance);
    return gap > -o.halfS-2 && gap < preview &&
      (Math.abs(o.lane-line)<o.halfX+1.55 || (gap<13&&Math.abs(o.lane-bot.offset)<o.halfX+1.7));
  });
  let laneChoice=line, best=Infinity;
  for (const candidate of [line, -3.5, -1.8, 0, 1.8, 3.5]) {
    const x=clamp(candidate,-track.limit+.45,track.limit-.45);
    let cost=Math.abs(x-line)*.86+Math.abs(x-bot.offset)*.31;
    for (const o of track.obstacles) {
      const gap=track.gap(o.distance-bot.distance);
      if (gap <= -o.halfS-2 || gap > preview) continue;
      const overlap=Math.max(0,o.halfX+1.62-Math.abs(o.lane-x));
      cost+=overlap*(14+Math.max(0,16-gap));
    }
    for (const other of race.racers) {
      if (other===bot||other.finishAt!==null) continue;
      const gap=track.gap(other.distance-bot.distance);
      if (gap < -1.5 || gap > 11) continue;
      const overlap=Math.max(0,2.14-Math.abs(x-other.offset));
      cost+=overlap*Math.max(0.27,(11-gap)*.42);
    }
    if (cost<best) { best=cost; laneChoice=x; }
  }
  const currentBend=track.bend(bot.distance);
  const steer=clamp((laneChoice-bot.offset)*.60-bot.sideSpeed*.22+currentBend*bot.speed*bot.speed*.98/34,-1,1);
  const upcoming=Math.max(Math.abs(curve),Math.abs(track.bend(bot.distance+12)));
  let pace=clamp(Math.sqrt(18/Math.max(.012,upcoming)),12.4,cpuSkill[bot.id]+.40*Math.sin(bot.distance/26+index));
  if (obstruction && Math.abs(track.gap(obstruction.distance-bot.distance))<10 &&
      Math.abs(obstruction.lane-bot.offset)<obstruction.halfX+1.16) pace=Math.min(pace,13);
  return {steer,pace};
}

function nearest(race: Race,d:Driver) {
  let distance=Infinity,target=d;
  for(const other of race.racers){
    if(other===d||other.finishAt!==null) continue;
    const gap=Math.hypot(race.track.gap(other.distance-d.distance),other.offset-d.offset);
    if(gap<distance){distance=gap;target=other;}
  }
  return {target,distance};
}

function hitObstacle(race:Race,d:Driver) {
  const {track}=race;
  for(const o of track.obstacles){
    if(Math.abs(track.gap(o.distance-d.distance))>o.halfS+1.12) continue;
    const reach=o.halfX+.91, delta=d.offset-o.lane;
    if(Math.abs(delta)>=reach) continue;
    let side=delta===0?(o.lane>0?-1:1):Math.sign(delta);
    if(Math.abs(o.lane + side*(reach+.055))>track.limit) side=-side;
    d.offset=clamp(o.lane+side*(reach+.055),-track.limit,track.limit);
    d.sideSpeed=side*Math.max(3.6,Math.abs(d.sideSpeed)*.37);
    d.speed*=.62;
    d.stunned=Math.max(d.stunned,.14);
    d.shake=.29;
    d.bumps++;
    d.obstacleHits++;
    if(d===race.you) impact(race,"BRAK!",o.distance,d.offset);
  }
}

function collect(race: Race, d: Driver, i: number) {
  if (d.charged || d.stunned || race.cooldown[i]) return;
  const p = race.track.pickups[i];
  if (Math.abs(race.track.gap(p.distance - d.distance)) < 1.4 && Math.abs(p.lane - d.offset) < 1.42) {
    race.cooldown[i] = 4.6;
    d.charged = true;
    d.chargeTime = 0;
    if (d === race.you) cue(race, "pickup", "Pulse siap!");
  }
}

function collide(race: Race,a:Driver,b:Driver) {
  if (a.finishAt!==null||b.finishAt!==null) return;
  const {limit}=race.track;
  const key=a.id+":"+b.id;
  const contact=race.pairs[key]??(race.pairs[key]={rubbing:false,last:-1});
  const x = a.offset - b.offset, z = race.track.gap(a.distance - b.distance);
  const squared = (x / 2) ** 2 + (z / 2.85) ** 2;
  // A timer alone retriggers while two bodies are still pressed together.
  // A new hit requires an actual gap before the next contact.
  if (squared > 1.12 ** 2) contact.rubbing = false;
  if (squared >= 1) return;
  const sign = x === 0 ? -1 : Math.sign(x);
  const separation = Math.sqrt(Math.max(0, 1 - (z / 2.85) ** 2)) * 2 - Math.abs(x);
  // Sideways separation at a rail has to be taken up by the free kart.
  const move = clamp(separation * 0.5, Math.max(0, separation - limit - b.offset * sign), limit - a.offset * sign);
  a.offset += sign * move;
  b.offset = clamp(b.offset - sign * (separation - move), -limit, limit);
  if (contact.rubbing) return;
  contact.rubbing = true;
  const involvingPlayer=a===race.you||b===race.you;
  if (race.time-contact.last<.48 || (involvingPlayer && race.contact>0)) return;
  contact.last=race.time;
  if(involvingPlayer)race.contact=.42;
  const power = 5.25 + Math.min(4, Math.abs(a.speed - b.speed) * 0.4);
  a.sideSpeed = sign * power * (a.boost > 0 ? 0.4 : 1);
  b.sideSpeed = -sign * power * (b.boost > 0 ? 0.4 : 1);
  const front = z > 0 ? a : b;
  const rear = z > 0 ? b : a;
  const hit = Math.max(0, rear.speed - front.speed);
  front.speed += 0.33 * hit;
  rear.speed = Math.max(0, rear.speed - 0.48 * hit);
  a.shake = b.shake = 0.28;
  a.bumps++;
  b.bumps++;
  if(involvingPlayer) impact(race, "BRUK!", a.distance - z / 2, (a.offset + b.offset) / 2);
}

function tick(race: Race, controls: Controls) {
  if (race.phase === "countdown") {
    const previous = Math.ceil(race.countdown);
    race.countdown = Math.max(0, race.countdown - STEP);
    if (race.countdown <= 1e-8) {
      race.countdown = 0;
      race.phase = "racing";
      cue(race, "go", "Gas!");
    } else if (Math.ceil(race.countdown) !== previous) cue(race, "tick");
    return;
  }
  race.time += STEP;
  const a = race.you;
  const {racers,bots,track} = race;
  race.contact = Math.max(0, race.contact - STEP);
  if (controls.pulse) {
    if (a.finishAt===null) activatePulse(race,a,nearest(race,a).target);
    controls.pulse = false;
  }
  for (const [index,d] of racers.entries()) {
    const old=d.distance;
    if(d.finishAt!==null) {
      // Let finished karts coast out of the main path instead of blocking the finish line.
      drive(race,d,0,false,true);
      continue;
    }
    if (d===a) {
      const turn=Number(controls.right)-Number(controls.left);
      const assist=controls.touchAssist ? clamp(track.bend(a.distance)*a.speed*a.speed*.63/34,-.34,.34) : 0;
      const steer=controls.touchAssist ? clamp(turn*.72+assist-(turn===0 ? a.offset*.051 : 0),-1,1) : turn;
      drive(race,a,steer,controls.gas,controls.brake,controls.nos,undefined,controls.drift?turn:0);
    } else {
      const {target,distance}=nearest(race,d);
      if(d.charged && d.chargeTime>.5 && (distance<6||d.chargeTime>3.8))activatePulse(race,d,target);
      const {steer,pace}=steerBot(race,d,index-1);
      drive(race,d,steer,true,false,false,pace);
    }
    hitObstacle(race,d);
    if (d.distance>=race.end) {
      const ratio=clamp((race.end-old)/Math.max(0.0001,d.distance-old),0,1);
      d.finishAt=race.time-STEP+ratio*STEP;
      d.nitro=false;
    }
  }
  for(let i=0;i<racers.length;i++){
    for(let j=i+1;j<racers.length;j++)collide(race,racers[i],racers[j]);
  }
  for(let i=0;i<track.pickups.length;i++){
    race.cooldown[i]=Math.max(0,race.cooldown[i]-STEP);
    for(const d of racers) if(d.finishAt===null) collect(race,d,i);
  }
  if(!racers.some(d=>d.finishAt!==null))return;
  const leader=standings(race)[0];
  if (leader.finishAt===null) return;
  if (race.winner===null) {
    race.winner=leader.id;
    if(race.opponents>1) cue(race,"lap",leader===a?"Kamu finis pertama!":grid.find(g=>g.id===leader.id)?.name+" finis pertama");
  }
  const botsDone=bots.every(d=>d.finishAt!==null);
  const playerDone=a.finishAt!==null;
  const botsLast=botsDone?Math.max(...bots.map(d=>d.finishAt!)):Infinity;
  if(race.opponents===1 || (botsDone&&playerDone) || race.time-botsLast>18 ||
    (a.finishAt!==null && race.time-a.finishAt>25)){
    race.phase="finish";
    a.nitro=false;
    cue(race,race.winner==="you"?"win":"lose");
  }

}

export function advance(race: Race, controls: Controls, seconds: number) {
  if (race.phase !== "countdown" && race.phase !== "racing") return;
  // Fixed timestep keeps contact and pickup radii independent of the display refresh.
  race.accumulator += Math.min(0.15, Math.max(0, seconds));
  while (race.accumulator >= STEP && (race.phase === "countdown" || race.phase === "racing")) {
    tick(race, controls);
    race.accumulator -= STEP;
  }
}

export function formatTime(time: number) {
  const centiseconds = Math.floor(time * 100);
  return Math.floor(centiseconds / 6000) + ":" + String(Math.floor(centiseconds / 100) % 60).padStart(2, "0") +
    "." + String(centiseconds % 100).padStart(2, "0");
}
