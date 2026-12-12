import {
  Component, Suspense, useEffect, useLayoutEffect, useMemo, useRef, type ReactNode,
} from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { useGLTF } from "@react-three/drei";
import {
  AdditiveBlending, AnimationMixer, BackSide, Box3, Color, DoubleSide, DynamicDrawUsage, Group, InstancedMesh, MathUtils,
  Mesh, MeshBasicMaterial, Object3D, SkinnedMesh, Vector3,
  type AnimationClip, type BufferGeometry, type Material,
} from "three";
import { clone } from "three/examples/jsm/utils/SkeletonUtils.js";
import { characterAsset } from "../../config";
import { configureJumpAction, prepareCharacterClips } from "../../player/animations";
import type { RunnerSound } from "./audio";
import { impactPose } from "./impact";
import { runnerCamera } from "./camera";
import { buildCourse, SECTION_LENGTH } from "./course";
import { AIR_TIME, DUCK_TIME, SPIKE_OFFSETS, LANES, LANE_WIDTH, ROWS, spikeHeight, type Phase, type Run } from "./simulation";

// Unlit, single-pass moonrise. No cloud noise, environment capture or bloom pass.
const skyVertex = /* glsl */`
  varying vec3 vDir;
  void main() {
    vDir = position;
    gl_Position = (projectionMatrix * modelViewMatrix * vec4(position, 1.)).xyww;
  }
`;
const skyFragment = /* glsl */`
  varying vec3 vDir;
  void main() {
    vec3 d = normalize(vDir);
    float h = max(d.y, 0.);
    vec3 sky = mix(vec3(.46, .115, .244), vec3(.072, .045, .205), smoothstep(.0, .17, h));
    sky = mix(sky, vec3(.004, .012, .052), smoothstep(.12, .43, h));
    vec2 moon = (d.xy - vec2(.095, .09)) * vec2(1., 1.06);
    float r = length(moon);
    sky += vec3(.09, .31, .54) * exp(-r * 11.);
    sky = mix(sky, vec3(.63, .95, 1.), 1. - smoothstep(.049, .051, r));
    float halo = 1. - smoothstep(.0002, .0013, abs(r - .059));
    sky += vec3(.23, .33, .36) * halo;
    float w = h + .006 * sin(d.x * 14.) + .012 * cos(d.x * 7.);
    float haze = (1. - smoothstep(.003, .009, abs(w - .062))) * smoothstep(.15, .75, cos(10. * d.x));
    sky = mix(sky, vec3(.42, .15, .28), .52 * haze);
    gl_FragColor = vec4(sky, 1.);
    #include <colorspace_fragment>
  }
`;

function Course({ run, reduced }: { run: Run; reduced: boolean }) {
  const course = useMemo(() => buildCourse(), []);
  const material = useMemo(() => new MeshBasicMaterial({ vertexColors: true, toneMapped: false }), []);
  const lightMaterial = useMemo(() => new MeshBasicMaterial({
    transparent: true, opacity: 0.5, blending: AdditiveBlending, vertexColors: true,
    depthWrite: false, fog: false, toneMapped: false,
  }), []);
  const world = useMemo(() => {
    const batch = (geometry: BufferGeometry, count: number, paint = material) => {
      const mesh = new InstancedMesh(geometry, paint, count);
      // Instance positions change every frame; only fill the visible span below.
      mesh.frustumCulled = false;
      mesh.instanceMatrix.setUsage(DynamicDrawUsage);
      mesh.count = 0;
      return mesh;
    };
    const pier = batch(course.pier, 4);
    const waves = batch(course.waves, 4);
    const spike = batch(course.spike, ROWS * SPIKE_OFFSETS.length);
    const cargo = batch(course.cargo, ROWS * 3);
    const hurdle = batch(course.hurdle, ROWS * 3);
    const lintel = batch(course.lintel, ROWS * 3);
    const flash = batch(course.impact, 1);
    const glow = batch(course.glow, ROWS * (LANES.length + 2 * SPIKE_OFFSETS.length), lightMaterial);
    const teal = new Color("#12efe7"), mint = new Color("#60f9a1");
    glow.setColorAt(0, teal);
    glow.instanceColor?.setUsage(DynamicDrawUsage);
    const batches = [pier, waves, spike, cargo, hurdle, lintel, flash, glow];
    const prop = { cargo, hurdle, lintel };
    const dummy = new Object3D();
    const place = (mesh: InstancedMesh, x: number, y: number, z: number, yaw = 0, pitch = 0, size = 1, height = size) => {
      dummy.position.set(x, y, z);
      dummy.rotation.set(pitch, yaw, 0);
      dummy.scale.set(size, height, size);
      dummy.updateMatrix();
      mesh.setMatrixAt(mesh.count++, dummy.matrix);
    };
    function update({ camera }: { camera: Object3D }) {
      for (const mesh of batches) mesh.count = 0;
      const travel = run.distance;
      const t = reduced ? 0 : run.seconds;
      for (let i = 0; i < 4; i++) {
        const z = ((travel + 12) % SECTION_LENGTH) + 12 - i * SECTION_LENGTH;
        if (z > -55 && z - SECTION_LENGTH - 4 < camera.position.z) place(pier, 0, 0, z);
        const wz = ((travel * 0.55 + 12) % SECTION_LENGTH) + 12 - i * SECTION_LENGTH;
        if (wz > -55 && wz - SECTION_LENGTH < camera.position.z) place(waves, 0, 0, wz);
      }
      for (const gate of run.gates) {
        const z = travel - gate.at;
        if (z < -61) break;
        if (z < 0.65 && z > -55) {
          for (const lane of LANES) {
            const kind = gate.lanes[lane + 1];
            if (!kind) continue;
            if (kind === "cargo" && z > -24) {
              glow.setColorAt(glow.count, mint);
              place(glow, lane * LANE_WIDTH, 0.022, z + 0.68, 0, -Math.PI / 2, 1.54, 1.17);
            }
            if (kind === run.hit && gate === run.gates[0] && lane === Math.round(run.x / LANE_WIDTH)) {
              const pose = impactPose(kind, run.impact);
              place(prop[kind], lane * LANE_WIDTH, pose.propY, z + pose.propZ, 0, pose.propTilt);
            } else place(prop[kind], lane * LANE_WIDTH, 0, z);
          }
        }
        for (let i = 0; i < SPIKE_OFFSETS.length; i++) {
          const spikeZ = z - SPIKE_OFFSETS[i];
          if (spikeZ > 2 || spikeZ < -55 || gate.taken & (1 << i)) continue;
          const y = spikeHeight(gate, i) + (reduced ? 0 : Math.sin(t * 3.5 + i * 0.6) * 0.07);
          const x = gate.trail * LANE_WIDTH;
          place(spike, x, y, spikeZ, reduced ? 0 : 0.26 * Math.sin(t * 2.9 + i));
          if (spikeZ > -24) {
            glow.setColorAt(glow.count, teal);
            place(glow, x, y + 0.045, spikeZ - 0.065, 0, 0, 0.53, 0.71);
            if (y < 1) {
              glow.setColorAt(glow.count, teal);
              place(glow, x, 0.022, spikeZ, 0, -Math.PI / 2, 0.61, 0.76);
            }
          }
        }
      }
      if (run.hit && run.impact < 0.29 && !reduced) {
        const size = 0.4 + run.impact * 3;
        const y = run.hit === "hurdle" ? 0.36 : run.hit === "lintel" ? 1.53 : 0.97;
        place(flash, run.x, y, 0.23, 0, 0, size);
      }
      if (glow.count && glow.instanceColor) glow.instanceColor.needsUpdate = true;
      for (const mesh of batches) {
        mesh.visible = mesh.count > 0;
        if (mesh.visible) mesh.instanceMatrix.needsUpdate = true;
      }
    }
    return { batches, update };
  }, [run, course, material, lightMaterial, reduced]);
  useFrame(world.update);
  useEffect(() => () => {
    world.batches.forEach((batch) => batch.dispose());
  }, [world]);
  useEffect(() => () => {
    material.dispose();
    lightMaterial.dispose();
    Object.values(course).forEach((geometry) => geometry.dispose());
  }, [course, material, lightMaterial]);
  return (
    <>
      <color attach="background" args={["#1d2444"]} />
      <fog attach="fog" args={["#604b80", 13, 55]} />
      <mesh renderOrder={100}>
        <sphereGeometry args={[92, 28, 16]} />
        <shaderMaterial side={BackSide} depthWrite={false} vertexShader={skyVertex} fragmentShader={skyFragment} />
      </mesh>
      <mesh position={[0, -1.56, -32]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[160, 90]} />
        <meshBasicMaterial color="#152b51" toneMapped={false} />
      </mesh>
      <mesh geometry={course.islands}>
        <meshBasicMaterial vertexColors fog={false} toneMapped={false} />
      </mesh>
      {world.batches.map((mesh) => <primitive key={mesh.uuid} object={mesh} />)}
    </>
  );
}

function makeHero(run: Run, gltf: { scene: Group; animations: AnimationClip[] }) {
  const model = clone(gltf.scene);
  const materials: Material[] = [];
  const prepare = (source: Material) => {
    const mat = source.clone();
    mat.side = DoubleSide;
    materials.push(mat);
    return mat;
  };
  model.updateMatrixWorld(true);
  model.traverse((node) => {
    if (!(node instanceof Mesh)) return;
    node.frustumCulled = false;
    node.material = Array.isArray(node.material) ? node.material.map(prepare) : prepare(node.material);
    if (node instanceof SkinnedMesh) node.skeleton.update();
  });
  const bounds = new Box3().setFromObject(model, true);
  const scale = characterAsset.height / Math.max(0.1, bounds.getSize(new Vector3()).y);
  const keys = characterAsset.animations;
  const clips = prepareCharacterClips(
    gltf.animations.filter((clip) => [keys.idle, keys.walk, keys.run, keys.jump, keys.sit, "defeat_03"].includes(clip.name)),
    model, keys, characterAsset.jumpSegment,
  );
  const mixer = new AnimationMixer(model);
  const actions = new Map(clips.map((clip) => [clip.name, mixer.clipAction(clip)]));
  const jump = actions.get(keys.jump);
  if (jump) configureJumpAction(jump, AIR_TIME);
  const idle = actions.get(keys.idle);
  let current: typeof idle;
  return {
    model, scale, floor: -bounds.min.y * scale,
    tick(dt: number) {
      const name = run.hit ? "defeat_03" : run.phase === "ready" ? keys.idle
        : run.air > 0 ? keys.jump : run.duck > 0 ? keys.sit : keys.run;
      if (!run.hit && current?.getClip().name === "defeat_03") {
        current.stop();
        current = undefined;
      }
      const next = actions.get(name) ?? actions.get(keys.walk) ?? idle;
      if (next && next !== current) {
        next.reset();
        if (current) {
          current.fadeOut(0.09);
          next.fadeIn(0.09);
        }
        next.play();
        current = next;
      }
      if (run.hit && current?.getClip().name === "defeat_03") {
        current.paused = true;
        current.time = impactPose(run.hit, run.impact).sample;
      }
      if (name === keys.run) current?.setEffectiveTimeScale(1.05 + run.speed * 0.046);
      mixer.update(dt);
    },
    dispose() {
      current = undefined;
      // Mixer, actions and clone are all local and released together. Uncaching
      // here would detach active bindings during a StrictMode effect remount.
      mixer.stopAllAction();
      materials.forEach((mat) => mat.dispose());
      model.traverse((node) => { if (node instanceof SkinnedMesh) node.skeleton.dispose(); });
    },
  };
}

function CharacterModel({ run, url }: { run: Run; url: string }) {
  const gltf = useGLTF(url, false, true);
  const hero = useMemo(() => makeHero(run, gltf), [gltf, run]);
  useEffect(() => hero.dispose, [hero]);
  useFrame((_, dt) => {
    if (run.phase !== "paused") hero.tick(Math.min(0.1, dt));
  });
  return (
    <group position-y={hero.floor} scale={hero.scale} rotation-y={characterAsset.rotationY}>
      <primitive object={hero.model} dispose={null} />
    </group>
  );
}

function StandIn() {
  return (
    <group>
      <mesh position={[0, 0.55, 0]}>
        <capsuleGeometry args={[0.31, 0.47, 4, 8]} />
        <meshLambertMaterial color="#312345" />
      </mesh>
      <mesh position={[0, 1.2, 0]}>
        <icosahedronGeometry args={[0.45, 1]} />
        <meshLambertMaterial color="#754ca3" />
      </mesh>
      <mesh position={[0, 0.89, -0.26]}>
        <boxGeometry args={[0.4, 0.08, 0.15]} />
        <meshBasicMaterial color="#70efff" />
      </mesh>
    </group>
  );
}

class AvatarBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() { return this.state.failed ? <StandIn /> : this.props.children; }
}

function Hero({ run }: { run: Run }) {
  const rig = useRef<Group>(null);
  const shade = useRef<Mesh>(null);
  const shield = useRef<Group>(null);
  const spark = useRef<Group>(null);
  useFrame(() => {
    const position = rig.current!;
    const hit = run.hit ? impactPose(run.hit, run.impact) : null;
    const enter = 1 - MathUtils.smoothstep(run.impact, 0, 0.19);
    const sliding = MathUtils.smoothstep(Math.min(DUCK_TIME - run.duck, run.duck), 0, 0.1) * enter;
    const turn = run.bank * enter;
    const height = run.height * (1 - MathUtils.smoothstep(run.impact, 0, 0.39)) + (hit?.height ?? 0);
    // Recline the seated pose into a feet-first slide without flattening the model.
    position.position.set(run.x, height + sliding * 0.46, -sliding * 0.62 - (hit?.forward ?? 0));
    position.rotation.set(
      -sliding * 1.345 + (hit?.pitch ?? 0), Math.PI - turn * 0.25 + (hit?.yaw ?? 0),
      turn * 0.19 + (hit?.roll ?? 0), "YXZ",
    );
    shade.current!.position.set(run.x, 0.023, -(hit?.forward ?? 0) + (hit ? 0.23 * (1 - enter) : 0));
    shade.current!.scale.set(0.43 - height * 0.081, 0.59 + sliding * 0.24 + (hit ? 0.18 * run.impact : 0), 1);
    shield.current!.visible = run.shield;
    shield.current!.position.set(run.x, run.height + 0.78 - sliding * 0.22, 0);
    shield.current!.scale.set(1, 1 - sliding * 0.36, 1 + sliding * 0.19);
    shield.current!.rotation.y = run.seconds * 2;
    const age = run.seconds - run.pickupAt;
    spark.current!.visible = age < 0.24 && !run.hit;
    if (spark.current!.visible) {
      spark.current!.position.set(run.x, run.height + 0.53 + age * 2, 0);
      spark.current!.scale.setScalar(0.3 + age * 2.4);
    }
  });
  return (
    <>
      <mesh ref={shade} rotation-x={-Math.PI / 2} position-y={0.023}>
        <circleGeometry args={[1, 16]} />
        <meshBasicMaterial color="#251530" transparent opacity={0.52} depthWrite={false} />
      </mesh>
      <group ref={rig}>
        <AvatarBoundary>
          <Suspense fallback={<StandIn />}>
            {characterAsset.url ? <CharacterModel run={run} url={characterAsset.url} /> : <StandIn />}
          </Suspense>
        </AvatarBoundary>
      </group>
      <group ref={shield}>
        <mesh scale={[0.75, 1.01, 0.75]}>
          <icosahedronGeometry args={[1, 1]} />
          <meshBasicMaterial color="#6aeaff" transparent opacity={0.12} depthWrite={false} toneMapped={false} />
        </mesh>
        <mesh rotation-x={1.26}>
          <torusGeometry args={[0.78, 0.017, 4, 24]} />
          <meshBasicMaterial color="#a4fdff" toneMapped={false} />
        </mesh>
      </group>
      <group ref={spark} rotation-x={Math.PI / 2}>
        <mesh>
          <ringGeometry args={[0.93, 1, 12]} />
          <meshBasicMaterial color="#acffff" toneMapped={false} side={DoubleSide} />
        </mesh>
      </group>
    </>
  );
}

export function RunnerScene({ run, phase, reduced, sound, enabled, onTick }: {
  run: Run; phase: Phase; reduced: boolean; sound: RunnerSound; enabled: boolean; onTick: () => void;
}) {
  const aspect = useThree((s) => s.size.width / Math.max(1, s.size.height));
  const view = useMemo(() => runnerCamera(aspect, reduced), [aspect, reduced]);
  const lastUpdate = useRef(-1);
  const resumed = useRef(false);
  useLayoutEffect(() => { resumed.current = true; }, [phase]);
  useFrame(({ camera }, delta) => {
    if (run.phase === "running" || run.phase === "impact") {
      const previous = run.phase;
      const before = run.spikes;
      const shield = run.shield;
      // A suspended demand loop must not consume the first input window.
      run.advance(resumed.current ? 0 : delta);
      resumed.current = false;
      if (enabled) sound.frame(run, before, shield, previous === "running" && !!run.hit);
      if (run.phase !== previous || run.spikes !== before || run.seconds < lastUpdate.current || run.seconds - lastUpdate.current > 0.066) {
        lastUpdate.current = run.seconds;
        onTick();
      }
    }
    if (!("fov" in camera)) return;
    if (camera.fov !== view.fov) {
      camera.fov = view.fov;
      camera.updateProjectionMatrix();
    }
    const lift = reduced ? 0 : run.height * 0.16 * (1 - MathUtils.smoothstep(run.impact, 0, 0.39));
    const pullback = run.hit && !reduced ? MathUtils.smoothstep(run.impact, 0, 0.54) * 0.42 : 0;
    camera.position.set(run.x * view.follow, view.y + lift, view.z + pullback);
    camera.rotation.x = view.pitch - lift * 0.015 - (phase === "ready" ? view.intro : 0);
  }, -3);
  return (
    <>
      <hemisphereLight color="#d6edff" groundColor="#9295de" intensity={2.25} />
      <directionalLight color="#8beeff" position={[6, 7, -4]} intensity={2.8} />
      <directionalLight color="#ffcbec" position={[-4, 3, 4]} intensity={1.4} />
      <Course run={run} reduced={reduced} />
      <Hero run={run} />
    </>
  );
}
