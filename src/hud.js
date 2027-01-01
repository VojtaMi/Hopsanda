import * as THREE from 'three';
import { BLOCKS } from './cragplan.js';
import { MOUTHS, RAIL, STATION } from './railplan.js';
import { THEATRE } from './theatreplan.js';
import { HALF, TOWN, CASTLE, LOOKOUT, colorAt, heightAt, normalAt, pathPoints, CASTLE_TRAIL, TRAILS, forestAt, VIADUCT, shore, RUIN, FARMS, SHELTER, LANES, PLAZA, STREETS, pavedStreet, WINDMILL, BROOK, SPRING_TRAIL } from './terrain.js';
import { TOWN_PLAN } from './town.js';
import { MILL } from './pond.js';
import { CHARACTERS } from './characters.js';
const $ = (s) => document.querySelector(s);
const MAP = 500;

export class Hud {
  constructor() {
    this.map = document.createElement('canvas'); this.map.width = this.map.height = MAP;
    this.painting = this.paintMap();
    this.painting.next(); // hrubá mapa je hned
    this.mini = $('#mini').getContext('2d'); this.big = $('#bigmap canvas').getContext('2d'); this.comp = $('#compass').getContext('2d');
    this.toastT = 0;
  }
  /** Kreslí podrobnou mapu dál, nejvýš ms milisekund. Celá trvá na slabém počítači skoro dvě vteřiny, proto vzniká po kouskách mezi snímky. */
  paint(ms = Infinity) {
    const end = performance.now() + ms;
    while (this.painting && performance.now() < end) if (this.painting.next().done) this.painting = null;
  }
  /** Nejdřív hrubá mapa, pak se po řádcích připraví podrobná a vymění ji. */
  *paintMap() {
    const g = this.map.getContext('2d');
    for (const size of [MAP / 4, MAP]) {
      const c = document.createElement('canvas'); c.width = c.height = size;
      for (const _ of this.paintLand(c.getContext('2d'), size)) if (size === MAP) yield;
      g.drawImage(c, 0, 0, MAP, MAP);
      this.paintPlaces(g);
      if (size < MAP) yield;
    }
  }
  *paintLand(g, size) {
    const img = g.createImageData(size, 1), col = new THREE.Color(), n = new THREE.Vector3();
    for (let j = 0; j < size; j++) {
      for (let i = 0; i < size; i++) {
        const x = (i / size) * 2 * HALF - HALF, z = (j / size) * 2 * HALF - HALF, h = heightAt(x, z);
        colorAt(x, z, h, col); normalAt(x, z, n);
        const l = (0.55 + 0.75 * (n.y - n.x * 0.9 - n.z * 0.5)) * (forestAt(x, z) > 0.5 ? 0.85 : 1.15), o = i * 4;
        if (shore(x, z) < 1.02) { img.data.set([88, 138, 164, 255], o); continue; }
        img.data[o] = Math.sqrt(col.r * l) * 255; img.data[o + 1] = Math.sqrt(col.g * l) * 255; img.data[o + 2] = Math.sqrt(col.b * l) * 255; img.data[o + 3] = 255;
      }
      g.putImageData(img, 0, j);
      yield;
    }
  }
  /** Cesty, voda a stavby. */
  paintPlaces(g) {
    const P = (x, z) => [((x + HALF) / (2 * HALF)) * MAP, ((z + HALF) / (2 * HALF)) * MAP];
    g.lineCap = 'round';
    { // trať mezi tunely: tmavá čára s bílými dílky
      const line = () => { g.beginPath(); for (const p of RAIL) if (p.s >= MOUTHS[0] && p.s <= MOUTHS[1]) g.lineTo(...P(p.x, p.z)); g.stroke(); };
      g.lineCap = 'butt'; g.strokeStyle = '#4a4340'; g.lineWidth = 2.2; line(); g.strokeStyle = '#f4ecd8'; g.lineWidth = 1.1; g.setLineDash([4, 4]); line(); g.setLineDash([]); g.lineCap = 'round';
    }
    g.strokeStyle = '#8b7a6a'; g.lineWidth = 3; g.beginPath(); g.moveTo(...P(VIADUCT.x, VIADUCT.z0)); g.lineTo(...P(VIADUCT.x, VIADUCT.z1)); g.stroke();
    for (const pts of pathPoints) { const trail = pts === pathPoints[CASTLE_TRAIL]; g.strokeStyle = trail ? '#c99a5c' : '#e9b765'; g.lineWidth = trail ? 1.1 : 2.2; g.beginPath(); pts.forEach((p) => g.lineTo(...P(p.x, p.z))); g.stroke(); }
    g.strokeStyle = '#d9b47c'; g.lineWidth = 1.4; for (const pts of [...LANES, ...STREETS.filter((s) => s.side).map((s) => s.pts)]) { g.beginPath(); pts.forEach((p) => g.lineTo(...P(p.x, p.z))); g.stroke(); }
    g.strokeStyle = '#a9a3a0'; for (const street of STREETS) { g.lineWidth = street.half * 0.8; g.beginPath(); street.pts.filter((p) => pavedStreet(street, p)).forEach((p) => g.lineTo(...P(p.x, p.z))); g.stroke(); }
    g.fillStyle = '#a9a3a0'; g.beginPath(); g.arc(...P(PLAZA.x, PLAZA.z), PLAZA.half * MAP / (2 * HALF), 0, 7); g.fill();
    g.fillStyle = '#a9a3a0'; g.fillRect(...P(TOWN.x - 36, TOWN.z - 29), 36, 29);
    g.strokeStyle = '#588aa4'; g.lineWidth = 1.4; g.beginPath(); BROOK.forEach((p) => g.lineTo(...P(p.x, p.z))); g.stroke();
    for (const { color, parts } of TRAILS) for (const pts of parts) for (const [style, width] of [['#f4ecd8', 3.4], [`#${color.toString(16).padStart(6, '0')}`, 1.9]]) {
      g.strokeStyle = style; g.lineWidth = width; g.beginPath(); pts.forEach((p) => g.lineTo(...P(p.x, p.z))); g.stroke();
    }
    for (const [style, width] of [['#f4ecd8', 2.2], ['#1c9440', 1.1]]) { g.strokeStyle = style; g.lineWidth = width; g.beginPath(); SPRING_TRAIL.forEach((p) => g.lineTo(...P(p.x, p.z))); g.stroke(); }
    g.fillStyle = '#d9785a'; g.strokeStyle = '#8a3f2c'; g.lineWidth = 0.4;
    for (const { x, z, rot, w, d } of [...TOWN_PLAN.houses, ...TOWN_PLAN.barns, ...TOWN_PLAN.passages]) { g.save(); g.translate(...P(x, z)); g.rotate(-rot); g.fillRect(-w / 4, -d / 4, w / 2, d / 2); g.strokeRect(-w / 4, -d / 4, w / 2, d / 2); g.restore(); }
    g.fillStyle = '#ddd2c0'; const [cx, cy] = P(CASTLE.x, CASTLE.z); g.fillRect(cx - 9, cy - 7, 18, 14); g.fillRect(cx - 2, cy - 13, 7, 9);
    const house = (x, z, wall, roof) => {
      const [u, v] = P(x, z);
      g.fillStyle = wall; g.fillRect(u - 3, v - 2, 6, 5); g.fillStyle = roof; g.beginPath(); g.moveTo(u - 4.5, v - 1.5); g.lineTo(u, v - 6); g.lineTo(u + 4.5, v - 1.5); g.fill();
    };
    { const [u, v] = P(WINDMILL.x, WINDMILL.z); g.fillStyle = '#e6d8bd'; g.fillRect(u - 2.5, v - 2, 5, 6); g.fillStyle = '#a5322a'; g.beginPath(); g.moveTo(u - 3.5, v - 2); g.lineTo(u, v - 6); g.lineTo(u + 3.5, v - 2); g.fill(); g.strokeStyle = '#fff6e0'; g.lineWidth = 1; g.beginPath(); g.moveTo(u - 5, v - 7); g.lineTo(u + 5, v + 2); g.moveTo(u + 5, v - 7); g.lineTo(u - 5, v + 2); g.stroke(); }
    g.fillStyle = '#b4b6b3'; for (const { x, z, rot, hw, hd } of BLOCKS) { const k = MAP / (2 * HALF); g.save(); g.translate(...P(x, z)); g.rotate(-rot); g.fillRect(-hw * k, -hd * k, 2 * hw * k, 2 * hd * k); g.restore(); }
    house(STATION.x - 8, (STATION.z0 + STATION.z1) / 2, '#b98a58', '#6b3a2c');
    house(MILL.x, MILL.z, '#e6d8bd', '#a04a30'); for (const f of FARMS) house(f.x, f.z, '#c99a68', '#8a3f2c');
    { const [u, v] = P(SHELTER.x, SHELTER.z); g.fillStyle = '#6b4226'; g.fillRect(u - 0.8, v - 3, 1.6, 6); g.beginPath(); g.moveTo(u - 5, v - 1); g.lineTo(u, v - 6); g.lineTo(u + 5, v - 1); g.fill(); }
    { const [u, v] = P(THEATRE.x, THEATRE.z); g.save(); g.translate(u, v); g.rotate(-THEATRE.rot); g.fillStyle = '#b4a98c'; g.beginPath(); g.arc(0, 0, 5, 0, Math.PI); g.fill(); g.strokeStyle = '#6b4226'; g.lineWidth = 1.2; for (const r of [7.5, 10]) { g.beginPath(); g.arc(0, 0, r, 0.6, Math.PI - 0.6); g.stroke(); } g.restore(); }
    const [rx, ry] = P(RUIN.x, RUIN.z); g.fillStyle = '#ddd2c0'; g.fillRect(rx - 4, ry - 6, 3, 10); g.fillRect(rx - 1, ry - 1, 6, 5); g.fillRect(rx + 3, ry - 3, 2, 3);
    g.fillStyle = '#c98f4e'; const [lx, ly] = P(LOOKOUT.x, LOOKOUT.z); g.beginPath(); g.moveTo(lx, ly - 8); g.lineTo(lx + 6, ly + 5); g.lineTo(lx - 6, ly + 5); g.fill();
  }
  /** Objevená pěšina se na mapě ukáže tečkovaně. */
  drawFootpath(pts) {
    this.paint(); // jinak by ji zbytek mapy překreslil
    const g = this.map.getContext('2d'), P = (v) => ((v + HALF) / (2 * HALF)) * MAP;
    g.save(); g.setLineDash([2, 3]); g.strokeStyle = '#f0dfb8'; g.lineWidth = 1.2;
    g.beginPath(); pts.forEach((p) => g.lineTo(P(p.x), P(p.z))); g.stroke(); g.restore();
  }
  character(id) {
    const c = CHARACTERS[id];
    document.documentElement.style.setProperty('--accent', c.color);
    $('#who').textContent = c.name;
    $('#other').setAttribute('href', id === 'vcela' ? '#draw-kobylka' : '#draw-vcela');
    document.querySelectorAll('[data-badge]').forEach((e) => e.toggleAttribute('hidden', e.dataset.badge !== id));
    this.jumpHint(c.vehicle === 'boty' ? 'Drž a pusť' : 'Přeskok');
    $('#spring').style.visibility = c.vehicle === 'boty' ? 'visible' : 'hidden';
    document.querySelectorAll('[data-char]').forEach((e) => e.classList.toggle('on', e.dataset.char === id));
  }
  jumpHint(text) { for (const e of document.querySelectorAll('.jumphint')) if (e.textContent !== text) e.textContent = text; }
  toast(t, sub = '', dur = 2.6) { $('#toast').innerHTML = ''; const b = document.createElement('b'), s = document.createElement('span'); b.textContent = t; s.textContent = sub; $('#toast').append(b, s); $('#toast').className = 'show'; this.toastT = dur; }
  combo(n) { const e = $('#combo'); e.textContent = n > 1 ? `Přesný odraz ×${n}` : 'Přesný odraz'; e.classList.remove('pop'); void e.offsetWidth; e.classList.add('pop'); }
  missions(list) {
    list.forEach((m, i) => { const e = $(`#m${i}`); e.classList.toggle('done', m.done); e.querySelector('p').textContent = m.text; e.querySelector('i').textContent = m.done ? '✓' : m.dist != null ? (m.dist < 1000 ? `${Math.round(m.dist)} m` : `${(m.dist / 1000).toFixed(1).replace('.', ',')} km`) : ''; });
  }
  /** at: kdo je na mapě, postava nebo volná kamera. */
  draw(player, camYaw, markers, dt, at = player) {
    if (this.toastT > 0 && (this.toastT -= dt) <= 0) $('#toast').className = '';
    $('#energy i').style.width = `${player.energy}%`; $('#spring i').style.width = `${(player.held && player.grounded ? player.charge : 0) * 100}%`;
    if (player.def.vehicle === 'boty') {
      const action = player.grounded
        ? (player.held ? 'Pusť pro odraz' : 'Drž pro odraz')
        : 'Drž pro plachtění';
      this.jumpHint(action);
    }
    $('#speed').textContent = Math.round(player.speed * 3.6);
    this.drawMap(this.mini, 190, 0.85, at, markers, true);
    if (!$('#bigmap').hidden) this.drawMap(this.big, 700, 1.4, at, markers, false);
    this.drawCompass(camYaw, at, markers);
  }
  /** Místo v krajině, na které ukazuje myš na velké mapě. */
  mapPoint(e) {
    const r = this.big.canvas.getBoundingClientRect();
    return { x: ((e.clientX - r.left) / r.width) * 2 * HALF - HALF, z: ((e.clientY - r.top) / r.height) * 2 * HALF - HALF };
  }
  drawMap(g, size, zoom, pl, markers, follow) {
    const s = follow ? zoom : size / MAP, px = ((pl.pos.x + HALF) / (2 * HALF)) * MAP, pz = ((pl.pos.z + HALF) / (2 * HALF)) * MAP;
    const ox = follow ? size / 2 - px * s : 0, oz = follow ? size / 2 - pz * s : 0;
    g.clearRect(0, 0, size, size); g.save();
    if (follow) { g.beginPath(); g.arc(size / 2, size / 2, size / 2, 0, 7); g.clip(); g.fillStyle = '#26301c'; g.fillRect(0, 0, size, size); }
    g.drawImage(this.map, ox, oz, MAP * s, MAP * s);
    for (const m of markers) {
      let x = ox + ((m.x + HALF) / (2 * HALF)) * MAP * s, y = oz + ((m.z + HALF) / (2 * HALF)) * MAP * s;
      if (follow && m.main) { const dx = x - size / 2, dy = y - size / 2, l = Math.hypot(dx, dy), R = size / 2 - 9; if (l > R) { x = size / 2 + (dx / l) * R; y = size / 2 + (dy / l) * R; } }
      g.fillStyle = m.color; g.strokeStyle = '#111'; g.lineWidth = 1.5; g.beginPath(); g.arc(x, y, m.main ? 6 : 4, 0, 7); g.fill(); g.stroke();
    }
    g.translate(ox + px * s, oz + pz * s); g.rotate(Math.PI - pl.yaw);
    g.fillStyle = '#fff'; g.strokeStyle = '#111'; g.beginPath(); g.moveTo(0, -10); g.lineTo(7, 8); g.lineTo(0, 4); g.lineTo(-7, 8); g.closePath(); g.fill(); g.stroke();
    g.restore();
  }
  drawCompass(yaw, pl, markers) {
    const g = this.comp, W = 420, span = Math.PI * 0.9; g.clearRect(0, 0, W, 44);
    const at = (a) => { const d = Math.atan2(Math.sin(a), Math.cos(a)); return Math.abs(d) < span / 2 ? W / 2 + (d / span) * W : null; };
    const head = Math.atan2(Math.sin(yaw), -Math.cos(yaw)); // 0 = sever, po směru hodin
    const names = ['S', 'SV', 'V', 'JV', 'J', 'JZ', 'Z', 'SZ'];
    g.textAlign = 'center'; g.fillStyle = '#fff';
    for (let i = 0; i < 48; i++) {
      const x = at((i / 48) * Math.PI * 2 - head); if (x == null) continue;
      g.globalAlpha = 1 - Math.abs(x / W - 0.5) * 1.7;
      if (i % 6 === 0) { g.font = `${i % 12 ? 14 : 18}px "PT Sans", "Noto Sans", sans-serif`; g.fillText(names[i / 6], x, 21); } else g.fillRect(x, i % 3 ? 14 : 11, 1, i % 3 ? 5 : 9);
    }
    for (const m of markers) { if (!m.main) continue; const x = at(Math.atan2(m.x - pl.pos.x, -(m.z - pl.pos.z)) - head); if (x == null) continue; g.globalAlpha = 1; g.fillStyle = m.color; g.beginPath(); g.moveTo(x, 28); g.lineTo(x + 6, 38); g.lineTo(x - 6, 38); g.fill(); }
    g.globalAlpha = 1;
  }
}
