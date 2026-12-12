import { audio } from "../audio/sound";
import { fire, type Point } from "./navigation";

// Two filtered surf layers, plus soft crackles when sitting by the fire.
// Everything routes through the Workshop's ambient bus and mute control.
export function playShore(player: Point, quiet: boolean) {
  const a = audio();
  if (!a) return;
  const { ctx, buses } = a;
  const bed = ctx.createGain();
  bed.gain.value = 0;
  bed.gain.setTargetAtTime(quiet ? 0.24 : 0.78, ctx.currentTime, 0.2);
  bed.connect(buses.ambient);
  const noise = ctx.createBuffer(1, 2 * ctx.sampleRate, ctx.sampleRate);
  const data = noise.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  const generators: AudioScheduledSourceNode[] = [];
  for (const [frequency, level, rate] of [[440, 0.24, 0.12], [1440, 0.094, 0.21]]) {
    const waves = ctx.createBufferSource();
    waves.buffer = noise;
    waves.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = frequency;
    const swell = ctx.createGain();
    swell.gain.value = level;
    const motion = ctx.createOscillator();
    motion.frequency.value = rate;
    const depth = ctx.createGain();
    depth.gain.value = level * 0.86;
    motion.connect(depth).connect(swell.gain);
    waves.connect(filter).connect(swell).connect(bed);
    waves.start();
    motion.start();
    generators.push(waves, motion);
  }
  const timer = window.setInterval(() => {
    const volume = Math.max(0, 1 - Math.hypot(player.x - fire.x, player.z - fire.z) / 5.2);
    if (!volume || Math.random() > 0.51) return;
    const crackle = ctx.createBufferSource();
    const env = ctx.createGain();
    const t = ctx.currentTime;
    crackle.buffer = noise;
    env.gain.setValueAtTime(volume * (0.036 + Math.random() * 0.054), t);
    env.gain.exponentialRampToValueAtTime(0.0001, t + Math.random() * 0.065 + 0.02);
    crackle.connect(env).connect(bed);
    crackle.start(t, Math.random(), 0.09);
    crackle.onended = () => env.disconnect();
  }, 135);
  return () => {
    window.clearInterval(timer);
    bed.gain.setTargetAtTime(0, ctx.currentTime, 0.024);
    for (const source of generators) source.stop(ctx.currentTime + 0.1);
    window.setTimeout(() => bed.disconnect(), 120);
  };
}

const weatherNoise = new WeakMap<AudioContext, AudioBuffer>();
function rainNoise(ctx: AudioContext) {
  const old = weatherNoise.get(ctx);
  if (old) return old;
  const buffer = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
  const values = buffer.getChannelData(0);
  for (let i = 0; i < values.length; i++) values[i] = Math.random() * 2 - 1;
  weatherNoise.set(ctx, buffer);
  return buffer;
}

export function playWeather(mode: import("./weather").WeatherMode, quiet: boolean) {
  const a = audio();
  if (!a || mode === "clear") return;
  const { ctx, buses } = a;
  const rain = ctx.createBufferSource();
  rain.buffer = rainNoise(ctx);
  rain.loop = true;
  const filter = ctx.createBiquadFilter();
  filter.type = "bandpass";
  filter.frequency.value = mode === "storm" ? 920 : 1450;
  filter.Q.value = 0.42;
  const level = ctx.createGain();
  const now = ctx.currentTime;
  level.gain.setValueAtTime(0, now);
  level.gain.setTargetAtTime((mode === "storm" ? 0.19 : 0.11) * (quiet ? 0.40 : 1), now, 0.23);
  rain.connect(filter).connect(level).connect(buses.ambient);
  rain.start();
  return () => {
    const end = ctx.currentTime + 0.26;
    level.gain.setTargetAtTime(0, ctx.currentTime, 0.055);
    rain.stop(end);
    rain.onended = () => { filter.disconnect(); level.disconnect(); };
  };
}

/** Gentle distant surf-thunder, synthesized in the same muted ambient bus. */
export function thunderCue() {
  const a = audio();
  if (!a) return;
  const { ctx, buses } = a;
  const source = ctx.createBufferSource();
  source.buffer = rainNoise(ctx);
  const low = ctx.createBiquadFilter();
  low.type = "lowpass";
  const level = ctx.createGain();
  const now = ctx.currentTime + 0.33;
  low.frequency.setValueAtTime(170, now);
  low.frequency.exponentialRampToValueAtTime(55, now + 1.5);
  level.gain.setValueAtTime(0.0001, now);
  level.gain.linearRampToValueAtTime(0.22, now + 0.2);
  level.gain.exponentialRampToValueAtTime(0.001, now + 1.6);
  source.connect(low).connect(level).connect(buses.ambient);
  source.start(now);
  source.stop(now + 1.7);
  source.onended = () => { low.disconnect(); level.disconnect(); };
}

/** Small water pulses on left/right blade entry, rather than a motor hum. */
export function playOars(boat: import("./seaBoat").SeaBoat) {
  const a = audio();
  if (!a) return;
  const {ctx,buses} = a;
  const source = rainNoise(ctx);
  const pulses = [false,false];
  const timer = window.setInterval(() => {
    for(const [id,oar] of [boat.row.left,boat.row.right].entries()) {
      const wet = oar.splash > .20;
      if(wet && !pulses[id] && boat.row.stowed < .38) {
        const t=ctx.currentTime;
        const node=ctx.createBufferSource();
        const filter=ctx.createBiquadFilter();
        const amp=ctx.createGain();
        node.buffer=source; node.playbackRate.value=.63+.11*id;
        filter.type="bandpass";filter.frequency.value=530+oar.splash*310;filter.Q.value=.58;
        amp.gain.value=0;
        amp.gain.setValueAtTime(.0001,t);
        amp.gain.linearRampToValueAtTime(.078+oar.splash*.10,t+.017+id*.009);
        amp.gain.exponentialRampToValueAtTime(.0001,t+.24+oar.splash*.06);
        node.connect(filter).connect(amp).connect(buses.ambient);
        node.onended=()=>{node.disconnect();filter.disconnect();amp.disconnect();};
        node.start(t+id*.013, oar.splash*1.2, .39);
      }
      pulses[id]=wet;
    }
  },45);
  return ()=>window.clearInterval(timer);
}
