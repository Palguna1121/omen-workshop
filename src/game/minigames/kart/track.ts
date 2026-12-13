import { CatmullRomCurve3, Vector3 } from "three";

// Sumbu panjang mengikuti lintasan, sumbu samping positif ke kanan pengemudi.
// Rendering, tabrakan, AI, kamera, dan minimap membaca definisi yang sama.
export const SECTORS = 4;
export const LAPS = 3;
export const frame = () => ({ x: 0, y: 0, z: 0, yaw: 0, slope: 0, tx: 0, tz: -1 });

export type TrackId = "senja" | "ascent" | "icebox";
type Theme = { fog: string; horizon: string; zenith: string; ambient: string; ground: string; road: string; curb: string; rail: string; accent: string; sun: string };
export const obstacleShapes = {
  crate: { halfX: 0.88, halfS: 0.84, height: 1.36 },
  "crate-stack": { halfX: 0.9, halfS: 0.88, height: 1.97 },
  cargo: { halfX: 0.92, halfS: 1.85, height: 1.67 },
} as const;
type ObstacleKind = keyof typeof obstacleShapes;
type Obstacle = { kind: ObstacleKind; distance: number; lane: number; halfX: number; halfS: number; height: number };
type Position = [number, number, number];
type TrackSpec = {
  id: TrackId; name: string; subtitle: string; width: number;
  pts: Position[]; theme: Theme; stretch: [number,number];
  props: [ObstacleKind, number, number][];
};

function makeTrack(spec: TrackSpec) {
  const { id, name, subtitle, width, pts, theme } = spec;
  const curve = new CatmullRomCurve3(pts.map(([x,y,z])=>new Vector3(x*spec.stretch[0],y,z*spec.stretch[1])), true, "centripetal");
  curve.arcLengthDivisions = 1600;
  const length = curve.getLength(), samples = 1024;
  const points = curve.getSpacedPoints(samples);
  const tangents = points.map((_,i)=>curve.getTangentAt(i/samples));
  const wrap = (s:number)=>((s%length)+length)%length;
  const gap = (s:number)=>wrap(s+length/2)-length/2;
  const tangent = (i:number)=>tangents[(i+samples)%samples];
  const bends = tangents.map((t,i)=>{
    const a=tangent(i-8), b=tangent(i+8);
    return ((b.z-a.z)*t.x-(b.x-a.x)*t.z)*(samples/(length*16));
  });
  const bend = (s:number)=>{
    const index=wrap(s)*(samples/length),a=Math.floor(index);
    return bends[a]+(bends[a+1]-bends[a])*(index-a);
  };
  const sample = (s:number,offset=0,out=frame())=>{
    const index=wrap(s)*(samples/length), i=Math.floor(index), f=index-i;
    const a=points[i],b=points[i+1],from=tangents[i],to=tangents[i+1];
    const x=from.x+(to.x-from.x)*f,z=from.z+(to.z-from.z)*f, scale=1/Math.hypot(x,z);
    out.tx=x*scale; out.tz=z*scale;
    out.x=a.x+(b.x-a.x)*f-out.tz*offset;
    out.y=a.y+(b.y-a.y)*f;
    out.z=a.z+(b.z-a.z)*f+out.tx*offset;
    out.slope=Math.asin(from.y+(to.y-from.y)*f);
    out.yaw=Math.atan2(-out.tx,-out.tz);
    return out;
  };
  const gates=Array.from({length:SECTORS},(_,i)=>i*length/SECTORS);
  const pickups=[0.052,0.17,0.29,0.422,0.57,0.705,0.81,0.943].map((f,i)=>({
    distance:f*length,lane:[-1.75,2.7,-2.4,0.2,2.5,-2.6,1.9,-0.65][i],
  }));
  const obstacles: Obstacle[]=spec.props.map(([kind,f,lane])=>({kind,lane,distance:f*length,...obstacleShapes[kind]}));
  const xs=points.map(p=>p.x), zs=points.map(p=>p.z);
  const x=Math.min(...xs)-8,z=Math.min(...zs)-8;
  const viewBox=[x,z,Math.max(...xs)+8-x,Math.max(...zs)+8-z].map(n=>n.toFixed(1)).join(" ");
  const path=Array.from({length:120},(_,i)=>{
    const f=sample(i*length/120);
    return (i?"L":"M")+f.x.toFixed(1)+" "+f.z.toFixed(1);
  }).join("")+"Z";
  return { id,name,subtitle,width,length,limit:width-1.04,wrap,gap,bend,sample,gates,pickups,obstacles,theme,viewBox,path };
}

export type Track = ReturnType<typeof makeTrack>;
const sunset: Theme = {fog:"#cf8886",horizon:"#ff8c62",zenith:"#261645",ambient:"#ffe0e3",ground:"#415150",road:"#50405a",curb:"#ec6957",rail:"#745368",accent:"#5af5ff",sun:"#ffd5a9"};
export const tracks: Record<TrackId, Track> = {
  senja:makeTrack({id:"senja",name:"Tanjung Senja",subtitle:"Pesisir berbukit · sirkuit klasik",width:6.45,stretch:[1.27,1.22],theme:sunset,
    pts:[[-42,0,10],[-42,.3,-13],[-34,1.4,-36],[-15,2,-43],[7,1,-32],[27,0,-34],[48,.2,-23],[49,2,1],[32,3.4,19],[19,2,39],[-2,.6,43],[-23,0,30]],
    props:[]}),
  ascent:makeTrack({id:"ascent",name:"Halaman Ascent",subtitle:"Plaza bata · peti radianit hijau",width:7.12,stretch:[1.27,1.24],
    theme:{fog:"#ddae91",horizon:"#f3c186",zenith:"#587b98",ambient:"#fff1d0",ground:"#96816d",road:"#665c5e",curb:"#b1684c",rail:"#805b51",accent:"#74f5b0",sun:"#ffe1b3"},
    pts:[[-57,0,14],[-58,.2,-19],[-49,.75,-42],[-27,1.4,-59],[0,2,-62],[27,1.7,-53],[52,.65,-53],[74,0,-41],[81,.4,-19],[71,1.6,6],[48,3.2,18],[35,4.1,38],[19,2.1,60],[-10,.5,61],[-36,0,51],[-52,0,33]],
    props:[["crate",.108,-2.5],["crate-stack",.366,2.9],["crate",.641,-2.95],["crate-stack",.852,2.6]]}),
  icebox:makeTrack({id:"icebox",name:"Terminal Icebox",subtitle:"Pelabuhan es · kontainer kargo",width:7.25,stretch:[1.26,1.25],
    theme:{fog:"#97b7cc",horizon:"#a6d4eb",zenith:"#2c4f78",ambient:"#d9f3ff",ground:"#8497a1",road:"#384956",curb:"#729dc5",rail:"#485d76",accent:"#ffb552",sun:"#d0e9f7"},
    pts:[[-61,0,17],[-61,0,-14],[-60,.3,-45],[-50,.5,-65],[-22,.5,-72],[10,1.2,-72],[39,3.3,-66],[61,4,-50],[67,2,-23],[66,.8,-2],[59,0,16],[46,.1,27],[26,.5,28],[11,1.2,37],[4,1.6,56],[-19,.5,66],[-40,0,59],[-55,0,43]],
    props:[["cargo",.132,2.75],["crate",.33,-2.7],["cargo",.525,-2.6],["crate",.788,2.85]]}),
};
export const trackList = Object.values(tracks);
export const defaultTrack = tracks.senja;
export const HALF_WIDTH=defaultTrack.width, LENGTH=defaultTrack.length;
export const wrap=defaultTrack.wrap, gapOnLoop=defaultTrack.gap, bendAt=defaultTrack.bend,
  sample=defaultTrack.sample, gates=defaultTrack.gates, pickups=defaultTrack.pickups;
