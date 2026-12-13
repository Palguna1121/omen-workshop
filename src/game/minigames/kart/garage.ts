export type Livery = { hull: string; trim: string; accent: string };

export const models = {
  bara: {
    name: "Bara RX", family: "Off-road", radius: 0.465, axle: 0.87,
    paint: { hull: "#b4becf", trim: "#444858", accent: "#ff3935" },
  },
  pop: {
    name: "Pop Pantai", family: "Buggy", radius: 0.415, axle: 0.83,
    paint: { hull: "#53caff", trim: "#247aca", accent: "#ffda43" },
  },
  volt: {
    name: "Volt X", family: "Futuristik", radius: 0.445, axle: 0.86,
    paint: { hull: "#46566d", trim: "#1e293d", accent: "#16f493" },
  },
  bahtera: {
    name: "Bahtera Emas", family: "Fantasi", radius: 0.372, axle: 0.83,
    paint: { hull: "#fff1d6", trim: "#2d6180", accent: "#ffcd62" },
  },
  classic: {
    name: "Toska 07", family: "Klasik", radius: 0.37, axle: 0.8,
    paint: { hull: "#55e5cf", trim: "#117876", accent: "#ddfff8" },
  },
} as const;

export const paints = {
  factory: { name: "Asli", colors: null },
  lava: { name: "Lava", colors: { hull: "#fa5a43", trim: "#732539", accent: "#ffca57" } },
  arctic: { name: "Arktik", colors: { hull: "#e4f6ff", trim: "#374d97", accent: "#5adcff" } },
  bloom: { name: "Sakura", colors: { hull: "#ed9fb8", trim: "#8b3e74", accent: "#ffe0c0" } },
  orchid: { name: "Anggrek", colors: { hull: "#c98cff", trim: "#532c88", accent: "#ff81c7" } },
  lagoon: { name: "Laguna", colors: { hull: "#42efce", trim: "#14556c", accent: "#fcf2a4" } },
  eclipse: { name: "Gerhana", colors: { hull: "#414058", trim: "#151527", accent: "#ff943c" } },
} as const;
export const rims = { factory: "Asli", star: "Bintang", disc: "Cakram" } as const;

export type Model = keyof typeof models;
export type Paint = keyof typeof paints;
export type Rim = keyof typeof rims;
export type Build = { model: Model; paint: Paint; rim: Rim };
export const stock: Build = { model: "bara", paint: "factory", rim: "factory" };
export const classic: Build = { ...stock, model: "classic" };
export const modelIds = Object.keys(models) as Model[];
export const paintIds = Object.keys(paints) as Paint[];
export const rimIds = Object.keys(rims) as Rim[];

export function livery(model: Model, paint: Paint): Livery {
  return paints[paint].colors ?? models[model].paint;
}

const SLOT = "workshop-omen:turbo-tabrak:garage-v1";

export function parseBuild(raw: string | null): Build {
  try {
    if (!raw) return stock;
    const data = JSON.parse(raw);
    return {
      model: modelIds.includes(data?.model) ? data.model : stock.model,
      paint: paintIds.includes(data?.paint) ? data.paint : stock.paint,
      rim: rimIds.includes(data?.rim) ? data.rim : stock.rim,
    };
  } catch {
    return stock;
  }
}

export function loadBuild() {
  try { return parseBuild(globalThis.localStorage?.getItem(SLOT) ?? null); }
  catch { return stock; }
}

export function saveBuild(build: Build) {
  try { globalThis.localStorage?.setItem(SLOT, JSON.stringify(build)); }
  catch { /* The selected car still works for this session when storage is blocked. */ }
}
