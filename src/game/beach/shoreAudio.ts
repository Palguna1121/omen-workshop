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
