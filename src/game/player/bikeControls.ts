import { MathUtils, Quaternion, Vector3 } from "three";
import type { RapierContext } from "@react-three/rapier";
import { GROUND_TOP } from "../world/layout";
import { ARCADE_GATE } from "../config";
import { bikeHalf, type BikeClear } from "./bike";

// The pedestrian capsule remains the dynamic player body. The bike's long
// footprint is checked independently against every static scene collider.
export function bikeClearance({ world, rapier }: Pick<RapierContext,"world"|"rapier">): BikeClear {
  const vehicle = new rapier.Cuboid(bikeHalf.x,bikeHalf.y,bikeHalf.z);
  const walker = new rapier.Capsule(.49,.34);
  const point = new Vector3(), rotation = new Quaternion(), up = new Vector3(0,1,0);
  return (x,z,heading,walking) => {
    // The wood uprights have no physical collider on foot. Keep the moving
    // vehicle clear without blocking travel through the open centre.
    if (Math.abs(x-ARCADE_GATE[0])<2.65 && Math.abs(z-ARCADE_GATE[2])<2) {
      const c = Math.cos(heading), s = Math.sin(heading);
      for (const post of [-.87,.87]) {
        const dx = ARCADE_GATE[0]+Math.cos(.42)*post-x;
        const dz = ARCADE_GATE[2]+Math.sin(.42)*post-z;
        if (Math.abs(dx*c-dz*s)<.52 && Math.abs(dx*s+dz*c)< (walking ? .52 : 1.23)) return false;
      }
    }
    point.set(x,GROUND_TOP+.9,z);
    rotation.setFromAxisAngle(up,heading);
    return !world.intersectionWithShape(point,rotation,walking ? walker : vehicle,
      rapier.QueryFilterFlags.ONLY_FIXED | rapier.QueryFilterFlags.EXCLUDE_SENSORS);
  };
}

function axis(v: number) {
  const dead = .16;
  return Math.sign(v)*MathUtils.clamp((Math.abs(v)-dead)/(1-dead),0,1);
}
export class BikePad {
  x = 0;
  y = 0;
  gas = 0;
  fast = false;
  brake = false;
  action = false;
  private held = false;
  private disabled = false;
  read(pad: Gamepad | undefined, blocked: boolean) {
    const pressed = (pad?.buttons[0]?.value ?? 0)>.55;
    this.action = !blocked && pressed && !this.held;
    this.held = pressed;
    if (!pad || blocked) {
      this.x = this.y = this.gas = 0;
      this.fast = this.brake = false;
      return;
    }
    this.x = axis(pad.axes[0] || 0);
    this.y = axis(pad.axes[1] || 0);
    const trigger = (pad.buttons[7]?.value ?? 0) - (pad.buttons[6]?.value ?? 0);
    this.gas = Math.abs(trigger)>.07 ? trigger : -this.y;
    this.fast = Boolean(pad.buttons[5]?.pressed);
    this.brake = Boolean(pad.buttons[1]?.pressed);
  }
  poll(blocked: boolean) {
    if (this.disabled || !navigator.getGamepads) return;
    try {
      const pads = navigator.getGamepads();
      this.read(pads.find(pad=>pad?.connected && pad.mapping==="standard") ?? undefined,blocked || document.hidden);
    } catch {
      // An embedded portfolio may not be granted Gamepad permissions.
      this.read(undefined,true);
      this.disabled = true;
    }
  }
}

