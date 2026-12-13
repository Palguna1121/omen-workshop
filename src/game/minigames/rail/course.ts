import { CatmullRomCurve3, Vector3 } from "three";
import { type Course, wrap } from "./rules";
const base = new CatmullRomCurve3([
  [-38,5,31],[-7,5,36],[29,7,35],[53,11,20],[53,13,-17],[39,12,-39],
  [11,10,-52],[-23,10,-53],[-52,12,-42],[-66,14,-21],[-63,8,6],[-57,5,25],
].map(([x,y,z])=>new Vector3(x,y,z)),true,"centripetal");
const N=960, TWOPI=Math.PI*2;
const ramp=[.143,.222], loop=[.392,.455], bridge=[.59,.71], bank=[.795,.895];
const fraction=(t:number,r:number[])=> (t-r[0])/(r[1]-r[0]);
function position(t:number) {
  const c=base.getPoint(wrap(t,1));
  const u=fraction(t,ramp), v=fraction(t,loop), w=fraction(t,bridge);
  if(u>0&&u<1)c.y+=4.5*Math.pow(Math.sin(u*Math.PI),2);
  if(v>0&&v<1){
    const angle=v*TWOPI, course=base.getTangent(t);
    const forward=course.setY(0).normalize();
    c.addScaledVector(forward,5.6*Math.sin(angle)*Math.pow(Math.sin(v*Math.PI),.45));
    c.y+=5.8*(1-Math.cos(angle));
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
  return {p,tangent,side,normal:new Vector3().crossVectors(side,tangent).normalize(),d:0};
});
for(let i=1;i<=N;i++)frames[i].d=frames[i-1].d+frames[i].p.distanceTo(frames[i-1].p);
const length=frames[N].d;
export function at(t:number){return frames[Math.round(t*N)].d;}
export const ROAD=5.20;
export const LANES=[-2.45,2.45] as const;
export const BRIDGE=[at(bridge[0]),at(bridge[1])] as const;
export const course:Course = {
  length,
  cues:[
    {kind:"ramp",at:at(.137),actions:["up","right"],window:1.56},
    {kind:"loop",at:at(.383),actions:["left"],window:1.20},
    {kind:"bridge",at:at(.601),actions:["tap","tap","tap"],window:1.65},
    {kind:"bank",at:at(.791),actions:["release"],window:1.25},
  ],
  bends:[
    {at:at(.259),length:at(.299)-at(.259),limit:20.5},
    {at:at(.514),length:at(.549)-at(.514),limit:21},
    {at:at(.802),length:at(.871)-at(.802),limit:21.5},
  ],
};
export function createFrame(){return {p:new Vector3(),tangent:new Vector3(),side:new Vector3(),normal:new Vector3()};}
export function sample(distance:number, offset=0, out=createFrame()) {
  const d=wrap(distance,length);
  let lo=0,hi=N;
  while(hi-lo>1){
    const m=(lo+hi)>>1;
    if(frames[m].d<=d)lo=m;else hi=m;
  }
  const a=frames[lo],b=frames[hi], f=(d-a.d)/(b.d-a.d);
  out.tangent.copy(a.tangent).lerp(b.tangent,f).normalize();
  out.side.copy(a.side).lerp(b.side,f).normalize();
  out.normal.crossVectors(out.side,out.tangent).normalize();
  out.p.copy(a.p).lerp(b.p,f).addScaledVector(out.side,offset);
  return out;
}
export const outline=frames.filter((_,i)=>i%12===0).map(f=>[f.p.x,f.p.z]);
