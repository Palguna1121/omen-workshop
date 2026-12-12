import { useSettings } from "../../../store/settingsStore";
import { renderTheme, SAMPLE_RATE } from "./music";
import type { Cue, Race } from "./race";

const melodies = {
  tick: [523], go: [784, 1047], pickup: [988, 1318, 1568],
  lap: [659, 784, 1047, 1318], win: [523, 659, 784, 988, 1047, 1568], lose: [523, 440, 392, 330, 294],
};

function bus(ctx: AudioContext, target: AudioNode) {
  const gain = ctx.createGain();
  gain.gain.value = 0;
  gain.connect(target);
  return gain;
}

function wire(ctx: AudioContext) {
  const master = bus(ctx, ctx.destination);
  const music = bus(ctx, master), effects = bus(ctx, master);
  const engine = bus(ctx, effects), rush = bus(ctx, effects);
  const motor = ctx.createOscillator(), overtone = ctx.createOscillator();
  const muffler = ctx.createBiquadFilter();
  muffler.type = "lowpass";
  muffler.frequency.value = 330;
  motor.type = "triangle";
  overtone.type = "sawtooth";
  motor.connect(engine);
  overtone.connect(muffler).connect(engine);
  motor.start();
  overtone.start();
  const noise = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 0.55), ctx.sampleRate);
  const data = noise.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  const wind = ctx.createBufferSource();
  wind.buffer = noise;
  wind.loop = true;
  const filter = ctx.createBiquadFilter();
  filter.type = "bandpass";
  filter.Q.value = 0.65;
  wind.connect(filter).connect(rush);
  wind.start();
  return { ctx, master, music, effects, engine, rush, motor, overtone, filter, noise };
}

function tone(ctx: AudioContext, target: AudioNode, type: OscillatorType, start: number,
  pitch: number, endPitch: number, duration: number, volume: number) {
  const oscillator = ctx.createOscillator(), gain = bus(ctx, target);
  oscillator.type = type;
  oscillator.frequency.setValueAtTime(pitch, start);
  oscillator.frequency.exponentialRampToValueAtTime(endPitch, start + duration);
  gain.gain.setValueAtTime(0, start);
  gain.gain.linearRampToValueAtTime(volume, start + 0.008);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
  oscillator.connect(gain);
  oscillator.start(start);
  oscillator.stop(start + duration + 0.01);
  return oscillator;
}

// Monotonic, even over a restart. Repeated HUD paints cannot replay events.
export function consumeCues(race: Race, serial: number, play: (cue: Cue) => void) {
  for (const event of race.events) if (event.id > serial) play(event.sound);
  return race.cueId;
}

// All music, motor, wind and one-shots belong to this scene. No remote files,
// intervals or audio worklets. Only a click/key gesture can create the context.
export class KartAudio {
  private nodes: ReturnType<typeof wire> | null = null;
  private track: AudioBufferSourceNode | null = null;
  private serial = 0;
  private driving = false;
  private previous = false;
  private lastIgnition = -1;

  async start(race: Race) {
    try {
      const ctx = this.nodes?.ctx ?? new AudioContext();
      const resumed = ctx.resume();
      this.nodes ??= wire(ctx);
      this.sync(race);
      await resumed;
      return this.nodes?.ctx === ctx && ctx.state !== "closed";
    } catch {
      this.close();
      return false;
    }
  }

  sync(race: Race) {
    const n = this.nodes;
    if (!n) {
      this.serial = race.cueId;
      return;
    }
    if (race.phase === "paused") return;
    const { ctx } = n, at = ctx.currentTime;
    const volume = useSettings.getState().audio;
    const running = race.phase === "racing";
    const driving = running || race.phase === "countdown";
    this.driving = driving;
    if (driving && !this.track && volume.master * volume.music > 0) {
      const theme = renderTheme();
      const loop = ctx.createBuffer(1, theme.length, SAMPLE_RATE);
      loop.copyToChannel(theme, 0);
      this.track = ctx.createBufferSource();
      this.track.buffer = loop;
      this.track.loop = true;
      this.track.connect(n.music);
      this.track.start();
    } else if (!driving && this.track) {
      this.track.stop(at + 0.35);
      this.track = null;
    }
    n.master.gain.setTargetAtTime(volume.master, at, 0.012);
    n.effects.gain.setTargetAtTime(volume.effects, at, 0.012);
    n.music.gain.setTargetAtTime(driving ? volume.music * (running ? 0.53 : 0.27) : 0, at, 0.075);
    const kart = race.you;
    const rpm = 49 + kart.speed * 3.1 + Math.sin(race.time * 23) * 1.4;
    n.motor.frequency.setTargetAtTime(rpm, at, 0.048);
    n.overtone.frequency.setTargetAtTime(rpm * 2.013, at, 0.048);
    n.engine.gain.setTargetAtTime(driving ? 0.027 + kart.speed * 0.0013 : 0, at, 0.058);
    const burst = running && (kart.nitro || kart.boost > 0);
    n.filter.frequency.setTargetAtTime(670 + kart.speed * 45, at, 0.075);
    n.rush.gain.setTargetAtTime(burst ? 0.17 : 0, at, 0.06);
    if (kart.nitro && !this.previous && at - this.lastIgnition > 0.3) {
      tone(ctx, n.effects, "triangle", at, 122, 770, 0.39, 0.21);
      this.lastIgnition = at;
    }
    this.previous = kart.nitro;
    this.serial = consumeCues(race, this.serial, (cue) => this.play(cue));
  }

  play(cue: Cue) {
    const n = this.nodes;
    if (!n) return;
    const { ctx, effects } = n, now = ctx.currentTime;
    if (cue === "bump") {
      tone(ctx, effects, "triangle", now, 230, 47, 0.26, 0.52);
      tone(ctx, effects, "sine", now + 0.035, 130, 61, 0.31, 0.33);
      const hit = ctx.createBufferSource(), level = bus(ctx, effects);
      hit.buffer = n.noise;
      level.gain.setValueAtTime(0.19, now);
      level.gain.exponentialRampToValueAtTime(0.0001, now + 0.11);
      hit.connect(level);
      hit.start(now, 0, 0.12);
    } else if (cue === "pulse") {
      tone(ctx, effects, "sine", now, 175, 1100, 0.43, 0.37);
      tone(ctx, effects, "triangle", now + 0.06, 320, 1700, 0.53, 0.21);
    } else {
      const finish = cue === "win" || cue === "lose";
      const spacing = finish ? 0.134 : 0.079;
      melodies[cue].forEach((pitch, i) => {
        const start = now + spacing * i;
        const duration = finish && i === melodies[cue].length - 1 ? 0.82 : 0.32;
        const note = tone(ctx, effects, "triangle", start, pitch, pitch, duration, 0.215);
        if (!this.driving && i === melodies[cue].length - 1) {
          note.onended = () => {
            if (ctx === this.nodes?.ctx && !this.driving) this.suspend();
          };
        }
        if (finish) tone(ctx, effects, "sine", start, pitch / 2, pitch / 2, duration, 0.17);
      });
    }
  }

  suspend() {
    const ctx = this.nodes?.ctx;
    if (ctx) void ctx.suspend().catch(() => {});
  }

  close() {
    const ctx = this.nodes?.ctx;
    this.nodes = null;
    this.track = null;
    this.previous = false;
    this.lastIgnition = -1;
    if (ctx) void ctx.close().catch(() => {});
  }
}
