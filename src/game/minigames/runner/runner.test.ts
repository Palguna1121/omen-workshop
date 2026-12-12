import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { impactPose } from "./impact";
import { runnerCamera } from "./camera";
import { AIR_TIME, CHARGE, IMPACT_SECONDS, SPIKE_VALUE, LANE_WIDTH, ROWS, Run, keyCommand, swipe } from "./simulation";

function reach(run: Run, distance: number, fps = 60) {
  while (run.phase === "running" && run.distance < distance) run.advance(1 / fps);
}

describe("Operasi Bayangan", () => {
  test("a run starts only on demand, pauses completely, and restarts cleanly", () => {
    const run = new Run();
    run.act("left");
    run.advance(1);
    assert.equal(run.target, 0);
    assert.equal(run.distance, 0);
    run.start(1);
    reach(run, 13);
    assert.equal(run.spikes, 3);
    assert.equal(run.score, Math.floor(run.distance) + 3 * SPIKE_VALUE);
    run.pause();
    const paused = JSON.stringify(run);
    run.advance(1);
    run.act("jump");
    assert.equal(JSON.stringify(run), paused);
    run.resume();
    reach(run, 40);
    assert.equal(run.phase, "impact");
    assert.equal(run.hit, "cargo");
    for (let i = 0; i < 12; i++) run.advance(0.1);
    assert.equal(run.phase, "over");
    run.start(2);
    assert.equal(run.score, 0);
    assert.equal(run.hit, null);
    assert.equal(run.gates.length, ROWS);
    assert.equal(run.gates[0].taken, 0);
  });

  test("side steps, a single jump and a slide clear the tutorial and charge protection", () => {
    const run = new Run();
    run.start(4);
    reach(run, 13);
    assert.equal(run.cue, "right");
    run.act("right");
    run.act("right");
    reach(run, 41.8);
    assert.equal(run.x, LANE_WIDTH);
    run.act("jump");
    run.advance(0.12);
    run.act("jump");
    assert.ok(run.air < AIR_TIME - 0.1);
    reach(run, 63);
    assert.equal(run.cue, "duck");
    run.act("duck");
    reach(run, 68);
    assert.equal(run.phase, "running");
    assert.equal(run.spikes, CHARGE);
    assert.equal(run.shield, true);
    const next = run.gates.find((gate) => gate.at > 68)!;
    reach(run, next.at + 1);
    assert.equal(run.shield, false);
    assert.equal(run.phase, "running");
  });

  test("collisions distinguish low and high bars, even on a slow device", () => {
    for (const jump of [false, true]) {
      const run = new Run();
      run.start(91);
      run.act("right");
      reach(run, 41.5, 12);
      if (jump) run.act("jump");
      reach(run, 90, 12);
      assert.equal(run.phase, "impact");
      assert.equal(run.hit, jump ? "lintel" : "hurdle");
    }
  });

  test("a different one-shot reaction precedes each result; pausing it cannot advance the score", () => {
    for (const kind of ["cargo", "lintel", "hurdle"] as const) {
      const run = new Run();
      run.start(7);
      run.gates[0].lanes[1] = kind;
      reach(run, 12);
      assert.equal(run.phase, "impact");
      assert.equal(run.hit, kind);
      assert.equal(run.impact, 0);
      const score = run.score;
      run.act("right");
      assert.equal(run.target, 0);
      for (let n = 0; n < 6; n++) run.advance(0.1);
      assert.equal(run.phase, "impact");
      run.pause();
      const before = run.impact;
      run.advance(1);
      assert.equal(run.impact, before);
      run.resume();
      assert.equal(run.phase, "impact");
      for (let n = 0; n < 5; n++) run.advance(0.1);
      assert.equal(run.phase, "over");
      assert.equal(run.impactTime, IMPACT_SECONDS[kind]);
      assert.equal(run.score, score);
      run.advance(0.1);
      assert.equal(run.impact, 1);
      run.start(3);
      assert.equal(run.hit, null);
      assert.equal(run.impact, 0);
    }
    assert.ok(impactPose("cargo", 0.24).yaw > 0.5);
    assert.ok(impactPose("hurdle", 0.9).forward > 1);
    assert.ok(impactPose("lintel", 0.1).propY > 0);
    assert.ok(impactPose("lintel", 1).pitch > 0);
  });

  test("the indicated path stays solvable across seeds and frame rates at top speed", () => {
    for (const fps of [12, 30, 60, 120]) {
      for (const seed of [4, 11, 230]) {
        const run = new Run();
        run.start(seed);
        let previous = -1;
        while (run.phase === "running" && run.distance < 1800) {
          const gate = run.gates[0];
          const eta = (gate.at - run.distance) / run.speed;
          if (previous !== gate.at && eta < 0.48) {
            previous = gate.at;
            assert.ok(Math.abs(gate.trail - run.target) <= 1);
            if (run.target !== gate.trail) run.act(gate.trail > run.target ? "right" : "left");
            if (gate.lanes[gate.trail + 1] === "hurdle") run.act("jump");
            if (gate.lanes[gate.trail + 1] === "lintel") run.act("duck");
          }
          run.advance(1 / fps);
          assert.equal(run.gates.length, ROWS);
        }
        assert.equal(run.phase, "running");
        assert.equal(run.spentAt, -10);
        assert.equal(run.speed, 14.5);
      }
    }
  });

  test("turns and a midair slide blend rather than snapping across the scene", () => {
    const run = new Run();
    run.start(2);
    run.act("right");
    run.advance(0.086);
    assert.ok(run.bank > 0.9 && run.x > 0 && run.x < LANE_WIDTH);
    const middle = run.x;
    run.act("left");
    assert.equal(run.x, middle);
    run.advance(0.15);
    assert.equal(run.x, 0);
    assert.equal(Math.abs(run.bank), 0);
    run.act("jump");
    run.advance(0.15);
    run.advance(0.15);
    const height = run.height;
    run.act("duck");
    assert.equal(run.height, height);
    run.advance(0.07);
    assert.ok(run.height > 0 && run.height < height);
    run.advance(0.08);
    assert.equal(run.height, 0);
  });

  test("portrait, landscape and reduced-motion cameras keep both outer lanes visible", () => {
    for (const aspect of [344 / 882, 390 / 844, 320 / 568, 0.75, 1, 1.325, 1.6, 2.3]) {
      for (const reduced of [false, true]) {
        const view = runnerCamera(aspect, reduced);
        for (const jump of [0, 1.55]) {
          const lift = reduced ? 0 : jump * 0.16;
          const pitch = -view.pitch + 0.015 * lift;
          const xOnScreen = (x: number, y: number, z: number) => {
            const depth = (view.z - z) * Math.cos(pitch) + (view.y + lift - y) * Math.sin(pitch);
            return Math.abs(x - LANE_WIDTH * view.follow) / (depth * Math.tan(view.fov * Math.PI / 360) * aspect);
          };
          // Opposite rail, nearest corner of the avatar and the shield's outside rim.
          assert.ok(xOnScreen(-3.2, 0, 0) < 0.95);
          assert.ok(xOnScreen(LANE_WIDTH + 0.51, 1.85 + jump, 0.72) < 0.96);
          assert.ok(xOnScreen(LANE_WIDTH + 0.78, 0.78 + jump, 0) < 0.95);
        }
      }
    }
  });

  test("keyboard, swipe and taps map to the same four actions", () => {
    assert.equal(swipe(-50, 4), keyCommand("KeyA"));
    assert.equal(swipe(85, 24), keyCommand("ArrowRight"));
    assert.equal(swipe(-6, -32), keyCommand("Space"));
    assert.equal(swipe(15, 29), keyCommand("KeyS"));
    assert.equal(swipe(12, 12), null);
    assert.equal(keyCommand("Enter"), null);
  });
});
