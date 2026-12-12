// Analogue input is separate from keyboard state so releasing a thumb never
// releases a simultaneously held key. Ignore small placement errors in the centre.
export class TouchAxes {
  x = 0;
  y = 0;
  get active() { return this.x !== 0 || this.y !== 0; }

  set(x: number, y: number) {
    const distance = Math.hypot(x,y);
    const force = Math.min(1,(distance-.13)/.87);
    if (!(force>0) || !Number.isFinite(distance)) { this.clear(); return; }
    this.x = x/distance*force;
    this.y = y/distance*force;
  }

  clear() { this.x = this.y = 0; }
}
