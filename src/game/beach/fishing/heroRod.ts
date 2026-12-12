import { DoubleSide, ShaderMaterial } from "three";
import { crest, finishes, TackleMesh, type Point, type Profile, type RodId } from "./displayRod";
import { reelHeight, rodLength } from "./anglingRig";

// Source geometry runs along +Z from the palm. Each row locates the foot,
// vertical drop, and inside diameter of one guide. The free line starts at
// the centre of the last eye, not at the top of the shaft.
const eyes = [
  [0.36, 0.093, 0.043], [0.74, 0.072, 0.032], [1.04, 0.058, 0.026],
  [1.285, 0.047, 0.022], [1.482, 0.04, 0.019], [rodLength, 0.033, 0.016],
] as const;
export const tipDrop = eyes[eyes.length - 1][1];
const thread = "#dff8f8", graphite = "#202536", brass = "#efb962";

// A strip of wire in the local YZ plane. Used both for the reel's line and
// the twin braces of each eye. Keep the centre at the actual thread path.
function wire(m: TackleMesh, a: Point, b: Point, r: number, tint: string) {
  const dz = b[2] - a[2], dy = b[1] - a[1];
  const scale = r / Math.max(1e-5, Math.hypot(dy, dz));
  const section = ([x, y, z]: Point) => {
    const v = m.point(x + r, y, z, tint, 0.8);
    m.point(x, y + dz * scale, z - dy * scale, tint, 1.24);
    m.point(x - r, y, z, tint);
    m.point(x, y - dz * scale, z + dy * scale, tint, 0.65);
    return v;
  };
  m.bridge(section(a), section(b), 4);
}

export function buildRod(id: RodId, low: boolean) {
  const f = finishes[id], m = new TackleMesh();
  const cork = id === "bambu" ? "#d09a5c" : f.grip;
  const blank = (z: number) => 0.032 - 0.021 * z / rodLength;
  const sides = low ? 8 : 14;
  // Rubber butt, bevelled brass cap, raised cork grip, reel seat and foregrip.
  const grip: Profile = [
    [-0.24, 0.001, graphite], [-0.238, 0.032, graphite], [-0.23, 0.043, graphite],
    [-0.215, 0.045, f.metal], [-0.202, 0.044, f.metal], [-0.199, 0.04, f.grip],
    [-0.19, 0.04, cork], [-0.135, 0.036, cork], [-0.103, 0.036, cork],
    [-0.1, 0.038, f.metal], [-0.086, 0.037, f.metal], [-0.082, 0.035, f.wrap],
    [-0.056, 0.033, graphite], [0.039, 0.033, graphite], [0.048, 0.041, f.metal],
    [0.055, 0.042, f.wrap], [0.064, 0.04, f.wrap], [0.067, 0.039, cork],
    [0.118, 0.037, cork], [0.134, 0.037, f.grip], [0.139, 0.04, f.metal],
    [0.151, 0.04, f.metal], [0.158, 0.034, graphite], [0.169, 0.033, f.blank],
  ];
  if (!low) {
    for (const z of [-0.178, -0.147, -0.12, 0.083, 0.108]) {
      const r = z < -0.15 ? 0.04 : z < 0 ? 0.037 : 0.039;
      m.turn([[z, r, f.grip], [z + 0.003, r + 0.001, f.grip]], 12);
    }
  }
  // Two-tone winding, tapered blank and guide foot share one continuous skin.
  // Additional stations between eyelets give a smooth bend even on Ringan.
  let start = 0.17;
  let previous: Point = [0, reelHeight - 0.043, 0.024];
  for (const [z, drop, radius] of eyes) {
    const r = blank(z), p = z - 0.05;
    const mid = (start + p) / 2;
    grip.push([mid, blank(mid), f.blank], [p, r + 0.001, f.blank],
      [p + 0.004, r + 0.0045, f.metal], [p + 0.011, r + 0.0045, f.metal],
      [p + 0.014, r + 0.004, f.wrap], [z - 0.016, r + 0.003, f.wrap],
      [z - 0.013, r + 0.004, f.edge], [z - 0.006, r + 0.003, f.metal], [z, r, f.blank]);
    start = z;
    const offset: Point = [0, -drop, z], rim = 0.008;
    const metal: Profile = [
      [-rim, radius, graphite], [-0.004, radius + rim, f.metal],
      [0.004, radius + rim, f.metal], [rim, radius, graphite], [-rim, radius, graphite],
    ];
    m.turn(metal, low ? 8 : 14, "z", offset);
    wire(m, [0, -r, z - 0.033], [0, -drop + radius, z], 0.007, f.metal);
    if (!low && z < rodLength) wire(m, [0, -r, z + 0.028], [0, -drop + radius, z], 0.005, f.metal);
    wire(m, previous, offset, low ? 0.0048 : 0.0036, thread);
    previous = offset;
  }
  m.turn(grip, sides);
  crest(m, id);

  // A fly reel with a tied spool, two polished flanges and a machined
  // sideplate. The hub centre is also the IK crank pivot.
  const axis: Point = [0, reelHeight, 0];
  m.turn([
    [-0.063, 0.001, f.metal], [-0.062, 0.022, f.metal], [-0.056, 0.027, graphite],
    [-0.053, 0.052, f.wrap], [-0.051, 0.064, f.blank], [-0.045, 0.073, f.metal],
    [-0.034, 0.076, f.metal], [-0.03, 0.071, graphite], [-0.029, 0.052, graphite],
    [-0.026, 0.049, f.edge], [0.039, 0.049, thread], [0.042, 0.05, graphite],
    [0.046, 0.072, graphite], [0.05, 0.076, f.metal], [0.063, 0.076, f.metal],
    [0.069, 0.064, f.blank], [0.072, 0.054, f.wrap], [0.077, 0.029, graphite],
    [0.083, 0.024, f.metal], [0.106, 0.018, f.metal],
  ], low ? 10 : 18, "x", axis);
  if (!low) {
    for (let n = 0; n < 6; n++) {
      const x = -0.025 + n * 0.011;
      m.turn([[x, 0.0495, f.edge], [x + 0.003, 0.05, f.blank]], 12, "x", axis);
    }
  }
  for (let i = 0; i < 7; i++) {
    const t = i * Math.PI * 2 / 7;
    m.turn([[-0.059, 0.001, graphite], [-0.058, 0.01, graphite], [-0.056, 0.012, f.metal]],
      low ? 5 : 8, "x", [0, reelHeight + 0.043 * Math.sin(t), 0.043 * Math.cos(t)]);
  }
  return m.finish();
}

export function buildCrank(low: boolean) {
  const m = new TackleMesh();
  m.turn([[0.101, 0.018, graphite], [0.116, 0.019, brass], [0.121, 0.002, brass]], 8, "x");
  wire(m, [0.111, -0.028, 0], [0.111, 0.05, 0], 0.012, brass);
  // The visible cap on the opposite cheek spins with the same axis.
  m.turn([[-0.073, 0.002, brass], [-0.071, 0.019, brass], [-0.059, 0.021, graphite]], 8, "x");
  wire(m, [-0.067, 0, 0], [-0.067, -0.055, 0.012], 0.007, brass);
  m.turn([
    [0.104, 0.014, brass], [0.118, 0.019, brass], [0.122, 0.022, "#6b4636"],
    [0.146, 0.025, "#ad724a"], [0.16, 0.022, graphite], [0.164, 0.001, brass],
  ], low ? 6 : 10, "x", [0, 0.047, 0]);
  return m.finish();
}

export function buildFloat(low: boolean) {
  const m = new TackleMesh();
  // Hollow pear float, lacquered waterline, high-contrast signal mast.
  m.turn([
    [-0.103, 0.002, graphite], [-0.095, 0.02, brass], [-0.082, 0.04, "#fffbdc"],
    [-0.052, 0.071, "#ffefb8"], [-0.022, 0.084, "#fffbe9"], [-0.003, 0.085, graphite],
    [0.003, 0.085, graphite], [0.008, 0.085, "#e62d19"], [0.046, 0.077, "#ff4e21"],
    [0.078, 0.058, "#ff6528"], [0.093, 0.034, "#fff8c9"], [0.099, 0.02, brass],
    [0.108, 0.012, graphite], [0.144, 0.012, graphite], [0.15, 0.016, "#fff4a9"],
    [0.175, 0.016, "#ffbb47"], [0.18, 0.003, "#fff7c9"],
  ], low ? 8 : 14);
  return m.finish().rotateX(-Math.PI / 2);
}

// One tiny vertex shader for the whole pole, including silk, brass and
// threaded line. No tube tessellation, matrix allocation or buffer upload
// per guide per frame. It also animates the caught fish's tail (wag).
export function enamel() {
  return new ShaderMaterial({
    vertexColors: true,
    side: DoubleSide,
    uniforms: { bend: { value: 0 }, wag: { value: 0 } },
    vertexShader: /* glsl */ `
      uniform float bend, wag;
      varying vec3 tint;
      void main() {
        vec3 p = position;
        float along = clamp((p.z-.18)/${(rodLength - 0.18).toFixed(3)},0.,1.);
        p.y -= bend*along*along;
        p.z += wag*smoothstep(.32,.81,p.x);
        vec3 n = normal;
        n.z += n.y*along*bend*${(2 / (rodLength - 0.18)).toFixed(4)};
        vec3 N = normalize(normalMatrix*n);
        vec4 view = modelViewMatrix*vec4(p,1.);
        vec3 V = normalize(-view.xyz);
        vec3 H = normalize(V+normalize(vec3(-.4,.74,.54)));
        float rim = pow(1.-clamp(abs(dot(N,V)),0.,1.),3.);
        float sheen = pow(max(0.,dot(N,H)),26.);
        tint = color*(.91+.13*N.y) + (sheen*.33+rim*.052)*vec3(1.,.88,.67);
        gl_Position = projectionMatrix*view;
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec3 tint;
      void main(){
        gl_FragColor = vec4(tint,1.);
        #include <colorspace_fragment>
      }
    `,
  });
}
