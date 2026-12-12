import { useCallback, useEffect, useRef, type PointerEvent } from "react";
import { useSettings } from "@/store/settingsStore";
import { boatTilt } from "./boatCamera";
import type { BeachWalk } from "./navigation";
import type { TouchAxes } from "./touchAxes";
import styles from "./Beach.module.css";

type Finger = PointerEvent<HTMLDivElement>;

function useClearOnInterrupt(clear: () => void) {
  useEffect(() => {
    window.addEventListener("blur",clear);
    window.addEventListener("pagehide",clear);
    window.addEventListener("resize",clear);
    document.addEventListener("visibilitychange",clear);
    return () => {
      window.removeEventListener("blur",clear);
      window.removeEventListener("pagehide",clear);
      window.removeEventListener("resize",clear);
      document.removeEventListener("visibilitychange",clear);
      clear();
    };
  },[clear]);
}

export function BeachStick({ axes, mode }: { axes: TouchAxes; mode: "walk" | "boat" }) {
  const drag = useRef<{id:number; x:number; y:number; radius:number} | null>(null);
  const thumb = useRef<HTMLSpanElement>(null);
  const clear = useCallback(() => {
    drag.current = null;
    axes.clear();
    if (thumb.current) thumb.current.style.transform = "";
  },[axes]);
  useClearOnInterrupt(clear);

  const update = (event: Finger) => {
    const d = drag.current;
    if (!d || d.id !== event.pointerId) return;
    const x = event.clientX-d.x, y = event.clientY-d.y;
    axes.set(x/d.radius,y/d.radius);
    const scale = d.radius / Math.max(d.radius,Math.hypot(x,y));
    if (thumb.current) thumb.current.style.transform = `translate(${x*scale}px,${y*scale}px)`;
  };
  const end = (event: Finger) => { if (drag.current?.id === event.pointerId) clear(); };
  return <div data-beach-stick={mode} role="group" className={styles.stick}
    aria-label={mode === "walk" ? "Gerak, geser penuh untuk lari" : "Kemudi, dorong ke atas untuk maju"}
    onContextMenu={e=>e.preventDefault()}
    onPointerDown={e => {
      if (e.button || drag.current) return;
      e.currentTarget.setPointerCapture(e.pointerId);
      const { x,y,width,height } = e.currentTarget.getBoundingClientRect();
      drag.current = { id:e.pointerId, x:x+width*.5, y:y+height*.5, radius:width*.329 };
      update(e);
    }}
    onPointerMove={update} onPointerUp={end} onPointerCancel={end} onLostPointerCapture={end}>
    <svg viewBox="0 0 100 100" aria-hidden="true">
      <path d="M45 14l5-5 5 5M45 86l5 5 5-5M14 45l-5 5 5 5M86 45l5 5-5 5"/>
    </svg>
    <span ref={thumb} />
  </div>;
}

/** Track camera independently from the movement finger. R3F receives only
 * short, stationary touch releases; a pan can't send Omen to a station. */
export function useTouchLook(walk: BeachWalk, mode: "walk" | "boat" | "fish" | "off") {
  const drag = useRef<{id:number; x:number; y:number; moving:boolean; scale:number} | null>(null);
  const clear = useCallback(() => { drag.current = null; },[]);
  useClearOnInterrupt(clear);
  useEffect(() => clear,[mode,clear]);
  const end = (e: Finger) => { if (drag.current?.id === e.pointerId) clear(); };
  return {
    "data-beach-look": mode,
    onPointerDownCapture(e: Finger) {
      if (mode==="off" || e.pointerType!=="touch" || drag.current) return;
      // Keep implicit capture on the original canvas so a tap still raycasts.
      const width = e.currentTarget.clientWidth;
      drag.current = { id:e.pointerId, x:e.clientX, y:e.clientY, moving:false,
        scale:Math.min(.0074,2.75/Math.max(1,width)) };
    },
    onPointerMoveCapture(e: Finger) {
      const d = drag.current;
      if (!d || d.id!==e.pointerId) return;
      const dx = e.clientX-d.x, dy = e.clientY-d.y;
      if (!d.moving && Math.hypot(dx,dy)<6) return;
      const { sensitivity, invertY } = useSettings.getState().controls;
      const gain = d.scale*sensitivity*(mode==="fish" ? .55 : 1);
      const vertical = dy*.38*gain*(invertY ? -1 : 1);
      walk.look(dx*gain,mode==="boat" ? boatTilt(walk.tilt+vertical)-walk.tilt : vertical,mode==="fish");
      d.moving = true;
      d.x = e.clientX;
      d.y = e.clientY;
    },
    onPointerUpCapture(e: Finger) {
      if (e.pointerType!=="touch") return;
      const d = drag.current;
      if (!d || d.id!==e.pointerId || d.moving || Math.hypot(e.clientX-d.x,e.clientY-d.y)>=6 || walk.stick.active)
        e.stopPropagation();
      end(e);
    },
    onPointerCancelCapture:end,
    onLostPointerCapture:end,
  };
}

export function FishingLook({ walk }: {walk:BeachWalk}) {
  const look = useTouchLook(walk,"fish");
  return <div className={styles.fishLook} aria-hidden="true" {...look}/>;
}

export function Recenter({ walk, boat=false }: {walk:BeachWalk; boat?:boolean}) {
  return <button className={styles.recenter} data-beach-reset="" type="button" aria-keyshortcuts={boat ? "R" : undefined} title={boat ? "Kamera ke haluan (R)" : "Kamera ke laut"} onClick={()=>walk.faceSea()}
    aria-label={boat ? "Arahkan kamera ke haluan" : "Arahkan kamera ke laut"}>
    <svg width="25" height="25" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.8" fill="none" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="12" cy="12" r="8"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M12 8l3 7-3-1.5L9 15z"/>
    </svg>
  </button>;
}
