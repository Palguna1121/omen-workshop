import { Uint8BufferAttribute } from "three";
import { ShopMesh, type P } from "./shopMesh";
import { joint, type Joint } from "./ranuPose";

// All shop geometry keeps its original indices, normals and baked colours.
// Two bytes per vertex: joint ID, plus a soft cuff blend. Untagged kiosk
// boards, jars, display rods and the grounded legs all use the identity.
export class KioskMesh extends ShopMesh {
  private readonly ranges: [number, Joint, number][] = [];

  begin(part: Joint) {
    this.ranges.push([this.xyz.length / 3, part, 255]);
  }

  // Equal weights around each ring preserve its cross-section as the
  // elbow bends. The last ring of a sleeve and its cuff tilt together.
  arm(part: Joint, color: string, path: P[], radii: number[], weights: number[]) {
    const segments = 10;
    for (let i = 0; i < path.length; i++) {
      this.ranges.push([this.xyz.length / 3 + segments * i, part, Math.round(weights[i] * 255)]);
    }
    this.tube(color, path, radii, segments);
  }

  override finish(center: number) {
    const geometry = super.finish(center);
    const count = geometry.attributes.position.count;
    const ids = new Uint8Array(count * 2);
    for (let i = 0; i < this.ranges.length; i++) {
      const [start, part, weight] = this.ranges[i];
      const end = this.ranges[i+1]?.[0] ?? count;
      for (let v = start; v < end; v++) {
        ids[v*2] = part;
        ids[v*2+1] = weight;
      }
    }
    geometry.setAttribute("ranuSkin", new Uint8BufferAttribute(ids, 2));
    return geometry;
  }
}

const skin = "#cb825b", warm = "#df9668", shadow = "#9b513d";
const silver = "#e9e0c3", grey = "#a7a89d";
const brass = "#e2a95d", coat = "#237475", apron = "#ad613a";
const sides = [-1, 1];

/** Pak Ranu faces +Z. Lengths in metres; hands and wrists rest on the 1 m counter. */
export function addRanu(m: KioskMesh) {
  // Rolled indigo sleeves, worn waxed apron, brass fasteners.
  m.profile("#253946", 0, 0, [[.08,.19,.12],[.87,.224,.145]], 10);
  m.begin(joint.chest);
  m.profile(coat, 0, .048, [
    [.87,.231,.17,0,"#164f57"], [1.11,.253,.193], [1.29,.265,.169,.019],
    [1.408,.285,.15,.026], [1.473,.214,.114,.037], [1.501,.092,.078,.056],
  ], 16);
  m.profile("#af6549", 0, .112, [[1.388,.094,.101],[1.58,.089,.088]]);
  m.patch(apron, [-.208,.95,.261],[.208,.95,.261],[.149,1.295,.241],[-.149,1.295,.241]);
  m.patch("#c07a4b",[-.097,1.056,.265],[.097,1.056,.265],[.097,1.173,.257],[-.097,1.173,.257]);
  m.tube("#e4aa6d",[[-.09,1.165,.261],[.09,1.165,.261]],.0035,4);
  m.tube("#663830",[[-.049,1.17,.256],[-.031,1.235,.253]],.009,6);
  m.oval(brass,[-.032,1.234,.254],[.011,.012,.011],6,3);
  for (const s of sides) {
    m.begin(joint.chest);
    m.patch("#328d88", [.015*s,1.366,.245],[.167*s,1.416,.218],[.1*s,1.503,.16]);
    m.tube("#66392d",[[.178*s,1.465,.178],[.166*s,1.433,.204],[.126*s,1.267,.249]],.025,6);
    m.oval(brass,[.127*s,1.277,.271],[.015,.016,.006],8,4);
    const arm = s < 0 ? joint.waveArm : joint.reachArm;
    m.arm(arm,coat,[[.169*s,1.373,.089],[.249*s,1.372,.093],[.303*s,1.306,.133],[.342*s,1.162,.194]],
      [.086,.102,.099,.079],[0,.02,.08,.22]);
    m.arm(arm,"#3f9390",[[.329*s,1.225,.175],[.349*s,1.169,.198],[.346*s,1.151,.215]], [.089,.096,.083],[.22,.22,.22]);
    m.arm(arm,skin,[[.345*s,1.178,.201],[.35*s,1.106,.242],[.331*s,1.074,.331],[.254*s,1.055,.552]],
      [.074,.078,.07,.05],[.22,.44,.75,1]);
    if (s === 1) {
      m.tube("#553238",[[.287,1.061,.46],[.274,1.059,.496]],.06,10);
      m.oval(brass,[.281,1.119,.478],[.024,.011,.025],10,4);
      m.oval("#163e44",[.281,1.129,.478],[.018,.005,.018],10,3);
    }
    m.begin(s < 0 ? joint.waveHand : joint.reachHand);
    m.oval(warm,[s*.245,1.047,.593],[.071,.048,.087],10,5);
    for (let finger=0; finger<4; finger++) {
      const x = .201 + .029 * finger;
      const end = .73 - .014 * (finger-1)**2;
      m.tube(skin,[[s*x,1.058,.618],[s*(x-.007),1.055,.671],[s*(x-.013),1.028,end],[s*(x-.013),1.011,end+.006]],
        [.019,.017,.015,.011],7);
      m.oval("#e3a77d",[s*(x-.013),1.032,end+.008],[.009,.01,.007],6,3);
    }
    m.tube(warm,[[s*.211,1.045,.557],[s*.172,1.031,.604],[s*.146,1.022,.654]], [.034,.024,.018],8);
  }
  m.begin(joint.head);
  portrait(m);
  strawHat(m);
}

function portrait(m: KioskMesh) {
  // Broad temples, cheekbones and narrow jaw, with a shaded brow under the brim.
  m.profile(skin, 0, .122, [
    [1.513,.067,.069,.048], [1.557,.117,.116,.022], [1.624,.141,.143,.014],
    [1.687,.153,.157,.006,warm], [1.724,.149,.153,.003], [1.765,.157,.162,-.003],
    [1.832,.146,.149,-.004,"#ae674a"], [1.898,.113,.111,-.006,"#814d40"],
  ], 24);
  // The crescent of silver hair runs behind the ears, not across the face.
  m.profile(grey,0,.052,[[1.56,.085,.08],[1.69,.154,.139],[1.804,.171,.148],[1.879,.143,.123]],16);
  m.profile("#c4bfae",0,.181,[
    [1.441,.032,.031,.043,grey], [1.463,.082,.065,.038], [1.52,.122,.102,.022,silver],
    [1.578,.146,.103,.006], [1.632,.143,.088,-.004,grey],
  ],18);
  for (let i=-4;i<=4;i++) {
    const x=i*.023;
    const d = Math.abs(i)/4;
    m.tube(i%2 ? "#ccc8b5" : silver,[[x,1.568,.298-d*d*.027],[x*.91,1.512,.299-d*d*.037],[x*.78,1.44+d*.031,.247]],
      [.015,.018,.003],6);
  }
  m.begin(joint.smile);
  m.oval("#69342d",[0,1.595,.282],[.072,.025,.017],14,4);
  m.tube("#995046",[[-.062,1.602,.29],[-.029,1.584,.301],[0,1.581,.304],[.029,1.584,.301],[.062,1.602,.29]],.007,6);
  for (const s of sides) {
    m.begin(joint.head);
    m.oval(skin,[s*.153,1.691,.127],[.033,.056,.036]);
    m.oval(shadow,[s*.162,1.694,.154],[.018,.032,.016],8,4);
    m.tube(silver,[[s*.147,1.813,.142],[s*.148,1.741,.171],[s*.141,1.65,.173],[s*.121,1.593,.178]],
      [.022,.018,.016,.021],7);
    // Smile lines continue outward from the eye, following the cheek.
    m.oval("#ce7654",[s*.09,1.673,.237],[.042,.027,.023],10,4);
    m.tube(shadow,[[s*.084,1.691,.264],[s*.1,1.698,.251],[s*.118,1.704,.233]], [.001,.003,.001],5);
    m.tube("#b46547",[[s*.042,1.657,.28],[s*.069,1.638,.269],[s*.081,1.617,.258]], [.002,.004,.001],5);
    const eye = s*.061;
    m.begin(joint.eye);
    m.oval("#633b32",[eye,1.722,.265],[.041,.022,.017],12,5);
    m.oval("#ffecca",[eye,1.718,.269],[.035,.016,.016],12,5);
    m.begin(joint.iris);
    m.oval("#4e3027",[eye,1.72,.283],[.016,.017,.006],12,5);
    m.oval("#1f2026",[eye,1.719,.288],[.010,.012,.004],9,4);
    m.oval("#fff5d7",[eye-.004,1.725,.292],[.004,.004,.002],7,3);
    m.begin(joint.brow);
    m.tube(grey,[[s*.019,1.759,.277],[s*.052,1.777,.277],[s*.088,1.774,.256],[s*.119,1.751,.232]],
      [.009,.015,.014,.003],7);
    m.tube(silver,[[s*.018,1.763,.28],[s*.054,1.783,.281],[s*.092,1.777,.257],[s*.115,1.76,.239]],
      [.005,.009,.007,.002],6);
    m.begin(joint.head);
    // Rounded reading glasses, curved temples resting just above the ears.
    const rim: P[] = [];
    for (let i=0; i<=24; i++) {
      const a = Math.PI * i / 12;
      rim.push([s*(.067+.052*Math.cos(a)),1.709+.044*Math.sin(a),.296-.009*Math.cos(a)]);
    }
    m.tube("#683e2c",rim,.0057,6);
    m.tube(brass,rim.slice(3,11).map(([x,y,z]): P => [x,y,z+.004]),.0027,5);
    m.tube("#674634",[[s*.117,1.717,.287],[s*.16,1.72,.236],[s*.17,1.742,.12]],.004,6);
    m.oval(brass,[s*.121,1.717,.288],[.007,.007,.007],6,3);
    // Layered white moustache: tuck the roots under the nose.
    m.tube("#c1bcab",[[s*.006,1.639,.295],[s*.038,1.628,.294],[s*.076,1.608,.27],[s*.104,1.606,.246]],
      [.019,.024,.019,.003],8);
    m.tube(silver,[[s*.005,1.645,.307],[s*.034,1.637,.309],[s*.069,1.621,.292],[s*.102,1.611,.259]],
      [.012,.016,.012,.002],7);
  }
  m.profile(warm,0,.267,[
    [1.643,.018,.019,.024,shadow],[1.656,.041,.03,.033,skin],[1.676,.037,.036,.036],
    [1.696,.024,.03,.025],[1.752,.016,.021,.004],
  ],14);
  for (const s of sides) {
    m.oval(skin,[s*.032,1.66,.297],[.019,.013,.021],9,4);
    m.oval("#7d4135",[s*.027,1.651,.312],[.008,.004,.006],7,3);
  }
  m.tube(brass,[[-.016,1.721,.302],[0,1.729,.311],[.016,1.721,.302]],.004,6);
}

function strawHat(m: ShopMesh) {
  // Shallow, rolled straw brim, sun-bleached crown and an old float in the band.
  m.profile("#c18a46",0,.113,[
    [1.83,.164,.188,0,"#78502e"],[1.839,.295,.268,0,"#9b6231"],
    [1.853,.301,.272,0,"#f1bd65"],[1.861,.295,.269],[1.876,.19,.193],
    [1.989,.157,.165,0,"#e4b159"],[2.011,.13,.13,0,"#f9cb78"],[2.014,.096,.101,0,"#ab733d"],
  ],24);
  m.profile("#145456",0,.113,[[1.874,.196,.198],[1.921,.183,.186,0,"#36867c"]],24);
  for (let j=0; j<4; j++) {
    const y = 1.931 + j*.016, r=.177 - j*.0045;
    m.profile(j%2 ? "#c08b49" : "#d99c52",0,.113,[[y,r,r+.008],[y+.004,r-.001,r+.007]],18);
  }
  m.tube("#eec47c",[[.09,1.878,.286],[.148,1.962,.242]],.004,5);
  m.oval("#e25636",[.132,1.941,.257],[.017,.023,.017],8,4);
  m.oval("#fff1c9",[.118,1.92,.267],[.014,.016,.014],8,4);
}
