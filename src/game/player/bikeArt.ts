import { BufferGeometry, Float32BufferAttribute } from "three";
import { ShopMesh, type P } from "../beach/shopMesh";
import { bikeSeat, forkZ, handle, wheelRadius } from "./bike";

const steel="#7c8299", nickel="#cbd4df", dark="#202233", ink="#131422";
const purple="#57389a", lilac="#9571cc", sky="#65ecff", ember="#ff943c";
const rubber="#171824", thread="#363240", bronze="#db8645", cream="#ffe9be";
const sides = [-1,1];
const pi = Math.PI;
export const rearAxle=-.666, frontAxle=.673;
type Station = [z:number, y:number, width:number, height:number, tint:string];

// Share the workshop's indexed shape tools. Unlike the fixed shore buildings,
// this model moves under the lights, so leave sun and reflection values to PBR.
class Frame extends ShopMesh {
  complete() {
    const g = new BufferGeometry();
    g.setAttribute("position",new Float32BufferAttribute(this.xyz,3));
    g.setAttribute("color",new Float32BufferAttribute(this.tint,3));
    g.setIndex(this.faces);
    g.computeVertexNormals();
    g.computeBoundingSphere();
    return g;
  }
  // Revolve a cross-section around the axle for the tyres, lips and brake discs.
  rim(profile: [number,number,string][], n:number) {
    const first = this.xyz.length/3;
    for (const [x,r,color] of profile) {
      const index = this.xyz.length/3;
      for (let i=0;i<n;i++) {
        const a=i*2*pi/n;
        this.point([x,Math.cos(a)*r,Math.sin(a)*r],color);
      }
      if (index!==first) this.bridge(index-n,index,n);
    }
    this.bridge(this.xyz.length/3-n,first,n);
  }
  // Squared-off elliptical sections retain hard tank flanks and a soft saddle.
  loft(stations: Station[], n:number) {
    let previous=-1;
    for (const [z,y,w,h,color] of stations) {
      const first=this.xyz.length/3;
      for (let j=0;j<n;j++) {
        const a=j*2*pi/n;
        const square = (v:number) => Math.sign(v)*Math.abs(v)**.71;
        this.point([w*square(Math.cos(a)),y+h*square(Math.sin(a)),z],color);
      }
      if (previous!==-1) this.bridge(previous,first,n);
      if (previous===-1 || z===stations[stations.length-1][0]) {
        const centre=this.point([0,y,z],color);
        for (let j=0;j<n;j++) {
          const u=first+j,v=first+(j+1)%n;
          this.faces.push(centre,previous===-1?v:u,previous===-1?u:v);
        }
      }
      previous=first;
    }
  }
}

export function buildBikeWheel(low:boolean) {
  const m=new Frame(), n=low?24:36;
  m.rim([
    [-.081,.231,rubber],[-.092,.272,thread],[-.081,.31,rubber],
    [-.047,.333,rubber],[0,wheelRadius,"#242330"],[.047,.333,rubber],
    [.081,.31,rubber],[.092,.272,thread],[.081,.231,rubber],
  ],n);
  m.rim([[-.069,.197,steel],[-.082,.216,sky],[-.066,.237,dark],
    [.066,.237,dark],[.082,.216,sky],[.069,.197,steel]],n);
  m.tube(ink,[[-.132,0,0],[.132,0,0]],.061,10);
  for (const s of sides) {
    const x = .071*s;
    m.rim([[x-.005,.094,steel],[x-.005,.149,steel],[x+.005,.149,nickel],[x+.005,.094,steel]],low?16:24);
    m.tube(nickel,[[s*.126,0,0],[s*.151,0,0]],.035,6);
    m.tube(bronze,[[s*.068,0,0],[s*.084,0,0]],.071,10);
    for (let i=0;i<6;i++) {
      const a = 2*pi*i/6;
      const p = (r:number,t:number):P=>[s*.043,r*Math.cos(a+t),r*Math.sin(a+t)];
      m.tube(dark,[p(.042,0),p(.154,.337),p(.209,.385)],[.018,.015,.011],4);
      if (!low) m.tube(steel,[p(.111,.263),p(.214,-.048)],.007,4);
    }
    if (!low) for (let j=0;j<14;j++) {
      const a=2*pi*j/14;
      m.box(ink,[s*.077,Math.cos(a)*.127,Math.sin(a)*.127],[.003,.011,.022],[a+.35,0,0]);
    }
    for (let i=0;i<n;i++) {
      const a=2*pi*i/n;
      const tread=(x:number,r:number,t:number):P=>[s*x,r*Math.cos(a+t),r*Math.sin(a+t)];
      const row = [tread(.014,.339,0),tread(.059,.331,.061),tread(.074,.322,.09),
        tread(.074,.322,.119),tread(.059,.331,.09),tread(.014,.339,.028)];
      m.patch(i%6 ? "#101320" : "#474552",...(s>0 ? row.reverse() : row));
    }
  }
  return m.complete();
}

function guard(m:Frame,z:number,from:number,to:number,low:boolean) {
  const n=low?8:15;
  for (let i=0;i<n;i++) {
    const p=(j:number,x:number,r:number):P=>{
      const a=from+(to-from)*j/n;
      return [x,wheelRadius+r*Math.cos(a),z+r*Math.sin(a)];
    };
    for (const s of sides) {
      const strip = (color:string,x:number,r:number,u:number,t:number) => {
        const v=[p(i,x*s,r),p(i+1,x*s,r),p(i+1,u*s,t),p(i,u*s,t)];
        m.patch(color,...(s>0 ? v : v.reverse()));
      };
      strip(purple,0,.384,.088,.372);
      strip(lilac,.088,.372,.106,.349);
      strip(deepPaint,.106,.349,.106,.331);
    }
  }
}
const deepPaint="#302357";

export function buildBikeBody(low:boolean) {
  const m = new Frame(), n = low?8:12;
  // Tubular cradle, heel plates and tapered aluminium swing arms.
  for (const s of sides) {
    const x=.112*s;
    m.tube(deepPaint,[[x,.651,-.466],[x,.272,-.072],[x,.268,.245],[x,.772,.394]],.036,n);
    m.tube(lilac,[[x,.672,-.574],[x,.62,-.16],[x,.849,.358]],.031,n);
    m.tube(steel,[[s*.118,.338,rearAxle],[s*.145,.422,-.038]],[.034,.063],6);
    m.tube(ink,[[s*.136,.367,-.63],[x,.66,-.435]],.032,6);
    for(let i=0;i<(low?4:7);i++) {
      const t=.23+i*(low?.167:.091);
      const p=(d:number):P=>[s*(.136-.024*(t+d)),.367+.293*(t+d),-.63+.195*(t+d)];
      m.tube(ember,[p(0),p(.043)],.046,6);
    }
    m.tube(nickel,[[x,.594,.142],[s*.159,.442,.291],[s*.17,.212,.208],[s*.191,.204,-.176],[s*.218,.294,-.41]],.031,n);
    m.tube(dark,[[s*.207,.268,-.314],[s*.238,.436,-.839]],[.064,.085],n);
    m.tube(nickel,[[s*.236,.423,-.812],[s*.238,.444,-.856]],.087,n);
    m.tube(ink,[[s*.238,.441,-.855],[s*.239,.451,-.865]],.066,n);
    m.tube(steel,[[x,.417,.017],[s*.28,.417,.017]],.02,6);
    m.tube(rubber,[[s*.195,.417,.017],[s*.29,.417,.017]],.026,6);
    m.box(ink,[s*.122,.463,.094],[.036,.221,.255],[.214,0,0]);
    for (let j=0;j<(low?4:7);j++) {
      const h=j*(low?.041:.024);
      m.box(steel,[s*.146,.4+h,.074+h*.239],[.019,.011,.202],[0,0,0]);
    }
    m.tube(dark,[[s*.104,.408,-.094],[s*.178,.408,-.094]],.119,n);
    m.tube(steel,[[s*.174,.408,-.094],[s*.187,.408,-.094]],.089,n);
    m.tube(deepPaint,[[s*.186,.408,-.094],[s*.192,.408,-.094]],.068,n);
    m.box(sky,[s*.193,.41,-.092],[.005,.048,.048],[.785,0,0]);
    m.box(ink,[s*.174,.344,-.513],[.058,.111,.068],[-.48,0,0]);
  }
  m.box(dark,[0,.391,.056],[.237,.311,.351]);
  m.box(ink,[0,.572,-.19],[.266,.163,.31],[.075,0,0]);
  m.box(steel,[0,.599,.293],[.285,.242,.071],[.364,0,0]);
  for(let i=0;i<5;i++) m.box(ink,[0,.523+i*.034,.306+i*.013],[.251,.015,.035]);
  guard(m,rearAxle,-1.2,1.18,low);
  // A slim waist allows the actual rider's knees to straddle the tank.
  m.loft([[-.87,.776,.063,.026,dark],[-.752,.769,.156,.068,purple],
    [-.453,.689,.197,.087,lilac],[-.174,.629,.156,.076,deepPaint],
    [.055,.673,.117,.088,purple],[.268,.732,.196,.133,purple],
    [.377,.741,.175,.122,lilac],[.431,.762,.079,.071,deepPaint]],n);
  m.loft([[-.666,.807,.113,.04,ink],[-.441,.761,.192,.067,"#372e42"],
    [-.273,.686,.167,.067,thread],[bikeSeat.z,.686,.159,.052,rubber],
    [-.031,.695,.124,.04,rubber],[.038,.712,.081,.026,thread]],n);
  m.loft([[.025,.73,.077,.031,dark],[.151,.77,.157,.104,purple],
    [.254,.794,.181,.128,lilac],[.336,.807,.157,.104,purple],
    [.394,.796,.09,.075,deepPaint]],n);
  m.profile(steel,0,.256,[[.913,.066],[.928,.064],[.934,.049,.049,0,ink]],n);
  for (const s of sides) {
    m.tube(sky,[[s*.123,.773,-.79],[s*.195,.723,-.473],[s*.166,.659,-.229]],.009,5);
    m.tube(bronze,[[s*.176,.655,-.366],[s*.181,.609,-.235],[s*.11,.622,.023]],.012,5);
    m.box(ember,[s*.159,.754,-.786],[.046,.044,.073]);
    if (!low) for (let i=0;i<5;i++) {
      const p = -.624+i*.039;
      // Saddle stitching follows the tapered seat, rather than hovering
      // above it when the camera passes around the tail.
      const t = (p+.666)/.225;
      m.box("#a16b49",[s*(.069+.046*t),.839-.028*t,p],[.011,.013,.021],[.11,0,0]);
    }
  }
  m.box(ink,[0,.753,-.879],[.261,.088,.078],[.197,0,0]);
  m.box(deepPaint,[0,.665,-.931],[.157,.141,.032],[.33,0,0]);
  m.box(cream,[0,.642,-.962],[.133,.052,.012],[.33,0,0]);
  for (const s of sides) m.box(ink,[s*.021,.64,-.969],[.013,.036,.006],[.33,0,0]);
  return m.complete();
}

export function buildBikeFork(low:boolean) {
  const m=new Frame(), n=low?8:12;
  guard(m,frontAxle,-.935,.955,low);
  for (const s of sides) {
    const x=s*.128;
    m.tube(dark,[[x,.331,frontAxle],[x,.579,.589]],.046,n);
    m.tube(nickel,[[x,.568,.595],[x,.891,.457]],.029,n);
    m.tube(purple,[[x,.741,.518],[x,.956,.406]],.047,n);
    m.box(bronze,[x,.45,.575],[.057,.104,.07],[.31,0,0]);
    m.tube(steel,[[x,.907,.433],[s*.132,1.021,.327],[s*.181,handle.y,.113],[s*.314,handle.y,handle.z]],.021,n);
    m.tube(rubber,[[s*.181,handle.y,handle.z],[s*.311,handle.y,handle.z]],.034,n);
    m.tube(bronze,[[s*.308,handle.y,handle.z],[s*.325,handle.y,handle.z]],.032,n);
    m.box(deepPaint,[s*.168,handle.y,.133],[.054,.087,.077]);
    m.tube(nickel,[[s*.153,1.039,.175],[s*.225,1.041,.198],[s*.324,1.036,.179]],.009,5);
    m.tube(steel,[[s*.168,1.048,.171],[s*.27,1.19,.236],[s*.326,1.202,.215]],.009,5);
    m.oval(ink,[s*.327,1.207,.212],[.078,.05,.031],n,4);
    m.oval("#9dd3e3",[s*.327,1.207,.199],[.065,.04,.026],n,4);
    m.tube(dark,[[x,.854,.526],[s*.198,.865,.568]],.018,6);
    m.oval(ember,[s*.206,.863,.576],[.042,.028,.037],n,4);
    if (!low) m.tube(ink,[[x,.368,frontAxle],[s*.192,.676,.492],[s*.18,.835,.293],[s*.145,.961,.192],[s*.163,1.02,.176]],.009,5);
  }
  m.box(ink,[0,.865,.457],[.277,.115,.107]);
  m.tube(ink,[[0,.853,.459],[0,.845,.624]],.151,n*2);
  m.tube(nickel,[[0,.845,.613],[0,.845,.638]],.142,n*2);
  m.tube(deepPaint,[[0,.845,.637],[0,.845,.648]],.126,n*2);
  m.box(dark,[0,1.004,.347],[.248,.111,.064],[.29,0,0]);
  m.box(sky,[0,1.013,.313],[.19,.068,.008],[.29,0,0]);
  m.box(ink,[0,1.021,.304],[.105,.029,.007],[.29,0,0]);
  return m.complete().translate(0,0,-forkZ);
}
