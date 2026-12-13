"use client";

import { Canvas } from "@react-three/fiber";
import { useEffect, useRef, useState, type PointerEvent } from "react";
import { useGameStore } from "../../../store/gameStore";
import { useSettings } from "../../../store/settingsStore";
import { ArcadeDisplay } from "../ArcadeDisplay";
import { builds, course, tracks, type RailTrack } from "./course";
import { action, ahead, bendSignal, cueAt, LAPS, newDuel, pause, start, step, activateNitro, type Action, type Duel } from "./rules";
import { Skyway } from "./Skyway";
import styles from "./Relay.module.css";

const grade={perfect:"PERFECT",good:"GOOD",miss:"Stunt gagal",spin:"Selip! Lepas gas",nitro:"Nitro aktif",pass:"PERFECT · peluang salip",counter:"Vesper menyerang balik"};
const arrow={up:"↑",left:"←",right:"→",tap:"●",release:"↓"};
const actionText={up:"Swipe ke atas",left:"Swipe ke kiri",right:"Swipe ke kanan",tap:"Tap cepat",release:"Lepas gas"};
const titles={apex:"Apeks · momen menyalip",ramp:"Lompatan",loop:"Loop vertikal",bridge:"Jembatan getar",bank:"Tikungan miring"};
const keyboard: Partial<Record<string,Action>>={ArrowUp:"up",ArrowLeft:"left",ArrowRight:"right",Enter:"tap"};
const bestKey=(id:string)=>"workshop-omen:rel-arunika:two-laps-v2:"+id;
function getRecord(id:string){try{return Number(localStorage.getItem(bestKey(id)))||0;}catch{return 0;}}
function stamp(t:number) { const sec=Math.floor(t%60);return Math.floor(t/60)+":"+String(sec).padStart(2,"0")+"."+String(Math.floor(t%1*100)).padStart(2,"0"); }
function snap(d:Duel){
  const track=d.course as RailTrack;
  return {phase:d.phase,lap:Math.min(LAPS,1+Math.floor(d.you.distance/track.length)),
    speed:Math.round(d.you.speed*3.6), lead:d.you.distance-d.ai.distance,nitro:d.nitro,boost:d.boost>0,
    time:d.you.finish??d.time,count:Math.ceil(d.countdown),qte:d.qte?{...d.qte}:null,
    hazard:bendSignal(d), finish:d.winner, message:d.time<d.callUntil?d.callout:null,
    perfect:d.perfect,good:d.good,missed:d.missed,combo:d.combo,
    gap:cueAt(d,d.you)-d.you.distance,
    straight:ahead(d,d.you.distance,track.endStretch)<2||ahead(d,track.endStretch,d.you.distance)<track.length-track.endStretch,
  };
}
function sfx(ctx:AudioContext, hz:number,type:OscillatorType="sine",length=.12) {
  if(ctx.state!=="running")return;
  const tone=ctx.createOscillator(), gain=ctx.createGain(), now=ctx.currentTime;
  tone.type=type;tone.frequency.setValueAtTime(hz,now);tone.frequency.exponentialRampToValueAtTime(hz*(type==="triangle"?.61:1.64),now+length);
  gain.gain.setValueAtTime(.0001,now);gain.gain.exponentialRampToValueAtTime(.061,now+.019);
  gain.gain.exponentialRampToValueAtTime(.0001,now+length);
  tone.connect(gain).connect(ctx.destination);tone.start();tone.stop(now+length+.02);
}
function mapLine(track:RailTrack){return track.outline.map(([x,z],i)=>`${i?"L":"M"}${x.toFixed(1)},${z.toFixed(1)}`).join(" ")+" Z";}
function MapBadge({track}:{track:RailTrack}){return <svg viewBox="-83 -74 158 130" aria-hidden="true" className={styles.map}>
  <path d={mapLine(track)} stroke="#1d323c" strokeWidth="7" fill="none"/><path d={mapLine(track)} stroke="#84ddd5" opacity=".72" strokeWidth="2.8" fill="none"/>
  <circle cx={track.outline[0][0]} cy={track.outline[0][1]} r="4.5" fill="#ffd096"/>
</svg>;}
export default function Relay({onExit,audioEnabled=false}:{onExit:()=>void;audioEnabled?:boolean}){
  const [duel,setDuel]=useState(()=>newDuel(course));
  const [view,setView]=useState(()=>snap(duel));
  const track=duel.course as RailTrack;
  const [build,setBuild]=useState<(typeof builds)[number]>(builds[0]);
  const [record,setRecord]=useState(()=>getRecord(course.id));
  const [cruise,setCruise]=useState(false);
  const [force4k,setForce4k]=useState(false);
  const [enabled,setEnabled]=useState(audioEnabled);
  const root=useRef<HTMLElement>(null), marker=useRef<HTMLDivElement>(null);
  const brakes=useRef(new Set<number>());
  const keys=useRef(new Set<string>()), pedals=useRef(new Set<number>()), gesture=useRef(new Map<number,{x:number;y:number;t:number;used?:boolean}>());
  const ctx=useRef<AudioContext|null>(null), status=useRef({paint:0,serial:0,count:3,phase:"ready"});
  const resolution=useSettings(s=>s.graphics.resolution);
  const pixelRatio=Math.min(1.42,Math.max(.58,(globalThis.devicePixelRatio??1)*resolution));
  const reduced=useGameStore(s=>s.reducedMotion);
  const clear=()=>{brakes.current.clear();keys.current.clear();pedals.current.clear();gesture.current.clear();};
  const soundReady=()=>{if(!ctx.current)ctx.current=new AudioContext();void ctx.current.resume().catch(()=>{});};
  const play=()=>{if(enabled)soundReady();start(duel);root.current?.focus();setView(snap(duel));};
  const replay=()=>{clear();setCruise(false);const d=newDuel(track);start(d);setDuel(d);setView(snap(d));status.current={paint:0,serial:0,count:3,phase:"ready"};root.current?.focus();};
  function selectTrack(next:RailTrack){
    const d=newDuel(next);
    clear();setCruise(false);setDuel(d);setView(snap(d));setRecord(getRecord(next.id));
    status.current={paint:0,serial:0,count:3,phase:"ready"};
  }
  const changePause=()=>{pause(duel);clear();setCruise(false);setView(snap(duel));};
  const commitAction=(a:Action)=>{action(duel,a);setView(snap(duel));};
  useEffect(()=>{
    const kd=(e:KeyboardEvent)=>{
      if((e.target as HTMLElement|null)?.closest("dialog"))return;
      if(e.code==="Escape") {
        if(duel.phase==="race"||duel.phase==="paused"){e.preventDefault();e.stopImmediatePropagation();pause(duel);clear();setCruise(false);setView(snap(duel));}
        else onExit();
        return;
      }
      if(duel.phase!=="race"&&duel.phase!=="countdown")return;
      const physical=["Space","KeyW","KeyS","ArrowDown","ShiftLeft","ShiftRight","KeyE"].includes(e.code);
      if(physical||e.code in keyboard)e.preventDefault();
      if(physical&&!e.repeat)keys.current.add(e.code);
      if(e.code==="KeyE"&&!e.repeat)setCruise(v=>!v);
      if(duel.phase==="race"&&!e.repeat) {
        if(keyboard[e.code])action(duel,keyboard[e.code]!);
        if(e.code.startsWith("Shift"))activateNitro(duel);
      }
    };
    const ku=(e:KeyboardEvent)=>{ keys.current.delete(e.code); };
    const blur=()=>{clear();setCruise(false);if(duel.phase==="race"){pause(duel);setView(snap(duel));}};
    const vis=()=>{if(document.hidden)blur();};
    window.addEventListener("keydown",kd,true);window.addEventListener("keyup",ku,true);
    window.addEventListener("blur",blur);document.addEventListener("visibilitychange",vis);
    return ()=>{window.removeEventListener("keydown",kd,true);window.removeEventListener("keyup",ku,true);
      window.removeEventListener("blur",blur);document.removeEventListener("visibilitychange",vis);};
  },[duel,onExit]);
  useEffect(()=>()=>{void ctx.current?.close();},[]);
  function tick(dt:number) {
    const braking=brakes.current.size>0||keys.current.has("KeyS")||keys.current.has("ArrowDown");
    step(duel,dt,cruise||keys.current.has("Space")||keys.current.has("KeyW")||pedals.current.size>0,braking);
    status.current.paint+=dt;
    const nextCount=Math.ceil(duel.countdown);
    if(enabled && ctx.current){
      if(nextCount!==status.current.count)sfx(ctx.current,nextCount===0?693:370);
      if(status.current.serial!==duel.serial){
        const c=duel.callout;
        sfx(ctx.current,c==="nitro"?331:c==="perfect"||c==="pass"?580:c==="good"?445:125,c==="miss"||c==="spin"||c==="counter"?"triangle":"sine",c==="nitro"?.28:.15);
      }
    }
    if(duel.phase==="result"&&status.current.phase!=="result"&&duel.you.finish!==null) {
      const old=getRecord(track.id);
      if(!old||duel.you.finish<old){try{localStorage.setItem(bestKey(track.id),String(duel.you.finish));}catch{/* no storage */}setRecord(duel.you.finish);}
      clear();
    }
    if(status.current.paint>.055&&(duel.phase==="race"||duel.phase==="countdown"||duel.phase!==status.current.phase) || status.current.serial!==duel.serial) {
      setView(snap(duel));status.current={paint:0,serial:duel.serial,count:nextCount,phase:duel.phase};
    }
  }
  const down=(event:PointerEvent<HTMLDivElement>)=>{
    if(duel.phase!=="race")return;
    event.currentTarget.setPointerCapture(event.pointerId);
    gesture.current.set(event.pointerId,{x:event.clientX,y:event.clientY,t:performance.now()});
  };
  const handleGesture=(event:PointerEvent<HTMLDivElement>,ending:boolean)=>{
    const saved=gesture.current.get(event.pointerId);
    if(ending)gesture.current.delete(event.pointerId);
    if(!saved||saved.used||performance.now()-saved.t>1100)return;
    const x=event.clientX-saved.x,y=event.clientY-saved.y;
    let a:Action|undefined;
    if(y< -28&&Math.abs(y)>Math.abs(x)*.85)a="up";
    else if(Math.abs(x)>30&&Math.abs(x)>Math.abs(y)*.85)a=x>0?"right":"left";
    else if(ending&&Math.hypot(x,y)<19)a="tap";
    if(a){saved.used=true;commitAction(a);}
  };
  const q=view.qte, current=q?.cue.actions[q.step], ready=view.phase==="ready", running=view.phase==="race"||view.phase==="countdown";
  return <main className={styles.shell} ref={root} tabIndex={-1} aria-label="Rel Arunika"
    data-rail-phase={view.phase} data-rail-stunt={q?.cue.kind??""} data-rail-step={q?.step??-1} data-rail-result={view.message??""}>
    <div className={styles.scene}>
      <Canvas dpr={pixelRatio} camera={{position:[-56,20,31],fov:53,near:.24,far:850}}
        gl={{antialias:true,powerPreference:"high-performance"}} aria-label="Sirkuit 3D dua rel">
        <Skyway key={track.id} duel={duel} track={track} build={build} force4k={force4k} tick={tick} anchor={marker} reduced={reduced}/>
      </Canvas>
      {track.theme.biome==="city"&&!reduced&&<div className={styles.rain} aria-hidden="true"/>}
    </div>
    <header className={styles.top}>
      <button type="button" aria-label="Kembali ke Arcade" onClick={onExit}>← <span>Arcade</span></button>
      <div className={styles.topActions}>
        <button type="button" aria-label="Efek suara" aria-pressed={enabled} onClick={()=>{if(!enabled)soundReady();setEnabled(!enabled);}}>{enabled?"Suara aktif":"Suara mati"}</button>
        <ArcadeDisplay/>
        {ready&&<button type="button" className={styles.fineOnly} aria-label="Detail permukaan 4K" aria-pressed={force4k} onClick={()=>setForce4k(v=>!v)}>4K {force4k?"aktif":"auto"}</button>}
        {(running||view.phase==="paused")&&<button type="button" aria-label={view.phase==="paused"?"Lanjutkan":"Jeda"} disabled={view.phase==="countdown"} onClick={changePause}>{view.phase==="paused"?"▶":"Ⅱ"}</button>}
      </div>
    </header>
    {running&&<>
      <div className={styles.dashboard}>
        <div><small>PUTARAN</small><b>{view.lap} <i>/ {LAPS}</i></b></div>
        <div><small>WAKTU</small><b>{stamp(view.time)}</b></div>
        <div><small>{view.lead>=0?"KAMU DI DEPAN":"VESPER DI DEPAN"}</small><b>{Math.abs(view.lead).toFixed(1)} <i>m</i></b></div>
      </div>
      <div className={styles.gesture} aria-label="Area swipe stunt" onPointerDown={down} onPointerMove={e=>handleGesture(e,false)} onPointerUp={e=>handleGesture(e,true)}
        onPointerCancel={e=>gesture.current.delete(e.pointerId)} onLostPointerCapture={e=>gesture.current.delete(e.pointerId)}/>
      <div className={styles.notice} aria-live="polite">
        {view.hazard==="brake"||view.hazard==="warm"?<strong data-urgent={view.hazard==="brake"}>⚠ {view.hazard==="brake"?"LEPAS GAS":"TIKUNGAN DEKAT"}</strong>:
          view.message?<strong data-grade={view.message}>{grade[view.message]}{view.combo>1&&view.message!=="nitro"?" ×"+view.combo:""}</strong>:
          !q&&view.gap<14&&view.gap>=0?<strong>STUNT DI DEPAN</strong>: view.straight&&view.nitro>=.999&&!q?<strong>LURUS TERAKHIR · NITRO SIAP</strong>:null}
      </div>
      {q&&current&&<div className={styles.stunt} ref={marker} data-kind={q.cue.kind}>
        <span>{titles[q.cue.kind]}</span><b>{arrow[current]}</b>
        <strong>{q.cue.kind==="apex"?"Tap saat cincin mengecil":actionText[current]}{q.cue.actions.length>1?" · "+(q.step+1)+"/"+q.cue.actions.length:""}</strong>
        <i><em style={{width:`${Math.max(0,1-q.age/q.cue.window)*100}%`}}/></i>
      </div>}
      {view.phase==="countdown"&&<div className={styles.count} aria-label="Hitung mundur">{view.count||"GO"}</div>}
      <footer className={styles.pedalRow}>
        <button type="button" className={styles.nitro} aria-label="Nitro" disabled={view.nitro<.999||!!q} onClick={()=>{activateNitro(duel);setView(snap(duel));}}>
          <strong>{view.boost?"BOOST":"NITRO"}</strong><i><em style={{width:`${view.nitro*100}%`}}/></i>
        </button>
        <div className={styles.speed}><b>{view.speed}</b><small>KM/J</small></div>
        <div className={styles.pedalToggles}>
          <button type="button" aria-label="Rem" onPointerDown={e=>{e.preventDefault();e.currentTarget.setPointerCapture(e.pointerId);brakes.current.add(e.pointerId);setCruise(false);}}
            onLostPointerCapture={e=>brakes.current.delete(e.pointerId)} onPointerUp={e=>brakes.current.delete(e.pointerId)} onPointerCancel={e=>brakes.current.delete(e.pointerId)}>REM <kbd>S</kbd></button>
          <button type="button" aria-pressed={cruise} aria-label="Kunci gas" onClick={()=>setCruise(v=>!v)}>{cruise?"GAS TERKUNCI":"KUNCI GAS"} <kbd>E</kbd></button>
        </div>
        <button type="button" className={styles.gas} aria-label="Tahan gas"
          onPointerDown={e=>{e.preventDefault();e.currentTarget.setPointerCapture(e.pointerId);pedals.current.add(e.pointerId);}}
          onLostPointerCapture={e=>pedals.current.delete(e.pointerId)}
          onPointerUp={e=>pedals.current.delete(e.pointerId)} onPointerCancel={e=>pedals.current.delete(e.pointerId)}>
          <strong>GAS</strong><small>TAHAN</small>
        </button>
      </footer>
    </>}
    {(ready||view.phase==="paused"||view.phase==="result")&&<div className={styles.stage}>
      <section className={styles.panel} aria-label={ready?"Mulai duel":view.phase==="paused"?"Balapan dijeda":"Hasil duel"}>
        {ready?<><span className={styles.eyebrow}>ARCADE SENJA / DUEL 1V1</span>
          <h1>Rel <em>Arunika</em></h1><p>Tak ada setir, tak ada senjata. Salip Vesper dengan membaca tikungan dan menjaga ritme stunt di jalurmu.</p>
          <div className={styles.driverRow}><span><i style={{background:build.light}}/> {build.name} <small>KAMU</small></span><span><i/> Vesper <small>RIVAL AI</small></span></div>
          <div className={styles.course}><MapBadge track={track}/><div><b>{track.name}</b><small>{Math.round(track.length)} m / putaran · {track.subtitle}</small><small>{record?`Rekor ${stamp(record)}`:"Ramp · Apeks · Loop · Jembatan · Tikungan miring"}</small></div></div>
          <div className={styles.selection} role="group" aria-label="Pilih lintasan">{tracks.map(t=><button type="button" key={t.id} aria-pressed={t.id===track.id} onClick={()=>selectTrack(t)}>{t.name}</button>)}</div>
          <div className={styles.selection} role="group" aria-label="Pilih mobil">{builds.map(b=><button type="button" key={b.id} aria-pressed={b.id===build.id} onClick={()=>setBuild(b)} title={b.note}><i style={{background:b.paint}}/>{b.name}</button>)}</div>
          <dl className={styles.guide}><div><dt>HP</dt><dd>Tahan GAS. Saat panah muncul, swipe di lintasan atau tap untuk jaga keseimbangan.</dd></div>
          <div><dt>PC</dt><dd>W/Spasi gas, S/↓ rem, E kunci gas, Shift Nitro. Drag mouse untuk swipe atau klik untuk tap. Panah dan Enter juga bisa.</dd></div></dl>
          <button type="button" className={styles.primary} onClick={play}>Mulai duel <span>↗</span></button></>:
          view.phase==="paused"?<><span className={styles.eyebrow}>REL ARUNIKA</span><h1>Dijeda</h1><p>Gas dilepas. Lanjutkan saat siap.</p><button type="button" className={styles.primary} onClick={()=>{changePause();root.current?.focus();}}>Lanjut balap <span>▶</span></button></>:
            <><span className={styles.eyebrow}>HASIL DUEL</span><h1>{view.finish==="you"?"Kamu menang":"Vesper menang"}</h1>
              <p>{duel.you.finish!==null?`Waktu finis ${stamp(view.time)}.`:"Duel berakhir setelah Vesper lebih dulu finis."}</p>
              <div className={styles.course}><div><b>{view.perfect} Perfect · {view.good} Good</b><small>{view.missed} stunt terlewat{record?` · Rekor ${stamp(record)}`:""}</small></div></div>
              <button type="button" className={styles.primary} onClick={replay}>Duel lagi <span>↻</span></button>
              <button type="button" className={styles.secondary} onClick={()=>selectTrack(track)}>Ganti lintasan / mobil</button></>}
      </section>
    </div>}
  </main>;
}
