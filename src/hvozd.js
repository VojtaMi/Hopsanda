// Hvozd na obzoru: široký zalesněný kopec se dvěma vrcholy, na západním stojí kamenná rozhledna s chatou, na východním horská bouda.
import * as THREE from 'three';
import { Builder } from './builder.js';
import { growForest, paintWoods } from './farwoods.js';
import { lerp, smooth, fbm, noise } from './utils.js';

export const HVOZD = { x: 90, z: -1350 };
/** Vrcholy vůči středu kopce, yard posouvá mýtinu k chatě. */
export const TOWER = { x: -112, z: 4, yard: 16 }, LODGE = { x: 116, z: 0, yard: 0 };
/** Kam až sahá vlastní síť kopce: do stran, k hráči a dozadu, kam není vidět. */
const REACH = { side: 460, south: 385, north: 180 };
const PEAK = 330, CREST = 250;

/** Zdvih, který kopec přidává k okolní krajině. Doznívá až do hratelné plochy. */
export const hvozdRise = (x, z) => PEAK * Math.exp(-Math.hypot(x - HVOZD.x, z - HVOZD.z) / PEAK);
/** 1 na kopci, 0 od okraje vlastní sítě dál. */
const inside = (dx, dz) => smooth(1, 0.58, Math.hypot(dx / REACH.side, dz / REACH.south));

function crest(dx, dz, x, z, raw) {
  const own = inside(dx, dz), base = raw(x, z) - hvozdRise(x, z), middle = raw(HVOZD.x, HVOZD.z) - PEAK;
  const d = Math.hypot(Math.max(0, Math.abs(dx) - 105), dz); // vzdálenost od hřebene mezi vrcholy
  let h = lerp(base, middle, 0.8 * own) + CREST - 0.52 * (Math.hypot(d, 45) - 45);
  h += 9 * Math.exp(-((dx / 60) ** 2)) + 13 * Math.exp(-(((dx - LODGE.x) / 34) ** 2 + (dz / 45) ** 2));
  const spur = 1 - Math.abs(2 * noise(dx / 95 + 70, dz / 260 + 20) - 1); // hřbítky a žleby po svahu
  h += ((spur - 0.6) * 30 + (fbm(x / 60 + 5, z / 60 + 5, 3) - 0.5) * 20) * smooth(35, 150, d);
  return lerp(raw(x, z), h, own);
}
/** Výška kopce. raw je výška hrubých kopců, k okraji sítě na ni tvar plynule navazuje. */
export function hvozdHeight(x, z, raw) {
  const dx = x - HVOZD.x, dz = z - HVOZD.z;
  let h = crest(dx, dz, x, z, raw);
  for (const p of [TOWER, LODGE]) { // rovina pod stavbami
    const d = Math.hypot(dx - p.x, dz - p.z);
    if (d < 56) h = lerp(crest(p.x, p.z, p.x + HVOZD.x, p.z + HVOZD.z, raw), h, smooth(26, 56, d));
  }
  return h;
}

/** Kus krajiny s vlastní sítí a lesem. */
export const onHvozd = (x, z) => Math.abs(x - HVOZD.x) < REACH.side && z - HVOZD.z > -REACH.north && z - HVOZD.z < REACH.south;
/** Vzdálenost od středu kopce, 1 je na okraji vlastní sítě. Okraj lesa je nepravidelný. */
const rim = (dx, dz) => Math.hypot(dx / REACH.side, dz / REACH.south) + (fbm(dx / 110 + 4, dz / 110 + 9, 3) - 0.5) * 0.4;
/** Sousední hřeben východně od Hvozdu, les na něj z Hvozdu pokračuje. */
const BESIDE = { x: 500, z: -1130, rx: 225, rz: 215 };
const besideRim = (x, z) => Math.hypot((x - BESIDE.x) / BESIDE.rx, (z - BESIDE.z) / BESIDE.rz) + (fbm(x / 110 + 24, z / 110 + 9, 3) - 0.5) * 0.4;
const besideWoods = (x, z) => smooth(1, 0.93, besideRim(x, z));
/** Tmavá země kolem lesa, 0–1. Přesahuje na sousední kopce, ať na sebe plynule navazují. */
export const hvozdShade = (x, z) => Math.max(smooth(1.4, 0.95, rim(x - HVOZD.x, z - HVOZD.z)), smooth(1.35, 0.95, besideRim(x, z)));
/** Kolik lesa roste na svahu, 0–1. Hustý je až po okraj, jen před stavbami je vykácený výhled. */
function woods(dx, dz) {
  let open = 0;
  for (const p of [TOWER, LODGE]) open = Math.max(open, smooth(44, 32, Math.hypot(dx - p.x - p.yard, (dz - p.z) * (dz > p.z ? 0.6 : 1))));
  return (1 - open) * smooth(0.2, 0.27, fbm(dx / 60 + 80, dz / 60 + 12, 3)) * Math.max(smooth(0.97, 0.9, rim(dx, dz)) * smooth(1, 0.96, Math.hypot(dx / REACH.side, dz / REACH.south)), besideWoods(dx + HVOZD.x, dz + HVOZD.z));
}
function tint(x, z, base, out) {
  const dx = x - HVOZD.x, dz = z - HVOZD.z;
  return paintWoods(x, z, Math.max(woods(dx, dz), hvozdShade(x, z) * smooth(0.75, 0.95, rim(dx, dz))), inside(dx, dz), out.copy(base));
}

/** Sedlová střecha: hřeben vede podél x. */
function roof(w, h, d) {
  const s = new THREE.Shape([new THREE.Vector2(-d / 2, 0), new THREE.Vector2(d / 2, 0), new THREE.Vector2(0, h)]);
  return new THREE.ExtrudeGeometry(s, { depth: w, bevelEnabled: false }).translate(0, 0, -w / 2).rotateY(Math.PI / 2);
}
/** Stavby jsou proti skutečnosti dvakrát až třikrát větší, jinak by na obzoru zanikly. */
function buildings(height) {
  const b = new Builder(), plaster = 0xcfc3a4, basalt = 0x2e2b2d, stone = 0x6b6259, pane = 0x26313a, wood = 0x57291d, slate = 0x8d8f94;
  const place = (p) => b.at(HVOZD.x + p.x, height(HVOZD.x + p.x, HVOZD.z + p.z), HVOZD.z + p.z);
  const ring = (r0, r1, y0, y1, color) => b.add(new THREE.CylinderGeometry(r1, r0, y1 - y0, 14), color, 0, (y0 + y1) / 2, 0);
  place(TOWER); b.base.scale(new THREE.Vector3(1.35, 1.35, 1.35));
  ring(6.6, 6.2, -6, 9, plaster); ring(6.5, 6.5, 9, 9.9, basalt);
  ring(5.7, 5.3, 9.9, 29, plaster);
  ring(5.7, 7.2, 28, 30, basalt); ring(7.2, 7.2, 30, 30.6, basalt); // ochoz ve dvou třetinách
  ring(5.2, 5.1, 30.6, 42, plaster);
  ring(5.2, 6.3, 42, 44.5, basalt); ring(6.3, 6.3, 44.5, 46, plaster);
  for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2; b.box(1.9, 1.8, 1.2, basalt, Math.sin(a) * 5.8, 46.9, Math.cos(a) * 5.8, 0, a); } // cimbuří
  b.box(0.7, 9, 0.7, 0xd8d8d8, 2, 50, 0);
  for (const a of [-1.1, 0, 1.1]) for (const y of [16, 24, 34, 39]) b.box(1.7, 3, 0.5, y === 34 ? basalt : pane, Math.sin(a) * 5.35, y, Math.cos(a) * 5.35, 0, a);
  b.box(2.6, 5, 0.8, basalt, 0, 2.5, 6.2);
  // chata u věže: omítka, hnědý štít k jihu
  b.box(13, 12, 15, plaster, 14, 1, 0); b.add(roof(16, 8.5, 15), wood, 14, 7, 0, 0, Math.PI / 2);
  for (const s of [-1, 1]) b.box(10.8, 0.7, 17, slate, 14 + s * 3.9, 11.4, 0, 0, 0, -s * 0.85);
  b.box(12, 9, 11, plaster, 26, 0, 0); b.box(13, 0.8, 12.5, slate, 26, 4.9, 0);
  for (const x of [29, 24, 17, 11]) b.box(1.8, 2.6, 0.4, pane, x, 2.4, x > 20 ? 5.6 : 7.6);
  // bouda na východním vrcholu
  place(LODGE);
  b.box(30, 11, 14, stone, 0, -1, 0); b.box(28, 6, 13, plaster, 0, 7, 0); b.add(roof(31, 8, 16), slate, 0, 10, 0);
  b.box(10, 9, 12, plaster, 19, 0, 0); b.box(11, 0.8, 13, slate, 19, 4.9, 0);
  for (let x = -11; x <= 11; x += 5.5) b.box(2.4, 2.8, 0.4, pane, x, 7, 6.6);
  return b.geometry();
}

function forest(height) {
  const { x, z } = HVOZD;
  return growForest({ x0: x - REACH.side, x1: x + REACH.side, z0: z - 45, z1: z + REACH.south }, 749, height, (px, pz) => woods(px - x, pz - z), (px, pz) => smooth(55, 25, Math.abs(pz - z)));
}
/** Les na sousedním hřebeni, height je výška hrubých kopců. */
export function createBeside(height) {
  const { x, z, rx, rz } = BESIDE, group = new THREE.Group();
  group.add(...growForest({ x0: x - rx * 1.2, x1: x + rx * 1.2, z0: z - rz * 0.8, z1: z + rz * 1.2 }, 260, height, (px, pz) => onHvozd(px, pz) ? 0 : besideWoods(px, pz), (px, pz, y) => smooth(205, 230, y)));
  return group;
}

/**
 * Vyřízne kopec z hrubé sítě far (span × span metrů, cells polí na stranu) a nahradí ho jemnějším.
 * raw je výška a paint barva hrubých kopců.
 */
export function createHvozd(far, span, cells, raw, paint) {
  const cell = span / cells, half = span / 2, sub = Math.max(1, Math.round(cell / 10));
  const lo = (v) => Math.floor((v + half) / cell), hi = (v) => Math.ceil((v + half) / cell);
  const i0 = lo(HVOZD.x - REACH.side), i1 = hi(HVOZD.x + REACH.side), j0 = lo(HVOZD.z - REACH.north), j1 = hi(HVOZD.z + REACH.south);
  const kept = [], index = far.index.array;
  for (let j = 0; j < cells; j++) for (let i = 0; i < cells; i++) {
    if (i >= i0 && i < i1 && j >= j0 && j < j1) continue;
    const o = (j * cells + i) * 6;
    for (let k = 0; k < 6; k++) kept.push(index[o + k]);
  }
  far.setIndex(kept);

  const height = (x, z) => hvozdHeight(x, z, raw), nx = (i1 - i0) * sub, nz = (j1 - j0) * sub, step = cell / sub;
  const x0 = i0 * cell - half, z0 = j0 * cell - half;
  const geo = new THREE.PlaneGeometry(nx * step, nz * step, nx, nz).rotateX(-Math.PI / 2).translate(x0 + nx * step / 2, 0, z0 + nz * step / 2);
  const pos = geo.attributes.position, col = new Float32Array(pos.count * 3), base = new THREE.Color(), c = new THREE.Color();
  const coarse = far.attributes.position, at = (i, j) => coarse.getY(j * (cells + 1) + i);
  for (let j = 0, k = 0; j <= nz; j++) for (let i = 0; i <= nx; i++, k++) {
    const x = pos.getX(k), z = pos.getZ(k);
    if (i && j && i < nx && j < nz) pos.setY(k, height(x, z));
    else { // okraj leží přesně na hranách hrubé sítě, jinak by byly vidět škvíry
      const u = i / sub, v = j / sub, a = i0 + Math.floor(u), b = j0 + Math.floor(v);
      pos.setY(k, j === 0 || j === nz ? lerp(at(a, b), at(Math.min(a + 1, cells), b), u % 1) : lerp(at(a, b), at(a, b + 1), v % 1));
    }
    paint(x, z, raw(x, z), base);
    tint(x, z, base, c).toArray(col, k * 3);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geo.computeVertexNormals();
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true }), group = new THREE.Group();
  group.add(new THREE.Mesh(geo, mat), new THREE.Mesh(buildings(height), mat), ...forest(height));
  return group;
}
