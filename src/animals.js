// Zvířata: ovce, srnky, jeleni, divočáci, veverky, kočky a psi. Každý druh je jedno vykreslení, nohama a hlavou hýbe shader.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { Builder } from './builder.js';
import { collide } from './solids.js';
import { angleDiff, clamp, damp, noise, rng, smooth } from './utils.js';
import { CASTLE, FARMS, FIELDS, GLADE, HALF, RUIN, START, TOWN, TRAILS, WINDMILL, fieldAt, forestAt, heightAt, pathDist, shore } from './terrain.js';

const NEAR = 150; // dál od hráče zvířata stojí a nekreslí se
/** flee: na jakou dálku utíká, walk a run: rychlosti v m/s, graze: jak hluboko sklání hlavu, step: délka kroku, reach: o kolik se krok prodlouží za každý m/s,
 * hop: výška skoku ve cvalu, start: jak prudce se rozbíhá, seen: odkud je vidět. */
export const SPECIES = {
  ovce: { flee: 3.5, walk: 0.6, run: 2.6, graze: 0.95, step: 0.9, rad: 0.45, seen: 150 },
  srnka: { flee: 21, walk: 0.8, run: 10, graze: 1.45, step: 1.5, reach: 0.3, rad: 0.35, seen: 150, hop: 0.42, start: 1.9 },
  srnec: { flee: 21, walk: 0.8, run: 10, graze: 1.45, step: 1.5, reach: 0.3, rad: 0.35, seen: 150, hop: 0.42, start: 1.9 },
  lan: { flee: 35, walk: 0.9, run: 10.5, graze: 1.4, step: 1.5, reach: 0.34, rad: 0.45, seen: 150, hop: 0.24, start: 1.7 },
  jelen: { flee: 35, walk: 0.9, run: 10.5, graze: 1.25, step: 1.5, reach: 0.36, rad: 0.5, seen: 150, hop: 0.2, start: 1.6 },
  prase: { flee: 12, walk: 0.7, run: 7.5, graze: 0.5, step: 1, reach: 0.14, rad: 0.45, seen: 130, hop: 0.12, start: 3 },
  veverka: { flee: 7.5, walk: 1.4, run: 5, graze: 0.3, step: 0.45, reach: 0.16, rad: 0.12, seen: 90, hop: 0.13 },
  kocka: { flee: 2.6, walk: 0.7, run: 4.5, graze: 0.2, step: 0.45, rad: 0.15, seen: 80 },
  pes: { flee: 0, walk: 1, run: 6.5, graze: 0.35, step: 0.75, rad: 0.25, seen: 100 },
};

/** Smí tam zvíře? Ovce jen do ohrady, ostatní kamkoli mimo vodu, město a okraj mapy. */
function allowed(kind, x, z) {
  if (kind === 'ovce') { const { field, inside } = fieldAt(x, z); return field.kind === 'pastvina' && inside > 1.2; }
  return shore(x, z) > 1.12 && Math.max(Math.abs(x), Math.abs(z)) < HALF - 20 && Math.hypot(x - TOWN.x, z - TOWN.z) > 96 && Math.hypot(x - CASTLE.x, z - CASTLE.z) > 42;
}

export class Animal {
  constructor(kind, x, z, rand, { size = 1, range = 9, parent = null, tree = null, tint = 0xffffff, bright = 1, spread = 2.4 } = {}) {
    Object.assign(this, { kind, def: SPECIES[kind], rand, size, range, parent, tree, tint, bright, spread, home: { x, z }, pos: new THREE.Vector3(x, heightAt(x, z), z), yaw: rand() * 6.28, speed: 0, phase: rand() * 6, head: 0, mode: 'pase', wait: rand() * 5, goal: null, climb: 0, calm: 0, alert: 0, turn: 0, nerve: 0.3 + rand() * 0.5 });
  }
  /** Nový cíl procházky poblízku domova, mládě se drží u matky. */
  wander() {
    const c = this.parent?.pos ?? this.home, r = this.parent ? this.spread : this.range;
    for (let i = 0; i < 6; i++) {
      const a = this.rand() * 6.28, d = Math.sqrt(this.rand()) * r, x = c.x + Math.cos(a) * d, z = c.z + Math.sin(a) * d;
      if (allowed(this.kind, x, z)) { this.goal = { x, z }; this.mode = 'jde'; return; }
    }
    this.wait = 2;
  }
  update(dt, player) {
    const { def, pos, kind } = this, dx = pos.x - player.x, dz = pos.z - player.z, dist = Math.hypot(dx, dz);
    if (this.climb > 0 || this.mode === 'strom') return this.onTree(dt, dist);
    let want = 0, dir = this.yaw;
    const behind = this.parent ? Math.hypot(this.parent.pos.x - pos.x, this.parent.pos.z - pos.z) : 0;
    if (behind > this.spread * 2 + 2 && this.mode === 'pase') this.wait = Math.min(this.wait, 0.3); // ztratilo se, jde za svými
    const scared = dist < def.flee && Math.abs(player.y - pos.y) < 12 || this.parent?.mode === 'utíká' && dist < def.flee * 2;
    // srnka nejdřív zvedne hlavu a zkoprní, teprve pak vyrazí. Zblízka utíká hned.
    this.alert = scared ? this.alert + dt : Math.max(0, this.alert - dt * 0.3);
    const freeze = scared && this.mode !== 'utíká' && def.start < 2 && !this.parent && dist > def.flee * 0.55 && this.alert < this.nerve;
    if (scared && !freeze) { this.mode = 'utíká'; this.calm = 2 + this.rand(); }
    if (this.mode === 'utíká') {
      this.calm -= dt; want = def.run * (behind > this.spread * 1.5 ? 1.1 : this.parent ? 0.97 : 1) * clamp(0.3 + this.calm * 0.6, 0.3, 1); // ke konci přejde do klusu
      dir = Math.atan2(dx, dz) + Math.sin(this.phase * 0.13 + this.home.x) * 0.35; // neběží jako podle pravítka
      if (this.tree) { // veverka míří na svůj strom
        const tx = this.tree.x - pos.x, tz = this.tree.z - pos.z;
        dir = Math.atan2(tx, tz);
        if (Math.hypot(tx, tz) < this.tree.r + 0.45) { this.mode = 'strom'; this.speed = 0; return; }
      } else if (this.parent && Math.hypot(this.parent.pos.x - pos.x, this.parent.pos.z - pos.z) > this.spread + 0.6) dir = Math.atan2(this.parent.pos.x + dx * 0.3 - pos.x, this.parent.pos.z + dz * 0.3 - pos.z);
      if (this.calm < 0) { this.mode = 'pase'; this.wait = 1 + this.rand() * 2; }
    } else if (freeze) this.wait = Math.max(this.wait, 0.5);
    else if (kind === 'pes' && dist < 13 && Math.hypot(player.x - this.home.x, player.z - this.home.z) < 24) { // pes přiběhne k hráči a drží se u něj
      this.mode = 'pase'; this.wait = 1; dir = Math.atan2(-dx, -dz); want = dist > 2.4 ? Math.min(def.run, (dist - 1.8) * 2) : 0;
    } else if (this.mode === 'jde') {
      const gx = this.goal.x - pos.x, gz = this.goal.z - pos.z, d = Math.hypot(gx, gz);
      dir = Math.atan2(gx, gz); want = d > 12 || behind > this.spread * 2 ? def.walk * (this.parent ? 3.4 : 2.5) : def.walk;
      if (behind > this.spread * 3 && Math.hypot(this.goal.x - this.parent.pos.x, this.goal.z - this.parent.pos.z) > this.spread * 2) this.wander();
      this.wait -= dt;
      if (d < 0.4 || this.wait < -25) { this.mode = 'pase'; this.wait = 2 + this.rand() * (this.parent ? 3 : 8); }
    } else if ((this.wait -= dt) < 0) this.wander();

    this.speed = damp(this.speed, want, want > this.speed ? def.start ?? 5 : def.start ? 1.6 : 3.5, dt);
    if (this.speed > 0.05) {
      let diff = angleDiff(this.yaw, dir);
      const look = 0.5 + this.speed * 0.35;
      if (!allowed(kind, pos.x + Math.sin(this.yaw) * look, pos.z + Math.cos(this.yaw) * look)) { // překážka: uhnout na volnější stranu
        const free = (s) => allowed(kind, pos.x + Math.sin(this.yaw + s) * look, pos.z + Math.cos(this.yaw + s) * look);
        diff = free(0.9) ? 1.5 : free(-0.9) ? -1.5 : 3; this.speed *= Math.exp(-4 * dt);
      }
      this.turn = damp(this.turn, clamp(diff, -1, 1) * (want > def.walk * 1.5 ? 5 : 2.6), 7, dt);
      this.yaw += this.turn * dt;
      const px = pos.x, pz = pos.z;
      pos.x += Math.sin(this.yaw) * this.speed * dt; pos.z += Math.cos(this.yaw) * this.speed * dt;
      collide(pos, def.rad * this.size, 1);
      if (!allowed(kind, pos.x, pos.z) && allowed(kind, px, pz)) { pos.x = px; pos.z = pz; }
    } else if (kind === 'pes' && dist < 6) this.yaw += clamp(angleDiff(this.yaw, dir), -1, 1) * Math.min(1, dt * 4);
    pos.y = heightAt(pos.x, pos.z);
    this.phase += this.speed * dt * 2 * Math.PI / (def.step * this.size + (def.reach ?? 0) * this.speed);
    // při pastvě občas zvedne hlavu
    const eats = !freeze && this.mode === 'pase' && this.speed < 0.2 && Math.sin(this.phase * 0.3 + this.wait * 0.8 + this.home.x) > -0.55;
    this.head = damp(this.head, eats && !(kind === 'pes' && dist < 13) ? 1 : 0, freeze ? 9 : 3, dt);
  }
  /** Veverka vyleze po kmeni a dolů se vrátí, až bude klid. */
  onTree(dt, dist) {
    const t = this.tree, away = dist < 13;
    this.calm = away ? 3 : this.calm - dt;
    if (away) this.climb = Math.min(t.h, this.climb + dt * 3.6);
    else if (this.calm < 0) this.climb = Math.max(0, this.climb - dt * 1.6);
    const moves = away && this.climb < t.h || this.calm < 0;
    this.speed = moves ? 3 : 0; if (moves) this.phase += dt * 22;
    this.side ??= Math.atan2(this.pos.x - t.x, this.pos.z - t.z);
    if (moves) this.side += dt * 0.5; // leze trochu do spirály
    const r = t.r * (1 - 0.09 * this.climb) + 0.01;
    this.pos.set(t.x + Math.sin(this.side) * r, heightAt(t.x, t.z) + this.climb, t.z + Math.cos(this.side) * r);
    this.yaw = this.side + Math.PI; this.head = 0; this.down = !away;
    if (this.climb <= 0) { this.mode = 'pase'; this.wait = 1; this.yaw = this.side; this.pos.x += Math.sin(this.side) * 0.5; this.pos.z += Math.cos(this.side) * 0.5; this.side = undefined; } else this.mode = 'strom';
  }
}

/** Kde se drží srnky: buck je samotný srnec, fawns mláďata, does počet srn. */
export const DEER = [
  { x: -270, z: -112, fawns: 2, does: 2 }, { x: -169, z: -309, buck: true }, { x: -386, z: 370, fawns: 2 },
  { x: 100, z: 290, fawns: 1 }, { x: -20, z: 430, fawns: 1, does: 2 },
];
const walked = TRAILS.flatMap((t) => t.parts).flatMap((pts) => pts.filter((_, i) => i % 2 === 0));

/** Kde zvířata žijí. trees: { x, z, r, s } z vegetace, na nich bydlí veverky. */
export function population(trees = []) {
  const rand = rng(4711), out = [], herds = [];
  const add = (kind, x, z, more) => { const a = new Animal(kind, x, z, rand, more); out.push(a); return a; };
  const spot = (n, gap, ok) => {
    const found = [];
    for (let k = 0; k < 6000 && found.length < n; k++) {
      const x = (rand() - 0.5) * 900, z = (rand() - 0.5) * 900;
      if (!allowed('srnka', x, z) || Math.hypot(x - START.x, z - START.z) < 45 || Math.hypot(x - RUIN.x, z - RUIN.z) < 40 || Math.hypot(x - WINDMILL.x, z - WINDMILL.z) < 30) continue;
      if (FARMS.some((f) => Math.hypot(x - f.x, z - f.z) < 55) || [...found, ...herds].some((p) => Math.hypot(p.x - x, p.z - z) < gap) || !ok(x, z)) continue;
      found.push({ x, z });
    }
    herds.push(...found);
    return found;
  };
  const trailDist = (x, z) => Math.min(...walked.map((p) => Math.hypot(p.x - x, p.z - z)));
  const near = (p, r) => { const a = rand() * 6.28; return [p.x + Math.cos(a) * r, p.z + Math.sin(a) * r]; };

  const pen = FIELDS.find((f) => f.kind === 'pastvina');
  for (let i = 0; i < 13; i++) {
    const u = (rand() - 0.5) * (pen.hw * 2 - 8), v = (rand() - 0.5) * (pen.hd * 2 - 8), lamb = i % 4 === 3;
    add('ovce', pen.x + u * pen.cos + v * pen.sin, pen.z - u * pen.sin + v * pen.cos, { size: lamb ? 0.62 : 1, parent: lamb ? out[i - 1] : null, tint: i % 6 === 5 ? 0x6a5c50 : 0xffffff });
  }
  for (const { x, z, buck, fawns = 0, does = 1 } of DEER) {
    herds.push({ x, z });
    if (buck) { add('srnec', x, z, { size: 1.05 }); continue; }
    const doe = add('srnka', x, z);
    for (let k = 0; k < fawns; k++) add('srnka', ...near({ x, z }, 2), { size: 0.56, parent: doe, tint: 0xffe6d0 });
    for (let k = 1; k < does; k++) add('srnka', ...near({ x, z }, 5));
  }
  // jediné stádo jelenů: vedoucí laň, za ní ostatní a jelen opodál
  herds.push(GLADE);
  const lead = add('lan', GLADE.x, GLADE.z, { size: 1.4, range: 8 });
  for (let k = 0; k < 3; k++) add('lan', ...near(GLADE, 5), { size: 1.3 + k * 0.05, parent: lead, spread: 7 });
  add('jelen', ...near(GLADE, 7), { size: 1.6, parent: lead, spread: 9 });
  // divočáci v lese
  spot(7, 75, (x, z) => forestAt(x, z) > 0.6 && pathDist(x, z) > 8 && trailDist(x, z) < 17).forEach((p) => {
    const sow = add('prase', p.x, p.z, { range: 7 }); add('prase', ...near(p, 4), { size: 1.12, range: 7 });
    for (let k = 0; k < 4; k++) add('prase', ...near(p, 1.8), { size: 0.46, parent: sow, tint: 0xffd6a0, bright: 3.4 });
  });
  // veverky na stromech u cest
  for (let k = 0, n = 0; k < 4000 && n < 30 && trees.length; k++) {
    const t = trees[Math.floor(rand() * trees.length)], d = pathDist(t.x, t.z);
    if (d < 3.5 || d > 8 || trailDist(t.x, t.z) > 8.5 || !allowed('veverka', t.x, t.z) || herds.some((p) => Math.hypot(p.x - t.x, p.z - t.z) < 28)) continue;
    herds.push(t); n++;
    add('veverka', ...near(t, 2.5), { tree: { ...t, h: 3.4 * t.s }, range: 5, size: 1.6 });
  }
  FARMS.forEach((f, i) => {
    const at = (u, v) => [f.x + u * Math.cos(f.rot) + v * Math.sin(f.rot), f.z - u * Math.sin(f.rot) + v * Math.cos(f.rot)];
    add('pes', ...at(3, 8), { range: 7, tint: i ? 0xffffff : 0xc4b094 });
    add('kocka', ...at(-5, 6), { range: 8, tint: 0xffffff }); add('kocka', ...at(6, -5), { range: 8, tint: i ? 0x565058 : 0xe6b888 });
  });
  return out;
}

// --- modely: tělo, čtyři nohy střídavě a hlava, která se umí sklonit ---
const ball = (r, x, y, z, detail = 1) => new THREE.IcosahedronGeometry(r, detail).scale(x, y, z);
const stick = (a, b, h, n = 5) => new THREE.CylinderGeometry(a, b, h, n);
function rigged(body, head, neck, leg) {
  const parts = [];
  const part = (draw, rig) => {
    const b = new Builder(); draw(b);
    const g = b.geometry(), n = g.attributes.position.count, a = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) a.set(rig, i * 4);
    g.setAttribute('aRig', new THREE.BufferAttribute(a, 4)); parts.push(g);
  };
  part(body, [0, 0, 0, 0]); part(head, [0, 1, ...neck]);
  for (const [sx, z, s] of [[-1, 1, 1], [1, 1, -1], [-1, -1, -1], [1, -1, 1]]) part((b) => leg.draw(b, sx * leg.x, z * leg.z, z), [s, 0, leg.y, z * leg.z]);
  return mergeGeometries(parts);
}
const straight = (x, z, y, top, foot, color, hoof = 0x2a221c) => ({ x, z, y, draw: (b, px, pz) => b.add(stick(top, foot, y), color, px, y / 2, pz).add(stick(foot * 1.1, foot * 1.25, 0.06), hoof, px, 0.03, pz) });
const deer = (antlers, C = 0x92704f) => rigged((b) => {
  b.add(ball(0.27, 0.82, 0.95, 1.75), C, 0, 0.82, 0).add(ball(0.21, 0.85, 1, 1), C, 0, 0.87, 0.3).add(ball(0.15, 0.9, 0.95, 0.5), 0xf0e2cc, 0, 0.85, -0.41).add(ball(0.2, 0.7, 0.5, 1.6), 0xc4a686, 0, 0.68, 0);
}, (b) => {
  b.add(stick(0.075, 0.125, 0.52, 7), C, 0, 1.13, 0.5, 0.42).add(ball(0.115, 0.85, 0.9, 1.25), C, 0, 1.4, 0.65).add(new THREE.CylinderGeometry(0.045, 0.085, 0.2, 6), 0xab8a68, 0, 1.36, 0.82, 1.75).add(ball(0.035, 1, 1, 1, 0), 0x1c1512, 0, 1.35, 0.92);
  for (const s of [-1, 1]) {
    b.add(new THREE.ConeGeometry(0.05, 0.22, 4), C, s * 0.13, 1.52, 0.57, -0.2, 0, -s * 0.75).add(ball(0.02, 1, 1, 1, 0), 0x140f0c, s * 0.09, 1.42, 0.72);
    if (antlers > 1) { // jelení paroží: lodyha dozadu a do stran, z ní výsady
      const beam = [[0.05, 1.5, 0.6], [0.2, 1.72, 0.45], [0.33, 1.98, 0.42], [0.3, 2.22, 0.52]], tine = (a, c, r) => {
        const from = new THREE.Vector3(s * a[0], a[1], a[2]), to = new THREE.Vector3(s * c[0], c[1], c[2]), l = from.distanceTo(to), q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), to.clone().sub(from).normalize());
        b.add(stick(r * 0.55, r, l * 1.04).applyQuaternion(q), 0x7a6248, ...from.add(to).multiplyScalar(0.5).toArray());
      };
      for (let i = 1; i < 4; i++) tine(beam[i - 1], beam[i], 0.034 - i * 0.004);
      tine([0.08, 1.54, 0.58], [0.13, 1.66, 0.82], 0.02); tine(beam[1], [0.27, 1.86, 0.68], 0.02); tine(beam[2], [0.5, 2.16, 0.4], 0.018); tine([0.32, 2.1, 0.47], [0.42, 2.32, 0.46], 0.015);
    } else if (antlers) b.add(stick(0.013, 0.022, 0.3), 0x6b5236, s * 0.07, 1.64, 0.58, -0.15, 0, -s * 0.2).add(stick(0.008, 0.014, 0.13), 0x6b5236, s * 0.09, 1.69, 0.63, 0.8);
  }
}, [0.95, 0.36], straight(0.12, 0.33, 0.72, 0.055, 0.026, 0x735840));
const MODELS = {
  ovce: () => rigged((b) => b.add(ball(0.42, 0.85, 0.8, 1.3), 0xe9e2d2, 0, 0.68, 0).add(ball(0.1, 1, 1, 1, 0), 0xe9e2d2, 0, 0.72, -0.56),
    (b) => { b.add(ball(0.16, 0.8, 0.9, 1.4), 0x3a322c, 0, 0.96, 0.66).add(ball(0.17, 1, 1, 1, 0), 0xe9e2d2, 0, 1.02, 0.52); for (const s of [-1, 1]) b.add(ball(0.06, 1.5, 0.6, 0.8, 0), 0x3a322c, s * 0.17, 1.0, 0.58); },
    [0.78, 0.42], straight(0.17, 0.3, 0.45, 0.05, 0.04, 0x3a322c)),
  srnka: () => deer(0), srnec: () => deer(1), lan: () => deer(0, 0x7d6048), jelen: () => deer(2, 0x6e523c),
  prase: () => rigged((b) => {
    b.add(ball(0.4, 0.75, 0.9, 1.45), 0x4a3b30, 0, 0.62, 0).add(ball(0.32, 0.8, 1, 1), 0x43352b, 0, 0.7, 0.3).add(stick(0.02, 0.03, 0.3), 0x2f2620, 0, 0.6, -0.62, 0.5);
    for (let i = -3; i < 4; i++) b.add(new THREE.ConeGeometry(0.05, 0.2, 3), 0x2c231d, 0, 1.0 - Math.abs(i - 1) * 0.02, i * 0.13, -0.5);
  }, (b) => {
    b.add(ball(0.24, 0.8, 0.95, 1.2), 0x43352b, 0, 0.66, 0.62).add(new THREE.CylinderGeometry(0.075, 0.15, 0.36, 7), 0x54443a, 0, 0.56, 0.9, 1.75).add(new THREE.CylinderGeometry(0.08, 0.08, 0.03, 8), 0x8a6a5c, 0, 0.53, 1.08, 1.75);
    for (const s of [-1, 1]) b.add(new THREE.ConeGeometry(0.08, 0.2, 4), 0x352a22, s * 0.13, 0.9, 0.54, -0.2, 0, -s * 0.3).add(new THREE.ConeGeometry(0.018, 0.1, 4), 0xeee6d4, s * 0.09, 0.56, 0.96, 0, 0, -s * 0.3).add(ball(0.02, 1, 1, 1, 0), 0x100c0a, s * 0.14, 0.72, 0.8);
  }, [0.66, 0.4], straight(0.16, 0.34, 0.4, 0.085, 0.05, 0x30261f)),
  veverka: () => rigged((b) => { const C = 0x94603a; b.add(ball(0.075, 0.85, 0.95, 1.5), C, 0, 0.12, 0).add(ball(0.055, 0.8, 0.7, 1.3), 0xeedfc8, 0, 0.095, 0.03).add(ball(0.07, 0.75, 1.6, 0.9), 0xa36a40, 0, 0.21, -0.15, ).add(ball(0.06, 0.75, 1, 1.1), 0xa36a40, 0, 0.33, -0.19); },
    (b) => { b.add(ball(0.052, 0.9, 0.95, 1.2), 0x94603a, 0, 0.2, 0.13); for (const s of [-1, 1]) b.add(new THREE.ConeGeometry(0.014, 0.065, 3), 0x7c5030, s * 0.03, 0.265, 0.11).add(ball(0.009, 1, 1, 1, 0), 0x120c0a, s * 0.042, 0.21, 0.16); },
    [0.15, 0.08], straight(0.045, 0.07, 0.1, 0.02, 0.014, 0x7c5030, 0x7c5030)),
  kocka: () => rigged((b) => b.add(ball(0.095, 0.85, 0.95, 1.9), 0xd9cfc4, 0, 0.23, 0).add(stick(0.016, 0.024, 0.34), 0xd9cfc4, 0, 0.36, -0.2, -0.35),
    (b) => { b.add(ball(0.075, 1, 0.9, 0.95), 0xd9cfc4, 0, 0.34, 0.2).add(ball(0.03, 1, 0.8, 0.9, 0), 0xf4ece2, 0, 0.32, 0.265); for (const s of [-1, 1]) b.add(new THREE.ConeGeometry(0.026, 0.06, 4), 0xc9bcae, s * 0.043, 0.42, 0.19).add(ball(0.011, 1, 1, 1, 0), 0x5a8a3a, s * 0.032, 0.355, 0.265); },
    [0.27, 0.13], straight(0.05, 0.12, 0.19, 0.024, 0.02, 0xd0c5b9, 0xf0e8de)),
  pes: () => rigged((b) => b.add(ball(0.17, 0.85, 0.95, 1.8), 0xcdb498, 0, 0.45, 0).add(ball(0.13, 0.85, 0.9, 1), 0xf0e4d2, 0, 0.42, 0.2).add(stick(0.022, 0.035, 0.36), 0xcdb498, 0, 0.62, -0.36, -0.7),
    (b) => { b.add(stick(0.08, 0.1, 0.2, 7), 0xcdb498, 0, 0.58, 0.29, 0.5).add(ball(0.12, 0.9, 0.9, 1.05), 0xcdb498, 0, 0.7, 0.37).add(new THREE.CylinderGeometry(0.04, 0.062, 0.15, 6), 0xf0e4d2, 0, 0.67, 0.51, 1.6).add(ball(0.024, 1, 1, 1, 0), 0x18120f, 0, 0.685, 0.59).add(new THREE.TorusGeometry(0.095, 0.016, 5, 12), 0xb8322a, 0, 0.59, 0.3, 1.1);
      for (const s of [-1, 1]) b.add(ball(0.055, 0.45, 1.3, 0.8, 0), 0x94795c, s * 0.115, 0.68, 0.35).add(ball(0.016, 1, 1, 1, 0), 0x18120f, s * 0.055, 0.735, 0.465); },
    [0.5, 0.26], straight(0.09, 0.22, 0.36, 0.045, 0.034, 0xc0a88c, 0xe8dac6)),
};

export function createAnimals(scene, veg, { list } = {}) {
  const box = new THREE.Vector3(), trees = [[veg.spruces, 0.2], [veg.leafy, 0.285]].flatMap(([ms, r]) => ms.map((m) => { const s = box.setFromMatrixScale(m).x; return { x: m.elements[12], z: m.elements[14], r: r * s, s }; }));
  const animals = list ?? population(trees);
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, envMapIntensity: 0.55, flatShading: true });
  mat.onBeforeCompile = (s) => {
    s.vertexShader = 'attribute vec4 aRig; attribute vec4 aPose;\n' + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      // chůze střídá nohy do kříže, ve cvalu jdou přední a zadní pár proti sobě: v letu natažené, při doskoku pod tělem
      float front = sign(aRig.w), stretch = cos(aPose.x + (front < 0.0 ? 0.55 : 0.0) + aRig.x*front*0.2);
      float turn = abs(aRig.x)*mix(aRig.x*sin(aPose.x)*aPose.y*0.62, -front*stretch*0.85, aPose.w) + aRig.y*aPose.z;
      vec2 arm = transformed.yz - aRig.zw; float tc = cos(turn), ts = sin(turn);
      transformed.yz = aRig.zw + vec2(arm.x*tc - arm.y*ts, arm.x*ts + arm.y*tc);`);
  };
  const herds = Object.keys(MODELS).map((kind) => {
    const members = animals.filter((a) => a.kind === kind);
    if (!members.length) return null;
    const mesh = new THREE.InstancedMesh(MODELS[kind](), mat, members.length), pose = new THREE.InstancedBufferAttribute(new Float32Array(members.length * 4), 4);
    pose.setUsage(THREE.DynamicDrawUsage); mesh.geometry.setAttribute('aPose', pose);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.setColorAt(0, new THREE.Color()); mesh.frustumCulled = false; mesh.castShadow = mesh.receiveShadow = true; mesh.count = 0;
    scene.add(mesh);
    return { kind, members, mesh, pose };
  }).filter(Boolean);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(0, 0, 0, 'YXZ'), p = new THREE.Vector3(), size = new THREE.Vector3(), tint = new THREE.Color();
  return {
    animals,
    update(dt, player) {
      for (const { kind, members, mesh, pose } of herds) {
        const def = SPECIES[kind];
        let n = 0;
        for (const a of members) {
          const d = Math.hypot(a.pos.x - player.x, a.pos.z - player.z);
          if (d > NEAR) continue;
          a.update(dt, player);
          if (d > def.seen) continue;
          const stride = clamp(a.speed / (def.walk * 1.6)), s = Math.sin(a.yaw), c = Math.cos(a.yaw), up = a.mode === 'strom';
          const slope = up ? 0 : (heightAt(a.pos.x + s * 0.4, a.pos.z + c * 0.4) - heightAt(a.pos.x - s * 0.4, a.pos.z - c * 0.4)) / 0.8;
          // cval: plynulý oblouk, každý skok trochu jinak vysoký, tělo se zhoupne s ním
          const gallop = def.hop && !up ? smooth(def.walk * 1.8, def.run * 0.6, a.speed) : 0, leap = 0.75 + 0.5 * noise(Math.floor((a.phase + Math.PI) / (2 * Math.PI)) * 0.7, a.home.x);
          const hop = gallop * (def.hop ?? 0) * a.size * leap * (0.5 + 0.5 * Math.cos(a.phase)), rock = gallop * 0.17 * leap * Math.sin(a.phase);
          // na stromě tělem ke kmeni, hlavou nahoru, při sestupu dolů
          if (up) e.set(a.down ? Math.PI / 2 : -Math.PI / 2, a.down ? a.yaw + Math.PI : a.yaw, 0); else e.set(-Math.atan(slope) + rock, a.yaw, -clamp(a.turn * 0.07, -0.2, 0.2) * gallop);
          mesh.setMatrixAt(n, m.compose(p.set(a.pos.x, a.pos.y + hop, a.pos.z), q.setFromEuler(e), size.setScalar(a.size)));
          mesh.setColorAt(n, tint.setHex(a.tint).multiplyScalar(a.bright));
          pose.setXYZW(n, a.phase, stride, a.head * def.graze - rock * 0.7, gallop);
          n++;
        }
        mesh.count = n; mesh.visible = n > 0;
        if (n) mesh.instanceMatrix.needsUpdate = mesh.instanceColor.needsUpdate = pose.needsUpdate = true;
      }
    },
  };
}
