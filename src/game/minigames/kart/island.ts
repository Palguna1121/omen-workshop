import { Batch, type XYZ } from "./shapes";
import { bendAt, gates, HALF_WIDTH as W, LENGTH, sample } from "./track";

const BROWN = "#522e42", INK = "#342442", WOOD = "#8f493b";
const SUN = "#ffd48b", CORAL = "#ec6957", CREAM = "#ffdfbd";
const LIT = "#ffae53", TEAL = "#5af5ff";

function tree(b: Batch, size: number, seed: number) {
  const bend = Math.sin(17 * seed) * size * 0.2;
  const top: XYZ = [bend, size, 0];
  const mid: XYZ = [bend * 0.37, size * 0.56, 0];
  b.rod("#693a41", [0, -0.16, 0], mid, size * 0.079);
  b.rod(WOOD, mid, top, size * 0.053);
  for (let i = 0; i < 9; i++) {
    const angle = seed + i * 2.39996;
    const x = Math.sin(angle), z = Math.cos(angle);
    const length = (0.47 + Math.sin(i * 12 + seed) * 0.09) * size;
    const r = length * 0.47, w = length * 0.16;
    const y = size + length * (0.23 + 0.13 * Math.sin(i * 4));
    const a: XYZ = [bend + x * r + z * w, y, z * r - x * w];
    const spine: XYZ = [bend + x * r, y + w * 0.6, z * r];
    const c: XYZ = [bend + x * r - z * w, y, z * r + x * w];
    const end: XYZ = [bend + x * length, y - length * (0.26 + i * 0.046), z * length];
    b.face(i % 2 ? "#2e6760" : "#4a845c", top, a, end, spine);
    b.face(i % 2 ? "#244c52" : "#31634d", top, spine, end, c);
  }
  b.shape("bud", BROWN, [bend, size - 0.18, 0.07], [0.59, 0.62, 0.6]);
}

function pavilion(b: Batch, size: number, floors: number) {
  b.box("#62414e", [0, size * 0.16, 0], [size * 0.84, size * 0.32, size * 0.84]);
  for (let i = 0; i < floors; i++) {
    const s = size * (1 - 0.15 * i);
    const y = size * (0.3 + i * 0.42);
    b.box(i % 2 === 1 ? "#ab6952" : WOOD, [0, y + 0.7, 0], [s * 0.66, 1.5, s * 0.66]);
    for (const side of [-1, 1]) {
      b.box(SUN, [0, y + 0.75, side * s * 0.333], [s * 0.57, 0.55, 0.05]);
      b.box(LIT, [side * s * 0.333, y + 0.75, 0], [0.05, 0.55, s * 0.57]);
    }
    b.box(INK, [0, y + 1.47, 0], [s, 0.23, s]);
    b.shape("roof", "#553354", [0, y + 1.48 + s * 0.12, 0], [s * 1.55, s * 0.28, s * 1.55]);
    for (const side of [-1, 1]) {
      b.box(CORAL, [0, y + 1.36, side * s * 0.49], [s, 0.12, 0.2]);
    }
  }
}

function gate(b: Batch, index: number) {
  const h = 6.25, w = W + 0.56;
  const accent = [LIT, TEAL, "#f99ad3", "#b496ff"][index];
  for (const side of [-1, 1]) {
    const x = side * w;
    b.box(INK, [x, h / 2, 0], [0.62, h, 0.8]);
    b.box(WOOD, [x, h / 2, 0.42], [0.36, h, 0.09]);
    b.box(accent, [x, 2.3, 0.48], [0.075, 3.3, 0.06]);
    b.box(BROWN, [x, 0.52, 0], [1.16, 1.28, 1.1]);
    b.rod(INK, [x, h - 1.5, 0], [side * (w - 1.6), h, 0], 0.35, true);
    const lantern = x * 0.66;
    b.rod(BROWN, [lantern, h, 0], [lantern, h - 0.58, 0], 0.055, true);
    b.shape("rock", accent, [lantern, h - 0.88, 0], [0.63, 0.87, 0.63]);
    b.box(BROWN, [lantern, h - 1.3, 0], [0.25, 0.13, 0.26]);
    b.box(accent, [lantern, h - 1.5, 0], [0.06, 0.38, 0.08]);
    b.box(BROWN, [x * 1.08, h + 0.52, 0], [2.1, 0.38, 1.25], [0, 0, 0.24 * side]);
  }
  b.box(BROWN, [0, h, 0], [2 * w + 1.2, 0.7, 0.89]);
  b.box(INK, [0, h + 0.4, 0], [2 * w + 0.75, 0.28, 1.24]);
  b.box(accent, [0, h - 0.22, 0.46], [2 * w, 0.08, 0.04]);
  if (index === 0) {
    for (let i = 0; i < 16; i++) {
      for (let j = 0; j < 2; j++) {
        b.box((i + j) % 2 ? CREAM : INK, [(i - 7.5) * 0.39, h + 0.26 - j * 0.39, 0.52], [0.39, 0.39, 0.05]);
      }
    }
  } else {
    for (let i = 0; i <= index; i++) {
      b.box(accent, [(i - index / 2) * 0.72, h + 0.03, 0.6], [0.36, 0.36, 0.08], [0, 0, Math.PI / 4]);
    }
  }
}

function ribbon(b: Batch, begin: number, end: number, left: number, right: number, height: number, color: string) {
  const a = sample(begin, left), c = sample(end, right);
  const d = sample(end, left), e = sample(begin, right);
  b.face(color, [a.x, a.y + height, a.z], [e.x, e.y + height, e.z],
    [c.x, c.y + height, c.z], [d.x, d.y + height, d.z]);
}

function sign(b: Batch, direction: number) {
  b.box(INK, [0, 1.25, 0], [2.82, 1.23, 0.14]);
  b.box(SUN, [0, 1.86, 0.06], [2.8, 0.055, 0.09]);
  for (const offset of [-0.84, 0, 0.84]) {
    for (const side of [-1, 1]) {
      b.box("#ffb244", [offset, 1.22 + side * 0.19, 0.09], [0.66, 0.22, 0.04], [0, 0, -direction * side * 0.76]);
    }
  }
}

export function sectorGeometry(sector: number, sectors: number) {
  const b = new Batch();
  const count = 20, n = sectors * count;
  const step = LENGTH / n;
  for (let j = 0; j < count; j++) {
    const i = sector * count + j;
    const from = step * i, to = from + step;
    b.at(0, 0, 0);
    ribbon(b, from, to, -W, W, 0, i % 10 < 5 ? "#50405a" : "#53425c");
    if (i % 6 < 3) ribbon(b, from, to, -0.053, 0.053, 0.014, "#917386");
    if (i < 2) {
      for (let k = 0; k < 16; k++) {
        const width = (2 * W - 1) / 16;
        ribbon(b, from, to, -W + 0.5 + k * width, -W + 0.5 + (k + 1) * width, 0.023, (k + i) % 2 ? CREAM : INK);
      }
    }
    for (const side of [-1, 1]) {
      ribbon(b, from, to, side * (W - 0.77), side * (W - 0.66), 0.015, "#ffcf8d");
      ribbon(b, from, to, side * (W - 0.48), side * (W + 0.13), 0.022, i % 4 < 2 ? CORAL : CREAM);
      ribbon(b, from, to, side * (W + 0.13), side * (W + (side > 0 ? 5.3 : 3.3)), -0.03, "#415150");
      const start = sample(from, side * (W + 0.18)), end = sample(to, side * (W + 0.18));
      b.face(INK, [start.x, start.y, start.z], [end.x, end.y, end.z],
        [end.x, end.y + 0.48, end.z], [start.x, start.y + 0.48, start.z]);
      ribbon(b, from, to, side * W, side * (W + 0.39), 0.48, i % 4 < 2 ? "#a75b51" : "#745368");
      if (i % 5 === 0) {
        const p = sample(from, side * (W + 0.29));
        b.box(INK, [p.x, p.y + 0.48, p.z], [0.31, 1.03, 0.34], [0, p.yaw, 0]);
        b.box(i % 10 ? LIT : SUN, [p.x, p.y + 1.04, p.z], [0.27, 0.22, 0.28], [0, p.yaw, 0]);
      }
      if (i % 20 === 8 && Math.abs(bendAt(from)) > 0.034 && side === -Math.sign(bendAt(from))) {
        const p = sample(from, side * (W + 0.56));
        b.at(p.x, p.y, p.z, p.yaw - side * 0.55);
        sign(b, -side);
        b.at(0, 0, 0);
      }
    }
    if (i % (n / gates.length) === 0) {
      const p = sample(from);
      b.at(p.x, p.y, p.z, p.yaw);
      gate(b, i / (n / gates.length));
    }
    if (i % 10 === 4) {
      const side = i % 30 === 4 ? -1 : 1;
      const p = sample(from, side * (W + 2.4));
      b.at(p.x, p.y, p.z, p.yaw);
      tree(b, 3.4 + 2.8 * Math.abs(Math.cos(i * 7)), i);
    }
    if (i % 5 === 2) {
      const p = sample(from, -W - 1.2);
      b.at(p.x, p.y, p.z, p.yaw);
      b.shape("rock", i % 10 === 2 ? "#624154" : "#59435c", [0, -7, 0], [5.2, 15, 9.8]);
    }
    if (i % 10 === 0) {
      const p = sample(from, W + 2.4);
      b.at(p.x, p.y, p.z, p.yaw);
      b.shape("rock", "#345f55", [0, 0.38, 0], [2.7, 1.55, 5]);
      for (let k = 0; k < 3; k++) {
        b.shape("bud", k % 2 ? "#f27387" : "#be477e", [-0.52, 0.89, k - 1], [0.68, 0.6, 1.23]);
      }
    }
  }
  return b.geometry();
}

export function islandGeometry() {
  const b = new Batch();
  b.shape("drum", "#414b47", [0, -6.8, 0], [80, 12.8, 70]);
  for (let i = 0; i < 18; i++) {
    const t = i * Math.PI / 9;
    const x = Math.cos(t), z = Math.sin(t);
    const r = 110 + 27 * Math.sin(i * 16);
    const h = 16 + 41 * (0.5 + 0.5 * Math.cos(i * 135));
    b.at(x * r, -9, z * r, t);
    b.shape("peak", i % 2 ? "#98586b" : "#765475", [0, 0, 0], [36 + 8 * x, h, 45 + 18 * z]);
    b.shape("peak", "#73547b", [-10, 0, 12], [42 + 9 * x, h * 0.72, 35 + 19 * z]);
  }
  for (let i = 0; i < 14; i++) {
    const p = sample((i + 0.3) * LENGTH / 14, 14 + Math.sin(i * 13) * 2.3);
    b.at(p.x, p.y - 1.1, p.z, p.yaw + Math.PI / 2);
    b.shape("rock", "#3a4d47", [0, -3.8, 0], [19, 8.5, 15]);
    if (i % 3 === 0) pavilion(b, 5.5 + (i % 5) * 0.3, 2 + (i % 2));
    else tree(b, 5.7 + Math.sin(i) * 2, i + 0.3);
  }
  b.at(1, 0, 0, -0.8);
  pavilion(b, 8, 4);
  // Beacons and flags give a pair of long-distance landmarks on opposite turns.
  for (const side of [-1, 1]) {
    b.at(side * 16, 0, -side * 16, 0);
    b.shape("peak", "#594359", [0, -1.5, 0], [17, 10, 19]);
    b.shape("post", CREAM, [0, 5, 0], [2.1, 7, 2.1]);
    b.shape("post", CORAL, [0, 6.5, 0], [2.15, 1.7, 2.15]);
    b.shape("drum", INK, [0, 8.6, 0], [3.6, 0.4, 3.6]);
    b.shape("post", SUN, [0, 9.45, 0], [1.98, 1.5, 1.98]);
    b.shape("peak", CORAL, [0, 10.8, 0], [3.74, 1.65, 3.74]);
    b.rod(BROWN, [0, 11.5, 0], [0, 14.25, 0], 0.08);
    b.face(side < 0 ? TEAL : SUN, [0, 13.98, 0], [1.86, 13.49, 0], [0, 12.96, 0]);
  }
  return b.geometry();
}
