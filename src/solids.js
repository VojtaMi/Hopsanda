// Jednoduché kolize: natočené kvádry a válce s "povrchem", na který jde doskočit.
import { heightAt } from './terrain.js';
const SIZE = 16, grid = new Map();
const key = (i, j) => i * 4096 + j;

export function addSolid(s) {
  s.cos = Math.cos(s.rot || 0); s.sin = Math.sin(s.rot || 0);
  s.bottom ??= -1e9;
  if (typeof s.top === 'number') { const t = s.top; s.top = () => t; }
  const R = (s.r ?? Math.hypot(s.hw, s.hd)) + 1;
  for (let i = Math.floor((s.x - R) / SIZE); i <= Math.floor((s.x + R) / SIZE); i++)
    for (let j = Math.floor((s.z - R) / SIZE); j <= Math.floor((s.z + R) / SIZE); j++) {
      const k = key(i + 2048, j + 2048);
      if (!grid.has(k)) grid.set(k, []);
      grid.get(k).push(s);
    }
  return s;
}
const movers = [];
/** Pohyblivá překážka, třeba vagon. Posouvá se přes move(x, z, rot). */
export function addMover(s) {
  const reach = Math.hypot(s.hw, s.hd) + 1;
  s.near = (x, z) => !s.off && Math.abs(x - s.x) < reach && Math.abs(z - s.z) < reach;
  s.move = (x, z, rot) => { s.x = x; s.z = z; s.cos = Math.cos(rot); s.sin = Math.sin(rot); };
  s.move(s.x, s.z, 0);
  movers.push(s);
  return s;
}
function near(x, z) {
  const still = grid.get(key(Math.floor(x / SIZE) + 2048, Math.floor(z / SIZE) + 2048)) || [];
  return movers.some((m) => m.near(x, z)) ? [...still, ...movers.filter((m) => m.near(x, z))] : still;
}
const STEP = 0.9;

export function groundAt(x, z, y = 1e9) {
  let g = heightAt(x, z);
  for (const s of near(x, z)) {
    if (s.off || s.noStand) continue;
    const dx = x - s.x, dz = z - s.z;
    let t;
    if (s.r) { const d = Math.hypot(dx, dz); if (d > s.r) continue; t = s.top(d / s.r, dx, dz); }
    else {
      const lx = dx * s.cos - dz * s.sin, lz = dx * s.sin + dz * s.cos;
      if (Math.abs(lx) > s.hw || Math.abs(lz) > s.hd) continue;
      t = s.top(lx, lz);
    }
    if (t > g && y >= t - STEP) g = t;
  }
  return g;
}

/** Nejnižší strop nad postavou, která byla ve výšce y. Bez stropu Infinity. */
export function ceilingAt(x, z, y) {
  let c = Infinity;
  for (const s of near(x, z)) {
    if (!s.ceiling || s.bottom < y + 1) continue;
    const dx = x - s.x, dz = z - s.z;
    if (Math.abs(dx * s.cos - dz * s.sin) <= s.hw && Math.abs(dx * s.sin + dz * s.cos) <= s.hd) c = Math.min(c, s.bottom);
  }
  return c;
}

/** Vytlačí postavu z překážek. Vrací překážku, do které narazila. */
export function collide(p, rad, tall = 2) {
  let hit = null;
  for (const s of near(p.x, p.z)) {
    if (s.off || p.y + tall < s.bottom) continue;
    const dx = p.x - s.x, dz = p.z - s.z;
    if (s.r) {
      const d = Math.hypot(dx, dz) || 0.001, R = s.r + rad;
      if (d >= R || p.y >= s.top(Math.min(1, d / s.r), dx, dz) - STEP) continue;
      p.x = s.x + (dx / d) * R; p.z = s.z + (dz / d) * R; hit = s;
    } else {
      let lx = dx * s.cos - dz * s.sin, lz = dx * s.sin + dz * s.cos;
      const px = s.hw + rad - Math.abs(lx), pz = s.hd + rad - Math.abs(lz);
      if (px <= 0 || pz <= 0) continue;
      const t = s.top(Math.max(-s.hw, Math.min(s.hw, lx)), Math.max(-s.hd, Math.min(s.hd, lz)));
      if (p.y >= t - STEP) continue;
      if (px < pz) lx += Math.sign(lx || 1) * px; else lz += Math.sign(lz || 1) * pz;
      p.x = s.x + lx * s.cos + lz * s.sin; p.z = s.z - lx * s.sin + lz * s.cos; hit = s;
    }
  }
  return hit;
}

/** Jaká část úsečky a–b je volná (0–1), než narazí na zeď. Stromy, sloupky a tenká zábradlí nevadí. */
export function clearance(a, b, rad = 0.22, step = 0.12) {
  const l = a.distanceTo(b), n = Math.max(1, Math.ceil(l / step));
  for (let i = 1; i <= n; i++) {
    const t = i / n, x = a.x + (b.x - a.x) * t, y = a.y + (b.y - a.y) * t, z = a.z + (b.z - a.z) * t;
    for (const s of near(x, z)) {
      if (s.off || s.tree || y < s.bottom - rad || (s.r ?? Math.min(s.hw, s.hd)) < 0.25) continue;
      const dx = x - s.x, dz = z - s.z;
      let top;
      if (s.r) { const d = Math.hypot(dx, dz); if (d > s.r + rad) continue; top = s.top(Math.min(1, d / s.r), dx, dz); }
      else {
        const lx = dx * s.cos - dz * s.sin, lz = dx * s.sin + dz * s.cos;
        if (Math.abs(lx) > s.hw + rad || Math.abs(lz) > s.hd + rad) continue;
        top = s.top(Math.max(-s.hw, Math.min(s.hw, lx)), Math.max(-s.hd, Math.min(s.hd, lz)));
      }
      if (y < top + rad) return (i - 1) / n;
    }
  }
  return 1;
}
