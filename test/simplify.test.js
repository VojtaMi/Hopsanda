import test from 'node:test';
import assert from 'node:assert/strict';
import { Box3, BoxGeometry, Group, Mesh, MeshBasicMaterial, SphereGeometry } from 'three';
import { distantTwins, simplify } from '../src/simplify.js';

test('Zjednodušený tvar je lehčí a drží rozměry', () => {
  const ball = new SphereGeometry(1, 64, 48), light = simplify(ball, 0.2), box = new Box3().setFromBufferAttribute(light.attributes.position);
  assert.ok(light.index.count < ball.index.count / 4);
  for (const side of [box.min, box.max]) for (const v of side.toArray()) assert.ok(Math.abs(Math.abs(v) - 1) < 0.1);
});

test('Kvádr větší než buňka zůstane celý', () => {
  assert.equal(simplify(new BoxGeometry(4, 3, 2), 0.5).index.count, 36);
});

test('Stavba se kreslí vždy právě jednou, zblízka podrobně', () => {
  const g = new SphereGeometry(5, 64, 48); g.deleteAttribute('uv');
  const world = new Group(), house = new Mesh(g, new MeshBasicMaterial()); world.add(house);
  const update = distantTwins(world, { min: 100 }), far = world.children[1];
  update({ position: house.position.clone().set(20, 0, 0) }); assert.deepEqual([house.visible, far.visible], [true, false]);
  update({ position: house.position.clone().set(400, 0, 0) }); assert.deepEqual([house.visible, far.visible], [false, true]);
});

test('Síť jen pro stín v dálce zmizí a hrubý tvar nedostane', () => {
  const g = new SphereGeometry(5, 64, 48); g.deleteAttribute('uv');
  const world = new Group(), shade = new Mesh(g, new MeshBasicMaterial({ colorWrite: false })); world.add(shade);
  const update = distantTwins(world, { min: 100 });
  assert.equal(world.children.length, 1);
  update({ position: shade.position.clone().set(20, 0, 0) }); assert.equal(shade.visible, true);
  update({ position: shade.position.clone().set(400, 0, 0) }); assert.equal(shade.visible, false);
});
