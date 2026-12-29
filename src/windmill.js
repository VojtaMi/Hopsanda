// Větrný mlýn holandského typu na louce u rybníka: kamenná věž, červená střecha, kolem balíky sena.
import * as THREE from 'three';
import { Builder } from './builder.js';
import { addSolid } from './solids.js';
import { rng } from './utils.js';
import { WINDMILL, fieldAt, forestAt, heightAt, pathDist, shore } from './terrain.js';

const H = 8.6, HUB = 9.3; // výška zdi a osy lopatek
export function bales() {
  const rand = rng(64), out = [];
  for (let k = 0; k < 400 && out.length < 16; k++) {
    const a = rand() * 6.28, r = 12 + rand() * 24, x = WINDMILL.x + Math.cos(a) * r, z = WINDMILL.z + Math.sin(a) * r;
    if (pathDist(x, z) < 4 || shore(x, z) < 1.3 || forestAt(x, z) > 0.15 || fieldAt(x, z).inside > -3 || out.some((o) => Math.hypot(o.x - x, o.z - z) < 6)) continue;
    out.push({ x, z, rot: rand() * 3.14 });
  }
  return out;
}

export function createWindmill(scene) {
  const { x, z, y, rot } = WINDMILL, b = new Builder(), glow = new Builder(), rand = rng(18), P = 0xdccdaa, S = 0xa3937c, D = 0x4b3021;
  const wall = (h) => 4.3 - h * 0.09; // věž se nahoru zužuje
  b.at(x, y, z, rot); glow.at(x, y, z, rot);
  b.add(new THREE.CylinderGeometry(wall(H), wall(-1.5), H + 1.5, 20), P, 0, (H - 1.5) / 2, 0).add(new THREE.CylinderGeometry(wall(0) + 0.1, wall(-1.5) + 0.15, 2.3, 20), S, 0, -0.35, 0);
  // kameny prosvítají omítkou
  for (let i = 0; i < 80; i++) {
    const a = rand() * 6.28, h = 0.9 + rand() * (H - 1.8), r = wall(h);
    b.add(new THREE.BoxGeometry(0.35 + rand() * 0.5, 0.2 + rand() * 0.18, 0.1), [S, 0xb7a78b, 0xc7b691][i % 3], Math.sin(a) * r, h, Math.cos(a) * r, 0, a, 0);
  }
  b.add(new THREE.CylinderGeometry(wall(H) + 0.25, wall(H) + 0.1, 0.35, 20), S, 0, H, 0).add(new THREE.ConeGeometry(wall(H) + 0.75, 3.9, 20), 0x9c2f26, 0, H + 2.1, 0)
    .add(new THREE.CylinderGeometry(0.05, 0.05, 1.2, 5), 0x33302e, 0, H + 4.5, 0).box(0.7, 0.3, 0.04, 0x33302e, 0.35, H + 4.9, 0);
  // okna ve třech patrech, dveře a schod
  for (const [h, turns] of [[2.1, [1.3, -1.3, 2.7]], [4.6, [0, 1.9, -1.9, 3.14]], [6.9, [0.9, -0.9, 2.6, -2.6]]]) for (const a of turns) {
    const r = wall(h) + 0.02;
    b.box(1, 1.25, 0.16, 0xf0e6d2, Math.sin(a) * r, h, Math.cos(a) * r, 0, a, 0);
    (rand() < 0.6 ? glow : b).box(0.72, 0.96, 0.22, rand() < 0.6 ? 0xffb85c : 0x3a3f52, Math.sin(a) * r, h, Math.cos(a) * r, 0, a, 0);
  }
  b.box(1.9, 2.7, 0.3, S, 0, 1.3, wall(1.3) - 0.02).box(1.4, 2.35, 0.34, D, 0, 1.15, wall(1.3) + 0.02).box(2.2, 0.25, 1.2, S, 0, 0.02, wall(0) + 0.5);
  b.add(new THREE.CylinderGeometry(0.95, 0.95, 0.28, 16), 0xa39a8b, 2.6, 0.85, wall(0.8) - 0.4, Math.PI / 2 - 0.25, 0, 0); // mlýnský kámen opřený o zeď
  // vikýř s hřídelí
  b.box(1.6, 1.5, 2.4, 0x7a4a34, 0, HUB, wall(H) - 0.5).add(new THREE.CylinderGeometry(0.2, 0.2, 2.2, 8), D, 0, HUB, wall(H) + 0.7, Math.PI / 2, 0, 0);
  addSolid({ x, z, r: 4.35, top: (t) => y + H + 0.3 + 3.8 * (1 - t) });

  const straw = new THREE.CylinderGeometry(0.75, 0.75, 1.3, 14).rotateZ(Math.PI / 2), end = new THREE.CylinderGeometry(0.45, 0.45, 1.33, 12).rotateZ(Math.PI / 2);
  for (const o of bales()) {
    const h = heightAt(o.x, o.z);
    b.at(o.x, h, o.z, o.rot).add(straw, 0xcaa648, 0, 0.68, 0).add(end, 0xe0c270, 0, 0.68, 0);
    for (const u of [-0.35, 0.35]) b.add(new THREE.CylinderGeometry(0.765, 0.765, 0.05, 14).rotateZ(Math.PI / 2), 0xa9863a, u, 0.68, 0);
    addSolid({ x: o.x, z: o.z, rot: o.rot, hw: 0.65, hd: 0.72, top: (lx, lz) => h + 0.68 + Math.sqrt(Math.max(0, 0.5625 - lz * lz)) });
  }
  scene.add(b.tiles(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, envMapIntensity: 0.55 })));
  const lights = glow.mesh(new THREE.MeshBasicMaterial({ vertexColors: true, color: new THREE.Color(1.5, 1.3, 1.1) }));
  lights.castShadow = false; scene.add(lights);

  // --- lopatky: žebříky s kusem plátna ---
  const v = new Builder(), LEN = 6;
  v.at(0, 0, 0).add(new THREE.CylinderGeometry(0.42, 0.42, 0.5, 10), D, 0, 0, 0, Math.PI / 2, 0, 0);
  for (let k = 0; k < 4; k++) {
    const a = k * Math.PI / 2, put = (w, h, d, c, u, up, f = 0) => v.add(new THREE.BoxGeometry(w, h, d).translate(u, up, f).rotateZ(a), c);
    put(0.2, LEN, 0.2, 0x5f4029, 0, LEN / 2);
    for (const u of [0.55, 1.15]) put(0.07, LEN - 1.4, 0.07, 0x7a5a3c, u, LEN / 2 + 0.6);
    for (let i = 0; i < 9; i++) put(1.3, 0.07, 0.07, 0x7a5a3c, 0.6, 1.35 + i * 0.56);
    put(1.05, LEN - 2.6, 0.03, 0xe8dcc0, 0.62, LEN / 2 + 0.05, 0.05);
  }
  const sails = v.mesh(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 })), holder = new THREE.Group();
  holder.position.set(x, y, z); holder.rotation.y = rot; sails.position.set(0, HUB, wall(H) + 1.65);
  holder.add(sails); scene.add(holder);
  return { update(dt) { sails.rotation.z -= dt * 0.45; } };
}
