// Vlaky: vyjedou z jednoho tunelu, zmizí ve druhém a za dvě až čtyři a půl minuty jede jiný opačně. Na střeše se dá svézt.
import * as THREE from 'three';
import { angleDiff, clamp } from './utils.js';
import { MOUTHS, RAIL_LENGTH, RAIL_Y as Y, railAt, railNear } from './railplan.js';
import { addMover } from './solids.js';
import { TRAINS } from './wagons.js';
import { CROSSING } from './railway.js';

const CREEP = 2.2, GAP = 0.9, HALF_W = 1.44; // krok před hráčem, mezera mezi vozy, půlka šířky

/** horn(druh, místo): houkání. */
export function createTrain(scene, { horn } = {}) {
  const paint = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, envMapIntensity: 0.6 }), shine = new THREE.MeshBasicMaterial({ vertexColors: true, color: new THREE.Color(1.3, 1.2, 1.05) });
  const sets = TRAINS.map((def) => {
    const group = new THREE.Group(); let ahead = 0;
    const cars = def.cars.map((c) => {
      const mesh = new THREE.Mesh(c.body, paint); mesh.castShadow = mesh.receiveShadow = true;
      if (c.glow) mesh.add(new THREE.Mesh(c.glow, shine));
      group.add(mesh);
      const top = (x, z) => Y + c.top(x, z), car = { mesh, x: 0, z: 0, yaw: 0, long: c.long, bogie: c.bogie, back: !!c.back, ahead: ahead + c.long / 2, solid: addMover({ x: 0, z: 0, hw: HALF_W, hd: c.long / 2, top, bottom: Y + 0.2, off: true }) };
      ahead += c.long + GAP;
      return car;
    });
    group.visible = false; scene.add(group);
    return { def, group, cars, total: ahead - GAP };
  });
  // První vlak přijede kdykoli do čtyř a půl minuty, ať nezačíná každá hra stejně.
  // s = jižní konec vlaku, cars[0] je vždy v čele. ride = rychlost střechy pod hráčem, platí i při skoku.
  const t = { s: 0, v: 0, dir: Math.random() < 0.5 ? 1 : -1, wait: 30 + Math.random() * 240, honk: 0, run: 0, pos: new THREE.Vector3(), shift: { x: 0, z: 0, yaw: 0 }, ride: null, sets };
  const use = (i) => { t.kind = i; Object.assign(t, sets[i]); };
  /** Další vlak je náhodný podle often, klidně i stejný jako minule. */
  const draw = () => {
    let pick = Math.random() * sets.reduce((n, s) => n + s.def.often, 0);
    return Math.max(0, sets.findIndex((s) => (pick -= s.def.often) < 0));
  };
  use(draw());
  const start = () => t.dir > 0 ? MOUTHS[0] - 6 : MOUTHS[1] + 6 + t.total; // celý vlak je za tmou v tunelu
  const place = () => {
    const nose = t.dir > 0 ? t.s : t.s - t.total;
    for (const c of t.cars) {
      const mid = nose - t.dir * c.ahead, at = (s) => railAt(clamp(s, 0, RAIL_LENGTH)), a = at(mid - t.dir * c.bogie), b = at(mid + t.dir * c.bogie);
      c.x = (a.x + b.x) / 2; c.z = (a.z + b.z) / 2; c.yaw = Math.atan2(b.x - a.x, b.z - a.z) + (c.back ? Math.PI : 0);
      c.mesh.position.set(c.x, Y, c.z); c.mesh.rotation.y = c.yaw; c.solid.move(c.x, c.z, c.yaw);
    }
    t.pos.set(t.cars[0].x, Y + 2, t.cars[0].z);
  };
  const show = (on) => { t.group.visible = on; for (const c of t.cars) c.solid.off = !on; };
  const honk = () => { t.honk = 3.5; horn?.(t.def.horn, t.pos); };
  /** Kde čelo houká: na jih před přejezdem a před tunelem, na sever při výjezdu a před přejezdem. */
  const posts = () => t.dir > 0 ? [CROSSING.s - 70, MOUTHS[1] - 65] : [Infinity, CROSSING.s + 70];
  const leave = () => { show(false); t.ride = null; t.dir = -t.dir; t.wait = 120 + Math.random() * 150; use(draw()); };
  t.out = () => t.group.visible;
  /** Vyjede hned, případně jiný vlak podle id. */
  t.go = (id) => { if (id) { show(false); use(sets.findIndex((s) => s.def.id === id)); } t.wait = 0; };

  /** Vůz, na kterém hráč stojí. */
  const under = (p) => p?.grounded && t.out() ? t.cars.find((c) => {
    const dx = p.pos.x - c.x, dz = p.pos.z - c.z, k = Math.cos(c.yaw), n = Math.sin(c.yaw), x = dx * k - dz * n, z = dx * n + dz * k;
    return Math.abs(x) <= HALF_W && Math.abs(z) <= c.long / 2 && Math.abs(p.pos.y - c.solid.top(x, z)) < 0.2;
  }) : undefined;

  /**
   * Volá se hned po každém kroku hráče. Od nástupu do dopadu na zem je jeho rychlost vůči vlaku, i při skoku ze střechy na střechu.
   * Jinak by ho ve vzduchu brzdil odpor vůči zemi a vlak by mu ujel.
   */
  t.board = (p) => {
    const c = under(p), moved = Math.hypot(p.pos.x - last.x, p.pos.z - last.z); last.copy(p.pos);
    if (c) { if (!t.ride) { const v = velocity(c); p.vel.x -= v.x; p.vel.z -= v.z; } t.ride = velocity(c); }
    else if (t.ride && p.grounded) { // je na zemi, pokud se tam nepřenesl, rychlost vlaku mu zůstane
      if (moved < 3) { p.vel.x += t.ride.x; p.vel.z += t.ride.z; }
      t.ride = null;
    }
  };
  const last = new THREE.Vector3();

  /**
   * Co z vlaku slyší posluchač v místě ear: body je nejbližší bod soupravy, odtud zní kola, bend posun tónu houkačky v centech.
   * Posun vychází z toho, jak rychle se čelo vlaku přibližuje, takže na střeše vlaku je nulový.
   */
  const body = new THREE.Vector3(); let far = null, bend = 0;
  t.hear = (ear, dt) => {
    let best = Infinity;
    for (const c of t.cars) {
      const k = Math.sin(c.yaw), n = Math.cos(c.yaw), l = clamp((ear.x - c.x) * k + (ear.z - c.z) * n, -c.long / 2, c.long / 2), x = c.x + k * l, z = c.z + n * l, d = Math.hypot(ear.x - x, ear.z - z);
      if (d < best) { best = d; body.set(x, Y + 1, z); }
    }
    const d = t.pos.distanceTo(ear), speed = far === null || dt <= 0 ? 0 : (d - far) / dt;
    far = t.out() ? d : null;
    if (Math.abs(speed) < 60) bend += (1200 * Math.log2(343 / (343 + speed)) - bend) * (1 - Math.exp(-dt / 0.12)); // větší skok je přenesení hráče
    return { body, bend };
  };
  const velocity = (c) => { const yaw = c.yaw + (c.back ? Math.PI : 0); return { x: Math.sin(yaw) * t.v, z: Math.cos(yaw) * t.v }; };

  /** shift je posun, o který se má s vlakem posunout i kamera. */
  t.update = (dt, player) => {
    const { shift } = t; shift.x = shift.z = shift.yaw = 0;
    if (!t.out()) {
      if ((t.wait -= dt) > 0) return;
      t.s = start(); t.v = t.def.speed; t.honk = 0; t.posts = posts();
      show(true); place();
    }
    const nose = t.dir > 0 ? t.s : t.s - t.total;
    // hráč na kolejích: zahoukat a přibrzdit
    let blocked = false;
    if (player && player.pos.y > Y - 1.5 && player.pos.y < Y + 1.2) {
      const n = railNear(player.pos.x, player.pos.z), gap = n ? (n.s - nose) * t.dir : -1;
      blocked = !!n && n.d < 2 && gap > -1 && gap < 45;
    }
    t.honk -= dt;
    if (blocked && t.honk <= 0) honk();
    t.v += clamp((blocked ? CREEP : t.def.speed) - t.v, -4.5 * dt, 1.6 * dt);
    const c = under(player), before = c && { x: c.x, z: c.z, yaw: c.yaw };
    t.s += t.v * t.dir * dt; t.run += t.v * dt;
    place();
    if (c) {
      const p = player.pos, turn = angleDiff(before.yaw, c.yaw), k = Math.cos(turn), n = Math.sin(turn), dx = p.x - before.x, dz = p.z - before.z;
      const x = c.x + dx * k + dz * n, z = c.z - dx * n + dz * k;
      shift.x = x - p.x; shift.z = z - p.z; shift.yaw = turn;
      p.x = x; p.z = z; player.yaw += turn;
      if (t.ride) { const { x: a, z: b } = player.vel; player.vel.x = a * k + b * n; player.vel.z = b * k - a * n; t.ride = velocity(c); }
    } else if (t.ride && player && !player.grounded) { shift.x = t.ride.x * dt; shift.z = t.ride.z * dt; player.pos.x += shift.x; player.pos.z += shift.z; }
    const left = t.dir > 0 ? MOUTHS[1] + 6 + t.total - t.s : t.s - (MOUTHS[0] - 6);
    if (t.posts.length && ((t.dir > 0 ? t.s : t.s - t.total) - t.posts[0]) * t.dir >= 0) { t.posts.shift(); if (t.honk <= 0) honk(); }
    if (left <= 0) leave();
  };
  return t;
}
