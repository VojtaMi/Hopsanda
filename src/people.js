// Lidé: prodavači a sousedé na náměstí. Chodí, sedají na lavičky a uskočí, když se na ně hráč řítí.
import * as THREE from 'three';
import { CASTLE, TOWN, evenly, heightAt } from './terrain.js';
import { BENCHES, STALLS } from './landmarks.js';
import { addSolid, collide, groundAt } from './solids.js';
import { GEAR, HIP, KID, createFolk } from './folk.js';
import { CHILDREN, Children, GARDENERS, MINDER } from './children.js';
import { Group, LOCALS, Locals, PARTIES } from './tourists.js';
import { RAIL_Y, STATION } from './railplan.js';
import { BOARD, HUT } from './station.js';
import { angleDiff, clamp, damp, lerp, rng, smooth } from './utils.js';

const SEEN = 130, NEAR = 165, SEAT = 0.6; // SEAT: výška kyčlí nad zemí při sezení
const LEG = HIP, SHIN = 0.48, THIGH = HIP - SHIN;
export const spin = (rot, u, v) => [u * Math.cos(rot) + v * Math.sin(rot), v * Math.cos(rot) - u * Math.sin(rot)];
/** Stojí tu něco? Počítají se i nízké věci jako lavičky, na které hráč vyjede. */
const blocked = (x, z, rad, floor = heightAt(x, z)) => !!collide({ x, z, y: floor - 0.6 }, rad, 2.4);

/** Místo, kde se dá chodit volně: mřížka po metru a zastávky { x, z, face, kind }. */
export class Zone {
  constructor(centre, [x0, x1, z0, z1], entry, spots, isFree = () => true, floor = undefined) {
    Object.assign(this, { centre, x0: centre.x + x0, z0: centre.z + z0, w: x1 - x0 + 1, h: z1 - z0 + 1, entry, spots });
    this.isFree = (x, z, rad = 0.36) => isFree(x - centre.x, z - centre.z) && !blocked(x, z, rad, floor);
    this.free = Array.from({ length: this.w * this.h }, (_, k) => this.isFree(this.x0 + k % this.w, this.z0 + Math.floor(k / this.w)));
  }
  straight(a, b) {
    const n = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 0.35);
    for (let i = 1; i < n; i++) if (!this.isFree(lerp(a.x, b.x, i / n), lerp(a.z, b.z, i / n), 0.3)) return false;
    return true;
  }
  cell(p) {
    let best = -1, top = 1e9;
    this.free.forEach((ok, k) => { if (!ok) return; const d = Math.hypot(this.x0 + k % this.w - p.x, this.z0 + Math.floor(k / this.w) - p.z); if (d < top) { top = d; best = k; } });
    return best;
  }
  /** Cesta kolem překážek, narovnaná na co nejmíň bodů. */
  path(a, b) {
    if (this.straight(a, b)) return [b];
    const { w, h, free } = this, from = this.cell(a), to = this.cell(b), dist = new Map([[to, 0]]), next = new Map(), queue = new Set([to]);
    for (const k of queue) {
      queue.delete(k);
      const i = k % w, j = Math.floor(k / w);
      for (let u = -1; u <= 1; u++) for (let v = -1; v <= 1; v++) {
        const m = k + u + v * w, d = dist.get(k) + Math.hypot(u, v);
        if ((!u && !v) || i + u < 0 || i + u >= w || j + v < 0 || j + v >= h || !free[m] || d >= (dist.get(m) ?? 1e9) - 1e-6) continue;
        if (u && v && !(free[k + u] && free[k + v * w])) continue;
        dist.set(m, d); next.set(m, k); queue.add(m);
      }
    }
    const raw = [];
    for (let k = from; k !== undefined; k = next.get(k)) raw.push({ x: this.x0 + k % w, z: this.z0 + Math.floor(k / w) });
    raw.push(b);
    const out = [];
    for (let at = a, i = 0; i < raw.length;) {
      let j = raw.length - 1;
      while (j > i && !this.straight(at, raw[j])) j--;
      out.push(at = raw[j]); i = j + 1;
    }
    return out;
  }
}

/** Náměstí: vendors jsou obsazené stánky. U stánku stojí zákazník, na lavičce sedí dva. */
export function townZone(vendors) {
  const at = (dx, dz) => ({ x: TOWN.x + dx, z: TOWN.z + dz }), spots = [];
  for (const k of vendors) for (const u of [-0.8, 0.8]) {
    const [dx, dz, rot] = STALLS[k], [a, c] = spin(rot, u, 1.85);
    spots.push({ ...at(dx + a, dz + c), face: rot + Math.PI, kind: 'pult', stall: k, u });
  }
  BENCHES.forEach(([dx, dz, rot], bench) => {
    for (const u of [-0.45, 0.45]) {
      const [a, c] = spin(rot, u, 0.85), [e, f] = spin(rot, u, 0.02), seat = at(dx + e, dz + f);
      const solid = addSolid({ ...seat, r: 0.32, top: heightAt(seat.x, seat.z) + 1.9, noStand: true, tree: true, off: true });
      spots.push({ ...at(dx + a, dz + c), face: rot, kind: 'lavička', seat, solid, bench });
    }
  });
  for (const a of [0.5, 1.5, 2.7, 4.4]) spots.push({ ...at(Math.sin(a) * 5.3, -6 + Math.cos(a) * 5.3), face: a + Math.PI, kind: 'kašna' });
  return new Zone(TOWN, [-32, 33, -26, 26], at(0, 0), spots, (dx, dz) => Math.hypot(dx, dz + 6) > 4.9);
}
/** Hradní nádvoří: zastávky u studny, vozu a pod věží a u kaple. */
export function castleZone() {
  const spots = [[-6.4, 8, -9, 9], [-6, 3, -2.5, -15], [6, 1, -2.5, -15], [-13.6, 5.5, -17.5, 7], [1, -1.5, -2.5, -15], [9, 6, 13, -9], [-7.2, -4.5, -10, -3], [-13, 13.5, -17, 17], [11, -3.5, 13, -9]]
    .map(([dx, dz, tx, tz]) => ({ x: CASTLE.x + dx, z: CASTLE.z + dz, face: Math.atan2(tx - dx, tz - dz), kind: 'výhled', up: tz <= -9 ? 0.4 : 0 }));
  return new Zone(CASTLE, [-19, 16, -7, 20], { x: CASTLE.x + 1, z: CASTLE.z + 12 }, spots);
}

/** Nástupiště a přístřešek zastávky. Na štěrk za přístřeškem a ke kraji nástupiště se nechodí. */
export function stationZone() {
  const centre = { x: STATION.x - 5, z: (STATION.z0 + STATION.z1) / 2 }, back = STATION.x - 4.95;
  const spots = [-1.15, 0, 1.15].map((u) => {
    const seat = { x: HUT.x - 0.55, z: HUT.z + u };
    return { x: HUT.x + 0.15, z: HUT.z + u, face: Math.PI / 2, kind: 'lavička', bench: 0, seat, solid: addSolid({ ...seat, r: 0.32, top: RAIL_Y + 1.9, noStand: true, tree: true, off: true }) };
  });
  for (const z of [-7.2, -4.2, 4.6, 7.4]) spots.push({ x: STATION.x - 3.5, z: HUT.z + z, face: Math.PI / 2, kind: 'perón' });
  spots.push({ x: BOARD.x + 0.95, z: BOARD.z, face: -Math.PI / 2, kind: 'řád' });
  return new Zone(centre, [-3, 3, -14, 10], { x: STATION.x - 4, z: STATION.z0 - 3.2 }, spots, (dx, dz) => {
    const x = centre.x + dx, z = centre.z + dz;
    if (x > STATION.x - 2) return false;
    return x > back || z < STATION.z0 - 0.4 || (x > HUT.x - 0.1 && Math.abs(z - HUT.z) < HUT.hd - 0.5);
  }, RAIL_Y + 0.5);
}

const STAY = { perón: [20, 30], řád: [7, 8], pult: [9, 14], lavička: [40, 80], kašna: [8, 16], výhled: [12, 25],
  košík: [10, 15], tráva: [35, 50], strom: [25, 40], stůl: [30, 45], zeď: [25, 40], žebřík: [1e9, 0], dohled: [1e9, 0],
  prádlo: [30, 30], záhon: [25, 30], hřiště: [40, 40], pumpa: [20, 12], květiny: [10, 10] };
const REST = { thighL: 0, kneeL: 0.04, thighR: 0, kneeR: 0.04, armL: 0, elbowL: 0.18, armR: 0, elbowR: 0.18, turn: 0, nod: 0, lean: 0, side: 0.09 };

/** Úhly stehna a kolena, aby chodidlo bylo o ahead před kyčlí a o down pod ní. leg je délka nohou proti dospělému. */
export function footAt(ahead, down, leg) {
  const a = THIGH * leg, b = SHIN * leg, d = clamp(Math.hypot(ahead, down), Math.abs(a - b) + 0.01, a + b - 0.001);
  return [Math.atan2(ahead, down) + Math.acos((a * a + d * d - b * b) / (2 * a * d)), Math.PI - Math.acos((a * a + b * b - d * d) / (2 * a * b))];
}

/** kid: dítě s dětskými proporcemi. Místo k sezení (chair) drží, dokud z něj úplně nevstane. habit(want, sit) smí upravit držení těla. */
export class Person {
  constructor(look, rand, { size = 1, pace = 1.25, zone = null, kid = false } = {}) {
    Object.assign(this, { kid, legs: kid ? KID.leg : 1, chair: null, habit: null, look, rand, size, pace, zone, pos: new THREE.Vector3(), yaw: rand() * 6.28, speed: 0, phase: rand() * 6, sit: 0, spot: null, way: [], wait: 0, seated: false, arrived: false, stall: null, u: 0,
      time: rand() * 100, dodge: null, gesture: null, greeted: 0, pose: { ...REST } });
  }
  put(x, z, yaw = this.yaw) { const y = heightAt(x, z); this.pos.set(x, groundAt(x, z, y + 0.3), z); this.yaw = yaw; this.speed = 0; this.dodge = null; }
  /** Pustí svou zastávku i místo na lavičce. */
  release() { if (this.spot) { if (this.spot.solid) this.spot.solid.off = true; this.spot.who = null; this.spot = null; } this.seated = this.arrived = false; }
  take(spot) { this.release(); this.spot = spot; spot.who = this; const [a, b] = STAY[spot.kind]; this.wait = a + this.rand() * b; }
  goTo(spot) { this.take(spot); this.way = this.zone.path(this.chair ?? this.pos, spot); }
  leave(point) { this.release(); this.way = this.zone.path(this.chair ?? this.pos, point); }
  /** Rovnou na místě, jako by tam byl odjakživa. */
  settle(spot) {
    this.take(spot); this.chair = null; this.way = []; this.arrived = true; this.wait *= this.rand(); this.put(spot.x, spot.z, spot.face);
    if (spot.seat) { this.chair = spot; this.seated = true; this.sit = 1; if (spot.solid) spot.solid.off = false; this.pos.x = spot.seat.x; this.pos.z = spot.seat.z; } else this.sit = 0;
  }
  /** Volná zastávka, raději jiného druhu než ta poslední. Na místa far si nikdo nesedá před hráčem, kids říká, jestli je místo jen pro děti, nebo jen pro dospělé. */
  choose() {
    const open = this.zone.spots.filter((s) => !s.who && !s.far && (s.kids ?? this.kid) === this.kid), fresh = open.filter((s) => s.kind !== this.last), list = fresh.length ? fresh : open;
    return list[Math.floor(this.rand() * list.length)];
  }
  /** Pobyt na náměstí nebo nádvoří: dojde na místo, chvíli tam je a jde jinam. */
  stroll(dt) {
    if (this.way.length || this.sit > 0 && !this.seated) return;
    if (this.spot && !this.arrived) {
      if (Math.abs(angleDiff(this.yaw, this.spot.face)) < 0.2) { this.arrived = true; this.seated = !!this.spot.seat; }
      return;
    }
    if ((this.wait -= dt) > 0) return;
    this.last = this.spot?.kind; this.release();
    const spot = this.choose();
    if (spot) this.goTo(spot); else this.wait = 4;
  }
  /** Uskočí před rychlým hráčem a pomalému ustoupí. */
  avoid(dt, player) {
    if (this.stall != null || this.sit > 0) return;
    const { pos } = this, dx = pos.x - player.pos.x, dz = pos.z - player.pos.z, dy = Math.abs(player.pos.y - pos.y), v = player.vel, fast = Math.hypot(v.x, v.z), d = Math.hypot(dx, dz) || 0.01;
    if (dy < 2.6 && fast > 4.5 && !this.dodge) {
      const t = (dx * v.x + dz * v.z) / (fast * fast), side = (dx * v.z - dz * v.x) / fast; // kladné: stojí vlevo od směru jízdy
      if (t > 0 && t < 1.1 && Math.abs(side) < 1.3) { const s = side >= 0 ? 1 : -1; this.dodge = { x: s * v.z / fast, z: -s * v.x / fast, t: 0.5 }; if (!this.kid) this.gesture = { kind: 'hrozí', t: 2.2 }; }
    }
    if (this.dodge) {
      pos.x += this.dodge.x * 3.6 * dt; pos.z += this.dodge.z * 3.6 * dt; this.phase += dt * 11;
      if ((this.dodge.t -= dt) <= 0) this.dodge = null;
    }
    if (dy < 1.7 && d < 0.8) { pos.x += dx / d * (0.8 - d); pos.z += dz / d * (0.8 - d); }
    if (this.dodge || d < 0.8) { pos.y = groundAt(pos.x, pos.z, pos.y + 0.3); collide(pos, 0.3, 1.7); }
    // po úskoku se vrátí na své místo
    if (!this.dodge && this.spot && !this.way.length && Math.hypot(pos.x - this.spot.x, pos.z - this.spot.z) > 0.5) { this.arrived = false; this.way = [this.spot]; }
  }
  /** Krok k bodu. Vrátí zbývající vzdálenost. */
  walk(goal, pace, dt) {
    const { pos } = this, gx = goal.x - pos.x, gz = goal.z - pos.z, d = Math.hypot(gx, gz), diff = angleDiff(this.yaw, Math.atan2(gx, gz));
    if (d > 0.05) this.yaw += diff * (1 - Math.exp(-6 * dt));
    this.speed = damp(this.speed, Math.abs(diff) > 1.2 ? 0 : Math.min(pace, 0.25 + d * 2.5), 6, dt);
    const step = Math.min(d, this.speed * dt);
    if (d > 0.001) { pos.x += gx / d * step; pos.z += gz / d * step; }
    pos.y = groundAt(pos.x, pos.z, pos.y + 0.3); collide(pos, 0.27, 1.7);
    this.phase += step * 2 * Math.PI / ((1.5 + clamp(this.speed - 1.6) * 0.6) * this.size * this.legs);
    return d;
  }
  /** goal: kam má jít mimo zónu, turn: kam se má dívat vstoje. */
  update(dt, player, { goal = null, pace = this.pace, face = null } = {}) {
    this.time += dt; this.avoid(dt, player);
    const { pos, spot } = this;
    this.sit = clamp(this.sit + (this.seated ? dt : -dt) / 0.9);
    if (this.seated) this.chair = spot;
    const { chair } = this;
    if (chair) {
      const k = smooth(0, 1, this.sit); pos.x = lerp(chair.x, chair.seat.x, k); pos.z = lerp(chair.z, chair.seat.z, k);
      if (chair.solid) chair.solid.off = !(this.sit > 0.5);
      if (!this.sit) this.chair = null;
    }
    const target = goal ?? this.way[0];
    if (this.dodge || this.sit > 0) this.speed = damp(this.speed, 0, 8, dt);
    else if (target) { if (this.walk(target, pace, dt) < (this.way.length > 1 ? 0.4 : 0.12) && !goal) this.way.shift(); }
    else {
      this.speed = damp(this.speed, 0, 8, dt);
      const f = this.stall != null ? face : spot?.face ?? face;
      if (f != null) this.yaw += angleDiff(this.yaw, f) * (1 - Math.exp(-5 * dt));
    }
    this.act(dt, player);
  }
  /** Držení těla, pohled a gesta. */
  act(dt, player) {
    const { pos, pose, time, speed, dodge } = this, want = { ...REST }, sit = smooth(0, 1, this.sit), mate = this.mate?.();
    const stride = dodge ? 1 : clamp(speed / 1.1), run = clamp(speed - 1.6), swing = Math.sin(this.phase) * (0.44 + run * 0.3) * stride, lift = Math.cos(this.phase);
    want.thighL = swing; want.thighR = -swing; want.kneeL = 0.06 + Math.max(0, lift) * 0.75 * stride; want.kneeR = 0.06 + Math.max(0, -lift) * 0.75 * stride;
    want.armL = -swing * 0.8; want.armR = swing * 0.8; want.elbowL = want.elbowR = 0.2 + stride * 0.2 + run * 0.9; want.lean = stride * 0.05 + run * 0.12;
    if (sit) {
      for (const k of ['thighL', 'thighR']) want[k] = lerp(want[k], 1.33, sit);
      for (const k of ['kneeL', 'kneeR']) want[k] = lerp(want[k], 1.33, sit);
      want.armL = want.armR = 0.42 * sit; want.elbowL = want.elbowR = 0.2 + 0.75 * sit; want.lean = sit * (1 - sit) * 1.5 - 0.06 * sit;
    }
    // pohled: na hráče, na souseda, jinak se občas rozhlédne
    const dx = player.pos.x - pos.x, dz = player.pos.z - pos.z, dist = Math.hypot(dx, dz), side = angleDiff(this.yaw, Math.atan2(dx, dz)), sees = dist < 9 && Math.abs(side) < 1.9 && Math.abs(player.pos.y - pos.y) < 4;
    want.turn = Math.sin(time * 0.31) * Math.sin(time * 0.17 + 2) * 0.6 * (1 - stride * 0.6); want.nod = this.spot?.up && this.arrived ? -this.spot.up : 0.05;
    if (mate) {
      want.turn = clamp(angleDiff(this.yaw, Math.atan2(mate.x - pos.x, mate.z - pos.z)), -1, 1);
      const talk = Math.sin(time * 0.6 + this.look.gear); // chvíli mluví, chvíli poslouchá
      if (talk > 0.1) { want.armR += 0.35 + Math.sin(time * 4.1) * 0.18; want.elbowR += 0.5 + Math.sin(time * 5.3) * 0.25; } else want.nod += Math.max(0, Math.sin(time * 3)) * 0.12;
    }
    if (sees) {
      want.turn = clamp(side, -1.15, 1.15); want.nod = clamp(-(player.pos.y + 0.3 - pos.y) / Math.max(2, dist), -0.6, 0.2);
      if (time > this.greeted && dist > 3 && !this.gesture) { this.greeted = time + 45 + this.rand() * 60; if (this.rand() < 0.45) this.gesture = { kind: 'mává', t: 1.9 }; }
    }
    if (this.stall != null && !speed) { want.armL = 0.75; want.elbowL = 0.45; want.armR = 0.75 + Math.max(0, Math.sin(time * 1.3)) * 0.25; want.elbowR = 0.45; want.lean = 0.12; }
    const g = this.gesture;
    if (g) {
      if (g.kind === 'mává') { want.armR = 0.15; want.side = 2.5 + Math.sin(time * 9) * 0.3; want.elbowR = 0.25; } else { want.armR = 2.1 + Math.sin(time * 13) * 0.22; want.elbowR = 1; }
      if ((g.t -= dt) <= 0) this.gesture = null;
    }
    this.habit?.(want, sit);
    for (const k in want) pose[k] = damp(pose[k], want[k], k === 'turn' || k === 'nod' ? 5 : stride > 0.2 && !g ? 22 : 9, dt);
    // tělo si sedne tak, aby se nižší noha dotýkala země
    const reach = (t, k) => THIGH * Math.cos(t) + SHIN * Math.cos(t - k);
    this.lift = lerp((Math.max(reach(pose.thighL, pose.kneeL), reach(pose.thighR, pose.kneeR)) * this.legs - LEG) * this.size, (this.chair?.hip ?? SEAT) - HIP * this.size, sit);
  }
}

// --- kdo ve městě žije ---
const G = GEAR, SKIN = [0xe8b48c, 0xd9a27a, 0xf0c4a0];
const look = (gear, top, bottom, hair, legs, extra = 0xffffff, skin = 0) => ({ gear, top, bottom, hair, legs, extra, skin: SKIN[skin] });
const SELLERS = [look(G.sukne | G.zastera | G.satek, 0xf0e6d2, 0x7a3040, 0x5a3a24, 0x4a3a34, 0xe8dcc0, 2), look(G.zastera | G.klobouk | G.vousy, 0x6a8a9a, 0x4a4038, 0x6a4a30, 0x4a4038, 0xc8a870, 1)];
const NEIGHBOURS = [
  [look(G.sukne | G.vlasy | G.culik, 0xb84a3a, 0x3a5068, 0xb0b0ac, 0x6a5a50, 0, 0), { size: 0.95, pace: 1 }], [look(G.klobouk | G.vousy, 0x5a6a48, 0x4a3c30, 0xc8c4bc, 0x4a3c30, 0x4a4a3a, 1), { size: 1.01, pace: 1 }],
  [look(G.vlasy, 0xd8a03a, 0x3a4660, 0x3a261a, 0x3a4660, 0, 2), { size: 0.97, pace: 1.35 }], [look(0, 0xe8e0d0, 0x5a4a3c, 0x8a5a30, 0x5a4a3c, 0, 0), { size: 1.05, pace: 1.3 }],
  [look(G.sukne | G.satek, 0x4a7a78, 0x8a6a48, 0x3a2a20, 0x4a3a34, 0xc84a40, 1), { size: 0.96, pace: 1.15 }],
];

/** Obyvatelé náměstí. Každé rand dá jiné stánky a jiný začátek. */
export function townsfolk(rand) {
  const first = Math.floor(rand() * STALLS.length), vendors = [first, (first + 1 + Math.floor(rand() * (STALLS.length - 1))) % STALLS.length], zone = townZone(vendors);
  const sellers = vendors.map((k, i) => {
    const p = new Person(SELLERS[i], rand, { size: i ? 1.03 : 0.98, pace: 0.6 }), [dx, dz, rot] = STALLS[k];
    p.stall = k; p.rot = rot; p.shift = 3;
    p.place = (u) => { const [a, c] = spin(rot, u, -0.68); return { x: TOWN.x + dx + a, z: TOWN.z + dz + c }; };
    const s = p.place(0); p.put(s.x, s.z, rot); p.base = p.pos.y;
    return p;
  });
  const people = NEIGHBOURS.map(([l, o]) => new Person(l, rand, { ...o, zone })), seats = zone.spots.filter((s) => s.seat);
  const bench = Math.floor(rand() * BENCHES.length), pair = seats.filter((s) => s.bench === bench), other = seats.filter((s) => s.bench !== bench);
  people[0].settle(pair[0]); people[1].settle(pair[1]); // dva si povídají, jeden sedí opodál, jeden nakupuje
  people[2].settle(other[Math.floor(rand() * other.length)]); people[3].settle(zone.spots.find((s) => s.kind === 'pult')); people[4].settle(zone.spots.filter((s) => s.kind === 'kašna')[Math.floor(rand() * 4)]);
  return { zone, sellers, people };
}
/** Prodavač se drží za pultem: jde k zákazníkovi, jinak přechází a občas na někoho zavolá. */
export function mind(seller, zone, dt, player) {
  const buyer = zone.spots.find((s) => s.stall === seller.stall && s.who?.arrived);
  if (buyer) seller.u = buyer.u * 0.8;
  else if ((seller.shift -= dt) < 0) { seller.shift = 5 + seller.rand() * 9; seller.u = (seller.rand() - 0.5) * 2; if (seller.rand() < 0.25) seller.gesture = { kind: 'mává', t: 1.6 }; }
  const p = seller.place(seller.u), { pos } = seller, d = Math.hypot(p.x - pos.x, p.z - pos.z), step = Math.min(d, 0.7 * dt);
  if (d > 0.01) { pos.x += (p.x - pos.x) / d * step; pos.z += (p.z - pos.z) / d * step; seller.phase += step * 7; }
  seller.update(dt, player, { face: seller.rot }); seller.lift += 0.14; // za pultem je stupínek
  seller.speed = d > 0.05 ? 0.45 : 0;
}

/** Okruhy chodců od středu města: jeden zadními uličkami přes náměstíčko, druhý Hradní ulicí a zpátky Rybniční. */
export const ROUTES = [
  [[-20, -31], [-20, -56], [42, -56], [45, -52], [49, -52.2], [52.2, -49], [52, -46], [56, -42], [56, 42], [42, 56], [-34, 56], [-46, 51], [-35, 44], [-24, 32], [-31, 20], [-31, -20], [-20, -31]],
  [[-31, -20], [-41, -30], [-55, -39], [-56, -32], [-56, 53], [-46, 51], [-35, 44], [-24, 32], [-31, 20], [-31, -20]],
].map((p) => evenly(p.map(([x, z]) => [TOWN.x + x, TOWN.z + z]), 3));
/** Chodci v ulicích: drží se kraje dlažby a občas se zastaví. */
const WALKERS = [
  [look(G.sukne | G.satek | G.zastera, 0x8a5a6a, 0x3f4a3a, 0x6a4a30, 0x4a3a34, 0xe0d4b8, 2), { size: 0.97, pace: 1.05 }], [look(G.klobouk, 0x8a6a40, 0x3a3a44, 0x4a3020, 0x3a3a44, 0x5a4632, 1), { size: 1.04, pace: 1.3 }],
  [look(G.vlasy | G.culik | G.sukne, 0x5a7fa0, 0xc8a860, 0x7a4a24, 0x6a5a50, 0, 0), { size: 0.94, pace: 1.2 }], [look(G.vousy, 0x9a4a38, 0x4a4438, 0x8a8a84, 0x4a4438, 0, 0), { size: 1.02, pace: 0.95 }],
];
export class Walker extends Person {
  constructor(l, rand, options, k) {
    super(l, rand, options);
    const ring = ROUTES[k >> 1], way = k % 2 ? 1 : -1, side = 0.8 + rand() * 0.5, step = 2;
    this.loop = ring.filter((_, i) => i % step === 0).map((p, i) => { const a = ring[Math.max(0, i * step - 1)], b = ring[Math.min(ring.length - 1, i * step + 1)], l2 = Math.hypot(b.x - a.x, b.z - a.z); return { x: p.x + (b.z - a.z) / l2 * side * way, z: p.z - (b.x - a.x) / l2 * side * way }; });
    if (way < 0) this.loop.reverse();
    this.next = Math.floor((k + rand()) / WALKERS.length * this.loop.length) % this.loop.length; this.pause = 0; this.leg = 20 + rand() * 40;
    const p = this.loop[this.next]; this.put(p.x, p.z);
  }
  tour(dt, player) {
    if (this.pause > 0) { this.pause -= dt; this.update(dt, player); return; }
    if ((this.leg -= dt) < 0) { this.leg = 25 + this.rand() * 50; this.pause = 4 + this.rand() * 7; }
    const goal = this.loop[this.next];
    if (Math.hypot(goal.x - this.pos.x, goal.z - this.pos.z) < 1) this.next = (this.next + 1) % this.loop.length;
    this.update(dt, player, { goal: this.loop[this.next] });
  }
}

export function createPeople(scene, { seed = Math.random() * 2 ** 32, barricades = [] } = {}) {
  const rand = rng(seed), town = townsfolk(rand), castle = castleZone(), zones = { mesto: town.zone, hrad: castle, zastavka: stationZone() };
  const groups = PARTIES.map((party) => new Group(party.map(([l, o]) => new Person(look(...l), rand, o)), zones, rand, barricades));
  for (const party of LOCALS) groups.push(new Locals(party.map(([l, o]) => new Person(look(...l), rand, o)), zones, rand, barricades));
  let calls = 0;
  const walkers = WALKERS.map(([l, o], k) => new Walker(l, rand, o, k));
  const kids = CHILDREN.map(([l, o]) => new Person(look(...l), rand, { ...o, kid: true })), minder = new Person(look(...MINDER[0]), rand, MINDER[1]);
  const gardeners = GARDENERS.map(([l, o]) => new Person(look(...l), rand, o)), children = new Children(kids, minder, gardeners, rand);
  const everyone = [...town.sellers, ...town.people, ...walkers, ...groups.flatMap((g) => g.members), ...kids, minder, ...gardeners];
  // kdo sedí vedle druhého nebo s ním stojí u pultu, dívá se na něj
  for (const p of everyone) p.mate ??= () => {
    if (p.stall != null) return town.zone.spots.find((s) => s.stall === p.stall && s.who?.arrived)?.who.pos;
    if (!p.arrived || !p.spot) return null;
    if (p.spot.kind === 'pult') return town.sellers.find((s) => s.stall === p.spot.stall)?.pos;
    return p.spot.seat ? p.zone.spots.find((s) => s !== p.spot && s.bench === p.spot.bench && s.who?.seated)?.who.pos : null;
  };
  const folk = createFolk(scene, everyone.length), m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(0, 0, 0, 'YXZ'), at = new THREE.Vector3(), size = new THREE.Vector3();
  return {
    town, groups, walkers, children, everyone, zones, mesh: folk.mesh,
    /** train může chybět, pak se na zastávce jen chvíli posedí. */
    update(dt, player, train) {
      const busy = Math.hypot(player.pos.x - TOWN.x, player.pos.z - TOWN.z) < NEAR;
      if (busy) { for (const s of town.sellers) mind(s, town.zone, dt, player); for (const p of town.people) { p.stroll(dt); p.update(dt, player); } for (const w of walkers) w.tour(dt, player); }
      children.update(dt, player, busy);
      if (train && train.calls !== calls) { // někdo z těch, co odjeli, se občas vrátí
        calls = train.calls;
        groups.filter((g) => g.gone && rand() < 0.5)[0]?.alight(train, player);
      }
      for (const g of groups) g.update(dt, player, train);
      if (train) train.keep = groups.some((g) => g.ride);
      let n = 0;
      const draw = (p) => {
        if (p.hidden) return;
        if (Math.hypot(p.pos.x - player.pos.x, p.pos.z - player.pos.z) > SEEN) return;
        folk.set(n++, m.compose(at.set(p.pos.x, p.pos.y + p.lift, p.pos.z), q.setFromEuler(e.set(0, p.yaw, 0)), size.setScalar(p.size)), p);
      };
      if (busy) { town.sellers.forEach(draw); town.people.forEach(draw); walkers.forEach(draw); children.out.forEach(draw); }
      for (const g of groups) if (g.awake) g.members.forEach(draw);
      folk.show(n);
    },
  };
}
