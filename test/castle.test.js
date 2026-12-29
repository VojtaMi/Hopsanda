import test from 'node:test';
import assert from 'node:assert/strict';
import { Scene } from 'three';
import { CASTLE, CASTLE_ROAD, CASTLE_TRAIL, forestAt, heightAt, pathDist, pathPoints } from '../src/terrain.js';
import { LOWER, lowerDist } from '../src/bezdez.js';
import { allowed } from '../src/animals.js';
import { Player } from '../src/player.js';

/** Největší sklon v úsecích po pěti bodech a převýšení napříč metr od osy. */
function measure(pts) {
  let along = 0, across = 0;
  for (let i = 5; i < pts.length; i++) {
    const a = pts[i - 5], b = pts[i], d = Math.hypot(b.x - a.x, b.z - a.z), nx = -(b.z - a.z) / d, nz = (b.x - a.x) / d, m = pts[i - 2];
    along = Math.max(along, Math.abs(heightAt(b.x, b.z) - heightAt(a.x, a.z)) / d);
    across = Math.max(across, Math.abs(heightAt(m.x + nx, m.z + nz) - heightAt(m.x - nx, m.z - nz)) / 2);
  }
  return { along, across };
}

test('Cesta na hrad je mírná a pěšina strmější, obě jsou napříč schůdné', () => {
  const road = measure(pathPoints[CASTLE_ROAD]), trail = measure(pathPoints[CASTLE_TRAIL]);
  assert.ok(road.along < 0.17 && road.across < 0.12);
  assert.ok(trail.along > 0.3 && trail.along < 0.45 && trail.across < 0.3);
});

/** Projede trasu od začátku do konce a vrátí čas v sekundách. */
function ride(id, pts) {
  const player = new Player(new Scene(), { jump() {}, land() {} });
  player.setCharacter(id); player.respawn(pts[0].x, pts[0].z);
  let i = 1, t = 0;
  for (; i < pts.length && t < 200; t += 0.01) {
    const dx = pts[i].x - player.pos.x, dz = pts[i].z - player.pos.z, d = Math.hypot(dx, dz);
    if (d < 2.5) { i++; continue; }
    player.update({ x: dx / d, z: dz / d, sprint: false, jump: false }, 0.01);
    assert.ok(player.pos.y >= heightAt(player.pos.x, player.pos.z) - 1e-6);
  }
  assert.equal(i, pts.length);
  return t;
}

test('Obě postavy projdou cestu i pěšinu a kolo zvládá stoupání lépe', () => {
  const t = Object.fromEntries(['kobylka', 'vcela'].map((id) => [id, { road: ride(id, pathPoints[CASTLE_ROAD]), trail: ride(id, pathPoints[CASTLE_TRAIL]) }]));
  assert.ok(t.vcela.trail < t.kobylka.trail && t.vcela.road < t.kobylka.road);
  assert.ok(t.kobylka.trail < t.kobylka.road / 1.8);
});

test('Skok za běhu do kopce postavu odlepí od svahu a neprojde terénem', () => {
  const pts = pathPoints[CASTLE_TRAIL], a = pts[70], b = pts[78], d = Math.hypot(b.x - a.x, b.z - a.z);
  const player = new Player(new Scene(), { jump() {}, land() {} }), dir = { x: (b.x - a.x) / d, z: (b.z - a.z) / d };
  player.respawn(a.x, a.z);
  for (let i = 0; i < 60; i++) player.update({ ...dir, jump: i > 20 }, 0.01);
  let air = 0, apex = 0;
  for (let i = 0; i < 200; i++) {
    player.update({ ...dir, jump: false }, 0.01);
    const above = player.pos.y - heightAt(player.pos.x, player.pos.z);
    assert.ok(above > -1e-6); apex = Math.max(apex, above); if (!player.grounded) air++;
  }
  assert.ok(air > 60 && apex > 2, `let ${air}, výška ${apex}`);
});

test('Dolní zeď nestojí v cestě, neroste v ní les a zvířata ji obcházejí', () => {
  for (let u = LOWER.from; u <= LOWER.to + 4; u++) {
    const x = CASTLE.x + u, z = CASTLE.z;
    assert.ok(pathDist(x, z) > 6 && forestAt(x, z) < 0.05 && !allowed('srnka', x, z), `u = ${u}`);
  }
  assert.ok(lowerDist(50, 0) < 0 && lowerDist(50, 20) > 18);
});
