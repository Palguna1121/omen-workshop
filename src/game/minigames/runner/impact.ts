import type { Obstacle } from "./simulation";

// A monotonic ease keeps each beat at the same time on fast and slow devices.
function ease(t: number, start: number, end: number) {
  const u = Math.max(0, Math.min(1, (t - start) / (end - start)));
  return u * u * (3 - 2 * u);
}

/** Sample the supplied rig's defeat clip in seconds, not at a guessed frame
 * rate. Blend the running pose out before the stagger or knee drop takes over. */
export function impactPose(kind: Obstacle, t: number) {
  // Small offsets compensate for the supplied clip's sole heights on contact.
  const contact = 0.024 * (1 - ease(t, 0, 0.1));
  const settle = ease(t, 0, 0.42);
  const recoil = ease(t, 0, 0.19) - ease(t, 0.18, 0.68);
  const drop = ease(t, 0.36, 0.86);
  if (kind === "hurdle") {
    // Toe catches; bar folds away and Omen pitches over it, hands out.
    const spill = ease(t, 0.02, 0.73);
    return {
      sample: 2.04 + 0.65 * settle + 1.04 * drop,
      forward: 1.42 * spill,
      height: contact + 0.115 * recoil + 0.123 * ease(t, 0, 0.3),
      pitch: 0.26 * recoil, yaw: -0.13 * spill, roll: -0.11 * recoil,
      propTilt: -1.48 * ease(t, 0, 0.27), propY: -0.13 * ease(t, 0, 0.27), propZ: 0,
    };
  }
  if (kind === "lintel") {
    // Head jolts back first, then both knees bend as the overhead rail springs up.
    const bob = Math.sin(t * Math.PI * 4) * (1 - t) ** 3;
    return {
      sample: 0.45 + 0.64 * ease(t, 0, 0.19) + 0.39 * settle + 1.36 * drop,
      forward: -0.35 * settle,
      height: contact + 0.029 * recoil + 0.036 * Math.sin(Math.PI * drop),
      pitch: -0.085 * recoil + 0.18 * drop, yaw: 0.08 * drop, roll: 0.09 * bob,
      propTilt: 0, propY: 0.175 * bob, propZ: 0,
    };
  }
  // Shoulder hits the crate sideways; heels slide back and the body twists.
  return {
    sample: 0.3 + 0.87 * ease(t, 0, 0.33) + 1.04 * ease(t, 0.23, 1),
    forward: -0.52 * settle,
    height: contact + 0.043 * recoil + 0.014 * drop,
    pitch: -0.1 * recoil, yaw: 0.68 * recoil + 0.37 * drop, roll: 0.15 * recoil,
    propTilt: -0.08 * recoil, propY: 0, propZ: -0.22 * settle,
  };
}
