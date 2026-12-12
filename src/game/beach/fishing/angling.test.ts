import { test } from "node:test";
import assert from "node:assert/strict";
import {
  baits, cast, equipBait, equipRod, FishingRun, land, loadBag, restoreBag, rods,
  rollFish, saveBag, sell, species, tierWeights, tiers, type Bag,
} from "./angling";

function advance(run: FishingRun, seconds: number, held = false, fps = 60) {
  for (let i = 0; i < seconds * fps; i++) run.step(1 / fps, held);
}

function catchFish(run: FishingRun, fps = 60) {
  for (let frame = 0; frame < fps * 7 && run.phase !== "bite"; frame++) run.step(1 / fps, false);
  run.hook();
  // Simulasikan pemain yang melihat jarum dan bereaksi 10 kali per detik.
  let pull = false;
  for (let frame = 0; frame < fps * 30 && run.phase === "reeling"; frame++) {
    if (frame % Math.round(fps / 10) === 0) pull = run.line < run.target;
    run.step(1 / fps, pull);
  }
  advance(run, 1.25, false, fps);
  return run.phase;
}

test("five ordered tiers with two or more species each; every species can bite", () => {
  assert.deepEqual(tiers.map(t => t.name), ["Common", "Rare", "Epic", "Super", "Legendary"]);
  assert.equal(new Set(species.map(f => f.id)).size, species.length);
  let chance = 0;
  tiers.forEach((tier, index) => {
    const fish = species.filter(f => f.tier === index);
    assert.ok(fish.length >= 2);
    fish.forEach((f, j) => {
      const r = [(chance + tier.weight / 2) / 100, (j + 0.5) / fish.length];
      assert.equal(rollFish(rods[0], baits[0], () => r.shift()!).id, f.id);
    });
    chance += tier.weight;
  });
  assert.equal(chance, 100);
});

test("luck, wait time, hook window and tension width depend on gear and tier", () => {
  const top = (r: number, b: number) => {
    const w = tierWeights(rods[r], baits[b]);
    return w[4] / w.reduce((sum, n) => sum + n, 0);
  };
  assert.ok(top(3, 2) > top(3, 0) && top(3, 0) > top(0, 0));
  assert.ok(top(0, 2) > top(0, 0));
  assert.ok(cast(equipBait(restoreBag(), baits[1]), () => 0.5).run.delay < cast(restoreBag(), () => 0.5).run.delay);
  const make = (i: number, j: number) => new FishingRun(species[i], rods[j], baits[0], 20, 1, 1);
  assert.ok(make(0, 1).width > make(0, 0).width && make(0, 2).width < make(0, 0).width);
  assert.ok(make(0, 0).width > make(9, 0).width && make(0, 0).hookTime > make(9, 0).hookTime);
});

test("common tutorial, hook timing, loss, and retry cannot softlock a broke player", () => {
  const bag = restoreBag({ shells: 0, supplies: { udang: 0, mutiara: 0 } });
  const { run } = cast(bag, () => 0.99);
  assert.equal(run.fish.tier, 0);
  run.hook();
  assert.equal(run.phase, "baiting");
  run.step(124, false);
  assert.ok(run.elapsed <= 0.101);
  advance(run, 8);
  assert.equal(run.phase, "missed");
  for (const always of [true, false]) {
    const retry = cast(bag, () => 0);
    assert.equal(retry.bag, bag);
    advance(retry.run, 3.8);
    retry.run.hook();
    advance(retry.run, 5, always);
    assert.equal(retry.run.phase, "lost");
  }
  assert.equal(catchFish(cast(bag, () => 0).run), "caught");
});

test("all species and rods are landable at 20/30/60/120 FPS without a perfect input", () => {
  for (const fps of [20, 30, 60, 120]) {
    for (const spot of ["pier", "cove", "reef"] as const) for (const rod of rods) for (const fish of species) for (const rhythm of [0, 2, 4, 6]) {
      const run = new FishingRun(fish, rod, baits[1], 30, 1, rhythm, spot);
      assert.equal(catchFish(run, fps), "caught", [spot, fish.id, rod.id, rhythm, fps].join(" / "));
    }
  }
});

test("catch, sell, restock, buy and re-equip; book survives selling and save round trip", () => {
  const fresh = restoreBag();
  assert.equal(equipRod(fresh, rods[3]), fresh);
  assert.equal(equipBait(fresh, baits[2], true), fresh);
  assert.equal(equipBait(fresh, baits[2]), fresh);
  const { run } = cast(fresh, () => 0.14);
  assert.equal(catchFish(run), "caught");
  let bag = fresh;
  for (const size of [run.length, run.length - 1]) {
    bag = sell(land(bag, run.fish, size), run.fish);
  }
  assert.deepEqual(bag.book.badut, { total: 2, stock: 0, best: run.length });
  assert.equal(sell(bag, run.fish), bag);
  assert.equal(bag.shells, 35);
  bag = equipRod(bag, rods[1]);
  assert.equal(bag.shells, 0);
  assert.equal(equipRod(equipRod(bag, rods[0]), rods[1]).rod, rods[1].id);
  bag = sell(land(bag, species[8], 170), species[8]);
  bag = equipBait(bag, baits[2], true);
  assert.equal(bag.shells, 175 - 24);
  assert.equal(bag.supplies.mutiara, 3);
  for (let i = 0; i < 3; i++) {
    const { run, bag: next } = cast(bag, () => 0.5);
    assert.equal(run.bait.id, "mutiara");
    bag = next;
  }
  assert.equal(bag.bait, "roti");
  assert.equal(bag.supplies.mutiara, 0);
  assert.deepEqual(restoreBag(JSON.parse(JSON.stringify(bag))), bag);
});

test("malformed saves cannot select unowned gear, oversell, or create invalid money", () => {
  const bag = restoreBag({ shells: NaN, rods: ["moon", "moon"], rod: "bulan", bait: "mutiara",
    supplies: { mutiara: -4 }, book: { badut: { total: 1, stock: 8, best: -7 }, alien: {} } });
  assert.deepEqual(bag.rods, ["bambu"]);
  assert.equal(bag.rod, "bambu");
  assert.equal(bag.bait, "roti");
  assert.equal(bag.shells, 15);
  assert.deepEqual(bag.book, { badut: { total: 1, stock: 1, best: 0 } });
});

test("denied local storage retains a session inventory when returning to the pier", () => {
  const previous = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  try {
    Object.defineProperty(globalThis, "localStorage", {
      configurable: true, get: () => { throw new Error("disabled"); },
    });
    const bag: Bag = land(loadBag(), species[3], 102);
    assert.equal(saveBag(bag), false);
    assert.deepEqual(loadBag(), bag);
  } finally {
    if (previous) Object.defineProperty(globalThis, "localStorage", previous);
    else Reflect.deleteProperty(globalThis, "localStorage");
  }
});

test("bait, cast, bite, landing and catch fire in order with a single charge", () => {
  const before = equipBait(restoreBag(), baits[1]);
  const { run, bag } = cast(before, () => 0);
  const order = [run.phase];
  for (let frame = 0; frame < 900; frame++) {
    run.hook();
    run.step(1 / 60, run.line < run.target);
    if (order[order.length - 1] !== run.phase) order.push(run.phase);
  }
  assert.deepEqual(order, ["baiting", "casting", "waiting", "bite", "reeling", "landing", "caught"]);
  assert.equal(bag.supplies.udang, before.supplies.udang - 1);
});

test("fishing spots change habitat, rarity odds and the current, not gear ownership", () => {
  const gear = restoreBag();
  const cove = cast(gear, () => 0.61, "cove");
  const reef = cast(gear, () => 0.61, "reef");
  assert.equal(cove.run.fish.id, "badut");
  assert.equal(reef.run.fish.id, "buntal");
  assert.ok(cove.run.width > reef.run.width);
  assert.equal(cove.bag, gear);
  assert.equal(reef.bag, gear);
  const chance = (spot: "cove" | "pier" | "reef", tier: number) => {
    const w = tierWeights(rods[0], baits[0], spot);
    return w[tier] / w.reduce((sum, weight) => sum + weight, 0);
  };
  assert.ok(chance("reef", 4) > chance("pier", 4));
  assert.ok(chance("cove", 2) > chance("pier", 2));
});
