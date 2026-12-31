import test from 'node:test';
import assert from 'node:assert/strict';
import { Scene } from 'three';
import { VIADUCT as V, heightAt } from '../src/terrain.js';
import { collide, groundAt } from '../src/solids.js';
import { createViaduct } from '../src/viaduct.js';

const { group } = createViaduct(new Scene());

test('Po viaduktu jde přejít od kraje ke kraji', () => {
  for (let z = V.z0 + 1; z < V.z1; z++) {
    assert.equal(groundAt(V.x, z, V.y), V.y);
    assert.equal(collide({ x: V.x, y: V.y, z }, 0.4), null, `překážka na ${z}`);
  }
});

test('Pod každým obloukem jde projít', () => {
  let open = 0;
  for (let z = V.z0 + 8; z < V.z1; z += 16) {
    if (V.y - 3 - heightAt(V.x, z) < 3) continue;
    open++;
    for (let x = V.x - 6; x <= V.x + 6; x += 0.5) for (const s of [-5, 0, 5]) assert.equal(collide({ x, y: heightAt(x, z + s), z: z + s }, 0.4), null, `překážka na ${x}, ${z + s}`);
  }
  assert.ok(open > 10);
});

test('Zdivo zůstává lehké a rozdělené na dílce', () => {
  assert.ok(group.children.length >= 6);
  assert.ok(group.children.reduce((n, m) => n + m.geometry.attributes.position.count / 3, 0) < 14000);
});
