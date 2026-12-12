import { bendAt, gapOnLoop, HALF_WIDTH, LAPS, LENGTH, pickups, SECTORS } from "./track";

export type Phase = "ready" | "countdown" | "racing" | "paused" | "finish";
export type Result = "you" | "omen" | null;
export type Cue = "tick" | "go" | "pickup" | "pulse" | "bump" | "lap" | "win" | "lose";
export const STEP = 1 / 120;
export const COUNTDOWN = 3;
// An integer tick reservoir has an exact empty state at every refresh rate.
export const NOS_TICKS = 5 / STEP;
export const IMPACT_TIME = 0.52;
type Impact = {
  word: "BRUK!" | "BRAK!" | "BAM!";
  at: number; distance: number; offset: number;
  screenX: number; screenY: number; projected: boolean;
};
export const END = LENGTH * LAPS;
export const LIMIT = HALF_WIDTH - 1.04;

const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));
export const controls = () => ({ left: false, right: false, gas: false, brake: false, pulse: false, nos: false });
export type Controls = ReturnType<typeof controls>;
type Driver = ReturnType<typeof driver>;

// Continuous controls follow key state. A tap, even shorter than one frame,
// leaves a pulse queued until the simulation has a chance to consume it.
export function setControl(input: Controls, command: keyof Controls, pressed: boolean) {
  if (pressed || command !== "pulse") input[command] = pressed;
}

function driver(offset: number, nos = 0) {
  return {
    distance: -8, offset, speed: 0, sideSpeed: 0, steer: 0, heading: 0,
    checkpoint: 0, charged: false, chargeTime: 0, boost: 0, wall: 0, scraping: false,
    pulse: 0, shake: 0, stunned: 0, bumps: 0, nos, nitro: false, thrust: 0,
  };
}

export function newRace() {
  return {
    phase: "ready" as Phase,
    resume: "countdown" as "countdown" | "racing",
    winner: null as Result, time: 0, countdown: COUNTDOWN, accumulator: 0,
    you: driver(-1.75, NOS_TICKS), omen: driver(1.75), cooldown: pickups.map(() => 0),
    contact: 0, rubbing: false, cueId: 0, events: [] as { id: number; sound: Cue }[],
    impact: null as Impact | null, message: "", messageUntil: 0,
    split: 0, bestLap: 0,
  };
}
export type Race = ReturnType<typeof newRace>;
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
  Object.assign(race, newRace());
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
  const ahead = gapOnLoop(target.distance - racer.distance);
  const close = Math.hypot(ahead, racer.offset - target.offset) < 7.5;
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
  if (racer === race.you) cue(race, "pulse", close ? "Omen terpental!" : "Pulse!");
  else if (close) cue(race, "pulse", "Kena Pulse Omen!");
}

function drive(race: Race, d: Driver, steer: number, gas: boolean, brake: boolean, nos = false) {
  const bot = d === race.omen;
  const bend = bendAt(d.distance);
  d.boost = Math.max(0, d.boost - STEP);
  d.pulse = Math.max(0, d.pulse - STEP);
  d.wall = Math.max(0, d.wall - STEP);
  d.shake = Math.max(0, d.shake - STEP);
  d.stunned = Math.max(0, d.stunned - STEP);
  if (d.charged) d.chargeTime += STEP;
  const speedLimit = bot ? 17.1 + 0.8 * Math.sin(d.distance / 19) : 20.1;
  const fired = nos && d.nos > 0 && !brake && !d.stunned;
  if (fired) d.nos--;
  d.nitro = fired && d.nos > 0;
  d.thrust += ((d.nitro ? 1 : 0) - d.thrust) * (1 - Math.exp(-12 * STEP));
  // NOS supplies its own throttle, so one thumb can steer while the other
  // holds it. The separate crystal pulse still works with an empty tank.
  const top = fired ? (d.boost ? 31 : 28.5) : d.boost > 0 ? 27 : speedLimit;
  if (brake) d.speed = Math.max(0, d.speed - 22 * STEP);
  else if ((gas || fired) && !d.stunned) {
    if (d.speed < top) d.speed = Math.min(top, d.speed + (fired ? 22 : d.boost ? 16 : 8.4) * STEP);
    else d.speed = Math.max(top, d.speed - 8 * STEP);
  } else d.speed = Math.max(0, d.speed - 6 * STEP);
  d.steer += ((d.stunned ? 0 : steer) - d.steer) * (1 - Math.exp(-11 * STEP));
  // Drift follows corner curvature; steering into a bend holds a tighter line.
  const slip = clamp(bend * d.speed * d.speed * 0.98, -24, 24);
  const grip = Math.min(1, d.speed / 5);
  d.sideSpeed += (grip * d.steer * 34 - slip - 3.3 * d.sideSpeed) * STEP;
  d.offset += d.sideSpeed * STEP;
  if (Math.abs(d.offset) < LIMIT - 0.64) d.scraping = false;
  if (Math.abs(d.offset) >= LIMIT) {
    const sign = Math.sign(d.offset);
    d.offset = sign * LIMIT;
    if (d.sideSpeed * sign > 0) {
      d.sideSpeed = -sign * Math.max(3.8, Math.abs(d.sideSpeed) * 0.66);
      if (d.wall <= 0) {
        d.speed *= 0.75;
        d.wall = 0.53;
        d.shake = 0.19;
        if (!bot && !d.scraping) impact(race, "BRAK!", d.distance, sign * HALF_WIDTH);
        d.scraping = true;
      }
    }
  }
  d.heading = clamp(d.sideSpeed / (d.speed + 5), -0.45, 0.45);
  d.distance += (d.speed * STEP * Math.cos(d.heading)) / clamp(1 - d.offset * bend, 0.82, 1.18);
  const next = (d.checkpoint + 1) * LENGTH / SECTORS;
  if (d.distance >= next) {
    d.checkpoint++;
    if (!bot && d.checkpoint % SECTORS === 0) {
      const split = race.time - race.split;
      race.split = race.time;
      race.bestLap = race.bestLap ? Math.min(race.bestLap, split) : split;
      if (d.checkpoint < LAPS * SECTORS) cue(race, "lap", lap(d) === LAPS ? "Putaran terakhir!" : "Putaran " + lap(d));
    }
  }
}

function steerOmen(race: Race) {
  const bot = race.omen;
  const curve = bendAt(bot.distance + 5);
  let line = clamp(curve * 36, -1.9, 1.9) + Math.sin(bot.distance / 11) * 0.6;
  if (!bot.charged) {
    for (let i = 0; i < pickups.length; i++) {
      const gap = gapOnLoop(pickups[i].distance - bot.distance);
      if (gap > 0 && gap < 17 && !race.cooldown[i] && i % 2 === 1) {
        line = pickups[i].lane;
        break;
      }
    }
  }
  return clamp((line - bot.offset) * 0.55 - bot.sideSpeed * 0.09 + curve * 7.5, -1, 1);
}

function collect(race: Race, d: Driver, i: number) {
  if (d.charged || d.stunned || race.cooldown[i]) return;
  const p = pickups[i];
  if (Math.abs(gapOnLoop(p.distance - d.distance)) < 1.4 && Math.abs(p.lane - d.offset) < 1.42) {
    race.cooldown[i] = 4.6;
    d.charged = true;
    d.chargeTime = 0;
    if (d === race.you) cue(race, "pickup", "Pulse siap!");
  }
}

function collide(race: Race) {
  const a = race.you, b = race.omen;
  const x = a.offset - b.offset, z = gapOnLoop(a.distance - b.distance);
  const squared = (x / 2) ** 2 + (z / 2.85) ** 2;
  // A timer alone retriggers while two bodies are still pressed together.
  // A new hit requires an actual gap before the next contact.
  if (squared > 1.12 ** 2) race.rubbing = false;
  if (squared >= 1) return;
  const sign = x === 0 ? -1 : Math.sign(x);
  const separation = Math.sqrt(Math.max(0, 1 - (z / 2.85) ** 2)) * 2 - Math.abs(x);
  // Sideways separation at a rail has to be taken up by the free kart.
  const move = clamp(separation * 0.5, Math.max(0, separation - LIMIT - b.offset * sign), LIMIT - a.offset * sign);
  a.offset += sign * move;
  b.offset = clamp(b.offset - sign * (separation - move), -LIMIT, LIMIT);
  if (race.rubbing) return;
  race.rubbing = true;
  if (race.contact > 0) return;
  race.contact = 0.54;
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
  impact(race, "BRUK!", a.distance - z / 2, (a.offset + b.offset) / 2);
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
  const a = race.you, b = race.omen;
  const oldPlayer = a.distance, oldBot = b.distance;
  race.contact = Math.max(0, race.contact - STEP);
  if (controls.pulse) {
    activatePulse(race, a, b);
    controls.pulse = false;
  }
  if (b.charged && b.chargeTime > 0.5 && (Math.abs(gapOnLoop(a.distance - b.distance)) < 6 || b.chargeTime > 3.8)) {
    activatePulse(race, b, a);
  }
  drive(race, a, Number(controls.right) - Number(controls.left), controls.gas, controls.brake, controls.nos);
  drive(race, b, steerOmen(race), true, false);
  collide(race);
  for (let i = 0; i < pickups.length; i++) {
    race.cooldown[i] = Math.max(0, race.cooldown[i] - STEP);
    collect(race, a, i);
    collect(race, b, i);
  }
  if (a.distance >= END || b.distance >= END) {
    // Resolve same-step finishes by interpolating the actual crossing time.
    const crossingA = a.distance >= END ? (END - oldPlayer) / (a.distance - oldPlayer) : Infinity;
    const crossingB = b.distance >= END ? (END - oldBot) / (b.distance - oldBot) : Infinity;
    race.winner = crossingA <= crossingB ? "you" : "omen";
    race.phase = "finish";
    race.you.nitro = false;
    cue(race, race.winner === "you" ? "win" : "lose");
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
