import * as THREE from 'three';
import { rng, noise, lerp } from './utils.js';
import { HALF, CELL, N, START, heightAt, pathDist, forestAt, TOWN, CASTLE, VIADUCT } from './terrain.js';
import { addSolid } from './solids.js';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { Builder } from './builder.js';

const rand = rng(77);

// listí částečně propouští světlo, proti slunci by jinak bylo černé
const leafMaterial = () => {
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
function spruce() {
  const b = new Builder();
  b.add(new THREE.CylinderGeometry(0.1, 0.28, 4, 6), 0x4a3423, 0, 1.6, 0);
  for (let i = 0; i < 6; i++) {
    const t = i / 5, r = lerp(2.5, 0.55, t), h = lerp(2.9, 1.9, t);
    const g = new THREE.ConeGeometry(r, h, 11, 1, true), p = g.attributes.position;
    for (let k = 0; k < p.count; k++) if (p.getY(k) < 0) { const s = k % 2 ? 1.08 : 0.74; p.setX(k, p.getX(k) * s); p.setZ(k, p.getZ(k) * s); p.setY(k, p.getY(k) - (k % 2 ? 0.35 : 0)); }
    g.computeVertexNormals();
    b.add(g, i % 2 ? 0x55793f : 0x4a6d3c, 0, 2.6 + i * 1.35, 0, 0, i * 0.7, 0);
  }
  return shade(b.geometry(), 1, 10, 0.55);
}
function leafy() {
  const b = new Builder();
  b.add(new THREE.CylinderGeometry(0.16, 0.36, 4.4, 7), 0x54402c, 0, 1.9, 0);
  b.add(new THREE.CylinderGeometry(0.07, 0.15, 2.6, 5), 0x54402c, 0.7, 4, 0, 0, 0, -0.7);
  [[0, 6, 0, 2.2], [1.5, 5.1, 0.5, 1.6], [-1.4, 5.2, 0.6, 1.7], [0.2, 5, -1.5, 1.7], [0.3, 7.3, 0.4, 1.5]].forEach(([x, y, z, r], i) =>
    b.add(jitter(new THREE.IcosahedronGeometry(r, 1), 0.75, i * 9), [0x66802f, 0x788a34, 0x5d7730][i % 3], x, y, z));
  return shade(b.geometry(), 3, 8.4, 0.5);
}
function bush() {
  const b = new Builder();
  [[0, 0.5, 0, 0.9], [0.7, 0.4, 0.3, 0.65], [-0.6, 0.35, 0.3, 0.7]].forEach(([x, y, z, r], i) =>
    b.add(jitter(new THREE.IcosahedronGeometry(r, 1), 0.8, i * 5 + 2), i ? 0x66803a : 0x577435, x, y, z));
  return shade(b.geometry(), 0, 1.3, 0.5);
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
  };
}

// Dvě dávky na druh. Blízké objekty mimo obraz mohou stále vrhat stín.
function vegetationBatches(scene, groups, detail, distant, stone, foliage) {
  const batches = Object.entries(groups).map(([type, list]) => {
    const make = (geometry, near) => {
      const mesh = new THREE.InstancedMesh(geometry, type === 'rock' ? stone : foliage, list.length);
      mesh.castShadow = near;
      mesh.receiveShadow = near;
      mesh.frustumCulled = false;
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      scene.add(mesh);
      return mesh;
    };
    return { list, near: make(detail[type], true), far: make(distant[type], false) };
  });
  const frustum = new THREE.Frustum(), vp = new THREE.Matrix4(), bounds = new THREE.Sphere();
  return (camera) => {
    camera.updateMatrixWorld();
    frustum.setFromProjectionMatrix(vp.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    for (const { list, near, far } of batches) {
      near.count = far.count = 0;
      for (const matrix of list) {
        const e = matrix.elements;
        const dx = e[12] - camera.position.x, dz = e[14] - camera.position.z;
        if (dx * dx + dz * dz < 110 * 110) {
          near.setMatrixAt(near.count++, matrix);
        } else {
          bounds.center.set(e[12], e[13] + 4 * e[5], e[14]);
          bounds.radius = 8 * Math.max(1, e[5]);
          if (frustum.intersectsSphere(bounds)) far.setMatrixAt(far.count++, matrix);
        }
      }
      for (const mesh of [near, far]) {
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

  const groups = { spruce: [], leafy: [], bush: [], rock: [] };
  const put = (type, x, z, s, sy = s, sink = 0.15) => {
    const m = new THREE.Matrix4().compose(new THREE.Vector3(x, heightAt(x, z) - sink, z),
      new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), rand() * 6.28), new THREE.Vector3(s, sy, s));
    groups[type].push(m);
  };
  const free = (x, z, d) => pathDist(x, z) > d && Math.abs(x - VIADUCT.x) > 7 &&
    Math.hypot(x - TOWN.x, z - TOWN.z) > 92 && Math.hypot(x - CASTLE.x, z - CASTLE.z) > 46;

  for (let gx = -HALF + 8; gx < HALF - 8; gx += 8.4) for (let gz = -HALF + 8; gz < HALF - 8; gz += 8.4) {
    const x = gx + (rand() - 0.5) * 7, z = gz + (rand() - 0.5) * 7, f = forestAt(x, z);
    if (rand() > f * 0.8 + 0.012 || !free(x, z, 4.5)) continue;
    const con = noise(x / 60 + 8, z / 60) + (rand() - 0.5) * 0.4 > 0.45, s = 0.85 + rand() * 0.8;
    put(con ? 'spruce' : 'leafy', x, z, s, s * (0.9 + rand() * 0.3));
    addSolid({ x, z, r: 0.38 * s, top: heightAt(x, z) + 6 * s, noStand: true, tree: true });
  }
  for (let i = 0; i < 1500; i++) {
    const x = (rand() - 0.5) * 960, z = (rand() - 0.5) * 960;
    if (free(x, z, 3.6) && rand() < 0.12 + forestAt(x, z)) put('bush', x, z, 0.6 + rand() * 0.8);
  }
  const rock = (x, z, s) => {
    const sy = s * (0.6 + rand() * 0.35), h = heightAt(x, z);
    put('rock', x, z, s, sy, s * 0.25);
    addSolid({ x, z, r: s * 0.95, top: (t) => h - s * 0.25 + sy * 0.93 * Math.sqrt(Math.max(0, 1 - t * t * 0.8)) });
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
  const rockB = new Builder().add(jitter(new THREE.IcosahedronGeometry(1, 1), 0.7, 3), 0x8b8078);
  const geos = { spruce: spruce(), leafy: leafy(), bush: bush(), rock: shade(rockB.geometry(), -0.6, 0.9, 0.6) };
  const updateTrees = vegetationBatches(scene, groups, geos, distantModels(), stone, foliage);

  // Tráva a květiny: pevný počet trsů, které se ve shaderu přesouvají kolem hráče.
  const uCenter = { value: new THREE.Vector2() };
  const carpet = (geo, count, tile, flower) => {
    geo = mergeVertices(geo);
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', geo.attributes.position); g.setAttribute('normal', geo.attributes.normal);
    g.setAttribute('color', geo.attributes.color);
    if (geo.index) g.setIndex(geo.index);
    const off = new Float32Array(count * 4);
    for (let i = 0; i < count; i++) { off[i * 4] = rand() * tile; off[i * 4 + 1] = rand() * tile; off[i * 4 + 2] = rand(); off[i * 4 + 3] = rand() * 6.28; }
    const visible = new THREE.InstancedBufferAttribute(new Float32Array(off.length), 4);
    visible.setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('aOff', visible);
    const mat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
    mat.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, { uTime, uCenter, uData: { value: dataTex } });
      s.vertexShader = 'uniform float uTime; uniform vec2 uCenter; uniform highp sampler2D uData; attribute vec4 aOff;\n' + s.vertexShader
        .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = vec3(0.0,1.0,0.0);')
        .replace('#include <begin_vertex>', `
          vec2 gp = aOff.xy;
          vec4 gd = texture2D(uData, ((gp + ${HALF.toFixed(1)})/${CELL.toFixed(4)} + 0.5)/${(N + 1).toFixed(1)});
          float gs = (0.65 + 0.7*aOff.z) * (1.0 - smoothstep(${(tile * 0.32).toFixed(1)}, ${(tile * 0.49).toFixed(1)}, distance(gp, uCenter))) * smoothstep(0.7, 2.2, distance(vec3(gp.x, gd.x + 0.4, gp.y), cameraPosition));
          gs *= ${flower ? 'step(aOff.z*0.9 + 0.08, gd.z) * step(0.6, gd.y)' : 'smoothstep(0.1, 0.75, gd.y)'};
          float gc = cos(aOff.w), gn = sin(aOff.w);
          vec3 transformed = position*gs; transformed.xz = mat2(gc,gn,-gn,gc)*transformed.xz;
          float gw = sin(uTime*1.7 + gp.x*0.22 + gp.y*0.17) + 0.5*sin(uTime*3.9 + gp.x*0.9);
          transformed.xz += vec2(0.13,0.05)*gw*position.y*position.y*gs;
          transformed += vec3(gp.x, gd.x - 0.04, gp.y);
          ${flower ? '' : 'vColor.rgb *= mix(vec3(0.75,0.85,0.7), vec3(1.35,1.15,0.8), aOff.z);'}`);
      s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', THREE.ShaderChunk.normal_fragment_begin.replaceAll('gl_FrontFacing', 'true'));
    };
    const m = new THREE.Mesh(g, mat);
    m.frustumCulled = false; m.receiveShadow = true;
    scene.add(m);
    // Původní pořadí a rozmístění zůstane stejné i při změně hustoty.
    const sphere = new THREE.Sphere(new THREE.Vector3(), flower ? 1.25 : 1);
    const radiusSq = (tile * 0.49) ** 2;
    const cull = (frustum) => {
      if (!m.visible) return;
      const center = uCenter.value, out = visible.array;
      let n = 0;
      for (let i = 0; i < layer.limit * 4; i += 4) {
        const x = off[i] + Math.round((center.x - off[i]) / tile) * tile;
        const z = off[i+1] + Math.round((center.y - off[i+1]) / tile) * tile;
        if ((x - center.x) ** 2 + (z - center.y) ** 2 > radiusSq) continue;
        sphere.center.set(x, heightAt(x, z) + 0.6, z);
        if (!frustum.intersectsSphere(sphere)) continue;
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

  const pos = [], col = [];
  for (let i = 0; i < 5; i++) {
    const a = i * 2.4, r = 0.05 + (i % 3) * 0.09, x = Math.cos(a) * r, z = Math.sin(a) * r, h = 0.38 + ((i * 37) % 10) * 0.035;
    const dx = Math.cos(a + 1.2) * 0.019, dz = Math.sin(a + 1.2) * 0.019, bx = Math.cos(a) * 0.16, bz = Math.sin(a) * 0.16;
    const A = [x - dx, 0, z - dz], B = [x + dx, 0, z + dz], C = [x - dx * 0.7 + bx * 0.35, h * 0.6, z - dz * 0.7 + bz * 0.35], D = [x + dx * 0.7 + bx * 0.35, h * 0.6, z + dz * 0.7 + bz * 0.35], E = [x + bx, h, z + bz];
    pos.push(...A, ...B, ...C, ...B, ...D, ...C, ...C, ...D, ...E);
    const lo = [0.055, 0.085, 0.02], mi = [0.17, 0.25, 0.055], hi = [0.53, 0.54, 0.14];
    col.push(...lo, ...lo, ...mi, ...lo, ...mi, ...mi, ...mi, ...mi, ...hi);
  }
  const tuft = new THREE.BufferGeometry();
  tuft.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  tuft.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  tuft.computeVertexNormals();
  const grass = carpet(tuft, 34000, 64, false);

  const fl = new Builder();
  fl.add(new THREE.CylinderGeometry(0.012, 0.016, 0.7, 4), 0x4d6b2c, 0, 0.35, 0);
  for (let i = 0; i < 6; i++) fl.add(new THREE.OctahedronGeometry(0.075 - i * 0.009, 0), i % 2 ? 0xb061c4 : 0x8d49b5, (i % 2 - 0.5) * 0.04, 0.5 + i * 0.085, ((i % 3) - 1) * 0.03);
  const flowers = carpet(fl.geometry(), 1900, 96, true);
  function update(camera, x, z) {
    uCenter.value.set(x, z);
    const frustum = updateTrees(camera);
    grass.cull(frustum);
    flowers.cull(frustum);
  }
  return { grass, flowers, update };
}
