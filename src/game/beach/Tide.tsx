import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { AdditiveBlending, BackSide, BufferGeometry, DoubleSide, Float32BufferAttribute, type ShaderMaterial } from "three";
import { fire } from "./navigation";

// Single-pass sky and water: no reflection camera, shadow maps, post or HDRIs.
const skyVertex = /* glsl */ `
  varying vec3 dir;
  void main(){
    dir = position;
    gl_Position = (projectionMatrix * modelViewMatrix * vec4(position, 1.)).xyww;
  }
`;

const hash = /* glsl */ `
  float hash(vec2 p) {
    vec3 p3 = fract(p.xyx * .1031);
    p3 += dot(p3, p3.yzx + 33.33);
    return fract((p3.x + p3.y) * p3.z);
  }
`;

const skyFragment = /* glsl */ `
  varying vec3 dir;
  ${hash}
  void main(){
    vec3 d = normalize(dir);
    float h = max(d.y, 0.);
    float r = distance(d.xy, vec2(.101, .083)) + step(0., d.z);
    vec3 sky = mix(vec3(.985,.391,.177), vec3(.676,.134,.295), smoothstep(.006, .158, h));
    sky = mix(sky, vec3(.136,.047,.285), smoothstep(.10, .28, h));
    sky = mix(sky, vec3(.028,.017,.132), smoothstep(.22, .43, h));
    sky += vec3(.63,.31,.08) * exp(-7.7 * r);
    sky = mix(sky, vec3(1.,.93,.55), 1. - smoothstep(.056,.0575,r));
    float w = h + .008 * sin(d.x * 17.) + .01 * sin(d.x * 5.);
    float haze = smoothstep(.010,.017,abs(w - .048));
    float cloud = max(1. - haze, 1. - smoothstep(.002, .005,abs(w - .075)));
    cloud *= smoothstep(.2, .82, sin(d.x * 10. + .36));
    sky = mix(sky, vec3(1.,.529,.25), cloud * .61);
    vec2 stars = vec2(d.x * 71., d.y * 65.);
    float glitter = step(.874, hash(floor(stars))) * (1. - smoothstep(.028,.085,length(fract(stars)-.5)));
    sky += glitter * smoothstep(.14,.34,h) * vec3(.71,.73,1.);
    gl_FragColor = vec4(sky, 1.);
    #include <colorspace_fragment>
  }
`;

const waterVertex = /* glsl */ `
  varying vec3 world;
  void main(){
    world = (modelMatrix * vec4(position, 1.)).xyz;
    gl_Position = projectionMatrix * viewMatrix * vec4(world, 1.);
  }
`;

const waterFragment = /* glsl */ `
  uniform float time;
  varying vec3 world;
  ${hash}
  void main(){
    vec3 ray = normalize(world - cameraPosition);
    float x = world.x, z = world.z;
    float h = max(0., -ray.y);
    float roll = sin(x*.84 + time*.59) * .13 + sin(x*2.3 + z*.6 + time*.3) * .063;
    float shore = min(z, min(10.65-z, 12.58-abs(x)));
    float nearShore = smoothstep(-10., -3.15, shore);
    vec3 col = mix(vec3(.44,.21,.34), vec3(.075,.139,.313), smoothstep(.032,.174,h));
    col = mix(col, vec3(.035,.233,.327), smoothstep(.16,.39,h));
    col = mix(col, vec3(.072,.477,.437), nearShore);
    // Long broken glints run from the sun to the player, not along a fixed
    // patch on the water when the camera tracks the pier.
    vec2 cells = vec2(x * 1.4 + time*.36, (z + roll - time*.42) * 7.7);
    float n = hash(floor(cells));
    float jitter = .27 * (n - .5);
    float sun = abs(ray.x - .101 + jitter * .62) + step(0.,ray.z);
    float bloom = 1. - smoothstep(.018,.19,sun);
    col = mix(col, vec3(.946,.306,.241), bloom * .77);
    float streak = (1. - smoothstep(.021,.073,sun)) * smoothstep(.36,.91,n);
    col = mix(col, vec3(1.,.856,.442), streak);
    float seam = fract((z + roll - time*.46) * 1.27);
    float ripple = (1. - smoothstep(.01,.079,seam)) * smoothstep(.17,.86, n);
    col += ripple * vec3(.124,.257,.258);
    float shoal = shore + roll * 1.18 + sin(x*.55 + time*.75)*.1;
    float foam = smoothstep(-3.76,-3.01,shoal) + smoothstep(.82,1.,sin(shoal * 8. - time*2.)) * nearShore * .42;
    col = mix(col, vec3(.55,.935,.813), min(foam, .92));
    gl_FragColor = vec4(col,1.);
    #include <colorspace_fragment>
  }
`;

function flameGeometry() {
  const p: number[] = [], rgb: number[] = [];
  const colors = [[1, 0.123, 0.018], [1, 0.36, 0.032], [1, 0.86, 0.19], [1, 0.97, 0.42]];
  for (let i = 0; i < 11; i++) {
    const a = 2.4 * i;
    const r = i === 0 ? 0 : 0.3 + (i % 2) * 0.14;
    const x = r * Math.cos(a), z = r * Math.sin(a);
    const height = i === 0 ? 1.59 : 0.68 + (i % 4) * 0.16;
    const add = (j: number, ring: number) => {
      const t = j * Math.PI / 3;
      const width = (i === 0 ? 0.37 : 0.234) * [0.75, 1.12, 0.54, 0][ring];
      const up = [0, 0.22, 0.61, 1][ring];
      p.push(x * (1 - up * 0.27) + Math.cos(t) * width + Math.sin(up * 5 + i) * up * 0.11,
        height * up, z * (1 - up * 0.2) + Math.sin(t) * width);
      rgb.push(...colors[[1, 3, 2, 0][ring]]);
    };
    for (let j = 0; j < 6; j++) {
      for (let k = 0; k < 3; k++) {
        add(j, k); add(j + 1, k); add(j, k + 1);
        if (k < 2) { add(j, k + 1); add(j + 1, k); add(j + 1, k + 1); }
      }
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(p, 3));
  geometry.setAttribute("color", new Float32BufferAttribute(rgb, 3));
  return geometry;
}

const flameVertex = /* glsl */ `
  uniform float time;
  varying vec3 tint;
  void main(){
    tint = color;
    vec3 p = position;
    float t = time * 6. + position.z * 7.1;
    p.x += position.y * (.131 * sin(t) + .056 * cos(t * 2.14));
    p.y *= .94 + .124 * sin(t * .83 + position.x * 6.17);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(p,1.);
  }
`;

const flameFragment = /* glsl */ `
  varying vec3 tint;
  void main(){
    gl_FragColor = vec4(tint, 1.);
    #include <colorspace_fragment>
  }
`;

const sparksVertex = /* glsl */ `
  uniform float time;
  varying float brightness;
  void main(){
    float u = fract(position.y + time * .47);
    vec3 p = vec3(position.x * (.23 + .25*u) + sin(u*7. + position.x)*.12, u * 2.1, position.z * .35);
    vec4 view = modelViewMatrix * vec4(p, 1.);
    gl_Position = projectionMatrix * view;
    gl_PointSize = clamp(34. / -view.z, 1., 5.);
    brightness = 1. - smoothstep(.42,.99,u);
  }
`;

const sparksFragment = /* glsl */ `
  varying float brightness;
  void main(){
    gl_FragColor = vec4(1.,.69,.25, brightness);
  }
`;

function embers() {
  const xyz = [];
  for (let i = 0; i < 24; i++) xyz.push(Math.sin(i * 17), i / 24, Math.cos(i * 18.74));
  return new BufferGeometry().setAttribute("position", new Float32BufferAttribute(xyz, 3));
}

export function Tide({ reduced, particles }: { reduced: boolean; particles: boolean }) {
  const uniforms = useMemo(() => ({ time: { value: 0 } }), []);
  const water = useRef<ShaderMaterial>(null);
  const firelight = useRef<ShaderMaterial>(null);
  const particlesMat = useRef<ShaderMaterial>(null);
  const flames = useMemo(() => flameGeometry(), []);
  const sparks = useMemo(() => embers(), []);
  useEffect(() => () => { flames.dispose(); sparks.dispose(); }, [flames, sparks]);
  useFrame((_, dt) => {
    if (reduced) return;
    const time = (water.current?.uniforms.time.value ?? 0) + Math.min(dt, 0.1);
    if (water.current) water.current.uniforms.time.value = time;
    if (firelight.current) firelight.current.uniforms.time.value = time;
    if (particlesMat.current) particlesMat.current.uniforms.time.value = time;
  });
  return <>
    <mesh renderOrder={20} frustumCulled={false}>
      <sphereGeometry args={[135, 28, 14]} />
      <shaderMaterial side={BackSide} depthWrite={false} vertexShader={skyVertex} fragmentShader={skyFragment} />
    </mesh>
    <mesh position={[0, -0.29, 0]} rotation={[-Math.PI / 2, 0, 0]} renderOrder={8}>
      <planeGeometry args={[300, 300]} />
      <shaderMaterial ref={water} uniforms={uniforms} vertexShader={waterVertex} fragmentShader={waterFragment} />
    </mesh>
    <group position={[fire.x, 0.34, fire.z]}>
      <mesh geometry={flames}>
        <shaderMaterial ref={firelight} side={DoubleSide} vertexColors uniforms={uniforms} vertexShader={flameVertex} fragmentShader={flameFragment} />
      </mesh>
      {particles && !reduced && <points geometry={sparks} position={[0, 0.4, 0]}>
        <shaderMaterial ref={particlesMat} transparent depthWrite={false} blending={AdditiveBlending} uniforms={uniforms}
          vertexShader={sparksVertex} fragmentShader={sparksFragment} />
      </points>}
    </group>
  </>;
}
