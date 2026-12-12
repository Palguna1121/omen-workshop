import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import RAPIER from "@dimforge/rapier3d-compat";
import { AnimationMixer, Box3, Group, Texture, Vector3 } from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";
import { ARCADE_GATE, characterAsset } from "../config";
import { findNearestSpot } from "../interaction/proximity";
import { BOUNDS, GROUND_TOP } from "../world/layout";
import { bike, bikeHalf, bikeSeat, forkZ, handle, wheelRadius, WorkshopBike, type BikeClear, type BikeInput } from "./bike";
import { buildBikeBody, buildBikeFork, buildBikeWheel } from "./bikeArt";
import { BikePad, bikeClearance } from "./bikeControls";
import { bindRider, setBikeSitting } from "./bikeRider";

const idle: BikeInput = {gas:0,steer:0,brake:false,fast:false};
const throttle = {...idle,gas:1};
const open: BikeClear = () => true;
function run(b:WorkshopBike, frames:number, input=idle, clear=open, dt=1/60) {
  for (let i=0; i<frames; i++) b.step(dt,input,clear);
}
function ride() {
  const b = new WorkshopBike();
  b.heading=0;
  assert.ok(b.mount(b.x+.85,b.z,1.7));
  run(b,45);
  assert.equal(b.mode,"ride");
  return b;
}

test("naik dan turun hanya sekali, mengerem otomatis dan memilih sisi yang tidak tertutup", () => {
  const b=new WorkshopBike();
  const events:boolean[]=[];
  const off=b.subscribe(()=>events.push(b.active));
  assert.equal(b.mount(b.x+2,b.z,0),false);
  assert.ok(b.mount(b.x+.81,b.z,0));
  assert.equal(b.mount(b.x+.81,b.z,0),false);
  run(b,20,throttle);
  assert.ok(b.bodyY>GROUND_TOP && b.seat>0 && b.seat<1);
  assert.equal(b.speed,0);
  run(b,25);
  assert.equal(b.seat,1);
  run(b,40,throttle);
  assert.ok(b.speed>4 && b.spin!==0);
  b.requestExit();
  run(b,1,throttle);
  assert.ok(b.active && b.stopping && b.speed>0);
  run(b,80,throttle,(x,_z,_dir,walk)=>!walk || x<b.x);
  assert.ok(!b.active && b.bodyX<b.x);
  assert.equal(b.bodyY,GROUND_TOP);
  assert.deepEqual(events,[true,false]);
  off();
  b.reset();
  assert.deepEqual(events,[true,false]);
});

test("ruang sempit membatalkan turun, tanpa memindahkan Omen menembus dinding", () => {
  const b=ride();
  b.requestExit();
  assert.equal(b.step(.04,idle,(x,_z,_dir,walk)=>!walk || Math.abs(x-b.x)>.6),"blocked");
  assert.equal(b.mode,"ride");
  assert.equal(b.speed,0);
  b.brake=true;
  run(b,30,throttle);
  assert.equal(b.speed,0);
  b.park(true);
  assert.equal(b.returning,true);
  assert.equal(b.brake,false);
  assert.equal(b.active,false);
});

test("Rapier: roda depan berhenti sebelum tembok pada 15 fps, tahan gas tetap diam, dan mundur aman", async () => {
  await RAPIER.init();
  const world=new RAPIER.World({x:0,y:-9.81,z:0});
  try {
    world.createCollider(RAPIER.ColliderDesc.cuboid(20,.15,20).setTranslation(0,GROUND_TOP-.15,0));
    world.createCollider(RAPIER.ColliderDesc.cuboid(8,1,.05).setTranslation(0,1,6));
    world.createCollider(RAPIER.ColliderDesc.cuboid(4,1,.07).setTranslation(0,1,3).setSensor(true));
    world.step();
    const clear=bikeClearance({world,rapier:RAPIER});
    assert.ok(clear(0,5.3,0,true) && !clear(0,5.3,0,false) && clear(0,5.3,Math.PI/2,false));
    const b=ride(), fast={...throttle,fast:true};
    run(b,50,fast,clear,1/15);
    assert.ok(b.z>4.8 && b.z<=5.95-bikeHalf.z+.001);
    const stopped=[b.x,b.z,b.spin,b.bodyX,b.bodyZ,0];
    for(let i=0;i<120;i++) {
      b.step(1/60,fast,clear);
      assert.deepEqual([b.x,b.z,b.spin,b.bodyX,b.bodyZ,b.speed],stopped);
    }
    run(b,35,{...idle,gas:-1},clear);
    assert.ok(b.z<4.3 && b.speed<0);
    const [gx,,gz]=ARCADE_GATE;
    assert.ok(clear(gx,gz,-.42,false));
    assert.ok(!clear(gx+.87*Math.cos(.42),gz+.87*Math.sin(.42),-.42,false));
  } finally { world.free(); }
});

test("belok, gerak minim dan batas halaman tetap benar tanpa collider tepi", () => {
  const normal=ride(), reduced=ride();
  const right={...throttle,steer:1};
  for(let i=0;i<35;i++) {
    normal.step(1/60,right,open);
    reduced.step(1/60,right,open,true);
  }
  assert.ok(normal.heading<0 && normal.fork<0 && normal.lean>0);
  assert.equal(reduced.lean,0);
  assert.equal(normal.heading,reduced.heading);
  assert.equal(normal.x,reduced.x);
  const b=ride();
  run(b,75,{...throttle,fast:true},open,1/15);
  assert.ok(b.z<BOUNDS.maxZ && b.z>BOUNDS.maxZ-.2);
  assert.equal(b.speed,0);
});

test("hotspot ikut posisi parkir, tidak terduplikasi di lokasi semula atau saat melaju", () => {
  const {x,z}=bike;
  try {
    assert.equal(findNearestSpot(x,z),"bike");
    assert.ok(bike.mount(x+.8,z,0));
    assert.equal(findNearestSpot(x,z),null);
    run(bike,45); run(bike,93,throttle);
    bike.park();
    assert.equal(findNearestSpot(bike.x,bike.z),"bike");
    assert.notEqual(findNearestSpot(x,z),"bike");
  } finally { bike.reset(); }
});

test("gamepad standar: dead zone, gas, mundur, rem dan A hanya sekali, termasuk setelah menu", () => {
  const input=new BikePad();
  const buttons=Array.from({length:8},()=>({pressed:false,value:0}));
  const pad={axes:[.13,-.14],buttons} as unknown as Gamepad;
  input.read(pad,false);
  assert.ok(input.x===0 && input.y===0);
  buttons[0].value=buttons[7].value=1;
  buttons[5].pressed=true;
  input.read(pad,false);
  assert.ok(input.action && input.fast && input.gas===1);
  input.read(pad,false);
  assert.equal(input.action,false);
  input.read(pad,true);
  assert.equal(input.gas,0);
  buttons[7].value=0; buttons[6].value=1;
  buttons[1].pressed=true;
  input.read(pad,false);
  assert.equal(input.action,false);
  assert.ok(input.brake);
  assert.equal(input.gas,-1);
  input.read(undefined,false);
  assert.equal(input.gas,0);
});

test("motor memakai geometri terindeks, ban menyentuh lantai dan biaya detail sesuai profil", () => {
  for(const low of [true,false]) {
    const body=buildBikeBody(low), fork=buildBikeFork(low), wheel=buildBikeWheel(low);
    const triangles=(body.index!.count+fork.index!.count+wheel.index!.count*2)/3;
    assert.ok(triangles>4800 && triangles<(low?6800:10600));
    wheel.computeBoundingBox();
    assert.ok(Math.abs(wheel.boundingBox!.min.y+wheelRadius)<.002);
    for(const geometry of [body,fork,wheel]) {
      const n=geometry.getAttribute("position").count;
      for(const attr of ["position","color","normal"]) {
        assert.equal(geometry.getAttribute(attr).count,n);
        assert.ok(geometry.getAttribute(attr).array.every(Number.isFinite));
      }
      assert.ok(geometry.index!.array.every(i=>i<n));
      geometry.dispose();
    }
  }
});

test("GLB asli: kedua telapak mengikuti stang saat setir dan motor miring, kaki tetap di pijakan", async () => {
  const loader=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
    .register(()=>({name:"skipImages",loadTexture:async()=>new Texture()}));
  const bytes=Uint8Array.from(readFileSync("public"+characterAsset.url));
  const {scene,animations}=await loader.parseAsync(bytes.buffer,"");
  scene.updateMatrixWorld(true);
  const box=new Box3().setFromObject(scene);
  const frame=new Group(), model=new Group();
  frame.add(model); model.add(scene);
  model.scale.setScalar(characterAsset.height/(box.max.y-box.min.y));
  model.position.y=-box.min.y*model.scale.y;
  model.rotation.y=characterAsset.rotationY;
  frame.position.set(2.9,.42,-2.3);
  frame.rotation.set(0,-1.04,.24,"YXZ");
  const mixer=new AnimationMixer(scene);
  const sit=mixer.clipAction(animations.find(c=>c.name===characterAsset.animations.sit)!).play();
  setBikeSitting(sit,true);
  mixer.update(0);
  const update=bindRider(scene);
  const joint=(name:string)=>frame.worldToLocal(scene.getObjectByName("mixamorig"+name)!.getWorldPosition(new Vector3()));
  const original=joint("LeftHand");
  for(const turn of [-.277,0,.277,.14,-.17,0]) {
    mixer.update(1/60);
    update(1,turn);
    for(const sign of [-1,1]) {
      const side=sign>0?"Left":"Right";
      const grip=new Vector3(sign*handle.x,handle.y,handle.z-forkZ)
        .applyAxisAngle(new Vector3(0,1,0),turn).add(new Vector3(0,-bikeSeat.base,forkZ-bikeSeat.z));
      const palm=joint(side+"Hand").lerp(joint(side+"HandMiddle1"),.5);
      assert.ok(palm.distanceTo(grip)<.001);
      assert.ok(joint(side+"Foot").distanceTo(new Vector3(sign*.226,.078,.153))<.001);
    }
  }
  update(0,0);
  assert.ok(original.distanceTo(joint("LeftHand"))<.001);
  setBikeSitting(sit,false);
  assert.equal(sit.paused,false);
});
