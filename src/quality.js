// Automatická kvalita: nejdřív ubírá rozlišení, a když ani to nestačí, přejde do úsporného režimu.
export const MIN_SCALE = 0.6, SAVER_SCALE = 0.65, TOUCH_SCALE = 1.2;
const SMOOTH = 1 / 42, PLAYABLE = 1 / 28, SETTLE = 0.7, PATIENCE = 1.5, CALM = 15;

export class Quality {
  constructor() { this.pace = 1 / 60; this.reset(); }
  /** Nové počítání. Vyhlazená délka snímku (pace) zůstává. */
  reset() { this.slow = this.fast = this.bad = 0; }

  /**
   * Co má hra udělat po snímku dlouhém dt: 'lower', 'raise', 'grass', 'saver', nebo null.
   * manual = režim si hráč zvolil sám, hra ho pak nepřepíná.
   * floor = nejnižší rozlišení.
   */
  next(dt, { scale, max, saver, manual, grass, floor = MIN_SCALE }) {
    if (saver) return null; // nižší rozlišení už skoro nepomáhá, jen by obraz zrnil
    this.pace += (dt - this.pace) * (1 - Math.exp(-dt / SETTLE)); // snímky kolísají, jednotlivé nerozhodují
    if (this.pace > SMOOTH) { this.slow += dt; this.fast = 0; } else { this.fast += dt; this.slow = Math.max(0, this.slow - dt * 2); }
    this.bad = this.pace > PLAYABLE ? this.bad + dt : Math.max(0, this.bad - dt * 2);
    let act = null;
    if (this.slow > PATIENCE && scale > floor) act = 'lower';
    else if (!manual && this.bad > PATIENCE && scale <= floor) act = 'saver';
    else if (this.slow > PATIENCE && grass) act = 'grass';
    else if (this.fast > CALM && scale < max) act = 'raise';
    if (act) this.reset();
    return act;
  }
}
