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
export type BoatTransfer = "turning" | "landing";
export type BoatMode = "ashore" | "driving" | "anchored" | "returning";
const angle = (value: number) => Math.atan2(Math.sin(value), Math.cos(value));
const any = (keys: Keys, a: string, b: string) => Number(keys.has(a) || keys.has(b));

export function canSail(x: number, z: number) {
  return Math.abs(x) <= seaWidth(z) && z >= boatLookout.minZ && z <= boatLookout.maxZ
    && Math.hypot(x - decorativeMooring.x, z - decorativeMooring.z) >= 2.85;
}

// Route through the open mouth before turning in. The last segment always
// runs straight towards the landing (+Z), never backwards with a negative wake.
export function returnCourse(start: Point) {
  const path: Point[] = [];
  const gate = { x: boatMooring.x, z: boatMooring.z-3.72 };
  const add = (point: Point) => {
    const from = path.at(-1) ?? start;
    if (from.x!==point.x || from.z!==point.z) path.push(point);
  };
  if (Math.abs(start.x)>seaWidth(-35)) {
    // Above z=-49 the bay narrows. Cross its width at constant depth first;
    // in open water we can safely approach the mouth diagonally instead.
    add({ x:gate.x, z:Math.max(start.z,-49) });
  } else if (start.x !== gate.x || start.z>boatMooring.z-1.2) {
    // Closest point on the inbound leg to the anchored jukung. Detour on
    // the side we're already on, so even a tangent start moves away from it.
    const dx=gate.x-start.x, dz=gate.z-start.z;
    const mx=decorativeMooring.x-start.x, mz=decorativeMooring.z-start.z;
    const t=MathUtils.clamp((mx*dx+mz*dz)/(dx*dx+dz*dz),0,1);
    if (start.x<decorativeMooring.x+2.85 && Math.hypot(mx-dx*t,mz-dz*t)<3.15) {
      const z = start.z<decorativeMooring.z ? -19.78 : -12.66;
      add({ x:start.x,z });
      add({ x:decorativeMooring.x+3.5,z });
    }
    add(gate);
  }
  add(boatMooring);
  return path;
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
  // The moored hull keeps its real arrival orientation until the next trip.
  bowIn = false;
  turningOut = false;
  get wakeSpeed() { return this.speed; }
  seated(ready: boolean) { this.sitting = ready; }
  private path: Point[] = [];

  board() {
    if (this.mode !== "ashore") return false;
    this.mode = "driving";
    this.boarding = true;
    this.turningOut = this.bowIn;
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
    this.turningOut = false;
    this.ready = false;
    this.path = returnCourse(this);
    return true;
  }

  // Rotate using opposing strokes at a waypoint, then pull along the keel.
  // Decelerating the last few degrees avoids snapping into a straight line.
  private align(goal: number, dt: number) {
    const turn = angle(goal-this.heading);
    if (Math.abs(turn)<.00001) { this.heading=goal; return true; }
    const rate = Math.min(2.23,.16+6*Math.abs(turn));
    this.heading = angle(this.heading + MathUtils.clamp(turn,-rate*dt,rate*dt));
    stepRowRig(this.row,dt,0,MathUtils.clamp(turn*1.8,-1,1));
    return false;
  }

  step(raw: number, keys: Keys) {
    const dt = MathUtils.clamp(raw, 0, .08);
    const wasReady = this.ready;
    if (this.turningOut) {
      if (!this.reduced && !this.align(0,dt)) return null;
      this.heading = 0;
      this.turningOut = this.bowIn = false;
    }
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
        const final = this.path.length===1;
        const goal = final ? Math.PI : Math.atan2(-dx,-dz);
        if (this.align(goal,dt)) {
          // Shorter, softer strokes close to the dock, then glide the last
          // few centimetres. No sideways interpolation while turning.
          const stroke = final ? MathUtils.smoothstep(d,.24,2.45) : MathUtils.smoothstep(d,.08,1.6);
          stepRowRig(this.row,dt,.88*stroke,0);
          const pull = .93+.07*Math.abs(this.row.pull);
          const pace = Math.min(6.45*pull,Math.sqrt((final ? 4.3 : 10.8)*d));
          this.speed = MathUtils.damp(this.speed,pace,final ? 6.7 : 5.2,dt);
          const stride = Math.min(d,this.speed*dt);
          if (stride>=d) {
            this.x = target.x; this.z = target.z;
            this.path.shift();
            this.speed = 0;
          } else if (stride>0) {
            this.x += dx/d*stride;
            this.z += dz/d*stride;
          }
        }
      } else {
        this.mode = "ashore";
        this.bowIn = true;
        this.heading = Math.PI;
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
    if (this.mode === "ashore" || this.mode === "anchored" || (this.boarding && !this.sitting))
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
