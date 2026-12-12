import { useCallback, useEffect, useRef } from "react";
import { enableAudioFromGesture } from "@/game/audio/AudioHelper";
import { closeAudio } from "@/game/audio/sound";
import { releasePointer } from "@/game/camera/pointerLock";
import { runtime } from "@/game/runtime";
import { useGameStore } from "@/store/gameStore";
import { useArcade } from "./arcadeContext";
import { Icon } from "./Icon";

export function useTravel() {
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
    runtime.mobile.sprint = false;
    runtime.jumpRequested = false;
    runtime.speed = 0;
    travel.open(() => {
      if (state.phase === "playing") runtime.teleport = { position, yaw };
      if (soundWasOn) void enableAudioFromGesture({ respectMute: true });
    }, () => {
      useGameStore.getState().setAudio(false);
      void closeAudio();
    }, soundWasOn);
  }, [travel]);
}

export function TravelButton({ compact = false }: { compact?: boolean }) {
  const travel = useArcade();
  const trigger = useRef<HTMLButtonElement>(null);
  const open = useTravel();
  useEffect(() => {
    if (trigger.current && travel?.takeReturnFocus()) trigger.current.focus({ preventScroll: true });
  }, [travel]);
  useEffect(() => {
    if (!compact || !travel) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.code !== "KeyG" || event.repeat || event.altKey || event.ctrlKey || event.metaKey ||
          (event.target instanceof HTMLElement && event.target.closest("input,textarea,select,[contenteditable=true]"))) return;
      event.preventDefault();
      open();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [compact, open, travel]);
  if (!travel) return null;
  return (
    <button type="button" ref={trigger} onClick={open} data-destination="arcade"
      className={compact ? "widget icon-widget arcade-widget" : "arcade-trigger"}
      aria-label={compact ? "Buka Arcade Senja (G)" : undefined}
      data-tip={compact ? "Arcade Senja · G" : undefined}>
      <Icon name="arcade" size={19} />
      {!compact && "Arcade Senja"}
    </button>
  );
}
