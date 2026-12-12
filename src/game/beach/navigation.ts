import { TouchAxes } from "./touchAxes";
import { boatLanding } from "./seaBoat";
import { spots, spotIds, type SpotId } from "./spots";

/** XZ world coordinates. Positive Z points back towards the workshop. */
export type Point = { x: number; z: number };
export type Station = "shop" | "fire" | "boat" | FishingStation;
export type FishingStation = "fish" | "cove" | "reef";

export function stationFor(spot: SpotId): FishingStation {
  return spot === "pier" ? "fish" : spot;
}

export function spotFor(station: Station | null): SpotId | undefined {
  if (station === "fish") return "pier";
  if (station === "reef" || station === "cove") return station;
}

export const destinations = {
  shop: { x: -4.35, z: 1.75, reach: 1.32 },
  fish: spots.pier,
  cove: spots.cove,
  reef: spots.reef,
  boat: boatLanding,
  fire: { x: 2.55, z: 2.4, reach: 1.28 },
} as const;
export const fire = { x: 3.8, z: 0.75 };
export const shore = -2.65;
export const dockEnd = spots.pier.end;
const platforms = [...spotIds.map(id => spots[id]), boatLanding];
export const beachMaxX = 9.6;
export function deckHeight(x: number,z: number) {
  if (Math.abs(x-boatLanding.x) <= boatLanding.halfWidth+.22 && z < shore+.28 && z >= boatLanding.end-.13) return .08;
  return onDeck(x,z) ? .038 : 0;
}
export function onDeck(x: number, z: number) {
  return z < shore + 0.28 && platforms.some(site => Math.abs(x - site.x) <= site.halfWidth + 0.33 && z >= site.end - 0.15);
}

export function canStand(x: number, z: number) {
  if (z < shore) return platforms.some(site => Math.abs(x - site.x) <= site.halfWidth && z >= site.end);
  if (x < -8 || x > beachMaxX || z > 8) return false;
  // Reserve clearance for the player around the kiosk, logs and coals.
  if (x > -6.58 && x < -2.15 && z < 1.2) return false;
  return !(x > 2.15 && x < 5.05 && z > -0.49 && z < 2.32);
}

function distance(a: Point, b: Point) {
  return Math.hypot(b.x - a.x, b.z - a.z);
}

export function nearby(player: Point): Station | null {
  for (const id of ["shop", "fish", "fire", "cove", "reef", "boat"] as const) {
    const target = destinations[id];
    if (distance(player, target) <= target.reach) return id;
  }
  return null;
}

// Tiny visibility graph, not a physics/navmesh dependency. Every path crossing
// the shore goes through the dock mouth, never diagonally across open water.
const corners = [
  { x: -6.66, z: 1.29 }, { x: -2.06, z: 1.29 },
  { x: 2.06, z: -0.57 }, { x: 5.14, z: -0.57 },
  { x: 2.06, z: 2.4 }, { x: 5.14, z: 2.4 },
  ...platforms.flatMap(site => [-1, 1].map(side => ({ x: site.x + side * (site.halfWidth - 0.06), z: shore + 0.07 }))),
];

const xEdges = [-6.58, -2.15, 2.15, 5.05, ...platforms.flatMap(site => [site.x - site.halfWidth, site.x + site.halfWidth])];

function clear(a: Point, b: Point) {
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  // Split the segment at every boundary; a midpoint is sufficient inside
  // each resulting cell, including paths tangent to a corner.
  const cuts = [0, 1];
  if (dx) for (const x of xEdges) {
    const t = (x - a.x) / dx;
    if (t > 0 && t < 1) cuts.push(t);
  }
  if (dz) for (const z of [shore, -0.49, 1.2, 2.32]) {
    const t = (z - a.z) / dz;
    if (t > 0 && t < 1) cuts.push(t);
  }
  cuts.sort((u, v) => u - v);
  for (let i = 1; i < cuts.length; i++) {
    const mid = (cuts[i - 1] + cuts[i]) / 2;
    if (!canStand(a.x + mid * dx, a.z + mid * dz)) return false;
  }
  return true;
}

export function findRoute(start: Point, goal: Point): Point[] {
  if (!canStand(goal.x, goal.z)) return [];
  if (clear(start, goal)) return [goal];
  const nodes = [start, goal, ...corners];
  const best = nodes.map(() => Infinity);
  const parents: number[] = [];
  const done = new Set<number>();
  best[0] = 0;
  while (done.size < nodes.length) {
    let i = -1;
    for (let j = 0; j < nodes.length; j++) {
      if (!done.has(j) && (i === -1 || best[j] < best[i])) i = j;
    }
    if (!Number.isFinite(best[i])) break;
    if (i === 1) {
      const route: Point[] = [];
      for (let k = i; k > 0; k = parents[k]) route.unshift(nodes[k]);
      return route;
    }
    done.add(i);
    for (let j = 0; j < nodes.length; j++) {
      if (done.has(j)) continue;
      const cost = best[i] + distance(nodes[i], nodes[j]);
      if (cost < best[j] && clear(nodes[i], nodes[j])) {
        best[j] = cost;
        parents[j] = i;
      }
    }
  }
  return [];
}

export class BeachWalk {
  x = 0;
  z = 5.65;
  heading = Math.PI;
  speed = 0;
  seated = false;
  yaw = 0;
  tilt = 0;
  viewRevision = 0;
  keys = new Set<string>();
  readonly stick = new TouchAxes();
  path: Point[] = [];
  target: Station | null = null;

  look(dx: number, dy: number, fishing: boolean) {
    // Free orbit on the shore; keep the lure visible during a cast.
    this.yaw -= dx;
    this.yaw = fishing ? Math.max(-0.35, Math.min(0.35, this.yaw)) : Math.atan2(Math.sin(this.yaw), Math.cos(this.yaw));
    this.tilt = Math.max(fishing ? -0.09 : -0.15, Math.min(fishing ? 0.14 : 0.44, this.tilt + dy));
    this.viewRevision++;
  }

  faceSea() {
    this.yaw = this.tilt = 0;
    this.viewRevision++;
  }

  stand() {
    this.seated = false;
  }

  shoreLanding() {
    this.stop();
    this.x = boatLanding.x;
    this.z = boatLanding.z;
    // Omen steps off the bow facing land. Forward now leads down the pier.
    this.heading = 0;
    this.yaw = Math.PI;
    this.tilt = 0;
    this.viewRevision++;
  }

  boardingAnimation(active: boolean) { this.speed = active ? 2.55 : 0; }

  stop() {
    this.path = [];
    this.target = null;
    this.keys.clear();
    this.stick.clear();
    this.speed = 0;
  }

  go(point: Point, target: Station | null = null) {
    const route = findRoute(this, point);
    if (!route.length) return;
    this.seated = false;
    this.keys.clear();
    this.stick.clear();
    this.path = route;
    this.target = target;
  }

  /** Return the station exactly once when a shortcut arrives. */
  step(seconds: number): Station | null {
    const dt = Math.min(seconds, 0.06);
    const keys = this.keys;
    const right = Number(keys.has("KeyD") || keys.has("ArrowRight")) - Number(keys.has("KeyA") || keys.has("ArrowLeft"));
    const back = Number(keys.has("KeyS") || keys.has("ArrowDown")) - Number(keys.has("KeyW") || keys.has("ArrowUp"));
    const digital = right || back;
    const x = digital ? right : this.stick.x, z = digital ? back : this.stick.y;
    const c = Math.cos(this.yaw), s = Math.sin(this.yaw);
    const dx = c * x + s * z, dz = c * z - s * x;
    const oldX = this.x;
    const oldZ = this.z;
    let arrived: Station | null = null;
    if (dx || dz) {
      this.path.length = 0;
      this.target = null;
      this.seated = false;
      const stride = digital
        ? (keys.has("ShiftLeft") || keys.has("ShiftRight") ? 5 : 3.15) * dt / Math.hypot(dx, dz)
        : 5 * dt;
      if (canStand(this.x + dx * stride, this.z)) this.x += dx * stride;
      if (canStand(this.x, this.z + dz * stride)) this.z += dz * stride;
    } else if (this.path.length) {
      const next = this.path[0];
      const d = distance(this, next);
      const stride = 4.8 * dt;
      if (d <= stride) {
        this.x = next.x;
        this.z = next.z;
        this.path.shift();
        if (!this.path.length) {
          arrived = this.target;
          this.target = null;
        }
      } else {
        this.x += (next.x - this.x) / d * stride;
        this.z += (next.z - this.z) / d * stride;
      }
    }
    this.speed = Math.hypot(this.x - oldX, this.z - oldZ) / Math.max(dt, 0.0001);
    if (this.speed > 0.05) this.heading = Math.atan2(this.x - oldX, this.z - oldZ);
    if (arrived) {
      this.seated = arrived === "fire";
      this.heading = this.seated ? Math.atan2(fire.x - this.x, fire.z - this.z) : Math.PI;
      this.speed = 0;
    }
    return arrived;
  }
}
