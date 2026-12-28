import test from 'node:test';
import assert from 'node:assert/strict';
import { Scene } from 'three';
import { CASTLE, RUIN, TOWN, forestAt, heightAt } from '../src/terrain.js';
import { CLIMB, DECK, createRuin } from '../src/ruin.js';
import { Player } from '../src/player.js';

createRuin(new Scene());

for (const id of ['kobylka', 'vcela']) for (const sprint of [false, true]) test(`Po rampě vyjede ${id}${sprint ? ' sprintem' : ''} až na plošinu`, () => {
  const player = new Player(new Scene(), { jump() {}, land() {}, step() {} });
  player.setCharacter(id); player.respawn(CLIMB[0].x, CLIMB[0].z);
  let i = 1, t = 0;
  for (; i < CLIMB.length && t < 60; t += 0.01) {
    const dx = CLIMB[i].x - player.pos.x, dz = CLIMB[i].z - player.pos.z, d = Math.hypot(dx, dz);
    if (d < 1) { i++; continue; }
    player.update({ x: dx / d, z: dz / d, sprint }, 0.01);
  }
  assert.equal(i, CLIMB.length, `uvázl u bodu ${i}, výška ${(player.pos.y - RUIN.y).toFixed(1)}`);
  assert.ok(player.pos.y > RUIN.y + DECK - 0.3);
});

test('Z plošiny není město ani hrad za kopcem nebo lesem', () => {
  const eye = RUIN.y + DECK + 1.6;
  for (const [goal, up] of [[TOWN, 20], [CASTLE, 20]]) {
    const l = Math.hypot(goal.x - RUIN.x, goal.z - RUIN.z), end = heightAt(goal.x, goal.z) + up;
    for (let d = 12; d < l - 60; d += 4) {
      const x = RUIN.x + ((goal.x - RUIN.x) * d) / l, z = RUIN.z + ((goal.z - RUIN.z) * d) / l, ray = eye + ((end - eye) * d) / l;
      const cover = heightAt(x, z) + (forestAt(x, z) > 0.2 ? 11 : 0);
      assert.ok(ray > cover, `${d} m od věže chybí ${(cover - ray).toFixed(1)} m`);
    }
  }
});
