import assert from "node:assert/strict";
import test from "node:test";
import { defaults } from "../../store/settingsStore";
import { beachDefaults, beachProfile, sanitizeBeachSettings, windLabel } from "./beachSettings";

test("beach overrides are clamped without changing the Workshop defaults", () => {
  const tuning = sanitizeBeachSettings({ wind: 4, quality: "high", scale: 2, rate: 17, effects: false, showFps: 1 });
  assert.deepEqual(tuning, { wind: 1, quality: "high", scale: 1.15, rate: null, effects: false, showFps: null });
  const old = { ...defaults.graphics };
  assert.deepEqual(beachProfile(tuning, defaults.graphics), { quality:"high", low:false, scale:1.15, rate:60, effects:false, showFps:false });
  assert.deepEqual(defaults.graphics, old);
  assert.deepEqual(sanitizeBeachSettings({ wind: NaN, scale: Infinity }), beachDefaults);
});

test("auto inherits Workshop settings; beach-only toggles override them explicitly", () => {
  const low = { ...defaults.graphics, preset: "low" as const, resolution: .75, particles: false, showFps: true };
  assert.deepEqual(beachProfile(beachDefaults, low), { quality:"low", low:true, scale:.75, rate:30, effects:false, showFps:true });
  assert.equal(beachProfile({ ...beachDefaults, rate: 60, showFps: false }, low).rate, 60);
  assert.equal(beachProfile({ ...beachDefaults, rate: 60, showFps: false }, low).showFps, false);
  assert.equal(windLabel(0), "Tenang");
  assert.equal(windLabel(1), "Ganas");
});
