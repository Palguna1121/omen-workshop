import { useEffect, useMemo } from "react";
import { useFrame } from "@react-three/fiber";
import { Euler, MathUtils, Matrix4, Quaternion, Vector3, type Object3D } from "three";
import type { SeaBoat } from "./seaBoat";

function buildRowArms(model: Object3D) {
  const joint = new Map<string,Object3D>();
  model.traverse(node=>joint.set(node.name.replace(/^mixamorig:?/,""),node));
  const inverse = new Matrix4(), parent = new Matrix4();
  const boneDir = new Vector3(), aimDir = new Vector3();
  const shoulder = new Vector3(), elbow = new Vector3(), wrist = new Vector3();
  const axis = new Vector3(), pole = new Vector3(), grip = new Vector3(), world = new Vector3();
  const q = new Quaternion(), boatRotation = new Euler(0,0,0,"YXZ");
  const records: {bone:Object3D;base:Quaternion;applied:Quaternion}[] = [];
  const local = (bone:Object3D, target:Vector3)=>target.setFromMatrixPosition(bone.matrixWorld).applyMatrix4(inverse);
  const create = (side:"Left"|"Right", sign:number) => {
    const arm=joint.get(side+"Arm"), fore=joint.get(side+"ForeArm"), hand=joint.get(side+"Hand"), palm=joint.get(side+"HandMiddle1");
    if(!arm || !fore || !hand || !palm) return undefined;
    for(const bone of [arm,fore,hand]) records.push({bone,base:bone.quaternion.clone(),applied:bone.quaternion.clone()});
    const direction = new Vector3(sign*.25,.19,1).normalize();
    return (frame:Object3D, handle:Vector3, blend:number) => {
      local(arm,shoulder); local(fore,elbow); local(hand,wrist);
      const a=shoulder.distanceTo(elbow), b=wrist.distanceTo(elbow);
      grip.copy(handle).applyEuler(boatRotation).add(world).applyMatrix4(inverse);
      // The grip sits in the palm, a little past the wrist joint.
      grip.addScaledVector(direction,-.064);
      wrist.lerp(grip,blend);
      axis.subVectors(wrist,shoulder);
      const reach=MathUtils.clamp(axis.length(),Math.abs(a-b)+.001,a+b-.003);
      axis.normalize();
      pole.set(sign*.75,-.67,-.21).projectOnPlane(axis).normalize();
      const along=(reach*reach+a*a-b*b)/(2*reach);
      elbow.copy(shoulder).addScaledVector(axis,along).addScaledVector(pole,Math.sqrt(Math.max(0,a*a-along*along)));
      wrist.copy(shoulder).addScaledVector(axis,reach);
      const point = (bone:Object3D, child:Object3D, target:Vector3) => {
        parent.copy(bone.parent!.matrixWorld).invert();
        aimDir.copy(target).applyMatrix4(frame.matrixWorld).applyMatrix4(parent).sub(bone.position).normalize();
        boneDir.copy(child.position).normalize().applyQuaternion(bone.quaternion);
        bone.quaternion.premultiply(q.setFromUnitVectors(boneDir,aimDir));
        bone.updateWorldMatrix(false,false);
      };
      point(arm,fore,elbow);
      point(fore,hand,wrist);
      point(hand,palm,grip.copy(wrist).add(direction));
    };
  };
  const left=create("Left",1), right=create("Right",-1);
  let blend = 0;
  return {
    update(boat:SeaBoat, dt:number) {
      const frame=model.parent?.parent;
      if(!frame || !left || !right) return;
      blend=MathUtils.damp(blend,boat.sitting ? 1-boat.row.stowed : 0,14,Math.min(dt,.08));
      if(blend<.01) return;
      for(const {bone,base,applied} of records){
        if(bone.quaternion.equals(applied)) bone.quaternion.copy(base);
        else base.copy(bone.quaternion);
      }
      frame.updateWorldMatrix(true,false);
      model.updateWorldMatrix(true,true);
      inverse.copy(frame.matrixWorld).invert();
      world.set(boat.x,boat.height,boat.z);
      boatRotation.set(boat.pitch,boat.heading,boat.roll,"YXZ");
      // Omen faces the bow (-Z); model +X maps to the port side.
      left(frame,boat.row.left.grip,blend);
      right(frame,boat.row.right.grip,blend);
      for(const {bone,applied} of records) applied.copy(bone.quaternion);
    },
    reset() {
      for(const {bone,base,applied} of records) if(bone.quaternion.equals(applied)) bone.quaternion.copy(base);
    },
  };
}

export function SeatedOars({ boat, model }: {boat:SeaBoat; model:Object3D}) {
  const pose=useMemo(()=>buildRowArms(model),[model]);
  useFrame((_,dt)=>pose.update(boat,dt),-.25);
  useEffect(()=>()=>pose.reset(),[pose]);
  return null;
}
