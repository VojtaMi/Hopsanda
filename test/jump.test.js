import test from 'node:test';
import assert from 'node:assert/strict';
import { Scene } from 'three';
import { Player } from '../src/player.js';

function setup(options) {
  const player = new Player(new Scene(), { jump() {}, land() {} }, options);
  const run = (frames, jump = false) => {
    for (let i = 0; i < frames; i++) player.update({ x: 0, z: 0, jump }, 0.01);
  };
  return { player, run };
}

test('Krátké klepnutí přeruší let, dlouhé držení dovolí plachtit', () => {
  const { player, run } = setup({ advancedJumps: true });
  run(60, true);
  run(78);
  run(12, true);
  assert.equal(player.gliding, false);
  run(5, true);
  assert.equal(player.gliding, true);
  run(1);
  assert.equal(player.diving, false);
  player.setJump(true, 2);
  player.setJump(false, 2.15);
  assert.ok(player.diving && player.vel.y <= -17);
});

test('Síla dopadu i načasování ovlivní výšku odrazu', () => {
  function bounce(dive, delay) {
    const { player, run } = setup({ advancedJumps: true });
    run(60, true);
    run(70);
    if (dive) {
      run(5, true);
      run(1);
    }
    for (let i = 0; i < 150 && !player.grounded; i++) run(1);
    assert.ok(player.grounded);
    run(delay, true);
    run(1);
    assert.equal(player.combo, 1);
    return player.vel.y;
  }
  const strongest = bounce(true, 1);
  assert.ok(strongest > bounce(false, 1));
  assert.ok(strongest > bounce(true, 15));
});

test('Puštění těsně před přistáním naváže další skok', () => {
  const { player, run } = setup({ advancedJumps: true });
  run(60, true);
  run(136);
  run(6, true);
  run(10);
  assert.equal(player.combo, 1);
  assert.ok(player.vel.y > 0 && !player.diving);
});

test('Včela při klepnutí ve vzduchu nezrychlí dolů', () => {
  const { player, run } = setup();
  player.setCharacter('vcela');
  run(1, true);
  run(5);
  run(5, true);
  run(1);
  assert.ok(player.vel.y > 0 && !player.diving);
});

test('Kobylka standardně skáče a plachtí bez prudkého pádu a komba', () => {
  const { player, run } = setup();
  run(60, true);
  run(1);
  assert.ok(player.vel.y > 16);
  run(40);
  run(5, true);
  run(1);
  assert.ok(!player.diving && player.vel.y > 0);
  run(40, true);
  assert.ok(player.gliding);
  run(1);
  for (let i = 0; i < 150 && !player.grounded; i++) run(1);
  assert.ok(player.grounded);
  run(2, true);
  run(1);
  assert.equal(player.combo, 0);
  assert.ok(player.vel.y > 0 && player.vel.y < player.def.jumpMax);
});

test('Puštění před přistáním automaticky neodrazí Kobylku', () => {
  const { player, run } = setup();
  run(60, true);
  run(136);
  run(6, true);
  run(15);
  assert.ok(player.grounded && !player.diving);
  assert.equal(player.combo, 0);
});

test('Odrazy při běhu nemění fyziku a během skoku nezní došlapy', () => {
  let steps = 0;
  const player = new Player(new Scene(), { step() { steps++; }, jump() {}, land() {} });
  const start = player.pos.clone();
  for (const speed of [0, 9.5, 14]) {
    player.vel.x = speed;
    steps = 0;
    for (let i = 0; i < 200; i++) player.animate(0.01);
    assert.deepEqual(player.model.root.position, start);
    assert.deepEqual(player.pos, start);
    assert.ok(player.grounded);
    if (!speed) assert.equal(steps, 0);
    else if (speed === 9.5) assert.equal(steps, 4);
    else assert.equal(steps, 5);
  }
  player.jump(false, 1);
  steps = 0;
  for (let i = 0; i < 100; i++) player.update({ x: 1, z: 0, jump: false }, 0.01);
  assert.ok(!player.grounded);
  assert.equal(steps, 0);
});

test('Při pružném běhu se boky pohybují o 24 cm', () => {
  const { player } = setup();
  player.vel.x = 9.5;
  const hips = player.model.root.children[0].children[0];
  const heights = [];
  for (let i = 0; i < 200; i++) {
    player.animate(0.01);
    if (i >= 100) heights.push(hips.position.y);
  }
  const range = Math.max(...heights) - Math.min(...heights);
  assert.ok(Math.abs(range - 0.24) < 0.01);
});

test('Po plném skoku se boty stlačí a právě jednou odrazí bez komba', () => {
  const { player, run } = setup();
  const floor = player.pos.y;
  run(60, true);
  run(1);
  for (let i = 0; i < 200 && !player.grounded; i++) run(1);
  run(6);
  assert.ok(player.grounded && player.impact > 0);
  let peak = 0, flights = 0;
  for (let i = 0; i < 150; i++) {
    const grounded = player.grounded;
    run(1);
    if (grounded && !player.grounded) flights++;
    peak = Math.max(peak, player.pos.y - floor);
  }
  assert.equal(flights, 1);
  assert.ok(peak > 0.4 && peak < 0.8);
  assert.ok(player.grounded && !player.bouncing);
  assert.equal(player.combo, 0);
});

test('Malý seskok, plachtění a jednokolka nevyvolají odskok', () => {
  for (const [id, height, glide] of [['kobylka', 2, false], ['kobylka', 8, true], ['vcela', 8, false]]) {
    const { player, run } = setup();
    player.setCharacter(id);
    player.pos.y += height;
    player.grounded = false;
    for (let i = 0; i < 500 && !player.grounded; i++) run(1, glide);
    assert.ok(player.grounded);
    for (let i = 0; i < 100; i++) {
      run(1);
      assert.ok(player.grounded);
    }
  }
});

test('Odskok ze skály je omezený a další tvrdé přistání ho nezopakuje', () => {
  const { player, run } = setup();
  const floor = player.pos.y;
  player.pos.y += 30;
  player.grounded = false;
  run(180);
  assert.ok(player.bouncing);
  let peak = 0;
  for (let i = 0; i < 35; i++) {
    run(1);
    peak = Math.max(peak, player.pos.y - floor);
  }
  assert.ok(peak > 1.4 && peak <= 1.5);
  player.pos.y += 12;
  run(120);
  assert.ok(player.grounded && !player.bounceSpeed && !player.bouncing);
});

test('Ruční nabití odrazu po přistání má přednost před pasivním odskokem', () => {
  const { player, run } = setup();
  player.pos.y += 8;
  player.grounded = false;
  for (let i = 0; i < 150 && !player.grounded; i++) run(1);
  assert.ok(player.bounceSpeed > 0);
  run(60, true);
  assert.ok(player.grounded && player.charge === 1);
  run(1);
  assert.ok(player.vel.y > 16 && !player.bouncing);
});
