"use client";

import dynamic from "next/dynamic";
import { lazy, Suspense, useRef, useState } from "react";
import { Arcade, ArcadeBoundary, ArcadeLoading, type ArcadeGame } from "./Arcade";
import { ArcadeContext, type Destination } from "./arcadeContext";
import { LoadingView } from "./LoadingScreen";

const Game = dynamic(() => import("@/game/Game"), {
  ssr: false,
  loading: () => <LoadingView stage={0} detail="Mengunduh mesin dunia (Three.js & physics)." />,
});
const Runner = lazy(() => import("@/game/minigames/runner/Runner"));
const Kart = lazy(() => import("@/game/minigames/kart/Kart"));
const Beach = lazy(() => import("@/game/beach/Beach"));

type Scene = "workshop" | Destination | ArcadeGame;

export function Experience() {
  const [scene, setScene] = useState<Scene>("workshop");
  const [lastGame, setLastGame] = useState<ArcadeGame | null>(null);
  const [returning, setReturning] = useState<Destination | null>(null);
  const originDestination = useRef<Destination>("arcade");
  const [audioEnabled, setAudioEnabled] = useState(false);
  const resumeWorkshop = useRef<(() => void) | null>(null);
  const stopGameAudio = useRef<(() => void) | null>(null);

  const open = (destination: Destination, resume: () => void, stop: () => void, soundWasOn: boolean) => {
    originDestination.current = destination;
    resumeWorkshop.current = resume;
    stopGameAudio.current = stop;
    setAudioEnabled(soundWasOn);
    setReturning(null);
    setScene(destination);
  };
  const returnToWorkshop = () => {
    resumeWorkshop.current?.();
    resumeWorkshop.current = null;
    stopGameAudio.current = null;
    setReturning(originDestination.current);
    setScene("workshop");
  };
  const choose = (game: ArcadeGame) => {
    setLastGame(game);
    setScene(game);
  };
  const onExit = () => {
    stopGameAudio.current?.();
    setScene("arcade");
  };

  if (scene === "workshop") {
    return <ArcadeContext.Provider value={{ open, returning }}><Game /></ArcadeContext.Provider>;
  }
  if (scene === "beach") {
    return (
      <ArcadeBoundary key={scene} onExit={returnToWorkshop} area="Pantai Bara">
        <Suspense fallback={<ArcadeLoading onExit={returnToWorkshop} area="Pantai Bara" />}>
          <Beach audioEnabled={audioEnabled} onExit={returnToWorkshop} />
        </Suspense>
      </ArcadeBoundary>
    );
  }
  if (scene === "arcade") return <Arcade choose={choose} onClose={returnToWorkshop} returnTo={lastGame} />;
  return (
    <ArcadeBoundary key={scene} onExit={onExit}>
      <Suspense fallback={<ArcadeLoading onExit={onExit} />}>
        {scene === "runner" ? <Runner audioEnabled={audioEnabled} onExit={onExit} /> : <Kart audioEnabled={audioEnabled} onExit={onExit} />}
      </Suspense>
    </ArcadeBoundary>
  );
}
