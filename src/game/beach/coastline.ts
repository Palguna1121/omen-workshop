// One coastline description for the sand cut, foam and wet band. Distances
// are positive toward land; the still-water contact includes the sand slope.
export const seaLevel = -0.29;
export const sandSlope = .53;
export const contactDepth = -seaLevel / sandSlope;
export const swashCycle = 6.3;

export function sandEdge(x: number, z: number) {
  return Math.min(z + 2.49 - .15 * Math.cos(x * 1.6),
    13.34 - z + .31 * Math.cos(x), 15.26 - Math.abs(x) + .37 * Math.sin(z));
}

export function swashReach(wind: number, cover: number) {
  return .22 + .49 * wind + .14 * cover;
}

export const coastGLSL = /* glsl */ `
  float coastEdge(vec2 p) {
    return min(p.y + 2.49 - .15*cos(p.x*1.6),
      min(13.34 - p.y + .31*cos(p.x), 15.26 - abs(p.x) + .37*sin(p.y)));
  }
  float contact(vec2 p) { return coastEdge(p) + ${contactDepth}; }
  float reachOf(float wind, float cover) { return .22 + .49*wind + .14*cover; }
  float coastPhase(vec2 p, float t) {
    return fract(t/${swashCycle} + .058*sin(p.x*.47) + .014*p.x);
  }
  float washFront(float phase, float reach) {
    // Short surge, slower backwash, then a breath before the next wave.
    return reach * (-.72 + 1.54 * smoothstep(.19,.63,phase)
       - 1.54*smoothstep(.66,.99,phase));
  }
`;
