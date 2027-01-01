// Toulky zvířat: stádo má několik míst pobytu a přechází mezi nimi. Mimo dohled je z něj jediný bod na mapě,
// skutečná zvířata kolem něj ožijí dřív, než na ně hráč dohlédne. Veverka je náhodná událost v lese.
import { bunkerDist } from './bunkerplan.js';
import { cragDist } from './cragplan.js';
import { heightAt, forestAt, grassAt, pathDist, FARMS, RUIN, START, TRAILS, WINDMILL } from './terrain.js';
import { angleDiff, clamp, damp } from './utils.js';

export const WAKE = 178, SLEEP = 205; // m od hráče, vidět je na 150
const PACE = 1.1; // rychlost přesunu stáda v m/s
const walked = TRAILS.flatMap((t) => t.parts).flatMap((pts) => pts.filter((_, i) => i % 3 === 0));
export const trailDist = (x, z) => { let d = 1e9; for (const p of walked) d = Math.min(d, (p.x - x) ** 2 + (p.z - z) ** 2); return Math.sqrt(d); };
const farmDist = (x, z) => Math.min(...FARMS.map((f) => Math.hypot(f.x - x, f.z - z)));

/** Jak se místo zvířeti líbí (0–1): srnky chtějí louku, jeleni a divočáci les. */
export const likes = (kind, x, z) => kind === 'srnka' || kind === 'srnec' ? grassAt(x, z) * (1 - forestAt(x, z)) : forestAt(x, z);

/** Kam utéct: hlavně od hráče, z možných směrů k oblíbenému místu, ne k městu, hradu, statku a do vody. */
export function escape(kind, pos, player, allowed) {
  const away = Math.atan2(pos.x - player.x, pos.z - player.z);
  let best = away, top = -9;
  for (let i = -5; i <= 5; i++) {
    const a = away + i * 0.26, s = Math.sin(a), c = Math.cos(a);
    let score = Math.cos(i * 0.26) * 1.1;
    for (const [d, w] of [[12, 0.3], [30, 0.5], [60, 0.4], [95, 0.2]]) {
      const x = pos.x + s * d, z = pos.z + c * d;
      score += allowed(kind, x, z) && farmDist(x, z) > 40 ? w * likes(kind, x, z) : -w * 1.6;
    }
    if (score > top) { top = score; best = a; }
  }
  return best;
}

export class Herd {
  constructor(kind, places, rand, allowed) {
    Object.assign(this, { kind, places, rand, allowed, members: [], awake: false, fled: false, goal: null, think: 0 });
    const first = this.choose(places);
    this.pos = { x: first.x, z: first.z };
    this.rest(first);
    // hra může začít i uprostřed přesunu
    if (rand() < 0.4 && this.travel()) { const t = rand(); this.pos = { x: this.pos.x + (this.goal.x - this.pos.x) * t, z: this.pos.z + (this.goal.z - this.pos.z) * t }; }
  }
  get lead() { return this.members[0]; }
  /** Náhodné místo, oblíbené (love) má víc losů. */
  choose(places) {
    let k = this.rand() * places.reduce((s, p) => s + (p.love ?? 1), 0);
    return places.find((p) => (k -= p.love ?? 1) < 0) ?? places.at(-1);
  }
  /** Zůstane na místě, na oblíbeném déle. */
  rest(place) { this.goal = null; this.wait = (50 + this.rand() * 150) * (place?.love ? 2.8 : 1); }
  /** Dá se tam dojít rovně bez vody, města, skal a statku? Odstup od skal je větší, ať mezi dvěma kroky nezmizí roh. */
  clear(a, b) {
    const n = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 5);
    for (let i = 1; i <= n; i++) { const x = a.x + (b.x - a.x) * i / n, z = a.z + (b.z - a.z) * i / n; if (!this.allowed(this.kind, x, z) || Math.min(cragDist(x, z), bunkerDist(x, z)) < 3.2 || farmDist(x, z) < 38) return false; }
    return true;
  }
  /** Vybere další místo, na útěku co nejdál od hráče. */
  travel(player) {
    const open = this.places.filter((p) => Math.hypot(p.x - this.pos.x, p.z - this.pos.z) > 25 && this.clear(this.pos, p));
    if (!open.length) { this.rest(); return false; }
    const far = (p) => Math.hypot(p.x - player.x, p.z - player.z);
    this.goal = player ? open.reduce((a, b) => far(b) > far(a) ? b : a) : this.choose(open);
    return true;
  }
  wakeUp() {
    this.awake = true; this.fled = false;
    this.members.forEach((a, i) => {
      let x = this.pos.x, z = this.pos.z;
      for (let k = 0; i && k < 8; k++) {
        const t = this.rand() * 6.28, r = a.spread * (0.4 + this.rand() * 0.6), px = x + Math.cos(t) * r, pz = z + Math.sin(t) * r;
        if (this.allowed(a.kind, px, pz)) { x = px; z = pz; break; }
      }
      a.settle(x, z);
    });
  }
  update(dt, player) {
    const d = Math.hypot(this.pos.x - player.x, this.pos.z - player.z);
    if (!this.awake && d < WAKE) this.wakeUp(); else if (this.awake && d > SLEEP) this.awake = false;
    if (this.awake) {
      const { lead } = this;
      this.pos.x = lead.pos.x; this.pos.z = lead.pos.z;
      if (lead.mode === 'utíká') {
        if ((this.think -= dt) < 0 || !this.fled) { this.think = 0.5; lead.flight = escape(this.kind, lead.pos, player, this.allowed); }
        this.fled = true; return;
      }
      if (this.fled) { this.fled = false; lead.home = { ...this.pos }; this.travel(player); }
    }
    if (!this.goal) { if ((this.wait -= dt) < 0) this.travel(); return; }
    // spící stádo se posouvá samo, u bdělého se posouvá domov vůdce a ostatní jdou za ním
    const at = this.awake ? this.lead.home : this.pos, gx = this.goal.x - at.x, gz = this.goal.z - at.z, l = Math.hypot(gx, gz);
    if (l < 3) { this.rest(this.goal); return; }
    if (this.awake && Math.hypot(at.x - this.pos.x, at.z - this.pos.z) > 14) return; // počká, až dojdou
    const s = Math.min(l, PACE * dt) / l; at.x += gx * s; at.z += gz * s;
  }
}

/** Náhodná místa pobytu: kotva a kolem ní další, na která se dá dojít. */
export function haunts(kind, count, rand, allowed, taken, { gap = 110, trail = 32, around = 210, from = null } = {}) {
  const good = (x, z) => allowed(kind, x, z) && likes(kind, x, z) > 0.7 && Math.hypot(x - START.x, z - START.z) > 60 && Math.hypot(x - RUIN.x, z - RUIN.z) > 45
    && Math.hypot(x - WINDMILL.x, z - WINDMILL.z) > 40 && farmDist(x, z) > 65 && pathDist(x, z) > 15 && trailDist(x, z) > trail;
  const pick = (ok) => { for (let k = 0; k < 900; k++) { const x = (rand() - 0.5) * 920, z = (rand() - 0.5) * 920; if (ok(x, z) && good(x, z)) return { x, z }; } return null; };
  const free = (x, z) => !taken.some((p) => Math.hypot(p.x - x, p.z - z) < gap);
  const first = from ?? pick(free);
  if (!first) return null;
  const places = [first], probe = { kind, allowed };
  for (let k = 1; k < count; k++) {
    const p = pick((x, z) => { const d = Math.hypot(x - first.x, z - first.z); return d < around && places.every((o) => Math.hypot(o.x - x, o.z - z) > 45) && places.some((o) => Herd.prototype.clear.call(probe, o, { x, z })); });
    if (p) places.push(p);
  }
  taken.push(first);
  return places;
}

/** Barvy veverek a jak často se losují: rezavá, tmavě hnědá, skoro černá. Násobí barvu modelu. */
export const COATS = [[0xffeadc, 0.5, 1.05], [0x94786c, 0.33, 1], [0x343a44, 0.17, 1]];
const coat = (rand, taken) => {
  const free = COATS.filter((c) => c !== taken); let r = rand() * free.reduce((sum, c) => sum + c[1], 0);
  return free.find((c) => (r -= c[1]) < 0) ?? free[0];
};

/** Veverka jako náhodná událost: sleze ze stromu před hráčem, přeběhne k jinému a zmizí v koruně. */
export class SquirrelRun {
  constructor(squirrels, trees, rand) { Object.assign(this, { squirrels, trees, rand, wait: 15 + rand() * 60, busy: false }); for (const s of squirrels) s.hidden = true; }
  /** Dva stromy před hráčem, mezi kterými je volno a cesta mezi nimi mu vede před nosem. */
  stage(player, dir) {
    const s = Math.sin(dir), c = Math.cos(dir), near = [];
    for (const t of this.trees) {
      const dx = t.x - player.x, dz = t.z - player.z, ahead = dx * s + dz * c, side = dx * c - dz * s;
      if (ahead > 15 && ahead < 42 && Math.abs(side) < 13 && t.s > 0.6) near.push({ t, ahead, side });
    }
    for (let k = 0; k < 40 && near.length > 1; k++) {
      const a = near[Math.floor(this.rand() * near.length)], b = near[Math.floor(this.rand() * near.length)], l = Math.hypot(a.t.x - b.t.x, a.t.z - b.t.z);
      if (a.t.bare || b.t.bare || l < 6 || l > 18 || // na holém kmeni by bylo vidět, jak se objeví
         a.side * b.side > 0 && k < 25) continue;
      const blocked = near.some(({ t }) => {
        if (t === a.t || t === b.t) return false;
        const u = clamp(((t.x - a.t.x) * (b.t.x - a.t.x) + (t.z - a.t.z) * (b.t.z - a.t.z)) / (l * l));
        return Math.hypot(a.t.x + (b.t.x - a.t.x) * u - t.x, a.t.z + (b.t.z - a.t.z) * u - t.z) < t.r + 0.8;
      });
      if (!blocked) return [a.t, b.t];
    }
    return null;
  }
  begin(player, dir) {
    const pair = this.stage(player, dir);
    if (!pair) return false;
    this.busy = true;
    const { rand } = this, chase = rand() < 0.12, l = Math.hypot(pair[0].x - pair[1].x, pair[0].z - pair[1].z), arc = rand() < 0.5 ? -1 : 1; // zřídka se honí dvě
    let worn = null;
    this.squirrels.forEach((q, i) => { if (i && !chase) return; q.hidden = false; q.from = pair[0]; q.to = pair[1]; q.stage = 'dolů'; q.climb = 3.4 * pair[0].s + i * 1.3; q.pause = 0.3 + rand() * 0.8;
      // každá vypadá a pohybuje se trochu po svém: tempo, oblouk běhu (každá na jinou stranu), místo zastávky a spirála po kmeni
      worn = coat(rand, worn); q.tint = worn[0]; q.bright = worn[2]; q.size = 1.5 + rand() * 0.15;
      q.pace = 0.9 + rand() * 0.2; q.bow = arc * (i ? -1 : 1) * (0.3 + rand() * 0.7) / l; q.rest = 0.35 + rand() * 0.3; q.twist = (rand() < 0.5 ? -1 : 1) * (0.3 + rand() * 0.9);
      q.side = Math.atan2(pair[1].x - pair[0].x, pair[1].z - pair[0].z); q.speed = 0; this.move(q, 0, player); });
    return true;
  }
  update(dt, player, dir) {
    if (!this.busy) {
      if ((this.wait -= dt) > 0) return;
      if (forestAt(player.x, player.z) < 0.25 || player.y > heightAt(player.x, player.z) + 4 || !this.begin(player, dir)) this.wait = 3 + this.rand() * 5;
      return;
    }
    for (const q of this.squirrels) if (!q.hidden) this.move(q, dt, player);
    if (this.squirrels.every((q) => q.hidden)) { this.busy = false; this.wait = 45 + this.rand() * 130; }
  }
  move(q, dt, player) {
    const close = Math.hypot(q.pos.x - player.x, q.pos.z - player.z) < 8, tree = q.stage === 'nahoru' ? q.to : q.from;
    if (q.stage === 'běží') {
      const dx = q.to.x - q.pos.x, dz = q.to.z - q.pos.z, l = Math.hypot(dx, dz);
      if (l < q.to.r + 0.25) { q.stage = 'nahoru'; q.side = Math.atan2(-dx, -dz); q.climb = 0.02; return; }
      // cestou se občas zastaví a rozhlédne, zblízka ne
      const mid = Math.abs(l - Math.hypot(q.to.x - q.from.x, q.to.z - q.from.z) * q.rest) < 1 && q.pause > 0 && !close;
      if (mid && q.speed < 0.4) q.pause -= dt;
      q.speed = damp(q.speed, mid ? 0 : (close ? 6 : 4.4) * q.pace, 7, dt);
      const way = Math.atan2(dx, dz) + q.bow * clamp((l - 1.5) / 3);
      q.yaw += clamp(angleDiff(q.yaw, way), -1, 1) * Math.min(1, dt * 12);
      q.pos.x += Math.sin(way) * q.speed * dt; q.pos.z += Math.cos(way) * q.speed * dt; q.pos.y = heightAt(q.pos.x, q.pos.z);
      q.phase += q.speed * dt * 2 * Math.PI / (q.def.step * q.size + q.def.reach * q.speed); q.mode = 'jde';
      return;
    }
    const up = q.stage === 'nahoru', top = 3.4 * tree.s;
    q.climb += (up ? 3.4 : -2.4) * q.pace * dt; q.speed = 3; q.phase += dt * 22 * q.pace; q.mode = 'strom'; q.down = !up; q.turn = 0;
    if (up) q.side += dt * q.twist; // leze trochu do spirály
    const r = tree.r * (1 - 0.09 * Math.max(0, q.climb)) + 0.01;
    q.pos.set(tree.x + Math.sin(q.side) * r, heightAt(tree.x, tree.z) + q.climb, tree.z + Math.cos(q.side) * r); q.yaw = q.side + Math.PI;
    q.fade = clamp((top - q.climb) / 0.5 + 0.02, 0.02, 1); // v koruně se ztratí
    if (up && q.climb > top) q.hidden = true;
    else if (!up && q.climb <= 0) { q.stage = 'běží'; q.fade = 1; q.yaw = q.side; q.pos.x += Math.sin(q.side) * 0.3; q.pos.z += Math.cos(q.side) * 0.3; q.pos.y = heightAt(q.pos.x, q.pos.z); }
  }
}
