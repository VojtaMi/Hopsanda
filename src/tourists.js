// Turisté: skupinky na značených trasách. Vyberou si cíl, dojdou k němu po síti cest a chvíli tam pobudou.
import { CASTLE, LOOKOUT, POND, RUIN, SHELTER, TOWN, heightAt } from './terrain.js';
import { MILL } from './pond.js';
import { route } from './trails.js';
import { collide } from './solids.js';
import { GEAR as G } from './folk.js';
import { clamp, smooth } from './utils.js';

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
  { id: 'altan', at: [368, 22], look: SHELTER, stay: [40, 50] },
];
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
  /** Vyrazí po síti cest k cíli. */
  depart(to) {
    const pts = route(this.place.at, to.at), free = (p) => !collide({ x: p.x, z: p.z, y: heightAt(p.x, p.z) }, 0.7);
    for (let cut = to.short ?? 0; pts.length > 2 && (cut > 0 || !free(pts[pts.length - 1]));) { const p = pts.pop(), last = pts[pts.length - 1]; cut -= Math.hypot(p.x - last.x, p.z - last.z); }
    let l = 0;
    this.way = pts.map((p, i) => { if (i) l += Math.hypot(p.x - pts[i - 1].x, p.z - pts[i - 1].z); return { ...p, l }; });
    this.to = to; this.length = l; this.s = 0; this.leaving = 0; this.walking = true; this.seg = 1;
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
  update(dt, player) {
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
