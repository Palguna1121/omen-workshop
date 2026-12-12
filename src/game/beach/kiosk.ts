import { buildDisplayRod, type RodId } from "./fishing/displayRod";
import { addRanu, KioskMesh } from "./pakRanu";
import { joint } from "./ranuPose";
import type { ShopMesh, P } from "./shopMesh";

const sides = [-1, 1];
const raw = "#ae734d", salt = "#d2a376", dark = "#4c3532", deep = "#292432";
const tar = "#203f48", teal = "#24767a", brass = "#d99d54", ivory = "#ffe7ae";
const wood = ["#986143", "#835039", "#ab714d", "#744539", "#90543b"];
const goods = ["#c54533", "#448e81", "#e89d47", "#517387", "#c87859"];

// Flat nail heads and chips only on exposed boards, not more draw calls.
function stud(m: ShopMesh, x: number, y: number, z: number, r = .013, c = dark) {
  m.patch(c, [x-r,y,z], [x-r*.53,y-r,z], [x+r*.53,y-r,z], [x+r,y,z], [x+r*.53,y+r,z], [x-r*.53,y+r,z]);
}

function stall(m: ShopMesh) {
  m.box(dark,[0,.047,-.52],[3.68,.094,2.35]);
  m.box("#372632",[0,1.26,-1.497],[3.58,2.45,.10]);
  for (let i=0; i<19; i++) {
    const x = (i-9)*.184;
    m.box(wood[(i*3)%5],[x,1.265,-1.415],[.176,2.34,.056]);
    m.box("#643e34",[x+.08,1.242,-1.38],[.009,2.29,.013]);
  }
  for (const s of sides) {
    const x = s*1.744;
    for (const z of [-1.41,.39]) {
      m.box(dark,[x,1.25,z],[.15,2.50,.155]);
      m.box(raw,[x-.05,1.29,z+.082],[.027,2.35,.015]);
      for (const y of [.17,.82,2.28]) m.box(tar,[x,y,z],[.164,.105,.165]);
      m.box("#633b2c",[s*1.527,2.237,z],[.118,.68,.115],[0,0,s*-.74]);
    }
    for (let i=0; i<6; i++) {
      m.box(wood[(i+3)%5],[x,.168+.141*i,-.494],[.099,.133,1.82]);
    }
    m.box(raw,[x,.967,-.488],[.166,.085,1.887]);
    pendant(m,1.501*s);
  }
  // Open side uprights, rafters and a salt-faded ribbed roof.
  for (const z of [-1.441,.4]) m.box("#57392f",[0,2.419,z],[3.84,.174,.179]);
  for (const s of sides) {
    const rotation: P = [s*.395,0,0];
    const z = -.45+s*.714;
    m.box(tar,[0,2.768,z],[4.22,.128,1.575],rotation);
    for (let i=0; i<18; i++) {
      const x = (i-8.5)*.234;
      const tint = ["#286569","#34797a","#366d6f","#437d79","#296b71"][i%5];
      m.box(tint,[x,2.843,z+s*.03],[.233,.055,1.574],rotation);
      m.box("#7da297",[x-.104,2.879,z+s*.034],[.018,.027,1.54],rotation);
      if (s>0) {
        const y = 2.45 + .009*Math.sin(i);
        m.box(i%2 ? teal : "#307f80",[x,y,.997],[.232,.149,.058]);
        m.patch(i%2 ? teal : "#307f80",[x-.116,y-.07,1.026],[x-.074,y-.128,1.026],
          [x+.074,y-.128,1.026],[x+.116,y-.07,1.026]);
        m.box(brass,[x,y+.009,1.029],[.225,.018,.01]);
      }
    }
    m.box(raw,[s*1.74,2.47,-.466],[.131,.123,2.779]);
  }
  m.box("#a66735",[0,3.146,-.452],[4.315,.106,.157]);
  m.box("#efbe71",[0,3.195,-.452],[4.298,.023,.129]);
  // Relief fish with swept fins on a stepped, brass-edged wooden shield.
  m.box(tar,[0,2.751,.843],[1.42,.31,.18]);
  m.oval("#99613d",[0,2.793,.906],[.827,.403,.083],20,8);
  m.oval("#163944",[0,2.793,.94],[.784,.36,.068],20,8);
  m.patch("#ef8e3e",[-.52,2.98,1.02],[-.448,2.804,1.026],[-.528,2.613,1.02],[-.195,2.8,1.026]);
  m.patch("#db8145",[-.177,2.89,1.024],[-.042,3.053,1.024],[.224,2.905,1.024]);
  m.oval("#efaa43",[.075,2.8,1.014],[.429,.158,.044],14,6);
  m.patch(ivory,[-.214,2.756,1.056],[.364,2.755,1.058],[.12,2.653,1.047],[-.057,2.663,1.048]);
  stud(m,.325,2.84,1.061,.033,deep);
  stud(m,.319,2.852,1.063,.009,ivory);
}

function pendant(m: ShopMesh, x: number) {
  const z = .623;
  m.box(dark,[x,2.38,.514],[.071,.075,.314]);
  m.tube(deep,[[x,2.382,z],[x,2.2,z]],.013);
  m.profile(deep,x,z,[
    [1.737,.093], [1.77,.136], [1.8,.138], [1.816,.117,.117,0,"#ec7a32"],
    [1.866,.13,.13,0,"#ffbd54"],[2.05,.13,.13,0,"#fff3b4"],[2.097,.116,.116,0,"#ffb347"],
    [2.112,.141,.141,0,brass],[2.129,.153],[2.201,.068],[2.223,.04],
  ]);
  for (let i=0; i<6; i++) {
    const a = i*Math.PI/3;
    const dx = x + .134*Math.cos(a), dz = z + .134*Math.sin(a);
    m.tube(dark,[[dx,1.782,dz],[dx,2.122,dz]],.006,4);
  }
}

function counter(m: KioskMesh) {
  m.box(dark,[0,.475,.562],[3.52,.894,.167]);
  for (let i=0; i<17; i++) {
    const x = (i-8)*.204;
    const stain = (i%3 === 0 ? "#684333" : "#754335");
    m.box(wood[(i*3)%5],[x,.502,.66],[.197,.838,.064]);
    m.box("#c68b5d",[x-.087,.5,.694],[.009,.806,.006]);
    for (let j=0; j<3; j++) {
      const dy = .354 + Math.sin(37*i+13*j)*.18 + j*.089;
      const dx = x+.049*Math.cos(i+22*j);
      m.patch(j===0 ? salt : stain,[dx-.009,dy,.695],[dx+.011,dy+.086,.695],[dx,dy+.152,.695]);
    }
    for (const y of [.22,.792]) stud(m,x-.048,y,.696);
  }
  for (const y of [.117,.883]) {
    m.box(dark,[0,y,.637],[3.63,.094,.199]);
    m.box("#b07a54",[0,y+.024,.744],[3.622,.038,.023]);
    for (let i=-5; i<=5; i++) stud(m,.325*i,y-.012,.748,.013,brass);
  }
  for (let i=0; i<3; i++) m.box([raw,"#b5774b","#a26643"][i],[0,.963,.353+i*.195],[3.646,.074,.191]);
  m.box("#754131",[0,.966,.849],[3.675,.072,.028]);
  m.box(salt,[0,.987,.862],[3.66,.019,.012]);
  for (const s of sides) {
    for (let i=0; i<3; i++) m.box("#523630",[s*1.763,.938,.368+i*.188],[.048,.111,.059]);
  }
  nameboard(m);
  // Tackle tray on the left, paper labels and cork-topped jars on the right.
  m.box("#4c3130",[-.917,1.017,.54],[.856,.034,.425]);
  for (const side of sides) m.box("#ad6b41",[-.917+side*.427,1.076,.54],[.039,.145,.434]);
  for (let i=0; i<5; i++) {
    const x = -1.251+.167*i;
    bobber(m,x,1.07,.57,.049,i);
    if (i) m.box(raw,[x-.084,1.066,.54],[.02,.101,.422]);
  }
  m.box("#b77a48",[-.917,1.061,.748],[.872,.113,.034]);
  for (let i=0; i<3; i++) jar(m,.58+i*.302,1,.545, .119,[.31,.41,.359][i],i);
  // A tin of hooks, cork float and hand spool within the merchant's reach.
  m.begin(joint.reel);
  reel(m,.017,1,.489,.083,teal);
  m.box(brass,[.065,1.125,.489],[.048,.004,.009]);
  m.begin(joint.fixed);
  bobber(m,-.081,1,.44,.03,0);
}

function nameboard(m: ShopMesh) {
  // Hand-cut lettering, raised slightly above the wood. Open strokes keep
  // the sign legible even with mipmaps and canvas fonts unavailable.
  const glyphs: Record<string, [number,number][][]> = {
    P: [[[0,0],[0,1],[.69,1],[.86,.85],[.86,.6],[.7,.48],[0,.48]]],
    A: [[[0,0],[.42,1],[.53,1],[.95,0]],[[.19,.39],[.75,.39]]],
    K: [[[0,0],[0,1]],[[.84,1],[0,.43]],[[.31,.64],[.88,0]]],
    R: [[[0,0],[0,1],[.69,1],[.86,.85],[.86,.6],[.7,.48],[0,.48]],[[.4,.48],[.91,0]]],
    N: [[[0,0],[0,1]],[[0,1],[.89,0]],[[.89,0],[.89,1]]],
    U: [[[0,1],[0,.17],[.17,0],[.74,0],[.9,.17],[.9,1]]],
  };
  m.box("#d9a269",[0,.504,.724],[1.644,.376,.05]);
  m.box(tar,[0,.504,.755],[1.603,.33,.028]);
  for (const s of sides) stud(m,s*.754,.505,.774,.021,brass);
  [..."PAK RANU"].forEach((letter,i) => {
    for (const path of glyphs[letter] ?? []) {
      m.tube(ivory,path.map(([u,v]): P => [(i-3.5)*.172+(u-.45)*.124,.408+v*.19,.782]),.013,5);
    }
  });
}

function bobber(m: ShopMesh, x: number, y: number, z: number, r: number, i: number) {
  m.tube(dark,[[x,y,z],[x,y+r*5.91,z]],r*.129,5);
  m.profile(ivory,x,z,[
    [y+r,r*.31],[y+1.9*r,r*.84],[y+2.7*r,r],
    [y+2.8*r,r,r,0,goods[i%5]],[y+3.62*r,.84*r,.84*r,0,goods[i%5]],
    [y+4.22*r,.24*r,.24*r,0,goods[i%5]],
  ],8);
}

function jar(m: ShopMesh, x: number, y: number, z: number, r: number, h: number, i: number) {
  m.profile(goods[i%5], x,z,[
    [y,r*.89],[y+h*.08,r],[y+h*.69,r],[y+h*.82,r*.78],
    [y+h*.83,r*.84,r*.84,0,"#7e4f37"],[y+h,r*.85,r*.85,0,"#e1b679"],
  ],10);
  m.box("#f1cf96",[x,y+h*.412,z+r],[r*1.19,h*.305,.007]);
  for (let j=0; j<2; j++) m.box(dark,[x,y+h*(.38+j*.08),z+r+.005],[r*(.6+j*.24),h*.03,.005]);
}

function reel(m: ShopMesh, x: number, y: number, z: number, r: number, color: string) {
  m.profile(color,x,z,[
    [y,r,r,0,dark],[y+r*.23,r,r,0,salt],[y+r*.26,r*.75],[y+r*1.24,r*.75],
    [y+r*1.27,r,r,0,dark],[y+r*1.5,r,r,0,salt],[y+r*1.501,r*.31,r*.31,0,deep],
  ],10);
}

function stockroom(m: ShopMesh) {
  for (const s of sides) {
    const x = s*1.057;
    for (const wall of [-1,1]) m.box(dark,[x+wall*.581,1.399,-1.21],[.074,1.548,.297]);
    for (const h of [.772,1.234,1.693,2.17]) {
      m.box("#925434",[x,h-.035,-1.20],[1.185,.07,.36]);
      m.box("#c99161",[x,h-.023,-1.022],[1.203,.032,.021]);
    }
    for (let i=0; i<4; i++) {
      const j = i+(s+1);
      jar(m,x-.385+.255*i,1.234,-1.189,.095,.28+.063*(j%3),j);
      reel(m,x-.385+.255*i,.772,-1.173,.108,goods[j%5]);
      if (i%2===0) reel(m,x-.385+.255*i,.934,-1.173,.108,goods[(j+3)%5]);
    }
    const c = x + .239*s;
    m.box(s===1 ? tar : "#8e4539",[c,1.794,-1.174],[.481,.202,.285]);
    m.box(s===1 ? teal : "#b55a39",[c,1.924,-1.174],[.502,.066,.293]);
    m.box(brass,[c,1.888,-1.017],[.056,.085,.032]);
    m.tube(dark,[[c-.08,1.948,-1.174],[c-.068,2.025,-1.174],[c+.068,2.025,-1.174],[c+.08,1.948,-1.174]],.012);
    for (let i=0; i<3; i++) bobber(m,x-s*(.108+i*.158),1.693,-1.116,.06,i);
  }
  // A loop of coir rope, hung on a peg, and a cork float at the far post.
  for (let j=0; j<3; j++) {
    const loop: P[] = [];
    for (let i=0; i<=20; i++) {
      const t = Math.PI * i / 10;
      loop.push([1.738+(.147-.015*j)*Math.sin(t),1.349+(.218-.019*j)*Math.cos(t),.537+.011*j]);
    }
    m.tube("#d4995b",loop,.014,5);
  }
  m.tube(dark,[[1.74,1.565,.452],[1.74,1.565,.602]],.023);
  const rods: RodId[] = ["bambu","karang","angin"];
  for (let i=0; i<rods.length; i++) {
    m.rod(buildDisplayRod(rods[i]),[-1.924+i*.146,.267,.665-.113*i],.066-i*.098);
  }
  m.profile("#895337",-1.793,.601,[
    [.018,.197],[.154,.242],[.579,.261],[.618,.264,.264,0,salt],[.618,.222,.222,0,deep],
  ]);
  for (const h of [.121,.527]) m.profile(tar,-1.793,.601,[[h,.266],[h+.047,.267]]);
}

export function buildKiosk(center: number) {
  const m = new KioskMesh();
  stall(m);
  stockroom(m);
  counter(m);
  addRanu(m);
  return m.finish(center);
}
