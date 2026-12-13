import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useLayoutEffect, useMemo, useRef, type RefObject } from "react";
import { BufferGeometry, Color, ExtrudeGeometry, Float32BufferAttribute, Shape, Group, InstancedMesh, Matrix4, MeshStandardMaterial, Object3D, PerspectiveCamera, Points, Quaternion, ShaderMaterial, Texture, Vector3 } from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { createFrame, LANES, ROAD, type RailTrack, type Build } from "./course";
import { installWorkshopAtlas, textureTier } from "../../world/workshopMaterials";
import { useSettings } from "../../../store/settingsStore";
import { ahead, type Duel } from "./rules";

const rect=new RoundedBoxGeometry(1,1,1,2,.12);
function aerodynamic(points:number[][],height:number,edge:number) {
  const plan=new Shape();
  points.forEach(([x,z],i)=>i?plan.lineTo(x,-z):plan.moveTo(x,-z));
  plan.closePath();
  const g=new ExtrudeGeometry(plan,{depth:height,bevelEnabled:true,bevelSize:edge,bevelThickness:edge,bevelSegments:2,steps:1});
  g.rotateX(-Math.PI/2);return g;
}
const hull=aerodynamic([[-.40,-1.72],[-.69,-1.40],[-.76,-.42],[-.91,.27],[-.82,1.16],[-.63,1.56],[.63,1.56],[.82,1.16],[.91,.27],[.76,-.42],[.69,-1.40],[.4,-1.72]],.21,.075);
const cockpit=aerodynamic([[-.32,-.85],[-.51,-.58],[-.62,.48],[-.40,.94],[.40,.94],[.62,.48],[.51,-.58],[.32,-.85]],.19,.07);
const shoulder=aerodynamic([[-.20,-.80],[-.28,-.57],[-.26,.78],[.21,1.00],[.29,.71],[.20,-.51]],.12,.06);
const BAR=new Color("#7cb2bc"), AMBER=new Color("#ffa342"), HOT=new Color("#ff4632"), CYAN=new Color("#56ffe9");
function strip(track:RailTrack,from:number,to:number,lo:number,hi:number,elevation:number,color?:string, vary=false) {
  const n=Math.max(2,Math.ceil((to-from)/.54)), positions=[],colors=[],indices=[],uv=[];
  const c=new Color(color??"#ffffff");
  const frame=createFrame();
  for(let i=0;i<=n;i++){
    const d=from+(to-from)*i/n;
    track.sample(d,0,frame);
    const noise=vary? .86+.14*(.5+.5*Math.sin(d*17)*Math.cos(d*11.37)):1;
    for(const s of [lo,hi]){
      const p=frame.p.clone().addScaledVector(frame.side,s).addScaledVector(frame.normal,elevation);
      positions.push(p.x,p.y,p.z);uv.push(s/3,d/3);colors.push(c.r*noise,c.g*noise,c.b*noise);
    }
    if(i<n){const j=i*2;indices.push(j,j+1,j+2,j+1,j+3,j+2);}
  }
  const g=new BufferGeometry();g.setAttribute("position",new Float32BufferAttribute(positions,3));
  g.setAttribute("uv",new Float32BufferAttribute(uv,2));g.setAttribute("color",new Float32BufferAttribute(colors,3));g.setIndex(indices);g.computeVertexNormals();
  return g;
}
type Box={p:Vector3;size:[number,number,number];yaw?:number;roll?:number;color?:string;q?:Quaternion};
function Boxes({items,rough=.8,metal=.12,glow=false}:{items:Box[];rough?:number;metal?:number;glow?:boolean}){
  const ref=useRef<InstancedMesh>(null);
  useLayoutEffect(()=>{
    const mesh=ref.current,o=new Object3D(), color=new Color();
    if(!mesh)return;
    items.forEach((b,i)=>{
      o.position.copy(b.p);o.scale.set(...b.size);
      if(b.q)o.quaternion.copy(b.q);else o.rotation.set(0,b.yaw??0,b.roll??0);
      o.updateMatrix();mesh.setMatrixAt(i,o.matrix);mesh.setColorAt(i,color.set(b.color??"#5f7276"));
    });
    mesh.instanceMatrix.needsUpdate=true;if(mesh.instanceColor)mesh.instanceColor.needsUpdate=true;
    mesh.computeBoundingSphere();
  },[items]);
  return <instancedMesh ref={ref} args={[rect,undefined,items.length]}>{glow?<meshBasicMaterial toneMapped={false}/>:<meshStandardMaterial roughness={rough} metalness={metal}/>}</instancedMesh>;
}
const neg=new Vector3();
function frameRotation(f:ReturnType<typeof createFrame>,q:Quaternion,m:Matrix4){
  q.setFromRotationMatrix(m.makeBasis(f.side,f.normal,neg.copy(f.tangent).negate()));return q;
}
const palette=["#515e65","#455759","#576666","#526269","#455153","#5d6d72"];
function scenery(track:RailTrack){
  const {at,bridge:BRIDGE,sample,theme}=track;
  const stilts:Box[]=[],slabs:Box[]=[],rocks:Box[]=[], details:Box[]=[], studs:Box[]=[], windows:Box[]=[];
  const b=new Matrix4();
  for(let x=0;x<39;x++){
    const d=x*track.length/39;
    const f=sample(d);
    if(f.normal.y<.6||Math.abs(f.tangent.y)>.48||(d>at(.389)&&d<at(.460)))continue;
    const yaw=Math.atan2(f.tangent.x,f.tangent.z);
    stilts.push({p:new Vector3(f.p.x,(f.p.y-8.4)/2,f.p.z),size:[1.5,f.p.y+5.6,1.6],yaw,color:x%3===0?"#7a8180":"#505d60"});
    slabs.push({p:f.p.clone().addScaledVector(f.normal,-.58),size:[10.9,.88,1.8],q:frameRotation(f,new Quaternion(),b),color:"#485458"});
    details.push({p:f.p.clone().addScaledVector(f.normal,-.95),size:[7.75,.45,.85],q:frameRotation(f,new Quaternion(),b),color:"#a18b68"});
  }
  for(let d=BRIDGE[0]+.26;d<BRIDGE[1];d+=1.09) {
    const f=sample(d);
    slabs.push({p:f.p.clone().addScaledVector(f.normal,.036),size:[10.18,.083,1.03],q:frameRotation(f,new Quaternion(),b),color:palette[Math.floor(d)%palette.length]});
  }
  for(let d=2;d<track.length;d+=2.3) {
    const onBridge=d>BRIDGE[0]&&d<BRIDGE[1];
    for (const lane of [-1,1]) {
      const f=sample(d,ROAD*lane);
      studs.push({p:f.p.clone().addScaledVector(f.normal,.30),size:[.18,.60,onBridge?1.87:1.34],q:frameRotation(f,new Quaternion(),b),color:d%9<2.3?"#aa916e":"#687e85"});
      if(onBridge)studs.push({p:f.p.clone().addScaledVector(f.normal,.73),size:[.12,.15,2.19],q:frameRotation(f,new Quaternion(),b),color:"#81959a"});
    }
  }
  for(let i=0;i<48;i++){
    const a=i*2.39996,r=75+(i*19%78);
    const x=Math.cos(a)*r-14,z=Math.sin(a)*r-10;
    const ht=4+(i*11%22)*(theme.biome==="city"?1.85:theme.biome==="canyon"?1.48:1);
    if(x>-73&&x<62&&z>-58&&z<46)continue;
    rocks.push({p:new Vector3(x,-9+ht*.5,z),size:[7+i%9,ht,5+i%13],yaw:a,roll:(i%4-2)*.11,color:theme.biome==="coast"?palette[i%palette.length]:theme.stone});
    if(theme.biome==="city") {
      const w=7+i%9,l=5+i%13;
      for(let f=3;f<ht-1;f+=3.5) {
        for(const side of [-1,1]) {
          const lx=side*w*.505,lz=(i%3-1)*.88;
          const wx=x+lx*Math.cos(a)+lz*Math.sin(a),wz=z-lx*Math.sin(a)+lz*Math.cos(a);
          windows.push({p:new Vector3(wx,-9+f,wz),size:[.10,.23,l*.54],yaw:a,color:i%3===0?"#eaa761":"#55bbdd"});
        }
      }
      windows.push({p:new Vector3(x,-9+ht,z),size:[.27,3,.27],color:"#84f9e1"});
    }
    if(i%3===0)rocks.push({p:new Vector3(x+4,-7+ht*.39,z+4),size:[7,ht*.68,8],yaw:-a,color:theme.stone});
  }
  [[-15,-22,20],[5,-15,25],[22,-27,17],[-29,1,13]].forEach(([x,z,h],i)=>{
    const y=-8+h/2;
    rocks.push({p:new Vector3(x,y,z),size:[3.8,h,4.5],yaw:.21*i,roll:i*.032-.07,color:theme.stone});
    rocks.push({p:new Vector3(x+1,y-2,z-2),size:[8,h*.60,4.6],yaw:-.2*i,color:theme.stone});
    details.push({p:new Vector3(x,y+h/2-.9,z-2.31),size:[2.2,.22,.14],color:"#dfa267"});
  });
  if(theme.biome==="canyon"){
    [[-12,16],[-29,-17],[16,-15],[10,5],[29,12],[-41,1]].forEach(([x,z],i)=>{
      for(let f=0;f<4;f++)rocks.push({p:new Vector3(x,-7+f*1.3,z),size:[11-f*1.5,2.3-i*.16,7-f*.75],yaw:i*.46,roll:(f%2-.5)*.10,color:f%2?"#9a654a":theme.stone});
    });
  }
  return {stilts,slabs,rocks,details,studs,windows};
}

function RailRelief({force4k}:{force4k:boolean}){
  const scene=useThree(s=>s.scene),gl=useThree(s=>s.gl);
  const high=useSettings(s=>s.graphics.prefer4k),preset=useSettings(s=>s.graphics.preset);
  useEffect(()=>{
    const profile=matchMedia("(pointer: coarse)").matches||navigator.maxTouchPoints>0;
    const size=textureTier("full",force4k?"high":preset,profile,gl.capabilities.maxTextureSize,(high||force4k)&&!profile);
    if(!size||typeof createImageBitmap==="undefined")return;
    const abort=new AbortController();
    let bitmap: ImageBitmap|undefined, texture:Texture|undefined, release:(()=>void)|undefined;
    void (async()=>{
      const response=await fetch(`/textures/workshop/relief-v1-${size}.webp`,{signal:abort.signal});
      if(!response.ok||abort.signal.aborted)return;
      const image=await createImageBitmap(await response.blob(),{imageOrientation:"flipY",colorSpaceConversion:"none"});
      if(abort.signal.aborted){image.close();return;}
      bitmap=image;texture=new Texture(image);texture.flipY=false;texture.anisotropy=profile?2:4;texture.needsUpdate=true;
      release=installWorkshopAtlas(scene,texture);gl.domElement.setAttribute("data-rail-relief",String(size));
    })().catch(()=>{});
    return ()=>{abort.abort();release?.();texture?.dispose();bitmap?.close();gl.domElement.removeAttribute("data-rail-relief");};
  },[gl,high,preset,scene,force4k]);
  return null;
}
function Atmosphere({track}:{track:RailTrack}){
  const {theme}=track;
  const water=useMemo(()=>({time:{value:0},bed:{value:new Vector3(...theme.water)},haze:{value:new Color(theme.fog)},ink:{value:new Color(theme.sun)},mode:{value:theme.biome==="canyon"?1:theme.biome==="city"?2:0}}),[theme]);
  const material=useRef<ShaderMaterial>(null);
  useFrame(({clock})=>{if(material.current)material.current.uniforms.time.value=clock.elapsedTime;});
  return <>
    <mesh position={[0,-7.7,0]} rotation={[-Math.PI/2,0,0]}>
      <planeGeometry args={[1100,1100]}/>
      <shaderMaterial ref={material} uniforms={water} vertexShader={`
        varying vec3 p;
        void main(){p=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}
      `} fragmentShader={`
        uniform float time,mode;uniform vec3 bed,haze,ink;varying vec3 p;
        void main(){
          vec2 s=p.xz*.16;
          float a=sin(s.x+sin(s.y*.65+time*.45)+time*.85);
          float b=sin(s.y*1.15-s.x*.73+time*.58);
          float c=sin(s.x*3.77+s.y*1.42+time*1.6);
          vec3 n=normalize(vec3(a*.067+c*.013,1.,b*.091+c*.022));
          vec3 v=normalize(cameraPosition-p);
          float fres=pow(1.-clamp(dot(n,v),0.,1.),3.);
          float sheen=pow(max(dot(reflect(-normalize(vec3(-.41,.30,-.86)),n),v),0.),48.);
          vec3 water=mix(bed,bed*1.34+vec3(.22),fres*.56);
          if(mode<.5)water+=ink*sheen*.47+vec3(.021)*(a+b+c);
          else if(mode<1.5){
            float grit=sin(p.x*3.52+cos(p.z*2.26))*sin(p.z*3.88+p.x*.9);
            water=bed+vec3(.045,.026,.014)*(grit+1.3+sin(s.x*.44+s.y*.61));
          }else{
            float reflection=max(0.,sin(p.x*.13+sin(p.z*.09)+n.x*.8));
            water+=vec3(.024,.14,.23)*pow(reflection,9.)*(.45+.20*a);
          }
          float fog=1.-exp(-length(cameraPosition-p)*.007);
          gl_FragColor=vec4(mix(water,haze,fog*.9),1.);
          #include <colorspace_fragment>
        }
      `}/>
    </mesh>
    <mesh position={[-100,48,-170]}>
      <sphereGeometry args={[7,24,18]}/><meshBasicMaterial color={theme.sun} fog={false}/>
    </mesh>
  </>;
}
function Road({duel,track}:{duel:Duel;track:RailTrack}){
  const surfaces=useMemo(()=>[
    {g:strip(track,0,track.length,-ROAD,ROAD,0,track.theme.road,true),c:"#ffffff",rough:.48},
    {g:strip(track,0,track.length,-ROAD-.27,-ROAD+.04,.12,track.theme.rail),c:"#ffffff",rough:.6},
    {g:strip(track,0,track.length,ROAD-.04,ROAD+.27,.12,track.theme.rail),c:"#ffffff",rough:.6},
    {g:strip(track,0,track.length,-.023,.023,.024),c:"#88b4bd",rough:.52},
    ...LANES.flatMap(x=>[-.49,.49].map(v=>({g:strip(track,0,track.length,x+v-.025,x+v+.025,.024),c:"#66828c",rough:.4}))),
    {g:strip(track,track.length-.36,track.length+.36,-ROAD,ROAD,.059),c:"#b4eee9",rough:.52},
  ],[track]);
  const material=useRef<MeshStandardMaterial[]>([]);
  const warning=useMemo(()=>track.bends.map(b=>strip(track,b.at-7,b.at-.1,ROAD-.46,ROAD-.16,.048)),[track]);
  const panels=useMemo(()=>track.cues.map(c=>strip(track,c.at,c.at+.80,-ROAD+.44,ROAD-.44,.085)),[track]);
  const set=useMemo(()=>scenery(track),[track]);
  useFrame(({clock})=>{
    material.current.forEach((m,i)=>{
      if(!m)return;
      const b=track.bends[i], to=ahead(duel,duel.you.distance,b.at);
      const into=ahead(duel,b.at,duel.you.distance);
      const active=duel.phase==="race"&&(to<Math.max(10,duel.you.speed*.64)||into<b.length);
      m.emissive.copy(active?(to<6||into<b.length?HOT:AMBER):BAR);
      m.emissiveIntensity=active?.92+.34*Math.sin(clock.elapsedTime*8):.14;
    });
  });
  return <>
    {surfaces.map(({g,c,rough},i)=><mesh key={i} geometry={g}><meshStandardMaterial vertexColors color={c} roughness={i===0&&track.theme.biome==="city"?.31:rough} metalness={.21} userData={i===0?{workshopFinish:"paving"}:{}} side={2}/></mesh>)}
    {warning.map((g,i)=><mesh key={i} geometry={g}><meshStandardMaterial ref={m=>{if(m)material.current[i]=m;}} color="#8e7673" emissive="#91bbc5" emissiveIntensity={.15} side={2}/></mesh>)}
    {panels.map((g,i)=><mesh key={i} geometry={g}><meshStandardMaterial color={track.cues[i].kind==="bank"?"#ff985a":"#6bdfd4"} emissive={track.cues[i].kind==="bank"?"#d65330":"#1ed6c2"} emissiveIntensity={.48} transparent opacity={.8} side={2}/></mesh>)}
    <Boxes items={set.stilts}/><Boxes items={set.slabs}/><Boxes items={set.rocks}/><Boxes items={set.details}/>{set.windows.length>0&&<Boxes items={set.windows} glow/>}<Boxes items={set.studs} rough={.48} metal={.37}/>
  </>;
}


function Car({other=false,build,carRef,bodyRef,flareRef}:{other?:boolean;build:Build;carRef:RefObject<Group|null>;bodyRef:RefObject<Group|null>;flareRef:RefObject<Group|null>}){
  const accent=other?"#ff8754":build.light;
  const coat=other?"#c6d8d8":build.paint;
  return <group ref={carRef} scale={other?[1.03,1.10,.96]:[...build.scale]}>
    <mesh rotation={[-Math.PI/2,0,0]} position={[0,.029,.05]}>
      <planeGeometry args={[2.9,4.5]}/><shaderMaterial transparent depthWrite={false}
        vertexShader={`varying vec2 t;void main(){t=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`}
        fragmentShader={`varying vec2 t;void main(){float a=1.-smoothstep(.22,.51,length(t-.5));gl_FragColor=vec4(.05,.09,.11,a*.64);}`}/>
    </mesh>
    <group ref={bodyRef} position={[0,.49,0]}>
      <mesh geometry={hull} position={[0,-.035,0]}><meshPhysicalMaterial color={coat} metalness={.43} roughness={.31} clearcoat={.60}/></mesh>
      <mesh geometry={cockpit} position={[0,.16,-.20]}><meshPhysicalMaterial color="#314951" metalness={.48} roughness={.19} clearcoat={.89}/></mesh>
      <mesh geometry={rect} scale={[.20,.026,1.81]} position={[0,.24,.60]}><meshStandardMaterial color={accent} emissive={accent} emissiveIntensity={.82}/></mesh>
      <mesh geometry={rect} scale={[1.89,.16,.38]} position={[0,.20,1.30]}><meshStandardMaterial color={coat} metalness={.67} roughness={.4}/></mesh>
      {!other&&build.id==="rava"&&<mesh geometry={rect} scale={[1.93,.11,.42]} position={[0,.48,1.44]}><meshStandardMaterial color={coat} metalness={.72}/></mesh>}
      {!other&&build.id==="kestrel"&&<mesh geometry={rect} scale={[.13,.31,1.11]} position={[0,.29,1.31]}><meshStandardMaterial color={coat} metalness={.75}/></mesh>}
      {[-1,1].map(s=><group key={s}>
        <mesh geometry={shoulder} position={[.71*s,.11,.19]} rotation={[0,s*.11,0]} scale={[s,1,1]}><meshStandardMaterial color={coat} metalness={.55} roughness={.4}/></mesh>
        <mesh geometry={rect} scale={[.27,.18,1.07]} position={[.66*s,.10,1.16]}><meshStandardMaterial color="#354850" metalness={.72} roughness={.38}/></mesh>
        <mesh geometry={rect} scale={[.065,.059,1.82]} position={[.97*s,.014,.23]}><meshStandardMaterial color={accent} emissive={accent} emissiveIntensity={1.2}/></mesh>
        <mesh geometry={rect} scale={[.39,.095,.09]} position={[s*.47,.09,-1.68]}><meshStandardMaterial color="#e9ffff" emissive={accent} emissiveIntensity={1.2}/></mesh>
        <mesh geometry={rect} scale={[.33,.075,.11]} position={[s*.52,.08,1.69]}><meshStandardMaterial color={accent} emissive={accent} emissiveIntensity={1.05}/></mesh>
        {[-1,1].map(z=><group rotation={[0,0,Math.PI/2]} key={z} position={[s*.77,-.20,z*1.04]}>
          <mesh><cylinderGeometry args={[.34,.34,.33,14]}/><meshStandardMaterial color="#111a23" roughness={.92}/></mesh>
          <mesh position={[0,-s*.18,0]}><cylinderGeometry args={[.22,.22,.034,12]}/><meshStandardMaterial color="#4c727e" metalness={.66} roughness={.46}/></mesh>
        </group>)}
      </group>)}
      <group ref={flareRef} position={[0,.034,1.8]} visible={false}>
        {[-1,1].map(s=><mesh key={s} position={[s*.48,0,.44]} rotation={[Math.PI/2,0,0]}>
          <coneGeometry args={[.22,1.28,7,1,true]}/><meshBasicMaterial color={accent} transparent opacity={.74} depthWrite={false} side={2}/>
        </mesh>)}
      </group>
    </group>
  </group>;
}
function cameraScratch(){
  return {
    f:createFrame(),g:createFrame(),pivot:createFrame(),ahead:createFrame(),
    pos:new Vector3(),gaze:new Vector3(),fixedLook:new Vector3(),direction:new Vector3(),q:new Quaternion(),m:new Matrix4(),icon:new Vector3(),
  };
}
export function Skyway({duel,track,build,force4k,reduced,tick,anchor}:{duel:Duel;track:RailTrack;build:Build;force4k:boolean;reduced:boolean;tick:(delta:number)=>void;anchor:RefObject<HTMLDivElement|null>}){
  const you=useRef<Group>(null),ai=useRef<Group>(null),yb=useRef<Group>(null),ab=useRef<Group>(null),yf=useRef<Group>(null),af=useRef<Group>(null);
  const scratch=useRef<ReturnType<typeof cameraScratch>|null>(null);
  useFrame(({camera,size,clock},dt)=>{
    const v=scratch.current ??= cameraScratch();
    tick(dt);
    const p=duel.you, r=duel.ai;const {sample}=track;
    sample(p.distance,LANES[0],v.f);sample(r.distance,LANES[1],v.g);
    const cue=duel.qte;
    for(const [car,body,flare,frame,driver,player] of [[you,yb,yf,v.f,p,true],[ai,ab,af,v.g,r,false]] as const) {
      if(!car.current||!body.current||!flare.current)continue;
      car.current.position.copy(frame.p);
      car.current.quaternion.copy(frameRotation(frame,v.q,v.m));
      const trick=player&&cue?.cue.kind==="ramp"?Math.sin(Math.PI*cue.age/cue.cue.window):0;
      body.current.position.y=.46+trick*.85;
      body.current.rotation.x=driver.slip>0?Math.sin(driver.slip*19)*.15:trick*.14;
      body.current.rotation.y=driver.slip>0?Math.sin(driver.slip*9)*driver.slip*.82:0;
      body.current.rotation.z=driver.slip>0?Math.sin(driver.slip*15)*.22:trick*.28;
      flare.current.visible=driver.burst>0||(player&&duel.boost>0);
      flare.current.scale.z=.90+Math.sin(clock.elapsedTime*29)*.18;
    }
    const preview=duel.phase==="ready";
    const faceOff=duel.phase==="countdown"&&duel.countdown>1.35&&!reduced;
    const beauty=!!cue&&!reduced;
    const tall=size.width/size.height<.88;
    const near= Math.abs(p.distance-r.distance)<19;
    const center=near ? p.distance+(r.distance-p.distance)*.45 : p.distance;
    sample(center,0,v.pivot);sample(center+19,0,v.ahead);
    v.direction.copy(v.ahead.p).sub(v.pivot.p).setY(0);
    if(v.direction.lengthSq()<1)v.direction.copy(v.pivot.tangent).setY(0);
    v.direction.normalize();
    v.pos.copy(v.pivot.p).addScaledVector(v.direction,faceOff?9:preview?-13:beauty?(tall?-17:-15):tall?-18:-17);
    v.pos.addScaledVector(v.pivot.side, preview?(tall?3:10):tall?1.6:6.8);
    v.pos.y+=faceOff?3.8:preview?11:beauty?(tall?12.5:9.8):tall?13.8:10.8;
    v.gaze.copy(v.pivot.p).addScaledVector(v.direction,faceOff?0:tall?4.4:6.1);v.gaze.y+=tall?1.8:1.15;
    const blend=1-Math.exp(-dt*(preview?4.5:beauty?4:5.3));
    camera.position.lerp(v.pos,blend);v.fixedLook.lerp(v.gaze,blend);
    camera.up.set(0,1,0); if(beauty)camera.up.x=.043;
    camera.lookAt(v.fixedLook);
    if(camera instanceof PerspectiveCamera){
      const fov=(tall?58:50)+(duel.boost>0&&!reduced?7:0)+(beauty?-4:0);
      if(Math.abs(camera.fov-fov)>.06){camera.fov+=(fov-camera.fov)*blend;camera.updateProjectionMatrix();}
    }
    if(anchor.current && cue) {
      v.icon.copy(v.f.p).addScaledVector(v.direction,3.4);v.icon.y+=3.4;
      v.icon.project(camera);
      const x=Math.max(.23,Math.min(.77,(1+v.icon.x)/2))*size.width;
      const y=Math.max(.24,Math.min(.57,(1-v.icon.y)/2))*size.height;
      anchor.current.style.setProperty("transform",`translate3d(${x}px,${y}px,0) translate(-50%,-50%)`);
    }
  });
  return <>
    <color attach="background" args={[track.theme.sky]}/><fogExp2 attach="fog" args={[track.theme.fog,track.theme.density]}/>
    <hemisphereLight args={["#b4d9f2",track.theme.ground,track.theme.biome==="city"?1.42:2.12]}/>
    <directionalLight position={[-35,32,-30]} color={track.theme.sun} intensity={track.theme.sunPower}/>
    <directionalLight position={[30,9,16]} color={track.theme.fill} intensity={track.theme.fillPower}/>
    <Atmosphere track={track}/><Road duel={duel} track={track}/><RailRelief force4k={force4k}/><Apex duel={duel} track={track}/><Trail duel={duel} track={track} reduced={reduced} color={build.light}/>
    <Car build={build} carRef={you} bodyRef={yb} flareRef={yf}/><Car other build={build} carRef={ai} bodyRef={ab} flareRef={af}/>
    <Gate track={track}/>
  </>;
}
function Gate({track}:{track:RailTrack}){
  const f=useMemo(()=>track.sample(0),[track]);
  const yaw=Math.atan2(f.tangent.x,f.tangent.z);
  return <group position={f.p} rotation={[0,yaw,0]}>
    {[-1,1].map(s=><group key={s} position={[5.46*s,0,0]}>
      <mesh geometry={rect} position={[0,2.05,0]} scale={[.63,4.5,1.20]}><meshStandardMaterial color="#455766" metalness={.65} roughness={.48}/></mesh>
      <mesh geometry={rect} position={[0,2.08,.64]} scale={[.15,2.8,.06]}><meshBasicMaterial color={CYAN}/></mesh>
    </group>)}
    <mesh geometry={rect} position={[0,4.40,0]} scale={[11.8,.63,1.22]}><meshStandardMaterial color="#3f5562" metalness={.58} roughness={.43}/></mesh>
    <mesh geometry={rect} position={[0,4.4,-.64]} scale={[9.55,.095,.08]}><meshBasicMaterial color="#72f4e1"/></mesh>
  </group>;
}


function Apex({duel,track}:{duel:Duel;track:RailTrack}){
  const base=useRef<Group>(null), outer=useRef<Group>(null);
  const {p,side,normal,tangent}=useMemo(()=>track.sample(track.cues.find(c=>c.kind==="apex")!.at+2,LANES[0]),[track]);
  const q=useMemo(()=>frameRotation({p,side,normal,tangent},new Quaternion(),new Matrix4()),[p,side,normal,tangent]);
  useFrame(()=>{
    if(!base.current||!outer.current)return;
    const active=duel.qte?.cue.kind==="apex"?duel.qte:null;
    base.current.visible=!!active||ahead(duel,duel.you.distance,track.cues[1].at)<22;
    outer.current.scale.setScalar(active?Math.max(.9,1.55-active.age*1.6):1.55);
  });
  return <group ref={base} position={p.clone().addScaledVector(normal,.12)} quaternion={q}>
    <group rotation={[-Math.PI/2,0,0]}>
      <mesh><ringGeometry args={[.81,.89,44]}/><meshBasicMaterial color="#baffdb" side={2}/></mesh>
      <group ref={outer}><mesh><ringGeometry args={[.86,.90,44]}/><meshBasicMaterial color="#32e6cf" side={2}/></mesh></group>
    </group>
  </group>;
}


// A small reused pool; slowing, spinning, and a successful stunt get different silhouettes.
function Trail({duel,track,reduced,color}:{duel:Duel;track:RailTrack;reduced:boolean;color:string}) {
  const handle=useRef<Points>(null);
  const geometry=useMemo(()=>{
    const g=new BufferGeometry();
    g.setAttribute("position",new Float32BufferAttribute(new Float32Array(19*3),3));
    return g;
  },[]);
  const scratch=useRef<ReturnType<typeof createFrame>|null>(null);
  useFrame(({clock})=>{
    const points=handle.current;if(!points)return;
    const f=scratch.current??=createFrame();
    const c=duel.you,effect=c.slip>0||c.burst>0||duel.boost>0;
    points.visible=effect && !reduced && duel.phase==="race";
    if(!points.visible)return;
    const attr=points.geometry.getAttribute("position");
    for(let i=0;i<19;i++){
      const u=(clock.elapsedTime*(c.slip>0?1.34:2.35)+i*.381)%1,s=i%2?-1:1;
      track.sample(c.distance-1.8-u*(c.slip>0?5:8),LANES[0]+s*(.57+u*.68),f);
      f.p.addScaledVector(f.normal,.2+u*(c.slip>0?1.05:.34));
      attr.setXYZ(i,f.p.x,f.p.y,f.p.z);
    }
    attr.needsUpdate=true;
  });
  return <points ref={handle} geometry={geometry} frustumCulled={false}>
    <pointsMaterial color={duel.you.slip>0?"#e6c3aa":color} size={duel.you.slip>0?.25:.14} transparent opacity={.72} depthWrite={false} />
  </points>;
}
