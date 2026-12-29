import test from 'node:test';
import assert from 'node:assert/strict';
import { BufferGeometry, Scene } from 'three';
import { CASTLE, CASTLE_ROAD, SHELTER, TOWN, heightAt, pathPoints } from '../src/terrain.js';
import { WALK, gatehouse, ramparts, shelter, square, townHall } from '../src/landmarks.js';
import { palace } from '../src/castle.js';
import { groundAt } from '../src/solids.js';
import { Player } from '../src/player.js';

// Pro kolize stačí builder, který nic nekreslí.
const b = { at() { return b; }, add(g) { assert.ok(g instanceof BufferGeometry); return b; }, box() { return b; } };
townHall(b, b); square(b, b); gatehouse(b, b); ramparts(b, b); palace(b, b); shelter(b);
const y = heightAt(CASTLE.x, CASTLE.z);
const at = (x, z) => ({ x: CASTLE.x + x, z: CASTLE.z + z });
/** Od brány po rampě na východní ochoz. */
const up = [at(12, 16.5), at(16, 18), at(19.3, 18), at(19.3, 14), at(19.3, -7.5), at(WALK.x, -7.5)];

function ride(id, pts, sprint = false) {
  const player = new Player(new Scene(), { jump() {}, land() {}, step() {} });
  player.setCharacter(id); player.respawn(pts[0].x, pts[0].z);
  let i = 1;
  for (let t = 0; i < pts.length && t < 90; t += 0.01) {
    const dx = pts[i].x - player.pos.x, dz = pts[i].z - player.pos.z, d = Math.hypot(dx, dz);
    if (d < 1.5) { i++; continue; }
    player.update({ x: dx / d, z: dz / d, sprint }, 0.01);
  }
  assert.equal(i, pts.length, `${id} uvázl u (${player.pos.x.toFixed(1)}, ${player.pos.z.toFixed(1)})`);
  return player;
}

for (const id of ['kobylka', 'vcela']) {
  test(`Bránou se projede na nádvoří a po rampě na hradbu (${id})`, () => {
    const road = pathPoints[CASTLE_ROAD].slice(-16);
    const player = ride(id, [...road, ...up, at(WALK.x, 8)]);
    assert.ok(player.pos.y > y + 6.8);
  });
  test(`Hlavní cesta i zelená vedou přes náměstí volně (${id})`, () => {
    ride(id, pathPoints[0].slice(-14)); ride(id, pathPoints[CASTLE_ROAD].slice(0, 14)); ride(id, pathPoints[5].slice(-14));
    ride(id, [{ x: TOWN.x, z: TOWN.z }, { x: TOWN.x + 6, z: TOWN.z + 6 }]);
  });
}

/** Celý okruh po hradbách: tam věžemi, jižní stranou po mostě za bránou. */
const { x: X, z: Z } = WALK, loop = [at(X, -16), at(X, -Z), at(16, -Z), at(-16, -Z), at(-X, -Z), at(-X, -16), at(-X, 16), at(-X, Z), at(-16, Z), at(-10.5, Z), at(-9.5, 20.2), at(11.5, 20.2), at(12.5, Z), at(17, Z), at(X, Z), at(X, 16), at(X, -7.5)];
for (const id of ['kobylka', 'vcela']) for (const way of [loop, [...loop].reverse()]) test(`Hradby se dají objet dokola (${id}, ${way === loop ? 'tam' : 'zpátky'})`, () => {
  assert.ok(ride(id, [...up, ...way]).pos.y > y + 6.9);
});

test('Z ochozu se nedá sjet, ani když kolo jede plnou rychlostí proti zídce', () => {
  let fell = 0;
  const player = new Player(new Scene(), { jump() {}, land() {}, step() {} });
  player.setCharacter('vcela'); player.animate = () => {};
  for (const [x, z] of [[X, 5], [X, -14], [-X, 0], [0, -Z], [-14, Z], [2, 20.2], [23, -24], [-23, 24], [-23, -24], [23, 24]]) for (let a = 0; a < 6.28; a += 0.39) {
    player.resetMotion(); player.energy = 100; player.pos.set(CASTLE.x + x, y + 7, CASTLE.z + z);
    for (let t = 0; t < 2.5; t += 0.0125) {
      const dx = player.pos.x - CASTLE.x, dz = player.pos.z - CASTLE.z;
      if (dx > 17 && dx < 21 && dz < -5 && dz > -10) break; // sjezd po rampě
      player.update({ x: Math.cos(a), z: Math.sin(a), sprint: true }, 0.0125);
      if (player.pos.y < y + 6.5) { fell++; console.log(`pád z (${x}, ${z}) směr ${a.toFixed(2)} v (${dx.toFixed(1)}, ${dz.toFixed(1)})`); break; }
    }
  }
  assert.equal(fell, 0);
});

test('Do altánku se vejde stůl i kolem něj člověk, na střeše se dá stát', () => {
  const g = heightAt(SHELTER.x, SHELTER.z);
  assert.ok(groundAt(SHELTER.x, SHELTER.z, g + 5) > g + 3.5);
  assert.ok(groundAt(SHELTER.x, SHELTER.z, g + 1) < g + 1);
});
