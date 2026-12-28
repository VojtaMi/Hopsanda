import * as THREE from 'three';
import { START, heightAt, pathPoints } from './terrain.js';
import { sfx } from './audio.js';

const key = 'hopsanda.trial.v1';
const format = (seconds) => {
  const ticks = Math.round(seconds * 100);
  return Math.floor(ticks / 6000) + ':' + String(Math.floor(ticks / 100) % 60).padStart(2, '0') + ',' + String(ticks % 100).padStart(2, '0');
};

export class Trial {
  constructor(scene, hud, drop) {
    this.hud = hud;
    this.clock = document.querySelector('#clock');
    this.active = false;
    this.best = 0;
    try { this.best = Number(localStorage.getItem(key)) || 0; } catch { /* soukromé okno */ }
    document.querySelector('#best').textContent = this.best ? 'Osobní rekord ' + format(this.best) : 'Časovka · 9 bran až na náměstí';
    this.route = [43, 55, 66, 79, 94, 107, 124, 142].map(i => pathPoints[0][i]).concat(drop);
    this.gate = new THREE.Group();
    const gold = new THREE.MeshBasicMaterial({ color: 0xffcd48 });
    const post = new THREE.CylinderGeometry(0.085, 0.13, 8, 8);
    const flag = new THREE.BoxGeometry(1.25, 0.75, 0.07);
    const arrow = new THREE.BoxGeometry(1.65, 0.32, 0.16);
    for (const side of [-1, 1]) {
      const pole = new THREE.Mesh(post, gold);
      pole.position.set(side * 5, 2, 0);
      const pennant = new THREE.Mesh(flag, gold);
      pennant.position.set(side * 4.4, 5.6, 0);
      const wing = new THREE.Mesh(arrow, gold);
      wing.position.set(side * 0.62, 6, 0);
      wing.rotation.z = side * 0.6;
      this.gate.add(pole, pennant, wing);
    }
    this.gate.visible = false;
    scene.add(this.gate);
  }

  place() {
    const { x, z } = this.route[this.index];
    const prev = this.route[this.index - 1] ?? START;
    this.gate.position.set(x, heightAt(x, z), z);
    this.gate.rotation.y = Math.atan2(x - prev.x, z - prev.z);
    this.marker = { x, z, main: true, color: '#ffcf5a' };
  }

  toggle() {
    this.active = !this.active;
    this.gate.visible = this.active;
    this.clock.hidden = !this.active;
    document.body.classList.toggle('racing', this.active);
    document.querySelector('#racehint').textContent = this.active ? 'Ukončit časovku' : 'Start časovky';
    if (!this.active) return;
    this.index = this.time = 0;
    this.clock.innerHTML = '<small>Časovka</small><b></b><span></span>';
    this.place();
  }

  update(player, dt) {
    if (!this.active) return;
    if (this.time || player.speed || !player.grounded || player.held) this.time += dt;
    const distance = () => Math.hypot(this.marker.x - player.pos.x, this.marker.z - player.pos.z);
    // Průjezd se počítá i při přeplachtění nad bránou.
    const finish = this.index === this.route.length - 1;
    const atGate = finish
      ? distance() < 3.4 && player.pos.y < this.gate.position.y + 4
      : distance() <= 5;
    if (atGate && this.time) {
      if (++this.index === this.route.length) {
        this.toggle();
        const record = !this.best || this.time < this.best;
        if (record) {
          this.best = this.time;
          try { localStorage.setItem(key, String(this.best)); } catch { /* rekord zůstane v paměti */ }
        }
        sfx.done();
        this.hud.toast(record ? 'Osobní rekord!' : 'V cíli!', format(this.time) + '  ·  T pro další pokus', 6);
        return;
      }
      sfx.pickup();
      this.place();
    }
    this.clock.querySelector('b').textContent = format(this.time);
    const target = finish ? 'Přistaň na náměstí' : 'Brána ' + (this.index + 1) + '/' + this.route.length;
    this.clock.querySelector('span').textContent = this.time
      ? target + ' · ' + Math.round(distance()) + ' m · T ukončit'
      : 'Rozjeď se a projeď žlutými branami';
  }
}
