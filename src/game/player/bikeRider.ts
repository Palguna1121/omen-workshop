import { MathUtils, Matrix4, Quaternion, Vector3, type AnimationAction, type Object3D } from "three";
import { bikeSeat, forkZ, handle } from "./bike";

// Work in the local frame above the unmodified 1.65 m GLB. A single +Z pose
// covers steering, lean and mount transitions without touching the source asset.
export function steeringGrip(out: Vector3, sign:number, turn:number) {
  const z=handle.z-forkZ, x=sign*handle.x;
  return out.set(x*Math.cos(turn)+z*Math.sin(turn),handle.y-bikeSeat.base,
    forkZ+z*Math.cos(turn)-x*Math.sin(turn)-bikeSeat.z);
}

export function bindRider(model: Object3D) {
  const bones = new Map<string,Object3D>();
  model.traverse(b=>bones.set(b.name.replace(/^mixamorig:?/,""),b));
  const inverse=new Matrix4(), parent=new Matrix4(), q=new Quaternion();
  const reach=new Vector3(), pole=new Vector3(), aim=new Vector3(), source=new Vector3();
  const root=new Vector3(), joint=new Vector3(), tip=new Vector3(), target=new Vector3(), end=new Vector3();
  const saved: {bone:Object3D;base:Quaternion;last:Quaternion}[]=[];
  const point = (node:Object3D,out:Vector3) => out.setFromMatrixPosition(node.matrixWorld).applyMatrix4(inverse);
  function limb(name:"Right"|"Left", arm:boolean) {
    const sign=name==="Left"?1:-1;
    const upper=bones.get(name+(arm?"Arm":"UpLeg"));
    const lower=bones.get(name+(arm?"ForeArm":"Leg"));
    const hand=bones.get(name+(arm?"Hand":"Foot"));
    const finger=bones.get(name+(arm?"HandMiddle1":"ToeBase"));
    if (!upper || !lower || !hand || !finger) return;
    for(const bone of [upper,lower,hand]) saved.push({bone,base:bone.quaternion.clone(),last:bone.quaternion.clone()});
    const direction=arm ? new Vector3(sign*.08,.083,1).normalize() : new Vector3(sign*.114,-.624,.792).normalize();
    const aimAt = (frame:Object3D,bone:Object3D,child:Object3D,goal:Vector3,blend:number) => {
      parent.copy(bone.parent!.matrixWorld).invert();
      aim.copy(goal).applyMatrix4(frame.matrixWorld).applyMatrix4(parent).sub(bone.position).normalize();
      source.copy(child.position).normalize().applyQuaternion(bone.quaternion);
      q.setFromUnitVectors(source,aim).multiply(bone.quaternion);
      bone.quaternion.slerp(q,blend);
      bone.updateWorldMatrix(false,false);
    };
    return (frame:Object3D, turn:number, blend:number) => {
      point(upper,root); point(lower,joint); point(hand,tip);
      const a=root.distanceTo(joint),b=joint.distanceTo(tip);
      // The asymmetrical gloves have different lengths. Fit the grip to
      // each palm midpoint rather than assuming identical wrist offsets.
      if(arm) steeringGrip(target,sign,turn).addScaledVector(direction,-.5*point(finger,end).distanceTo(tip));
      else target.set(sign*.226,.078,.153);
      reach.subVectors(target,root);
      const r=MathUtils.clamp(reach.length(),Math.abs(a-b)+.001,a+b-.001);
      reach.normalize();
      if(arm) pole.set(sign*.68,-1,-.19);
      else pole.set(sign*.68,.33,1);
      pole.projectOnPlane(reach).normalize();
      const along=(r*r+a*a-b*b)/(2*r);
      joint.copy(root).addScaledVector(reach,along).addScaledVector(pole,Math.sqrt(Math.max(0,a*a-along*along)));
      tip.copy(root).addScaledVector(reach,r);
      aimAt(frame,upper,lower,joint,blend);
      aimAt(frame,lower,hand,tip,blend);
      aimAt(frame,hand,finger,end.copy(tip).add(direction),blend);
    };
  }
  const limbs=[limb("Left",true),limb("Right",true),limb("Left",false),limb("Right",false)];
  let applied=false;
  return (blend:number,turn:number) => {
    const frame=model.parent?.parent;
    if(!frame || (!applied && !blend)) return;
    for(const s of saved) {
      // A frozen sitting clip may not rewrite unchanged local rotations.
      if(applied && s.bone.quaternion.equals(s.last)) s.bone.quaternion.copy(s.base);
      else s.base.copy(s.bone.quaternion);
    }
    applied=blend>0;
    if(!applied) return;
    frame.updateWorldMatrix(true,false);
    model.updateWorldMatrix(true,true);
    inverse.copy(frame.matrixWorld).invert();
    for(const solve of limbs) solve?.(frame,turn,blend);
    for(const s of saved) s.last.copy(s.bone.quaternion);
  };
}
/** Hold the upright portion of the existing sitting action. The regular
 * bonfire/sofa sit keeps playing normally after the rider steps off. */
export function setBikeSitting(action: AnimationAction, mounted: boolean) {
  action.paused = mounted;
  if (mounted) action.time=Math.min(.50,action.getClip().duration);
}
