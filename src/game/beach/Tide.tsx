import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { BackSide, BufferGeometry, DoubleSide, Euler, Float32BufferAttribute, MathUtils, Vector3, Vector4, type LineSegments, type ShaderMaterial } from "three";
import { gullGeometry, gullFragment, gullVertex } from "./gulls";
import { foamAtlas, spindriftFragment, spindriftGeometry, spindriftVertex } from "./spindrift";
import { seaLevel } from "./coastline";
import { fire } from "./navigation";
import {
  defaultWind, lightningAt, skyFragment, skyVertex, waterFragment, waterVertex,
  weatherAmount, windAmount, windMap, type WaveDetail,
} from "./ocean";
import type { WeatherMode } from "./weather";
import type { SeaBoat } from "./seaBoat";

function flameGeometry() {
  const p: number[] = [], rgb: number[] = [];
  const colors = [[1, 0.123, 0.018], [1, 0.36, 0.032], [1, 0.86, 0.19], [1, 0.97, 0.42]];
  for (let i = 0; i < 13; i++) {
    const a = 2.4 * i;
    const r = i === 0 ? 0 : 0.3 + (i % 2) * 0.14;
    const x = r * Math.cos(a), z = r * Math.sin(a);
    const height = i === 0 ? 1.46 : 0.39 + (i % 7) * 0.143;
    const add = (j: number, ring: number) => {
      const t = j * Math.PI / 3;
      const width = (i === 0 ? 0.37 : 0.234) * [0.75, 1.12, 0.54, 0][ring];
      const up = [0, 0.19, 0.57, 1][ring];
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
  uniform float windStrength;
  varying vec3 tint;
  varying vec3 coals;
  void main(){
    tint = color;
    coals=position;
    vec3 p = position;
    float t = time * 6. + position.z * 7.1;
    p.x += position.y * (.107 * sin(t) + .073 * cos(t * 2.14) + (.033+.23*windStrength)*position.y);
    p.y *= .94 + .124 * sin(t * .83 + position.x * 6.17);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(p,1.);
  }
`;

const flameFragment = /* glsl */ `
  uniform float time;
  varying vec3 tint;
  varying vec3 coals;
  void main(){
    float strands=.5+.5*sin(coals.x*41. + coals.z*12. + coals.y*13. - time*7. + 1.4*sin(coals.y*19.+coals.z*23.));
    float base=1.-smoothstep(.18,.77,coals.y);
    vec3 glow = tint*(.57+.42*strands)+base*vec3(.21,.10,.029);
    glow *= .83+.29*sin(coals.y*8.2 + coals.x*4. - time*4.);
    gl_FragColor = vec4(glow, 1.);
    #include <colorspace_fragment>
  }
`;

const sparksVertex = /* glsl */ `
  uniform float time;
  uniform float windStrength;
  varying float brightness;
  varying float ash;
  void main(){
    ash = step(1.,position.y);
    float speed = mix(.47,.15,ash);
    float u = fract(position.y + time * speed);
    vec3 p = vec3(position.x * (.23 + .25*u) + sin(u*7. + position.x)*.12,
      u * mix(2.1,3.6,ash), position.z * .35 + ash*(u*.14));
    p.x += (1.+ash)*(.11+.46*windStrength)*u*u;
    vec4 view = modelViewMatrix * vec4(p, 1.);
    gl_Position = projectionMatrix * view;
    gl_PointSize = mix(clamp(34./-view.z,1.,5.),clamp((22.+74.*u)/-view.z,2.,24.),ash);
    brightness = (1. - smoothstep(.39,.99,u))*mix(1.,.32*smoothstep(.07,.32,u),ash);
  }
`;

const sparksFragment = /* glsl */ `
  varying float brightness;
  varying float ash;
  void main(){
    vec2 d=2.*gl_PointCoord-1.;
    float spot = 1.-smoothstep(.08,1.,dot(d,d));
    vec3 ember = mix(vec3(1.,.20,.035),vec3(1.,.79,.29),spot);
    vec3 smoke = mix(vec3(.68,.45,.34),vec3(.29,.28,.31),ash);
    gl_FragColor = vec4(mix(ember,smoke,ash),brightness*spot*spot);
  }
`;

function embers() {
  const xyz = [];
  for (let i = 0; i < 42; i++) xyz.push(Math.sin(i * 17), i < 27 ? i / 27 : 1 + (i-27)/15, Math.cos(i * 18.74));
  return new BufferGeometry().setAttribute("position", new Float32BufferAttribute(xyz, 3));
}

// Two endpoints per drop, falling in a wrapped volume around the camera.
// The GPU reads immutable seeds: no CPU particle system, no full-screen pass.
function rainfall(low: boolean) {
  const count = low ? 1250 : 2860;
  const seeds = new Float32Array(count * 6);
  let seed = 9134;
  const rand = () => ((seed = Math.imul(seed, 1664525) + 1013904223 >>> 0) / 4294967296);
  for (let i = 0; i < count; i++) {
    const x = rand(), y = 0.001 + rand(), z = rand();
    const base = i * 6;
    seeds[base] = seeds[base+3] = x;
    seeds[base+1] = y;
    seeds[base+4] = -y;
    seeds[base+2] = seeds[base+5] = z;
  }
  return new BufferGeometry().setAttribute("position",new Float32BufferAttribute(seeds,3));
}
const rainVertex = /* glsl */ `
  uniform float time;
  uniform float overcast;
  uniform float windStrength;
  uniform float flash;
  varying float opacity;
  void main(){
    float tail = step(position.y,0.);
    float speed = .82 + .44*position.z;
    float age = fract(abs(position.y) + time*speed);
    float gust = 1.+2.*(windStrength-${defaultWind});
    vec2 p = position.xz*30.+vec2(-2.52,1.16)*age*(.74+.58*overcast)*gust;
    p = mod(p-cameraPosition.xz+15.,30.)-15.;
    vec3 offset = vec3(p.x, 10.8 - 11.2*age - cameraPosition.y,p.y);
    vec3 view = mat3(viewMatrix)*offset;
    float depth = -view.z;
    float strength = smoothstep(1.65,4.8,depth) * (1.-smoothstep(10.,15.,depth));
    opacity = strength*overcast*(.29+.23*position.x+.11*flash)*mix(1.,.16,tail);
    // Wind stretches the head-to-tail vector; depth testing hides streaks
    // behind the canopy, the player and the water's surface.
    vec3 velocity=mat3(viewMatrix)*vec3(.29*gust,1.,-.12*gust);
    view += tail*velocity*speed*(.117+.16*overcast)*(.66+.49*position.x);
    gl_Position = projectionMatrix*vec4(view,1.);
  }
`;

const rainFragment = /* glsl */ `
  varying float opacity;
  void main(){ gl_FragColor = vec4(.715,.854,.951,opacity); }
`;

type TideProps = {
  reduced: boolean;
  particles: boolean;
  low?: boolean;
  weather?: WeatherMode;
  windStrength?: number;
  waveDetail?: WaveDetail;
  onThunder?: () => void;
  boat?: SeaBoat;
};

const grids = {
  low: [72, 88], normal: [128, 144], high: [160, 184],
} as const;

export function Tide({
  reduced, particles, low = false, weather = "clear", onThunder, boat,
  windStrength = defaultWind, waveDetail = low ? "low" : "normal",
}: TideProps) {
  const lightSea = waveDetail === "low";
  const wind = useMemo(() => windMap(lightSea), [lightSea]);
  useEffect(() => () => wind.dispose(), [wind]);
  const high=waveDetail==="high";
  const foam=useMemo(()=>lightSea ? null : foamAtlas(high),[lightSea,high]);
  const spray=useMemo(()=>!lightSea && particles && !reduced ? spindriftGeometry(high) : null,
    [lightSea,particles,reduced,high]);
  useEffect(()=>()=>foam?.dispose(),[foam]);
  useEffect(()=>()=>spray?.dispose(),[spray]);
  const seaDefines = useMemo(() => ({ LIGHT_COAST: lightSea, FINE_SURF: waveDetail === "high" }), [lightSea, waveDetail]);
  const uniforms = useMemo(() => ({ time: { value: 0 }, windStrength: { value: defaultWind } }), []);
  const seaUniforms = useMemo(() => ({
    ...uniforms, wind: { value: wind }, foamAtlas:{ value:foam }, overcast: { value: 0 }, flash: { value: 0 },
    flowTime: { value: 0 }, windStrength: { value: defaultWind }, skiff: { value: new Vector4(0,0,0,0) },
    pulseLeft:{value:new Vector4(0,0,0,2)}, pulseRight:{value:new Vector4(0,0,0,2)},
  }), [uniforms, wind, foam]);
  const blade = useMemo(()=>({ position:new Vector3(), rotation:new Euler(0,0,0,"YXZ") }),[]);
  const drift = useRef({
    time: 0, flow: 0, wind: windAmount(windStrength), cover: weatherAmount(weather),
    pulse: 0, lastThunder: -Infinity,
  });
  const rain = useRef<LineSegments<BufferGeometry, ShaderMaterial>>(null);
  const drops = useMemo(() => rainfall(low), [low]);
  useEffect(() => () => drops.dispose(), [drops]);
  const sky = useRef<ShaderMaterial>(null);
  const water = useRef<ShaderMaterial>(null);
  const mist = useRef<ShaderMaterial>(null);
  const flock = useRef<ShaderMaterial>(null);
  const gulls = useMemo(() => gullGeometry(low ? 4 : 6), [low]);
  useEffect(() => () => gulls.dispose(), [gulls]);
  const firelight = useRef<ShaderMaterial>(null);
  const particlesMat = useRef<ShaderMaterial>(null);
  const flames = useMemo(() => flameGeometry(), []);
  const sparks = useMemo(() => embers(), []);
  useEffect(() => () => { flames.dispose(); sparks.dispose(); }, [flames, sparks]);
  useFrame((_, dt) => {
    const state = drift.current;
    const step = Math.min(dt, 0.09);
    state.wind = MathUtils.damp(state.wind, windAmount(windStrength), 1.6, step);
    if (!reduced) {
      state.time += step;
      // Integrate travel instead of multiplying elapsed time by a changing
      // speed. A late slider change must not make the whole ocean jump.
      state.flow += step * (1 + 1.4 * (state.wind - defaultWind));
    }
    const time = state.time;
    state.cover = MathUtils.damp(state.cover, weatherAmount(weather), 1.6, step);
    const flash = !reduced && weather === "storm" ? lightningAt(time)*MathUtils.smoothstep(state.cover, .64, .95) : 0;
    if (flash > .35 && state.pulse <= .35 && time - state.lastThunder >= 7) {
      state.lastThunder = time;
      onThunder?.();
    }
    state.pulse = flash;
    if (rain.current) rain.current.visible = state.cover > .02;
    if (boat && water.current) {
      const u = water.current.uniforms;
      u.skiff.value.set(boat.x,boat.z,boat.heading,reduced ? 0 : boat.wakeSpeed);
      blade.rotation.set(boat.pitch,boat.heading,boat.roll,"YXZ");
      for(const [oar,ripple] of [[boat.row.left,u.pulseLeft.value],[boat.row.right,u.pulseRight.value]] as const) {
        if(!reduced && boat.row.stowed < .4 && (boat.mode === "driving" || boat.mode === "returning") && oar.splash > .10) {
          const p=blade.position.copy(oar.blade).applyEuler(blade.rotation);
          const x=boat.x+p.x, z=boat.z+p.z;
          const entry = MathUtils.smoothstep(boat.surface(x,z)-boat.height-p.y,-.13,.10);
          if(entry>.12) ripple.set(x,z,oar.splash*entry,0);
          else ripple.w += step;
        } else ripple.w += step;
        if(ripple.w>=1.15 || reduced) ripple.z=0;
      }
    }
    for (const material of [sky.current, water.current, rain.current?.material, flock.current, mist.current]) {
      if (!material) continue;
      material.uniforms.time.value = time;
      material.uniforms.windStrength.value = state.wind;
      material.uniforms.flowTime.value = state.flow;
      material.uniforms.overcast.value = state.cover;
      material.uniforms.flash.value = flash;
      if (boat && material===mist.current) material.uniforms.skiff.value.set(boat.x,boat.z,boat.heading,boat.wakeSpeed);
    }
    for(const material of [firelight.current,particlesMat.current]) {
      if(!material) continue;
      material.uniforms.time.value = time;
      material.uniforms.windStrength.value = state.wind;
    }
  });
  return <>
    <mesh renderOrder={20} frustumCulled={false}>
      <sphereGeometry args={[135, 28, 14]} />
      <shaderMaterial key={waveDetail} ref={sky} uniforms={seaUniforms} defines={seaDefines} side={BackSide} depthWrite={false} vertexShader={skyVertex} fragmentShader={skyFragment} />
    </mesh>
    {!reduced && <mesh name="bay-gulls" geometry={gulls} frustumCulled={false}>
      <shaderMaterial ref={flock} uniforms={seaUniforms} side={DoubleSide} vertexShader={gullVertex} fragmentShader={gullFragment} />
    </mesh>}
    <mesh position={[0, seaLevel, 0]} rotation={[-Math.PI / 2, 0, 0]} renderOrder={8}>
      <planeGeometry args={[300, 300, ...grids[waveDetail]]} />
      <shaderMaterial key={waveDetail} ref={water} uniforms={seaUniforms} defines={seaDefines} vertexShader={waterVertex} fragmentShader={waterFragment} />
    </mesh>
    {spray && <mesh name="crest-spindrift" geometry={spray} frustumCulled={false} renderOrder={11}>
      <shaderMaterial key={waveDetail} ref={mist} transparent depthWrite={false} uniforms={seaUniforms}
        vertexShader={spindriftVertex} fragmentShader={spindriftFragment} />
    </mesh>}
    <lineSegments ref={rain} geometry={drops} visible={false} frustumCulled={false} renderOrder={12}>
      <shaderMaterial transparent depthWrite={false} uniforms={seaUniforms} vertexShader={rainVertex} fragmentShader={rainFragment} />
    </lineSegments>
    <group position={[fire.x, 0.34, fire.z]}>
      <mesh geometry={flames}>
        <shaderMaterial ref={firelight} side={DoubleSide} vertexColors uniforms={uniforms} vertexShader={flameVertex} fragmentShader={flameFragment} />
      </mesh>
      {particles && !reduced && <points geometry={sparks} position={[0, 0.4, 0]}>
        <shaderMaterial ref={particlesMat} transparent depthWrite={false} uniforms={uniforms}
          vertexShader={sparksVertex} fragmentShader={sparksFragment} />
      </points>}
    </group>
  </>;
}
