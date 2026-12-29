// Odstup kamery od postavy: zdi čeká předem, přibližuje se plynule a couvá až po chvilce volna.
import { Vector3 } from 'three';
import { clearance } from './solids.js';
import { angleDiff, clamp, damp, smooth } from './utils.js';

const FEELERS = [[0.2, 0.75], [0.42, 0.45]]; // odklon do stran (rad) a jak moc se na něj dá
const AHEAD = 1, HOLD = 0.3, LONE = 0.3;
const FAN = 0.15, SPREAD = 4; // vějíř zkoušených úhlů (rad): krok a počet na každou stranu
/** Dotáčení za záda: běžná rychlost, přídavek v těsnu, strop (rad/s). */
const TURN = { calm: 1.5, tight: 5, max: 3.2, soft: 12 };
const side = new Vector3(), tip = new Vector3();

/** Kriticky tlumená pružina: rozjede se i dobrzdí měkce, cíl nepřejede. */
export function spring(s, goal, time, dt) {
  const w = 2 / time, x = w * dt, e = 1 / (1 + x + 0.48 * x * x + 0.235 * x * x * x), d = s.v - goal, k = (s.vel + w * d) * dt;
  s.vel = (s.vel - w * k) * e;
  return s.v = goal + (d + k) * e;
}

export class Boom {
  constructor() {
    this.arm = { v: 4.35, vel: 0 }; this.side = { v: 0, vel: 0 }; this.hold = 0;
    this.tight = 0; this.spin = 0;
    this.sway = { v: 0, vel: 0 }; this.fan = new Float32Array(2 * SPREAD + 3);
  }

  /**
   * O kolik se má kamera za tento krok sama otočit: srovná se za postavu, v těsnu svižněji.
   * Dokud hráč hýbe myší (idle), nedělá nic.
   */
  follow({ head, yaw, heading, pitch, dist, speed, idle }, dt) {
    const lag = angleDiff(yaw, heading), open = (a) => this.open(head, yaw + a, pitch, dist + 0.4);
    let want = 0;
    if (idle > 0.6 && speed > 1.5 && Math.abs(lag) < 2.4) {
      const here = open(0), near = Math.min(here, open(-0.2), open(0.2));
      this.tight = damp(this.tight, smooth(1, 0.6, near), here < 1 ? 8 : 2, dt);
      const calm = smooth(0.6, 1.1, idle);
      want = lag * ((idle > 1.4 && speed > 3 ? TURN.calm : 0) + TURN.tight * this.tight) * calm;
    } else { this.tight = damp(this.tight, 0, 3, dt); }
    // Rozjezd i dojezd otáčení jsou plynulé, myš ho zastaví hned.
    this.spin = idle < 0.1 ? 0 : damp(this.spin, clamp(want, -TURN.max, TURN.max), TURN.soft, dt);
    return this.spin * dt;
  }

  /** Jaká část místa za postavou je v daném směru volná (0–1). */
  open(head, yaw, pitch, l) {
    const c = Math.cos(pitch) * l;
    tip.set(head.x - Math.sin(yaw) * c, head.y + Math.sin(pitch) * l, head.z - Math.cos(yaw) * c);
    return clearance(head, tip, 0.22, 0.32); // na hledání směru stačí hrubší krok
  }

  /**
   * Úhyb před zdí: o jaký úhel má kamera stát vedle místa přímo za zády. Směr jízdy ani ovládání myší
   * se tím nemění, takže funguje i při rozhlížení. Zkouší to i z místa soon, kde postava za chvilku bude. Hledá nejmenší úhel, kde je volno i s rezervou po stranách.
   */
  swing({ head, soon, yaw, pitch, dist }, dt) {
    const n = SPREAD + 1, fan = this.fan;
    for (let i = -n; i <= n; i++) fan[i + n] = (this.open(head, yaw + i * FAN, pitch, dist + 0.3) + this.open(soon, yaw + i * FAN, pitch, dist + 0.3)) / 2;
    let best = -9, goal = 0;
    for (let i = -SPREAD; i <= SPREAD; i++) {
      const a = i * FAN, o = 0.6 * fan[i + n] + 0.2 * (fan[i + n - 1] + fan[i + n + 1]);
      const score = o - Math.abs(a) * 0.3 - Math.abs(a - this.sway.v) * 0.12;
      if (score > best + 1e-4) { best = score; goal = a; }
    }
    return spring(this.sway, goal, goal * goal > this.sway.v ** 2 ? 0.28 : 0.6, dt);
  }

  /** Posun přes rameno. U zdi se zmenšuje dřív, než by se jí dotkl, a taky když by za ramenem nebylo pro kameru místo. */
  shoulder(head, dx, dz, size, dt, pitch = 0, dist = 0) {
    const l = size + 0.6;
    side.set(head.x + dx * l, head.y, head.z + dz * l);
    const gap = l * clearance(head, side);
    let room = 1;
    if (dist) {
      // směr dozadu je kolmý na rameno
      const c = Math.cos(pitch) * dist, w = Math.min(size, gap * 0.8);
      side.set(head.x + dx * w, head.y, head.z + dz * w);
      tip.set(side.x - dz * c, side.y + Math.sin(pitch) * dist, side.z + dx * c);
      room = smooth(0.3, 1, clearance(side, tip, 0.4));
    }
    spring(this.side, size * smooth(0, l, gap) * room, 0.22, dt);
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
    for (const [a, w] of FEELERS) {
      // Zeď po obou stranách kameru přitáhne, zeď jen na jedné sotva, tam se dá uhnout.
      const l = full - Math.min(full, ray(-a)), r = full - Math.min(full, ray(a));
      goal = Math.min(goal, full - Math.max(Math.min(l, r), Math.max(l, r) * LONE) * w);
    }
    const arm = this.arm;
    if (goal < arm.v - 0.05) this.hold = HOLD; else this.hold = Math.max(0, this.hold - dt);
    // Za zdí se spěchá, předem stačí pomalu; ven až po chvilce klidu.
    if (goal < arm.v) spring(arm, goal, free < arm.v ? 0.16 : 0.4, dt);
    else spring(arm, this.hold ? arm.v : goal, this.hold ? 0.2 : 0.65, dt);
    return arm.v = Math.min(arm.v, full);
  }
}
