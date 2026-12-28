// Zřícenina s vyhlídkou: kolem věže se točí rampa, dole kamenná, nahoře dřevěná, aby nahoru vyjelo i kolo.
import * as THREE from 'three';
import { Builder } from './builder.js';
import { addSolid } from './solids.js';
import { rng, noise } from './utils.js';
import { RUIN } from './terrain.js';

export const DECK = 11; // výška plošiny nad zemí
const T = 4.5, WIDE = 2.8, R = T + WIDE / 2; // půlka věže, šířka rampy, osa rampy
const STONE = [0xa3937c, 0x94866f, 0xad9c84, 0x887b69], WOOD = 0x7a5536, DARK = 0x5a3d28, MOSS = 0x4d5c26, IVY = [0x3c5a1f, 0x4a6b26, 0x2f4a1a];

/** Rampy: osa ve směru jízdy, od–do a výšky. Mezi nimi jsou v rozích rovné plošinky. */
const RAMPS = [
  { from: [T, -R], to: [-T, -R], h0: 0, h1: 3 },
  { from: [-R, -T], to: [-R, T], h0: 3, h1: 6 },
  { from: [-T, R], to: [T, R], h0: 6, h1: 9, wood: true },
  { from: [R, T], to: [R, -T + WIDE], h0: 9, h1: DECK, wood: true },
];
const LANDINGS = [[-R, -R, 3], [-R, R, 6], [R, R, 9, true], [R, -T + WIDE / 2, DECK, true]];

const world = (x, z) => {
  const c = Math.cos(RUIN.rot), s = Math.sin(RUIN.rot);
  return { x: RUIN.x + x * c + z * s, z: RUIN.z - x * s + z * c };
};
/** Osa cesty nahoru ve světových souřadnicích, od paty rampy na plošinu. */
export const CLIMB = [[R + 3, -R], [R, -R], [T, -R], [-T, -R], [-R, -R], [-R, -T], [-R, T], [-R, R], [-T, R], [T, R], [R, R], [R, T], [R, -T + WIDE / 2], [2, -T + WIDE / 2], [0, 0]].map(([x, z]) => world(x, z));

export function createRuin(scene) {
  const b = new Builder(), rand = rng(1348), y = RUIN.y;
  const stone = () => STONE[Math.floor(rand() * STONE.length)];
  const solid = (x, z, hw, hd, top, more = {}) => addSolid({ ...world(x, z), rot: RUIN.rot, hw, hd, top: typeof top === 'number' ? y + top : (lx, lz) => y + top(lx, lz), ...more });
  b.at(RUIN.x, y, RUIN.z, RUIN.rot);

  /** Zeď z kvádrů s rozpadlou korunou, výšku udává profile(t) pro t 0–1. */
  const wall = (x0, z0, x1, z1, thick, base, profile, hole) => {
    const l = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.round(l / 1.15)), rot = Math.atan2(-(z1 - z0), x1 - x0);
    for (let i = 0; i < n; i++) {
      const t = (i + 0.5) / n, top = profile(t);
      for (let h = base, row = 0; h < top - 0.12; row++) {
        const k = Math.min(0.95 + (row % 3) * 0.12, top - h), shift = (row % 2 - 0.5) * 0.32;
        if (!hole?.(t, h + k / 2)) b.box(l / n + 0.03, k + 0.02, thick + rand() * 0.14, stone(), x0 + (x1 - x0) * t + shift * Math.cos(rot) * 0.6, h + k / 2, z0 + (z1 - z0) * t - shift * Math.sin(rot) * 0.6, 0, rot, 0);
        h += k;
      }
      if (rand() < 0.35 && !hole?.(t, top)) b.box(l / n * 0.9, 0.09, thick + 0.12, MOSS, x0 + (x1 - x0) * t, top + 0.03, z0 + (z1 - z0) * t, 0, rot, 0);
    }
  };

  // --- věž ---
  b.box(2 * T - 0.5, DECK + 1.5, 2 * T - 0.5, 0x7d705f, 0, DECK / 2 - 0.95, 0);
  for (const [x0, z0, x1, z1] of [[-T, -T, T, -T], [T, -T, T, T], [T, T, -T, T], [-T, T, -T, -T]]) wall(x0 * 0.96, z0 * 0.96, x1 * 0.96, z1 * 0.96, 0.5, -1.2, () => DECK - 0.15);
  b.box(2 * T + 0.1, 0.25, 2 * T + 0.1, 0x8f8371, 0, DECK - 0.125, 0);
  for (let i = -4; i <= 4; i++) b.box(0.84, 0.05, 2 * T - 1.4, i % 2 ? WOOD : 0x6d4b30, i * 0.88, DECK + 0.01, 0);
  solid(0, 0, T, T, DECK);

  // koruna věže: k hradu vysoká zeď s prázdným oknem, jinde jen zbytky
  const window = (t, h) => Math.abs(t - 0.5) < 0.17 && h > DECK + 0.75 && h < DECK + 3.3;
  const ragged = (lo, hi, k) => (t) => DECK + lo + (hi - lo) * noise(t * 6 + k, k);
  wall(-T + 0.3, -T + 0.3, -T + 0.3, T - 0.3, 0.6, DECK, (t) => DECK + 4.9 - Math.abs(t - 0.45) * 5.5 + noise(t * 9, 4), window);
  b.box(0.75, 0.4, 3.6, 0x887b69, -T + 0.3, DECK + 3.5, 0);
  solid(-T + 0.3, 0, 0.35, T, DECK + 2, { bottom: y + DECK });
  wall(-T + 0.3, -T + 0.3, T - 0.3, -T + 0.3, 0.55, DECK, ragged(0.8, 1.7, 7));
  solid(0, -T + 0.3, T, 0.3, DECK + 1.9, { bottom: y + DECK });
  wall(-T + 0.3, T - 0.3, T - 0.3, T - 0.3, 0.55, DECK, ragged(0.8, 2.2, 13));
  solid(0, T - 0.3, T, 0.3, DECK + 1.9, { bottom: y + DECK });
  wall(T - 0.3, -T + WIDE + 0.2, T - 0.3, T - 0.3, 0.55, DECK, ragged(0.8, 1.5, 21));
  solid(T - 0.3, WIDE / 2 + 0.1, 0.3, T - WIDE / 2 - 0.1, DECK + 1.9, { bottom: y + DECK });

  // --- rampa ---
  for (const { from, to, h0, h1, wood } of RAMPS) {
    const l = Math.hypot(to[0] - from[0], to[1] - from[1]), dx = (to[0] - from[0]) / l, dz = (to[1] - from[1]) / l;
    const cx = (from[0] + to[0]) / 2, cz = (from[1] + to[1]) / 2, alongX = Math.abs(dx) > 0.5, dir = alongX ? dx : dz;
    const rise = (v) => h0 + (h1 - h0) * Math.min(1, Math.max(0, (v * dir) / l + 0.5));
    const hw = alongX ? l / 2 : WIDE / 2, hd = alongX ? WIDE / 2 : l / 2, at = (lx, lz) => rise(alongX ? lx : lz);
    solid(cx, cz, hw, hd, at, wood ? { bottom: y + h0 - 0.4 } : {});
    // vnější zábradlí: v kolizích vyšší, než je vidět, aby kolo nespadlo
    const ox = Math.sign(cx) * (alongX ? 0 : 1), oz = Math.sign(cz) * (alongX ? 1 : 0), e = WIDE / 2 - 0.12;
    solid(cx + ox * e, cz + oz * e, alongX ? hw : 0.13, alongX ? 0.13 : hd, (lx, lz) => at(lx, lz) + (h0 || Math.abs(at(lx, lz)) > 0.9 ? 1.9 : 0), wood ? { bottom: y + h0 - 0.4 } : {});
    const rot = Math.atan2(-dz, dx), pitch = Math.atan2(h1 - h0, l), len = Math.hypot(l, h1 - h0);
    const tilt = (w, h, d, c, up, side) => {
      const g = new THREE.BoxGeometry(w, h, d).translate(0, up, side).rotateZ(pitch).rotateY(rot);
      b.add(g, c, cx, (h0 + h1) / 2, cz);
    };
    // strana rampy vzdálená od věže v souřadnicích natočeného dílu
    const out = Math.sign(cx * Math.sin(rot) + cz * Math.cos(rot)) || 1;
    if (wood) {
      tilt(len + 0.05, 0.12, WIDE, WOOD, -0.06, 0);
      for (const s of [-1, 1]) tilt(len, 0.24, 0.18, DARK, -0.24, s * (WIDE / 2 - 0.2));
      for (const u of [0.55, 1.02]) tilt(len, 0.09, 0.09, DARK, u, out * e);
      for (let i = 0; i <= 4; i++) {
        const t = i / 4, px = from[0] + dx * l * t + ox * e, pz = from[1] + dz * l * t + oz * e, h = h0 + (h1 - h0) * t;
        b.box(0.12, 1.15, 0.12, DARK, px, h + 0.5, pz);
        if (i % 2 === 0) b.box(0.24, h + 1, 0.24, DARK, px, h / 2 - 0.6, pz);
      }
    } else {
      const n = 9;
      for (let i = 0; i < n; i++) {
        const t = (i + 0.5) / n, h = h0 + (h1 - h0) * t;
        b.box(l / n + 0.02, h + 1, WIDE, stone(), from[0] + dx * l * t, h / 2 - 0.62, from[1] + dz * l * t, 0, rot, 0);
      }
      tilt(len + 0.05, 0.16, WIDE, 0x8f8371, -0.08, 0);
      wall(from[0] + ox * e, from[1] + oz * e, to[0] + ox * e, to[1] + oz * e, 0.3, h0, (t) => h0 + (h1 - h0) * t + 0.75 + noise(t * 7 + h0, 3) * 0.6);
    }
  }
  for (const [x, z, h, wood] of LANDINGS) {
    const sx = Math.sign(x), sz = Math.sign(z), top = h === DECK, e = WIDE / 2 - 0.12;
    solid(x, z, WIDE / 2, WIDE / 2, h, wood ? { bottom: y + h - 0.4 } : {});
    const more = wood ? { bottom: y + h - 0.4 } : {};
    solid(x + sx * e, z, 0.13, WIDE / 2, h + 1.9, more);
    solid(x, z + (top ? -1 : sz) * e, WIDE / 2, 0.13, h + 1.9, more);
    if (wood) {
      b.box(WIDE, 0.12, WIDE, WOOD, x, h - 0.06, z);
      for (const u of [0.55, 1.02]) b.box(0.09, 0.09, WIDE, DARK, x + sx * e, h + u, z).box(WIDE, 0.09, 0.09, DARK, x, h + u, z + (top ? -1 : sz) * e);
      b.box(0.26, h + 2, 0.26, DARK, x + sx * e, h / 2, z + (top ? -1 : sz) * e);
    } else {
      b.box(WIDE, h + 1, WIDE, stone(), x, h / 2 - 0.62, z).box(WIDE + 0.02, 0.16, WIDE + 0.02, 0x8f8371, x, h - 0.08, z);
      wall(x + sx * e, z - WIDE / 2, x + sx * e, z + WIDE / 2, 0.3, h, () => h + 0.8 + rand() * 0.5);
      wall(x - WIDE / 2, z + sz * e, x + WIDE / 2, z + sz * e, 0.3, h, () => h + 0.8 + rand() * 0.5);
    }
  }

  // --- zbytky hradeb: schody zdí, po kterých Kobylka vyskáče ---
  for (const [x0, z0, x1, z1, h0, h1] of [[-13, -9, -13, 3, 1.4, 4.2], [-13, 6, -9, 13, 3.4, 1.2], [-4, 14, 8, 14, 1, 3.4], [13, 11, 13, 3, 2.6, 0.9]]) {
    const n = 3;
    for (let i = 0; i < n; i++) {
      const p = (t) => [x0 + (x1 - x0) * t, z0 + (z1 - z0) * t], [ax, az] = p(i / n), [ex, ez] = p((i + 1) / n), h = h0 + ((h1 - h0) * i) / (n - 1);
      wall(ax, az, ex, ez, 1, -1.5, (t) => h - noise(t * 5 + i, x0) * 0.12);
      const l = Math.hypot(ex - ax, ez - az);
      addSolid({ ...world((ax + ex) / 2, (az + ez) / 2), rot: RUIN.rot + Math.atan2(-(ez - az), ex - ax), hw: l / 2, hd: 0.55, top: y + h });
    }
  }
  // spadlé kameny
  for (let i = 0; i < 46; i++) {
    const a = rand() * 6.28, r = 8.6 + rand() * 6, x = Math.cos(a) * r, z = Math.sin(a) * r, s = 0.25 + rand() * 0.6;
    if (x > 2 && z < -3) continue; // příchod od pěšiny zůstává volný
    b.box(s * 1.3, s * 0.8, s, i % 5 ? stone() : MOSS, x, s * 0.2, z, rand() * 0.6, rand() * 3, rand() * 0.6);
  }
  // břečťan: trsy listů šplhají po věži a zdech
  const leaf = new THREE.IcosahedronGeometry(1, 0);
  for (const [x, z, nx, nz, h] of [[-3.4, -T, 0, -1, 9.5], [2.2, T, 0, 1, 7], [T, 2.4, 1, 0, 8], [-T, 3.2, -1, 0, DECK + 2.6], [-13, -3, 1, 0, 2.6], [3, 14, 0, -1, 2.4]]) for (let i = 0; i < h * 11; i++) {
    const v = rand() * h, w = (1 - v / h) * 1.5 + 0.35, u = (rand() - 0.5) * 2 * w, s = 0.22 + rand() * 0.3;
    const g = leaf.clone().scale(nx ? s * 0.45 : s, s * 0.8, nz ? s * 0.45 : s);
    b.add(g, IVY[i % 3], x + (nz ? u : nx * 0.2), v, z + (nx ? u : nz * 0.2), 0, rand() * 0.5, 0);
  }
  scene.add(b.mesh(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, envMapIntensity: 0.5 })));
}
