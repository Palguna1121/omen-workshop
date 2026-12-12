import { useEffect, useId, useRef, useState } from "react";
import { weatherLabels, type WeatherMode } from "./weather";
import { beachDefaults, qualityLabels, windLabel, type BeachTuning } from "./beachSettings";
import { DisplaySettings } from "@/ui/AppDisplay";
import styles from "./WeatherControl.module.css";

const modes = ["clear", "rain", "storm"] as const;
const icons = {
  clear: "M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M19 5l-1.5 1.5m-11 11L5 19M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0Z",
  rain: "M4 13a3.5 3.5 0 1 1 1-6.8 5 5 0 0 1 9.7.8A3.5 3.5 0 1 1 18 13H4Zm3 3-1 2m5-2-2 4m6-4-1 2",
  storm: "M4 13a3.5 3.5 0 1 1 1-6.8 5 5 0 0 1 9.7.8A3.5 3.5 0 1 1 18 13h-4m-6 0H4m8-2-3 7h4l-1 4 5-7h-4l2-4",
};
function Mark({ mode }: { mode: WeatherMode }) {
  return <svg aria-hidden="true" width="19" height="19" viewBox="0 0 24 24" fill="none"
    stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round">
    <path d={icons[mode]} />
  </svg>;
}

export function WeatherControl({ mode, change, tuning, tune, inFishing = false }: {
  mode: WeatherMode; change: (mode: WeatherMode) => void;
  tuning: BeachTuning; tune: (options: Partial<BeachTuning>) => void; inFishing?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [view, setView] = useState<"weather" | "graphics" | "display">("weather");
  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const optionsId = useId();
  useEffect(() => {
    if (!open) return;
    const dismiss = (event: PointerEvent) => {
      if (!(event.target instanceof Node && root.current?.contains(event.target))) setOpen(false);
    };
    document.addEventListener("pointerdown", dismiss);
    return () => document.removeEventListener("pointerdown", dismiss);
  }, [open]);
  return <div className={styles.weather} data-weather-control={inFishing ? "fishing" : "beach"} ref={root}
      onKeyDownCapture={e => {
        if (e.code === "Escape" && open) {
          e.preventDefault();
          e.stopPropagation();
          setOpen(false);
          button.current?.focus();
        }
      }}>
    <button ref={button} type="button" className={styles.trigger} data-weather-toggle=""
        aria-label={`Pengaturan pantai · ${weatherLabels[mode]}`} aria-expanded={open} aria-controls={open ? optionsId : undefined}
        onClick={() => setOpen(!open)}>
      <Mark mode={mode} /><span>Pengaturan</span>
    </button>
    {open && <section data-weather-panel="" className={styles.options} id={optionsId} aria-label="Pengaturan Pantai Bara">
      <header className={styles.heading}>
        <div><small>PANTAI BARA</small><strong>Pengaturan pantai</strong></div>
        <button type="button" data-beach-settings-close="" aria-label="Tutup pengaturan"
          onClick={() => { setOpen(false); button.current?.focus(); }}>×</button>
      </header>
      <div className={styles.tabs} aria-label="Bagian pengaturan">
        <button type="button" data-beach-settings-tab="weather" aria-pressed={view === "weather"} onClick={() => setView("weather")}>Cuaca</button>
        <button type="button" data-beach-settings-tab="graphics" aria-pressed={view === "graphics"} onClick={() => setView("graphics")}>Grafis</button>
        <button type="button" data-beach-settings-tab="display" aria-pressed={view === "display"} onClick={() => setView("display")}>Layar</button>
      </div>
      {view === "weather" ? <>
        <fieldset className={styles.field}>
          <legend>Kondisi langit</legend>
          <div className={styles.modes}>
            {modes.map(id => <button type="button" data-weather-option={id} aria-pressed={mode === id} key={id} onClick={() => change(id)}>
              <Mark mode={id} />{weatherLabels[id]}
            </button>)}
          </div>
        </fieldset>
        <label className={styles.range}>
          <span>Kekuatan angin <output>{windLabel(tuning.wind)} · {Math.round(tuning.wind * 100)}%</output></span>
          <input type="range" min={0} max={100} step={1} value={Math.round(tuning.wind * 100)}
            data-beach-wind="" onChange={e => tune({ wind: Number(e.target.value) / 100 })} />
        </label>
        <div className={styles.windStops}>
          {([["Tenang", 0], ["Sepoi", .35], ["Kencang", .65], ["Ganas", 1]] as const).map(([label, strength]) =>
            <button type="button" key={strength} data-wind-stop={String(strength)}
              aria-pressed={Math.abs(tuning.wind - strength) < .005} onClick={() => tune({ wind: strength })}>{label}</button>)}
        </div>
        <p>Angin mengubah ombak lepas dan riak, bukan waktu menyambar ikan.</p>
      </> : view === "display" ? <DisplaySettings /> : <>
        <label className={styles.setting}>Kualitas
          <select data-beach-quality="" value={tuning.quality}
            onChange={e => tune({ quality: e.target.value as BeachTuning["quality"], scale: null, rate: null, effects: null })}>
            {Object.entries(qualityLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
        </label>
        <label className={styles.setting}>Resolusi render
          <select data-beach-scale="" value={tuning.scale ?? ""} onChange={e => tune({ scale: e.target.value ? Number(e.target.value) : null })}>
            <option value="">Ikuti kualitas</option>
            {[.5, .65, .75, .9, 1, 1.15].map(n => <option key={n} value={n}>{Math.round(n * 100)}%</option>)}
          </select>
        </label>
        <label className={styles.setting}>Target saat aktif
          <select data-beach-rate="" value={tuning.rate ?? ""} onChange={e => tune({ rate: e.target.value === "30" ? 30 : e.target.value === "60" ? 60 : null })}>
            <option value="">Otomatis</option><option value="30">30 FPS</option><option value="60">60 FPS</option>
          </select>
        </label>
        <label className={styles.setting}>Efek tambahan
          <select data-beach-effects="" value={tuning.effects == null ? "" : Number(tuning.effects)}
              onChange={e => tune({ effects: e.target.value === "" ? null : e.target.value === "1" })}>
            <option value="">Ikuti kualitas</option><option value="1">Aktif</option><option value="0">Nonaktif</option>
          </select>
        </label>
        <label className={styles.setting}>Pengukur FPS
          <select data-beach-fps-setting="" value={tuning.showFps == null ? "" : Number(tuning.showFps)}
              onChange={e => tune({ showFps: e.target.value === "" ? null : e.target.value === "1" })}>
            <option value="">Ikuti Workshop</option><option value="1">Tampilkan</option><option value="0">Sembunyikan</option>
          </select>
        </label>
        <button type="button" className={styles.reset} onClick={() => tune({ ...beachDefaults, wind: tuning.wind })}>Reset grafis pantai</button>
        <p>Setelan ini tidak mengubah grafis Workshop. Saat diam, render diturunkan untuk hemat daya.</p>
      </>}
    </section>}
  </div>;
}
