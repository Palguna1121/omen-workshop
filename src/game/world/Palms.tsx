import { useContext, useEffect, useLayoutEffect, useMemo, useRef } from "react";
import {
  BufferAttribute, BufferGeometry, Color, CubicBezierCurve3, DoubleSide,
  InstancedMesh, Matrix4, MeshStandardMaterial, Quaternion, Vector3,
} from "three";
import { OutdoorView } from "./garageView";
import { cullStaticInstances, type KitItem } from "./Kit";
import { useRenderProfile } from "./renderProfile";

const vec = (x:number,y:number,z:number) => new Vector3(x,y,z);
const rand = (i:number) => {
  const x = Math.sin(i * 49.37 + 7.13) * 19728.579;
  return x - Math.floor(x);
};
type Surface = { p:number[]; c:number[]; i:number[] };
const empty = ():Surface => ({p:[],c:[],i:[]});
function mesh(s:Surface) {
  const g = new BufferGeometry();
  g.setAttribute("position", new BufferAttribute(new Float32Array(s.p),3));
  g.setAttribute("color", new BufferAttribute(new Float32Array(s.c),3));
  g.setIndex(s.i); g.computeVertexNormals(); g.computeBoundingSphere();
  return g;
}
function add(s:Surface, p:Vector3, color:Color) {
  s.p.push(p.x,p.y,p.z); s.c.push(color.r,color.g,color.b);
}
const tan = new Color("#8d7560"), dirt = new Color("#423629");
const green = new Color("#4f7d3d"), moss = new Color("#254835"), rib = new Color("#a89447");
const tipColor = new Color("#779850");

function model(full:boolean) {
  const bark=empty(), blades=empty(), tint=new Color();
  const trunk=new CubicBezierCurve3(vec(0,-.09,0),vec(-.22,1.8,-.02),vec(-.02,4.77,0),vec(1.19,6.38,.21));
  const sides=full?9:7, rows=full?35:15;
  for(let j=0;j<=rows;j++) {
    const t=j/rows, center=trunk.getPoint(t);
    const d=trunk.getTangent(t), right=vec(0,0,0).crossVectors(d,vec(0,0,1)).normalize(), back=vec(0,0,0).crossVectors(d,right);
    const frondSockets=Math.max(0,(t-.86)*2);
    for(let i=0;i<sides;i++){
      const a=Math.PI*2*i/sides;
      const radius=.192+.13*(1-t)**4+frondSockets*.15+(j%3===0?.011:0)+rand(i+42)*.018;
      const p=center.clone().addScaledVector(right,Math.cos(a)*radius).addScaledVector(back,Math.sin(a)*radius);
      tint.copy(dirt).lerp(tan,.42+rand(i*19+j*6)*.44-(j%3===0?.25:0));
      if(t>.86) tint.lerp(green,(t-.86)*3.2);
      add(bark,p,tint);
      if(j===rows)continue;
      const a0=j*sides+i, a1=j*sides+(i+1)%sides;
      bark.i.push(a0,a1,a0+sides,a1,a1+sides,a0+sides);
    }
  }
  const crown=trunk.getPoint(1);
  const fronds=full?10:8, pairs=full?15:9;
  for(let k=0;k<fronds;k++){
    const a=k*2.399963, len=2.25+rand(k+12)*1.05;
    const radial=vec(Math.cos(a),0,Math.sin(a)), side=vec(-radial.z,0,radial.x);
    const rise=k>fronds-3 ? .82 : .26+rand(k+32)*.38;
    const slump=k>fronds-3 ? .63 : 1.17+rand(k+30)*.52;
    const locus = (t:number) => crown.clone().addScaledVector(radial,.1+len*t)
      .add(vec(0,Math.sin(t*2.75)*rise - t*t*slump,0)).addScaledVector(side,.14*Math.sin(a+2*t)*t);
    let pivot=blades.p.length/3;
    for(let j=0;j<=8;j++){
      const t=j/8, p=locus(t), w=.028*(1-t)+.003;
      add(blades,p.clone().addScaledVector(side,w),rib);
      add(blades,p.clone().addScaledVector(side,-w),rib);
      const m=pivot+j*2;
      if(j<8)blades.i.push(m,m+1,m+3,m,m+3,m+2);
    }
    for(let j=0;j<pairs;j++){
      const t=.13+.83*(j+.3)/pairs, p=locus(t);
      for(const sign of [-1,1]){
        const seed=k*73+j*11+sign;
        const len=(.32+.51*Math.sin(t*Math.PI)**.85)*(.82+.32*rand(seed+4));
        const end=p.clone().addScaledVector(side,sign*len*.68).addScaledVector(radial,len*(.42+.26*t));
        end.y-=.12+len*(.25+rand(seed+52)*.32);
        const center=p.clone().lerp(end,.48).add(vec(0,.068,0));
        const w=(.051+rand(seed+7)*.033)*(1.05-.48*t);
        const bladeDir=end.clone().sub(p);
        const across=vec(0,1,0).cross(bladeDir).normalize();
        pivot=blades.p.length/3;
        add(blades,p,moss);
        add(blades,center.clone().addScaledVector(across,w),green);
        if(full){
          add(blades,center.clone().add(vec(0,.027,0)),tint.copy(green).lerp(rib,.18));
          add(blades,center.clone().addScaledVector(across,-w),tint.copy(green).lerp(moss,.22));
          add(blades,end,tipColor);
          blades.i.push(pivot,pivot+1,pivot+2,pivot+2,pivot+1,pivot+4,
            pivot,pivot+2,pivot+3,pivot+2,pivot+4,pivot+3);
        } else {
          add(blades,center.clone().addScaledVector(across,-w),tint.copy(green).lerp(moss,.24));
          add(blades,end,tipColor);
          blades.i.push(pivot,pivot+1,pivot+2,pivot+1,pivot+3,pivot+2);
        }
      }
    }
  }
  return {bark:mesh(bark),blades:mesh(blades)};
}

type PalmGroup = {items:KitItem[]; shape:[number,number,number]};
function setup(batch:InstancedMesh, groups:PalmGroup[]) {
  const position=new Vector3(), rotation=new Quaternion(), size=new Vector3(), up=vec(0,1,0), m=new Matrix4();
  let index=0;
  for(const {items,shape} of groups) for(const item of items){
    position.fromArray(item.position); rotation.setFromAxisAngle(up,item.rotation??0);
    const scale=item.scale??1;
    size.fromArray(shape);
    if(typeof scale==="number") size.multiplyScalar(scale);
    else size.multiply(new Vector3(...scale));
    m.compose(position,rotation,size); batch.setMatrixAt(index++,m);
  }
  batch.instanceMatrix.needsUpdate=true; batch.computeBoundingSphere();
}

/** High detail by the yard, with two culled instanced draws regardless of tree count. */
export function Palms({groups}:{groups:PalmGroup[]}) {
  const full=useRenderProfile()==="full";
  const view=useContext(OutdoorView);
  const trunk=useRef<InstancedMesh>(null), leaves=useRef<InstancedMesh>(null);
  const parts=useMemo(()=>model(full),[full]);
  const art=useMemo(()=>({
    bark:new MeshStandardMaterial({vertexColors:true,roughness:.94}),
    leaves:new MeshStandardMaterial({vertexColors:true,roughness:.82,metalness:.015,side:DoubleSide}),
  }),[]);
  useEffect(()=>()=>{parts.bark.dispose();parts.blades.dispose();},[parts]);
  useEffect(()=>()=>{art.bark.dispose();art.leaves.dispose();},[art]);
  useLayoutEffect(()=>{
    if(!trunk.current || !leaves.current)return;
    setup(trunk.current,groups); setup(leaves.current,groups);
    const a=cullStaticInstances(trunk.current,0,view), b=cullStaticInstances(leaves.current,0,view);
    return ()=>{a();b();};
  },[groups, parts, view, full]);
  const count=groups.reduce((sum,g)=>sum+g.items.length,0);
  return <>
    <instancedMesh ref={trunk} args={[parts.bark,art.bark,count]} castShadow={full} receiveShadow/>
    <instancedMesh ref={leaves} args={[parts.blades,art.leaves,count]} castShadow={full}/>
  </>;
}
