import { TouchAxes } from "./touchAxes";
import { MathUtils } from "three";
import { seaLevel } from "./coastline";
import { defaultWind, surfaceHeight, weatherAmount, windAmount } from "./ocean";
import type { WeatherMode } from "./weather";
import { makeRowRig, stepRowRig } from "./rowing";

export const boatLanding = { x: 8.8, z: -10.22, end: -10.65, reach: 1.08, halfWidth: .69 } as const;
export const boatMooring = { x: 8.8, z: -12.54 } as const;
export const decorativeMooring = { x: -7.58, z: -16 } as const;
export const offshoreZ = -21.5;
export const boatDeck = .32;
export const boatSeatZ = .19;
export const bluewaterZ = -52;
export const boatLookout = { minX: -34, maxX: 34, minZ: -76, maxZ: boatMooring.z };
export function seaWidth(z: number) {
  return MathUtils.lerp(11.7,boatLookout.maxX,MathUtils.smoothstep(-z,35,49));
}
type Point = { x: number; z: number };
type Keys = ReadonlySet<string>;
export type BoatMode = "ashore" | "driving" | "anchored" | "returning";
const angle = (value: number) => Math.atan2(Math.sin(value), Math.cos(value));
const any = (keys: Keys, a: string, b: string) => Number(keys.has(a) || keys.has(b));

export function canSail(x: number, z: number) {
  return Math.abs(x) <= seaWidth(z) && z >= boatLookout.minZ && z <= boatLookout.maxZ
    && Math.hypot(x - decorativeMooring.x, z - decorativeMooring.z) >= 2.85;
}

export class SeaBoat {
  x: number = boatMooring.x;
  z: number = boatMooring.z;
  heading = 0;
  speed = 0;
  time = 0;
  wind = defaultWind;
  cover = 0;
  height = seaLevel;
  pitch = 0;
  roll = 0;
  mode: BoatMode = "ashore";
  ready = false;
  readonly touch = new Set<string>();
  readonly stick = new TouchAxes();
  readonly row = makeRowRig();
  sitting = false;
  boarding = false;
  reduced = false;
  get wakeSpeed() { return this.mode === "returning" && this.path.length === 1 ? -this.speed : this.speed; }
  seated(ready: boolean) { this.sitting = ready; }
  private path: Point[] = [];

  board() {
    if (this.mode !== "ashore") return false;
    this.mode = "driving";
    this.boarding = true;
    return true;
  }

  anchor() {
    if (this.mode !== "driving" || !this.ready) return false;
    this.mode = "anchored";
    this.stop();
    return true;
  }

  liftAnchor() {
    if (this.mode !== "anchored") return;
    this.mode = "driving";
    this.ready = this.z <= offshoreZ;
  }

  stop() {
    this.speed = 0;
    this.touch.clear();
    this.stick.clear();
  }

  returnToPier() {
    if (this.mode !== "driving") return false;
    this.mode = "returning";
    this.boarding = false;
    this.stop();
    this.path = [];
    // Stay outside the jukung's mooring circle on the way across the bay.
    // The bow ends facing seaward so the stern is always safe to step off.
    if (this.x < -4.5 && this.z > -20.5) {
      this.path.push({ x: this.x, z: this.z < decorativeMooring.z ? -21.5 : boatMooring.z });
    }
    this.path.push({ x: boatMooring.x, z: Math.min(this.path.at(-1)?.z ?? this.z, -15.7) }, boatMooring);
    return true;
  }

  step(raw: number, keys: Keys) {
    const dt = MathUtils.clamp(raw, 0, .08);
    const wasReady = this.ready;
    this.boarding = false;
    if (this.mode === "driving") {
      const up = any(keys, "KeyW", "ArrowUp") || this.touch.has("KeyW");
      const down = any(keys, "KeyS", "ArrowDown") || this.touch.has("KeyS");
      const left = any(keys, "KeyA", "ArrowLeft") || this.touch.has("KeyA");
      const right = any(keys, "KeyD", "ArrowRight") || this.touch.has("KeyD");
      const throttle = up || down ? Number(up)-Number(down) : -this.stick.y;
      // Small sideways deviations should not cause a gradual course drift.
      const turn = this.stick.x;
      const steering = left || right ? Number(left)-Number(right)
        : -Math.sign(turn)*Math.max(0,Math.abs(turn)-.09)/.91;
      stepRowRig(this.row,dt,throttle,steering,false);
      const stroke = .93+.07*Math.min(1,Math.abs(this.row.left.pull)+Math.abs(this.row.right.pull));
      this.speed = MathUtils.damp(this.speed, throttle >= 0 ? throttle * 5.55*stroke : throttle * 2.35, throttle ? 2.26 : 1.66, dt);
      this.heading = angle(this.heading + steering*(.96 + .16*Math.abs(this.speed)) * dt);
      const x = this.x - Math.sin(this.heading)*this.speed*dt;
      const z = this.z - Math.cos(this.heading)*this.speed*dt;
      if (canSail(x,z)) { this.x = x; this.z = z; }
      else this.speed *= .58;
      if (Math.abs(this.speed) < .008) this.speed = 0;
    } else if (this.mode === "returning") {
      const target = this.path[0];
      if (target) {
        const dx = target.x-this.x, dz = target.z-this.z;
        const d = Math.hypot(dx,dz);
        const backingIn = this.path.length === 1;
        const goal = backingIn ? 0 : d > .045 ? Math.atan2(-dx,-dz) : this.heading;
        const turn = angle(goal-this.heading);
        stepRowRig(this.row,dt,d > .06 ? (backingIn ? -.45 : .86) : 0,MathUtils.clamp(turn,-.9,.9),false);
        this.heading = angle(this.heading + MathUtils.clamp(turn,-dt*2.22,dt*2.22));
        this.speed = MathUtils.damp(this.speed, Math.abs(turn) < (backingIn ? .29 : .92) && d > .045 ? Math.min(6.55, 1.85+2.1*d) : 0, 4, dt);
        if (d > .045) {
          const stride = Math.min(d, this.speed*dt);
          const x = this.x + (dx/d)*stride, z = this.z + (dz/d)*stride;
          if (canSail(x,z)) { this.x = x; this.z = z; }
        } else if (this.path.length > 1 || Math.abs(turn) < .03) {
          this.x = target.x; this.z = target.z;
          this.path.shift();
        }
      } else {
        this.mode = "ashore";
        this.heading = 0;
        this.stop();
        this.ready = false;
        this.sitting = false;
        return "dock";
      }
    }
    this.ready = this.z <= offshoreZ && this.mode === "driving";
    return this.ready !== wasReady ? "depth" : null;
  }

  sea(raw: number, wind: number, weather: WeatherMode, reduced: boolean) {
    this.reduced = reduced;
    const dt = Math.min(.09,raw);
    if (this.mode === "ashore" || this.mode === "anchored" || this.boarding)
      stepRowRig(this.row,dt,0,0,true);
    this.wind = MathUtils.damp(this.wind,windAmount(wind),1.6,dt);
    this.cover = MathUtils.damp(this.cover,weatherAmount(weather),1.6,dt);
    if (!reduced) this.time += dt;
    const s = Math.sin(this.heading), c = Math.cos(this.heading);
    const w = (u: number, v: number) => this.surface(this.x+c*u+s*v, this.z-s*u+c*v);
    const bow = w(0,-1.38), stern = w(0,1.38), port = w(-.67,0), starboard = w(.67,0);
    const idle = this.z > -14 ? .013*Math.sin(this.time*1.37) : 0;
    const desired = .64*w(0,0)+.09*(bow+stern+port+starboard)+idle;
    this.height = MathUtils.damp(this.height,desired,8,dt);
    this.pitch = reduced ? 0 : MathUtils.damp(this.pitch, MathUtils.clamp(Math.atan2(bow-stern,2.76)+idle*.5,-.29,.29),7,dt);
    this.roll = reduced ? 0 : MathUtils.damp(this.roll, MathUtils.clamp(Math.atan2(starboard-port,1.34)+idle*.45,-.32,.32),7,dt);
  }

  surface(x: number, z: number) {
    return seaLevel + surfaceHeight(x,z,this.time,this.cover,this.wind);
  }
}
