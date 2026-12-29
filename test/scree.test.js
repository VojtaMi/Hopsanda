import test from 'node:test';
import assert from 'node:assert/strict';
import { Scene } from 'three';
import { Player } from '../src/player.js';
import { BOULDERS, createScree } from '../src/scree.js';
import { grassAt, heightAt, pathDist, screeAt, screePoint } from '../src/terrain.js';
import { groundAt } from '../src/solids.js';

createScree(new Scene(), { value: 0 });
const make = (id, x, z) => { const p = new Player(new Scene(), { jump() {}, land() {}, step() {} }); p.setCharacter(id); p.respawn(x, z); return p; };

test('Suť leží na prudkém svahu, mimo cesty a bez trávy', () => {
  let area = 0;
  for (let x = -480; x < -360; x += 1) for (let z = -90; z < 40; z += 1) {
    const s = screeAt(x, z);
    if (s > 0) assert.ok(pathDist(x, z) > 5);
    if (s > 0.95) { area++; assert.ok(grassAt(x, z) < 0.06); }
  }
  assert.ok(area > 900 && area < 2600, `${area} m²`);
  const a = screePoint(0.1, 0), b = screePoint(0.8, 0);
  assert.ok((heightAt(a.x, a.z) - heightAt(b.x, b.z)) / Math.hypot(a.x - b.x, a.z - b.z) > 0.5);
});

test('Balvanů je dost a dá se na nich stát', () => {
  assert.ok(BOULDERS.length >= 15, `${BOULDERS.length}`);
  for (const { x, z, r, y } of BOULDERS) assert.ok(Math.abs(groundAt(x, z) - y - r) < 1e-6);
});

/** Rychlost v suti po vteřině jízdy napříč svahem proti stejnému svahu bez suti. */
const ratio = (id) => {
  const ride = (rough) => {
    const { x, z } = screePoint(0.5, 0), p = make(id, x, z);
    if (!rough) p.onScree = () => 0;
    for (let i = 0; i < 100; i++) p.update({ x: 0.493, z: 0.87 }, 0.01);
    return p.speed;
  };
  return ride(true) / ride(false);
};
test('Suť zpomalí jednokolku víc než boty', () => {
  const wheel = ratio('vcela'), boots = ratio('kobylka');
  assert.ok(wheel < 0.6 && boots > 0.7 && boots < 0.9, `${wheel} ${boots}`);
});

for (const id of ['kobylka', 'vcela']) for (const up of [true, false]) test(`${id} přejede suť ${up ? 'nahoru' : 'dolů'} a neuvázne`, () => {
  for (const side of [-0.5, 0, 0.4]) {
    const from = screePoint(up ? 1.05 : 0, side), to = screePoint(up ? 0 : 1.05, side), p = make(id, from.x, from.z);
    let t = 0;
    for (; t < 60; t += 0.01) {
      const dx = to.x - p.pos.x, dz = to.z - p.pos.z, d = Math.hypot(dx, dz);
      if (d < 2) break;
      p.update({ x: dx / d, z: dz / d }, 0.01);
      assert.ok(p.pos.y >= heightAt(p.pos.x, p.pos.z) - 1e-6);
    }
    assert.ok(t < 60, `uvázl u ${p.pos.x.toFixed(1)}, ${p.pos.z.toFixed(1)}`);
  }
});
