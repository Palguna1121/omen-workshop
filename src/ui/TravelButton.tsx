import { useCallback, useEffect, useRef } from "react";
import { enableAudioFromGesture } from "@/game/audio/AudioHelper";
import { closeAudio } from "@/game/audio/sound";
import { releasePointer } from "@/game/camera/pointerLock";
import { runtime } from "@/game/runtime";
import { useGameStore } from "@/store/gameStore";
import { useArcade, type Destination } from "./arcadeContext";
import { Icon } from "./Icon";

export function useTravel(destination: Destination) {
  const travel = useArcade();
  return useCallback(() => {
    if (!travel) return;
    const state = useGameStore.getState();
    const position = runtime.teleport?.position ?? [runtime.player.x, runtime.player.y, runtime.player.z] as const;
    const yaw = runtime.teleport?.yaw ?? runtime.yaw;
    const soundWasOn = state.audioEnabled;
    releasePointer();
    state.setPointerLocked(false);
    state.toggleMap(false);
    runtime.mobile.x = runtime.mobile.y = 0;
    runtime.jumpRequested = false;
    runtime.speed = 0;
    travel.open(destination, () => {
      if (state.phase === "playing") runtime.teleport = { position, yaw };
      if (soundWasOn) void enableAudioFromGesture({ respectMute: true });
    }, () => {
      useGameStore.getState().setAudio(false);
      void closeAudio();
    }, soundWasOn);
  }, [destination, travel]);
}

export function TravelButton({ destination, compact = false, map = false }: {
  destination: Destination; compact?: boolean; map?: boolean;
}) {
  const travel = useArcade();
  const trigger = useRef<HTMLButtonElement>(null);
  const open = useTravel(destination);
  const returning = travel?.returning === destination;
  useEffect(() => {
    if (returning) trigger.current?.focus();
  }, [returning]);
  useEffect(() => {
    if (!compact || !travel || destination !== "arcade") return;
    const onKey = (event: KeyboardEvent) => {
      if (event.code !== "KeyG" || event.repeat || event.altKey || event.ctrlKey || event.metaKey ||
          (event.target instanceof HTMLElement && event.target.closest("input,textarea,select,[contenteditable=true]"))) return;
      event.preventDefault();
      open();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [compact, destination, open, travel]);
  if (!travel) return null;
  const arcade = destination === "arcade";
  const name = arcade ? "Arcade Senja" : "Pantai Bara";
  return (
    <button type="button" ref={trigger} onClick={open} data-destination={destination}
      className={compact ? "widget icon-widget arcade-widget" : map ? "map-destination" : "arcade-trigger"}
      aria-label={compact ? "Buka Arcade Senja (G)" : undefined}
      data-tip={compact ? "Arcade Senja · G" : undefined}>
      <Icon name={arcade ? "arcade" : "beach"} size={19} />
      {!compact && (map ? <span><b>{name}</b><small>Api unggun, toko, dan dermaga pancing</small></span> : name)}
      {map && <Icon name="arrow" size={18} />}
    </button>
  );
}
