import test from "node:test";
import assert from "node:assert/strict";
import { Matrix4, PerspectiveCamera, Vector3 } from "three";
import { buildBody, buildWheels } from "./coachwork";
import { modelIds, models, paintIds, parseBuild, rimIds, stock } from "./garage";
import { createChaseCamera } from "./camera";
import { newRace } from "./race";
import { garageCamera } from "./showroom";

test("the saved build round-trips and corrupt fields cannot select unknown parts", () => {
  const build = { model: "volt", paint: "orchid", rim: "star" };
  assert.deepEqual(parseBuild(JSON.stringify(build)), build);
  assert.deepEqual(parseBuild(null), stock);
  assert.deepEqual(parseBuild("not json"), stock);
  assert.deepEqual(parseBuild('{"model":"constructor","rim":"__proto__","paint":"lava"}'), { ...stock, paint: "lava" });
});

test("all 90 garage combinations fit the original kart footprint and mobile geometry budget", () => {
  const bodies = new Set<number>();
  for (const model of modelIds) {
    for (const paint of paintIds) {
      const body = buildBody(model, paint);
      body.computeBoundingBox();
      const bounds = body.boundingBox!;
      assert.ok(bounds.min.x > -1.14 && bounds.max.x < 1.14);
      assert.ok(bounds.min.y > 0 && bounds.max.y < 2);
      assert.ok(bounds.min.z > -1.52 && bounds.max.z < 1.5);
      bodies.add(body.attributes.position.count);
      for (const rim of rimIds) {
        const wheels = buildWheels(model, paint, rim);
        wheels.computeBoundingBox();
        const box = wheels.boundingBox!;
        assert.ok(box.min.x >= -1.13 && box.max.x <= 1.13);
        assert.ok(box.max.z + models[model].axle < 1.43);
        const triangles = (body.attributes.position.count + 2 * wheels.attributes.position.count) / 3;
        assert.ok(triangles < 6000, model + " exceeds budget: " + triangles);
        wheels.dispose();
      }
      body.dispose();
    }
  }
  assert.equal(bodies.size, 5);
});

test("turntable keeps every model clear of the controls and restores the race camera", () => {
  const camera = new PerspectiveCamera(55, 1, 0.12, 195);
  const follow = createChaseCamera();
  const turn = new Matrix4(), point = new Vector3();
  const race = newRace();
  for (const model of modelIds) {
    const body = buildBody(model, "factory");
    const position = body.attributes.position;
    for (const [width, height] of [[320, 568], [390, 844], [844, 390], [768, 1024], [1280, 800]]) {
      follow(camera, race, width, height, false);
      const originalLens = camera.projectionMatrix.clone();
      garageCamera(camera, width, height);
      camera.updateMatrixWorld();
      for (let angle = 0; angle < 360; angle += 45) {
        turn.makeRotationY(angle * Math.PI / 180);
        for (let i = 0; i < position.count; i += 11) {
          point.fromBufferAttribute(position, i).applyMatrix4(turn).project(camera);
          const x = (1 + point.x) / 2, y = (1 - point.y) / 2;
          assert.ok(x > (width > height ? 0.4 : 0) && x < 1);
          assert.ok(y > 0 && y < (width > height ? 0.94 : 0.56));
        }
      }
      follow(camera, race, width, height, false);
      assert.ok(camera.projectionMatrix.equals(originalLens));
    }
    body.dispose();
  }
});
