import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { spotIds, spots } from "./spots";
import { stationFor, spotFor, BeachWalk, canStand, destinations, dockEnd, findRoute, nearby, shore, type Point, type Station } from "./navigation";

const stations = Object.keys(destinations) as Station[];

function visit(walker: BeachWalk, station: Station, fps: number) {
  walker.go(destinations[station], station);
  assert.ok(walker.path.length, "a path exists");
  for (let i = 0; i <= fps * 8; i++) {
    const reached = walker.step(1 / fps);
    assert.ok(canStand(walker.x, walker.z), "all steps are on accessible ground");
    if (!reached) continue;
    assert.equal(reached, station);
    assert.equal(nearby(walker), station);
    assert.equal(walker.seated, station === "fire");
    assert.equal(walker.step(1 / fps), null, "arrival is not repeated");
    return;
  }
  assert.fail("destination took too long");
}

describe("Pantai Bara", () => {
  test("spawn, campsite, kiosk and pier are mutually reachable at different frame rates", () => {
    for (const fps of [15, 30, 60, 120]) {
      for (const from of stations) {
        for (const to of stations) {
          const walker = new BeachWalk();
          assert.equal(nearby(walker), null);
          visit(walker, from, fps);
          visit(walker, to, fps);
        }
      }
    }
  });

  test("routes across the whole walkable field never cut through the stall, camp or sea", () => {
    for (let x = -8; x <= 8; x += 0.5) {
      for (let z = dockEnd; z <= 8; z += 0.5) {
        if (!canStand(x, z)) continue;
        for (const station of stations) {
          let previous: Point = { x, z };
          const path = findRoute(previous, destinations[station]);
          assert.ok(path.length, `no path from ${x},${z} to ${station}`);
          for (const point of path) {
            const dx = point.x - previous.x;
            const dz = point.z - previous.z;
            for (let i = 1; i <= 80; i++) {
              const a = previous.x + dx * (i / 80);
              const b = previous.z + dz * (i / 80);
              assert.ok(canStand(a, b), `crossed obstacle at ${a},${b}`);
            }
            previous = point;
          }
          assert.equal(nearby(previous), station);
        }
      }
    }
  });

  test("distinct fishing spots route to different safe platforms with water between them", () => {
    for (const id of spotIds) {
      const p = spots[id];
      assert.equal(spotFor(stationFor(id)), id);
      assert.equal(canStand(p.x, p.z), true);
      assert.equal(canStand(p.x + p.halfWidth + 0.05, p.z), false);
      assert.equal(canStand(p.x, p.end - 0.05), false);
      assert.equal(nearby(p), stationFor(id));
    }
    assert.equal(spotFor("shop"), undefined);
    assert.equal(spotFor("fire"), undefined);
  });

  test("locked walking follows the camera, and fishing orbit cannot lose the float", () => {
    const walker = new BeachWalk();
    const z = walker.z;
    walker.look(Math.PI / 2, 0, false);
    walker.keys.add("KeyW");
    walker.step(0.05);
    assert.ok(walker.x > 0.1);
    assert.equal(walker.z, z);
    walker.look(100, 10, true);
    assert.ok(Math.abs(walker.yaw) <= 0.35 && walker.tilt <= 0.14);
    walker.faceSea();
    assert.equal(walker.yaw, 0);
    assert.equal(walker.tilt, 0);
  });

  test("input cancels a shortcut, stops at the shore and can leave a seat", () => {
    const walker = new BeachWalk();
    walker.go(destinations.fish, "fish");
    walker.keys.add("KeyD");
    for (let i = 0; i < 55; i++) walker.step(1 / 20);
    assert.equal(walker.path.length, 0);
    assert.equal(walker.target, null);
    walker.stop();
    walker.x = 5.43; // Unpiered shore, separate from the new boarding dock.
    walker.keys.add("KeyW");
    for (let i = 0; i < 120; i++) walker.step(1 / 20);
    assert.ok(walker.z >= shore && walker.z < shore + 0.17);
    visit(walker, "fire", 60);
    walker.keys.add("KeyS");
    walker.step(1 / 60);
    assert.equal(walker.seated, false);
    walker.stop();
    const { x, z } = walker;
    walker.step(10);
    assert.deepEqual({ x: walker.x, z: walker.z }, { x, z });
  });

  test("unreachable taps cannot put the player under the sea, inside the shop or on the fire", () => {
    const walker = new BeachWalk();
    for (const point of [{ x: 0, z: dockEnd - 1 }, { x: 4, z: -5 }, { x: 3.8, z: 0.75 }, { x: -4, z: 0 }]) {
      assert.deepEqual(findRoute(walker, point), []);
    }
  });
});
