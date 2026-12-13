import { Batch, type XYZ } from "./shapes";
import { defaultTrack, type Track } from "./track";

const BROWN = "#522e42", INK = "#342442", WOOD = "#8f493b";
const SUN = "#ffd48b", CORAL = "#ec6957", CREAM = "#ffdfbd";
const LIT = "#ffae53", TEAL = "#5af5ff";

function tree(b: Batch, size: number, seed: number) {
  const bend = Math.sin(17 * seed) * size * 0.2;
  const top: XYZ = [bend, size, 0];
  const mid: XYZ = [bend * 0.37, size * 0.56, 0];
  b.rod("#693a41", [0, -0.16, 0], mid, size * 0.079);
  b.rod(WOOD, mid, top, size * 0.053);
  for (let i = 0; i < 9; i++) {
    const angle = seed + i * 2.39996;
    const x = Math.sin(angle), z = Math.cos(angle);
    const length = (0.47 + Math.sin(i * 12 + seed) * 0.09) * size;
    const r = length * 0.47, w = length * 0.16;
    const y = size + length * (0.23 + 0.13 * Math.sin(i * 4));
    const a: XYZ = [bend + x * r + z * w, y, z * r - x * w];
    const spine: XYZ = [bend + x * r, y + w * 0.6, z * r];
    const c: XYZ = [bend + x * r - z * w, y, z * r + x * w];
    const end: XYZ = [bend + x * length, y - length * (0.26 + i * 0.046), z * length];
    b.face(i % 2 ? "#2e6760" : "#4a845c", top, a, end, spine);
    b.face(i % 2 ? "#244c52" : "#31634d", top, spine, end, c);
  }
  b.shape("bud", BROWN, [bend, size - 0.18, 0.07], [0.59, 0.62, 0.6]);
}

function pavilion(b: Batch, size: number, floors: number) {
  b.box("#62414e", [0, size * 0.16, 0], [size * 0.84, size * 0.32, size * 0.84]);
  for (let i = 0; i < floors; i++) {
    const s = size * (1 - 0.15 * i);
    const y = size * (0.3 + i * 0.42);
    b.box(i % 2 === 1 ? "#ab6952" : WOOD, [0, y + 0.7, 0], [s * 0.66, 1.5, s * 0.66]);
    for (const side of [-1, 1]) {
      b.box(SUN, [0, y + 0.75, side * s * 0.333], [s * 0.57, 0.55, 0.05]);
      b.box(LIT, [side * s * 0.333, y + 0.75, 0], [0.05, 0.55, s * 0.57]);
    }
    b.box(INK, [0, y + 1.47, 0], [s, 0.23, s]);
    b.shape("roof", "#553354", [0, y + 1.48 + s * 0.12, 0], [s * 1.55, s * 0.28, s * 1.55]);
    for (const side of [-1, 1]) {
      b.box(CORAL, [0, y + 1.36, side * s * 0.49], [s, 0.12, 0.2]);
    }
  }
}

function gate(b: Batch, index: number, track: Track) {
  const h = 6.25, w = track.width + 0.56;
  const accent = index !== 0 && track.id !== "senja" ? track.theme.accent : [LIT, TEAL, "#f99ad3", "#b496ff"][index];
  for (const side of [-1, 1]) {
    const x = side * w;
    b.box(INK, [x, h / 2, 0], [0.62, h, 0.8]);
    b.box(WOOD, [x, h / 2, 0.42], [0.36, h, 0.09]);
    b.box(accent, [x, 2.3, 0.48], [0.075, 3.3, 0.06]);
    b.box(BROWN, [x, 0.52, 0], [1.16, 1.28, 1.1]);
    b.rod(INK, [x, h - 1.5, 0], [side * (w - 1.6), h, 0], 0.35, true);
    const lantern = x * 0.66;
    b.rod(BROWN, [lantern, h, 0], [lantern, h - 0.58, 0], 0.055, true);
    b.shape("rock", accent, [lantern, h - 0.88, 0], [0.63, 0.87, 0.63]);
    b.box(BROWN, [lantern, h - 1.3, 0], [0.25, 0.13, 0.26]);
    b.box(accent, [lantern, h - 1.5, 0], [0.06, 0.38, 0.08]);
    b.box(BROWN, [x * 1.08, h + 0.52, 0], [2.1, 0.38, 1.25], [0, 0, 0.24 * side]);
  }
  b.box(BROWN, [0, h, 0], [2 * w + 1.2, 0.7, 0.89]);
  b.box(INK, [0, h + 0.4, 0], [2 * w + 0.75, 0.28, 1.24]);
  b.box(accent, [0, h - 0.22, 0.46], [2 * w, 0.08, 0.04]);
  if (index === 0) {
    for (let i = 0; i < 16; i++) {
      for (let j = 0; j < 2; j++) {
        b.box((i + j) % 2 ? CREAM : INK, [(i - 7.5) * 0.39, h + 0.26 - j * 0.39, 0.52], [0.39, 0.39, 0.05]);
      }
    }
  } else {
    for (let i = 0; i <= index; i++) {
      b.box(accent, [(i - index / 2) * 0.72, h + 0.03, 0.6], [0.36, 0.36, 0.08], [0, 0, Math.PI / 4]);
    }
  }
}

function ribbon(b: Batch, track: Track, begin: number, end: number, left: number, right: number, height: number, color: string) {
  const a = track.sample(begin, left), c = track.sample(end, right);
  const d = track.sample(end, left), e = track.sample(begin, right);
  b.face(color, [a.x, a.y + height, a.z], [e.x, e.y + height, e.z],
    [c.x, c.y + height, c.z], [d.x, d.y + height, d.z]);
}

function sign(b: Batch, direction: number) {
  b.box(INK, [0, 1.25, 0], [2.82, 1.23, 0.14]);
  b.box(SUN, [0, 1.86, 0.06], [2.8, 0.055, 0.09]);
  for (const offset of [-0.84, 0, 0.84]) {
    for (const side of [-1, 1]) {
      b.box("#ffb244", [offset, 1.22 + side * 0.19, 0.09], [0.66, 0.22, 0.04], [0, 0, -direction * side * 0.76]);
    }
  }
}

export function sectorGeometry(sector: number, sectors: number, track: Track = defaultTrack) {
  const {width:W,length:LENGTH,sample,bend:bendAt,gates,theme}=track;
  const b = new Batch();
  const count = Math.max(20,Math.ceil(LENGTH/(sectors*1.44))), n = sectors * count;
  const step = LENGTH / n;
  for (let j = 0; j < count; j++) {
    const i = sector * count + j;
    const from = step * i, to = from + step;
    b.at(0, 0, 0);
    ribbon(b, track, from, to, -W, W, 0, i % 10 < 5 ? theme.road : track.id==="senja"?"#53425c":theme.road);
    if (i % 6 < 3) ribbon(b, track, from, to, -0.053, 0.053, 0.014, "#917386");
    if (i < 2) {
      for (let k = 0; k < 16; k++) {
        const width = (2 * W - 1) / 16;
        ribbon(b, track, from, to, -W + 0.5 + k * width, -W + 0.5 + (k + 1) * width, 0.023, (k + i) % 2 ? CREAM : INK);
      }
    }
    for (const side of [-1, 1]) {
      ribbon(b, track, from, to, side * (W - 0.77), side * (W - 0.66), 0.015, "#ffcf8d");
      ribbon(b, track, from, to, side * (W - 0.48), side * (W + 0.13), 0.022, i % 4 < 2 ? theme.curb : CREAM);
      ribbon(b, track, from, to, side * (W + 0.13), side * (W + (side > 0 ? 5.3 : 3.3)), -0.03, theme.ground);
      if (i % 3 === 0 && Math.sign(bendAt(from)) === side && Math.abs(bendAt(from)) > .019) {
        ribbon(b,track,from,to,side*(W-.79),side*(W-.53),.023,theme.accent);
      }
      const start = sample(from, side * (W + 0.18)), end = sample(to, side * (W + 0.18));
      b.face(INK, [start.x, start.y, start.z], [end.x, end.y, end.z],
        [end.x, end.y + 0.48, end.z], [start.x, start.y + 0.48, start.z]);
      ribbon(b, track, from, to, side * W, side * (W + 0.39), 0.48, i % 4 < 2 ? theme.curb : theme.rail);
      if (i % 5 === 0) {
        const p = sample(from, side * (W + 0.29));
        b.box(INK, [p.x, p.y + 0.48, p.z], [0.31, 1.03, 0.34], [0, p.yaw, 0]);
        b.box(i % 10 ? LIT : SUN, [p.x, p.y + 1.04, p.z], [0.27, 0.22, 0.28], [0, p.yaw, 0]);
      }
      if (i % 20 === 8 && Math.abs(bendAt(from)) > 0.034 && side === -Math.sign(bendAt(from))) {
        const p = sample(from, side * (W + 0.56));
        b.at(p.x, p.y, p.z, p.yaw - side * 0.55);
        sign(b, -side);
        b.at(0, 0, 0);
      }
    }
    if (i % (n / gates.length) === 0) {
      const p = sample(from);
      b.at(p.x, p.y, p.z, p.yaw);
      gate(b, i / (n / gates.length), track);
    }
    if (i % 10 === 4) {
      const side = i % 30 === 4 ? -1 : 1;
      const p = sample(from, side * (W + 2.4));
      b.at(p.x, p.y, p.z, p.yaw);
      if(track.id==="icebox") {
        b.box("#344a5c",[0,2.2,0],[.4,4.4,.5]);
        b.box("#fba858",[0,4.55,0],[.63,.24,1.18]);
        b.box("#d6efff",[0,4.44,-.1],[.47,.07,.63]);
      } else tree(b, 3.4 + 2.8 * Math.abs(Math.cos(i * 7)), i);
    }
    if (i % 5 === 2) {
      const p = sample(from, -W - 1.2);
      b.at(p.x, p.y, p.z, p.yaw);
      b.shape("rock", track.id==="icebox" ? "#c4dbeb" : i % 10 === 2 ? "#624154" : "#59435c", [0, -7, 0], [5.2, 15, 9.8]);
    }
    if (i % 10 === 0) {
      const p = sample(from, W + 2.4);
      b.at(p.x, p.y, p.z, p.yaw);
      b.shape("rock", track.id==="icebox"?"#bfdaea":"#345f55", [0, 0.38, 0], [2.7, 1.55, 5]);
      for (let k = 0; track.id!=="icebox" && k < 3; k++) {
        b.shape("bud", k % 2 ? "#f27387" : "#be477e", [-0.52, 0.89, k - 1], [0.68, 0.6, 1.23]);
      }
    }
  }
  for(const o of track.obstacles) {
    if(Math.floor(o.distance/LENGTH*sectors)!==sector)continue;
    const p=sample(o.distance,o.lane);
    b.at(p.x,p.y,p.z,p.yaw);
    if(o.kind==="cargo") cargo(b,o.halfX*2,o.height,o.halfS*2,sector%2?"#d47f4b":"#3c859b");
    else crate(b,o.halfX*2,o.height,o.halfS*2,o.kind==="crate-stack");
  }
  return b.geometry();
}

export function islandGeometry(track: Track = defaultTrack) {
  const b = new Batch();
  const {length:LENGTH,sample}=track;
  if(track.id!=="senja") {
    district(b,track);
    return b.geometry();
  }
  b.shape("drum", "#414b47", [0, -6.8, 0], [80, 12.8, 70]);
  for (let i = 0; i < 18; i++) {
    const t = i * Math.PI / 9;
    const x = Math.cos(t), z = Math.sin(t);
    const r = 110 + 27 * Math.sin(i * 16);
    const h = 16 + 41 * (0.5 + 0.5 * Math.cos(i * 135));
    b.at(x * r, -9, z * r, t);
    b.shape("peak", i % 2 ? "#98586b" : "#765475", [0, 0, 0], [36 + 8 * x, h, 45 + 18 * z]);
    b.shape("peak", "#73547b", [-10, 0, 12], [42 + 9 * x, h * 0.72, 35 + 19 * z]);
  }
  for (let i = 0; i < 14; i++) {
    const p = sample((i + 0.3) * LENGTH / 14, 14 + Math.sin(i * 13) * 2.3);
    b.at(p.x, p.y - 1.1, p.z, p.yaw + Math.PI / 2);
    b.shape("rock", "#3a4d47", [0, -3.8, 0], [19, 8.5, 15]);
    if (i % 3 === 0) pavilion(b, 5.5 + (i % 5) * 0.3, 2 + (i % 2));
    else tree(b, 5.7 + Math.sin(i) * 2, i + 0.3);
  }
  b.at(1, 0, 0, -0.8);
  pavilion(b, 8, 4);
  // Beacons and flags give a pair of long-distance landmarks on opposite turns.
  for (const side of [-1, 1]) {
    b.at(side * 16, 0, -side * 16, 0);
    b.shape("peak", "#594359", [0, -1.5, 0], [17, 10, 19]);
    b.shape("post", CREAM, [0, 5, 0], [2.1, 7, 2.1]);
    b.shape("post", CORAL, [0, 6.5, 0], [2.15, 1.7, 2.15]);
    b.shape("drum", INK, [0, 8.6, 0], [3.6, 0.4, 3.6]);
    b.shape("post", SUN, [0, 9.45, 0], [1.98, 1.5, 1.98]);
    b.shape("peak", CORAL, [0, 10.8, 0], [3.74, 1.65, 3.74]);
    b.rod(BROWN, [0, 11.5, 0], [0, 14.25, 0], 0.08);
    b.face(side < 0 ? TEAL : SUN, [0, 13.98, 0], [1.86, 13.49, 0], [0, 12.96, 0]);
  }
  return b.geometry();
}


function crate(b:Batch,w:number,h:number,d:number,stack:boolean) {
  b.box("#24353b",[0,h*.5,0],[w,h,d]);
  for(const face of [-1,1]){
    const x=face*(w*.5+.008), z=face*(d*.5+.008);
    b.box("#61ce91",[0,h*.5,z],[w*.83,h*.79,.026]);
    b.box("#3d986c",[x,h*.5,0],[.026,h*.79,d*.82]);
    for(const edge of [-1,1]){
      b.rod("#263c3d",[-w*.40,h*.5+edge*h*.31,z+face*.025],[w*.40,h*.5-edge*h*.31,z+face*.025],.062,true);
      b.rod("#263c3d",[x+face*.025,h*.5+edge*h*.31,-d*.39],[x+face*.025,h*.5-edge*h*.31,d*.39],.062,true);
    }
    for(const col of [-1,1]){
      b.box("#668881",[col*w*.456,h*.5,z],[.106,h,.096]);
      b.box("#aaffc5",[col*w*.374,h*.89,z+face*.035],[.105,.055,.017]);
    }
    b.box("#4d706d",[0,h*.094,z],[w,.08,.097]);
    b.box("#4d706d",[0,h*.93,z],[w,.09,.097]);
    if(stack)b.box("#273e3c",[0,h*.524,z],[w,.075,.11]);
  }
  b.box("#51706a",[0,h,0],[w,.09,d]);
  b.box("#8aeaaa",[0,h+.052,0],[w*.66,.013,d*.064]);
}
function cargo(b:Batch,w:number,h:number,d:number,color:string) {
  b.box(color,[0,h*.5,0],[w,h,d]);
  for(const side of [-1,1]){
    for(let k=0;k<13;k++){
      const z=(k-6)*d/13;
      b.box(k%2===0?"#678490":"#4f6875",[side*(w*.5+.019),h*.49,z],[.042,h*.76,.061]);
    }
    b.box("#242e42",[side*w*.47,h*.94,0],[.079,.105,d]);
    b.box("#3d4654",[side*w*.47,.09,0],[.096,.11,d]);
    b.box("#303f52",[0,h*.5,side*(d*.5+.018)],[w*.84,h*.82,.044]);
    for(const latch of [-1,1]){
      b.box("#8499a4",[latch*w*.23,h*.49,side*(d*.5+.062)],[.055,h*.74,.045]);
      b.box("#ffd584",[latch*w*.31,h*.67,side*(d*.5+.071)],[.11,.065,.045]);
    }
    for(let k=0;k<4;k++)b.box(k%2===0?"#f7bf54":"#202b42",[(k-1.5)*.23,.21,side*(d*.5+.056)],[.22,.085,.038]);
  }
}

function district(b:Batch,track:Track){
  const snow=track.id==="icebox";
  for(let i=0;i<21;i++){
    const p=track.sample((i+.38)*track.length/21,-track.width-8), wide=6.4+2.3*Math.abs(Math.cos(i*3));
    b.at(p.x,p.y-.02,p.z,p.yaw+(snow?0:Math.PI/2));
    b.box(snow?"#b7cfde":"#ad9985",[0,-1.66,0],[wide+3.3,3,10]);
    if(snow){
      const levels=i%4===0?2:1;
      cargo(b,wide*.85,2.13,5.7,i%3===1?"#cf8660":"#4a819a");
      if(levels===2){
        b.at(p.x,p.y+2.16,p.z,p.yaw);
        cargo(b,wide*.85,2.08,5.7,"#657c98");
      }
      if(i%6===0){
        for(const x of [-2.5,2.5]) b.box("#485d70",[x,5.8,-2.3],[.68,11.6,.76]);
        b.box("#d5a25c",[0,11.25,-2.3],[7.8,.56,1.23]);
        b.rod("#748d9f",[0,11,-2.3],[0,7.8,-2.3],.08,true);
        b.box("#ffbb66",[0,7.65,-2.3],[.56,.38,.73]);
      }
    }else {
      const h=3.9+i%5*.78;
      b.box(i%2?"#cfac87":"#b78671",[0,h*.5,0],[wide,h,4.1]);
      b.shape("roof","#955848",[0,h+.46,0],[wide+1.0,1.82,5.25]);
      for(const x of [-2,0,2]){
        b.box("#bb9673",[x,2.54,2.086],[1.03,1.63,.09]);
        b.box("#593e43",[x,2.51,2.145],[.70,1.27,.056]);
        b.box("#d1a086",[x,1.89,2.24],[.98,.08,.22]);
        b.box("#c29074",[x,3.17,2.2],[1.01,.13,.19]);
      }
      if(i%3===0){
        b.box("#865f52",[0,.82,2.09],[1.64,1.66,.07]);
        b.box("#4c424a",[0,.77,2.15],[1.28,1.43,.07]);
        b.rod("#dabb94",[-.72,.92,2.20],[-.62,1.41,2.20],.093,true);
        b.rod("#dabb94",[-.62,1.41,2.20],[0,1.69,2.20],.09,true);
        b.rod("#dabb94",[.62,1.41,2.20],[0,1.69,2.20],.09,true);
        b.rod("#dabb94",[.62,1.41,2.20],[.72,.92,2.20],.093,true);
      }
      if(i%5===0){
        b.box("#c5a482",[0,h+2.2,-.23],[2.9,5,2.76]);
        b.shape("roof","#644853",[0,h+4.9,-.23],[3.3,1.5,3.2]);
      }
    }
  }
  const start=track.sample(track.length*.05,17);
  b.at(start.x,-2.7,start.z,start.yaw);
  b.shape("peak",snow?"#caddea":"#b29a82",[0,0,0],[55,6,46]);
  for(let i=0;i<14;i++){
    const a=i*2.3999;
    b.at(Math.cos(a)*112,-4,Math.sin(a)*112,a);
    b.shape("peak",snow?"#b3cfdf":"#ae9a8b",[0,0,0],[28,12+(i%7)*4,29]);
  }
}
