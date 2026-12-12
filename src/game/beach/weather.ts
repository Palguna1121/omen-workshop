export const weatherLabels = { clear: "Cerah", rain: "Hujan", storm: "Petir" } as const;
export type WeatherMode = keyof typeof weatherLabels;
// Menu can return focus to its now-closed toggle without swallowing gameplay.
export const weatherFocusSelector = "[data-weather-panel],[data-weather-toggle][aria-expanded=true]";
const key = "workshop-omen:cuaca-pantai";

export function weatherMode(value?: string | null): WeatherMode {
  return value === "rain" || value === "storm" ? value : "clear";
}
export function readWeather(): WeatherMode {
  try { return weatherMode(globalThis.localStorage?.getItem(key)); }
  catch { return "clear"; }
}
export function saveWeather(mode: WeatherMode) {
  try { globalThis.localStorage?.setItem(key, mode); }
  catch { /* Weather remains active for this visit. */ }
}
