import test from 'node:test';
import assert from 'node:assert/strict';
import { Scene } from 'three';
import { PathFinder } from '../src/missions.js';
import { BROOK, CELL, FARMS, FOOTPATHS, HALF, SPRING_TRAIL, springAxis, TRAILS, forestAt, heightAt, pathDist, pathPoints, TOWN } from '../src/terrain.js';
import { FORK, POSTS, blazes, directions, turns } from '../src/trails.js';
import { Player } from '../src/player.js';

const added = pathPoints.slice(4);

test('Nové cesty nejsou prudké a napříč jsou rovné', () => {
  for (const pts of added) for (let i = 3; i < pts.length; i++) {
    const a = pts[i - 3], b = pts[i], m = pts[i - 1], d = Math.hypot(b.x - a.x, b.z - a.z), nx = -(b.z - a.z) / d, nz = (b.x - a.x) / d;
    const along = Math.abs(heightAt(b.x, b.z) - heightAt(a.x, a.z)) / d, across = Math.abs(heightAt(m.x + nx, m.z + nz) - heightAt(m.x - nx, m.z - nz)) / 2;
    assert.ok(along < 0.24 && across < 0.25, `(${m.x.toFixed(0)}, ${m.z.toFixed(0)}) podél ${along.toFixed(2)}, napříč ${across.toFixed(2)}`);
  }
});

test('Každá nová cesta začíná i končí na jiné cestě', () => {
  for (const pts of added) for (const end of [pts[0], pts.at(-1)]) {
    if (FARMS.some((f) => Math.hypot(f.x - end.x, f.z - end.z) < 8)) continue; // cesta končí na dvoře
    const gap = Math.min(...pathPoints.filter((o) => o !== pts).flat().map((p) => Math.hypot(p.x - end.x, p.z - end.z)));
    assert.ok(gap < 4, `(${end.x}, ${end.z}) je ${gap.toFixed(1)} m od nejbližší cesty`);
  }
  assert.equal(TRAILS.length, 4);
});

for (const id of ['kobylka', 'vcela']) test(`Nové cesty projede ${id}`, () => {
  for (const pts of added) {
    const player = new Player(new Scene(), { jump() {}, land() {}, step() {} });
    player.setCharacter(id); player.respawn(pts[0].x, pts[0].z);
    let i = 1, t = 0;
    for (; i < pts.length && t < 300; t += 0.02) {
      const dx = pts[i].x - player.pos.x, dz = pts[i].z - player.pos.z, d = Math.hypot(dx, dz);
      if (d < 2.5) { i++; continue; }
      player.update({ x: dx / d, z: dz / d }, 0.02);
    }
    assert.equal(i, pts.length);
  }
});

test('Rozcestníky znají cestu ke všem cílům', () => {
  for (const [x, z, names] of POSTS) {
    assert.ok(pathDist(x, z) > 1.5, `rozcestník (${x}, ${z}) stojí v cestě`);
    for (const name of names) {
      const { length, dx, dz, path } = directions(x, z, name);
      assert.ok(TRAILS.some((t) => t.parts.includes(pathPoints[path])), `${name} z (${x}, ${z}) ukazuje na neznačenou cestu`);
      assert.ok(length > 20 && length < 3000 && Math.abs(Math.hypot(dx, dz) - 1) < 1e-6, `${name} z (${x}, ${z}): ${length}`);
    }
  }
});

test('Značky lemují každou trasu a nestojí v cestě', () => {
  const marks = blazes([]);
  for (const { id } of TRAILS) assert.ok(marks.filter((m) => m.id === id).length > 15, id);
  for (const m of marks) assert.ok(pathDist(m.x, m.z) > 1.5 && Number.isFinite(forestAt(m.x, m.z)));
});

test('Smyčka k rozhledně má trojúhelníky, zbytek tras pásy', () => {
  const marks = blazes([]), peaks = marks.filter((m) => m.peak);
  assert.ok(peaks.length >= 6 && peaks.every((m) => m.id === 'modra' && m.z < FORK.z + 25), `${peaks.length} trojúhelníků`);
  assert.ok(marks.some((m) => m.id === 'modra' && !m.peak && m.z > FORK.z) && marks.some((m) => m.id === 'modra' && !m.peak && m.x < FORK.x - 20));
  assert.ok(!turns([]).some((m) => Math.hypot(m.x - FORK.x, m.z - FORK.z) < 35), 'na křížení stačí ukazatel');
  assert.deepEqual(POSTS.filter(([x, z]) => Math.hypot(x - FORK.x, z - FORK.z) < 12).map((p) => p[2]), [['Statky']]);
});

test('Odbočka ke studánce vede ze zelené k prameni a má půlkruhy', () => {
  const green = TRAILS.find((t) => t.id === 'zelena').parts.flat(), start = SPRING_TRAIL[0], end = SPRING_TRAIL.at(-1);
  assert.ok(Math.min(...green.map((p) => Math.hypot(p.x - start.x, p.z - start.z))) < 2);
  assert.ok(Math.hypot(end.x - BROOK[0].x, end.z - BROOK[0].z) < 4);
  const marks = blazes([]).filter((m) => m.spring);
  assert.ok(marks.length >= 2 && marks.every((m) => m.id === 'zelena' && !m.peak), `${marks.length} půlkruhů`);
});

test('Pěšina ke studánce se nekreslí za svými konci ani jinde na mapě', () => {
  const near = (x, z) => Math.min(...SPRING_TRAIL.slice(1).map((b, k) => {
    const a = SPRING_TRAIL[k], dx = b.x - a.x, dz = b.z - a.z, t = Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz)));
    return Math.hypot(x - a.x - dx * t, z - a.z - dz * t);
  }));
  const shown = ([side, over]) => Math.abs(side) < 0.75 && over < 0.6; // jako v shaderu země
  let on = 0;
  for (let x = -HALF; x < HALF; x += CELL) for (let z = -HALF; z < HALF; z += CELL) {
    const [a, b, c, d] = [[0, 0], [CELL, 0], [0, CELL], [CELL, CELL]].map(([i, j]) => springAxis(x + i, z + j));
    for (let u = 0.1; u < 1; u += 0.2) for (let v = 0.1; v < 1; v += 0.2) {
      const p = [0, 1].map((k) => u + v <= 1 ? a[k] + (b[k] - a[k]) * u + (c[k] - a[k]) * v : d[k] + (c[k] - d[k]) * (1 - u) + (b[k] - d[k]) * (1 - v));
      if (!shown(p)) continue;
      on++;
      assert.ok(near(x + u * CELL, z + v * CELL) < 1.5, `falešná pěšina na (${(x + u * CELL).toFixed(1)}, ${(z + v * CELL).toFixed(1)})`);
    }
  }
  assert.ok(on > 100);
});

test('Pěšina se objeví až po projití většiny délky a jen jednou', () => {
  const finder = new PathFinder(FOOTPATHS), pts = FOOTPATHS[1], half = Math.floor(pts.length / 2);
  for (const p of pts.slice(0, half)) assert.equal(finder.visit(p.x, p.z), null);
  assert.equal(pts.slice(half).filter((p) => finder.visit(p.x, p.z) === pts).length, 1);
});

for (const id of ['kobylka', 'vcela']) test(`Neoficiální pěšiny projde ${id}`, () => {
  for (const pts of [...FOOTPATHS, SPRING_TRAIL]) {
    const player = new Player(new Scene(), { jump() {}, land() {}, step() {} });
    player.setCharacter(id); player.respawn(pts[0].x, pts[0].z);
    let i = 1;
    for (let t = 0; i < pts.length && t < 200; t += 0.02) {
      const dx = pts[i].x - player.pos.x, dz = pts[i].z - player.pos.z, d = Math.hypot(dx, dz);
      if (d < 2.5) { i++; continue; }
      player.update({ x: dx / d, z: dz / d }, 0.02);
    }
    assert.equal(i, pts.length);
  }
});

test('Ve městě je jediný rozcestník a značky jen na domech a lampách', () => {
  const near = (x, z) => Math.max(Math.abs(x - TOWN.x), Math.abs(z - TOWN.z)) < 80;
  assert.equal(POSTS.filter(([x, z]) => Math.hypot(x - TOWN.x, z - TOWN.z) < 125).length, 1);
  const marks = blazes([]).filter((m) => near(m.x, m.z));
  assert.ok(marks.length > 8 && marks.every((m) => m.wall || m.lamp));
});
