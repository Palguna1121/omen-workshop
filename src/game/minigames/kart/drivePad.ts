import { controls, setControl, type Controls } from "./race";

export type Button = keyof Controls;

// Keep pointer ownership separate from keyboard state. Releasing one thumb
// must not cancel a second press, even on the same pedal.
export class DrivePad {
  readonly input = controls();
  private readonly keys = controls();
  private readonly touches = new Map<number, Button>();

  private update(button: Button) {
    setControl(this.input, button, this.keys[button] || this.held(button));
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
    Object.assign(this.input, controls());
    Object.assign(this.keys, controls());
  }
}
