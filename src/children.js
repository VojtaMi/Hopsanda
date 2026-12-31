// Děti a sousedé kolem domů, pokaždé jinde. Děti jedí v sadu jablka, na dvorku a v zahradách se honí nebo si sednou. Dospělí věší prádlo, starají se o záhony a nabírají vodu.
import { COURT, TOWN, WORKYARD, heightAt } from './terrain.js';
import { FLOWERPOT, LADDER, TOWN_PLAN } from './town.js';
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

/** Lidé od domů. Kdo z nich věší prádlo, kdo je u záhonu a kdo u pumpy, se losuje. */
export const GARDENERS = [
  [[G.sukne | G.satek, 0x7a5a78, 0x5a6a4a, 0x5a3a24, 0x4a3a34, 0xe0c890, 0], { size: 0.97, pace: 1 }],
  [[G.klobouk | G.vousy, 0x9a8a5a, 0x4a5266, 0xa8a49c, 0x4a5266, 0xc8a870, 1], { size: 1.02, pace: 0.95 }],
  [[G.vlasy, 0xb86a4a, 0x4a4a42, 0x3a2418, 0x4a4a42, 0, 2], { size: 0.98, pace: 1.15 }],
];

/** Kolik dětí je v sadu, na dvorku a v zahradě za domem. Ostatní jsou zrovna doma. */
const PLANS = [[3, 0, 0], [2, 0, 2], [3, 0, 2], [0, 3, 0], [0, 2, 2], [0, 3, 2], [1, 2, 0], [1, 2, 2], [2, 2, 0], [3, 2, 0], [2, 3, 0], [0, 0, 2]];
export const RING = 2.15; // poloměr honičky kolem stromu
const OAK = { x: COURT.tree.x, z: COURT.tree.z, r: RING };
const LAP = 0.095; // jak vysoko má dítě kyčle, když sedí na zemi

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

/** Zahrada za domem: záhony a prádlo pro dospělé, tráva pro děti. ring je volný okruh kolem stromu na honičku. */
function gardenZone(yard) {
  const { x, z, rot, hw, hd } = yard, spots = [], cos = Math.cos(rot), sin = Math.sin(rot);
  const has = (o, m = 0) => { const dx = o.x - x, dz = o.z - z; return Math.abs(dx * cos - dz * sin) < hw - m && Math.abs(dx * sin + dz * cos) < hd - m; };
  const beds = TOWN_PLAN.beds.filter((o) => has(o)), R = Math.ceil(Math.hypot(hw, hd));
  const onBed = (p) => beds.some((b) => { const dx = p.x - b.x, dz = p.z - b.z, c = Math.cos(b.rot), s = Math.sin(b.rot); return Math.abs(dx * c - dz * s) < b.w / 2 + 0.1 && Math.abs(dx * s + dz * c) < b.d / 2 + 0.12; });
  const entry = { x, z }, zone = new Zone({ x: Math.round(x), z: Math.round(z) }, [-R, R, -R, R], entry, spots, (dx, dz) => { const p = { x: Math.round(x) + dx, z: Math.round(z) + dz }; return has(p, 0.35) && !onBed(p); });
  const ok = (...list) => list.every((p) => zone.isFree(p.x, p.z, 0.3)), look = (p, o) => Math.atan2(o.x - p.x, o.z - p.z);
  for (const b of beds) {
    const list = [0.5, -0.5, 0].flatMap((u) => [1, -1].map((s) => ({ ...rel(b, u, s * (b.d / 2 + 0.44)), face: look(rel(b, u, s), rel(b, u, 0)), kind: 'záhon', kids: false })));
    const p = list.find((q) => ok(q)); if (p) spots.push(p);
  }
  for (const l of TOWN_PLAN.lines) if (l.half && has(l)) {
    // koš leží na straně 1 u konce šňůry, k němu se otáčí podél ní
    const v = l.half - 0.9, list = [1, -1].map((s) => { const face = look(rel(l, s, v, l.along), rel(l, 0, v, l.along)); return { ...rel(l, s * 0.55, v, l.along), face, front: face, side: l.along, kind: 'prádlo', kids: false }; });
    const p = list.find((q) => ok(q)); if (p) spots.push(p);
  }
  // dvě děti proti sobě v trávě
  search: for (const v of [0, -1, 1, -2, 2, -3, 3]) for (const u of [0, -0.8, 0.8, -1.5, 1.5]) {
    const pair = [-1, 1].map((s) => ({ ...rel(yard, u + s * 0.4, v), face: rot - s * Math.PI / 2, seat: rel(yard, u + s * 0.95, v) }));
    if (!pair.every((p) => ok(p, p.seat))) continue;
    for (const p of pair) spots.push({ ...p, kind: 'hřiště', kids: true, solid: body(p.seat, 1.3), hip: LAP + drop(p, p.seat), ground: true });
    break search;
  }
  zone.ring = null;
  for (const t of TOWN_PLAN.trees) if (has(t)) for (const r of [1.7, 1.5, 1.35]) {
    const around = Array.from({ length: 40 }, (_, i) => i * 0.157).every((a) => ok(...[r - 0.4, r, r + 0.2].map((q) => ({ x: t.x + Math.sin(a) * q, z: t.z + Math.cos(a) * q }))));
    if (around) { zone.ring = { x: t.x, z: t.z, r, tight: true }; break; }
  }
  zone.side = Math.abs(x - TOWN.x) > Math.abs(z - TOWN.z) ? (x < TOWN.x ? 'západ' : 'východ') : z > TOWN.z ? 'jih' : 'sever';
  return zone;
}
/** Kout u pumpy: nabírá se z koryta a zalévá truhlík. */
function pumpZone() {
  const p = WORKYARD.pump, pot = FLOWERPOT, a = Math.atan2(p.x + 1.8 - pot.x, p.z + 1 - pot.z), by = rel(pot, 0, 1.62, a);
  const spots = [{ x: p.x + 1.8, z: p.z + 0.92, face: Math.PI, kind: 'pumpa' }, { ...by, face: a + Math.PI, kind: 'květiny' }];
  return new Zone(TOWN, [-36, -22, -43, -29], { x: p.x + 1.8, z: p.z + 1.6 }, spots);
}

/** Honička kolem stromu. Kdo je chycený, honí, a běží se na druhou stranu. ring: střed a poloměr r, tight je malý okruh v zahradě. */
class Chase {
  constructor(kids, rand, placed, ring) {
    Object.assign(this, { kids, rand, ring, hunter: 0, dir: rand() < 0.5 ? 1 : -1, time: 25 + rand() * 35, stop: 0, running: placed, catches: 0 });
    const turn = rand() * 6.28;
    kids.forEach((p, i) => {
      const a = turn + i * 2.6, s = this.spot(a);
      if (placed) { p.release(); p.chair = null; p.sit = 0; p.way = []; p.put(s.x, s.z, a + this.dir * Math.PI / 2); } else p.leave(s);
    });
  }
  spot(a, r = this.ring.r) { return { x: this.ring.x + Math.sin(a) * r, z: this.ring.z + Math.cos(a) * r }; }
  update(dt, player) {
    if (!this.running) { for (const p of this.kids) p.update(dt, player); this.running = this.kids.every((p) => !p.way.length && !p.chair); return true; }
    const { ring } = this, { r, tight } = ring, angle = (p) => Math.atan2(p.x - ring.x, p.z - ring.z), pr = Math.hypot(player.pos.x - ring.x, player.pos.z - ring.z);
    this.time -= dt; this.stop -= dt;
    this.kids.forEach((p, i) => {
      const hunts = i === this.hunter;
      if (hunts && this.stop > 0) { p.update(dt, player); return; }
      const wave = Math.sin(p.time * 0.7 + i * 2), a = angle(p.pos) + this.dir * 0.5, goal = this.spot(a, r + wave * (tight ? 0.08 : 0.25));
      // hráče v cestě oběhnou z druhé strany
      if (Math.hypot(goal.x - player.pos.x, goal.z - player.pos.z) < 1.5) Object.assign(goal, this.spot(a, pr > r ? r - (tight ? 0.4 : 0.9) : r + (tight ? 0.2 : 0.6)));
      p.update(dt, player, { goal, pace: ((hunts ? 2.75 : 2.4) + wave * 0.2) * (tight ? 0.8 : 1) });
    });
    const [a, b] = this.kids;
    if (this.stop <= 0 && Math.hypot(a.pos.x - b.pos.x, a.pos.z - b.pos.z) < 0.75) { this.hunter = 1 - this.hunter; this.dir = -this.dir; this.stop = 1.3; this.catches++; }
    return this.time > 0;
  }
}

/** Děti a sousedé kolem domů. out jsou ti, kdo jsou zrovna venku. */
export class Children {
  constructor(kids, minder, gardeners, rand) {
    Object.assign(this, { kids, minder, gardeners, rand, orchard: orchardZone(), court: courtZone(), pump: pumpZone(), gardens: TOWN_PLAN.yards.map(gardenZone), out: [], chase: null, romp: null, idle: 0, visited: false, plan: null });
    this.gardens = this.gardens.filter((z) => z.spots.length && Math.max(Math.abs(z.entry.x - TOWN.x), Math.abs(z.entry.z - TOWN.z)) > 60); // jen zahrady na kraji města
    for (const p of [...kids, minder, ...gardeners]) {
      p.apple = 0; p.habit = (want, sit) => this.habit(p, want, sit);
      p.mate = () => (!p.kid || !p.arrived || p.chair?.kind === 'žebřík' ? null : this.friend(p));
    }
    this.shuffle();
  }
  /** Kdo stojí nebo sedí poblízku, s tím si povídá. */
  friend(p) { return this.out.find((o) => o !== p && o.arrived && o.zone === p.zone && Math.hypot(o.pos.x - p.pos.x, o.pos.z - p.pos.z) < 3)?.pos; }
  give(p, time) { p.apple = time; p.look.gear |= G.jablko; }
  mix(list) { return list.map((p) => [this.rand(), p]).sort((a, b) => a[0] - b[0]).map(([, p]) => p); }
  /** Nové rozmístění. Volá se, jen když se hráč nedívá. */
  shuffle() {
    const { rand, kids, minder, gardeners, orchard, court, pump, gardens } = this, pick = (list) => list[Math.floor(rand() * list.length)];
    for (const p of [...kids, minder, ...gardeners]) { p.release(); p.chair = null; p.sit = 0; p.way = []; p.gesture = null; p.apple = 0; p.look.gear &= ~(G.jablko | G.konev | G.kbelik); }
    for (const z of [orchard, court, ...gardens]) for (const s of z.spots) if (s.solid) s.solid.off = true;
    this.plan = pick(PLANS.filter((p) => p !== this.plan)); this.chase = this.romp = null; this.idle = 15 + rand() * 45;
    const order = this.mix(kids), [n, m, g] = this.plan, inOrchard = order.slice(0, n), inCourt = order.slice(n, n + m), inGarden = order.slice(n + m, n + m + g);
    inOrchard.forEach((p, i) => {
      p.zone = orchard;
      p.settle(i === 0 && rand() < 0.6 ? orchard.spots[0] : p.choose());
      if (p.spot.kind !== 'žebřík') this.give(p, 15 + rand() * 45);
    });
    for (const p of inCourt) p.zone = court;
    const playing = rand() < 0.65 ? inCourt.slice(0, 2) : [];
    if (playing.length > 1) this.chase = new Chase(playing, rand, true, OAK);
    for (const p of inCourt) if (!this.chase?.kids.includes(p)) { p.settle(p.choose()); if (rand() < 0.3) this.give(p, 15 + rand() * 40); }
    this.out = [...inOrchard, ...inCourt];
    if (m && rand() < 0.65) { minder.zone = court; minder.settle(pick(court.spots.filter((s) => s.kind === 'dohled'))); this.out.push(minder); }

    // zahrady: na každé straně města je nejvýš jedna obsazená, pokaždé jiná
    const sides = this.mix(['západ', 'jih', 'východ']), helpers = this.mix(gardeners), free = (kind, test = () => true) => {
      const fits = gardens.filter((z) => sides.includes(z.side) && test(z) && z.spots.some((s) => s.kind === kind));
      // šňůr je málo, proto se losuje ze všech, jinak nejdřív strana a pak zahrada
      const zone = pick(kind === 'prádlo' ? fits : fits.filter((z) => z.side === sides.find((side) => fits.some((o) => o.side === side))));
      if (zone) sides.splice(sides.indexOf(zone.side), 1);
      return zone;
    };
    for (const kind of ['prádlo', 'záhon']) {
      const p = helpers.pop(), zone = rand() < 0.88 ? free(kind) : null;
      if (!zone) continue;
      p.zone = zone; p.settle(pick(zone.spots.filter((s) => s.kind === kind))); this.out.push(p);
      if (kind === 'záhon' && rand() < 0.5) p.look.gear |= G.konev;
    }
    if (rand() < 0.65) { const p = helpers.pop(); p.zone = pump; p.settle(pick(pump.spots)); p.look.gear |= G.kbelik; this.out.push(p); }
    if (g) {
      const wild = rand() < 0.5, zone = (wild && free('hřiště', (z) => z.ring)) || free('hřiště');
      for (const p of inGarden) p.zone = zone;
      if (wild && zone.ring) this.romp = new Chase(inGarden, rand, true, zone.ring);
      else for (const p of inGarden) p.settle(zone.spots.find((s) => s.kind === 'hřiště' && !s.who));
      this.out.push(...inGarden);
    }
  }
  /** Hráč je ode všech dost daleko, nebo ho od nich dělí domy kolem náměstí. */
  unseen({ pos }) {
    const inside = Math.abs(pos.x - TOWN.x) < 32 && Math.abs(pos.z - TOWN.z) < 28, places = [LADDER.tree, COURT.tree, WORKYARD.pump, ...this.out.map((p) => p.pos)];
    return places.every((p) => Math.hypot(pos.x - p.x, pos.z - p.z) > (inside ? 42 : 110));
  }
  update(dt, player, busy) {
    if (!this.unseen(player)) this.visited = true;
    else if (this.visited) { this.visited = false; this.shuffle(); }
    if (!busy) return;
    const { chase, romp } = this, tired = (game) => { for (const p of game.kids) p.wait = 1.5 + this.rand() * 2; };
    if (chase && !chase.update(dt, player)) { this.chase = null; this.idle = 25 + this.rand() * 50; tired(chase); }
    if (romp && !romp.update(dt, player)) { this.romp = null; tired(romp); }
    for (const p of this.out) {
      if (chase?.kids.includes(p) || romp?.kids.includes(p)) continue;
      if (!p.spot?.far) p.stroll(dt); // z žebříku a od stolu se odchází, až když se hráč nedívá
      p.update(dt, player);
      if (p.arrived && p.spot?.kind === 'košík' && !p.apple) this.give(p, 30 + this.rand() * 40);
      if (p.arrived && p.spot?.kind === 'prádlo') p.look.gear &= ~G.konev;
      if (p.apple && p.arrived && (p.apple -= dt) <= 0) { p.apple = 0; p.look.gear &= ~G.jablko; }
    }
    if (!this.chase && (this.idle -= dt) < 0) {
      const free = this.out.filter((p) => p.kid && p.zone === this.court && !p.apple);
      this.idle = 20 + this.rand() * 40;
      if (free.length > 1) { const k = Math.floor(this.rand() * free.length); this.chase = new Chase([free[k], free[(k + 1) % free.length]], this.rand, false, OAK); }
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
    if (chair?.kind === 'hřiště') { // hrají si s něčím v trávě mezi sebou
      const l = Math.sin(time * 2.3) * 0.25, q = Math.sin(time * 1.7 + 1) * 0.25; mix({ armL: 0.95 + l, elbowL: 0.35, armR: 0.95 + q, elbowR: 0.35, lean: 0.22, nod: 0.3 });
    }
    if (!p.kid && !chair && p !== this.minder) this.work(p, want);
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
  /** Práce u domu: věšení, plení, zalévání a nabírání vody. Ruka v předklonu visí dolů, když má stejný úhel jako předklon. */
  work(p, want) {
    const { time } = p, { gear } = p.look, busy = p.arrived && !p.gesture && !p.dodge && p.speed < 0.2, kind = busy ? p.spot?.kind : null;
    const stoop = (k, lean, reach) => { // předklon s mírně pokrčenými koleny
      want.lean = lean * k; want.thighL = want.thighR = 0.3 * k; want.kneeL = want.kneeR = 0.04 + 0.56 * k; want.armL = want.armR = (lean + reach) * k; want.elbowL = want.elbowR = 0.15; want.turn *= 1 - k; want.nod = 0.15 * k;
    };
    if (kind === 'prádlo') { // sehne se do koše, narovná se a připíná
      const t = time % 9, down = smooth(0, 1, t) * smooth(2.6, 1.7, t);
      p.spot.face = t < 2.3 || t > 8.5 ? p.spot.side : p.spot.front;
      if (down > 0.02) stoop(down, 1.05, 0.25);
      else { const up = smooth(2.6, 3.4, t) * smooth(9, 8.3, t), fuss = Math.sin(time * 6) * 0.05; Object.assign(want, { armL: 2.25 * up + fuss, elbowL: 0.55, armR: 2.25 * up - fuss, elbowR: 0.55, side: 0.05, turn: want.turn * (1 - up), nod: -0.22 * up }); }
    } else if (kind === 'záhon' && !(gear & G.konev)) { // pleje, občas se narovná
      const t = time % 14, k = smooth(0, 1.2, t) * smooth(11.5, 10.3, t);
      if (k > 0.02) { stoop(k, 1.2, 0.25); want.armL += Math.sin(time * 2.6) * 0.2 * k; want.armR -= Math.sin(time * 2.6) * 0.2 * k; }
    } else if (kind === 'pumpa') { // ponoří kbelík do koryta a zvedne ho
      const t = time % 8, k = smooth(0, 1.2, t) * smooth(4.2, 3, t);
      if (k > 0.02) { stoop(k, 0.95, 0.55); want.armL = 0.7 * k; want.elbowR = 0.08; }
    }
    if (gear & G.konev) { // lije, když ruku skloní
      const pour = kind === 'záhon' ? smooth(-0.5, 0, Math.sin(time * 0.55)) : 0;
      want.armR = lerp(0.2, 0.42, pour); want.elbowR = lerp(0.8, 0.12, pour); want.side = lerp(0.16, 0.1, pour); want.lean += 0.12 * pour; if (pour > 0.5) { want.turn = Math.sin(time * 0.4) * 0.2; want.nod = 0.35; }
    } else if (gear & G.kbelik && !(want.lean > 0.1)) {
      const pour = kind === 'květiny' ? smooth(0.1, 0.5, Math.sin(time * 0.6)) : 0; want.armR = lerp(want.armR * 0.3, 0.75, pour); want.elbowR = lerp(0.05, 0.75, pour); want.side = 0.2 - 0.1 * pour;
    }
  }
}
