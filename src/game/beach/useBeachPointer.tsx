import { useCallback, useEffect, useRef, useState } from "react";
import { useSettings } from "@/store/settingsStore";
import { Icon } from "@/ui/Icon";
import { nearby, type BeachWalk, type Station } from "./navigation";
import styles from "./Beach.module.css";

type PointerMode = "beach" | "fishing" | "off";

/** Voluntary pointer lock. Never take the cursor again after Escape, a focus
 * change, a trip to the shop or an OS/browser refusal. */
export function useBeachPointer(walk: BeachWalk, mode: PointerMode, onPick: (id: Station) => void) {
  const [locked, setLocked] = useState(false);
  const [error, setError] = useState(false);
  const target = useRef<HTMLElement | null>(null);
  const released = useRef(-Infinity);

  const release = useCallback(() => {
    const element = target.current;
    if (!element) return;
    if (document.pointerLockElement === element) document.exitPointerLock();
    released.current = performance.now();
    target.current = null;
    setLocked(false);
    walk.faceSea();
  }, [walk]);

  const toggle = useCallback(async () => {
    if (target.current) { release(); return; }
    if (mode === "off") return;
    setError(false);
    // The fishing dialog is modal. Its action button is the correct event
    // target for clicks and hold-to-reel; the underlying canvas is inert.
    const selector = mode === "fishing" ? "[data-fishing-action]" : "[data-beach] canvas";
    const owner = document.querySelector<HTMLElement>(selector);
    if (!owner?.requestPointerLock) { setError(true); return; }
    target.current = owner;
    try {
      await owner.requestPointerLock();
      if (target.current !== owner && document.pointerLockElement === owner) document.exitPointerLock();
    } catch {
      if (target.current !== owner) return;
      target.current = null;
      setError(true);
    }
  }, [mode, release]);

  useEffect(() => {
    if (!error) return;
    const timer = window.setTimeout(() => setError(false), 3100);
    return () => window.clearTimeout(timer);
  }, [error]);

  useEffect(() => {
    function change() {
      if (!target.current) return;
      if (document.pointerLockElement !== target.current) { release(); return; }
      setLocked(true);
      if (mode === "beach") target.current.closest<HTMLElement>("main")?.focus({ preventScroll: true });
      else target.current.focus({ preventScroll: true });
    }
    function fail() {
      if (!target.current) return;
      release();
      setError(true);
    }
    function leave() {
      if (document.hidden) release();
    }
    function mouse(event: MouseEvent) {
      if (!target.current || document.pointerLockElement !== target.current) return;
      const { sensitivity, invertY } = useSettings.getState().controls;
      const scale = (mode === "fishing" ? 0.0016 : 0.0028) * sensitivity;
      walk.look(event.movementX * scale, event.movementY * scale * (invertY ? -1 : 1), mode === "fishing");
    }
    function preventExtraEscape(event: Event) {
      if (target.current || performance.now() - released.current < 280) {
        event.preventDefault();
        event.stopImmediatePropagation();
        release();
      }
    }
    function key(event: KeyboardEvent) {
      if (event.code === "Escape") { preventExtraEscape(event); return; }
      if (event.code !== "KeyM" || mode === "off" || event.repeat || event.ctrlKey || event.metaKey || event.altKey) return;
      event.preventDefault();
      void toggle();
    }
    document.addEventListener("pointerlockchange", change);
    document.addEventListener("pointerlockerror", fail);
    document.addEventListener("visibilitychange", leave);
    document.addEventListener("mousemove", mouse);
    document.addEventListener("cancel", preventExtraEscape, true);
    window.addEventListener("keydown", key, true);
    window.addEventListener("blur", release);
    return () => {
      release();
      document.removeEventListener("pointerlockchange", change);
      document.removeEventListener("pointerlockerror", fail);
      document.removeEventListener("visibilitychange", leave);
      document.removeEventListener("mousemove", mouse);
      document.removeEventListener("cancel", preventExtraEscape, true);
      window.removeEventListener("keydown", key, true);
      window.removeEventListener("blur", release);
    };
  }, [walk, mode, toggle, release]);

  useEffect(() => {
    if (!locked || mode !== "beach") return;
    const interact = (e: PointerEvent) => {
      if (e.button !== 0 || !target.current || document.pointerLockElement !== target.current) return;
      const id = nearby(walk);
      if (id) onPick(id);
    };
    document.addEventListener("pointerdown", interact);
    return () => document.removeEventListener("pointerdown", interact);
  }, [walk, mode, locked, onPick]);

  const label = locked ? "Lepaskan mouse (M atau Esc)" : "Kunci mouse (M)";
  const control = <button type="button" className={styles.lock} data-beach-lock="" aria-label={label}
    aria-keyshortcuts="M" title={label} aria-pressed={locked} onClick={() => void toggle()}>
    <Icon name="lock" size={18} />
    {mode === "beach" && <kbd>M</kbd>}
    {error && <span className={styles.problem} role="status">Mouse belum bisa dikunci. Coba klik lagi.</span>}
  </button>;
  return { locked, control };
}
