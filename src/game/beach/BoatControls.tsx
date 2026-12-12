import { BeachStick, Recenter } from "./TouchControls";
import type { BeachWalk } from "./navigation";
import { useEffect, useRef, type PointerEvent } from "react";
import { bluewaterZ, boatMooring, type BoatMode, type BoatTransfer, type SeaBoat } from "./seaBoat";
import styles from "./Beach.module.css";

const directions = [
  ["KeyA","Belok kiri","←"], ["KeyW","Maju","↑"], ["KeyS","Mundur","↓"], ["KeyD","Belok kanan","→"],
] as const;

export function BoatControls({ boat, walk, boarding, transfer, mode, ready, fish, dock }: {
  walk: BeachWalk;
  boarding: boolean;
  transfer?: BoatTransfer;
  boat: SeaBoat; mode: BoatMode; ready: boolean; fish: () => void; dock: () => void;
}) {
  const readout = useRef<HTMLElement>(null);
  useEffect(()=>{
    const update=()=>{
      if (!readout.current) return;
      const distance=Math.round(Math.hypot(boat.x-boatMooring.x,boat.z-boatMooring.z));
      readout.current.textContent=boat.z <= bluewaterZ ? `Laut Lepas · ${distance} m dari dermaga` : `${distance} m dari dermaga`;
      readout.current.dataset.depth=boat.z <= bluewaterZ ? "bluewater" : "bay";
    };
    update();
    const timer=window.setInterval(update,240);
    return ()=>window.clearInterval(timer);
  },[boat]);
  return <aside className={styles.boatHud} aria-label="Kemudi perahu">
    <div className={styles.boatStatus} role="status">
      {transfer === "landing" ? "Omen turun ke dermaga…" : transfer === "turning" ? "Memutar haluan ke laut…"
        : boarding ? "Omen sedang naik perahu…" : mode === "returning" ? "Mendayung ke dermaga…" : ready ? "Laut terbuka · siap memancing"
        : <><span className={styles.desktopHint}>Dayung ke laut sampai tombol mancing aktif.</span>
          <span className={styles.touchHint}>Dorong stik ke atas untuk mendayung.</span></>}
      <small data-boat-distance="" ref={readout} aria-hidden="true" />
      {mode === "driving" && !boarding && <small className={styles.desktopHint}>WASD · seret kamera · R ke haluan · E mancing</small>}
    </div>
    {mode === "driving" && !boarding && <>
      <BeachStick axes={boat.stick} mode="boat" />
      <Recenter walk={walk} boat />
      <div className={styles.helm} aria-label="Arah kemudi">
        {directions.map(([key,label,arrow]) => {
          const end = () => boat.touch.delete(key);
          const start = (event: PointerEvent<HTMLButtonElement>) => {
            if (event.button !== 0) return;
            event.currentTarget.setPointerCapture(event.pointerId);
            boat.touch.add(key);
          };
          return <button key={key} type="button" aria-label={label} data-helm={key}
            onPointerDown={start} onPointerUp={end} onPointerCancel={end} onLostPointerCapture={end} onBlur={end}
            onKeyDown={e => {if (e.key === "Enter" || e.key === " ") {e.preventDefault(); boat.touch.add(key);}}}
            onKeyUp={e => {if (e.key === "Enter" || e.key === " ") {e.preventDefault(); end();}}}>{arrow}</button>;
        })}
      </div>
      <div className={styles.boatActions}>
        <button type="button" data-boat-fish disabled={!ready} onClick={fish}>Jangkar & mancing</button>
        <button type="button" data-boat-dock onClick={dock}>Balik ke dermaga</button>
      </div>
    </>}
  </aside>;
}
