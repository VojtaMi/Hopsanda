// Dotykové ovládání: levý palec řídí, pravý rozhlíží a skáče.
export const TOUCH = !!globalThis.matchMedia?.('(pointer: coarse)').matches;

const RADIUS = 58, DEAD = 0.14, FULL = 0.72, KEEP_SPRINT = 0.85, DRAG = 1.45;

/** Vychýlení joysticku: směr a síla 0–1. Za okrajem kruhu se sprintuje. */
export function stick(dx, dy, sprinting = false) {
  const l = Math.hypot(dx, dy), d = l / RADIUS;
  if (d < DEAD) return { x: 0, y: 0, sprint: false };
  const force = Math.min(1, (d - DEAD) / (FULL - DEAD));
  return { x: (dx / l) * force, y: (dy / l) * force, sprint: d > (sprinting ? KEEP_SPRINT : 1) };
}

export class Touch {
  /** on: { look(dx, dy), jump(held, time), press(akce) } */
  constructor(layer, on) {
    this.on = on; this.layer = layer; this.fingers = new Map();
    this.base = layer.querySelector('#stick'); this.knob = this.base.querySelector('i');
    this.jumpButton = layer.querySelector('#jump');
    this.reset();
    // Bez toho by po ťuknutí přišel ještě klik, třeba do právě otevřené mapy.
    layer.addEventListener('touchstart', (e) => e.preventDefault(), { passive: false });
    layer.addEventListener('contextmenu', (e) => e.preventDefault());
    layer.addEventListener('pointerdown', (e) => this.down(e));
    layer.addEventListener('pointermove', (e) => this.drag(e));
    for (const type of ['pointerup', 'pointercancel']) layer.addEventListener(type, (e) => this.up(e));
  }
  get active() { return this.move.x !== 0 || this.move.y !== 0; }
  has(role) { return [...this.fingers.values()].some((f) => f.role === role); }
  down(e) {
    e.preventDefault();
    const button = e.target.closest('[data-act]');
    if (button) { this.on.press(button.dataset.act); return; }
    const role = e.target.closest('#jump') ? 'jump' : e.clientX < innerWidth * 0.45 ? 'stick' : 'look';
    if (role !== 'look' && this.has(role)) return;
    this.layer.setPointerCapture(e.pointerId);
    this.fingers.set(e.pointerId, { role, x: e.clientX, y: e.clientY });
    if (role === 'stick') this.showStick(e.clientX, e.clientY, 0, 0);
    if (role === 'jump') { this.jump = true; this.jumpButton.classList.add('on'); this.on.jump(true, e.timeStamp / 1000); }
  }
  drag(e) {
    const f = this.fingers.get(e.pointerId);
    if (!f) return;
    let dx = e.clientX - f.x, dy = e.clientY - f.y;
    if (f.role !== 'stick') { f.x = e.clientX; f.y = e.clientY; this.on.look(dx, dy); return; }
    // Když palec odjede daleko, kruh ho dožene a obrátit směr jde hned.
    const l = Math.hypot(dx, dy), over = l - RADIUS * DRAG;
    if (over > 0) { f.x += (dx / l) * over; f.y += (dy / l) * over; dx = e.clientX - f.x; dy = e.clientY - f.y; }
    this.move = stick(dx, dy, this.move.sprint);
    this.showStick(f.x, f.y, dx, dy);
  }
  up(e) {
    const f = this.fingers.get(e.pointerId);
    if (!f) return;
    this.fingers.delete(e.pointerId);
    if (f.role === 'stick') this.rest();
    if (f.role === 'jump') { this.jump = false; this.jumpButton.classList.remove('on'); this.on.jump(false, e.timeStamp / 1000); }
  }
  showStick(x, y, dx, dy) {
    const k = Math.min(1, RADIUS / (Math.hypot(dx, dy) || 1));
    this.base.classList.add('on'); this.base.classList.toggle('sprint', this.move.sprint);
    Object.assign(this.base.style, { left: `${x - RADIUS}px`, top: `${y - RADIUS}px`, bottom: 'auto' });
    this.knob.style.transform = `translate(${dx * k}px, ${dy * k}px)`;
  }
  rest() { this.move = { x: 0, y: 0, sprint: false }; this.base.className = ''; this.base.removeAttribute('style'); this.knob.removeAttribute('style'); }
  reset() { this.fingers.clear(); this.jump = false; this.jumpButton.classList.remove('on'); this.rest(); }
}
