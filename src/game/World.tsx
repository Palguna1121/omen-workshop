import { useLayoutEffect, useRef } from "react";
import { useThree } from "@react-three/fiber";
import type { Group } from "three";
import { spots } from "./config";
import { Interactable } from "./interaction/Interactable";
import { Atmosphere } from "./world/Atmosphere";
import { applyMaterialBudget } from "./world/budgetMaterials";
import { useRenderProfile } from "./world/renderProfile";
import { Garage } from "./world/Garage";
import { attachGarageView } from "./world/garageView";
import { Grounds } from "./world/Grounds";
import { Hotspots } from "./world/Hotspots";
import { House } from "./world/House";
import { ExteriorCrates, Interior } from "./world/Interior";
import { Portal, RoofPortal } from "./world/Portal";
import { BeachGate } from "./world/BeachGate";
import { Creatures } from "./world/Creatures";
import { Crystals } from "./world/Crystals";
import { Interactive } from "./world/Interactive";
import { Scenery } from "./world/Scenery";
import { Vegetation } from "./world/Vegetation";

export function World() {
  const scene = useThree((state) => state.scene);
  const camera = useThree((state) => state.camera);
  const profile = useRenderProfile();
  const props = useRef<Group>(null);
  const indoor = useRef<Group>(null);
  const outdoor = useRef<Group>(null);
  useLayoutEffect(() => {
    if (!props.current || !indoor.current || !outdoor.current) return;
    const detach = attachGarageView(scene, camera, indoor.current, outdoor.current);
    const restore = applyMaterialBudget(props.current, profile);
    return () => {
      detach();
      restore?.();
    };
  }, [scene, camera, profile]);
  return (
    <>
      <Atmosphere />
      <group ref={props}>
        <group ref={outdoor}>
          <Scenery />
          <Grounds />
          <House />
          <ExteriorCrates />
          <RoofPortal />
          <BeachGate />
          <Vegetation />
        </group>
        <Garage />
        <group ref={indoor}>
          <Interior />
          <Portal />
        </group>
        <Interactive />
        <Crystals />
        <Creatures />
      </group>
      <Hotspots />
      {spots.map((spot) => (
        <Interactable key={spot.id} spot={spot} />
      ))}
    </>
  );
}
