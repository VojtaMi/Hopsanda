// Automatická kvalita: nejdřív ubírá rozlišení, a když ani to nestačí, přejde do úsporného režimu.
export const MIN_SCALE = 0.6, SAVER_SCALE = 0.65, MIN_SAVER = 0.5;
const SMOOTH = 1 / 42, PLAYABLE = 1 / 28, SETTLE = 0.7, PATIENCE = 1.5, CALM = 15;

export class Quality {
  constructor() { this.pace = 1 / 60; this.reset(); }
  /** Nové počítání. Vyhlazená délka snímku (pace) zůstává. */
  reset() { this.slow = this.fast = this.bad = 0; }

  /**
   * Co má hra udělat po snímku dlouhém dt: 'lower', 'raise', 'grass', 'saver', nebo null.
   * manual = režim si hráč zvolil sám, hra ho pak nepřepíná.
   */
  next(dt, { scale, max, saver, manual, grass }) {
    const limit = saver ? PLAYABLE : SMOOTH;
    this.pace += (dt - this.pace) * (1 - Math.exp(-dt / SETTLE)); // snímky kolísají, jednotlivé nerozhodují
    if (this.pace > limit) { this.slow += dt; this.fast = 0; } else { this.fast += dt; this.slow = Math.max(0, this.slow - dt * 2); }
    this.bad = this.pace > PLAYABLE ? this.bad + dt : Math.max(0, this.bad - dt * 2);
    let act = null;
    if (this.slow > PATIENCE && scale > (saver ? MIN_SAVER : MIN_SCALE)) act = 'lower';
    else if (!saver && !manual && this.bad > PATIENCE && scale <= MIN_SCALE) act = 'saver';
    else if (!saver && this.slow > PATIENCE && grass) act = 'grass';
    else if (this.fast > CALM && scale < max) act = 'raise';
    if (act) this.reset();
    return act;
  }
}
