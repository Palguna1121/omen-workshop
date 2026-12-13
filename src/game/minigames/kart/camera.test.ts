import test from "node:test";
import assert from "node:assert/strict";
import { PerspectiveCamera, Vector3 } from "three";
import { createChaseCamera } from "./camera";
import { LIMIT, newRace } from "./race";
import { LENGTH, sample } from "./track";

test("both grid slots and a drifting bumper stay inside the frame, clear of the phone controls", () => {
  const camera = new PerspectiveCamera(55, 1, 0.12, 195);
  const follow = createChaseCamera();
  const point = new Vector3();
  for (const [width, height] of [[320, 568], [390, 844], [844, 390], [1024, 1024], [1366, 768]]) {
    const race = newRace();
    const pose = () => {
      follow(camera, race, width, height, false);
      camera.updateMatrixWorld();
    };
    function check(offset: number, heading: number, maxY: number) {
      const p = sample(race.you.distance, offset);
      for (const x of [-1.05, 1.05]) {
        for (const z of [-1.38, 1.38]) {
          point.set(x, 0, z).applyAxisAngle(camera.up, p.yaw - heading);
          point.x += p.x;
          point.y += p.y;
          point.z += p.z;
          point.project(camera);
          assert.ok(Math.abs(point.x) < 1 && point.z > -1 && point.z < 1);
          assert.ok((1 - point.y) / 2 < maxY);
        }
      }
    }
    pose();
    check(race.diluc.offset, 0, 1);
    check(race.you.offset, 0, 1);
    race.phase = "racing";
    race.countdown = 0;
    const maxY = width < height ? 1 - 150 / height : 0.97;
    for (race.you.distance = 0; race.you.distance < LENGTH; race.you.distance += 2) {
      for (const side of [-LIMIT, 0, LIMIT]) {
        race.you.offset = side;
        pose();
        check(side, -0.45, maxY);
        check(side, 0.45, maxY);
      }
    }
  }
});
