import * as THREE from 'three';
import { TOWN, LOOKOUT, CASTLE, VIADUCT, START, RUIN, WINDMILL, FOOTPATHS } from './terrain.js';
import { MILL } from './pond.js';
import { groundAt } from './solids.js';
import { sfx } from './audio.js';

const ACCENT = '#ffcf5a';
/** Které body pěšiny už hráč prošel. Objevená je, když projde většinu. */
export class PathFinder {
  constructor(paths) { this.paths = paths.map((pts) => ({ pts, seen: new Set(), found: false })); }
  /** Vrátí body pěšiny, kterou hráč právě objevil, jinak null. */
  visit(x, z) {
    for (const path of this.paths) {
      if (path.found) continue;
      path.pts.forEach((p, i) => { if (Math.abs(p.x - x) < 5 && Math.abs(p.z - z) < 5) path.seen.add(i); });
      if (path.seen.size >= path.pts.length * 0.7) { path.found = true; return path.pts; }
    }
    return null;
  }
}
export class Missions {
  constructor(scene, hud) {
    this.scene = scene; this.hud = hud; this.time = 0; this.count = 0;
    this.done = [false, false, false]; this.all = false;
    this.drop = { x: TOWN.x + 6, z: TOWN.z + 6 }; this.view = { x: LOOKOUT.x - 7, z: LOOKOUT.z };
    this.places = [{ x: RUIN.x, z: RUIN.z, r: 6, up: RUIN.y + 9, title: 'Zřícenina nalezena', sub: 'Oknem je vidět až na hrad' },
      { ...MILL, r: 14, title: 'Vodní mlýn nalezen', sub: 'Kolo se pořád točí' }, { ...WINDMILL, r: 13, title: 'Větrný mlýn nalezen', sub: 'Mele, i když skoro nefouká' }];
    this.finder = new PathFinder(FOOTPATHS.slice(1)); // první je jen odbočka k věži
    this.beams = [this.beam(this.drop, 0xffb03a, 3), this.beam(this.view, 0x9fe0ff, 2.6)];
    const gm = new THREE.MeshStandardMaterial({ color: 0xffd27a, metalness: 0.8, roughness: 0.3, emissive: 0xff9a20, emissiveIntensity: 0.7 });
    const shape = new THREE.Shape();
    for (let i = 0; i < 32; i++) { const a = (i / 32) * 6.2832, r = i % 4 < 2 ? 0.5 : 0.38; shape[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r); }
    shape.holes.push(new THREE.Path().absarc(0, 0, 0.16, 0, 6.2832, true));
    const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.14, bevelEnabled: false }).center();
    // les, louka, viadukt, střecha na náměstí, hradní nádvoří
    this.parts = [[START.x - 34, START.z - 26], [70, 128], [VIADUCT.x, -120], [TOWN.x + 16.6, TOWN.z + 34], [CASTLE.x + 3, CASTLE.z + 10]].map(([x, z]) => {
      const m = new THREE.Mesh(geo, gm); m.position.set(x, groundAt(x, z) + 1.3, z); m.castShadow = true; scene.add(m);
      return { x, z, y: m.position.y, m, got: false };
    });
  }
  beam(p, color, r) {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 46, 28, 1, true), new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { c: { value: new THREE.Color(color) } },
      vertexShader: 'varying float h; varying float e; void main(){ h = uv.y; vec3 v = normalize((modelViewMatrix*vec4(position,1.0)).xyz); e = abs(dot(normalize(normalMatrix*normal), v)); gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
      fragmentShader: 'varying float h; varying float e; uniform vec3 c; void main(){ gl_FragColor = vec4(c, pow(1.0-h,2.5)*e*e*0.38); }',
    }));
    p.y = groundAt(p.x, p.z); m.position.set(p.x, p.y + 23, p.z); this.scene.add(m); return m;
  }
  finish(i, title, sub) {
    this.done[i] = true; if (this.beams[i]) this.beams[i].visible = false;
    sfx.done(); this.hud.toast(title, sub, 4.5);
  }
  update(pl, dt) {
    this.time += dt;
    const p = pl.pos, dist = (q) => Math.hypot(q.x - p.x, q.z - p.z);
    if (!this.done[0] && dist(this.drop) < 3.4 && p.y < this.drop.y + 4) {
      const t = Math.round(this.time);
      this.finish(0, 'Zásilka doručena', `Čas ${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`);
    }
    if (!this.done[1] && dist(this.view) < 3 && Math.abs(p.y - this.view.y) < 1.5) this.finish(1, 'Vyhlídka nalezena', 'Na severu je vidět Ještěd');
    for (const q of this.parts) {
      if (q.got) continue;
      q.m.rotation.y += dt * 1.8; q.m.position.y = q.y + Math.sin(this.time * 2 + q.x) * 0.15;
      if (dist(q) < 2 && Math.abs(p.y + 1 - q.y) < 2.4) {
        q.got = true; q.m.visible = false; this.count++;
        if (this.count === this.parts.length) this.finish(2, 'Materiál je kompletní', 'Dílna může začít stavět');
        else { sfx.pickup(); this.hud.toast(`Materiál ${this.count}/5`, '', 1.6); }
      }
    }
    for (const q of this.places) if (!q.found && dist(q) < q.r && p.y > (q.up ?? -1e9)) { q.found = true; sfx.done(); this.hud.toast(q.title, q.sub, 4); }
    const path = this.finder.visit(p.x, p.z);
    if (path) { sfx.pickup(); this.hud.drawFootpath(path); this.hud.toast('Pěšina objevena', 'Najdeš ji na mapě', 2.6); }
    if (!this.all && this.done.every(Boolean)) { this.all = true; setTimeout(() => this.hud.toast('Všechno hotovo!', 'Zkus to s jinou postavou', 6), 4800); }
    this.hud.missions([
      { text: this.done[0] ? 'Zásilka je v městečku' : 'Doruč zásilku na náměstí', done: this.done[0], dist: dist(this.drop) },
      { text: this.done[1] ? 'Vyhlídka nalezena' : 'Najdi vyhlídku na Ještěd', done: this.done[1], dist: dist(this.view) },
      { text: `Nasbírej materiál (${this.count}/5)`, done: this.done[2] },
    ]);
  }
  markers() {
    return [!this.done[0] && { ...this.drop, color: ACCENT, main: true }, !this.done[1] && { ...this.view, color: '#9fe0ff', main: true },
      ...this.parts.filter((q) => !q.got).map((q) => ({ x: q.x, z: q.z, color: '#ff9d3c' }))].filter(Boolean);
  }
}
