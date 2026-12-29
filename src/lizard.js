// Ještěrka obecná na suti pod hradem: občas se vyhřívá na balvanu, před hráčem bleskově zmizí mezi kameny.
import * as THREE from 'three';
import { Builder } from './builder.js';
import { BOULDERS, boulderWall } from './scree.js';
import { heightAt, screeAt, screePoint } from './terrain.js';
import { angleDiff, clamp, damp, lerp, smooth } from './utils.js';

const EDGE = 0.72, FOOT = 1.04, HIDE = 0.7; // hrana vršku a pata balvanu v násobcích poloměru, kolik metrů za patou se schová
const NEAR = 70, SEEN = 50, RUN = 3.6, DASH = 1.3;
// Kdo se na suť dívá LOOK vteřin a ještěrku přes LONG vteřin neviděl, tomu vyleze před očima.
const LOOK = 6, LONG = 60, CONE = Math.cos(0.38), EYES = 1.7;
const middle = screePoint(0.5, 0);
/** Balvany v suti. Ty odvalené v trávě nemají kolem škvíry. */
export const PERCHES = BOULDERS.filter(({ x, z }) => screeAt(x, z) > 0.6);

/** Výška povrchu ve vzdálenosti d od středu balvanu: vršek, bok a nakonec škvíra pod kameny. */
export function perchHeight(b, x, z) {
  const d = Math.hypot(x - b.x, z - b.z), ground = heightAt(x, z), top = b.y + b.r;
  if (d < b.r * EDGE) return top;
  const low = Math.min(top, ground + lerp(0.22, -0.12, smooth(b.r * FOOT, b.r * FOOT + HIDE, d)));
  return lerp(top, low, clamp((d / b.r - EDGE) / (FOOT - EDGE)));
}

export class Lizard {
  constructor(rand) { Object.assign(this, { rand, hidden: true, pos: new THREE.Vector3(), yaw: 0, pitch: 0, speed: 0, phase: 0, look: 0, bend: 0, fade: 1, nerve: 4.5 }); }
  appear(rock) {
    const a = this.rand() * 6.28;
    Object.assign(this, { rock, wall: null, hidden: false, mode: 'sluní se', yaw: this.rand() * 6.28, pitch: 0, speed: 0, look: 0, gaze: 0, fade: 1, goal: null, nerve: 4 + this.rand(), stay: 50 + this.rand() * 60, wait: 1 + this.rand() * 3, bend: (this.rand() - 0.5) * 5 });
    this.place(rock.x + Math.sin(a) * this.reach() * 0.5, rock.z + Math.cos(a) * this.reach() * 0.5);
  }
  /** Vyleze ze škvíry po stěně balvanu na straně dir a zůstane na ní, zdola na vršek vidět není. */
  emerge(rock, dir) {
    this.appear(rock);
    const x = rock.x + Math.sin(dir) * rock.r, z = rock.z + Math.cos(dir) * rock.r, top = rock.y + rock.r;
    this.wall = { dir, y: Math.min(heightAt(x, z), top - 0.5), rest: top - 0.7 * rock.r, dashes: 3, normal: new THREE.Vector3() };
    this.mode = 'vylézá'; this.yaw = dir + Math.PI; this.fade = 0.02; this.cling();
  }
  /** Přitiskne se ke stěně. Vrací false, když už je nad hranou. */
  cling() {
    const { wall } = this, hit = boulderWall(this.rock, wall.dir, wall.y);
    if (!hit) return false;
    this.pos.copy(hit.point); wall.normal.copy(hit.normal);
    return true;
  }
  climb(dt, player) {
    const { wall, pos, rock } = this;
    const scared = Math.hypot(pos.x - player.x, pos.y - player.y, pos.z - player.z) < this.nerve || (this.stay -= dt) < 0;
    if (scared) { wall.rest = Infinity; this.gaze = 0; }
    const want = wall.y < wall.rest ? (wall.rest === Infinity ? RUN : DASH) : 0;
    if (!want) {
      this.mode = 'na stěně';
      if ((this.wait -= dt) < 0 && wall.dashes-- > 0) { // poleze výš na několik krátkých výběhů, pohyb přitáhne oko
        wall.rest += 0.14 * rock.r; this.gaze = 0; this.wait = 1 + this.rand() * 2; this.bend = (this.rand() - 0.5) * 5;
      } else if (this.wait < 0) { this.gaze = this.rand() < 0.3 ? 0 : (this.rand() - 0.5) * 1.8; this.wait = 1.2 + this.rand() * 4; }
    }
    this.speed = damp(this.speed, want, 25, dt); this.look = damp(this.look, this.gaze, 12, dt); this.phase += this.speed * dt * 26;
    this.fade = Math.min(1, this.fade + dt * 4);
    if (this.speed < 0.01) return; // když stojí, stěnu znovu nehledá
    wall.y += this.speed * dt * Math.sqrt(Math.max(0.05, 1 - wall.normal.y ** 2));
    if (this.cling()) return;
    // přes hranu na vršek a na druhé straně dolů
    const d = rock.r * EDGE * 0.98;
    this.wall = null; this.pitch = 0; this.fade = 1; this.flee(wall.dir + Math.PI);
    this.place(rock.x + Math.sin(wall.dir) * d, rock.z + Math.cos(wall.dir) * d);
  }
  /** Jak daleko od středu balvanu smí, aby jí tělo nepřečnívalo přes hranu. */
  reach() { return Math.max(0.1, this.rock.r * 0.68 - 0.2); }
  place(x, z) { this.pos.set(x, perchHeight(this.rock, x, z), z); }
  /** Uteče z balvanu směrem dir. */
  flee(dir) { this.mode = 'prchá'; this.dir = dir; this.goal = null; this.gaze = 0; }
  update(dt, player) {
    if (this.wall) { this.climb(dt, player); return; }
    const { pos, rock } = this, dx = pos.x - player.x, dz = pos.z - player.z;
    if (this.mode === 'sluní se') {
      if (Math.hypot(dx, pos.y - player.y, dz) < this.nerve) this.flee(Math.atan2(dx, dz));
      else if ((this.stay -= dt) < 0) this.flee(this.yaw);
    }
    let want = 0, dir = this.yaw;
    if (this.mode === 'prchá') {
      want = RUN; dir = this.dir;
    } else if (this.goal) {
      const gx = this.goal.x - pos.x, gz = this.goal.z - pos.z;
      dir = Math.atan2(gx, gz);
      if (Math.hypot(gx, gz) < 0.05 || (this.wait -= dt) < 0) { this.goal = null; this.wait = 2 + this.rand() * 5; this.bend = (this.rand() - 0.5) * 5; } else want = DASH;
    } else if ((this.wait -= dt) < 0) {
      if (this.rand() < 0.6) { this.gaze = this.rand() < 0.3 ? 0 : (this.rand() - 0.5) * 1.8; this.wait = 1.2 + this.rand() * 4; } else {
        const a = this.rand() * 6.28, r = Math.sqrt(this.rand()) * this.reach();
        this.goal = { x: rock.x + Math.sin(a) * r, z: rock.z + Math.cos(a) * r }; this.gaze = 0; this.wait = 1.5;
      }
    }
    const diff = angleDiff(this.yaw, dir);
    this.yaw += diff * (1 - Math.exp(-(this.mode === 'prchá' ? 22 : 14) * dt));
    this.speed = damp(this.speed, want * clamp(1.2 - Math.abs(diff)), 25, dt); // rozběhne se i ztuhne naráz
    this.look = damp(this.look, this.gaze, 12, dt);
    this.phase += this.speed * dt * 26;
    let steep = 0;
    if (this.speed > 0.01) {
      const s = Math.sin(this.yaw), c = Math.cos(this.yaw), e = 0.06;
      steep = (perchHeight(rock, pos.x + s * e, pos.z + c * e) - perchHeight(rock, pos.x - s * e, pos.z - c * e)) / (2 * e);
      const go = this.speed * dt / Math.hypot(1, steep);
      this.place(pos.x + s * go, pos.z + c * go);
    }
    this.pitch = damp(this.pitch, -Math.atan(steep), 25, dt);
    if (this.mode !== 'prchá') return;
    const out = Math.hypot(pos.x - rock.x, pos.z - rock.z) - rock.r * FOOT;
    this.fade = clamp((HIDE - out) / 0.3, 0.02, 1);
    if (out > HIDE) this.hidden = true;
  }
}

/** Kdy se ještěrky ukážou: čas běží, jen když je hráč poblízku. Zhruba polovinu času je pole prázdné. */
export class Basking {
  constructor(rand) { this.rand = rand; this.lizards = [new Lizard(rand), new Lizard(rand)]; this.wait = 4 + rand() * 20; this.looking = 0; this.unseen = LONG; this.watched = 0; }
  begin(player) {
    const free = PERCHES.filter((b) => { const d = Math.hypot(b.x - player.x, b.z - player.z); return d > 14 && d < 55; });
    if (!free.length) return false;
    const pair = this.rand() < 0.25;
    this.lizards.forEach((l, i) => { if ((!i || pair) && free.length) l.appear(free.splice(Math.floor(this.rand() * free.length), 1)[0]); });
    return true;
  }
  /** Balvany, na které hráč právě kouká a nezakrývá je svah. view: směr pohledu. */
  inView(player, view, from, to) {
    return PERCHES.filter((b) => {
      const dx = b.x - player.x, dz = b.z - player.z, d = Math.hypot(dx, dz);
      if (d < from || d > to || dx * view.x + dz * view.z < d * CONE) return false;
      for (let t = 0.1; t < 0.95; t += 0.1) if (heightAt(player.x + dx * t, player.z + dz * t) + 0.2 > lerp(player.y + EYES, b.y + b.r, t)) return false;
      return true;
    });
  }
  /** Sleduje, jak dlouho se hráč dívá na suť a kdy naposledy viděl ještěrku. */
  watch(dt, player, view) {
    this.unseen += dt;
    const seen = this.lizards.some((l) => !l.hidden && (l.wall || player.y + 2.5 > l.pos.y) && this.inView(player, view, 0, 24).includes(l.rock));
    this.watched = seen ? this.watched + dt : 0;
    if (this.watched > 1.5) this.unseen = 0;
    this.looking = this.inView(player, view, 7, 40).length ? this.looking + dt : Math.max(0, this.looking - dt * 2);
    if (seen || this.looking < LOOK || this.unseen < LONG) return;
    const spots = this.inView(player, view, 8, 22);
    if (!spots.length) return;
    // co nejblíž a u středu pohledu, na stěně obrácené k hráči
    const off = (b) => { const dx = b.x - player.x, dz = b.z - player.z; return (1 - (dx * view.x + dz * view.z) / Math.hypot(dx, dz)) * 30 + Math.hypot(dx, dz) * 0.5; };
    const rock = spots.reduce((a, b) => off(b) < off(a) ? b : a);
    this.lizards.forEach((l) => { l.hidden = true; });
    this.lizards[this.rand() < 0.5 ? 0 : 1].emerge(rock, Math.atan2(player.x - rock.x, player.z - rock.z) + (this.rand() - 0.5) * 0.7);
    this.looking = 0;
  }
  /** view je jednotkový směr pohledu, v menu chybí. */
  update(dt, player, view) {
    const near = Math.hypot(player.x - middle.x, player.z - middle.z) < NEAR, busy = this.lizards.some((l) => !l.hidden);
    if (!near) { if (busy) { for (const l of this.lizards) l.hidden = true; this.wait = 20 + this.rand() * 60; } this.looking = 0; this.unseen += dt; return; }
    if (view) this.watch(dt, player, view);
    if (busy) {
      for (const l of this.lizards) if (!l.hidden) l.update(dt, player);
      if (this.lizards.every((l) => l.hidden)) this.wait = 40 + this.rand() * 80;
    } else if ((this.wait -= dt) < 0 && !this.begin(player)) this.wait = 3;
  }
}

/** Asi 40 cm dlouhá, hlavou k +z. Skutečná je poloviční, ale nebyla by vidět. */
function model(male) {
  const ball = (r, x, y, z, detail = 1) => new THREE.IcosahedronGeometry(r, detail).scale(x, y, z);
  const side = male ? 0x5f9e24 : 0x84633c, back = male ? 0x60452a : 0x5b4128, belly = male ? 0x9cb84a : 0xc7ae82, leg = male ? 0x6b7a30 : 0x745634, b = new Builder();
  b.add(ball(0.03, 0.95, 0.7, 2.7, 2), side, 0, 0.026, 0.02).add(ball(0.026, 0.62, 0.6, 2.9, 2), back, 0, 0.034, 0.02).add(ball(0.026, 0.9, 0.5, 2.6), belly, 0, 0.018, 0.02);
  b.add(ball(0.021, 1, 0.75, 1.7), side, 0, 0.035, 0.125).add(ball(0.018, 0.85, 0.7, 1.7), back, 0, 0.04, 0.124);
  b.add(new THREE.CylinderGeometry(0.002, 0.02, 0.24, 6, 8).rotateX(-Math.PI / 2 + 0.05).scale(1, 0.8, 1), back, 0, 0.018, -0.165);
  for (const s of [-1, 1]) {
    b.add(ball(0.0045, 1, 1, 1, 0), 0x0c0a08, s * 0.017, 0.044, 0.137);
    for (let i = 0; i < 5; i++) b.add(ball(0.0055, 0.5, 0.7, 1.2, 0), 0x2c2016, s * 0.0265, 0.032, 0.075 - i * 0.028); // tmavé skvrny na bocích
    for (const z of [0.07, -0.035]) b.add(new THREE.CylinderGeometry(0.005, 0.008, 0.052, 5), leg, s * 0.045, 0.021, z + 0.006, 0, 0, s * 1.15).add(ball(0.009, 1.3, 0.35, 1.5, 0), leg, s * 0.068, 0.006, z + 0.014);
  }
  return b.geometry();
}

export function createLizards(scene, rand = Math.random) {
  const basking = new Basking(rand);
  const views = basking.lizards.map((lizard, i) => {
    const pose = { value: new THREE.Vector4() }; // fáze, síla vlnění, otočení hlavy, ohnutí ocasu
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, envMapIntensity: 0.6, flatShading: true });
    mat.onBeforeCompile = (s) => {
      s.uniforms.uPose = pose;
      s.vertexShader = 'uniform vec4 uPose;\n' + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
        float tail = max(0.0, 0.02 - position.z), limb = smoothstep(0.03, 0.06, abs(position.x));
        transformed.z += limb*0.024*uPose.y*sin(uPose.x + (position.x*(position.z - 0.02) > 0.0 ? 0.0 : 3.1416));
        transformed.x += uPose.y*sin(position.z*24.0 + uPose.x)*(0.01 + tail*0.16) + uPose.w*tail*tail*(1.0 - uPose.y);
        transformed.x += uPose.z*max(0.0, position.z - 0.085)*0.9;`);
    };
    const mesh = new THREE.Mesh(model(i === 0), mat);
    mesh.castShadow = mesh.receiveShadow = true; mesh.visible = false; mesh.rotation.order = 'YXZ';
    scene.add(mesh);
    return { lizard, mesh, pose };
  });
  const right = new THREE.Vector3(), ahead = new THREE.Vector3(), basis = new THREE.Matrix4();
  return {
    basking,
    update(dt, player, view) {
      basking.update(dt, player, view);
      for (const { lizard: l, mesh, pose } of views) {
        mesh.visible = !l.hidden && Math.hypot(l.pos.x - player.x, l.pos.z - player.z) < SEEN;
        if (!mesh.visible) continue;
        mesh.position.copy(l.pos); if (l.wall) { // hlavou nahoru, břichem ke stěně
          const n = l.wall.normal;
          ahead.set(0, 1, 0).addScaledVector(n, -n.y).normalize();
          mesh.quaternion.setFromRotationMatrix(basis.makeBasis(right.crossVectors(n, ahead), n, ahead));
        } else mesh.rotation.set(l.pitch, l.yaw, 0);
        mesh.scale.setScalar(l.fade);
        pose.value.set(l.phase, clamp(l.speed / DASH), l.look, l.bend);
      }
    },
  };
}
