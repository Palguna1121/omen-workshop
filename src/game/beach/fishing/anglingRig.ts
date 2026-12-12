import { Euler, MathUtils, Matrix4, Quaternion, Vector3, type Object3D } from "three";
import { boatPickupDuration, durations } from "./angling";
import { isBoatFishingSpot } from "../spots";
import type { FishingPose } from "./pose";

const smooth = (x: number, a = 0, b = 1) => MathUtils.smootherstep(x, a, b);
const { sin, cos, max, min } = Math;
export const waterLevel = -0.328;
export const reelHeight = -0.092, rodLength = 1.62;

// With the seat at (0, .32, .19) and Omen facing down the bow, the
// butt sits in the starboard cradle at boat-local (.44, .677, .227).
const rack = new Vector3(-.417, .465, .176);
const stowedAxis = new Vector3(.108, sin(.47), cos(.47)).normalize();

// Two-link IK in the actor's local metre space. The skinned GLB has short
// upper/lower arms and a large hood: never scale a limb to fake extra reach.
function bind(model: Object3D) {
  const joints = new Map<string, Object3D>();
  model.traverse(b => joints.set(b.name.replace(/^mixamorig:?/, ""), b));
  const inverse = new Matrix4(), parent = new Matrix4();
  const q = new Quaternion(), rot = new Euler();
  const direction = new Vector3(), original = new Vector3();
  const shoulder = new Vector3(), elbow = new Vector3(), wrist = new Vector3();
  const aim = new Vector3(), pole = new Vector3(), axis = new Vector3();
  const changed = ["Spine1", "Spine2", "Head", "RightArm", "RightForeArm", "RightHand",
    "LeftArm", "LeftForeArm", "LeftHand"].flatMap(name => {
    const joint = joints.get(name);
    return joint ? [{ joint, base: joint.quaternion.clone(), applied: joint.quaternion.clone() }] : [];
  });
  const local = (node: Object3D, out: Vector3) =>
    out.setFromMatrixPosition(node.matrixWorld).applyMatrix4(inverse);
  function tilt(name: string, pitch: number, turn: number, roll: number) {
    const bone = joints.get(name);
    if (bone) bone.quaternion.multiply(q.setFromEuler(rot.set(roll, turn, -pitch, "YXZ")));
  }

  function arm(side: "Left" | "Right", sign: number) {
    const upper = joints.get(side + "Arm");
    const forearm = joints.get(side + "ForeArm");
    const hand = joints.get(side + "Hand");
    const palm = joints.get(side + "HandMiddle1");
    return (frame: Object3D, target: Vector3, facing: Vector3, grip: Vector3,
      contact?: Vector3, weight = 0) => {
      if (!upper || !forearm || !hand || !palm) {
        grip.copy(target).addScaledVector(facing, 0.102);
        return;
      }
      local(upper, shoulder);
      local(forearm, elbow);
      local(hand, wrist);
      const a = shoulder.distanceTo(elbow), b = elbow.distanceTo(wrist);
      if (contact && weight > 0) {
        // Invert the actual wrist→palm transform for a prescribed contact.
        // The shaft stays on the rack until the right hand has reached it.
        const handLength = local(palm, aim).distanceTo(wrist) * 0.84;
        aim.copy(contact);
        aim.x += sign * .018;
        // If the moving crank is at the edge of the arm's reach, extend
        // the wrist towards it before the two-link solve, never the bones.
        axis.subVectors(aim, shoulder);
        const d = axis.length();
        if (d > 1e-6 && handLength > 1e-6) {
          axis.normalize();
          const dot = axis.dot(facing);
          const required = min(1, (d*d + handLength*handLength - (a+b-.002)**2) / (2*d*handLength));
          if (required > dot) {
            direction.copy(facing).addScaledVector(axis, -dot).normalize();
            direction.multiplyScalar(Math.sqrt(max(0, 1-required**2))).addScaledVector(axis, required);
            facing.lerp(direction, weight).normalize();
          }
        }
        target.lerp(aim.addScaledVector(facing, -handLength), weight);
      }
      axis.subVectors(target, shoulder);
      const reach = MathUtils.clamp(axis.length(), Math.abs(a - b) + 0.002, a + b - 0.002);
      axis.normalize();
      pole.set(sign * 0.84, -0.86, -0.36).projectOnPlane(axis).normalize();
      const along = (reach * reach + a * a - b * b) / (2 * reach);
      const depth = Math.sqrt(max(0, a * a - along * along));
      elbow.copy(shoulder).addScaledVector(axis, along).addScaledVector(pole, depth);
      wrist.copy(shoulder).addScaledVector(axis, reach);
      // Compose with the mixer's rest rotation, rather than imposing a global
      // wrist axis on mirrored, differently rolled Mixamo joints.
      function point(joint: Object3D, child: Object3D, goal: Vector3) {
        parent.copy(joint.parent!.matrixWorld).invert();
        direction.copy(goal).applyMatrix4(frame.matrixWorld).applyMatrix4(parent).sub(joint.position).normalize();
        original.copy(child.position).normalize().applyQuaternion(joint.quaternion);
        joint.quaternion.premultiply(q.setFromUnitVectors(original, direction));
        joint.updateWorldMatrix(false, false);
      }
      point(upper, forearm, elbow);
      point(forearm, hand, wrist);
      point(hand, palm, aim.copy(wrist).add(facing));
      palm.updateWorldMatrix(false, false);
      local(palm, grip).lerp(wrist, 0.16);
      grip.x -= sign * 0.018;
    };
  }

  return {
    right: arm("Right", -1), left: arm("Left", 1),
    prepare(frame: Object3D, lean: number, twist: number, look: number) {
      for (const { joint, base, applied } of changed) {
        // AnimationMixer can skip unchanged tracks. Restore before applying
        // an additive pose so it cannot accumulate over repeated frames.
        if (joint.quaternion.equals(applied)) joint.quaternion.copy(base);
        else base.copy(joint.quaternion);
      }
      tilt("Spine1", lean * 0.6, twist * 0.45, -twist * 0.18);
      tilt("Spine2", lean * 0.4, twist * 0.55, -twist * 0.11);
      tilt("Head", look, -0.12 - twist * 0.4, twist * 0.12);
      frame.updateWorldMatrix(true, false);
      model.updateWorldMatrix(true, true);
      inverse.copy(frame.matrixWorld).invert();
    },
    finish(reach: number, assist: number) {
      for (const { joint, applied, base } of changed) {
        const weight = joint.name.includes("Left") ? assist : reach;
        if (weight < 1) joint.quaternion.slerp(base, 1 - weight);
        applied.copy(joint.quaternion);
      }
    },
    restore() {
      for (const { joint, base, applied } of changed) if (joint.quaternion.equals(applied)) joint.quaternion.copy(base);
    },
  };
}

export class AnglingRig {
  private readonly bones;
  private readonly wrist = new Vector3();
  private readonly facing = new Vector3();
  private readonly temp = new Vector3();
  private readonly basis = new Matrix4();
  readonly reel = new Vector3();
  private readonly side = new Vector3();
  private readonly up = new Vector3();
  private readonly forward = new Vector3();
  private time = 0;
  private strength = 0;
  private tension = 0;
  private lastPhase: FishingPose["phase"] = "ready";
  private age = 0;
  private approach: "rack" | "lower" | "retry" = "rack";
  readonly grip = new Vector3();
  readonly palm = new Vector3();
  readonly rotation = new Quaternion();
  readonly tip = new Vector3();
  readonly bobber = new Vector3();
  readonly bait = new Vector3();
  readonly fish = new Vector3();
  readonly ripple = new Vector3();
  readonly landingStart = new Vector3();
  crank = 0;
  bend = 0;
  slack = 0;
  splash = -1;
  showWater = false;
  showFish = false;
  showBait = false;
  fishAngle = 0;
  fishScale = 0;
  readonly length = rodLength;

  constructor(model: Object3D, private readonly aboard = false) { this.bones = bind(model); }

  update(root: Object3D, pose: FishingPose, delta: number, reduced: boolean, surface?: (x: number, z: number) => number) {
    const { phase, elapsed, line, progress, target } = pose;
    const seated = this.aboard || isBoatFishingSpot(pose.spot);
    const dt = pose.paused ? 0 : min(0.075, delta);
    if (phase !== this.lastPhase) {
      if (phase === "baiting") {
        this.approach = this.lastPhase === "ready" ? "rack" : this.lastPhase === "caught" ? "lower" : "retry";
      }
      this.age = 0;
      this.lastPhase = phase;
      this.landingStart.copy(this.bobber);
    }
    this.age += dt;
    this.time += dt;
    const t = this.time;
    const jiggle = reduced ? 0 : sin(t * 2.5);
    // Only the first throw takes the rod off its bracket. A second throw
    // starts where the previous catch or lost line left the hands.
    const prep = seated && phase === "baiting";
    const retrieving = seated && (phase === "ready" || (prep && this.approach === "rack"));
    const pickup = prep ? min(1, elapsed / boatPickupDuration) : 0;
    const take = retrieving ? smooth(pickup, .01, .46) : 1;
    const carry = retrieving ? smooth(pickup, .47, 1) : 1;
    const lower = prep && this.approach === "lower" ? 1 - smooth(pickup, .01, .87) : 0;
    const arc = sin(Math.PI * carry);
    const seat = seated ? .177 : 0;
    const fitting = phase === "baiting" ? max(0, elapsed - (seated ? boatPickupDuration : 0)) / durations.baiting : 0;
    const cast = phase === "casting" ? elapsed / durations.casting : 0;
    const landed = phase === "landing" || phase === "caught";
    const landing = phase === "landing" ? elapsed / durations.landing : Number(phase === "caught");
    const lift = max(lower, smooth(landing, 0.02, 0.62));
    const fighting = phase === "reeling";
    const bite = phase === "bite";
    const loose = phase === "lost" || phase === "missed";
    const setHook = fighting ? sin(Math.PI * smooth(elapsed, 0, 0.43)) : 0;
    const fit = smooth(fitting, 0.04, 0.45) - smooth(fitting, 0.73, 1);
    const back = smooth(cast, 0, 0.36) - smooth(cast, 0.36, 0.59);
    const follow = smooth(cast, 0.38, 0.62) - smooth(cast, 0.62, 1);
    this.strength = MathUtils.damp(this.strength, Number(fighting && pose.pulling), 11, dt);
    const load = fighting ? (0.19 + 0.36 * this.strength + 0.35 * line) * smooth(elapsed, 0, 0.11) : 0;
    const tension = this.tension = MathUtils.damp(this.tension, load, 15, dt);
    const wobble = bite ? sin(elapsed * 24) * 0.065 : fighting ? sin(elapsed * 13) * 0.026 : 0;
    const snap = loose ? sin(smooth(this.age, 0, 0.45) * Math.PI) : 0;
    const reach = back * 0.91 + setHook * 0.78 + lift * 0.56 + tension * 0.31;
    const lean = 0.055 + fit * 0.19 - reach * 0.25 + follow * 0.23 + snap * 0.14;
    const glance = take * (1 - carry);
    this.bones.prepare(root, lean * (seated ? .83 : 1) + glance*.065,
      0.09 + 0.36 * back - 0.19 * follow + 0.09 * tension + .32 * glance,
      0.064 + fit * 0.23 - lift * 0.12 - 0.045 * reach + jiggle * 0.012 + .19 * glance);

    this.wrist.set(-0.14 - 0.22 * reach - 0.033 * lift, 0.69 + reach * 0.285 + fit * 0.066 - follow * 0.044 + jiggle * 0.009,
      0.171 + follow * 0.076 - back * 0.095 - lift * 0.034);
    this.wrist.y += .086 * arc - seat;
    if (seated) {
      this.wrist.x += .045 * tension;
      // Draw the handle over the lap under load, keeping the off-hand on
      // the far side of the crank even at maximum extension.
      this.wrist.z += .005 + .018 * fit - .062 * tension - .051 * smooth(tension, 0, .19);
    }
    this.facing.set(-0.035 - reach * 0.21 - .84 * (1 - carry), 0.26*carry + reach * 0.52, 1).normalize();
    this.bones.right(root, this.wrist, this.facing, this.grip, rack, 1 - carry);
    if (carry === 0) this.grip.copy(rack);
    const pitch = 0.39 + 1.56 * back - 0.42 * follow + 0.89 * setHook + 0.77 * lift + 0.52 * tension
      + 0.21 * fit + 0.25 * snap + 0.023 * jiggle + wobble + .23 * arc + (seated ? .19 * follow : 0);
    this.forward.set(-0.19 - 0.54 * back - 0.21 * lift - 0.19 * setHook + (target - 0.5) * 0.34, sin(pitch), cos(pitch)).normalize();
    if (carry < 1) this.forward.lerp(stowedAxis, 1 - carry).normalize();
    this.side.set(1, 0, 0).projectOnPlane(this.forward).normalize();
    this.up.crossVectors(this.forward, this.side);
    this.rotation.setFromRotationMatrix(this.basis.makeBasis(this.side, this.up, this.forward));
    this.bend = 0.08 + 0.235 * follow + 0.36 * tension + 0.31 * setHook + 0.08 * lift + (bite ? 0.23 + wobble : 0);
    this.bend *= .43 + .57 * carry;
    this.tip.set(0, -this.bend, this.length).applyQuaternion(this.rotation).add(this.grip);
    this.crank += dt * (this.strength * 13 + (fighting ? 0.8 : 0));
    this.reel.set(0.137, reelHeight + cos(this.crank) * 0.047, sin(this.crank) * 0.047).applyQuaternion(this.rotation).add(this.grip);

    // Right palm is the physical anchor. The left hand fetches bait, seats it
    // near the hook, leaves the crank on the backswing and follows it under load.
    const reachPocket = smooth(fitting, 0, 0.21) - smooth(fitting, 0.24, 0.64);
    const reachHook = smooth(fitting, 0.22, 0.61) - smooth(fitting, 0.74, 1);
    const free = min(1, back * 1.7 + setHook * 0.8 + follow * 0.74 + lift);
    this.wrist.copy(this.reel).add(this.temp.set(0.074, -0.028, -0.068));
    this.wrist.lerp(this.temp.set(seated ? .326 : .24, .56 - seat, seated ? .093 : .015), reachPocket);
    this.wrist.lerp(this.temp.set(0.076, .76 - seat, seated ? .251 : .191), reachHook);
    this.wrist.lerp(this.temp.set(0.287, 0.645 + 0.11 * lift - seat, 0.14 - 0.22 * follow), free);
    this.facing.set(-0.58, 0.3, 0.74).normalize();
    const winding = seated ? carry * (1 - free) * (1 - reachPocket) * (1 - reachHook) : 0;
    this.bones.left(root, this.wrist, this.facing, this.palm, this.reel, winding);
    this.bones.finish(take, carry);

    // Offshore the floating tackle samples the same world-space wave as
    // the skiff, not the tide under Omen's boots.
    const waterAt = (p: Vector3) => {
      if (!surface) return waterLevel;
      const e = root.matrixWorld.elements;
      const x = e[0]*p.x + e[8]*p.z + e[12], z = e[2]*p.x + e[10]*p.z + e[14];
      const offset = e[1]*p.x + e[9]*p.z + e[13];
      let y = (surface(x,z) - offset) / e[5];
      // When the hull rolls, changing local height moves the point in XZ
      // too. Refine at its actual projected location, never under the seat.
      if (Math.abs(e[4]) + Math.abs(e[6]) > .001) {
        for (let i = 0; i < 2; i++) y = (surface(x + e[4]*y,z + e[6]*y) - offset) / e[5];
      }
      return y;
    };
    const wave = reduced ? 0 : 0.021 * sin(t * 4.8);
    this.bobber.set(-1 + 0.04 * jiggle, waterLevel + 0.054 + wave, 4.2);
    if (bite) this.bobber.y -= 0.074 + wobble;
    if (fighting) {
      this.bobber.x += (target - 0.5) * 2.23 + 0.05 * jiggle;
      this.bobber.z -= smooth(progress, 0.22, 1) * 1.75;
      this.bobber.y += 0.043 * sin(elapsed * 16);
    }
    this.bobber.y += waterAt(this.bobber)-waterLevel;
    this.ripple.copy(this.bobber);
    this.ripple.y = waterAt(this.ripple) + 0.018;

    const flight = smooth(cast, 0.49, 1);
    const lineOut = phase === "waiting" || bite || fighting || landed;
    this.showWater = lineOut && landing < 0.44;
    this.splash = phase === "waiting" || bite || phase === "landing" ? elapsed : -1;
    this.showBait = (phase === "baiting" && (!seated || fitting > .12)) || phase === "casting";
    this.showFish = lineOut;
    this.slack = 0.32;
    if (!lineOut) {
      this.temp.copy(this.grip).addScaledVector(this.side, 0.13).addScaledVector(this.forward, 0.28);
      this.temp.y -= 0.14;
      if (carry < 1) {
        this.temp.addScaledVector(this.forward, .22 * (1 - carry)).addScaledVector(this.side, -.11 * (1 - carry));
        this.slack *= .45 + .55 * carry;
      }
      if (fitting) {
        this.temp.lerp(this.palm, reachHook);
        this.temp.y += reachHook * 0.08;
      }
      if (cast) {
        const wind = smooth(cast, 0, 0.36);
        this.temp.lerp(this.tip, wind);
        this.temp.y -= (0.53 + 0.32 * back) * wind;
        this.temp.z -= 0.48 * wind * (1 - flight);
      }
      this.bobber.lerp(this.temp, 1 - flight);
      this.bobber.y += sin(Math.PI * flight) * (seated ? 1.16 : .92);
      this.slack -= 0.25 * flight;
      if (seated && (lower || loose || (prep && this.approach === "retry"))) {
        const retrieve = lower || (1 - smooth(this.age, 0, .51));
        this.bobber.lerp(this.landingStart, retrieve);
        this.bobber.y += sin(Math.PI * retrieve) * .32;
        this.slack *= 1 - .86 * retrieve;
      }
    } else {
      this.slack = fighting || bite ? 0.028 : 0.082;
    }
    this.bait.copy(this.bobber);
    this.bait.y -= 0.09;
    if (fitting) this.bait.lerp(this.palm, 1 - smooth(fitting, 0.54, 0.72));

    if (landed) {
      const fly = smooth(landing, 0, 0.91);
      this.ripple.copy(this.landingStart);
      this.ripple.y = waterAt(this.ripple) + 0.018;
      this.bobber.copy(this.landingStart).lerp(this.temp.set(-0.91 + 0.06 * jiggle, 1.29 + wave - seat, 0.90), fly);
      this.bobber.y += sin(fly * Math.PI) * 0.46;
      this.slack = 0.034;
    }
    this.fish.copy(this.bobber);
    if (landed) {
      this.fishAngle = -smooth(landing, 0, 0.87) * Math.PI / 2 + (reduced ? 0 : 0.27 * sin(t * 9));
      this.fish.y -= 0.14;
      this.fishScale = 0.76 + (pose.fish?.tier ?? 0) * 0.092;
    } else {
      this.fishScale = 0.66;
      this.fishAngle = 0;
      if (!fighting && !bite) this.fish.z += 0.56 + 0.37 * sin(t * 3.2);
      this.fish.x += sin(t * 5.34) * 0.112;
      this.fish.y = waterAt(this.fish) + 0.012;
    }
  }

  restore() { this.bones.restore(); }
}
