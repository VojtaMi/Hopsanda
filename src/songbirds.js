// Zpěváci na stromech a datel na kmeni. Každý zpěv a ťukání vychází z ptáka, kterého jde najít očima.
import * as THREE from 'three';
import { Bird, PI, apart, flat, skyFloor, toward } from './flight.js';
import { leafy } from './vegetation.js';
import { CROWN } from './baretrees.js';
import { clamp, damp, lerp, smooth } from './utils.js';

const NEAR = 12, FAR = 42, LOST = 78, EYES = 1.7;
/** Stromy jako tvary na dosedání: matice z vegetace, velikost a koule místo koruny. */
export function forest(veg) {
  const size = new THREE.Vector3();
  const tree = (m, leaf) => { const s = size.setFromMatrixScale(m).x, h = size.y, [x, y, z] = m.elements.slice(12); return { m, leaf, s, x, y, z, top: y + (leaf ? 8 : 9.2) * h, cy: y + (leaf ? 5.7 : 5) * h, cr: (leaf ? 2.7 : 2.1) * s, ch: (leaf ? 2.9 : 4.2) * h }; };
  // holý smrk má korunu až nahoře: nezakrývá výhled u země, sedět se na něm nedá
  const high = (t) => ({ ...t, bare: true, top: t.y + CROWN.top * size.y, cy: t.y + (CROWN.from + CROWN.top) / 2 * size.y, cr: 1.7 * t.s, ch: (CROWN.top - CROWN.from) / 2 * size.y });
  return [...veg.spruces.map((m) => (veg.bare?.has(m) ? high(tree(m, false)) : tree(m, false))), ...veg.leafy.map((m) => tree(m, true))];
}
let crown = null;
/** Vrcholy na bocích koruny listnáče, na kterých jde sedět shora. */
function crownSides() {
  if (crown) return crown;
  const p = leafy().attributes.position, out = [];
  for (let k = 0; k < 24; k++) {
    const a = k * 2.4, tilt = 0.6 + (k % 3) * 0.3, dx = Math.cos(a) * tilt, dz = Math.sin(a) * tilt;
    let best = 0, top = -1e9;
    for (let i = 0; i < p.count; i++) { const v = p.getX(i) * dx + p.getY(i) + p.getZ(i) * dz; if (v > top) { top = v; best = i; } }
    const v = new THREE.Vector3().fromBufferAttribute(p, best);
    if (!out.some((o) => o.distanceTo(v) < 0.01)) out.push(v);
  }
  return (crown = out);
}
/** Konce větví smrku ve středních patrech, kousek od okraje. Rozměry pater jsou ve vegetation.js. */
const BRANCHES = [1, 2, 3].flatMap((i) => [1, 3, 5, 7, 9].map((k) => {
  const r = lerp(2.5, 0.55, i / 5), h = lerp(2.9, 1.9, i / 5), a = k / 11 * 2 * PI + i * 0.7, out = 0.88;
  return new THREE.Vector3(Math.sin(a) * r * 1.08 * out, 2.6 + i * 1.35 + h / 2 - (h + 0.35) * out, Math.cos(a) * r * 1.08 * out);
}));
/** Má místo at při pohledu hráče za sebou korunu vlastního stromu? Proti obloze by byl pták moc výrazný. */
export function againstTree(player, at, t) {
  const l = flat(player, at), depth = ((t.x - at.x) * (at.x - player.x) + (t.z - at.z) * (at.z - player.z)) / l;
  const aside = Math.abs((t.x - at.x) * (at.z - player.z) - (t.z - at.z) * (at.x - player.x)) / l; // ne na okraji koruny
  return depth > 0.35 * t.s && aside < (t.leaf ? 1.5 : 0.9) * t.s && at.y + (at.y - player.y - EYES) / l * depth + 0.6 < t.top;
}
/** Zakrývá něco z trees výhled od hráče na bod? own je strom, na kterém bod leží. */
export function hiddenFrom(player, at, trees, own) {
  const x0 = player.x, y0 = player.y + EYES, z0 = player.z, dx = at.x - x0, dy = at.y - y0, dz = at.z - z0, l2 = dx * dx + dz * dz;
  return trees.some((t) => {
    if (t === own) return false;
    const k = clamp(((t.x - x0) * dx + (t.z - z0) * dz) / l2), d = Math.hypot(x0 + dx * k - t.x, z0 + dz * k - t.z);
    return d < t.cr && Math.abs(y0 + dy * k - t.cy) < t.ch * Math.sqrt(1 - (d / t.cr) ** 2);
  });
}

const VOICE = { kos: 2.4, sykora: 2, penkava: 2.1 };
class Singer extends Bird {
  constructor(rand, kind) { super(rand); Object.assign(this, { kind, size: VOICE[kind], mode: 'pryč', wait: rand(), voice: 0 }); }
  settle() { Object.assign(this, { mode: 'sedí', stay: 25 + this.rand() * 40, song: 2 + this.rand() * 14, look: 1 }); this.face = this.yaw; }
}
/** Tři zpěváci kolem hráče. Kdo zůstane daleko vzadu, objeví se na jiném stromě v okolí. */
export class Choir {
  constructor(rand, trees, on = {}) {
    Object.assign(this, { rand, trees, on, quiet: 1, near: [], ask: 0 });
    this.birds = ['kos', 'sykora', 'penkava'].map((k) => new Singer(rand, k));
  }
  /** Volné místo na stromě, na které hráč od země vidí. */
  perch(player, view, from) {
    const { rand } = this, within = (far) => this.near.filter((t) => { const d = flat(t, player); return d > NEAR && d < far; });
    let near = within(FAR); if (near.length < 4) near = within(60); // na volném prostranství i dál
    let spare = null;
    for (let i = 0; i < 60 && near.length; i++) {
      const t = near[Math.floor(rand() * near.length)], seats = t.leaf ? crownSides() : BRANCHES, v = seats[Math.floor(rand() * seats.length)];
      if (t.bare || this.birds.some((b) => !b.hidden && b.tree === t) || from && flat(t, from) < 6) continue;
      const at = v.clone().applyMatrix4(t.m), ahead = view ? ((at.x - player.x) * view.x + (at.z - player.z) * view.z) / flat(at, player) : 1;
      at.y -= 0.02; at.tree = t;
      if (!againstTree(player, at, t) || hiddenFrom(player, at, this.near, t)) continue;
      if (ahead > 0.2 || i > 40) return at;
      spare ??= at;
    }
    return spare;
  }
  update(dt, player, view) {
    this.quiet -= dt;
    if ((this.ask -= dt) < 0) { this.ask = 1; this.near = this.trees.filter((t) => flat(t, player) < LOST); }
    for (const b of this.birds) {
      if (b.mode === 'pryč') {
        if ((b.wait -= dt) > 0) continue;
        const at = this.perch(player, view); b.wait = 1 + this.rand();
        if (!at) continue;
        b.pos.copy(at); b.tree = at.tree; b.hidden = false; b.spread = b.flap = 0; b.yaw = this.rand() * 2 * PI; b.settle();
        continue;
      }
      if (flat(b.pos, player) > LOST) { b.hidden = true; b.mode = 'pryč'; b.wait = this.rand() * 2; continue; }
      if (b.mode === 'letí') { b.neck = 0; if (b.flyTo(dt, b.site, { top: 9, lift: 2 })) b.settle(); continue; }
      b.rest(dt);
      if ((b.look -= dt) < 0) { b.look = 0.7 + this.rand() * 3; b.face = b.yaw + (this.rand() - 0.5) * 2; }
      b.yaw += Math.atan2(Math.sin(b.face - b.yaw), Math.cos(b.face - b.yaw)) * (1 - Math.exp(-14 * dt));
      // při zpěvu zvedne hlavu a pohupuje s ní
      b.voice = Math.max(0, b.voice - dt); b.neck = damp(b.neck, b.voice > 0 ? 0.55 + 0.25 * Math.sin(b.voice * 24) : 0, 18, dt);
      if ((b.song -= dt) < 0 && this.quiet < 0) { b.voice = 1.5; b.song = 12 + this.rand() * 18; this.quiet = 1.8 + this.rand() * 2; this.on.song?.(b.kind, b.pos); }
      const scared = apart(b.pos, player) < 8;
      if ((b.stay -= dt) > 0 && !scared) continue;
      const site = this.perch(player, null, b.pos); b.stay = 3;
      if (!site) continue;
      b.site = site; b.tree = site.tree; b.mode = 'letí'; b.air = 0; b.out = scared ? toward(player, b.pos) : toward(b.pos, site);
    }
  }
}
const BEAT = 0.055, BEATS = 11; // stejně jako zvuk v audio.js
/** Datel na kmeni listnáče, na straně obrácené k hráči. Někdy už tam sedí, než si ho hráč všimne, jindy přiletí. Je to občasné setkání: po jedné až dvou zastávkách uletí a pár minut je klid. */
export class Woodpecker extends Bird {
  constructor(rand, trees, on = {}) { super(rand); Object.assign(this, { trees: trees.filter((t) => t.leaf && t.s > 0.8), all: trees, on, size: 2.7, mode: 'pryč', wait: 15 + rand() * 45, left: 0, arrives: rand() < 0.5, trunk: new THREE.Vector3(0, 0, 1), bang: 9 }); }
  /** Místo na kmeni. unseen: jen tam, kam hráč ani kamera za ním právě nevidí. */
  spot(player, view, from, unseen = false) {
    const lens = view && { x: player.x - view.x * 6, y: player.y + 1, z: player.z - view.z * 6 };
    const near = this.trees.filter((t) => { const d = flat(t, player); return d > 10 && d < 32 && (!from || flat(t, from) > 8); }), all = this.all.filter((t) => flat(t, player) < 45);
    for (let i = 0; i < 14 && near.length; i++) {
      const t = near[Math.floor(this.rand() * near.length)], a = toward(t, player) + (this.rand() - 0.5) * 1.6;
      const ahead = view ? ((t.x - player.x) * view.x + (t.z - player.z) * view.z) / flat(t, player) : 1;
      if (view && !unseen && i < 9 && ahead < 0) continue;
      const out = new THREE.Vector3(Math.sin(a), 0, Math.cos(a)), y = 1.9 + this.rand() * 0.7, r = 0.36 - (y + 0.3) / 4.4 * 0.2; // kmen se nahoru zužuje
      const at = new THREE.Vector3(out.x * r * 0.97, y, out.z * r * 0.97);
      // kmen je natočený a nakloněný podle matice stromu
      const turn = new THREE.Matrix3().setFromMatrix4(t.m), local = out.clone().applyMatrix3(turn.clone().invert()).setY(0).normalize();
      at.set(local.x * r * 0.97, y, local.z * r * 0.97).applyMatrix4(t.m);
      const covered = hiddenFrom(player, at, all, t);
      if (unseen ? ahead > -0.25 && !(covered && hiddenFrom(lens, at, all, t)) : covered) continue;
      at.out = out; return at;
    }
    return null;
  }
  leave() { this.hidden = true; this.mode = 'pryč'; this.wait = 90 + this.rand() * 150; this.arrives = this.rand() < 0.5; }
  land(site) { this.mode = 'ťuká'; this.left--; this.stay = 35 + this.rand() * 45; this.drum = 2 + this.rand() * 4; this.bang = 9; this.trunk.copy(site.out); }
  update(dt, player, view) {
    if (this.mode === 'pryč') {
      if ((this.wait -= dt) > 0) return;
      const at = this.spot(player, view, null, !!view && !this.arrives); this.wait = 2.5;
      if (!at) return;
      this.hidden = false; this.left = this.rand() < 0.5 ? 1 : 2;
      if (!this.arrives) { this.pos.copy(at); this.spread = 0; this.land(at); return; }
      // z dálky, kde ještě není vidět, a ze strany hráče, ať neletí skrz vlastní kmen
      const a = Math.atan2(at.out.x, at.out.z) + (this.rand() < 0.5 ? -1 : 1) * (0.5 + this.rand() * 0.5), x = at.x + Math.sin(a) * 145, z = at.z + Math.cos(a) * 145;
      Object.assign(this, { site: at, mode: 'přilétá', air: 0, out: null, yaw: a + PI, speed: 9, rise: 0, turn: 0, spread: 1 }); this.pos.set(x, skyFloor(x, z), z); this.trunk.copy(at.out);
      return;
    }
    if (this.mode === 'přilétá') {
      const d = flat(this.pos, this.site); this.air += dt; this.neck = 0;
      if (flat(this.site, player) > 70) { this.mode = 'odlétá'; this.air = 2; this.out = this.yaw; return; }
      if (d < 14) { this.mode = 'letí'; this.air = 1; return; }
      this.fly(dt, toward(this.pos, this.site), { speed: 9, y: lerp(this.site.y + 1.2, Math.max(this.site.y, skyFloor(this.pos.x, this.pos.z)), smooth(16, 70, d)), rate: 1.5, climb: 5, sink: 6 });
      this.wings(dt, Math.sin(this.air * 5) < -0.5 ? 0.15 : 1, 26, 0.8, 0.1, 0);
      return;
    }
    if (this.mode === 'odlétá') { // nízko mezi stromy by narážel, vystoupá nad ně a zmizí v dálce
      this.air += dt; this.neck = 0; this.spread = damp(this.spread, 1, 9, dt);
      this.fly(dt, this.out, { speed: Math.min(9, 1 + this.air * 4), y: skyFloor(this.pos.x, this.pos.z), rate: 1, climb: 4 });
      this.wings(dt, Math.sin(this.air * 5) < -0.5 ? 0.15 : 1, 26, 0.8, 0.1, 0);
      if (flat(this.pos, player) > 110 || this.air > 40) this.leave();
      return;
    }
    if (flat(this.pos, player) > 70) { this.leave(); return; }
    if (this.mode === 'letí') { this.neck = 0; if (this.air > 0.5) this.trunk.copy(this.site.out); if (this.flyTo(dt, this.site, { top: 9, lift: 1.2, slope: 0.15 })) this.land(this.site); return; }
    this.rest(dt); this.bang += dt;
    if ((this.drum -= dt) < 0) { this.drum = 15 + this.rand() * 20; this.bang = 0; this.on.drum?.(this.pos); }
    const hit = this.bang < BEAT * BEATS; // mezi údery se zakloní a rozhlíží
    this.neck = hit ? 0.42 * (0.5 - 0.5 * Math.cos(this.bang / BEAT * 2 * PI)) : damp(this.neck, 0.16 + 0.12 * Math.sin(this.bang * 1.3), 6, dt);
    const scared = apart(this.pos, player) < 7;
    if ((this.stay -= dt) > 0 && !scared) return;
    const site = this.left > 0 ? this.spot(player, null, this.pos) : null;
    this.site = site; this.mode = site ? 'letí' : 'odlétá'; this.air = 0;
    this.out = site ? Math.atan2(this.trunk.x, this.trunk.z) : toward(player, this.pos) + (this.rand() < 0.5 ? -1 : 1) * 1.2; // ne skrz vlastní kmen
  }
}
