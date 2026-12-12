import { BufferGeometry, Float32BufferAttribute } from "three";

export function gullGeometry(count: number) {
  const positions: number[] = [], seeds: number[] = [];
  type V = [number, number, number];
  for (let i = 0; i < count; i++) {
    const tri = (...points: V[]) => {
      for (const p of points) {
        positions.push(...p);
        seeds.push(i);
      }
    };
    tri([-.086,.0,.21],[.088,.0,.21],[0,.025,.45]);
    tri([-.082,.0,.23],[0,-.03,-.31],[.084,.0,.23]);
    tri([0,0,-.17],[-.14,.015,-.4],[.11,.015,-.42]);
    for (const s of [-1, 1]) {
      const shoulder: V = [s*.07,0,.15], elbow: V = [s*.39,.085,.19];
      const tip: V = [s*.84,-.025,-.065], wrist: V = [s*.57,.042,-.035];
      const inner: V = [s*.11,-.017,-.16], hinge: V = [s*.41,.049,-.097];
      tri(shoulder, elbow, hinge); tri(shoulder, hinge, inner);
      tri(elbow, tip, wrist); tri(elbow, wrist, hinge);
    }
  }
  return new BufferGeometry()
    .setAttribute("position", new Float32BufferAttribute(positions, 3))
    .setAttribute("bird", new Float32BufferAttribute(seeds, 1));
}

export const gullVertex = /* glsl */ `
  uniform float time;
  uniform float windStrength;
  attribute float bird;
  varying float feather;
  varying float haze;
  void main() {
    float index = bird;
    // Following the tangent prevents sideways flight. Broad circles keep
    // the flock in and around the bay without wrapping at a visible edge.
    float track = time*(.184 + index*.006) + index*.26 - .72;
    vec2 forward = normalize(vec2(cos(track)*12.6,-sin(track)*5.1));
    float gust = windStrength*sin(time*1.49 + index*.81);
    vec3 center = vec3(-.66 + 12.6*sin(track),
      3.48 + .47*index + .51*sin(track*2.+index*.37) + gust*.23,
      -24.5 + 5.1*cos(track) - index*.38);
    // Bank up before crossing the rowing camera. Move the bird as a whole
    // instead of clipping an individual wing against the near plane.
    float avoid=1.-smoothstep(4.,11.,distance(center.xz,cameraPosition.xz));
    center.y+=avoid*max(0.,cameraPosition.y+4.55-center.y);
    vec3 p = position*(.80+.07*mod(index,3.));
    float wing = abs(p.x);
    float power = smoothstep(-.31,.48,sin(time*1.37-index*1.11));
    float stroke = sin(time*10.6-index*1.91-wing*.83)*power;
    float roll = -.17 + gust*.13;
    p.y += wing*(.15+.77*stroke) + roll*p.x;
    p.x *= 1.-.17*stroke*stroke;
    p.z -= wing*wing*(.19+.16*stroke);
    feather = wing;
    vec3 world = center + vec3(p.x*forward.y + p.z*forward.x,p.y,-p.x*forward.x + p.z*forward.y);
    haze = smoothstep(21.,62.,distance(world,cameraPosition));
    gl_Position = projectionMatrix * viewMatrix * vec4(world,1.);
  }
`;

export const gullFragment = /* glsl */ `
  uniform float overcast;
  varying float feather;
  varying float haze;
  void main() {
    vec3 cream = gl_FrontFacing ? vec3(.52,.49,.42) : vec3(.30,.285,.275);
    vec3 plumage = mix(cream,vec3(.079,.073,.086),smoothstep(.38,.68,feather));
    vec3 mist = mix(vec3(.42,.23,.23),vec3(.24,.31,.43),overcast);
    gl_FragColor = vec4(mix(plumage*(1.-.32*overcast),mist,.45*haze),1.);
    #include <colorspace_fragment>
  }
`;
