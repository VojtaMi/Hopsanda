// Ptáci: káně krouží nad loukami a u hradu, údolím přeletí hejnko nebo čápi, nad poli visí poštolka, na rybníku žijí kachny a volavka.
// Vysoko na obloze je naráz jen jedna událost a mezi nimi 20 až 45 vteřin klidu. Zpěváci a datel jsou v songbirds.js, čapí hnízdo ve stork.js.
import * as THREE from 'three';
import { birdMaterials, BIRDS } from './birdmodels.js';
import { reeds } from './pond.js';
import { AWAY, Bird, PI, apart, flat, orbit, skyFloor, toward } from './flight.js';
import { Choir, Woodpecker, forest } from './songbirds.js';
import { Storks, nestAt, nestMesh } from './stork.js';
import { CASTLE, POND, SCREE, TOWN, fieldAt, forestAt, grassAt, heightAt, pathDist, shore, waterDepth } from './terrain.js';
import { angleDiff, clamp, damp, lerp, smooth } from './utils.js';

// --- káně ---
const CIRCLE = 24;
/** Kde kroužit: u hradu vedle hradeb ve výšce ochozu, jinak nad loukou, nejraději před hráčem. */
export function thermal(rand, player, view) {
  const slope = { x: CASTLE.x + SCREE.dx * 88, z: CASTLE.z + SCREE.dz * 88 };
  if (flat(slope, player) < 190 && rand() < 0.75) return { ...slope, y: heightAt(CASTLE.x, CASTLE.z) + 9 };
  let best = null, score = -1;
  for (let i = 0; i < 60; i++) {
    const a = rand() * 2 * PI, d = 48 + rand() * 50, x = player.x + Math.sin(a) * d, z = player.z + Math.cos(a) * d;
    if (Math.abs(x) > 460 || Math.abs(z) > 460 || Math.hypot(x - TOWN.x, z - TOWN.z) < 110 || Math.hypot(x - CASTLE.x, z - CASTLE.z) < 75) continue;
    const s = grassAt(x, z) * (1 - forestAt(x, z)) + (view ? 0.7 * (Math.sin(a) * view.x + Math.cos(a) * view.z) : 0);
    if (s > score) { score = s; best = { x, z }; }
  }
  if (!best) return null;
  let top = 0; // celý kruh musí být nad kopci kolem
  for (let a = 0; a < 6.2; a += 0.5) top = Math.max(top, skyFloor(best.x + Math.sin(a) * CIRCLE * 1.4, best.z + Math.cos(a) * CIRCLE * 1.4));
  return { ...best, y: top + 5 + rand() * 9 };
}

export class Buzzard extends Bird {
  constructor(rand, on) { super(rand); this.on = on; this.size = 3; this.spread = 1; }
  begin(player, view) {
    const at = thermal(this.rand, player, view);
    if (!at) return false;
    const a = toward(player, at) + (this.rand() - 0.5) * 1.6;
    this.pos.set(player.x + Math.sin(a) * 300, 0, player.z + Math.cos(a) * 300);
    this.pos.y = Math.max(at.y + 8, skyFloor(this.pos.x, this.pos.z));
    Object.assign(this, { hidden: false, at, side: this.rand() < 0.5 ? -1 : 1, stay: 55 + this.rand() * 40, speed: 13, yaw: toward(this.pos, at), turn: 0, rise: 0, cry: 1, gust: 2 });
    return true;
  }
  update(dt, player) {
    const far = flat(this.pos, player), d = flat(this.pos, this.at), circling = this.stay > 0 && d < CIRCLE * 1.6;
    if (far > AWAY + 90 || this.stay <= 0 && far > AWAY) { this.hidden = true; return; }
    let dir, y = this.at.y;
    if (this.stay > 0) {
      dir = orbit(this, this.at, CIRCLE, this.side);
      if (circling) {
        this.stay -= dt; this.at.y += dt * 0.16; // stoupavý proud
        if ((this.cry -= dt) < 0) { this.on.cry?.(this.pos); this.cry = 13 + this.rand() * 17; }
      }
      if (this.stay <= 0) this.out = toward(player, this.pos) + (this.rand() - 0.5);
    }
    if (this.stay <= 0) { dir = this.out; y += 12; }
    const ahead = Math.max(...[0, 15, 30].map((s) => skyFloor(this.pos.x + Math.sin(this.yaw) * s, this.pos.z + Math.cos(this.yaw) * s)));
    // u hradeb krouží níž než jinde, pod kruhem je jen svah
    if (!circling) y = Math.max(y, d < CIRCLE * 3 ? lerp(this.at.y, Math.max(y, ahead), smooth(CIRCLE * 1.6, CIRCLE * 3, d)) : ahead);
    this.fly(dt, dir, { speed: circling ? 10 : 13, y, rate: 0.75, climb: 4, sink: 3 });
    if ((this.gust -= dt) < 0) { this.beating = !this.beating && this.rand() < (circling ? 0.3 : 0.9); this.gust = this.beating ? 1.3 + this.rand() : 2 + this.rand() * 4; }
    this.wings(dt, this.beating ? 1 : 0, 15, 0.42, 0.14, 0.1);
  }
}

// --- hejnko a táhnoucí čápi ---
const SMALL = { most: 13, least: 8, size: 2.3, gap: 1, speed: 14 };
export const STORKS = { most: 4, least: 2, size: 1.7, gap: 2.4, speed: 11, soar: true };
export class Flock {
  constructor(rand, kind = SMALL) {
    this.rand = rand; this.kind = kind; const { gap } = kind; this.hidden = true; this.lead = new Bird(rand);
    this.birds = Array.from({ length: kind.most }, (_, i) => {
      const b = new Bird(rand), row = Math.ceil(i / 2);
      return Object.assign(b, { spread: 1, size: kind.size * (1 + rand() * 0.12), slot: { x: ((i % 2 ? 1 : -1) * row * 2 + rand() * 1.8) * gap, y: (rand() - 0.5) * 3, z: (-row * 1.8 - rand() * 2) * gap }, salt: rand() * 6.28 });
    });
  }
  /** Přeletí napříč před hráčem. */
  begin(player, view) {
    const r = this.rand, side = r() < 0.5 ? -1 : 1, front = view ? Math.atan2(view.x, view.z) : r() * 6.28, near = 15 + r() * 30;
    const yaw = front + side * (PI / 2 + (r() - 0.5) * 0.7), mid = { x: player.x + Math.sin(front) * near, z: player.z + Math.cos(front) * near }, l = this.lead;
    l.pos.set(mid.x - Math.sin(yaw) * 300, 0, mid.z - Math.cos(yaw) * 300); l.pos.y = skyFloor(l.pos.x, l.pos.z) + 4;
    Object.assign(l, { yaw, turn: 0, rise: 0, speed: this.kind.speed });
    Object.assign(this, { hidden: false, course: yaw, time: 0, count: this.kind.least + Math.floor(r() * (this.kind.most - this.kind.least + 1)) });
    this.birds.forEach((b, i) => { b.hidden = i >= this.count; });
    this.place();
    return true;
  }
  place() {
    const { lead: l, time: t } = this, s = Math.sin(l.yaw), c = Math.cos(l.yaw);
    for (const b of this.birds) {
      const x = b.slot.x + Math.sin(t * 0.7 + b.salt) * 0.7, z = b.slot.z + Math.sin(t * 0.5 + b.salt * 2) * 0.9;
      b.pos.set(l.pos.x + x * c + z * s, l.pos.y + b.slot.y + Math.sin(t * 1.1 + b.salt) * 0.5, l.pos.z - x * s + z * c);
      b.yaw = l.yaw; b.turn = l.turn; b.rise = l.rise; b.speed = l.speed;
    }
  }
  update(dt, player) {
    const l = this.lead, s = Math.sin(l.yaw), c = Math.cos(l.yaw), d = flat(l.pos, player);
    this.time += dt;
    if (d > AWAY + 60 || d > 300 && (l.pos.x - player.x) * s + (l.pos.z - player.z) * c > 0) { this.hidden = true; return; }
    const y = Math.max(...[0, 14, 28, 42].map((a) => skyFloor(l.pos.x + s * a, l.pos.z + c * a))) + 4;
    l.fly(dt, this.course + Math.sin(this.time * 0.35) * 0.22, { speed: this.kind.speed, y, rate: 0.5, climb: 5, sink: 2.5 });
    this.place();
    if (this.kind.soar) for (const b of this.birds) b.wings(dt, Math.sin(this.time * 0.6 + b.salt) > 0.35 ? 1 : 0, 8, 0.4, 0.08, 0.02);
    else for (const b of this.birds) b.wings(dt, Math.sin(this.time * 1.7 + b.salt) > -0.45 ? 1 : 0, 27, 0.7, 0.05, 0); // pár záběrů a kousek klouzavě
  }
}

/** Rozvrh oblohy: jedna událost, pak zase prázdno. Čas běží dál, i když hráč stojí. */
export class Skies {
  constructor(rand, on = {}) { this.rand = rand; this.buzzard = new Buzzard(rand, on); this.flock = new Flock(rand); this.storks = new Flock(rand, STORKS); this.wait = 5 + rand() * 10; this.last = null; }
  update(dt, player, view) {
    const busy = [this.buzzard, this.flock, this.storks].find((b) => !b.hidden);
    if (busy) { busy.update(dt, player); if (busy.hidden) this.wait = 20 + this.rand() * 25; return; }
    if ((this.wait -= dt) > 0) return;
    // káně častěji, hejnko ani čápi nikdy dvakrát po sobě
    let next = this.rand() < 0.4 ? this.buzzard : this.rand() < 0.6 ? this.flock : this.storks;
    if (next === this.last) next = this.buzzard;
    if (next.begin(player, view)) this.last = next; else this.wait = 5;
  }
}

// --- poštolka ---
const WIND = -1.85;
/** Volné místo nad polem nebo loukou, kolem kterého nestojí strom. */
export function hoverSpot(rand, player, view, trees, from) {
  let best = null, score = 0.55;
  for (let i = 0; i < 40; i++) {
    const a = rand() * 2 * PI, d = 24 + rand() * 42, x = (from ?? player).x + Math.sin(a) * d * (from ? 0.6 : 1), z = (from ?? player).z + Math.cos(a) * d * (from ? 0.6 : 1), far = Math.hypot(x - player.x, z - player.z);
    if (far < 14 || far > 85 || Math.abs(x) > 470 || Math.abs(z) > 470 || shore(x, z) < 1.25 || forestAt(x, z) > 0.2 || Math.hypot(x - TOWN.x, z - TOWN.z) < 95 || Math.hypot(x - CASTLE.x, z - CASTLE.z) < 60) continue;
    const s = Math.max(grassAt(x, z), fieldAt(x, z).inside > 1 ? 1.3 : 0) + (view ? 0.5 * ((x - player.x) * view.x + (z - player.z) * view.z) / far : 0);
    if (s > score && !trees.some((t) => Math.hypot(t.x - x, t.z - z) < 8)) { score = s; best = { x, y: heightAt(x, z) + 12 + rand() * 4, z }; }
  }
  return best;
}
/** Visí třepotavě na místě, občas se spustí do trávy a zase vystoupá. Nezávisí na dění vysoko na obloze. */
export class Kestrel extends Bird {
  constructor(rand, trees = [], on = {}) { super(rand); Object.assign(this, { trees, on, size: 2.2, spread: 1, wait: 10 + rand() * 15, mode: 'pryč' }); }
  update(dt, player, view) {
    const { rand, pos } = this, ground = heightAt(pos.x, pos.z);
    if (this.mode === 'pryč') {
      if ((this.wait -= dt) > 0) return;
      const at = hoverSpot(rand, player, view, this.trees); this.wait = 4;
      if (!at) return;
      const a = toward(player, at) + (rand() - 0.5);
      pos.set(at.x + Math.sin(a) * 200, 0, at.z + Math.cos(a) * 200); pos.y = skyFloor(pos.x, pos.z);
      Object.assign(this, { hidden: false, mode: 'letí', at, left: 4 + Math.floor(rand() * 4), yaw: a + PI, speed: 11, rise: 0, turn: 0 });
      return;
    }
    const far = flat(pos, player);
    if (far > AWAY || this.mode === 'odlétá' && far > 240) { this.hidden = true; this.mode = 'pryč'; this.wait = 25 + rand() * 35; return; }
    const next = () => {
      const at = --this.left > 0 && flat(pos, player) < 110 ? hoverSpot(rand, player, null, this.trees, pos) : null;
      if (at) { this.at = at; this.mode = 'letí'; } else { this.mode = 'odlétá'; this.out = toward(player, pos); }
    };
    if (this.mode === 'letí') {
      const d = flat(pos, this.at);
      this.spread = damp(this.spread, 1, 8, dt);
      this.fly(dt, toward(pos, this.at), { speed: Math.min(11, 0.3 + d * 0.5), y: lerp(this.at.y, Math.max(this.at.y, skyFloor(pos.x, pos.z)), smooth(25, 70, d)), rate: 1.1 + 8 / Math.max(d, 1), climb: 5, sink: 5 });
      this.wings(dt, Math.sin(this.beat * 0.09) > -0.2 ? 1 : 0.1, 20, 0.5, 0.1, 0.05);
      if (d < 0.8 && Math.abs(pos.y - this.at.y) < 0.8) { this.mode = 'visí'; this.hang = 5 + rand() * 7; if (rand() < 0.4) this.on.kestrel?.(pos); }
    } else if (this.mode === 'visí') { // hlavou proti větru
      this.yaw += angleDiff(this.yaw, WIND) * (1 - Math.exp(-2.5 * dt)); this.turn = 0; this.speed = damp(this.speed, 0, 5, dt); this.rise = 0.9;
      for (const a of ['x', 'y', 'z']) pos[a] = damp(pos[a], this.at[a] + Math.sin(this.beat * { x: 0.021, y: 0.034, z: 0.027 }[a]) * 0.25, 3, dt);
      this.wings(dt, 1, 38, 0.34, 0.32, -0.1);
      if ((this.hang -= dt) < 0) { if (rand() < 0.55 && flat(pos, player) > 12) this.mode = 'padá'; else next(); }
    } else if (this.mode === 'padá') {
      this.rise = damp(this.rise, -13, 3, dt); pos.y += this.rise * dt; this.wings(dt, 0, 20, 0, 0.75, 0.3);
      if (pos.y < ground + 0.15) { pos.y = ground + 0.12; this.rise = 0; this.mode = 'na zemi'; this.hang = 1.5 + rand() * 3; }
    } else if (this.mode === 'na zemi') {
      this.spread = damp(this.spread, 0.25, 5, dt); this.wings(dt, 0, 1, 0, 0.3, 0);
      if ((this.hang -= dt) < 0 || apart(pos, player) < 9) next();
    } else {
      this.spread = damp(this.spread, 1, 8, dt);
      this.fly(dt, this.out, { speed: 11, y: skyFloor(pos.x + Math.sin(this.yaw) * 15, pos.z + Math.cos(this.yaw) * 15) + 4, rate: 1, climb: 5 });
      this.wings(dt, Math.sin(this.beat * 0.09) > -0.2 ? 1 : 0.1, 20, 0.5, 0.1, 0.05);
    }
  }
}

// --- volavka ---
/** Místa v mělčině u rákosí, stranou cest, mola a stromů. */
export function heronSpots(trees = []) {
  const cane = reeds(), out = [];
  for (let a = 0; a < 2 * PI; a += 0.06) for (const r of [0.84, 0.88, 0.92, 0.96]) {
    const p = { x: POND.x + Math.cos(a) * POND.rx * r, z: POND.z + Math.sin(a) * POND.rz * r }, depth = waterDepth(p.x, p.z);
    if (depth < 0.08 || depth > 0.4 || p.x < -243 && p.z > 278 || Math.abs(p.x + 206) < 9 && p.z > POND.z || pathDist(p.x, p.z) < 5) continue;
    const near = Math.min(...cane.map((c) => flat(c, p)));
    if (near < 0.9 || near > 5 || trees.some((t) => flat(t, p) < 5) || out.some((o) => flat(o, p) < 5)) continue;
    out.push({ ...p, y: heightAt(p.x, p.z) });
  }
  return out;
}

export class Heron extends Bird {
  constructor(rand, spots, on = {}) { super(rand); Object.assign(this, { spots, on, size: 1.2, mode: 'pryč', wait: 0, scares: 0 }); }
  /** Přistane na nejlepším místě daleko od hráče. */
  spot(player, from) {
    const free = this.spots.filter((s) => flat(s, player) > 32 && (!from || flat(s, from) > 25));
    return free.length ? free[Math.floor(this.rand() * free.length)] : null;
  }
  stand(spot) { this.pos.copy(spot); Object.assign(this, { hidden: false, mode: 'stojí', site: spot, speed: 0, rise: 0, turn: 0, spread: 0, effort: 0, flap: 0, bend: 0, yaw: toward(spot, POND) + (this.rand() - 0.5) * 1.6, look: 4 + this.rand() * 6, stay: this.patience() }); this.face = this.yaw; }
  /** Za jak dlouho přeletí jinam sama od sebe. */
  patience() { return 35 + this.rand() * 55; }
  /** Klidný přelet na jiné místo, nikdo ji nevyplašil. */
  wander(player) {
    const site = this.spot(player, this.pos);
    this.stay = this.patience();
    if (!site) return;
    Object.assign(this, { mode: 'přelétá', site, air: 0, from: this.pos.y, out: this.yaw });
    this.on.wings?.(this.pos, true);
  }
  takeOff(player) {
    const site = ++this.scares < 2 || this.rand() < 0.4 ? this.spot(player, this.pos) : null;
    this.mode = site ? 'přelétá' : 'odlétá'; this.site = site; this.air = 0; this.from = this.pos.y;
    this.out = toward(player, this.pos);
    if (!site) { // pryč přes vodu, ať nastoupá nad stromy na hrázi
      const over = toward(this.pos, POND); this.out += clamp(angleDiff(this.out, over), -1.1, 1.1);
    }
    this.on.wings?.(this.pos, true);
  }
  update(dt, player, speed = 0) {
    const away = flat(player, POND);
    if (this.mode === 'pryč') {
      if ((this.wait -= dt) > 0) return;
      if (away > 110) { const s = this.spot(player); if (s) { this.scares = 0; this.stand(s); } return; } // vrací se, jen když se nikdo nedívá
      const s = this.spot(player); if (!s) return;
      const a = toward(player, s) + (this.rand() - 0.5) * 0.8; // nebo přiletí hráči před očima
      this.pos.set(s.x + Math.sin(a) * 190, 0, s.z + Math.cos(a) * 190); this.pos.y = skyFloor(this.pos.x, this.pos.z);
      Object.assign(this, { hidden: false, mode: 'přelétá', site: s, air: 9, from: this.pos.y, scares: 0, spread: 1, speed: 9, rise: 0, turn: 0, yaw: a + PI });
      return;
    }
    if (this.mode === 'stojí') {
      const d = apart(this.pos, player);
      this.neck = damp(this.neck, d < 34 ? 1 : 0, 3, dt); // zpozorní a natáhne krk
      this.spread = damp(this.spread, 0, 5, dt); this.effort = damp(this.effort, 0, 4, dt); this.flap *= Math.exp(-5 * dt); this.bend *= Math.exp(-5 * dt);
      if ((this.look -= dt) < 0) { this.face = this.yaw + (this.rand() - 0.5) * 1.4; this.look = 6 + this.rand() * 12; }
      this.turn = 0; this.yaw += angleDiff(this.yaw, this.face) * (1 - Math.exp(-1.2 * dt));
      if (d < 15 + Math.min(9, speed * 0.5)) this.takeOff(player);
      else if ((this.stay -= dt) < 0) this.wander(player);
      return;
    }
    this.air += dt; this.neck = damp(this.neck, 0, 3, dt);
    this.spread = damp(this.spread, 1, 6, dt);
    if (this.mode === 'odlétá') {
      this.fly(dt, this.out, { speed: 3 + Math.min(7, this.air * 2.5), y: Math.max(this.from + 45, skyFloor(this.pos.x, this.pos.z)), rate: 0.7, climb: Math.min(4.2, 1.5 + this.air * 1.4) });
      this.wings(dt, 1, this.air < 3 ? 13 : 9.5, 0.55, 0.05, -0.18);
      if (flat(this.pos, player) > AWAY || this.air > 60) { this.hidden = true; this.mode = 'pryč'; this.wait = 90 + this.rand() * 110; }
      return;
    }
    // když hráč mezitím došel k cíli, vybere si jiný
    if (flat(player, this.site) < 20) this.site = this.spot(player) ?? this.site;
    const d = flat(this.pos, this.site), start = clamp(1 - this.air / 1.4);
    const dir = toward(this.pos, this.site), first = this.out ?? dir;
    this.fly(dt, start > 0 && this.air < 1.4 ? dir + angleDiff(dir, first) * start : dir, {
      speed: Math.min(9, 0.5 + d * 0.4, 2.5 + this.air * 2.5), y: this.site.y + Math.min(this.air < 9 ? 7 : 60, d * 0.24), rate: 0.9 + 9 / Math.max(d, 1), climb: Math.min(4, 1.4 + this.air), sink: 3.2,
    });
    const flare = d < 9;
    this.wings(dt, d < 30 && !flare ? 0.25 : 1, this.air < 2 || flare ? 13 : 9.5, 0.55, 0.05, -0.18);
    if (d < 0.6) {
      this.pos.x = damp(this.pos.x, this.site.x, 5, dt); this.pos.z = damp(this.pos.z, this.site.z, 5, dt);
      if (this.pos.y - this.site.y < 0.05) { const { yaw } = this, s = this.site; Object.assign(this, { mode: 'stojí', speed: 0, rise: 0, look: 5, face: yaw, out: null, stay: this.patience() }); this.pos.y = s.y; }
    }
  }
}

// --- kachny ---
const route = (v) => ({ x: POND.x + 4 + Math.cos(v) * 21 + Math.sin(v * 3) * 3, y: POND.level, z: POND.z - 4 + Math.sin(v) * 13 });
const LAP = 0.055, FLUSH = 5.5;
/** Plují za sebou po protáhlém oblouku. Hráči uhýbají, a když na ně vletí, popolétnou na druhou stranu. */
export class Ducks {
  constructor(rand, on = {}) {
    this.on = on; this.phase = rand() * 6.28; this.way = 1; this.time = 0; this.calm = 9;
    this.birds = [0, 1, 2, 3].map((i) => {
      const b = new Bird(rand), at = route(this.phase - i * LAP), next = route(this.phase - i * LAP + 0.02);
      b.pos.copy(at); return Object.assign(b, { hidden: false, size: i ? 1 - i * 0.12 : 1.15, mode: 'plave', delay: 0, yaw: toward(at, next) });
    });
  }
  flush(player) {
    let best = this.phase, far = -1; // co nejdál od hráče
    for (let v = 0; v < 6.28; v += 0.1) { const d = flat(route(v), player); if (d > far) { far = d; best = v; } }
    this.phase = best; this.calm = 0;
    this.birds.forEach((b, i) => { if (b.mode === 'plave') Object.assign(b, { mode: 'vzlétá', delay: i * 0.16 + b.rand() * 0.1 }); });
    this.on.wings?.(this.birds[0].pos, false);
  }
  update(dt, player) {
    this.time += dt; this.calm += dt;
    const near = Math.min(...this.birds.map((b) => (b.mode === 'plave' ? apart(b.pos, player) : 99)));
    if (near < FLUSH && this.calm > 2) this.flush(player);
    // celá trasa se posouvá pryč od hráče
    const gap = flat(route(this.phase), player), ahead = (way) => flat(route(this.phase + way * 0.8), player);
    if (gap < 15 && !this.shy) { this.shy = true; if (ahead(-this.way) > ahead(this.way) + 3) this.way *= -1; } // směr si zvolí jednou a drží ho
    else if (gap > 21) this.shy = false;
    this.phase += dt * this.way * (this.shy ? 0.1 + 0.5 * clamp((16 - gap) / 8) : 0.05);
    this.birds.forEach((b, i) => {
      const goal = route(this.phase - this.way * i * LAP), d = flat(goal, b.pos);
      if (b.mode === 'vzlétá') { if ((b.delay -= dt) < 0) { b.mode = 'letí'; b.air = 0; b.dir = toward(player, b.pos); b.speed = 3; this.on.splash?.(b.pos); } }
      if (b.mode === 'letí') {
        b.air += dt; b.spread = damp(b.spread, 1, 9, dt);
        const dir = toward(b.pos, goal), k = clamp(1 - b.air / 0.9);
        b.fly(dt, dir + angleDiff(dir, b.dir) * k, { speed: Math.min(10, 1.5 + d * 0.7), y: POND.level + Math.min(2.6 + i * 0.25, d * 0.3), rate: 1.6 + 8 / Math.max(d, 1), climb: 3, sink: 3 });
        b.wings(dt, d < 5 ? 0.35 : 1, 36, 0.75, 0.12, 0);
        if (b.air > 1 && d < 2.5 && b.pos.y < POND.level + 0.25 || b.air > 14) { b.mode = 'plave'; this.on.splash?.(b.pos); }
        return;
      }
      // plavání: k místu v řadě, od hráče a od ostatních kachen
      let x = 0, z = 0; const pull = clamp(d / 1.5) / Math.max(d, 0.01), pd = flat(b.pos, player), fear = clamp((13 - pd) / 8) * 1.3;
      x += (goal.x - b.pos.x) * pull; z += (goal.z - b.pos.z) * pull;
      x += (b.pos.x - player.x) / Math.max(pd, 0.1) * fear; z += (b.pos.z - player.z) / Math.max(pd, 0.1) * fear;
      for (const o of this.birds) { const s = flat(o.pos, b.pos); if (o !== b && s < 0.9) { x += (b.pos.x - o.pos.x) / Math.max(s, 0.05) * (0.9 - s) * 2; z += (b.pos.z - o.pos.z) / Math.max(s, 0.05) * (0.9 - s) * 2; } }
      if (shore(b.pos.x, b.pos.z) > 0.82) { x += (POND.x - b.pos.x) * 0.06; z += (POND.z - b.pos.z) * 0.06; } // ne na břeh
      const push = Math.hypot(x, z), turn = push > 0.05 ? angleDiff(b.yaw, Math.atan2(x, z)) : 0;
      b.turn = 0; b.yaw += turn * (1 - Math.exp(-2.6 * dt));
      b.speed = damp(b.speed, clamp(push, 0, 1.3) * 1.45 * clamp(1.3 - Math.abs(turn) / 1.6, 0.15), 2.5, dt);
      b.spread = damp(b.spread, 0, 5, dt); b.flap *= Math.exp(-6 * dt); b.bend *= Math.exp(-6 * dt); b.effort = 0; b.rise = 0;
      b.pos.x += Math.sin(b.yaw) * b.speed * dt; b.pos.z += Math.cos(b.yaw) * b.speed * dt;
      b.pos.y = damp(b.pos.y, POND.level + Math.sin(this.time * 2 + i) * 0.015, 8, dt);
    });
  }
}

/** on: { cry(pos), wings(pos, big), splash(pos), song(kind, pos), drum(pos), clatter(pos), kestrel(pos) } */
export function createBirds(scene, veg, on = {}, rand = Math.random) {
  const trees = forest(veg), dam = trees.filter((t) => flat(t, POND) < 75), nest = nestAt();
  const skies = new Skies(rand, on), heron = new Heron(rand, heronSpots(dam), on), ducks = new Ducks(rand, on);
  const kestrel = new Kestrel(rand, trees, on), choir = new Choir(rand, trees, on), pecker = new Woodpecker(rand, trees, on), storks = new Storks(rand, nest, on);
  // druh, ptáci, na jakou dálku se kreslí, stín, je celá skupina pryč?
  const groups = [
    ['kane', [skies.buzzard], 420, false], ['hejno', skies.flock.birds, 420, false, skies.flock], ['postolka', [kestrel], 300, false],
    ['cap', skies.storks.birds, 420, false, skies.storks], ['cap', storks.birds, 340, true],
    ['volavka', [heron], 340, true], ['kachna', ducks.birds, 230, true], ['datel', [pecker], 110, false],
    ...['kos', 'sykora', 'penkava'].map((kind) => [kind, choir.birds.filter((b) => b.kind === kind), 110, false]),
  ];
  const { material, depth } = birdMaterials();
  const views = groups.map(([kind, birds, seen, shadow, group]) => {
    const mesh = new THREE.InstancedMesh(BIRDS[kind](), material, birds.length), pose = new THREE.InstancedBufferAttribute(new Float32Array(birds.length * 4), 4);
    pose.setUsage(THREE.DynamicDrawUsage); mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); mesh.geometry.setAttribute('aPose', pose);
    mesh.customDepthMaterial = depth; mesh.castShadow = shadow; mesh.frustumCulled = false; mesh.visible = false; mesh.count = 0;
    scene.add(mesh);
    return { birds, seen, group, mesh, pose };
  });
  scene.add(nestMesh(nest));
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(0, 0, 0, 'YXZ'), size = new THREE.Vector3();
  const cling = new THREE.Quaternion(), basis = new THREE.Matrix4(), right = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  let lx = 0, lz = 0;
  return {
    skies, heron, ducks, kestrel, choir, pecker, storks,
    /** view je jednotkový směr pohledu, v menu chybí. */
    update(dt, player, view) {
      const speed = dt > 0 ? Math.min(25, Math.hypot(player.x - lx, player.z - lz) / dt) : 0;
      lx = player.x; lz = player.z;
      skies.update(dt, player, view); heron.update(dt, player, speed); kestrel.update(dt, player, view);
      choir.update(dt, player, view); pecker.update(dt, player, view); storks.update(dt, player);
      if (flat(player, POND) < 230) ducks.update(dt, player);
      for (const { birds, seen, group, mesh, pose } of views) {
        let n = 0;
        for (const b of birds) {
          const d = b.hidden || group?.hidden ? 1e9 : flat(b.pos, player);
          if (d > seen) continue;
          const air = b.spread;
          e.set(-Math.atan2(b.rise, Math.max(b.speed, 3)) * 0.7 * air, b.yaw, -clamp(b.turn * 1.1, -0.75, 0.75) * air);
          q.setFromEuler(e);
          if (b.trunk) q.slerp(cling.setFromRotationMatrix(basis.makeBasis(right.crossVectors(b.trunk, up), b.trunk, up)), 1 - air); // břichem ke kmeni
          mesh.setMatrixAt(n, m.compose(b.pos, q, size.setScalar(b.size * smooth(AWAY + 5, AWAY - 50, d))));
          pose.setXYZW(n++, b.flap, b.bend, b.spread, b.neck);
        }
        mesh.count = n; mesh.visible = n > 0;
        if (n) mesh.instanceMatrix.needsUpdate = pose.needsUpdate = true;
      }
    },
  };
}
