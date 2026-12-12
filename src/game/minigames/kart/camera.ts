import { PerspectiveCamera, Vector3 } from "three";
import { COUNTDOWN, type Race } from "./race";
import { frame } from "./track";

const LOOK_AHEAD = 7.7;

// One reusable rig per canvas. Offset the lens instead of turning away from
// the karts: both grid slots must stay clear of the intro and the touch HUD.
export function createChaseCamera() {
  const p = frame(), next = frame(), aim = new Vector3();
  return (camera: PerspectiveCamera, race: Race, width: number, height: number, reduced: boolean) => {
    const d = race.you;
    const {sample}=race.track;
    const aspect = width / height;
    const stacked = aspect <= 1.2;
    const intro = race.phase === "ready" ? 1 : reduced ? 0 :
      Math.pow(Math.max(0, (race.countdown - 0.85) / (COUNTDOWN - 0.85)), 2);
    const offset = d.offset * (1 - intro);
    sample(d.distance, offset, p);
    sample(d.distance + LOOK_AHEAD, offset * 0.94, next);
    // New plaza has tall curbs/lanterns at the grid; aim almost down the center to keep all four cars framed.
    const frontGrid = race.track.id === "ascent" ? 2.93 : stacked ? 2.92 : 2.51;
    const rotation = intro * frontGrid;
    const chasing = stacked ? Math.max(7.5, 3.6 / aspect) : 7.2;
    const starting = stacked ? Math.max(chasing + 1.5, 5.43 / aspect) : Math.max(8, 16.2 / aspect);
    const boost = reduced ? 0 : Math.max(d.boost, d.thrust * 1.55);
    const zoom = chasing + intro * (starting - chasing) + boost * 0.18;
    const forward = -zoom * Math.cos(rotation);
    // Retreat from trees and gate posts when the kart slides up to the rail.
    const inward = Math.sign(offset) * Math.max(0, Math.abs(offset) - 2.25) * 0.88;
    const side = Math.min(zoom, 6) * Math.sin(rotation) - inward;
    const pan = inward * LOOK_AHEAD / zoom;
    const lift = (stacked ? 4.25 : 3.45) - intro * (race.track.id === "ascent" ? .17 : .65) + 1.28 * Math.sin(Math.PI * intro);
    const jolt = reduced ? 0 : d.shake * Math.sin(race.time * 59) * 0.17;
    camera.position.set(p.x + p.tx * forward - p.tz * side, p.y + lift + jolt, p.z + p.tz * forward + p.tx * side);
    const ahead = (1 - Math.min(1, intro * 2.5)) ** 2;
    aim.set(
      p.x + ((next.x - p.x) * 0.3 + p.tx * LOOK_AHEAD * 0.7) * ahead - p.tz * pan,
      p.y + 0.5 + 0.66 * intro + (next.y - p.y) * ahead,
      p.z + ((next.z - p.z) * 0.3 + p.tz * LOOK_AHEAD * 0.7) * ahead + p.tx * pan,
    );
    camera.lookAt(aim);

    const fov = (stacked ? 66 : 55) - intro * (stacked ? 0 : 10) + boost * 1.8;
    const x = stacked ? 0 : -0.18 * width * intro;
    const y = stacked ? Math.min(0.145, Math.max(0.052, 153 / height - 0.13)) * height * (1 - intro) : 0;
    const view = camera.view;
    if (camera.fov !== fov || !view || view.offsetX !== x || view.offsetY !== y ||
      view.fullWidth !== width || view.fullHeight !== height) {
      camera.fov = fov;
      camera.setViewOffset(width, height, x, y, width, height);
    }
    const hit = race.impact;
    if (hit && !hit.projected) {
      const p = sample(hit.distance, hit.offset);
      camera.updateMatrixWorld();
      aim.set(p.x, p.y + 0.8, p.z).project(camera);
      hit.screenX = Math.max(0.22, Math.min(0.78, 0.5 + aim.x * 0.5));
      hit.screenY = Math.max(0.39, Math.min(0.57, 0.35 - aim.y * 0.5));
      hit.projected = true;
    }
  };
}
