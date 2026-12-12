import { rng, ShoreMesh, sides, turn } from "./shoreMesh";
import { outerSea } from "./outerSea";

export const lighthouseX = 17.6;
const red = "#ba4e4c", stone = "#f9d9a7", iron = "#323540";

function lighthouse(b: ShoreMesh) {
  const x=lighthouseX, z=-26;
  // Silhouette is keyed to PierLights; the Fresnel lens stays at [lighthouseX,4.3,-26].
  b.profile(iron,x,z,[[.56,.904],[.84,.89],[.935,.77]],14);
  for (let i=0; i<4; i++) {
    const y = .91+i*.71, r = .753-i*.055;
    b.profile(i%2 ? red : stone,x,z,[[y,r],[y+.71,r-.055]],16);
  }
  b.profile(iron,x,z,[[3.75,.547],[3.852,.816],[3.94,.866],[4.005,.867]],16);
  b.profile("#ffd27c",x,z,[[3.99,.462],[4.14,.459,.459,0,"#fff7bd"],
    [4.46,.459,.459,0,"#fff7bd"],[4.604,.46]],12);
  b.profile(iron,x,z,[[4.59,.531],[4.68,.653]],12);
  b.profile(red,x,z,[[4.671,.697],[4.839,.565],[5.127,.119],[5.154,.072]],12);
  b.rodBetween(iron,[x,5.116,z],[x,5.529,z],.043,.024);
  b.oval("#e4ae61",[x,5.31,z],[.086,.074,.086],6,3);
  const n = b.low ? 8 : 12;
  for (let j=0; j<n; j++) {
    const a=turn*j/n, v=turn*(j+1)/n;
    const u=x+.799*Math.sin(a), w=z+.799*Math.cos(a);
    b.rodBetween(iron,[u,3.97,w],[u,4.273,w],.021,.019,4);
    b.rodBetween(iron,[u,4.255,w],[x+.799*Math.sin(v),4.255,z+.799*Math.cos(v)],.021,.021,4);
    if (j%2===0) {
      const dx=.47*Math.sin(a), dz=.47*Math.cos(a);
      b.rodBetween(iron,[x+dx,4,z+dz],[x+dx,4.633,z+dz],.036,.035,5);
    }
  }
  b.box("#493439",[x,1.268,z+.688],[.41,.727,.172]);
  b.box("#6e8a84",[x,1.237,z+.772],[.277,.617,.066]);
  b.box("#9a8070",[x,.875,z+.983],[.667,.135,.48]);
  for (let j=0; j<3; j++) {
    const a=-1.56+j*.692, y=1.871+j*.728, r=.695-j*.058;
    const dx=Math.sin(a), dz=Math.cos(a);
    b.box(iron,[x+dx*r,y,z+dz*r],[.236,.356,.097],[0,a,0]);
    b.box("#ffd579",[x+dx*(r+.052),y,z+dz*(r+.052)],[.125,.236,.027],[0,a,0]);
  }
  // Small keeper's hut, pitched roof and a lit window create a scale reference.
  const u=x-1.493, v=z-.317;
  b.box("#efd29d",[u,.993,v],[1.37,.892,1.101]);
  for (const s of sides) {
    b.box("#904d47",[u+.37*s,1.587,v],[.958,.112,1.329],[0,0,-s*.491]);
    b.patch("#efbf8c",[u-.671,1.434,v+s*.551],[u+.671,1.434,v+s*.551],[u,1.799,v+s*.551]);
  }
  b.box(iron,[u-.27,1.107,v+.568],[.379,.385,.054]);
  b.box("#ffdc9e",[u-.27,1.119,v+.604],[.275,.27,.021]);
  b.box("#785348",[u+.33,.984,v+.579],[.302,.713,.058]);
  b.box("#8d594b",[u-.53,1.783,v-.209],[.193,.531,.214]);
}

export function horizon(low:boolean) {
  const b = new ShoreMesh(low);
  outerSea(b);
  const random = rng(7021);
  for (const side of sides) {
    // The channel opens from ±11.7 m to ±34 m over z = −35…−49. Keep the
    // cliffs south of its flare and outside the 9.45 m full camera orbit.
    const q=side*30.6;
    b.stone(q,-.63,-26.43,6.17,2.63,2.46,"#35465b","#495b70");
    b.stone(q+side*4.2,-.08,-26.7,6.17,3.26,2.19,"#35475e","#52667b");
    for (let i=0; i<12; i++) {
      const u=i/11, x=q+(u-.5)*13.4, depth=.58+random()*.89;
      const h=.62+Math.sin(Math.PI*u)**1.6*(1.6+random()*2.6),z=-24.8-random()*2;
      b.stone(x,h*.32,z,1.19,h,depth,"#344560",i%2?"#5c6f7e":"#4e6175");
      b.stone(x+.13,h*.06,z+depth*.64,1.19,.12+random()*.14,.34,"#495868","#677685",5);
      if (!low && i%3===0) b.stone(x-.48,-.245,z+depth,1.13,.34,.71,"#425668","#71838a");
    }
  }
  b.stone(lighthouseX,-.265,-26,3.2,1.24,2.981,"#425467","#71817f",12);
  b.stone(lighthouseX-1.52,-.05,-26.38,1.244,.827,1.255,"#526771","#84917d",9);
  for (let i=0; i<10; i++) {
    const a = turn*i/10;
    b.stone(lighthouseX+2.41*Math.cos(a),-.35,-26+2.31*Math.sin(a),1.27,.39+random()*.521,.831,
      "#435460",i%2?"#728377":"#677a84");
  }
  lighthouse(b);
  return b.finish();
}
