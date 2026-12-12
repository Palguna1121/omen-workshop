import assert from "node:assert/strict";
import test from "node:test";
import { defaultWind, surfaceHeight, windAmount, windMap } from "./ocean";
import { spots } from "./spots";

test("sheltered float lanes stay at the gameplay waterline for every spot", () => {
  for (const site of Object.values(spots))
    for (let t = 0; t < 10; t += 0.2)
      for (const castDistance of [0, 2.1, 4.2, 4.68])
        for (const weather of [0, .62, 1])
          for (const wind of [0, defaultWind, 1])
            assert.equal(surfaceHeight(site.x, site.z - castDistance, t, weather, wind), 0);
});

test("swell moves the moored boat and is bounded and continuous at the sheltered edge", () => {
  const samples = Array.from({ length: 80 }, (_, i) => surfaceHeight(-7.58, -16, i / 20));
  assert.ok(Math.max(...samples) - Math.min(...samples) > 0.08);
  for (const z of [-13.7001, -16, -23, -40, -56])
    for (const t of [0, 1, 10, 250]) {
      const height = surfaceHeight(3.2, z, t);
      assert.ok(Number.isFinite(height) && Math.abs(height) < 1.5);
      if (z > -13.71 || z < -53) assert.ok(Math.abs(height) < 1e-6);
    }
});

test("wave and cloud field is generated locally and stays within both texture budgets", () => {
  const low = windMap(true), normal = windMap(false);
  try {
    assert.ok(low.image.data && normal.image.data);
    assert.equal(low.image.data.length, 128 * 128 * 4);
    assert.equal(normal.image.data.length, 256 * 256 * 4);
    assert.equal(low.generateMipmaps, true);
    assert.ok(new Set(low.image.data.slice(0, 256)).size > 12);
  } finally { low.dispose(); normal.dispose(); }
});

test("default wind preserves the old wave and boat heights; invalid settings cannot poison a shader", () => {
  assert.equal(defaultWind, .45);
  assert.equal(windAmount(-1), 0);
  assert.equal(windAmount(2), 1);
  assert.equal(windAmount(Number.NaN), defaultWind);
  assert.equal(windAmount(Infinity), defaultWind);
  assert.ok(Math.abs(surfaceHeight(-7.58, -16, 3.14) + .08505219223900307) < 1e-8);
  assert.ok(Math.abs(surfaceHeight(2, -24, 5, 1) - .6337281683889164) < 1e-8);
});

test("wind changes swell independently of weather without swapping phase under a moving boat", () => {
  for (const weather of [0, .62, 1]) {
    for (const [x, z] of [[-7.58, -16], [2, -24], [8, -33]]) {
      for (let i = 0; i < 300; i++) {
        const t = i / 16;
        const calm = surfaceHeight(x, z, t, weather, 0);
        const normal = surfaceHeight(x, z, t, weather, defaultWind);
        const fierce = surfaceHeight(x, z, t, weather, 1);
        assert.ok(Math.abs(calm) <= .11 * Math.abs(normal));
        assert.ok(Math.abs(fierce) >= 1.75 * Math.abs(normal));
        assert.ok(Math.abs(fierce) < 3.1);
        assert.equal(Math.sign(calm), Math.sign(fierce));
      }
    }
  }
});
