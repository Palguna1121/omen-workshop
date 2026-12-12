// An exceptionally late browser frame can otherwise advance a just-pressed
// key by 30 Rapier steps at once. Leave all normal frame intervals alone;
// take at most 7–8 steps on recovery without changing the 60 Hz fixed step.
export function limitCatchUp(oldTimeMs: number, nowMs: number) {
  return Math.max(oldTimeMs, nowMs - 125);
}

/**
 * Durasi dari Fiber (detik), bukan FPS sesaat. Ukur lagi setelah menurunkan
 * DPR: bila browser dikunci 15/30 Hz atau CPU sibuk, gambar lebih buram
 * tidak membuat pergerakan lebih mulus. Pulihkan dan beri jeda sebelum
 * percobaan selanjutnya. Tak pernah menulis pengaturan pengguna.
 */
export class PixelBudget {
  private current: number;
  private sum = 0;
  private frames = 0;
  private slow = 0;
  private pressure = 0;
  private smooth = 0;
  private wait = 0.7;
  private probe: { before: number; seconds: number } | null = null;

  constructor(readonly ceiling: number) {
    this.current = ceiling;
  }

  sample(dt: number) {
    if (!(dt > 0) || dt > 0.5) return this.current;
    if (this.wait > 0) {
      this.wait -= dt;
      return this.current;
    }
    // Lonjakan tunggal (pemanasan shader, pindah tab) bukan tekanan GPU.
    this.sum += Math.min(dt, 0.125);
    this.frames++;
    if (dt > 0.022) this.slow++;
    if (this.sum < 0.8 || this.frames < 8) return this.current;
    const mean = this.sum / this.frames;
    const strained = this.slow >= this.frames * 0.4 && mean > 0.022;
    this.sum = this.slow = this.frames = 0;

    if (this.probe) {
      const { before, seconds } = this.probe;
      this.probe = null;
      if (strained && mean > seconds * 0.92) {
        this.current = before;
        this.wait = 18;
        return this.current;
      }
    }
    this.pressure = strained ? this.pressure + 1 : 0;
    this.smooth = mean < 0.0185 ? this.smooth + 1 : 0;
    const floor = Math.max(0.5, this.ceiling * 0.66);
    if (this.pressure >= 2 && this.current > floor) {
      this.probe = { before: this.current, seconds: mean };
      this.current = Math.max(floor, this.current * (mean > 0.035 ? 0.78 : 0.86));
      this.pressure = 0;
      this.wait = 0.45; // Lewati alokasi ulang target composer.
    } else if (this.smooth >= 7 && this.current < this.ceiling) {
      this.current = Math.min(this.ceiling, this.current + this.ceiling * 0.10);
      this.smooth = 0;
      this.wait = 0.45;
    }
    return this.current;
  }
}
