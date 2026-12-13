import { memo, useEffect, useMemo, useRef } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import { BackSide, Color, DoubleSide, Group, Mesh, MeshBasicMaterial, NoToneMapping, PerspectiveCamera } from "three";
import { islandGeometry, sectorGeometry } from "./island";
import type { Track } from "./track";
import { advance, IMPACT_TIME, type Controls, type Race } from "./race";
import { createChaseCamera } from "./camera";
import { Vehicle } from "./Vehicle";
import { garageCamera, Turntable } from "./showroom";
import { stock, type Build } from "./garage";
import { Batch } from "./shapes";
import { useSettings } from "../../../store/settingsStore";

const skyVertex = `
  varying vec3 direction;
  void main() {
    direction = position;
    vec4 clip = projectionMatrix * modelViewMatrix * vec4(position, 1.);
    gl_Position = clip.xyww;
  }
`;
const skyFragment = `
  varying vec3 direction;
  uniform float newTheme;
  uniform vec3 horizon;
  uniform vec3 zenith;
  void main() {
    vec3 d = normalize(direction);
    float h = max(0., d.y);
    float sun = clamp(dot(d, normalize(vec3(-.26,.175,1.))),0.,1.);
    vec3 col = mix(vec3(1.,.46,.23), vec3(.45,.133,.235), smoothstep(.02,.27,h));
    col = mix(col, vec3(.065,.032,.175), smoothstep(.19,.58,h));
    col = mix(col,mix(horizon,zenith,smoothstep(0.,.68,h)),newTheme);
    float glow = pow(sun,16.);
    col += vec3(.46,.25,.052)*glow;
    vec2 c = d.xz * 3.;
    float ripple = sin(c.x*4.+c.y)*.009 + sin(c.y*6.+.2)*.008;
    float cloud = 1. - smoothstep(.0,.025,abs(h-.15-ripple));
    col += cloud * vec3(.13,.043,.028) * smoothstep(.2,.94,sin(c.x*2.+c.y));
    col = mix(col, vec3(1.,.91,.51), smoothstep(.9947,.9956,sun));
    float water = 1. - smoothstep(-.035,-.002,d.y);
    float band = sin(1.8 / min(d.y-.003,-.003) + sin(d.x*65.))*0.5+.5;
    col = mix(col, mix(mix(vec3(.18,.092,.23), vec3(.56,.248,.259), glow+band*.22),
      mix(zenith*.43,horizon*.51,glow+band*.22),newTheme), water);
    gl_FragColor = vec4(col, 1.);
    #include <colorspace_fragment>
  }
`;

const SECTIONS = 16;
function Island({track}:{track:Track}) {
  const island = useMemo(() => islandGeometry(track), [track]);
  const segments = useMemo(() => Array.from({ length: SECTIONS }, (_, i) => sectorGeometry(i, SECTIONS,track)), [track]);
  useEffect(() => () => { island.dispose(); for(const segment of segments) segment.dispose(); }, [island,segments]);
  return (
    <group name="kart-track">
      <mesh geometry={island}>
        <meshLambertMaterial vertexColors side={DoubleSide} />
      </mesh>
      {segments.map((geometry, i) => (
        <mesh geometry={geometry} key={i}>
          <meshLambertMaterial vertexColors side={DoubleSide} />
        </mesh>
      ))}
    </group>
  );
}

function TrackPickups({ race, reduced }: { race: Race; reduced: boolean }) {
  const row = useRef<Group>(null);
  const {pickups,sample,gap} = race.track;
  const locations = useMemo(() => pickups.map((p) => sample(p.distance, p.lane)), [pickups,sample]);
  useFrame(() => {
    if (!row.current) return;
    for (let i = 0; i < pickups.length; i++) {
      const item = row.current.children[i];
      item.visible = race.cooldown[i] === 0 && Math.abs(gap(pickups[i].distance - race.you.distance)) < 62;
      if (!item.visible || reduced) continue;
      const crystal = item.children[0];
      crystal.rotation.y = race.time * 2.5;
      crystal.position.y = 1.09 + Math.sin(race.time * 4 + i) * 0.14;
    }
  });
  return (
    <group ref={row}>
      {locations.map((p, i) => (
        <group key={i} position={[p.x, p.y, p.z]} rotation={[p.slope, p.yaw, 0, "YXZ"]}>
          <group position={[0, 1.09, 0]}>
            <mesh scale={[0.52, 0.69, 0.52]}>
              <octahedronGeometry />
              <meshStandardMaterial color="#5fffe6" emissive="#00aeae" emissiveIntensity={0.72} flatShading />
            </mesh>
            <mesh rotation={[0.15, 0.6, 0.14]}>
              <torusGeometry args={[0.78, 0.037, 4, 22]} />
              <meshBasicMaterial color="#c3fff2" />
            </mesh>
          </group>
          <mesh position={[0, 0.062, 0]} rotation={[-Math.PI / 2, 0, 0]}>
            <ringGeometry args={[0.63, 0.81, 18]} />
            <meshBasicMaterial color="#5fffe6" transparent opacity={0.73} depthWrite={false} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

// One draw for the burst. The pieces spread from the world-space contact,
// instead of a full-screen flash or a persistent particle system.
function ImpactSparks({ race }: { race: Race }) {
  const mesh = useRef<Mesh>(null), material = useRef<MeshBasicMaterial>(null);
  const sparks = useMemo(() => {
    const b = new Batch();
    for (let i = 0; i < 13; i++) {
      const angle = i * Math.PI * 2 / 13;
      const x = Math.cos(angle), y = Math.sin(angle);
      const length = 0.84 + 0.48 * Math.sin(i * 4.3);
      b.face(i % 3 === 0 ? "#fff2bd" : i % 3 === 1 ? "#ffc455" : "#ff7a39",
        [x * 0.24 - y * 0.085, y * 0.24 + x * 0.085, 0],
        [x * 0.24 + y * 0.085, y * 0.24 - x * 0.085, 0], [x * length, y * length, 0]);
    }
    return b.geometry();
  }, []);
  useFrame(({ camera }) => {
    if (!mesh.current || !material.current) return;
    const hit = race.impact;
    const t = hit ? (race.time - hit.at) / IMPACT_TIME : 1;
    mesh.current.visible = t < 0.73;
    if (!hit || !mesh.current.visible) return;
    const p = race.track.sample(hit.distance, hit.offset);
    mesh.current.position.set(p.x, p.y + 0.63 + t, p.z);
    mesh.current.quaternion.copy(camera.quaternion);
    mesh.current.scale.setScalar(0.44 + 2.1 * t);
    material.current.opacity = Math.max(0, 1 - t / 0.73);
  });
  return (
    <mesh geometry={sparks} ref={mesh} visible={false}>
      <meshBasicMaterial ref={material} vertexColors side={DoubleSide} transparent depthWrite={false} />
    </mesh>
  );
}

type Props = {
  race: Race; keys: Controls; reduced: boolean; onStep: () => void; onInputFrame?:(delta:number)=>void;
  build?: Build; inspection?: number | null;
};

function Stage({ race, keys, reduced, onStep, onInputFrame, build = stock, inspection = null }: Props) {
  const sky = useRef<Mesh>(null);
  const particles = useSettings((s) => s.graphics.particles);
  const follow = useMemo(() => createChaseCamera(), []);
  const {theme,id}=race.track;
  const skyUniforms=useMemo(()=>({newTheme:{value:id==="senja"?0:1},
    horizon:{value:new Color(theme.horizon)},zenith:{value:new Color(theme.zenith)}}),[id,theme]);
  useFrame(({ camera, size }, delta) => {
    if (inspection !== null && camera instanceof PerspectiveCamera) {
      garageCamera(camera, size.width, size.height);
      return;
    }
    onInputFrame?.(delta);
    advance(race, keys, delta);
    if (camera instanceof PerspectiveCamera) follow(camera, race, size.width, size.height, reduced);
    if (sky.current) sky.current.position.copy(camera.position);
    onStep();
  }, -2);
  return (
    <>
      <fog attach="fog" args={[theme.fog, 29, 164]} />
      <group visible={inspection === null}>
        <hemisphereLight args={[theme.ambient, theme.ground, 1.73]} />
        <directionalLight position={[-36, 32, 34]} intensity={2.13} color={theme.sun} />
        <directionalLight position={[6, 10, -25]} intensity={0.52} color="#b5d8ff" />
        <mesh ref={sky} frustumCulled={false} renderOrder={10}>
          <sphereGeometry args={[200, 28, 15]} />
          <shaderMaterial vertexShader={skyVertex} fragmentShader={skyFragment} uniforms={skyUniforms} side={BackSide} depthWrite={false} />
        </mesh>
        <Island track={race.track} />
        {particles && !reduced && <ImpactSparks race={race} />}
        <TrackPickups race={race} reduced={reduced} />
        {race.bots.map((d)=><Vehicle key={d.id} race={race} driverId={d.id} reduced={reduced}
          build={d.id==="diluc"?{model:"bara",paint:"lava",rim:"star"}:
            d.id==="raiden"?{model:"volt",paint:"orchid",rim:"disc"}:
              {model:"pop",paint:"bloom",rim:"factory"}} />)}
      </group>
      {inspection !== null && <Turntable build={build} />}
      <Vehicle race={race} reduced={reduced} build={build} inspection={inspection} />
    </>
  );
}

export const Circuit = memo(function Circuit(props: Props & { running: boolean; resolution: number; onLost: () => void }) {
  const dpr = Math.min(1.5, globalThis.devicePixelRatio || 1) * props.resolution;
  return (
    <Canvas
      dpr={Math.max(props.inspection != null ? 1.25 : 0.5, dpr)}
      frameloop={props.running ? "always" : "demand"}
      gl={{ antialias: props.resolution >= 0.9, toneMapping: NoToneMapping, alpha: false }}
      camera={{ fov: 53, near: 0.12, far: 195 }}
      onCreated={({ gl }) => {
        gl.domElement.setAttribute("aria-label", "Turbo Tabrak: balapan 3D melawan tiga rival");
        gl.domElement.addEventListener("webglcontextlost", props.onLost, { once: true });
      }}
      fallback={<p>WebGL tidak tersedia.</p>}
    >
      <Stage {...props} />
    </Canvas>
  );
});
