import { useLayoutEffect, useMemo, useRef } from "react";
import { useThree } from "@react-three/fiber";
import type { Group } from "three";
import { InteractionMarkerPosition } from "./interaction/Interactable";
import { Atmosphere } from "./world/Atmosphere";
import { applyMaterialBudget } from "./world/budgetMaterials";
import { packWorkshopDraws } from "./world/drawPackets";
import { useRenderProfile } from "./world/renderProfile";
import { Garage } from "./world/Garage";
import { attachGarageView, GarageView, OutdoorView } from "./world/garageView";
import { WorkshopSurfaces } from "./world/WorkshopSurfaces";
import { Grounds } from "./world/Grounds";
import { Hotspots } from "./world/Hotspots";
import { House } from "./world/House";
import { ExteriorCrates, Interior } from "./world/Interior";
import { Portal, RoofPortal } from "./world/Portal";
import { ArcadeGate } from "./world/ArcadeGate";
import { Creatures } from "./world/Creatures";
import { Crystals } from "./world/Crystals";
import { Interactive } from "./world/Interactive";
import { Scenery } from "./world/Scenery";
import { Vegetation } from "./world/Vegetation";

export function World() {
  const scene = useThree((state) => state.scene);
  const camera = useThree((state) => state.camera);
  const profile = useRenderProfile();
  const view = useMemo(() => new GarageView(), []);
  const props = useRef<Group>(null);
  const indoor = useRef<Group>(null);
  const outdoor = useRef<Group>(null);
  useLayoutEffect(() => {
    if (!props.current || !indoor.current || !outdoor.current) return;
    const detach = attachGarageView(scene, camera, indoor.current, outdoor.current, view);
    const restore = applyMaterialBudget(props.current, profile);
    const unpack = packWorkshopDraws(props.current);
    return () => {
      unpack();
      detach();
      restore?.();
    };
  }, [scene, camera, profile, view]);
  return (
    <>
      <Atmosphere />
      <WorkshopSurfaces />
      <group ref={props}>
        <group ref={outdoor}>
          <OutdoorView.Provider value={view}>
            <Scenery />
            <Grounds />
            <House />
            <ExteriorCrates />
            <RoofPortal />
            <ArcadeGate />
            <Vegetation />
          </OutdoorView.Provider>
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
      <InteractionMarkerPosition />
    </>
  );
}
