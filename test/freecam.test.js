import test from 'node:test';
import assert from 'node:assert/strict';
import { PerspectiveCamera } from 'three';
import { CEILING, FreeCam, formatView, heading, parseView, viewOf } from '../src/freecam.js';
import { HALF, heightAt } from '../src/terrain.js';

const near = (a, b, e = 0.01) => assert.ok(Math.abs(a - b) < e, `${a} ≠ ${b}`);
const fly = (free, input, time = 2) => { for (let t = 0; t < time; t += 1 / 60) free.update(1 / 60, input); };
const at = (x, z, up, yaw = 0, pitch = 0) => { const free = new FreeCam(); free.start({ x, y: heightAt(x, z) + up, z, yaw, pitch }); return free; };

test('Odkaz vrátí stejný pohled', () => {
  for (const yaw of [-3, -1.2, 0, 0.7, 2.9]) for (const pitch of [-1.2, 0, 0.8]) {
    const v = parseView(formatView({ x: 12.34, y: 56.78, z: -210.5, yaw, pitch }));
    near(v.x, 12.34); near(v.y, 56.78); near(v.z, -210.5); near(v.pitch, pitch); near(heading(v.yaw), heading(yaw), 0.1);
  }
});
test('Špatný odkaz se ignoruje', () => {
  for (const text of [null, '', '1,2,3', '1,2,3,4,x', '1,,3,4,5', '1,2,3,4,5,6', '1,2,Infinity,4,5']) assert.equal(parseView(text), null);
});
test('Směr a sklon odpovídají kameře Three.js', () => {
  const camera = new PerspectiveCamera(); camera.position.set(3, 4, 5);
  camera.lookAt(3 + Math.sin(0.7) * Math.cos(0.4), 4 - Math.sin(0.4), 5 + Math.cos(0.7) * Math.cos(0.4)); camera.updateMatrixWorld();
  const v = viewOf(camera); near(v.yaw, 0.7); near(v.pitch, 0.4); near(v.x, 3);
});
test('Letí, kam se kouká, a drží výšku i při pohledu dolů', () => {
  for (const pitch of [-0.3, 0, 1.5]) {
    const free = at(0, 0, 30, Math.PI / 2, pitch), { x, y, z } = free.pos;
    fly(free, { forward: 1 }, 1);
    assert.ok(free.pos.x > x + 9); near(free.pos.y, y); near(free.pos.z, z);
  }
});
test('Drží se v mapě, nad zemí a pod stropem', () => {
  const free = at(0, 0, 10); free.pace = 80;
  fly(free, { up: 1 }); near(free.pos.y, heightAt(0, 0) + CEILING);
  fly(free, { up: -1 }); near(free.pos.y, heightAt(0, 0) + 0.15);
  fly(free, { right: -1, sprint: true }, 10); near(free.pos.x, HALF);
});
test('Pod terén jen po povolení nebo z odkazu', () => {
  const free = at(0, 0, 5); free.dive(); free.pace = 40;
  fly(free, { up: -1 }); assert.ok(free.pos.y < heightAt(0, 0) - 10);
  free.dive(); assert.ok(free.pos.y > heightAt(0, 0));
  assert.ok(at(0, 0, -5).under);
});
test('Při pohledu dolů jsou tráva a stíny pod kamerou', () => {
  const free = at(0, 0, 10, 0, 1.55); near(free.focus(28).z, 0, 0.5);
  free.pitch = 0; near(free.focus(28).z, 28);
});
