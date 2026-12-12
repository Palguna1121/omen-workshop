import { useEffect, useMemo } from "react";
import { DoubleSide, MeshStandardMaterial } from "three";
import { useRenderProfile } from "./renderProfile";
import { workshopDressing, type DetailZone } from "./dressing";

export function WorkshopDressing({zone}:{zone:DetailZone}) {
  const profile=useRenderProfile();
  const mesh=useMemo(()=>{
    if (profile==="software") return;
    const geometry=workshopDressing(zone,profile==="light");
    const material=new MeshStandardMaterial({
      vertexColors:true,side:DoubleSide,roughness:.62,metalness:zone==="garage"?.36:.12,
    });
    material.userData.workshopFinish=zone==="porch"?"oak":"steel";
    return {geometry,material};
  },[zone,profile]);
  useEffect(()=>()=>{mesh?.geometry.dispose();mesh?.material.dispose();},[mesh]);
  return mesh ? <mesh {...mesh} name={"Workshop | "+zone} receiveShadow /> : null;
}
