import type { P } from "./shopMesh";
import { rng, ShoreMesh, sides, turn } from "./shoreMesh";

// Same still-life batch as the original headland. The high tide beyond the
// navigable +/−34 m channel is framed with geometry, not another sky texture.
function volcano(b: ShoreMesh) {
  const n = b.low ? 15 : 25;
  const level = (i:number, h:number): P => {
    const a = turn*(i%n)/n, ridge = .16*Math.sin(7*a)+.09*Math.cos(5*a);
    const radius = [19.6,14.1,8.4,3.65,2.32][h]*(1+ridge);
    const peak = Math.sin(a*3)-.46*Math.cos(6*a);
    return [-31+radius*Math.sin(a)-h*.49, [-2.5,1.3,4.55,10.4,12][h]+peak*h*.24,
      -108+.72*radius*Math.cos(a)];
  };
  const tones = [
    ["#505469","#485468"],["#566073","#495568"],
    ["#71626b","#625565"],["#947879","#765f6c"],
  ];
  for (let i=0; i<n; i++) {
    for (let j=0; j<4; j++) {
      b.patch(tones[j][i%2], level(i,j),level(i+1,j),level(i+1,j+1),level(i,j+1));
    }
    b.patch("#574658",level(i,4),level(i+1,4),[-33,10.34,-108]);
  }
  // Rain-cut fins on the front slope and a dark, undercut wave shelf.
  for (let j=0; j<7; j++) {
    const a = (j-3)*.384;
    const x = -32+11*Math.sin(a), z = -108+7.9*Math.cos(a);
    b.stone(x,-.17,z,3.17,2.53+Math.cos(j*3.1),1.94,"#394957","#53695f");
    if (!b.low) b.stone(x+1.21,-.64,z+2.06,2.9,1.64,.89,"#363e51","#847a70");
  }
}

function seaArch(b: ShoreMesh) {
  // A basalt arch with a genuine opening. The top and underside follow
  // different sweeps, so the rock pinches at the crown and flares at the feet.
  const n = b.low ? 10 : 17;
  const at = (i:number, inner:boolean, side:number): P => {
    const a = Math.PI*i/n, k = Math.sin(a);
    const span = inner ? 4.36 : 8.85;
    const u = span*Math.cos(a) + .27*Math.sin(7*a);
    const h = inner ? 7.7 : 11.48;
    const lip = inner ? .46*Math.cos(7*a) : .73*Math.sin(9*a);
    return [24+u+.48*side, -1.95+h*k**.83+lip, -94+.221*u+side*(2.43-.97*k+.16*Math.cos(6*a))];
  };
  for (let i=0; i<n; i++) {
    for (const s of sides) {
      b.patch(i%3 ? "#696b75" : "#5d6272", at(i,true,s),at(i,false,s),at(i+1,false,s),at(i+1,true,s));
    }
    b.patch("#394254",at(i,true,1),at(i+1,true,1),at(i+1,true,-1),at(i,true,-1));
    b.patch("#80896c",at(i,false,-1),at(i+1,false,-1),at(i+1,false,1),at(i,false,1));
  }
  for (const s of sides) {
    const x=24+s*7.16;
    b.stone(x,-.53,-92+1.54*s,2.56,2.42,2.04,"#3c4956","#697077");
    b.stone(x+2.47*s,-.33,-91+1.54*s,1.79,1.51,1.37,"#435564","#7d8277");
    b.stone(x+4.62*s,-.21,-93+1.54*s,1.14,s===1?4.2:2.33,1.42,"#454c5d","#757977");
  }
  if (!b.low) for (let i=0; i<5; i++) {
    b.stone(24+(i-2)*1.35,8.45-Math.abs(i-2)*.44,-94+(i-2)*.35,
      1.18,1.68+.41*Math.cos(i*4.1),1.34,"#726961","#768761",6);
  }
}

function marker(b: ShoreMesh,x:number,z:number) {
  // Fixed pile beacons stand on the reef: waves can pass around them without
  // a separate bobbing object or CPU sampling of the ocean on every frame.
  const paint = x>0 ? "#d05b42" : "#2a9a8c";
  const lamp = x>0 ? "#ffca77" : "#a2ffdd";
  b.stone(x,-.46,z,1.05,1.02,1.08,"#344c5c","#686862");
  b.profile(paint,x,z,[
    [-1.4,.31],[.57,.33],[.74,.27],[1.65,.183],[1.66,.183,.183,0,"#fff0ca"],
    [2,.17,.17,0,"#fff0ca"],[2.01,.17],[2.72,.14],[2.8,.4],[2.92,.398],
    [2.93,.177,.177,0,lamp],[3.36,.177,.177,0,lamp],[3.37,.24],[3.67,.043],
  ],b.low ? 5 : 8);
  if (b.low) return;
  for (const s of sides) {
    b.rodBetween("#3d4853",[x+s*.156,2.91,z+.118],[x+s*.156,3.41,z+.118],.027);
    b.rodBetween("#56505b",[x+.1*s,2.26,z],[x+.371*s,2.84,z],.038);
  }
}

export function outerSea(b: ShoreMesh) {
  const random = rng(44251);
  for (const side of sides) {
    // Keep the sunset gap open. Sides sit beyond the largest orbit radius,
    // and the northern ridge is behind the farthest anchorage and camera.
    for (let i=0; i<13; i++) {
      const x=(i*6.72+19.5)*side+6;
      const h=(.27+random()*.69)*Math.min(i+1.7,7.2);
      b.stone(x,-.81,-111+random()*8,5.81+random()*5,h,7.57,"#505169",i%2?"#735c72":"#76657b",6);
    }
    for (let i=0; i<6; i++) {
      const x=side*(52+random()*4), z=-39-i*7.65;
      const y=1.1+Math.sin(i*1.82+side)**4*6.2;
      b.stone(x,-.78,z,4.8,y,5.79,"#404b60","#626f76");
      if (!b.low) b.stone(x-side*3.68,-.49,z+.65,1.28,y*.82,1.79,"#404458","#7b7f6c",6);
    }
    marker(b,side*46.4,-49.6);
    marker(b,side*46.4,-72.2);
    marker(b,side*9.3,-88.2);
  }
  volcano(b);
  seaArch(b);
}
