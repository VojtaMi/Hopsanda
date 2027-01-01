// Zjednodušení hotových tvarů pro telefon: body v jedné buňce splynou a co se tím zploští, zmizí.
import * as THREE from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';

/** Kopie geometrie bez podrobností menších než cell. Normály a barvy zůstávají, hrany proto drží. */
export function simplify(geometry, cell) {
  const src = geometry.index ? geometry.toNonIndexed() : geometry, p = src.attributes.position, reps = new Map(), seen = new Set(), keep = [], rep = new Uint32Array(p.count);
  for (let i = 0; i < p.count; i++) {
    const key = `${Math.round(p.getX(i) / cell)},${Math.round(p.getY(i) / cell)},${Math.round(p.getZ(i) / cell)}`;
    if (!reps.has(key)) reps.set(key, i);
    rep[i] = reps.get(key);
  }
  for (let i = 0; i < p.count; i += 3) {
    const t = [rep[i], rep[i + 1], rep[i + 2]];
    if (t[0] === t[1] || t[1] === t[2] || t[0] === t[2]) continue;
    const first = t.indexOf(Math.min(...t)), key = `${t[first]},${t[(first + 1) % 3]},${t[(first + 2) % 3]}`;
    if (seen.has(key)) continue;
    seen.add(key); keep.push(i, i + 1, i + 2);
  }
  const out = new THREE.BufferGeometry();
  for (const [name, attr] of Object.entries(src.attributes)) {
    const n = attr.itemSize, array = new Float32Array(keep.length * n);
    keep.forEach((i, k) => { const from = name === 'position' ? rep[i] : i; for (let c = 0; c < n; c++) array[k * n + c] = attr.array[from * n + c]; });
    out.setAttribute(name, new THREE.BufferAttribute(array, n));
  }
  return mergeVertices(out);
}

const triangles = (g) => (g.index ? g.index.count : g.attributes.position.count) / 3;

/**
 * Velkým pevným stavbám přidá lehký tvar do dálky. Vrací funkci, která je podle kamery vymění.
 * Sítě jen pro stín (colorWrite: false) v dálce zmizí, stíny tam nedosáhnou.
 */
export function distantTwins(scene, { cell = 0.5, swap = 160, min = 2000 } = {}) {
  const pairs = [];
  scene.updateMatrixWorld(true);
  scene.traverse((m) => {
    if (!m.isMesh || m.isInstancedMesh || !m.visible || Object.hasOwn(m.material, 'onBeforeCompile') || triangles(m.geometry) < min) return;
    if (Object.keys(m.geometry.attributes).some((k) => !['position', 'normal', 'color'].includes(k)) || m.matrixWorld.determinant() !== 1) return;
    pairs.push(m);
  });
  const twins = pairs.map((near) => {
    const box = new THREE.Box3().setFromObject(near);
    if (!near.material.colorWrite) return { near, far: null, box };
    const far = new THREE.Mesh(simplify(near.geometry, cell), near.material);
    far.receiveShadow = near.receiveShadow; far.renderOrder = near.renderOrder; far.visible = false;
    far.applyMatrix4(near.matrixWorld);
    scene.add(far);
    return { near, far, box };
  });
  return ({ position }) => {
    for (const { near, far, box } of twins) {
      const away = box.distanceToPoint(position) > swap;
      near.visible = !away;
      if (far) far.visible = away;
    }
  };
}

/** Zjednoduší tvary postavy na místě. skip = díly, které si vrcholy mění za běhu. */
export function lighten(root, cell, skip = () => false) {
  root.traverse((m) => { if (m.isMesh && !skip(m) && triangles(m.geometry) > 150) m.geometry = simplify(m.geometry, cell); });
}
