import test from 'node:test';
import assert from 'node:assert/strict';
import { Scene } from 'three';
import { Builder } from '../src/builder.js';
import { createFountainWater, fountain } from '../src/fountain.js';
import { Player } from '../src/player.js';
import { groundAt } from '../src/solids.js';
import { FOUNTAIN as F, waterAt } from '../src/water.js';

const b = new Builder(), fine = new Builder();
fountain(b, fine);

const setup = (id) => {
  const splashes = [], player = new Player(new Scene(), { jump() {}, land() {}, step() {}, splash: (force, at) => splashes.push({ force, at }) });
  player.setCharacter(id);
  return { player, splashes, run(seconds, x, z) { for (let t = 0; t < seconds; t += 0.01) player.update({ x, z }, 0.01); } };
};

test('Nádrž má dno pod hladinou a okraj nad ní', () => {
  assert.ok(Math.abs(groundAt(F.x + 2, F.z) - F.y - F.floor) < 1e-6);
  assert.ok(Math.abs(groundAt(F.x + 3.3, F.z) - F.y - F.rim) < 1e-6);
  assert.ok(waterAt(F.x + 2, F.z, F.y + F.floor) && !waterAt(F.x + 3.3, F.z, F.y + F.rim) && !waterAt(F.x + 4, F.z, F.y));
});

test('Vnější stěny koukají ven a vnitřní dovnitř', () => {
  const g = b.geometry(), p = g.attributes.position, n = g.attributes.normal;
  let out = 0, into = 0;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i) - F.x, z = p.getZ(i) - F.z, y = p.getY(i) - F.y, r = Math.hypot(x, z), side = (x * n.getX(i) + z * n.getZ(i)) / r;
    if (Math.abs(n.getY(i)) > 0.1 || y > 1.2 || y < 0.46) continue;
    if (r > 3.78 && r < 3.8) { assert.ok(side > 0); out++; }
    if (r > 3.3 && r < 3.32) { assert.ok(side < 0); into++; }
  }
  assert.ok(out && into);
});

for (const id of ['kobylka', 'vcela']) test(`${id} skočí do kašny, namočí se a vyleze ven`, () => {
  const { player, splashes, run } = setup(id);
  player.respawn(F.x + 2, F.z); player.pos.y = F.y + 4; player.grounded = false; player.wet = false;
  run(2, 0, 0);
  assert.ok(player.grounded && player.wading > 0.4 && player.wading < 0.6, `hloubka ${player.wading}`);
  assert.ok(splashes.length >= 1 && splashes[0].force > 3 && Math.abs(splashes[0].at.y - F.y - F.level) < 1e-6);
  run(2.5, 1, 0);
  assert.ok(player.pos.x > F.x + 4.5 && !player.wet, `zůstala na x ${(player.pos.x - F.x).toFixed(2)}`);
});

test('Pěšky se do kašny nedá vejít, stěna zastaví', () => {
  const { player, run } = setup('kobylka');
  player.respawn(F.x + 7, F.z); run(2, -0.5, 0);
  assert.ok(player.pos.x > F.x + F.outer && !player.wet);
});

test('Pramínky začínají u mísy a končí v nádrži, zdálky se nekreslí', () => {
  const { mesh, update } = createFountainWater(new Scene(), { value: 0 }), { position: p, aKind } = mesh.geometry.attributes;
  for (let i = 0; i < p.count; i++) if (aKind.getX(i) === 2) {
    const r = Math.hypot(p.getX(i), p.getZ(i));
    assert.ok(p.getY(i) > 2.8 ? r < 2.35 : r < F.inner);
  }
  update({ position: { x: F.x + 10, y: F.y, z: F.z } }); assert.equal(mesh.geometry.drawRange.count, Infinity);
  update({ position: { x: F.x + 100, y: F.y, z: F.z } }); assert.ok(mesh.visible && mesh.geometry.drawRange.count < 200);
  update({ position: { x: F.x + 300, y: F.y, z: F.z } }); assert.ok(!mesh.visible);
});
