import { audio } from "../../audio/sound";
import type { Command, Obstacle, Run } from "./simulation";

const chords = [
  [38, 45, 53, 60], [34, 41, 50, 57], [36, 43, 52, 62], [33, 40, 48, 55],
];
const motif = [1, 0, 3, 2, 1, 3, 1, 2, 0, 2, 3, 1, 2, 1, 3, 2];
const hz = (midi: number) => 440 * 2 ** ((midi - 69) / 12);
type Engine = NonNullable<ReturnType<typeof audio>>;

// No samples or extra AudioContext. One short noise buffer feeds every hat,
// footfall and impact; the workshop's Music and Effects sliders remain separate.
class Channels {
  readonly music: GainNode;
  readonly fx: GainNode;
  private readonly grain: AudioBuffer;

  constructor(readonly source: Engine) {
    const { ctx, buses } = source;
    this.music = ctx.createGain();
    this.fx = ctx.createGain();
    this.music.connect(buses.music);
    this.fx.connect(buses.effects);
    this.grain = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * 0.25), ctx.sampleRate);
    const samples = this.grain.getChannelData(0);
    for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
  }

  note(bus: GainNode, start: number, frequency: number, length: number, volume: number,
    type: OscillatorType = "sine", end = frequency, attack = 0.008) {
    const { ctx } = this.source;
    const tone = ctx.createOscillator();
    const env = ctx.createGain();
    tone.type = type;
    tone.frequency.setValueAtTime(frequency, start);
    if (end !== frequency) tone.frequency.exponentialRampToValueAtTime(end, start + length);
    env.gain.setValueAtTime(0, start);
    env.gain.linearRampToValueAtTime(volume, start + attack);
    env.gain.exponentialRampToValueAtTime(0.0001, start + length);
    tone.connect(env).connect(bus);
    tone.start(start);
    tone.stop(start + length + 0.01);
    tone.onended = () => env.disconnect();
  }

  noise(bus: GainNode, start: number, frequency: number, volume: number, duration = 0.09) {
    const { ctx } = this.source;
    const src = ctx.createBufferSource();
    const filter = ctx.createBiquadFilter();
    const env = ctx.createGain();
    src.buffer = this.grain;
    filter.type = "bandpass";
    filter.frequency.value = frequency;
    filter.Q.value = 0.8;
    env.gain.setValueAtTime(volume, start);
    env.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    src.connect(filter).connect(env).connect(bus);
    src.start(start);
    src.stop(start + duration);
    src.onended = () => env.disconnect();
  }

  beat(index: number, at: number, step: number) {
    const chord = chords[Math.floor(index / 8) % chords.length];
    const i = index % 8;
    if (i === 0) {
      for (const n of chord.slice(1)) {
        this.note(this.music, at, hz(n + 12), step * 8.2, 0.031, "triangle", hz(n + 12) * 1.007, 0.16);
      }
    }
    if (i === 0 || i === 3 || i === 4 || i === 6) {
      this.note(this.music, at, hz(chord[0] + (i === 3 ? 12 : 0)), step * 1.38, 0.14, "triangle");
    }
    if (i === 0 || i === 4) this.note(this.music, at, 126, 0.19, 0.18, "sine", 40);
    if (i === 2 || i === 6) this.noise(this.music, at, 1600, 0.055, 0.14);
    if (i % 2 === 1) this.noise(this.music, at + 0.008, 7200, 0.032, 0.046);
    if (i !== 1 && i !== 6) {
      const top = hz(chord[motif[index % motif.length]] + 12);
      this.note(this.music, at, top, step * 1.4, 0.055);
      this.note(this.music, at + step * 0.66, top, step, 0.014);
    }
  }

  collision(hit: Obstacle, t: number) {
    // Let the reaction read without a new beat or the previous chord ringing.
    this.music.gain.setTargetAtTime(0, t, 0.036);
    if (hit === "hurdle") {
      this.noise(this.fx, t, 2300, 0.36, 0.15);
      this.note(this.fx, t, 420, 0.32, 0.14, "triangle", 110);
      this.noise(this.fx, t + 0.56, 480, 0.43, 0.2);
      this.note(this.fx, t + 0.56, 115, 0.25, 0.24, "sine", 51);
    } else if (hit === "lintel") {
      this.noise(this.fx, t, 1700, 0.27);
      for (const f of [612, 924, 1448]) this.note(this.fx, t, f, 0.52, 0.092, "sine", f * 0.9);
    } else {
      this.noise(this.fx, t, 680, 0.44, 0.2);
      this.note(this.fx, t, 175, 0.29, 0.32, "triangle", 48);
      this.noise(this.fx, t + 0.21, 960, 0.24, 0.15);
    }
    this.note(this.fx, t + 0.24, 155, 0.45, 0.1, "sine", 62);
  }

  disconnect() {
    this.music.disconnect();
    this.fx.disconnect();
  }
}

export class RunnerSound {
  private channels: Channels | null = null;
  private nextBeat = 0;
  private beat = 0;
  private stepAt = 0;

  stop() {
    this.channels?.disconnect();
    this.channels = null;
    this.nextBeat = 0;
  }

  restart() {
    this.stop();
    this.beat = 0;
    this.stepAt = 0;
  }

  command(move: Command) {
    const c = this.channels;
    if (!c) return;
    const t = c.source.ctx.currentTime + 0.005;
    if (move === "jump") c.note(c.fx, t, 180, 0.21, 0.14, "triangle", 530);
    else c.noise(c.fx, t, move === "duck" ? 750 : 1400, 0.14, move === "duck" ? 0.23 : 0.1);
  }

  frame(run: Run, before: number, shield: boolean, firstHit: boolean) {
    if (run.phase === "over") return this.stop();
    if (run.hit && !firstHit) return;
    const source = audio();
    if (!source) return this.stop();
    if (this.channels?.source.ctx !== source.ctx) {
      this.stop();
      this.channels = new Channels(source);
    }
    const c = this.channels;
    const now = source.ctx.currentTime;
    if (run.hit) return c.collision(run.hit, now + 0.005);
    // Short audio-clock lookahead, driven by the active frame loop. No background
    // intervals, and no catch-up burst after a pause, hidden tab or slow frame.
    if (this.nextBeat < now) this.nextBeat = now + 0.012;
    const step = 30 / (100 + 4 * (run.speed - 7.5));
    while (this.nextBeat < now + 0.17) {
      c.beat(this.beat++, this.nextBeat, step);
      this.nextBeat += step;
    }
    if (run.distance >= this.stepAt && !run.duck && !run.air) {
      c.noise(c.fx, now, 820, 0.05, 0.057);
      this.stepAt = run.distance + 1.71;
    }
    if (before < run.spikes) {
      const top = hz([74, 77, 81][(run.spikes - 1) % 3]);
      c.note(c.fx, now, top, 0.16, 0.13);
      c.note(c.fx, now + 0.045, top * 1.5, 0.2, 0.067);
    }
    if (shield !== run.shield) {
      if (run.shield) [62, 69, 74, 81].forEach((n, i) => c.note(c.fx, now + i * 0.069, hz(n), 0.33, 0.12, "triangle"));
      else {
        c.noise(c.fx, now, 3700, 0.25, 0.22);
        c.note(c.fx, now, 620, 0.35, 0.17, "triangle", 135);
      }
    }
  }
}
