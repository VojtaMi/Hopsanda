import test from 'node:test';
import assert from 'node:assert/strict';
import { PerspectiveCamera, Scene } from 'three';
import { createTerrain } from '../src/terrain.js';
import { createVegetation } from '../src/vegetation.js';

const scene = new Scene(), { dataTex } = createTerrain(scene), veg = createVegetation(scene, dataTex, { value: 0 });
/** Kolik listnáčů se z místa x kreslí v jednotlivých tvarech: [trojúhelníků na strom, počet]. */
function drawn(x) {
  const camera = new PerspectiveCamera(120, 2, 0.1, 5000);
  camera.position.set(x, 900, 0); camera.lookAt(0, 0, 0); camera.updateProjectionMatrix(); camera.updateMatrixWorld();
  veg.update(camera, 0, 0);
  return scene.children.filter((m) => m.isInstancedMesh && m.instanceMatrix.count === veg.leafy.length).map((m) => [m.geometry.attributes.position.count / 3, m.visible ? m.count : 0]);
}

test('Listnáče mají čtyři tvary a s dálkou jsou čím dál jednodušší', () => {
  const sizes = drawn(0).map(([size]) => size);
  assert.equal(sizes.length, 4);
  for (let i = 1; i < 4; i++) assert.ok(sizes[i] < sizes[i - 1] * 0.6, sizes.join());
});

test('Každý strom se kreslí právě jednou, hodně daleko jen jako obrys', () => {
  for (const x of [0, 300]) assert.equal(drawn(x).reduce((sum, [, n]) => sum + n, 0), veg.leafy.length);
  assert.deepEqual(drawn(1100).map(([, n]) => n), [0, 0, 0, veg.leafy.length]);
});
