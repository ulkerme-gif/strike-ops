// Bot yapay zekâsı: görme, duyma, nişan alma, yol bulma, bomba kurma/imha
import * as THREE from 'three';
import { PHYS, WEAPONS, DIFFICULTY, D2R } from './config.js';
import { Character } from './character.js';
import { moveBody, lineClear } from './physics.js';
import { fireBullet, knifeAttack, shotDir } from './weapons.js';
import { characterMuzzle } from './models.js';

const tA = new THREE.Vector3(), tB = new THREE.Vector3(), tC = new THREE.Vector3(), tD = new THREE.Vector3();

export function angDiff(a, b) {
  let d = a - b;
  while (d > Math.PI) d -= 2 * Math.PI;
  while (d < -Math.PI) d += 2 * Math.PI;
  return d;
}
const yawTo = (dx, dz) => Math.atan2(-dx, -dz);

export class Bot extends Character {
  constructor(G, team, name, diffKey) {
    super(G, team, name);
    this.diff = DIFFICULTY[diffKey] || DIFFICULTY.normal;
    this.path = null; this.pathIdx = 0; this.dest = null;
    this.waypoints = []; this.objective = null; this.arrivedAt = -1;
    this.target = null; this.visible = false; this.reactLeft = 0;
    this.lastSeenPos = new THREE.Vector3(); this.lastSeenAt = -99;
    this.errYaw = 0; this.errPitch = 0; this.aimHead = false;
    this.thinkT = Math.random() * 0.2;
    this.burst = 0; this.burstLen = 3; this.pauseT = 0;
    this.stuckT = 0; this.stuckN = 0; this.stuckRef = new THREE.Vector3();
    this.alertPos = null; this.alertUntil = 0;
    this.investigate = null; this.investigateUntil = 0;
    this.lookOff = 0; this.lookOffT = 0;
    this.strafeDir = 1; this.strafeT = 0;
    this.action = null;
    this.heardIdx = 0;
    this.jumpReq = false;
  }

  // ---------- hedefler ----------
  setObjective(obj) {
    this.objective = obj;
    this.waypoints = (obj.waypoints || []).map(v => v.clone());
    this.arrivedAt = -1;
    this.goNext();
  }
  goNext() {
    const next = this.waypoints.length ? this.waypoints[0] : (this.objective ? this.objective.pos : null);
    if (next) this.goTo(next);
  }
  goTo(pos) {
    this.dest = pos.clone();
    this.path = this.G.nav.findPath(this.pos, pos);
    this.pathIdx = 1;
    this.stuckT = 0; this.stuckRef.copy(this.pos);
  }
  pathDone() { return !this.path || this.pathIdx >= this.path.length; }

  bestWeaponSlot() {
    const p = this.inv.primary;
    if (p && (p.mag > 0 || p.reserve > 0)) return 'primary';
    const s = this.inv.secondary;
    if (s && (s.mag > 0 || s.reserve > 0)) return 'secondary';
    return 'knife';
  }

  onHurt(dmg, attacker) {
    // Vurulunca sadece o yöne döner; düşmanı GÖRMEDEN hedef almaz (insan gibi)
    if (attacker && attacker !== this && attacker.team !== this.team && !this.visible) {
      this.alertPos = attacker.pos.clone();
      this.alertUntil = this.G.time + 2.0;
    }
    if (this.action === 'plant') this.G.game.cancelAction(this);
  }

  // ---------- algılama ----------
  // Kaç vücut noktası görünüyor (0-3): kafa, göğüs, bel. Görüş alanı dışındaysa 0.
  canSee(e, eye) {
    const head = e.eyePos(tB);
    const dx = head.x - eye.x, dz = head.z - eye.z;
    const d = Math.hypot(dx, dz);
    this.seeAng = 0;
    if (d > 85) return 0;
    const ang = Math.abs(angDiff(yawTo(dx, dz), this.yaw));
    const tracking = e === this.target && this.G.time - this.lastSeenAt < 0.8;
    if (d > 2.0 && ang > (tracking ? 80 : 60) * D2R) return 0;
    this.seeAng = ang;
    const boxes = this.G.world.boxes, sm = this.G.grenades;
    const k = 1 - 0.3 * e.crouch;
    let n = 0;
    if (lineClear(boxes, eye, head) && !sm.smokeBlocks(eye, head)) n++;
    tC.set(e.pos.x, e.pos.y + 1.25 * k, e.pos.z);
    if (lineClear(boxes, eye, tC) && !sm.smokeBlocks(eye, tC)) n++;
    tC.set(e.pos.x, e.pos.y + 0.8 * k, e.pos.z);
    if (lineClear(boxes, eye, tC) && !sm.smokeBlocks(eye, tC)) n++;
    return n;
  }

  perceive() {
    const G = this.G;
    const eye = this.eyePos(tA);
    let best = null, bestD = 1e9, bestAng = 0, bestRealD = 0;
    if (this.blind < 0.6) {
      for (const e of G.game.chars) {
        if (!e.alive || e.team === this.team) continue;
        const n = this.canSee(e, eye);
        const realD = e.pos.distanceTo(this.pos);
        const tracking = e === this.target && G.time - this.lastSeenAt < 0.8;
        // uzaktan sadece kafanın ucu görünüyorsa fark etmez
        if (n < (tracking || realD < 10 ? 1 : 2)) continue;
        let d = realD;
        if (e === this.target) d *= 0.7; // mevcut hedefe sadık kal
        if (d < bestD) { best = e; bestD = d; bestAng = this.seeAng; bestRealD = realD; }
      }
    }
    if (best) {
      const since = G.time - this.lastSeenAt;
      const same = best === this.target;
      if (!same || since > 0.35) {
        // tepki süresi: göz ucundan ve uzaktan görülen düşmana daha geç tepki
        const angF = 1 + Math.min(1, bestAng / (60 * D2R)) * 0.7;
        const distF = 1 + Math.min(1, bestRealD / 50) * 0.4;
        const reacq = same && since < 2.5 ? 0.65 : 1;
        this.reactLeft = this.diff.reaction * (0.8 + Math.random() * 0.5) * angF * distF * reacq * (this.blind > 0 ? 2 : 1);
        const e = this.diff.aimError * D2R * (0.6 + Math.random() * 0.9) * (reacq < 1 ? 0.75 : 1);
        const a = Math.random() * Math.PI * 2;
        this.errYaw = Math.cos(a) * e; this.errPitch = Math.sin(a) * e * 0.6;
        this.aimHead = Math.random() < this.diff.headChance;
        this.burst = 0; this.pauseT = 0;
        G.game.botSpotted(this, best);
      }
      this.target = best; this.visible = true;
      this.lastSeenPos.copy(best.pos); this.lastSeenAt = G.time;
      G.game.markSpotted(best);
    } else {
      this.visible = false;
      if (this.target && (!this.target.alive || G.time - this.lastSeenAt > 6)) this.target = null;
    }
    // duyma
    const ev = G.soundEvents;
    for (; this.heardIdx < ev.length; this.heardIdx++) {
      const s = ev[this.heardIdx];
      if (s.team === this.team) continue;
      const d = s.pos.distanceTo(this.pos);
      if (d > s.radius) continue;
      // ayak sesi: sadece yakınsa ve her zaman değil
      if (s.kind === 'step' && (d > s.radius * 0.75 || Math.random() < 0.45)) continue;
      if (!this.visible) {
        this.alertPos = s.pos.clone();
        this.alertUntil = G.time + (s.kind === 'shot' ? 1.8 : 1.2);
        // bazen sese doğru git
        const o = this.objective;
        const holding = o && (o.kind === 'hold' || o.kind === 'guard') && this.pathDone();
        if (s.kind === 'shot' && holding && Math.random() < 0.25 && !G.game.bomb.planted) {
          this.investigate = s.pos.clone(); this.investigateUntil = G.time + 6;
          this.goTo(this.investigate);
        }
      }
    }
  }

  decide() {
    const G = this.G, game = G.game, o = this.objective;
    if (this.visible) return;
    // takipte: son görülen yere git
    if (this.target && this.target.alive && !this.visible && G.time - this.lastSeenAt < 4 && this.diff.strafe && !this.action) {
      if (!this.investigate || this.investigate.distanceTo(this.lastSeenPos) > 3) {
        const ob = this.objective;
        const guard = ob && (ob.kind === 'guard' || (ob.kind === 'hold' && game.bomb.planted && this.team === 'T'));
        if (!guard) {
          this.investigate = this.lastSeenPos.clone(); this.investigateUntil = G.time + 4;
          this.goTo(this.investigate);
        }
      }
    }
    if (this.investigate && (G.time > this.investigateUntil || (this.pathDone() && G.time > this.investigateUntil - 2))) {
      this.investigate = null;
      this.goNext();
    }
    if (!o) return;
    // bomba kur
    if (this.hasBomb && game.state === 'live' && !this.action) {
      const z = G.world.zoneAt(this.pos.x, this.pos.z);
      if (z && (!o.site || z === o.site || game.timeLeft() < 25) && this.onGround) { this.action = 'plant'; this.actT = 0; }
    }
    // imha et
    if (o.kind === 'defuse' && game.bomb.planted && !this.action) {
      const bp = game.bomb.pos;
      if (Math.hypot(bp.x - this.pos.x, bp.z - this.pos.z) < 1.3 && this.onGround) { this.action = 'defuse'; this.actT = 0; }
    }
  }

  // ---------- ana döngü ----------
  update(dt) {
    const G = this.G, game = G.game;
    this.tagT = Math.max(0, this.tagT - dt);
    this.blind = Math.max(0, this.blind - dt);
    if (!this.alive) { this.updateModel(dt, true); return; }
    if (this.blind > 0.6) this.visible = false; // flaş yiyen bot göremez
    const frozen = game.state === 'freeze';
    this.thinkT -= dt;
    if (this.thinkT <= 0 && !frozen) {
      this.thinkT = 0.09 + Math.random() * 0.06;
      this.perceive();
      this.decide();
    }
    // silah
    const want = this.hasBomb && this.action === 'plant' ? 'bomb' : this.bestWeaponSlot();
    if (this.slot !== want) { this.slot = want; this.reloadT = 0; this.deployT = 0; this.recoil = 0; }
    const d = this.def();
    this.fireCd -= dt; this.deployT += dt; this.pauseT -= dt;
    this.updateRecoil(dt);
    const ws = this.weaponState();
    if (this.reloadT > 0) this.tickReload(dt, d, ws);

    const tgt = this.target;
    const engaging = tgt && tgt.alive && this.visible && !frozen;
    if (!engaging && ws && this.reloadT <= 0 && ws.mag < d.mag * 0.4 && ws.reserve > 0 && !frozen) this.startReload();
    this.scope = engaging && d.id === 'awp' ? 1 : 0;

    // ---------- aksiyonlar ----------
    if (this.action) {
      if (engaging && (this.action === 'plant' || game.defuseFrac(this) < 0.6)) { game.cancelAction(this); }
      else if (this.action === 'plant') { if (!game.progressPlant(this, dt)) this.action = null; }
      else if (this.action === 'defuse') { if (!game.progressDefuse(this, dt)) this.action = null; }
    }

    // ---------- nişan ----------
    let desYaw = this.yaw, desPitch = 0;
    let dist = 0;
    const eye = this.eyePos(tA);
    if (engaging) {
      const k = 1 - 0.3 * tgt.crouch;
      const aim = this.aimHead ? tgt.eyePos(tB).add(tD.set(0, 0.03, 0)) : tB.set(tgt.pos.x, tgt.pos.y + 1.25 * k, tgt.pos.z);
      const dx = aim.x - eye.x, dy = aim.y - eye.y, dz = aim.z - eye.z;
      dist = Math.hypot(dx, dz);
      desYaw = yawTo(dx, dz) + this.errYaw;
      desPitch = Math.atan2(dy, dist) + this.errPitch;
      const decay = Math.exp(-dt / this.diff.errDecay);
      this.errYaw *= decay; this.errPitch *= decay;
      this.reactLeft -= dt;
    } else if (this.action) {
      desPitch = -0.6;
    } else if (this.alertPos && G.time < this.alertUntil) {
      const dx = this.alertPos.x - this.pos.x, dz = this.alertPos.z - this.pos.z;
      desYaw = yawTo(dx, dz);
    } else if (!this.pathDone()) {
      const p = this.path[this.pathIdx];
      const dx = p.x - this.pos.x, dz = p.z - this.pos.z;
      if (Math.hypot(dx, dz) > 0.3) desYaw = yawTo(dx, dz);
      desPitch = -0.04;
    } else if (this.objective && this.objective.look) {
      this.lookOffT -= dt;
      if (this.lookOffT <= 0) { this.lookOffT = 1.5 + Math.random() * 3; this.lookOff = (Math.random() - 0.5) * 0.9; }
      const L = this.objective.look;
      desYaw = yawTo(L.x - this.pos.x, L.z - this.pos.z) + this.lookOff;
    }
    const turn = this.diff.turnSpeed * D2R * dt * (engaging ? 1.25 : 1);
    const dy = angDiff(desYaw, this.yaw);
    this.yaw += Math.max(-turn, Math.min(turn, dy));
    this.pitch += Math.max(-turn, Math.min(turn, desPitch - this.pitch));

    // ---------- hareket ----------
    let wx = 0, wz = 0, wish = 0;
    const maxS = this.moveSpeed();
    if (!frozen && !this.action) {
      if (engaging) {
        if (d.slot === 'knife') {
          const dx = tgt.pos.x - this.pos.x, dz = tgt.pos.z - this.pos.z, l = Math.hypot(dx, dz) || 1;
          wx = dx / l; wz = dz / l; wish = maxS;
        } else if (this.diff.strafe && (this.pauseT > 0 || this.reloadT > 0) && dist > 4) {
          this.strafeT -= dt;
          if (this.strafeT <= 0) { this.strafeT = 0.3 + Math.random() * 0.5; this.strafeDir = Math.random() < 0.5 ? -1 : 1; }
          wx = Math.cos(this.yaw) * this.strafeDir; wz = -Math.sin(this.yaw) * this.strafeDir;
          wish = maxS;
        }
        this.wantCrouch = this.diff.strafe && dist > 22 && this.burst > 2 && d.auto;
      } else {
        this.wantCrouch = false;
        if (!this.pathDone()) {
          let p = this.path[this.pathIdx];
          let dx = p.x - this.pos.x, dz = p.z - this.pos.z, l = Math.hypot(dx, dz);
          const last = this.pathIdx === this.path.length - 1;
          if (l < (last ? 0.35 : 0.6)) { this.pathIdx++; }
          if (!this.pathDone()) {
            p = this.path[this.pathIdx];
            dx = p.x - this.pos.x; dz = p.z - this.pos.z; l = Math.hypot(dx, dz) || 1;
            wx = dx / l; wz = dz / l;
            wish = maxS * (last && l < 1.5 ? 0.5 : 1);
          } else this.onArrive();
          // takılma tespiti
          this.stuckT += dt;
          if (this.stuckT > 0.9) {
            if (this.stuckRef.distanceTo(this.pos) < 0.35) {
              this.stuckN++;
              if (this.stuckN > 3) { this.stuckN = 0; if (this.waypoints.length) this.waypoints.shift(); this.goNext(); }
              else if (this.stuckN > 1) { this.jumpReq = true; this.goTo(this.dest || this.pos); }
              else this.goTo(this.dest || this.pos);
            } else this.stuckN = 0;
            this.stuckT = 0; this.stuckRef.copy(this.pos);
          }
        }
      }
    }
    // yangından kaç / yangın sönene kadar bekle
    if (!frozen && G.grenades.fires.length) {
      const inFire = G.grenades.fireAt(this.pos.x, this.pos.y, this.pos.z, 0.5);
      if (inFire) {
        if (this.action) game.cancelAction(this);
        let dx = this.pos.x - inFire.pos.x, dz = this.pos.z - inFire.pos.z, l = Math.hypot(dx, dz);
        if (l < 0.2) { dx = Math.cos(this.yaw); dz = -Math.sin(this.yaw); l = 1; }
        wx = dx / l; wz = dz / l; wish = maxS;
        this.stuckT = 0;
      } else if (!engaging && !this.pathDone()) {
        const p = this.path[this.pathIdx];
        if (G.grenades.fireAt(p.x, this.pos.y, p.z, 0.9) || G.grenades.fireAt(this.pos.x + wx * 1.2, this.pos.y, this.pos.z + wz * 1.2, 0.6)) {
          wish = 0; this.stuckT = 0; // önündeki yol yanıyor: bekle
        }
      }
    }
    // eğilme
    if (this.wantCrouch || this.action === 'defuse') this.crouch = Math.min(1, this.crouch + dt * 6);
    else this.crouch = Math.max(0, this.crouch - dt * 6);
    this.height = this.crouch > 0.5 ? PHYS.crouchHeight : PHYS.standHeight;
    const crouchMul = this.crouch > 0.5 ? PHYS.crouchMult : 1;
    this.applyMovement(wx, wz, wish * crouchMul, dt, this.jumpReq);
    this.jumpReq = false;
    moveBody(G.world.boxes, this, dt);

    // ayak sesi
    const hs = Math.hypot(this.vel.x, this.vel.z);
    if (this.onGround && hs > 3.2 && this.crouch < 0.5) {
      this.stepDist += hs * dt;
      if (this.stepDist > 2.1) {
        this.stepDist = 0;
        if (G.camera.position.distanceTo(this.pos) < 28) G.audio.step(this.pos, 0.35);
        G.soundEvent(this.pos, 'step', this.team, 11);
      }
    }

    // ---------- ateş ----------
    if (engaging && this.reactLeft <= 0 && this.deployT > 0.35 && !this.action) this.tryFire(d, ws, dist, desYaw, desPitch);

    this.updateModel(dt, true);
  }

  onArrive() {
    const o = this.objective;
    if (this.investigate) return;
    if (this.waypoints.length) {
      this.waypoints.shift();
      this.goNext();
      return;
    }
    if (this.arrivedAt < 0) this.arrivedAt = this.G.time;
    if (!o) return;
    if (o.kind === 'site' && !this.hasBomb) {
      // sitede rastgele bir pozisyon al
      const z = this.G.world.zoneCenter[o.site];
      const p = this.G.nav.randomCellNear(z.x, z.z, 2, 9);
      this.setObjective({ kind: 'hold', pos: p, look: o.look || z });
    }
  }

  startReload() {
    const d = this.def(); const ws = this.weaponState();
    if (!ws || ws.reserve <= 0 || ws.mag >= d.mag) return;
    this.beginReload(d);
  }

  tryFire(d, ws, dist, desYaw, desPitch) {
    const G = this.G;
    if (d.slot === 'knife') {
      if (dist < 1.8 && this.fireCd <= 0) { this.fireCd = 0.5; G.audio.knife(knifeAttack(G, this, false)); }
      return;
    }
    if (ws && d.shells && this.reloadT > 0 && ws.mag > 0) this.reloadT = 0; // pompalı: doldurmayı kes, ateş et
    if (!ws || this.reloadT > 0 || this.fireCd > 0 || this.pauseT > 0) return;
    if (d.pellets && dist > 32) return; // pompalı uzağa sıkmaz
    if (ws.mag <= 0) { this.startReload(); return; }
    const errA = Math.abs(angDiff(desYaw, this.yaw)) + Math.abs(desPitch - this.pitch);
    const tol = Math.max(Math.atan2(0.3, Math.max(dist, 1)), 0.8 * D2R) * 1.6;
    if (errA > tol) return;
    // isabetli atış için dur
    const hs = Math.hypot(this.vel.x, this.vel.z);
    if (hs > this.moveSpeed() * 0.45 && dist > 5) return; // koşarken ateş etme (tüm zorluklar)
    if (d.id === 'awp' && hs > 1.2) return;

    ws.mag--;
    this.fireCd = 60 / d.rpm + (d.auto ? 0 : 0.05 + Math.random() * 0.15);
    const extra = Math.min(this.recoil, 12) * 0.006 * (1 - this.diff.sprayControl);
    const spread = this.spreadNow() + extra;
    const eye = this.eyePos(tD);
    const f = this.forward(new THREE.Vector3());
    const muzzle = characterMuzzle(this.model) || eye.clone().addScaledVector(f, 0.65).add(new THREE.Vector3(Math.cos(this.yaw) * 0.12, -0.2, -Math.sin(this.yaw) * 0.12));
    const n = d.pellets || 1;
    for (let i = 0; i < n; i++) {
      const dir = shotDir(this.yaw, this.pitch, 0, 0, spread, tC);
      fireBullet(G, this, eye, dir, d, i === 0 || Math.random() < 0.4 ? muzzle : null, i > 0);
    }
    this.recoil += 1; this.lastShot = G.time;
    if (d.sound !== 'silenced') G.effects.muzzle(muzzle, d.id === 'awp' || !!d.pellets);
    G.audio.shot(d.sound, muzzle);
    G.soundEvent(this.pos, 'shot', this.team, d.sound === 'silenced' ? 12 : 45);
    this.burst++;
    if (this.burst === 1) {
      this.burstLen = d.auto ? (dist > 26 ? 1 + (Math.random() * 2 | 0) : dist > 11 ? 3 + (Math.random() * 3 | 0) : 7 + (Math.random() * 6 | 0)) : 1;
    }
    if (this.burst >= this.burstLen) {
      this.burst = 0;
      this.pauseT = d.auto ? (dist > 11 ? 0.28 : 0.15) + Math.random() * 0.25 * (1.2 - this.diff.sprayControl) : 0;
    }
  }
}
