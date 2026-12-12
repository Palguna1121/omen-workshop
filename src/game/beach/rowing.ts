import { Euler, MathUtils, Quaternion, Vector3 } from "three";

// Boat-local metres. The shaft is authored along +X from its brass collar,
// not its centre. No world-space offsets are needed during roll or pitch.
export const rowSeat = { x: 0, y: .635, z: .19 } as const;
export const oarLock = { x: .776, y: .68, z: .02 } as const;
export const gripDistance = .57;
export const bladeDistance = 1.69;

function makeOar(side: -1 | 1) {
  return {
    side, pivot: new Vector3(side*oarLock.x, oarLock.y, oarLock.z),
    angles: new Euler(0, 0, 0, "YZX"), rotation: new Quaternion(),
    grip: new Vector3(), blade: new Vector3(), power: 0, pull: 0, splash: 0,
  };
}
export type OarPose = ReturnType<typeof makeOar>;

function pose(oar: OarPose, phase: number, stowed: number) {
  // In the water the blade travels aft, then turns edge-on to recover.
  // Reversing swaps the sweep, not the immersion, so the return stays dry.
  const wet = Math.sin(phase), strength = Math.abs(oar.power);
  const pull = -Math.cos(phase)*oar.power;
  // In Omen's actual seated clip the shorter arm reaches 30 cm. Offset
  // the arc slightly so handles clear his sleeves at the close end too.
  const sweep = MathUtils.lerp(.25*pull + .04*strength, 1.516, stowed);
  // Even a short analogue stroke has to touch the water. Gain controls
  // travel/force, not just height, or a gentle paddle would only sweep air.
  const load = MathUtils.smoothstep(strength,0,.24);
  const dip = (1-stowed)*(.301 + .108*load + .137*wet*(.62*load+.38*strength));
  const feather = MathUtils.lerp(1.31*(1-MathUtils.smoothstep(wet,-.4,.28)*load), 1.53, stowed);
  const yaw = oar.side === 1 ? -sweep : Math.PI + sweep;
  // YZX applies feathering around the local shaft before dipping and yaw.
  oar.rotation.setFromEuler(oar.angles.set(oar.side*feather,yaw,-dip,"YZX"));
  oar.grip.set(-gripDistance,0,0).applyQuaternion(oar.rotation).add(oar.pivot);
  oar.blade.set(bladeDistance,0,0).applyQuaternion(oar.rotation).add(oar.pivot);
  oar.pull = pull * (1-stowed);
  oar.splash = MathUtils.smoothstep(-oar.blade.y,0,.13) * strength * Math.max(0,wet);
}

export function makeRowRig(stowed = true) {
  const left = makeOar(-1), right = makeOar(1);
  pose(left,0,Number(stowed));
  pose(right,0,Number(stowed));
  return { left, right, stowed: Number(stowed), phase: 0, pull: 0 };
}
export type RowRig = ReturnType<typeof makeRowRig>;

function ease(current: number, target: number, rate: number, dt: number) {
  const value = MathUtils.damp(current,target,rate,dt);
  return Math.abs(value-target)<.0005 ? target : value;
}

/** Advance ONCE per simulation tick. Hand IK, meshes and water read the
 * same values. Signed drive = forward; signed steering = turn toward port. */
export function stepRowRig(rig: RowRig, dt: number, drive: number, steering: number, stow = false) {
  if (!(dt > 0)) return;
  const forward = stow ? 0 : MathUtils.clamp(drive,-1,1) * (drive < 0 ? .71 : 1);
  const turn = stow ? 0 : MathUtils.clamp(steering,-1,1)*.77;
  rig.stowed = ease(rig.stowed,Number(stow),12,dt);
  rig.left.power = ease(rig.left.power,MathUtils.clamp(forward-turn,-1,1),12,dt);
  rig.right.power = ease(rig.right.power,MathUtils.clamp(forward+turn,-1,1),12,dt);
  const effort = Math.max(Math.abs(rig.left.power),Math.abs(rig.right.power));
  if (effort > 0) rig.phase = (rig.phase + dt*(3.6 + 2.08*effort)) % (2*Math.PI);
  pose(rig.left,rig.phase,rig.stowed);
  pose(rig.right,rig.phase,rig.stowed);
  rig.pull = (rig.left.pull+rig.right.pull)*.5;
}
