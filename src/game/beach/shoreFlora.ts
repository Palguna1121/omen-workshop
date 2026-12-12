import { sandEdge, sandSlope } from "./coastline";
import { shore } from "./navigation";
import type { P } from "./shopMesh";
import { rng, ShoreMesh, sides, turn } from "./shoreMesh";

// Keep the landing and camera swing clear at the east side of Karang Timur.
const palms = [
  [-8.94,-1.64,5.65,.73], [-9.82,3.09,5.2,-.71],
  [10.95,-.82,5.63,-1.51], [12.02,-1.93,4.15,.87],
  [-8.63,10.79,4.93,1.11], [-4.78,11.26,4.06,-.74],
  [8.63,10.79,4.93,-1.11], [4.78,11.26,4.06,.74],
];

function palm(b: ShoreMesh, x: number, z: number, h: number, lean: number) {
  const random = rng(Math.floor(x*4371));
  const at = (t: number): P => [x + lean*t*(1.7-.7*t), t*h, z + .34*t*t];
  const base = h*.042;
  const radius = (t:number) => base*(.89-.43*t+.45*Math.exp(-20*t));
  const trunk = Array.from({length:13}, (_,i) => at(i/12));
  b.tube("#955e4b",trunk,trunk.map((_,i) => radius(i/12)),9);
  const segments = b.low ? 10 : 16;
  for (let i=1; i<segments; i++) {
    const t = (i+.15*random())/segments;
    b.rodBetween(i%3 ? "#643f3c" : "#bb8058",at(t-.008),at(t),radius(t)*1.09,radius(t)*1.03,8);
  }
  const [cx,,cz] = at(1);
  const leafTones = ["#536e47","#398065","#357263","#648655","#30716a"];
  const rows = b.low ? 5 : 8;
  for (let i=0; i<(b.low ? 9 : 12); i++) {
    const a = i*2.4 + x*.51, s = Math.sin(a), c = Math.cos(a);
    const length = h*(.34+.12*random());
    const drop = i<3 ? 1.92 : .74+.79*random();
    const lift = i<3 ? .89 : .91+.36*random();
    // Low, older leaves droop and dry out; younger central leaves arch upward.
    const frond = (t:number, side=0): P => {
      const width = side*length*(.015+.143*Math.sin(t*Math.PI)**.81);
      return [cx+c*length*t+s*width, h+length*t*(lift-drop*t)-Math.abs(width)*.53,
        cz+s*length*t-c*width];
    };
    const main = i===0 ? "#8f7242" : leafTones[i%5];
    for (let j=0; j<rows; j++) {
      const t = j/rows, u = (j+1)/rows;
      const p = frond(t), q = frond(u);
      for (const side of sides) {
        const color = side===1 || !i ? main : leafTones[(i+1)%5];
        const tip = frond(Math.min(1,u+.089),side);
        const heel = frond(Math.min(1,t+.111),side*.87);
        b.patch(color,p,q,tip,heel);
        if (!b.low && j>0 && j<rows-1) {
          const split = frond(u+.073,side*1.16);
          split[1] -= .083;
          b.patch(main, heel, tip, split);
        }
      }
    }
    if (!b.low) {
      const spine = Array.from({length:5},(_,k) => frond(k*.21));
      b.tube(i===0 ? "#b69050" : "#7b914a",spine,[.041,.033,.024,.018,.008],3);
    }
  }
  for (let i=0; i<4; i++) {
    const a = i*2.19;
    b.oval(i%2 ? "#875338" : "#886737",[cx+.17*Math.sin(a),h-.22+.095*Math.cos(i),cz+.18*Math.cos(a)],
      [.128,.171,.137],6,3);
  }
}

const grassColors = ["#688947","#5b9562","#447e59","#598e60","#93a753","#3d7962"];
function grass(b: ShoreMesh, x:number, z:number, height:number) {
  const random = rng((x*17273+z*197) | 0);
  for (let j=0; j<(b.low?5:9); j++) {
    const a = j*2.39+x, dx = Math.sin(a), dz = Math.cos(a);
    const lean = (.23+.64*random())*height;
    const h = height*(.47+.64*random());
    const w = Math.min(.085,.097*h);
    const u = x+dx*.11, v = z+dz*.11;
    b.blade([u,-.032,v], [u+.34*lean*dx,h*.66,v+.34*lean*dz], [u+lean*dx,h,v+lean*dz],
      w*dz, -w*dx, "#1b4443", grassColors[j%6]);
  }
  if (!b.low && random()<.24) {
    const h = .92*height;
    b.rodBetween("#6e883b",[x,0,z],[x+.094,h,z],.012,.008,3);
    b.rodBetween("#dfb75b",[x+.094,h,z],[x+.133,h+.16,z],.035,.007,4);
  }
}

function starfish(b: ShoreMesh, x:number, y:number, z:number, r:number, a:number) {
  const shell = a%3 ? "#ef8553" : "#e56556";
  const raised = a%3 ? "#ffc07e" : "#ff9873";
  const at = (i:number,t:number,h:number): P => [
    x+Math.sin(i*turn/5+a)*r*t, y+h*r, z+Math.cos(i*turn/5+a)*r*t,
  ];
  const center: P = [x,y+.23*r,z];
  for (let i=0; i<5; i++) {
    const l = at(i-.5,.34,.018), q = at(i+.5,.34,.018);
    const ridge = at(i,.51,.17), end = at(i+.094,.96+.12*Math.sin(a+i),.017);
    b.patch(shell,l,center,ridge,end);
    b.patch(raised,q,end,ridge,center);
    if (!b.low) {
      for (const t of [.32,.56,.76]) {
        const h = t<.5 ? .207 : .176-(t-.51)*.316;
        b.patch("#ffe6aa",at(i-.064,t,h),at(i,t-.097,h+.046),at(i+.064,t,h),at(i,t+.05,h));
      }
    }
  }
}

function scallop(b: ShoreMesh,x:number,y:number,z:number,r:number,a:number) {
  const lip = (i:number): P => {
    const v = i/7;
    return [x+r*Math.sin(a+v*1.94),y+r*(.07+.26*Math.sin(v*Math.PI)),z+r*Math.cos(a+v*1.94)];
  };
  for (let i=0; i<7; i++) b.patch(i%2 ? "#e6ae90" : "#f9dbb4",[x,y+.005,z],lip(i),lip(i+1));
}

export function coast(low:boolean) {
  const b = new ShoreMesh(low);
  const random = rng(571);
  for (const [x,z,h,lean] of palms) palm(b,x,z,h,lean);
  for (const side of sides) {
    for (let i=0; i<14; i++) {
      const x = side*(i+.36), z = 10.77+Math.cos(i*1.8);
      b.stone(x,.025,z,1.46,.52+.58*Math.sin(i)**2,.88,"#45415b","#736874");
      grass(b,x,z-.91,.79);
    }
    for (let i=0; i<28; i++) {
      const x = side*((side>0 ? 11.71 : 9.63)+random()*2.12);
      const z = -2.5+random()*11.93;
      b.stone(x,0,z,.48+random()*.73,.25+random()*.86,.62+random(),"#44435d",i%2 ? "#6d6574" : "#6c7771");
      grass(b,x-side*.97,z,.53+random()*.68);
      if (i%2===0) grass(b,x-side*1.26,z+.4,.41);
    }
    for (let i=0; i<18; i++) {
      const t = i/17, x = side*((side>0 ? 12.9 : 10.95)+26*t);
      b.stone(x,-.34,-4.4-t*7+random(),2.43,.35+1.36*(1+Math.sin(i*2.3)),2.03,
        "#37455e", i%2 ? "#685e70" : "#526172");
    }
  }
  // Distinct tide-line clusters, not a uniform field of diamonds.
  for (let i=0; i<132; i++) {
    const x = random()*16-8, z = random()*10.1 + shore+.31;
    const r = random()*.097+.041;
    if (z< -1.94 && Math.abs(x)<1.5 || x<-2.16 && x>-6.64 && z<1.25 ||
      x>2.1 && x<5.17 && z<2.49 && z>-.52) continue;
    const y = Math.min(0,sandEdge(x,z)*sandSlope);
    if (i%7===0) starfish(b,x,y+.005,z,.14+r*.57,i);
    else if (i%3===0) scallop(b,x,y,z,r*1.17,i);
    else if (!low || i%2) b.stone(x,y,z,r,.31*r,.66*r,"#715c60",i%4 ? "#917165" : "#c9b498",5);
  }
  // A pair near the first steps onto the jetty reads even at overview scale.
  starfish(b,1.72,.004,-1.77,.225,1);
  starfish(b,-1.82,.004,-1.52,.183,9);
  return b.finish();
}
