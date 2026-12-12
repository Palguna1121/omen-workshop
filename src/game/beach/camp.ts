import { destinations, fire } from "./navigation";
import type { P } from "./shopMesh";
import { rng, ShoreMesh, sides, turn } from "./shoreMesh";

function log(b: ShoreMesh, from:P, to:P, r:number, burning:boolean) {
  const at = (t:number, offset=0): P => [
    from[0]+(to[0]-from[0])*t,from[1]+(to[1]-from[1])*t+offset,from[2]+(to[2]-from[2])*t,
  ];
  if (burning) {
    b.rodBetween("#814330",from,at(.37),r,r*.94,8);
    b.rodBetween("#392431",at(.36),to,r*.95,r*.82,8);
    b.rodBetween("#ff7532",at(.48,r*.86),at(.91,r*.77),.014,.006,4);
  } else {
    b.rodBetween("#784734",from,to,r,r*.96,9);
    b.rodBetween("#ac6841",at(.07,r*.93),at(.88,r*.91),.019,.011);
  }
  for (const t of burning ? [0] : [0,1]) {
    const sign = t ? 1 : -1;
    b.rodBetween("#db9251",at(t),at(t+sign*.009),r*.81,r*.81,8);
    b.rodBetween("#a15c36",at(t+sign*.009),at(t+sign*.012),r*.57,r*.57,8);
    b.rodBetween("#e0985f",at(t+sign*.012),at(t+sign*.014),r*.43,r*.43,8);
  }
}

// The player's low stool keeps the original seat height and clear view of Omen.
// A second, empty slatted chair faces the coals within the camp exclusion zone.
function chair(b: ShoreMesh, x:number,z:number,back:boolean) {
  const yaw = Math.atan2(fire.x-x,fire.z-z), c=Math.cos(yaw), s=Math.sin(yaw);
  const at = (u:number,v:number,w:number): P => [x+u*c+w*s,v,z-u*s+w*c];
  const wood = "#915432";
  for (const side of sides) {
    const u = side*.278;
    b.rodBetween(wood,at(u,0,-.236),at(u,.335,.206),.039,.041,6);
    b.rodBetween("#ad7547",at(u,0,.236),at(u,.335,-.206),.038,.041,6);
    b.rodBetween("#d6a256",at(u,.168,0),at(u*1.179,.168,0),.021);
    b.box("#693e35",at(u,.313,0),[.072,.072,.488],[0,yaw,0]);
    if (back) b.rodBetween(wood,at(u,.268,-.18),at(u,.878,-.327),.045,.036,6);
  }
  for (let i=0; i<5; i++) {
    const v = (i-2)*.099;
    b.box(i%2 ? "#c58451" : "#b16a41",at(0,.357,v),[.689,.042,.092],[0,yaw,0]);
    for (const side of sides) b.rodBetween("#4c3840",at(.278*side,.376,v),at(.278*side,.382,v),.012,.012,5);
  }
  if (back) for (let i=0; i<3; i++) {
    b.box(i===1 ? "#448580" : "#36706b",at(0,.575+i*.117,-.212-.029*i),
      [.651,.105,.042],[-.23,yaw,0]);
  }
}

export function camp(low:boolean) {
  const b = new ShoreMesh(low,true);
  const {x,z} = fire, random = rng(391);
  b.profile("#33252a",x,z,[[0,.887],[.052,.77],[.077,.49,.49,0,"#82392a"]],17);
  for (let i=0; i<14; i++) {
    const t = turn*(i+.082*random())/14;
    const u=x+.826*Math.cos(t),v=z+.826*Math.sin(t);
    b.stone(u,.11,v,.191+.088*random(),.139+.132*random(),.235,"#53424b",i%2?"#93786b":"#715e5f");
    if (!low) b.stone(x+1.047*Math.cos(t),.02,z+1.047*Math.sin(t),.067,.058,.073,"#604f54","#907561",5);
  }
  for (let i=0; i<(low?14:32); i++) {
    const t = i*2.39,r=.22+.443*random();
    b.stone(x+r*Math.cos(t),.089,z+r*Math.sin(t),.105,.066+.06*random(),.083,
      "#48242d",i%3 ? "#60312c" : "#ff7825",5);
  }
  for (let i=0; i<5; i++) {
    const a = i*turn/5+.21;
    log(b,[x+.706*Math.cos(a),.165,z+.706*Math.sin(a)],
      [x+.19*Math.cos(a+2.09),.465+.059*Math.cos(a),z+.19*Math.sin(a+2.09)],.103,true);
  }
  chair(b,destinations.fire.x,destinations.fire.z-.18,false);
  chair(b,2.58,.028,true);
  for (let i=0; i<3; i++) {
    const y=i===2?.365:.129, u=4.57+(i===2?.134:.267*i);
    log(b,[u,y,2.175+.042*Math.sin(i*5)],[u+.03,y,1.181],.131,false);
  }
  return b.finish();
}
