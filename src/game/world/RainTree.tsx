import { useEffect, useMemo } from "react";
import {
  BufferAttribute, BufferGeometry, CanvasTexture, Color, CubicBezierCurve3,
  DoubleSide, MeshStandardMaterial, SRGBColorSpace, Vector3,
} from "three";
import type { Vec3 } from "../config";
import { useRenderProfile } from "./renderProfile";

const v = (x:number,y:number,z:number) => new Vector3(x,y,z);
const random = (i:number) => {
  const raw = Math.sin(i * 19.97 + 672.13) * 43679.218;
  return raw - Math.floor(raw);
};
const branchTips: Vec3[] = [[4.58,4.67,.68],[3.38,5.34,-1.56],[1.63,6.05,1.67],
  [.52,5.76,3.24],[-2.43,5.28,-1.82],[-3.53,4.78,1.22],[-1.38,6.08,2.52],
  [-.86,6.55,-.66],[2.71,5.93,-.12],[-3.02,5.66,-.83]];

/** A small original leaf/trachea card, generated once. No photo asset or transparent pass. */
function leafAtlas() {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 256;
  const g = canvas.getContext("2d")!;
  for (let spray = 0; spray < 12; spray++) {
    const a = spray * 2.39996 + random(spray * 12) * .27;
    const ox = 128 + Math.sin(a) * (spray > 6 ? 28 : 5);
    const oy = 130 + Math.cos(a) * (spray > 6 ? 21 : 4);
    const len = 60 + random(spray + 32) * 46;
    g.save();
    g.translate(ox,oy);
    g.rotate(a);
    g.strokeStyle = "#6c6941";
    g.lineWidth = 1.1;
    g.beginPath(); g.moveTo(0,0); g.quadraticCurveTo(-len * .11,-len * .56,2,-len); g.stroke();
    for (let row=0; row<5; row++) {
      const t = .18 + row * .15;
      const spread = Math.sin(t * Math.PI);
      for (const side of [-1,1]) {
        const k = 55 + spray * 20 + row * 2 + side;
        const l = (18 + random(k) * 22) * (.46 + spread * .76);
        const h = 4.4 + random(k + 4) * 4.3;
        const hue = 68 + random(k+12) * 36;
        const light = 26 + random(k+6) * 16;
        g.save();
        g.translate(-len * .19 * t * (1-t), -len * t);
        g.rotate(side * (.45 + random(k+8) * .46));
        g.scale(side,1);
        const fill = g.createLinearGradient(0,0,h,-l);
        fill.addColorStop(0,`hsl(${hue-10} 37% ${light-7}%)`);
        fill.addColorStop(.55,`hsl(${hue} 38% ${light}%)`);
        fill.addColorStop(1,`hsl(${hue+4} 29% ${light+7}%)`);
        g.fillStyle=fill;
        g.beginPath(); g.moveTo(0,1);
        g.bezierCurveTo(h,-l*.11,h*1.5,-l*.62,0,-l);
        g.bezierCurveTo(-h*.89,-l*.74,-h*.7,-l*.19,0,1);
        g.fill();
        g.strokeStyle = "#d1cc8b79";
        g.lineWidth=.62;
        g.beginPath();g.moveTo(0,0);g.quadraticCurveTo(h*.32,-l*.52,0,-l*.88);g.stroke();
        g.restore();
      }
    }
    g.restore();
  }
  const map = new CanvasTexture(canvas);
  map.colorSpace = SRGBColorSpace;
  map.anisotropy = 2;
  return map;
}

function treeMesh(detail:boolean) {
  const barkPos:number[] = [], barkColors:number[] = [], barkIndex:number[] = [];
  const foliagePos:number[] = [], foliageColors:number[] = [], foliageUv:number[] = [], foliageNormals:number[] = [], foliageIndex:number[] = [];
  const dark = new Color("#392e25"), warm = new Color("#766150"), green = new Color("#aca683");
  const tint = new Color();
  function wood(curve:CubicBezierCurve3, from:number, to:number, steps:number, seed:number) {
    const sides = detail ? 11 : 8;
    const start = barkPos.length / 3;
    const norm = v(0,0,0), bit = v(0,0,0), _pivot = v(.73,0,.68);
    for (let j=0;j<=steps;j++) {
      const t=j/steps, p=curve.getPoint(t), axis=curve.getTangent(t);
      norm.crossVectors(axis,_pivot).normalize(); bit.crossVectors(axis,norm).normalize();
      for(let i=0;i<sides;i++){
        const a=i * Math.PI * 2 / sides;
        const ridge=random(i + seed * 107)*.20 + Math.sin(t*17+i*1.4)*.045;
        const width=(to + (from-to)*(1-t)**1.17) * (1 + (j===0 ? .26 : 0) + ridge);
        const point=p.clone().addScaledVector(norm,Math.cos(a)*width).addScaledVector(bit,Math.sin(a)*width);
        barkPos.push(point.x,point.y,point.z);
        tint.copy(dark).lerp(warm,(random(i+seed)*.54 + random(i+j*311)*.27));
        if(j<2) tint.lerp(green,random(seed+i*6)*.27);
        barkColors.push(tint.r,tint.g,tint.b);
        if(j===steps) continue;
        const q=start+j*sides+i, next=start+j*sides+(i+1)%sides;
        barkIndex.push(q,next,q+sides,next,next+sides,q+sides);
      }
    }
  }
  const trunk = new CubicBezierCurve3(v(0,-.14,0),v(.12,2,-.09),v(-.44,4.5,.17),v(.14,5.95,.28));
  wood(trunk,.51,.064,detail?13:9,1);
  for(let i=0;i<6;i++){
    const a=i*1.047, l=.72+random(i+100)*.43;
    wood(new CubicBezierCurve3(v(0,.32,0),v(Math.sin(a)*.42,.21,Math.cos(a)*.42),
      v(Math.sin(a)*l*.78,.035,Math.cos(a)*l*.78),v(Math.sin(a)*l,-.05,Math.cos(a)*l)),.16,.014,5,30+i);
  }
  branchTips.forEach(([x,y,z],b)=>{
    const tip=v(x,y,z), base=trunk.getPoint(.44 + b*.045);
    const elbow=v(x*.51,y-.89,z*.55);
    const stem=new CubicBezierCurve3(base,v(x*.36,base.y+1.35,z*.2),elbow,tip);
    wood(stem,.29 - (b%4)*.029,.023,detail?9:6,b+3);
    for(const side of [-1,1]){
      const split=stem.getPoint(.62);
      const out=v(x*.84 + side*.87,y+.09,z*.82-side*.75);
      wood(new CubicBezierCurve3(split,split.clone().lerp(out,.34).add(v(0,.22,0)),
        tip.clone().lerp(out,.46),out),.095,.014,detail?5:4,40+b*2+side);
    }
    const count=detail ? 40 : 23;
    const right=v(0,0,0), up=v(0,0,0);
    for(let j=0;j<count;j++){
      const seed=100*b+j*3;
      const ring=Math.sqrt(random(seed+19));
      const an=j*2.399963;
      const u=.54+random(seed+5)*.49;
      const center=stem.getPoint(Math.min(.999,u)).add(
        v(Math.cos(an)*ring*1.18,.39+(random(seed+3)-.45)*1.44,Math.sin(an)*ring*1.25));
      const a=random(seed+4)*Math.PI*2;
      right.set(Math.cos(a),.11*Math.sin(an),Math.sin(a)).normalize();
      up.set(-Math.sin(a)*.55,.83,Math.cos(a)*.55).normalize();
      const normal=v(Math.cos(an)*.56,.72,Math.sin(an)*.56).normalize();
      const width=.45+random(seed+31)*.65, height=.43+random(seed+12)*.55;
      const start=foliagePos.length/3;
      for(const [u,v] of [[0,0],[1,0],[1,1],[0,1]]){
        const p=center.clone().addScaledVector(right,(u*2-1)*width).addScaledVector(up,(v*2-1)*height);
        foliagePos.push(p.x,p.y,p.z);
        const color=.52+random(seed+1)*.63+.11*v;
        foliageColors.push(color*.98,color,color*.92); foliageUv.push(u,v); foliageNormals.push(normal.x,normal.y,normal.z);
      }
      foliageIndex.push(start,start+1,start+2,start,start+2,start+3);
    }
  });
  const woodGeo=new BufferGeometry();
  woodGeo.setAttribute("position",new BufferAttribute(new Float32Array(barkPos),3));
  woodGeo.setAttribute("color",new BufferAttribute(new Float32Array(barkColors),3));
  woodGeo.setIndex(barkIndex); woodGeo.computeVertexNormals(); woodGeo.computeBoundingSphere();
  const leaves=new BufferGeometry();
  leaves.setAttribute("position",new BufferAttribute(new Float32Array(foliagePos),3));
  leaves.setAttribute("color",new BufferAttribute(new Float32Array(foliageColors),3));
  leaves.setAttribute("normal",new BufferAttribute(new Float32Array(foliageNormals),3));
  leaves.setAttribute("uv",new BufferAttribute(new Float32Array(foliageUv),2));
  leaves.setIndex(foliageIndex); leaves.computeBoundingSphere();
  return {wood:woodGeo,leaves};
}

export function RainTree({position,rotation}:{position:Vec3;rotation:number}) {
  const profile=useRenderProfile();
  const detail=profile==="full";
  const geometry=useMemo(()=>treeMesh(detail),[detail]);
  const art=useMemo(()=>{
    const map=leafAtlas();
    return {map, trunk:new MeshStandardMaterial({vertexColors:true,roughness:.97}),
      canopy:new MeshStandardMaterial({map,vertexColors:true,side:DoubleSide,alphaTest:.52,roughness:.9})};
  },[]);
  useEffect(()=>()=>{geometry.leaves.dispose();geometry.wood.dispose();},[geometry]);
  useEffect(()=>()=>{art.map.dispose();art.canopy.dispose();art.trunk.dispose();},[art]);
  return <group position={position} rotation={[0,rotation,0]}>
    <mesh geometry={geometry.wood} material={art.trunk} castShadow receiveShadow />
    <mesh geometry={geometry.leaves} material={art.canopy} castShadow={detail} />
  </group>;
}
