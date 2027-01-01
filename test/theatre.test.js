import test from 'node:test';
import assert from 'node:assert/strict';
import { Scene } from 'three';
import { Player } from '../src/player.js';
import { createTheatre } from '../src/theatre.js';
import { GATE, PINES, ROCKS, SCREEN, SEATS, STAGE, STEPS, THEATRE, THEATRE_PATH, TOWER, stageFront, theatreDist, toWorld } from '../src/theatreplan.js';
import { createTerrain, heightAt, pathPoints } from '../src/terrain.js';
import { createVegetation } from '../src/vegetation.js';
import { groundAt } from '../src/solids.js';

const scene = new Scene(), { dataTex } = createTerrain(scene), veg = createVegetation(scene, dataTex, { value: 0 }), { lods } = createTheatre(scene);
const make = (id, x, z) => { const p = new Player(new Scene(), { jump() {}, land() {}, step() {} }); p.setCharacter(id); p.respawn(x, z); return p; };
const H = THEATRE.y + STAGE.h;

/** Jde po zemi přes body [u, v], vrátí postavu. */
function walk(id, points) {
  const start = toWorld(...points[0]), p = make(id, start.x, start.z);
  for (const [u, v] of points.slice(1)) {
    const to = toWorld(u, v);
    let t = 0;
    for (; t < 15; t += 0.01) {
      const dx = to.x - p.pos.x, dz = to.z - p.pos.z, d = Math.hypot(dx, dz);
      if (d < 0.7) break;
      const go = Math.min(0.5, d / 4);
      p.update({ x: dx / d * go, z: dz / d * go }, 0.01);
    }
    assert.ok(t < 15, `${id} nedojde na ${u}, ${v}`);
  }
  return p;
}
/** Skáče z místa na místo, hold je délka držení odrazu. */
function climb(id, points, hold) {
  const start = toWorld(...points[0]), p = make(id, start.x, start.z);
  for (const [u, v] of points.slice(1)) {
    const to = toWorld(u, v), goal = groundAt(to.x, to.z);
    p.vel.set(0, 0, 0);
    let t = 0, air = false;
    for (; t < 6; t += 0.01) {
      const dx = to.x - p.pos.x, dz = to.z - p.pos.z, d = Math.hypot(dx, dz), go = t > hold ? Math.min(1, d / 3) : 0;
      p.update({ x: (dx / d) * go || 0, z: (dz / d) * go || 0, jump: t < hold }, 0.01);
      air ||= !p.grounded;
      if (air && p.grounded && Math.abs(p.pos.y - goal) < 0.9 && d < 1.6) break;
    }
    assert.ok(t < 6, `${id} nedoskočí na ${u}, ${v}: výška ${(p.pos.y - THEATRE.y).toFixed(1)}`);
  }
  return p.pos.y - THEATRE.y;
}

test('Divadlo stojí na rovině hluboko v lese', () => {
  for (let u = -14; u <= 14; u += 2) for (let v = -14; v <= 8; v += 2) { const p = toWorld(u, v); assert.ok(Math.abs(heightAt(p.x, p.z) - THEATRE.y) < 0.35, `${u}, ${v}: ${heightAt(p.x, p.z)}`); }
  const gap = Math.min(...pathPoints.flat().map((p) => Math.hypot(p.x - THEATRE.x, p.z - THEATRE.z)));
  assert.ok(gap > 50, `${gap}`);
  assert.ok(Math.min(...pathPoints.flat().map((p) => Math.hypot(p.x - THEATRE_PATH[0][0], p.z - THEATRE_PATH[0][1]))) < 3);
});
test('Na mýtině nerostou jiné stromy než borovice, kolem dokola ano', () => {
  const trees = [...veg.spruces, ...veg.leafy, ...veg.deadWood.stump].map((m) => theatreDist(m.elements[12], m.elements[14]));
  assert.ok(trees.every((d) => d > 1.9));
  assert.ok(trees.filter((d) => d < 20).length > 30);
});
test('Lavičky nestojí v uličce, v jevišti ani v borovicích', () => {
  for (const { u, v, length, x, z } of SEATS) {
    assert.ok(Math.abs(u) - length / 2 > 1 && v > stageFront(Math.min(u, STAGE.half)) + 4 && theatreDist(x, z) < 0);
    for (const p of PINES) assert.ok(Math.hypot(Math.max(0, Math.abs(p.u - u) - length / 2), p.v - v) > 0.45, `borovice ${p.u}, ${p.v}`);
  }
});
for (const id of ['kobylka', 'vcela']) {
  test(`${id} projde uličkou, po schůdkách na jeviště a bránou ven`, () => {
    const gate = (GATE.hole[0] + GATE.hole[1]) / 2, p = walk(id, [[0, 32], [0, 10], [STEPS.u + 0.9, 9], [STEPS.u, stageFront(STEPS.u) - 1.5]]);
    assert.ok(Math.abs(p.pos.y - H) < 0.1);
    const q = walk(id, [[gate, 0], [gate, GATE.v - 1.4]]);
    assert.ok(q.pos.y < H + 0.1, 'vylezla na zeď');
    const s = (SCREEN.hole[0] + SCREEN.hole[1]) / 2, r = walk(id, [[s, 0], [s, SCREEN.v - 1.2]]);
    assert.ok(r.pos.y < H + 0.1, 'vylezla na kulisu');
  });
}
test('Po skále vyskáčou až na vršek obě postavy', () => {
  for (const [id, hold] of [['kobylka', 0.12], ['vcela', 0.05]]) assert.ok(climb(id, [[6, -2.5], ...ROCKS.slice(0, 6).map((r) => [r.u, r.v])], hold) > 8.4);
});
test('Kobylka vyskočí na věžičku', () => { assert.ok(climb('kobylka', [[-9.5, 0], [TOWER.u + 0.6, TOWER.v]], 0.6) > TOWER.h - 0.2); });
test('V dálce je divadlo řádově jednodušší', () => {
  const size = (m) => (m.geometry.index?.count ?? m.geometry.attributes.position.count) / 3;
  console.log(lods.map(({ near, far }) => `${size(near)} / ${size(far)}`));
  for (const { near, far } of lods) assert.ok(size(far) < size(near) / 3);
});
