// Ağ karakterleri:
//  RemotePlayer — host'ta, uzaktaki bir insan oyuncuyu temsil eder (konumu oyuncudan gelir)
//  NetChar      — oyuncu cihazında, diğer herkesin (host, botlar, diğer oyuncular) yansıması
import * as THREE from 'three';
import { PHYS, WEAPONS } from './config.js';
import { Character } from './character.js';
import { angDiff } from './bots.js';

export class RemotePlayer extends Character {
  constructor(G, team, name, netId) {
    super(G, team, name);
    this.isRemote = true;
    this.netId = netId;
    this.spawnSeq = 0;
    this.useHeld = false;
    this.remoteWeapon = null;
    this.lastState = 0;
    this.disconnected = false;
    this.netPos = null;
  }
  weaponId() {
    if (this.remoteWeapon && this.alive) {
      const w = this.remoteWeapon;
      if (w === 'knife' || w === 'c4') return w;
      if (WEAPONS[w] && WEAPONS[w].slot === 'grenade') return w;
      if (this.inv.primary && this.inv.primary.id === w) return w;
      if (this.inv.secondary && this.inv.secondary.id === w) return w;
    }
    return super.weaponId();
  }
  applyState(m) {
    if (!this.netPos || this.netPos.distanceTo(this.pos) > 4) this.pos.set(m.p[0], m.p[1], m.p[2]);
    this.netPos = (this.netPos || new THREE.Vector3()).set(m.p[0], m.p[1], m.p[2]);
    this.vel.set(m.v[0], m.v[1], m.v[2]);
    this.yaw = m.y; this.pitch = m.pi;
    this.crouch = m.c; this.onGround = !!m.g;
    this.height = this.crouch > 0.5 ? PHYS.crouchHeight : PHYS.standHeight;
    this.remoteWeapon = m.w; this.scope = m.s || 0;
    this.useHeld = !!m.u;
    this.lastState = this.G.time;
  }
  update(dt) {
    const G = this.G, game = G.game;
    this.tagT = Math.max(0, this.tagT - dt);
    this.blind = Math.max(0, this.blind - dt);
    if (!this.alive) { this.updateModel(dt, true); this.netPos = null; return; }
    // ağdan gelen konuma yumuşak geçiş (+ kısa tahmin)
    if (this.netPos) {
      const ahead = Math.min(0.1, Math.max(0, G.time - this.lastState));
      const tx = this.netPos.x + this.vel.x * ahead, tz = this.netPos.z + this.vel.z * ahead;
      const k = Math.min(1, dt * 22);
      this.pos.x += (tx - this.pos.x) * k; this.pos.z += (tz - this.pos.z) * k;
      this.pos.y += (this.netPos.y - this.pos.y) * k;
    }
    // bomba kur / imha et (host kararı)
    if (this.useHeld && game.state === 'live') {
      const ok = this.hasBomb ? game.progressPlant(this, dt) : (this.team === 'CT' ? game.progressDefuse(this, dt) : false);
      if (!ok && this.action) game.cancelAction(this);
    } else if (this.action) game.cancelAction(this);
    // botlar ayak seslerini duysun
    const hs = Math.hypot(this.vel.x, this.vel.z);
    if (this.onGround && hs > 3.4 && this.crouch < 0.5) {
      this.stepDist += hs * dt;
      if (this.stepDist > 2.1) { this.stepDist = 0; G.soundEvent(this.pos, 'step', this.team, 11); if (G.camera.position.distanceTo(this.pos) < 28) G.audio.step(this.pos, 0.35); }
    }
    this.updateModel(dt, true);
  }
  onHurt(dmg, attacker, dir) {
    this.G.net && this.G.net.emitTo(this.netId, { e: 'hurt', a: attacker ? attacker.id : -1, d: dmg });
    void dir;
  }
  flashed(dur) {
    super.flashed(dur);
    this.G.net && this.G.net.emitTo(this.netId, { e: 'flash', d: +dur.toFixed(2) });
  }
}

export class NetChar extends Character {
  constructor(G, team, name, id) {
    super(G, team, name);
    this.id = id;
    this.isNet = true;
    this.buf = [];
    this.wid = team === 'T' ? 'glock' : 'usp';
  }
  weaponId() { return this.wid || 'knife'; }
  push(t, e) {
    this.buf.push({ t, x: e[1], y: e[2], z: e[3], yaw: e[4], pitch: e[5], crouch: e[6], vx: e[7], vz: e[8] });
    if (this.buf.length > 40) this.buf.shift();
  }
  snapTo() { // ışınlama (yeni raunt) — tamponu sıfırla
    this.buf.length = 0;
  }
  interp(rt) {
    const b = this.buf;
    if (!b.length) return;
    let a = b[0], c = b[b.length - 1];
    if (rt <= a.t) c = a;
    else if (rt >= c.t) a = c;
    else for (let i = 0; i < b.length - 1; i++) if (b[i].t <= rt && b[i + 1].t >= rt) { a = b[i]; c = b[i + 1]; break; }
    const k = c.t > a.t ? (rt - a.t) / (c.t - a.t) : 1;
    const L = (u, v) => u + (v - u) * k;
    this.pos.set(L(a.x, c.x), L(a.y, c.y), L(a.z, c.z));
    this.yaw = a.yaw + angDiff(c.yaw, a.yaw) * k;
    this.pitch = L(a.pitch, c.pitch);
    this.crouch = L(a.crouch, c.crouch);
    this.vel.set(L(a.vx, c.vx), 0, L(a.vz, c.vz));
    this.height = this.crouch > 0.5 ? PHYS.crouchHeight : PHYS.standHeight;
  }
  update(dt, renderT) {
    const G = this.G;
    this.blind = Math.max(0, this.blind - dt);
    if (this.alive) {
      this.interp(renderT);
      const hs = Math.hypot(this.vel.x, this.vel.z);
      if (hs > 3.4 && this.crouch < 0.5) {
        this.stepDist += hs * dt;
        if (this.stepDist > 2.1) { this.stepDist = 0; if (G.camera.position.distanceTo(this.pos) < 28) G.audio.step(this.pos, 0.35); }
      }
    }
    this.updateModel(dt, true);
  }
}

export const tmpV = new THREE.Vector3();
