import { useEffect, useMemo, useRef } from "react";
import { useThree } from "@react-three/fiber";
import { Texture } from "three";
import { bike } from "../player/bike";
import { runtime } from "../runtime";
import { useGameStore } from "@/store/gameStore";
import { useSettings } from "@/store/settingsStore";
import { softwareRenderer, useRenderProfile } from "./renderProfile";
import { ReliefWindow } from "./reliefWindow";
import { installWorkshopAtlas, textureTier, type ReliefBinding } from "./workshopMaterials";

type LiveRelief = { texture: Texture; image: ImageBitmap; binding: ReliefBinding; size: number };

function releaseRelief(state: LiveRelief | null) {
  if (!state) return;
  state.binding();
  state.texture.dispose();
  state.image.close();
}

/** Optional local detail data. Never stall initial navigation or depend on the network. */
export function WorkshopSurfaces() {
  const gl = useThree(s=>s.gl);
  const scene = useThree(s=>s.scene);
  const camera = useThree(s=>s.camera);
  const active = useRef<LiveRelief | null>(null);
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

  useEffect(() => () => {
    releaseRelief(active.current);
    active.current = null;
    gl.domElement.removeAttribute("data-relief-resolution");
  }, [gl]);

  useEffect(()=>{
    if (!size) {
      releaseRelief(active.current);
      active.current = null;
      gl.domElement.removeAttribute("data-relief-resolution");
      invalidate();
      return;
    }
    if (size === active.current?.size || typeof createImageBitmap === "undefined") return;
    const abort = new AbortController();
    const windowOfTime = new ReliefWindow();
    let bitmap: ImageBitmap | undefined;
    let timer = 0;
    let idle = 0;

    function canApply() {
      const state = useGameStore.getState();
      return windowOfTime.allows({
        now: performance.now(), visible: !document.hidden,
        phase: state.phase, covered: state.menuOpen || state.mapOpen,
        speed: Math.max(runtime.speed, Math.abs(bike.speed)),
        yaw: runtime.yaw, pitch: runtime.pitch,
      });
    }

    function upload() {
      if (!bitmap || abort.signal.aborted) return;
      const image = bitmap;
      bitmap = undefined;
      const texture = new Texture(image);
      texture.name = "Workshop packed PBR " + size;
      texture.flipY = false;
      texture.anisotropy = Math.min(size < 2048 ? 2 : 4, gl.capabilities.getMaxAnisotropy());
      texture.needsUpdate = true;
      try {
        // Stage the large upload and mip generation outside the first draw
        // that uses them, so entering a room doesn't hitch on the texture.
        gl.initTexture(texture);
        const old = active.current;
        if (old) {
          old.binding.replace(texture);
          old.texture.dispose();
          old.image.close();
          active.current = { texture, image, binding: old.binding, size };
        } else {
          active.current = { texture, image, binding: installWorkshopAtlas(scene,texture), size };
          void gl.compileAsync(scene,camera).catch(() => {});
        }
        gl.domElement.setAttribute("data-relief-resolution", String(size));
        invalidate();
      } catch {
        texture.dispose();
        image.close();
      }
    }

    function poll() {
      timer = 0;
      if (document.hidden || !bitmap || abort.signal.aborted) return;
      if (canApply()) {
        if ("requestIdleCallback" in window) {
          idle = window.requestIdleCallback((deadline) => {
            idle = 0;
            const state = useGameStore.getState();
            const notPlaying = state.menuOpen || state.mapOpen || state.phase === "ready" || state.phase === "loading";
            if (canApply() && ((deadline.didTimeout && notPlaying) ||
              deadline.timeRemaining() >= (size >= 4096 ? 7 : 4))) upload();
            else timer = window.setTimeout(poll, 96);
          }, { timeout: 600 });
          return;
        }
        upload();
        return;
      }
      timer = window.setTimeout(poll, 96);
    }
    const resume = () => {
      if (timer || idle || !bitmap) return;
      poll();
    };
    document.addEventListener("visibilitychange", resume);
    async function load() {
      const response = await fetch("/textures/workshop/relief-v1-" + size + ".webp", { signal: abort.signal });
      if (!response.ok) return;
      const blob = await response.blob();
      if (abort.signal.aborted) return;
      const image = await createImageBitmap(blob, { imageOrientation: "flipY", colorSpaceConversion: "none" });
      if (abort.signal.aborted) { image.close(); return; }
      bitmap = image;
      poll();
    }
    const frame = requestAnimationFrame(() => { void load().catch(() => {}); });
    return () => {
      abort.abort();
      cancelAnimationFrame(frame);
      window.clearTimeout(timer);
      if (idle) window.cancelIdleCallback(idle);
      document.removeEventListener("visibilitychange", resume);
      bitmap?.close();
    };
  },[size,gl,scene,camera,invalidate]);
  return null;
}
