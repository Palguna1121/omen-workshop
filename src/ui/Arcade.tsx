import { Component, useEffect, useRef, type ReactNode } from "react";
import { Icon } from "./Icon";
import styles from "./Arcade.module.css";

export type ArcadeGame = "runner" | "kart";

const games = [
  { id: "runner", number: "01", type: "Endless runner", title: "Operasi Bayangan", description: "Bawa pulang Spike yang tercecer. Geser lajur, lompat, dan merunduk sebelum jalur tertutup.", action: "Mulai berlari" },
  { id: "kart", number: "02", type: "Balap arcade", title: "Turbo Tabrak", description: "Kejar Omen dalam tiga putaran. Pakai NOS sejak start, lalu isi Pulse untuk menyenggol lawan.", action: "Masuk sirkuit" },
] as const;

function ArcadeArt({ game }: { game: ArcadeGame }) {
  return (
    <svg className={styles.art} viewBox="0 0 400 182" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <circle cx={game === "runner" ? 290 : 320} cy="64" r="33" fill="currentColor" opacity=".8" />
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
      </> : <>
        <path d="M5 148q81-57 189-33c46 10 105 26 208-8v75H0z" fill="#3e3257" />
        <path d="M0 168q89-50 196-31c72 13 136 31 205 1" fill="none" stroke="#f8dbc5" strokeWidth="3" strokeDasharray="12 11" opacity=".7" />
        <g transform="translate(160 85)">
          <ellipse cx="57" cy="68" rx="76" ry="12" fill="#171126" opacity=".7" />
          <path d="M-4 41h121v28H-4z" fill="#1c182b" />
          <path d="M-5 35 27 20h57l32 16-6 24H0z" fill="currentColor" />
          <path d="m25 27 12-24h38l13 24z" fill="#201b35" />
          <path d="M2 39h19l-2 8H4zm96 0h15l-2 8H98z" fill="#fff0bd" />
        </g>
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
  useEffect(() => {
    (returnTo && main.current?.querySelector<HTMLButtonElement>(`[data-arcade-game="${returnTo}"]`) || main.current)?.focus();
  }, [returnTo]);

  return (
    <main
      className={styles.shell}
      ref={main}
      tabIndex={-1}
      aria-labelledby="arcade-title"
      onKeyDown={(event) => { if (event.key === "Escape") onClose(); }}
    >
      <div className={styles.inner}>
        <button type="button" className={styles.back} onClick={onClose}>
          <span aria-hidden="true">←</span> Kembali ke Workshop
        </button>
        <header className={styles.heading}>
          <span className={styles.kicker}><Icon name="arcade" size={17} /> Workshop Omen · Pilih permainan</span>
          <h1 id="arcade-title">Arcade <em>Senja</em></h1>
          <p>Dua cara lain menjelajahi bukit. Ambil lintasan dengan kaki atau rebut garis finis di balik kemudi.</p>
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
      {onExit && <button type="button" className={styles.back} onClick={onExit}>← Kembali ke {area ? "Workshop" : "Arcade"}</button>}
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
        <p>WebGL atau berkas permainannya belum siap. Workshop tetap bisa dibuka kembali.</p>
        <button type="button" className={styles.back} onClick={this.props.onExit}>← Kembali ke {this.props.area ? "Workshop" : "Arcade"}</button>
      </div>
    </main>;
  }
}
