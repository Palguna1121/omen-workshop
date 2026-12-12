"use client";

import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import styles from "./AppDisplay.module.css";

type Prompt = Event & { prompt: () => Promise<unknown>; userChoice: Promise<{ outcome: "accepted" | "dismissed" }> };
type BrowserDocument = Document & {
  webkitFullscreenElement?: Element | null;
  webkitFullscreenEnabled?: boolean;
  webkitExitFullscreen?: () => Promise<void> | void;
};
type BrowserRoot = HTMLElement & { webkitRequestFullscreen?: () => Promise<void> | void };

function requestFull(d: BrowserDocument, root: BrowserRoot) {
  // Prefer the standard API if present, including a document-level denial;
  // Safari's legacy prefix is only used when the standard method is absent.
  if (typeof root.requestFullscreen === "function") return d.fullscreenEnabled !== false ? () => root.requestFullscreen() : null;
  if (typeof root.webkitRequestFullscreen === "function" && d.webkitFullscreenEnabled !== false) return () => root.webkitRequestFullscreen?.();
  return null;
}

const AppContext = createContext<{
  fullscreen: boolean; canFullscreen: boolean; installed: boolean; ios: boolean;
  secure: boolean; installReady: boolean; toggleFullscreen: () => void; install: () => void;
  feedback: string;
} | null>(null);

export function AppDisplayProvider({children}: {children: ReactNode}) {
  const deferred = useRef<Prompt | null>(null);
  const [platform,setPlatform] = useState({
    fullscreen: false, canFullscreen: false, installed: false, ios: false, secure: false,
  });
  const [installReady,setInstallReady] = useState(false);
  const [feedback,setFeedback] = useState("");
  useEffect(() => {
    const d = document as BrowserDocument;
    const root = d.documentElement as BrowserRoot;
    const standalone = matchMedia("(display-mode: standalone)");
    const launchedFull = matchMedia("(display-mode: fullscreen)");
    const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
    const sync = () => setPlatform({
      fullscreen: Boolean(d.fullscreenElement || d.webkitFullscreenElement),
      canFullscreen: Boolean(requestFull(d,root)),
      installed: standalone.matches || (launchedFull.matches && !(d.fullscreenElement || d.webkitFullscreenElement)) ||
        Boolean((navigator as Navigator & {standalone?:boolean}).standalone),
      ios,
      secure: window.isSecureContext,
    });
    const prepare = (event: Event) => {
      const prompt = event as Prompt;
      if (typeof prompt.prompt !== "function") return;
      event.preventDefault();
      deferred.current = prompt;
      setInstallReady(true);
    };
    const installed = () => {
      deferred.current = null;
      setInstallReady(false);
      setFeedback("Workshop Omen berhasil dipasang. Buka dari ikon aplikasinya.");
      sync();
    };
    d.addEventListener("fullscreenchange",sync);
    d.addEventListener("webkitfullscreenchange",sync);
    for (const query of [standalone,launchedFull]) {
      if (typeof query.addEventListener === "function") query.addEventListener("change",sync);
      else query.addListener(sync);
    }
    window.addEventListener("beforeinstallprompt",prepare);
    window.addEventListener("appinstalled",installed);
    sync();
    if (process.env.NODE_ENV === "production" && window.isSecureContext && "serviceWorker" in navigator) {
      // This starts early enough for install eligibility, but takes no 3D assets offline.
      void navigator.serviceWorker.register("/omen-sw.js", {scope:"/", updateViaCache:"none"}).catch(() => undefined);
    }
    return () => {
      d.removeEventListener("fullscreenchange",sync);
      d.removeEventListener("webkitfullscreenchange",sync);
      for (const query of [standalone,launchedFull]) {
        if (typeof query.removeEventListener === "function") query.removeEventListener("change",sync);
        else query.removeListener(sync);
      }
      window.removeEventListener("beforeinstallprompt",prepare);
      window.removeEventListener("appinstalled",installed);
    };
  }, []);

  async function toggleFullscreen() {
    const d = document as BrowserDocument;
    const root = d.documentElement as BrowserRoot;
    setFeedback("");
    try {
      if (d.fullscreenElement && d.exitFullscreen) await d.exitFullscreen();
      else if (d.webkitFullscreenElement && d.webkitExitFullscreen) await d.webkitExitFullscreen();
      else {
        const request = requestFull(d,root);
        if (request) await request();
        else setFeedback("Browser ini tidak mendukung layar penuh untuk game. Buka lewat ikon aplikasi agar bilah browser tidak tampil.");
      }
    } catch {
      setFeedback("Browser tidak mengizinkan layar penuh. Coba buka dari ikon aplikasi di layar utama.");
    }
  }

  async function install() {
    const prompt = deferred.current;
    if (!prompt) return;
    deferred.current = null;
    setInstallReady(false);
    setFeedback("");
    try {
      await prompt.prompt();
      const choice = await prompt.userChoice;
      setFeedback(choice.outcome === "accepted" ? "Pemasangan disetujui. Buka Workshop Omen dari ikon aplikasi."
        : "Pemasangan dibatalkan. Kamu masih bisa memakai menu browser.");
    } catch {
      setFeedback("Dialog pemasangan belum bisa dibuka. Coba gunakan menu browser.");
    }
  }

  return <AppContext.Provider value={{...platform,installReady,feedback,toggleFullscreen,install}}>{children}</AppContext.Provider>;
}

export function DisplaySettings() {
  const app = useContext(AppContext);
  if (!app) return null;
  return <section className={styles.panel} aria-label="Layar dan aplikasi" data-display-settings="">
    <div className={styles.row}>
      <div><strong>Fullscreen</strong><small>{app.installed ? "Aplikasi terbuka tanpa bilah browser." : "Sembunyikan bilah browser saat bermain."}</small></div>
      <button type="button" data-omen-fullscreen="" aria-pressed={app.fullscreen} onClick={app.toggleFullscreen}>
        {app.fullscreen ? "Keluar layar penuh" : "Layar penuh"}
      </button>
    </div>
    {!app.canFullscreen && !app.installed && <p>Kalau browser HP tidak mendukung fullscreen, pasang dan buka dari ikon aplikasi.</p>}
    <div className={styles.row}>
      <div><strong>Workshop Omen</strong><small>{app.installed ? "Mode aplikasi aktif" : "Pasang ke layar utama (PWA)"}</small></div>
      {!app.installed && app.installReady && <button type="button" data-omen-install="" onClick={app.install}>Pasang aplikasi</button>}
    </div>
    {!app.installed && !app.installReady && <p data-install-guide="">{!app.secure
      ? "Untuk memasang di HP, buka situs lewat HTTPS."
      : app.ios ? "Di Safari, ketuk Bagikan → Tambahkan ke Layar Utama. Jika ada opsi Buka sebagai App Web, aktifkan."
        : "Di Chrome atau Edge, buka menu ⋮ → Pasang aplikasi atau Tambahkan ke layar utama. Kalau sedang di browser dalam aplikasi lain, buka tautannya di Chrome."}</p>}
    <p className={styles.feedback} role="status">{app.feedback}</p>
  </section>;
}
