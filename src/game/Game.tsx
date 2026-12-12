"use client";

import {
  Component,
  Suspense,
  useCallback,
  useEffect,
  useLayoutEffect,
  useState,
  type ReactNode,
} from "react";
import { Canvas, useThree } from "@react-three/fiber";
import { Physics } from "@react-three/rapier";
import { ACESFilmicToneMapping, PCFShadowMap } from "three";
import { useGameStore } from "@/store/gameStore";
import { useSettings } from "@/store/settingsStore";
import { World } from "./World";
import { Player } from "./player/Player";
import { IntroCamera } from "./camera/IntroCamera";
import { GameCamera } from "./camera/GameCamera";
import { InteractionSystem } from "./interaction/InteractionSystem";
import { WorldMarker } from "./interaction/Interactable";
import { AudioHelper } from "./audio/AudioHelper";
import { Effects } from "./Effects";
import { SoundDriver } from "./audio/SoundDriver";
import { FpsMeter } from "./fps";
import { MapOverlay } from "@/ui/WorldMap";
import { SettingsPanel } from "@/ui/SettingsPanel";
import { HUD } from "@/ui/HUD";
import { LoadingScreen } from "@/ui/LoadingScreen";
import { playerMotion } from "./config";
import { useTravel } from "@/ui/TravelButton";
import { runtime } from "./runtime";
import { ProfileContext, renderDpr, renderProfile, softwareRenderer } from "./world/renderProfile";
import { WorldLoop } from "./world/WorldLoop";

export function GameFallback() {
  return (
    <div className="game-fallback">
      <span className="brand-mark" aria-hidden="true">✦</span>
      <span className="eyebrow">Workshop Omen</span>
      <h1>
        Workshopnya butuh
        <br />
        WebGL.
      </h1>
      <p>
        Perangkat atau browser ini belum bisa menampilkan dunia 3D.
        <br />
        Coba buka di Chrome, Edge, Firefox, atau Safari terbaru.
      </p>
    </div>
  );
}

class GameBoundary extends Component<
  { children: ReactNode },
  { failed: boolean }
> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? <GameFallback /> : this.props.children;
  }
}

function SceneReady({ onReady }: { onReady: () => void }) {
  const { gl, scene, camera } = useThree();
  useLayoutEffect(() => {
    // Kompilasi semua material, tanpa menggambar dunia enam kali lewat
    // CubeCamera sementara. Pantulan sungguhan tetap dibuat di Atmosphere.
    let mounted = true;
    let frame: number | undefined;
    const ready = () => {
      if (!mounted) return;
      frame = requestAnimationFrame(() => {
        useGameStore.getState().ready();
        onReady();
      });
    };
    void gl.compileAsync(scene, camera).then(ready, (error) => {
      // Jika prewarm gagal, renderer masih bisa mengompilasi saat draw pertama.
      if (mounted) console.warn("Prakompilasi shader Omen gagal", error);
      ready();
    });
    return () => {
      mounted = false;
      if (frame !== undefined) cancelAnimationFrame(frame);
    };
  }, [gl, scene, camera, onReady]);
  return null;
}

function detectDevice() {
  const canvas = document.createElement("canvas");
  const gl = canvas.getContext("webgl2");
  if (!gl) return { supported: false, low: true, software: false };
  const info = gl.getExtension("WEBGL_debug_renderer_info");
  const software = info ? softwareRenderer(gl.getParameter(info.UNMASKED_RENDERER_WEBGL)) : false;
  gl.getExtension("WEBGL_lose_context")?.loseContext();
  return {
    supported: true,
    software,
    low:
      software ||
      matchMedia("(pointer: coarse)").matches ||
      navigator.hardwareConcurrency <= 4,
  };
}

function GameCanvas() {
  const openArcade = useTravel();
  useLayoutEffect(() => {
    runtime.openArcade = openArcade;
    return () => {
      if (runtime.openArcade === openArcade) runtime.openArcade = null;
    };
  }, [openArcade]);
  const [device] = useState(detectDevice);
  const [lost, setLost] = useState(false);
  // Kembali dari arcade membawa fase "playing", tetapi kanvasnya baru.
  const [sceneReady, setSceneReady] = useState(false);
  const markReady = useCallback(() => setSceneReady(true), []);
  const resolution = useSettings((s) => s.graphics.resolution);
  const profile = useSettings((s) => renderProfile(s.graphics, device.software));
  const [deviceDpr] = useState(() => Math.min(globalThis.devicePixelRatio || 1, 1.5));
  const ceiling = renderDpr(profile, deviceDpr, resolution);
  const phase = useGameStore((s) => s.phase);
  const paused = useGameStore(
    (s) => s.menuOpen || s.mapOpen || s.phase !== "playing",
  );
  useEffect(() => {
    const reduced = matchMedia("(prefers-reduced-motion: reduce)");
    const configure = () =>
      useGameStore
        .getState()
        .configure(reduced.matches);
    configure();
    useGameStore.getState().hydrateFound();
    // Pengaturan tersimpan menang; tanpa itu, perangkat lemah mulai dari preset Ringan.
    const settings = useSettings.getState();
    settings.hydrate();
    if (!useSettings.getState().stored && device.low) settings.applyPreset("low", false);
    reduced.addEventListener("change", configure);
    const unsubscribe = useGameStore.subscribe((state) => {
      if (state.reducedMotion && state.phase === "intro") state.finishIntro();
    });
    return () => {
      reduced.removeEventListener("change", configure);
      unsubscribe();
    };
  }, [device.low]);
  if (!device.supported || lost) return <GameFallback />;
  return (
    <main
      className={`game-shell phase-${phase}`}
      data-world-ready={sceneReady}
      data-render-light={profile !== "full"}
      data-render-software={device.software}
      aria-label="Workshop Omen, dunia 3D"
    >
      <div className="game-canvas">
        <Canvas
          shadows={{ type: PCFShadowMap }}
          dpr={ceiling}
          frameloop="demand"
          camera={{ position: [19, 8.6, 31], fov: 45, near: 0.1, far: 1200 }}
          gl={{
            // Standar/Tinggi sudah memakai FXAA/SMAA di composer. MSAA konteks
            // tak bisa dimatikan setelah pindah ke Ringan tanpa me-reload.
            antialias: false,
            powerPreference: "high-performance",
            toneMapping: ACESFilmicToneMapping,
          }}
          fallback={null}
          onCreated={({ gl }) => {
            gl.domElement.setAttribute(
              "aria-label",
              "Dunia workshop 3D; gunakan WASD untuk bergerak dan drag untuk kamera",
            );
            gl.domElement.addEventListener(
              "webglcontextlost",
              (event) => {
                event.preventDefault();
                setLost(true);
              },
              { once: true },
            );
          }}
        >
          <color attach="background" args={["#1c1430"]} />
          <WorldLoop ceiling={ceiling} />
          <Suspense fallback={null}>
            <Physics gravity={[0, playerMotion.gravity, 0]} paused={paused} timeStep={1 / 60}>
              <ProfileContext.Provider value={profile}>
                <World />
                <Player />
              </ProfileContext.Provider>
              <InteractionSystem />
              <SceneReady onReady={markReady} />
              <GameCamera />
              <SoundDriver />
              <FpsMeter />
            </Physics>
          </Suspense>
          <IntroCamera />
          <Effects />
        </Canvas>
        <WorldMarker />
      </div>
      {sceneReady && <HUD />}
      <SettingsPanel />
      <MapOverlay />
      <LoadingScreen waiting={!sceneReady} />
      <AudioHelper />
    </main>
  );
}

export default function Game() {
  return (
    <GameBoundary>
      <GameCanvas />
    </GameBoundary>
  );
}
