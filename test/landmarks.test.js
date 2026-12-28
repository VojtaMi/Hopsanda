import test from 'node:test';
import assert from 'node:assert/strict';
import { BufferGeometry, Scene } from 'three';
import { CASTLE, CASTLE_ROAD, TOWN, heightAt, pathPoints } from '../src/terrain.js';
import { gatehouse, square, townHall } from '../src/landmarks.js';
import { addSolid } from '../src/solids.js';
import { Player } from '../src/player.js';

// Pro kolize stačí builder, který nic nekreslí.
const b = { at() { return b; }, add(g) { assert.ok(g instanceof BufferGeometry); return b; }, box() { return b; } };
townHall(b, b); square(b, b); gatehouse(b, b);
const y = heightAt(CASTLE.x, CASTLE.z);
addSolid({ x: CASTLE.x + 23, z: CASTLE.z, hw: 1, hd: 23, top: y + 7 }); // východní hradba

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
    const road = pathPoints[CASTLE_ROAD].slice(-16), at = (x, z) => ({ x: CASTLE.x + x, z: CASTLE.z + z });
    const player = ride(id, [...road, at(12, 18.5), at(20.7, 18.5), at(20.7, -7), at(23, -7), at(23, 8)]);
    assert.ok(player.pos.y > y + 6.8);
  });
  test(`Hlavní cesta i zelená vedou přes náměstí volně (${id})`, () => {
    ride(id, pathPoints[0].slice(-14)); ride(id, pathPoints[CASTLE_ROAD].slice(0, 14)); ride(id, pathPoints[5].slice(-14));
    ride(id, [{ x: TOWN.x, z: TOWN.z }, { x: TOWN.x + 6, z: TOWN.z + 6 }]);
  });
}
