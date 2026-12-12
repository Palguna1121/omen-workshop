import { audio } from "../../audio/sound";

type Cue = "bait" | "splash" | "cast" | "bite" | "hook" | "reel" | "caught" | "lost" | "coin";

// Motif pendek hasil sintesis, memakai bus efek bersama dan mengikuti pengaturan volume.
export function fishingCue(cue: Cue) {
  const channel = audio();
  if (!channel) return;
  const { ctx, buses } = channel;
  function note(hz: number, end: number, offset: number, duration: number, gain: number, type: OscillatorType = "sine") {
    const source = ctx.createOscillator();
    const level = ctx.createGain();
    const t = ctx.currentTime + offset;
    source.type = type;
    source.frequency.setValueAtTime(hz, t);
    source.frequency.exponentialRampToValueAtTime(end, t + duration);
    level.gain.setValueAtTime(0, t);
    level.gain.linearRampToValueAtTime(gain, t + 0.006);
    level.gain.exponentialRampToValueAtTime(0.0001, t + duration);
    source.connect(level).connect(buses.effects);
    source.start(t);
    source.stop(t + duration + 0.01);
    source.onended = () => { source.disconnect(); level.disconnect(); };
  }
  switch (cue) {
    case "bait":
      note(880, 440, 0, 0.058, 0.07, "triangle");
      note(1210, 715, 0.117, 0.08, 0.085, "triangle");
      break;
    case "cast":
      note(320, 910, 0, 0.39, 0.035, "triangle");
      note(840, 125, 0.32, 0.43, 0.087, "triangle");
      break;
    case "splash":
      note(140, 570, 0, 0.15, 0.16);
      note(360, 760, 0.076, 0.12, 0.075);
      note(185, 390, 0.112, 0.138, 0.12);
      break;
    case "bite":
      note(570, 1250, 0, 0.17, 0.17, "triangle");
      note(870, 1480, 0.13, 0.2, 0.18, "triangle");
      break;
    case "hook":
      note(180, 490, 0, 0.13, 0.14);
      break;
    case "reel":
      for (let i = 0; i < 3; i++) note(980 + i * 220, 470, i * 0.032, 0.032, 0.041, "triangle");
      break;
    case "caught":
      [523, 659, 784, 1046, 1568].forEach((hz, i) => note(hz, hz, i * 0.085, 0.68, 0.13, "triangle"));
      break;
    case "lost":
      note(350, 110, 0, 0.38, 0.12, "triangle");
      note(170, 100, 0.17, 0.31, 0.08);
      break;
    case "coin":
      note(1320, 1320, 0, 0.15, 0.08);
      note(1760, 1760, 0.062, 0.3, 0.09);
      break;
  }
}
