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
  assert.ok(waterDepth(POND.x, POND.z) > 1.4);
});

test('Rákosí roste jen v mělčině', () => {
  const list = reeds();
  assert.ok(list.length > 200);
  for (const { x, z } of list) assert.ok(shore(x, z) < 1.03 && waterDepth(x, z) < 1);
});

for (const id of ['kobylka', 'vcela']) test(`Z hluboké vody se ${id} vrátí na břeh`, () => {
  const events = [], player = new Player(new Scene(), { jump() {}, land() {}, step() {}, splash: (deep) => events.push(deep) });
  player.setCharacter(id); player.respawn(POND.x, POND.z - 47);
  let back = false;
  for (let t = 0; t < 30 && !back; t += 0.01) { player.update({ x: 0, z: 1 }, 0.01); back = events.includes(true); }
  assert.ok(back && events[0] === false, `události ${events}`);
  assert.ok(waterDepth(player.pos.x, player.pos.z) === 0 && player.pos.y > POND.level);
});

test('Po molu se projde suchou nohou', () => {
  createPond(new Scene(), { value: 0 });
  const events = [], player = new Player(new Scene(), { jump() {}, land() {}, step() {}, splash: (deep) => events.push(deep) });
  player.respawn(-206, 317);
  for (let t = 0; t < 20 && player.pos.z > 302; t += 0.01) player.update({ x: 0, z: -0.4 }, 0.01);
  assert.ok(player.pos.z <= 302 && !events.length, `z ${player.pos.z.toFixed(1)}, události ${events}`);
});
