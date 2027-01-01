import test from 'node:test';
import assert from 'node:assert/strict';
import { Scene } from 'three';
import { Player } from '../src/player.js';
import { BANK, BUNKERS, DOOR, SIZE, bunkerDist, toLocal, toWorld } from '../src/bunkerplan.js';
import { createBunkers } from '../src/bunkers.js';
import { forestAt, grassAt, heightAt, pathDist } from '../src/terrain.js';
import { groundAt } from '../src/solids.js';

createBunkers(new Scene());
const make = (id, b, x, z) => { const at = toWorld(b, x, z), p = new Player(new Scene(), { jump() {}, land() {}, step() {} }); p.setCharacter(id); p.pos.set(at.x, groundAt(at.x, at.z, b.y + 0.8), at.z); return p; };
/** Dojde postupně na místa v osách řopíku. */
function walk(p, b, stops, each = () => {}) {
  for (const [x, z] of stops) {
    const to = toWorld(b, x, z);
    let t = 0;
    for (; t < 12; t += 0.01) {
      const dx = to.x - p.pos.x, dz = to.z - p.pos.z, d = Math.hypot(dx, dz);
      if (d < 0.4) break;
      p.update({ x: dx / d * 0.5, z: dz / d * 0.5 }, 0.01); each();
    }
    assert.ok(t < 12, `uvázl cestou na ${x}, ${z}: ${JSON.stringify(toLocal(b, p.pos.x, p.pos.z))}`);
  }
}
const door = (DOOR.x0 + DOOR.x1) / 2;

for (const b of BUNKERS) {
  test('Řopík stojí v lese stranou cest na srovnané zemi bez trávy', () => {
    assert.ok(pathDist(b.x, b.z) > 40 && forestAt(b.x, b.z) > 0.8);
    for (let x = -SIZE.ear; x <= SIZE.ear; x += 0.5) for (let z = SIZE.wall; z <= SIZE.back; z += 0.5) {
      const p = toWorld(b, x, z);
      assert.ok(Math.abs(heightAt(p.x, p.z) - b.y) < 0.08, `${x}, ${z}: ${heightAt(p.x, p.z) - b.y}`);
      assert.ok(grassAt(p.x, p.z) < 0.15);
    }
  });
  for (const id of ['kobylka', 'vcela']) {
    test(`${id} vejde dveřmi dovnitř a zase ven`, () => {
      const p = make(id, b, door, 6);
      walk(p, b, [[door, 2.6], [door, 0.4], [-1.5, 0.4]]);
      assert.ok(Math.abs(p.pos.y - b.y - SIZE.floor) < 0.05);
      walk(p, b, [[door, 0.4], [door, 5]]);
    });
    test(`${id} po zásypu vyběhne na střechu`, () => {
      const p = make(id, b, 0, SIZE.front - BANK.length - 2);
      walk(p, b, [[0, -1]]);
      assert.ok(Math.abs(p.pos.y - b.y - SIZE.roof) < 0.05, `${p.pos.y - b.y}`);
    });
  }
  test('Skok uvnitř zastaví strop a postavu nevystrčí ven', () => {
    const p = make('kobylka', b, 0, 0);
    for (let t = 0; t < 4; t += 0.01) {
      p.update({ x: 0, z: 0, jump: t % 1 < 0.7 }, 0.01);
      assert.ok(p.pos.y < b.y + SIZE.ceiling - 1.9 && bunkerDist(p.pos.x, p.pos.z) === 0 && Math.abs(toLocal(b, p.pos.x, p.pos.z).x) < 0.5);
    }
  });
}
