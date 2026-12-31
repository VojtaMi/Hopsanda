import test from 'node:test';
import assert from 'node:assert/strict';
import { Scene } from 'three';
import { CHURCHYARD, COURT, HOMES, NOOK, PLAZA, LANES, STREETS, TOWN, heightAt, pathDist, pathPoints, pavedStreet } from '../src/terrain.js';
import { TOWN_PLAN, apart } from '../src/town.js';
import { createYards } from '../src/yards.js';
import { Builder } from '../src/builder.js';
import { blazes } from '../src/trails.js';
import { createChurch } from '../src/church.js';
import { collide } from '../src/solids.js';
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
test('Boční ulice někam vedou a slepé uzavírá dům', () => {
  for (const s of STREETS.filter((q) => q.side)) {
    const end = s.pts.at(-1), lane = LANES.find((l) => near(end, [l[0]]) < 1);
    assert.ok(lane && near(lane.at(-1), pathPoints.flat()) < 3, `ulice končí v trávě u (${end.x.toFixed(0)}, ${end.z.toFixed(0)})`);
  }
  const dead = STREETS.filter((q) => q.end); assert.equal(dead.length, 2);
  for (const s of dead) assert.ok(near(s.pts.at(-1), houses) < 8, 'slepá ulice nekončí domem');
  for (const pts of LANES) for (let i = 4; i < pts.length; i++) {
    const a = pts[i - 4], b = pts[i];
    assert.ok(Math.abs(heightAt(a.x, a.z) - heightAt(b.x, b.z)) / Math.hypot(a.x - b.x, a.z - b.z) < 0.22);
  }
});
test('Dvorky nezasahují do domů, do ulic ani do sebe a samostatné domky stojí rovně', () => {
  const { yards, fences, walls, barns } = TOWN_PLAN;
  assert.ok(yards.length > 40 && fences.length > 200 && walls.length && barns.length);
  for (const b of barns) for (const h of houses) assert.ok(apart(b, h, 0), 'stavení v domě');
  yards.forEach((y, i) => {
    houses.forEach((h, k) => assert.ok(k === y.house || apart(y, h, 0)));
    yards.slice(i + 1).forEach((o) => assert.ok(apart(y, o, -0.5)));
  });
  for (const f of fences) for (const { pts, half } of STREETS) assert.ok(near(f, pts) > half, `plot v ulici (${f.x.toFixed(0)}, ${f.z.toFixed(0)})`);
  for (const f of fences) for (const s of STREETS.filter((q) => q.main || q.plaza)) assert.ok(near(f, s.pts) > s.half + 2, `plot u hlavní ulice (${(f.x - TOWN.x).toFixed(0)}, ${(f.z - TOWN.z).toFixed(0)})`);
  for (const h of HOMES) for (const s of [-1, 1]) assert.ok(Math.abs(heightAt(h.x + s * h.hd * Math.sin(h.rot), h.z + s * h.hd * Math.cos(h.rot)) - heightAt(h.x, h.z)) < 0.7);
});
test('Hospoda kouká na náměstí a kovárna na náměstíčko', () => {
  const by = (kind) => houses.filter((h) => h.kind === kind);
  assert.equal(by('hospoda').length, 1); assert.equal(by('kovarna').length, 1);
  const [s] = by('kovarna'); assert.ok(near(s, [PLAZA]) < PLAZA.half + 8);
});
test('Průjezd stojí mezi domy a ulička jím prochází volně', () => {
  for (const p of TOWN_PLAN.passages) {
    const at = (u) => ({ x: p.x + u * Math.cos(p.rot), z: p.z - u * Math.sin(p.rot) });
    for (const s of [-1, 1]) assert.ok(houses.some((h) => !apart({ ...at(s * (p.w / 2 + 0.2)), rot: p.rot, hw: 0.2, hd: 0.2 }, h, 0.1)), 'nedoléhá k domu');
    assert.ok(Math.abs(p.open) + 2.6 <= p.w / 2 + 0.1 && Math.min(...STREETS.filter((s) => !s.main).map((s) => near(at(p.open), s.pts))) < 1.2, 'oblouk není nad uličkou');
  }
});
test('Hřbitůvkem se od uličky projde na náměstí a v koutě u Rybniční nic nestojí v cestě', () => {
  createChurch(new Builder(), new Builder(), new Builder());
  for (let z = -56; z < -30; z += 0.5) { const p = { x: TOWN.x - 4, z: TOWN.z + z }; p.y = heightAt(p.x, p.z); assert.ok(!collide(p, 0.5), `překážka na ${z}`); }
  for (const o of [CHURCHYARD.tree, NOOK.tree]) for (const h of houses) assert.ok(apart({ ...o, rot: 0, hw: 2, hd: 2 }, h, 0));
  for (const [[x0, z0], [x1, z1]] of CHURCHYARD.walls) for (const [x, z] of [[x0, z0], [(x0 + x1) / 2, (z0 + z1) / 2], [x1, z1]]) for (const s of STREETS) assert.ok(near({ x: TOWN.x + x, z: TOWN.z + z }, s.pts) > s.half + 0.5);
  for (const o of [NOOK.statue, NOOK.tree]) for (const s of STREETS) assert.ok(near(o, s.pts) > s.half + 1);
});
test('Dlažba Rybniční končí u posledních domů, Hradní vede kus ven', () => {
  const far = (s) => Math.max(...s.pts.filter((p) => pavedStreet(s, p)).map((p) => Math.hypot(p.x - TOWN.x, p.z - TOWN.z)));
  assert.ok(far(STREETS[1]) < 84 && far(STREETS[0]) > 88);
});
test('Společný dvorek je volný, koruna stromu neleze do domů a stůl je stranou od cesty', () => {
  const { tree, table } = COURT;
  for (const h of houses) { assert.ok(apart({ ...tree, rot: 0, hw: 3.2, hd: 3.2 }, h, 0)); assert.ok(apart({ ...table, hw: 1.65, hd: 1 }, h, 0.5)); }
  for (const y of TOWN_PLAN.yards) assert.ok(apart({ ...table, hw: 3, hd: 3 }, y, 0));
  assert.ok(Math.hypot(tree.x - table.x, tree.z - table.z) > 3 && near(table, pathPoints.flat()) > 20);
});
test('Severní sad je rozházený mimo domy, zahrady i cesty', () => {
  const { orchard, yards, lines } = TOWN_PLAN;
  assert.ok(orchard.length >= 12);
  orchard.forEach((t, i) => {
    for (const o of [...houses, ...yards]) assert.ok(apart({ ...t, rot: 0, hw: 1.5, hd: 1.5 }, o, 0), `strom ${i}`);
    assert.ok(pathDist(t.x, t.z) > 6 && near(t, lines) > 2.4, `strom ${i} překáží`);
    assert.ok(near(t, orchard.filter((o) => o !== t)) > 5);
  });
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
