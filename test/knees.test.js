import test from 'node:test';
import assert from 'node:assert/strict';
import { createCharacter } from '../src/characters.js';

for (const speed of [0, 12, 25]) test(`Včela při výskoku natáhne nohy a na vrcholu skrčí kolena (${speed} m/s)`, () => {
  const bee = createCharacter('vcela'), hips = bee.root.children[0].children[0], dt = 1 / 60;
  const step = (grounded, vy) => { bee.update({ speed, grounded, charge: 0, vy, turn: 0, impact: 0, time: 0 }, dt); return hips.position.y; };
  let ride; for (let i = 0; i < 120; i++) ride = step(true, 0);
  const ys = []; for (let vy = 8.5; vy > -8.5; vy -= 23 * dt) ys.push(step(false, vy));
  const apex = Math.min(...ys), at = ys.indexOf(apex);
  assert.ok(Math.max(...ys.slice(0, at)) > ride + 0.03, 'odraz do natažení');
  assert.ok(apex < ride - 0.08, 'skrčení na vrcholu');
  assert.ok(ys.at(-1) > apex + 0.1, 'natažení před dopadem');
  assert.ok(ys.every((y, i) => !i || Math.abs(y - ys[i - 1]) < 0.04), 'pohyb neposkočí');
});
