import assert from "node:assert/strict";
import test from "node:test";
import { defaultWind, harbourSwell, surfaceHeight, windAmount, windMap } from "./ocean";
import { foamAtlas, spindriftGeometry } from "./spindrift";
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
  for (const z of [-13.7001, -16, -23, -40, -56, -78, -122])
    for (const t of [0, 1, 10, 250]) {
      const height = surfaceHeight(3.2, z, t);
      assert.ok(Number.isFinite(height) && Math.abs(height) < 1.5);
      if (z > -13.71 || z < -117) assert.ok(Math.abs(height) < 1e-6);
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
  assert.ok(Math.abs(surfaceHeight(2, -24, 5, 1) - .6337281683889164 * harbourSwell(2,-24)) < 1e-8);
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

test("sea route tempers the largest swells without flattening the basin", () => {
  assert.ok(harbourSwell(2,-25) > .28 && harbourSwell(2,-25) < .38);
  assert.equal(harbourSwell(22,-25),1);
  assert.equal(harbourSwell(-7.58,-16),1);
  for(let x=-11;x<=11;x+=1) for(let t=0;t<6;t+=.11) {
    const center = surfaceHeight(x,-26,t,1,1);
    assert.ok(Math.abs(center)<.94);
  }
});

test("ocean past the original bay has moving, navigable waves and no seam", () => {
  for(const [x,z] of [[5,-40],[22,-54],[-28,-71],[0,-79]]) {
    const samples=Array.from({length:120},(_,i)=>surfaceHeight(x,z,i/20,1,1));
    assert.ok(Math.max(...samples)-Math.min(...samples) > .3);
    assert.ok(samples.every(h=>Math.abs(h)< 2.65));
    for(let t=0;t<4;t+=.31) assert.ok(Math.abs(surfaceHeight(x,z-.001,t,1,1) - surfaceHeight(x,z+.001,t,1,1))<.009);
  }
});

test("a single small deterministic foam field is shared across the sea, sky and spray", () => {
  for (const high of [false,true]) {
    const atlas=foamAtlas(high), repeat=foamAtlas(high);
    try {
      const { width,height,data }=atlas.image;
      assert.equal(width,high ? 256 : 128);
      assert.equal(height,width);
      assert.ok(data && data.length===width*height*4);
      assert.deepEqual(data,repeat.image.data);
      assert.equal(atlas.generateMipmaps,true);
      for(let channel=0;channel<4;channel++){
        const values=new Set<number>();
        for(let i=channel;i<data.length;i+=4) values.add(data[i]);
        assert.ok(values.size>120,`flat foam channel: ${channel}`);
      }
    } finally {atlas.dispose();repeat.dispose();}
  }
});

test("crest mist and bow spray fit a single indexed batch on both detail tiers", () => {
  for (const high of [false,true]) {
    const spray=spindriftGeometry(high);
    try {
      const p=spray.getAttribute("position");
      assert.equal(p.count,spray.getAttribute("uv").count);
      assert.equal(p.count%4,0);
      assert.ok(spray.index);
      assert.equal(spray.index.count,p.count/4*6);
      assert.ok(spray.index.count/3 <= (high ? 1230 : 540));
      let hull=0;
      for(let i=0;i<p.count;i+=4) {
        const seed=p.getZ(i);
        assert.ok(seed!==0 && Number.isFinite(seed));
        for(let n=i+1;n<i+4;n++) assert.equal(p.getZ(n),seed);
        if(seed<0) {assert.equal(Math.abs(p.getX(i)),1); hull++;}
        else assert.ok(p.getX(i)>0 && p.getX(i)<1 && p.getY(i)>0 && p.getY(i)<1);
      }
      assert.equal(hull,high ? 84 : 44);
    } finally {spray.dispose();}
  }
});
