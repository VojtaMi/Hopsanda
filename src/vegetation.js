import * as THREE from 'three';
import { bunkerDist, cleared } from './bunkerplan.js';
import { cragDist } from './cragplan.js';
import { TOWER_PINES, groveAt, towerDist } from './towerplan.js';
import { rng, noise, lerp, smooth } from './utils.js';
import { railDist } from './railplan.js';
import { HALF, CELL, N, START, heightAt, normalAt, pathDist, plantDist, inTheatre, forestAt, oldForestAt, coniferAt, fieldAt, shore, FARMS, HOMES, CHAPEL, CHURCHYARD, COURT, NOOK, POND, TOWN, CASTLE, RUIN, GLADE, gladeAt, SHELTER, WINDMILL, VIADUCT, waterwayDist, bankTexture, bankTurf, springTrail, screeAt, screePoint } from './terrain.js';
import { bareModels, isBare } from './baretrees.js';
import { needleModels, placeNeedles } from './needles.js';
import { lowerDist } from './bezdez.js';
import { BED, bankDist, bedSize, inBed } from './brookbed.js';
import { addSolid } from './solids.js';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { Builder } from './builder.js';
import { THIN, uPixel } from './lod.js';

const rand = rng(77);

// listí částečně propouští světlo, proti slunci by jinak bylo černé
export const leafMaterial = () => {
  const m = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
  m.userData.fragment = (s) => { s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * vec3(0.42, 0.33, 0.30);'); };
  return m;
};

function jitter(geo, amt, seed) {
  const p = geo.attributes.position, v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const n = noise(v.x * 2.3 + seed + v.y * 1.7, v.z * 2.3 + v.y * 1.1 + seed) - 0.5;
    v.multiplyScalar(1 + n * amt); p.setXYZ(i, v.x, v.y, v.z);
  }
  geo.computeVertexNormals();
  return geo;
}
function shade(geo, y0, y1, dark) {
  const p = geo.attributes.position, c = geo.attributes.color;
  for (let i = 0; i < p.count; i++) {
    const k = lerp(dark, 1.15, Math.min(1, Math.max(0, (p.getY(i) - y0) / (y1 - y0))));
    c.setXYZ(i, c.getX(i) * k, c.getY(i) * k, c.getZ(i) * k);
  }
  return geo;
}
function spruce(cones) {
  const b = new Builder();
  b.add(new THREE.CylinderGeometry(0.1, 0.28, 4, 6), 0x4a3423, 0, 1.6, 0);
  for (let i = 0; i < 6; i++) {
    const t = i / 5, r = lerp(2.5, 0.55, t), h = lerp(2.9, 1.9, t);
    const g = new THREE.ConeGeometry(r, h, 11, 1, true), p = g.attributes.position;
    for (let k = 0; k < p.count; k++) if (p.getY(k) < 0) { const s = k % 2 ? 1.08 : 0.74; p.setX(k, p.getX(k) * s); p.setZ(k, p.getZ(k) * s); p.setY(k, p.getY(k) - (k % 2 ? 0.35 : 0)); }
    g.computeVertexNormals();
    b.add(g, i % 2 ? 0x55793f : 0x4a6d3c, 0, 2.6 + i * 1.35, 0, 0, i * 0.7, 0);
  }
  // šišky visí z okrajů horních pater
  for (let i = 0; cones && i < 9; i++) {
    const tier = 1 + (i % 4), t = tier / 5, a = i * 2.4 + 0.5, d = lerp(2.5, 0.55, t) * 0.84;
    b.add(new THREE.OctahedronGeometry(1, 0).scale(0.085, 0.21, 0.085), i % 2 ? 0x80664a : 0x6c5238, Math.sin(a) * d, 2.6 + tier * 1.35 - lerp(2.9, 1.9, t) / 2 - 0.14, Math.cos(a) * d);
  }
  return shade(b.geometry(), 1, 10, 0.55);
}
/** Listnáč. Hrubší tvar (simple) má stejné chomáče na stejných místech, aby výměna v dálce nezměnila obrys. */
export function leafy(simple = false) {
  const b = new Builder(), grow = simple ? 1.07 : 1; // hranatější chomáč je při stejném poloměru menší
  b.add(new THREE.CylinderGeometry(0.16, 0.36, 4.4, simple ? 4 : 7, 1, simple), 0x54402c, 0, 1.9, 0);
  b.add(new THREE.CylinderGeometry(0.07, 0.15, 2.6, simple ? 3 : 5, 1, simple), 0x54402c, 0.7, 4, 0, 0, 0, -0.7);
  [[0, 6, 0, 2.2], [1.5, 5.1, 0.5, 1.6], [-1.4, 5.2, 0.6, 1.7], [0.2, 5, -1.5, 1.7], [0.3, 7.3, 0.4, 1.5]].forEach(([x, y, z, r], i) =>
    b.add(jitter(new THREE.IcosahedronGeometry(r, simple ? 0 : 1), 0.75, i * 9).scale(grow, grow, grow), [0x66802f, 0x788a34, 0x5d7730][i % 3], x, y, z));
  return shade(b.geometry(), 3, 8.4, 0.5);
}
function bush() {
  const b = new Builder();
  [[0, 0.5, 0, 0.9], [0.7, 0.4, 0.3, 0.65], [-0.6, 0.35, 0.3, 0.7]].forEach(([x, y, z, r], i) =>
    b.add(jitter(new THREE.IcosahedronGeometry(r, 1), 0.8, i * 5 + 2), i ? 0x66803a : 0x577435, x, y, z));
  return shade(b.geometry(), 0, 1.3, 0.5);
}

// Mrtvé dřevo. Kmen leží podél osy z a má délku LOG.
const LOG = 6.4, BARK = 0x5b4632, BARK_DARK = 0x433325, WOOD = 0xb08a58, MOSS = 0x5f7a2c;
function fallenLog() {
  const b = new Builder(), flat = Math.PI / 2;
  b.add(new THREE.CylinderGeometry(0.36, 0.47, LOG, 9, 3, true), BARK, 0, 0, 0, flat);
  b.add(new THREE.CylinderGeometry(0.416, 0.466, LOG * 0.46, 3, 2, true, Math.PI * 2 / 3, Math.PI * 2 / 3), MOSS, 0, 0.02, -0.7, flat);
  for (const [z, r, turn] of [[LOG / 2, 0.36, 0], [-LOG / 2, 0.47, Math.PI]]) {
    b.add(new THREE.CircleGeometry(r, 9), WOOD, 0, 0, z, 0, turn).add(new THREE.CircleGeometry(r * 0.45, 7), 0x7d5a35, 0, 0, z + Math.sign(z) * 0.012, 0, turn);
  }
  b.add(new THREE.CylinderGeometry(0.05, 0.11, 1.1, 5), BARK_DARK, 0.5, 0.42, 0.9, 0.35, 0, -0.95);
  b.add(new THREE.CylinderGeometry(0.03, 0.09, 1.5, 5), BARK_DARK, -0.62, 0.3, 1.9, 0.6, 0, 1.15);
  b.add(new THREE.CylinderGeometry(0.06, 0.1, 0.5, 5), BARK_DARK, 0.42, 0.18, -1.2, 0, 0, -1.2);
  return b.geometry();
}
function stump() {
  const b = new Builder().add(new THREE.CylinderGeometry(0.42, 0.56, 0.9, 9, 1, true), BARK, 0, 0.2, 0);
  b.add(new THREE.CircleGeometry(0.42, 9).rotateX(-Math.PI / 2), WOOD, 0, 0.65, 0).add(new THREE.CircleGeometry(0.2, 7).rotateX(-Math.PI / 2), 0x8c6539, 0.03, 0.662, 0);
  for (let i = 0; i < 5; i++) { const a = i * 1.26 + 0.3; b.add(new THREE.ConeGeometry(0.17, 0.95, 4), i % 2 ? BARK_DARK : BARK, Math.sin(a) * 0.55, 0.08, Math.cos(a) * 0.55, 1.15 * Math.cos(a), 0, -1.15 * Math.sin(a)); }
  b.add(new THREE.CylinderGeometry(0.44, 0.55, 0.5, 6, 1, true, 0.4, 1.9), MOSS, 0, 0.36, 0);
  return b.geometry();
}
/** Souška: ulomený strom bez koruny. */
function snag() {
  const b = new Builder().add(new THREE.CylinderGeometry(0.2, 0.42, 5.4, 8, 2, true), 0x6d5f50, 0, 2.5, 0);
  for (const [x, z, h] of [[0.08, 0, 1], [-0.09, 0.05, 0.6], [0, -0.1, 0.75]]) b.add(new THREE.ConeGeometry(0.11, h, 4), WOOD, x, 5.1 + h / 2, z);
  for (const [y, a, l] of [[2.6, 0.4, 1.3], [3.4, 2.5, 1.7], [4.2, 4.6, 1.2], [4.6, 1.3, 0.8]]) {
    b.add(new THREE.CylinderGeometry(0.02, 0.085, l, 5).translate(0, l / 2, 0).rotateX(1.05).rotateY(a), 0x5a4d40, Math.sin(a) * 0.18, y, Math.cos(a) * 0.18);
  }
  return shade(b.geometry(), 0, 3, 0.6);
}

// V dálce stačí zachovat obrys koruny a odstíny původních modelů.
function distantModels() {
  const trunk = new THREE.CylinderGeometry(0.13, 0.32, 4.5, 4, 1, true);
  const pine = new Builder().add(trunk, 0x4a3423, 0, 1.8, 0);
  for (let i = 0; i < 3; i++) {
    pine.add(new THREE.ConeGeometry(2.55 - i * 0.72, 4.8 - i * 0.55, 6, 1, true),
      i === 1 ? 0x55793f : 0x4a6d3c, 0, 3.2 + 2.45 * i, 0, 0, i, 0);
  }
  const crown = new Builder().add(trunk, 0x54402c, 0, 1.8, 0);
  const cluster = new THREE.IcosahedronGeometry(1, 0);
  crown.add(cluster.clone().scale(3.35, 2.4, 3.1), 0x688032, 0, 5.3, 0);
  crown.add(cluster.clone().scale(2.1, 2.3, 2.1), 0x788a34, 0.18, 6.85, 0);
  return {
    spruce: shade(pine.geometry(), 1, 10, 0.55),
    leafy: shade(crown.geometry(), 3, 8.4, 0.5),
    bush: shade(new Builder().add(cluster.clone().scale(1.45, 0.9, 1.1), 0x66803a, 0, 0.5, 0).geometry(), 0, 1.3, 0.5),
    rock: shade(new Builder().add(cluster, 0x8b8078).geometry(), -0.6, 0.9, 0.6),
    log: new Builder().add(new THREE.CylinderGeometry(0.36, 0.47, LOG, 5), BARK, 0, 0, 0, Math.PI / 2).geometry(),
    stump: new Builder().add(new THREE.CylinderGeometry(0.42, 0.6, 0.9, 5), BARK, 0, 0.2, 0).geometry(),
    snag: new Builder().add(new THREE.CylinderGeometry(0.15, 0.42, 6, 4, 1, true), 0x6d5f50, 0, 2.8, 0).geometry(),
  };
}

/** Tvary pro největší dálku: jen obrys a barva, bez podrobností menších než pár pixelů. */
function remoteModels() {
  const trunk = new THREE.ConeGeometry(0.34, 5, 3, 1, true), pine = new Builder().add(trunk, 0x4a3423, 0, 1.9, 0), lump = new THREE.OctahedronGeometry(1, 0);
  for (let i = 0; i < 3; i++) pine.add(new THREE.ConeGeometry((2.55 - i * 0.72) * 1.1, 4.8 - i * 0.55, 4, 1, true), i === 1 ? 0x55793f : 0x4a6d3c, 0, 3.2 + 2.45 * i, 0, 0, i, 0);
  // koruna z jednoho kusu: pětiboký soudek s vrškem a spodkem
  const crown = new Builder().add(trunk, 0x54402c, 0, 1.9, 0), low = 3, high = 2.35;
  for (const [top, bottom, y0, y1] of [[low, 0, 3, 4.6], [high, low, 4.6, 7.3], [0, high, 7.3, 9]]) {
    const part = new THREE.CylinderGeometry(top, bottom, y1 - y0, 5, 1, true).toNonIndexed(); part.computeVertexNormals();
    crown.add(part, 0x6f8434, 0, (y0 + y1) / 2, 0);
  }
  return {
    spruce: shade(pine.geometry(), 1, 10, 0.55),
    leafy: shade(crown.geometry(), 3, 8.4, 0.5),
    bush: shade(new Builder().add(lump.clone().scale(1.6, 1, 1.25), 0x66803a, 0, 0.5, 0).geometry(), 0, 1.3, 0.5),
    rock: shade(new Builder().add(lump.clone().scale(1.12, 1.12, 1.12), 0x8b8078).geometry(), -0.6, 0.9, 0.6),
  };
}

// Od jaké vzdálenosti stačí listnáčům dálkový tvar. Mezi ním a podrobným mají střední.
const MIDDLE = 160;
// Smrky jsou levné i podrobné, proto se mění vždy až tady.
const SPRUCE_NEAR = 110;
// Holé smrky mají dál jen koruny a kmeny bez pahýlů, tenké větvičky by zrnily. Blíž to nejde, jinak by zmizely stíny.
const BARE_NEAR = 65;
// Dál mají stromy, keře a kameny jen obrys. Blíž by na lese pod hradem byla výměna vidět.
const REMOTE = 450;

// Dvě až čtyři dávky na druh podle vzdálenosti, blízká se kreslí odpředu dozadu, aby se zakryté pixely nepočítaly. Blízké objekty mimo obraz mohou stále vrhat stín.
function vegetationBatches(scene, groups, detail, middle, distant, remote, stone, foliage) {
  const batches = Object.entries(groups).map(([type, list]) => {
    const make = (geometry, near) => {
      const mesh = new THREE.InstancedMesh(geometry, ['spruce', 'coned', 'bare', 'leafy', 'bush'].includes(type) ? foliage : stone, list.length);
      mesh.castShadow = near;
      mesh.receiveShadow = near;
      mesh.frustumCulled = false;
      mesh.renderOrder = near ? -2 : -1;
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      scene.add(mesh);
      return mesh;
    };
    return { type, list, near: make(detail[type], true), mid: middle[type] && make(middle[type], false), far: make(distant[type], false), last: remote[type] && make(remote[type], false) };
  });
  const rings = Array.from({ length: 28 }, () => []);
  const frustum = new THREE.Frustum(), vp = new THREE.Matrix4(), bounds = new THREE.Sphere();
  return (camera, range) => {
    camera.updateMatrixWorld();
    frustum.setFromProjectionMatrix(vp.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    for (const { type, list, near, mid, far, last } of batches) {
      const NEAR = type === 'bare' ? BARE_NEAR : type === 'spruce' || type === 'coned' ? SPRUCE_NEAR : range, meshes = [near, mid, far, last].filter(Boolean);
      for (const mesh of meshes) mesh.count = 0;
      for (const matrix of list) {
        const e = matrix.elements;
        const dx = e[12] - camera.position.x, dz = e[14] - camera.position.z;
        const d = dx * dx + dz * dz;
        if (d < NEAR * NEAR) {
          rings[Math.floor(Math.sqrt(d) / NEAR * rings.length)].push(matrix);
        } else {
          bounds.center.set(e[12], e[13] + 4 * e[5], e[14]);
          bounds.radius = (type === 'bare' ? 9 : 8) * Math.max(1, e[5]);
          const mesh = mid && d < MIDDLE * MIDDLE ? mid : last && d > REMOTE * REMOTE ? last : far;
          if (frustum.intersectsSphere(bounds)) mesh.setMatrixAt(mesh.count++, matrix);
        }
      }
      for (const ring of rings) {
        for (const matrix of ring) near.setMatrixAt(near.count++, matrix);
        ring.length = 0;
      }
      for (const mesh of meshes) {
        mesh.visible = mesh.count > 0;
        if (!mesh.visible) continue;
        mesh.instanceMatrix.clearUpdateRanges();
        mesh.instanceMatrix.addUpdateRange(0, mesh.count * 16);
        mesh.instanceMatrix.needsUpdate = true;
      }
    }
    return frustum;
  };
}

// Drobnosti na pevných místech, rozdělené do dílců kvůli ořezu. Do vzdálenosti swap mají plný tvar, dál zjednodušený, který se v rozmezí fade ztratí.
const PATCH = 50;
/** items: [druh, matice]. Květiny (sway) se vlní ve větru a svítí shora, houby mají vlastní stínování. */
export function scatter(scene, models, items, uTime, { swap, fade, sway, patch = PATCH, side = THREE.DoubleSide }) {
  const material = (from, to0, to1) => {
    const mat = new THREE.MeshLambertMaterial({ vertexColors: true, side });
    mat.customProgramCacheKey = () => `drobnosti-${sway}`;
    mat.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, { uTime, uPixel, uRange: { value: new THREE.Vector3(from, to0, to1) } });
      s.vertexShader = 'uniform float uTime; uniform vec3 uRange;\n' + THIN + s.vertexShader
        .replace('#include <begin_vertex>', `
          vec3 fp = instanceMatrix[3].xyz; float fd = distance(fp, cameraPosition);
          float fs = step(uRange.x, fd) * (1.0 - smoothstep(uRange.y, uRange.z, fd)) * smoothstep(0.7, 2.2, fd);
          vec3 transformed = position*fs;
          ${sway ? `float fw = sin(uTime*1.7 + fp.x*0.22 + fp.z*0.17) + 0.5*sin(uTime*3.9 + fp.x*0.9);
          transformed.xz += normal.xz*thicken(fd, 0.012)*fs + vec2(0.13,0.05)*fw*position.y*position.y*fs*calm(fd);
          vColor.rgb *= mix(vec3(0.75,0.85,0.7), vec3(1.35,1.15,0.8), fract(fp.x*7.3));` : 'vColor.rgb *= 0.8 + 0.35*fract(fp.x*7.3);'}`);
      if (!sway) return;
      s.vertexShader = s.vertexShader.replace('#include <beginnormal_vertex>', 'vec3 objectNormal = vec3(0.0,1.0,0.0);');
      s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', THREE.ShaderChunk.normal_fragment_begin.replaceAll('gl_FrontFacing', 'true'));
    };
    return mat;
  };
  const mats = [material(0, swap - 0.01, swap), material(swap, ...fade)], group = new THREE.Group(), cells = new Map();
  for (const [kind, matrix] of items) {
    const key = `${kind}|${Math.floor(matrix.elements[12] / patch)}|${Math.floor(matrix.elements[14] / patch)}`;
    if (!cells.has(key)) cells.set(key, []);
    cells.get(key).push(matrix);
  }
  const patches = [...cells].map(([key, list]) => {
    const [near, far] = mats.map((mat, level) => {
      const mesh = new THREE.InstancedMesh(models[key.split('|')[0]][level], mat, list.length);
      list.forEach((matrix, i) => mesh.setMatrixAt(i, matrix));
      mesh.receiveShadow = true; mesh.computeBoundingSphere();
      group.add(mesh);
      return mesh;
    });
    return { near, far };
  });
  scene.add(group);
  return {
    group,
    update(camera) {
      for (const { near, far } of patches) {
        const d = camera.position.distanceTo(near.boundingSphere.center), r = near.boundingSphere.radius;
        near.visible = d - r < swap; far.visible = d + r > swap && d - r < fade[1];
      }
    },
  };
}

const STEM = 0x4d6b2c;
/** Druhy květin: [plný tvar, zjednodušený tvar do dálky]. */
function flowerModels() {
  const stem = (b, h, x = 0, z = 0) => b.add(new THREE.CylinderGeometry(0.01, 0.014, h, 4, 1, true), STEM, x, h / 2, z);
  const far = (color, y, w, h) => new Builder()
    .add(new THREE.ConeGeometry(0.02, y, 3, 1, true), STEM, 0, y / 2, 0)
    .add(new THREE.OctahedronGeometry(1, 0).scale(w, h, w), color, 0, y, 0).geometry();
  const lupine = stem(new Builder(), 0.7);
  for (let i = 0; i < 6; i++) lupine.add(new THREE.OctahedronGeometry(0.075 - i * 0.009, 0), i % 2 ? 0xb061c4 : 0x8d49b5, (i % 2 - 0.5) * 0.04, 0.5 + i * 0.085, ((i % 3) - 1) * 0.03);
  const poppy = new Builder(), daisy = new Builder(), buttercup = new Builder();
  for (const [x, z, h, tilt] of [[0, 0, 0.8, 0.25], [0.16, 0.1, 0.64, -0.3]]) {
    stem(poppy, h, x, z);
    poppy.add(new THREE.ConeGeometry(0.115, 0.1, 6, 1, true), 0xd8321f, x, h + 0.03, z, Math.PI + tilt)
      .add(new THREE.ConeGeometry(0.085, 0.07, 5, 1, true), 0xa81f18, x, h + 0.035, z, Math.PI + tilt, 0.5)
      .add(new THREE.OctahedronGeometry(0.028, 0), 0x2a1a1c, x, h + 0.045, z);
  }
  for (const [x, z, h, tilt] of [[0, 0, 0.74, 0.5], [0.15, -0.08, 0.62, -0.35], [-0.12, 0.12, 0.56, 0.3]]) {
    stem(daisy, h, x, z);
    for (let i = 0; i < 2; i++) daisy.add(new THREE.CircleGeometry(0.095, 4).rotateX(-Math.PI / 2), i ? 0xf3eee0 : 0xdcd8d2, x, h + i * 0.006, z, tilt, i * 0.785);
    daisy.add(new THREE.OctahedronGeometry(0.034, 0), 0xe9a91c, x, h + 0.012, z);
  }
  for (const [x, z, h] of [[0, 0, 0.72], [0.12, 0.06, 0.6], [-0.1, 0.1, 0.64], [0.02, -0.14, 0.54]]) {
    stem(buttercup, h, x, z);
    buttercup.add(new THREE.ConeGeometry(0.062, 0.06, 5, 1, true), 0xf2c21d, x, h + 0.02, z, Math.PI).add(new THREE.OctahedronGeometry(0.024, 0), 0xd88f12, x, h + 0.035, z);
  }
  return [
    [lupine.geometry(), far(0x9f55bd, 0.72, 0.075, 0.3)],
    [poppy.geometry(), far(0xcb2d1e, 0.76, 0.12, 0.07)],
    [daisy.geometry(), far(0xe9e2cf, 0.7, 0.12, 0.05)],
    [buttercup.geometry(), far(0xeab81c, 0.66, 0.1, 0.07)],
  ].map(([detail, simple]) => [mergeVertices(detail), simple]);
}
/** Každý druh má svůj kraj. Kde je mix vysoký, rostou druhy promíchaně. */
function speciesAt(x, z, count, rand) {
  const mix = lerp(0.08, 0.9, smooth(0.45, 0.65, noise(x / 45 + 7, z / 45 + 31)));
  let best = 0, top = -1;
  for (let i = 0; i < count; i++) {
    const score = noise(x / 38 + i * 37, z / 38 + i * 53) + rand() * mix;
    if (score > top) { top = score; best = i; }
  }
  return best;
}
function createFlowers(scene, dataTex, uTime) {
  const models = flowerModels(), items = [];
  const rand = rng(501), mask = dataTex.image.data, value = THREE.DataUtils.fromHalfFloat;
  const q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), at = new THREE.Vector3(), size = new THREE.Vector3();
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const k = (j * (N + 1) + i) * 4, open = value(mask[k + 1]);
    if (open < 0.4) continue;
    for (let n = Math.floor(value(mask[k + 2]) * open * 2.2 + rand()); n > 0; n--) {
      const x = (i + rand() - 0.5) * CELL - HALF, z = (j + rand() - 0.5) * CELL - HALF;
      if (shore(x, z) < 1.1) continue;
      const flower = [speciesAt(x, z, models.length, rand), new THREE.Matrix4().compose(at.set(x, heightAt(x, z) - 0.04, z), q.setFromAxisAngle(up, rand() * 6.28), size.setScalar(0.65 + 0.7 * rand()))];
      if (bankDist(x, z) > 0.4 && springTrail(x, z) > 0.7) items.push(flower); // ne do potoka a na pěšinu
    }
  }
  return scatter(scene, models, items, uTime, { swap: 32, fade: [130, 190], sway: true });
}

const PARASOL = 0, FLY_AGARIC = 1, BOLETE = 2, BRACKET = 3;
/** Houby: [plný tvar, zjednodušený tvar]. Pořadí odpovídá konstantám výš. */
function mushroomModels() {
  const cap = (b, r, squash, color, under, y) => b
    .add(new THREE.SphereGeometry(r, 10, 4, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, squash, 1), color, 0, y, 0)
    .add(new THREE.CircleGeometry(r, 10).rotateX(Math.PI / 2), under, 0, y, 0);
  // skvrny leží na klobouku: a = směr, t = odklon od vrcholu
  const spots = (b, r, squash, y, color, size, list) => list.forEach(([a, t]) => b.add(new THREE.OctahedronGeometry(size, 0).scale(1, 0.5, 1), color,
    Math.sin(a) * Math.sin(t) * r, y + Math.cos(t) * r * squash, Math.cos(a) * Math.sin(t) * r, Math.cos(a) * t, 0, -Math.sin(a) * t));
  const ring = [[0, 0], [0.4, 0.6], [1.7, 0.65], [2.9, 0.55], [4.2, 0.65], [5.4, 0.6], [1, 1.1], [2.2, 1.15], [3.5, 1.1], [4.8, 1.15], [6, 1.1]];
  const far = (stem, color, h, r, squash) => new Builder().add(new THREE.CylinderGeometry(0.03, 0.045, h, 3, 1, true), stem, 0, h / 2, 0)
    .add(new THREE.OctahedronGeometry(r, 0).scale(1, squash, 1), color, 0, h, 0).geometry();
  const parasol = new Builder().add(new THREE.CylinderGeometry(0.02, 0.034, 0.52, 6), 0xcdbb9a, 0, 0.26, 0).add(new THREE.CylinderGeometry(0.045, 0.06, 0.025, 7), 0xe6d8ba, 0, 0.36, 0);
  cap(parasol, 0.25, 0.42, 0xd2b88d, 0xeadfc4, 0.5);
  spots(parasol, 0.25, 0.42, 0.5, 0x7d5732, 0.032, ring);
  parasol.add(new THREE.SphereGeometry(0.05, 6, 3), 0x6f4a2a, 0, 0.6, 0);
  const agaric = new Builder().add(new THREE.CylinderGeometry(0.03, 0.052, 0.32, 7), 0xf0eadc, 0, 0.16, 0).add(new THREE.CylinderGeometry(0.036, 0.068, 0.04, 7), 0xe4dcc8, 0, 0.23, 0);
  cap(agaric, 0.18, 0.62, 0xc9200f, 0xf0e8d6, 0.3);
  spots(agaric, 0.18, 0.62, 0.3, 0xfff6e6, 0.026, ring);
  const bolete = new Builder().add(new THREE.CylinderGeometry(0.055, 0.1, 0.24, 8), 0xcfb68a, 0, 0.12, 0);
  cap(bolete, 0.18, 0.7, 0x6e3f1f, 0xb5a55c, 0.22);
  // choroš: půlkruhová police, roste ve směru +x
  const bracket = new Builder().add(new THREE.CylinderGeometry(0.17, 0.09, 0.075, 8, 1, false, 0, Math.PI), 0xb8722f, 0, 0, 0).add(new THREE.CylinderGeometry(0.185, 0.175, 0.025, 8, 1, false, 0, Math.PI), 0xe8d3a4, 0, 0.012, 0);
  return [
    [parasol.geometry(), far(0xcdbb9a, 0xcdb48c, 0.52, 0.24, 0.4)],
    [agaric.geometry(), far(0xf0eadc, 0xcf2c1a, 0.32, 0.18, 0.6)],
    [bolete.geometry(), far(0xcfb68a, 0x6e3f1f, 0.24, 0.18, 0.7)],
    [bracket.geometry(), new Builder().add(new THREE.CylinderGeometry(0.18, 0.1, 0.08, 4, 1, false, 0, Math.PI), 0xc98a48).geometry()],
  ];
}
/** Bedly rostou v listnatém lese, muchomůrky a hřiby pod smrky, choroše na mrtvém dřevě. */
function placeMushrooms(groups) {
  const rand = rng(733), items = [], q = new THREE.Quaternion(), e = new THREE.Euler(), at = new THREE.Vector3(), size = new THREE.Vector3();
  const cluster = (x, z, kind, count, r0, r1) => {
    const a = rand() * 6.28;
    for (let i = 0; i < count; i++) {
      const b = a + (rand() - 0.5) * 1.5, r = lerp(r0, r1, rand()), px = x + Math.sin(b) * r, pz = z + Math.cos(b) * r;
      if (pathDist(px, pz) < 3 || forestAt(px, pz) < 0.35) continue;
      items.push([kind, new THREE.Matrix4().compose(at.set(px, heightAt(px, pz) - 0.02, pz), q.setFromEuler(e.set((rand() - 0.5) * 0.3, rand() * 6.28, (rand() - 0.5) * 0.3)), size.setScalar(0.6 + rand() * 0.75))]);
    }
  };
  for (const [type, chance] of [['spruce', 0.17], ['leafy', 0.13], ['stump', 0.4]]) for (const { elements: m } of groups[type]) {
    const x = m[12], z = m[14], c = coniferAt(x, z);
    if (rand() > chance || forestAt(x, z) < 0.5) continue;
    // Ve smíšeném pásu rozhoduje strom, jinak musí sedět i druh lesa.
    if (type !== 'leafy' && c > 0.42) cluster(x, z, rand() < 0.5 ? FLY_AGARIC : BOLETE, 2 + Math.floor(rand() * 4), 1.5, 3.4);
    else if (type !== 'spruce' && c < 0.48) cluster(x, z, PARASOL, 2 + Math.floor(rand() * 4), 1, 2.8);
  }
  const shelf = (host, x, y, z, turn) => items.push([BRACKET, new THREE.Matrix4().compose(at.set(x, y, z), q.setFromEuler(e.set(0, turn, 0)), size.setScalar(0.75 + rand() * 0.7)).premultiply(host)]);
  for (const log of groups.log) if (rand() < 0.6) {
    const side = rand() < 0.5 ? 1 : -1, z0 = lerp(-2, 1.6, rand());
    for (let i = 0; i < 4; i++) shelf(log, side * 0.38, (i % 2) * 0.17 - 0.03, z0 + i * 0.27, side > 0 ? 0 : Math.PI);
  }
  for (const snag of groups.snag) {
    const a = rand() * 6.28;
    for (let i = 0; i < 4; i++) { const y = 0.9 + i * 0.36, b = a + (i % 2) * 0.5, r = 0.36 - y * 0.041; shelf(snag, Math.cos(b) * r, y, -Math.sin(b) * r, b); }
  }
  return items;
}

/** Spadlé větve: [plný tvar, zjednodušený tvar]. Leží podél osy z. */
function twigModels() {
  // větev z bodu (x, z) směrem turn, volný konec mírně nadzvednutý
  const stick = (b, x, z, turn, length, r, color, lift = 0.08) => b.add(new THREE.CylinderGeometry(r * 0.35, r, length, 5, 1).translate(0, length / 2, 0).rotateX(Math.PI / 2 - lift).rotateY(turn), color, x, r * 0.8, z);
  const forked = new Builder();
  stick(forked, 0, -0.9, 0, 1.8, 0.05, BARK, 0.03);
  stick(forked, 0, -0.2, 0.65, 0.8, 0.032, BARK_DARK, 0.2); stick(forked, 0, 0.15, -0.7, 0.65, 0.028, BARK, 0.25); stick(forked, 0.3, 0.2, 0.1, 0.4, 0.018, BARK_DARK, 0.3);
  const crooked = new Builder();
  stick(crooked, 0, -0.7, 0.18, 0.85, 0.045, 0x6d5f50, 0.02); stick(crooked, 0.15, 0.1, -0.35, 0.8, 0.034, 0x6d5f50, 0.05); stick(crooked, 0.1, 0, 0.95, 0.5, 0.022, BARK, 0.35);
  const sprig = new Builder(); // smrková větvička s jehličím
  stick(sprig, 0, -0.55, 0, 1.15, 0.026, BARK_DARK, 0.03);
  for (let i = 0; i < 4; i++) for (const side of [-1, 1]) {
    sprig.add(new THREE.ConeGeometry(0.075 - i * 0.008, 0.5 - i * 0.07, 4).scale(1, 1, 0.45).translate(0, 0.2, 0).rotateX(Math.PI / 2).rotateY(side * 0.85), i % 2 ? 0x55703a : 0x456030, side * 0.03, 0.045, -0.3 + i * 0.22);
  }
  const far = (length, r, color) => new Builder().add(new THREE.CylinderGeometry(r * 0.5, r, length, 3, 1, true).rotateX(Math.PI / 2), color, 0, r, 0).geometry();
  return [[forked.geometry(), far(1.8, 0.055, BARK)], [crooked.geometry(), far(1.5, 0.05, 0x6d5f50)], [sprig.geometry(), far(1.1, 0.13, 0x4b6533)]];
}
/** Větve leží pod stromy v horách za startem, srovnané se svahem. Smrkové jen pod smrky. */
function placeTwigs(groups) {
  const rand = rng(389), items = [], q = new THREE.Quaternion(), turn = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), n = new THREE.Vector3(), at = new THREE.Vector3(), size = new THREE.Vector3();
  for (const type of ['spruce', 'leafy', 'snag']) for (const { elements: m } of groups[type]) {
    if (m[12] < START.x || rand() > (type === 'snag' ? 0.9 : 0.4)) continue;
    for (let i = rand() < 0.35 ? 2 : 1; i > 0; i--) {
      const a = rand() * 6.28, d = 1.4 + rand() * 2.8, x = m[12] + Math.sin(a) * d, z = m[14] + Math.cos(a) * d;
      if (pathDist(x, z) < 3.5 || forestAt(x, z) < 0.4) continue;
      const kind = type === 'spruce' && rand() < 0.6 ? 2 : rand() < 0.55 ? 0 : 1;
      q.setFromUnitVectors(up, normalAt(x, z, n)).multiply(turn.setFromAxisAngle(up, rand() * 6.28));
      items.push([kind, new THREE.Matrix4().compose(at.set(x, heightAt(x, z), z), q, size.setScalar(0.7 + rand() * 0.7))]);
    }
  }
  return items;
}

/** Šiška leží podél osy z: [plný tvar, zjednodušený tvar]. */
function coneModels() {
  const b = new Builder();
  // překrývající se věnce šupin
  for (const [z, r, i] of [[-0.085, 0.05, 0], [-0.04, 0.062, 1], [0.01, 0.056, 2], [0.055, 0.043, 3], [0.095, 0.028, 4]]) {
    b.add(new THREE.ConeGeometry(r, 0.075, 7, 1).rotateX(Math.PI / 2).rotateZ(i * 0.45), i % 2 ? 0x9a7650 : 0x6f5036, 0, 0.05, z);
  }
  return [[b.geometry(), new Builder().add(new THREE.OctahedronGeometry(1, 0).scale(0.055, 0.05, 0.12), 0x856444, 0, 0.05, 0).geometry()]];
}
/** Hloučky šišek v jehličnatém lese pod smrky, které šišky nesou. */
function placeCones(trees) {
  const rand = rng(617), items = [], q = new THREE.Quaternion(), turn = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), n = new THREE.Vector3(), at = new THREE.Vector3(), size = new THREE.Vector3();
  for (const { elements: m } of trees) {
    if (rand() > 0.6 || coniferAt(m[12], m[14]) < 0.42 || forestAt(m[12], m[14]) < 0.5) continue;
    const a = rand() * 6.28, d = 1.2 + rand() * 1.8, cx = m[12] + Math.sin(a) * d, cz = m[14] + Math.cos(a) * d;
    for (let i = 3 + Math.floor(rand() * 4); i > 0; i--) {
      const x = cx + (rand() - 0.5) * 1.3, z = cz + (rand() - 0.5) * 1.3;
      if (pathDist(x, z) < 2.5) continue;
      q.setFromUnitVectors(up, normalAt(x, z, n)).multiply(turn.setFromAxisAngle(up, rand() * 6.28));
      items.push([0, new THREE.Matrix4().compose(at.set(x, heightAt(x, z) - 0.01, z), q, size.setScalar(0.85 + rand() * 0.4))]);
    }
  }
  return items;
}

/** Mrtvé dřevo v lese, stranou od cest a stromů. Padlé kmeny a soušky jen v horách za startem, pařezy všude. */
function deadWood(groups, free) {
  const rand = rng(911), q = new THREE.Quaternion(), e = new THREE.Euler(0, 0, 0, 'YXZ');
  const taken = [...groups.spruce, ...groups.leafy, ...groups.rock].map(({ elements: m }) => ({ x: m[12], z: m[14] }));
  const clear = (x, z, d) => taken.every((t) => Math.abs(t.x - x) > d || Math.abs(t.z - z) > d || Math.hypot(t.x - x, t.z - z) > d);
  const put = (type, x, y, z, rot, tilt, s) => {
    groups[type].push(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), q.setFromEuler(e.set(tilt, rot, 0)), new THREE.Vector3(s, s, s)));
    taken.push({ x, z });
  };
  for (let i = 0; i < 2600; i++) {
    const x = (rand() - 0.5) * 940, z = (rand() - 0.5) * 940, kind = rand(), rot = rand() * 6.28, s = 0.85 + rand() * 0.5;
    if (forestAt(x, z) < 0.6 || Math.hypot(x - START.x, z - START.z) < 22 || inTheatre(x, z, 3, 6)) continue;
    const y = heightAt(x, z), wild = x > START.x - 10;
    if (!wild && (kind < 0.42 || kind >= 0.93)) continue;
    if (kind < 0.42) {
      const half = LOG / 2 * s, dx = Math.sin(rot), dz = Math.cos(rot);
      const spots = [-1, -0.5, 0, 0.5, 1].map((t) => [x + dx * half * t, z + dz * half * t]);
      if (!spots.every(([px, pz]) => !onScree(px, pz) && free(px, pz, 6) && clear(px, pz, 1.6))) continue;
      const [a, , mid, , b] = spots.map(([px, pz]) => heightAt(px, pz)), rise = (b - a) / 2, bend = mid - (a + b) / 2;
      if (Math.abs(rise) > half * 0.4 || Math.abs(bend) > 0.3) continue;
      const base = Math.max(mid, (a + b) / 2) + 0.3 * s;
      put('log', x, base, z, rot, -Math.atan2(rise, half), s);
      const hw = 0.42 * s;
      addSolid({ x, z, rot, hw, hd: half, top: (lx, lz) => base + rise * lz / half + hw * Math.sqrt(Math.max(0, 1 - (lx / hw) ** 2)) });
    } else if (!onScree(x, z) && free(x, z, 5) && clear(x, z, 1.8)) {
      if (kind < 0.93) {
        put('stump', x, y - 0.05, z, rot, 0, s);
        addSolid({ x, z, r: 0.45 * s, top: y - 0.05 + 0.65 * s });
      } else {
        put('snag', x, y - 0.15, z, rot, 0.06, s);
        addSolid({ x, z, r: 0.36 * s, top: y + 5 * s, noStand: true, tree: true });
      }
    }
  }
}

/** Dosází les kolem skalních věží. Má vlastní náhodu, ostatní stromy na něm nezávisí. */
function plantGrove(put, free, taken) {
  const rand = rng(1866), near = (x, z, d) => taken.some((t) => Math.hypot(t.x - x, t.z - z) < d);
  const tree = (type, x, z, s, sy) => {
    put(type, x, z, s, sy, rand); taken.push({ x, z });
    addSolid({ x, z, r: 0.38 * s, top: heightAt(x, z) + 6 * s, noStand: true, tree: true });
  };
  for (let i = 0, n = 0; i < 1400 && n < 62; i++) {
    const x = -155 + (rand() - 0.5) * 130, z = -168 + (rand() - 0.5) * 84, old = oldForestAt(x, z);
    if (old > 0.5 || rand() > groveAt(x, z) || forestAt(x, z) < 0.3 || !free(x, z, 5) || onScree(x, z) || towerDist(x, z) < 2.4 || near(x, z, 5.6)) continue;
    const s = 0.8 + rand() * 0.75, con = coniferAt(x, z) + (rand() - 0.5) * 0.5 > 0.45;
    tree(con ? 'spruce' : 'leafy', x, z, s, s * (0.9 + rand() * 0.3)); n++;
    if (n % 4 === 0) { const a = rand() * 6.28, bx = x + Math.sin(a) * 2.6, bz = z + Math.cos(a) * 2.6; if (!onScree(bx, bz)) put('bush', bx, bz, 0.5 + rand() * 0.7, undefined, rand); }
  }
  tree('leafy', -212, -110, 1.25, 1.3); // rámuje pohled od modré trasy na jeviště
}

/** Na suti, u skal, u řopíků ani v divadle nic neroste. */
const onScree = (x, z) => screeAt(x, z) > 0.12 || cragDist(x, z) < 2.6 || inTheatre(x, z) || towerDist(x, z) < 1.4 || cleared(x, z);
/** Uvolní suťové pole a na jeho okraj dá pár křivých stromů a smrčků. Až po ostatním, ať se jinde rozmístění nezmění. */
function screeEdge(groups) {
  for (const type of Object.keys(groups)) groups[type] = groups[type].filter(({ elements: m }) => !onScree(m[12], m[14]));
  const rand = rng(1412), e = new THREE.Euler(), taken = [];
  for (let i = 0; i < 400 && taken.length < 15; i++) {
    const side = rand() < 0.5 ? -1 : 1, { x, z } = screePoint(lerp(0.05, 1.05, rand()), side * lerp(0.75, 1.3, rand())), s = screeAt(x, z);
    if (s > 0.6 || (s < 0.02 && rand() < 0.7) || pathDist(x, z) < 7 || taken.some((t) => Math.hypot(t.x - x, t.z - z) < 5)) continue;
    const leafy = taken.length % 5 < 2, size = leafy ? lerp(0.5, 0.75, rand()) : lerp(0.25, 0.6, rand());
    taken.push({ x, z });
    // listnáče se naklánějí po svahu
    const tilt = leafy ? lerp(0.1, 0.24, rand()) : 0.03;
    const q = new THREE.Quaternion().setFromEuler(e.set(0.5 * tilt, 0, 0.87 * tilt)).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), rand() * 6.28));
    groups[leafy ? 'leafy' : 'spruce'].push(new THREE.Matrix4().compose(new THREE.Vector3(x, heightAt(x, z) - 0.2, z), q, new THREE.Vector3(size, size * (leafy ? 0.85 : 1), size)));
    if (size > 0.4) addSolid({ x, z, r: 0.38 * size, top: heightAt(x, z) + 5 * size, noStand: true, tree: true });
  }
}

/** Mezi holými kmeny občas roste mladý smrček. */
function youngSpruces(groups, bare, free, put) {
  const rand = rng(1907), taken = groups.spruce.concat(groups.leafy, groups.rock, groups.log, groups.stump).map(({ elements: m }) => [m[12], m[14]]);
  for (const { elements: m } of bare) {
    const a = rand() * 6.28, d = 3 + rand() * 2, s = 0.17 + rand() ** 2 * 0.3, x = m[12] + Math.sin(a) * d, z = m[14] + Math.cos(a) * d;
    if (rand() > 0.3 || !free(x, z, 8) || onScree(x, z) || taken.some(([u, v]) => Math.hypot(u - x, v - z) < 2.4)) continue;
    put('spruce', x, z, s, s, 0.05, rand); taken.push([x, z]);
  }
}

export function createVegetation(scene, dataTex, uTime) {
  const sway = (mat, k) => {
    mat.onBeforeCompile = (s) => {
      s.uniforms.uTime = uTime;
      mat.userData.fragment(s);
      s.vertexShader = 'uniform float uTime;\n' + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
        #ifdef USE_INSTANCING
        transformed.x += sin(uTime*1.3 + instanceMatrix[3].x*0.3 + position.y*0.4)*position.y*position.y*${k};
        #endif`);
    };
    return mat;
  };
  const foliage = sway(leafMaterial(), '0.0012');
  const stone = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, flatShading: true, envMapIntensity: 0.5 });

  const bare = new Set(); // smrky s holým kmenem, jsou i mezi ostatními v groups.spruce
  const groups = { spruce: [], leafy: [], bush: [], rock: [], log: [], stump: [], snag: [] };
  const put = (type, x, z, s, sy = s, sink = 0.15, random = rand) => {
    const m = new THREE.Matrix4().compose(new THREE.Vector3(x, heightAt(x, z) - sink, z),
      new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), random() * 6.28), new THREE.Vector3(s, sy, s));
    groups[type].push(m);
  };
  const free = (x, z, d) => plantDist(x, z) > d && shore(x, z) > 1.12 && fieldAt(x, z).inside < -2.5 && FARMS.every((f) => Math.hypot(x - f.x, z - f.z) > 24) && [...HOMES, CHAPEL].every((h) => Math.hypot(x - h.x, z - h.z) > 10) && Math.hypot(x + 265.5, z - 297) > 13 && Math.abs(x - VIADUCT.x) > 7 && railDist(x, z) > 7 &&
    Math.hypot(x - RUIN.x, z - RUIN.z) > 17 && Math.hypot(x - SHELTER.x, z - SHELTER.z) > 6.5 && Math.hypot(x - WINDMILL.x, z - WINDMILL.z) > 26 && waterwayDist(x, z) > 3 && Math.hypot(x - TOWN.x, z - TOWN.z) > 92 && Math.hypot(x - CASTLE.x, z - CASTLE.z) > 46 && lowerDist(x - CASTLE.x, z - CASTLE.z) > 3;

  for (let gx = -HALF + 8; gx < HALF - 8; gx += 8.4) for (let gz = -HALF + 8; gz < HALF - 8; gz += 8.4) {
    const x = gx + (rand() - 0.5) * 7, z = gz + (rand() - 0.5) * 7, f = oldForestAt(x, z);
    if (rand() > f * 0.8 + 0.012 || !free(x, z, 4.5) || gladeAt(x, z) > 0.45) continue;
    const con = coniferAt(x, z) + (rand() - 0.5) * 0.4 > 0.45, s = 0.85 + rand() * 0.8;
    put(con ? 'spruce' : 'leafy', x, z, s, s * (0.9 + rand() * 0.3));
    const high = con && isBare(x, z);
    if (high) bare.add(groups.spruce.at(-1));
    if (!onScree(x, z)) addSolid({ x, z, r: 0.38 * s, top: heightAt(x, z) + (high ? 11 : 6) * s, noStand: true, tree: true });
  }
  for (let i = 0; i < 1500; i++) {
    const x = (rand() - 0.5) * 960, z = (rand() - 0.5) * 960;
    if (free(x, z, 3.6) && rand() < 0.12 + oldForestAt(x, z)) put('bush', x, z, 0.6 + rand() * 0.8);
  }
  const rock = (x, z, s) => {
    const sy = s * (0.6 + rand() * 0.35), h = heightAt(x, z);
    put('rock', x, z, s, sy, s * 0.25);
    if (!onScree(x, z)) addSolid({ x, z, r: s * 0.95, top: (t) => h - s * 0.25 + sy * 0.93 * Math.sqrt(Math.max(0, 1 - t * t * 0.8)) });
  };
  [[-7, 6, 1.7], [-16, -7.5, 2.2], [9, -6.5, 1.5], [-28, 7, 1.3]].forEach(([dx, dz, s]) => rock(START.x + dx, START.z + dz, s));
  for (let i = 0; i < 420; i++) {
    const x = (rand() - 0.5) * 960, z = (rand() - 0.5) * 960;
    if (free(x, z, 4.5)) rock(x, z, 0.5 + rand() ** 3 * 2.4);
  }

  // Okraj lesa rámuje výhled na údolí.
  for (const [dx, dz, scale] of [[-5, 7, 1.32], [-10, 10, 1.7], [-19, 13, 1.1], [-30, 18, 1.6], [-22, -18, 1.3]]) {
    const x = START.x + dx, z = START.z + dz;
    put('leafy', x, z, scale);
    addSolid({ x, z, r: 0.36 * scale, top: heightAt(x, z) + 5 * scale, noStand: true, tree: true });
    put('bush', x - 1, z - 1, scale);
  }
  for (const { x, z, s, sy } of [COURT.tree, CHURCHYARD.tree, NOOK.tree]) { // stromy v městečku, stejné jako v lese
    groups.leafy.push(new THREE.Matrix4().compose(new THREE.Vector3(x, heightAt(x, z) - 0.15, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), 2.2), new THREE.Vector3(s, sy, s)));
    addSolid({ x, z, r: 0.38 * s, top: heightAt(x, z) + 6 * sy, noStand: true, tree: true });
  }
  // staré stromy na hrázi rybníka
  for (let i = 0; i < 26; i++) {
    const a = (i / 26) * 6.28 + rand() * 0.12, r = 1.26 + rand() * 0.2, x = POND.x + Math.cos(a) * POND.rx * r, z = POND.z + Math.sin(a) * POND.rz * r, s = 1.15 + rand() * 0.6;
    if (rand() < 0.3 || !free(x, z, 4.5) || shore(x, z) < 1.18) continue;
    put('leafy', x, z, s);
    addSolid({ x, z, r: 0.38 * s, top: heightAt(x, z) + 6 * s, noStand: true, tree: true });
  }
  plantGrove((type, x, z, s, sy, random) => put(type, x, z, s, sy, 0.15, random), free, [...TOWER_PINES, ...[...groups.spruce, ...groups.leafy, ...groups.rock].map(({ elements: m }) => ({ x: m[12], z: m[14] }))]);
  deadWood(groups, free);
  // paseka zarůstá: mladé smrčky a keře, u kraje hustěji
  for (let i = 0, n = 0; i < 300 && n < 34; i++) {
    const a = rand() * 6.28, r = 9 + Math.sqrt(rand()) * 16, x = GLADE.x + Math.cos(a) * r, z = GLADE.z + Math.sin(a) * r;
    if (rand() > r / 22 || !free(x, z, 4.5)) continue;
    n++;
    if (n % 4) put('spruce', x, z, 0.16 + rand() * 0.3); else put('bush', x, z, 0.45 + rand() * 0.5);
  }
  const outside = ([, { elements: m }]) => bunkerDist(m[12], m[14]) > 0.3;
  const mushroomItems = placeMushrooms(groups).filter(([, { elements: m }]) => !inTheatre(m[12], m[14], 0, 1.5));
  const mushrooms = scatter(scene, mushroomModels(), mushroomItems.filter(outside), uTime, { swap: 24, fade: [60, 90], sway: false });
  const twigItems = placeTwigs(groups);
  screeEdge(groups);
  const twigs = scatter(scene, twigModels(), twigItems.filter(outside), uTime, { swap: 24, fade: [45, 70], sway: false });
  youngSpruces(groups, bare, free, put);
  // Šišky nese jen část smrků.
  const pick = rng(271), coned = [], plain = [];
  for (const matrix of groups.spruce) (pick() < 0.4 ? coned : plain).push(matrix);
  const coneItems = placeCones(coned);
  const cones = scatter(scene, coneModels(), coneItems, uTime, { swap: 14, fade: [25, 38], sway: false });
  const needles = scatter(scene, needleModels(), placeNeedles(groups.spruce), uTime, { swap: 12, fade: [18, 28], sway: false, patch: 25 });
  const rockB = new Builder().add(jitter(new THREE.IcosahedronGeometry(1, 1), 0.7, 3), 0x8b8078);
  const geos = { spruce: spruce(false), coned: spruce(true), leafy: leafy(), bush: bush(), rock: shade(rockB.geometry(), -0.6, 0.9, 0.6), log: fallenLog(), stump: stump(), snag: snag() };
  const far = distantModels();
  const remote = remoteModels();
  const high = bareModels(), green = (m) => !bare.has(m);
  const updateTrees = vegetationBatches(scene, { ...groups, spruce: plain.filter(green), coned: coned.filter(green), bare: groups.spruce.filter((m) => bare.has(m)) }, { ...geos, bare: high.near },
    { leafy: leafy(true), bare: high.mid }, { ...far, coned: far.spruce, bare: high.far }, { ...remote, coned: remote.spruce, bare: high.last }, stone, foliage);

  // Tráva: pevný počet trsů, které se přesouvají kolem hráče. Do dálky postupně řídne, každý trs má vlastní dosah.
  const uCenter = { value: new THREE.Vector2() };
  const tile = 80, reach = (w) => lerp(17, tile * 0.49, w / 6.28);
  // Kde by tráva neměla ani desetinu výšky (hustá smrčina, cesty, dlažba), se vůbec nekreslí.
  const mask = dataTex.image.data, cell = (v) => Math.min(N, Math.max(0, Math.round((v + HALF) / CELL)));
  const bankTex = bankTexture();
  const grows = (x, z) => springTrail(x, z) < 0.55 ? false : inBed(x, z) ? bankTurf(x, z) > 0.2 : THREE.DataUtils.fromHalfFloat(mask[(cell(z) * (N + 1) + cell(x)) * 4 + 1]) > 0.2;
  const carpet = (geo, count) => {
    geo = mergeVertices(geo);
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', geo.attributes.position); g.setAttribute('normal', geo.attributes.normal);
    g.setAttribute('color', geo.attributes.color); g.setAttribute('aSide', geo.attributes.aSide);
    if (geo.index) g.setIndex(geo.index);
    const off = new Float32Array(count * 4);
    for (let i = 0; i < count; i++) { off[i * 4] = rand() * tile; off[i * 4 + 1] = rand() * tile; off[i * 4 + 2] = rand(); off[i * 4 + 3] = rand() * 6.28; }
    const visible = new THREE.InstancedBufferAttribute(new Float32Array(off.length), 4);
    visible.setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('aOff', visible);
    const mat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
    mat.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, { uTime, uPixel, uCenter, uData: { value: dataTex }, uBank: { value: bankTex } });
      s.vertexShader = 'uniform float uTime; uniform vec2 uCenter; uniform highp sampler2D uData; uniform highp sampler2D uBank; attribute vec4 aOff; attribute vec2 aSide;\n' + THIN + s.vertexShader
        .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = vec3(0.0,1.0,0.0);')
        .replace('#include <begin_vertex>', `
          vec2 gp = aOff.xy;
          vec4 gd = texture2D(uData, ((gp + ${HALF.toFixed(1)})/${CELL.toFixed(4)} + 0.5)/${(N + 1).toFixed(1)});
          vec2 gb = gp - vec2(${BED.x.toFixed(1)}, ${BED.z.toFixed(1)}); // kolem potoka platí jemnější síť
          if (gb.x > 0.0 && gb.y > 0.0 && gb.x < ${BED.w.toFixed(1)} && gb.y < ${BED.d.toFixed(1)}) gd.xy = texture2D(uBank, (gb/${BED.cell} + 0.5)/vec2(${bedSize.map((v) => v.toFixed(1))})).xy;
          float gs = (0.65 + 0.7*aOff.z) * (1.0 - smoothstep(0.65, 1.0, distance(gp, uCenter)/mix(17.0, ${(tile * 0.49).toFixed(1)}, aOff.w/6.28))) * smoothstep(0.7, 2.2, distance(vec3(gp.x, gd.x + 0.4, gp.y), cameraPosition));
          gs *= smoothstep(0.1, 0.75, gd.y);
          float gc = cos(aOff.w), gn = sin(aOff.w);
          vec3 transformed = position*gs; transformed.xz += aSide*thicken(distance(vec3(gp.x, gd.x, gp.y), cameraPosition), 0.017)*min(gs, 1.0); transformed.xz = mat2(gc,gn,-gn,gc)*transformed.xz;
          float gw = sin(uTime*1.7 + gp.x*0.22 + gp.y*0.17) + 0.5*sin(uTime*3.9 + gp.x*0.9);
          transformed.xz += vec2(0.13,0.05)*gw*position.y*position.y*gs;
          transformed += vec3(gp.x, gd.x - 0.04, gp.y);
          vColor.rgb *= mix(vec3(0.75,0.85,0.7), vec3(1.35,1.15,0.8), aOff.z);`);
      s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', THREE.ShaderChunk.normal_fragment_begin.replaceAll('gl_FrontFacing', 'true'));
    };
    const m = new THREE.Mesh(g, mat);
    m.frustumCulled = false; m.receiveShadow = true;
    scene.add(m);
    // Původní pořadí a rozmístění zůstane stejné i při změně hustoty.
    // Poloha a výška trsu se přepočítá, jen když přeskočí na druhou stranu dílce.
    const at = new Float32Array(count * 3).fill(Infinity), reachSq = new Float32Array(count);
    const cull = (frustum) => {
      if (!m.visible) return;
      const { x: cx, y: cz } = uCenter.value, out = visible.array;
      const [right, left, bottom, top] = frustum.planes;
      const inside = ({ normal, constant }, x, y, z) => normal.x * x + normal.y * y + normal.z * z + constant >= -1;
      let n = 0;
      for (let i = 0, k = 0; k < layer.limit * 3; i += 4, k += 3) {
        if (Math.abs(at[k] - cx) > tile / 2 || Math.abs(at[k+2] - cz) > tile / 2) {
          at[k] = off[i] + Math.round((cx - off[i]) / tile) * tile;
          at[k+2] = off[i+1] + Math.round((cz - off[i+1]) / tile) * tile;
          at[k+1] = heightAt(at[k], at[k+2]) + 0.6;
          // Louka je místy hustá, místy řídká.
          const density = lerp(0.32, 1, smooth(0.36, 0.58, noise(at[k] / 9 + 40, at[k+2] / 9 + 13)));
          reachSq[k / 3] = off[i+2] < density && grows(at[k], at[k+2]) ? reach(off[i+3]) ** 2 : 0;
        }
        const x = at[k], y = at[k+1], z = at[k+2];
        if ((x - cx) ** 2 + (z - cz) ** 2 > reachSq[k / 3]) continue;
        if (!inside(right, x, y, z) || !inside(left, x, y, z) || !inside(bottom, x, y, z) || !inside(top, x, y, z)) continue;
        out[n++] = x; out[n++] = z; out[n++] = off[i+2]; out[n++] = off[i+3];
      }
      g.instanceCount = n / 4;
      visible.clearUpdateRanges();
      if (n) {
        visible.addUpdateRange(0, n);
        visible.needsUpdate = true;
      }
    };
    const layer = { mesh: m, limit: count, cull };
    return layer;
  };

  const pos = [], col = [], side = []; // side: kam se stéblo rozšiřuje, špička zůstává
  for (let i = 0; i < 5; i++) {
    const a = i * 2.4, r = 0.05 + (i % 3) * 0.09, x = Math.cos(a) * r, z = Math.sin(a) * r, h = 0.38 + ((i * 37) % 10) * 0.035;
    const dx = Math.cos(a + 1.2) * 0.019, dz = Math.sin(a + 1.2) * 0.019, bx = Math.cos(a) * 0.16, bz = Math.sin(a) * 0.16;
    const A = [x - dx, 0, z - dz], B = [x + dx, 0, z + dz], C = [x - dx * 0.7 + bx * 0.35, h * 0.6, z - dz * 0.7 + bz * 0.35], D = [x + dx * 0.7 + bx * 0.35, h * 0.6, z + dz * 0.7 + bz * 0.35], E = [x + bx, h, z + bz];
    pos.push(...A, ...B, ...C, ...B, ...D, ...C, ...C, ...D, ...E);
    const right = [dx / 0.019, dz / 0.019], left = right.map((v) => -v);
    side.push(...left, ...right, ...left, ...right, ...right, ...left, ...left, ...right, 0, 0);
    const lo = [0.055, 0.085, 0.02], mi = [0.17, 0.25, 0.055], hi = [0.53, 0.54, 0.14];
    col.push(...lo, ...lo, ...mi, ...lo, ...mi, ...mi, ...mi, ...mi, ...hi);
  }
  const tuft = new THREE.BufferGeometry();
  tuft.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  tuft.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  tuft.setAttribute('aSide', new THREE.Float32BufferAttribute(side, 2));
  tuft.computeVertexNormals();
  const grass = carpet(tuft, 54000);

  const flowers = createFlowers(scene, dataTex, uTime);
  /** near: do jaké vzdálenosti jsou listnáče, keře a kameny podrobné. */
  function update(camera, x, z, near = 110) {
    uCenter.value.set(x, z);
    const frustum = updateTrees(camera, near);
    grass.cull(frustum);
    flowers.update(camera);
    mushrooms.update(camera);
    twigs.update(camera);
    cones.update(camera); needles.update(camera);
  }
  return { grass, flowers: flowers.group, deadWood: { log: groups.log, stump: groups.stump, snag: groups.snag }, mushrooms: mushroomItems, twigs: twigItems, cones: coneItems, coned, bare, spruces: groups.spruce, leafy: groups.leafy, update };
}
