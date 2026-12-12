import { useEffect, useMemo } from "react";
import { useThree } from "@react-three/fiber";
import { Texture } from "three";
import { useSettings } from "@/store/settingsStore";
import { softwareRenderer, useRenderProfile } from "./renderProfile";
import { installWorkshopAtlas, textureTier } from "./workshopMaterials";

/** Optional local detail data. Never stall initial navigation or depend on the network. */
export function WorkshopSurfaces() {
  const gl = useThree(s=>s.gl);
  const scene = useThree(s=>s.scene);
  const invalidate = useThree(s=>s.invalidate);
  const preset = useSettings(s=>s.graphics.preset);
  const prefer4k = useSettings(s=>s.graphics.prefer4k);
  const profile = useRenderProfile();
  const host = useMemo(()=>{
    const ctx=gl.getContext();
    const info=ctx.getExtension("WEBGL_debug_renderer_info");
    const cpu=info && softwareRenderer(ctx.getParameter(info.UNMASKED_RENDERER_WEBGL));
    const device=navigator as Navigator & {deviceMemory?:number; connection?:{saveData?:boolean}; userAgentData?:{mobile?:boolean}};
    const touch = matchMedia("(pointer: coarse)").matches || device.userAgentData?.mobile || /Android|iPhone|iPad/i.test(navigator.userAgent);
    const saver = device.connection?.saveData;
    return {
      desktopOverride: !cpu && !touch && !saver &&
        (navigator.maxTouchPoints === 0 || matchMedia("(pointer: fine)").matches),
      limited: Boolean(cpu || touch || navigator.maxTouchPoints>0 ||
        navigator.hardwareConcurrency<=4 || (device.deviceMemory??8)<=4 || saver),
    };
  },[gl]);
  const size=textureTier(profile,preset,host.limited,gl.capabilities.maxTextureSize,prefer4k && host.desktopOverride);

  useEffect(()=>{
    if (!size || typeof createImageBitmap==="undefined") return;
    const abort=new AbortController();
    let release:(()=>void)|undefined;
    async function load() {
      const url="/textures/workshop/relief-v1-"+size+".webp";
      const res=await fetch(url,{signal:abort.signal});
      if (!res.ok) return;
      const bitmap=await createImageBitmap(await res.blob(),{imageOrientation:"flipY",colorSpaceConversion:"none"});
      if (abort.signal.aborted) { bitmap.close(); return; }
      const atlas=new Texture(bitmap);
      atlas.name="Workshop packed PBR "+size;
      atlas.flipY=false;
      atlas.anisotropy=Math.min(4,gl.capabilities.getMaxAnisotropy());
      atlas.needsUpdate=true;
      const undo=installWorkshopAtlas(scene,atlas);
      release=()=>{undo();atlas.dispose();bitmap.close();};
      invalidate();
    }
    // Let device detection and saved graphics settle before starting a fetch.
    const frame=requestAnimationFrame(()=>{ void load().catch(()=>{
      // Offline and unsupported decoders retain all baked and procedural colour.
    }); });
    return ()=>{cancelAnimationFrame(frame);abort.abort();release?.();};
  },[size,gl,scene,invalidate]);
  return null;
}
