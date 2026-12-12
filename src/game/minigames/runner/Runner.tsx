"use client";

import { memo, useCallback, useEffect, useRef, useState } from "react";
import { Canvas } from "@react-three/fiber";
import { useSettings } from "@/store/settingsStore";
import { useGameStore } from "@/store/gameStore";
import { Icon } from "@/ui/Icon";
import { ArcadeDisplay } from "../ArcadeDisplay";
import { enableAudioFromGesture, muteAudio } from "../../audio/AudioHelper";
import { setVolumes } from "../../audio/sound";
import { RunnerSound } from "./audio";
import { RunnerScene } from "./RunnerScene";
import { CHARGE, SPIKE_VALUE, Run, keyCommand, swipe, type Command, type Phase } from "./simulation";
import styles from "./Runner.module.css";

// Preserve the best score from before the mission got its new name.
const BEST_KEY = "workshop-omen:lintas-senja:best";
const commands: { key: Command; label: string; hint?: string }[] = [
  { key: "left", label: "Ke kiri" },
  { key: "right", label: "Ke kanan" },
  { key: "duck", label: "Merunduk", hint: "Tunduk" },
  { key: "jump", label: "Lompat", hint: "Lompat" },
];
const labels = {
  left: "← Geser kiri", right: "Geser kanan →", jump: "↑ Lompat", duck: "↓ Merunduk",
  shield: "Perisai siap!", saved: "Perisai menahan benturan!", clear: "Jalur aman",
};
const hints = {
  cargo: "Pindah lajur untuk menghindari tumpukan peti hijau.",
  hurdle: "Lompat saat mendekati palang jingga.",
  lintel: "Merunduk saat mendekati palang ungu.",
};

const impacts = {
  cargo: "Bahu membentur peti", hurdle: "Kaki tersangkut palang", lintel: "Kepala terbentur palang",
};

function SpikeMark() {
  return (
    <svg width="19" height="22" viewBox="0 0 20 24" aria-hidden="true" fill="currentColor">
      <path d="M7 1h6l1 2h1l1 2H4l1-2h1zm1 2h4l-.5-1h-3z" fillRule="evenodd" />
      <path d="M5.5 6h9v5.5h-9zm0 6.5h9V18h-9zM5 19h10l3 3v1H2v-1z" />
      <path d="M8 6v12" stroke="white" strokeWidth="1.5" />
      <path d="M12 6v12m-5 1-1.5 4m7.5-4 1.5 4" stroke="#102432" strokeWidth="1.4" />
    </svg>
  );
}

function readBest() {
  try {
    const value = Number(window.localStorage.getItem(BEST_KEY));
    return Number.isSafeInteger(value) && value >= 0 ? value : 0;
  } catch {
    return 0;
  }
}

function saveScore(score: number) {
  const best = Math.max(readBest(), score);
  try {
    window.localStorage.setItem(BEST_KEY, String(best));
  } catch {
    // Private browsing: the score remains available for this session.
  }
  return best;
}

function snapshot(run: Run) {
  return {
    phase: run.phase, score: run.score, spikes: run.spikes, distance: Math.floor(run.distance),
    cue: run.cue, shield: run.shield, hit: run.hit,
    resultsSide: run.phase === "over" ? (run.x < 0 ? "right" : "left") : undefined,
  };
}

const Stage = memo(function Stage({ run, phase, sound, enabled, onTick }: {
  run: Run; phase: Phase; sound: RunnerSound; enabled: boolean; onTick: () => void;
}) {
  const resolution = useSettings((state) => state.graphics.resolution);
  const low = useSettings((state) => state.graphics.preset === "low");
  const reduced = useGameStore((state) => state.reducedMotion);
  const [dpr] = useState(() => Math.min(globalThis.devicePixelRatio || 1, 1.4));
  return (
    <Canvas
      camera={{ fov: 51, near: 0.08, far: 120, position: [0, 3.12, 5.35] }}
      dpr={Math.max(0.5, dpr * resolution)}
      frameloop={phase === "running" || phase === "impact" ? "always" : "demand"}
      gl={{ antialias: !low, powerPreference: "high-performance" }}
      onCreated={({ gl }) => gl.domElement.setAttribute("aria-label", "Tiga lajur di dermaga Sektor 07")}
    >
      <RunnerScene run={run} phase={phase} sound={sound} enabled={enabled} reduced={reduced} onTick={onTick} />
    </Canvas>
  );
});

export default function Runner({ onExit, audioEnabled = false }: { onExit: () => void; audioEnabled?: boolean }) {
  const [run] = useState(() => new Run());
  const [hud, setHud] = useState(() => snapshot(run));
  const [best, setBest] = useState(readBest);
  const [newRecord, setNewRecord] = useState(false);
  const [sound] = useState(() => new RunnerSound());
  const [audio, setAudio] = useState(audioEnabled);
  const contextReady = useGameStore((state) => state.audioEnabled);
  useEffect(() => () => sound.stop(), [sound]);
  const root = useRef<HTMLElement>(null);
  const primary = useRef<HTMLButtonElement>(null);
  const gesture = useRef<{ x: number; y: number; id: number } | null>(null);
  const impact = hud.phase === "impact";
  const playing = hud.phase === "running" || impact;
  const ready = hud.phase === "ready";
  const paused = hud.phase === "paused";

  const update = useCallback(() => {
    const next = snapshot(run);
    setHud(next);
    if (next.phase === "over") {
      const record = saveScore(next.score);
      setNewRecord(next.score > best && next.score === record);
      setBest(Math.max(best, record));
    }
  }, [run, best]);
  const start = useCallback(() => {
    gesture.current = null;
    sound.restart();
    setVolumes(useSettings.getState().audio);
    if (audio) void enableAudioFromGesture({ respectMute: true });
    setNewRecord(false);
    run.start(Math.floor(Math.random() * 0x100000000));
    update();
  }, [run, update, sound, audio]);
  const pause = useCallback(() => {
    if (run.phase !== "running" && run.phase !== "impact") return;
    sound.stop();
    gesture.current = null;
    run.pause();
    update();
  }, [run, update, sound]);
  const resume = useCallback(() => {
    run.resume();
    update();
  }, [run, update]);
  const exit = useCallback(() => {
    sound.stop();
    if (run.score > best) saveScore(run.score);
    onExit();
  }, [run, best, onExit, sound]);
  const act = useCallback((command: Command) => {
    if (run.phase !== "running") return;
    const { target, air, duck } = run;
    run.act(command);
    if (run.target !== target || run.air !== air || run.duck !== duck) sound.command(command);
  }, [run, sound]);

  useEffect(() => {
    if (playing) root.current?.focus({ preventScroll: true });
    else primary.current?.focus({ preventScroll: true });
  }, [playing, hud.phase]);

  useEffect(() => {
    function keydown(event: KeyboardEvent) {
      if (event.ctrlKey || event.metaKey || event.altKey || event.isComposing) return;
      const { code } = event;
      if (code === "Escape" || code === "KeyP") {
        event.preventDefault();
        if (event.repeat) return;
        if (run.phase === "running" || run.phase === "impact") pause();
        else if (run.phase === "paused") resume();
        else if (code === "Escape") exit();
        return;
      }
      if ((code === "Space" || code === "Enter") && event.target instanceof HTMLButtonElement) {
        if (event.repeat) event.preventDefault();
        return;
      }
      if (run.phase === "impact") return;
      if (run.phase !== "running") {
        if ((code === "Space" || code === "Enter") && !event.repeat) {
          event.preventDefault();
          if (run.phase === "paused") resume();
          else start();
        }
        return;
      }
      const command = keyCommand(code);
      if (!command) return;
      event.preventDefault();
      if (!event.repeat) act(command);
    }
    function visibility() {
      if (document.hidden) pause();
    }
    window.addEventListener("keydown", keydown);
    window.addEventListener("blur", pause);
    window.addEventListener("pagehide", pause);
    document.addEventListener("visibilitychange", visibility);
    return () => {
      window.removeEventListener("keydown", keydown);
      window.removeEventListener("blur", pause);
      window.removeEventListener("pagehide", pause);
      document.removeEventListener("visibilitychange", visibility);
    };
  }, [run, act, pause, resume, start, exit]);

  const cancelGesture = ({ pointerId }: { pointerId: number }) => {
    if (gesture.current?.id === pointerId) gesture.current = null;
  };

  return (
    <main ref={root} className={styles.game} tabIndex={-1} aria-label="Operasi Bayangan" data-runner-phase={hud.phase} data-hit={hud.hit ?? undefined}>
      <div
        className={styles.stage}
        onPointerDown={(event) => {
          if (!playing || impact || gesture.current || event.button !== 0) return;
          event.currentTarget.setPointerCapture(event.pointerId);
          gesture.current = { x: event.clientX, y: event.clientY, id: event.pointerId };
          root.current?.focus({ preventScroll: true });
        }}
        onPointerMove={(event) => {
          const from = gesture.current;
          if (!from || from.id !== event.pointerId) return;
          const command = swipe(event.clientX - from.x, event.clientY - from.y);
          if (command) {
            gesture.current = null;
            act(command);
          }
        }}
        onPointerUp={(event) => {
          const from = gesture.current;
          if (!from || from.id !== event.pointerId) return;
          gesture.current = null;
          const command = swipe(event.clientX - from.x, event.clientY - from.y);
          if (command) act(command);
        }}
        onPointerCancel={cancelGesture}
        onLostPointerCapture={cancelGesture}
        onContextMenu={(event) => { if (playing) event.preventDefault(); }}
      >
        <Stage run={run} phase={hud.phase} sound={sound} enabled={audio && contextReady} onTick={update} />
      </div>
      <div className={styles.top}>
        <button type="button" className={styles.round} aria-label="Kembali ke Arcade" onClick={exit}>
          <span className={styles.reverse}><Icon name="arrow" size={21} /></span>
        </button>
        {playing && (
          <div className={styles.scoreboard}>
            <span>{hud.distance} <small>m</small></span>
            <span className={styles.spikes} aria-label={hud.spikes + " Spike"}><SpikeMark />{hud.spikes}</span>
            <span>{hud.score} <small>poin</small></span>
            <div className={styles.charge} aria-label={hud.shield ? "Perisai aktif" : "Isi perisai: " + (hud.spikes % CHARGE) + "/" + CHARGE}>
              <i style={{ width: (hud.shield ? 100 : (hud.spikes % CHARGE) * 100 / CHARGE) + "%" }} />
            </div>
          </div>
        )}
        <div className={styles.actions}>
          {(ready || paused) && <ArcadeDisplay className={styles.round} />}
          <button
            type="button" className={styles.round} aria-label={audio ? "Matikan suara" : "Nyalakan suara"}
            onClick={() => {
              setAudio(!audio);
              if (audio) sound.stop();
              else setVolumes(useSettings.getState().audio);
              void (audio ? muteAudio() : enableAudioFromGesture());
              if (playing) root.current?.focus({ preventScroll: true });
            }}
          >
            <Icon name={audio ? "sound" : "mute"} size={19} />
          </button>
          {playing && (
            <button type="button" className={styles.round} aria-label="Jeda" onClick={pause}>
              <svg width="20" height="20" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
                <rect x="4" y="3" width="4" height="14" rx="1" /><rect x="12" y="3" width="4" height="14" rx="1" />
              </svg>
            </button>
          )}
        </div>
      </div>
      {playing ? (
        <>
          {hud.cue && <div className={styles.cue} data-cue={hud.cue}>{labels[hud.cue]}</div>}
          {impact && hud.hit && <div role="status" className={styles.cue} data-cue="impact">{impacts[hud.hit]}</div>}
          <div className={styles.touch} role="group" aria-label="Kontrol lari" inert={impact}
            onContextMenu={(event) => event.preventDefault()}>
            {commands.map(({ key, label, hint }) => (
              <button
                type="button" key={key} aria-label={label} data-command={key} data-hint={hud.cue === key || undefined}
                onPointerDown={(event) => {
                  if (event.button !== 0) return;
                  event.preventDefault();
                  event.currentTarget.setPointerCapture(event.pointerId);
                  act(key);
                }}
                onClick={(event) => { if (event.detail === 0) act(key); }}
              >
                <Icon name="arrow" size={hint ? 25 : 32} />
                {hint && <small aria-hidden="true">{hint}</small>}
              </button>
            ))}
          </div>
        </>
      ) : (
        <div className={styles.cover} data-ready={ready} data-result={hud.resultsSide}>
          <section className={styles.card} aria-labelledby="runner-heading">
            <div className={styles.kicker}><SpikeMark /> {ready ? "Sektor 07 · Misi malam" : paused ? "Operasi Bayangan" : newRecord ? "Rekor baru!" : "Misi berakhir"}</div>
            <h1 id="runner-heading">{ready ? <>Operasi <em>Bayangan</em></> : paused ? "Jeda" : <>{hud.score} <em>poin</em></>}</h1>
            {ready ? (
              <>
                <p>Fasilitas pesisir dibobol. Bantu Omen amankan Spike yang tertinggal di dermaga. Tiap {CHARGE} Spike memberi satu perisai.</p>
                <div className={styles.guide}>
                  <span><kbd>← →</kbd>Geser</span>
                  <span><kbd>↑</kbd>Lompat</span>
                  <span><kbd>↓</kbd>Merunduk</span>
                </div>
                <p className={styles.note}>Geser layar, pakai tombol arah, atau WASD.</p>
              </>
            ) : (
              <>
                <p className={styles.result}>
                  {hud.distance} m <span>·</span> {hud.spikes} Spike
                  {paused ? <> <span>·</span> {hud.score} poin</> : " diamankan"}
                </p>
                <p>{!paused && hud.hit ? hints[hud.hit] : "Lanjutkan saat kamu siap. Esc atau P untuk jeda."}</p>
              </>
            )}
            <div className={styles.buttons}>
              <button ref={primary} type="button" className={styles.primary} onClick={paused ? resume : start}>
                {ready ? "Mulai lari" : paused ? "Lanjutkan" : "Coba lagi"} <Icon name="arrow" size={21} />
              </button>
              {paused && <button type="button" className={styles.secondary} onClick={start}>Ulangi</button>}
            </div>
            <div className={styles.bottom}>
              <span>{best > 0 ? "Rekor: " + best + " poin" : "1 Spike = " + SPIKE_VALUE + " poin"}</span>
              {!ready && <button type="button" onClick={exit}>Ke Arcade</button>}
            </div>
          </section>
        </div>
      )}
    </main>
  );
}
