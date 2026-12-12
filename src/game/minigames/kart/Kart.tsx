"use client";

import { useCallback, useEffect, useRef, useState, type PointerEvent } from "react";
import { useSettings } from "../../../store/settingsStore";
import { useGameStore } from "../../../store/gameStore";
import { Icon } from "../../../ui/Icon";
import { KartAudio } from "./audio";
import { Circuit } from "./Circuit";
import { loadBuild, models, saveBuild, type Build } from "./garage";
import { GaragePanel } from "./GaragePanel";
import { begin, controls, formatTime, IMPACT_TIME, lap, newRace, NOS_TICKS, setControl, togglePause, type Controls, type Race } from "./race";
import { LAPS, LENGTH, sample } from "./track";
import styles from "./Kart.module.css";

const RECORD = "workshop-omen:turbo-tabrak:best-v1";
const KEY: Record<string, keyof Controls> = {
  ShiftLeft: "nos", ShiftRight: "nos",
  ArrowUp: "gas", KeyW: "gas", ArrowDown: "brake", KeyS: "brake",
  ArrowLeft: "left", KeyA: "left", ArrowRight: "right", KeyD: "right", Space: "pulse",
};
const path = Array.from({ length: 80 }, (_, i) => {
  const p = sample(i * LENGTH / 80);
  return (i ? "L" : "M") + p.x.toFixed(1) + " " + p.z.toFixed(1);
}).join("") + "Z";

function bestTime() {
  try {
    const time = Number(globalThis.localStorage?.getItem(RECORD) ?? globalThis.localStorage?.getItem("workshop-omen:bumper-senja:best-v1"));
    return time > 0 && Number.isFinite(time) ? time : 0;
  } catch {
    return 0;
  }
}

function snapshot(race: Race) {
  const { you, omen } = race;
  return {
    phase: race.phase, lap: lap(you), place: you.distance >= omen.distance ? 1 : 2,
    time: race.time, speed: Math.round(you.speed * 3.6), signal: Math.ceil(race.countdown),
    message: race.messageUntil > race.time ? race.message : "",
    nos: Math.ceil(you.nos * 100 / NOS_TICKS), firing: you.nitro,
    impact: race.impact && race.time - race.impact.at < IMPACT_TIME ? race.impact : null,
    charged: you.charged, boost: you.boost > 0, winner: race.winner, bumps: you.bumps,
    bestLap: race.bestLap, player: sample(you.distance), rival: sample(omen.distance),
  };
}

function MiniMap({ state }: { state: ReturnType<typeof snapshot> }) {
  return (
    <svg className={styles.map} viewBox="-54 -54 116 108" aria-label="Peta lintasan: kamu hijau, Omen ungu" role="img">
      <path d={path} stroke="#231831" strokeWidth={10} fill="none" />
      <path d={path} stroke="#fce1d1" strokeOpacity={0.68} strokeWidth={4} fill="none" />
      <path d="M-50 10h16" stroke="#ffb363" strokeWidth={3} />
      <circle cx={state.rival.x} cy={state.rival.z} r={5} fill="#bb83ff" stroke="#362045" strokeWidth={1.6} />
      <circle cx={state.player.x} cy={state.player.z} r={5.5} fill="#57f0d3" stroke="#143037" strokeWidth={1.6} />
    </svg>
  );
}

function Control({ command, label, input, children, enabled = true }: {
  command: keyof Controls; label: string; input: Controls; children: React.ReactNode; enabled?: boolean;
}) {
  const release = (event: PointerEvent<HTMLButtonElement>) => {
    if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
    setControl(input, command, false);
    delete event.currentTarget.dataset.held;
  };
  return (
    <button type="button" aria-label={label} className={styles[command]} disabled={!enabled}
      onPointerDown={(event) => {
        event.preventDefault();
        event.currentTarget.setPointerCapture(event.pointerId);
        event.currentTarget.dataset.held = "true";
        setControl(input, command, true);
      }}
      onLostPointerCapture={release} onPointerCancel={release} onPointerUp={release}
      onContextMenu={(event) => event.preventDefault()}
      onClick={(event) => { if (command === "pulse" && event.detail === 0) setControl(input, "pulse", true); }}
    >{children}</button>
  );
}

function SpeedLines() {
  return (
    <svg className={styles.speedLines} viewBox="0 0 1000 600" preserveAspectRatio="none" aria-hidden="true">
      <path fill="currentColor" d="M0 50l185 93L0 64zM0 92l95 47L0 99zM0 183l232 56L0 192zM0 235l142 19L0 240zM0 364l96-13L0 371zM0 387l224-40L0 404zM0 489l156-59L0 498zM0 552l243-123L0 563zM67 600l136-93L78 600z" />
      <path fill="currentColor" d="M1000 88L834 158l166-81zM1000 160L823 212l177-61zM1000 189L891 214l109-31zM1000 288L839 290l161-9zM1000 349L786 323l214 14zM1000 421L876 390l124 23zM1000 520L810 436l190 70zM956 600L753 459l217 141zM885 600L764 504l133 96z" />
    </svg>
  );
}

export default function Kart({ onExit, audioEnabled = false }: { onExit: () => void; audioEnabled?: boolean }) {
  const [race] = useState(newRace);
  const [input] = useState(controls);
  const [state, setState] = useState(() => snapshot(race));
  const [best, setBest] = useState(bestTime);
  const [build, setBuild] = useState(loadBuild);
  const [draft, setDraft] = useState<Build | null>(null);
  const [angle, setAngle] = useState(0);
  const [sound] = useState(() => new KartAudio());
  const [enabled, setEnabled] = useState(audioEnabled);
  const [lost, setLost] = useState(false);
  const root = useRef<HTMLElement>(null);
  const cue = useRef(0);
  const firing = useRef(false);
  const lastPaint = useRef(-1);
  const resolution = useSettings((s) => s.graphics.resolution);
  const reduced = useGameStore((s) => s.reducedMotion);
  const active = state.phase === "racing" || state.phase === "countdown";
  const garage = !!draft && !lost;
  const shown = draft ?? build;
  const openGarage = () => {
    setAngle(0);
    setDraft(build);
  };
  const apply = () => {
    if (!draft) return;
    setBuild(draft);
    saveBuild(draft);
    setDraft(null);
  };

  const update = useCallback(() => {
    const event = cue.current !== race.cueId;
    if (event) {
      cue.current = race.cueId;
      if (race.winner === "you") {
        setBest((previous) => {
          if (previous > 0 && previous <= race.time) return previous;
          try { globalThis.localStorage?.setItem(RECORD, String(race.time)); } catch { /* optional */ }
          return race.time;
        });
      }
    }
    if (event || firing.current !== race.you.nitro || Math.abs(lastPaint.current - race.time) >= 0.075) {
      firing.current = race.you.nitro;
      sound.sync(race);
      lastPaint.current = race.time;
      setState(snapshot(race));
    }
  }, [race, sound]);

  const reset = useCallback(() => {
    Object.assign(input, controls());
    begin(race);
    if (enabled) void sound.start(race).then(setEnabled);
    update();
    root.current?.focus();
  }, [input, race, update, enabled, sound]);

  const pause = useCallback(() => {
    Object.assign(input, controls());
    togglePause(race);
    if (race.phase === "paused") sound.suspend();
    else if (enabled) void sound.start(race).then(setEnabled);
    setState(snapshot(race));
    root.current?.focus();
  }, [input, race, sound, enabled]);

  const loseContext = useCallback(() => {
    if (race.phase === "countdown" || race.phase === "racing") pause();
    setLost(true);
  }, [pause, race]);

  useEffect(() => {
    if (garage) root.current?.querySelector<HTMLElement>("[data-garage]")?.focus();
    else root.current?.focus();
    const down = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey || lost) return;
      const code = event.code;
      if (garage) {
        if (code === "Escape") {
          event.preventDefault();
          setDraft(null);
        }
        return;
      }
      if (event.target instanceof HTMLButtonElement && (code === "Space" || code === "Enter")) return;
      if (code === "Escape" || code === "KeyP") {
        if (event.repeat) return;
        event.preventDefault();
        if (race.phase === "ready" || race.phase === "finish") {
          if (code === "Escape") onExit();
        } else pause();
      } else if (code === "Enter" || code === "KeyR") {
        if (event.repeat) return;
        if (race.phase === "ready" || race.phase === "finish" || (race.phase === "paused" && code === "KeyR")) reset();
        else if (race.phase === "paused") pause();
      } else if (KEY[code] && (race.phase === "racing" || race.phase === "countdown")) {
        event.preventDefault();
        if (code !== "Space" || !event.repeat) setControl(input, KEY[code], true);
      }
    };
    const up = (event: KeyboardEvent) => {
      const action = KEY[event.code];
      if (action && !(action === "nos" && event.shiftKey)) setControl(input, action, false);
    };
    const away = () => {
      if (race.phase === "racing" || race.phase === "countdown") pause();
      else sound.suspend();
    };
    const visibility = () => { if (document.hidden) away(); };
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    window.addEventListener("blur", away);
    document.addEventListener("visibilitychange", visibility);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
      window.removeEventListener("blur", away);
      document.removeEventListener("visibilitychange", visibility);
    };
  }, [input, race, onExit, lost, reset, pause, sound, garage]);

  useEffect(() => () => sound.close(), [sound]);

  return (
    <main className={styles.race} data-reduced={reduced} data-model={shown.model} data-paint={shown.paint} data-rim={shown.rim} ref={root} tabIndex={-1} aria-label="Turbo Tabrak">
      <div className={styles.scene}>
        {!lost && <Circuit build={shown} inspection={garage ? angle * Math.PI / 180 : null} race={race} keys={input} reduced={reduced} onStep={update} running={active} resolution={resolution} onLost={loseContext} />}
      </div>
      {garage && <GaragePanel build={draft} change={setDraft} angle={angle} rotate={setAngle}
        apply={apply} cancel={() => setDraft(null)} />}
      {!garage && <div className={styles.top}>
        <button type="button" className={styles.back} onClick={onExit} aria-label="Kembali ke Arcade">
          <span aria-hidden="true">←</span> <span>Arcade</span>
        </button>
        <div className={styles.tools}>
          <button type="button" aria-label={enabled ? "Matikan suara" : "Nyalakan suara"} aria-pressed={enabled}
            onClick={async () => {
              if (enabled) { sound.close(); setEnabled(false); }
              else { const ok = await sound.start(race); setEnabled(ok); if (ok) sound.play("pickup"); }
              root.current?.focus();
            }}>
            <Icon name={enabled ? "sound" : "mute"} />
          </button>
          {active && <button type="button" aria-label="Jeda balapan" onClick={pause}>
            <svg width="19" height="19" viewBox="0 0 18 18" fill="currentColor" aria-hidden="true">
              <rect x="3" y="2" width="4" height="14" rx="1.5" /><rect x="11" y="2" width="4" height="14" rx="1.5" />
            </svg>
          </button>}
        </div>
      </div>}
      {state.phase === "ready" && !garage && !lost && <section className={styles.intro}>
        <div className={styles.title}>
          <span className={styles.kicker}><i /> Duel di tepi laut</span>
          <h1>Turbo <em>Tabrak</em></h1>
          <p>Kalahkan Omen dalam tiga putaran. Tahan NOS untuk melesat. Ambil kristal untuk mendorong Omen dengan Pulse.</p>
        </div>
        <div className={styles.startBlock}>
          {best > 0 && <p className={styles.record}>Rekor kemenangan · {formatTime(best)}</p>}
          <div className={styles.actions}>
            <button type="button" className={styles.primary} onClick={reset}>Mulai balapan <Icon name="arrow" size={22} /></button>
            <button type="button" className={styles.garageButton} aria-label="Garasi" onClick={openGarage}>
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M4 10 6 5h12l2 5 2 2v7h-3v-2H5v2H2v-7zM4 10h16M6 13h2m8 0h2" />
              </svg>
              <span>Garasi<small>{models[build.model].name}</small></span>
            </button>
          </div>
          <p className={styles.keys}><kbd>W</kbd> Gas <kbd>A</kbd><kbd>D</kbd> Setir <kbd>S</kbd> Rem <kbd>Shift</kbd> NOS <kbd>Spasi</kbd> Pulse</p>
          <p className={styles.touchHelp}>Tahan Gas atau NOS sambil menyetir dengan tombol arah.</p>
        </div>
      </section>}
      {active && !lost && <>
        {!reduced && (state.firing || state.boost) && <SpeedLines />}
        {state.impact && <div key={state.impact.at} className={styles.impact} data-word={state.impact.word}
          style={{ left: state.impact.screenX * 100 + "%", top: state.impact.screenY * 100 + "%" }} aria-hidden="true">
          <strong>{state.impact.word}</strong>
        </div>}
        <div className={styles.stats}>
          <div className={styles.rank}><strong>{state.place}</strong>/2</div>
          <div><span>Putaran {state.lap}/{LAPS}</span><b>{formatTime(state.time)}</b></div>
        </div>
        <MiniMap state={state} />
        <div aria-live="polite" className={styles.feedback}>
          {state.phase === "countdown" ? <strong>{state.signal}</strong> : state.message ? <b>{state.message}</b> : null}
        </div>
        <div className={styles.meter} data-active={state.boost || state.firing}>
          <div className={styles.speed}><strong>{state.speed}</strong><span>km/j</span></div>
          <div className={styles.fuel} role="progressbar" aria-label="Cadangan NOS"
            aria-valuenow={state.nos} aria-valuemin={0} aria-valuemax={100} data-empty={!state.nos}>
            <span>NOS <kbd>Shift</kbd> <b>{state.nos}%</b></span>
            <i><i style={{ transform: "scaleX(" + state.nos / 100 + ")" }} /></i>
          </div>
        </div>
        <div className={styles.desktop}>
          <span><kbd>W</kbd> Gas <kbd>A</kbd><kbd>D</kbd> Setir <kbd>S</kbd> Rem</span>
          <span className={styles.charge} data-active={state.charged}><Icon name="crystal" size={17} /> {state.charged ? "Pulse siap" : "Cari kristal"} <kbd>Spasi</kbd></span>
        </div>
        <div className={styles.touch}>
          <div>
            <Control command="pulse" label="Pakai Pulse" input={input} enabled={state.charged}><Icon name="crystal" size={18} /> Pulse</Control>
            <Control command="left" label="Belok kiri" input={input}><span aria-hidden="true">←</span></Control>
            <Control command="right" label="Belok kanan" input={input}><span aria-hidden="true">→</span></Control>
          </div>
          <div>
            <Control command="nos" label="Tahan NOS" input={input} enabled={state.nos > 0}>
              <svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true" fill="currentColor">
                <path d="M3 2h6l5 8-5 8H3l5-8zm8 0h4l5 8-5 8h-4l5-8z"/>
              </svg> NOS
            </Control>
            <Control command="brake" label="Rem" input={input}>Rem</Control>
            <Control command="gas" label="Gas" input={input}>Gas</Control>
          </div>
        </div>
      </>}
      {!garage && (lost || state.phase === "paused" || state.phase === "finish") && <div className={styles.shade}>
        <section className={styles.panel}>
          <span className={styles.kicker}><i /> Turbo Tabrak</span>
          <h2>{lost ? "Tampilan 3D terputus" : state.phase === "paused" ? "Jeda balapan" : state.winner === "you" ? "Kamu juara!" : "Omen menang!"}</h2>
          {!lost && <>
            <p>{state.phase === "paused" ? "Putaran " + state.lap + "/" + LAPS + " · " : "Waktu balapan · "}{formatTime(state.time)}</p>
            {state.phase === "finish" && <p>{state.bumps} senggolan{state.bestLap > 0 ? " · Lap terbaik " + formatTime(state.bestLap) : ""}</p>}
            {state.phase === "paused" && <button type="button" className={styles.primary} onClick={pause}>Lanjutkan</button>}
            <button type="button" className={state.phase === "finish" ? styles.primary : styles.secondary} onClick={reset}>Balap lagi</button>
            {state.phase === "finish" && <button type="button" aria-label="Garasi" className={styles.secondary} onClick={openGarage}>Garasi · {models[build.model].name}</button>}
          </>}
          <button type="button" className={styles.secondary} onClick={onExit}>Kembali ke Arcade</button>
        </section>
      </div>}
    </main>
  );
}
