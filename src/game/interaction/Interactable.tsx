import { bike } from "../player/bike";
import { useCallback } from "react";
import { useFrame } from "@react-three/fiber";
import { Vector3 } from "three";
import { useGameStore } from "@/store/gameStore";
import { Icon } from "@/ui/Icon";
import { spots } from "../config";
import { interact } from "./actions";

const byId = new Map(spots.map(spot => [spot.id, spot]));
const projected = new Vector3();
let marker: HTMLButtonElement | null = null;

/** Update only the screen position; React owns the button in the main DOM root. */
export function InteractionMarkerPosition() {
  useFrame(({ camera, size }) => {
    if (!marker) return;
    const id = useGameStore.getState().nearest;
    const spot = id ? byId.get(id) : undefined;
    if (!spot) { marker.style.visibility = "hidden"; return; }
    if (spot.id === "bike") projected.set(bike.x, spot.iconHeight-.85, bike.z);
    else projected.set(spot.position[0], spot.iconHeight - 0.85, spot.position[2]);
    projected.project(camera);
    if (projected.z < -1 || projected.z > 1 || Math.abs(projected.x) > 1 || Math.abs(projected.y) > 1) {
      marker.style.visibility = "hidden";
      return;
    }
    const x = (projected.x + 1) * size.width / 2;
    const y = (1 - projected.y) * size.height / 2;
    marker.style.transform = `translate3d(${x}px,${y}px,0) translate(-50%,-50%)`;
    marker.style.visibility = "visible";
  });
  return null;
}

export function WorldMarker() {
  const id = useGameStore(s => s.phase === "playing" && !s.menuOpen && !s.mapOpen && !s.seated ? s.nearest : null);
  const attach = useCallback((node: HTMLButtonElement | null) => { marker = node; }, []);
  if (!id) return null;
  const spot = byId.get(id);
  if (!spot) return null;
  return <button className="world-marker world-marker-projected" ref={attach} type="button"
    onClick={() => interact(spot.id)}
    aria-label={`${spot.verb}: ${spot.object}`}
    style={{ ["--marker" as string]: spot.color }}>
    <span className="marker-icon" aria-hidden="true"><Icon name={spot.icon} size={16} /></span>
    {spot.verb}<kbd>E</kbd>
  </button>;
}
