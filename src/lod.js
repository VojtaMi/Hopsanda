// Pevně rozmístěné modely: zblízka plný tvar, dál zjednodušený. Celek se ořezává naráz.
import * as THREE from 'three';

/** detail, distant: geometrie, matrices: místa, swap: vzdálenost výměny. */
export function createLod(scene, detail, distant, mat, matrices, swap) {
  const [near, far] = [detail, distant].map((geo) => {
    const mesh = new THREE.InstancedMesh(geo, mat, matrices.length);
    matrices.forEach((m, i) => mesh.setMatrixAt(i, m));
    mesh.computeBoundingSphere();
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.receiveShadow = true;
    scene.add(mesh);
    return mesh;
  });
  near.castShadow = true;
  const close = new Array(matrices.length).fill(null);
  return {
    near, far,
    update({ position: p }) {
      let changed = false;
      matrices.forEach(({ elements: e }, i) => {
        const is = Math.hypot(e[12] - p.x, e[14] - p.z) < swap;
        if (is !== close[i]) { close[i] = is; changed = true; }
      });
      if (!changed) return;
      near.count = far.count = 0;
      matrices.forEach((m, i) => { const mesh = close[i] ? near : far; mesh.setMatrixAt(mesh.count++, m); });
      for (const mesh of [near, far]) { mesh.visible = mesh.count > 0; mesh.instanceMatrix.needsUpdate = true; }
    },
  };
}
