import type { GamePhase } from "@/store/gameStore";

export type ReliefSample = {
  now: number;
  visible: boolean;
  phase: GamePhase;
  covered: boolean;
  speed: number;
  yaw: number;
  pitch: number;
};

/** GPU uploads are optional scenery, never a reason to interrupt input. */
export class ReliefWindow {
  private stillSince: number | undefined;
  private previous: ReliefSample | undefined;

  allows(sample: ReliefSample) {
    const prior = this.previous;
    this.previous = sample;
    if (!sample.visible || sample.phase === "intro") {
      this.stillSince = undefined;
      return false;
    }
    if (sample.covered || sample.phase === "ready" || sample.phase === "loading") {
      this.stillSince = undefined;
      return true;
    }
    const movingCamera = !prior || prior.phase !== sample.phase || prior.covered ||
      Math.abs(sample.yaw - prior.yaw) > .005 || Math.abs(sample.pitch - prior.pitch) > .005;
    if (movingCamera || Math.abs(sample.speed) > .035) {
      this.stillSince = undefined;
      return false;
    }
    this.stillSince ??= sample.now;
    return sample.now - this.stillSince >= 415;
  }
}
