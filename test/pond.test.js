import test from 'node:test';
import assert from 'node:assert/strict';
import { Scene } from 'three';
import { POND, heightAt, pathPoints, shore, waterDepth } from '../src/terrain.js';
import { Player } from '../src/player.js';
import { createPond, reeds } from '../src/pond.js';

test('Hráz je všude nad hladinou a cesty vedou suchem', () => {
  for (let a = 0; a < 6.28; a += 0.05) {
    let top = 0;
    for (let r = 0.7; r < 1.6; r += 0.03) top = Math.max(top, heightAt(POND.x + Math.cos(a) * POND.rx * r, POND.z + Math.sin(a) * POND.rz * r));
    assert.ok(top > POND.level + 0.3, `hráz ve směru ${a.toFixed(2)} má jen ${top.toFixed(2)}`);
  }
  for (const p of pathPoints.flat()) assert.equal(waterDepth(p.x, p.z), 0);
  const depth = waterDepth(POND.x, POND.z);
  assert.ok(depth > 0.9 && depth < 1.2, `hloubka ${depth}`);
});

test('Rákosí roste jen v mělčině', () => {
  const list = reeds();
  assert.ok(list.length > 200);
  for (const { x, z } of list) assert.ok(shore(x, z) < 1.03 && waterDepth(x, z) < 1);
});

for (const id of ['kobylka', 'vcela']) test(`${id} rybník přebrodí a nic ji nevrátí`, () => {
  const player = new Player(new Scene(), { jump() {}, land() {}, step() {}, splash() {} });
  player.setCharacter(id); player.respawn(POND.x, POND.z - 47);
  let deepest = 0, t = 0;
  for (; t < 60 && player.pos.z < POND.z + 40; t += 0.01) {
    const { z } = player.pos;
    player.update({ x: 0, z: 1 }, 0.01);
    assert.ok(player.pos.z > z - 0.5, 'postavu to vrátilo zpátky');
    deepest = Math.max(deepest, player.wading);
  }
  assert.ok(player.pos.z >= POND.z + 40 && deepest > 0.9, `z ${player.pos.z.toFixed(1)}, hloubka ${deepest.toFixed(2)}`);
});

test('Po molu se projde suchou nohou', () => {
  createPond(new Scene(), { value: 0 });
  const events = [], player = new Player(new Scene(), { jump() {}, land() {}, step() {}, splash: (deep) => events.push(deep) });
  player.respawn(-206, 317);
  for (let t = 0; t < 20 && player.pos.z > 302; t += 0.01) player.update({ x: 0, z: -0.4 }, 0.01);
  assert.ok(player.pos.z <= 302 && !events.length, `z ${player.pos.z.toFixed(1)}, události ${events}`);
});

for (const id of ['kobylka', 'vcela']) test(`${id}: síla šplouchnutí odpovídá rychlosti pádu`, () => {
  const fall = (height) => {
    const events = [], player = new Player(new Scene(), { jump() {}, land() {}, step() {}, splash: (force) => events.push(force) });
    player.setCharacter(id); player.respawn(POND.x, POND.z);
    player.pos.y = POND.level + height; player.grounded = false; player.wet = false;
    for (let t = 0; t < 3 && !events.length; t += 0.01) player.update({ x: 0, z: 0 }, 0.01);
    return events[0];
  };
  const low = fall(0.5), high = fall(8);
  assert.ok(low > 0 && high > low * 2, `z malé výšky ${low}, z velké ${high}`);
});

for (const id of ['kobylka', 'vcela']) test(`${id}: zabublá při skoku do vody, ne při vstupu po břehu`, () => {
  const events = [], player = new Player(new Scene(), { jump() {}, land() {}, step() {}, splash: (force) => events.push(force) });
  const run = (seconds, z) => { for (let t = 0; t < seconds; t += 0.01) player.update({ x: 0, z }, 0.01); };
  player.setCharacter(id); player.respawn(POND.x, POND.z - 47);
  for (let t = 0; t < 20 && !events.length; t += 0.01) player.update({ x: 0, z: 1 }, 0.01);
  assert.deepEqual(events, [0], 'vstup po břehu má být potichu');
  player.respawn(POND.x, POND.z); run(1, 0); events.length = 0;
  player.setJump(true); run(0.4, 0); player.setJump(false); run(3, 0);
  assert.ok(events.length === 1 && events[0] > 0, `skok ve vodě: ${events}`);
});
