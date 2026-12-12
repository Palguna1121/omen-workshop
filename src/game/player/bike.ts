import { useSyncExternalStore } from "react";
import { MathUtils } from "three";
import { spots } from "../config";
import { BOUNDS, GROUND_TOP } from "../world/layout";

const home = spots.find(s => s.id === "bike")!.position;
export const wheelRadius = .337;
export const bikeSeat = { y: .738, z: -.129, base: .423 };
export const forkZ = .415;
export const handle = { x: .244, y: 1.019, z: .112 };
export const bikeHalf = { x:.377, y:.842, z:1.067 };
export const deltaAngle = (a: number) => Math.atan2(Math.sin(a),Math.cos(a));
const inside = (x:number,z:number) => x>BOUNDS.minX && x<BOUNDS.maxX && z>BOUNDS.minZ && z<BOUNDS.maxZ;
const clamp = (v: number) => MathUtils.clamp(v,-1,1);
const approach = (v: number, target: number, step: number) => v + MathUtils.clamp(target-v,-step,step);
export type BikeClear = (x: number, z: number, heading: number, walking: boolean) => boolean;
export type BikeInput = { gas:number; steer:number; brake:boolean; fast:boolean };
type Mode = "parked" | "mount" | "ride" | "braking" | "dismount";

// +Z is forward, matching the Omen asset. Only the mount/park edges notify
// React. Physics, controls, camera, HUD and the skinned rider share this pose.
export class WorkshopBike {
  x = home[0];
  z = home[2];
  heading = -.332;
  mode: Mode = "parked";
  speed = 0;
  spin = 0;
  fork = 0;
  lean = 0;
  brake = false;
  stopping = false;
  gas = 0;
  seat = 0;
  bodyX = 0;
  bodyY = GROUND_TOP;
  bodyZ = 0;
  facing = 0;
  returning = false;
  private mountTime = 0;
  private holdBrake = 0;
  private toX = 0;
  private toZ = 0;
  private toHeading = 0;
  private side = 1;
  private listeners = new Set<() => void>();

  get active() { return this.mode !== "parked"; }
  subscribe = (fn: () => void) => {
    this.listeners.add(fn);
    return () => { this.listeners.delete(fn); };
  };
  snapshot = () => this.active;
  private notify() { for (const fn of this.listeners) fn(); }

  reset() {
    this.x = home[0]; this.z = home[2]; this.heading = -.332;
    this.spin = 0;
    this.park();
  }
  park(returning = false) {
    const active = this.active;
    this.mode = "parked";
    this.returning = returning;
    this.speed = this.fork = this.lean = this.gas = this.holdBrake = this.seat = 0;
    this.brake = this.stopping = false;
    if (active) this.notify();
  }
  mount(x: number, z: number, facing: number) {
    if (this.active || Math.hypot(this.x-x,this.z-z)>1.64) return false;
    this.returning = false;
    this.mode = "mount";
    this.mountTime = 0;
    this.toX = this.bodyX = x;
    this.toZ = this.bodyZ = z;
    this.toHeading = this.facing = facing;
    this.side = (x-this.x)*Math.cos(this.heading)-(z-this.z)*Math.sin(this.heading) < 0 ? -1 : 1;
    this.notify();
    return true;
  }
  requestExit() {
    if (this.mode === "ride") this.mode = "braking";
  }
  brakePulse() { this.holdBrake = .37; }

  /** Choose a walkable, unoccupied side, never the far side of a wall. */
  findExit(clear: BikeClear) {
    const c = Math.cos(this.heading), s = Math.sin(this.heading);
    for (const depth of [-.115,.39,-.58]) for (const side of [this.side,-this.side]) {
      const x = this.x+.849*side*c+depth*s, z = this.z-.849*side*s+depth*c;
      if (inside(x,z) && clear(x,z,this.heading,true) && clear((this.x+x)*.5,(this.z+z)*.5,this.heading,true)) {
        this.side = side;
        return {x,z};
      }
    }
    return null;
  }
  private transition(dt: number) {
    const boarding = this.mode === "mount";
    this.mountTime = MathUtils.clamp(this.mountTime + (boarding ? dt/.7 : -dt/.58),0,1);
    const t = MathUtils.smootherstep(this.mountTime,0,1);
    const swing = Math.sin(t*Math.PI);
    this.seat = MathUtils.smoothstep(this.mountTime,.25,.96);
    const side = this.side*(.135*swing)-Math.sin(this.lean)*bikeSeat.base;
    const x = this.x+Math.cos(this.heading)*side+Math.sin(this.heading)*bikeSeat.z;
    const z = this.z-Math.sin(this.heading)*side+Math.cos(this.heading)*bikeSeat.z;
    this.bodyX = MathUtils.lerp(this.toX,x,t);
    this.bodyZ = MathUtils.lerp(this.toZ,z,t);
    this.bodyY = GROUND_TOP + bikeSeat.base*t + swing*.176;
    this.facing = this.toHeading + t*deltaAngle(this.heading-this.toHeading);
    if (boarding && t === 1) this.mode = "ride";
    if (!boarding && t === 0) this.park();
  }

  /** Substep against the full oriented wheelbase, not just the rider capsule.
   * At 15 fps even a boosted bike moves less than 12 cm per collision check. */
  step(raw: number, input: BikeInput, clear: BikeClear, reduced = false) {
    const dt = MathUtils.clamp(raw,0,.09);
    if (dt===0 || !this.active) return;
    if (this.mode === "mount" || this.mode === "dismount") {
      this.transition(dt);
      return;
    }
    const exit = this.mode === "braking";
    const brake = exit || this.brake || input.brake || this.holdBrake>0;
    this.holdBrake = Math.max(0,this.holdBrake-dt);
    const gas = brake ? 0 : clamp(input.gas);
    const steer = exit ? 0 : -clamp(input.steer);
    this.stopping = brake || gas*this.speed<-.05;
    this.gas = MathUtils.damp(this.gas,Math.abs(gas),10,dt);
    const count = Math.ceil(dt/.011);
    const h = dt/count;
    for (let i=0;i<count;i++) {
      const target = gas*(gas<0 ? 2.65 : input.fast ? 10.4 : 7.1);
      const response = brake ? 19 : gas*this.speed<0 ? 14 : !gas ? 4.3 : gas<0 ? 5.4 : 8.6;
      this.speed = approach(this.speed,target,response*h);
      const abs = Math.abs(this.speed);
      const yaw = steer*(this.speed<-.05 ? -1 : 1)*(.86+1.42*Math.min(1,abs/3.8));
      this.fork = MathUtils.damp(this.fork,steer*(.277-.1*Math.min(1,abs/10)),10,h);
      this.lean = MathUtils.damp(this.lean,reduced ? 0 : -steer*Math.min(.263,abs*.035),7,h);
      const heading = deltaAngle(this.heading + yaw*h);
      const stride = this.speed*h;
      if (stride===0 && yaw===0) continue;
      const x = this.x + Math.sin(heading)*stride, z = this.z + Math.cos(heading)*stride;
      if (inside(x,z) && clear(x,z,heading,false)) {
        this.x=x; this.z=z; this.heading=heading;
        this.spin = (this.spin + stride/wheelRadius) % (2*Math.PI);
      } else if (yaw!==0 && clear(this.x,this.z,heading,false)) {
        this.heading=heading;
        this.speed=0;
      } else {
        // Reverse straight out even when rotating into the obstacle would fail.
        const nx = this.x + Math.sin(this.heading)*stride, nz = this.z + Math.cos(this.heading)*stride;
        if (yaw!==0 && stride && inside(nx,nz) && clear(nx,nz,this.heading,false)) {
          this.x=nx; this.z=nz;
          this.spin = (this.spin + stride/wheelRadius) % (2*Math.PI);
        } else this.speed=0;
      }
    }
    const side = -Math.sin(this.lean)*bikeSeat.base;
    this.bodyX = this.x+side*Math.cos(this.heading)+bikeSeat.z*Math.sin(this.heading);
    this.bodyY = GROUND_TOP + bikeSeat.base*Math.cos(this.lean);
    this.bodyZ = this.z-side*Math.sin(this.heading)+bikeSeat.z*Math.cos(this.heading);
    this.facing = this.heading;
    if (exit && Math.abs(this.speed)<.02) {
      const step = this.findExit(clear);
      if (!step) { this.mode="ride"; return "blocked"; }
      this.toX=step.x; this.toZ=step.z;
      this.toHeading=this.heading+this.side*.7;
      this.mode="dismount";
      this.speed=this.lean=this.fork=this.gas=0;
    }
  }
}

export const bike = new WorkshopBike();
export const useBike = () => useSyncExternalStore(bike.subscribe,bike.snapshot,()=>false);

