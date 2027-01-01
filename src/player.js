import * as THREE from 'three';
import { clamp, damp, lerp, angleDiff, noise } from './utils.js';
import { ceilingAt, groundAt, collide } from './solids.js';
import { heightAt, grassAt, pathDist, START, HALF, screeAt } from './terrain.js';
import { waterAt } from './water.js';
import { CHARACTERS, createCharacter } from './characters.js';

/** Kolik místa nad chodidly postava potřebuje, než se zarazí o strop. */
const HEADROOM = 2.05;
const TAP = 0.15, GRAVITY = 23, PERFECT_AFTER = 0.2, PERFECT_BEFORE = 0.14;

// Odraz od překážky: svislá rychlost za každý metr výšky a m/s jízdy.
const KICK = { jednokolka: 0.5, boty: 0.3 }, MAX_KICK = 5;
// O kolik zpomalí suť. Balvany nad ní ne.
const SCREE_DRAG = { jednokolka: 0.5, boty: 0.22 };
const SPRING_DELAY = 0.09, MIN_IMPACT = 12, MAX_BOUNCE_HEIGHT = 1.5;

export class Player {
  constructor(scene, events, { advancedJumps = false, pace = 1 } = {}) {
    this.advancedJumps = advancedJumps;
    this.pace = pace; // násobek rychlosti obou postav
    this.scene = scene; this.events = events;
    this.pos = new THREE.Vector3(START.x, heightAt(START.x, START.z), START.z);
    this.vel = new THREE.Vector3();
    this.yaw = -Math.PI / 2; // kouká na západ
    this.models = {}; this.time = 0;
    this.resetMotion();
    this.energy = 100; this.wading = 0; this.wet = false;
    this.setCharacter('kobylka');
  }
  resetMotion() {
    this.vel.set(0, 0, 0);
    this.resetBounce();
    this.lift = this.stepUp = this.rubble = 0;
    Object.assign(this, { grounded: true, charge: 0, held: false, pressTime: 0, landingSpeed: 0, sinceLand: 9, sinceRelease: 9, airTime: 0, combo: 0, boost: 0, impact: 0, turn: 0, gliding: false, diving: false });
  }
  resetBounce() {
    this.bounceSpeed = 0;
    this.bouncing = false;
    this.landedGliding = false;
  }
  setCharacter(id) {
    this.resetBounce();
    if (this.model) this.scene.remove(this.model.root);
    this.id = id; this.def = CHARACTERS[id];
    this.model = this.models[id] ??= createCharacter(id);
    this.scene.add(this.model.root);
    this.held = false; this.sinceRelease = this.sinceLand = 9;
    this.charge = 0; this.gliding = this.diving = false;
  }
  respawn(x, z) { this.pos.set(x, groundAt(x, z), z); this.resetMotion(); }
  /** Zastaví postavu na zemi pod sebou. */
  settle() { this.pos.y = groundAt(this.pos.x, this.pos.z, this.pos.y); this.resetMotion(); }
  get speed() { return Math.hypot(this.vel.x, this.vel.z); }

  // Události tlačítka zpracujeme i při stisku a puštění mezi dvěma snímky.
  setJump(held, now = this.time) {
    if (held === this.held) return;
    this.held = held;
    if (held) {
      this.bounceSpeed = 0;
      this.landedGliding = false;
      this.pressTime = now;
      this.sinceRelease = 9;
      if (this.grounded && this.id === 'vcela') this.jump(false, 1);
      return;
    }
    if (this.id !== 'kobylka') return;
    if (this.landedGliding) {
      this.landedGliding = false;
      return;
    }
    if (this.grounded) {
      this.jump(this.advancedJumps && this.sinceLand < PERFECT_AFTER && this.airTime > 0.35, this.charge, this.sinceLand / PERFECT_AFTER);
      return;
    }
    this.gliding = false;
    if (!this.advancedJumps) return;
    this.sinceRelease = 0;
    if (!this.diving && now <= this.pressTime + TAP) {
      this.diving = true;
      this.vel.y = Math.min(this.vel.y, -17);
    }
  }

  jump(perfect, charge, timingError = 0) {
    this.resetBounce();
    const d = this.def;
    let v = lerp(d.jumpMin, d.jumpMax, charge);
    if (perfect) {
      this.combo = Math.min(5, this.combo + 1);
      this.boost = Math.min(9, this.boost + 2);
      // Čím blíž dotyku se zemí, tím víc energie pružiny vrátí.
      const rebound = clamp(this.landingSpeed / 40) * (1 - clamp(timingError));
      v = d.jumpMax * (1 + 0.055 * this.combo + 0.28 * rebound);
      this.energy = Math.min(100, this.energy + 12);
    } else this.combo = 0;
    // Odraz se přičítá ke stoupání, jinak by skok za běhu do kopce skončil ve svahu.
    const rise = this.speed > 1 ? clamp(this.slopeAlong(this.vel.x / this.speed, this.vel.z / this.speed) * this.speed, 0, 5) : 0;
    this.vel.y = v + rise; this.grounded = false; this.airTime = 0; this.charge = 0; this.sinceRelease = 9;
    this.events.jump(perfect, this.combo, v);
  }

  /** Sklon terénu ve směru (dx, dz). Na střechách a kamenech je nulový. */
  slopeAlong(dx, dz) {
    const { x, y, z } = this.pos;
    if (this.grounded && y > heightAt(x, z) + 0.3) return 0;
    return (heightAt(x + dx * 0.6, z + dz * 0.6) - heightAt(x - dx * 0.6, z - dz * 0.6)) / 1.2;
  }

  /** Jak moc stojí v drobné suti (0–1). Na balvanu a ve vzduchu nula. */
  onScree() {
    const { x, y, z } = this.pos;
    return this.grounded && y <= heightAt(x, z) + 0.3 ? screeAt(x, z) : 0;
  }

  /** input: { x, z (směr ve světě, délka 0–1), sprint, jump } */
  update(input, dt) {
    const d = this.def, p = this.pos, v = this.vel, wheel = d.vehicle === 'jednokolka';
    this.setJump(input.jump, input.now);
    this.time += dt;
    this.sinceLand += dt; this.sinceRelease += dt;
    this.impact = Math.max(0, this.impact - dt * 4);

    // --- vodorovný pohyb ---
    const mag = Math.min(1, Math.hypot(input.x, input.z)), onPath = pathDist(p.x, p.z) < 3.2 || heightAt(p.x, p.z) < p.y - 0.5;
    const sprint = input.sprint && mag > 0.1 && this.energy > 1;
    if (sprint && this.grounded) this.energy -= (wheel ? 17 : 10) * dt;
    else if (this.grounded) this.energy += (wheel && onPath && this.speed > 5 ? 26 : 13) * dt;
    let slope = 0;
    let top = (sprint ? d.sprint : d.speed) * this.pace + this.boost;
    if (this.grounded) {
      this.boost = Math.max(0, this.boost - dt * (this.sinceLand > 0.4 ? 9 : 1));
      if (wheel && !onPath) top *= 0.72;
      if (this.id === 'kobylka' && p.y <= heightAt(p.x, p.z) + 0.5) {
        top *= 1 - 0.12 * grassAt(p.x, p.z);
      }
      top *= 1 - SCREE_DRAG[d.vehicle] * this.onScree();
      if (!wheel && this.held) top *= 1 - this.charge * 0.35;
      const sp = this.speed;
      if (sp > 1) {
        const nx = v.x / sp, nz = v.z / sp;
        slope = heightAt(p.x + nx, p.z + nz) - heightAt(p.x, p.z);
        // Motor kola do kopce táhne, chůze v botách ztrácí. Prudký svah se lépe skáče.
        const loss = slope > 0 ? (wheel ? 0.45 : 0.9) : wheel ? 0.75 : 0.45;
        top *= clamp(1 - slope * loss, 0.3, 1.25);
      }
    }
    // rybníkem i kašnou se dá brodit, čím hlouběji, tím pomaleji
    const water = waterAt(p.x, p.z, p.y);
    this.wading = water ? Math.min(water.depth, water.level - p.y) : 0;
    if (this.grounded && this.wading > 0) top *= Math.max(0.55, 1 - this.wading * 0.42);
    if (this.wading > 0 !== this.wet) {
      this.wet = this.wading > 0;
      // Síla je rychlost pádu ze vzduchu, při vjetí nebo vběhnutí po břehu nula.
      // V mělčině je postava na dně dřív, než se pozná voda, proto platí i právě skončený dopad.
      const landed = this.grounded && this.sinceLand <= dt, fell = (!this.grounded || landed) && this.airTime > 0.15;
      if (this.wet) this.events.splash?.(fell ? Math.max(0, landed ? this.landingSpeed : -v.y) : 0, { x: p.x, y: water.level, z: p.z });
    }
    if (this.gliding) top += 3;
    if (wheel && this.grounded && mag === 0) {
      // Volný dojezd bez plynu. Valivý odpor a odpor vzduchu působí proti směru jízdy.
      const speed = this.speed;
      const drag = (onPath ? 2.4 : 4.5) + 0.006 * speed * speed;
      const deceleration = Math.max(0.8, drag + 7.5 * slope);
      const remaining = speed > 0 ? Math.max(0, 1 - deceleration * dt / speed) : 0;
      v.x *= remaining;
      v.z *= remaining;
    } else {
      const k = this.grounded ? (mag > 0.05 ? d.accel : 7) : mag > 0.05 ? 1.6 : 0.15;
      v.x = damp(v.x, input.x * top, k, dt);
      v.z = damp(v.z, input.z * top, k, dt);
    }

    const sp = this.speed;
    if (sp > 0.6) {
      const want = Math.atan2(v.x, v.z), diff = angleDiff(this.yaw, want);
      this.yaw += diff * (1 - Math.exp(-(wheel ? 9 : 12) * dt));
      const steer = mag > 0.1 ? angleDiff(want, Math.atan2(input.x, input.z)) : 0;
      this.turn = damp(this.turn, clamp(-steer * 1.1, -1, 1) * clamp(sp / 8), 7, dt);
    } else this.turn = damp(this.turn, 0, 7, dt);

    // --- odraz ---
    if (this.grounded) {
      if (this.sinceLand > 0.6 && !this.held) this.combo = 0;
      if (!wheel && this.held && !this.landedGliding) this.charge = Math.min(1, this.charge + dt / 0.55);
      // Nejprve stlačení bot, potom jediný odskok bez bonusu ke skoku či rychlosti.
      if (this.bounceSpeed && this.sinceLand >= SPRING_DELAY) {
        v.y = this.bounceSpeed;
        this.bounceSpeed = 0;
        this.bouncing = true;
        this.grounded = false;
        this.airTime = 0;
        if (!(this.wading > 0)) this.events.step?.(0.85);
      }
    }

    // --- svislý pohyb ---
    this.gliding = false;
    if (!this.grounded) {
      this.airTime += dt;
      v.y -= GRAVITY * dt;
      if (this.diving) v.y -= 48 * dt;
      else if (this.held && (!this.advancedJumps || (input.now ?? this.time) > this.pressTime + TAP) && this.id === 'kobylka' && v.y < 0 && this.energy > 0 && this.airTime > 0.2) {
        this.gliding = true; this.energy -= 15 * dt; v.y = Math.max(v.y, damp(v.y, -2.6, 9, dt));
      }
      v.y = Math.max(v.y, -48);
    }
    const prevY = p.y, prevGround = heightAt(p.x, p.z);
    p.x += v.x * dt; p.z += v.z * dt;
    p.x = clamp(p.x, -HALF + 14, HALF - 14); p.z = clamp(p.z, -HALF + 14, HALF - 14);

    const hit = collide(p, 0.36);
    if (hit) {
      if (hit.barricade && this.diving) this.events.smash(hit);
      else {
        const nx = p.x - hit.x, nz = p.z - hit.z, l = Math.hypot(nx, nz) || 1, dot = (v.x * nx + v.z * nz) / l;
        if (hit.r && dot < 0) { v.x -= (dot * nx) / l; v.z -= (dot * nz) / l; }
        else if (!hit.r) { const f = Math.exp(-6 * dt); v.x *= f; v.z *= f; }
        this.boost *= 0.9;
      }
    }

    if (this.grounded) {
      const g = groundAt(p.x, p.z, p.y);
      const stick = 0.12 + sp * dt * (wheel && sp > 17 ? 0.55 : 1.1);
      // Kameny, kmeny a střechy: za hřebenem letí postava obloukem, místo aby kopírovala povrch.
      const solid = Math.max(g - heightAt(p.x, p.z), prevY - prevGround) > 0.05;
      const lift = this.lift - GRAVITY * dt, rise = g - prevY;
      if (solid && sp > 2 && (wheel || !this.held) && prevY + lift * dt > g + 0.005) {
        this.resetBounce(); this.grounded = false; this.airTime = 0; this.climb = this.lift = 0;
        v.y = lift; p.y = prevY + lift * dt;
      } else if (solid) {
        const kick = Math.max(0, lift) + Math.max(0, rise) * sp * (wheel ? KICK.jednokolka : KICK.boty);
        this.lift = Math.min(kick, MAX_KICK, Math.max(0, rise / dt)) + Math.min(0, rise / dt);
        if (rise > 0.1) this.stepUp += rise;
        this.climb = 0; p.y = g; v.y = 0;
      } else if (g < p.y - stick) { this.resetBounce(); this.grounded = false; this.airTime = 0; v.y = clamp(this.climb ?? 0, -10, 9); }
      else { this.climb = (g - prevY) / dt; this.lift = 0; p.y = g; v.y = 0; }
    } else {
      p.y += v.y * dt;
      const head = ceilingAt(p.x, p.z, prevY) - HEADROOM;
      if (p.y > head) { p.y = head; v.y = Math.min(0, v.y); }
      const g = groundAt(p.x, p.z, Math.max(prevY, p.y));
      // Ve stoupání stačí, když se svah zvedá rychleji než postava.
      const hill = heightAt(p.x, p.z), climb = g === hill ? Math.max(0, (hill - prevGround) / dt) : 0;
      if (p.y <= g && v.y <= climb) {
        const force = Math.max(0, -v.y), dive = this.diving;
        p.y = g; v.y = 0; this.climb = this.lift = 0; this.grounded = true; this.sinceLand = 0;
        this.landingSpeed = force;
        this.impact = clamp(force / 24);
        this.landedGliding = this.gliding && !this.advancedJumps;
        if (this.id === 'kobylka' && !this.advancedJumps && !this.bouncing && !this.held && force > MIN_IMPACT) {
          const height = Math.min(MAX_BOUNCE_HEIGHT, (force - MIN_IMPACT) * 0.13);
          this.bounceSpeed = Math.sqrt(2 * GRAVITY * height);
        }
        this.bouncing = false;
        this.diving = this.gliding = false;
        this.events.land(force, dive);
        if (!wheel && this.advancedJumps) {
          if (this.sinceRelease < PERFECT_BEFORE && this.airTime > 0.35) this.jump(true, 1, this.sinceRelease / PERFECT_BEFORE);
          else if (this.held) this.charge = clamp(force / 26, 0.15, 0.8);
        }
      }
    }
    this.energy = clamp(this.energy, 0, 100);
    this.animate(dt);
  }
  animate(dt) {
    const r = this.model.root;
    // Schod nahoru model dožene plynule.
    this.stepUp = damp(this.stepUp, 0, 20, dt);
    // Po suti model drncá z kamene na kámen, pohyb a kamera zůstanou klidné.
    this.rubble = damp(this.rubble, this.onScree() * (0.08 + 0.3 * noise(this.pos.x * 1.4, this.pos.z * 1.4)), 16, dt);
    r.position.copy(this.pos); r.position.y += this.rubble - this.stepUp; r.rotation.y = this.yaw;
    const s = Math.sin(this.yaw), c = Math.cos(this.yaw);
    const slope = this.slopeAlong(s, c), side = this.slopeAlong(c, -s);
    const footfall = this.model.update({ slope, side, speed: this.speed, grounded: this.grounded, bouncing: this.bouncing, charge: this.charge, vy: this.vel.y, gliding: this.gliding, diving: this.diving, turn: this.turn, impact: this.impact, time: this.time }, dt);
    if (footfall) this.events.step?.(footfall);
  }
}
