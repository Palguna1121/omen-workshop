import { Float32BufferAttribute, Uint8BufferAttribute } from "three";
import { ShopMesh, type P } from "../beach/shopMesh";
import { GARAGE, HOUSE } from "./layout";

const dark="#342738", ink="#211a27", copper="#b2693e", bronze="#805035", brass="#dfa454";
const clay="#9c6345", steel="#586271", bright="#bdc3bf", teal="#397c7c";
const sides=[-1,1], turn=2*Math.PI;

// Reuse the existing indexed tube/solid builder, not the kiosk's baked light.
// Each architectural zone becomes one cullable static draw with hard box edges.
class Trim extends ShopMesh {
  constructor(readonly low:boolean) { super(); }

  pin(x:number,y:number,z:number,r=.021,c=brass) {
    this.tube(c,[[x,y,z],[x,y,z+r*.57]],r,6);
  }

  trim(x:number,y:number,z:number,w:number,h:number,c=brass) {
    for (const s of sides) {
      this.box(c,[x+s*w*.5,y,z],[.016,h,.015]);
      this.box(c,[x,y+s*h*.5,z],[w+.016,.016,.015]);
    }
  }

  finish() {
    const g=this.indexedGeometry(), uv=new Float32Array(this.xyz.length/3*2);
    const color=new Uint8BufferAttribute(this.xyz.length,3,true);
    for(let i=0;i<color.count;i++) {
      const j=i*3;
      color.setXYZ(i,this.tint[j],this.tint[j+1],this.tint[j+2]);
      uv[2*i]=this.xyz[j]+.58*this.xyz[j+2];
      uv[2*i+1]=this.xyz[j+1]+.44*this.xyz[j+2];
    }
    g.setAttribute("uv",new Float32BufferAttribute(uv,2));
    g.setAttribute("color",color);
    g.computeBoundingBox(); g.computeBoundingSphere();
    return g;
  }
}

function porch(b:Trim) {
  const z=HOUSE.porch.maxZ-.15;
  const x=HOUSE.stairs.x;
  for (const u of [-16.6,-12.75,-10.45,-7.2]) {
    // Stone shoes, copper collars, carved knee brackets and pegged joints.
    for (const [y,w,h,c] of [[1.3,.346,.2,dark],[1.44,.298,.091,clay],[1.488,.304,.021,brass],
      [4.18,.29,.103,clay],[4.245,.32,.04,brass],[4.373,.383,.214,bronze]] as const)
      b.box(c,[u,y,z],[w,h,w]);
    for (const s of sides) {
      if ((u===-16.6&&s<0)||(u===-7.2&&s>0)) continue;
      b.box(wood,[u+s*.33,4.091,z],[.125,.961,.135],[0,0,-s*.77]);
      b.tube(copper,[[u+s*.115,3.69,z+.072],[u+s*.181,3.989,z+.072],
        [u+s*.34,4.251,z+.072],[u+s*.73,4.488,z+.072]],.037,6);
    }
    for (const y of [1.329,3.877,4.126]) b.pin(u,y,z+(y<2?.173:.12),.031);
  }
  // Lattice cap and bronze handles are mounted outside the engraved door panel.
  b.trim(x,2.65,3.084,.946,.948);
  b.trim(x,2.392,3.083,1.286,2.21,copper);
  b.box(bronze,[x+.5,2.31,3.092],[.104,.343,.036]);
  b.pin(x+.5,2.32,3.128,.052);
  for (const y of [1.54,2.38,3.21]) {
    b.box(dark,[x-.53,y,3.082],[.308,.067,.026]);
    b.pin(x-.44,y,3.102);
  }
  for(const [u,y,w,h] of [[-15.4,2.75,1.4,1.3],[-8.1,2.75,1.4,1.3],
    [-15.5,5.95,1.3,1.2],[-11.9,5.95,1.3,1.2],[-8.3,5.95,1.3,1.2]]) {
    for(const s of sides) {
      b.box(bronze,[u+s*w*.265,y,3.048],[.019,h,.025]);
      b.box(clay,[u,y+s*h*.319,3.052],[w,.023,.019]);
    }
    b.box(copper,[u,y-h*.5-.112,3.174],[w+.351,.021,.038]);
  }
  // Fluted frieze under the balcony and a fine border on the stair nosings.
  b.box(wood,[-11.9,4.59,5.73],[10.02,.18,.086]);
  for(const s of sides) b.box(brass,[-11.9,4.59+s*.059,5.78],[10.02,.014,.014]);
  for (let i=0;i<23;i++) {
    const u=-16.515+i*.419;
    b.box(i%2?teal:copper,[u,4.59,5.787],[.074,.074,.018],[0,0,.785]);
  }
  if(!b.low) {
    for(let i=0;i<HOUSE.stairs.steps;i++) {
      const y=.08+(HOUSE.floor-.08)*(i+1)/HOUSE.stairs.steps;
      const v=HOUSE.porch.maxZ+HOUSE.stairs.depth*(1-i/HOUSE.stairs.steps);
      b.box("#aba09b",[x,y+.002,v-.027],[1.989,.006,.056]);
    }
    // Long shadows and tiny breaks along the eaves read even from the gate.
    for(let i=0;i<35;i++) {
      const u=-18.05+i*.36;
      b.box(i%2?bronze:clay,[u,6.912,3.828],[.123,.193,.236],[.555,0,0]);
    }
  }
}

const wood="#643822";
function garage(b:Trim) {
  const door=GARAGE.doorHalf, front=GARAGE.maxZ;
  // Bronze gutter with a rolled lip. Its silhouette sits clear of the neon.
  b.tube(bronze,[[-6.38,4.344,6.598],[6.38,4.344,6.598]],.081,9);
  b.tube(copper,[[-6.405,4.411,6.651],[6.405,4.411,6.651]],.027,7);
  for(let i=0;i<13;i++) {
    const u=(i-6)*1.031;
    b.tube(dark,[[u-.03,4.344,6.598],[u+.03,4.344,6.598]],.089,8);
  }
  for (const s of sides) {
    const x=5.925*s;
    b.tube("#905f41",[[x,.161,5.31],[x,.317,5.218],[x,3.9,5.218],[x,4.063,5.41],
      [x,4.147,6.404],[x,4.31,6.595]],.054,8);
    for (const y of [.51,1.7,2.94,3.775]) {
      b.box(dark,[x,y,5.187],[.165,.05,.093]);
      b.tube(brass,[[x,y-.019,5.218],[x,y+.019,5.218]],.063,8);
    }
    const u=s*(door+.103);
    b.box(steel,[u,1.73,front+.259],[.101,3.22,.053]);
    b.box(ink,[u+s*.022,1.73,front+.29],[.021,3.22,.012]);
    b.box(dark,[u,.274,front+.255],[.214,.39,.103]);
    for(let i=0;i<7;i++) b.pin(u-s*.014,.295+.467*i,front+(i?.288:.309),.022);
    const v=s*3.995;
    b.box(bronze,[v,3.633,5.247],[.105,.225,.082]);
    for (const y of [3.571,3.692]) b.pin(v,y,5.291,.019);
    for(const z of [-3.6,2.6]) {
      b.box(bronze,[s*4.2,4.615,z],[.282,.257,.282]);
      b.box(copper,[s*4.2,6.799,z],[.265,.097,.265]);
      b.box(wood,[s*3.827,6.645,z],[.118,.97,.139],[0,0,s*.855]);
    }
  }
  // The front rail already has spindles; support both returns and the rear.
  for (let i=0;i<=8;i++) b.box(wood,[(i-4)*1.526,5.224,-5.15],[.074,.37,.074]);
  for (const s of sides) for (let i=0;i<7;i++)
    b.box(wood,[s*6.15,5.224,-3.68+i*1.47],[.074,.37,.074]);
  for (let i=0;i<6;i++) {
    b.box(i%2 ? steel : ink,[0,3.544+i*.071,4.889],[8.61,.041,.036]);
  }
  b.box(steel,[0,.082,5.096],[8.79,.015,.142]);
  for(const s of sides) b.box(bronze,[0,.093,5.096+s*.06],[8.79,.005,.017]);
  // A brass medallion with Omen's three eye slits above the entrance.
  b.box(ink,[0,3.916,5.168],[.391,.391,.044],[0,0,Math.PI/4]);
  b.pin(0,3.916,5.185,.206,copper);
  b.pin(0,3.916,5.287,.17,dark);
  for(const i of [-1,0,1]) b.box(i===0 ? "#82fce7" : "#67c7d6",
    [i*.079,3.924,5.399],[.031,i===0?.208:.142,.039],[0,0,-i*.18]);
  if (b.low) return;
  for(let i=0;i<36;i++) {
    const u=-6.142+i*.351;
    b.tube(i%2 ? "#534355" : "#463949",[[u,4.575,6.377],[u,4.435,6.629]],.088,7);
  }
  for (let i=0;i<25;i++) b.box("#92745a",[-4.122+i*.343,.093,5.096],[.112,.004,.062],[0,.34,0]);
}

function terraceGarden(b:Trim) {
  // Potted herb collars, carved planter lips and small wind-bent grasses.
  for(const [x,y,z] of [[-5.1,.08,6.1],[5.1,.08,6.1],[-13.3,1.2,4.9],[-9.9,1.2,4.9]]) {
    b.profile("#b06f44",x,z,[[y+.041,.282],[y+.088,.284]],14);
    b.profile("#cba066",x,z,[[y+.425,.339],[y+.47,.345]],14);
    if(!b.low) b.profile(teal,x,z,[[y+.372,.328],[y+.402,.337]],14);
  }
  if(b.low) return;
  for (const [x,z,d] of [[-19.2,8.9,2.4],[11,12,6]]) {
    for(const side of sides) {
      b.box(wood,[x+side*1.687,.193,z],[.063,.22,d]);
      b.box(clay,[x,.193,z+side*d*.5],[3.435,.22,.064]);
    }
    for(let i=0;i<36;i++) {
      const a=i*2.399, u=x+1.31*Math.cos(a), v=z+.429*d*Math.sin(a);
      for (let j=0;j<4;j++) {
        const t=j*turn*.25+a;
        const dx=.131*Math.cos(t), dz=.131*Math.sin(t);
        const h=.132+.114*Math.sin(4.5*i+t)**2;
        b.patch(j%2?"#619849":"#426937",[u-.3*dz,.23,v+.3*dx],[u+.3*dz,.23,v-.3*dx],
          [u+dx,.23+h,v+dz]);
      }
    }
  }
}

function desk(b:Trim) {
  const x=-3.3,z=-4.3;
  // A physical key bed above the existing backlight, including a space bar.
  const keycap=(u:number,v:number,width:number,c:string)=>{
    b.box(c,[x+u,1.066,z+v],[width,.024,.033]);
  };
  for(let j=0;j<5;j++) {
    const row=b.low?8:14;
    for(let i=0;i<row;i++) {
      if (j===0 && i>1 && i<row-2) continue;
      keycap((i-(row-1)*.5)*(.68/row),.139+j*.041,.625/row,
        (j===4&&i===0)||i===row-1 ? "#5c4281":(i+j)%3 ? "#343344":"#50455f");
    }
  }
  keycap(0,.139,b.low?.32:.475,dark);
  b.tube("#30243e",[[x+.55,1.039,z+.17],[x+.58,1.024,z+.04],[x+.66,1.018,z-.19],[x+.766,1.004,z-.47]],.008,4);
  b.box("#87889a",[x+.55,1.047,z+.21],[.013,.017,.029]);
  for(const [u,w,h,y,a] of [[0,1.05,.62,1.47,0],[-1.12,.78,.48,1.42,.38],[1.12,.78,.48,1.42,-.38]]) {
    const v=z+(u===0?-.18:-.08);
    b.box(steel,[x+u,y-h*.5-.021,v+.027],[w+.04,.022,.015],[0,a,0]);
    b.tube(ink,[[x+u,y-h*.5,v-.046],[x+u+.048,1.046,v-.111],[x+u+.19,1.019,v-.204],
      [x+u+.286,1.01,z-.487]],.013,4);
  }
  for(const s of sides) {
    const u=x+s*1.4;
    for (const y of [.22,.5,.78]) {
      b.box("#6b2f38",[u,y+.036,z+.445],[.213,.068,.007]);
      b.box("#d6b57b",[u,y-.064,z+.447],[.139,.038,.011]);
      b.box("#734b44",[u,y-.064,z+.455],[.091,.009,.005]);
    }
  }
  // Tower air intake, controls and feet; keep the side fan unobstructed.
  const tx=x+2.15;
  b.trim(tx,.359,-3.935,.248,.496,steel);
  for(let j=0;j<10;j++) b.box("#545363",[tx,.204+j*.037,-3.928],[.203,.012,.024]);
  b.pin(tx+.061,.569,-3.928,.015,"#8feced");
  b.pin(tx-.064,.569,-3.928,.015,copper);
  // Coffee and mug handles under the existing steam emitters.
  for(const [u,y,v] of [[-4.2,1.126,-4.05],[-3.6,.546,.85]]) {
    b.profile("#623221",u,v,[[y-.002,.043],[y+.002,.042]],9);
    b.tube("#f4d2ab",[[u+.036,y-.015,v],[u+.079,y-.023,v],[u+.083,y-.063,v],[u+.041,y-.081,v]],.009,5);
  }
}

function bench(b:Trim) {
  const x=3.3;
  // Hand-tool grips and peg hooks on the existing board, coating chips,
  // retained filament reels and labelled containers for the printer.
  for (let i=0;i<10;i++) {
    const u=x-1.25+i*.3, y=2.05+(i%2)*.12, a=(i%3-1)*.08;
    b.box([teal,"#d07633","#862d36",dark][i%4],[u+.093*Math.sin(a),y-.105,-4.669],
      [.076,.223,.062],[0,0,a]);
    b.pin(u,y-.178,-4.632,.012,bright);
    b.box(brass,[u,y+.12,-4.65],[.093,.017,.019]);
    if (!b.low) b.tube(steel,[[u-.043,y+.122,-4.707],[u-.043,y+.12,-4.635],[u+.04,y+.119,-4.632],[u+.043,y+.143,-4.691]],.009,4);
  }
  for (const v of [1.849,4.75]) b.box(wood,[v,2.05,-4.686],[.039,1.49,.061]);
  b.box(copper,[x,1.331,-4.679],[3.21,.052,.077]);
  // Cabinet lock bars and tool case buckles.
  b.box(dark,[2.25,1.141,-4.096],[.629,.019,.02]);
  for(const s of sides) {
    b.box(brass,[2.25+s*.207,1.136,-4.084],[.043,.088,.017]);
    b.box(steel,[5.45+s*.332,.626,-3.891],[.023,.94,.025]);
  }
  for(const y of [.254,.477,.701,.929]) {
    b.box("#77272f",[5.45,y-.082,-3.892],[.653,.021,.018]);
    b.pin(5.748,y,-3.892,.021);
  }
  if(b.low) return;
  // Fine wire spools above the bench and a soldering mat on the bottom shelf.
  for(let i=0;i<4;i++) {
    const u=2.811+.286*i;
    b.profile(dark,u,-4.587,[[2.879,.12],[2.921,.12],[2.924,.097,.097,0,[teal,brass,"#ad4758","#9254c3"][i]],
      [3.102,.097,.097,0,[teal,brass,"#ad4758","#9254c3"][i]],[3.105,.12],[3.138,.12],[3.143,.045]],10);
  }
  for (let i=0;i<3;i++) {
    const u=2.493+i*.769;
    b.box(i===1 ? "#60746f" : "#605b66",[u,.456,-4.267],[.7,.342,.584]);
    b.box(dark,[u,.615,-4.267],[.728,.063,.61]);
    b.box("#d8c69f",[u,.469,-3.97],[.28,.088,.019]);
    b.box("#634e53",[u,.467,-3.957],[.177,.013,.006]);
  }
}

function lounge(b:Trim) {
  // Piping on the sofa front, stitched edges, two brass book clasps.
  for (const v of [.24,1.2,2.16]) {
    const p:P[]=[[-4.856,.635,v-.44],[-4.797,.634,v-.422],[-4.764,.627,v-.363],
      [-4.764,.627,v+.36],[-4.797,.634,v+.422],[-4.856,.635,v+.44]];
    b.tube("#cb9e78",p,.012,5);
    if (!b.low) for (let i=0;i<10;i++) b.box("#9b775b",[-4.761,.591,v-.319+i*.071],[.011,.005,.037]);
  }
  for (const u of [-3.952,-3.764]) b.box("#e6b856",[u,.5,1.501],[.017,.051,.213]);
  // Lipped tabletop and brushed bronze foot rail.
  b.box(wood,[-3.326,.399,1.2],[.02,.057,1.429]);
  b.box(brass,[-3.313,.42,1.2],[.012,.012,1.408]);
  // Brass pulls on the blueprint credenza.
  for(const s of sides) b.pin(.099*s,.481,-4.19,.038);
  for (const [y,z] of [[.88,2.1],[1.49,3.05],[2.124,2.4]]) {
    b.box(dark,[5.181,y-.093,z],[.065,.078,.286]);
    b.box(brass,[5.143,y-.092,z],[.013,.045,.223]);
  }
  if (b.low) return;
  for (const y of [.34,.97,1.63,2.21]) {
    for(const s of sides) b.box(copper,[5.151,y,2.6+s*.912],[.039,.088,.068]);
  }
}

export type DetailZone = "porch" | "garage" | "interior";
export function workshopDressing(zone:DetailZone,low:boolean) {
  const b=new Trim(low);
  if(zone==="porch") {porch(b);terraceGarden(b);}
  if(zone==="garage") garage(b);
  if(zone==="interior") {desk(b);bench(b);lounge(b);}
  return b.finish();
}
