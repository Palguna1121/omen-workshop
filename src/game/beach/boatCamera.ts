import { MathUtils } from "three";
import { lighthouseX } from "./headland";
import { decorativeMooring, type SeaBoat } from "./seaBoat";
import type { BeachWalk } from "./navigation";

type Skiff = Pick<SeaBoat,"x" | "z" | "height" | "cover" | "surface">;

// Clamp the input itself so reversing a drag moves immediately at either stop.
export const boatTilt = (tilt: number) => MathUtils.clamp(tilt,-.105,.385);

/** World-space orbit. The pivot is fixed to the deck, not the previous
 * camera position, so accelerating or reversing never sends the hull off-centre. */
export function boatOrbit(boat: Skiff, heading: number, view: Pick<BeachWalk,"yaw" | "tilt">,
  portrait: number, zoom: number, hullHeight = boat.height, detail = 0) {
  const settle = detail*(1-MathUtils.smoothstep(Math.abs(view.yaw),.14,.43));
  const yaw = heading + zoom*.48 + settle*(.60-.15*portrait) + view.yaw*(1-(.37+.26*portrait)*zoom);
  const s = Math.sin(yaw), c = Math.cos(yaw);
  // While fishing shift only half a metre towards the cast to make space for the lure.
  const px = boat.x - .54*zoom*Math.sin(heading);
  const pz = boat.z - .54*zoom*Math.cos(heading);
  const py = hullHeight + .8 - .21*zoom;
  const nominal = 6.45 + 1.86*portrait + .35*zoom - settle*(1.68+.17*portrait);
  let radius = nominal;

  // Shorten gently as the line of sight crosses the tower. The island lies
  // outside the navigable basin; the camera boom, unlike the hull, can reach it.
  const dx = lighthouseX-px, dz = -26-pz;
  const forward = s*dx + c*dz, lateral = Math.abs(c*dx-s*dz);
  if (forward>0 && lateral<4) {
    const edge = MathUtils.smoothstep(lateral,1.55,4);
    radius = MathUtils.lerp(Math.min(nominal,Math.max(3.65,forward-1.72)),nominal,edge);
  }

  const x = px+s*radius, z = pz+c*radius;
  // Give the sky and approaching swells room to breathe while rowing.
  // Preserve the established rod/bobber framing throughout the fishing HUD.
  const cruising=.208+.057*portrait+.023*boat.cover;
  const wanted=MathUtils.lerp(cruising,.264+.035*boat.cover,zoom)+boatTilt(view.tilt);
  let rise = radius*Math.tan(wanted);
  // Keep both the eye and its sightline clear of swells. These are the same
  // inexpensive analytic samples that drive the hull, not a scene raycast.
  for (let i=2; i<=4; i++) {
    const u = i*.25;
    const wx = px+s*radius*u, wz = pz+c*radius*u;
    const sea = boat.surface(wx,wz);
    const shoal = 1-MathUtils.smoothstep(Math.hypot(wx-lighthouseX,wz+26),2.6,4.2);
    const hut = 1-MathUtils.smoothstep(Math.hypot(wx-lighthouseX+1.49,wz+26.32),1.2,2.4);
    const deck = Math.max(sea+.22+.42*u,shoal*1.25,hut*2.35);
    rise = Math.max(rise,(deck-py)/u);
  }
  // The moored outrigger's mast can pass between the lens and the player.
  const mx = decorativeMooring.x-px, mz = decorativeMooring.z-pz;
  const along = s*mx+c*mz, across = Math.abs(c*mx-s*mz);
  if (along>0 && along<radius+2 && across<2.4) {
    const clear = (1-MathUtils.smoothstep(across,.62,2.4))*(1-MathUtils.smoothstep(along,radius,radius+2));
    rise = Math.max(rise,(3.42-py)*radius/Math.max(2,along-.45)*clear);
  }
  // Re-aim at the same point after applying clearance. Compensate the field
  // of view for a shorter boom rather than cropping a broadside on a phone.
  const fov = 52+portrait*16;
  const framed = Math.atan(Math.tan(fov*Math.PI/360)*nominal/radius)*360/Math.PI;
  return { x, y:py+rise, z, pitch:Math.atan2(rise,radius), yaw, fov:Math.min(98,framed) };
}
