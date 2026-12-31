import test from 'node:test';
import assert from 'node:assert/strict';
import { Scene } from 'three';
import { Player } from '../src/player.js';
import { BLOCKS, CLIMBS, CRAGS, CRAG_FERNS, CRAG_STONES, CRAG_TOP, CRAG_TREES, PINES, cragDist, toWorld } from '../src/cragplan.js';
import { createCrags } from '../src/crags.js';
import { heightAt, pathDist } from '../src/terrain.js';
import { groundAt } from '../src/solids.js';

const { lods } = createCrags(new Scene(), { value: 0 });
const make = (id, x, z) => { const p = new Player(new Scene(), { jump() {}, land() {}, step() {} }); p.setCharacter(id); p.respawn(x, z); return p; };

test('Skály stojí stranou cest a z terénu nečouhá spodek', () => {
  for (const { x, z, hw } of [...BLOCKS, ...CRAG_STONES.map((s) => ({ ...s, hw: s.r }))]) assert.ok(pathDist(x, z) > 40 && Math.max(Math.abs(x), Math.abs(z)) + hw < 480);
  for (const b of BLOCKS) assert.ok(b.height(0, 0) > heightAt(b.x, b.z) + 0.8, `blok ${b.u}, ${b.v}`);
});

test('Ploška pod nohama odpovídá kolizím', () => {
  for (const [crag, { near }] of lods.slice(0, 5).entries()) {
    const p = near.geometry.attributes.position, m = near.instanceMatrix.array;
    let top = -1e9;
    for (let i = 0; i < p.count; i++) top = Math.max(top, p.getY(i) + m[13]);
    const own = BLOCKS.filter((b) => b.crag === crag);
    assert.ok(Math.abs(top - Math.max(...own.flatMap((b) => [[-1, -1], [-1, 1], [1, -1], [1, 1]].map(([i, j]) => b.height(i * b.hw, j * b.hd))))) < 0.35);
  }
});

test('Průrvou se dá projít po zemi', () => {
  const from = toWorld(-8.2, 11), to = toWorld(-8.2, -10), p = make('kobylka', from.x, from.z);
  let t = 0;
  for (; t < 12; t += 0.01) {
    const dx = to.x - p.pos.x, dz = to.z - p.pos.z, d = Math.hypot(dx, dz);
    if (d < 1) break;
    p.update({ x: dx / d, z: dz / d }, 0.01);
    assert.ok(p.pos.y < heightAt(p.pos.x, p.pos.z) + 1.6);
  }
  assert.ok(t < 12, 'uvázla v průrvě');
});

/** Projde bloky v pořadí skok po skoku. hold: jak dlouho drží odraz. */
function climb(id, route, hold) {
  const start = toWorld(...route[0]), p = make(id, start.x, start.z);
  for (const n of route.slice(1)) {
    const b = BLOCKS[n];
    p.vel.set(0, 0, 0);
    let t = 0, air = false;
    for (; t < 6; t += 0.01) {
      const dx = b.x - p.pos.x, dz = b.z - p.pos.z, d = Math.hypot(dx, dz), go = t > hold ? Math.min(1, d / 3) : 0;
      p.update({ x: (dx / d) * go || 0, z: (dz / d) * go || 0, jump: t < hold }, 0.01);
      air ||= !p.grounded;
      if (air && p.grounded && Math.abs(p.pos.y - groundAt(b.x, b.z)) < 1.2 && d < 1.6) break;
    }
    assert.ok(t < 6, `${id} nedoskočí na blok ${n}: výška ${(p.pos.y - CRAGS.y).toFixed(1)}`);
  }
  return p.pos.y - CRAGS.y;
}
test('Zadem po stupních vyskáčou nahoru obě postavy', () => {
  const back = [[11.5, -8], 0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 12];
  for (const [id, hold] of [['kobylka', 0.12], ['vcela', 0.05]]) assert.ok(climb(id, back, hold) > 16);
});
test('Stěnou zepředu vyskáče Kobylka na velké skoky', () => {
  assert.ok(climb('kobylka', [[-4, 10], 15, 16, 17, 12], 0.6) > 16);
});
test('U skal nerostou stromy', () => { assert.equal(cragDist(CRAGS.x, CRAGS.z), 0); assert.ok(cragDist(337, -281) > 60); });
test('Stromky a kapradí nepřekážejí ve výstupu', () => {
  assert.ok(CRAG_TREES.length > 10 && CRAG_FERNS.length > 80, `${CRAG_TREES.length} ${CRAG_FERNS.length}`);
  for (const p of PINES) assert.ok(!CLIMBS.includes(p.block) && Math.abs(groundAt(p.x, p.z) - p.y) < 0.01);
  for (const t of CRAG_TREES) assert.ok(cragDist(t.x, t.z) > 1);
  for (const t of CRAG_TREES) for (const i of CLIMBS) assert.ok(Math.hypot(t.x - BLOCKS[i].x, t.z - BLOCKS[i].z) > 1.5);
  for (const f of CRAG_FERNS) assert.ok(cragDist(f.x, f.z) > 0 && Math.abs(f.y - heightAt(f.x, f.z)) < 0.1);
});
test('Hláška přijde až na vršku', () => {
  assert.ok(groundAt(CRAG_TOP.x, CRAG_TOP.z) > CRAG_TOP.up + 0.5);
  for (const [i, b] of BLOCKS.entries()) if (i !== 12) assert.ok(b.height(0, 0) < CRAG_TOP.up || Math.hypot(b.x - CRAG_TOP.x, b.z - CRAG_TOP.z) > 2.9);
});
