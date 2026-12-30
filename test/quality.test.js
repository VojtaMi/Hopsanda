import test from 'node:test';
import assert from 'node:assert/strict';
import { Matrix4, MeshBasicMaterial, BoxGeometry, Scene } from 'three';
import { MIN_SCALE, Quality, SAVER_SCALE, TOUCH_SCALE } from '../src/quality.js';
import { createLod } from '../src/lod.js';
import { leafy } from '../src/vegetation.js';
import { coarseIndex } from '../src/terrain.js';

/** Pustí hru na daný počet sekund a vrátí, co automatika udělala. */
function run(fps, seconds, state) {
  const q = new Quality(), acts = [];
  for (let t = 0; t < seconds; t += 1 / fps) {
    const act = q.next(1 / fps, state);
    if (act) acts.push(act);
    if (act === 'lower') state.scale = Math.max(MIN_SCALE, state.scale - 0.12);
    if (act === 'saver') { state.saver = true; state.scale = state.max = SAVER_SCALE; }
  }
  return acts;
}

test('Pomalý počítač přejde do úsporného režimu, až když nestačí rozlišení', () => {
  const state = { scale: 0.8, max: 1, saver: false, manual: false, grass: true }, acts = run(18, 8, state);
  assert.deepEqual(acts.slice(0, 3), ['lower', 'lower', 'saver']);
  assert.ok(state.saver);
  assert.deepEqual(run(12, 20, state), [], 'v úsporném režimu se rozlišení dál nesnižuje');
});

test('Kolísavé snímky přepnutí nezdrží', () => {
  const q = new Quality(), state = { scale: MIN_SCALE, max: 1, saver: false, manual: false, grass: true }, frames = [1 / 60, 1 / 30, 1 / 30, 0.1, 0.067];
  let time = 0, act = null;
  for (let i = 0; act !== 'saver' && time < 10; i++) { const dt = frames[i % frames.length]; time += dt; act = q.next(dt, state); }
  assert.ok(time < 5, `přepnutí po ${time.toFixed(1)} s`);
});

test('Ruční volbu grafiky automatika nepřepne', () => {
  assert.ok(!run(18, 30, { scale: 0.8, max: 1, saver: false, manual: true, grass: true }).includes('saver'));
});

test('Hratelná rychlost ani krátký zásek úsporný režim nezapnou', () => {
  assert.ok(!run(36, 30, { scale: MIN_SCALE, max: 1, saver: false, manual: false, grass: true }).includes('saver'));
  const q = new Quality(), state = { scale: MIN_SCALE, max: 1, saver: false, manual: false, grass: true };
  for (let i = 0; i < 600; i++) assert.notEqual(q.next(i % 60 ? 1 / 60 : 0.1, state), 'saver');
});

test('Každý strom se kreslí právě jednou, blízko podrobně a daleko zjednodušeně', () => {
  const places = [0, 30, 100, 200].map((x) => new Matrix4().makeTranslation(x, 0, 0));
  const lod = createLod(new Scene(), new BoxGeometry(), new BoxGeometry(), new MeshBasicMaterial(), places, 70);
  for (const [x, near] of [[0, 2], [100, 1], [900, 0], [0, 2]]) {
    lod.update({ position: { x, z: 0 } });
    assert.equal(lod.near.count, near); assert.equal(lod.near.count + lod.far.count, 4);
  }
});

test('Hrubý dílec terénu pokryje stejnou plochu a navazuje na jemný okraj', () => {
  const size = 50, stride = size + 1, idx = coarseIndex(0, 0, size, stride), edges = new Map();
  let area = 0;
  const at = (k) => [k % stride, Math.floor(k / stride)];
  for (let i = 0; i < idx.length; i += 3) {
    const t = [idx[i], idx[i + 1], idx[i + 2]], [[ax, az], [bx, bz], [cx, cz]] = t.map(at);
    const s = (bz - az) * (cx - ax) - (bx - ax) * (cz - az);
    assert.ok(s > 0, 'trojúhelník míří nahoru'); area += s / 2;
    for (let j = 0; j < 3; j++) { const k = [t[j], t[(j + 1) % 3]].sort((a, b) => a - b).join(); edges.set(k, (edges.get(k) ?? 0) + 1); }
  }
  assert.equal(area, size * size);
  assert.ok(idx.length / 3 < size * size * 2 * 0.4);
  // Hrana jen s jedním trojúhelníkem smí být pouze na obvodu a dlouhá jeden dílek, jinak by vznikla škvíra.
  const open = [...edges].filter(([, n]) => n === 1).map(([k]) => k.split(',').map((v) => at(+v)));
  assert.equal(open.length, size * 4);
  for (const [[ax, az], [bx, bz]] of open) assert.ok(Math.abs(ax - bx) + Math.abs(az - bz) === 1 && (ax === bx ? ax % size === 0 : az % size === 0));
});

test('Střední tvar listnáče drží obrys podrobného a je výrazně lehčí', () => {
  const [full, simple] = [leafy(), leafy(true)], count = (g) => g.attributes.position.count / 3;
  assert.ok(count(simple) < count(full) * 0.3, `${count(simple)} z ${count(full)}`);
  full.computeBoundingBox(); simple.computeBoundingBox();
  for (const side of ['min', 'max']) for (const axis of ['x', 'y', 'z']) assert.ok(Math.abs(full.boundingBox[side][axis] - simple.boundingBox[side][axis]) < 0.45, side + axis);
});

test('Na telefonu rozlišení neklesne pod vlastní mez a grafiku hra nepřepne', () => {
  const q = new Quality(), state = { scale: 1.5, max: 1.5, saver: false, manual: true, grass: false, floor: TOUCH_SCALE };
  for (let t = 0; t < 30; t += 1 / 18) {
    const act = q.next(1 / 18, state);
    assert.ok(act === null || act === 'lower', act);
    if (act) state.scale = Math.max(TOUCH_SCALE, state.scale - 0.12);
  }
  assert.equal(state.scale, TOUCH_SCALE);
});
