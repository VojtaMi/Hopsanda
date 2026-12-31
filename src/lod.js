// Pevně rozmístěné modely: zblízka plný tvar, dál zjednodušený. Celek se ořezává naráz.
import * as THREE from 'three';

/** Kolik metrů zabere jeden pixel na metr vzdálenosti. Nastavuje se každý snímek. */
export const uPixel = { value: 0.002 };
/**
 * Pro shadery rostlin. thicken: o kolik rozšířit stéblo s poloměrem r, aby mělo v dálce d aspoň pixel a nezrnilo.
 * calm: kývání se do dálky uklidní, pohyb menší než pixel by jen blikal.
 */
export const THIN = `uniform float uPixel;
float thicken(float d, float r) { return clamp(0.5*uPixel*d - r, 0.0, 0.1); }
float calm(float d) { return 1.0 - smoothstep(40.0, 80.0, d); }
`;

/** Drobnosti, které stačí kreslit zblízka: malé dílce, dál než reach metrů zmizí. Stín nevrhají. */
export function createNearby(scene, builder, mat, reach, size = 45) {
  const group = builder.tiles(mat, size);
  for (const m of group.children) { m.castShadow = false; m.geometry.computeBoundingSphere(); }
  scene.add(group);
  return { group, update({ position: p }) { for (const m of group.children) { const { center: c, radius } = m.geometry.boundingSphere; m.visible = Math.hypot(c.x - p.x, c.y - p.y, c.z - p.z) - radius < reach; } } };
}

/** detail, distant: geometrie, matrices: místa, swap: vzdálenost výměny. */
export function createLod(scene, detail, distant, mat, matrices, swap, shadow = true) {
  const [near, far] = [detail, distant].map((geo) => {
    const mesh = new THREE.InstancedMesh(geo, mat, matrices.length);
    matrices.forEach((m, i) => mesh.setMatrixAt(i, m));
    mesh.computeBoundingSphere();
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.receiveShadow = true;
    scene.add(mesh);
    return mesh;
  });
  near.castShadow = shadow;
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
