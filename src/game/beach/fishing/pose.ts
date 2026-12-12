import type { FishingLocation } from "../spots";
import { baits, rods, type Bait, type Fish, type Phase, type Rod } from "./angling";

// Shared by the DOM game and the beach's existing renderer. Never rerender React
// just to move a bone, the float or the progress meter.
export type FishingPose = {
  phase: Phase | "ready";
  elapsed: number;
  paused: boolean;
  pulling: boolean;
  progress: number;
  line: number;
  target: number;
  rod: Rod;
  bait: Bait;
  fish?: Fish;
  spot: FishingLocation;
};
export type LiveFishing = { current: FishingPose };

export function defaultFishingPose(): FishingPose {
  return {
    phase: "ready", elapsed: 0, paused: false, pulling: false, progress: 0.22, line: 0.42,
    target: 0.5, rod: rods[0], bait: baits[0], spot: "pier",
  };
}
