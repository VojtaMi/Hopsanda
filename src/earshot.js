// Jak dobře je slyšet vlak: kopec a les ho ztlumí, takže zdálky zní jen tam, odkud na něj může být vidět.
import { clamp, lerp, smooth } from './utils.js';
import { forestAt, heightAt } from './terrain.js';
import { CROSSING } from './railway.js';
import { STATION } from './railplan.js';

const STEP = 10, CROWN = 9; // rozestup vzorků na paprsku, výška stromů
/** Výhled z místa na místo, 1 volný a 0 zakrytý. Pár stromů nevadí, souvislý les ano. */
export function sight(from, to) {
  const d = Math.hypot(to.x - from.x, to.z - from.z), n = Math.ceil(d / STEP), y0 = from.y + 1.5, y1 = to.y + 2;
  let wood = 0, hill = 0;
  for (let i = 1; i < n; i++) {
    const k = i / n, x = lerp(from.x, to.x, k), z = lerp(from.z, to.z, k), over = lerp(y0, y1, k) - heightAt(x, z);
    hill = Math.max(hill, -over);
    if (hill > 3) return 0;
    if (over < CROWN) wood += forestAt(x, z) * d / n;
  }
  return smooth(3, 0, hill) * smooth(70, 25, wood);
}
/** Slyšitelnost vlaku 0–1. Kousek od něj a v okolí přejezdu je slyšet vždy. */
export function earshot(ear, train) {
  const close = smooth(150, 80, Math.hypot(train.x - ear.x, train.z - ear.z));
  const crossing = smooth(190, 120, Math.hypot(STATION.x - ear.x, CROSSING.z - ear.z));
  const near = Math.max(close, crossing);
  return near >= 1 ? 1 : clamp(Math.max(near, sight(ear, train)));
}
