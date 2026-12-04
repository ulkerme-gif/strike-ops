// Görsel efektler: iz mermileri, mermi delikleri, parçacıklar, namlu alevi, patlama, sis
import * as THREE from 'three';
import * as TX from './textures.js';

const MAX_P = 600;

export class Effects {
  constructor(scene) {
    this.scene = scene;
    // --- iz mermileri ---
    this.tracers = [];
    const tm = new THREE.LineBasicMaterial({ color: 0xffe2a0, transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false });
    for (let i = 0; i < 40; i++) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 0, 0, 0], 3));
      const l = new THREE.Line(g, tm.clone());
      l.visible = false; l.frustumCulled = false;
      scene.add(l);
      this.tracers.push({ line: l, life: 0 });
    }
    this.tIdx = 0;
    // --- mermi delikleri ---
    this.decals = [];
    const dm = new THREE.MeshBasicMaterial({ map: TX.bulletHoleTexture(), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, fog: true });
    const dg = new THREE.PlaneGeometry(0.13, 0.13);
    for (let i = 0; i < 160; i++) {
      const m = new THREE.Mesh(dg, dm);
      m.visible = false; scene.add(m);
      this.decals.push(m);
    }
    this.dIdx = 0;
    // --- parçacıklar ---
    const pg = new THREE.BufferGeometry();
    this.pPos = new Float32Array(MAX_P * 3);
    this.pCol = new Float32Array(MAX_P * 3);
    pg.setAttribute('position', new THREE.BufferAttribute(this.pPos, 3));
    pg.setAttribute('color', new THREE.BufferAttribute(this.pCol, 3));
    this.points = new THREE.Points(pg, new THREE.PointsMaterial({ size: 0.09, vertexColors: true, map: TX.softTexture(), transparent: true, depthWrite: false, sizeAttenuation: true }));
    this.points.frustumCulled = false;
    scene.add(this.points);
    this.parts = [];
    for (let i = 0; i < MAX_P; i++) { this.parts.push({ life: 0, x: 0, y: -999, z: 0, vx: 0, vy: 0, vz: 0, g: 9 }); this.pPos[i * 3 + 1] = -999; }
    this.pIdx = 0;
    // --- namlu alevi (dünya) ---
    const ft = TX.flashTexture();
    this.flashes = [];
    for (let i = 0; i < 8; i++) {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: ft, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
      s.visible = false; scene.add(s);
      this.flashes.push({ s, life: 0 });
    }
    this.fIdx = 0;
    this.lights = [];
    for (let i = 0; i < 2; i++) {
      const l = new THREE.PointLight(0xffb060, 0, 8, 2);
      scene.add(l);
      this.lights.push({ l, life: 0 });
    }
    this.lIdx = 0;
    // --- patlamalar / sis ---
    this.booms = [];
    this.smokes = [];
    this.smokeTex = TX.smokeTexture();
    this.soft = TX.softTexture('rgba(255,200,120,1)', 'rgba(255,120,30,0)');
  }

  clear() {
    for (const t of this.tracers) { t.life = 0; t.line.visible = false; }
    for (const d of this.decals) d.visible = false;
    for (const p of this.parts) { p.life = 0; }
    for (const b of this.booms) this.scene.remove(b.s);
    this.booms = [];
    for (const s of this.smokes) for (const sp of s.sprites) this.scene.remove(sp);
    this.smokes = [];
  }

  tracer(a, b) {
    const t = this.tracers[this.tIdx++ % this.tracers.length];
    const p = t.line.geometry.attributes.position;
    // iz mermisinin yalnızca bir parçasını göster (hızlı mermi hissi)
    const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z;
    const s = 0.15 + Math.random() * 0.25;
    p.setXYZ(0, a.x + dx * s, a.y + dy * s, a.z + dz * s);
    p.setXYZ(1, b.x, b.y, b.z);
    p.needsUpdate = true;
    t.line.visible = true; t.life = 0.05;
    t.line.material.opacity = 0.75;
  }

  decal(x, y, z, nx, ny, nz) {
    const m = this.decals[this.dIdx++ % this.decals.length];
    m.position.set(x + nx * 0.01, y + ny * 0.01, z + nz * 0.01);
    m.lookAt(x + nx, y + ny, z + nz);
    m.rotateZ(Math.random() * 6.28);
    m.visible = true;
  }

  burst(x, y, z, n, color, speed, up, g = 9, life = 0.5, spread = 1) {
    const c = new THREE.Color(color);
    for (let i = 0; i < n; i++) {
      const k = this.pIdx++ % MAX_P;
      const p = this.parts[k];
      p.x = x; p.y = y; p.z = z;
      p.vx = (Math.random() - 0.5) * speed * spread + (up ? up.x * speed : 0);
      p.vy = (Math.random() - 0.5) * speed * spread + (up ? up.y * speed : 0) + speed * 0.3;
      p.vz = (Math.random() - 0.5) * speed * spread + (up ? up.z * speed : 0);
      p.g = g; p.life = life * (0.6 + Math.random() * 0.6);
      const v = 0.8 + Math.random() * 0.3;
      this.pCol[k * 3] = c.r * v; this.pCol[k * 3 + 1] = c.g * v; this.pCol[k * 3 + 2] = c.b * v;
    }
    this.points.geometry.attributes.color.needsUpdate = true;
  }

  impact(hit) {
    this.decal(hit.x, hit.y, hit.z, hit.nx, hit.ny, hit.nz);
    const n = { x: hit.nx, y: hit.ny, z: hit.nz };
    this.burst(hit.x, hit.y, hit.z, 7, 0xc8ac80, 2.5, n, 6, 0.45);
    this.burst(hit.x, hit.y, hit.z, 2, 0xfff0b0, 4, n, 12, 0.12);
  }

  blood(p, dir) {
    this.burst(p.x, p.y, p.z, 12, 0x8a0d0d, 2.2, { x: dir.x * 0.6, y: 0.2, z: dir.z * 0.6 }, 9, 0.5);
  }

  muzzle(pos, big = false) {
    const f = this.flashes[this.fIdx++ % this.flashes.length];
    f.s.position.copy(pos);
    const sc = (big ? 0.7 : 0.45) * (0.8 + Math.random() * 0.4);
    f.s.scale.set(sc, sc, sc);
    f.s.material.rotation = Math.random() * 6.28;
    f.s.visible = true; f.life = 0.045;
    const L = this.lights[this.lIdx++ % this.lights.length];
    L.l.position.copy(pos); L.l.intensity = big ? 18 : 10; L.life = 0.05;
  }

  explosion(pos, big) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.soft, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
    s.position.copy(pos); s.position.y += 0.5;
    this.scene.add(s);
    this.booms.push({ s, t: 0, big });
    const n = big ? 160 : 70;
    this.burst(pos.x, pos.y + 0.3, pos.z, n, 0xffa040, big ? 14 : 9, null, 4, 0.7);
    this.burst(pos.x, pos.y + 0.3, pos.z, n / 2, 0x555048, big ? 8 : 5, null, -1, 1.6);
    const L = this.lights[this.lIdx++ % this.lights.length];
    L.l.position.copy(pos).setY(pos.y + 1); L.l.intensity = big ? 400 : 120; L.l.distance = big ? 40 : 15; L.life = big ? 0.4 : 0.2;
  }

  smoke(pos, duration) {
    const sprites = [];
    for (let i = 0; i < 34; i++) {
      const m = new THREE.SpriteMaterial({ map: this.smokeTex, color: 0xb9b6b0, transparent: true, opacity: 0, depthWrite: false });
      const s = new THREE.Sprite(m);
      const a = Math.random() * 6.28, r = Math.random() * 2.4, h = Math.random() * 2.6;
      s.userData = { tx: pos.x + Math.cos(a) * r, ty: 0.9 + h, tz: pos.z + Math.sin(a) * r, size: 3.4 + Math.random() * 2 };
      s.position.copy(pos);
      s.scale.setScalar(0.5);
      this.scene.add(s);
      sprites.push(s);
    }
    this.smokes.push({ sprites, t: 0, dur: duration });
  }

  update(dt) {
    for (const t of this.tracers) if (t.life > 0) {
      t.life -= dt;
      t.line.material.opacity = Math.max(0, t.life / 0.05) * 0.75;
      if (t.life <= 0) t.line.visible = false;
    }
    for (const f of this.flashes) if (f.life > 0) { f.life -= dt; if (f.life <= 0) f.s.visible = false; }
    for (const L of this.lights) if (L.life > 0) { L.life -= dt; if (L.life <= 0) { L.l.intensity = 0; L.l.distance = 8; } else L.l.intensity *= 0.8; }
    let any = false;
    for (let i = 0; i < MAX_P; i++) {
      const p = this.parts[i];
      if (p.life <= 0) { if (this.pPos[i * 3 + 1] !== -999) { this.pPos[i * 3 + 1] = -999; any = true; } continue; }
      p.life -= dt;
      p.vy -= p.g * dt;
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      if (p.y < 0.02) { p.y = 0.02; p.vy *= -0.2; p.vx *= 0.6; p.vz *= 0.6; }
      this.pPos[i * 3] = p.x; this.pPos[i * 3 + 1] = p.life > 0 ? p.y : -999; this.pPos[i * 3 + 2] = p.z;
      any = true;
    }
    if (any) this.points.geometry.attributes.position.needsUpdate = true;
    for (let i = this.booms.length - 1; i >= 0; i--) {
      const b = this.booms[i];
      b.t += dt;
      const k = b.t / (b.big ? 0.6 : 0.35);
      const sc = (b.big ? 14 : 6) * Math.min(1, k * 2.5);
      b.s.scale.set(sc, sc, sc);
      b.s.material.opacity = Math.max(0, 1 - k);
      if (k >= 1) { this.scene.remove(b.s); b.s.material.dispose(); this.booms.splice(i, 1); }
    }
    for (let i = this.smokes.length - 1; i >= 0; i--) {
      const S = this.smokes[i];
      S.t += dt;
      const grow = Math.min(1, S.t / 1.6);
      const fade = Math.min(1, Math.max(0, (S.dur - S.t) / 2.5));
      for (const s of S.sprites) {
        const u = s.userData;
        s.position.x += (u.tx - s.position.x) * Math.min(1, dt * 2.5);
        s.position.y += (u.ty - s.position.y) * Math.min(1, dt * 2.5);
        s.position.z += (u.tz - s.position.z) * Math.min(1, dt * 2.5);
        s.scale.setScalar(u.size * (0.3 + grow * 0.7));
        s.material.opacity = 0.96 * grow * fade;
        s.material.rotation += dt * 0.05;
      }
      if (S.t >= S.dur) { for (const s of S.sprites) { this.scene.remove(s); s.material.dispose(); } this.smokes.splice(i, 1); }
    }
  }
}
