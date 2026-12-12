import type { Graphics } from "@/store/settingsStore";

export type BeachQuality = "auto" | "low" | "normal" | "high";
export type BeachTuning = {
  wind: number;
  quality: BeachQuality;
  scale: number | null;
  rate: 30 | 60 | null;
  effects: boolean | null;
  showFps: boolean | null;
};

export const beachDefaults: BeachTuning = { wind: .45, quality: "auto", scale: null, rate: null, effects: null, showFps: null };
export const qualityLabels = { auto: "Ikuti Workshop", low: "Ringan", normal: "Seimbang", high: "Detail" } as const;
const key = "workshop-omen:pantai-grafis:v1";
const clamp = (n: number, low: number, high: number) => Math.max(low, Math.min(high, n));
const finite = (value: unknown): value is number => typeof value === "number" && Number.isFinite(value);
const flag = (value: unknown) => typeof value === "boolean" ? value : null;

export function sanitizeBeachSettings(input: unknown): BeachTuning {
  const v = (input && typeof input === "object" ? input : {}) as Record<string, unknown>;
  return {
    wind: finite(v.wind) ? clamp(v.wind, 0, 1) : beachDefaults.wind,
    quality: v.quality === "low" || v.quality === "normal" || v.quality === "high" ? v.quality : "auto",
    scale: finite(v.scale) ? clamp(v.scale, .5, 1.15) : null,
    rate: v.rate === 30 || v.rate === 60 ? v.rate : null,
    effects: flag(v.effects),
    showFps: flag(v.showFps),
  };
}

export function readBeachSettings(): BeachTuning {
  try {
    const raw = globalThis.localStorage?.getItem(key);
    return raw ? sanitizeBeachSettings(JSON.parse(raw)) : beachDefaults;
  } catch { return beachDefaults; }
}
export function saveBeachSettings(settings: BeachTuning) {
  try { globalThis.localStorage?.setItem(key, JSON.stringify(settings)); }
  catch { /* Keep the chosen values for this visit. */ }
}

export function beachProfile(settings: BeachTuning, workshop: Graphics) {
  const inherited = workshop.preset === "low" || workshop.resolution <= .75 ? "low"
    : workshop.preset === "high" ? "high" : "normal";
  const quality = settings.quality === "auto" ? inherited : settings.quality;
  return {
    quality,
    low: quality === "low",
    scale: settings.scale ?? (settings.quality === "auto" ? workshop.resolution : quality === "low" ? .75 : quality === "high" ? 1.05 : 1),
    rate: settings.rate ?? (quality === "low" ? 30 : 60),
    effects: settings.effects ?? (settings.quality === "auto" ? workshop.particles : quality !== "low"),
    showFps: settings.showFps ?? workshop.showFps,
  };
}

export function windLabel(wind: number) {
  return wind <= .13 ? "Tenang" : wind < .46 ? "Sepoi" : wind < .76 ? "Kencang" : "Ganas";
}
