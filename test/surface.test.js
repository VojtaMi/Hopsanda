import test from 'node:test';
import assert from 'node:assert/strict';
import { Scene } from 'three';
import { Player } from '../src/player.js';

test('Kobylka zpomaluje na krajnici a v trávě, dlažba zachová tempo cesty', () => {
  const player = new Player(new Scene(), {});
  function speed(x, z, sprint) {
    player.respawn(x, z);
    player.update({ x: 1, z: 0, sprint, jump: false }, 0.01);
    return player.speed;
  }
  for (const sprint of [false, true]) {
    const road = speed(-120, 60, sprint);
    const edge = speed(-120, 63, sprint);
    const grass = speed(-120, 70, sprint);
    assert.ok(road > edge && edge > grass);
    assert.ok(Math.abs(grass / road - 0.88) < 1e-6);
    assert.equal(speed(-170, 70, sprint), road);
  }
});
