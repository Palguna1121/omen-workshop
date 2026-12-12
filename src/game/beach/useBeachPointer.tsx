import { weatherFocusSelector } from "./weather";
import { useCallback, useEffect, useRef, useState } from "react";
import { useSettings } from "@/store/settingsStore";
import { Icon } from "@/ui/Icon";
import { boatTilt } from "./boatCamera";
import { nearby, type BeachWalk, type Station } from "./navigation";
import styles from "./Beach.module.css";

type PointerMode = "boat" | "beach" | "fishing" | "off";

/** Voluntary pointer lock. Never take the cursor again after Escape, a focus
 * change, a trip to the shop or an OS/browser refusal. */
export function useBeachPointer(walk: BeachWalk, mode: PointerMode, onPick: (id: Station) => void) {
  const [locked, setLocked] = useState(false);
  const [error, setError] = useState(false);
  const target = useRef<HTMLElement | null>(null);
  const released = useRef(-Infinity);
  // Escape can arrive before or just after the browser's pointerlockchange.
  const escapeGuard = useCallback(() => Boolean(target.current) || performance.now()-released.current < 350, []);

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
      if (mode === "beach" || mode === "boat") target.current.closest<HTMLElement>("main")?.focus({ preventScroll: true });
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
      const dy = event.movementY * scale * (invertY ? -1 : 1);
      walk.look(event.movementX * scale, mode === "boat" ? boatTilt(walk.tilt+dy)-walk.tilt : dy, mode === "fishing");
    }
    function preventExtraEscape(event: Event) {
      if (escapeGuard()) {
        event.preventDefault();
        event.stopImmediatePropagation();
        release();
      }
    }
    function key(event: KeyboardEvent) {
      if (event.code === "Escape") { preventExtraEscape(event); return; }
      if (mode === "off" || event.repeat || event.ctrlKey || event.metaKey || event.altKey || event.isComposing) return;
      if (event.target instanceof Element && event.target.closest("input,select,textarea,[contenteditable=true]," + weatherFocusSelector)) return;
      if (mode === "boat" && event.code === "KeyR") {
        event.preventDefault();
        walk.faceSea();
        return;
      }
      if (event.code !== "KeyM") return;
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
  }, [walk, mode, toggle, release, escapeGuard]);

  // A normal left drag is enough to orbit the skiff. Never capture gestures
  // starting on the HUD, and never let steering, touch and lock share a drag.
  useEffect(() => {
    if (mode !== "boat" || locked) return;
    const world = document.querySelector<HTMLElement>('[data-beach-look="boat"]');
    if (!world) return;
    const oldCursor = world.style.cursor;
    world.style.cursor = "grab";
    let drag: { id:number; x:number; y:number } | null = null;
    const reset = () => {
      const id = drag?.id;
      drag = null;
      if (id !== undefined && world.hasPointerCapture(id)) world.releasePointerCapture(id);
      world.style.cursor = "grab";
    };
    const down = (event: PointerEvent) => {
      if (event.pointerType !== "mouse" || event.button !== 0 || drag || document.pointerLockElement) return;
      world.setPointerCapture(event.pointerId);
      world.style.cursor = "grabbing";
      drag = { id:event.pointerId, x:event.clientX, y:event.clientY };
    };
    const move = (event: PointerEvent) => {
      if (!drag || drag.id !== event.pointerId) return;
      if (!(event.buttons & 1) || document.pointerLockElement) { reset(); return; }
      const { sensitivity, invertY } = useSettings.getState().controls;
      const dx = (event.clientX-drag.x)*.0052*sensitivity;
      const dy = (event.clientY-drag.y)*.0029*sensitivity*(invertY ? -1 : 1);
      walk.look(dx,boatTilt(walk.tilt+dy)-walk.tilt,false);
      drag.x = event.clientX;
      drag.y = event.clientY;
    };
    const end = (event: PointerEvent) => { if (drag?.id === event.pointerId) reset(); };
    world.addEventListener("pointerdown",down);
    world.addEventListener("pointermove",move);
    world.addEventListener("pointerup",end);
    world.addEventListener("pointercancel",end);
    world.addEventListener("lostpointercapture",end);
    window.addEventListener("blur",reset);
    document.addEventListener("visibilitychange",reset);
    return () => {
      reset();
      world.style.cursor = oldCursor;
      world.removeEventListener("pointerdown",down);
      world.removeEventListener("pointermove",move);
      world.removeEventListener("pointerup",end);
      world.removeEventListener("pointercancel",end);
      world.removeEventListener("lostpointercapture",end);
      window.removeEventListener("blur",reset);
      document.removeEventListener("visibilitychange",reset);
    };
  }, [mode,locked,walk]);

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
    {(mode === "beach" || mode === "boat") && <kbd>M</kbd>}
    {error && <span className={styles.problem} role="status">Mouse belum bisa dikunci. Coba klik lagi.</span>}
  </button>;
  return { locked, control, escapeGuard };
}
