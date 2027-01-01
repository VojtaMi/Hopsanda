// Trať mimo viadukt: štěrk, koleje, most nad zelenou, přejezd na modré a portály tunelů.
import * as THREE from 'three';
import { rng } from './utils.js';
import { VIADUCT, heightAt, pathPoints } from './terrain.js';
import { MOUTHS, RAIL, RAIL_Y as Y, railAt } from './railplan.js';
import { addSolid } from './solids.js';
import { Builder } from './builder.js';
import { createNearby } from './lod.js';

const STONE = 0xa08c76, PIER = 0x97836d, TRIM = 0xb09c84, STEEL = 0x4f5f58, RAILS = 0x4c4643, WOOD = 0x4a3524;
const DEEP = 2.6; // jak hluboko do portálu je vidět

/** Štěrk zblízka kreslí shader, zdálky je jednobarevný. */
function gravel() {
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true });
  mat.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvP = position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vP;\nfloat gh(vec2 p){ p = fract(p*vec2(123.34,456.21)); p += dot(p,p+45.32); return fract(p.x*p.y); }')
      .replace('#include <color_fragment>', `#include <color_fragment>
      float near = 1.0 - smoothstep(12.0, 45.0, length(vViewPosition));
      if (near > 0.0 && vP.y < ${(Y + 0.05).toFixed(2)}) {
        vec2 g = vP.xz*8.0, h = mat2(0.8, 0.6, -0.6, 0.8)*vP.xz*6.5, gi = floor(g), hi = floor(h);
        vec2 gj = vec2(gh(gi), gh(gi + 5.1)), hj = vec2(gh(hi + 9.2), gh(hi + 2.6));
        float low = 1.0 - smoothstep(0.25, 0.6, length(fract(g) - 0.35 - 0.3*gj)), top = 1.0 - smoothstep(0.3, 0.42, length(fract(h) - 0.4 - 0.2*hj));
        diffuseColor.rgb *= mix(1.0, mix(0.55 + low*(0.25 + 0.4*gj.x), 0.8 + 0.5*hj.x, top), near);
      }`);
  };
  return mat;
}

/** Protáhne lomenou čáru průřezu [stranou, výška] podél osy od a do b, souřadnice jsou vůči origin. */
function sweep(profile, a, b, origin, step = 2) {
  const n = Math.max(1, Math.round((b - a) / step)), p = [];
  const at = (i, [side, y]) => { const r = railAt(a + (b - a) * i / n); return [r.x + Math.cos(r.yaw) * side - origin.x, y, r.z - Math.sin(r.yaw) * side - origin.z]; };
  for (let i = 0; i < n; i++) for (let k = 1; k < profile.length; k++) {
    const q = [at(i, profile[k - 1]), at(i, profile[k]), at(i + 1, profile[k - 1]), at(i + 1, profile[k])];
    p.push(...q[0], ...q[2], ...q[1], ...q[1], ...q[2], ...q[3]);
  }
  const g = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  g.computeVertexNormals();
  return g;
}
const bar = (x, y, w, h) => [[x - w / 2, y - h / 2], [x - w / 2, y + h / 2], [x + w / 2, y + h / 2], [x + w / 2, y - h / 2], [x - w / 2, y - h / 2]];

/** Úsek, kde je země hluboko pod kolejemi: tam stojí most. */
export const BRIDGE = (() => {
  const low = RAIL.filter((p) => p.z > VIADUCT.z1 && p.s < MOUTHS[1] && heightAt(p.x, p.z) < Y - 0.5);
  return [low[0].s - 2, low.at(-1).s + 2];
})();

function bridge(b) {
  const [s0, s1] = BRIDGE, mid = railAt((s0 + s1) / 2);
  b.at(mid.x, 0, mid.z);
  b.add(sweep(bar(0, Y - 0.2, 5.4, 0.3), s0, s1, mid), STEEL);
  for (const side of [-1, 1]) {
    b.add(sweep(bar(side * 2.1, Y - 0.95, 0.22, 1.3), s0, s1, mid), STEEL).add(sweep(bar(side * 2.1, Y - 1.6, 0.6, 0.1), s0, s1, mid), STEEL);
    for (const h of [0.55, 1.05]) b.add(sweep(bar(side * 2.62, Y + h, 0.07, 0.07), s0, s1, mid), STEEL);
  }
  for (let s = s0 + 0.2; s < s1; s += 1.9) {
    const r = railAt(s);
    b.at(r.x, Y, r.z, r.yaw);
    for (const side of [-1, 1]) b.box(0.08, 1.15, 0.08, STEEL, side * 2.62, 0.5, 0).box(0.5, 1.2, 0.08, STEEL, side * 2.1, -0.95, 0);
  }
  for (let s = s0; s < s1 + 1; s += 2) { const r = railAt(s); addSolid({ x: r.x, z: r.z, rot: r.yaw, hw: 2.7, hd: 1.15, top: Y, bottom: Y - 1.6 }); }
  // opěry zapuštěné do svahu a dva pilíře po stranách cesty
  const under = (s) => { const r = railAt(s); return Math.min(...pathPoints.flatMap((pts) => pts.map((p) => Math.hypot(p.x - r.x, p.z - r.z)))); };
  let cross = s0; for (let s = s0; s < s1; s += 0.5) if (under(s) < under(cross)) cross = s;
  const beside = (dir) => { let s = cross; while (under(s) < 5 && s > s0 && s < s1) s += dir * 0.5; return s; };
  for (const [s, w, d] of [[s0, 5.6, 2.4], [s1, 5.6, 2.4], [beside(-1), 4.6, 1.5], [beside(1), 4.6, 1.5]]) {
    const r = railAt(s), low = Math.min(...[-1, 1].map((k) => heightAt(r.x + Math.cos(r.yaw) * k * 2.5, r.z - Math.sin(r.yaw) * k * 2.5)), heightAt(r.x, r.z)) - 1.5, top = Y - 1.65;
    b.at(r.x, 0, r.z, r.yaw);
    if (top - low > 0.3) b.box(w, top - low, d, PIER, 0, (top + low) / 2, 0);
    b.box(w + 0.5, 0.4, d + 0.5, TRIM, 0, top - 0.2, 0);
    addSolid({ x: r.x, z: r.z, rot: r.yaw, hw: w / 2, hd: d / 2, top });
  }
}

/** Kamenný portál. Otvor končí tmou, vlak jí projede, postava ne. */
function portal(b, dark, s, into) {
  const r = railAt(s), rot = r.yaw + (into > 0 ? Math.PI : 0), rand = rng(Math.round(s)); // místní +z míří ven z tunelu
  const W = 7.6, H = 9.6, R = 2.55, SPRING = 2.9, FOOT = -1.5;
  const face = new THREE.Shape([[-W, FOOT], [-R, FOOT], [-R, SPRING]].map((p) => new THREE.Vector2(...p)));
  face.absarc(0, SPRING, R, Math.PI, 0, true);
  for (const p of [[R, FOOT], [W, FOOT], [W, H], [-W, H]]) face.lineTo(...p);
  face.closePath();
  b.at(r.x, Y, r.z, rot).add(new THREE.ExtrudeGeometry(face, { depth: 6, bevelEnabled: false, curveSegments: 14 }), STONE, 0, 0, -6);
  b.box(W * 2 + 0.7, 0.5, 1.3, TRIM, 0, H, -0.4).box(W * 2 + 0.3, 0.3, 0.6, TRIM, 0, 7, 0);
  for (let i = 0; i < 13; i++) { // klenáky
    const a = (i + 0.5) / 13 * Math.PI, big = i === 6;
    b.box(big ? 0.75 : 0.56, big ? 1.25 : 0.85, 0.3, i % 2 ? TRIM : 0xa8937b, Math.cos(a) * (R + 0.42), SPRING + Math.sin(a) * (R + 0.42), 0.05, 0, 0, a - Math.PI / 2);
  }
  const tones = [0x8f7c68, 0xab9780, 0x9a8873, 0xa79079, 0x86776a];
  for (let y = -0.2, row = 0; y < H - 0.9; y += 0.72, row++) for (let x = -W + 0.65 + (row % 2) * 0.6; x < W - 0.4; x += 1.25) { // kvádry v různých odstínech
    if (Math.abs(y + 0.35 - 7) < 0.5 || (y < SPRING ? Math.abs(x) < R + 0.7 : Math.hypot(x, y + 0.35 - SPRING) < R + 1.3)) continue;
    b.add(new THREE.PlaneGeometry(1.17, 0.65), tones[Math.floor(rand() * 5)], x, y + 0.35, 0.012);
  }
  for (const side of [-1, 1]) b.box(1.2, H + 1.2, 0.5, PIER, side * (W - 0.6), H / 2 - 0.6, 0.15);
  dark.at(r.x, Y, r.z, rot).add(new THREE.PlaneGeometry(R * 2 + 0.1, 7), 0x000000, 0, 2.6, -DEEP);

  const c = Math.cos(rot), n = Math.sin(rot), put = (x, z, o) => addSolid({ x: r.x + c * x + n * z, z: r.z - n * x + c * z, rot, ...o });
  for (const side of [-1, 1]) put(side * (W + R) / 2, -3, { hw: (W - R) / 2, hd: 3, top: Y + H });
  put(0, -DEEP - 1.7, { hw: R + 0.2, hd: 1.7, top: Y + H });
  put(0, -3, { hw: R + 0.2, hd: 3, top: Y + H, bottom: Y + 5.3 });
}

/** Přejezd, kde trať kříží modrou. */
export const CROSSING = (() => {
  let at = null;
  for (const pts of pathPoints) for (const p of pts) if (p.z < VIADUCT.z0 && Math.abs(p.x - VIADUCT.x) < (at ? Math.abs(at.x - VIADUCT.x) : 6)) at = p;
  return { z: at.z, s: at.z - RAIL[0].z };
})();

/** Dřevěné desky přejezdu a výstražné kříže. */
function crossing(b) {
  const { z } = CROSSING;
  b.at(VIADUCT.x, Y, z);
  for (const [x, w] of [[0, 1.26], [-1.45, 1.1], [1.45, 1.1]]) for (let k = 0; k < 9; k++) b.box(w, 0.1, 0.46, k % 2 ? 0x6b5038 : 0x5f4631, x, 0.13, (k - 4) * 0.5);
  for (const side of [-1, 1]) {
    const x = VIADUCT.x + side * 4.6, sz = z + side * 3.4, y = heightAt(x, sz);
    b.at(x, y, sz, side * Math.PI / 2).box(0.1, 2.9, 0.1, 0xd8d4ca, 0, 1.35, 0);
    for (const t of [-1, 1]) {
      b.box(1.3, 0.2, 0.04, 0xf2efe6, 0, 2.55, 0.07 + t * 0.021, 0, 0, t * 0.55);
      for (const e of [-1, 1]) b.box(0.26, 0.205, 0.045, 0xc62f2b, e * 0.5 * Math.cos(0.55), 2.55 + e * t * 0.5 * Math.sin(0.55), 0.07 + t * 0.021, 0, 0, t * 0.55);
    }
    addSolid({ x, z: sz, r: 0.12, top: y + 2.8, noStand: true });
  }
}

export function createRailway(scene, near = scene) {
  const rand = rng(307), b = new Builder(), bed = new Builder(), ties = new Builder(), dark = new Builder();
  const ends = [[MOUTHS[0] - DEEP, VIADUCT.z0 - RAIL[0].z], [VIADUCT.z1 - RAIL[0].z, MOUTHS[1] + DEEP]];
  for (const [from, to] of ends) {
    const n = Math.round((to - from) / 16);
    for (let i = 0; i < n; i++) {
      const a = from + (to - from) * i / n, e = from + (to - from) * (i + 1) / n, o = railAt((a + e) / 2), step = o.z < 0 ? 16 : 2;
      bed.at(o.x, 0, o.z).add(sweep([[-2.6, Y - 0.35], [-1.9, Y + 0.02], [1.9, Y + 0.02], [2.6, Y - 0.35]], a, e, o, step), 0x77706a);
      for (const side of [-0.75, 0.75]) bed.add(sweep(bar(side, Y + 0.13, 0.1, 0.14).slice(0, 4), a, e, o, step), RAILS);
    }
    for (let s = from + 0.8; s < to; s += 1.6) { const r = railAt(s); ties.at(r.x, Y, r.z, r.yaw).box(2.5, 0.08, 0.35, WOOD, 0, 0.05, 0, 0, (rand() - 0.5) * 0.05, 0); }
  }
  bridge(b); crossing(b);
  portal(b, dark, MOUTHS[0], -1); portal(b, dark, MOUTHS[1], 1);
  const plain = new THREE.MeshLambertMaterial({ vertexColors: true }), track = bed.tiles(gravel(), 90), hole = dark.tiles(new THREE.MeshBasicMaterial({ color: 0x050404 }));
  for (const m of [...track.children, ...hole.children]) m.castShadow = false;
  scene.add(track, b.tiles(plain, 90), hole);
  return createNearby(near, ties, plain, 90);
}
