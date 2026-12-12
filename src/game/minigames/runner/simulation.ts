/** Omen runs along -Z. Only the next few gates exist, even after a long run. */
export const LANE_WIDTH = 2.1;
export const LANES = [-1, 0, 1] as const;
export type Lane = (typeof LANES)[number];
export type Obstacle = "cargo" | "hurdle" | "lintel";
export type Command = "left" | "right" | "jump" | "duck";
export type Phase = "ready" | "running" | "impact" | "paused" | "over";
export const IMPACT_SECONDS: Record<Obstacle, number> = { cargo: 0.83, hurdle: 0.95, lintel: 0.87 };
export const AIR_TIME = 0.82;
export const DUCK_TIME = 0.74;
export const CHARGE = 12;
export const SPIKE_VALUE = 10;
export const ROWS = 6;
export const SPIKE_OFFSETS = [-6, -3.6, -1.2] as const;

export type Gate = {
  at: number;
  lanes: (Obstacle | null)[];
  trail: Lane;
  taken: number;
};

function lane(x: number) {
  return Math.max(-1, Math.min(1, x)) as Lane;
}

function makeGate(at: number, obstacle: Obstacle, trail: Lane, all = false): Gate {
  return {
    at, trail, taken: 0,
    lanes: LANES.map((l) => all || l !== trail ? obstacle : null),
  };
}

export function spikeHeight(gate: Gate, index: number) {
  if (gate.lanes[gate.trail + 1] === "hurdle") return index === 0 ? 0.67 : index === 1 ? 1.28 : 1.85;
  return 0.66;
}

export function swipe(dx: number, dy: number): Command | null {
  if (Math.max(Math.abs(dx), Math.abs(dy)) < 22) return null;
  if (Math.abs(dx) > Math.abs(dy)) return dx < 0 ? "left" : "right";
  return dy < 0 ? "jump" : "duck";
}

export function keyCommand(code: string): Command | null {
  switch (code) {
    case "ArrowLeft": case "KeyA": return "left";
    case "ArrowRight": case "KeyD": return "right";
    case "Space": case "ArrowUp": case "KeyW": return "jump";
    case "ArrowDown": case "KeyS": return "duck";
    default: return null;
  }
}

export type Cue = Command | "shield" | "saved" | "clear" | null;

export class Run {
  phase: Phase = "ready";
  distance = 0;
  seconds = 0;
  speed = 7.5;
  x = 0;
  target: Lane = 0;
  bank = 0;
  private laneStart = 0;
  private lateralTime = 0;
  private lateralDuration = 0;
  air = 0;
  duck = 0;
  spikes = 0;
  shield = false;
  spentAt = -10;
  chargedAt = -10;
  pickupAt = -10;
  hit: Obstacle | null = null;
  impactTime = 0;
  gates: Gate[] = [];
  private seed = 1;
  private pendingJump = 0;
  private dropFrom = 0;
  private previous: Obstacle | null = null;
  private lastTrail: Lane = 0;

  constructor(seed = 1) {
    this.seed = seed >>> 0;
    // The first three gates teach one gesture each, in the same order on retries.
    const first = makeGate(24, "cargo", 1);
    first.lanes[0] = null;
    this.gates.push({ at: 10, trail: 0, taken: 0, lanes: [null, null, null] }, first,
      makeGate(45, "hurdle", 1, true), makeGate(66, "lintel", 1, true));
    this.previous = "lintel";
    this.lastTrail = 1;
    while (this.gates.length < ROWS) this.appendGate();
  }

  private random() {
    this.seed = (Math.imul(this.seed, 1664525) + 1013904223) >>> 0;
    return this.seed / 0x100000000;
  }

  private appendGate() {
    const previous = this.gates[this.gates.length - 1].at;
    const spacing = Math.max(15, 19 - previous * 0.007) + this.random() * 2;
    const at = previous + spacing;
    const trail = this.lastTrail === 0 ? (this.random() < 0.5 ? -1 : 1) : 0;
    const type = this.random();
    if (type < 0.42 || this.previous !== "cargo") {
      // Always an open lane, never more than one step from the preceding trail.
      const gate = makeGate(at, "cargo", trail);
      if (this.random() < 0.55) {
        const spare = LANES.find((l) => l !== this.lastTrail && l !== trail)!;
        gate.lanes[spare + 1] = this.random() < 0.5 ? "hurdle" : "lintel";
      }
      this.gates.push(gate);
      this.previous = "cargo";
      this.lastTrail = trail;
    } else {
      const wall = type < 0.71 ? "hurdle" : "lintel";
      this.gates.push(makeGate(at, wall, this.lastTrail, true));
      this.previous = wall;
    }
  }

  get score() {
    return Math.floor(this.distance) + this.spikes * SPIKE_VALUE;
  }

  get height() {
    if (this.duck > 0 && this.dropFrom > 0) {
      const t = Math.min(1, (DUCK_TIME - this.duck) / 0.14);
      return this.dropFrom * (1 - t * t * (3 - 2 * t));
    }
    const t = this.air / AIR_TIME;
    return 4 * 1.55 * t * (1 - t);
  }

  get impact() {
    return this.hit ? Math.min(1, this.impactTime / IMPACT_SECONDS[this.hit]) : 0;
  }

  get cue(): Cue {
    if (this.hit) return null;
    if (this.seconds - this.spentAt < 0.6) return "saved";
    if (this.seconds - this.chargedAt < 0.65) return "shield";
    for (const gate of this.gates) {
      const eta = (gate.at - this.distance) / this.speed;
      if (eta < -0.02) continue;
      if (eta > 1.65) return null;
      const obstacle = gate.lanes[this.target + 1];
      if (!obstacle) return gate.at === 24 ? "clear" : null;
      if (obstacle !== "cargo" && eta > 0.62) return null;
      if (obstacle === "hurdle") return "jump";
      if (obstacle === "lintel") return "duck";
      return gate.trail > this.target ? "right" : "left";
    }
    return null;
  }

  start(seed: number) {
    Object.assign(this, new Run(seed));
    this.phase = "running";
  }

  pause() {
    if (this.phase === "running" || this.phase === "impact") this.phase = "paused";
  }

  resume() {
    if (this.phase === "paused") this.phase = this.hit ? "impact" : "running";
  }

  act(command: Command) {
    if (this.phase !== "running") return;
    switch (command) {
      case "left":
      case "right": {
        const next = lane(this.target + (command === "left" ? -1 : 1));
        if (next === this.target) return;
        this.laneStart = this.x;
        this.target = next;
        this.lateralTime = 0;
        this.lateralDuration = Math.max(0.1, Math.abs(next * LANE_WIDTH - this.x) / 11.6);
        break;
      }
      case "jump":
        if (this.air > 0) {
          // A slightly early second press is buffered, never a double jump.
          if (this.air < 0.12) this.pendingJump = 0.13;
        } else {
          this.duck = 0;
          this.air = AIR_TIME;
        }
        break;
      case "duck":
        if (this.duck > 0.12) return;
        this.dropFrom = this.height;
        this.pendingJump = 0;
        this.air = 0;
        this.duck = DUCK_TIME;
        break;
    }
  }

  advance(dt: number) {
    if (!Number.isFinite(dt) || dt <= 0) return;
    const duration = Math.min(0.15, dt);
    // Freeze scoring, input, collisions and scenery while the pose plays once.
    if (this.phase === "impact" && this.hit) {
      this.impactTime = Math.min(IMPACT_SECONDS[this.hit], this.impactTime + duration);
      if (this.impact >= 1) this.phase = "over";
      return;
    }
    if (this.phase !== "running") return;
    // Small swept steps keep hit tests consistent at both 30 and 120 Hz.
    const steps = Math.ceil(duration * 120);
    for (let n = 0; n < steps && this.phase === "running"; n++) this.step(duration / steps);
  }

  private step(dt: number) {
    this.seconds += dt;
    this.speed = 7.5 + Math.min(7, this.distance * 0.009);
    this.distance += this.speed * dt;
    if (this.lateralTime < this.lateralDuration) {
      this.lateralTime = Math.min(this.lateralDuration, this.lateralTime + dt);
      const t = this.lateralTime / this.lateralDuration;
      const dx = this.target * LANE_WIDTH - this.laneStart;
      this.x = t === 1 ? this.target * LANE_WIDTH : this.laneStart + dx * t * t * (3 - 2 * t);
      this.bank = Math.sign(dx) * 4 * t * (1 - t);
    }
    this.air = Math.max(0, this.air - dt);
    this.duck = Math.max(0, this.duck - dt);
    this.pendingJump = Math.max(0, this.pendingJump - dt);
    if (!this.air && this.pendingJump > 0) {
      this.air = AIR_TIME;
      this.pendingJump = 0;
    }
    const gate = this.gates[0];
    const distance = gate.at - this.distance;
    if (distance < -2.3) {
      this.gates.shift();
      this.appendGate();
      return;
    }
    if (distance > 6.6) return;
    if (Math.abs(this.x - gate.trail * LANE_WIDTH) < 0.83) {
      for (let i = 0; i < SPIKE_OFFSETS.length; i++) {
        if (gate.taken & (1 << i) || Math.abs(distance + SPIKE_OFFSETS[i]) > 0.52) continue;
        const y = spikeHeight(gate, i);
        if (y > this.height + (this.duck > 0 ? 1 : 1.6) || y < this.height - 0.15) continue;
        gate.taken |= 1 << i;
        this.spikes++;
        this.pickupAt = this.seconds;
        if (this.spikes % CHARGE === 0 && !this.shield) {
          this.shield = true;
          this.chargedAt = this.seconds;
        }
      }
    }
    if (Math.abs(distance) > 1.05 || this.seconds - this.spentAt < 0.5) return;
    const current = lane(Math.round(this.x / LANE_WIDTH));
    const obstacle = gate.lanes[current + 1];
    if (!obstacle || (obstacle !== "cargo" && Math.abs(distance) > 0.46)) return;
    if (obstacle === "hurdle" && this.height > 0.6) return;
    if (obstacle === "lintel" && this.duck > 0) return;
    if (this.shield) {
      this.shield = false;
      this.spentAt = this.seconds;
      gate.lanes[current + 1] = null;
      return;
    }
    this.hit = obstacle;
    this.phase = "impact";
  }
}
