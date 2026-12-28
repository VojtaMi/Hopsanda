import test from 'node:test';
import assert from 'node:assert/strict';
import { createCharacter } from '../src/characters.js';

for (const [name, force, fps] of [['běžný přeskok', 8.5, 60], ['tvrdý dopad', 24, 60], ['tvrdý dopad při 20 FPS', 24, 20]]) {
  test(`Odpružení jednokolky: ${name}`, () => {
    const bee = createCharacter('vcela'), frame = bee.root.getObjectByName('ram'), dt = 1 / fps, rest = frame.position.y;
    const run = (time, grounded, impact = 0) => {
      const ys = [];
      for (let t = 0; t < time; t += dt) { bee.update({ speed: 10, grounded, charge: 0, vy: grounded ? 0 : -5, turn: 0, impact: Math.max(0, impact - t * 4), time: t }, dt); ys.push(frame.position.y); }
      return ys;
    };
    assert.ok(run(1, true).every((y) => y === rest), 'při jízdě po zemi se rám nechvěje');
    run(0.6, false);
    const ys = run(1.6, true, force / 24), low = Math.min(...ys);
    assert.ok(rest - low > 0.035, `zhoupnutí ${rest - low}`);
    assert.ok(low >= 0, 'kryt nesmí zajet do pneumatiky');
    assert.ok(Math.max(...ys.slice(1)) - rest < 0.035, 'odraz zpět je mírný');
    assert.ok(Math.abs(ys.at(-1) - rest) < 0.001, 'rám se ustálí');
  });
}
