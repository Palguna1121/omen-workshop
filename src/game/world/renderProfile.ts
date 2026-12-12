import { createContext, useContext } from "react";
import type { Graphics } from "@/store/settingsStore";

export type RenderProfile = "full" | "light" | "software";

export const ProfileContext = createContext<RenderProfile>("full");
export function useRenderProfile() {
  return useContext(ProfileContext);
}

// Jangan menebak dari nama merek GPU. Jika browser menutup info driver,
// hanya preset pengguna dan deteksi perangkat biasa yang berlaku.
export function softwareRenderer(name: string) {
  return /swiftshader|llvmpipe|softpipe|swrast|software rasterizer|microsoft basic render driver/i.test(name);
}

export function renderProfile(graphics: Graphics, software: boolean): RenderProfile {
  const light = graphics.preset === "low" || (graphics.preset === "custom" &&
    !graphics.shadows && !graphics.bloom && !graphics.ao && !graphics.extraLights);
  return !light ? "full" : software ? "software" : "light";
}

export function renderDpr(profile: RenderProfile, dpr: number, scale: number) {
  // Ringan tidak perlu supersampling. Pada rasterisasi CPU, sisakan
  // anggaran untuk input, fisika, dan tampilan UI (tetap resolusi asli).
  return Math.max(0.5, Math.min(dpr * scale, profile === "software" ? 0.55 : profile === "light" ? 1 : 1.5));
}
