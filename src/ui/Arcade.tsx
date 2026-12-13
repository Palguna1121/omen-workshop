import { Component, useEffect, useRef, useState, type ReactNode } from "react";
import { Icon } from "./Icon";
import { DisplaySettings } from "./AppDisplay";
import { Dialog } from "./Dialog";
import styles from "./Arcade.module.css";

export const games = [
  { id: "runner", number: "01", type: "Endless runner", title: "Operasi Bayangan", description: "Amankan Spike di dermaga. Hindari peti dan palang yang menghadang.", action: "Mulai berlari" },
  { id: "kart", number: "02", type: "Balap arcade", title: "Turbo Tabrak", description: "Pilih 3 sirkuit. Balap sebagai Omen melawan Diluc, Raiden, dan Yae.", action: "Masuk sirkuit" },
  { id: "beach", number: "03", type: "Memancing", title: "Pantai Bara", description: "Pilih joran, lempar umpan dari dermaga, atau naik perahu ke lepas pantai.", action: "Ke pantai" },
  { id: "rail", number: "04", type: "Duel stunt · 1v1", title: "Rel Arunika", description: "Dua rel, dua putaran. Lewati loop dan salip Vesper dengan timing gas dan swipe.", action: "Masuk skyway" },
] as const;
export type ArcadeGame = (typeof games)[number]["id"];

function ArcadeArt({ game }: { game: ArcadeGame }) {
  if (game === "rail") return <svg className={styles.art} viewBox="0 0 400 182" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
    <path fill="#364a58" d="M0 0h400v182H0z"/>
    <circle cx="313" cy="55" r="35" fill="#f2bc85"/>
    <path fill="#546970" d="M0 130V93l50-48 52 28 44 45 54-25 43 8 58 40 64-26 35 8v59H0z"/>
    <path fill="#283d49" d="M0 159 100 86q64-39 101 11t115 21l84-29v93H0z"/>
    <path d="M-4 154q120-85 177-47t124 7l109-44M-4 171q120-85 177-47t124 7l109-44" fill="none" stroke="#83dcd4" strokeWidth="3"/>
    <path fill="#18303a" stroke="#9bf8e9" strokeWidth="2" d="M115 113 144 96l27 5 10 14-22 15-31 1z"/>
    <path fill="#abbab9" stroke="#f0ae81" strokeWidth="2" d="M176 126 199 111l24 4 8 13-18 12-27 1z"/>
    <path d="m217 78 15-17 15 17m-15-14v31" fill="none" stroke="#b1fff1" strokeWidth="4" strokeLinecap="round"/>
  </svg>;
  return (
    <svg className={styles.art} viewBox="0 0 400 182" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <circle cx={game === "runner" ? 290 : game === "kart" ? 320 : 232} cy="64" r="33" fill="currentColor" opacity=".8" />
      <path d="M0 104 72 64l64 45 61-30 62 26 63-26 78 27v76H0z" fill="#3b244d" />
      <path d="M0 133 56 99l61 26 62-34 49 35 73-20 99 32v44H0z" fill="#27203c" />
      {game === "runner" ? <>
        <path d="M56 182 177 102h47l122 80z" fill="#684878" />
        <path d="m105 181 86-79m104 79-86-79" stroke="#ffcab3" opacity=".55" strokeDasharray="8 7" />
        {[[202,117,.75],[246,137,.9],[165,162,1.1]].map(([x,y,scale]) => (
          <g key={x} transform={`translate(${x} ${y}) scale(${scale})`}>
            <path d="M-14 10-10-9l10-8 10 8 4 19-6 5H-8z" fill="#251a3b" stroke="currentColor" />
            <path d="m0-12 6 8-6 12-6-12z" fill="#84f4ff" />
            <path d="m-12 9 6-1m12 0 6 1" stroke="#fff3ee" strokeWidth="2" />
          </g>
        ))}
      </> : game === "kart" ? <>
        <path d="M5 148q81-57 189-33c46 10 105 26 208-8v75H0z" fill="#3e3257" />
        <path d="M0 168q89-50 196-31c72 13 136 31 205 1" fill="none" stroke="#f8dbc5" strokeWidth="3" strokeDasharray="12 11" opacity=".7" />
        <g transform="translate(160 85)">
          <ellipse cx="57" cy="68" rx="76" ry="12" fill="#171126" opacity=".7" />
          <path d="M-4 41h121v28H-4z" fill="#1c182b" />
          <path d="M-5 35 27 20h57l32 16-6 24H0z" fill="currentColor" />
          <path d="m25 27 12-24h38l13 24z" fill="#201b35" />
          <path d="M2 39h19l-2 8H4zm96 0h15l-2 8H98z" fill="#fff0bd" />
        </g>
      </> : <>
        <path d="M0 110h400v72H0z" fill="#245168" />
        <path d="M0 135q48 8 89-2t78 1 85-4 76 7 72-3v48H0z" fill="#173c58" />
        <path d="M219 115h40m-24 6h37m-30 7h31m-32 9h19m-18 12h44" stroke="currentColor" opacity=".68" strokeWidth="3" strokeLinecap="round" />
        <path d="M0 128h94v8H0zm58 7h8v24h-8zm26 0h7v21h-7zM76 126q14-52-9-74 33 17 18 74z" fill="#251934" />
        <path d="M72 58Q35 34 19 73q29-14 48-12-38 1-27 36 10-27 31-35 25 2 32 26 11-34-24-33 20-16 48-8-24-25-51 5-9-29-36-23 21 6 32 29z" fill="#251934" />
        <ellipse cx="182" cy="154" rx="66" ry="6" fill="#102e49" />
        <path d="m190 121 27-50q16-27 42-17" fill="none" stroke="#fbe8c1" strokeWidth="3.5" strokeLinecap="round" />
        <path d="M259 54q50 3 50 87" fill="none" stroke="#efc9c6" strokeWidth="1.5" />
        <path d="M309 133v10" stroke="#ff835a" strokeWidth="6" strokeLinecap="round" />
        <path d="M153 101h42l7 25h-52z" fill="#261e39" />
        <path d="M158 105h14v12h-15zm19 0h13l3 12h-16z" fill="#ffe1a6" />
        <path d="M144 102h57l-4-7h-49zm-26 18h107l26-8-13 21-14 14h-91z" fill="#ec7252" />
        <path d="m123 130 110-2 10-4-15 18-93 3z" fill="#ffe5b6" />
        <path d="M132 141h99l-9 10h-83z" fill="#201c35" />
        <path d="M90 146h31m92 10h32m55-12h19m-165 21h42m90-1h46" stroke="#85eadb" strokeWidth="3" strokeLinecap="round" />
      </>}
    </svg>
  );
}

export function Arcade({ choose, onClose, returnTo }: {
  choose: (game: ArcadeGame) => void;
  onClose: () => void;
  returnTo: ArcadeGame | null;
}) {
  const main = useRef<HTMLElement>(null);
  const [display,setDisplay] = useState(false);
  useEffect(() => {
    (returnTo && main.current?.querySelector<HTMLButtonElement>(`[data-arcade-game="${returnTo}"]`) || main.current)?.focus();
  }, [returnTo]);

  return (
    <main
      className={styles.shell}
      ref={main}
      tabIndex={-1}
      aria-labelledby="arcade-title"
    >
      <div className={styles.inner}>
        <div className={styles.topActions}>
          <button type="button" className={styles.back} onClick={onClose}>
            <span aria-hidden="true">←</span> Kembali ke Workshop
          </button>
          <button type="button" className={styles.back} aria-label="Pengaturan layar" onClick={() => setDisplay(true)}>
            <Icon name="sliders" size={19} /><span className={styles.settingsLabel}>Pengaturan layar</span>
          </button>
        </div>
        {display && <Dialog title="Pengaturan layar" subtitle="Arcade Senja" onClose={()=>setDisplay(false)}><DisplaySettings/></Dialog>}
        <header className={styles.heading}>
          <span className={styles.kicker}><Icon name="arcade" size={17} /> Workshop Omen · Pilih permainan</span>
          <h1 id="arcade-title">Arcade <em>Senja</em></h1>
          <p>Lari di dermaga, balapan, duel dua rel, atau memancing di laut lepas.</p>
        </header>
        <div className={styles.grid}>
          {games.map((game) => (
            <button type="button" className={`${styles.card} ${styles[game.id]}`} key={game.id}
              data-arcade-game={game.id} onClick={() => choose(game.id)}>
              <div className={styles.artFrame}><ArcadeArt game={game.id} /><span>{game.number}</span></div>
              <div className={styles.copy}>
                <span className={styles.kicker}>{game.type}</span>
                <h2>{game.title}</h2>
                <p>{game.description}</p>
                <span className={styles.play}>{game.action} <Icon name="arrow" size={18} /></span>
              </div>
            </button>
          ))}
        </div>
        <p className={styles.footer}>Bisa dimainkan dengan keyboard atau layar sentuh.</p>
      </div>
    </main>
  );
}

export function ArcadeLoading({ onExit, area }: { onExit?: () => void; area?: string }) {
  return <main className={`${styles.shell} ${styles.center}`}>
    <div className={styles.inner}>
      <p className={styles.kicker} role="status"><Icon name="arcade" size={22} /> Menyiapkan {area ?? "arena"}…</p>
      {onExit && <button type="button" className={styles.back} onClick={onExit}>← Kembali ke Arcade</button>}
    </div>
  </main>;
}

export class ArcadeBoundary extends Component<{ children: ReactNode; onExit: () => void; area?: string }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() {
    if (!this.state.failed) return this.props.children;
    return <main className={`${styles.shell} ${styles.center}`}>
      <div className={styles.inner}>
        <h1>{this.props.area ?? "Arena"} belum bisa dibuka</h1>
        <p>WebGL atau berkas permainannya belum siap. Coba pilih permainan lain di Arcade Senja.</p>
        <button type="button" className={styles.back} onClick={this.props.onExit}>← Kembali ke Arcade</button>
      </div>
    </main>;
  }
}
