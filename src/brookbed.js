// Koryto potoka: průběh, šířka, hladina a jemná síť výšek, která v okolí potoka nahrazuje hrubou síť terénu.
import * as THREE from 'three';
import { clamp, lerp, noise, smooth } from './utils.js';

const COURSE = [[-342, 247], [-336, 249.5], [-330, 249], [-324, 251.5], [-317, 251], [-310, 249.5], [-303.5, 250.5]];
/** Náhon: od potoka nad cestu, nakonec kolmo nad mlýnské kolo. */
export const FLUME = { x0: -303, z0: 251, x1: -260.1, z1: 288.6, x2: -260.1, z2: 293.7, y0: 19.65, y1: 19.4 };

/** Potok od pramene na stráni po tůň u náhonu: body po proudu, run = metry od pramene, half = půlka šířky hladiny. */
export const BROOK = (() => {
  const line = new THREE.CatmullRomCurve3(COURSE.map(([x, z]) => new THREE.Vector3(x, 0, z))), n = 80, length = line.getLength();
  return line.getSpacedPoints(n).map(({ x, z }, i) => {
    const t = i / n, run = t * length;
    const half = 0.3 + 0.7 * smooth(0, 0.9, t) + (noise(run / 2.6, 4) - 0.5) * lerp(0.12, 0.5, t) + 0.35 * smooth(1.8, 0.4, run) + 0.3 * smooth(length - 4, length - 1, run);
    return { x, z, run, half, y: 0 };
  });
})();
/** Kamenné stupně: metry od pramene a výška. */
export const STEPS = [{ run: 7.5, drop: 0.16 }, { run: 13, drop: 0.2 }, { run: 18, drop: 0.16 }];

/** Nejbližší místo na potoce: vzdálenost od osy, půlka šířky, hladina a metry od pramene. */
export function nearBrook(x, z) {
  let best = Infinity, k = 0, u = 0;
  for (let i = 1; i < BROOK.length; i++) {
    const a = BROOK[i - 1], b = BROOK[i], dx = b.x - a.x, dz = b.z - a.z, t = clamp(((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz));
    const d = (x - a.x - dx * t) ** 2 + (z - a.z - dz * t) ** 2;
    if (d < best) { best = d; k = i; u = t; }
  }
  const a = BROOK[k - 1], b = BROOK[k], mix = (key) => lerp(a[key], b[key], u);
  return { d: Math.sqrt(best), half: mix('half'), y: mix('y'), run: mix('run') };
}

/** Obdélník jemné sítě, hranami leží přesně na hrubé síti terénu. */
export const BED = { x: -347.5, z: 242.5, w: 50, d: 15, cell: 0.25 };
const NX = BED.w / BED.cell + 1, NZ = BED.d / BED.cell + 1;
export const bedSize = [NX, NZ];
export const inBed = (x, z) => x > BED.x && z > BED.z && x < BED.x + BED.w && z < BED.z + BED.d;
const height = new Float32Array(NX * NZ);
/** Vzdálenost od čáry vody v uzlech sítě, ve vodě záporná. */
const bank = new Float32Array(NX * NZ);

/** Vyhloubí koryto do terénu. ground vrací výšku původní louky. */
export function digBrook(ground) {
  // hladina leží pod okolní loukou a po proudu nestoupá, u náhonu drží jeho výšku
  let y = Infinity;
  for (const p of BROOK) {
    const fall = STEPS.reduce((s, q) => s + q.drop * (smooth(q.run - 0.25, q.run + 0.25, p.run) - clamp((p.run - q.run + 4) / 4)), 0);
    p.y = y = Math.min(y, Math.max(FLUME.y0, ground(p.x, p.z) - 0.34 + fall));
  }
  const fx = FLUME.x1 - FLUME.x0, fz = FLUME.z1 - FLUME.z0, fl = Math.hypot(fx, fz);
  for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) {
    const x = BED.x + i * BED.cell, z = BED.z + j * BED.cell, o = j * NX + i, near = nearBrook(x, z), s = near.d - near.half, wild = ground(x, z);
    bank[o] = s;
    let h = wild;
    if (s < 0) h = near.y - lerp(0.14, 0.38, smooth(4, 34, near.run)) * smooth(0, Math.min(0.55, near.half * 0.8), -s);
    else if (s < 3) {
      // kde louka klesá pod hladinu, drží vodu nízká hrázka
      const rim = Math.max(wild, near.y + 0.16 - Math.max(0, s - 0.8) * 0.4), wide = 0.7 + noise(x / 1.7 + 11, z / 1.7) * 0.6;
      h = lerp(lerp(near.y, rim, smooth(-0.25, wide, s) * smooth(0, 0.2, s)), wild, smooth(2, 3, s));
    }
    // výřez, kterým voda vtéká do náhonu
    const along = ((x - FLUME.x0) * fx + (z - FLUME.z0) * fz) / fl, aside = Math.abs((x - FLUME.x0) * fz - (z - FLUME.z0) * fx) / fl;
    if (along > -0.6) h = Math.min(h, lerp(FLUME.y0 - 0.32, Math.max(h, FLUME.y0 - 0.32), smooth(0.5, 0.9, aside)));
    height[o] = h;
  }
}

function sample(grid, x, z) {
  const gx = clamp((x - BED.x) / BED.cell, 0, NX - 1.001), gz = clamp((z - BED.z) / BED.cell, 0, NZ - 1.001);
  const i = Math.floor(gx), j = Math.floor(gz), u = gx - i, v = gz - j, o = j * NX + i;
  if (u + v <= 1) return grid[o] + (grid[o + 1] - grid[o]) * u + (grid[o + NX] - grid[o]) * v;
  return grid[o + NX + 1] + (grid[o + NX] - grid[o + NX + 1]) * (1 - u) + (grid[o + 1] - grid[o + NX + 1]) * (1 - v);
}
export const bedHeight = (x, z) => sample(height, x, z);
/** Vzdálenost od čáry vody, ve vodě záporná, mimo okolí potoka 99. */
export const bankDist = (x, z) => inBed(x, z) ? sample(bank, x, z) : 99;
/** Kolik trávy na břehu roste: ve vodě a na hlíně u ní žádná. */
export const bankGrass = (x, z) => smooth(0.12, 0.5, bankDist(x, z));

/** Původní lomená osa potoka. Řídí se podle ní rozmístění stromů a květin. */
const AXIS = COURSE.flatMap(([x, z], i, all) => {
  const [u, v] = all[i + 1] ?? [x, z];
  return Array.from({ length: i < all.length - 1 ? 4 : 1 }, (_, k) => ({ x: lerp(x, u, k / 4), z: lerp(z, v, k / 4) }));
});
export const brookDist = (x, z) => (x < -346 || x > -299 || z < 243 || z > 256 ? 99 : Math.min(...AXIS.map((p) => Math.hypot(x - p.x, z - p.z))));
/** Vzdálenost od potoka i náhonu, aby v nich nerostly stromy. */
export const waterwayDist = (x, z) => {
  const { x0, z0, x1, z1 } = FLUME, t = clamp(((x - x0) * (x1 - x0) + (z - z0) * (z1 - z0)) / ((x1 - x0) ** 2 + (z1 - z0) ** 2));
  return Math.min(brookDist(x, z), Math.hypot(x - x0 - (x1 - x0) * t, z - z0 - (z1 - z0) * t));
};
