import test from 'node:test';
import assert from 'node:assert/strict';
import { Box3, Vector3 } from 'three';
import { createCharacter } from '../src/characters.js';

const state = { speed: 0, grounded: true, bouncing: false, charge: 0, vy: 0, gliding: false, diving: false, turn: 0, impact: 0, time: 0 };

test('Kobylka drží pohromadě i po záporném kroku prvního snímku', () => {
  const model = createCharacter('kobylka');
  model.update(state, -4);
  for (let i = 0; i < 3; i++) model.update(state, 1 / 60);
  const size = new Box3().setFromObject(model.root).getSize(new Vector3());
  assert.ok(size.length() < 5, `rozměr modelu ${size.length().toFixed(1)} m`);
});

test('Pružina boty zůstává při stlačení i běhu spojená s kopýtkem', () => {
  const model = createCharacter('kobylka');
  const bows = [], hoofs = [];
  model.root.traverse((o) => { if (o.name === 'pruzina') bows.push(o); if (o.name === 'kopytko') hoofs.push(o); });
  assert.equal(bows.length, 2);
  let shortest = 1;
  for (let i = 0; i < 240; i++) {
    model.update({ ...state, speed: i < 120 ? 0 : 12, charge: i < 120 ? 1 : 0, time: i / 60 }, 1 / 60);
    model.root.updateMatrixWorld(true);
    bows.forEach((bow, k) => {
      const end = bow.localToWorld(new Vector3(0, -bow.userData.length, 0)), joint = hoofs[k].localToWorld(new Vector3(0, 0.055, -0.03));
      assert.ok(end.distanceTo(joint) < 1e-6);
      shortest = Math.min(shortest, bow.scale.y);
    });
  }
  assert.ok(shortest < 0.85, 'pružina se při nabití viditelně stlačí');
});
