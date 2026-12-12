import { CatmullRomCurve3, Vector3 } from "three";

// Sumbu panjang mengikuti lintasan, sumbu samping positif ke kanan pengemudi.
// Kurva yang sama dipakai untuk bangun aspal, tabrakan, AI, kamera, dan peta.
export const HALF_WIDTH = 5.45;
export const SECTORS = 4;
export const LAPS = 3;
const curve = new CatmullRomCurve3(
  [
    [-42, 0, 10], [-42, 0.3, -13], [-34, 1.4, -36], [-15, 2, -43],
    [7, 1, -32], [27, 0, -34], [48, 0.2, -23], [49, 2, 1],
    [32, 3.4, 19], [19, 2, 39], [-2, 0.6, 43], [-23, 0, 30],
  ].map(([x, y, z]) => new Vector3(x, y, z)),
  true,
);
curve.arcLengthDivisions = 1600;
export const LENGTH = curve.getLength();
const SAMPLES = 1024;
const points = curve.getSpacedPoints(SAMPLES);
const tangents = points.map((_, i) => curve.getTangentAt(i / SAMPLES));

export const wrap = (s: number) => ((s % LENGTH) + LENGTH) % LENGTH;
export const gapOnLoop = (s: number) => wrap(s + LENGTH / 2) - LENGTH / 2;
const sampleAt = (i: number) => tangents[(i + SAMPLES) % SAMPLES];
const bends = tangents.map((t, i) => {
  const a = sampleAt(i - 8);
  const b = sampleAt(i + 8);
  return ((b.z - a.z) * t.x - (b.x - a.x) * t.z) * (SAMPLES / (LENGTH * 16));
});

export function bendAt(s: number) {
  const index = wrap(s) * (SAMPLES / LENGTH);
  const a = Math.floor(index);
  return bends[a] + (bends[a + 1] - bends[a]) * (index - a);
}

export function frame() {
  return { x: 0, y: 0, z: 0, yaw: 0, slope: 0, tx: 0, tz: -1 };
}

export function sample(s: number, offset = 0, out = frame()) {
  const index = wrap(s) * (SAMPLES / LENGTH);
  const i = Math.floor(index);
  const f = index - i;
  const a = points[i], b = points[i + 1];
  const from = tangents[i], to = tangents[i + 1];
  const x = from.x + (to.x - from.x) * f;
  const z = from.z + (to.z - from.z) * f;
  const scale = 1 / Math.hypot(x, z);
  out.tx = x * scale;
  out.tz = z * scale;
  out.x = a.x + (b.x - a.x) * f - out.tz * offset;
  out.y = a.y + (b.y - a.y) * f;
  out.z = a.z + (b.z - a.z) * f + out.tx * offset;
  out.slope = Math.asin(from.y + (to.y - from.y) * f);
  out.yaw = Math.atan2(-out.tx, -out.tz);
  return out;
}

export const gates = Array.from({ length: SECTORS }, (_, i) => i * LENGTH / SECTORS);
export const pickups = [0.052, 0.17, 0.29, 0.422, 0.57, 0.705, 0.81, 0.943].map((fraction, i) => ({
  distance: fraction * LENGTH,
  lane: [-1.75, 2.7, -2.4, 0.2, 2.5, -2.6, 1.9, -0.65][i],
}));
