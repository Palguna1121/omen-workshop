import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { CuboidCollider, RigidBody } from "@react-three/rapier";
import { type Group, type Mesh, type MeshBasicMaterial, MeshStandardMaterial, DoubleSide } from "three";
import { useGameStore } from "@/store/gameStore";
import { audio } from "../audio/sound";
import { GROUND_TOP } from "../world/layout";
import { useRenderProfile } from "../world/renderProfile";
import { bike, forkZ, useBike, wheelRadius } from "./bike";
import { buildBikeBody, buildBikeFork, buildBikeWheel, frontAxle, rearAxle } from "./bikeArt";

function engineLoop(ctx: AudioContext, effects: GainNode) {
  const motor=ctx.createOscillator(), harmonic=ctx.createOscillator(), low=ctx.createBiquadFilter(), volume=ctx.createGain();
  volume.gain.value=0;
  motor.type="triangle"; harmonic.type="sawtooth";
  motor.connect(low); harmonic.connect(low);
  low.type="lowpass"; low.frequency.value=125;
  low.connect(volume).connect(effects);
  motor.start(); harmonic.start();
  return {
    ctx,
    update() {
      const rev=Math.abs(bike.speed)*5.6+bike.gas*13;
      const t=ctx.currentTime;
      motor.frequency.setTargetAtTime(34+rev,t,.115);
      harmonic.frequency.setTargetAtTime(68+rev*2.025,t,.135);
      low.frequency.setTargetAtTime(120+rev*3.2,t,.125);
      volume.gain.setTargetAtTime(.029+.021*bike.gas,t,.1);
    },
    stop() {
      motor.stop(); harmonic.stop();
      volume.disconnect(); low.disconnect(); motor.disconnect(); harmonic.disconnect();
    },
  };
}

export function Motorcycle() {
  const root=useRef<Group>(null), front=useRef<Group>(null);
  const rearWheel=useRef<Mesh>(null), frontWheel=useRef<Mesh>(null);
  const tail=useRef<MeshBasicMaterial>(null), head=useRef<MeshBasicMaterial>(null);
  const engine=useRef<ReturnType<typeof engineLoop> | null>(null);
  const active=useBike();
  const low=useRenderProfile()!=="full";
  const parts=useMemo(()=>({
    frame:buildBikeBody(low), fork:buildBikeFork(low), wheel:buildBikeWheel(low),
    paint:new MeshStandardMaterial({vertexColors:true,metalness:.32,roughness:.41,side:DoubleSide}),
    rubber:new MeshStandardMaterial({vertexColors:true,metalness:.11,roughness:.67,side:DoubleSide}),
  }),[low]);
  useEffect(()=>()=>{
    for(const piece of Object.values(parts)) piece.dispose();
  },[parts]);
  useEffect(()=>{
    const silence=()=>{ engine.current?.stop(); engine.current=null; };
    document.addEventListener("visibilitychange",silence);
    return ()=>{ document.removeEventListener("visibilitychange",silence); silence(); };
  },[]);
  useFrame(()=>{
    const state=useGameStore.getState();
    const mix=bike.active && state.audioEnabled && !state.menuOpen && !state.mapOpen &&
      state.phase==="playing" && !document.hidden ? audio() : null;
    if (engine.current && mix?.ctx!==engine.current.ctx) {
      engine.current.stop();
      engine.current=null;
    }
    if (mix) {
      engine.current ??= engineLoop(mix.ctx,mix.buses.effects);
      engine.current.update();
    }
    if (!root.current) return;
    root.current.position.set(bike.x,GROUND_TOP,bike.z);
    root.current.rotation.set(0,bike.heading,bike.lean,"YXZ");
    if (front.current) front.current.rotation.y=bike.fork;
    if (rearWheel.current) rearWheel.current.rotation.x=bike.spin;
    if (frontWheel.current) frontWheel.current.rotation.x=bike.spin;
    if (tail.current) tail.current.color.setRGB(bike.stopping ? 4 : bike.active ? 1.7 : .38,.025,.043);
    if (head.current) head.current.color.setRGB(bike.active ? 2.2 : .37,bike.active ? 3.2 : .69,bike.active ? 3.4 : .81);
  });
  return <>
    {!active && <RigidBody type="kinematicPosition" colliders={false} position={[bike.x,GROUND_TOP+.518,bike.z]} rotation={[0,bike.heading,0]}>
      <CuboidCollider args={[.26,.512,.935]} />
    </RigidBody>}
    <group name="Motor neon" ref={root} position={[bike.x,GROUND_TOP,bike.z]} rotation-y={bike.heading}>
      <mesh geometry={parts.frame} material={parts.paint} castShadow receiveShadow />
      <mesh ref={rearWheel} geometry={parts.wheel} position={[0,wheelRadius,rearAxle]} material={parts.rubber} castShadow />
      <mesh position={[0,.748,-.921]} rotation-x={.194}>
        <boxGeometry args={[.222,.052,.025]}/>
        <meshBasicMaterial ref={tail} toneMapped={false} />
      </mesh>
      <group ref={front} position-z={forkZ}>
        <mesh geometry={parts.fork} material={parts.paint} castShadow receiveShadow />
        <mesh ref={frontWheel} geometry={parts.wheel} position={[0,wheelRadius,frontAxle-forkZ]} material={parts.rubber} castShadow />
        <mesh position={[0,.845,.651-forkZ]}>
          <circleGeometry args={[.112,low ? 16 : 24]}/>
          <meshBasicMaterial ref={head} toneMapped={false} />
        </mesh>
      </group>
    </group>
  </>;
}
