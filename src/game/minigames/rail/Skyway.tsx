import { useFrame } from "@react-three/fiber";
import { useLayoutEffect, useMemo, useRef, type RefObject } from "react";
import { BufferGeometry, Color, ExtrudeGeometry, Float32BufferAttribute, Shape, Group, InstancedMesh, Matrix4, MeshStandardMaterial, Object3D, PerspectiveCamera, Quaternion, ShaderMaterial, Vector3 } from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { at, BRIDGE, course, createFrame, LANES, ROAD, sample } from "./course";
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
function strip(from:number,to:number,lo:number,hi:number,elevation:number,color?:string, vary=false) {
  const n=Math.max(2,Math.ceil((to-from)/.54)), positions=[],colors=[],indices=[];
  const c=new Color(color??"#ffffff");
  const frame=createFrame();
  for(let i=0;i<=n;i++){
    const d=from+(to-from)*i/n;
    sample(d,0,frame);
    const noise=vary? .86+.14*(.5+.5*Math.sin(d*17)*Math.cos(d*11.37)):1;
    for(const s of [lo,hi]){
      const p=frame.p.clone().addScaledVector(frame.side,s).addScaledVector(frame.normal,elevation);
      positions.push(p.x,p.y,p.z);colors.push(c.r*noise,c.g*noise,c.b*noise);
    }
    if(i<n){const j=i*2;indices.push(j,j+1,j+2,j+1,j+3,j+2);}
  }
  const g=new BufferGeometry();g.setAttribute("position",new Float32BufferAttribute(positions,3));
  g.setAttribute("color",new Float32BufferAttribute(colors,3));g.setIndex(indices);g.computeVertexNormals();
  return g;
}
type Box={p:Vector3;size:[number,number,number];yaw?:number;roll?:number;color?:string;q?:Quaternion};
function Boxes({items,rough=.8,metal=.12}:{items:Box[];rough?:number;metal?:number}){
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
  return <instancedMesh ref={ref} args={[rect,undefined,items.length]}><meshStandardMaterial roughness={rough} metalness={metal}/></instancedMesh>;
}
const neg=new Vector3();
function frameRotation(f:ReturnType<typeof createFrame>,q:Quaternion,m:Matrix4){
  q.setFromRotationMatrix(m.makeBasis(f.side,f.normal,neg.copy(f.tangent).negate()));return q;
}
const palette=["#515e65","#455759","#576666","#526269","#455153","#5d6d72"];
function scenery(){
  const stilts:Box[]=[],slabs:Box[]=[],rocks:Box[]=[], details:Box[]=[], studs:Box[]=[];
  const b=new Matrix4();
  for(let x=0;x<39;x++){
    const d=x*course.length/39;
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
  for(let d=2;d<course.length;d+=2.3) {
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
    const ht=4+(i*11%22);
    if(x>-73&&x<62&&z>-58&&z<46)continue;
    rocks.push({p:new Vector3(x,-9+ht*.5,z),size:[7+i%9,ht,5+i%13],yaw:a,roll:(i%4-2)*.11,color:palette[i%palette.length]});
    if(i%3===0)rocks.push({p:new Vector3(x+4,-7+ht*.39,z+4),size:[7,ht*.68,8],yaw:-a,color:"#505e5a"});
  }
  [[-15,-22,20],[5,-15,25],[22,-27,17],[-29,1,13]].forEach(([x,z,h],i)=>{
    const y=-8+h/2;
    rocks.push({p:new Vector3(x,y,z),size:[3.8,h,4.5],yaw:.21*i,roll:i*.032-.07,color:"#596768"});
    rocks.push({p:new Vector3(x+1,y-2,z-2),size:[8,h*.60,4.6],yaw:-.2*i,color:"#48585b"});
    details.push({p:new Vector3(x,y+h/2-.9,z-2.31),size:[2.2,.22,.14],color:"#dfa267"});
  });
  return {stilts,slabs,rocks,details,studs};
}

function Atmosphere(){
  const water=useMemo(()=>({time:{value:0}}),[]);
  const material=useRef<ShaderMaterial>(null);
  useFrame(({clock})=>{if(material.current)material.current.uniforms.time.value=clock.elapsedTime;});
  return <>
    <mesh position={[0,-7.7,0]} rotation={[-Math.PI/2,0,0]}>
      <planeGeometry args={[1100,1100]}/>
      <shaderMaterial ref={material} uniforms={water} vertexShader={`
        varying vec3 p;
        void main(){p=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}
      `} fragmentShader={`
        uniform float time;varying vec3 p;
        void main(){
          vec2 s=p.xz*.16;
          float a=sin(s.x+sin(s.y*.65+time*.45)+time*.85);
          float b=sin(s.y*1.15-s.x*.73+time*.58);
          float c=sin(s.x*3.77+s.y*1.42+time*1.6);
          vec3 n=normalize(vec3(a*.067+c*.013,1.,b*.091+c*.022));
          vec3 v=normalize(cameraPosition-p);
          float fres=pow(1.-clamp(dot(n,v),0.,1.),3.);
          float sheen=pow(max(dot(reflect(-normalize(vec3(-.41,.30,-.86)),n),v),0.),48.);
          vec3 water=mix(vec3(.058,.222,.235),vec3(.39,.55,.56),fres*.77);
          water+=vec3(.87,.57,.29)*sheen*.75+vec3(.021)*(a+b+c);
          float fog=1.-exp(-length(cameraPosition-p)*.007);
          gl_FragColor=vec4(mix(water,vec3(.54,.65,.66),fog*.9),1.);
        }
      `}/>
    </mesh>
    <mesh position={[-100,48,-170]}>
      <sphereGeometry args={[7,24,18]}/><meshBasicMaterial color="#ffdfaf" fog={false}/>
    </mesh>
  </>;
}
function Road({duel}:{duel:Duel}){
  const surfaces=useMemo(()=>[
    {g:strip(0,course.length,-ROAD,ROAD,0,"#404b55",true),c:"#ffffff",rough:.48},
    {g:strip(0,course.length,-ROAD-.27,-ROAD+.04,.12,"#879197"),c:"#ffffff",rough:.6},
    {g:strip(0,course.length,ROAD-.04,ROAD+.27,.12,"#879197"),c:"#ffffff",rough:.6},
    {g:strip(0,course.length,-.023,.023,.024),c:"#88b4bd",rough:.52},
    ...LANES.flatMap(x=>[-.49,.49].map(v=>({g:strip(0,course.length,x+v-.025,x+v+.025,.024),c:"#66828c",rough:.4}))),
    {g:strip(course.length-.36,course.length+.36,-ROAD,ROAD,.059),c:"#b4eee9",rough:.52},
  ],[]);
  const material=useRef<MeshStandardMaterial[]>([]);
  const warning=useMemo(()=>course.bends.map(b=>strip(b.at-7,b.at-.1,ROAD-.46,ROAD-.16,.048)),[]);
  const panels=useMemo(()=>course.cues.map(c=>strip(c.at,c.at+.80,-ROAD+.44,ROAD-.44,.085)),[]);
  const set=useMemo(()=>scenery(),[]);
  useFrame(({clock})=>{
    material.current.forEach((m,i)=>{
      if(!m)return;
      const b=course.bends[i], to=ahead(duel,duel.you.distance,b.at);
      const into=ahead(duel,b.at,duel.you.distance);
      const active=duel.phase==="race"&&(to<Math.max(10,duel.you.speed*.64)||into<b.length);
      m.emissive.copy(active?(to<6||into<b.length?HOT:AMBER):BAR);
      m.emissiveIntensity=active?.92+.34*Math.sin(clock.elapsedTime*8):.14;
    });
  });
  return <>
    {surfaces.map(({g,c,rough},i)=><mesh key={i} geometry={g}><meshStandardMaterial vertexColors color={c} roughness={rough} metalness={.21} side={2}/></mesh>)}
    {warning.map((g,i)=><mesh key={i} geometry={g}><meshStandardMaterial ref={m=>{if(m)material.current[i]=m;}} color="#8e7673" emissive="#91bbc5" emissiveIntensity={.15} side={2}/></mesh>)}
    {panels.map((g,i)=><mesh key={i} geometry={g}><meshStandardMaterial color={i===3?"#ff985a":"#6bdfd4"} emissive={i===3?"#d65330":"#1ed6c2"} emissiveIntensity={.48} transparent opacity={.8} side={2}/></mesh>)}
    <Boxes items={set.stilts}/><Boxes items={set.slabs}/><Boxes items={set.rocks}/><Boxes items={set.details}/><Boxes items={set.studs} rough={.48} metal={.37}/>
  </>;
}


function Car({other=false,carRef,bodyRef,flareRef}:{other?:boolean;carRef:RefObject<Group|null>;bodyRef:RefObject<Group|null>;flareRef:RefObject<Group|null>}){
  const accent=other?"#ff8754":"#55f5df";
  const coat=other?"#c6d8d8":"#297284";
  return <group ref={carRef}>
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
export function Skyway({duel,reduced,tick,anchor}:{duel:Duel;reduced:boolean;tick:(delta:number)=>void;anchor:RefObject<HTMLDivElement|null>}){
  const you=useRef<Group>(null),ai=useRef<Group>(null),yb=useRef<Group>(null),ab=useRef<Group>(null),yf=useRef<Group>(null),af=useRef<Group>(null);
  const scratch=useRef<ReturnType<typeof cameraScratch>|null>(null);
  useFrame(({camera,size,clock},dt)=>{
    const v=scratch.current ??= cameraScratch();
    tick(dt);
    const p=duel.you, r=duel.ai;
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
    const beauty=!!cue&&!reduced;
    const tall=size.width/size.height<.88;
    const near= Math.abs(p.distance-r.distance)<19;
    const center=near ? p.distance+(r.distance-p.distance)*.45 : p.distance;
    sample(center,0,v.pivot);sample(center+19,0,v.ahead);
    v.direction.copy(v.ahead.p).sub(v.pivot.p).setY(0);
    if(v.direction.lengthSq()<1)v.direction.copy(v.pivot.tangent).setY(0);
    v.direction.normalize();
    v.pos.copy(v.pivot.p).addScaledVector(v.direction,preview?-13:beauty?(tall?-17:-15):tall?-18:-17);
    v.pos.addScaledVector(v.pivot.side, preview?(tall?3:10):tall?1.6:6.8);
    v.pos.y+=preview?11:beauty?(tall?12.5:9.8):tall?13.8:10.8;
    v.gaze.copy(v.pivot.p).addScaledVector(v.direction,tall?4.4:6.1);v.gaze.y+=tall?1.8:1.15;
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
    <color attach="background" args={["#90aab0"]}/><fogExp2 attach="fog" args={["#94aeb1",.0064]}/>
    <hemisphereLight args={["#b4d9f2","#444a3f",2.1]}/>
    <directionalLight position={[-35,32,-30]} color="#ffdcaf" intensity={2.8}/>
    <directionalLight position={[30,9,16]} color="#70d0f8" intensity={1.35}/>
    <Atmosphere/><Road duel={duel}/>
    <Car carRef={you} bodyRef={yb} flareRef={yf}/><Car other carRef={ai} bodyRef={ab} flareRef={af}/>
    <Gate/>
  </>;
}
function Gate(){
  const f=useMemo(()=>sample(0),[]);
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
