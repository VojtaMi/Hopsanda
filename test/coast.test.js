import test from 'node:test';
import assert from 'node:assert/strict';
import { Scene } from 'three';
import { Player } from '../src/player.js';

function ride(z, inputX = 0, dt = 0.01) {
  const player = new Player(new Scene(), { land() {} });
  player.setCharacter('vcela');
  player.respawn(-145, z);
  player.vel.x = 16;
  const input = { x: inputX, z: 0, jump: false };
  for (let i = 0; i < 10 / dt && player.vel.x > 0; i++) player.update(input, dt);
  return { distance: player.pos.x + 145, speed: player.speed };
}

test('Jednokolka na rovině dojede bez plynu a zastaví bez couvnutí', () => {
  const road = ride(60);
  assert.equal(road.speed, 0);
  assert.ok(road.distance > 40 && road.distance < 42);
  assert.ok(Math.abs(ride(60, 0, 0.005).distance - road.distance) < 0.1);
  assert.ok(ride(85).distance < road.distance);
});

test('Opačný směr zabrzdí jednokolku rychleji než volný dojezd', () => {
  assert.ok(ride(60, -1).distance < 4);
});
