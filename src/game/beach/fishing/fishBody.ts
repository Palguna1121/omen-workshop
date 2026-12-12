import { FishMesh, type Point, type Species } from "./fishMesh";
import { profiles } from "./fishProfiles";

export { fishFinish } from "./fishSkin";
const bilateral = [-1, 1];
const ink = "#321c34", cream = "#fff1ca";

// One indexed buffer per catch at a time. Coordinates are shared across
// camera angles, so there are no billboards, loose pupils or detached fins.
export function fishBody(id: Species, low: boolean) {
  const { spine, eye, palette, gill } = profiles[id];
  const [dark, flank, belly, fin, fringe, iris] = palette;
  const m = new FishMesh(id, spine, low);
  m.trunk(dark, flank, belly);

  // Raised gill cover, lip crease, pectorals and optional sensory barbels.
  for (const side of bilateral) {
    const at = (t: number, y: number, relief = .002) => m.flank(t, y, side, relief);
    m.eye(...eye, side, iris);
    if (id !== "pari") {
      const cover = (t: number) => [at(t-.037,.58), at(t,.3), at(t+.006,0), at(t-.008,-.3), at(t-.045,-.59)];
      m.cord(cover(gill), .0038, .0018, dark, ink);
      if (!low) m.cord(cover(gill+.012), .0026, .0017, flank, belly);
      const lip = id === "marlin" ? .203 : 0;
      const length = id === "sungut" ? .21 : id === "kuda" ? .036 : .117;
      const smile = (t: number) => at(lip + t*length, -.14 - .16*Math.sin(Math.PI*t));
      m.cord([smile(0),smile(.3),smile(.63),smile(1)], .0043, .0014, ink);
    }
    if (id === "koi" || id === "naga" || id === "arwana") {
      const y = id === "arwana" ? .068 : -.101;
      m.cord([at(.052,-.39), [.023,y*.44,.056*side], [.065,y,.113*side],
        [.101,y*1.02,.12*side], [.134,y*.87,.118*side]], .0054, .0008, fringe, cream);
    }
    if (id === "pari") {
      // Forward cephalic fins and a group of short branchial slits on the belly.
      m.web(at(.09,.25), at(.205,.58), [[.001,.031,.005*side],[.021,.076,.036*side],
        [.096,.085,.05*side]], fin, fringe, .013*side);
      for (let i = 0; i < 4; i++) {
        const t = gill + .024*i;
        m.cord([at(t,-.31),at(t+.013,-.12),at(t,.066)], .0029,.0012,dark);
      }
      continue;
    }
    if (id === "kuda") {
      m.web(at(.19,-.02,-.005), at(.27,.13,-.004),
        [[.103,.156,.066*side],[.176,.129,.104*side],[.167,.09,.083*side]], fin, fringe, .017*side);
      continue;
    }
    const t = gill + .021, p = at(t,-.085,-.004);
    const reach = id === "marlin" ? .218 : id === "sungut" ? .087 : id === "buntal" ? .105 : .157;
    const spread = id === "feniks" || id === "koi" ? .132 : .069;
    const depth = p[2];
    m.web(p, at(t+.028,-.37,-.003), [
      [p[0]+.05,p[1]+.013,depth+.019*side],
      [p[0]+reach,p[1]-spread*.7,depth+.061*side],
      [p[0]+reach*.8,p[1]-spread,depth+.07*side],
      [p[0]+.048,p[1]-.066,depth+.044*side],
    ], fin, fringe, .021*side);
    if (id === "sungut") {
      const jaw = (t: number) => at(t,-.29,.008);
      m.web(at(0,-.22), at(.199,-.18), [at(.015,-.5,.01),at(.096,-.56,.014),at(.187,-.32,.011)], ink, dark, .009*side);
      for (let i = 0; i < 5; i++) {
        const a = jaw(.036 + .033*i);
        m.cord([a,[a[0]+.006,a[1]-.019,a[2]+.006*side]], .0064, .0006, cream);
      }
    }
  }

  function sail(a: number, b: number, edge: Point[], sign = 1) {
    m.web(m.flank(a,.77*sign,0), m.flank(b,.77*sign,0), edge, fin, fringe);
  }
  function tail(edge: Point[]) {
    m.web(m.flank(.92,.72,0),m.flank(.92,-.72,0),edge,fin,fringe,.019);
  }
  switch (id) {
    case "badut":
      sail(.276,.756,[[.179,.186,0],[.226,.229,0],[.316,.204,0],[.369,.192,0],[.432,.205,0],[.477,.153,0],[.472,.09,0]]);
      sail(.556,.796,[[.369,-.142,0],[.44,-.159,0],[.504,-.124,0],[.482,-.07,0]],-1);
      tail([[.594,.068,0],[.687,.128,.004],[.751,.094,0],[.763,.012,0],[.74,-.08,0],[.681,-.106,0],[.59,-.045,0]]);
      break;
    case "buntal": {
      const count = low ? 6 : 10;
      for (let row = 0; row < 6; row++) {
        const t = .21 + row*.091;
        for (let j = 0; j < count; j++) {
          const a = (j+.43*(row%2))*Math.PI*2/count;
          if (row < 2 && Math.abs(Math.cos(a)) < .71) continue;
          const p = m.flank(t,Math.cos(a),Math.sign(Math.sin(a)));
          const r = .034 + .013*Math.sin(8*a+row);
          // Bury the cone base just inside the chord of the lower-poly rings.
          const center = m.flank(t,0,0);
          const root: Point = [p[0]*.88+center[0]*.12,p[1]*.88+center[1]*.12,p[2]*.88];
          m.cord([root,[p[0]+.023,p[1]+r*Math.cos(a),p[2]+r*Math.sin(a)]], .022,.0008,flank,cream);
        }
      }
      sail(.617,.812,[[.428,.207,.01],[.469,.23,0],[.501,.119,0]]);
      tail([[.573,.09,0],[.683,.158,0],[.731,.102,0],[.712,.048,0],[.731,-.018,0],[.68,-.072,0],[.569,-.01,0]]);
      break;
    }
    case "pari":
      m.cord([[.45,0,0],[.587,-.022,.009],[.72,-.027,.02],[.813,.044,-.01],[.872,.132,0]], .018,.001, dark, fringe);
      for (const sign of bilateral) {
        m.web([.339,.06*sign,.02],[.43,.02*sign,.01],
          [[.333,.162*sign,.013],[.397,.14*sign,.054],[.444,.101*sign,.019],[.418,.055*sign,.006]],
          dark, flank, .011);
      }
      break;
    case "marlin":
      sail(.412,.7,[[.336,.108,0],[.397,.26,-.014],[.435,.241,.009],[.446,.203,0],
        [.483,.197,0],[.503,.14,.001],[.553,.118,0],[.588,.071,0]]);
      sail(.679,.817,[[.577,-.101,0],[.643,-.106,0],[.648,-.046,0]],-1);
      tail([[.759,.07,0],[.876,.222,-.007],[.832,.095,0],[.798,.001,0],[.83,-.083,0],[.865,-.19,0],[.753,-.052,0]]);
      break;
    case "koi":
      sail(.321,.747,[[.212,.176,0],[.341,.244,.014],[.442,.2,-.021],[.515,.179,0],[.455,.096,0]]);
      sail(.454,.785,[[.342,-.127,0],[.441,-.168,-.016],[.552,-.156,0],[.474,-.044,0]],-1);
      tail([[.575,.095,0],[.652,.176,-.027],[.776,.181,0],[.852,.214,.012],[.785,.103,0],
        [.719,.037,-.009],[.796,-.017,0],[.854,-.125,0],[.779,-.095,.017],[.676,-.122,.027],[.582,-.032,0]]);
      break;
    case "sungut":
      sail(.424,.803,[[.279,.219,0],[.361,.265,0],[.368,.201,0],[.416,.227,0],[.415,.174,0],[.491,.158,0],[.476,.096,0]]);
      m.cord([[.183,.169,0],[.178,.252,0],[.102,.31,0],[.035,.301,0],[.003,.235,0]], .009,.005,dark,fringe);
      m.pearl([.003,.229,0],.039);
      tail([[.554,.115,0],[.672,.172,0],[.681,.093,0],[.723,.046,0],[.665,-.043,0],[.606,-.087,0],[.544,-.014,0]]);
      break;
    case "arwana":
      sail(.531,.936,[[.458,.102,0],[.534,.143,0],[.64,.136,0],[.683,.091,0],[.644,.057,0]]);
      sail(.446,.931,[[.354,-.15,0],[.479,-.192,0],[.583,-.166,.011],[.671,-.079,0],[.633,-.018,0]],-1);
      tail([[.663,.083,0],[.78,.132,0],[.835,.097,0],[.852,.018,0],[.816,-.061,0],[.742,-.084,0],[.665,-.034,0]]);
      break;
    case "kuda":
      m.web([.2,.12,.012],[.378,.107,.011],[[.2,.183,.032],[.185,.259,0],[.242,.23,.018],
        [.271,.286,0],[.314,.224,.012],[.376,.236,0],[.36,.151,0]],fin,fringe);
      for (const [x,y] of [[.002,.218],[.036,.255],[.079,.254],[.12,.216]]) {
        m.cord([[.065,.177,0],[x,y,0]], .018,.001,fin,cream);
      }
      break;
    case "naga":
      for (const sign of bilateral) {
        m.cord([[.117,.098,.043*sign],[.158,.205,.065*sign],[.189,.256,.078*sign]], .019,.001,fringe,cream);
        m.cord([[.149,.188,.057*sign],[.217,.211,.083*sign]],.011,.001,fringe);
        m.web([.193,.096,.036*sign],[.186,.002,.033*sign],[[.264,.185,.081*sign],
          [.261,.124,.064*sign],[.327,.158,.089*sign],[.296,.077,.061*sign],[.33,.057,.086*sign],
          [.288,-.011,.08*sign]],fin,fringe,.022*sign);
      }
      // Follow the concave dorsal arch; a straight chord here leaves a hole.
      m.web([.31,0,0],[.54,-.09,0],[[.346,.111,0],[.393,.019,0],[.421,.061,0],
        [.45,-.019,0],[.523,.024,0],[.548,-.061,0]],fin,fringe,.008,t => m.flank(.37+.329*t,.53,0));
      tail([[.72,.12,0],[.818,.225,0],[.821,.12,.01],[.884,.136,0],[.829,.045,0],[.711,.041,0]]);
      break;
    case "feniks":
      for (const sign of bilateral) {
        sail(.226,.703,[[.134,.126*sign,0],[.214,.226*sign,0],[.363,.255*sign,0],
          [.313,.209*sign,-.01],[.438,.218*sign,.012],[.361,.153*sign,0],[.467,.149*sign,0],[.383,.07*sign,0]],sign);
      }
      for (let i = -3; i <= 3; i++) {
        const k = i/3, end = .894-.092*Math.abs(k) - (i%2 ? .014 : 0);
        const y = .042 + k*.219, z = .03*Math.sin(i*3.6);
        m.web([.42,.048+k*.024,0],[.427,.024+k*.024,0],[[.507,.09+.053*k,z],
          [.651,.119+.124*k,z+.012],[end,y+.043*Math.sin(i),z],[.677,.019+.118*k,z-.015],
          [.51,-.004+.047*k,z]],i%2 ? fin : flank,fringe,.012);
      }
      break;
  }
  return m.finish();
}
