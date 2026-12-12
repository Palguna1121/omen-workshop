import { useRef } from "react";
import { useFrame } from "@react-three/fiber";

/** Nilai FPS terakhir (diperbarui tiap 0,5 detik dari dalam Canvas). */
export const fps = { value: 0 };

export function FpsMeter() {
  const acc = useRef({ frames: 0, last: 0 });
  useFrame(() => {
    const a = acc.current;
    // Use wall time, not the capped simulation delta after a GPU stall.
    const now = performance.now();
    if (!a.last) { a.last = now; return; }
    a.frames++;
    if (now - a.last >= 500) {
      fps.value = a.frames * 1000 / (now - a.last);
      a.frames = 0;
      a.last = now;
    }
  });
  return null;
}
