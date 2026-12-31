import test from 'node:test';
import assert from 'node:assert/strict';
import { Scene } from 'three';
import { FARMS, HOMES, LANES, STREETS, TOWN, heightAt, pathDist, pathPoints } from '../src/terrain.js';
import { TOWN_PLAN, apart } from '../src/town.js';
import { createYards } from '../src/yards.js';
import { Builder } from '../src/builder.js';
import { blazes } from '../src/trails.js';
import { Player } from '../src/player.js';

const { houses, lamps } = TOWN_PLAN;
test('Domy se nepřekrývají a stojí průčelím u ulice', () => {
  assert.ok(houses.length > 60 && houses.length < 130, `${houses.length} domů`);
  houses.forEach((a, i) => houses.slice(i + 1).forEach((b) => assert.ok(apart(a, b, 0.2))));
  for (const { x, z, rot, d } of houses) {
    const fx = x + Math.sin(rot) * (d / 2 + 4), fz = z + Math.cos(rot) * (d / 2 + 4);
    const square = Math.max(Math.abs(fx - TOWN.x), Math.abs(fz - TOWN.z)) < 36;
    assert.ok(square || pathDist(fx, fz) < 4, `dům (${x.toFixed(0)}, ${z.toFixed(0)}) nekouká do ulice`);
  }
});
test('Ulice jsou volné a skoro rovné', () => {
  assert.ok(lamps.length > 12);
  for (const { pts } of STREETS) pts.forEach((p, i) => {
    for (const h of houses) assert.ok(apart({ ...p, hw: 1.5, hd: 1.5, rot: 0 }, h, 0));
    if (i > 2) { const q = pts[i - 3]; assert.ok(Math.abs(heightAt(p.x, p.z) - heightAt(q.x, q.z)) / Math.hypot(p.x - q.x, p.z - q.z) < 0.25, `(${p.x.toFixed(0)}, ${p.z.toFixed(0)})`); }
  });
});

const near = (p, pts) => Math.min(...pts.map((q) => Math.hypot(q.x - p.x, q.z - p.z)));
test('Boční ulice někam vedou: na cestu, na statek nebo k domu', () => {
  const ends = [...pathPoints.flat(), ...FARMS, ...HOMES];
  for (const s of STREETS.filter((q) => q.side)) {
    const end = s.pts.at(-1), lane = LANES.find((l) => near(end, [l[0]]) < 1);
    assert.ok(near(lane ? lane.at(-1) : end, ends) < (lane ? 3 : 16), `ulice končí v trávě u (${end.x.toFixed(0)}, ${end.z.toFixed(0)})`);
  }
  for (const pts of LANES) for (let i = 4; i < pts.length; i++) {
    const a = pts[i - 4], b = pts[i];
    assert.ok(Math.abs(heightAt(a.x, a.z) - heightAt(b.x, b.z)) / Math.hypot(a.x - b.x, a.z - b.z) < 0.22);
  }
});
test('Dvorky nezasahují do domů, do ulic ani do sebe a samostatné domky stojí rovně', () => {
  const { yards, fences } = TOWN_PLAN;
  assert.ok(yards.length > 40 && fences.length > 300);
  yards.forEach((y, i) => {
    houses.forEach((h, k) => assert.ok(k === y.house || apart(y, h, 0)));
    yards.slice(i + 1).forEach((o) => assert.ok(apart(y, o, -0.5)));
  });
  for (const f of fences) for (const { pts, half } of STREETS) assert.ok(near(f, pts) > half, `plot v ulici (${f.x.toFixed(0)}, ${f.z.toFixed(0)})`);
  for (const h of HOMES) for (const s of [-1, 1]) assert.ok(Math.abs(heightAt(h.x + s * h.hd * Math.sin(h.rot), h.z + s * h.hd * Math.cos(h.rot)) - heightAt(h.x, h.z)) < 0.7);
});
test('Červená i zelená jsou ve městě vyznačené', () => {
  const marks = blazes([]).filter((m) => m.lamp || m.wall);
  for (const id of ['cervena', 'zelena']) assert.ok(marks.filter((m) => m.id === id).length >= 3, id);
});
for (const id of ['kobylka', 'vcela']) test(`Polní cesty i boční ulice projede ${id}`, () => {
  createYards(new Scene(), new Builder(), new Builder(), new Builder());
  for (const pts of [...LANES, ...STREETS.filter((s) => s.side).map((s) => s.pts.slice(2, -4))]) {
    const player = new Player(new Scene(), { jump() {}, land() {}, step() {} });
    player.setCharacter(id); player.respawn(pts[0].x, pts[0].z);
    let i = 1;
    for (let t = 0; i < pts.length && t < 60; t += 0.02) {
      const dx = pts[i].x - player.pos.x, dz = pts[i].z - player.pos.z, d = Math.hypot(dx, dz);
      if (d < 2) { i++; continue; }
      player.update({ x: dx / d, z: dz / d }, 0.02);
    }
    assert.equal(i, pts.length, `uvázl u (${(player.pos.x - TOWN.x).toFixed(0)}, ${(player.pos.z - TOWN.z).toFixed(0)})`);
  }
});
