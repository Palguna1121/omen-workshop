import assert from "node:assert/strict";
import test from "node:test";
import { weatherLabels, weatherMode } from "./weather";

test("readable weather settings preserve the two wet modes and safely default to clear", () => {
  assert.deepEqual(Object.keys(weatherLabels), ["clear", "rain", "storm"]);
  assert.equal(weatherMode("rain"), "rain");
  assert.equal(weatherMode("storm"), "storm");
  for (const invalid of [undefined, null, "Clear", "typhoon", "", "0"])
    assert.equal(weatherMode(invalid), "clear");
});
