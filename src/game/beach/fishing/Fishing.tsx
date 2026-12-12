"use client";

import { weatherFocusSelector } from "../weather";

import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { useGameStore } from "@/store/gameStore";
import { Icon } from "@/ui/Icon";
import { enableAudioFromGesture, muteAudio } from "../../audio/AudioHelper";
import { sfx } from "../../audio/sound";
import { cast, fisheries, land, loadBag, saveBag, sell, tackle, tiers, type Bag, type FishingRun, type Phase } from "./angling";
import { Pier } from "./Pier";
import { fishingName, isBoatFishingSpot, spots, spotIds, type FishingLocation, type SpotId } from "../spots";
import type { LiveFishing } from "./pose";
import { BaitArt, FishArt, Shell } from "./TackleArt";
import { Book, Shop } from "./Vendor";
import { fishingCue } from "./cues";
import styles from "./Fishing.module.css";

const tabs = { fish: "Mancing", shop: "Kedai", book: "Koleksi" };
const names = { fish: "Dermaga Bara", shop: "Kedai Pancing", book: "Buku ikan" };
type View = keyof typeof tabs;
type Props = {
  initialView: "shop" | "fish";
  onClose: () => void;
  onInspect?: () => void;
  spot?: FishingLocation;
  live?: LiveFishing;
  onTravel?: (id: SpotId) => void;
  onStageChange?: (show: boolean) => void;
  lookControl?: ReactNode;
  lockControl?: ReactNode;
  weatherControl?: ReactNode;
  fpsControl?: ReactNode;
};

const guide = {
  ready: ["Siap memancing?", "Saat pelampung tenggelam, sentak kail. Tahan dan lepas agar jarum tetap di zona hijau.", "Lempar kail"],
  baiting: ["Memasang umpan", "Omen mengaitkan umpan dan mengecek senar.", "Pasang umpan…"],
  casting: ["Melempar kail", "Tunggu pelampung menyentuh air.", "Meluncur…"],
  landing: ["Hampir sampai!", "Omen mengangkat ikan dari air.", "Mengangkat…"],
  waiting: ["Tunggu sambaran…", "Perhatikan pelampung. Begitu tanda seru muncul, tekan sekali.", "Tunggu…"],
  bite: ["Ikan menyambar!", "Tekan sekarang sebelum ikan kabur.", "Sentak!"],
  reeling: ["Ikuti gerak ikan", "Tahan untuk geser ke kanan, lepas untuk ke kiri. Jaga jarum di zona hijau.", "Tahan / lepas"],
  lost: ["Ikan terlepas", "Hindari menahan terus. Lepas sebentar saat jarum di kanan zona hijau.", "Lempar lagi"],
  missed: ["Umpan disambar", "Terlambat menyentak. Tekan begitu tanda seru muncul di pelampung.", "Lempar lagi"],
  caught: ["Tertangkap!", "Ikan tersimpan di koleksi.", "Lempar lagi"],
  paused: ["Mancing dijeda", "Lanjutkan saat siap. Umpan terpakai jika kamu keluar sekarang.", "Lanjutkan"],
} as const;

export default function Fishing({ initialView, onClose, live, spot, onTravel, onStageChange, lookControl, lockControl, weatherControl, fpsControl, onInspect }: Props) {
  const [view, setView] = useState<View>(initialView);
  const [picker, setPicker] = useState(false);
  const [bag, setBag] = useState(loadBag);
  const [notice, setNotice] = useState("");
  const [temporary, setTemporary] = useState(false);
  const [run, setRun] = useState<FishingRun | null>(null);
  const [phase, setPhase] = useState<Phase | "ready">("ready");
  const [paused, setPaused] = useState(false);
  const [sold, setSold] = useState(false);
  const [record, setRecord] = useState("");
  const dialog = useRef<HTMLDialogElement>(null);
  const action = useRef<HTMLButtonElement>(null);
  const gauge = useRef<HTMLDivElement>(null);
  const zone = useRef<HTMLDivElement>(null);
  const needle = useRef<HTMLDivElement>(null);
  const fill = useRef<HTMLDivElement>(null);
  const value = useRef<HTMLSpanElement>(null);
  const input = useRef<number | string | null>(null);
  const clickStarted = useRef(false);
  const audio = useGameStore(s => s.audioEnabled);
  const reduced = useGameStore(s => s.reducedMotion);
  const active = phase !== "ready" && phase !== "caught" && phase !== "lost" && phase !== "missed";
  const choosing = view === "fish" && Boolean(onTravel) && (picker || !spot);
  const atWater = view === "fish" && !!live && !!spot && !choosing;
  const viewName = choosing ? "Pilih spot" : view === "fish" && spot ? fishingName(spot) : names[view];
  const playing = active && !paused;
  const state = paused ? "paused" : phase;
  const [title, hint, button] = state === "baiting" && isBoatFishingSpot(spot)
    ? ["Ambil joran & pasang umpan", "Omen mengambil joran dari sisi perahu tanpa berdiri.", "Siapkan joran…"] : guide[state];
  const gear = tackle(bag);
  const catchFish = phase === "caught" && run ? run.fish : null;
  const tier = run && tiers[run.fish.tier];

  // The actor samples this object after its mixer runs. No second renderer or per-tick store updates.
  useLayoutEffect(() => {
    if (!live || !spot || !atWater) return;
    Object.assign(live.current, {
      phase, elapsed: run?.elapsed ?? 0, paused, fish: run?.fish,
      pulling: input.current !== null && !paused, progress: run?.progress ?? 0.22,
      line: run?.line ?? 0.42, target: run?.target ?? 0.5, spot,
      bait: run?.bait ?? gear.bait, rod: run?.rod ?? gear.rod,
    });
  }, [atWater, gear.bait, gear.rod, live, paused, phase, run, spot]);
  useLayoutEffect(() => {
    onStageChange?.(atWater);
    return () => { if (atWater) onStageChange?.(false); };
  }, [atWater, onStageChange]);

  const save = useCallback((next: Bag, message = "") => {
    setBag(next);
    setTemporary(!saveBag(next));
    setNotice(message);
    if (message) fishingCue("coin");
  }, []);

  function navigate(next: View) {
    if (active || next === view) return;
    setNotice("");
    setPicker(false);
    setView(next);
    setRun(null);
    setPhase("ready");
    sfx("click");
  }

  function start() {
    if (active || choosing) return;
    const next = cast(bag, Math.random, spot);
    input.current = null;
    if (next.bag !== bag) save(next.bag);
    setNotice("");
    setRecord("");
    setSold(false);
    setRun(next.run);
    setPhase(next.run.phase);
    fishingCue("bait");
  }

  const pause = useCallback(() => {
    input.current = null;
    if (active) setPaused(true);
  }, [active]);

  function press(id: string | number) {
    if (paused || !run || input.current !== null) return;
    if (run.phase === "bite") {
      run.hook();
      setPhase("reeling");
      fishingCue("hook");
    }
    if (run.phase === "reeling") {
      input.current = id;
      fishingCue("reel");
    }
  }

  function release(id: string | number) {
    if (input.current === id) input.current = null;
  }

  useEffect(() => {
    const modal = dialog.current;
    modal?.showModal();
    return () => modal?.close();
  }, []);

  useEffect(() => {
    if (view === "fish") action.current?.focus({ preventScroll: true });
  }, [view, state]);

  useEffect(() => {
    if (!playing) return;
    const hidden = () => { if (document.hidden) pause(); };
    const keyup = (e: KeyboardEvent) => release(e.code);
    window.addEventListener("blur", pause);
    window.addEventListener("keyup", keyup);
    document.addEventListener("visibilitychange", hidden);
    return () => {
      window.removeEventListener("blur", pause);
      window.removeEventListener("keyup", keyup);
      document.removeEventListener("visibilitychange", hidden);
    };
  }, [playing, pause]);

  // Hanya jarum, zona, dan progres yang berubah per frame. Tidak ada React render per tick.
  useEffect(() => {
    if (!run || !playing) return;
    let frame = 0;
    let last = performance.now();
    let lastPercent = -1;
    function draw(now: number) {
      if (!run || document.hidden) return;
      run.step((now - last) / 1000, input.current !== null);
      last = now;
      if (live) {
        const pose = live.current;
        // A Canvas frame may run before React commits the HUD transition.
        pose.phase = run.phase;
        pose.elapsed = run.elapsed;
        pose.line = run.line;
        pose.target = run.target;
        pose.progress = run.progress;
        pose.pulling = input.current !== null;
      }
      if (run.phase !== phase) {
        if (run.phase === "casting") fishingCue("cast");
        if (run.phase === "waiting" || run.phase === "landing") fishingCue("splash");
        if (run.phase === "bite") fishingCue("bite");
        // Credit the catch before the lift animation; closing mid-lift cannot lose it.
        if (run.phase === "landing") {
          const best = bag.book[run.fish.id]?.best;
          setRecord(!best ? "Jenis baru!" : run.length > best ? "Rekor baru!" : "Tertangkap!");
          save(land(bag, run.fish, run.length));
        }
        if (run.phase === "caught") fishingCue("caught");
        if (run.phase === "lost" || run.phase === "missed") fishingCue("lost");
        input.current = null;
        setPhase(run.phase);
        return;
      }
      if (gauge.current && zone.current && needle.current && phase === "reeling") {
        gauge.current.dataset.line = run.line.toFixed(4);
        gauge.current.dataset.target = run.target.toFixed(4);
        gauge.current.dataset.safe = String(run.inside);
        zone.current.style.left = (run.target - run.width / 2) * 100 + "%";
        needle.current.style.left = run.line * 100 + "%";
      }
      if (fill.current && value.current && (phase === "bite" || phase === "reeling")) {
        const ratio = phase === "bite" ? 1 - run.elapsed / run.hookTime : run.progress;
        fill.current.style.transform = "scaleX(" + ratio + ")";
        const percent = Math.min(100, Math.round(ratio * 100));
        if (percent !== lastPercent) {
          lastPercent = percent;
          value.current.textContent = percent + "%";
          fill.current.parentElement?.setAttribute("aria-valuenow", String(percent));
        }
      }
      frame = requestAnimationFrame(draw);
    }
    frame = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(frame);
  }, [run, playing, phase, bag, save, live]);

  function closeOrPause() {
    if (playing) pause();
    else if (picker && spot) setPicker(false);
    else onClose();
  }

  return (
    <dialog ref={dialog} className={styles.panel} aria-label={viewName} data-fishing-live={atWater} data-spot={spot}
      data-viewing={view} data-fishing-phase={state} data-reduced={reduced}
      onCancel={e => { e.preventDefault(); closeOrPause(); }}
      onKeyDown={e => {
        if (e.altKey || e.ctrlKey || e.metaKey ||
          (e.code !== "Escape" && e.target instanceof Element && e.target.closest(weatherFocusSelector))) return;
        if (e.code === "Escape") { e.preventDefault(); if (!e.repeat) closeOrPause(); return; }
        if (e.code === "KeyP" && active) {
          e.preventDefault();
          if (!e.repeat) { if (paused) setPaused(false); else pause(); }
        }
        if (choosing || view !== "fish" || (e.code !== "Space" && e.code !== "Enter")) return;
        if (e.target instanceof HTMLButtonElement && e.target !== action.current) return;
        e.preventDefault();
        if (e.repeat) return;
        if (paused) setPaused(false);
        else if (active) press(e.code);
        else start();
      }}>
      <header className={styles.header}>
        <div className={styles.brand}>
          <span>Pantai Bara{view === "shop" ? " · Pak Ranu" : ""}</span>
          <h2>{viewName}</h2>
        </div>
        <div className={styles.wallet} title="Kerang" aria-label={bag.shells + " kerang"}>
          <Shell /><span>{bag.shells}</span><span className={styles.walletName}>kerang</span>
        </div>
        {atWater && lockControl}
        <button type="button" className={styles.icon} aria-label={audio ? "Matikan suara" : "Aktifkan suara"}
          onClick={() => {
            if (audio) void muteAudio();
            else void enableAudioFromGesture().then(() => sfx("click"));
            if (playing) action.current?.focus();
          }}>
          <Icon name={audio ? "sound" : "mute"} />
        </button>
        <button type="button" className={styles.icon} data-fishing-close=""
          aria-label={playing ? "Jeda mancing" : picker && spot ? "Kembali ke dermaga" : isBoatFishingSpot(spot) ? "Kembali ke perahu" : "Kembali ke pantai"} onClick={closeOrPause}>
          {playing ? <span aria-hidden="true">Ⅱ</span> : <Icon name="close" />}
        </button>
      </header>
      {atWater && fpsControl}
      {atWater && !active && weatherControl}
      {!active ? <nav className={styles.tabs} aria-label="Aktivitas pantai">
        {(Object.keys(tabs) as View[]).map(tab => <button key={tab} type="button"
          data-view={tab} aria-current={tab === view ? "page" : undefined} onClick={() => navigate(tab)}>
          {tabs[tab]}{tab === "book" && !!Object.keys(bag.book).length && <span>{Object.keys(bag.book).length}</span>}
        </button>)}
      </nav> : <div className={styles.steps} aria-label="Tahap mancing">
        <span data-current={phase === "baiting" || phase === "casting" || phase === "waiting"}>1 · Lempar</span>
        <span data-current={phase === "bite"}>2 · Sentak</span>
        <span data-current={phase === "reeling" || phase === "landing"}>3 · Gulung</span>
      </div>}

      {atWater && !paused && lookControl}
      {view === "shop" && <>
        {onInspect && <button type="button" className={styles.inspectShop} data-inspect-shop="" onClick={onInspect}>Lihat kedai dari dekat</button>}
        <Shop bag={bag} update={save} />
      </>}
      {view === "book" && <Book bag={bag} update={save} />}
      {choosing && <div className={styles.routes}>
        {spotIds.map(id => <button type="button" data-fishing-travel={id} key={id} onClick={() => {
          if (spot === id) setPicker(false);
          else onTravel?.(id);
        }}>
          <Icon name="beach" size={24} />
          <span><b>{spots[id].name}</b><small>{fisheries[id].description}</small></span>
          {spot === id ? "Di sini" : <Icon name="arrow" />}
        </button>)}
      </div>}
      {view === "fish" && !choosing && <div className={styles.game}>
        {!atWater && <Pier phase={phase} rod={run?.rod ?? gear.rod} run={run} />}
        <div className={styles.deck}>
          <div className={styles.report} role="status">
            {atWater && catchFish && <div className={styles.trophy}><FishArt fish={catchFish} /></div>}
            {atWater && phase === "baiting" && <div className={styles.trophy}><BaitArt bait={run?.bait ?? gear.bait} /></div>}
            <div className={styles.eyebrow}>
              {catchFish && tier ? <span style={{ color: tier.color }}>{tier.name} · {record}</span> :
                <>{(active && run ? run.rod : gear.rod).name} <span>/</span> {(active && run ? run.bait : gear.bait).name}
                  {!active && <span>×{gear.bait.price ? bag.supplies[gear.bait.id] : "∞"}</span>}</>}
            </div>
            <h3>{catchFish ? catchFish.name + " · " + run!.length + " cm" : title}</h3>
            <p id="fishing-hint">{sold && catchFish ? "Terjual! +" + catchFish.price + " kerang. Rekor tersimpan." :
              !active && run?.bait.price && run.bait !== gear.bait ? "Umpan habis. Roti Laut otomatis terpasang." : hint}</p>
          </div>
          {playing && (phase === "bite" || phase === "reeling") && run &&
            <div className={styles.meters} data-meter={phase}>
              {phase === "reeling" && <div className={styles.track} ref={gauge} data-line="0.42" data-target="0.5" data-safe="true">
                <div ref={zone} className={styles.zone} style={{ width: run.width * 100 + "%" }} />
                <div ref={needle} className={styles.needle} />
              </div>}
              <div className={styles.gain}>
                <span>{phase === "bite" ? "Waktu" : "Progres"}</span>
                <div role="progressbar" aria-label={phase === "bite" ? "Sisa waktu menyentak" : "Progres tangkapan"} aria-valuemin={0} aria-valuemax={100}>
                  <div ref={fill} />
                </div>
                <span ref={value} />
              </div>
            </div>}
          <div className={styles.controls}>
            {paused && <button type="button" className={styles.secondary} onClick={onClose}>Keluar</button>}
            {catchFish && !sold && <button type="button" className={styles.secondary} data-fishing-sell=""
              aria-label={"Jual " + catchFish.name + ", " + catchFish.price + " kerang"}
              onClick={() => { save(sell(bag, catchFish)); setSold(true); fishingCue("coin"); }}>
              Jual <Shell />{catchFish.price}
            </button>}
            <button type="button" ref={action} className={styles.primary} data-fishing-action=""
              aria-describedby="fishing-hint" aria-disabled={playing && phase !== "bite" && phase !== "reeling"}
              onContextMenu={e => e.preventDefault()}
              onPointerDown={e => {
                if ((!e.isPrimary && e.pointerType !== "touch") || e.button !== 0) return;
                clickStarted.current = !playing;
                if (!playing) return;
                if (!document.pointerLockElement) e.currentTarget.setPointerCapture(e.pointerId);
                press(e.pointerId);
              }}
              onPointerCancel={e => release(e.pointerId)}
              onLostPointerCapture={e => release(e.pointerId)}
              onPointerUp={e => release(e.pointerId)}
              onClick={e => {
                if (!playing && e.detail > 0 && !clickStarted.current) return;
                clickStarted.current = false;
                if (paused) setPaused(false);
                else if (!active) start();
                else if (e.detail === 0) {
                  // Aktifkan dengan teknologi bantu: klik bergantian menarik dan melepas.
                  if (input.current === "toggle") release("toggle");
                  else press("toggle");
                }
              }}>
              {button}<kbd>Spasi</kbd>
            </button>
          </div>
          {!active && <div className={styles.loadout}>
            {atWater && onTravel ? <button type="button" data-fishing-spots="" onClick={() => setPicker(true)}>
              <Icon name="map" size={17} />Pindah spot
            </button> :
              run?.bait.price && run.bait !== gear.bait ? "Umpan habis. Roti Laut otomatis terpasang." :
              gear.bait.price ? "Satu umpan terpakai saat melempar." : "Ganti joran dan umpan di Kedai."}
          </div>}
        </div>
      </div>}
      {view !== "fish" && <div className={styles.receipt} role="status">
        {notice || (view === "shop" ? "Jual hasil pancing di Koleksi untuk mendapat kerang." : "Semua jenis ikan bisa didapat dengan Roti Laut.")}
      </div>}
      {temporary && <p className={styles.warn}>Penyimpanan diblokir. Progres hanya bertahan selama sesi ini.</p>}
    </dialog>
  );
}
