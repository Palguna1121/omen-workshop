import { shore } from "./navigation";
import { spots } from "./spots";
import type { P } from "./shopMesh";
import { rng, ShoreMesh, sides, turn } from "./shoreMesh";

const iron = "#3f3841", rope = "#d7ac71", timber = "#73503f";

function lantern(b: ShoreMesh, x:number, z:number, moon=false) {
  const y = moon ? .427 : .708, r = moon ? .088 : .123;
  const glow = moon ? "#99ffe4" : "#fff1a8", edge = moon ? "#5399a7" : "#ff9b48";
  b.profile(iron,x,z,[
    [y-r*1.54,r*.82], [y-r*1.11,r*1.11],
    [y-r*.97,r*.91,r*.91,0,edge], [y-r*.54,r,r,0,glow],
    [y+r*.72,r*.99,r*.99,0,glow], [y+r,r*.94,r*.94,0,edge],
    [y+r*1.02,r*1.26], [y+r*1.47,r*.46], [y+r*1.71,r*.32],
  ],8);
  if (!b.low) for (let j=0; j<4; j++) {
    const a = j*Math.PI/2+.78, u=x+r*Math.sin(a), v=z+r*Math.cos(a);
    b.rodBetween(iron,[u,y-r,v],[u,y+r,v],.012);
  }
}

function hawser(b: ShoreMesh, x:number, z:number, span:number, y:number, slack:number, r:number) {
  const path = Array.from({length:8},(_,i): P => {
    const t = i/7;
    return [x,y-slack*4*t*(1-t),z-span*t];
  });
  b.tube(rope,path,r,5);
}

// Wood end grain, nail sockets, weather splits and scuffed high spots.
function board(b: ShoreMesh, x:number, z:number, w:number, d:number, paint:string, i:number) {
  const random = rng(933*i+9931);
  const width = w+.041*Math.sin(2.31*i);
  b.box(paint,[x,-.034,z],[width,.134,d]);
  b.box("#c6986c",[x,.027,z+.5*d],[width-.012,.013,.006]);
  for (const s of sides) {
    const u = x+s*w*.36;
    b.profile("#4a3734",u,z,[[.033,.023],[.04,.022],[.042,.013,.013,0,"#bd9c75"]],6);
    const edge = x+s*(width/2-.003), seam = z+(random()-.5)*d*.68;
    b.patch("#503430",[edge,.034,seam-.011],[edge,.034,seam+.011],
      [edge-s*(.087+.26*random()),.035,seam-.014]);
    if (!b.low) {
      const a = x+s*(.1+random()*.54), v=z+(random()-.5)*d*.82;
      b.patch("#bd9672",[a,.034,v],[a+.28,.034,v+.007],[a+.39,.034,v+.018],[a+.03,.034,v+.009]);
    }
  }
}

function piling(b: ShoreMesh, x:number, z:number, i:number) {
  b.profile(timber,x,z,[
    [-.93,.123],[-.16,.126,.126,0,"#3b4640"],[.105,.122],[.48,.12],[.50,.133,.133,0,"#412e32"],
    [.523,.131,.131,0,"#382b36"],[.531,.117,.117,0,"#ce9662"],
  ],9);
  // Broad lashings, plus a hanging hitch on the outboard side.
  for (let j=0; j<3; j++) {
    const y = .26+j*.041;
    b.rodBetween(j===1?"#96673e":rope,[x,y,z],[x,y+.037,z],.133,.135,8);
  }
  if (!b.low) {
    const u = x+Math.sign(x)*.127;
    b.tube("#ad7d46",[[u,.35,z-.05],[u+.031,.22,z-.024],[u,.17,z+.03],[u,.33,z+.073]],.016,5);
  }
  if (i%2===0) lantern(b,x,z);
}

export function pier(low:boolean) {
  const b = new ShoreMesh(low);
  const planks = ["#a37d68","#8e6954","#af8a6d","#9f755e","#967769"];
  for (let i=0; i<21; i++) {
    const z = -2.56-i*.36;
    board(b,0,z,2.87,.345,planks[i%5],i);
    if (i%4===1) {
      const x = .59*Math.sin(i*8.71);
      b.profile("#714d38",x,z,[[.033,.104,.039],[.036,.082,.028],[.037,.042,.017,0,"#9a7456"]],8);
    }
  }
  for (const s of sides) {
    const x = s*1.35;
    b.box("#654539",[x,-.134,-6.16],[.22,.226,7.71]);
    b.box("#734f3e",[s*.894,-.17,-6.16],[.16,.19,7.69]);
    // Preserve the open casting edge on the right and the original PierLights locations.
    const n = s>0 ? 4 : 5;
    for (let i=0; i<n; i++) {
      const z = -2.77-i*1.73;
      piling(b,x,z,i);
      if (i+1<n) {
        hawser(b,x,z,1.73,.33,.166,.024);
        b.rodBetween("#74523e",[x,-.084,z],[x,-.61,z-1.73],.075,.075,4);
        b.rodBetween("#604234",[x,-.61,z],[x,-.084,z-1.73],.072,.072,4);
      }
    }
    const end = s===1 ? -9.47 : -8.87;
    b.box(iron,[s*1.24,.059,end],[.123,.062,.25]);
    b.rodBetween("#51413e",[s*1.24,.077,end],[s*1.24,.163,end],.045);
    b.rodBetween(iron,[s*1.24,.145,end-.189],[s*1.24,.145,end+.189],.033);
  }
  return b.finish();
}

function shrine(b: ShoreMesh) {
  const {x,z} = spots.cove, span = shore+.44-spots.cove.end;
  for (let i=0; i<15; i++) {
    const v = shore+.25-(i+.5)*span/15;
    board(b,x,v,1.87,span/15-.011,["#786385","#8b6c86","#73587a"][i%3],i);
    for (const s of sides) {
      const u = x+s*.772;
      b.box("#c6a76b",[u,.034,v],[.04,.013,span/15-.012]);
    }
  }
  for (const side of sides) {
    const u = x+side*.86, interval = (span-.5)/3;
    b.rodBetween(timber,[u,-.131,shore+.28],[u,-.131,spots.cove.end-.2],.117,.117,7);
    for (let i=0; i<4; i++) {
      const v = shore-interval*i;
      b.profile("#44415a",u,v,[[-.73,.097],[.17,.095],[.212,.11,.11,0,rope],[.274,.11,.11,0,rope],[.305,.111]],7);
      lantern(b,u,v,true);
      if (i<3) hawser(b,u,v,interval,.237,.125,.017);
    }
  }
  const cx = x-1.49;
  b.stone(cx,-.19,z,.87,.47,.73,"#403e5a","#725d74");
  b.profile("#785467",cx,z,[[.135,.18],[.34,.145],[.45,.089],[1.51,.068],[1.62,.166,.166,0,rope],[1.68,.154]],9);
  const arc: P[] = [], widths:number[] = [];
  for (let i=0; i<=17; i++) {
    const a = Math.PI*(.38+1.28*i/17);
    arc.push([cx+.37*Math.cos(a),2.063+.37*Math.sin(a),z]);
    widths.push(.012+.107*Math.sin(Math.PI*i/17));
  }
  b.tube("#ffdf89",arc,widths,6);
  b.profile("#88ffe2",cx+.106,z,[[1.88,.008],[2.096,.105],[2.252,.008]],6);
  // Lotus flowers on the sheltered side of the shrine.
  for (let i=0; i<5; i++) {
    const u = x-1.48-.93*Math.sin(i*3.5), v = z-1.13-i*.382;
    b.oval("#397676",[u,-.269,v],[.29,.03,.204],7,2);
    for (let j=0; j<5; j++) {
      const a = turn*j/5;
      b.rodBetween("#adf9dc",[u,-.227,v],[u+.146*Math.cos(a),-.092,v+.146*Math.sin(a)],.053,.005,4);
    }
  }
}

function coral(b: ShoreMesh, x:number,z:number,h:number,i:number) {
  const random = rng(8753*i+118);
  const hue = ["#f3796d","#dc4c64","#df5886","#ea995c"][i%4];
  const tip = i%2 ? "#ffc286" : "#ffc0a3";
  const base: P = [x,-.25,z];
  const stem: P = [x+.049,-.22+.49*h,z];
  b.stone(x,-.34,z,.388,.225,.352,"#4b4764","#655a71");
  b.rodBetween(hue,base,stem,.093,.066);
  // Forked staghorn colonies, not repeated, upright tridents.
  const a = i*1.516;
  const branch = (u:number,v:number,t:number): P => [
    x+h*(Math.cos(a)*u-Math.sin(a)*v), -.225+h*t, z+h*(Math.sin(a)*u+Math.cos(a)*v),
  ];
  for (let j=0; j<(b.low ? 3 : 5); j++) {
    const u = j===0 ? 0 : (.18+.17*random())*(j%2?1:-1);
    const v = random()*.32-.16, t = .74+.34*random();
    const fork = branch(u,v,t-.264);
    const end = branch(u*1.17+.029,v+.022,t);
    b.tube(hue,[stem,fork,branch(u*1.19,v,t-.135),end],[.051,.046,.031,.024],5);
    b.rodBetween(tip,end,branch(u*1.17+.037,v+.025,t+.058),.026,.012,5);
    if (!b.low || j===1) {
      const up = branch(u*.84-.075,v+.097,t-.06);
      b.rodBetween(hue,fork,up,.031,.019);
      b.rodBetween(tip,up,branch(u*.84-.075,v+.097,t-.016),.021,.009,4);
    }
  }
  if (i%3===1) for (let k=0; k<3; k++) {
    const top = -.075+.11*Math.sin(k*2.35);
    b.profile("#bd7148",x-.216+k*.122,z+.181,[[-.27,.065],[top,.07],[top+.016,.048,.048,0,"#ffcb7f"],[top+.01,.041,.041,0,"#723137"]],6);
  }
}

export function satelliteSpots(low:boolean) {
  const b = new ShoreMesh(low);
  shrine(b);
  const {reef} = spots;
  const length = shore+.43-reef.end;
  for (let i=0; i<7; i++) {
    const z = shore+.26-(i+.5)*length/7;
    const seam = reef.x+.42*Math.sin(i*4.96);
    // A solid, level walkable core. Offset seams and irregular slabs avoid
    // an obvious checkerboard, with no cliff lip in the lure's sightline.
    for (const side of sides) {
      const x = reef.x+side*1.016;
      b.box((i+(side>0?1:0))%2 ? "#786f80" : "#837884",[(x+seam)/2,-.225,z],[Math.abs(x-seam)-.009,.52,length/7-.014]);
      const u = reef.x+side*1.122;
      b.stone(u,-.241,z,side>0?.155:.364,.36+.14*Math.sin(i),.42,"#464460","#665b74");
    }
  }
  // All colonies face west: leave the east channel clear for the boat landing.
  for (let i=0; i<10; i++) {
    const x = reef.x-1.48-.96*Math.cos(i*4.25)**2;
    coral(b,x,shore-.63-i*.525,.69+.41*Math.sin(i*3.19+1)**2,i);
  }
  return b.finish();
}
