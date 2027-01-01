// Smrky uvnitř hustého lesa: spodní větve bez světla uschly, zůstal holý kmen s pár pahýly a koruna až nahoře.
import * as THREE from 'three';
import { Builder } from './builder.js';
import { coniferAt, oldForestAt, pathDist } from './terrain.js';
import { lerp, noise, rng } from './utils.js';

const TRUNK = 0x5f5a50, STUB = 0x4c463e, GREEN = [0x4a6d3c, 0x55793f];
/** Kde začíná a končí koruna stromu velikosti 1. */
export const CROWN = { from: 5, top: 12.3, r: 2.1 };
/** Zatím jen severní les kolem řopíků. */
const AREA = { x0: 180, x1: 492, z0: -492, z1: -300 };

/** Je smrk na tomhle místě holý? Jen uvnitř lesa a dál od cest, asi dva ze tří. */
export function isBare(x, z) {
  if (x < AREA.x0 || x > AREA.x1 || z < AREA.z0 || z > AREA.z1 || pathDist(x, z) < 15 || coniferAt(x, z) < 0.42) return false;
  for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4; if (oldForestAt(x + Math.sin(a) * 13, z + Math.cos(a) * 13) < 0.45) return false; }
  const pick = Math.sin(x * 127.1 + z * 311.7) * 43758.5453;
  return pick - Math.floor(pick) < 0.45 + 0.45 * noise(x / 24 + 11, z / 24 + 5);
}

/** Zespodu tmavší koruna, kmen je světlý po celé délce. */
function tint(b, crownAt) {
  const g = b.geometry(), p = g.attributes.position, c = g.attributes.color;
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i), leaf = c.getY(i) > c.getX(i), k = leaf ? lerp(0.55, 1.15, Math.min(1, Math.max(0, (y - crownAt) / (CROWN.top - crownAt)))) : lerp(0.95, 0.5, Math.min(1, Math.max(0, (y - 3) / 4)));
    c.setXYZ(i, c.getX(i) * k, c.getY(i) * k, c.getZ(i) * k);
  }
  return g;
}
const trunk = (b, sides, rings) => b.add(new THREE.CylinderGeometry(0.1, 0.25, 9.4, sides, rings, true), TRUNK, 0, 4.3, 0);

/** stubs: suché pahýly větví, zdálky by jen zrnily. */
function full(stubs) {
  const b = new Builder(), rand = rng(53), tiers = 6;
  trunk(b, stubs ? 7 : 5, 4);
  for (let i = 0; i < tiers; i++) {
    const t = i / (tiers - 1), r = [1.45, CROWN.r, 1.85, 1.5, 1.05, 0.5][i], h = lerp(2.5, 1.7, t);
    const g = new THREE.ConeGeometry(r, h, 11, 1, true), p = g.attributes.position;
    for (let k = 0; k < p.count; k++) if (p.getY(k) < 0) { const s = k % 2 ? 1.1 : 0.68; p.setX(k, p.getX(k) * s); p.setZ(k, p.getZ(k) * s); p.setY(k, p.getY(k) - (k % 2 ? 0.45 : 0)); }
    g.computeVertexNormals();
    b.add(g, GREEN[i % 2], 0, CROWN.from + 1.3 + i * 1.02, 0, 0, i * 0.7, 0);
  }
  for (let i = 0; stubs && i < 9; i++) {
    const a = i * 2.4 + rand(), y = 1.7 + i * 0.42 + rand() * 0.3, l = 0.35 + rand() * 0.75 + i * 0.05;
    b.add(new THREE.ConeGeometry(0.045, l, 3, 1, true).translate(0, l / 2, 0).rotateX(1.35 + rand() * 0.45).rotateY(a), STUB, Math.sin(a) * 0.15, y, Math.cos(a) * 0.15);
  }
  return tint(b, CROWN.from);
}
/** Stejný obrys z pár trojúhelníků. */
function simple(sides, trunkSides) {
  const b = new Builder();
  trunk(b, trunkSides, 1);
  for (const [r, h, y, i] of [[CROWN.r * 1.03, 3.9, CROWN.from + 1.9, 0], [1.75, 3.6, CROWN.from + 3.7, 1], [1.05, 3, CROWN.top - 1.5, 0]]) b.add(new THREE.ConeGeometry(r, h, sides, 1, true), GREEN[i], 0, y, 0, 0, i, 0);
  return tint(b, CROWN.from);
}
export const bareModels = () => ({ near: full(true), mid: full(false), far: simple(6, 4), last: simple(4, 3) });
