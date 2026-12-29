// Zvířené listí, jehličí, stébla a kamínky v suti: pár desítek lístků vykreslených najednou, které postava zvedne ze země.
import * as THREE from 'three';
import { clamp, smooth } from './utils.js';
import { grassAt, heightAt, litterAt, screeAt } from './terrain.js';

const MAX = 220, UP = new THREE.Vector3(0, 1, 0);
// from: z jaké výšky nad zemí vylétne, size: šířka a délka, fall: přitažlivost, drag: odpor vzduchu, sway: houpání při pádu, up: jak vysoko odlétne
const KINDS = {
  leaf: { size: [0.1, 0.14], fall: 3.6, drag: 2, sway: 1.6, up: 3.1, colors: [0xb9761c, 0x9a4316, 0x7a4a1c, 0xc79a2e, 0x5f3a18] },
  needle: { size: [0.026, 0.15], fall: 8, drag: 1.2, sway: 0.15, up: 3, colors: [0xa8682c, 0x7d4a1e, 0xc08244] },
  blade: { size: [0.018, 0.13], fall: 7, drag: 2, sway: 0.5, up: 1.8, colors: [0x5f7a2a, 0x7d8f3a] },
  grit: { size: [0.05, 0.065], fall: 9.8, drag: 0.4, sway: 0, up: 2.4, from: 0.22, colors: [0x6c7674, 0x59625f, 0x7d8580] },
};
const m = new THREE.Matrix4(), q = new THREE.Quaternion(), at = new THREE.Vector3(), scale = new THREE.Vector3(), color = new THREE.Color();
const FLAT = new THREE.Quaternion();

export class Litter {
  constructor(scene, random = Math.random) {
    this.random = random; this.next = 0; this.owed = 0; this.alive = 0;
    // lístek: kosočtverec přehnutý podél žilky
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, -0.5, 0.5, 0.12, -0.05, 0, 0, 0.5, -0.5, 0.12, -0.05], 3));
    geo.setIndex([0, 2, 1, 0, 3, 2]); geo.computeVertexNormals();
    this.mesh = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.9 }), MAX);
    this.mesh.frustumCulled = false; this.mesh.visible = false;
    for (let i = 0; i < MAX; i++) { this.mesh.setMatrixAt(i, m.makeScale(0, 0, 0)); this.mesh.setColorAt(i, color.set(0xffffff)); }
    this.bits = Array.from({ length: MAX }, () => ({ life: 0, p: new THREE.Vector3(), v: new THREE.Vector3(), axis: new THREE.Vector3(1, 0, 0), angle: 0, turn: 0, phase: 0, size: 1, kind: KINDS.leaf }));
    scene.add(this.mesh);
  }

  /** Kolik je pod postavou listí, jehličí a trávy. Na střechách, kmenech a mostech nic. */
  ground(pos) {
    if (pos.y > heightAt(pos.x, pos.z) + 0.25) return { leaf: 0, needle: 0, blade: 0, grit: 0 };
    const { leaf, needle } = litterAt(pos.x, pos.z);
    return { leaf, needle, grit: screeAt(pos.x, pos.z), blade: grassAt(pos.x, pos.z) * clamp(1 - (leaf + needle) * 1.5) };
  }

  add(kind, x, z, vx, vy, vz) {
    const r = this.random, k = KINDS[kind], i = this.next, b = this.bits[i];
    this.next = (i + 1) % MAX;
    b.kind = k; b.life = 1.1; b.down = false; b.phase = r() * 6.28; b.size = 0.75 + r() * 0.6;
    b.p.set(x, heightAt(x, z) + (k.from ?? 0.05), z); b.v.set(vx, vy, vz);
    b.axis.set(r() - 0.5, r() - 0.5, r() - 0.5).normalize(); b.angle = r() * 6.28; b.turn = (r() - 0.5) * 16;
    this.mesh.setColorAt(i, color.set(k.colors[Math.floor(r() * k.colors.length)]).multiplyScalar(0.8 + r() * 0.35));
    this.mesh.instanceColor.needsUpdate = true;
  }

  /** Zvedne n kousků za postavou, nebo dokola (ring). Vrací, kolik jich opravdu vzlétlo. */
  kick(pos, vel, n, { ring = 0, blades = false } = {}) {
    const r = this.random, g = this.ground(pos), sum = g.leaf + g.needle, speed = Math.hypot(vel.x, vel.z);
    let flown = 0;
    for (let i = 0; i < n; i++) {
      const pick = r();
      const kind = pick < g.leaf ? 'leaf' : pick < sum ? 'needle' : pick < sum + g.grit * 0.4 ? 'grit' : blades && r() < g.blade * 0.3 ? 'blade' : null;
      if (!kind) continue;
      const a = r() * 6.28, c = Math.cos(a), s = Math.sin(a), k = KINDS[kind];
      const out = ring ? ring * (0.5 + r() * 0.7) : 0.4 + speed * 0.12 * r(), along = ring ? 0.15 : 0.1 + r() * 0.3;
      const from = ring ? 0.3 : 0.22;
      const back = ring || speed < 0.1 ? 0 : 0.25 / speed;
      this.add(kind, pos.x - vel.x * back + c * from * r(), pos.z - vel.z * back + s * from * r(),
        vel.x * along + c * out, k.up * (0.45 + r() * 0.6) * (0.55 + 0.45 * clamp(ring ? ring / 3 : speed / 14)), vel.z * along + s * out);
      flown++;
    }
    return flown;
  }

  /** Kolo víří plynule, v zatáčce a rychlosti víc. */
  roll(pos, vel, turn, dt) {
    const speed = Math.hypot(vel.x, vel.z);
    this.owed += dt * smooth(2, 16, speed) * (46 + 40 * Math.abs(turn));
    const n = Math.floor(this.owed); this.owed -= n;
    return n ? this.kick(pos, vel, n) : 0;
  }

  update(dt) {
    if (!this.alive && !this.bits.some((b) => b.life > 0)) { this.mesh.visible = false; return; }
    this.alive = 0;
    this.bits.forEach((b, i) => {
      if (b.life <= 0) return;
      const k = b.kind, g = heightAt(b.p.x, b.p.z) + 0.03;
      if (b.down) b.life -= dt;
      else {
        const slow = Math.exp(-k.drag * dt);
        b.phase += dt * 5;
        b.v.x = b.v.x * slow + Math.cos(b.phase) * k.sway * dt * 2; b.v.z = b.v.z * slow + Math.sin(b.phase * 0.8) * k.sway * dt * 2;
        b.v.y = Math.max(b.v.y - k.fall * dt, -k.fall / k.drag);
        b.p.addScaledVector(b.v, dt); b.angle += b.turn * dt; b.turn *= Math.exp(-0.7 * dt);
        if (b.p.y <= g && b.v.y < 0) { b.down = true; b.p.y = g; }
      }
      q.setFromAxisAngle(b.axis, b.angle);
      if (b.down) q.slerp(FLAT.setFromAxisAngle(UP, b.phase), smooth(1.1, 0.95, b.life));
      const fade = clamp(b.life / 0.35) * b.size;
      if (b.life > 0) this.alive++;
      this.mesh.setMatrixAt(i, m.compose(at.copy(b.p), q, scale.set(k.size[0] * fade, k.size[1] * fade, k.size[1] * fade)));
    });
    this.mesh.visible = this.alive > 0; this.mesh.instanceMatrix.needsUpdate = true;
  }
}
