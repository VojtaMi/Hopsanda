// Osa železnice: z tunelu na severu přes viadukt a obloukem k tunelu na jihovýchodě. Celá trať je ve stejné výšce.
import * as THREE from 'three';
import { clamp } from './utils.js';

export const RAIL_Y = 30;
const X = -30, NORTH = -512, BEND = 164, BOUND = 34; // dál od osy už trať nic neovlivní
const SOUTH = [[X, 100], [X, BEND], [-28, 186], [-16, 214], [8, 241], [34, 264], [53, 291], [63, 322], [70, 352], [84, 380], [108, 401], [142, 414]];
/** Body osy po dvou metrech, s = metry od severního konce. */
export const RAIL = (() => {
  const curve = new THREE.CatmullRomCurve3(SOUTH.map(([x, z]) => new THREE.Vector3(x, 0, z)), false, 'centripetal');
  const pts = [];
  for (let z = NORTH; z < 100; z += 2) pts.push({ x: X, z });
  for (const { x, z } of curve.getSpacedPoints(Math.round(curve.getLength() / 2))) pts.push({ x, z });
  let s = 0;
  return pts.map((p, i) => ({ ...p, s: i ? s += Math.hypot(p.x - pts[i - 1].x, p.z - pts[i - 1].z) : 0 }));
})();
export const RAIL_LENGTH = RAIL.at(-1).s;
/** Místo na ose s metrů od severního konce, yaw míří k jihu. */
export function railAt(s) {
  let lo = 0, hi = RAIL.length - 1;
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (RAIL[m].s <= s) lo = m; else hi = m; }
  const a = RAIL[lo], b = RAIL[hi], t = clamp((s - a.s) / (b.s - a.s));
  return { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t, yaw: Math.atan2(b.x - a.x, b.z - a.z) };
}
const box = RAIL.reduce((b, p) => ({ x0: Math.min(b.x0, p.x - BOUND), x1: Math.max(b.x1, p.x + BOUND) }), { x0: 0, x1: 0 });
/** Nejbližší místo na ose: vzdálenost d a poloha s. Daleko od trati null. */
export function railNear(x, z) {
  if (x < box.x0 || x > box.x1 || (z < 100 && x > X + BOUND)) return null;
  if (z < 100) return z < NORTH ? null : { d: Math.abs(x - X), s: z - NORTH };
  let best = BOUND, s = -1;
  for (let i = 300; i < RAIL.length; i++) {
    const a = RAIL[i - 1], b = RAIL[i], dx = b.x - a.x, dz = b.z - a.z, t = clamp(((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz));
    const d = Math.hypot(x - a.x - dx * t, z - a.z - dz * t);
    if (d < best) { best = d; s = a.s + (b.s - a.s) * t; }
  }
  return s < 0 ? null : { d: best, s };
}
/** Nástupiště zastávky na západní straně trati, mezi přejezdem a viaduktem. */
export const STATION = { x: X, z0: -293, z1: -273, s0: -293.5 - NORTH, mid: -283 - NORTH };
/** Kde začínají tunely. Mezi nimi je trať venku. */
export const MOUTHS = [-462 - NORTH, RAIL_LENGTH - 60];
/** Vzdálenost od trati venku, v tunelu a daleko od ní 99. */
export function railDist(x, z) {
  const n = railNear(x, z);
  return n && n.s > MOUTHS[0] - 3 && n.s < MOUTHS[1] + 3 ? n.d : 99;
}
/** Násep, zářez a kopec nad tunelem: výška země podle přirozené výšky h. */
export function railGround({ d, s }, h) {
  const into = Math.max(MOUTHS[0] - s, s - MOUTHS[1]); // kolik metrů za portálem
  if (into > 3) return Math.max(h, RAIL_Y + 9.3 - Math.max(0, d - 8) / 2 - Math.max(0, into - 30) / 2);
  const side = Math.max(0, d - 4.6), steep = clamp(1 - (-into - 4) / 12); // u portálu jsou stěny zářezu příkřejší
  return clamp(h, RAIL_Y - 0.05 - side / 1.5, RAIL_Y - 0.05 + side * (0.9 + 2.2 * steep));
}
