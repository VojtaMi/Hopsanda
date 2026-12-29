// Kamera se v těsnu sama otáčí: jízda na zříceninu, po hradbách a ulicí, ovládaná klávesami podle kamery nebo myší.
import test from 'node:test';
import assert from 'node:assert/strict';
import { BufferGeometry, Scene, Vector3 } from 'three';
import { CASTLE } from '../src/terrain.js';
import { WALK, gatehouse, ramparts, square, townHall } from '../src/landmarks.js';
import { palace } from '../src/castle.js';
import { CLIMB, createRuin } from '../src/ruin.js';
import { addSolid, clearance } from '../src/solids.js';
import { Player } from '../src/player.js';
import { Boom } from '../src/boom.js';
import { angleDiff, clamp } from '../src/utils.js';

const b = { at() { return b; }, add(g) { assert.ok(g instanceof BufferGeometry); return b; }, box() { return b; } };
townHall(b, b); square(b, b); gatehouse(b, b); ramparts(b, b); palace(b, b); createRuin(new Scene());

const at = (x, z) => ({ x: CASTLE.x + x, z: CASTLE.z + z }), { x: X, z: Z } = WALK;
const walls = [at(12, 16.5), at(16, 18), at(19.3, 18), at(19.3, 14), at(19.3, -7.5), at(X, -7.5), at(X, -16), at(X, -Z), at(16, -Z), at(-16, -Z), at(-X, -Z), at(-X, -16), at(-X, 16), at(-X, Z), at(-16, Z), at(-10.5, Z), at(-9.5, 20.2), at(11.5, 20.2), at(12.5, Z), at(17, Z), at(X, Z), at(X, 16), at(X, -7.5)];
const down = [...CLIMB].reverse();

/** Původní dotáčení: pomalu za záda a zdi nevnímá. */
const plain = (boom, { yaw, heading, speed, idle }, dt) => { const d = angleDiff(yaw, heading); return idle > 1.4 && speed > 3 && Math.abs(d) < 2.4 ? d * (1 - Math.exp(-1.5 * dt)) : 0; };
const smart = (boom, s, dt) => boom.follow(s, dt);

function ride(pts, { id = 'vcela', mouse = false, follow = smart, sprint = false, wobble = 0, grip = 0.5, hand = 5, pitch = 0.14 } = {}) {
  const player = new Player(new Scene(), { jump() {}, land() {}, step() {} }), boom = new Boom(), dt = 1 / 60;
  player.setCharacter(id); player.respawn(pts[0].x, pts[0].z); player.animate = () => {};
  const aim = () => Math.atan2(pts[i].x - player.pos.x, pts[i].z - player.pos.z), head = new Vector3(), look = new Vector3(), soon = new Vector3(), want = new Vector3();
  let i = 1, yaw = aim() + wobble, key = 0, t = 0, sum = 0, short = 0, n = 0, hidden = 0, armMax = 0, spinMax = 0, flips = 0, gone = 0, last = 0, arm = null;
  for (; i < pts.length && t < 90; t += dt) {
    if (Math.hypot(pts[i].x - player.pos.x, pts[i].z - player.pos.z) < (mouse ? 2 : 1.3)) { i++; continue; }
    const go = angleDiff(yaw, aim());
    if (mouse) yaw += clamp(go * 8, -hand, hand) * dt; // hráč zatáčí myší a drží W
    else if (Math.abs(angleDiff(key, go)) > grip) key = Math.round(go / (Math.PI / 4)) * (Math.PI / 4); // drží klávesu, dokud směr zhruba sedí
    const dir = yaw + (mouse ? 0 : key);
    player.update({ x: Math.sin(dir), z: Math.cos(dir), sprint }, dt);
    head.copy(player.pos); head.y += 1.65;
    const dist = 4.35 + player.speed * 0.07;
    const turn = follow(boom, { head, yaw, heading: player.yaw, pitch, dist, speed: player.speed, idle: mouse ? 0 : 9 }, dt);
    yaw += turn;
    const view = yaw + (follow === smart && boom.swing ? boom.swing({ head, soon: soon.copy(head).addScaledVector(player.vel, 0.25), yaw, pitch, dist }, dt) : 0), cp = Math.cos(pitch), sx = -Math.cos(view), sz = Math.sin(view);
    const aside = boom.shoulder(head, sx, sz, 0.95 - clamp(player.speed / 18) * 0.65, dt, follow === smart ? pitch : 0, follow === smart ? dist : 0);
    look.set(head.x + sx * aside, head.y, head.z + sz * aside);
    want.set(look.x - Math.sin(view) * cp * dist, look.y + Math.sin(pitch) * dist, look.z - Math.cos(view) * cp * dist);
    const r = boom.reach(look, want, dt);
    if (arm != null) armMax = Math.max(armMax, Math.abs(r - arm) / dt);
    arm = r; n++; sum += r; short += r < 2.5;
    const rate = turn / dt; spinMax = Math.max(spinMax, Math.abs(rate));
    if (Math.abs(rate) > 0.25) { if (last && Math.sign(rate) !== last) flips++; last = Math.sign(rate); }
    want.lerpVectors(look, want, r / look.distanceTo(want)); gone += head.distanceTo(want) < 0.95; hidden += clearance(head, want, 0) < 1;
  }
  const f = (v) => +v.toFixed(2);
  return { done: i === pts.length, time: f(t), avg: f(sum / n), short: f(short / n), hidden: f(hidden / 60), armMax: f(armMax), spinMax: f(spinMax), flips, gone: f(gone / 60) };
}

const avg = (list, k) => list.reduce((s, r) => s + r[k], 0) / list.length;
for (const id of ['vcela', 'kobylka']) test(`Na věži zříceniny má kamera víc místa, protože se dotáčí (${id})`, (t) => {
  for (const pts of [CLIMB, down]) {
    const go = (follow) => [0.45, 0.55, 0.7].map((grip) => ride(pts, { id, grip, follow })), old = go(plain), now = go(smart);
    t.diagnostic(`v těsnu ${avg(old, 'short').toFixed(2)} → ${avg(now, 'short').toFixed(2)}, odstup ${avg(old, 'avg').toFixed(1)} → ${avg(now, 'avg').toFixed(1)}`);
    assert.ok(now.every((r) => r.done));
    assert.ok(avg(now, 'short') < avg(old, 'short') * 0.75 && avg(now, 'avg') > avg(old, 'avg') + 0.3);
    assert.ok(now.every((r) => r.spinMax < 3.3));
    assert.ok(now.slice(0, 2).every((r) => r.flips < 4), 'kamera kmitá'); // třetí jízda drží klávesy nepřesně a sama kličkuje
  }
});
for (const id of ['vcela', 'kobylka']) test(`Hradby se s dotáčením objedou klávesami i myší (${id})`, (t) => {
  const keys = ride(walls, { id }), mouse = ride(walls, { id, mouse: true });
  t.diagnostic(JSON.stringify({ keys, mouse }));
  assert.ok(keys.done && keys.avg > 4.1 && keys.short < 0.1 && keys.hidden < 1);
  assert.ok(mouse.done && mouse.spinMax === 0, 'myši se kamera nesmí přetahovat');
});
for (const id of ['vcela', 'kobylka']) test(`Cestou z věže dolů kamera nezůstane nalepená na zdi (${id})`, (t) => {
  const keys = [0.14, 0.35, 0.6].map((pitch) => ride(down, { id, pitch, grip: 0.55 })), mouse = [1.6, 3].map((hand) => ride(down, { id, mouse: true, hand, pitch: 0.35 }));
  for (const [k, l] of Object.entries({ keys, mouse })) t.diagnostic(`${k}: odstup ${avg(l, 'avg').toFixed(1)} m, v těsnu ${avg(l, 'short').toFixed(2)}, postava zmizí na ${avg(l, 'gone').toFixed(2)} s`);
  assert.ok([...keys, ...mouse].every((r) => r.done && r.gone < 0.75));
  assert.ok(avg(keys, 'avg') > 3.6 && avg(keys, 'short') < 0.25 && avg(keys, 'gone') < 0.35);
  assert.ok(avg(mouse, 'avg') > 4.1 && avg(mouse, 'gone') < 0.05);
});
test('Kamera uhne od zdi jen kousek, na louce se nehne a při pohybu myší se sama neotáčí', () => {
  addSolid({ x: 900, z: -3, hw: 1.2, hd: 0.5, top: 200 });
  const sway = (x) => { const boom = new Boom(), head = new Vector3(x, 100, 0); for (let i = 0; i < 180; i++) boom.swing({ head, soon: head, yaw: 0.15, pitch: 0.14, dist: 4.5 }, 1 / 60); return Math.abs(boom.sway.v); };
  assert.ok(sway(900) > 0.1 && sway(900) < 0.65, `${sway(900)}`);
  assert.equal(sway(960), 0);
  const boom = new Boom();
  assert.equal(boom.follow({ head: new Vector3(900, 100, 0), yaw: 0, heading: 1, pitch: 0.14, dist: 4.5, speed: 6, idle: 0 }, 1 / 60), 0);
});
