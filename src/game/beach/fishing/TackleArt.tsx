import { useId } from "react";
import { tiers, type Bait, type Fish, type Rod } from "./angling";

export function Shell() {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" width="20" height="20">
      <path d="M3 14C-1 11 2 7 5 7C5 4 8 3 10 4Q12 1 15 4Q20 3 20 8C24 9 24 13 21 15L16 19L17 21H7L8 19Z"
        stroke="#9c583a" strokeWidth="1.3" fill="#ffca69" strokeLinejoin="round" />
      <path d="M6 9L10 17L9 6M13 17L17 6M15 17L20 11" stroke="#dc793b" strokeWidth="1.65" strokeLinecap="round" fill="none" />
      <path d="M12 6V15M9 19H15" stroke="#fff0b4" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

export function Spark({ x, y, size = 1 }: { x: number; y: number; size?: number }) {
  return <path transform={"translate(" + x + " " + y + ") scale(" + size + ")"} fill="#fff5c9" stroke="none"
    d="M0 -8 Q1 -1 6 0Q1 1 0 8Q-1 1 -6 0Q-1 -1 0 -8" />;
}

function Eye({ x, y, r = 7 }: { x: number; y: number; r?: number }) {
  return (
    <g stroke="none">
      <circle cx={x} cy={y + 0.6} r={r + 1.6} fill="#ffecbf" />
      <circle cx={x} cy={y} r={r} fill="#211a38" />
      <circle cx={x - r * 0.27} cy={y - r * 0.35} r={r * 0.34} fill="white" />
    </g>
  );
}

const colors: Record<Fish["id"], [string, string]> = {
  badut: ["#ffd76b", "#fb532c"], buntal: ["#d3fa62", "#3cbb74"],
  pari: ["#73deee", "#4956c3"], marlin: ["#5de6ff", "#2d59bb"],
  koi: ["#ffb3e2", "#9561ff"], sungut: ["#cb93ff", "#5332b2"],
  arwana: ["#fff490", "#f27931"], kuda: ["#fff594", "#ff9957"],
  naga: ["#ff9a41", "#bd1b48"], feniks: ["#ffdb70", "#f84249"],
};

// Kontur dan sirip yang sama digunakan di halaman koleksi dan hasil tangkapan.
function FishBody({ id, body }: { id: Fish["id"]; body: string }) {
  switch (id) {
    case "badut": return <>
      <path fill={body} d="M109 56Q149 22 158 33Q172 56 157 81Q149 90 109 63M53 39Q55 9 78 22Q117 9 119 41M93 75Q110 99 129 81L110 67" />
      <path fill={body} d="M17 54Q43 10 95 33Q118 42 132 56Q126 82 66 85Q27 85 18 66L24 62Z" />
      <path fill="#fff5e3" d="M47 30Q35 56 53 84L68 85Q48 60 63 27ZM88 30Q98 57 83 83L98 80Q112 62 102 36ZM120 47L117 74L128 65L132 56Z" />
      <path fill="#ffaf48" d="M67 57Q100 55 87 73Q78 79 67 67" />
      <path d="M25 61Q33 65 37 59M142 50L153 43M142 57L155 58M142 65L153 71" fill="none" />
      <Eye x={35} y={49} />
    </>;
    case "buntal": return <>
      <path fill="#ffc85b" d="M111 53Q159 28 157 49L153 57Q165 72 151 76Q139 75 115 66M63 27L78 6L91 27" />
      <path fill={body} d="M22 56L13 43L30 41L26 26L41 29L46 14L59 22L70 10L79 21L92 12L99 26L118 22L116 40L134 43L127 56L139 70L120 73L118 88L102 84L96 99L82 91L69 102L59 89L45 94L41 81L25 82L30 68L16 68Z" />
      <ellipse cx="73" cy="69" rx="43" ry="23" fill="#fff3bb" stroke="none" />
      <path d="M85 50Q117 43 104 62Q95 69 84 59" fill="#ffbc42" />
      <path d="M42 65Q38 71 28 67Q19 54 34 58Q44 56 42 65" fill="#ff9890" />
      <path d="M63 31h1M91 34h1M110 42h1M76 48h1M70 73h1M88 80h1" fill="none" stroke="#428054" strokeWidth="5" />
      <Eye x={49} y={47} r={9} />
    </>;
    case "pari": return <>
      <path d="M98 65C133 64 156 69 165 38Q166 25 175 23" fill="none" strokeWidth="5" />
      <path d="M98 65C133 64 156 69 165 38Q166 25 175 23" fill="none" stroke="#79e7f0" strokeWidth="1.8" />
      <path fill={body} d="M24 47Q15 37 9 39Q9 54 21 55Q11 59 9 69Q15 70 26 63C54 72 56 101 107 100Q91 77 133 62Q101 34 124 10Q86 9 55 35Z" />
      <path fill="#243b91" stroke="none" d="M34 52Q72 40 106 19Q87 48 121 61Q82 67 96 91Q64 68 34 58" />
      <path d="M51 52L75 37L81 61L101 56M63 58L74 72L81 61" fill="none" stroke="#bdeaff" strokeWidth="1" />
      <path d="M38 62Q49 69 53 63" fill="none" />
      <Spark x={75} y={37} /><Spark x={80} y={61} size={0.75} /><Spark x={101} y={56} size={0.54} />
      <Eye x={37} y={49} r={4.5} />
    </>;
    case "marlin": return <>
      <path d="M62 45Q98 -3 100 15L107 23L114 19L116 31L122 32L117 49" fill="#3479de" />
      <path d="M84 35L95 21M98 39L104 28M106 44L113 30" stroke="#78f9ff" />
      <path fill={body} d="M5 58L43 49Q86 19 142 56Q160 47 170 20L166 57L175 87L141 65Q114 77 87 76Q48 76 41 61Z" />
      <path d="M42 58Q94 53 137 61Q73 87 42 58" fill="#cffcff" stroke="none" />
      <path d="M75 56Q84 80 109 91L96 64M109 67Q133 88 131 75L123 63" fill="#529bfd" />
      <path d="M86 43L91 49M99 44L104 50M112 47L117 52" stroke="#cdfdff" strokeWidth="3.8" />
      <Eye x={58} y={50} r={5} />
    </>;
    case "koi": return <>
      <path d="M100 49C136 4 151 31 174 9Q171 44 141 51Q162 48 170 79Q159 68 129 77Q116 76 106 60M67 37Q94 8 133 18L88 44M88 71Q119 96 151 87L109 63" fill="#d7a0fd" />
      <path d="M108 51Q137 22 165 21M122 62Q143 57 164 72M102 70Q126 85 141 86" fill="none" stroke="#fff2ec" />
      <path fill={body} d="M14 59Q27 25 78 30Q113 33 133 54Q89 76 66 79Q19 86 14 59" />
      <path d="M21 50Q28 36 53 34Q35 50 58 57Q69 58 61 78Q38 81 26 72Z M78 33Q63 55 84 53Q98 57 104 41 M110 47Q109 56 121 58L130 54" fill="#ffe9ee" stroke="none" />
      <path d="M55 58C77 54 79 83 99 86Q65 96 55 58" fill="#9160eb" />
      <path d="M22 67Q3 77 9 85M29 72Q24 88 39 89" fill="none" stroke="#ffd9cd" strokeWidth="2.6" />
      <Spark x={67} y={42} /><Spark x={98} y={55} size={0.6} /><Spark x={139} y={40} size={0.75} />
      <Eye x={34} y={55} />
    </>;
    case "sungut": return <>
      <path fill="#e1a9ff" d="M119 55Q157 25 168 30L161 52L170 71L155 70L144 84L121 68M81 43L100 20L110 30L125 25L125 46" />
      <path d="M80 43Q73 5 40 15Q24 19 24 33" fill="none" strokeWidth="4" />
      <circle cx="24" cy="32" r="18" stroke="none" fill="#fcf6a1" opacity="0.2" />
      <circle cx="24" cy="32" r="10" fill="#ffff9d" />
      <path fill={body} d="M31 54Q58 26 100 37Q129 40 139 65Q109 95 76 94Q32 96 21 79L52 70Z" />
      <path d="M31 54Q82 54 85 77Q63 89 21 79L32 72L36 66Z" fill="#321c59" />
      <path d="M31 54L45 69L49 57L57 68L62 59M32 80L40 72L47 81L54 70L60 81L70 73L74 79" fill="#fff0ce" strokeWidth="1.5" />
      <path d="M105 61Q144 77 112 80L104 70" fill="#b4a1f9" />
      <Spark x={121} y={54} size={0.76} /><Spark x={96} y={77} size={0.7} />
      <Eye x={76} y={49} r={8} />
    </>;
    case "arwana": return <>
      <g fill="#ffad42">
        <path d="M72 39Q101 13 130 22L121 29L130 45M94 66Q124 91 143 81L126 62M121 54Q163 26 169 31Q178 60 159 80Q138 73 121 54" />
        <path d="M143 51L161 41M143 56L164 56M143 62L157 71" stroke="#fff2a6" />
      </g>
      <path d="M18 50Q80 14 140 52Q114 81 67 79Q29 79 18 50" fill={body} />
      <g stroke="#ac4924" strokeWidth="2" fill="none">
        {[0, 1, 2, 3].map(i => <path key={i} transform={"translate(" + i * 15 + " 0)"} d="M56 38q14 7 0 14M63 45q14 7 0 14M56 52q14 7 0 14M63 59q14 6 0 11" />)}
      </g>
      <path d="M51 60Q39 91 89 95Q66 84 63 58Z" fill="#ff953c" />
      <path d="M20 50Q6 45 10 29M27 62Q5 77 19 85" stroke="#ffdb7d" fill="none" strokeWidth="3.2" />
      <Spark x={74} y={44} /><Spark x={107} y={61} size={0.69} />
      <Eye x={37} y={49} />
    </>;
    case "kuda": return <>
      <path d="M97 35Q120 18 143 22L127 35Q145 30 152 38Q130 38 133 50Q118 64 102 59M79 30L74 9L87 14L97 5L101 15L115 7L108 28" fill="#ffbc5f" />
      <path d="M53 36Q64 30 72 20Q94 7 109 24Q118 39 96 51Q76 66 90 81Q107 94 117 82Q121 73 112 74Q110 80 104 79Q102 64 118 65Q136 67 127 87Q117 109 81 96Q48 80 73 43L53 48Q42 44 53 36Z" fill={body} />
      <path d="M73 46Q58 67 76 86L88 81Q69 78 89 50Z" fill="#fff5ad" stroke="none" />
      <path d="M71 56L80 59M67 67L80 68M70 77L81 74" stroke="#ae6029" strokeWidth="1.5" />
      <path d="M91 48Q131 48 133 65Q118 53 114 61L103 68L86 60Z" fill="#fff8cb" />
      <Eye x={79} y={32} r={6} />
      <Spark x={54} y={72} /><Spark x={131} y={16} size={0.65} />
    </>;
    case "naga": return <>
      <path d="M45 48Q29 15 81 5L72 21L100 15L89 35Q129 8 149 26Q137 26 128 38L148 39L119 64L68 63Z" fill="#c32a43" />
      <path d="M38 42Q34 17 56 11L51 26L71 22L62 38M55 72L75 102L83 78" fill="#ffbf50" />
      <path fill={body} d="M18 58Q29 56 38 35L64 31Q96 35 96 66C99 85 144 81 147 53L137 49L158 22L160 41L173 37Q166 53 154 59Q149 96 112 96Q78 95 70 72Q66 64 58 68L27 77L12 66Z" />
      <path d="M65 45L81 27L77 46L94 44L80 55L95 61L83 65L87 78L65 65Z" fill="#ffe48e" />
      <path d="M92 78Q111 100 146 72M17 65L44 60L34 74M38 65Q7 93 30 101" fill="none" stroke="#ffdca2" strokeWidth="3" />
      <path d="M33 40L58 43L44 54Z" fill="#fff6a1" />
      <path d="M42 45L45 49" strokeWidth="4.8" />
      <Spark x={111} y={39} /><Spark x={145} y={85} />
    </>;
    case "feniks": return <>
      <path d="M82 54C96 20 144 27 161 7Q149 32 139 37L172 26Q164 45 138 50L173 52Q156 70 139 59Q149 84 169 85Q136 97 121 79L125 97Q95 79 82 54Z" fill="#ef4052" />
      <path d="M94 52Q112 35 153 26Q129 50 111 49L156 50L119 58Q139 65 148 82Q118 68 106 66" fill="#ffac56" stroke="none" />
      <path d="M45 44Q54 9 97 8L85 22L112 17Q89 48 64 48M54 63Q65 97 110 100L88 82L112 86L81 59" fill={body} />
      <path d="M14 58Q36 22 80 40L121 55Q70 78 42 71Q22 72 14 58Z" fill={body} />
      <path d="M28 38L20 16L36 24L44 9L47 25L67 15L54 35Z" fill="#ffcc4f" />
      <path d="M52 56Q76 47 96 57L73 62L85 70Q62 67 52 56" fill="#fff0a1" />
      <Spark x={76} y={26} /><Spark x={101} y={57} size={0.76} /><Spark x={132} y={70} size={0.52} />
      <Eye x={34} y={51} />
    </>;
  }
}

export function FishArt({ fish }: { fish: Fish }) {
  const id = useId();
  const [light, dark] = colors[fish.id];
  return (
    <svg aria-hidden="true" viewBox="0 0 180 110" width="100%" height="100%">
      <defs>
        <linearGradient id={id} x2="0.35" y2="1">
          <stop stopColor={light} /><stop offset="1" stopColor={dark} />
        </linearGradient>
      </defs>
      <ellipse cx="91" cy="100" rx="45" ry="4.6" fill="#140c31" opacity=".32" />
      <g stroke="#291834" strokeWidth="3.15" strokeLinejoin="round" strokeLinecap="round">
        <FishBody id={fish.id} body={"url(#" + id + ")"} />
      </g>
      {fish.tier > 1 && <g fill={tiers[fish.tier].color}>
        <circle cx="149" cy="18" r="2.4" /><circle cx="28" cy="92" r="2.6" />
        <Spark x={22} y={23} size={0.75} /><Spark x={154} y={90} size={0.8} />
      </g>}
    </svg>
  );
}

export function RodParts({ rod }: { rod: Rod }) {
  const { id, color } = rod;
  return (
    <g stroke="#231431" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round">
      <path d="M26 78Q106 10 166 21" fill="none" strokeWidth="10" />
      <path d="M26 78Q106 10 166 21" fill="none" stroke={color} strokeWidth="5.5" />
      <path d="M12 91L47 62" strokeWidth="15" />
      <path d="M12 91L47 62" stroke={id === "bambu" ? "#dd9667" : "#82485d"} strokeWidth="9" />
      <path d="M18 81L26 91M28 73L37 82M40 63L48 72M66 43L72 53M100 26L104 36M135 16L136 26" stroke="#ffdf97" strokeWidth="3.5" />
      <path d="M48 70L90 42Q119 26 166 24" fill="none" stroke="#ffefd8" strokeWidth="1.5" />
      <circle cx="57" cy="72" r="13.5" fill={color} />
      <circle cx="57" cy="72" r="8.3" fill="#462744" />
      <path d="M57 72L70 84" stroke="#ffdf97" strokeWidth="4" />
      <circle cx="70" cy="84" r="4" fill="#fff2d9" />
      {id === "bambu" && <path d="M84 36Q62 35 67 20Q87 21 84 36Q80 15 98 12Q103 28 84 36Z" fill="#a6e789" />}
      {id === "karang" && <path d="M84 36Q55 22 68 15L81 25L78 8Q87 7 89 22L99 14L103 21Z" fill={color} />}
      {id === "angin" && <path d="M42 59L48 23L57 34L86 11L73 32L92 30L67 46Z" fill={color} />}
      {id === "bulan" && <>
        <path d="M52 55Q28 29 55 12Q42 41 84 38Q74 56 52 55" fill="#ffdc83" />
        <path d="M62 18L70 26L65 39L56 30Z" fill={color} />
        <Spark x={106} y={47} /><Spark x={142} y={10} size={0.55} />
      </>}
    </g>
  );
}

export function RodArt({ rod }: { rod: Rod }) {
  return <svg aria-hidden="true" viewBox="0 0 180 108" width="100%" height="100%"><RodParts rod={rod} /></svg>;
}

export function BaitArt({ bait }: { bait: Bait }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 64 64" width="100%" height="100%" stroke="#311a37" strokeWidth="3" strokeLinejoin="round">
      {bait.id === "roti" ? <>
        <path d="M14 52V34Q-2 22 17 12Q33 3 49 11Q64 20 53 35V53L39 59Z" fill="#d98450" />
        <path d="M14 52V34Q1 26 14 18Q24 10 39 20Q54 28 40 36V58Z" fill="#ffd684" />
        <path d="M22 35L26 34M32 44L33 43M26 24L27 23" stroke="#cd7036" strokeLinecap="round" />
      </> : bait.id === "udang" ? <>
        <path d="M40 16Q12 8 7 22L29 36L39 35Q36 44 27 44L22 39L9 51Q21 60 30 52Q54 56 56 34Q55 21 40 16Z" fill="#fc8469" />
        <circle cx="24" cy="22" r="2" fill="#442a4e" />
        <path d="M35 35L43 18M42 36L54 33M39 44L46 49" fill="none" />
      </> : <>
        <circle cx="31" cy="34" r="23" fill="#4aa6fb" />
        <circle cx="27" cy="28" r="15" fill="#85ecfe" stroke="none" />
        <Spark x={20} y={24} size={1.16} /><Spark x={45} y={14} /><Spark x={44} y={42} size={0.79} />
      </>}
    </svg>
  );
}
