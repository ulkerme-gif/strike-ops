// El bombaları: HE, flaş, sis — sekme fiziği ile
import * as THREE from 'three';
import { pointInBoxes, lineClear } from './physics.js';
import { buildWeapon } from './models.js';

const R = 0.06;

const r2 = v => Math.round(v * 100) / 100;

export class Grenades {
  constructor(G) { this.G = G; this.list = []; this.smokes = []; this.nextId = 1; }

  clear() {
    for (const g of this.list) this.G.scene.remove(g.mesh);
    this.list = []; this.smokes = [];
  }

  throw(owner, type, origin, vel) {
    const game = this.G.game;
    if (game.isClient) {
      // çok oyunculu: bombayı host fırlatır, herkese yayınlar
      this.G.net.send({ t: 'nade', ty: type, o: [r2(origin.x), r2(origin.y), r2(origin.z)], v: [r2(vel.x), r2(vel.y), r2(vel.z)] });
      return;
    }
    const id = this.nextId++;
    this.spawn(id, owner, type, origin, vel, false);
    if (game.isHost) this.G.net.emit({ e: 'nade', id, ty: type, o: [r2(origin.x), r2(origin.y), r2(origin.z)], v: [r2(vel.x), r2(vel.y), r2(vel.z)] });
  }

  spawn(id, owner, type, origin, vel, visual) {
    const mesh = buildWeapon(type);
    if (!mesh.userData.real) mesh.scale.setScalar(1.3);
    this.G.scene.add(mesh);
    this.list.push({ id, type, owner, pos: origin.clone(), vel: vel.clone(), t: 0, rest: 0, mesh, visual, spin: new THREE.Vector3(Math.random() * 10, Math.random() * 10, 0) });
  }

  // istemci: host'tan gelen bombayı sadece görsel olarak uçur
  throwVisual(id, type, o, v) {
    this.spawn(id, null, type, new THREE.Vector3(o[0], o[1], o[2]), new THREE.Vector3(v[0], v[1], v[2]), true);
  }
  detonateVisual(id, type, p) {
    const i = this.list.findIndex(g => g.id === id);
    if (i >= 0) { this.G.scene.remove(this.list[i].mesh); this.list.splice(i, 1); }
    this.fx(type, new THREE.Vector3(p[0], p[1], p[2]));
  }

  // patlamanın görsel/işitsel kısmı (herkes için)
  fx(type, p) {
    const G = this.G;
    if (type === 'he') {
      G.effects.explosion(p, false);
      G.audio.explosion(p, false);
      G.shake(p, 0.6, 12);
    } else if (type === 'flash') {
      G.audio.flashbang(p);
      G.effects.burst(p.x, p.y, p.z, 30, 0xffffff, 6, null, 2, 0.25);
      const L = G.effects.lights[0]; L.l.position.copy(p); L.l.intensity = 300; L.l.distance = 25; L.life = 0.12;
    } else if (type === 'smoke') {
      const dur = 17;
      G.effects.smoke(p, dur);
      G.audio.smoke(p);
      this.smokes.push({ pos: new THREE.Vector3(p.x, 1.4, p.z), r: 3.1, t: 0, dur });
    }
  }

  update(dt) {
    const boxes = this.G.world.boxes;
    for (let i = this.list.length - 1; i >= 0; i--) {
      const g = this.list[i];
      g.t += dt;
      const steps = 3, sdt = dt / steps;
      for (let s = 0; s < steps; s++) {
        g.vel.y -= 20 * sdt;
        let bounced = false;
        for (const ax of ['x', 'z', 'y']) {
          const old = g.pos[ax];
          g.pos[ax] += g.vel[ax] * sdt;
          if (pointInBoxes(boxes, g.pos.x, g.pos.y, g.pos.z, R) || (ax === 'y' && g.pos.y < R)) {
            g.pos[ax] = old;
            if (ax === 'y' && g.pos.y < R) g.pos.y = R;
            const sp = Math.abs(g.vel[ax]);
            g.vel[ax] *= -0.42;
            if (ax === 'y') { g.vel.x *= 0.72; g.vel.z *= 0.72; if (Math.abs(g.vel.y) < 1.2) g.vel.y = 0; }
            else { g.vel.y *= 0.9; }
            if (sp > 2) bounced = true;
          }
        }
        if (bounced) this.G.audio.bounce(g.pos);
      }
      const speed = g.vel.length();
      if (speed > 0.3) { g.mesh.rotation.x += g.spin.x * dt; g.mesh.rotation.y += g.spin.y * dt; }
      g.mesh.position.copy(g.pos);
      if (speed < 0.4) g.rest += dt; else g.rest = 0;
      let boom = false;
      if (g.visual) { if (g.t > 8) { this.G.scene.remove(g.mesh); this.list.splice(i, 1); } continue; }
      if (g.type === 'smoke') boom = g.rest > 0.5 || g.t > 3.5;
      else boom = g.t > 1.6;
      if (boom) {
        this.detonate(g);
        this.G.scene.remove(g.mesh);
        this.list.splice(i, 1);
      }
    }
    for (let i = this.smokes.length - 1; i >= 0; i--) {
      this.smokes[i].t += dt;
      if (this.smokes[i].t > this.smokes[i].dur) this.smokes.splice(i, 1);
    }
  }

  detonate(g) {
    const G = this.G, p = g.pos;
    this.fx(g.type, p);
    if (G.game.isHost) G.net.emit({ e: 'det', id: g.id, ty: g.type, p: [r2(p.x), r2(p.y), r2(p.z)] });
    if (g.type === 'he') {
      const radius = 9;
      for (const c of G.game.chars) {
        if (!c.alive) continue;
        if (c.team === g.owner.team && c !== g.owner) continue;
        const chest = new THREE.Vector3(c.pos.x, c.pos.y + 1.0, c.pos.z);
        const d = chest.distanceTo(p);
        if (d > radius) continue;
        if (!lineClear(G.world.boxes, new THREE.Vector3(p.x, p.y + 0.2, p.z), chest)) continue;
        const dmg = 98 * Math.pow(1 - d / radius, 1.4);
        if (dmg < 1) continue;
        c.applyDamage(dmg, 'chest', g.owner, 'he', 0.5, chest.clone().sub(p).normalize(), true);
      }
    } else if (g.type === 'flash') {
      for (const c of G.game.chars) {
        if (!c.alive) continue;
        const eye = c.eyePos();
        const d = eye.distanceTo(p);
        if (d > 32) continue;
        if (!lineClear(G.world.boxes, p, eye)) continue;
        if (this.smokeBlocks(p, eye)) continue;
        const to = p.clone().sub(eye).normalize();
        const fwd = c.forward();
        const dot = fwd.dot(to);
        const face = dot > 0.6 ? 1 : dot > 0.1 ? 0.7 : dot > -0.4 ? 0.35 : 0.12;
        const dur = 4.6 * face * Math.max(0.15, 1 - d / 34);
        c.flashed(dur);
      }
    }
  }

  // Sis, a-b görüş çizgisini kesiyor mu?
  smokeBlocks(a, b) {
    for (const s of this.smokes) {
      if (s.t < 1.0 || s.t > s.dur - 1.2) continue;
      const c = s.pos;
      const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z;
      const L2 = dx * dx + dy * dy + dz * dz || 1e-6;
      let t = ((c.x - a.x) * dx + (c.y - a.y) * dy + (c.z - a.z) * dz) / L2;
      t = Math.max(0, Math.min(1, t));
      const px = a.x + dx * t - c.x, py = (a.y + dy * t - c.y) * 0.7, pz = a.z + dz * t - c.z;
      if (px * px + py * py + pz * pz < s.r * s.r * 0.8) return true;
    }
    return false;
  }
}
