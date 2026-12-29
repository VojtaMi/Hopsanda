// Společný základ ptáků: let, mávání, dosedání a výška, ve které je volno.
import * as THREE from 'three';
import { CASTLE, TOWN, heightAt } from './terrain.js';
import { angleDiff, clamp, damp, smooth } from './utils.js';

export const PI = Math.PI, AWAY = 330; // dál než AWAY od hráče ptáci mizí
export const flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
export const apart = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
export const toward = (a, b) => Math.atan2(b.x - a.x, b.z - a.z);

/** Nejnižší bezpečná výška letu: nad stromy, nad městem a hradem výš kvůli věžím. */
export const skyFloor = (x, z) => heightAt(x, z) + 24 + 42 * smooth(65, 40, Math.hypot(x - CASTLE.x, z - CASTLE.z)) + 22 * smooth(110, 70, Math.hypot(x - TOWN.x, z - TOWN.z));

/** Společný let: zatáčí omezenou rychlostí a do zatáčky se naklání. spread: 0 složená křídla, 1 roztažená. */
export class Bird {
  constructor(rand) { Object.assign(this, { rand, hidden: true, pos: new THREE.Vector3(), yaw: 0, turn: 0, speed: 0, rise: 0, spread: 0, beat: rand() * 6, flap: 0, bend: 0, neck: 0, size: 1 }); }
  fly(dt, dir, { speed, y, rate = 1, climb = 3, sink = 3 }) {
    this.turn = damp(this.turn, clamp(angleDiff(this.yaw, dir) * 2.2, -rate, rate), 4, dt);
    this.yaw += this.turn * dt;
    this.speed = damp(this.speed, speed, 1.6, dt);
    this.rise = damp(this.rise, clamp((y - this.pos.y) * 0.9, -sink, climb), 3, dt);
    this.pos.x += Math.sin(this.yaw) * this.speed * dt; this.pos.z += Math.cos(this.yaw) * this.speed * dt; this.pos.y = Math.max(this.pos.y + this.rise * dt, heightAt(this.pos.x, this.pos.z) + 0.05);
  }
  /** Mávání: effort 0 je plachtění s křídly v úhlu hold, 1 plný záběr. */
  wings(dt, effort, rate, amp, hold = 0.1, tip = 0.1) {
    this.beat += dt * rate; this.effort = damp(this.effort ?? 0, effort, 4, dt);
    this.flap = hold + this.effort * amp * Math.sin(this.beat); this.bend = tip + this.effort * amp * 0.7 * Math.sin(this.beat - 1);
  }
  /** Přelet na místo site včetně vzletu a dosednutí, air počítá čas letu. Vrací true, když sedí. */
  flyTo(dt, site, { top = 8, lift = 3, slope = 0.3, rate = 2, climb = 4.5, beat = 26, amp = 0.8, tip = 0 } = {}) {
    this.air += dt; this.spread = damp(this.spread, 1, 9, dt);
    const d = flat(this.pos, site), dir = toward(this.pos, site), k = clamp(1 - this.air / 0.9);
    this.fly(dt, dir + angleDiff(dir, this.out ?? dir) * k, { speed: Math.min(top, 0.4 + d * 0.6, 2 + this.air * 4), y: site.y + Math.min(lift, d * slope), rate: rate + 9 / Math.max(d, 0.6), climb, sink: 4.5 });
    this.wings(dt, d > 6 && Math.sin(this.air * 5) < -0.5 ? 0.15 : 1, beat, amp, 0.1, tip);
    if (d > 0.7) return false;
    for (const a of ['x', 'y', 'z']) this.pos[a] = damp(this.pos[a], site[a], 6, dt);
    if (Math.abs(this.pos.y - site.y) > 0.05 && this.air < 40) return false;
    this.pos.copy(site); this.speed = this.rise = this.turn = 0; this.out = null;
    return true;
  }
  /** Složí křídla a stojí. */
  rest(dt) { this.spread = damp(this.spread, 0, 8, dt); this.flap *= Math.exp(-8 * dt); this.bend *= Math.exp(-8 * dt); this.effort = 0; }
}
/** Směr letu po kruhu kolem at, zdálky míří rovnou k němu. */
export const orbit = (bird, at, radius, side) => toward(at, bird.pos) + side * PI / 2 * (1 + clamp((flat(bird.pos, at) - radius) / radius, -0.6, 1));
