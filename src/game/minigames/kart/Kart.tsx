"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useSettings } from "../../../store/settingsStore";
import { useGameStore } from "../../../store/gameStore";
import { Icon } from "../../../ui/Icon";
import { ArcadeDisplay } from "../ArcadeDisplay";
import { KartAudio } from "./audio";
import { DrivePad, type Button } from "./drivePad";
import { TouchSteering } from "./TouchSteering";
import { Circuit } from "./Circuit";
import { loadBuild, models, saveBuild, type Build } from "./garage";
import { GaragePanel } from "./GaragePanel";
import { begin, formatTime, grid, IMPACT_TIME, lap, newRace, NOS_TICKS, standings, togglePause, type Race } from "./race";
import { defaultTrack, LAPS, trackList, tracks, type Track, type TrackId } from "./track";
import styles from "./Kart.module.css";

const RECORD = "workshop-omen:turbo-tabrak:grid-best-v3:";
const TRACK_SLOT = "workshop-omen:turbo-tabrak:track-v2";
function storedTrack(){
  try {
    const id=globalThis.localStorage?.getItem(TRACK_SLOT);
    return trackList.find(t=>t.id===id)??defaultTrack;
  } catch { return defaultTrack; }
}
const KEY: Record<string, Button> = {
  ShiftLeft: "nos", ShiftRight: "nos", KeyX:"drift",
  ArrowUp: "gas", KeyW: "gas", ArrowDown: "brake", KeyS: "brake",
  ArrowLeft: "left", KeyA: "left", ArrowRight: "right", KeyD: "right", Space: "pulse",
};

function bestTime(track:Track) {
  try {
    const time = Number(globalThis.localStorage?.getItem(RECORD+track.id));
    return time > 0 && Number.isFinite(time) ? time : 0;
  } catch {
    return 0;
  }
}

function snapshot(race: Race) {
  const { you } = race;
  const rows=standings(race).map(d=>({...grid.find(g=>g.id===d.id)!,finishAt:d.finishAt,p:race.track.sample(d.distance,d.offset)}));
  return {
    phase: race.phase, lap: lap(you), place: rows.findIndex(d=>d.id==="you")+1, rows,
    time: you.finishAt??race.time, speed: Math.round(you.speed * 3.6), signal: Math.ceil(race.countdown),
    message: race.messageUntil > race.time ? race.message : "",
    nos: Math.ceil(you.nos * 100 / NOS_TICKS), firing: you.nitro,
    impact: race.impact && race.time - race.impact.at < IMPACT_TIME ? race.impact : null,
    charged: you.charged, boost: you.boost > 0, drifting: you.drifting && you.driftBlend>.18, driftSide:you.driftSide, winner: race.winner, bumps: you.bumps,
    bestLap: race.bestLap, playerFinished:you.finishAt!==null,
  };
}

function MiniMap({ state,track,preview=false }: { state?: ReturnType<typeof snapshot>; track:Track;preview?:boolean }) {
  const gate=track.sample(0), vx=gate.tz*4.8, vz=-gate.tx*4.8;
  return (
    <svg className={preview?styles.trackDiagram:styles.map} viewBox={track.viewBox}
      aria-label={preview?"Bentuk lintasan "+track.name:"Peta "+track.name+": Omen toska dan tiga rival chibi"} role="img">
      <path d={track.path} stroke="#231831" strokeWidth={10} fill="none" strokeLinejoin="round" />
      <path d={track.path} stroke="#fce1d1" strokeOpacity={0.72} strokeWidth={4} fill="none" strokeLinejoin="round" />
      <path d={`M${gate.x-vx} ${gate.z-vz}L${gate.x+vx} ${gate.z+vz}`} stroke="#ffb363" strokeWidth={2.7} />
      {track.obstacles.map(o=>{
        const p=track.sample(o.distance,o.lane);
        return <rect key={o.distance} x={p.x-2} y={p.z-2} width={4} height={4}
          rx={.7} fill={track.theme.accent} transform={`rotate(45 ${p.x} ${p.z})`}/>;
      })}
      {state?.rows.slice().reverse().map(({id,p,color})=>
        <circle key={id} cx={p.x} cy={p.z} r={id==="you"?4.8:3.6} fill={color} stroke="#231932" strokeWidth={1.6} />
      )}
    </svg>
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
  const [race, setRace] = useState(() => newRace(storedTrack(), 3));
  const [drive] = useState(() => new DrivePad());
  const [touchMode,setTouchMode]=useState(false);
  const stepInput=useCallback((delta:number)=>drive.step(delta),[drive]);
  useEffect(()=>{
    const coarse=window.matchMedia("(pointer: coarse)");
    const sync=()=>{
      const touch=coarse.matches||(window.innerWidth < 1050 && navigator.maxTouchPoints > 0);
      drive.setAutoGas(touch);
      setTouchMode(touch);
    };
    sync();
    coarse.addEventListener("change",sync);
    return ()=>coarse.removeEventListener("change",sync);
  },[drive]);
  const [state, setState] = useState(() => snapshot(race));
  const [best, setBest] = useState(() => bestTime(race.track));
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
  const track=race.track;
  const selectTrack=(id:TrackId)=>{
    if(id===track.id)return;
    const next=newRace(tracks[id],3);
    drive.reset(); cue.current=0; lastPaint.current=-1;
    sound.suspend();
    setRace(next);setState(snapshot(next));setBest(bestTime(next.track));
    try{globalThis.localStorage?.setItem(TRACK_SLOT,id);}catch{/* optional */}
  };
  const toLobby=()=>{
    const next=newRace(track,3);
    drive.reset();cue.current=0;lastPaint.current=-1;sound.suspend();
    setRace(next);setState(snapshot(next));
  };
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
      const finish=race.you.finishAt;
      if (race.winner === "you" && finish!==null) {
        setBest((previous) => {
          if (previous > 0 && previous <= finish) return previous;
          try { globalThis.localStorage?.setItem(RECORD+race.track.id, String(finish)); } catch { /* optional */ }
          return finish;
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
    drive.reset();
    begin(race);
    if (enabled) void sound.start(race).then(setEnabled);
    update();
    root.current?.focus();
  }, [drive, race, update, enabled, sound]);

  const pause = useCallback(() => {
    drive.reset();
    togglePause(race);
    if (race.phase === "paused") sound.suspend();
    else if (enabled) void sound.start(race).then(setEnabled);
    setState(snapshot(race));
    root.current?.focus();
  }, [drive, race, sound, enabled]);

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
        if (code !== "Space" || !event.repeat) drive.keyboard(KEY[code], true);
      }
    };
    const up = (event: KeyboardEvent) => {
      const action = KEY[event.code];
      if (action && !(action === "nos" && event.shiftKey)) drive.keyboard(action, false);
    };
    const away = () => {
      if (race.phase === "racing" || race.phase === "countdown") pause();
      else sound.suspend();
    };
    const visibility = () => { if (document.hidden) away(); };
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    window.addEventListener("blur", away);
    window.addEventListener("pagehide", away);
    document.addEventListener("visibilitychange", visibility);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
      window.removeEventListener("blur", away);
      window.removeEventListener("pagehide", away);
      document.removeEventListener("visibilitychange", visibility);
    };
  }, [drive, race, onExit, lost, reset, pause, sound, garage]);

  useEffect(() => () => sound.close(), [sound]);

  return (
    <main className={styles.race} data-race-phase={state.phase} data-track={track.id} data-touch-input={touchMode?"auto":"manual"} data-drift={state.drifting?(state.driftSide>0?"right":"left"):"off"} data-grid-size={state.rows.length} data-player-finished={state.playerFinished} data-reduced={reduced} data-model={shown.model} data-paint={shown.paint} data-rim={shown.rim} ref={root} tabIndex={-1} aria-label="Turbo Tabrak">
      <div className={styles.scene}>
        {!lost && <Circuit build={shown} inspection={garage ? angle * Math.PI / 180 : null} race={race} keys={drive.input} reduced={reduced} onStep={update} onInputFrame={stepInput} running={active} resolution={resolution} onLost={loseContext} />}
      </div>
      {garage && <GaragePanel build={draft} change={setDraft} angle={angle} rotate={setAngle}
        apply={apply} cancel={() => setDraft(null)} />}
      {!garage && <div className={styles.top}>
        <button type="button" className={styles.back} onClick={onExit} aria-label="Kembali ke Arcade">
          <span aria-hidden="true">←</span> <span>Arcade</span>
        </button>
        <div className={styles.tools}>
          {state.phase === "ready" && !lost && <ArcadeDisplay />}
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
          <span className={styles.kicker}><i /> {track.name} · 4 pembalap</span>
          <h1>Turbo <em>Tabrak</em></h1>
          <p>Main sebagai Omen melawan Diluc, Raiden, dan Yae. Pakai NOS di trek lurus dan Pulse saat lawan mendekat.</p>
        </div>
        <div className={styles.startBlock}>
          <div className={styles.trackSelect} role="group" aria-label="Pilih lintasan">
            {trackList.map(t=>
              <button type="button" key={t.id} onClick={()=>selectTrack(t.id)} aria-pressed={t.id===track.id}>
                <MiniMap track={t} preview /><span>{t.name}<small>{Math.round(t.length)} m / putaran</small></span>
              </button>
            )}
          </div>
          <p className={styles.trackNote}>{track.subtitle}</p>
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
          <p className={styles.keys}><kbd>W</kbd> Gas <kbd>A</kbd><kbd>D</kbd> Setir <kbd>S</kbd> Rem <kbd>X</kbd> Drift <kbd>Shift</kbd> NOS <kbd>Spasi</kbd> Pulse</p>
          <p className={styles.touchHelp}>Gas otomatis. Tap kiri atau kanan untuk belok; tap sisi seberang saat membelok untuk drift dan isi NOS.</p>
        </div>
      </section>}
      {active && !lost && <>
        {!reduced && (state.firing || state.boost) && <SpeedLines />}
        {state.impact && <div key={state.impact.at} className={styles.impact} data-word={state.impact.word}
          style={{ left: state.impact.screenX * 100 + "%", top: state.impact.screenY * 100 + "%" }} aria-hidden="true">
          <strong>{state.impact.word}</strong>
        </div>}
        <div className={styles.stats}>
          <div className={styles.rank}><strong>{state.place}</strong>/{state.rows.length}</div>
          <div><span>Putaran {state.lap}/{LAPS}</span><b>{formatTime(state.time)}</b></div>
        </div>
        <MiniMap state={state} track={track} />
        <div className={styles.raceOrder} aria-label="Urutan pembalap">{state.rows.map((d,i)=><span key={d.id}><i style={{background:d.color}} />{i+1}. {d.name}{d.finishAt!==null?" ✓":""}</span>)}</div>
        <div aria-live="polite" className={styles.feedback}>
          {state.phase === "countdown" ? <strong>{state.signal}</strong> : state.playerFinished ? <b>Finis · menunggu pembalap lain</b> : state.message ? <b>{state.message}</b> : null}
        </div>
        <div className={styles.meter} data-active={state.boost || state.firing} data-drift={state.drifting}>
          {(state.drifting||touchMode)&&<span className={styles.driftTag}>{state.drifting?"DRIFT · +NOS":"AUTO GAS"}</span>}
          <div className={styles.speed}><strong>{state.speed}</strong><span>km/j</span></div>
          <div className={styles.fuel} role="progressbar" aria-label="Cadangan NOS"
            aria-valuenow={state.nos} aria-valuemin={0} aria-valuemax={100} data-empty={!state.nos}>
            <span>NOS <kbd>Shift</kbd> <b>{state.nos}%</b></span>
            <i><i style={{ transform: "scaleX(" + state.nos / 100 + ")" }} /></i>
          </div>
        </div>
        <div className={styles.desktop}>
          <span><kbd>W</kbd> Gas <kbd>A</kbd><kbd>D</kbd> Setir <kbd>S</kbd> Rem <kbd>X</kbd> Drift</span>
          <span className={styles.charge} data-active={state.charged}><Icon name="crystal" size={17} /> {state.charged ? "Pulse siap" : "Cari kristal"} <kbd>Spasi</kbd></span>
        </div>
        {touchMode&&!state.playerFinished&&<TouchSteering drive={drive} hasNos={state.nos>0} charged={state.charged} />}
      </>}
      {!garage && (lost || state.phase === "paused" || state.phase === "finish") && <div className={styles.shade}>
        <section className={styles.panel}>
          <span className={styles.kicker}><i /> Turbo Tabrak</span>
          <h2>{lost ? "Tampilan 3D terputus" : state.phase === "paused" ? "Jeda balapan" : state.winner === "you" ? "Omen juara!" : `${grid.find(g=>g.id===state.winner)?.name??"Lawan"} menang!`}</h2>
          {!lost && <>
            <p>{state.phase === "paused" ? "Putaran " + state.lap + "/" + LAPS + " · " : "Waktu balapan · "}{formatTime(state.time)}</p>
            {state.phase === "finish" && <>
              <ol className={styles.results} aria-label="Klasemen akhir">
                {state.rows.map(d=><li key={d.id}><span><i style={{background:d.color}} />{d.name}</span><b>{d.finishAt===null?"Belum finis":formatTime(d.finishAt)}</b></li>)}
              </ol>
              <p>{state.bumps} senggolan{state.bestLap > 0 ? " · Lap terbaik " + formatTime(state.bestLap) : ""}</p>
            </>}
            {state.phase === "paused" && <button type="button" className={styles.primary} onClick={pause}>Lanjutkan</button>}
            <button type="button" className={state.phase === "finish" ? styles.primary : styles.secondary} onClick={reset}>Balap lagi</button>
            {state.phase === "paused" && <ArcadeDisplay className={styles.secondary} showLabel />}
            {state.phase === "finish" && <button type="button" className={styles.secondary} onClick={toLobby}>Pilih lintasan lain</button>}
            {state.phase === "finish" && <button type="button" aria-label="Garasi" className={styles.secondary} onClick={openGarage}>Garasi · {models[build.model].name}</button>}
          </>}
          <button type="button" className={styles.secondary} onClick={onExit}>Kembali ke Arcade</button>
        </section>
      </div>}
    </main>
  );
}
