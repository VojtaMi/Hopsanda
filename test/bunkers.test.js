import test from 'node:test';
import assert from 'node:assert/strict';
import { Scene } from 'three';
import { Player } from '../src/player.js';
import { BUNKERS, DOOR, SIZE, toLocal, toWorld } from '../src/bunkerplan.js';
import { createBunkers } from '../src/bunkers.js';
import { forestAt, grassAt, heightAt, pathDist } from '../src/terrain.js';
import { groundAt } from '../src/solids.js';

createBunkers(new Scene());
const make = (id, b, x, z) => { const at = toWorld(b, x, z), p = new Player(new Scene(), { jump() {}, land() {}, step() {} }); p.setCharacter(id); p.pos.set(at.x, groundAt(at.x, at.z, b.y + 0.8), at.z); return p; };
for (const b of BUNKERS) {
  test('Řopík stojí v lese stranou cest na srovnané zemi bez trávy', () => {
    assert.ok(pathDist(b.x, b.z) > 40 && forestAt(b.x, b.z) > 0.8);
    for (let x = -SIZE.ear; x <= SIZE.ear; x += 0.5) for (let z = SIZE.wall; z <= SIZE.back; z += 0.5) {
      const p = toWorld(b, x, z);
      assert.ok(Math.abs(heightAt(p.x, p.z) - b.y) < 0.08, `${x}, ${z}: ${heightAt(p.x, p.z) - b.y}`);
      assert.ok(grassAt(p.x, p.z) < 0.15);
    }
  });
  test('Zasypaným vchodem se dovnitř neprojde', () => {
    const p = make('kobylka', b, (DOOR.x0 + DOOR.x1) / 2, 5);
    for (let t = 0; t < 3; t += 0.01) { const to = toWorld(b, 1.4, 0), d = Math.hypot(to.x - p.pos.x, to.z - p.pos.z); p.update({ x: (to.x - p.pos.x) / d, z: (to.z - p.pos.z) / d }, 0.01); }
    assert.ok(toLocal(b, p.pos.x, p.pos.z).z > SIZE.back + 0.3);
  });
  for (const [id, hold] of [['kobylka', 0.25], ['vcela', 0.05]]) test(`${id} vyskáče přes velký balvan na střechu`, () => {
    const p = make(id, b, -2.3, -8.5);
    for (const [x, z, h] of [[-2.3, -4.9, 1.75], [-1.5, -1.5, SIZE.roof]]) {
      const to = toWorld(b, x, z);
      let t = 0;
      for (; t < 8; t += 0.01) {
        const dx = to.x - p.pos.x, dz = to.z - p.pos.z, d = Math.hypot(dx, dz), go = Math.min(1, d / 3);
        if (d < 0.9 && p.grounded && Math.abs(p.pos.y - b.y - h) < 0.35) break;
        p.update({ x: dx / d * go, z: dz / d * go, jump: t % 1.4 > 0.3 && t % 1.4 < 0.3 + hold }, 0.01);
      }
      assert.ok(t < 8, `${x}, ${z}: výška ${(p.pos.y - b.y).toFixed(2)}`);
    }
  });
  test('Střílny a vchod nezakrývá balvan', () => {
    for (const [x, z] of [[4.4, -0.45], [5.4, -0.45], [-4.4, -0.45], [-5.4, -0.45], [1.4, 3], [1.4, 4.5]]) { const p = toWorld(b, x, z); assert.ok(groundAt(p.x, p.z) < b.y + 0.3, `${x}, ${z}`); }
  });
}
