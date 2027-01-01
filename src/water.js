// Kde stojí voda, kterou se dá brodit: rybník a nádrž kašny na náměstí.
import { POND, TOWN, heightAt, waterDepth } from './terrain.js';

/** Kašna je osmiúhelník. inner a outer: vzdálenost stěn od středu uvnitř a vně, výšky jsou nad dlažbou. */
export const FOUNTAIN = { x: TOWN.x, z: TOWN.z - 6, y: heightAt(TOWN.x, TOWN.z - 6), inner: 3.06, outer: 3.66, step: 0.24, floor: 0.45, level: 0.98, rim: 1.2 };

/** Vzdálenost od středu měřená kolmo na stěny osmiúhelníku. */
export const octagon = (dx, dz) => { const a = Math.abs(dx), b = Math.abs(dz); return Math.max(a, b, (a + b) * Math.SQRT1_2); };

/** Hladina a hloubka vody v místě, kde je y pod hladinou. Na suchu null. */
export function waterAt(x, z, y) {
  if (y < POND.level) { const depth = waterDepth(x, z); if (depth > 0) return { level: POND.level, depth }; }
  const f = FOUNTAIN, level = f.y + f.level;
  return y < level && y > f.y + f.floor - 0.1 && octagon(x - f.x, z - f.z) < f.inner ? { level, depth: f.level - f.floor } : null;
}
