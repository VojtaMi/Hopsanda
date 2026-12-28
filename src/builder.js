import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/** Skládá tvary s barvami vrcholů do jedné geometrie (= jedno vykreslení). */
export class Builder {
  constructor() { this.parts = []; this.base = new THREE.Matrix4(); }
  at(x, y, z, rot = 0) { this.base.makeRotationY(rot).setPosition(x, y, z); return this; }
  add(geo, color, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
    const g = geo.index ? geo.toNonIndexed() : geo.clone();
    for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k);
    g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz)).setPosition(x, y, z).premultiply(this.base));
    const c = new THREE.Color(color), n = g.attributes.position.count, a = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) c.toArray(a, i * 3);
    g.setAttribute('color', new THREE.BufferAttribute(a, 3));
    g.userData.at = [this.base.elements[12], this.base.elements[14]];
    this.parts.push(g);
    return this;
  }
  box(w, h, d, color, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) { return this.add(new THREE.BoxGeometry(w, h, d), color, x, y, z, rx, ry, rz); }
  geometry() { return mergeGeometries(this.parts); }
  /** Totéž rozdělené podle místa na dílce, ať se mimo záběr a mimo stín nic nekreslí. */
  tiles(mat, size = 120) {
    const cells = new Map(), group = new THREE.Group();
    for (const g of this.parts) {
      const key = g.userData.at.map((v) => Math.floor(v / size)).join();
      if (!cells.has(key)) cells.set(key, []);
      cells.get(key).push(g);
    }
    for (const parts of cells.values()) {
      const m = new THREE.Mesh(mergeGeometries(parts), mat);
      m.castShadow = m.receiveShadow = true;
      group.add(m);
    }
    return group;
  }
  mesh(mat) { const m = new THREE.Mesh(this.geometry(), mat); m.castShadow = m.receiveShadow = true; return m; }
}
