"use client";

import { lazy, Suspense, useCallback, useEffect, useRef, useState } from "react";
import { useGameStore } from "@/store/gameStore";
import { useSettings } from "@/store/settingsStore";
import { Icon } from "@/ui/Icon";
import { Dialog } from "@/ui/Dialog";
import { enableAudioFromGesture, muteAudio } from "../audio/AudioHelper";
import { disableAudio, enableAudio, setVolumes, sfx } from "../audio/sound";
import { BeachScene } from "./BeachScene";
import { BeachFps } from "./BeachFps";
import { BeachStick, FishingLook, Recenter, useTouchLook } from "./TouchControls";
import { BoatControls } from "./BoatControls";
import { bluewaterZ, SeaBoat, type BoatMode, type BoatTransfer } from "./seaBoat";
import { BeachWalk, destinations, nearby, stationFor, spotFor, type Station } from "./navigation";
import { spots, type SpotId } from "./spots";
import { defaultFishingPose } from "./fishing/pose";
import { useBeachPointer } from "./useBeachPointer";
import { playShore, playOars, playWeather, thunderCue } from "./shoreAudio";
import { WeatherControl } from "./WeatherControl";
import { beachProfile, readBeachSettings, saveBeachSettings, sanitizeBeachSettings, type BeachTuning } from "./beachSettings";
import { readWeather, saveWeather, weatherFocusSelector, type WeatherMode } from "./weather";
import styles from "./Beach.module.css";

const Fishing = lazy(() => import("./fishing/Fishing"));
const stations = ["shop", "fish", "fire", "cove", "reef", "boat"] as const;
const labels = {
  shop: { name: "Kedai Pancing", compact: "Kedai", action: "Belanja", location: "kedai Pak Ranu" },
  fish: { name: spots.pier.name, compact: "Dermaga", action: "Mancing", location: spots.pier.name },
  fire: { name: "Api unggun", compact: "Api", action: "Duduk", location: "api unggun" },
  cove: { name: spots.cove.name, compact: "Teluk", action: "Mancing", location: spots.cove.name },
  reef: { name: spots.reef.name, compact: "Karang", action: "Mancing", location: spots.reef.name },
  boat: { name: "Dermaga Perahu", compact: "Perahu", action: "Naik", location: "dermaga perahu" },
};
const movement = new Set(["KeyW", "KeyA", "KeyS", "KeyD", "ArrowUp", "ArrowLeft", "ArrowDown", "ArrowRight", "ShiftLeft", "ShiftRight"]);

function Mark({ spot }: { spot: Station }) {
  const paths = {
    shop: "M3 10h18l-2-6H5l-2 6zm2 0v10h14V10m-10 10v-6h6v6m-6-10 1-6m5 6-1-6",
    fish: "M3 12c4.5-7 11-7 15 0-4 7-10.5 7-15 0Zm15 0 4-4v8l-4-4Zm-11-1h.1M11 7q-3 5 0 10",
    cove: "M8 3a8 8 0 0 0 11 11A8.5 8.5 0 1 1 8 3zm9-1v6m-3-3h6M3 21q2-2 5 0t5 0 5 0 4 0",
    reef: "M12 21V6m-3-3q0 3 3 3t3-3M4 7v3a4 4 0 0 0 4 4h4m-5-5v4m5 4h4a4 4 0 0 0 4-4V9m-4 3v5M7 21h10",
    boat: "M2 15l2 5h15l3-5H2zm4 0V9h9l2 6M10 9V5h5m-13 17c2-1 3-1 5 0m10 0c2-1 3-1 5 0",
    fire: "M11 21a8 8 0 0 1-6-11q1 3 3 3c-1-5 5-6 3-11 6 3 4 7 5 9 2-1 2-3 2-3 5 9-1 13-5 13 3-3-1-5-1-7-1 2-4 4-1 7Z",
  };
  return <svg viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor" strokeWidth="1.8"
    strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={paths[spot]} /></svg>;
}

export default function Beach({ onExit, audioEnabled = false }: { onExit: () => void; audioEnabled?: boolean }) {
  const [walk] = useState(() => new BeachWalk());
  const [boat] = useState(() => new SeaBoat());
  const [water, setWater] = useState<{mode: BoatMode; ready: boolean; boarding?: boolean; transfer?: BoatTransfer}>({mode:"ashore",ready:false});
  const onBoatUpdate = useCallback((mode: BoatMode, ready: boolean, transfer?:BoatTransfer) =>
    setWater({mode,ready,transfer,boarding:transfer==="turning"}), []);
  const aboard = water.mode !== "ashore";
  const [weather, setWeather] = useState(readWeather);
  const [tuning, setTuning] = useState(readBeachSettings);
  const workshopGraphics = useSettings(s => s.graphics);
  const profile = beachProfile(tuning, workshopGraphics);
  const tune = (changes: Partial<BeachTuning>) => setTuning(previous => sanitizeBeachSettings({ ...previous, ...changes }));
  useEffect(() => saveBeachSettings(tuning), [tuning]);
  const chooseWeather = (mode: WeatherMode) => { setWeather(mode); saveWeather(mode); };
  const [pauseOpen,setPauseOpen] = useState(false);
  const [panel, setPanel] = useState<Exclude<Station, "fire" | "boat"> | "offshore" | "bluewater" | null>(null);
  const pauseBeach = useCallback(() => {
    walk.stop(); boat.stop(); setPauseOpen(true);
  },[boat,walk]);
  const [inspection, setInspection] = useState<"merchant" | "kiosk" | null>(null);
  const closeInspection = useCallback(() => setInspection(null), []);
  const inspecting = inspection !== null;
  const inspectShop = useCallback(() => setInspection("merchant"), []);
  useEffect(() => {
    if (!inspecting) return;
    document.querySelector<HTMLButtonElement>('[data-shop-inspect="back"]')?.focus({ preventScroll: true });
    const keydown = (e: KeyboardEvent) => {
      if (e.code === "Escape") { e.preventDefault(); closeInspection(); }
    };
    window.addEventListener("keydown", keydown);
    return () => window.removeEventListener("keydown", keydown);
  }, [inspecting, closeInspection]);
  const [fishing, showStage] = useState(false);
  const live = useRef(defaultFishingPose());
  const currentSpot = panel === "offshore" || panel === "bluewater" ? panel : spotFor(panel);
  const stage = Boolean(currentSpot && fishing);
  const openOffshore = useCallback(() => {
    if (!boat.anchor()) return;
    setWater({mode:"anchored",ready:false});
    walk.stop();
    walk.faceSea();
    setPanel(boat.z <= bluewaterZ ? "bluewater" : "offshore");
    sfx("click");
  },[boat,walk]);
  const dock = useCallback(() => {
    if (!boat.returnToPier()) return;
    walk.stop();
    setWater({mode:"returning",ready:false});
    sfx("click");
  },[boat,walk]);
  const [hud, setHud] = useState<{ near: Station | null; target: Station | null; seated: boolean }>({
    near: null, target: null, seated: false,
  });
  const [hidden, setHidden] = useState(false);
  const sound = useGameStore(s => s.audioEnabled);
  const showFps = profile.showFps;
  const root = useRef<HTMLElement>(null);
  const lastOpened = useRef<Station | null>(null);
  const update = useCallback((near: Station | null, target: Station | null, seated: boolean) => {
    setHud({ near, target, seated });
  }, []);

  const arrive = useCallback((id: Station) => {
    walk.stop();
    if (id === "fire") {
      sfx("sit");
      return;
    }
    if (id === "boat") {
      lastOpened.current = id;
      if (!boat.board()) return;
      walk.faceSea();
      setWater({mode:"driving",ready:false,boarding:true});
      sfx("click");
      return;
    }
    lastOpened.current = id;
    walk.faceSea();
    setPanel(id);
    sfx("click");
  }, [boat, walk]);

  const choose = useCallback((id: Station) => {
    if (panel || aboard) return;
    if (id === "fire" && walk.seated) {
      walk.stand();
    } else if (id === "shop" && nearby(walk) === id) {
      arrive(id);
    } else {
      walk.go(destinations[id], id);
      sfx("click");
    }
  }, [aboard, arrive, panel, walk]);

  const close = useCallback(() => {
    walk.faceSea();
    setPanel(null);
    setInspection(null);
    showStage(false);
    live.current = defaultFishingPose();
    if (boat.mode === "anchored") {
      boat.liftAnchor();
      setWater({mode:"driving",ready:true});
    }
  }, [boat,walk]);
  const travel = useCallback((spot: SpotId) => {
    close();
    const id = stationFor(spot);
    walk.go(destinations[id], id);
  }, [close, walk]);
  const look = useTouchLook(walk, panel || hidden || pauseOpen ? "off" : aboard ? "boat" : "walk");
  const pointer = useBeachPointer(walk, hidden || pauseOpen || (panel && !stage) ? "off" : stage ? "fishing" : aboard ? "boat" : "beach", choose);
  const escapeGuard = pointer.escapeGuard;

  useEffect(() => {
    if (panel || pauseOpen) return;
    const button = lastOpened.current && root.current?.querySelector<HTMLButtonElement>(`[data-beach-go="${lastOpened.current}"]`);
    (button || root.current)?.focus({ preventScroll: true });
    function keydown(event: KeyboardEvent) {
      if (event.altKey || event.ctrlKey || event.metaKey || event.isComposing ||
        (event.code !== "Escape" && event.target instanceof Element && event.target.closest(weatherFocusSelector))) return;
      const { code } = event;
      if (code === "Escape") {
        if (!event.repeat && !event.defaultPrevented && !escapeGuard()) { event.preventDefault(); pauseBeach(); }
        return;
      }
      if (movement.has(code)) {
        if (!code.startsWith("Shift")) event.preventDefault();
        walk.keys.add(code);
      } else if (!event.repeat) {
        if (aboard) {
          if (code === "KeyE") { event.preventDefault(); openOffshore(); }
          return;
        }
        const id = code === "KeyE" ? nearby(walk) : stations[["Digit1", "Digit2", "Digit3", "Digit4", "Digit5", "Digit6"].indexOf(code)];
        if (id) {
          event.preventDefault();
          choose(id);
        }
      }
    }
    function keyup(event: KeyboardEvent) { walk.keys.delete(event.code); }
    function blur() { walk.stop(); boat.stop(); }
    window.addEventListener("keydown", keydown);
    window.addEventListener("keyup", keyup);
    window.addEventListener("blur", blur);
    return () => {
      window.removeEventListener("keydown", keydown);
      window.removeEventListener("keyup", keyup);
      window.removeEventListener("blur", blur);
      walk.stop();
    };
  }, [aboard, boat, choose, escapeGuard, openOffshore, panel, pauseBeach, pauseOpen, walk]);

  useEffect(() => {
    setVolumes(useSettings.getState().audio);
    if (audioEnabled) void enableAudioFromGesture({ respectMute: true });
    function visibility() {
      setHidden(document.hidden);
      if (document.hidden) {
        walk.stop();
        boat.stop();
        void disableAudio();
      } else if (useGameStore.getState().audioEnabled) void enableAudio();
    }
    document.addEventListener("visibilitychange", visibility);
    return () => document.removeEventListener("visibilitychange", visibility);
  }, [audioEnabled, boat, walk]);
  const mutedByPanel = Boolean(panel);
  useEffect(() => {
    if (sound && !hidden) return playShore(walk, mutedByPanel);
  }, [sound, hidden, mutedByPanel, walk]);
  useEffect(() => {
    if (sound && !hidden) return playWeather(weather, mutedByPanel && !stage);
  }, [sound, hidden, mutedByPanel, stage, weather]);

  useEffect(() => {
    if (sound && !hidden && !pauseOpen && (water.mode === "driving" || water.mode === "returning")) return playOars(boat);
  },[boat,hidden,pauseOpen,sound,water.mode]);

  const hint = hud.seated ? "Hangat di sini. Jalan lagi untuk berdiri."
    : hud.target ? `Menuju ${labels[hud.target].location}…`
    : hud.near ? labels[hud.near].action + " di " + labels[hud.near].location
    : pointer.locked ? "Arahkan mouse · M atau Esc untuk melepas"
    : "Ketuk pasir untuk berjalan atau pilih tujuan.";

  return <>
    <main className={styles.beach} tabIndex={-1} aria-label="Pantai Bara" ref={root}
      data-beach="" data-weather-mode={weather} data-wind={tuning.wind} data-beach-preset={profile.quality} data-locked={pointer.locked} data-beach-spot={currentSpot} data-boat-mode={water.mode} data-boat-boarding={Boolean(water.boarding)} data-boat-transfer={water.transfer} data-boat-ready={water.ready} data-beach-paused={pauseOpen} data-beach-near={hud.near || ""} data-beach-seated={hud.seated} inert={Boolean(panel) && !inspection}>
      <div className={styles.world} {...look}>
        <BeachScene walk={walk} boat={boat} aboard={aboard} onBoatUpdate={onBoatUpdate} weather={weather} tuning={tuning} inspection={inspection} onThunder={thunderCue} paused={Boolean(panel && !stage && !inspection) || hidden || pauseOpen}
          live={stage ? live : undefined} locked={pointer.locked} onPick={choose} onChange={update} onArrive={arrive} />
      </div>
      {inspection && <div className={styles.inspectTools} aria-label="Lihat kedai dari dekat">
        <button type="button" data-shop-inspect="back" onClick={closeInspection}>← Belanja lagi</button>
        <div>
          <button type="button" data-shop-inspect="merchant" aria-pressed={inspection === "merchant"} onClick={() => setInspection("merchant")}>Pak Ranu</button>
          <button type="button" data-shop-inspect="kiosk" aria-pressed={inspection === "kiosk"} onClick={() => setInspection("kiosk")}>Kios</button>
        </div>
      </div>}
      {!panel && <><header className={styles.header}>
        <button type="button" className={styles.back} aria-label="Kembali ke Arcade" onClick={onExit} data-beach-exit="">
          <span aria-hidden="true">←</span> Arcade
        </button>
        <h1>Pantai Bara</h1>
        <div className={styles.tools}>
          {pointer.control}
          <button type="button" className={styles.sound} data-beach-pause="" onClick={pauseBeach} aria-label="Jeda Pantai Bara" title="Jeda · Esc">Ⅱ</button>
          <button type="button" className={styles.sound} aria-pressed={sound} aria-label={sound ? "Matikan suara" : "Nyalakan suara"}
          onClick={() => void (sound ? muteAudio() : enableAudioFromGesture())}>
            <Icon name={sound ? "sound" : "mute"} />
          </button>
        </div>
      </header>
      {!pointer.locked && <WeatherControl mode={weather} change={chooseWeather} tuning={tuning} tune={tune} />}
      {showFps && <BeachFps />}
      {aboard ? <BoatControls transfer={water.transfer} walk={walk} boat={boat} boarding={Boolean(water.boarding)} mode={water.mode} ready={water.ready} fish={openOffshore} dock={dock} /> : <div className={styles.navigation}>
        <BeachStick axes={walk.stick} mode="walk" />
        <Recenter walk={walk} />
        <div className={styles.hint} role="status">
          {!hud.target && !hud.seated && <kbd>{hud.near ? "E" : "WASD"}</kbd>}
          {hud.seated || hud.target || hud.near ? hint : <><span className={styles.desktopHint}>{hint}</span><span className={styles.touchHint}>Stik untuk gerak · geser layar untuk melihat</span></>}
        </div>
        <nav aria-label="Tujuan pantai">
          {stations.map((id, i) =>
            <button key={id} type="button" data-beach-go={id} data-near={hud.near === id} data-moving={hud.target === id}
              aria-label={id === "fire" && hud.seated ? "Berdiri" : `${labels[id].name} · ${labels[id].action}`}
              onClick={() => choose(id)}>
              <Mark spot={id} />
              {id === "fire" && hud.seated ? <span>Berdiri</span> : hud.near === id ? <span>{labels[id].action}</span>
                : <><span className={styles.full}>{labels[id].name}</span><span className={styles.compact}>{labels[id].compact}</span></>}
              <kbd>{i + 1}</kbd>
            </button>)}
        </nav>
      </div>}</>}
    </main>
    {pauseOpen && <Dialog title="Pantai Bara dijeda" subtitle="Arcade Senja" onClose={()=>setPauseOpen(false)}>
      <p className="settings-note">Posisi Omen dan perahu tetap sama saat dilanjutkan.</p>
      <div className="settings-actions">
        <button type="button" className="pill-button" data-beach-resume="" onClick={()=>setPauseOpen(false)}>Lanjutkan</button>
        <button type="button" className="pill-button ghost" onClick={onExit}>Keluar ke Arcade</button>
      </div>
    </Dialog>}
    {panel && !inspection && <Suspense fallback={<div className={styles.loading} role="status">
      Menyiapkan alat pancing…
      <button type="button" onClick={close}>Kembali</button>
    </div>}>
      <Fishing lookControl={<FishingLook walk={walk} />} initialView={panel === "shop" ? "shop" : "fish"} onClose={close}
        spot={currentSpot} onInspect={panel === "shop" ? inspectShop : undefined} onTravel={aboard ? undefined : travel} live={live} onStageChange={showStage} lockControl={pointer.control}
        fpsControl={showFps && <BeachFps fishing />} weatherControl={!pointer.locked && <WeatherControl mode={weather} change={chooseWeather} tuning={tuning} tune={tune} inFishing />} />
    </Suspense>}
  </>;
}
