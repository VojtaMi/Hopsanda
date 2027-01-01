// Motoráček s přívěsným vozem. Vyjede z jednoho tunelu, zmizí ve druhém a po chvíli se vrací.
import * as THREE from 'three';
import { angleDiff, clamp } from './utils.js';
import { MOUTHS, RAIL_LENGTH, RAIL_Y as Y, railAt, railNear } from './railplan.js';
import { addMover } from './solids.js';
import { Builder } from './builder.js';

const SPEED = 13, CREEP = 2.2, LONG = 12.4, GAP = 0.9, HALF_W = 1.36, ROOF = 3.72, BOGIE = 4; // délka vozu, mezera mezi vozy, půlka šířky, výška střechy
const TOTAL = 2 * LONG + GAP;
const roof = (x) => Y + ROOF - 0.32 * (x / HALF_W) ** 2;

/** Vůz, kabina se světly je na konci +z. */
function car() {
  const b = new Builder().at(0, 0, 0), glow = new Builder().at(0, 0, 0);
  const RED = 0xa32a22, CREAM = 0xe8d9b0, DARK = 0x2a2826, L = LONG - 0.5;
  // obrys průřezu: skříň s oblou střechou
  const body = (y0, y1, w, color, l = L) => b.box(w * 2, y1 - y0, l, color, 0, (y0 + y1) / 2, 0);
  body(0.75, 1.95, HALF_W, RED); body(1.95, 2.08, HALF_W + 0.02, CREAM); body(2.08, 3.08, HALF_W, CREAM); body(3.08, 3.2, HALF_W + 0.02, RED);
  const top = new THREE.Shape(); top.moveTo(-HALF_W - 0.08, 3.2);
  for (let i = 0; i <= 8; i++) { const x = (i / 4 - 1) * HALF_W; top.lineTo(x, ROOF - 0.32 * (x / HALF_W) ** 2); }
  top.lineTo(HALF_W + 0.08, 3.2); top.closePath();
  b.add(new THREE.ExtrudeGeometry(top, { depth: L + 0.3, bevelEnabled: false }), 0x77746c, 0, 0, -(L + 0.3) / 2);
  b.box(0.7, 0.22, 1.5, 0x5d5a54, 0, ROOF, -1.5).box(0.5, 0.2, 0.8, 0x5d5a54, 0, ROOF, 2.6);
  // podvozek, kola, nárazníky
  b.box(2.3, 0.3, L - 0.4, DARK, 0, 0.66, 0).box(1.9, 0.45, 2.6, DARK, 0, 0.5, 0);
  const wheel = new THREE.CylinderGeometry(0.42, 0.42, 0.12, 12).rotateZ(Math.PI / 2);
  for (const t of [-1, 1]) {
    b.box(1.9, 0.3, 2.7, DARK, 0, 0.58, t * BOGIE);
    for (const k of [-0.95, 0.95]) for (const s of [-0.78, 0.78]) b.add(wheel, 0x3b3835, s, 0.62, t * BOGIE + k);
    for (const s of [-0.85, 0.85]) b.add(new THREE.CylinderGeometry(0.17, 0.1, 0.4, 8).rotateX(t * Math.PI / 2), DARK, s, 0.95, t * (L / 2 + 0.2));
  }
  // okna svítí do podvečera, dveře a čelo
  const pane = (x, z, w) => { for (const s of [-1, 1]) { b.box(0.04, 0.84, w + 0.12, 0x6d4630, s * HALF_W, 2.55, z); glow.box(0.05, 0.7, w, 0xffc98a, s * (HALF_W + 0.005), 2.55, z); } };
  for (let i = 0; i < 6; i++) pane(0, -3.3 + i * 1.32, 1);
  for (const z of [-L / 2 + 1, L / 2 - 1.35]) for (const s of [-1, 1]) {
    b.box(0.05, 2.1, 0.9, 0x8a211b, s * (HALF_W + 0.005), 1.98, z); glow.box(0.05, 0.65, 0.5, 0xd9a672, s * (HALF_W + 0.02), 2.55, z);
  }
  const front = L / 2;
  for (const x of [-0.82, 0, 0.82]) b.box(0.72, 0.8, 0.05, 0x1d2428, x, 2.6, front);
  b.box(2.4, 0.16, 0.06, CREAM, 0, 1.5, front).box(0.8, 2, 0.05, 0x3a3532, 0, 1.95, -front); // přechod do druhého vozu
  for (const x of [-0.85, 0.85]) glow.add(new THREE.CylinderGeometry(0.17, 0.17, 0.1, 12).rotateX(Math.PI / 2), 0xfff0c8, x, 1.3, front + 0.04);
  glow.add(new THREE.CylinderGeometry(0.14, 0.14, 0.1, 12).rotateX(Math.PI / 2), 0xfff0c8, 0, 3.22, front + 0.06);
  return [b.geometry(), glow.geometry()];
}

/** horn(místo): houkání. */
export function createTrain(scene, { horn } = {}) {
  const [body, lights] = car(), group = new THREE.Group();
  const paint = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, envMapIntensity: 0.6 }), shine = new THREE.MeshBasicMaterial({ vertexColors: true, color: new THREE.Color(1.3, 1.2, 1.05) });
  const cars = [0, 1].map((i) => {
    const mesh = new THREE.Mesh(body, paint);
    mesh.castShadow = mesh.receiveShadow = true; mesh.add(new THREE.Mesh(lights, shine)); group.add(mesh);
    return { mesh, flip: i ? Math.PI : 0, solid: addMover({ x: 0, z: 0, hw: HALF_W + 0.08, hd: LONG / 2, top: roof, bottom: Y + 0.2, off: true }) };
  });
  scene.add(group);
  // s = jižní čelo vlaku, celý vlak je vždy severně od něj
  const t = { s: 0, v: 0, dir: 1, wait: 25, honk: 0, group, cars, pos: new THREE.Vector3(), rider: null };
  const START = [MOUTHS[0] - 6, MOUTHS[1] + 6 + TOTAL]; // vlak je celý za tmou v tunelu
  const place = () => cars.forEach((c, i) => {
    const mid = t.s - LONG / 2 - i * (LONG + GAP), a = railAt(clamp(mid - BOGIE, 0, RAIL_LENGTH)), b = railAt(clamp(mid + BOGIE, 0, RAIL_LENGTH));
    c.x = (a.x + b.x) / 2; c.z = (a.z + b.z) / 2; c.yaw = Math.atan2(b.x - a.x, b.z - a.z);
    c.mesh.position.set(c.x, Y, c.z); c.mesh.rotation.y = c.yaw + c.flip; c.solid.move(c.x, c.z, c.yaw);
  });
  const show = (on) => { group.visible = on; for (const c of cars) c.solid.off = !on; };
  /** Vyjede hned. */
  t.go = () => { t.wait = 0; };
  t.out = () => group.visible;
  show(false);

  /** Hráč na střeše jede s vlakem. Po odrazu si jeho rychlost nechá, při dopadu ji zase odečte. */
  const carry = (p, before, dt) => {
    const on = p && p.grounded ? before.findIndex((c) => {
      const dx = p.pos.x - c.x, dz = p.pos.z - c.z, k = Math.cos(c.yaw), n = Math.sin(c.yaw), side = dx * k - dz * n;
      return Math.abs(side) <= HALF_W + 0.1 && Math.abs(dx * n + dz * k) <= LONG / 2 && Math.abs(p.pos.y - roof(side)) < 0.2;
    }) : -1;
    const c = cars[on], vx = c ? (c.x - before[on].x) / dt : 0, vz = c ? (c.z - before[on].z) / dt : 0;
    if (c) {
      const turn = angleDiff(before[on].yaw, c.yaw), k = Math.cos(turn), n = Math.sin(turn), dx = p.pos.x - before[on].x, dz = p.pos.z - before[on].z;
      p.pos.x = c.x + dx * k + dz * n; p.pos.z = c.z - dx * n + dz * k; p.yaw += turn;
      if (!t.rider) { p.vel.x -= vx; p.vel.z -= vz; }
      t.rider = { vx, vz };
    } else if (t.rider) {
      if (p && !p.grounded) { p.vel.x += t.rider.vx; p.vel.z += t.rider.vz; }
      t.rider = null;
    }
  };

  t.update = (dt, player) => {
    if (!group.visible) {
      if ((t.wait -= dt) > 0) return;
      t.s = t.dir > 0 ? START[0] : START[1]; t.v = SPEED; t.honk = 0; t.near = false;
      show(true); place();
      horn?.(t.pos.set(cars[0].x, Y + 2, cars[0].z));
    }
    const nose = t.dir > 0 ? t.s : t.s - TOTAL;
    // hráč na kolejích: zahoukat a přibrzdit
    let blocked = false;
    if (player && player.pos.y > Y - 1.5 && player.pos.y < Y + 2.6) {
      const n = railNear(player.pos.x, player.pos.z), gap = n ? (n.s - nose) * t.dir : -1;
      blocked = !!n && n.d < 2 && gap > -1 && gap < 45;
    }
    t.honk -= dt;
    if (blocked && t.honk <= 0) { t.honk = 3.5; horn?.(t.pos); }
    const goal = blocked ? CREEP : SPEED;
    t.v += clamp(goal - t.v, -4.5 * dt, 1.6 * dt);
    const before = cars.map(({ x, z, yaw }) => ({ x, z, yaw }));
    t.s += t.v * t.dir * dt;
    place();
    if (dt > 0) carry(player, before, dt);
    const lead = cars[t.dir > 0 ? 0 : 1];
    t.pos.set(lead.x, Y + 2, lead.z);
    const left = t.dir > 0 ? START[1] - t.s : t.s - START[0];
    if (!t.near && left < TOTAL + 70) { t.near = true; horn?.(t.pos); } // před tunelem
    if (left <= 0) { show(false); t.rider = null; t.dir = -t.dir; t.wait = 80 + Math.random() * 70; }
  };
  return t;
}
