// Děti z městečka: parta, která je pokaždé jinde. V sadu jedí jablka, na dvorku se honí kolem stromu nebo si sednou, občas na ně někdo dohlíží.
import { COURT, TOWN, heightAt } from './terrain.js';
import { LADDER, TOWN_PLAN } from './town.js';
import { addSolid } from './solids.js';
import { GEAR, KID } from './folk.js';
import { Zone, footAt, spin } from './people.js';
import { angleDiff, clamp, lerp, smooth } from './utils.js';

const G = GEAR, BARE = [0xe8b48c, 0xd9a27a, 0xf0c4a0];
/** Vzhled jako u look() v people.js: doplňky, vršek, spodek, vlasy, nohy, barva doplňku, pleť. */
export const CHILDREN = [
  [[G.kratasy, 0xc8452f, 0x3a4a66, 0x7a4a24, BARE[0], 0, 0], { size: 0.71, pace: 1.35 }],
  [[G.vlasy | G.culik, 0xf0e2c4, 0x4a7a9a, 0xb8803a, 0x4a7a9a, 0, 2], { size: 0.67, pace: 1.25 }],
  [[G.ksiltovka, 0x6f8f4a, 0x5a4636, 0x3a261a, 0x5a4636, 0xb8452f, 1], { size: 0.77, pace: 1.4 }],
  [[G.vlasy | G.kratasy, 0xd9a03a, 0x9a4a5a, 0x4a2e1c, BARE[0], 0, 0], { size: 0.75, pace: 1.3 }],
  [[G.kratasy, 0x5a8aa8, 0x8a6a44, 0xd0a860, BARE[2], 0, 2], { size: 0.62, pace: 1.2 }],
];
export const MINDER = [[G.sukne | G.vlasy | G.culik, 0x8a9a6a, 0x5a4a5a, 0xa8a49c, 0x6a5a50, 0, 0], { size: 0.96, pace: 1 }];

/** Kolik dětí je v sadu a kolik na dvorku. Ostatní jsou zrovna doma. */
const PLANS = [[3, 0], [2, 0], [0, 2], [0, 3], [1, 2], [2, 2], [3, 2], [2, 3], [1, 3]];
export const RING = 2.15; // poloměr honičky kolem stromu
const LAP = 0.095; // jak vysoko má dítě kyčle, když sedí na zemi

const at = (dx, dz) => ({ x: TOWN.x + dx, z: TOWN.z + dz });
const rel = (o, u, v, rot = o.rot) => { const [a, c] = spin(rot, u, v); return { x: o.x + a, z: o.z + c }; };
const drop = (a, b) => heightAt(b.x, b.z) - heightAt(a.x, a.z);
const body = (p, tall) => addSolid({ x: p.x, z: p.z, r: 0.28, top: heightAt(p.x, p.z) + tall, noStand: true, tree: true, off: true });
/** Místo na zemi zády ke kmeni o poloměru r. */
function lawn(tree, r, face, kind) {
  const spot = { ...rel(tree, 0, r + 0.75, face), face, kind }, seat = rel(tree, 0, r + 0.16, face);
  return { ...spot, seat, solid: body(seat, 1.3), hip: LAP + drop(spot, seat), ground: true };
}

function orchardZone() {
  const { tree, rot, top, foot, lean, rungs, stand, baskets } = LADDER, trees = TOWN_PLAN.orchard, spots = [];
  const base = rel(tree, 0, 1.6, rot);
  // na žebříku: pravá noha na příčce stand, levá o jednu výš
  const depth = (k) => foot - (foot - lean) * k / rungs, seat = rel(tree, 0, depth(stand) + 0.17, rot);
  spots.push({ ...base, face: rot + Math.PI, kind: 'žebřík', far: true, seat, rung: top * stand / rungs + drop(base, tree) + 0.02, step: top / rungs, slope: (foot - lean) / rungs });
  for (const [u, v, bu, bv] of [[1.15, 2.05, 0.95, 1.2], [-1.05, 2.25, -0.8, 1.45], [2.2, 0.75, 1.4, 0.75]]) {
    const p = rel(tree, u, v, rot), b = rel(tree, bu, bv, rot);
    spots.push({ ...p, face: Math.atan2(b.x - p.x, b.z - p.z), kind: 'košík' });
  }
  for (const [k, turn] of [[0, 0.5], [4, -0.4], [13, 0.2]]) { const t = trees[k]; spots.push(lawn(t, 0.24 * t.s, Math.atan2(base.x - t.x, base.z - t.z) + turn, 'tráva')); }
  spots.push(lawn(tree, 0.24 * tree.s, rot + 2.3, 'tráva'));
  const crates = baskets.map(([u, v]) => rel(tree, u, v, rot));
  return new Zone(TOWN, [-15, 9, -95, -70], base, spots, (dx, dz) => crates.every((c) => Math.hypot(TOWN.x + dx - c.x, TOWN.z + dz - c.z) > 0.5));
}

function courtZone() {
  const { tree, table } = COURT, bench = TOWN_PLAN.seat, spots = [];
  for (const [u, s] of [[-0.8, -1], [0.7, -1], [0.9, 1]]) { // děti na lavici zády ke stolu
    const seat = rel(table, u, s * 0.86);
    spots.push({ ...rel(table, u, s * 1.55), face: table.rot + (s > 0 ? 0 : Math.PI), kind: 'stůl', seat, hip: 0.57 });
  }
  { const seat = rel(bench, 0.5, 0.02); spots.push({ ...rel(bench, 0.5, 0.8), face: bench.rot, kind: 'zeď', seat, solid: body(seat, 1.6), hip: 0.57 }); }
  for (const a of [2.4, 4.4, 5.9]) spots.push(lawn(tree, 0.38 * tree.s, a, 'strom'));
  // dospělý: u stolu čelem k dětem, nebo na lavičce u zdi
  for (const u of [-0.45, 0.35]) spots.push({ ...rel(table, u, 1.55), face: table.rot + Math.PI, kind: 'dohled', far: true, seat: rel(table, u, 0.84), hip: 0.6, desk: true });
  { const seat = rel(bench, -0.45, 0.02); spots.push({ ...rel(bench, -0.45, 0.8), face: bench.rot, kind: 'dohled', far: true, seat, solid: body(seat, 1.9), hip: 0.6 }); }
  return new Zone(TOWN, [-51, -31, -67, -48], { x: tree.x - RING, z: tree.z }, spots);
}

/** Honička kolem stromu na dvorku. Kdo je chycený, honí, a běží se na druhou stranu. */
class Chase {
  constructor(kids, rand, placed) {
    Object.assign(this, { kids, rand, hunter: 0, dir: rand() < 0.5 ? 1 : -1, time: 25 + rand() * 35, stop: 0, running: placed, catches: 0 });
    const turn = rand() * 6.28;
    kids.forEach((p, i) => {
      const a = turn + i * 2.6, s = this.spot(a);
      if (placed) { p.release(); p.chair = null; p.sit = 0; p.way = []; p.put(s.x, s.z, a + this.dir * Math.PI / 2); } else p.leave(s);
    });
  }
  spot(a, r = RING) { return { x: COURT.tree.x + Math.sin(a) * r, z: COURT.tree.z + Math.cos(a) * r }; }
  update(dt, player) {
    if (!this.running) { for (const p of this.kids) p.update(dt, player); this.running = this.kids.every((p) => !p.way.length && !p.chair); return true; }
    const { tree } = COURT, angle = (p) => Math.atan2(p.x - tree.x, p.z - tree.z), pr = Math.hypot(player.pos.x - tree.x, player.pos.z - tree.z);
    this.time -= dt; this.stop -= dt;
    this.kids.forEach((p, i) => {
      const hunts = i === this.hunter;
      if (hunts && this.stop > 0) { p.update(dt, player); return; }
      const wave = Math.sin(p.time * 0.7 + i * 2), goal = this.spot(angle(p.pos) + this.dir * 0.5, RING + wave * 0.25);
      // hráče v cestě oběhnou z druhé strany
      if (Math.hypot(goal.x - player.pos.x, goal.z - player.pos.z) < 1.5) Object.assign(goal, this.spot(angle(p.pos) + this.dir * 0.5, pr > RING ? RING - 0.9 : RING + 0.6));
      p.update(dt, player, { goal, pace: (hunts ? 2.75 : 2.4) + wave * 0.2 });
    });
    const [a, b] = this.kids;
    if (this.stop <= 0 && Math.hypot(a.pos.x - b.pos.x, a.pos.z - b.pos.z) < 0.75) { this.hunter = 1 - this.hunter; this.dir = -this.dir; this.stop = 1.3; this.catches++; }
    return this.time > 0;
  }
}

export class Children {
  constructor(kids, minder, rand) {
    Object.assign(this, { kids, minder, rand, orchard: orchardZone(), court: courtZone(), out: [], chase: null, idle: 0, visited: false, plan: null });
    for (const p of [...kids, minder]) {
      p.apple = 0; p.habit = (want, sit) => this.habit(p, want, sit);
      p.mate = () => (p === minder || !p.arrived || p.chair?.kind === 'žebřík' ? null : this.friend(p));
    }
    this.shuffle();
  }
  /** Kdo stojí nebo sedí poblízku, s tím si povídá. */
  friend(p) { return this.out.find((o) => o !== p && o.arrived && o.zone === p.zone && Math.hypot(o.pos.x - p.pos.x, o.pos.z - p.pos.z) < 3)?.pos; }
  give(p, time) { p.apple = time; p.look.gear |= G.jablko; }
  /** Nové rozmístění. Volá se, jen když se hráč nedívá. */
  shuffle() {
    const { rand, kids, minder, orchard, court } = this, pick = (list) => list[Math.floor(rand() * list.length)];
    for (const p of [...kids, minder]) { p.release(); p.chair = null; p.gesture = null; p.apple = 0; p.look.gear &= ~G.jablko; }
    for (const z of [orchard, court]) for (const s of z.spots) if (s.solid) s.solid.off = true;
    this.plan = pick(PLANS.filter((p) => p !== this.plan)); this.chase = null; this.idle = 15 + rand() * 45;
    const order = kids.map((p) => [rand(), p]).sort((a, b) => a[0] - b[0]).map(([, p]) => p), [n, m] = this.plan;
    const inOrchard = order.slice(0, n), inCourt = order.slice(n, n + m);
    inOrchard.forEach((p, i) => {
      p.zone = orchard;
      p.settle(i === 0 && rand() < 0.6 ? orchard.spots[0] : p.choose());
      if (p.spot.kind !== 'žebřík') this.give(p, 15 + rand() * 45);
    });
    for (const p of inCourt) p.zone = court;
    const playing = rand() < 0.65 ? inCourt.slice(0, 2) : [];
    if (playing.length) this.chase = new Chase(playing, rand, true);
    for (const p of inCourt.slice(playing.length)) { p.settle(p.choose()); if (rand() < 0.3) this.give(p, 15 + rand() * 40); }
    this.out = [...inOrchard, ...inCourt];
    if (m && rand() < 0.65) { minder.zone = court; minder.settle(pick(court.spots.filter((s) => s.kind === 'dohled'))); this.out.push(minder); }
  }
  /** Hráč je dost daleko, nebo je od dětí oddělený domy. */
  unseen({ pos }) {
    const d = Math.min(...[at(-8.5, -81.5), COURT.tree].map((p) => Math.hypot(pos.x - p.x, pos.z - p.z)));
    return d > 85 || (d > 55 && pos.z > TOWN.z - 40);
  }
  update(dt, player, busy) {
    if (!this.unseen(player)) this.visited = true;
    else if (this.visited) { this.visited = false; this.shuffle(); }
    if (!busy) return;
    const { chase } = this;
    if (chase && !chase.update(dt, player)) { this.chase = null; this.idle = 25 + this.rand() * 50; for (const p of chase.kids) p.wait = 1.5 + this.rand() * 2; }
    for (const p of this.out) {
      if (chase?.kids.includes(p)) continue;
      if (!p.spot?.far) p.stroll(dt); // z žebříku a od stolu se odchází, až když se hráč nedívá
      p.update(dt, player);
      if (p.arrived && p.spot?.kind === 'košík' && !p.apple) this.give(p, 30 + this.rand() * 40);
      if (p.apple && p.arrived && (p.apple -= dt) <= 0) { p.apple = 0; p.look.gear &= ~G.jablko; }
    }
    if (!this.chase && (this.idle -= dt) < 0) {
      const free = this.out.filter((p) => p !== this.minder && p.zone === this.court && !p.apple);
      this.idle = 20 + this.rand() * 40;
      if (free.length > 1) { const k = Math.floor(this.rand() * free.length); this.chase = new Chase([free[k], free[(k + 1) % free.length]], this.rand, false); }
    }
  }
  /** Držení těla navíc: žebřík, sezení na zemi, houpání nohama a kousání do jablka. */
  habit(p, want, sit) {
    const { chair, time } = p, mix = (o) => { for (const k in o) want[k] = lerp(want[k], o[k], sit); };
    if (chair?.kind === 'žebřík') {
      const s = p.size, down = (0.9 * KID.leg - 0.05) * s, reach = smooth(-0.3, 0.5, Math.sin(time * 0.7)); // chvíli se natahuje, chvíli otrhává
      chair.hip = chair.rung + down;
      const [tr, kr] = footAt(0.1 / s, down / s, KID.leg), [tl, kl] = footAt((0.1 + chair.slope) / s, (down - chair.step) / s, KID.leg);
      p.gesture = null;
      mix({ thighR: tr, kneeR: kr, thighL: tl, kneeL: kl, armL: 1.45, elbowL: 0.35, armR: 2.2 + reach * 0.65, elbowR: 0.75 - reach * 0.55 + Math.sin(time * 5) * 0.06 * reach, side: 0.12, lean: 0.1, nod: -0.25 - reach * 0.25, turn: clamp(want.turn, -0.5, 0.5) - reach * 0.2 });
      return;
    }
    if (chair?.ground) {
      const up = !(p.look.gear & G.vlasy), [t, k] = footAt(0.36, LAP / p.size + 0.03, KID.leg); // kluci mají jedno koleno nahoru
      mix({ thighL: 1.5, kneeL: 0.06, thighR: up ? t : 1.46, kneeR: up ? k : 0.12, armL: 0.35, elbowL: 0.5, armR: 0.5, elbowR: 0.8, lean: -0.1 });
    } else if (p.kid && chair) mix({ kneeL: 1.15 + Math.sin(time * 3.1) * 0.35, kneeR: 1.15 - Math.sin(time * 3.1) * 0.35 });
    if (chair?.desk) mix({ armL: 0.5, elbowL: 1.05, armR: 0.55, elbowR: 1.0 });
    if (p === this.minder) { // dívá se na nejbližší dítě na dvorku
      const near = this.out.find((o) => o !== p && o.zone === p.zone);
      if (near) want.turn = clamp(angleDiff(p.yaw, Math.atan2(near.pos.x - p.pos.x, near.pos.z - p.pos.z)), -1, 1);
    }
    if (p.apple && !p.gesture && !p.dodge) {
      const bite = p.arrived ? smooth(0.35, 0.75, Math.sin(time * 0.9)) : 0;
      want.armR = lerp(0.35, 1.43, bite); want.elbowR = lerp(1.15, 1.63, bite) + Math.sin(time * 9) * 0.03 * bite; want.side = lerp(0.12, 0.95, bite);
      if (bite) { want.turn *= 1 - bite * 0.8; want.nod = lerp(want.nod, 0.1, bite); }
    }
  }
}
