import { controls, setControl, type Controls } from "./race";

export type Button = Exclude<keyof Controls,"touchAssist">;
export type Side = "left" | "right";
const TAP_GRACE = .20;
const DRIFT_TAP = .86;

// Keep pointer ownership separate from keyboard state. Releasing one thumb
// must not cancel a second press, even on the same pedal.
export class DrivePad {
  readonly input = controls();
  private readonly keys = controls();
  private readonly touches = new Map<number, Button>();
  private readonly steerTouches = new Map<number,Side>();
  private autoGas = false;
  private lastSide: Side|null = null;
  private sliding: Side|null = null;
  private grace = 0;
  private driftTime = 0;

  setAutoGas(enabled:boolean) {
    this.autoGas=enabled;
    this.reset();
  }

  private selected(): Side|null {
    let held:Side|null=null,left=false,right=false;
    for(const side of this.steerTouches.values()){
      held=side;
      if(side==="left")left=true;else right=true;
    }
    if(this.sliding&&(this.driftTime>0||left&&right))return this.sliding;
    return held??(this.grace>0?this.lastSide:null);
  }

  steerDown(id:number,side:Side){
    const before=this.selected();
    this.steerTouches.set(id,side);
    if(before&&before!==side){
      this.sliding=before;
      this.driftTime=DRIFT_TAP;
      this.lastSide=before;
    }else this.lastSide=side;
    this.grace=TAP_GRACE;
    this.step(0);
  }

  steerUp(id:number,cancel=false){
    if(!this.steerTouches.delete(id))return;
    if(cancel){
      this.grace=0;
      this.driftTime=0;
      this.sliding=null;
    } else if(this.steerTouches.size===0){
      this.grace=TAP_GRACE;
      this.driftTime=Math.min(this.driftTime,.37);
    }
    this.step(0);
  }

  step(delta:number){
    if(!this.autoGas)return;
    const dt=Math.min(.15,Math.max(0,delta));
    this.grace=Math.max(0,this.grace-dt);
    this.driftTime=Math.max(0,this.driftTime-dt);
    const selected=this.selected();
    if(this.driftTime===0&&this.steerTouches.size<2) this.sliding=null;
    if(selected) this.lastSide=selected;
    this.update("left");
    this.update("right");
    this.update("drift");
  }

  private update(button: Button) {
    let touch = false;
    if(this.autoGas){
      if(button==="gas")touch=true;
      else if(button==="left"||button==="right")touch=this.selected()===button;
      else if(button==="drift")touch=this.sliding!==null&&this.selected()===this.sliding;
    }
    setControl(this.input, button, touch || this.keys[button] || this.held(button));
  }

  held(button: Button) {
    for (const down of this.touches.values()) if (down === button) return true;
    return false;
  }

  keyboard(button: Button, down: boolean) {
    this.keys[button] = down;
    this.update(button);
  }

  press(id: number, button: Button) {
    this.release(id);
    // Pulse is a discrete tap, never repeated by a hold or a nearby drag.
    if (button === "pulse") setControl(this.input, button, true);
    else {
      this.touches.set(id, button);
      this.update(button);
    }
  }

  move(id: number, button: Button) {
    const from = this.touches.get(id);
    if (!from || from === button || button === "pulse") return false;
    const steering = (key: Button) => key === "left" || key === "right";
    if (steering(from) !== steering(button)) return false;
    this.press(id, button);
    return true;
  }

  release(id: number) {
    const previous = this.touches.get(id);
    if (!previous) return false;
    this.touches.delete(id);
    this.update(previous);
    return true;
  }

  reset() {
    this.touches.clear();
    this.steerTouches.clear();
    this.grace=this.driftTime=0;
    this.lastSide=this.sliding=null;
    Object.assign(this.input, controls(), {gas:this.autoGas,touchAssist:this.autoGas});
    Object.assign(this.keys, controls());
  }
}
