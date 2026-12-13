"use client";

import dynamic from "next/dynamic";
import { lazy, Suspense, useRef, useState } from "react";
import { Arcade, ArcadeBoundary, ArcadeLoading, games, type ArcadeGame } from "./Arcade";
import { ArcadeContext } from "./arcadeContext";
import { LoadingView } from "./LoadingScreen";

const Game = dynamic(() => import("@/game/Game"), {
  ssr: false,
  loading: () => <LoadingView stage={0} detail="Mengunduh mesin dunia (Three.js & physics)." />,
});
const scenes = {
  runner: lazy(() => import("@/game/minigames/runner/Runner")),
  kart: lazy(() => import("@/game/minigames/kart/Kart")),
  rail: lazy(() => import("@/game/minigames/rail/Relay")),
  beach: lazy(() => import("@/game/beach/Beach")),
};

type Scene = "workshop" | "arcade" | ArcadeGame;

export function Experience() {
  const [scene, setScene] = useState<Scene>("workshop");
  const [lastGame, setLastGame] = useState<ArcadeGame | null>(null);
  const returning = useRef(false);
  const [audioEnabled, setAudioEnabled] = useState(false);
  const resumeWorkshop = useRef<(() => void) | null>(null);
  const stopGameAudio = useRef<(() => void) | null>(null);

  const open = (resume: () => void, stop: () => void, soundWasOn: boolean) => {
    resumeWorkshop.current = resume;
    stopGameAudio.current = stop;
    setAudioEnabled(soundWasOn);
    returning.current = false;
    setLastGame(null);
    setScene("arcade");
  };
  const returnToWorkshop = () => {
    resumeWorkshop.current?.();
    resumeWorkshop.current = null;
    stopGameAudio.current = null;
    returning.current = true;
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
  const takeReturnFocus = () => {
    const pending = returning.current;
    returning.current = false;
    return pending;
  };

  if (scene === "workshop") {
    return <ArcadeContext.Provider value={{ open, takeReturnFocus }}><Game /></ArcadeContext.Provider>;
  }
  if (scene === "arcade") return <Arcade choose={choose} onClose={returnToWorkshop} returnTo={lastGame} />;
  const Minigame = scenes[scene];
  const area = games.find((game) => game.id === scene)?.title;
  return (
    <ArcadeBoundary key={scene} onExit={onExit} area={area}>
      <Suspense fallback={<ArcadeLoading onExit={onExit} area={area} />}>
        <Minigame audioEnabled={audioEnabled} onExit={onExit} />
      </Suspense>
    </ArcadeBoundary>
  );
}
