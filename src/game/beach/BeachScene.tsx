import {
  Component, lazy, memo, Suspense, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode,
} from "react";
import { useGLTF } from "@react-three/drei";
import { Canvas, useFrame, useThree, type ThreeEvent } from "@react-three/fiber";
import {
  type Camera, type AnimationAction, AnimationMixer, Box3, type BufferGeometry, Color, type DirectionalLight, DoubleSide, Group, type HemisphereLight, MathUtils, Mesh, PerspectiveCamera, type ShaderMaterial, SkinnedMesh, Vector3,
} from "three";
import { clone } from "three/examples/jsm/utils/SkeletonUtils.js";
import { useGameStore } from "@/store/gameStore";
import { useSettings } from "@/store/settingsStore";
import { sfx } from "../audio/sound";
import { characterAsset } from "../config";
import { inPlaceAnimations } from "../player/animations";
import { FpsMeter } from "../fps";
import { BAY_BOAT_X, BAY_BOAT_Z, buildLandscape } from "./landscape";
import { surfaceHeight, weatherAmount } from "./ocean";
import { seaLevel } from "./coastline";
import type { WeatherMode } from "./weather";
import { beachDefaults, beachProfile, type BeachTuning } from "./beachSettings";
import { BeachWalk, canStand, nearby, onDeck, shore, stationFor, type Station } from "./navigation";
import { spotIds, spots } from "./spots";
import type { LiveFishing } from "./fishing/pose";
import { Tide } from "./Tide";
import { PierLights } from "./PierLights";
import { beachSurfaceFragment, beachSurfaceVertex, surfaceKinds } from "./surfaces";

const Angler = lazy(() => import("./fishing/Angler").then(mod => ({ default: mod.Angler })));

type StageProps = {
  live?: LiveFishing;
  weather?: WeatherMode;
  tuning?: BeachTuning;
  inspection?: "merchant" | "kiosk" | null;
  onThunder?: () => void;
  locked: boolean;
  walk: BeachWalk;
  paused: boolean;
  onPick: (id: Station) => void;
  onChange: (near: Station | null, target: Station | null, seated: boolean) => void;
  onArrive: (station: Station) => void;
};

function PlayerModel({ walk, url, live, low, frozen }: { walk: BeachWalk; url: string; live?: LiveFishing; low: boolean; frozen: boolean }) {
  const gltf = useGLTF(url, false, true);
  const current = useRef<AnimationAction | undefined>(undefined);
  const player = useMemo(() => {
    // Share the workshop's immutable mesh and textures but not its skeleton,
    // animation mixer or runtime. The player will return exactly where they left.
    const scene = clone(gltf.scene);
    scene.updateMatrixWorld(true);
    scene.traverse((node) => {
      if (node instanceof SkinnedMesh) {
        node.skeleton.update();
        node.frustumCulled = false;
      }
    });
    const bounds = new Box3().setFromObject(scene);
    const scale = characterAsset.height / Math.max(0.1, bounds.getSize(new Vector3()).y);
    const floor = -bounds.min.y * scale;
    const mixer = new AnimationMixer(scene);
    const keys = characterAsset.animations;
    const clips = inPlaceAnimations(
      gltf.animations.filter(c => [keys.idle, keys.walk, keys.run, keys.sit].includes(c.name)),
      [keys.walk, keys.run], scene,
    );
    const byName = new Map(clips.map(clip => [clip.name, clip]));
    return {
      scene, scale, floor,
      dispose() {
        current.current = undefined;
        mixer.stopAllAction();
        mixer.uncacheRoot(scene);
        scene.traverse(node => { if (node instanceof SkinnedMesh) node.skeleton.dispose(); });
      },
      tick(dt: number) {
        const motion = walk.seated ? keys.sit : walk.speed > 4 ? keys.run : walk.speed > 0.1 ? keys.walk : keys.idle;
        const clip = byName.get(motion) ?? byName.get(keys.idle);
        if (clip && current.current?.getClip() !== clip) {
          // React's development lifecycle can restart effects on the same
          // model. Never keep a handle to an action already uncached.
          const next = mixer.clipAction(clip);
          current.current?.fadeOut(0.16);
          next.reset().play();
          if (current.current) next.fadeIn(0.16);
          current.current = next;
        }
        mixer.update(Math.min(dt, 0.08));
      },
    };
  }, [gltf, walk]);
  // Apply base animation before the rod grip and fishing pose.
  useFrame((_, dt) => { if (!frozen) player.tick(dt); }, -0.5);
  useEffect(() => () => player.dispose(), [player]);
  return <>
    <group scale={player.scale} position-y={player.floor} rotation-y={characterAsset.rotationY}>
      <primitive object={player.scene} dispose={null} />
    </group>
    {live && <Suspense fallback={null}><Angler live={live} model={player.scene} low={low} /></Suspense>}
  </>;
}

function Traveler() {
  return <>
    <mesh position-y={0.59}>
      <capsuleGeometry args={[0.27, 0.64, 3, 8]} />
      <meshLambertMaterial color="#493668" />
    </mesh>
    <mesh position-y={1.29}>
      <dodecahedronGeometry args={[0.398, 0]} />
      <meshLambertMaterial color="#bb8e70" />
    </mesh>
  </>;
}

class ModelBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() { return this.state.failed ? <Traveler /> : this.props.children; }
}

const goldLight = new Color("#ffc197");
const cloudLight = new Color("#a1c4ed");
const clearFill = new Color("#ddecff");
const stormFill = new Color("#91a9cc");

function CoastLights({ weather }: { weather: WeatherMode }) {
  const hemi = useRef<HemisphereLight>(null);
  const sun = useRef<DirectionalLight>(null);
  const opacity = useRef<number>(weatherAmount(weather));
  useFrame((_, dt) => {
    const strength = MathUtils.damp(opacity.current, weatherAmount(weather), 1.6, Math.min(dt,.09));
    opacity.current = strength;
    if (hemi.current) {
      hemi.current.intensity = MathUtils.lerp(1.76, 1.42, strength);
      hemi.current.color.copy(clearFill).lerp(stormFill, strength);
    }
    if (sun.current) {
      sun.current.intensity = MathUtils.lerp(2.65, 1.38, strength);
      sun.current.color.copy(goldLight).lerp(cloudLight, strength);
    }
  });
  return <>
    <hemisphereLight ref={hemi} intensity={1.76} color={clearFill} groundColor="#896c87" />
    <directionalLight ref={sun} position={[4, 8, -6]} intensity={2.65} color={goldLight} />
  </>;
}

function Landscape({ walk, fishing, reduced, low, weather, wind }: {
  walk: BeachWalk; fishing: boolean; reduced: boolean; low: boolean; weather: WeatherMode; wind: number;
}) {
  const shop = useRef<Mesh>(null);
  const boat = useRef<Mesh>(null);
  const tide = useRef(0);
  const localWind = useRef(wind);
  const opacity = useRef<number>(weatherAmount(weather));
  const parts = useMemo(() => buildLandscape(), []);
  const surfaces = useRef<Group>(null);
  const uniforms = useMemo(() => Object.fromEntries(Object.keys(parts).map((name) => [name, {
    kind: { value: surfaceKinds[name] }, detail: { value: low ? 0 : 1 }, overcast: { value: 0 },
    time: { value: 0 }, windStrength: { value: .45 },
  }])), [parts, low]);
  useFrame(({ camera }, delta) => {
    const step = Math.min(delta,.09);
    opacity.current = MathUtils.damp(opacity.current, weatherAmount(weather), 1.6, step);
    localWind.current = MathUtils.damp(localWind.current, wind, 1.6, step);
    if (!reduced) tide.current += step;
    const t = tide.current;
    for (const child of surfaces.current?.children ?? []) {
      const material = (child as Mesh<BufferGeometry, ShaderMaterial>).material;
      if (material?.uniforms.overcast) {
        material.uniforms.overcast.value = opacity.current;
        material.uniforms.time.value = t;
        material.uniforms.windStrength.value = localWind.current;
      }
    }
    if (boat.current) {
      const sway = .23 * Math.sin(.47*t) * (.22+.78*localWind.current);
      const surge = .18 * Math.cos(.53*t+.42) * (.22+.78*localWind.current);
      const heading = .23 + .11 * Math.sin(.51*t) * localWind.current;
      const x = BAY_BOAT_X+sway, z = BAY_BOAT_Z+surge;
      const y = (u: number, v: number) => surfaceHeight(
        x + u*Math.cos(heading) + v*Math.sin(heading),
        z - u*Math.sin(heading) + v*Math.cos(heading), t, opacity.current, localWind.current);
      const bow = y(1.42, 0), stern = y(-1.42,0), port = y(0,-.67), starboard = y(0,.67);
      boat.current.position.set(x, seaLevel + .145 + .55*y(0,0) + .1125*(bow+stern+port+starboard), z);
      boat.current.rotation.set(-Math.atan2(starboard-port, 1.34),heading,Math.atan2(bow-stern,2.84),"YXZ");
    }
    if (!shop.current) return;
    // Do not let the canopy obscure the avatar when orbiting/already
    // behind the merchant. No dynamic raycasts through the whole scene.
    let clear = true;
    for (let i = 1; i <= 8; i++) {
      const t = i / 10;
      if (MathUtils.lerp(1.05, camera.position.y, t) > 3.21) break;
      const x = MathUtils.lerp(walk.x, camera.position.x, t);
      const z = MathUtils.lerp(walk.z, camera.position.z, t);
      if (x > -6.55 && x < -2.16 && z > -1.97 && z < 1.07) { clear = false; break; }
    }
    shop.current.visible = clear;
  });
  useEffect(() => () => { Object.values(parts).forEach(g => g.dispose()); }, [parts]);
  return <group ref={surfaces}>{Object.entries(parts).map(([name, geometry]) =>
    <mesh ref={name === "shop" ? shop : name === "boat" ? boat : undefined} key={name} name={name}
      visible={!fishing || name !== "coast"} geometry={geometry}
      position={name === "boat" ? [BAY_BOAT_X, 0, BAY_BOAT_Z] : undefined}>
      <shaderMaterial side={DoubleSide} vertexColors toneMapped={false} uniforms={uniforms[name]}
        vertexShader={beachSurfaceVertex} fragmentShader={beachSurfaceFragment} />
    </mesh>)}</group>;
}

// Only the ground and the coarse landmark targets are raycast, never the decorative
// mesh, GLB or sea. Keyboard and the labeled shortcuts use the same routes.
function Destinations({ walk, onPick }: Pick<StageProps, "walk" | "onPick">) {
  const choose = (id: Station) => (event: ThreeEvent<PointerEvent>) => {
    event.stopPropagation();
    onPick(id);
  };
  const ground = ({ point }: ThreeEvent<PointerEvent>) => {
    const x = MathUtils.clamp(point.x, -8, 8);
    const z = MathUtils.clamp(point.z, shore, 8);
    if (canStand(x, z)) walk.go({ x, z });
  };
  return <>
    <mesh rotation-x={-Math.PI / 2} onPointerDown={ground}>
      <planeGeometry args={[27, 34]} /><meshBasicMaterial visible={false} />
    </mesh>
    <mesh position={[-4.4, 1.58, 0]} onPointerDown={choose("shop")}>
      <boxGeometry args={[4.5, 3.32, 2.05]} /><meshBasicMaterial visible={false} />
    </mesh>
    <mesh position={[3.7, 0.71, 1.04]} onPointerDown={choose("fire")}>
      <boxGeometry args={[2.55, 1.72, 2.21]} /><meshBasicMaterial visible={false} />
    </mesh>
    {spotIds.map(id => {
      const site = spots[id];
      return <mesh key={id} position={[site.x, 0.1, (site.end + shore) * 0.5]}
        onPointerDown={choose(stationFor(id))}>
        <boxGeometry args={[2 * site.halfWidth + 0.88, 0.6, shore - site.end + 0.61]} />
        <meshBasicMaterial visible={false} />
      </mesh>;
    })}
  </>;
}

type Framing = { fov: number; height: number; z: number; pitch: number; portrait: number };

// Widen only the portrait establishing shot so both the merchant and fire
// remain in view. Approach the player again as they walk to the water.
function overview(walk: BeachWalk, offset: Framing) {
  return offset.portrait * MathUtils.smoothstep(walk.z, 2.2, 5.65);
}

function placeCamera(camera: Camera, walk: BeachWalk, offset: Framing) {
  if (camera instanceof PerspectiveCamera) {
    camera.fov = offset.fov;
    camera.updateProjectionMatrix();
  }
  camera.rotation.x = -offset.pitch;
  const wide = overview(walk, offset);
  camera.position.set(walk.x - 0.3 * wide, offset.height, walk.z + offset.z + 1.62 * wide);
}

type View = { yaw: number; pitch: number; zoom: number; close: number; x: number; z: number };

function follow(camera: Camera, framing: Framing, view: View, walk: BeachWalk, live: LiveFishing | undefined, ease: number, reduced: boolean) {
  const wide = overview(walk, framing);
  const { portrait } = framing;
  // Move to a three-quarter view with the hands to the left and line to the
  // right. Orbit around the *midpoint* of actor and float to keep both visible.
  const fishing = Boolean(live);
  const pose = live?.current;
  // Frame the hands from the side while fitting bait, then reveal the
  // water before the line leaves the rod. Never force a sweep in reduced motion.
  const setup = pose?.phase === "ready" || pose?.phase === "baiting" ? 1
    : pose?.phase === "casting" ? 1 - MathUtils.smoothstep(pose.elapsed, 0, 0.59) : 0;
  view.close = MathUtils.lerp(view.close, reduced ? 0 : setup, ease);
  const { close } = view;
  const desiredYaw = (fishing ? MathUtils.lerp(0.51 - 0.215 * portrait, 1.18, close) : 0)
    + walk.yaw * (1 - (fishing ? 0.6 : 0) * portrait);
  const turn = desiredYaw - view.yaw;
  view.yaw += Math.atan2(Math.sin(turn), Math.cos(turn)) * ease;
  view.pitch = MathUtils.lerp(view.pitch, (fishing ? 0.315 - 0.12 * close : framing.pitch) + walk.tilt, ease);
  view.zoom = MathUtils.lerp(view.zoom, fishing ? 1 : 0, ease);
  view.x = MathUtils.lerp(view.x, walk.x, ease);
  view.z = MathUtils.lerp(view.z, walk.z, ease);
  const { pitch, yaw, zoom } = view;
  const radius = MathUtils.lerp(7.2 + 1.08 * portrait, 4.45 + 1.16 * portrait, close);
  const distance = MathUtils.lerp(framing.z + 1.62 * wide, radius * Math.cos(pitch), zoom);
  const baseHeight = framing.height + framing.z * (Math.tan(pitch) - Math.tan(framing.pitch));
  const y = MathUtils.lerp(baseHeight, -0.05 + 0.62 * close + radius * Math.sin(pitch), zoom);
  const x = MathUtils.lerp(-0.3 * wide, MathUtils.lerp(0.46 - 0.085 * portrait, 0.14, close), zoom);
  const z = (1.8 - 1.2 * close) * zoom;
  // During the swing, camera yaw trails its pivot. Bound projected shoulder
  // displacement, not world X, so the back-swing stays on narrow screens.
  const sin = Math.sin(yaw), cos = Math.cos(yaw);
  const pan = portrait * zoom * Math.max(0, x * cos + z * sin - radius * 0.105);
  camera.position.set(view.x + x + distance * sin - pan * cos, y, view.z - z + distance * cos + pan * sin);
  camera.rotation.set(-pitch, yaw, 0, "YXZ");
  const fov = MathUtils.lerp(framing.fov, 47 + 10 * portrait, zoom);
  if (camera instanceof PerspectiveCamera && Math.abs(camera.fov - fov) > 0.01) {
    camera.fov = fov;
    camera.updateProjectionMatrix();
  }
}

function CameraAndWalk({ walk, onChange, onArrive, reduced, live, inspection, low }: StageProps & { reduced: boolean; low: boolean }) {
  const actor = useRef<Group>(null);
  const marker = useRef<Mesh>(null);
  const stride = useRef(0);
  const camera = useThree(state => state.camera);
  const size = useThree(state => state.size);
  const last = useRef({ near: null as Station | null, target: null as Station | null, seated: false });
  const view = useRef<View>({ yaw: 0, pitch: 0.231, zoom: 0, close: 0, x: walk.x, z: walk.z });
  const offset = useMemo(() => {
    const portrait = MathUtils.clamp((1.18 - size.width / size.height) / 0.73, 0, 1);
    return { portrait, fov: 51 + 18 * portrait, height: 3.39 + portrait * 1.14, z: 5.96 + portrait * 3.38, pitch: 0.231 + portrait * 0.006 };
  }, [size.width, size.height]);

  useLayoutEffect(() => {
    placeCamera(camera, walk, offset);
    if (actor.current) actor.current.rotation.y = walk.heading;
  }, [camera, offset, walk]);

  useFrame(({ camera }, dt) => {
    if (inspection) {
      const close = inspection === "merchant";
      const narrow = offset.portrait > .45;
      if (close) {
        camera.position.set(-3.92, 1.68, narrow ? 1.88 : 1.62);
        camera.lookAt(-4.35, 1.53, .22);
      } else {
        camera.position.set(narrow ? -4.05 : -2.85, narrow ? 2.7 : 2.15, narrow ? 6.8 : 5.05);
        camera.lookAt(-4.35, 1.69, .11);
      }
      const fov = close ? (narrow ? 55 : 43) : (narrow ? 72 : 50);
      if (camera instanceof PerspectiveCamera && camera.fov !== fov) {
        camera.fov = fov;
        camera.updateProjectionMatrix();
      }
      return;
    }
    const step = Math.min(0.06, dt);
    const arrived = live ? null : walk.step(step);
    const near = nearby(walk);
    const prev = last.current;
    if (near !== prev.near || walk.target !== prev.target || walk.seated !== prev.seated) {
      prev.near = near;
      prev.target = walk.target;
      prev.seated = walk.seated;
      onChange(near, walk.target, walk.seated);
    }
    if (arrived) onArrive(arrived);
    if (walk.speed > 0.1) {
      stride.current += step * (walk.speed > 4 ? 3.3 : 2.45);
      if (stride.current >= 1) {
        stride.current -= 1;
        sfx(walk.z < shore ? "step-wood" : "step-stone");
      }
    } else stride.current = 0.45;
    const hero = actor.current!;
    const y = onDeck(walk.x, walk.z) ? 0.038 : 0;
    hero.position.set(walk.x, y, walk.z);
    const turn = walk.heading - hero.rotation.y;
    hero.rotation.y = live ? Math.PI : hero.rotation.y + Math.atan2(Math.sin(turn), Math.cos(turn)) * (reduced ? 1 : 1 - Math.exp(-16 * step));
    follow(camera, offset, view.current, walk, live, reduced ? 1 : 1 - Math.exp(-12 * step), reduced);
    const dest = walk.path[walk.path.length - 1];
    marker.current!.visible = Boolean(dest);
    if (dest) marker.current!.position.set(dest.x, 0.068, dest.z);
  }, -1);

  return <>
    <group ref={actor} visible={!inspection}>
      <mesh position-y={0.012} rotation-x={-Math.PI / 2} scale={[1.34, 0.93, 1]}>
        <circleGeometry args={[0.39, 18]} />
        <meshBasicMaterial color="#20102d" transparent depthWrite={false} opacity={0.36} />
      </mesh>
      <ModelBoundary>
        <Suspense fallback={<Traveler />}>
          {characterAsset.url ? <PlayerModel walk={walk} url={characterAsset.url} live={live} low={low} frozen={Boolean(inspection)} /> : <Traveler />}
        </Suspense>
      </ModelBoundary>
    </group>
    <mesh ref={marker} visible={false} rotation-x={-Math.PI / 2}>
      <ringGeometry args={[0.282, 0.326, 24]} />
      <meshBasicMaterial color="#fff5b3" toneMapped={false} />
    </mesh>
  </>;
}

// Render on demand. While idling we only animate small ambient details,
// rather than running a second full-rate game loop behind a shop or dialog.
function FrameBudget({ walk, paused, idle, active, live }: Pick<StageProps, "walk" | "paused" | "live"> & { idle: number; active: number }) {
  const invalidate = useThree(state => state.invalidate);
  useEffect(() => {
    if (paused) return;
    let last = 0, frame = 0, settle = performance.now() + 480;
    let revision = walk.viewRevision;
    const tick = (now: number) => {
      const state = live?.current;
      const action = state && state.phase !== "ready" && state.phase !== "caught" && state.phase !== "missed" && state.phase !== "lost";
      if (walk.path.length || walk.keys.size || walk.speed > 0 || revision !== walk.viewRevision) settle = now + 480;
      revision = walk.viewRevision;
      const interval = 1000 / (action || now < settle ? active : idle);
      if (!state?.paused && now - last >= interval - 0.85) {
        // Keep the fractional frame between ticks on 60/90/120 Hz displays.
        // Drop missed frames rather than trying to catch up after a stall.
        last = Math.max(last + interval, now - interval * 0.45);
        invalidate();
      }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [invalidate, walk, paused, active, idle, live]);
  return null;
}

function screenBudget() {
  return {
    pixels: (globalThis.innerWidth || 1) * (globalThis.innerHeight || 1),
    dpr: globalThis.devicePixelRatio || 1,
  };
}

export const BeachScene = memo(function BeachScene(props: StageProps) {
  const reduced = useGameStore(s => s.reducedMotion);
  const graphics = useSettings(s => s.graphics);
  const tuning = props.tuning ?? beachDefaults;
  const profile = beachProfile(tuning, graphics);
  const low = profile.low;
  const weather = props.weather ?? "clear";
  const [screen, setScreen] = useState(screenBudget);
  useEffect(() => {
    const resize = () => setScreen(screenBudget());
    window.addEventListener("resize", resize);
    return () => window.removeEventListener("resize", resize);
  }, []);
  const dpr = Math.max(0.5, Math.min(screen.dpr * profile.scale, 1.65, Math.sqrt(1_550_000 / screen.pixels)));
  return <Canvas
    frameloop={props.paused ? "never" : "demand"}
    gl={{ antialias: !low, alpha: false }}
    dpr={dpr}
    camera={{ far: 160, near: 0.075 }}
    onCreated={({ gl }) => gl.domElement.setAttribute("aria-label", "Pantai Bara, kedai di kiri, dermaga di depan, api unggun di kanan")}
  >
    <color attach="background" args={["#ff9d73"]} />
    <CoastLights weather={weather} />
    {profile.showFps && <FpsMeter />}
    <FrameBudget walk={props.walk} live={props.live} paused={props.paused} idle={reduced ? 8 : low ? 15 : 24} active={reduced ? Math.min(30, profile.rate) : profile.rate} />
    <CameraAndWalk {...props} reduced={reduced} low={low} />
    <Tide reduced={reduced} particles={profile.effects} low={low} weather={weather}
      windStrength={tuning.wind} waveDetail={profile.quality} onThunder={props.onThunder} />
    {profile.effects && <PierLights />}
    <Landscape walk={props.walk} fishing={Boolean(props.live)} reduced={reduced} low={low} weather={weather} wind={tuning.wind} />
    {!props.paused && !props.locked && !props.live && !props.inspection && <Destinations walk={props.walk} onPick={props.onPick} />}
  </Canvas>;
});
