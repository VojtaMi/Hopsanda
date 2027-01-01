// Lesní divadlo: jeviště pod skálou, kamenná věžička s bránou, kulisa, altánek a lavičky. Na všechno se dá vyskočit.
import * as THREE from 'three';
import { Builder } from './builder.js';
import { createLod } from './lod.js';
import { addSolid } from './solids.js';
import { ARBOUR, GATE, PINES, ROCKS, SCREEN, SEATS, STAGE, STEPS, THEATRE, TOWER, stageFront, toWorld } from './theatreplan.js';
import { heightAt } from './terrain.js';
import { lerp, noise, rng } from './utils.js';
import { leafMaterial } from './vegetation.js';

const STONE = [0xb5a68a, 0xa39678, 0xc0ae8c, 0x968a72, 0xb09c78], WOOD = 0x604b3b, DARK = 0x46332a, BOARD = [0x9a7f62, 0x8d7359, 0xa48a6c], SHINGLE = [0x7d7263, 0x6c6257, 0x877b69], BLACK = 0x352c29;
const { rot: ROT, y: Y } = THEATRE, UP = new THREE.Vector3(0, 1, 0);
const cyl = (a, b, h, n, open = false) => new THREE.CylinderGeometry(a, b, h, n, 1, open);

/** Pískovcová kupa z vrstev: nahoře oblá a mechová, po stranách římsy. Plošky jsou hranaté. */
export function boulder(pos, col, { u, v, r, h }, seed, sides, simple, shape = () => 1) {
  const rand = rng(seed), rings = [], tone = [0x8d8470, 0x736c5f, 0xa08c67, 0x7f7a6d].map((c) => new THREE.Color(c)), moss = new THREE.Color(0x56682a), c = new THREE.Color();
  const ring = (y, k, rough = 0.34) => Array.from({ length: sides }, (_, i) => {
    const a = (i / sides) * Math.PI * 2, q = r * k * shape(y / h) * (1 + (noise(Math.cos(a) * 1.9 + seed + y * 0.25, Math.sin(a) * 1.9 + y * 0.45) - 0.5) * rough);
    return [u + Math.cos(a) * q, y + (noise(Math.cos(a) * 2 + seed, Math.sin(a) * 2 + 7) - 0.5) * 0.16 * Math.min(1, k), v + Math.sin(a) * q];
  });
  if (simple) { rings.push(ring(-1.2, 1.08)); if (h > 6) rings.push(ring(h * 0.45, 1.03)); }
  else for (let y = -1.2; y < h - 1.1;) { // vrstva má spodní a horní hranu, další o kus uskočí
    const t = 0.5 + rand() ** 2 * 2, top = Math.min(h - 0.95, y + t), k = 0.99 + rand() * 0.17 + Math.max(0, 0.5 - y) * 0.05;
    rings.push(ring(y, k - 0.035), ring((y + top) / 2, k + 0.015), ring(top - 0.08, k - 0.03)); y = top;
  }
  rings.push(ring(h - 0.85, 0.98, 0.2), ring(h - 0.36, 0.86, 0.16), ring(h - 0.07, 0.6, 0.12));
  const tri = (a, b, d, tint) => {
    const nx = (b[1] - a[1]) * (d[2] - a[2]) - (b[2] - a[2]) * (d[1] - a[1]), ny = (b[2] - a[2]) * (d[0] - a[0]) - (b[0] - a[0]) * (d[2] - a[2]), nz = (b[0] - a[0]) * (d[1] - a[1]) - (b[1] - a[1]) * (d[0] - a[0]), flat = ny / (Math.hypot(nx, ny, nz) || 1);
    const x = (a[0] + b[0] + d[0]) / 3, y = (a[1] + b[1] + d[1]) / 3, z = (a[2] + b[2] + d[2]) / 3, green = noise(x * 0.55 + 30, z * 0.55 + y * 0.3);
    c.copy(tint).multiplyScalar(0.84 + 0.32 * noise(x * 1.3 + 50, z * 1.3 + y * 0.12)).lerp(moss, Math.min(0.85, Math.max(0, flat - 0.55) * 1.4 + Math.max(0, green - 0.4) * 1.9)).multiplyScalar(lerp(0.62, 1, Math.min(1, Math.max(0, y / 2.2))));
    for (const p of [a, b, d]) { pos.push(...p); col.push(c.r, c.g, c.b); }
  };
  for (let k = 0; k + 1 < rings.length; k++) {
    const tint = tone[Math.floor(rand() * tone.length)].clone().lerp(tone[3], 0.55).multiplyScalar(0.94 + rand() * 0.12);
    for (let i = 0; i < sides; i++) { const j = (i + 1) % sides, [a, b] = [rings[k], rings[k + 1]]; tri(a[i], b[i], b[j], tint); tri(a[i], b[j], a[j], tint); }
  }
  const last = rings.at(-1);
  for (let i = 0; i < sides; i++) tri(last[i], [u, h, v], last[(i + 1) % sides], tone[0]);
}
function rockMass(simple) {
  const pos = [], col = [], g = new THREE.BufferGeometry();
  ROCKS.forEach((rock, i) => boulder(pos, col, rock, i * 13 + 5, simple ? 7 : 13, simple));
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.computeVertexNormals();
  return g;
}

/** Kuželová střecha z pater šindele, zespodu zavřená. */
function coneRoof(b, u, v, eave, r, rise, simple) {
  const n = simple ? 1 : 5, sides = simple ? 8 : 16;
  for (let i = 0; i < n; i++) {
    const a = i / n, k = (i + 1) / n, h = rise / n;
    b.add(cyl(Math.max(0.02, r * (1 - k) - 0.02), r * (1 - a) + (i ? 0.07 : 0), h + 0.05, sides, true), SHINGLE[i % 3], u, eave + rise * a + h / 2, v, 0, i * 0.2, 0);
  }
  b.add(new THREE.CircleGeometry(r, sides), DARK, u, eave + 0.02, v, Math.PI / 2);
  if (!simple) b.add(new THREE.ConeGeometry(0.1, 0.45, 6), DARK, u, eave + rise + 0.12, v);
}
/** Plášť z kvádrů dokola. */
function masonry(b, rand, u, v, r, y0, y1, simple) {
  b.add(cyl(r - 0.12, r - 0.06, y1 - y0, simple ? 8 : 14), 0xa39678, u, (y0 + y1) / 2, v);
  if (simple) return;
  const rows = Math.round((y1 - y0) / 0.5), h = (y1 - y0) / rows, n = Math.round(r * 5.6), w = (Math.PI * 2 * r) / n;
  for (let j = 0; j < rows; j++) for (let i = 0; i < n; i++) {
    const a = ((i + (j % 2) / 2) / n) * Math.PI * 2, q = r - 0.14 + rand() * 0.06;
    b.box(w * 0.99, h - 0.03, 0.3, STONE[Math.floor(rand() * STONE.length)], u + Math.sin(a) * q, y0 + h * (j + 0.5), v + Math.cos(a) * q, 0, a, 0);
  }
}
/** Zeď s obloukovým průchodem, z obou stran stejná. */
function archWall(b, { u0, u1, v, d, h, hole: [a, c, top] }, color) {
  const r = (c - a) / 2, s = new THREE.Shape([[u0, 0], [a, 0], [a, top - r]].map((p) => new THREE.Vector2(...p)));
  s.absarc((a + c) / 2, top - r, r, Math.PI, 0, true);
  for (const p of [[c, 0], [u1, 0], [u1, h], [u0, h]]) s.lineTo(...p);
  b.add(new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: false, curveSegments: 8 }), color, 0, STAGE.h, v - d / 2);
}

function build(simple) {
  const b = new Builder(), rand = rng(1913), pick = (list) => list[Math.floor(rand() * list.length)], H = STAGE.h;
  // --- jeviště: hlína za kamennou zídkou, uprostřed prkna ---
  const edge = Array.from({ length: 21 }, (_, i) => { const u = lerp(-STAGE.half, STAGE.half, i / 20); return new THREE.Vector2(u, -stageFront(u)); });
  const plan = new THREE.Shape([new THREE.Vector2(-STAGE.half, -STAGE.back), ...edge, new THREE.Vector2(STAGE.half, -STAGE.back)]);
  b.add(new THREE.ExtrudeGeometry(plan, { depth: H + 0.8, bevelEnabled: false }).rotateX(-Math.PI / 2), 0x7c6248, 0, -0.8, 0);
  if (!simple) {
    const span = Math.asin(STAGE.half / STAGE.r), n = 34, w = (STAGE.r * span * 2) / n;
    for (let j = 0; j < 3; j++) for (let i = 0; i < n; i++) {
      const a = lerp(-span, span, (i + 0.5) / n), cap = j === 2, h = cap ? 0.16 : 0.52, r = STAGE.r + (cap ? 0 : rand() * 0.07) - (cap ? 0.1 : 0);
      b.box(w * 1.0, h - 0.02, cap ? 0.55 : 0.3, pick(STONE), Math.sin(a) * r, cap ? H - 0.04 : 0.02 + j * 0.5, STAGE.arc + Math.cos(a) * r, 0, a + (rand() - 0.5) * 0.02, 0);
    }
    for (const s of [-1, 1]) for (let i = 0; i < 6; i++) b.box(0.4, H + 0.3, 1.2, pick(STONE), s * (STAGE.half - 0.05), H / 2 - 0.12, -1.5 - i * 1.2);
    for (let i = 0; i < 14; i++) b.box(13.4, 0.1, 0.56, pick(BOARD), 1.2, H + 0.01, -4.4 + i * 0.6);
    // schůdky
    const a = Math.asin(STEPS.u / STAGE.r), c = Math.cos(a), s = Math.sin(a), v0 = stageFront(STEPS.u);
    const put = (w, h, d, x, y, z, tilt = 0) => b.add(new THREE.BoxGeometry(w, h, d).rotateX(tilt), x ? DARK : WOOD, STEPS.u + x * c + z * s, y, v0 - x * s + z * c, 0, a, 0);
    for (let i = 0; i < 4; i++) put(STEPS.half * 2, 0.08, 0.42, 0, H * (1 - (i + 0.5) / 4.5), 0.28 + i * 0.48);
    for (const x of [-1, 1]) put(0.1, 0.24, 2.4, x * STEPS.half, H / 2 - 0.05, STEPS.run / 2, Math.atan2(H, STEPS.run));
  } else b.box(13.4, 0.1, 8.4, BOARD[0], 1.2, H + 0.01, -0.5);

  // --- věžička a zeď s bránou ---
  const posts = (p, r, n, y0, y1) => { for (let i = 0; i < n; i++) { const a = (i / n) * 6.283 + 0.3; b.box(0.2, y1 - y0, 0.2, WOOD, p.u + Math.sin(a) * r, (y0 + y1) / 2, p.v + Math.cos(a) * r, 0, a, 0); } };
  masonry(b, rand, TOWER.u, TOWER.v, TOWER.r, -0.8, TOWER.h, simple);
  posts(TOWER, TOWER.r - 0.35, 8, TOWER.h, TOWER.h + 2.5);
  coneRoof(b, TOWER.u, TOWER.v, TOWER.h + 2.4, TOWER.r + 0.75, 2.3, simple);
  if (!simple) for (const [a, y] of [[0.35, 3.3], [-0.5, 2.2]]) b.box(0.28, 0.6, 0.14, 0x1d1815, TOWER.u + Math.sin(a) * TOWER.r, y, TOWER.v + Math.cos(a) * TOWER.r, 0, a, 0);
  archWall(b, GATE, 0xa39678);
  if (!simple) {
    const [a, c, top] = GATE.hole, mid = (a + c) / 2, r = (c - a) / 2;
    for (const side of [-1, 1]) for (let j = 0; j < 7; j++) for (const [from, to] of [[GATE.u0, a], [c, GATE.u1]]) {
      const n = Math.round((to - from) / 0.75), y = (j + 0.5) * (GATE.h / 7);
      for (let i = 0; i < n; i++) b.box((to - from) / n - 0.02, GATE.h / 7 - 0.03, 0.1 + rand() * 0.05, pick(STONE), from + (to - from) * (i + 0.5) / n, H + y, GATE.v + side * GATE.d / 2);
    }
    for (const side of [-1, 1]) for (let i = 0; i < 9; i++) { const t = ((i + 0.5) / 9) * Math.PI; b.box(0.34, 0.36, 0.16, pick(STONE), mid + Math.cos(t) * (r + 0.17), H + top - r + Math.sin(t) * (r + 0.17), GATE.v + side * (GATE.d / 2 + 0.02), 0, 0, t); }
    b.box(0.25, 0.55, 0.14, 0x1d1815, -11.2, H + 2.1, GATE.v + GATE.d / 2).box(0.25, 0.55, 0.14, 0x1d1815, -6.4, H + 2.1, GATE.v + GATE.d / 2);
  }
  const roof = ({ u0, u1, v, d, h }) => { // nízká sedlová stříška v řadách šindele
    const w = d / 2 + 0.5, tilt = 0.4, rows = simple ? 1 : 3, mid = (u0 + u1) / 2;
    for (const s of [-1, 1]) for (let i = 0; i < rows; i++) { const t = (i + 0.5) / rows; b.box(u1 - u0 + 0.5, 0.07, w / rows / Math.cos(tilt) + 0.08, SHINGLE[i % 3], mid, H + h + 0.06 + w * Math.tan(tilt) * (1 - t) + i * 0.012, v + s * w * t, s * tilt, 0, 0); }
  };
  roof(GATE); roof(SCREEN);

  // --- dřevěná kulisa ---
  archWall(b, SCREEN, BLACK);
  if (!simple) {
    for (let u = SCREEN.hole[1] + 0.3; u < SCREEN.u1; u += 0.42) b.box(0.05, SCREEN.h - 0.1, 0.05, 0x4a3d38, u, H + SCREEN.h / 2, SCREEN.v + SCREEN.d / 2);
    for (const u of [SCREEN.u0, SCREEN.u1]) b.box(0.22, SCREEN.h, 0.42, DARK, u, H + SCREEN.h / 2, SCREEN.v);
  }
  // --- altánek ---
  masonry(b, rand, ARBOUR.u, ARBOUR.v, ARBOUR.r, -0.8, ARBOUR.h, simple);
  posts(ARBOUR, ARBOUR.r - 0.25, 6, ARBOUR.h, ARBOUR.h + 2.45);
  coneRoof(b, ARBOUR.u, ARBOUR.v, ARBOUR.h + 2.4, ARBOUR.r + 0.55, 1.4, simple);

  const g = b.geometry(), rocks = new Builder();
  rocks.parts.push(g, rockMass(simple));
  return rocks.geometry();
}

function solids() {
  const H = Y + STAGE.h;
  const slab = (u, v, hw, hd, top, more = {}) => addSolid({ ...toWorld(u, v), rot: ROT, hw, hd, top, ...more });
  const disc = (u, v, r, top, more = {}) => addSolid({ ...toWorld(u, v), r, top, ...more });
  for (let i = 0; i < 20; i++) { const u = lerp(-STAGE.half, STAGE.half, (i + 0.5) / 20), f = stageFront(u); slab(u, (f + STAGE.back) / 2, STAGE.half / 20, (f - STAGE.back) / 2, H); }
  {
    const a = Math.asin(STEPS.u / STAGE.r), m = STEPS.run / 2, v0 = stageFront(STEPS.u);
    addSolid({ ...toWorld(STEPS.u + m * Math.sin(a), v0 + m * Math.cos(a)), rot: ROT + a, hw: STEPS.half, hd: m, top: (_, lz) => H - STAGE.h * (lz + m) / STEPS.run });
  }
  for (const [p, over, rise] of [[TOWER, 0.75, 2.3], [ARBOUR, 0.55, 1.4]]) {
    const eave = Y + p.h + 2.4;
    disc(p.u, p.v, p.r, Y + p.h);
    disc(p.u, p.v, p.r + over, (d) => eave + rise * (1 - d), { bottom: eave });
  }
  for (const w of [GATE, SCREEN]) {
    const [a, c, top] = w.hole, hw = w.d / 2;
    slab((w.u0 + a) / 2, w.v, (a - w.u0) / 2, hw, H + w.h); slab((c + w.u1) / 2, w.v, (w.u1 - c) / 2, hw, H + w.h);
    slab((a + c) / 2, w.v, (c - a) / 2, hw, H + w.h, { bottom: H + top });
    slab((w.u0 + w.u1) / 2, w.v, (w.u1 - w.u0) / 2 + 0.25, hw + 0.45, (_, lz) => H + w.h + 0.1 + (hw + 0.5 - Math.abs(lz)) * 0.42, { bottom: H + w.h });
  }
  for (const { u, v, r, h } of ROCKS) disc(u, v, r, (d) => Y + h - 0.04 - Math.max(0, d - 0.6) * 1.1 - Math.max(0, d - 0.86) * 2.8);
  for (const { x, z, rot, length } of SEATS) addSolid({ x, z, rot, hw: length / 2, hd: 0.27, top: heightAt(x, z) + 0.5 });
  for (const { u, v, x, z, s } of PINES) addSolid({ x, z, r: 0.34 * s, top: pineFoot(u, v, x, z) + 11 * s, noStand: true, tree: true });
}
const pineFoot = (u, v, x, z) => (v < 0 ? Y + STAGE.h : heightAt(x, z));

/** Lavička o délce 1 m v ose x: dvě prkna na třech nohách. */
function bench(simple) {
  const b = new Builder();
  if (simple) return b.box(1, 0.1, 0.52, 0x63564b, 0, 0.45, 0).geometry();
  for (const s of [-1, 1]) b.box(1, 0.07, 0.25, s < 0 ? 0x6a5c50 : 0x5d5147, 0, 0.465, s * 0.14);
  for (const x of [-0.42, 0, 0.42]) b.box(0.035, 0.8, 0.34, 0x77705f, x, 0.03, 0);
  return b.geometry();
}
export const pineMaterial = () => { const m = leafMaterial(); m.onBeforeCompile = m.userData.fragment; return m; };
/** Vysoká borovice: holý rezavý kmen, koruna až nahoře. */
export function pine(simple) {
  const b = new Builder(), sides = simple ? 4 : 7, clump = new THREE.IcosahedronGeometry(1, simple ? 0 : 1), p = clump.attributes.position;
  if (!simple) { for (let i = 0; i < p.count; i++) { const k = 0.7 + noise(p.getX(i) * 2.6 + 9, p.getZ(i) * 2.6 + p.getY(i) * 2) * 0.6; p.setXYZ(i, p.getX(i) * k, p.getY(i) * k, p.getZ(i) * k); } clump.computeVertexNormals(); }
  b.add(cyl(0.23, 0.36, 6.4, sides, true), 0x5a4636, 0, 2.9, 0).add(cyl(0.2, 0.23, 2.2, sides, true), 0x7a5640, 0, 7.15, 0).add(cyl(0.11, 0.2, 5.4, sides, true), 0x9a6644, 0, 10.9, 0);
  for (const [y, a, l] of [[8.3, 0.6, 1.4], [9.4, 3.4, 1.8], [10.2, 1.9, 1.7], [10.9, 5, 1.6]]) if (!simple) b.add(cyl(0.03, 0.08, l, 4, true).translate(0, l / 2, 0).rotateX(1.15).rotateY(a), 0x8a5838, 0, y, 0);
  for (const [i, [x, y, z, r]] of [[1.3, 10.2, 1, 1.25], [-0.6, 10.3, -1.9, 1.3], [1.7, 11.2, -0.5, 1.35], [-1.6, 11.6, 0.6, 1.5], [0.2, 12.8, 0.1, 1.85], [0.3, 14, -0.3, 1.2]].entries()) b.add(clump.clone().scale(r * 1.1, r * 0.85, r * 1.1), [0x49663c, 0x56753f, 0x415c38][i % 3], x, y, z, 0, i, 0);
  return b.geometry();
}

/** Cedulka u modré trasy: šipka míří k jevišti, nápis je z obou stran. */
function signpost(scene, mat) {
  const x = -220, z = -121.8, rot = Math.atan2(z - THEATRE.z, THEATRE.x - x), y = heightAt(x, z), b = new Builder().at(x, y, z, rot);
  const s = new THREE.Shape([[-1, -0.2], [0.72, -0.2], [1, 0], [0.72, 0.2], [-1, 0.2]].map((p) => new THREE.Vector2(...p)));
  b.add(cyl(0.08, 0.1, 1.8, 7), DARK, 0, 0.7, 0).add(new THREE.ExtrudeGeometry(s, { depth: 0.07, bevelEnabled: false }), 0x7b5638, 0.1, 1.75, -0.035);
  scene.add(b.mesh(mat)); addSolid({ x, z, r: 0.12, top: y + 2.1, noStand: true });
  if (!globalThis.document) return; // v testech
  const canvas = document.createElement('canvas'); canvas.width = 512; canvas.height = 112;
  const g = canvas.getContext('2d'); g.fillStyle = '#ffe4ad'; g.font = 'bold 66px serif'; g.textAlign = 'center'; g.fillText('Lesní divadlo', 256, 78);
  const map = new THREE.CanvasTexture(canvas); map.colorSpace = THREE.SRGBColorSpace;
  const plane = new THREE.PlaneGeometry(1.6, 0.35), paint = new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false });
  for (const [depth, turn] of [[0.045, 0], [-0.045, Math.PI]]) {
    const label = new THREE.Mesh(plane, paint);
    label.position.set(0, 1.75, depth).applyAxisAngle(UP, rot).add(new THREE.Vector3(x, y, z)); label.rotation.y = rot + turn;
    scene.add(label);
  }
}

export function createTheatre(scene) {
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true }), leaves = pineMaterial();
  solids();
  const turn = new THREE.Quaternion(), place = (x, y, z, rot, size) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), turn.setFromAxisAngle(UP, rot), size);
  const lods = [
    createLod(scene, build(false), build(true), mat, [place(THEATRE.x, Y, THEATRE.z, ROT, new THREE.Vector3(1, 1, 1))], 95),
    createLod(scene, bench(false), bench(true), mat, SEATS.map(({ x, z, rot, length }) => place(x, heightAt(x, z), z, rot, new THREE.Vector3(length, 1, 1))), 45),
    createLod(scene, pine(false), pine(true), leaves, PINES.map(({ u, v, x, z, s, turn: a }) => place(x, pineFoot(u, v, x, z) - 0.1, z, a, new THREE.Vector3(s, s, s))), 70),
  ];
  signpost(scene, mat);
  return { lods, update(camera) { for (const lod of lods) lod.update(camera); } };
}
