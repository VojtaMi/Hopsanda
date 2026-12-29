// Odstup kamery od postavy: zdi čeká předem, přibližuje se plynule a couvá až po chvilce volna.
import { Vector3 } from 'three';
import { clearance } from './solids.js';
import { smooth } from './utils.js';

const FEELERS = [[0.2, 0.75], [0.42, 0.45]]; // odklon do stran (rad) a jak moc se na něj dá
const AHEAD = 1, HOLD = 0.45;
const side = new Vector3(), tip = new Vector3();

/** Kriticky tlumená pružina: rozjede se i dobrzdí měkce, cíl nepřejede. */
export function spring(s, goal, time, dt) {
  const w = 2 / time, x = w * dt, e = 1 / (1 + x + 0.48 * x * x + 0.235 * x * x * x), d = s.v - goal, k = (s.vel + w * d) * dt;
  s.vel = (s.vel - w * k) * e;
  return s.v = goal + (d + k) * e;
}

export class Boom {
  constructor() { this.arm = { v: 4.35, vel: 0 }; this.side = { v: 0, vel: 0 }; this.hold = 0; }

  /** Posun přes rameno. U zdi se zmenšuje dřív, než by se jí dotkl. */
  shoulder(head, dx, dz, size, dt) {
    const l = size + 0.6;
    side.set(head.x + dx * l, head.y, head.z + dz * l);
    const gap = l * clearance(head, side);
    spring(this.side, size * smooth(0, l, gap), 0.22, dt);
    if (this.side.v > gap) { this.side.v = gap; this.side.vel = 0; }
    return this.side.v;
  }

  /** Vzdálenost kamery od bodu look na cestě k want. */
  reach(look, want, dt) {
    const full = look.distanceTo(want), l = full + AHEAD;
    const ray = (a) => {
      const dx = (want.x - look.x) * l / full, dz = (want.z - look.z) * l / full, c = Math.cos(a), s = Math.sin(a);
      tip.set(look.x + dx * c - dz * s, look.y + (want.y - look.y) * l / full, look.z + dx * s + dz * c);
      return l * clearance(look, tip);
    };
    const straight = ray(0), free = Math.min(full, straight);
    let goal = Math.min(full, straight >= l ? full : straight - 0.25 * smooth(0.4, 1.5, straight));
    for (const [a, w] of FEELERS) for (const s of [-a, a]) goal = Math.min(goal, full - (full - Math.min(full, ray(s))) * w);
    const arm = this.arm;
    if (goal < arm.v - 0.05) this.hold = HOLD; else this.hold = Math.max(0, this.hold - dt);
    // Za zdí se spěchá, předem stačí pomalu; ven až po chvilce klidu.
    if (goal < arm.v) spring(arm, goal, free < arm.v ? 0.16 : 0.4, dt);
    else spring(arm, this.hold ? arm.v : goal, this.hold ? 0.2 : 0.9, dt);
    return arm.v = Math.min(arm.v, full);
  }
}
