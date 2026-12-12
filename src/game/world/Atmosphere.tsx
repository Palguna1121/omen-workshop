import { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { Environment, Lightformer, Sparkles } from "@react-three/drei";
import { Object3D, type DirectionalLight } from "three";
import { runtime } from "../runtime";
import { bike } from "../player/bike";
import { useGameStore } from "@/store/gameStore";
import { useSettings } from "@/store/settingsStore";
import { FOG, PLOT, SUN_LIGHT } from "./environment";
import { SkyDome } from "./Sky";
import { useRenderProfile } from "./renderProfile";

/** Cahaya global sunset, fog, environment untuk pantulan, dan partikel debu/kunang. */
export function Atmosphere() {
  const software = useRenderProfile() === "software";
  const shadows = useSettings((s) => s.graphics.shadows);
  const particles = useSettings((s) => s.graphics.particles);
  const reduced = useGameStore((s) => s.reducedMotion);
  const sunlight = useRef<DirectionalLight>(null);
  const age = useRef(1);
  useFrame((_, dt) => {
    const shadow = sunlight.current?.shadow;
    if (!shadow || !shadows) {
      age.current = 1;
      return;
    }
    // Matahari dan bangunan tetap di tempat. Saat Omen diam, cukup
    // perbarui gerakan kecil siluetnya; berjalan/melompat tetap tiap frame.
    age.current += dt;
    if (!shadow.map || age.current >= 1 / 20 || bike.active || runtime.speed > 0.01 ||
        !runtime.grounded || runtime.teleport) {
      shadow.needsUpdate = true;
      age.current = 0;
    }
  });
  const target = useMemo(() => {
    const o = new Object3D();
    o.position.set(PLOT.x, 0, PLOT.z);
    return o;
  }, []);
  const sun = SUN_LIGHT.clone().multiplyScalar(45).add(target.position);
  return (
    <>
      <fog attach="fog" args={[FOG, 34, 300]} />
      <SkyDome />
      <hemisphereLight args={["#a7b8d5", "#635049", 0.88]} />
      <ambientLight color="#fffaf5" intensity={0.09} />
      <primitive object={target} />
      <directionalLight
        ref={sunlight}
        shadow-autoUpdate={false}
        position={sun.toArray()}
        target={target}
        color="#ffba83"
        intensity={2.3}
        castShadow={shadows}
        shadow-mapSize={2048}
        shadow-camera-left={-26}
        shadow-camera-right={26}
        shadow-camera-top={22}
        shadow-camera-bottom={-22}
        shadow-camera-near={5}
        shadow-camera-far={110}
        shadow-bias={-0.0006}
        shadow-normalBias={0.04}
      />
      {/* Isi hangat dari arah kamera: fasad yang membelakangi matahari tetap terbaca. */}
      <directionalLight position={[PLOT.x + 26, 16, PLOT.z + 34]} target={target} color="#ffe0c6" intensity={0.62} />
      {/* Pantulan lantai basah/kaca diambil dari langit sunset + panel cahaya. */}
      {!software && (
        <Environment resolution={128} frames={1} environmentIntensity={0.65}>
          <SkyDome follow={false} />
          <Lightformer form="rect" intensity={3} color="#ff8a3c" position={[0, 3, 10]} scale={[10, 0.6, 1]} />
          <Lightformer form="rect" intensity={2.5} color="#9b5cff" position={[-8, 2, -4]} rotation={[0, Math.PI / 2, 0]} scale={[8, 0.5, 1]} />
        </Environment>
      )}
      {particles && !reduced && (
        <>
          <Sparkles count={70} scale={[30, 5, 22]} position={[PLOT.x, 2.5, PLOT.z + 3]} size={3.2} speed={0.25} opacity={0.85} color="#ffc27a" noise={1.2} />
          <Sparkles count={40} scale={[11, 3.4, 9]} position={[0, 1.9, 0]} size={1.6} speed={0.12} opacity={0.5} color="#ffe2c2" />
        </>
      )}
    </>
  );
}
