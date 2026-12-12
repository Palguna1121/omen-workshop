import { isBoatFishingSpot, type FishingLocation } from "../spots";

// Semua harga dalam kerang yang diperoleh di Pantai Bara. Tidak ada pembelian uang asli.
export const tiers = [
  { name: "Common", color: "#8ce89a", weight: 60 },
  { name: "Rare", color: "#7cc1ff", weight: 25 },
  { name: "Epic", color: "#cd9aff", weight: 10 },
  { name: "Super", color: "#ffce57", weight: 4 },
  { name: "Legendary", color: "#ff706d", weight: 1 },
] as const;

export const species = [
  { id: "badut", name: "Ikan Badut", tier: 0, price: 10, length: 14 },
  { id: "buntal", name: "Buntal Limau", tier: 0, price: 12, length: 24 },
  { id: "pari", name: "Pari Bintang", tier: 1, price: 20, length: 76 },
  { id: "marlin", name: "Marlin Arus", tier: 1, price: 24, length: 115 },
  { id: "koi", name: "Koi Angkasa", tier: 2, price: 42, length: 54 },
  { id: "sungut", name: "Sungut Bulan", tier: 2, price: 48, length: 39 },
  { id: "arwana", name: "Arwana Surya", tier: 3, price: 85, length: 88 },
  { id: "kuda", name: "Kuda Laut Awan", tier: 3, price: 92, length: 51 },
  { id: "naga", name: "Naga Kaldera", tier: 4, price: 175, length: 171 },
  { id: "feniks", name: "Feniks Karang", tier: 4, price: 195, length: 148 },
] as const;

export const rods = [
  { id: "bambu", name: "Bambu Pagi", color: "#a6e789", price: 0, width: 0, speed: 1, luck: 1, hook: 0,
    text: "Joran awal. Tarikan seimbang." },
  { id: "karang", name: "Karang Teduh", color: "#79e9e3", price: 35, width: 0.08, speed: 0.94, luck: 1, hook: 0.35,
    text: "Zona lebih lebar, gulungan sedikit lambat." },
  { id: "angin", name: "Sirip Angin", color: "#ffb869", price: 75, width: -0.025, speed: 1.38, luck: 1.1, hook: 0,
    text: "Gulungan 38% lebih cepat, zona lebih sempit." },
  { id: "bulan", name: "Sayap Purnama", color: "#d9a1ff", price: 160, width: 0.04, speed: 1.08, luck: 1.45, hook: -0.18,
    text: "Ikan langka lebih sering, sentak lebih cepat." },
] as const;

export const baits = [
  { id: "roti", name: "Roti Laut", price: 0, pack: 0, wait: 1, luck: 1,
    text: "Gratis, tak pernah habis." },
  { id: "udang", name: "Udang Jingga", price: 10, pack: 4, wait: 0.6, luck: 1.14,
    text: "Ikan menyambar 40% lebih cepat." },
  { id: "mutiara", name: "Mutiara Biru", price: 24, pack: 3, wait: 1, luck: 1.52,
    text: "Peluang Epic ke atas meningkat." },
] as const;

export type Fish = typeof species[number];
export type Rod = typeof rods[number];
export type Bait = typeof baits[number];
type RecordEntry = { stock: number; total: number; best: number };
export type Bag = {
  shells: number;
  rods: Rod["id"][];
  rod: Rod["id"];
  bait: Bait["id"];
  supplies: Record<Bait["id"], number>;
  book: Partial<Record<Fish["id"], RecordEntry>>;
};

const count = (value: unknown, fallback = 0) =>
  typeof value === "number" && Number.isSafeInteger(value) && value >= 0 && value <= 1e9 ? value : fallback;
const object = (value: unknown): Record<string, unknown> =>
  typeof value === "object" && value !== null ? value as Record<string, unknown> : {};

// Simpan ID stabil, bukan indeks daftar. Data rusak tidak boleh mengunci joran awal.
export function restoreBag(raw?: unknown): Bag {
  const saved = object(raw);
  const owned = rods.filter(r => !r.price || (Array.isArray(saved.rods) && saved.rods.includes(r.id))).map(r => r.id);
  const supplies = object(saved.supplies);
  const stock = { roti: 0, udang: count(supplies.udang, 2), mutiara: count(supplies.mutiara) };
  const book: Bag["book"] = {};
  const entries = object(saved.book);
  for (const fish of species) {
    const entry = object(entries[fish.id]);
    const total = count(entry.total);
    if (total) book[fish.id] = {
      total, stock: Math.min(total, count(entry.stock)), best: count(entry.best),
    };
  }
  return {
    shells: count(saved.shells, 15), rods: owned,
    rod: owned.find(id => id === saved.rod) ?? rods[0].id,
    bait: baits.find(b => b.id === saved.bait && (!b.price || stock[b.id] > 0))?.id ?? baits[0].id,
    supplies: stock, book,
  };
}

export const SAVE = "workshop-omen:pantai-bara:v1";
let sessionOnly: Bag | undefined;

export function loadBag(): Bag {
  if (sessionOnly) return sessionOnly;
  try {
    return restoreBag(JSON.parse(localStorage.getItem(SAVE) || "null"));
  } catch {
    return restoreBag();
  }
}

export function saveBag(bag: Bag): boolean {
  try {
    localStorage.setItem(SAVE, JSON.stringify(bag));
    sessionOnly = undefined;
    return true;
  } catch {
    // Penyimpanan ditolak atau penuh: tetap bisa keluar-masuk dermaga selama sesi ini.
    sessionOnly = bag;
    return false;
  }
}

export function equipRod(bag: Bag, rod: Rod): Bag {
  if (bag.rods.includes(rod.id)) return { ...bag, rod: rod.id };
  if (bag.shells < rod.price) return bag;
  return { ...bag, shells: bag.shells - rod.price, rods: [...bag.rods, rod.id], rod: rod.id };
}

export function equipBait(bag: Bag, bait: Bait, buy = false): Bag {
  const stock = bag.supplies[bait.id];
  if (buy && bag.shells >= bait.price && bait.price) return {
    ...bag, bait: bait.id, shells: bag.shells - bait.price,
    supplies: { ...bag.supplies, [bait.id]: stock + bait.pack },
  };
  return !buy && (!bait.price || stock) ? { ...bag, bait: bait.id } : bag;
}

export function land(bag: Bag, fish: Fish, length: number): Bag {
  const old = bag.book[fish.id] ?? { total: 0, stock: 0, best: 0 };
  const entry = { total: old.total + 1, stock: old.stock + 1, best: Math.max(length, old.best) };
  return { ...bag, book: { ...bag.book, [fish.id]: entry } };
}

export function sell(bag: Bag, fish: Fish): Bag {
  const entry = bag.book[fish.id];
  if (!entry?.stock) return bag;
  return {
    ...bag, shells: bag.shells + fish.price,
    book: { ...bag.book, [fish.id]: { ...entry, stock: entry.stock - 1 } },
  };
}

export function tackle(bag: Bag) {
  return {
    rod: rods.find(r => r.id === bag.rod) ?? rods[0],
    bait: baits.find(b => b.id === bag.bait && (!b.price || bag.supplies[b.id])) ?? baits[0],
  };
}

// Joran dan umpan bekerja di semua spot. Tiap perairan mengubah arus dan peluang,
// bukan mengunci spesies atau memaksa pemain membeli perlengkapan.
export const fisheries = {
  pier: { pull: 1, width: 0, odds: [1, 1, 1, 1, 1], preferred: 0.5, description: "Arus seimbang. Semua jenis ikan." },
  cove: { pull: 0.84, width: 0.035, odds: [0.86, 1.23, 1.36, 0.76, 0.85], preferred: 0.72, description: "Arus tenang. Pari dan Koi lebih sering." },
  reef: { pull: 1.09, width: -0.015, odds: [0.74, 1.2, 1.12, 1.48, 1.9], preferred: 0.3, description: "Arus deras. Peluang Super & Legendary naik." },
  offshore: { pull: 1.19, width: -0.019, odds: [0.59, .92, 1.32, 1.72, 2.18], preferred: .42, description: "Ombak lepas pantai. Ikan langka lebih sering, tapi lebih kuat." },
  bluewater: { pull: 1.24, width: -.023, odds: [.50,.82,1.32,1.88,2.5], preferred: .58, description: "Laut lepas. Pertarungan lebih berat; peluang ikan langka lebih baik." },
} as const;
export const boatPickupDuration = .72;
export const durations = { baiting: 1.12, casting: 1.04, landing: 1.18 } as const;

export function tierWeights(rod: Rod, bait: Bait, spot: FishingLocation = "pier") {
  return tiers.map((t, i) => t.weight * Math.pow(rod.luck * bait.luck, i) * fisheries[spot].odds[i]);
}

export function rollFish(rod: Rod, bait: Bait, random: () => number, spot: FishingLocation = "pier"): Fish {
  const weights = tierWeights(rod, bait, spot);
  let draw = random() * weights.reduce((sum, weight) => sum + weight, 0);
  let tier = 0;
  while (tier < weights.length - 1 && draw >= weights[tier]) draw -= weights[tier++];
  const candidates = species.filter(f => f.tier === tier);
  return candidates[random() < fisheries[spot].preferred ? 0 : 1];
}

export type Phase = keyof typeof durations | "waiting" | "bite" | "reeling" | "caught" | "missed" | "lost";
const clamp = (x: number) => Math.min(1, Math.max(0, x));

// Satuan detik dan posisi ternormalisasi: logika tidak bergantung pada piksel atau FPS.
export class FishingRun {
  phase: Phase = "baiting";
  elapsed = 0;
  line = 0.42;
  target = 0.5;
  progress = 0.22;
  private velocity = 0;
  readonly width: number;
  readonly hookTime: number;

  constructor(
    readonly fish: Fish,
    readonly rod: Rod,
    readonly bait: Bait,
    readonly length: number,
    readonly delay: number,
    private readonly rhythm: number,
    readonly spot: FishingLocation = "pier",
  ) {
    this.width = 0.38 - fish.tier * 0.052 + rod.width + fisheries[spot].width;
    this.hookTime = 2.35 - fish.tier * 0.29 + rod.hook;
  }

  get inside() { return Math.abs(this.line - this.target) <= this.width / 2; }

  hook() {
    if (this.phase !== "bite") return;
    this.phase = "reeling";
    this.elapsed = 0;
  }

  step(delta: number, pulling: boolean) {
    if (this.phase === "caught" || this.phase === "missed" || this.phase === "lost") return;
    if (!(delta > 0 && Number.isFinite(delta))) return;
    // Batasi lonjakan setelah browser tersendat; subdivisi menjaga presisi saat FPS rendah.
    for (let left = Math.min(delta, 0.1); left > 1e-8; left -= 1 / 120) {
      const dt = Math.min(left, 1 / 120);
      this.elapsed += dt;
      if (this.phase === "baiting" || this.phase === "casting" || this.phase === "landing") {
        if (this.elapsed < durations[this.phase] + (this.phase === "baiting" && isBoatFishingSpot(this.spot) ? boatPickupDuration : 0)) continue;
        this.phase = this.phase === "baiting" ? "casting" : this.phase === "casting" ? "waiting" : "caught";
        this.elapsed = 0;
        return;
      }
      if (this.phase === "waiting" && this.elapsed >= this.delay) {
        this.phase = "bite";
        this.elapsed = 0;
        return;
      }
      if (this.phase === "bite" && this.elapsed >= this.hookTime) {
        this.phase = "missed";
        return;
      }
      if (this.phase !== "reeling") continue;

      const tier = this.fish.tier;
      const beat = this.elapsed * (1.23 + tier * 0.26) * fisheries[this.spot].pull;
      const swell = Math.sin(beat) * 0.72 + Math.sin(beat * 1.7 + this.rhythm) * 0.28;
      const desired = 0.5 + swell * (0.16 + tier * 0.033) * Math.min(1, this.elapsed * 1.6);
      // Bahkan saat arus deras, zona tidak boleh bergerak lebih cepat daripada jarum.
      const travel = dt * (0.23 + tier * 0.046);
      this.target += Math.max(-travel, Math.min(travel, desired - this.target));
      this.velocity += ((pulling ? 0.61 : -0.49) - this.velocity) * (1 - Math.exp(-dt * 13));
      this.line = clamp(this.line + this.velocity * dt);
      const gain = this.rod.speed / (3.95 + tier * 0.97);
      this.progress = clamp(this.progress + dt * (this.inside ? gain : -0.135 - tier * 0.017));
      if (this.progress >= 1 || this.progress <= 0) {
        this.phase = this.progress >= 1 ? "landing" : "lost";
        this.elapsed = 0;
        return;
      }
    }
  }
}

// Satu lemparan menghabiskan tepat satu umpan premium, termasuk jika tali kemudian putus.
export function cast(bag: Bag, random: () => number = Math.random, spot: FishingLocation = "pier") {
  const { rod, bait } = tackle(bag);
  const lesson = !Object.keys(bag.book).length && !rod.price && !bait.price;
  const fish = lesson ? species[random() < fisheries[spot].preferred ? 0 : 1] : rollFish(rod, bait, random, spot);
  const length = Math.round(fish.length * (0.72 + random() * 0.56));
  const run = new FishingRun(fish, rod, bait, length, (1.4 + random() * 1.7) * bait.wait, random() * Math.PI * 2, spot);
  if (!bait.price) return { run, bag };
  const left = bag.supplies[bait.id] - 1;
  const supplies = { ...bag.supplies, [bait.id]: left };
  return { run, bag: { ...bag, supplies, bait: left > 0 ? bait.id : baits[0].id } };
}
