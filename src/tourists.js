// Turisté: skupinky na značených trasách. Vyberou si cíl, dojdou k němu po síti cest a chvíli tam pobudou.
import { FOOTPATHS, CASTLE, LOOKOUT, POND, RUIN, SHELTER, TOWN, heightAt, pathPoints } from './terrain.js';
import { MILL } from './pond.js';
import { route } from './trails.js';
import { collide } from './solids.js';
import { GEAR as G } from './folk.js';
import { clamp, lerp, smooth } from './utils.js';
import { RAIL_Y, STATION } from './railplan.js';

const WAKE = 165, SLEEP = 190, PACE = 1.35;
/** Cíle: at je konec cesty, look kam se dívají, short o kolik metrů dřív zastaví, stay jak dlouho pobudou (s), love kolik mají losů. */
export const GOALS = [
  { id: 'hrad', at: [CASTLE.x + 1, CASTLE.z + 12], stay: [260, 240], love: 5 },
  { id: 'mesto', at: [TOWN.x, TOWN.z], stay: [100, 100], love: 2 },
  { id: 'rozhledna', at: [LOOKOUT.x, LOOKOUT.z], look: LOOKOUT, short: 8, up: 0.45, stay: [40, 60] },
  { id: 'zricenina', at: [293, 291], look: RUIN, short: 4, up: 0.3, stay: [50, 60] },
  { id: 'studanka', at: [-361, 226], look: { x: -341, z: 246 }, stay: [30, 40] },
  { id: 'rybnik', at: [-187, 329], look: POND, stay: [40, 60] },
  { id: 'mlyn', at: [-274, 300], look: MILL, stay: [30, 40] },
  { id: 'zastavka', at: [STATION.x - 4, STATION.z0 - 5], stay: [90, 60], love: 1.5 }, // s vlakem se čeká, dokud nepřijede
  { id: 'altan', at: [368, 22], look: SHELTER, stay: [40, 50] },
];
const DOOR = STATION.x - 2.05, INSIDE = STATION.x - 0.6, STEP = 0.9; // místo před dveřmi, uvnitř vozu, jak dlouho trvá nástup
/** Skupinky: vzhled a míry každého člena. */
export const PARTIES = [
  [[[G.batoh | G.ksiltovka, 0xd8562e, 0x55604a, 0x4a3020, 0x55604a, 0x2f5f8a], { size: 1.04 }], [[G.batoh | G.vlasy | G.culik, 0x3a8a8a, 0x3c4252, 0x9a5a2c, 0x3c4252, 0xc8a030, 2], { size: 0.96 }]],
  [[[G.batoh | G.klobouk | G.vousy, 0x7a8a50, 0x6a5a44, 0xa8a49c, 0x6a5a44, 0x7a5a38, 1], { size: 1.02 }]],
  [[[G.batoh | G.ksiltovka | G.vlasy, 0xc84a7a, 0x4a5a78, 0x2c1e18, 0x4a5a78, 0x5a9a5a, 0], { size: 0.97 }]],
];

export class Group {
  constructor(members, zones, rand, barricades = []) {
    Object.assign(this, { members, zones, rand, barricades, awake: false, place: null, wait: 0, s: 0, leaving: 0 });
    const pick = () => this.pick();
    if (rand() < 0.35) { this.arrive(GOALS[0]); this.wait *= 0.2 + rand() * 0.8; } else { this.place = pick(); this.depart(pick()); this.s = rand() * this.length; }
  }
  pick() {
    const list = GOALS.filter((g) => g !== this.place);
    let k = this.rand() * list.reduce((s, g) => s + (g.love ?? 1), 0);
    return list.find((g) => (k -= g.love ?? 1) < 0) ?? list[0];
  }
  get zone() { return this.zones[this.place.id]; }
  trip(to) { return route(this.place.at, to.at); }
  /** Vyrazí po síti cest k cíli. */
  depart(to) {
    const pts = this.trip(to), free = (p) => !collide({ x: p.x, z: p.z, y: heightAt(p.x, p.z) }, 0.7);
    for (let cut = to.short ?? 0; pts.length > 2 && (cut > 0 || !free(pts.at(-1)));) { const p = pts.pop(); cut -= Math.hypot(p.x - pts.at(-1).x, p.z - pts.at(-1).z); }
    let l = 0;
    this.way = pts.map((p, i) => { if (i) l += Math.hypot(p.x - pts[i - 1].x, p.z - pts[i - 1].z); return { ...p, l }; });
    this.to = to; this.length = l; this.s = 0; this.leaving = 0; this.left = false; this.walking = true; this.seg = 1;
    for (const p of this.members) { p.release(); p.way = []; p.zone = null; }
  }
  arrive(place) {
    this.place = place; this.walking = false; this.leaving = 0; this.wait = place.stay[0] + this.rand() * place.stay[1];
    if (this.zone) { for (const p of this.members) { p.release(); p.zone = this.zone; p.way = []; p.wait = this.rand() * 2; } this.dot = this.zone.entry; }
  }
  /** Místo na trase, o side metrů vpravo od středu. Kolem klád vede obloukem. */
  spot(s, side = 0) {
    const { way } = this;
    s = clamp(s, 0, this.length);
    let i = clamp(this.seg, 1, way.length - 1);
    while (i > 1 && way[i - 1].l > s) i--;
    while (i < way.length - 1 && way[i].l < s) i++;
    this.seg = i;
    const a = way[i - 1], b = way[i] ?? a, l = b.l - a.l || 1, t = clamp((s - a.l) / l), dx = (b.x - a.x) / l, dz = (b.z - a.z) / l;
    const p = { x: a.x + (b.x - a.x) * t - dz * side, z: a.z + (b.z - a.z) * t + dx * side };
    for (const log of this.barricades) {
      if (log.solid.off) continue;
      const d = Math.hypot(p.x - log.x, p.z - log.z);
      if (d < 9) { const k = smooth(8, 2.5, d) * 3.6; p.x += log.solid.cos * k; p.z -= log.solid.sin * k; }
    }
    return p;
  }
  lane(i) { return this.members.length > 1 ? (i - (this.members.length - 1) / 2) * 1.1 : 0.4; }
  /** Rozestaví členy, než na ně hráč dohlédne. */
  rouse() {
    this.awake = true;
    this.members.forEach((p, i) => {
      p.release(); p.way = [];
      if (this.walking) { const at = this.spot(this.s, this.lane(i)), to = this.spot(this.s + 1.2, this.lane(i)); p.sit = 0; p.put(at.x, at.z, Math.atan2(to.x - at.x, to.z - at.z)); }
      else if (this.zone) { const free = p.choose(); if (free) p.settle(free); else p.put(this.dot.x, this.dot.z); }
      else { const at = this.spot(this.length, this.lane(i)); p.sit = 0; p.put(at.x, at.z, Math.atan2(this.place.look.x - at.x, this.place.look.z - at.z)); }
    });
  }
  get waiting() { return !this.walking && !this.gone && !this.ride && !this.leaving && !this.left && this.place.id === 'zastavka'; }
  /** Nastoupí do stojícího vlaku. Mimo dohled rovnou zmizí. */
  board(train) {
    if (!this.awake) { this.vanish(); return; }
    const doors = train.doors();
    this.ride = { out: false, time: 0, k: this.members.map(() => 0) };
    for (const p of this.members) {
      const z = doors.reduce((a, b) => (Math.abs(b - p.pos.z) < Math.abs(a - p.pos.z) ? b : a));
      p.leave({ x: DOOR, z }); p.door = z;
    }
  }
  vanish() { this.ride = null; this.gone = true; this.awake = false; for (const p of this.members) { p.release(); p.chair = null; p.sit = 0; p.way = []; p.hidden = false; } }
  /** Přijede vlakem: vystoupí, projde nástupištěm a vyrazí za dalším cílem. */
  alight(train, player) {
    const doors = train.doors(), door = doors[Math.floor(this.rand() * doors.length)];
    this.gone = false; this.left = true; this.place = GOALS.find((g) => g.id === 'zastavka'); this.walking = false; this.leaving = 0; this.wait = -1; this.dot = this.zone.entry;
    this.awake = Math.hypot(this.dot.x - player.pos.x, this.dot.z - player.pos.z) < WAKE;
    if (!this.awake) { this.depart(this.pick()); return; }
    this.ride = { out: true, time: 0, k: this.members.map((_, i) => 1 + i * 1.3) };
    for (const p of this.members) { p.release(); p.zone = this.zone; p.way = []; p.sit = 0; p.chair = null; p.door = door; p.put(INSIDE, door, -Math.PI / 2); p.pos.y = RAIL_Y + 1; p.hidden = true; }
  }
  /** Krok dveřmi: k je 0 na nástupišti a 1 uvnitř vozu. */
  cross(p, k, dt, player) {
    p.hidden = k >= 1; k = clamp(k);
    p.pos.set(lerp(DOOR, INSIDE, k), lerp(RAIL_Y + 0.5, RAIL_Y + 1, smooth(0.1, 0.6, k)), p.door);
    p.speed = 0.9; p.phase += dt * 5; p.time += dt; p.yaw = Math.PI / 2 * (this.ride.out ? -1 : 1); p.act(dt, player);
  }
  travel(dt, player) {
    const { ride } = this; ride.time += dt;
    this.members.forEach((p, i) => {
      if (ride.out) { if (ride.k[i] > 0) this.cross(p, ride.k[i] -= dt / STEP, dt, player); else { p.hidden = false; p.update(dt, player); } return; }
      if (!ride.k[i] && (p.way.length || p.sit > 0)) { p.update(dt, player, { pace: 1.7 }); return; }
      if (ride.k[i] < 1) this.cross(p, ride.k[i] += dt / STEP, dt, player);
    });
    if (ride.out ? ride.k.every((k) => k <= 0) : ride.k.every((k) => k >= 1) || ride.time > 30) { if (ride.out) this.ride = null; else this.vanish(); }
  }
  update(dt, player, train) {
    if (this.gone) return;
    if (this.ride) { this.travel(dt, player); return; }
    if (this.waiting && train) { if (train.halt > 6) { this.board(train); return; } this.wait = Math.max(this.wait, 1); }
    const at = this.walking || !this.zone ? this.spot(this.s) : this.dot, d = Math.hypot(at.x - player.pos.x, at.z - player.pos.z);
    this.dot = at;
    if (!this.awake && d < WAKE) this.rouse();
    else if (this.awake && d > SLEEP) { this.awake = false; for (const p of this.members) p.release(); }
    if (this.walking) {
      const behind = this.awake ? Math.max(...this.members.map((p) => Math.hypot(p.pos.x - at.x, p.pos.z - at.z))) : 0;
      if (behind < 3.5) this.s += PACE * dt; // počká na opozdilce
      if (this.awake) this.members.forEach((p, i) => {
        const goal = this.spot(this.s, this.lane(i)), gap = Math.hypot(goal.x - p.pos.x, goal.z - p.pos.z);
        p.update(dt, player, { goal, pace: Math.min(2.1, gap * 1.1) });
      });
      if (this.s >= this.length + 1.5) { this.s = this.length; this.arrive(this.to); }
      return;
    }
    this.wait -= dt;
    if (this.wait < 0 && this.zone && this.awake) { // sejdou se u východu a teprve pak vyrazí
      if (!this.leaving) this.members.forEach((p, i) => p.leave({ x: this.zone.entry.x + this.lane(i), z: this.zone.entry.z }));
      this.leaving += dt;
      if (this.leaving > 60 || this.members.every((p) => !p.way.length && !p.sit)) { this.depart(this.pick()); return; }
    } else if (this.wait < 0) { this.depart(this.pick()); return; }
    if (this.awake) this.members.forEach((p, i) => {
      if (this.zone) { if (!this.leaving) p.stroll(dt); p.update(dt, player); return; }
      const { look, up = 0 } = this.place, stand = this.spot(this.length, this.lane(i)), away = Math.hypot(stand.x - p.pos.x, stand.z - p.pos.z) > 0.6;
      p.update(dt, player, { goal: away ? stand : null, face: Math.atan2(look.x - p.pos.x, look.z - p.pos.z) });
      if (up && !away) p.pose.nod += (-up - p.pose.nod) * Math.min(1, dt * 6);
    });
  }
}

/** Místní z Kvítkova: jdou z náměstí pěšinou podél viaduktu na vlak a jindy se zase vrátí. */
export const LOCALS = [
  [[[G.klobouk | G.vousy, 0x4f6478, 0x4a4036, 0x9a948a, 0x4a4036, 0x3c3a36, 1], { size: 1.02, pace: 1.2 }]],
  [[[G.sukne | G.vlasy | G.culik, 0xc9b04a, 0x4a5a78, 0x5a3420, 0x6a5a50, 0, 2], { size: 0.96 }], [[G.ksiltovka | G.batoh, 0x5a8a5a, 0x3c4252, 0x3a261a, 0x3c4252, 0x9a4a38, 0], { size: 1.03 }]],
];
const WALK = FOOTPATHS.find((p) => Math.hypot(p[0].x - STATION.x, p[0].z - STATION.z0) < 20), MAIN = pathPoints[0];
/** Pěšina od zastávky k červené a po ní na náměstí. */
export const HOMEWARD = (() => {
  const end = WALK.at(-1), from = MAIN.reduce((b, p, i) => (Math.hypot(p.x - end.x, p.z - end.z) < Math.hypot(MAIN[b].x - end.x, MAIN[b].z - end.z) ? i : b), 0);
  return [...WALK, ...MAIN.slice(from + 1)].map(({ x, z }) => ({ x, z }));
})();
export class Locals extends Group {
  pick() { return GOALS.find((g) => g.id === (this.place?.id === 'mesto' ? 'zastavka' : 'mesto')); }
  trip(to) { return to.id === 'mesto' ? [...HOMEWARD] : [...HOMEWARD].reverse(); }
  constructor(...args) {
    super(...args);
    const k = this.rand(), at = (id) => this.arrive(GOALS.find((g) => g.id === id));
    if (k < 0.25) at('zastavka'); else if (k < 0.65) at('mesto'); else { this.place = GOALS.find((g) => g.id === 'mesto'); this.depart(this.pick()); this.s = this.rand() * this.length; }
  }
  arrive(place) { super.arrive(place); if (place.id === 'mesto') this.wait = 120 + this.rand() * 300; }
}
