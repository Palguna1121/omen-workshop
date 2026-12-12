import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import {
  DoubleSide, Frustum, InstancedBufferAttribute, InstancedBufferGeometry, MathUtils,
  Matrix4, PlaneGeometry, Sphere, type Camera, type ShaderMaterial,
} from "three";
import { coastGLSL, sandSlope } from "./coastline";
import { crabFragment, crabMesh, crabVertex } from "./crabMesh";
import type { BeachWalk } from "./navigation";
import { defaultWind, weatherAmount, windAmount } from "./ocean";
import { SandCrab, SandTrail } from "./shoreMotion";
import type { WeatherMode } from "./weather";

function stampMesh(capacity: number) {
  const plane = new PlaneGeometry(2,2,2,3);
  const geometry = new InstancedBufferGeometry();
  geometry.setIndex(plane.index);
  geometry.setAttribute("position",plane.attributes.position);
  geometry.setAttribute("placement",new InstancedBufferAttribute(new Float32Array(capacity*4),4));
  geometry.setAttribute("stamp",new InstancedBufferAttribute(new Float32Array(capacity*2),2));
  geometry.instanceCount = 0;
  plane.dispose();
  return geometry;
}

const stampVertex = /* glsl */ `
  attribute vec4 placement;
  attribute vec2 stamp;
  varying vec2 local;
  varying vec2 ink;
  ${coastGLSL}
  void main(){
    // Shadows and the tracks share this pass. Zero handedness = crab shadow.
    local = position.xy;
    ink = stamp;
    vec2 extent = stamp.x == 0. ? vec2(.238,.165) : vec2(.143,.208);
    vec2 forward = placement.zw;
    vec2 p = placement.xy + mat2(forward.y,-forward.x,forward)*(extent*local);
    float depth = min(.0,coastEdge(p)*${sandSlope});
    gl_Position = projectionMatrix*viewMatrix*vec4(p.x,depth+.009,p.y,1.);
  }
`;
const stampFragment = /* glsl */ `
  varying vec2 local;
  varying vec2 ink;
  float edge(vec2 p, vec2 size, float radius) {
    vec2 q = abs(p)-size+radius;
    return length(max(q,0.)) + min(max(q.x,q.y),0.)-radius;
  }
  void main(){
    vec3 hue = vec3(.067,.031,.044);
    float alpha;
    if (ink.x == 0.) {
      alpha = .37*(1.-smoothstep(.20,1.,length(local)));
    } else {
      vec2 p = vec2(local.x*ink.x,local.y);
      // Mirrored boot last: rounded toe box, narrower instep and a heel.
      float toe = edge(p-vec2(.022,.356),vec2(.648,.497),.385);
      float arch = edge(p-vec2(.132,-.15),vec2(.399,.295),.21);
      float heel = edge(p+vec2(.0,.548),vec2(.536,.272),.215);
      float d = min(toe,min(arch,heel));
      float aa = max(.018,fwidth(d));
      float press = 1.-smoothstep(-aa,aa,d);
      float rim = 1.-smoothstep(.04,.122+aa,abs(d-.06));
      float cuts = abs(fract((p.y-.205*abs(p.x))*4.1)-.5);
      float tread = (1.-smoothstep(.067,.105+aa,cuts))*(1.-smoothstep(.045,.16,aa));
      float bevel = clamp(.46+.55*p.y-.21*p.x*ink.x,.0,1.);
      hue = mix(hue,vec3(.74,.47,.29),bevel*rim*.85);
      alpha = press*(.52-.23*tread) + rim*.25;
    }
    gl_FragColor = vec4(hue,alpha*ink.y);
    #include <colorspace_fragment>
  }
`;

type ShoreProps = {
  walk: BeachWalk;
  reduced: boolean;
  low: boolean;
  onBoat: boolean;
  windStrength?: number;
  weather?: WeatherMode;
};

class ShoreBatches {
  readonly crab: InstancedBufferGeometry;
  readonly stamps: InstancedBufferGeometry;

  constructor(crabs: number, prints: number) {
    this.crab = crabMesh(crabs);
    this.stamps = stampMesh(prints + crabs);
  }
  private readonly frustum = new Frustum();
  private readonly matrix = new Matrix4();
  private readonly bounds = new Sphere(undefined,.34);

  update(camera: Camera, crabs: SandCrab[], trail: SandTrail, walk: BeachWalk,
    onBoat: boolean, low: boolean, reduced: boolean, dt: number) {
    const { frustum, bounds, matrix, crab, stamps } = this;
    frustum.setFromProjectionMatrix(matrix.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
    const { pose, stepData } = crab.attributes;
    const { placement, stamp } = stamps.attributes;
    let count = 0, marks = 0;
    for (let i=0; i<(low ? 2 : 3); i++) {
      const animal = crabs[i];
      if (!reduced) animal.step(dt,onBoat ? null : walk);
      bounds.center.set(animal.x,.086,animal.z);
      if (!frustum.intersectsSphere(bounds)) continue;
      pose.setXYZW(count,animal.x,animal.z,animal.heading,animal.size);
      stepData.setXYZW(count++,animal.gait,animal.stride,i*3.2,1-.166*i);
      placement.setXYZW(marks,animal.x,animal.z,0,animal.size);
      stamp.setXY(marks++,0,1);
    }
    for (const print of trail.prints) {
      if (print.opacity <= 0) continue;
      bounds.center.set(print.x,0,print.z);
      if (!frustum.intersectsSphere(bounds)) continue;
      placement.setXYZW(marks,print.x,print.z,print.dx,print.dz);
      stamp.setXY(marks++,print.side,print.opacity);
    }
    crab.instanceCount = count; stamps.instanceCount = marks;
    if (count) pose.needsUpdate = stepData.needsUpdate = true;
    if (marks) placement.needsUpdate = stamp.needsUpdate = true;
  }

  dispose() { this.crab.dispose(); this.stamps.dispose(); }
}

export function ShoreLife({ walk, reduced, low, onBoat, windStrength = defaultWind, weather = "clear" }: ShoreProps) {
  const time = useRef({ t: 0, wind: windAmount(windStrength), cover: weatherAmount(weather) });
  const crabs = useMemo(() => [new SandCrab(0),new SandCrab(1),new SandCrab(2)],[]);
  const trail = useMemo(() => new SandTrail(),[]);
  const batch = useMemo(() => new ShoreBatches(crabs.length,trail.prints.length),[crabs,trail]);
  const uniforms = useMemo(() => ({ time: {value:0}, cover: {value:0} }),[]);
  const carapace = useRef<ShaderMaterial>(null);
  useEffect(() => () => batch.dispose(),[batch]);

  useFrame(({ camera }, delta) => {
    const dt = Math.min(delta,.09);
    const clock = time.current;
    if (!reduced) clock.t += dt;
    clock.wind = MathUtils.damp(clock.wind,windAmount(windStrength),1.6,dt);
    clock.cover = MathUtils.damp(clock.cover,weatherAmount(weather),1.6,dt);
    trail.fade(dt,clock.t,clock.wind,clock.cover);
    trail.follow(walk,onBoat);
    if (carapace.current) {
      carapace.current.uniforms.time.value = clock.t;
      carapace.current.uniforms.cover.value = clock.cover;
    }
    batch.update(camera,crabs,trail,walk,onBoat,low,reduced,dt);
  });
  return <>
    <mesh name="sand-crabs" geometry={batch.crab} frustumCulled={false}>
      <shaderMaterial ref={carapace} uniforms={uniforms} vertexColors side={DoubleSide}
        vertexShader={crabVertex} fragmentShader={crabFragment} />
    </mesh>
    <mesh name="sand-prints" geometry={batch.stamps} frustumCulled={false}>
      <shaderMaterial transparent depthWrite={false} side={DoubleSide} forceSinglePass
        vertexShader={stampVertex} fragmentShader={stampFragment} />
    </mesh>
  </>;
}
