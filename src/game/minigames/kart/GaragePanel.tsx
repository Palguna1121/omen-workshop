import { useRef } from "react";
import { Icon } from "../../../ui/Icon";
import { livery, modelIds, models, paintIds, paints, rimIds, rims, type Build, type Model } from "./garage";
import styles from "./GaragePanel.module.css";

// Side profiles keep all five choices visible even on a narrow screen.
// The rotating 3D view next to them is the actual in-game mesh.
function Silhouette({ model }: { model: Model }) {
  const { hull, trim, accent } = models[model].paint;
  return (
    <svg aria-hidden="true" viewBox="0 0 88 56" width="78" height="50">
      {model === "bara" && <>
        <path d="M7 34 15 23l17-3 9-9h17l10 9 11-8-3 19-5 9H14z" fill={hull} />
        <path d="M35 23 43 14h13l8 10zM25 29h39v12H25z" fill={trim} />
        <path d="M14 22h17l-3 4H11zm30-8v10h-4V14zm20 5 18-8-6 9zM32 33h18v4H32z" fill={accent} />
      </>}
      {model === "pop" && <>
        <path d="M7 32Q23 12 34 18l18 3q15-16 28 4v15H7z" fill={hull} />
        <path d="M5 32h73l-4 9H4zm58-11 12-9q10-4 4 6l-7 8z" fill={accent} />
        <path d="M46 7q10-6 15 3 10-8 16-2l-4 10-12-4-10 4zM4 21l16-1-3 12H5z" fill="#ff82ac" />
        <path d="M7 24h10l-3 5H8z" fill="#322349" />
      </>}
      {model === "volt" && <>
        <path d="M2 34 34 16 47 20 71 8l9 6-4 24H18z" fill={hull} />
        <path d="m4 33 32-10 21 3-8 13H24zm57-16 21-3-4 9H59z" fill={trim} />
        <path d="m2 34 36-18-8 9zm28 2 17-6 12 3-21 7zm31-17 10-7 11 4-8 4z" fill={accent} />
      </>}
      {model === "bahtera" && <>
        <path d="m2 15 20 12 47-4 16-8-10 18-16 7H18Z" fill={hull} />
        <path d="M20 26h56v4H20zM4 16l11 3-4 4zM12 37h58v4H12z" fill={accent} />
        <path d="m15 24 11-9 12 9zm21-1 13-9 12 9zm8-11 14-9 13 9zm12 9 13-8 10 8z" fill="#5fb4c7" />
      </>}
      {model === "classic" && <>
        <path d="M5 29h26l7-8 16 3 3-11h7v14h14v13H5z" fill={hull} />
        <path d="M65 19h5v8h-5zM3 36h78v6H3z" fill={trim} />
        <path d="M60 13h22v6H60zM17 28h15v4H17z" fill={accent} />
      </>}
      {[21, 65].map((x) => (
        <g key={x}>
          <circle cx={x} cy={39} r={model === "bara" ? 13 : 11} fill="#181323" />
          <circle cx={x} cy={39} r="7" fill={trim} stroke={accent} strokeWidth="2.3" />
          <circle cx={x} cy={39} r="2.5" fill={hull} />
        </g>
      ))}
    </svg>
  );
}

type Props = {
  build: Build; change: (build: Build) => void;
  angle: number; rotate: (angle: number) => void;
  apply: () => void; cancel: () => void;
};

export function GaragePanel({ build, change, angle, rotate, apply, cancel }: Props) {
  const drag = useRef<{ id: number; x: number; angle: number } | null>(null);
  const car = models[build.model];
  const turn = (degrees: number) => rotate((Math.round(degrees) % 360 + 360) % 360);
  return (
    <section role="dialog" aria-modal="true" aria-label="Garasi" data-garage="" tabIndex={-1} className={styles.garage}>
      <div className={styles.viewer}>
        <div className={styles.head}>
          <button type="button" aria-label="Batal" onClick={cancel}>← Kembali</button>
          <span>Garasi <i>/</i> 0{modelIds.indexOf(build.model) + 1}</span>
        </div>
        <div className={styles.drag} role="slider" aria-label="Putar mobil" tabIndex={0}
          aria-valuemin={0} aria-valuemax={359} aria-valuenow={angle} aria-valuetext={angle + " derajat"}
          onKeyDown={(event) => {
            if (event.key === "Home") turn(0);
            else if (event.key === "ArrowLeft") turn(angle - 30);
            else if (event.key === "ArrowRight") turn(angle + 30);
            else return;
            event.preventDefault();
          }}
          onPointerDown={(event) => {
            if (!event.isPrimary) return;
            event.currentTarget.setPointerCapture(event.pointerId);
            drag.current = { id: event.pointerId, x: event.clientX, angle };
          }}
          onPointerMove={(event) => {
            if (drag.current?.id === event.pointerId) {
              turn(drag.current.angle + (drag.current.x - event.clientX) * 0.72);
            }
          }}
          onLostPointerCapture={() => { drag.current = null; }}
          onPointerCancel={() => { drag.current = null; }}
          onPointerUp={() => { drag.current = null; }}
        />
        <div className={styles.caption}>
          <button type="button" aria-label="Putar ke kiri" onClick={() => turn(angle - 45)}>↶</button>
          <div aria-live="polite">
            <strong>{car.name}</strong>
            <span>{car.family} · Geser untuk memutar</span>
          </div>
          <button type="button" aria-label="Putar ke kanan" onClick={() => turn(angle + 45)}>↷</button>
        </div>
      </div>
      <div className={styles.panel}>
        <div className={styles.inner}>
          <div className={styles.logo}><span>Turbo Tabrak</span><h2>Garasi</h2></div>
          <div className={styles.field}>
            <h3>Model mobil</h3>
            <div className={styles.models}>
              {modelIds.map((id) => (
                <button type="button" key={id} aria-label={"Pilih " + models[id].name} title={models[id].name}
                  aria-pressed={id === build.model} onClick={() => change({ ...build, model: id })}>
                  <Silhouette model={id} />
                </button>
              ))}
            </div>
          </div>
          <div className={styles.field}>
            <h3>Warna bodi <span>{paints[build.paint].name}</span></h3>
            <div className={styles.paints}>
              {paintIds.map((id) => {
                const palette = livery(build.model, id);
                return (
                  <button type="button" key={id} aria-label={"Warna " + paints[id].name} title={paints[id].name}
                    aria-pressed={id === build.paint} onClick={() => change({ ...build, paint: id })}>
                    <i style={{ background: "linear-gradient(135deg, " + palette.hull + " 57%, " + palette.accent + " 58%)" }} />
                  </button>
                );
              })}
            </div>
          </div>
          <div className={styles.field}>
            <h3>Velg</h3>
            <div className={styles.rims}>
              {rimIds.map((id) => (
                <button type="button" key={id} aria-label={"Velg " + rims[id]} aria-pressed={id === build.rim}
                  onClick={() => change({ ...build, rim: id })}>{rims[id]}</button>
              ))}
            </div>
          </div>
          <button type="button" className={styles.apply} onClick={apply}>Pakai mobil <Icon name="arrow" /></button>
        </div>
      </div>
    </section>
  );
}
