// Čapí pár na stodole velkého statku: klape v hnízdě, krouží nad dvorem a chodí po louce.
import * as THREE from 'three';
import { Builder } from './builder.js';
import { Bird, PI, apart, flat, orbit, toward } from './flight.js';
import { groundAt } from './solids.js';
import { FARMS, fieldAt, forestAt, heightAt, pathDist } from './terrain.js';
import { angleDiff, clamp, damp, rng } from './utils.js';

/** Hnízdo sedí na hřebeni stodoly nad vraty, ať je vidět ze dvora. */
export function nestAt() {
  const f = FARMS[0], u = 1, v = -8.6, x = f.x + u * Math.cos(f.rot) + v * Math.sin(f.rot), z = f.z - u * Math.sin(f.rot) + v * Math.cos(f.rot);
  return { x, y: Math.max(groundAt(x, z), heightAt(x, z) + 8), z };
}
export function nestMesh({ x, y, z }) {
  const b = new Builder().at(x, y, z), rand = rng(31);
  b.add(new THREE.CylinderGeometry(1.05, 0.7, 0.55, 12), 0x5e4a36, 0, 0.12, 0).add(new THREE.CylinderGeometry(0.85, 0.85, 0.05, 12), 0x8d7a55, 0, 0.4, 0);
  for (let i = 0; i < 60; i++) { const a = rand() * 6.28, r = 0.85 + rand() * 0.2; b.add(new THREE.CylinderGeometry(0.014, 0.024, 0.7 + rand() * 0.6, 4), i % 3 ? 0x6d563e : 0x8a7050, Math.sin(a) * r, 0.05 + rand() * 0.38, Math.cos(a) * r, PI / 2 + (rand() - 0.5) * 0.5, a + PI / 2 + (rand() - 0.5) * 0.7, 0); }
  return b.mesh(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, envMapIntensity: 0.5 }));
}

export class Stork extends Bird {
  constructor(rand, nest, i, on) {
    super(rand);
    const seat = new THREE.Vector3(nest.x + (i ? 0.38 : -0.38), nest.y + 0.42, nest.z + (i ? 0.15 : -0.15));
    Object.assign(this, { nest, seat, on, hidden: false, size: 1.35, yaw: rand() * 6.28, mode: 'v hnízdě', wait: 8 + rand() * 25, clap: 0, step: 0 }); this.pos.copy(seat); this.face = this.yaw;
  }
  /** Louka nebo pastvina kousek od statku. */
  meadow(player) {
    for (let i = 0; i < 40; i++) {
      const a = this.rand() * 2 * PI, d = 32 + this.rand() * 45, x = this.nest.x + Math.sin(a) * d, z = this.nest.z + Math.cos(a) * d, { field, inside } = fieldAt(x, z);
      if (FARMS.some((f) => Math.hypot(x - f.x, z - f.z) < 26) || inside > -2 && field.kind !== 'pastvina' || Math.abs(inside) < 2 || forestAt(x, z) > 0.15 || pathDist(x, z) < 4 || Math.hypot(x - player.x, z - player.z) < 25) continue;
      return new THREE.Vector3(x, heightAt(x, z), z);
    }
    return null;
  }
  go(site, home) { Object.assign(this, { mode: 'letí', site, home, air: 0, out: this.yaw }); this.on.wings?.(this.pos, true); }
  clatter() { this.clap = 2.4; this.on.clatter?.(this.pos); }
  update(dt, player, mate) {
    this.clap = Math.max(0, this.clap - dt);
    if (this.mode === 'letí') {
      this.neck = 0;
      if (!this.flyTo(dt, this.site, { top: 10, lift: 7, slope: 0.3, rate: 1, beat: 9.5, amp: 0.5, tip: -0.05 })) return;
      if (this.home) { this.mode = 'v hnízdě'; this.wait = 25 + this.rand() * 40; this.clatter(); if (mate.mode === 'v hnízdě') mate.clap = 2.4; } // vítají se spolu
      else { this.mode = 'na louce'; this.wait = 40 + this.rand() * 50; this.goal = null; this.pause = 1; this.ground = this.site.clone(); }
      this.face = this.yaw;
      return;
    }
    if (this.mode === 'krouží') {
      this.air += dt; this.spread = damp(this.spread, 1, 8, dt); this.neck = 0;
      this.fly(dt, orbit(this, this.nest, 20, 1), { speed: Math.min(9, 2 + this.air * 3), y: this.nest.y + 20, rate: 0.9, climb: 3 });
      this.wings(dt, this.air < 7 || Math.sin(this.air) > 0.75 ? 1 : 0, 9, 0.45, 0.08, 0.02);
      if (this.air > this.wait) this.go(this.seat, true);
      return;
    }
    this.spread = damp(this.spread, 0, 6, dt); this.bend *= Math.exp(-6 * dt); this.effort = 0;
    this.yaw += clamp(angleDiff(this.yaw, this.face), -1.6 * dt, 1.6 * dt);
    if (this.mode === 'v hnízdě') {
      this.flap *= Math.exp(-6 * dt);
      this.neck = damp(this.neck, this.clap > 0.3 ? 2.1 + 0.08 * Math.sin(this.clap * 50) : 0, 5, dt); // hlavu zvrátí na záda
      if (apart(this.pos, player) < 4) { this.wait = 14; this.mode = 'krouží'; this.air = 0; this.on.wings?.(this.pos, true); return; }
      if ((this.wait -= dt) > 0) return;
      this.wait = 15 + this.rand() * 25;
      if (mate.mode !== 'v hnízdě' || this.rand() < 0.3) { this.clatter(); this.face += (this.rand() - 0.5) * 2; return; } // jeden vždy hlídá
      if (this.rand() < 0.4) { this.mode = 'krouží'; this.air = 0; this.wait = 24 + this.rand() * 14; this.on.wings?.(this.pos, true); return; }
      const site = this.meadow(player); if (site) this.go(site, false);
      return;
    }
    // na louce: pár kroků, zastaví se a klovne do trávy
    let want = 0;
    if (this.goal) {
      const d = flat(this.pos, this.goal); this.face = toward(this.pos, this.goal);
      if (d < 0.3) { this.goal = null; this.pause = 1.5 + this.rand() * 3; this.peck = this.rand() < 0.75 ? 1.1 : 0; } else want = 0.75 * clamp(1 - Math.abs(angleDiff(this.yaw, this.face)));
    } else if ((this.pause -= dt) < 0) {
      const a = this.rand() * 2 * PI, r = 2 + this.rand() * 7, x = this.ground.x + Math.sin(a) * r, z = this.ground.z + Math.cos(a) * r, { field, inside } = fieldAt(x, z);
      this.pause = 0.3; if (Math.abs(inside) > 1 && (inside < 0 || field.kind === 'pastvina')) this.goal = { x, z };
    }
    this.speed = damp(this.speed, want, 6, dt); this.step += this.speed * dt * 4.6;
    this.flap = damp(this.flap, 0.5 * clamp(this.speed / 0.6) * Math.sin(this.step), 14, dt);
    this.pos.x += Math.sin(this.yaw) * this.speed * dt; this.pos.z += Math.cos(this.yaw) * this.speed * dt; this.pos.y = heightAt(this.pos.x, this.pos.z);
    this.peck = Math.max(0, (this.peck ?? 0) - dt); this.neck = damp(this.neck, this.peck > 0.25 ? -2.0 : -0.12 * Math.sin(this.step * 2) * clamp(this.speed), 7, dt);
    if ((this.wait -= dt) < 0 || apart(this.pos, player) < 14) this.go(this.seat, true);
  }
}
export class Storks {
  constructor(rand, nest, on = {}) { this.nest = nest; this.birds = [0, 1].map((i) => new Stork(rand, nest, i, on)); }
  update(dt, player) {
    if (flat(player, this.nest) > 380) return;
    const [a, b] = this.birds; a.update(dt, player, b); b.update(dt, player, a);
  }
}
