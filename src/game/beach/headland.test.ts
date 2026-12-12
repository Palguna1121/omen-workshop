import assert from "node:assert/strict";
import test from "node:test";
import { DoubleSide, Mesh, MeshBasicMaterial, Raycaster, Vector3 } from "three";
import { horizon, lighthouseX } from "./headland";
import { boatLookout, seaWidth } from "./seaBoat";

test("both offshore LODs leave the hull and chase camera clear of the outer reefs", () => {
  for (const low of [true,false]) {
    const g = horizon(low);
    try {
      assert.equal(g.groups.length,0);
      const idx = g.index, p = g.getAttribute("position");
      assert.ok(idx && idx.count/3 < (low ? 6400 : 8600));
      for (const a of Object.values(g.attributes)) assert.ok(a.array.every(Number.isFinite));
      // Bound triangles, not just vertices: the middle of a long cliff face
      // must stay clear too. Each strip uses its wider, offshore endpoint.
      for (let i=0; i<idx.count; i+=3) {
        const a=idx.getX(i), b=idx.getX(i+1), c=idx.getX(i+2);
        const x0=Math.min(p.getX(a),p.getX(b),p.getX(c));
        const x1=Math.max(p.getX(a),p.getX(b),p.getX(c));
        const z0=Math.min(p.getZ(a),p.getZ(b),p.getZ(c));
        const z1=Math.max(p.getZ(a),p.getZ(b),p.getZ(c));
        // The near lighthouse has dedicated camera avoidance, but still
        // needs a full boat length from pivot to bow plus a safety margin.
        const island = x0>lighthouseX-4 && x1<lighthouseX+4 && z0>-30 && z1<-22;
        const gap = island ? 2.18 : 10;
        const end = Math.min(boatLookout.maxZ,z1+gap);
        for (let z=Math.max(boatLookout.minZ,z0-gap); z<end; z+=.125) {
          const dx=Math.max(0,Math.max(x0,-x1)-seaWidth(z));
          const dz=Math.max(0,z0-z-.125,z-z1);
          assert.ok(dx*dx+dz*dz >= gap*gap,
            `reef encroaches on the channel at x=${x0}, z=${z0}`);
        }
      }
    } finally { g.dispose(); }
  }
});

test("the eastern basalt gate has a clear aperture beneath its crown at both LODs", () => {
  for (const low of [true,false]) {
    const g = horizon(low), material = new MeshBasicMaterial({side:DoubleSide});
    try {
      const mesh = new Mesh(g,material);
      const hit = (y:number) => new Raycaster(new Vector3(24,y,-75),new Vector3(0,0,-1),0,24)
        .intersectObject(mesh,false).length;
      assert.equal(hit(2),0);
      assert.ok(hit(8.94)>0);
    } finally { g.dispose(); material.dispose(); }
  }
});
