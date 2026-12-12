import { Component, Suspense, useEffect, useMemo, useRef, type ReactNode } from "react";
import { useFrame } from "@react-three/fiber";
import { useGLTF } from "@react-three/drei";
import { AnimationMixer, DoubleSide, Group, Mesh, MeshBasicMaterial } from "three";
import { clone } from "three/examples/jsm/utils/SkeletonUtils.js";
import { characterAsset } from "../../config";
import { Batch } from "./shapes";
import { buildBody, buildWheels } from "./coachwork";
import { classic, livery, models, type Build } from "./garage";
import { frame } from "./track";
import { grid, type DriverId, type Race } from "./race";

const STEEL = "#283046", INK = "#1b172c", PEARL = "#fff1d8";
const mint = "#55e5cf", violet = "#af75ff";

function driverBody(omen: boolean, tint?: string) {
  const b = new Batch();
  const shell = tint ?? (omen ? violet : "#ff954f");
  b.shape("round", "#39435b", [0, 1.05, 0.07], [0.63, 0.65, 0.58]);
  for (const side of [-1, 1]) {
    b.rod(STEEL, [side * 0.26, 1.22, 0.04], [side * 0.25, 1.04, -0.27], 0.18);
    b.shape("rock", PEARL, [side * 0.23, 1.07, -0.28], [0.22, 0.22, 0.22]);
  }
  b.shape("round", shell, [0, 1.58, 0.03], [0.92, 0.88, 0.91]);
  b.shape("round", INK, [0, 1.6, -0.217], [0.93, 0.46, 0.55]);
  b.box(omen ? mint : "#89e7e1", [0, 1.72, -0.498], [0.53, 0.047, 0.022]);
  b.box("#ffce75", [0, 2.02, 0.01], [0.44, 0.027, 0.56]);
  b.box(PEARL, [0, 2.04, 0.01], [0.185, 0.024, 0.56]);
  b.box(PEARL, [0, 1.65, 0.484], [0.18, 0.52, 0.024]);
  b.box(STEEL, [0, 1.62, 0.51], [0.29, 0.29, 0.05], [0, 0, Math.PI / 4]);
  b.box(mint, [0, 1.62, 0.54], [0.15, 0.15, 0.024], [0, 0, Math.PI / 4]);
  for (const side of [-1, 1]) {
    b.shape("drum", STEEL, [side * 0.46, 1.54, 0.03], [0.3, 0.064, 0.3], [0, 0, Math.PI / 2]);
    b.shape("drum", PEARL, [side * 0.498, 1.54, 0.03], [0.21, 0.028, 0.21], [0, 0, Math.PI / 2]);
  }
  return b.geometry();
}

function Helmet({ omen, tint }: { omen: boolean; tint?: string }) {
  const geometry = useMemo(() => driverBody(omen,tint), [omen,tint]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  return <mesh geometry={geometry}><meshStandardMaterial vertexColors roughness={0.62} /></mesh>;
}

class DriverBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() { return this.state.failed ? <Helmet omen /> : this.props.children; }
}

function Omen({ url }: { url: string }) {
  const gltf = useGLTF(url, false);
  // Pose only this clone. The hub's source skeleton and clip remain unchanged.
  const rider = useMemo(() => {
    const scene = clone(gltf.scene);
    const sit = gltf.animations.find((clip) => clip.name === characterAsset.animations.sit);
    if (sit) {
      const mixer = new AnimationMixer(scene);
      mixer.clipAction(sit).play();
      mixer.setTime(2.2);
      scene.updateMatrixWorld(true);
    }
    return scene;
  }, [gltf]);
  return <primitive object={rider} dispose={null} scale={1.93} position={[0, 0.42, 0.05]} rotation={[0, Math.PI, 0]} />;
}

export function Vehicle({ race, driverId = "you", reduced, build = classic, inspection = null }: {
  race: Race; driverId?: DriverId; reduced: boolean; build?: Build; inspection?: number | null;
}) {
  const omen=driverId==="omen";
  const rival=driverId!=="you";
  const tint=rival?grid.find(g=>g.id===driverId)?.color:undefined;
  const root = useRef<Group>(null), body = useRef<Group>(null), driver = useRef<Group>(null);
  const front = useRef<Mesh>(null), rear = useRef<Mesh>(null);
  const jets = useRef<Group>(null), burst = useRef<Mesh>(null), ring = useRef<MeshBasicMaterial>(null);
  const p = useMemo(() => frame(), []);
  const { model, paint, rim } = build;
  const { radius, axle } = models[model];
  const bodyGeo = useMemo(() => buildBody(model, paint, omen), [model, paint, omen]);
  const wheelGeo = useMemo(() => buildWheels(model, paint, rim, omen), [model, paint, rim, omen]);
  useEffect(() => () => bodyGeo.dispose(), [bodyGeo]);
  useEffect(() => () => wheelGeo.dispose(), [wheelGeo]);
  const color = omen ? violet : livery(model, paint).accent;
  useFrame(() => {
    const car = root.current;
    if (!car) return;
    if (inspection !== null) {
      car.position.set(0, 0, 0);
      car.rotation.set(0, inspection, 0);
      front.current?.rotation.set(0, 0, 0);
      rear.current?.rotation.set(0, 0, 0);
      if (body.current) {
        body.current.position.y = 0;
        body.current.rotation.set(0, 0, 0);
      }
      if (jets.current) jets.current.visible = false;
      if (burst.current) burst.current.visible = false;
      return;
    }
    const kart = race.racers.find(d=>d.id===driverId)??race.you;
    car.visible = !rival || Math.abs(race.track.gap(kart.distance - race.you.distance)) < 73;
    if (!car.visible) return;
    race.track.sample(kart.distance, kart.offset, p);
    car.position.set(p.x, p.y + 0.04, p.z);
    car.rotation.set(p.slope, p.yaw - kart.heading, 0, "YXZ");
    const boost = Math.max(kart.boost, kart.thrust * 1.55);
    if (front.current && rear.current) {
      front.current.rotation.set(-kart.distance / radius, -kart.steer * 0.18, 0, "YXZ");
      rear.current.rotation.x = -kart.distance / radius;
    }
    if (body.current && !reduced) {
      body.current.position.y = Math.sin(kart.distance * 2.4) * 0.009 + Math.abs(Math.sin(race.time * 28)) * kart.shake * 0.25;
      body.current.rotation.z = kart.sideSpeed * 0.006;
      body.current.rotation.x = boost * 0.022;
    }
    if (driver.current) driver.current.rotation.z = reduced ? 0 : -kart.steer * 0.09;
    if (jets.current) {
      jets.current.visible = kart.boost > 0 || kart.nitro;
      jets.current.scale.z = Math.min(boost * 5, 1) * (kart.nitro ? 1.38 : 1) * (reduced ? 0.62 : 1 + Math.sin(race.time * 60) * 0.14);
    }
    if (burst.current && ring.current) {
      burst.current.visible = kart.pulse > 0;
      burst.current.scale.setScalar(1 + (1 - kart.pulse / 0.48) * (reduced ? 1 : 6.5));
      ring.current.opacity = Math.min(1, kart.pulse * 2.6);
    }
  });
  return (
    <group ref={root} rotation-y={inspection ?? 0}>
      <mesh rotation={[-Math.PI / 2, 0, 0]} scale={[1.16, 1.68, 1]} position={[0, 0.016, 0]}>
        <circleGeometry args={[1, 18]} />
        <meshBasicMaterial transparent opacity={0.6} color="#170f29" depthWrite={false} />
      </mesh>
      <group ref={body}>
        <mesh geometry={bodyGeo}><meshStandardMaterial vertexColors roughness={0.49} metalness={0.12} side={DoubleSide} /></mesh>
        <group ref={driver} visible={inspection === null}>
          {omen && characterAsset.url ? (
            <DriverBoundary><Suspense fallback={<Helmet omen />}><Omen url={characterAsset.url} /></Suspense></DriverBoundary>
          ) : <Helmet omen={omen} tint={tint} />}
        </group>
        <group ref={jets} position={[0, 0.45, 1.42]} visible={false}>
          {[-1, 1].map((side) => (
            <mesh key={side} position={[side * 0.5, 0, 0.48]} rotation={[Math.PI / 2, 0, 0]}>
              <coneGeometry args={[0.107, 0.97, 8]} />
              <meshBasicMaterial color={color} toneMapped={false} />
            </mesh>
          ))}
        </group>
      </group>
      <mesh ref={front} geometry={wheelGeo} position={[0, radius + 0.015, -axle]}>
        <meshStandardMaterial vertexColors />
      </mesh>
      <mesh ref={rear} geometry={wheelGeo} position={[0, radius + 0.015, axle]}>
        <meshStandardMaterial vertexColors />
      </mesh>
      <mesh ref={burst} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.38, 0]} visible={false}>
        <ringGeometry args={[0.963, 1, 40]} />
        <meshBasicMaterial ref={ring} color={color} side={DoubleSide} transparent toneMapped={false} depthWrite={false} />
      </mesh>
    </group>
  );
}
