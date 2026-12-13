import { CatmullRomCurve3, Vector3 } from "three";
import { type Course, wrap } from "./rules";

export const ROAD=5.20;
export const LANES=[-2.45,2.45] as const;
export function createFrame(){return {p:new Vector3(),tangent:new Vector3(),side:new Vector3(),normal:new Vector3()};}
type Theme={sky:string;fog:string;density:number;sun:string;sunPower:number;fill:string;fillPower:number;road:string;rail:string;stone:string;water:[number,number,number];ground:string;biome:"coast"|"canyon"|"city"};
export interface RailTrack extends Course {
  id:string; name:string; subtitle:string; theme:Theme; endStretch:number;
  at:(t:number)=>number; sample:(distance:number,offset?:number,out?:ReturnType<typeof createFrame>)=>ReturnType<typeof createFrame>;
  bridge:readonly[number,number]; outline:number[][];
}
const N=960, TWOPI=Math.PI*2;
const fraction=(t:number,r:readonly number[])=> (t-r[0])/(r[1]-r[0]);
function assemble(id:string,name:string,subtitle:string,points:number[][],theme:Theme,tuning=1):RailTrack {
  const base=new CatmullRomCurve3(points.map(([x,y,z])=>new Vector3(x,y,z)),true,"centripetal");
  const ramp=[.143,.222], loop=[.392,.455], bridge=[.59,.71], bank=[.795,.895];
  function position(t:number) {
    const c=base.getPoint(wrap(t,1));
    const u=fraction(t,ramp), v=fraction(t,loop), w=fraction(t,bridge);
    if(u>0&&u<1)c.y+=4.5*tuning*Math.pow(Math.sin(u*Math.PI),2);
    if(v>0&&v<1){
      const angle=v*TWOPI, course=base.getTangent(t);
      const forward=course.setY(0).normalize();
      c.addScaledVector(forward,6.2*tuning*Math.sin(angle)*Math.pow(Math.sin(v*Math.PI),.45));
      c.y+=5.9*tuning*(1-Math.cos(angle));
    }
    if(w>0&&w<1)c.y+=Math.sin(w*Math.PI)**2 * Math.sin(w*TWOPI*2.5)*.57;
    return c;
  }
  const frames=Array.from({length:N+1},(_,i)=>{
    const t=i/N, p=position(t);
    const tangent=position(t+.00014).sub(position(t-.00014)).normalize();
    const side=base.getTangent(t).cross(new Vector3(0,1,0)).normalize();
    side.addScaledVector(tangent,-side.dot(tangent)).normalize();
    const b=fraction(t,bank);
    if(b>0&&b<1)side.applyAxisAngle(tangent,-.39*Math.sin(b*Math.PI)**2);
    return {p,tangent,side,d:0};
  });
  for(let i=1;i<=N;i++)frames[i].d=frames[i-1].d+frames[i].p.distanceTo(frames[i-1].p);
  const length=frames[N].d;
  const at=(t:number)=>frames[Math.round(t*N)].d;
  return {
    id,name,subtitle,theme,length,at,endStretch:at(.924),bridge:[at(bridge[0]),at(bridge[1])],
    cues:[
      {kind:"ramp",at:at(.137),actions:id==="basalt"?["up","left"]:["up","right"],window:1.57},
      {kind:"apex",at:at(.257),actions:["tap"],window:1.05},
      {kind:"loop",at:at(.383),actions:id==="mirage"?["right","left"]:["left"],window:1.45},
      {kind:"bridge",at:at(.601),actions:["tap","tap","tap"],window:1.65},
      {kind:"bank",at:at(.791),actions:["release"],window:1.25},
    ],
    bends:[
      {at:at(.281),length:at(.312)-at(.281),limit:tuning>1.12?18.9:20.5},
      {at:at(.514),length:at(.549)-at(.514),limit:21},
      {at:at(.802),length:at(.871)-at(.802),limit:21.5},
    ],
    sample(distance,offset=0,out=createFrame()) {
      const d=wrap(distance,length);
      let lo=0,hi=N;
      while(hi-lo>1){
        const m=(lo+hi)>>1;if(frames[m].d<=d)lo=m;else hi=m;
      }
      const a=frames[lo],b=frames[hi],f=(d-a.d)/(b.d-a.d);
      out.tangent.copy(a.tangent).lerp(b.tangent,f).normalize();
      out.side.copy(a.side).lerp(b.side,f).normalize();
      out.normal.crossVectors(out.side,out.tangent).normalize();
      out.p.copy(a.p).lerp(b.p,f).addScaledVector(out.side,offset);
      return out;
    },
    outline:frames.filter((_,i)=>i%12===0).map(f=>[f.p.x,f.p.z]),
  };
}
export const tracks=[
  assemble("arunika","Jembatan Arunika","Skyway pesisir · senja berkabut",[
    [-38,5,31],[-7,5,36],[29,7,35],[53,11,20],[53,13,-17],[39,12,-39],
    [11,10,-52],[-23,10,-53],[-52,12,-42],[-66,14,-21],[-63,8,6],[-57,5,25],
  ],{sky:"#91acb0",fog:"#95b1b3",density:.0064,sun:"#ffcca0",sunPower:3.2,fill:"#81d6fa",fillPower:1.38,road:"#475362",rail:"#bac2bd",stone:"#697d78",water:[.058,.222,.235],ground:"#233c41",biome:"coast"}),
  assemble("basalt","Lembah Basalt","Ngarai batu · matahari tembaga",[
    [-54,4,32],[-13,6,45],[15,9,45],[46,18,30],[65,22,3],[63,12,-28],
    [48,8,-52],[11,10,-57],[-7,15,-40],[-31,18,-61],[-63,12,-26],[-74,4,5],
  ],{sky:"#c88561",fog:"#c29377",density:.0048,sun:"#ffd09b",sunPower:3.65,fill:"#abafb9",fillPower:1.05,road:"#554e53",rail:"#bc926d",stone:"#96684c",water:[.23,.12,.067],ground:"#8e5c43",biome:"canyon"},1.16),
  assemble("mirage","Terminal Mirage","Kota hujan · jalur malam neon",[
    [-42,8,41],[-6,7,41],[39,9,36],[57,16,17],[50,19,-19],[62,18,-40],
    [35,12,-65],[-13,11,-63],[-42,14,-41],[-67,13,-41],[-68,9,-11],[-58,7,17],
  ],{sky:"#253659",fog:"#263b59",density:.0067,sun:"#7c9bcf",sunPower:1.64,fill:"#6ddbe4",fillPower:1.8,road:"#354959",rail:"#7792a4",stone:"#37475e",water:[.026,.076,.15],ground:"#182336",biome:"city"},1.12),
] as const;
export const course=tracks[0];
export const at=course.at,sample=course.sample,BRIDGE=course.bridge,outline=course.outline;
export const builds=[
  {id:"aura",name:"Aura GT",note:"Coupé obsidian · aksen cyan",paint:"#297284",light:"#55f5df",scale:[1,1,1] as const},
  {id:"rava",name:"Rava RS",note:"Rally merah · sayap tinggi",paint:"#a5362b",light:"#ffc56a",scale:[1.06,1.15,.95] as const},
  {id:"kestrel",name:"Kestrel LM",note:"Prototipe kuning · bodi rendah",paint:"#b78e29",light:"#dbfcdf",scale:[1.10,.77,1.13] as const},
] as const;
export type Build=(typeof builds)[number];
