// Volná kamera: letí ve směru pohledu, prochází zdmi a postava zatím stojí na místě.
import { clamp, damp } from './utils.js';
import { HALF, heightAt } from './terrain.js';

const DEG = 180 / Math.PI;
/** Nejvýš nad zemí. Z větší výšky je vidět moc krajiny naráz a slabá grafika to nestíhá. */
export const CEILING = 60;
const CLEAR = 0.15, DEEP = 30, SLOW = 0.5, FAST = 80, SPRINT = 4, STEEP = 1.55;

export class FreeCam {
  constructor() { this.on = false; this.under = false; this.pace = 12; this.pos = { x: 0, y: 0, z: 0 }; this.vel = { x: 0, y: 0, z: 0 }; this.yaw = this.pitch = 0; }
  /** Vyrazí z místa a směru view, viz viewOf. */
  start({ x, y, z, yaw, pitch }) {
    this.on = true;
    Object.assign(this.pos, { x, y, z }); Object.assign(this.vel, { x: 0, y: 0, z: 0 });
    this.yaw = yaw; this.pitch = clamp(pitch, -STEEP, STEEP);
    this.under = y < heightAt(x, z);
    this.bound();
  }
  turn(yaw, pitch) { this.yaw -= yaw; this.pitch = clamp(this.pitch + pitch, -STEEP, STEEP); }
  /** Kolečko myši: každý krok zrychlí nebo zpomalí o čtvrtinu. */
  wheel(delta) { this.pace = clamp(this.pace * (delta < 0 ? 1.25 : 0.8), SLOW, FAST); }
  /** Povolí nebo zakáže let pod terénem. */
  dive() { this.under = !this.under; this.bound(); return this.under; }
  bound() {
    const { pos: p } = this;
    p.x = clamp(p.x, -HALF, HALF); p.z = clamp(p.z, -HALF, HALF);
    const g = heightAt(p.x, p.z);
    p.y = clamp(p.y, g + (this.under ? -DEEP : CLEAR), g + CEILING);
  }
  /** forward, right, up: -1 až 1, sprint: zrychlení. */
  update(dt, { forward = 0, right = 0, up = 0, sprint = false } = {}) {
    const s = Math.sin(this.yaw), c = Math.cos(this.yaw), cp = Math.cos(this.pitch);
    const x = s * cp * forward - c * right, y = up - Math.sin(this.pitch) * forward, z = c * cp * forward + s * right;
    const v = this.pace * (sprint ? SPRINT : 1) / Math.max(1, Math.hypot(x, y, z));
    for (const [axis, want] of [['x', x], ['y', y], ['z', z]]) {
      this.vel[axis] = damp(this.vel[axis], want * v, 10, dt);
      this.pos[axis] += this.vel[axis] * dt;
    }
    this.bound();
  }
  /** Místo na zemi, kolem kterého roste tráva a padají stíny: nejvýš ahead metrů před kamerou, při pohledu dolů blíž. */
  focus(ahead) {
    const { x, y, z } = this.pos, down = Math.tan(this.pitch), d = down > 0 ? Math.min(ahead, Math.max(0, y - heightAt(x, z)) / down) : ahead;
    return { x: x + Math.sin(this.yaw) * d, z: z + Math.cos(this.yaw) * d };
  }
}

/** Azimut ve stupních, 0 je sever. */
export const heading = (yaw) => (Math.atan2(Math.sin(yaw), -Math.cos(yaw)) * DEG + 360) % 360;
/** Odkud a kam se kouká kamera Three.js. */
export function viewOf(camera) {
  const e = camera.matrixWorld.elements, { x, y, z } = camera.position;
  return { x, y, z, yaw: Math.atan2(-e[8], -e[10]), pitch: Math.asin(clamp(e[9], -1, 1)) };
}
/** Pohled do adresy: x,y,z,směr,sklon. Směr je azimut, sklon ve stupních je dolů záporný. */
export function formatView({ x, y, z, yaw, pitch }) {
  return [x.toFixed(2), y.toFixed(2), z.toFixed(2), heading(yaw).toFixed(1), (-pitch * DEG).toFixed(1)].map(Number).join(',');
}
export function parseView(text) {
  const n = (text ?? '').split(',').map((s) => s.trim() ? Number(s) : NaN);
  if (n.length !== 5 || !n.every(Number.isFinite)) return null;
  return { x: n[0], y: n[1], z: n[2], yaw: Math.PI - n[3] / DEG, pitch: -n[4] / DEG };
}
