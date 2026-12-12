import { TackleMesh, type Point } from "./displayRod";
import type { Fish } from "./angling";

const palettes: Record<Fish["id"], [string, string]> = {
  badut: ["#ff8236", "#fff3d0"], buntal: ["#bef53f", "#fff8a1"],
  marlin: ["#279be9", "#9dfcff"], pari: ["#4585ee", "#78efff"],
  koi: ["#be69ff", "#ffcbf1"], sungut: ["#8456f0", "#fff27d"],
  kuda: ["#ffb138", "#fff2a4"], arwana: ["#feac36", "#ffe497"],
  naga: ["#ee3140", "#ffb53e"], feniks: ["#ff4548", "#fff283"],
};

export function fishBody(id: Fish["id"], low: boolean) {
  const m = new TackleMesh();
  const [skin, trim] = palettes[id];
  const bill = id === "marlin", ray = id === "pari", round = id === "buntal", flame = id === "feniks";
  const h = round ? 0.229 : ray ? 0.063 : bill || id === "naga" ? 0.115 : 0.165;
  const w = ray ? 0.221 : round ? 0.196 : bill ? 0.084 : 0.119;
  const count = low ? 10 : 16;
  // Nose to gill plate to narrow tail; stripes wrap around the body instead
  // of being separate blobs that can detach during the tail beat.
  const sections = [[0, 0.06], [0.042, 0.47], [0.11, 0.8], [0.167, 0.92],
    [0.178, 0.94], [0.213, 0.986], [0.224, 1], [0.281, 1], [0.337, 0.92],
    [0.35, 0.895], [0.394, 0.81], [0.406, 0.78], [0.456, 0.58], [0.49, 0.42],
    [0.506, 0.32], [0.53, 0.24], [0.545, 0.207], [0.578, 0.173], [0.592, 0.04]];
  for (let i = 0; i < sections.length; i++) {
    const [x, size] = sections[i];
    for (let j = 0; j < count; j++) {
      const angle = j * 2 * Math.PI / count, y = Math.cos(angle), z = Math.sin(angle);
      const mark = Math.sin(37 * x + y * 3) + Math.sin(17 * y - 14 * x);
      let tint: string = y < -0.55 ? "#fff2d7" : skin;
      if (id === "badut") {
        if ([3,6,8,11,13,16].includes(i)) tint = "#44242e";
        if ([4,5,9,10,14,15].includes(i)) tint = trim;
      } else if (mark > 1.15 && y > -0.44 || y > 0.92) tint = trim;
      const glint = (i + j) % 2 ? 0.94 : 1.06;
      const light = (1.07 - 0.42 * y * y + 0.16 * y) * glint;
      m.point(x + Math.sin(y * 3) * 0.011 * size, h * size * y, w * size * z, tint, light);
    }
    if (i) m.bridge((i-1) * count, i * count, count);
  }

  // Ribbed fins and a forked tail. The attachment point is the mouth at x=0.
  function fan(base: Point, edge: Point[]) {
    const a = m.point(...base, skin, 0.54);
    let last = -1;
    edge.forEach((v, i) => {
      const p = m.point(...v, i % 2 ? skin : trim, i % 2 ? 0.84 : 1.29);
      if (i) m.tri(a, last, p);
      last = p;
    });
  }
  const tail = flame ? 0.865 : ray ? 0.84 : 0.763;
  for (const sign of [-1, 1]) {
    const spread = (ray ? 0.022 : bill ? 0.192 : 0.15) * sign;
    fan([0.528, 0, 0], [[0.57, 0.027 * sign, 0], [tail, spread, 0],
      [tail - 0.023, spread * 0.66, 0.015], [tail - 0.053, spread * 0.42, 0], [0.652, 0, 0]]);
    fan([0.204, -0.007, sign * w * 0.76], [[0.27, 0.02, sign * w],
      [0.384, -0.042, sign * w * (ray ? 2 : 1.5)], [0.375, -0.083, sign * w * 1.17],
      [0.319, -0.11, sign * w], [0.254, -0.068, sign * w * 0.95]]);
    const eye: Point = [0.103, h * 0.23, sign * w * 0.73];
    m.turn([[0, 0.04, trim], [sign * 0.014, 0.037, "#fffbdc"], [sign * 0.023, 0.029, "#20182b"],
      [sign * 0.03, 0.019, "#17172e"], [sign * 0.031, 0.001, "#291d39"]], low ? 8 : 12, "z", eye);
    m.turn([[sign * 0.028, 0.009, "#ffffff"], [sign * 0.036, 0.001, "#ffffff"]],
      6, "z", [eye[0] - 0.009, eye[1] + 0.011, eye[2]]);
  }
  const crest = bill || flame ? 0.155 : 0.076;
  fan([0.289, h * 0.62, 0], [[0.149,h * 0.78,0], [0.252,h + crest,0],
    [0.267,h + crest * 0.72,0.012], [0.301,h + crest * 0.84,0], [0.374,h + crest * 0.4,0.01],
    [0.469,h * 0.82,0], [0.44,h * 0.51,0]]);
  if (bill) m.turn([[-0.166, 0.002, trim], [0.041, 0.023, skin]], 7, "x");
  if (round || id === "naga") {
    for (let i = 0; i < 6; i++) {
      const x = 0.15 + i * 0.052;
      m.foil([x, h * 0.64, 0], [x + 0.057, h + 0.087 - i * 0.015, 0.022], 0.031, skin, trim);
    }
  }
  if (id === "sungut") {
    m.foil([0.14, h * 0.7, 0], [0.003, 0.234, 0], 0.011, skin, trim);
    m.turn([[-0.038, 0.001, trim], [0.005, 0.038, "#fff3ad"], [0.046, 0.001, trim]], 8, "x", [0, 0.234, 0]);
  }
  return m.finish();
}
