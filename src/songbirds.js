// Zpěváci na stromech a datel na kmeni. Každý zpěv a ťukání vychází z ptáka, kterého jde najít očima.
import * as THREE from 'three';
import { Bird, PI, apart, flat, toward } from './flight.js';
import { leafy } from './vegetation.js';
import { clamp, damp } from './utils.js';

const NEAR = 12, FAR = 42, LOST = 78, EYES = 1.7;
/** Stromy jako tvary na dosedání: matice z vegetace, velikost a koule místo koruny. */
export function forest(veg) {
  const size = new THREE.Vector3();
  const tree = (m, leaf) => { const s = size.setFromMatrixScale(m).x, h = size.y, [x, y, z] = m.elements.slice(12); return { m, leaf, s, x, y, z, cy: y + (leaf ? 5.7 : 5) * h, cr: (leaf ? 2.7 : 2.1) * s, ch: (leaf ? 2.9 : 4.2) * h }; };
  return [...veg.spruces.map((m) => tree(m, false)), ...veg.leafy.map((m) => tree(m, true))];
}
let crown = null;
/** Vrcholy koruny listnáče, na kterých jde sedět shora. Smrk má jen špičku. */
function crownTops() {
  if (crown) return crown;
  const p = leafy().attributes.position, out = [];
  for (let k = 0; k < 14; k++) {
    const a = k * 2.4, tilt = k ? 0.35 + (k % 3) * 0.25 : 0, dx = Math.cos(a) * tilt, dz = Math.sin(a) * tilt;
    let best = 0, top = -1e9;
    for (let i = 0; i < p.count; i++) { const v = p.getX(i) * dx + p.getY(i) + p.getZ(i) * dz; if (v > top) { top = v; best = i; } }
    const v = new THREE.Vector3().fromBufferAttribute(p, best);
    if (!out.some((o) => o.distanceTo(v) < 0.01)) out.push(v);
  }
  return (crown = out);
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

const VOICE = { kos: 3, sykora: 2.5, penkava: 2.6 };
class Singer extends Bird {
  constructor(rand, kind) { super(rand); Object.assign(this, { kind, size: VOICE[kind], mode: 'pryč', wait: rand(), voice: 0 }); }
  settle() { Object.assign(this, { mode: 'sedí', stay: 14 + this.rand() * 30, song: 2 + this.rand() * 14, look: 1 }); this.face = this.yaw; }
}
/** Šest zpěváků kolem hráče. Kdo zůstane daleko vzadu, objeví se na jiném stromě v okolí. */
export class Choir {
  constructor(rand, trees, on = {}) {
    Object.assign(this, { rand, trees, on, quiet: 1, near: [], ask: 0 });
    this.birds = ['kos', 'sykora', 'penkava', 'kos', 'sykora', 'penkava'].map((k) => new Singer(rand, k));
  }
  /** Volné místo na stromě, na které hráč od země vidí. */
  perch(player, view, from) {
    const { rand } = this, within = (far) => this.near.filter((t) => { const d = flat(t, player); return d > NEAR && d < far; });
    let near = within(FAR); if (near.length < 4) near = within(60); // na volném prostranství i dál
    let spare = null;
    for (let i = 0; i < 26 && near.length; i++) {
      const t = near[Math.floor(rand() * near.length)], tops = crownTops(), v = t.leaf ? tops[Math.floor(rand() * tops.length)] : TIP;
      if (this.birds.some((b) => !b.hidden && b.tree === t) || from && flat(t, from) < 6) continue;
      const at = v.clone().applyMatrix4(t.m), ahead = view ? ((at.x - player.x) * view.x + (at.z - player.z) * view.z) / flat(at, player) : 1;
      at.y -= 0.02; at.tree = t;
      if (hiddenFrom(player, at, this.near, t)) continue;
      if (ahead > 0.2 || i > 15) return at;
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
const TIP = new THREE.Vector3(0, 10.27, 0);

const BEAT = 0.055, BEATS = 11; // stejně jako zvuk v audio.js
/** Datel na kmeni listnáče, na straně obrácené k hráči. */
export class Woodpecker extends Bird {
  constructor(rand, trees, on = {}) { super(rand); Object.assign(this, { trees: trees.filter((t) => t.leaf && t.s > 0.8), all: trees, on, size: 2.7, mode: 'pryč', wait: 2, trunk: new THREE.Vector3(0, 0, 1), bang: 9 }); }
  spot(player, view, from) {
    const near = this.trees.filter((t) => { const d = flat(t, player); return d > 10 && d < 32 && (!from || flat(t, from) > 8); }), all = this.all.filter((t) => flat(t, player) < 45);
    for (let i = 0; i < 14 && near.length; i++) {
      const t = near[Math.floor(this.rand() * near.length)], a = toward(t, player) + (this.rand() - 0.5) * 1.6;
      if (view && i < 9 && (t.x - player.x) * view.x + (t.z - player.z) * view.z < 0) continue;
      const out = new THREE.Vector3(Math.sin(a), 0, Math.cos(a)), y = 1.9 + this.rand() * 0.7, r = 0.36 - (y + 0.3) / 4.4 * 0.2; // kmen se nahoru zužuje
      const at = new THREE.Vector3(out.x * r * 0.97, y, out.z * r * 0.97);
      // kmen je natočený a nakloněný podle matice stromu
      const turn = new THREE.Matrix3().setFromMatrix4(t.m), local = out.clone().applyMatrix3(turn.clone().invert()).setY(0).normalize();
      at.set(local.x * r * 0.97, y, local.z * r * 0.97).applyMatrix4(t.m);
      if (hiddenFrom(player, at, all, t)) continue;
      at.out = out; return at;
    }
    return null;
  }
  land(site) { this.mode = 'ťuká'; this.stay = 35 + this.rand() * 45; this.drum = 2 + this.rand() * 4; this.bang = 9; this.trunk.copy(site.out); }
  update(dt, player, view) {
    if (this.mode === 'pryč') {
      if ((this.wait -= dt) > 0) return;
      const at = this.spot(player, view); this.wait = 2.5;
      if (at) { this.pos.copy(at); this.hidden = false; this.spread = 0; this.land(at); }
      return;
    }
    if (flat(this.pos, player) > 70) { this.hidden = true; this.mode = 'pryč'; this.wait = 4 + this.rand() * 14; return; }
    if (this.mode === 'letí') { this.neck = 0; if (this.air > 0.5) this.trunk.copy(this.site.out); if (this.flyTo(dt, this.site, { top: 9, lift: 1.2, slope: 0.15 })) this.land(this.site); return; }
    this.rest(dt); this.bang += dt;
    if ((this.drum -= dt) < 0) { this.drum = 11 + this.rand() * 15; this.bang = 0; this.on.drum?.(this.pos); }
    const hit = this.bang < BEAT * BEATS; // mezi údery se zakloní a rozhlíží
    this.neck = hit ? 0.42 * (0.5 - 0.5 * Math.cos(this.bang / BEAT * 2 * PI)) : damp(this.neck, 0.16 + 0.12 * Math.sin(this.bang * 1.3), 6, dt);
    const scared = apart(this.pos, player) < 7;
    if ((this.stay -= dt) > 0 && !scared) return;
    const site = this.spot(player, null, this.pos); this.stay = 3;
    if (site) { this.site = site; this.mode = 'letí'; this.air = 0; this.out = Math.atan2(this.trunk.x, this.trunk.z); }
  }
}
