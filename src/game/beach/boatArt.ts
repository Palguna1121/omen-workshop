import { boatDeck, boatLanding } from "./seaBoat";
import { bladeDistance, gripDistance, oarLock, rowSeat } from "./rowing";
import { deckHeight, shore } from "./navigation";
import { ShopMesh, type P } from "./shopMesh";

const teal = "#188b8b", deep = "#15384a", ink = "#2a2638", coral = "#fb633e";
const oak = "#925233", teak = "#c5854b", timber = "#623838", gold = "#ffb952";
const salt = "#fff0c9", rope = "#dfb178";
const sides = [-1, 1] as const;
const planks = ["#bd7947", "#ae6741", "#c88752", "#a96743", "#ca8a55"];

// Cross sections from the high stem to the square transom: z, half-beam, sheer.
// Skin, lining, gunwale and footboards all use the SAME stations. That keeps
// the silhouette continuous even with back-face culling on the mobile preset.
const stations = [
  [-1.85, .055, .797], [-1.62, .307, .716], [-1.32, .525, .652],
  [-.985, .665, .603], [-.54, .759, .573], [-.1, .804, .557],
  [.4, .81, .546], [.87, .782, .542], [1.22, .72, .545], [1.485, .65, .55],
] as const;
type Station = typeof stations[number];

function section([z, w, y]: Station, s: number): P[] {
  // The bottom sweeps up toward a raked stem, below the painted waterline.
  const rake = .19 * Math.max(0, -z - .9);
  const pt = (u: number, v: number, t = 0): P => [s * w * u, v, z + t * rake];
  return [
    pt(.32, -.235 + .54*rake, 1), pt(.73, -.072, .8), pt(.854, .089, .41),
    pt(.872, .124, .32), pt(.936, .265, .06), pt(.96, .32),
    pt(.99, y - .095), pt(1, y - .07), pt(1.021, y - .067),
    pt(1.021, y), pt(.873, y), pt(.873, y - .058),
    pt(.843, boatDeck - .011),
  ];
}

function hull(m: ShopMesh, low: boolean) {
  const bands = [ink, deep, coral, teal, salt, teal, deep, timber, oak, teak, timber, "#975637"];
  for (let i = 1; i < stations.length; i++) {
    const a = stations[i-1], b = stations[i];
    for (const s of sides) {
      const u = section(a, s), v = section(b, s);
      for (let j = 0; j < bands.length; j++) {
        const tint = j === 9 && i % 2 ? "#e29b55" : bands[j];
        if (s === 1) m.patch(tint, u[j], u[j+1], v[j+1], v[j]);
        else m.patch(tint, v[j], v[j+1], u[j+1], u[j]);
      }
      // A painted fish-eye on each bow. All its points follow the same
      // plank, with just enough relief to prevent flicker from a distance.
      if (i === 3) {
        const mark = (color: string, size: number, relief: number) => {
          const p = (x: number, y: number): P => {
            const t = .5 + x*size, h = .5 + y*size;
            const w = a[1]+(b[1]-a[1])*t, top = a[2]+(b[2]-a[2])*t;
            return [s*(w*(.96+.03*h)+relief), .32+h*(top-.415), a[0]+t*(b[0]-a[0])];
          };
          m.patch(color,p(-.45,0),p(0,.4*s),p(.45,0),p(0,-.4*s));
        };
        mark(gold,1,.006);
        mark(deep,.63,.01);
        if (!low) mark(salt,.24,.014);
      }
      if (!low && i > 1) {
        // Interior frames and the little bronze fastenings on the rail.
        m.tube(timber, [u[12], u[11]], .023, 5);
        m.profile(gold, a[1]*s*.947, a[0], [[a[2]-.004,.014],[a[2]+.005,.013]], 5);
      }
    }
    const bottom = (r: Station, s: number) => section(r, s)[0];
    m.patch(ink, bottom(a,-1), bottom(a,1), bottom(b,1), bottom(b,-1));

    // Dark backing shows through the narrow seams instead of flashing water.
    const point = (t: number, s: number, h: number): P =>
      [s*.848*(a[1]+(b[1]-a[1])*t), h, a[0]+(b[0]-a[0])*t];
    const board = (color: string, t: number, u: number, h: number) =>
      m.patch(color, point(t,-1,h), point(u,-1,h), point(u,1,h), point(t,1,h));
    board(timber, 0, 1, boatDeck-.009);
    const n = i <= 3 || low ? 2 : 3;
    for (let k = 0; k < n; k++) {
      board(planks[(i*3+k)%5], (k+.021)/n, (k+.979)/n, boatDeck);
    }
    if (i <= 3) board(i===2 ? "#c58454" : teak, 0, 1, .553);
  }

  // Solid ends, but dip the centre of the transom into a walk-through notch.
  for (const end of [0, stations.length - 1]) {
    const a = section(stations[end],-1), b = section(stations[end],1);
    for (let k=0; k<(end ? 5 : 7); k++) {
      if (end) m.patch(bands[k],a[k],b[k],b[k+1],a[k+1]);
      else m.patch(bands[k],a[k],a[k+1],b[k+1],b[k]);
    }
  }
  m.box(oak,[0,.535,-1.838],[.10,.54,.065]);
  m.box(gold,[0,.792,-1.834],[.126,.061,.087]);
  m.box(timber,[0,.436,-.982],[1.115,.236,.042]);
  m.box("#f2af60",[0,.553,-.979],[1.156,.038,.054]);
  for (const s of sides) {
    m.box(teal,[s*.471,.419,1.46],[.34,.211,.091]);
    m.box(teak,[s*.471,.532,1.46],[.36,.052,.113]);
    m.box(salt,[s*.471,.432,1.507],[.321,.036,.012]);
    m.box(deep,[s*.182,.238,1.61],[.073,.14,.29]);
  }
  for (let i=0; i<3; i++) {
    m.box(i===2 ? teak : oak,[0,boatDeck-.024,1.538+i*.109],[.63,.049,.105]);
  }
}

// A real (open-centred) rescue ring, viewed from shore along -Z.
function lifebuoy(m: ShopMesh, x: number, y: number, z: number, radius: number, low: boolean) {
  const n = low ? 16 : 24, steps = low ? 4 : 7;
  const at = (i: number, j: number): P => {
    const a = i*2*Math.PI/n, b = j*2*Math.PI/steps;
    const r = radius*(1+.277*Math.cos(b));
    return [x + r*Math.cos(a), y + r*Math.sin(a), z + radius*.277*Math.sin(b)];
  };
  for (let i=0; i<n; i++) {
    const c = i%(n/4)<n/12 ? salt : coral;
    for (let j=0; j<steps; j++) m.patch(c,at(i,j),at(i+1,j),at(i+1,j+1),at(i,j+1));
  }
}

function outboard(m: ShopMesh, low: boolean) {
  // Offset mount leaves an unobstructed step between the skiff and the jetty.
  const x = .48, z = 1.586;
  m.box(ink,[x,.394,1.496],[.192,.31,.216]);
  m.profile(deep,x,z,[[-.292,.05,.086,.072],[.21,.072,.094],[.49,.092,.123]],6);
  m.profile(ink,x,z,[
    [.418,.115,.121], [.493,.154,.161], [.508,.175,.196,0,deep],
    [.59,.177,.201,0,"#364963"], [.596,.179,.202,0,salt],
    [.62,.179,.202,0,salt], [.629,.177,.199,0,coral],
    [.752,.164,.19,0,coral], [.8,.114,.152,-.015,"#ff9253"],
  ],low ? 8 : 12);
  m.box(ink,[x,.701,1.779],[.143,.062,.018]);
  m.box(gold,[x,.701,1.792],[.08,.024,.009]);
  m.tube(deep,[[x,.545,1.47],[.515,.606,1.205],[.443,.636,.717]],.032,6);
  m.tube(ink,[[.451,.634,.778],[.422,.647,.572]],.045,6);
  if (!low) {
    for (let j=0; j<4; j++) m.box(ink,[x,.792-.007*j,1.591+j*.034],[.168,.029,.017]);
    m.box(ink,[x,-.218,1.692],[.22,.027,.24]);
    m.tube("#60717d",[[x,-.251,1.591],[x,-.266,1.803]],.04,6);
    for (const s of sides) m.box("#597687",[x+s*.064,-.262,1.768],[.132,.071,.029],[.63,0,.36]);
  }
}

function rowingSeat(m: ShopMesh, low: boolean) {
  // A removable cross-thwart with two fixed brass swivels. Pivot centres
  // and seat height share the same constants as the animated grips and IK.
  const { z, y } = rowSeat;
  for (const side of sides) {
    const x = side*oarLock.x, u = side*.506;
    m.box(timber,[u,.445,z],[.079,.25,.247]);
    m.box(oak,[u,.556,z],[.161,.051,.296]);
    m.box(side<0 ? teak : "#d39258",[0,y-.035,z+side*.088],[1.335,.051,.168]);
    // Leather rest under the feathered shaft when it is parked along the rail.
    m.box(oak,[side*.771,.586,.798],[.093,.094,.083]);
    m.box(deep,[side*.801,.64,.798],[.126,.024,.102]);
    m.box(deep,[x,.572,oarLock.z],[.106,.048,.143]);
    m.profile(gold,x,oarLock.z,[[.583,.032],[.655,.032]],low ? 5 : 7);
    m.oval(deep,[x,oarLock.y,oarLock.z],[.058,.059,.059],low ? 6 : 8,low ? 3 : 5);
    if (!low) for (const end of sides) {
      m.profile(gold,side*.54,z+end*.111,[[y-.016,.017],[y-.004,.016]],5);
    }
  }
  // Leave the seat centre flush. The starboard cup receives the fishing
  // rod's butt at (.44, .663, .227) before it lifts into the grip.
  m.box(teal,[0,y-.029,z],[.66,.058,.353]);
  if (!low) for (const s of sides) m.box(gold,[s*.289,y+.0005,z],[.012,.002,.34]);
  m.profile(deep,.44,.227,[[y-.015,.056],[.648,.049],[.663,.04]],low ? 6 : 9);
  for (const s of sides) m.box(gold,[.44+s*.037,.673,.227],[.012,.032,.052]);
}

/** Shared by both hands. +X points OUT from the oarlock to the blade. */
export function buildOar(low: boolean) {
  const m = new ShopMesh();
  const n = low ? 5 : 8;
  m.tube(teak,[[-.621,0,0],[.244,0,0],[1.174,0,0]],[.026,.034,.029],n);
  m.tube(timber,[[-gripDistance-.054,0,0],[-gripDistance+.092,0,0]],.035,n);
  m.tube(gold,[[-.641,0,0],[-.619,0,0]],.039,n);
  m.tube(teal,[[-.468,0,0],[-.438,0,0]],.034,n);
  m.tube(gold,[[-.085,0,0],[.085,0,0]],.043,n);
  if (!low) {
    for (const x of [.163,.204,.245,.946]) m.tube(deep,[[x,0,0],[x+.018,0,0]],.037,n);
    m.tube(salt,[[.857,0,0],[.911,0,0]],.035,n);
  }
  // Faceted, tapering blade with a spine and painted end. The tip used by
  // the water shader is exactly the midpoint of its outer edge.
  let previous: P[] | undefined;
  for (const [x,w,d,color] of [
    [1.027,.031,.026,oak],[1.136,.077,.038,teak],[1.33,.119,.035,teak],
    [1.429,.125,.031,teal],[1.477,.128,.029,salt],[1.616,.132,.024,teal],
    [bladeDistance,.098,.013,coral],
  ] as const) {
    const next: P[] = [[x,w,0],[x,0,d],[x,-w,0],[x,0,-d]];
    if (!previous) m.patch(oak,...next.slice().reverse());
    else for (let i=0; i<4; i++) {
      const j=(i+1)%4;
      m.patch(color,previous[i],previous[j],next[j],next[i]);
    }
    previous = next;
  }
  if (previous) m.patch(coral,...previous);
  return m.finish(0);
}

function equipment(m: ShopMesh, low: boolean, rowing: boolean) {
  const segments = low ? 6 : 9;
  // Paired cork fenders with two-tone dipped ends and short lanyards.
  for (const s of sides) {
    for (const i of [4,7]) {
      const [z,w,h] = stations[i], x = s*(w+.072);
      m.tube(rope,[[s*w*.92,h-.03,z],[s*w*.95,h+.024,z],[x,h+.003,z],[x,.41,z]],.014,4);
      m.profile(salt,x,z,[
        [.119,.031,.031,0,deep],[.158,.072,.072,0,deep],[.178,.078],
        [.345,.078],[.359,.077,.077,0,coral],[.399,.043,.043,0,coral],[.419,.022,.022,0,deep],
      ],segments);
    }
    const [z,w,h] = stations[2];
    m.profile(deep,s*w*.942,z,[[h,.051],[h+.032,.049],[h+.044,.043, .043,0,s<0 ? "#fd554c" : "#45ffd3"],
      [h+.083,.024,.024,0,s<0 ? "#ff9b5e" : "#a1ffca"]],segments);
  }

  // A tidy coil under the bow cleat. Its last turn runs out to the stem.
  const turns = low ? 2 : 3, count = low ? 10 : 18;
  const line: P[] = [];
  for (let i=0; i<=turns*count; i++) {
    const a = 2*Math.PI*i/count, r = .062+.036*i/count;
    line.push([Math.sin(a)*r*1.33,.574,-1.247-Math.cos(a)*r]);
  }
  line.push([.034,.618,-1.5],[.014,.665,-1.56]);
  m.tube(rope,line,.017,low ? 4 : 6);
  m.box(deep,[0,.604,-1.549],[.069,.116,.07]);
  m.box("#6b6971",[0,.664,-1.55],[.256,.037,.056]);

  // A turquoise insulated bait chest with a hinged lid, latch and handle.
  m.box(deep,[-.453,.344,.935],[.408,.047,.623]);
  m.box("#299890",[-.453,.482,.935],[.397,.261,.61]);
  m.box("#ffebbd",[-.453,.63,.935],[.424,.073,.638]);
  m.box(teal,[-.453,.667,.935],[.351,.016,.546]);
  m.box(ink,[-.453,.586,1.254],[.074,.119,.027]);
  m.box(gold,[-.453,.574,1.271],[.057,.053,.014]);
  m.tube(salt,[[-.55,.669,.914],[-.545,.714,.914],[-.362,.714,.914],[-.356,.669,.914]],.017,5);
  m.tube(rope,[[-.54,.547,1.569],[-.47,.576,1.476],[-.412,.547,1.569]],.012,4);
  lifebuoy(m,-.473,.422,1.552,.132,low);
  // Move the tackle tray aft when the rowing seat is fitted.
  const x = rowing ? .443 : -.559, z = rowing ? .978 : .32;
  if (low && !rowing) return;
  m.box(timber,[x,.343,z],[.229,.047,.439]);
  for (const s of sides) {
    m.box(teak,[x+s*.111,.397,z],[.026,.098,.437]);
    m.box(oak,[x,.394,z+s*.204],[.213,.098,.026]);
  }
  for (let i=0; i<3; i++) {
    const v = z-.13+i*.127;
    m.profile(i===1 ? teal : coral,x,v,[[.367,.02],[.422,.055],[.432,.054,.054,0,salt],[.482,.014,.014,0,salt]],low ? 5 : 7);
    if (!low) m.profile(ink,x,v,[[.481,.006],[.523,.006]],4);
  }
  if (rowing) return;
  // Stowed paddle runs below the gunwale, never through the angler's legs.
  m.tube(teak,[[.574,.465,-.843],[.665,.461,.053],[.613,.455,.993]],.023);
  m.box("#e49f57",[.605,.47,-.612],[.137,.044,.447],[0,.11,0]);
  m.box(teal,[.591,.471,-.755],[.139,.046,.051],[0,.11,0]);
  m.box(timber,[.613,.455,.987],[.14,.052,.048]);
}

/** One vertex-coloured draw. Origin: waterline, bow: -Z; floor: .32; seat: .635. */
export function buildFishingBoat(low: boolean, rowing = false) {
  const m = new ShopMesh();
  hull(m,low);
  if (rowing) rowingSeat(m,low);
  else outboard(m,low);
  equipment(m,low,rowing);
  return m.finish(0);
}

function beacon(m: ShopMesh, x: number, z: number, low: boolean) {
  m.profile(deep,x,z,[
    [.498,.114],[.551,.132],[.573,.103,.103,0,gold],
    [.682,.097,.097,0,"#fff1ad"],[.699,.119,.119,0,teal],[.774,.052],[.8,.028],
  ], low ? 6 : 9);
  if (!low) for (const s of sides) m.box(deep,[x+s*.096,.628,z],[.021,.144,.034]);
}

/** In world space, centred on the same guide as the boarding action. */
export function buildBoatLanding(low: boolean) {
  const m = new ShopMesh();
  const { x, end } = boatLanding;
  const start = shore+.28, length = start-end;
  const y = deckHeight(x,boatLanding.z);
  const boards = 27, pitch = length/boards;
  // Recessed backing keeps narrow seams dark instead of flashing bright
  // foam between the boards as the player moves.
  m.patch(timber,[-.75,y-.004,end],[-.75,y-.004,start],[.75,y-.004,start],[.75,y-.004,end]);

  for (let i=0; i<boards; i++) {
    const z = start-(i+.5)*pitch;
    m.box(planks[(i*3)%planks.length],[0,y-.055,z],[1.54+.023*Math.sin(i*4),.11,pitch-.009]);
    for (const s of sides) {
      // Small inlaid lines guide the player even on the lowest setting.
      const u = s*.628;
      m.patch(i%6<2 ? teal : gold, [u-.034,y+.001,z-.133],[u-.034,y+.001,z+.133],
        [u+.034,y+.001,z+.133],[u+.034,y+.001,z-.133]);
      if (low) continue;
      const bolt = .522*s;
      m.patch(timber,[bolt-.024,y+.002,z],[bolt,y+.002,z+.023],[bolt+.024,y+.002,z],[bolt,y+.002,z-.023]);
      const j = .342*s + .087*Math.sin(i*7+s), d = z+.079*s;
      m.patch(i%2 ? "#905438" : "#da975b",[j-.19,y+.001,d],[j+.03,y+.001,d+.016],[j+.099,y+.001,d-.003]);
    }
    if ([2,3,23,24].includes(i)) {
      // Double painted chevrons: the centre lane is otherwise entirely clear.
      for (const s of sides) {
        const mark: P[] = [[0,y+.003,z-.108],[0,y+.003,z-.035],[s*.26,y+.003,z+.097],[s*.26,y+.003,z+.024]];
        m.patch(salt,...(s>0 ? mark : mark.reverse()));
      }
    }
  }
  for (const s of sides) {
    const u = .835*s, span = (length-.61)/5;
    m.box(timber,[s*.58,y-.181,(start+end)/2],[.163,.16,length]);
    m.box(deep,[s*.724,y-.102,(start+end)/2],[.071,.084,length]);
    for (let i=0; i<=5; i++) {
      const z = start-.305-i*span;
      const lamp = i===5 || i===3 || (!i && s<0);
      m.profile(timber,u,z,[
        [-1.01,.088], [.197,.091], [.204,.098,.098,0,teal], [.383,.098,.098,0,teal],
        [.4,.101,.101,0,rope],[.427,.101,.101,0,rope],[.453,.096,.096,0,oak],[.51,.093,.093,0,teak],
      ],low ? 5 : 8);
      if (lamp) beacon(m,u,z,low);
      if (i===5) continue;
      const chain: P[] = [];
      const steps = low ? 3 : 6;
      for (let j=0; j<=steps; j++) {
        const t = j/steps;
        chain.push([u,.416-.185*Math.sin(Math.PI*t),z-span*t]);
      }
      m.tube(rope,chain,.018,low ? 4 : 6);
    }
  }

  // Paired rescue rings link the skiff and its landing from across the beach.
  // The shore marker sits outside the walking lane; no rail crosses either end.
  const pole = 1.045, z = start-.305;
  m.box(oak,[.938,.404,z],[.356,.092,.118]);
  m.tube(timber,[[.837,.184,z],[pole,.393,z]],.043,5);
  m.profile(timber,pole,z,[[.391,.063],[1.731,.056],[1.75,.071,.071,0,gold],[1.806,.041,.041,0,gold]],7);
  m.tube(rope,[[pole-.084,1.157,z+.143],[pole,1.249,z+.03],[pole+.084,1.157,z+.143]],.014,4);
  lifebuoy(m,pole,.919,z+.123,.236,low);
  // Creased two-sided pennant facing back toward the workshop.
  for (const s of sides) {
    const fold: P = [pole+.31,1.534,z+.073];
    const base: P = [pole,1.316,z], top: P = [pole,1.718,z];
    const tip: P = [pole+.695,1.521,z-.027];
    const mid: P = [pole+.287,1.397,z+.061];
    const patch = (color: string,...v: P[]) => m.patch(color,...(s===1 ? v : v.reverse()));
    patch(coral,base,fold,top);
    patch("#de452d",base,mid,fold);
    patch(coral,mid,tip,fold);
    patch("#ff9954",fold,tip,top);
  }
  return m.finish(x);
}
