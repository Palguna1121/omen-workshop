import { useEffect, useMemo, useRef, useState } from "react";
import { useFrame } from "@react-three/fiber";
import {
  CapsuleCollider,
  RigidBody,
  useAfterPhysicsStep,
  useRapier,
  type RapierRigidBody,
} from "@react-three/rapier";
import { Group, MathUtils } from "three";
import { useGameStore } from "@/store/gameStore";
import { PLAYER_SPAWN, playerMotion } from "../config";
import { resetRuntime, runtime } from "../runtime";
import { Character } from "./Character";
import { useController } from "./Controller";
import { interact, standUp } from "../interaction/actions";

import { bike, deltaAngle } from "./bike";
import { BikePad, bikeClearance } from "./bikeControls";
import { Motorcycle } from "./Motorcycle";
import { GROUND_TOP } from "../world/layout";

export function Player() {
  const body = useRef<RapierRigidBody>(null);
  const [spawn] = useState(() => ({
    position: runtime.teleport?.position ?? PLAYER_SPAWN,
    heading: runtime.teleport ? runtime.heading : Math.PI,
  }));
  const visual = useRef<Group>(null);
  const keys = useController();
  const { world, rapier } = useRapier();
  const clear = useMemo(() => bikeClearance({world,rapier}),[world,rapier]);
  const [pad] = useState(() => new BikePad());
  const cameraState = useRef({ lastYaw:0, manual:0 });
  useEffect(() => () => { if (bike.active) bike.park(true); },[]);
  useAfterPhysicsStep(() => {
    const position = body.current?.translation();
    if (position) runtime.player.set(position.x, position.y, position.z);
  });
  const phase = useGameStore((s) => s.phase);
  useEffect(() => {
    if (phase === "intro" || phase === "ready") {
      bike.reset();
      resetRuntime();
      body.current?.setTranslation(
        { x: PLAYER_SPAWN[0], y: PLAYER_SPAWN[1], z: PLAYER_SPAWN[2] },
        true,
      );
      body.current?.setLinvel({ x: 0, y: 0, z: 0 }, true);
    }
  }, [phase]);
  useFrame((_, delta) => {
    if (!body.current) return;
    const state = useGameStore.getState();
    const blocked = state.phase !== "playing" || state.menuOpen || state.mapOpen;
    // Teleport (portal) diproses sebelum gerak agar tidak ada satu frame melompat.
    if (runtime.teleport) {
      let [tx, ty, tz] = runtime.teleport.position;
      if (bike.returning || bike.active) {
        // Arcade saves the pedestrian capsule. If that point was the saddle,
        // choose the open side so the parked collider cannot trap the rider.
        const drop = bike.findExit(clear);
        bike.park();
        if (drop) { tx=drop.x; tz=drop.z; ty=GROUND_TOP+.823; }
        else [tx,ty,tz]=PLAYER_SPAWN;
      }
      body.current.setTranslation({ x: tx, y: ty, z: tz }, true);
      body.current.setLinvel({ x: 0, y: 0, z: 0 }, true);
      runtime.player.set(tx, ty, tz);
      runtime.yaw = runtime.teleport.yaw;
      runtime.teleport = null;
      runtime.speed = 0;
      return;
    }
    const key = keys.current;
    pad.poll(blocked);
    if (pad.action && (bike.active || state.nearest === "bike")) interact(state.nearest);
    if (bike.active) {
      const actor = visual.current;
      const position = body.current.translation();
      if (blocked) {
        runtime.jumpRequested=false;
        return;
      }
      const held = (a:string,b:string) => Number(key.has(a) || key.has(b));
      if (runtime.jumpRequested) bike.brakePulse();
      runtime.jumpRequested=false;
      const report = bike.step(delta,{
        gas:held("KeyW","ArrowUp") - held("KeyS","ArrowDown") - runtime.mobile.y + pad.gas,
        steer:held("KeyD","ArrowRight") - held("KeyA","ArrowLeft") + runtime.mobile.x + pad.x,
        fast:key.has("ShiftLeft") || key.has("ShiftRight") || pad.fast || runtime.mobile.sprint,
        brake:key.has("Space") || pad.brake,
      },clear,state.reducedMotion);
      if (report==="blocked") state.say("Ruang turun sempit. Mundur sedikit lalu coba lagi.");
      const y=GROUND_TOP+.822;
      // Orient the collision-checked wheelbase separately from the upright
      // pedestrian capsule; the latter is immediately usable when dismounting.
      if (position.x!==bike.bodyX || position.z!==bike.bodyZ || Math.abs(position.y-y)>.011) {
        body.current.setTranslation({x:bike.bodyX,y,z:bike.bodyZ},true);
      }
      body.current.setLinvel({x:0,y:0,z:0},true);
      runtime.player.set(bike.bodyX,y,bike.bodyZ);
      runtime.grounded=true;
      runtime.speed=0; // No footsteps while the motor is moving.
      runtime.heading=bike.facing;
      if (actor) {
        actor.position.set(0,bike.bodyY-y,0);
        actor.rotation.set(0,bike.facing,bike.lean,"YXZ");
      }
      const camera = cameraState.current;
      if (bike.mode==="mount") camera.manual=0;
      else if (Math.abs(deltaAngle(runtime.yaw-camera.lastYaw))>.003) camera.manual=1.45;
      camera.manual=Math.max(0,camera.manual-delta);
      if (!camera.manual && (bike.mode==="mount" || Math.abs(bike.speed)>.04 || Math.abs(bike.fork)>.01)) {
        const alpha=1-Math.exp(-Math.min(delta,.08)*(bike.mode==="mount" ? 5.7 : 7.8));
        runtime.yaw+=deltaAngle(bike.heading+Math.PI-runtime.yaw)*alpha;
        runtime.pitch=MathUtils.lerp(runtime.pitch,.278,alpha*.51);
      }
      camera.lastYaw=runtime.yaw;
      return;
    }
    let x = blocked
      ? 0
      : Number(key.has("KeyD") || key.has("ArrowRight")) -
        Number(key.has("KeyA") || key.has("ArrowLeft")) +
        runtime.mobile.x + pad.x;
    let z = blocked
      ? 0
      : Number(key.has("KeyS") || key.has("ArrowDown")) -
        Number(key.has("KeyW") || key.has("ArrowUp")) +
        runtime.mobile.y + pad.y;
    // Saat duduk, input gerak/lompat membuat Omen berdiri; capsule tetap diam.
    if (runtime.pose) {
      if (!blocked && (Math.abs(x) > 0.2 || Math.abs(z) > 0.2 || runtime.jumpRequested)) standUp();
      runtime.jumpRequested = false;
      x = z = 0;
    }
    const length = Math.hypot(x, z);
    if (length > 1) {
      x /= length;
      z /= length;
    }
    const speed = key.has("ShiftLeft") || key.has("ShiftRight") || runtime.mobile.sprint ? playerMotion.runSpeed : playerMotion.walkSpeed;
    const vx = (x * Math.cos(runtime.yaw) + z * Math.sin(runtime.yaw)) * speed;
    const vz = (-x * Math.sin(runtime.yaw) + z * Math.cos(runtime.yaw)) * speed;
    const velocity = body.current.linvel();
    const position = body.current.translation();
    // Ray hanya menerima permukaan di bawah kaki, mengecualikan capsule sendiri.
    const ground = world.castRayAndGetNormal(
      new rapier.Ray(position, { x: 0, y: -1, z: 0 }),
      0.91,
      true,
      rapier.QueryFilterFlags.EXCLUDE_SENSORS,
      undefined,
      undefined,
      body.current,
    );
    runtime.grounded = !!ground && ground.normal.y > 0.55 && velocity.y <= 0.5;
    const jumping = !blocked && runtime.jumpRequested && runtime.grounded;
    runtime.jumpRequested = false;
    if (jumping) runtime.grounded = false;
    body.current.setLinvel({ x: vx, y: jumping ? playerMotion.jumpSpeed : velocity.y, z: vz }, true);
    runtime.player.set(position.x, position.y, position.z);
    runtime.speed = Math.hypot(vx, vz);
    if (position.y < -5) {
      body.current.setTranslation(
        { x: PLAYER_SPAWN[0], y: PLAYER_SPAWN[1], z: PLAYER_SPAWN[2] },
        true,
      );
      body.current.setLinvel({ x: 0, y: 0, z: 0 }, true);
      bike.reset();
      resetRuntime();
    }
    if (visual.current && runtime.pose) {
      // Model dipindah ke kursi; body physics tetap berdiri di depannya.
      const [px, py, pz] = runtime.pose.position;
      visual.current.position.set(px - position.x, py - position.y, pz - position.z);
      visual.current.rotation.y = runtime.pose.rotationY;
    } else if (visual.current && visual.current.position.y !== -0.82) {
      visual.current.position.set(0, -0.82, 0);
    }
    if (visual.current) runtime.heading = visual.current.rotation.y;
    if (visual.current && runtime.pose) {
      // Arah hadap sudah ditetapkan oleh pose.
    } else if (visual.current && runtime.speed > 0.1) {
      const target = Math.atan2(vx, vz);
      const angle = Math.atan2(
        Math.sin(target - visual.current.rotation.y),
        Math.cos(target - visual.current.rotation.y),
      );
      visual.current.rotation.y +=
        angle * (1 - Math.exp(-12 * Math.min(delta, 0.05)));
    } else if (visual.current)
      visual.current.rotation.y = MathUtils.euclideanModulo(
        visual.current.rotation.y,
        Math.PI * 2,
      );
  }, -2);
  return (
    <>
    <Motorcycle />
    <RigidBody
      ref={body}
      position={spawn.position}
      colliders={false}
      enabledRotations={[false, false, false]}
      friction={0}
      restitution={0}
      ccd
      canSleep={false}
    >
      <CapsuleCollider args={[0.52, 0.3]} />
      <group ref={visual} position={[0, -0.82, 0]} rotation={[0, spawn.heading, 0]}>
        <Character />
      </group>
    </RigidBody>
    </>
  );
}
