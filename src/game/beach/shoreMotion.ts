import { MathUtils } from "three";
import { contactDepth, sandEdge, swashCycle, swashReach } from "./coastline";
import { canStand, destinations, onDeck, shore, type BeachWalk, type Point } from "./navigation";
import { spots } from "./spots";

const platforms = [...Object.values(spots),destinations.boat];
const stride = .57, runStride = .76;
export const printLifetime = 14;

export type Imprint = Point & {
  dx: number; dz: number; side: number; age: number; opacity: number; erosion: number;
};
type Movement = Pick<BeachWalk, "x" | "z" | "speed" | "seated">;

// Reserve the sole's margin too, not just the player's centre point. This
// keeps a sideways step from hanging over the edge of a plank or a rock.
export function onFooting(x: number, z: number) {
  if (z < shore || !canStand(x,z) || onDeck(x,z)) return false;
  if (z < shore + .49 && platforms.some(site => Math.abs(site.x - x) < site.halfWidth + .66)) return false;
  return true;
}

/** Fixed pool, sampled by distance along actual movement, never by framerate. */
export class SandTrail {
  readonly prints: Imprint[];
  private next = 0;
  private side = 1;
  private gap = .26;
  private x = 0;
  private z = 0;
  private linked = false;
  constructor(capacity = 36) {
    this.prints = Array.from({ length: capacity }, () => ({
      x: 0, z: 0, dx: 0, dz: 1, side: 1, opacity: 0, age: 0, erosion: 0,
    }));
  }

  follow(walk: Movement, aboard: boolean) {
    const { x,z,speed } = walk;
    const dx = x - this.x, dz = z - this.z, distance = Math.hypot(dx,dz);
    const walking = !aboard && !walk.seated && onFooting(x,z);
    if (!this.linked || !walking || distance > .55) {
      // Disembark, return from an inspection or teleport: no connecting trail.
      this.gap = .26;
    } else if (distance > 1e-6) {
      if (distance >= this.gap) {
        const ux = dx / distance, uz = dz / distance;
        const left = this.side * .112;
        const px = this.x + ux*this.gap + uz*left;
        const pz = this.z + uz*this.gap - ux*left;
        if (onFooting(px,pz)) {
          const print = this.prints[this.next];
          print.x = px; print.z = pz;
          // Rotate the two treads very slightly outward.
          print.dx = ux*.9968 + uz*this.side*.08;
          print.dz = uz*.9968 - ux*this.side*.08;
          print.side = this.side;
          print.age = print.erosion = 0;
          print.opacity = 1;
          this.next = (this.next+1) % this.prints.length;
        }
        this.gap += speed > 4 ? runStride : stride;
        this.side *= -1;
      }
      this.gap -= distance;
    }
    this.linked = walking;
    this.x = x; this.z = z;
  }

  fade(dt: number, tideTime: number, wind: number, cover: number) {
    const reach = swashReach(wind,cover);
    for (const print of this.prints) {
      if (print.opacity <= 0) continue;
      print.age += dt * (1 + .37*cover);
      if (print.z < -1.72) {
        // Same phase as coastline.ts. Water permanently erases loose sand;
        // a retreating wave must never reveal an old impression again.
        const u = tideTime / swashCycle + .058*Math.sin(print.x*.47) + .014*print.x;
        const phase = u - Math.floor(u);
        const front = reach * (-.72 + 1.54*MathUtils.smoothstep(phase,.19,.63)
          - 1.54*MathUtils.smoothstep(phase,.66,.99));
        const contact = sandEdge(print.x,print.z) + contactDepth;
        const wet = MathUtils.smoothstep(front,contact-.18,contact+.07);
        print.erosion += wet*dt*(phase >= .63 ? 2.65 : .77);
      }
      print.opacity = Math.max(0,1-print.erosion) * (1-MathUtils.smoothstep(print.age,6,printLifetime));
    }
  }
}

const lanes = [
  // Between the camp and kiosk, along the surf, and behind the merchant.
  { left: -3.62, right: -.48, z: 3.62, start: -1.58, amp: .41, size: .96 },
  { left: 1.94, right: 5.02, z: -1.88, start: 2.43, amp: .18, size: 1.04 },
  { left: -5.84, right: -1.94, z: -2.1, start: -3.16, amp: .072, size: .84 },
] as const;

export class SandCrab {
  private readonly lane: typeof lanes[number];
  private direction: number;
  private wait = 0;
  private leg = 0;
  private turn = 0;
  private speed = 0;
  x: number;
  z = 0;
  heading = 0;
  gait = 0;
  stride = 0;
  readonly size: number;
  constructor(readonly id: number) {
    this.lane = lanes[id];
    this.size = this.lane.size;
    this.x = this.lane.start;
    this.direction = id === 1 ? -1 : 1;
    this.position();
  }

  private position() {
    const u = this.x*1.48 + this.id*2.12;
    this.z = this.lane.z + this.lane.amp*Math.sin(u);
    this.heading = Math.atan(1.48*this.lane.amp*Math.cos(u));
  }

  step(dt: number, player: Point | null) {
    const { left, right } = this.lane;
    const near = !!player && Math.hypot(player.x-this.x,player.z-this.z)<1.3;
    if (near && player) {
      this.direction = player.x >= this.x ? -1 : 1;
      this.wait = 0;
    } else if (this.leg <= 0 && this.wait <= 0) {
      this.leg = .45+.35*(1+Math.sin(++this.turn*5.18 + this.id*4.7));
      if (this.x < left+.13) this.direction = 1;
      else if (this.x > right-.13) this.direction = -1;
      else if (this.turn % 3 === 0) this.direction *= -1;
    }
    this.wait = Math.max(0,this.wait-dt);
    const target = this.wait > 0 ? 0 : this.direction*(near ? .92 : .31+.04*this.id);
    this.speed = MathUtils.damp(this.speed,target,near ? 19 : 11,dt);
    const x0 = this.x, z0 = this.z;
    this.x = MathUtils.clamp(x0+this.speed*dt,left,right);
    this.position();
    const d = Math.hypot(this.x-x0,this.z-z0);
    if (!near && this.leg > 0) {
      this.leg -= d;
      if (this.leg <= 0 || this.x === left || this.x === right) {
        this.wait = .36+.31*(1+Math.cos(5.72*this.turn+this.id));
        this.leg = 0;
      }
    }
    this.gait += Math.sign(this.x-x0)*d*30;
    this.stride = Math.min(1,d/Math.max(.001,dt)/.30);
  }
}
