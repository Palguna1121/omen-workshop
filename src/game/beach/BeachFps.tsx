import { useEffect, useRef } from "react";
import { fps } from "../fps";
import styles from "./WeatherControl.module.css";

/** Display the actual WebGL draw cadence, not the browser's display refresh. */
export function BeachFps({ fishing = false }: { fishing?: boolean }) {
  const value = useRef<HTMLElement>(null);
  useEffect(() => {
    const timer = window.setInterval(() => {
      if (value.current) value.current.textContent = fps.value > 0 ? Math.round(fps.value) + " FPS" : "– FPS";
    }, 500);
    return () => window.clearInterval(timer);
  }, []);
  return <span ref={value} className={styles.fps} data-beach-fps={fishing ? "fishing" : "world"}
    title="Frame 3D per detik · mode diam memang merender lebih sedikit">– FPS</span>;
}
