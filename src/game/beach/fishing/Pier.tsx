import { useId } from "react";
import { FishArt, RodParts, Spark } from "./TackleArt";
import { tiers, type FishingRun, type Phase, type Rod } from "./angling";
import styles from "./Fishing.module.css";

// Panggung vektor ini menggantikan kamera 3D selama menarik ikan. Tanpa canvas/tekstur kedua.
export function Pier({ phase, rod, run }: { phase: Phase | "ready"; rod: Rod; run: FishingRun | null }) {
  const uid = useId();
  const fill = (key: string) => "url(#" + uid + key + ")";
  const onLine = phase === "waiting" || phase === "bite" || phase === "reeling";
  const reward = phase === "caught" && run;
  return (
    <div className={styles.pier} data-stage={phase}>
      <svg className={styles.bay} aria-hidden="true" viewBox="0 0 720 272" preserveAspectRatio="xMidYMid slice">
        <defs>
          <linearGradient id={uid + "sky"} x2="0" y2="1">
            <stop stopColor="#57479a" /><stop offset=".43" stopColor="#c767a4" />
            <stop offset=".8" stopColor="#ff986d" /><stop offset="1" stopColor="#ffd17a" />
          </linearGradient>
          <linearGradient id={uid + "sea"} x2=".1" y2="1">
            <stop stopColor="#e998a4" /><stop offset=".24" stopColor="#8676aa" />
            <stop offset=".68" stopColor="#495a92" /><stop offset="1" stopColor="#264368" />
          </linearGradient>
          <linearGradient id={uid + "sun"} x2="0" y2="1">
            <stop stopColor="#fffde4" /><stop offset="1" stopColor="#ffc37b" />
          </linearGradient>
          <linearGradient id={uid + "shine"} x2="0" y2="1">
            <stop stopColor="#ffe7aa" /><stop offset="1" stopColor="#ff9d86" stopOpacity=".08" />
          </linearGradient>
          <path id={uid + "palm"} d="M-6 0Q5-66 -12-85Q-28-82 -35-58Q-39-82-21-89Q-38-94-51-77Q-44-100-21-98Q-45-109-58-102Q-42-120-17-106Q-28-127-47-129Q-25-136-9-108Q-3-135 18-123Q3-121-1-102Q20-119 32-94Q20-104 5-94Q24-89 20-68Q11-88-7-85Q9-49 3 0Z" />
        </defs>
        <path d="M0 0H720V138H0Z" fill={fill("sky")} />
        <circle cx="440" cy="113" r="80" fill="#ffca78" opacity=".08" />
        <circle cx="440" cy="113" r="61" fill="#ffdec4" opacity=".17" />
        <circle cx="440" cy="113" r="42" fill={fill("sun")} />
        <g stroke="#ffe1b3" strokeLinecap="round" opacity=".66" fill="none">
          <path d="M315 99H361M455 105H492M486 95H520M351 94H382M408 112H389M178 37H225M231 37H242M530 46H557" strokeWidth="2.6" />
          <path d="M277 55H310M425 62H453M481 51H498M201 92H241M514 76H583M513 100H494" />
        </g>
        <g fill="none" stroke="#573156" strokeWidth="2" strokeLinecap="round">
          <path d="M383 41Q390 40 393 46Q396 40 402 39M394 26Q398 26 400 30Q404 25 409 25M351 37Q355 38 358 42Q361 38 366 38" />
        </g>
        <Spark x={303} y={26} size={0.63} /><Spark x={485} y={36} size={0.5} />
        <Spark x={153} y={62} size={0.54} /><Spark x={246} y={19} size={0.52} />
        <path fill="#9e5d8c" d="M0 45L128 68L184 113L232 80L266 97L319 103L393 131H487L537 95L561 110L606 87L720 74V139H0Z" />
        <path fill="#603d71" d="M0 76L174 106L202 124L246 115L286 124L319 134H512L550 124L575 119L610 103L655 77L720 52V144H0Z" />
        <path fill={fill("sea")} d="M0 134H720V272H0Z" />
        <path fill={fill("shine")} d="M393 134H488L487 138H466L474 142H422L493 147L483 151L376 149L399 155L450 156L495 162L421 165L369 164L462 171L495 178L466 182L396 181L419 189L523 202H466L367 200L414 210L548 236L465 229L316 235L459 251L341 259H571L444 228L386 213L400 191L352 178L424 170L402 156L356 151L428 141H391Z" />
        <g strokeLinecap="round" fill="none">
          <path d="M9 144H95M230 146H354M369 141H418M499 143H540M568 149H692M309 159H350M358 175H396M311 191H354M397 211H458M582 180H657M267 223H339M330 243H380M475 268H526M648 213H699M493 163H534" stroke="#ffd6af" strokeWidth="2.5" opacity=".61" />
          <path d="M311 219L368 216M543 171L579 168M569 235L675 236M634 198H698M234 169L277 168M289 256H304M462 206H496M68 182H143M152 144H190" stroke="#513e79" strokeWidth="4.5" opacity=".54" />
        </g>
        <g fill="#37244d">
          <path d="M0 82L95 101L141 129L185 136L201 153L0 157ZM566 136L582 116L629 107L656 85L720 56V139Z" />
          <use href={"#" + uid + "palm"} transform="translate(142 137) scale(-.82 .82)" />
          <use href={"#" + uid + "palm"} transform="translate(94 124) scale(.98)" />
          <use href={"#" + uid + "palm"} transform="translate(628 114) scale(.65)" />
          <use href={"#" + uid + "palm"} transform="translate(687 107) scale(.89)" />
          <path d="M569 129L575 84H584L592 130M570 78L580 69L590 78V82H570Z" />
          <path d="M574 81H585V90H574Z" fill="#ffebb1" />
          <path d="M571 86L513 102L512 88Z" fill="#fff5c2" opacity=".23" />
        </g>
        <g stroke="#201a3c" strokeWidth="3" strokeLinejoin="round">
          <path d="M0 221L245 228V244L165 272H0Z" fill="#472846" />
          <path d="M0 217L245 228L168 272H0Z" fill="#b76457" />
          <path d="M37 272L147 224M105 272L196 226M0 255L78 221M4 232L28 219" />
          <path d="M0 218L241 229" stroke="#ffbe77" strokeWidth="5" />
          <path d="M153 265L151 166Q173 157 195 168L191 267Z" fill="#69394d" />
          <path d="M151 178L195 185M151 187L194 195" stroke="#df8969" strokeWidth="7" />
          <ellipse cx="173" cy="165" rx="22" ry="6" fill="#eca56c" />
        </g>
        {!reward && <>
          <g transform="translate(139 77) scale(1.53)"><RodParts rod={rod} /></g>
          <path d={onLine ? "M393 109Q478 112 501 186" : "M393 109Q401 132 394 150"}
            stroke="#fff4db" fill="none" strokeWidth="1.75" />
          <g transform={onLine ? "translate(501 186)" : "translate(394 150)"}>
            {onLine && <g fill="none" stroke="#fff5cc">
              <ellipse rx="24" ry="4" cy="8" strokeWidth="2" />
              <ellipse className={styles.ripple} rx="37" ry="7" cy="9" />
            </g>}
            <g className={onLine ? styles.float : undefined}>
              <rect x="-2" y="-12" width="4" height="15" rx="2" fill="#542348" />
              <circle r="9" fill="#fff1ce" stroke="#532745" strokeWidth="2" />
              <path d="M-8 0a8 8 0 0 1 16 0Z" fill="#ff472c" />
            </g>
          </g>
          {onLine && <path className={styles.shadow} opacity=".6" fill="#15264b"
            d="M461 220Q478 202 509 217L529 210L522 222L528 233L509 226Q478 240 461 220" />}
          {phase === "bite" && <g transform="translate(517 144)">
            <path fill="#ffd268" stroke="#421b42" strokeWidth="3.3" d="M-14 -16L8 -16L14 -6L10 11L0 23L-9 11L-16 4Z" />
            <path d="M-2 -8L-1 3M-1 9V10" stroke="#431737" strokeWidth="4.5" strokeLinecap="round" />
          </g>}
        </>}
      </svg>
      {reward && <div className={styles.prize} style={{ color: tiers[run.fish.tier].color }}>
        <FishArt fish={run.fish} />
      </div>}
    </div>
  );
}
