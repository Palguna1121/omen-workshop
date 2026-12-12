import { Euler, MathUtils, Matrix4, Quaternion, Vector3 } from "three";
import { destinations, type BeachWalk, type Point } from "./navigation";

export const joint = {
  fixed: 0, chest: 1, head: 2, eye: 3, iris: 4, brow: 5, smile: 6,
  waveArm: 7, waveHand: 8, reachArm: 9, reachHand: 10, reel: 11,
} as const;
export type Joint = (typeof joint)[keyof typeof joint];
type Inspection = "merchant" | "kiosk" | null | undefined;
type Guest = Pick<BeachWalk, "x" | "z" | "target">;
type Gesture = "tend" | "offer" | "survey";
const counter = destinations.shop;
const { sin, cos, atan2 } = Math;
const { smoothstep, damp, clamp } = MathUtils;

function arc(t: number, start: number, up: number, hold: number, end: number) {
  return smoothstep(t, start, up) * (1 - smoothstep(t, hold, end));
}

/**
 * A single clock inside the beach's existing frame budget, not an animation
 * loop. The head follows the customer, the eyes lead, both hands have separate
 * pivots and one stays planted while the other works. No mesh rebuilds.
 */
export class RanuPose {
  readonly joints = Array.from({ length: Object.keys(joint).length }, () => new Matrix4());
  private readonly euler = new Euler();
  private readonly rotation = new Quaternion();
  private readonly pivot = new Vector3();
  private readonly scale = new Vector3();
  private readonly offset = new Vector3();

  private time = 0;
  private gesture: Gesture = "survey";
  private start = -5;
  private next = 2.6;
  private near = false;
  private wasInspecting = false;
  private lastWelcome = -10;
  private blinkAt = 1.87;
  private gaze = 0;
  private inclination = 0;
  private turn = 0;
  private seed = 157;
  private resting = true;

  private variation() {
    this.seed = (Math.imul(this.seed, 1664525) + 1013904223) >>> 0;
    return this.seed / 4294967296;
  }

  // Bind positions are already in world space, including the kiosk offset.
  private pose(id: Joint, x: number, y: number, z: number, rx: number, ry: number, rz: number,
    dx = 0, dy = 0, dz = 0, sx = 1, sy = 1) {
    this.rotation.setFromEuler(this.euler.set(rx, ry, rz, "ZXY"));
    this.pivot.set(counter.x + x, y, z);
    this.scale.set(sx, sy, 1);
    this.offset.copy(this.pivot).multiply(this.scale).applyQuaternion(this.rotation);
    this.pivot.sub(this.offset);
    this.pivot.x += dx; this.pivot.y += dy; this.pivot.z += dz;
    return this.joints[id].compose(this.pivot, this.rotation, this.scale);
  }

  private begin(gesture: Gesture) {
    this.gesture = gesture;
    this.start = this.time;
    this.next = this.time + 6.3 + 2.45 * this.variation();
  }

  step(dt: number, walk: Guest, inspection: Inspection, camera: Point, reduced: boolean, visible: boolean) {
    const dx = walk.x - counter.x, dz = walk.z - counter.z;
    const d2 = dx * dx + dz * dz;
    const looking = Boolean(inspection);
    const atShop = looking || (walk.z > 1 && (walk.target === "shop" && d2 < 25 ||
      d2 < (this.near ? 3.15 ** 2 : 2.12 ** 2)));

    if (reduced || (!looking && (!visible || d2 > 12 ** 2))) {
      if (!this.resting) {
        for (const matrix of this.joints) matrix.identity();
        this.turn = this.gaze = this.inclination = 0;
        this.lastWelcome = this.time - 10;
        this.resting = true;
        this.start = this.time - 5;
        this.next = this.time + 3;
      }
      this.near = atShop;
      this.wasInspecting = looking;
      return;
    }

    // No catch-up when the browser tab or the shop inventory has been paused.
    this.resting = false;
    const step = clamp(dt, 0, .1);
    const t = this.time += step;
    if ((!this.near && atShop || looking && !this.wasInspecting) && t - this.lastWelcome > 6) {
      this.lastWelcome = t;
      this.next = t + 3.45 + 2.45 * this.variation();
    } else if (t >= this.next) {
      if (this.start < this.lastWelcome) this.begin("tend");
      else if (this.gesture === "tend") this.begin(atShop ? "offer" : "survey");
      else this.begin(this.variation() < .65 ? "tend" : "survey");
    }
    this.near = atShop;
    this.wasInspecting = looking;

    const u = t - this.start, v = t - this.lastWelcome;
    // A customer can arrive halfway through checking a reel. Ease back to
    // the counter while raising the other hand, never snap to the bind pose.
    const work = this.start < this.lastWelcome ? 1 - smoothstep(v, 0, .46) : 1;
    const wave = arc(v, .11, .67, 1.43, 2.11);
    const nod = arc(v, .11, .49, .54, .98) - .27 * arc(v, .74, 1.06, 1.1, 1.49);
    const present = this.gesture === "offer" ? work * arc(u, .32, 1.07, 1.95, 2.74) : 0;
    const sort = this.gesture === "tend" ? work * arc(u, .33, 1.16, 2.05, 2.88) : 0;
    const touch = this.gesture === "tend" ? work * arc(u, .89, 1.24, 1.99, 2.32) : 0;
    const twist = touch * arc(u, 1.17, 1.67, 1.8, 2.22);
    const lift = this.gesture === "tend" ? work * arc(u, .32, .85, 2.38, 2.91) : 0;
    const down = this.gesture === "tend" ? work * arc(u, 0, .73, 2.09, 2.92) : 0;
    const glance = this.gesture === "offer" ? work * arc(u, 0, .51, 1.13, 1.89) : 0;
    const survey = this.gesture === "survey" ? work * arc(u, 0, 1.1, 2.31, 3.8) : 0;

    // Only look at the inspection lens in portrait mode. In the wide kiosk
    // view the player is still standing in front of the counter.
    const target = inspection === "merchant" ? camera : walk;
    const aim = clamp(atan2(target.x - counter.x, Math.max(.4, target.z - .16)), -.56, .56);
    const attention = atShop ? aim : .126 * sin(t * .53);
    const yaw = attention * (1 - .86 * down - glance) - .36 * glance + .31 * survey;
    this.inclination = damp(this.inclination, atShop && !looking ? .073 : .013, 6.5, step);
    this.turn = damp(this.turn, yaw, 5.7, step);
    this.gaze = damp(this.gaze, yaw, 16, step);
    const breath = sin(t * 1.46) + .19 * sin(t * 2.92 - .35);
    const chest = this.pose(joint.chest, 0, .87, .06,
      .014 + .064 * down + .025 * nod + .008 * breath, .14 * this.turn,
      .011 * sin(t * .83) + .017 * wave + .016 * present, 0, 0, 0, 1, 1 + .009 * breath);
    const head = this.pose(joint.head, 0, 1.49, .114,
      this.inclination + .176 * nod + .381 * down + .195 * glance + .017 * sin(t * 1.25),
      .82 * this.turn + .019 * sin(t * .94), .027 * cos(t * .86) - .048 * wave - .073 * glance,
    ).premultiply(chest);

    // Lids close faster than they reopen. The rims, temples and brim stay rigid.
    if (t > this.blinkAt + .24) this.blinkAt = t + 2.56 + 3.6 * this.variation();
    const blink = arc(t - this.blinkAt, 0, .072, .097, .218);
    const eye = this.pose(joint.eye, 0, 1.718, .269, 0, 0, 0, 0, 0, 0, 1, 1 - .932 * blink).premultiply(head);
    const track = clamp(.014 * (this.gaze - this.turn) + .0043 * this.gaze, -.0048, .0048);
    this.joints[joint.iris].makeTranslation(track, -.0019 * down, 0).premultiply(eye);
    this.joints[joint.brow].makeTranslation(0, .0085 * wave - .004 * down + .0041 * present, 0).premultiply(head);
    this.pose(joint.smile, 0, 1.59, .29, 0, 0, 0,
      0, .0026 * wave, 0, 1 + .086 * wave, 1 + .18 * wave * sin(11 * v)).premultiply(head);

    // Lift from the elbow; a softer, delayed wrist turn brings the palm out.
    const sway = wave * arc(v, .44, .82, 1.22, 1.64);
    const arm = this.pose(joint.waveArm, -.35, 1.108, .242,
      -1.31 * wave - .62 * present, -.043 * wave - .756 * present,
      .13 * sway * sin((v - .62) * 8.46), 0, .043 * wave, .012 * wave);
    this.pose(joint.waveHand, -.254, 1.055, .552,
      -.47 * wave + .19 * present, -.05 * wave - .245 * sway * sin((v - .72) * 8.46),
      .19 * wave - .89 * present).premultiply(arm);

    // His other hand reaches across to check the spool. Raise it first, lower
    // the fingertips to the brass tab, turn, and let go before drawing back.
    const reach = this.pose(joint.reachArm, .35, 1.106, .242,
      -.489 * sort + .121 * touch, -.421 * sort + .042 * twist, 0, 0, .03 * lift);
    this.pose(joint.reachHand, .254, 1.055, .552,
      .07 * touch, -.023 * twist, .14 * twist).premultiply(reach);
    this.pose(joint.reel, .017, 1, .489, 0, -.92 * twist, 0, .013 * twist, 0, .027 * twist);
  }
}
