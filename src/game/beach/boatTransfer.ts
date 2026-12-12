import { MathUtils } from "three";
import { boatDeck, boatSeatZ } from "./seaBoat";

const driver = { x:0, y:boatDeck, z:boatSeatZ, onHull:1, lift:0, yaw:0, sits:true, walking:false };

/** Progress runs from pier (0) to seat (1). After a bow-first arrival the
 * elevated foredeck, mooring cleat and bench replace the old stern route. */
export function crossDeck(progress: number, bowIn: boolean, leaving: boolean) {
  if (progress>=1) return driver;
  if (!bowIn) {
    const onHull = MathUtils.smoothstep(progress,0,.43);
    const cross = MathUtils.smoothstep(progress,.34,.87);
    return { x:0, y:boatDeck, z:MathUtils.lerp(1.48,boatSeatZ,cross), onHull,
      lift:Math.sin(onHull*Math.PI)*.12, yaw:0, sits:progress>=.8, walking:progress>0 && progress<.8 };
  }

  // Give the blades time to feather. Slide from the thwart onto the floor,
  // step up to the rope coil, then step over the high stem and down to land.
  const t = 1-progress;
  const stand = MathUtils.smoothstep(t,.105,.245);
  const cross = MathUtils.smoothstep(t,.225,.625);
  const step = MathUtils.smoothstep(t,.595,.885);
  const height = MathUtils.smoothstep(cross,.38,.66);
  const turn = leaving ? 0 : -Math.PI*MathUtils.smoothstep(t,.14,.32);
  return {
    x:.135*height, y:boatDeck+.266*height, z:boatSeatZ-.365*stand-1.205*cross,
    onHull:1-step, lift:.382*Math.sin(step*Math.PI)+.045*Math.sin(height*Math.PI),
    yaw:turn, sits:t<.115, walking:t>.225 && t<.88,
  };
}
