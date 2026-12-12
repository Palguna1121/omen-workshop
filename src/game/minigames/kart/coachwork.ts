import { livery, models, type Build, type Livery, type Model, type Paint } from "./garage";
import { Batch, type XYZ } from "./shapes";

const INK = "#171723", STEEL = "#383c4d", CHROME = "#dfe6ed", WHITE = "#fff9e9";
const RED = "#ff344d", PINK = "#ff7cae", CYAN = "#7bfff5", GOLD = "#ad692e";
const sides = [-1, 1];
const faceForward: XYZ = [Math.PI / 2, 0, 0];
const faceSide: XYZ = [0, 0, Math.PI / 2];

// Longitudinal sections: z, half-width, shoulder height, lower height.
// Hard facets keep each silhouette legible without a texture or a normal map.
function shell(b: Batch, c: Livery, sections: [number, number, number, number][]) {
  const rings = sections.map(([z, w, h, floor]) => [
    [-w * 0.74, h, z], [w * 0.74, h, z], [w, h - 0.115, z],
    [w * 0.82, floor, z], [-w * 0.82, floor, z], [-w, h - 0.115, z],
  ] as XYZ[]);
  for (let i = 1; i < rings.length; i++) {
    const a = rings[i - 1], d = rings[i];
    for (let j = 0; j < 6; j++) {
      const k = (j + 1) % 6;
      b.face(j === 3 ? INK : j === 2 || j === 4 ? c.trim : c.hull, a[j], d[j], d[k], a[k]);
    }
  }
  for (const ring of [rings[0], rings[rings.length - 1]]) {
    b.face(c.hull, ring[0], ring[1], ring[2], ring[5]);
    b.face(c.trim, ring[5], ring[2], ring[3], ring[4]);
  }
}

function seatAndTail(b: Batch, c: Livery) {
  b.shape("round", INK, [0, 0.65, 0.07], [0.97, 0.35, 1.18]);
  b.shape("round", STEEL, [0, 0.96, 0.49], [0.8, 0.87, 0.18], [0.15, 0, 0]);
  b.box(INK, [0, 0.54, 1.28], [1.1, 0.25, 0.14]);
  b.box(c.accent, [0, 0.55, 1.365], [0.18, 0.18, 0.025], [0, 0, Math.PI / 4]);
  b.box(INK, [0, 0.55, 1.383], [0.088, 0.088, 0.02], [0, 0, Math.PI / 4]);
  for (const side of sides) {
    b.box(RED, [side * 0.34, 0.56, 1.36], [0.3, 0.087, 0.055]);
    b.shape("drum", CHROME, [side * 0.5, 0.45, 1.27], [0.237, 0.27, 0.237], faceForward);
    b.shape("drum", INK, [side * 0.5, 0.45, 1.416], [0.17, 0.035, 0.17], faceForward);
    b.rod(STEEL, [side * 0.22, 0.72, -0.4], [side * 0.23, 1.04, -0.29], 0.065);
  }
}

// Alloy engine stacks, tubular bumper, coilovers and twin tail vanes.
function offroad(b: Batch, c: Livery) {
  shell(b, c, [[-1.28, 0.41, 0.87, 0.41], [-0.87, 0.59, 1.02, 0.37], [-0.4, 0.62, 1.02, 0.35],
    [0.03, 0.79, 0.8, 0.36], [0.58, 0.58, 0.94, 0.41], [1.26, 0.52, 0.85, 0.39]]);
  b.box(c.trim, [0, 0.962, -0.846], [0.145, 0.085, 0.87], [-0.185, 0, 0]);
  b.box(INK, [0, 0.67, -1.305], [0.68, 0.26, 0.087]);
  b.box(c.accent, [0, 0.78, -1.362], [0.4, 0.052, 0.04]);
  b.rod(c.hull, [-0.56, 0.49, -1.396], [0.56, 0.49, -1.396], 0.116);
  b.rod(c.trim, [-0.55, 1.31, 0.53], [0.55, 1.31, 0.53], 0.11);
  b.rod(c.hull, [-0.48, 1.13, -0.46], [0.48, 1.13, -0.46], 0.09, true);
  for (const s of sides) {
    b.rod(c.accent, [s * 0.58, 0.77, 0.25], [s * 0.53, 1.31, 0.54], 0.106);
    b.rod(c.hull, [s * 0.53, 1.31, 0.54], [s * 0.57, 0.92, 1.12], 0.102);
    b.box(c.accent, [s * 0.315, 1.036, -0.735], [0.18, 0.05, 0.54]);
    for (let i = 0; i < 3; i++) {
      const z = -0.92 + i * 0.18;
      b.shape("drum", CHROME, [s * 0.315, 1.108, z], [0.143, 0.143, 0.143]);
      b.shape("drum", INK, [s * 0.315, 1.184, z], [0.09, 0.019, 0.09]);
    }
    b.rod(STEEL, [s * 0.35, 0.43, -1.38], [s * 0.62, 0.72, -1.17], 0.18);
    b.shape("drum", STEEL, [s * 0.5, 0.677, -1.255], [0.24, 0.24, 0.24], faceForward);
    b.shape("drum", "#c5eeff", [s * 0.5, 0.677, -1.385], [0.154, 0.045, 0.154], faceForward);
    b.box(c.accent, [s * 0.477, 0.85, -1.144], [0.21, 0.05, 0.04], [0, -s * 0.3, 0]);
    b.rod(c.hull, [s * 0.44, 1.13, -0.46], [s * 0.55, 0.82, -0.33], 0.09, true);
    b.box(c.accent, [s * 0.613, 0.977, -0.323], [0.19, 0.107, 0.15]);
    b.box(c.hull, [s * 0.734, 0.711, 0], [0.38, 0.23, 0.71], [0, 0, s * 0.06]);
    b.box(INK, [s * 0.934, 0.71, 0], [0.033, 0.135, 0.52]);
    b.box(c.accent, [s * 0.96, 0.73, 0], [0.032, 0.042, 0.29]);
    b.rod(c.trim, [s * 0.907, 0.31, -0.287], [s * 0.907, 0.31, 0.29], 0.102);
    for (const end of sides) {
      b.rod(STEEL, [s * 0.86, 0.35, end * 0.31], [s * 0.86, 0.65, end * 0.24], 0.091);
      b.rod(CHROME, [s * 0.715, 0.44, end * 0.8], [s * 0.63, 0.94, end * 0.495], 0.105);
      for (let i = 0; i < 4; i++) {
        b.shape("post", c.accent, [s * (0.646 + i * 0.012), 0.872 - i * 0.068, end * (0.539 + i * 0.041)],
          [0.166, 0.04, 0.166], [-end * 0.54, 0, 0]);
      }
    }
    b.box(c.hull, [s * 0.56, 1.084, 1.01], [0.22, 0.16, 0.752], [-0.54, 0, 0]);
    b.box(c.accent, [s * 0.56, 1.164, 0.97], [0.225, 0.037, 0.765], [-0.54, 0, 0]);
  }
  for (let i = 0; i < 4; i++) b.box(STEEL, [0, 0.944 - i * 0.019, 0.74 + i * 0.135], [0.67, 0.06, 0.061]);
}

function beachBuggy(b: Batch, c: Livery) {
  b.shape("round", WHITE, [0, 0.455, 0], [1.67, 0.407, 2.43]);
  b.shape("round", c.hull, [0, 0.711, -0.092], [1.57, 0.56, 2.34]);
  b.shape("round", c.accent, [0, 0.308, -1.271], [1.69, 0.182, 0.36]);
  b.shape("round", c.trim, [0, 0.836, 0.982], [1.52, 0.485, 0.59]);
  b.shape("round", "#ffb4d3", [0, 0.795, -1.307], [0.34, 0.11, 0.15]);
  b.shape("round", "#c9e2f9", [0, 1.015, -0.757], [0.351, 0.117, 0.649], [-0.15, 0, 0]);
  b.shape("drum", c.accent, [0, 1.063, -0.96], [0.12, 0.04, 0.12]);
  for (const s of sides) {
    // Oversized sunglasses across the nose, with two highlight streaks.
    b.shape("round", PINK, [s * 0.38, 0.75, -1.317], [0.73, 0.483, 0.143], [0, s * 0.093, s * 0.072]);
    b.shape("round", "#26365e", [s * 0.38, 0.745, -1.379], [0.587, 0.363, 0.104], [0, s * 0.093, s * 0.072]);
    for (const x of [-0.07, 0.008]) {
      b.box("#8095c6", [s * 0.38 + x, 0.735, -1.438], [0.033, 0.236, 0.025], [0, 0, -0.41]);
    }
    b.rod(INK, [s * 0.142, 1.023, -1.245], [s * 0.596, 1.089, -1.18], 0.085, true);
    b.shape("round", c.accent, [s * 0.824, 0.405, -1.151], [0.255, 0.282, 0.557], [-0.47, 0, 0]);
    b.shape("round", c.accent, [s * 0.86, 0.391, 0], [0.217, 0.217, 0.87]);
    b.shape("round", c.trim, [s * 0.713, 0.762, 0.032], [0.31, 0.48, 0.717]);
    b.shape("round", WHITE, [s * 0.864, 0.746, -0.01], [0.04, 0.11, 0.491], [-0.23, 0, 0]);
    b.shape("round", c.accent, [s * 0.826, 1.068, 0.825], [0.238, 0.25, 0.74], [-0.81, 0, s * -0.18]);
    b.shape("round", c.accent, [s * 0.736, 0.931, -0.735], [0.182, 0.184, 0.435], [-0.56, 0, 0]);
    b.shape("round", c.accent, [s * 0.28, 1.12, 0.913], [0.41, 0.46, 0.38]);
    b.shape("round", PINK, [s * 0.225, 1.411, 0.965], [0.47, 0.237, 0.179], [0, 0, s * 0.36]);
    b.shape("round", "#ff6297", [s * 0.171, 1.25, 1.084], [0.161, 0.319, 0.107], [0, 0, s * 0.55]);
    b.shape("drum", WHITE, [s * 0.619, 0.813, 1.218], [0.196, 0.16, 0.196], faceForward);
    b.shape("drum", PINK, [s * 0.619, 0.813, 1.309], [0.127, 0.025, 0.127], faceForward);
  }
  b.shape("rock", "#ff9fc1", [0, 1.357, 1.04], [0.26, 0.281, 0.268]);
}

// Split fairings: each cyan edge follows the same bent silhouette as the panel.
function volt(b: Batch, c: Livery) {
  shell(b, c, [[-1.375, 0.21, 0.694, 0.236], [-0.857, 0.486, 0.993, 0.28],
    [-0.334, 0.578, 1.037, 0.322], [0.214, 0.801, 0.792, 0.279],
    [0.747, 0.626, 1, 0.3], [1.273, 0.514, 0.783, 0.289]]);
  b.box(INK, [0, 0.787, -1.043], [0.171, 0.17, 0.738], [-0.49, 0, 0]);
  b.box(c.accent, [0, 0.969, -0.865], [0.182, 0.19, 0.182], [0, Math.PI / 4, 0]);
  b.box(STEEL, [0, 0.98, 0.933], [0.776, 0.222, 0.569], [0.17, 0, 0]);
  for (const s of sides) {
    const contour: XYZ[] = [
      [s * 0.201, 0.702, -1.444], [s * 0.483, 0.894, -1.152],
      [s * 0.629, 1.104, -0.765], [s * 0.69, 1.166, -0.36],
    ];
    for (let i = 1; i < contour.length; i++) {
      const a = contour[i - 1], d = contour[i];
      b.rod(CHROME, a, d, 0.123, true);
      b.rod(CYAN, [a[0] + s * 0.063, a[1] - 0.056, a[2]],
        [d[0] + s * 0.063, d[1] - 0.056, d[2]], 0.077, true);
    }
    b.rod(c.accent, [s * 0.13, 0.731, -1.326], [s * 0.294, 0.998, -0.868], 0.048);
    b.box(c.trim, [s * 0.48, 0.403, -1.254], [0.446, 0.273, 0.191], [0, s * 0.213, 0]);
    for (const dx of [-0.112, 0.112]) {
      b.box(c.accent, [s * (0.48 + dx), 0.393, -1.361], [0.114, 0.184, 0.071]);
      b.shape("peak", CHROME, [s * (0.48 + dx), 0.274, -1.349], [0.118, 0.237, 0.118], [-2.05, 0, 0]);
    }
    b.shape("rock", c.accent, [s * 0.735, 0.758, 0.032], [0.46, 0.576, 0.744]);
    b.rod(CYAN, [s * 0.963, 0.626, -0.273], [s * 0.963, 0.844, 0.176], 0.083, true);
    b.rod(STEEL, [s * 0.872, 0.352, -0.342], [s * 0.872, 0.352, 0.41], 0.135);
    for (const end of sides) {
      b.rod(CHROME, [s * 0.657, 0.8, end * 0.27], [s * 0.683, 0.747, end * 0.686], 0.12);
      for (let i = 0; i < 3; i++) {
        b.shape("post", INK, [s * 0.667, 0.776, end * (0.359 + i * 0.082)], [0.152, 0.047, 0.152], faceForward);
      }
    }
    b.shape("drum", c.trim, [s * 0.65, 1.071, 0.921], [0.487, 0.698, 0.487], faceForward);
    b.shape("drum", c.accent, [s * 0.65, 1.071, 1.217], [0.501, 0.091, 0.501], faceForward);
    b.shape("drum", STEEL, [s * 0.65, 1.071, 1.278], [0.414, 0.113, 0.414], faceForward);
    b.shape("drum", CYAN, [s * 0.65, 1.071, 1.352], [0.282, 0.059, 0.282], faceForward);
    b.shape("drum", INK, [s * 0.65, 1.071, 1.395], [0.157, 0.045, 0.157], faceForward);
    b.shape("peak", CHROME, [s * 0.65, 1.365, 0.968], [0.191, 0.321, 0.191], [0.499, 0, 0]);
    b.rod(c.accent, [s * 0.335, 0.782, 1.271], [s * 0.184, 0.727, 1.271], 0.068, true);
  }
}

function pavilion(b: Batch, x: number, y: number, z: number, w: number, c: Livery, tiers: number) {
  for (let i = 0; i < tiers; i++) {
    b.box("#ad4850", [x, y + w * 0.16, z], [w * 0.72, w * 0.4, w * 0.697]);
    for (const side of sides) {
      b.box("#fff4be", [x, y + w * 0.17, z + side * w * 0.35], [w * 0.513, w * 0.202, 0.022]);
      b.box("#ffe1a6", [x + side * w * 0.37, y + w * 0.17, z], [0.022, w * 0.206, w * 0.503]);
    }
    b.box(c.accent, [x, y + w * 0.36, z], [w, w * 0.085, w]);
    b.shape("roof", c.trim, [x, y + w * 0.54, z], [w * 1.467, w * 0.36, w * 1.467]);
    for (const side of sides) {
      for (const end of sides) {
        b.rod(c.accent, [x + side * w * 0.181, y + w * 0.717, z + end * w * 0.181],
          [x + side * w * 0.515, y + w * 0.384, z + end * w * 0.515], 0.026);
      }
    }
    y += w * 0.684;
    w *= 0.748;
  }
  b.shape("peak", c.accent, [x, y + w * 0.196, z], [w * 0.295, w * 0.682, w * 0.295]);
}

// Ivory hull, gilt prow, bronze side gears and a miniature tiered palace.
function barge(b: Batch, c: Livery) {
  shell(b, c, [[-1.363, 0.106, 1.084, 0.39], [-1.07, 0.456, 0.827, 0.242],
    [-0.43, 0.73, 0.866, 0.251], [0.32, 0.788, 0.859, 0.239],
    [0.951, 0.628, 0.936, 0.266], [1.246, 0.506, 1.083, 0.436]]);
  b.rod(c.accent, [0, 0.372, -1.193], [0, 1.285, -1.399], 0.176, true);
  b.shape("peak", c.accent, [0, 1.326, -1.41], [0.216, 0.259, 0.216], [-0.45, Math.PI / 4, 0]);
  b.shape("bud", "#56eede", [0, 1.153, -1.449], [0.128, 0.132, 0.086]);
  b.box(c.accent, [0, 0.954, -0.589], [0.777, 0.062, 0.441]);
  pavilion(b, 0, 0.814, -0.885, 0.539, c, 1);
  pavilion(b, 0, 0.89, 0.898, 0.671, c, 2);
  for (const s of sides) {
    const gunwale: XYZ[] = [[s * 0.066, 1.057, -1.376], [s * 0.39, 0.831, -1.084],
      [s * 0.595, 0.878, -0.423], [s * 0.691, 0.895, 0.326],
      [s * 0.574, 0.979, 0.924], [s * 0.5, 1.09, 1.27]];
    for (let i = 1; i < gunwale.length; i++) b.rod(c.accent, gunwale[i - 1], gunwale[i], 0.091, true);
    b.rod(c.accent, [s * 0.068, 0.395, -1.391], [s * 0.534, 0.371, -0.807], 0.136, true);
    b.rod(c.accent, [s * 0.745, 0.493, -0.471], [s * 0.752, 0.528, 0.48], 0.105, true);
    b.rod(GOLD, [s * 0.548, 0.836, -0.728], [s * 0.548, 1.087, -0.728], 0.04);
    b.shape("drum", WHITE, [s * 0.379, 1.061, -0.728], [0.139, 0.348, 0.139], faceSide);
    pavilion(b, s * 0.621, 0.889, 0.531, 0.405, c, 1);
    for (let i = 0; i < 4; i++) {
      const z = -0.328 + i * 0.201;
      b.rod(c.accent, [s * 0.625, 0.67, z], [s * 1.098, 0.228, z + 0.106], 0.042);
      b.rod(WHITE, [s * 0.703, 0.632, z], [s * 0.91, 0.433, z + 0.062], 0.108, true);
    }
    b.rod(c.accent, [s * 0.27, 1.222, 1.123], [s * 0.803, 1.189, 1.254], 0.068);
    b.shape("rock", "#40c5cb", [s * 0.493, 1.19, 1.251], [0.133, 0.147, 0.095]);
  }
}

function classicBody(c: Livery, omen: boolean) {
  const b = new Batch();
  const body = omen ? "#af75ff" : c.hull;
  const trim = omen ? "#59278c" : c.trim;
  b.shape("round", STEEL, [0, 0.28, 0], [1.88, 0.37, 2.66]);
  b.shape("round", body, [0, 0.5, -0.02], [1.62, 0.48, 2.38]);
  b.shape("round", trim, [0, 0.62, 0.07], [1.22, 0.34, 1.46]);
  b.shape("round", INK, [0, 0.68, 0.17], [1.07, 0.25, 1.32]);
  b.shape("round", INK, [0, 0.95, 0.54], [0.84, 0.92, 0.18], [0.16, 0, 0]);
  b.shape("round", body, [0, 0.78, -0.87], [1.26, 0.44, 0.85], [-0.22, 0, 0]);
  b.shape("round", body, [0, 0.79, 0.94], [1.5, 0.45, 0.54]);
  b.box(INK, [0, 0.75, 1.2], [1.33, 0.26, 0.08]);
  b.box(WHITE, [0, 0.74, 1.25], [0.4, 0.18, 0.02]);
  // Race numbers stamped into the rear plate: 01 for Omen, 07 for the visitor.
  for (const side of [-1, 1]) {
    b.box(INK, [-0.08 + side * 0.047, 0.74, 1.263], [0.022, 0.12, 0.009]);
    b.box(INK, [-0.08, 0.74 + side * 0.053, 1.263], [0.09, 0.017, 0.009]);
  }
  b.box(INK, [0.078, 0.74, 1.263], [0.026, 0.126, 0.009], [0, 0, omen ? 0 : -0.42]);
  b.box(INK, [0.065, 0.795, 1.263], [omen ? 0.048 : 0.11, 0.021, 0.009]);
  for (const side of [-1, 1]) {
    b.box(WHITE, [side * 0.18, 1.003, -0.86], [0.105, 0.024, 0.74], [-0.22, 0, 0]);
    b.shape("round", INK, [side * 0.45, 0.75, 1.247], [0.41, 0.18, 0.12]);
    b.box("#ff5b44", [side * 0.45, 0.75, 1.32], [0.32, 0.11, 0.05]);
    b.shape("drum", STEEL, [side * 0.5, 0.45, 1.23], [0.23, 0.36, 0.23], [Math.PI / 2, 0, 0]);
    b.shape("drum", INK, [side * 0.5, 0.45, 1.418], [0.15, 0.03, 0.15], [Math.PI / 2, 0, 0]);
    b.rod(INK, [side * 0.52, 0.85, 0.93], [side * 0.52, 1.14, 1.17], 0.076, true);
    b.box(trim, [side * 0.83, 1.16, 1.16], [0.10, 0.25, 0.42], [0.09, 0, 0]);
    b.shape("round", WHITE, [side * 0.54, 0.54, -1.18], [0.39, 0.2, 0.22]);
    b.shape("round", trim, [side * 0.77, 0.52, -0.02], [0.34, 0.52, 1.28]);
    b.box(WHITE, [side * 0.95, 0.5, -0.04], [0.05, 0.07, 0.83]);
    b.rod(INK, [side * 0.2, 0.7, -0.43], [side * 0.23, 1.02, -0.32], 0.055);
    b.rod(WHITE, [side * 0.23, 1.02, -0.32], [side * 0.23, 1.07, -0.25], 0.088);
  }
  b.box(STEEL, [0, 1.13, 1.16], [1.72, 0.11, 0.36], [0.12, 0, 0]);
  b.box(body, [0, 1.19, 1.16], [1.62, 0.038, 0.36], [0.12, 0, 0]);
  b.box(body, [0, 0.26, 1.33], [1.44, 0.065, 0.06]);
  b.box(body, [0, 0.31, -1.31], [1.47, 0.084, 0.09]);
  return b.geometry();
}

const coaches = { bara: offroad, pop: beachBuggy, volt, bahtera: barge };

export function buildBody(model: Model, paint: Paint, omen = false) {
  if (model === "classic") return classicBody(livery(model, paint), omen);
  const b = new Batch(), c = livery(model, paint);
  b.shape("round", INK, [0, 0.374, 0], [1.159, 0.274, 2.37]);
  b.rod(STEEL, [-0.862, 0.422, -models[model].axle], [0.862, 0.422, -models[model].axle], 0.153);
  b.rod(STEEL, [-0.862, 0.422, models[model].axle], [0.862, 0.422, models[model].axle], 0.153);
  coaches[model](b, c);
  seatAndTail(b, c);
  return b.geometry();
}

export function buildWheels(model: Model, paint: Paint, rim: Build["rim"], omen = false) {
  const b = new Batch(), c = livery(model, paint), r = models[model].radius;
  const tires = model !== "bahtera", rough = model === "bara" || model === "volt";
  const treadColor = model === "bara" ? c.accent : "#65dbff";
  const outer = tires ? 1.036 : 0.967;
  const hub = model === "bahtera" ? "#a26941" : INK;
  const accent = omen ? "#af75ff" : model === "classic" ? c.hull : c.accent;
  for (const s of sides) {
    const sideDisc = (x: number, color: string, size: number, depth: number) =>
      b.shape("drum", color, [s * x, 0, 0], [r * size, depth, r * size], faceSide);
    sideDisc(0.82, hub, 1.953, (outer - 0.82) * 2);
    const teeth = rough || !tires ? 12 : 10;
    for (let i = 0; i < teeth; i++) {
      const a = i * 2 * Math.PI / teeth, y = Math.cos(a), z = Math.sin(a);
      b.box(tires ? "#282839" : c.accent, [s * 0.82, (r - 0.02) * y, (r - 0.02) * z],
        [tires ? 0.396 : 0.268, rough ? 0.059 : 0.035, rough ? 0.171 : 0.129], [a, 0, 0]);
      if (rough) {
        for (const dx of sides) b.box(treadColor, [s * 0.82 + dx * 0.086, (r + 0.01) * y, (r + 0.01) * z],
          [0.192, 0.009, 0.018], [a, dx * 0.26, 0]);
      }
    }
    sideDisc(outer, accent, 1.595, 0.037);
    sideDisc(outer + 0.014, model === "pop" ? WHITE : hub, 1.397, 0.037);
    if (rim === "disc" || (model === "pop" && rim === "factory")) {
      sideDisc(outer + 0.031, CHROME, 1.178, 0.028);
      sideDisc(outer + 0.049, c.hull, 0.836, 0.026);
    } else {
      const spokes = rim === "star" ? 5 : model === "bahtera" ? 8 : model === "volt" ? 6 : 5;
      for (let i = 0; i < spokes; i++) {
        const a = i * 2 * Math.PI / spokes;
        const color = rim === "star" || !tires ? c.accent : model === "volt" ? STEEL : "#8994a2";
        b.box(color, [s * (outer + 0.037), Math.cos(a) * r * 0.423, Math.sin(a) * r * 0.423],
          [0.037, r * 0.574, rim === "star" ? 0.109 : 0.072], [a + (rim === "star" ? 0 : 0.19), 0, 0]);
      }
    }
    sideDisc(outer + 0.051, model === "pop" ? PINK : accent, 0.404, 0.051);
    sideDisc(outer + 0.078, WHITE, 0.171, 0.022);
  }
  return b.geometry();
}
