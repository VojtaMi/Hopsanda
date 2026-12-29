// Pohled z očí: výška i houpání vychází ze skutečné hlavy modelu, jen tlumeně, aby se nemotala hlava.
import { Vector3 } from 'three';
import { damp } from './utils.js';

const EYE = { kobylka: 0.145, vcela: 0.09 }; // oči nad kloubem hlavy
const BOB = 0.45, SWAY = 0.6, TILT = 0.16;
const p = new Vector3();

export class Eyes {
  constructor() { this.id = null; this.base = this.height = this.side = this.roll = 0; }

  /** Spočítá výšku očí nad nohama, vychýlení do strany a náklon v zatáčce. Volá se po animaci postavy. */
  update({ id, head, hips, lean, root }, dt) {
    root.worldToLocal(head.getWorldPosition(p));
    const h = p.y + EYE[id];
    if (id !== this.id) { this.id = id; this.base = h; }
    this.base = damp(this.base, h, 4, dt);
    this.height = this.base + (h - this.base) * BOB;
    this.side = hips.position.x * SWAY;
    this.roll = -lean.rotation.z * TILT;
    return this;
  }
}
