import { useLayoutEffect, useMemo } from "react";
import { addEffect, useFrame, useThree } from "@react-three/fiber";
import { useGameStore } from "@/store/gameStore";
import { useSettings } from "@/store/settingsStore";
import { limitCatchUp, PixelBudget } from "./frameBudget";

/** Hanya Workshop. Arcade dan Pantai punya jam, input dan anggaran sendiri. */
export function WorldLoop({ ceiling }: { ceiling: number }) {
  const invalidate = useThree(s => s.invalidate);
  const get = useThree(s => s.get);
  const adaptive = useSettings(s => s.graphics.adaptive);
  const mode = useGameStore(s => s.menuOpen || s.mapOpen ? "paused"
    : s.phase === "ready" && s.reducedMotion ? "still" : s.phase);
  const budget = useMemo(() => adaptive ? new PixelBudget(ceiling) : null, [ceiling, adaptive]);

  useLayoutEffect(() => {
    if (mode !== "playing") return;
    // Before Fiber samples this canvas's clock. Rapier, camera and character
    // then see the same interval, with the original interpolation intact.
    const clock = get().clock;
    return addEffect(() => {
      if (clock.running) clock.oldTime = limitCatchUp(clock.oldTime, performance.now());
    });
  }, [get, mode]);

  useLayoutEffect(() => {
    // Saat dilanjutkan, jangan menghitung waktu di peta/menu/tab lain
    // sebagai perpindahan fisika. Pertahankan fase angin dan animasi.
    const wake = () => {
      if (document.hidden) return;
      get().clock.oldTime = performance.now();
      invalidate();
    };
    wake();
    document.addEventListener("visibilitychange", wake);
    // Layar sambutan tetap hidup, tetapi tidak perlu 60–144 gambar/detik.
    const timer = mode === "ready" ? window.setInterval(() => {
      if (!document.hidden) invalidate();
    }, 50) : undefined;
    return () => {
      document.removeEventListener("visibilitychange", wake);
      if (timer !== undefined) window.clearInterval(timer);
    };
  }, [get, invalidate, mode]);

  useFrame(({ viewport, setDpr }, dt) => {
    if (document.hidden) return;
    if (mode === "loading" || mode === "intro" || mode === "playing") invalidate();
    if (budget && mode !== "playing" && mode !== "intro") return;
    const dpr = budget?.sample(dt) ?? ceiling;
    if (Math.abs(viewport.dpr - dpr) > 0.0001) setDpr(dpr);
  }, -4);
  return null;
}
