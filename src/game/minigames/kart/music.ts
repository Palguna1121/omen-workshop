// "Tikungan Bara", an original 16-bar electro / mallet loop for Turbo Tabrak.
// 150 BPM: a sixteenth lasts exactly 2,205 frames. Notes and their echoes are
// folded back into the start, so the loop carries its own reverb tail.
export const SAMPLE_RATE = 22050;
const STEP = SAMPLE_RATE / 10;
const TAU = 2 * Math.PI;
type Voice = "kick" | "snare" | "hat" | "bass" | "mallet" | "chord";
const harmony = [
  [33, 60, 64, 67], [29, 60, 64, 69], [36, 60, 64, 67], [31, 59, 62, 69],
  [33, 60, 64, 71], [29, 60, 64, 69], [38, 60, 65, 69], [31, 59, 62, 67],
];
const phrases = [
  [[0, 76], [3, 79], [6, 81], [10, 84], [12, 83], [14, 79]],
  [[0, 81], [4, 76], [7, 72], [10, 76], [14, 77]],
  [[0, 79], [3, 76], [6, 72], [10, 76], [12, 79]],
  [[0, 74], [6, 71], [9, 74], [12, 79], [14, 83]],
  [[0, 84], [3, 81], [5, 76], [8, 79], [10, 81], [14, 84]],
  [[0, 88], [4, 84], [7, 81], [10, 79], [14, 77]],
  [[0, 74], [3, 77], [6, 81], [10, 84], [14, 86]],
  [[0, 83], [4, 79], [6, 74], [9, 76], [11, 79], [14, 83]],
];

function instrument(voice: Voice, note: number) {
  const length = { kick: 3, snare: 2, hat: 1, bass: 2, mallet: 5, chord: 2 }[voice];
  const wave = new Float32Array(length * STEP);
  const frequency = 440 * 2 ** ((note - 69) / 12);
  let seed = 1709, prev = 0;
  for (let i = 0; i < wave.length; i++) {
    const t = i / SAMPLE_RATE;
    const phase = TAU * frequency * t;
    const edge = Math.min(1, i / 36, (wave.length - i - 1) / 180);
    let value = 0;
    if (voice === "kick") {
      value = Math.sin(TAU * (52 * t + 1.8 * (1 - Math.exp(-74 * t)))) * Math.exp(-13 * t);
    } else if (voice === "hat" || voice === "snare") {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      const noise = seed / 2147483648 - 1;
      const high = noise - prev;
      prev = noise;
      value = voice === "hat" ? high * Math.exp(-53 * t) :
        (0.55 * high + 0.55 * Math.sin(TAU * 186 * t)) * Math.exp(-20 * t);
    } else if (voice === "bass") {
      value = (Math.sin(phase) + 0.29 * Math.sin(phase * 2) + 0.18 * Math.sin(phase * 3)) * Math.exp(-6.5 * t);
    } else if (voice === "chord") {
      value = Math.sin(phase + 0.48 * Math.sin(phase * 2.007)) * Math.exp(-18 * t);
    } else {
      const strike = 1.16 * Math.exp(-28 * t);
      value = (Math.sin(phase + strike * Math.sin(phase * 2.03)) + 0.21 * Math.sin(phase * 2.003)) * Math.exp(-10 * t);
    }
    wave[i] = value * edge;
  }
  return wave;
}

export function renderTheme() {
  const mix = new Float32Array(STEP * 16 * 16);
  const cache = new Map<string, Float32Array>();
  function play(voice: Voice, step: number, note: number, gain: number) {
    const key = voice + note;
    let src = cache.get(key);
    if (!src) {
      src = instrument(voice, note);
      cache.set(key, src);
    }
    // Slight swing on off-grid notes; no timers and no per-frame sequencing.
    let at = (step * STEP + (step % 2 ? 178 : 0)) % mix.length;
    for (let i = 0; i < src.length; i++) {
      mix[at] += src[i] * gain;
      if (++at === mix.length) at = 0;
    }
  }
  for (let bar = 0; bar < 16; bar++) {
    const start = bar * 16;
    const [root, ...chord] = harmony[bar % 8];
    const fill = bar % 8 === 7;
    const breakdown = bar === 8 || bar === 9;
    for (let beat = 0; beat < 16; beat += 4) {
      if (!breakdown || beat === 0) play("kick", start + beat, 0, 0.61);
      play("hat", start + beat + 2, 0, 0.15);
      if (beat === 4 || beat === 12) play("snare", start + beat, 0, 0.35);
      if (beat === 8 || beat === 12) play("hat", start + beat + 3, 0, 0.067);
    }
    if (fill) {
      for (const step of [10, 13, 14, 15]) play("snare", start + step, 0, (step - 7) * 0.032);
    }
    for (const step of breakdown ? [0, 8] : [0, 3, 6, 8, 10, 14]) {
      const octave = step === 6 || step === 14;
      play("bass", start + step, root + (octave ? 12 : 0), octave ? 0.23 : 0.32);
    }
    for (const step of bar % 2 ? [2, 7, 10] : [2, 6, 10, 14]) {
      for (const note of chord) play("chord", start + step, note, 0.081);
    }
    for (const [step, key] of phrases[bar % 8]) {
      const lead = key - (breakdown ? 12 : 0);
      play("mallet", start + step, lead, 0.205);
      play("mallet", start + step + 3, lead, 0.047);
      play("mallet", start + step + 6, lead, 0.017);
      if (bar >= 10 && step < 12) play("chord", start + step, key - 12, 0.085);
    }
  }
  // Soft saturation controls the peak when kick and bass land together.
  for (let i = 0; i < mix.length; i++) {
    const x = mix[i];
    mix[i] = x / (1 + 0.42 * Math.abs(x));
  }
  return mix;
}
