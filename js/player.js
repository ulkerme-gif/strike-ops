// Yerel oyuncu: hareket, silah kullanımı, birinci şahıs silah modeli, kamera
import * as THREE from 'three';
import { PHYS, WEAPONS, D2R, GRENADES } from './config.js';
import { Character } from './character.js';
import { moveBody, overlapBox, raycastWorld, lineClear } from './physics.js';
import { buildViewmodel, buildViewArms } from './models.js';
import { gripKind } from './rig.js';
import { fireBullet, knifeAttack, shotDir } from './weapons.js';
import { flashTexture } from './textures.js';

// Sağ elin (kabzanın) kamera uzayındaki konumu
const VM_BASE = {
  rifle: [0.155, -0.205, -0.3],
  awp: [0.15, -0.195, -0.32],
  smg: [0.14, -0.18, -0.34],
  pistol: [0.12, -0.165, -0.47],
  knife: [0.16, -0.19, -0.41],
  grenade: [0.13, -0.15, -0.34],
  c4: [0.0, -0.2, -0.4],
};
// görünüm modelinin dönüşü (x: aşağı bakış, y: namluyu merkeze çevir, z: yatırma)
const VM_ROT = {
  rifle: [0.0, 0.06, -0.04], awp: [0.0, 0.05, -0.03], smg: [0.0, 0.07, -0.04],
  pistol: [0.02, 0.08, 0.0], knife: [0.1, 0.3, -0.45], grenade: [0.1, 0.1, 0], c4: [0.15, 0, 0],
};
export { VM_BASE, VM_ROT };
const vmKind = id => ({
  ak47: 'rifle', m4a1: 'rifle', m4a4: 'rifle', galil: 'rifle', famas: 'rifle', xm1014: 'rifle', awp: 'awp', mp9: 'smg', mac10: 'smg',
  glock: 'pistol', usp: 'pistol', deagle: 'pistol', tec9: 'pistol', fiveseven: 'pistol', knife: 'knife',
  he: 'grenade', flash: 'grenade', smoke: 'grenade', molotov: 'grenade', incgrenade: 'grenade', c4: 'c4',
}[id] || 'pistol');

const BASE_FOV = 74;
const ZERO3 = [0, 0, 0];
const tmpV = new THREE.Vector3(), tmpV2 = new THREE.Vector3(), tmpV3 = new THREE.Vector3(), tmpA = new THREE.Vector3(), tmpB = new THREE.Vector3(), tmpC = new THREE.Vector3();

export class Player extends Character {
  constructor(G, team, name) {
    super(G, team, name);
    this.isPlayer = true;
    this.vmCache = {};
    this.vm = null; this.vmId = null;
    this.bob = 0; this.swayX = 0; this.swayY = 0; this.kick = 0; this.land = 0;
    this.punchP = 0; this.punchY = 0; this.flinchP = 0; this.flinchY = 0;
    this.stepSmooth = 0; this.swingT = 0; this.throwT = 0; this.throwStrong = true;
    this.rescope = 0; this.lastSlot = 'knife'; this.flashSprite = null; this.vmFlashT = 0;
    this.action = null; // planting / defusing
    this.wasOnGround = true; this.fallSpeed = 0;
    this.specIdx = 0;
    const fm = new THREE.SpriteMaterial({ map: flashTexture(), blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false, transparent: true });
    this.vmFlash = new THREE.Sprite(fm);
    this.vmFlash.visible = false;
  }

  // ---------- silah seçimi ----------
  availableSlots() {
    const s = [];
    if (this.inv.primary) s.push('primary');
    if (this.inv.secondary) s.push('secondary');
    s.push('knife');
    if (this.grenadeCount() > 0) s.push('grenade');
    if (this.hasBomb) s.push('bomb');
    return s;
  }

  switchTo(slot, silent) {
    if (!this.availableSlots().includes(slot)) return;
    if (slot === 'grenade') {
      if (this.slot === 'grenade') {
        // bombalar arasında dolaş
        const order = GRENADES, n = order.length;
        let i = order.indexOf(this.grenadeType);
        for (let k = 1; k <= n; k++) { const t = order[(i + k) % n]; if (this.inv[t] > 0) { this.grenadeType = t; break; } }
      } else if (this.inv[this.grenadeType] <= 0) {
        this.grenadeType = GRENADES.find(t => this.inv[t] > 0) || 'he';
      }
    } else if (slot === this.slot) return;
    if (slot !== this.slot) this.lastSlot = this.slot;
    this.slot = slot;
    this.reloadT = 0; this.scope = 0; this.rescope = 0;
    this.deployT = 0; this.recoil = 0; this.throwT = 0;
    this.fireCd = Math.max(this.fireCd, 0);
    if (!silent) this.G.audio.click(0.15);
    this.refreshViewmodel();
  }

  refreshViewmodel() {
    const id = this.weaponId();
    if (this.vmId === id && this.vm) return;
    if (this.vm) this.G.vmScene.remove(this.vm);
    // birinci şahıs kollar (iskeletli model varsa)
    if (this.armsTeam !== this.team) {
      if (this.viewArms) this.G.vmScene.remove(this.viewArms);
      this.viewArms = buildViewArms(this.team);
      this.armsTeam = this.team;
      if (this.viewArms) this.G.vmScene.add(this.viewArms);
    }
    const key = id + this.team + (this.viewArms ? 'A' : '');
    if (!this.vmCache[key]) this.vmCache[key] = buildViewmodel(id, this.team, !this.viewArms);
    this.vm = this.vmCache[key];
    this.vmId = id;
    this.G.vmScene.add(this.vm);
    if (this.vm.userData.muzzle) {
      this.vm.userData.muzzle.add(this.vmFlash);
      // molotof: yanan fitil
      if (this.vm.userData.weapon && this.vm.userData.weapon.userData.wick) {
        if (!this.wickFlame) this.wickFlame = this.G.effects.makeWickFlame();
        this.vm.userData.muzzle.add(this.wickFlame);
        this.wickFlame.visible = true;
      } else if (this.wickFlame) this.wickFlame.visible = false;
    }
  }

  // ---------- güncelleme ----------
  update(dt, inp) {
    const G = this.G;
    this.tagT = Math.max(0, this.tagT - dt);
    this.blind = Math.max(0, this.blind - dt);
    if (!this.alive) { this.updateModel(dt, true); return; }
    const game = G.game;
    const frozen = game.state === 'freeze';
    const busy = !!this.action;

    // --- nişan yardımı / otomatik ateş (dokunmatik) ---
    let lookK = 1;
    this.aim = null;
    if (G.touchMode && (G.settings.aimAssist || G.settings.autoFire)) {
      this.aim = this.aimInfo();
      if (G.settings.aimAssist && this.aim.near) lookK = 0.42;
      if (G.settings.autoFire && this.aim.onTarget && !frozen && !busy && !G.hud.buyOpen) {
        const d0 = this.def();
        if (d0.rpm) { inp.fire = true; if (this.fireCd <= 0) inp.firePressed = true; }
      }
    }
    // --- bakış ---
    const fovNow = this.currentFov();
    const sensK = G.settings.sens * 0.022 * D2R * (fovNow / BASE_FOV) * lookK;
    this.yaw -= inp.lookX * sensK;
    this.pitch -= inp.lookY * sensK * (G.settings.invertY ? -1 : 1);
    this.pitch = Math.max(-1.5, Math.min(1.5, this.pitch));
    this.swayX += (-inp.lookX * 0.00035 - this.swayX) * Math.min(1, dt * 12);
    this.swayY += (inp.lookY * 0.00035 - this.swayY) * Math.min(1, dt * 12);

    // --- eğilme ---
    const wantCrouch = inp.crouch;
    if (wantCrouch && this.crouch < 1) {
      if (!this.onGround && this.crouch === 0) {
        // havada eğilme: bacakları topla (crouch-jump)
        const d = PHYS.standHeight - PHYS.crouchHeight;
        if (!overlapBox(G.world.boxes, this.pos.x, this.pos.y + d, this.pos.z, this.hw, PHYS.crouchHeight)) { this.pos.y += d; this.crouch = 1; }
      } else this.crouch = Math.min(1, this.crouch + dt * 8);
    } else if (!wantCrouch && this.crouch > 0) {
      if (!overlapBox(G.world.boxes, this.pos.x, this.pos.y, this.pos.z, this.hw, PHYS.standHeight)) this.crouch = Math.max(0, this.crouch - dt * 8);
    }
    this.height = this.crouch > 0.5 ? PHYS.crouchHeight : PHYS.standHeight;

    // --- hareket ---
    let mf = inp.moveY, ms = inp.moveX;
    if (frozen || busy) { mf = 0; ms = 0; }
    const sy = Math.sin(this.yaw), cy = Math.cos(this.yaw);
    let wx = -sy * mf + cy * ms, wz = -cy * mf - sy * ms;
    const wl = Math.hypot(wx, wz);
    if (wl > 1) { wx /= wl; wz /= wl; }
    const dirX = wl > 0 ? wx / Math.max(wl, 1e-6) : 0, dirZ = wl > 0 ? wz / Math.max(wl, 1e-6) : 0;
    let maxS = this.moveSpeed();
    if (inp.walk) maxS *= PHYS.walkMult;
    if (this.crouch > 0.5 && this.onGround) maxS *= PHYS.crouchMult;
    const wish = Math.min(1, wl) * maxS;
    const jumped = this.applyMovement(dirX, dirZ, wish, dt, inp.jumpPressed && !frozen && !busy && this.crouch < 1);
    if (jumped) G.audio.jumpLand(0.15);
    if (busy) { this.vel.x = 0; this.vel.z = 0; }
    const vyBefore = this.vel.y;
    const stepped = moveBody(G.world.boxes, this, dt);
    if (stepped) this.stepSmooth -= stepped;
    this.stepSmooth *= Math.exp(-dt * 14);
    if (this.onGround && !this.wasOnGround && vyBefore < -4) { this.land = Math.min(1, -vyBefore / 10); G.audio.jumpLand(0.25); G.soundEvent(this.pos, 'step', this.team, 10); }
    this.wasOnGround = this.onGround;

    // ayak sesleri
    const hs = Math.hypot(this.vel.x, this.vel.z);
    if (this.onGround && hs > this.def().speed * 0.6 && !inp.walk && this.crouch < 0.5) {
      this.stepDist += hs * dt;
      if (this.stepDist > 2.1) { this.stepDist = 0; G.audio.step(null, 0.12); G.soundEvent(this.pos, 'step', this.team, 11); }
    }

    // --- bomba kur / imha et ---
    const plantKey = inp.use || (this.slot === 'bomb' && inp.fire);
    if (game.isClient) this.useHeld = !!plantKey && game.state === 'live';
    else if (plantKey && game.state === 'live') {
      if (this.hasBomb) game.progressPlant(this, dt);
      else if (this.team === 'CT') game.progressDefuse(this, dt);
    } else if (this.action) game.cancelAction(this);

    // --- silah seçimi ---
    if (!busy) {
      if (inp.slot === 1) this.switchTo('primary');
      if (inp.slot === 2) this.switchTo('secondary');
      if (inp.slot === 3) this.switchTo('knife');
      if (inp.gtype && this.inv[inp.gtype] > 0) {
        if (this.slot === 'grenade') { if (this.grenadeType !== inp.gtype) { this.grenadeType = inp.gtype; this.deployT = 0; this.throwT = 0; } }
        else { this.grenadeType = inp.gtype; this.switchTo('grenade'); }
      } else if (inp.slot === 4) this.switchTo('grenade');
      if (inp.slot === 5) this.switchTo('bomb');
      if (inp.lastPressed) this.switchTo(this.availableSlots().includes(this.lastSlot) ? this.lastSlot : this.bestSlot());
      if (inp.wheel) {
        const s = this.availableSlots();
        const i = s.indexOf(this.slot);
        this.switchTo(s[(i + (inp.wheel > 0 ? 1 : -1) + s.length) % s.length]);
      }
    }
    if (!this.availableSlots().includes(this.slot)) this.switchTo(this.bestSlot(), true);

    // --- silah ---
    this.weaponLogic(dt, inp, frozen || busy);
    this.updateViewmodel(dt);

    // geri tepme görünümü
    const [ry, rp] = this.recoilOffset();
    const targetP = rp * 0.5, targetY = ry * 0.5;
    this.punchP += (targetP - this.punchP) * Math.min(1, dt * 18);
    this.punchY += (targetY - this.punchY) * Math.min(1, dt * 18);
    this.flinchP *= Math.exp(-dt * 10); this.flinchY *= Math.exp(-dt * 10);
    this.updateModel(dt, false);
  }

  // Nişangah bir düşmana yakın mı / tam üstünde mi?
  aimInfo() {
    const G = this.G, boxes = G.world.boxes;
    const eye = this.eyePos(tmpA), f = this.forward(tmpB);
    let near = false, onTarget = null;
    for (const c of G.game.chars) {
      if (!c.alive || c.team === this.team) continue;
      for (const hy of [c.eyeHeight + 0.03, 1.15 * (1 - 0.28 * c.crouch)]) {
        tmpC.set(c.pos.x - eye.x, c.pos.y + hy - eye.y, c.pos.z - eye.z);
        const d = tmpC.length();
        if (d > 70 || d < 0.1) continue;
        const cosA = tmpC.dot(f) / d;
        const thr = Math.max(2.4 * D2R, Math.atan(0.6 / d));
        if (cosA < Math.cos(thr)) continue;
        const tgt = tmpC.add(eye);
        if (lineClear(boxes, eye, tgt) && !G.grenades.smokeBlocks(eye, tgt)) { near = true; break; }
      }
      if (near) break;
    }
    if (near) {
      const wh = raycastWorld(boxes, eye, f, 120);
      const tmax = wh ? wh.t : 120;
      for (const c of G.game.chars) {
        if (!c.alive || c.team === this.team) continue;
        if (c.hitTest(eye, f, tmax)) { onTarget = c; break; }
      }
    }
    return { near, onTarget };
  }

  currentFov() {
    const d = this.def();
    if (d.id === 'awp' && this.scope > 0) return d.scope[this.scope - 1];
    return BASE_FOV;
  }

  weaponLogic(dt, inp, blocked) {
    const G = this.G;
    const d = this.def();
    this.fireCd -= dt;
    this.deployT += dt;
    this.updateRecoil(dt);
    const ws = this.weaponState();

    if (this.reloadT > 0 && this.tickReload(dt, d, ws) && d.shells) G.audio.shell();
    if (this.rescope && this.fireCd <= 0 && this.reloadT <= 0 && d.id === 'awp') { this.scope = this.rescope; this.rescope = 0; }
    if (this.throwT > 0) {
      this.throwT -= dt;
      if (this.throwT <= 0) this.releaseGrenade();
      return;
    }
    if (blocked) return;
    const ready = this.deployT >= (d.deploy || 0.4);

    if (d.slot === 'knife') {
      if (ready && this.fireCd <= 0) {
        if (inp.fire) { this.fireCd = d.rate; this.swingT = 0.3; G.audio.knife(knifeAttack(G, this, false)); }
        else if (inp.alt) { this.fireCd = d.rate2; this.swingT = 0.5; G.audio.knife(knifeAttack(G, this, true)); }
      }
      return;
    }
    if (d.slot === 'grenade') {
      if (ready && this.inv[d.id] > 0 && (inp.firePressed || inp.altPressed)) {
        this.throwStrong = !!inp.firePressed;
        this.throwT = 0.28;
      }
      return;
    }
    if (d.slot === 'bomb') return;

    // ateşli silah
    if (inp.reloadPressed && ws && ws.mag < d.mag && ws.reserve > 0 && this.reloadT <= 0) this.startReload();
    if (inp.altPressed && d.id === 'awp' && this.reloadT <= 0) {
      this.scope = (this.scope + 1) % 3; this.rescope = 0;
      G.audio.click(0.2);
    }
    const trigger = d.auto ? inp.fire : inp.firePressed;
    // pompalı: ateşe basınca fişek doldurmayı yarıda kes
    if (d.shells && this.reloadT > 0 && inp.firePressed && ws && ws.mag > 0) { this.reloadT = 0; this.fireCd = Math.max(this.fireCd, 0.12); }
    if (trigger && ready && this.fireCd <= 0 && this.reloadT <= 0) {
      if (ws.mag <= 0) {
        G.audio.empty(); this.fireCd = 0.25;
        if (ws.reserve > 0) this.startReload();
        return;
      }
      this.shoot(d, ws);
    }
  }

  startReload() {
    const d = this.def();
    this.beginReload(d);
    this.scope = 0; this.rescope = 0;
    if (d.shells) this.G.audio.click(0.2); else this.G.audio.reload(d.reload);
  }

  shoot(d, ws) {
    const G = this.G;
    ws.mag--;
    this.fireCd = 60 / d.rpm;
    const spread = this.spreadNow();
    const [ox, oy] = this.recoilOffset();
    const eye = this.eyePos(tmpV2);
    // dünyadaki namlu konumu (iz mermisi için)
    const f = this.forward(tmpV3);
    const right = new THREE.Vector3(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
    const muzzle = eye.clone().addScaledVector(f, 0.6).addScaledVector(right, 0.12).add(new THREE.Vector3(0, -0.1, 0));
    // pompalıda her saçma ayrı bir mermi (sadece ilki ses/ışık çıkarır)
    const n = d.pellets || 1;
    for (let i = 0; i < n; i++) {
      const dir = shotDir(this.yaw, this.pitch, ox, oy, spread, tmpV);
      fireBullet(G, this, eye, dir, d, Math.random() < (i === 0 ? 0.6 : 0.4) ? muzzle : null, i > 0);
    }
    this.recoil += 1;
    this.lastShot = G.time;
    this.kick = 1;
    if (d.sound !== 'silenced') {
      this.vmFlash.visible = true; this.vmFlashT = 0.04;
      this.vmFlash.material.rotation = Math.random() * 6;
      const s = d.pellets ? 0.3 : d.slot === 'primary' ? 0.22 : 0.15;
      this.vmFlash.scale.set(s, s, s);
      G.effects.muzzle(muzzle, d.id === 'awp');
    }
    G.audio.shot(d.sound, null);
    G.soundEvent(this.pos, 'shot', this.team, d.sound === 'silenced' ? 12 : 45);
    if (d.id === 'awp') { if (this.scope) this.rescope = this.scope; this.scope = 0; }
    if (ws.mag === 0 && ws.reserve > 0) setTimeout(() => { if (this.alive && this.weaponState() === ws && ws.mag === 0 && this.reloadT <= 0) this.startReload(); }, 250);
  }

  releaseGrenade() {
    const G = this.G;
    const type = this.grenadeType;
    if (this.inv[type] <= 0) return;
    this.inv[type]--;
    const f = this.forward(tmpV);
    const dir = shotDir(this.yaw, this.pitch, 0, 0.12, 0, tmpV2);
    const speed = this.throwStrong ? 15 : 7;
    const vel = dir.clone().multiplyScalar(speed).add(new THREE.Vector3(this.vel.x * 0.8, this.vel.y * 0.5, this.vel.z * 0.8));
    const origin = this.eyePos(new THREE.Vector3()).addScaledVector(f, 0.3);
    origin.y -= 0.1;
    G.grenades.throw(this, type, origin, vel);
    G.audio.knife(false);
    if (this.inv[type] <= 0) {
      const next = GRENADES.find(t => this.inv[t] > 0);
      if (next) { this.grenadeType = next; this.deployT = 0; this.refreshViewmodel(); }
      else this.switchTo(this.availableSlots().includes(this.lastSlot) && this.lastSlot !== 'grenade' ? this.lastSlot : this.bestSlot(), true);
    } else this.deployT = 0;
  }

  updateViewmodel(dt) {
    this.refreshViewmodel();
    const vm = this.vm; if (!vm) return;
    const kind = vmKind(this.vmId);
    const base = VM_BASE[kind];
    const hs = Math.hypot(this.vel.x, this.vel.z);
    const bobK = this.onGround ? Math.min(1, hs / 5.5) : 0;
    this.bob += dt * hs * 1.7;
    this.kick = Math.max(0, this.kick - dt * (this.def().id === 'awp' ? 4 : 10));
    this.land = Math.max(0, this.land - dt * 4);
    this.swingT = Math.max(0, this.swingT - dt);
    if (this.vmFlashT > 0) { this.vmFlashT -= dt; if (this.vmFlashT <= 0) this.vmFlash.visible = false; }
    const vo = (vm.userData.weapon && vm.userData.weapon.userData.vmOffset) || ZERO3;
    let x = base[0] + vo[0] + Math.sin(this.bob) * 0.009 * bobK + this.swayX;
    let y = base[1] + vo[1] - Math.abs(Math.cos(this.bob)) * 0.01 * bobK + this.swayY - this.land * 0.03;
    let z = base[2] + vo[2] + this.kick * (kind === 'pistol' ? 0.03 : 0.04);
    const vr = VM_ROT[kind];
    let rx = vr[0] + this.kick * (kind === 'pistol' || kind === 'awp' ? 0.12 : 0.04), ry = vr[1], rz = vr[2];
    if (this.reloadT > 0) {
      const t = 1 - this.reloadT / (this.reloadTotal || 1);
      // pompalı: silah yan yatık kalır, her fişekte hafifçe sarsılır
      const dip = this.shellReload ? 0.7 + 0.3 * Math.sin(Math.min(1, t) * Math.PI) : Math.sin(Math.min(1, t) * Math.PI);
      y -= dip * 0.09; rx -= dip * 0.35; rz += dip * 0.45;
    }
    if (this.wickFlame && this.wickFlame.visible) this.G.effects.flickerWick(this.wickFlame, dt);
    const dk = Math.min(1, this.deployT / 0.35);
    y -= (1 - dk) * 0.22; rx -= (1 - dk) * 0.7;
    if (this.swingT > 0) {
      const s = Math.sin((this.swingT / 0.3) * Math.PI);
      x -= s * 0.08; ry += s * 0.9; rz -= s * 0.4;
    }
    if (this.throwT > 0) {
      const s = 1 - this.throwT / 0.28;
      y += s * 0.08; z -= s * 0.1; rx += s * 0.6;
    }
    if (this.action) { y -= 0.04; rx -= 0.3; }
    vm.position.set(x, y, z);
    vm.rotation.set(rx, ry, rz);
    vm.visible = !(this.def().id === 'awp' && this.scope > 0);
    if (this.viewArms) {
      this.viewArms.visible = vm.visible;
      if (vm.visible) {
        const rt = Math.min(1, 1 - this.reloadT / (this.reloadTotal || 1));
        const reloadDip = this.reloadT > 0 ? (this.shellReload ? 0.7 + 0.3 * Math.sin(rt * Math.PI) : Math.sin(rt * Math.PI)) : 0;
        const lo = reloadDip > 0 ? tmpV3.set(0, -0.09 * reloadDip, 0.06 * reloadDip) : null;
        this.viewArms.userData.arms.solve(vm, gripKind(this.vmId), vm.userData.hands, { leftOffset: lo });
      }
    }
  }

  onHurt(dmg, attacker, dir) {
    if (!this.alive) return;
    const G = this.G;
    G.audio.hurt();
    this.flinchP += (Math.random() * 0.5 + 0.5) * 0.04 * Math.min(2, dmg / 30);
    this.flinchY += (Math.random() - 0.5) * 0.04;
    if (attacker && attacker !== this) {
      const ang = Math.atan2(-(attacker.pos.x - this.pos.x), -(attacker.pos.z - this.pos.z));
      G.hud.damageFrom(ang - this.yaw, dmg);
    } else G.hud.damageFrom(null, dmg);
  }

  flashed(dur) {
    super.flashed(dur);
    this.G.hud.flash(dur);
    if (dur > 1) this.G.audio.ring(dur);
  }

  // ---------- kamera ----------
  updateCamera(cam, dt) {
    const G = this.G;
    if (this.alive) {
      cam.position.set(this.pos.x, this.pos.y + this.eyeHeight + this.stepSmooth, this.pos.z);
      cam.rotation.order = 'YXZ';
      cam.rotation.set(this.pitch + this.punchP + this.flinchP, this.yaw + this.punchY + this.flinchY, 0);
      const fov = this.currentFov();
      if (Math.abs(cam.fov - fov) > 0.01) { cam.fov = fov; cam.updateProjectionMatrix(); }
      return;
    }
    // ölü: takım arkadaşını izle
    if (cam.fov !== BASE_FOV) { cam.fov = BASE_FOV; cam.updateProjectionMatrix(); }
    const t = G.game.spectateTarget(this);
    if (!t) {
      // ölü bedenin üstünden bak
      cam.position.set(this.pos.x, this.pos.y + 3.2, this.pos.z + 2.5);
      cam.lookAt(this.pos.x, this.pos.y + 0.4, this.pos.z);
      return;
    }
    const eye = t.eyePos(tmpV);
    const back = new THREE.Vector3(Math.sin(t.yaw), 0, Math.cos(t.yaw));
    const dir = back.clone().multiplyScalar(2.4).add(new THREE.Vector3(0, 0.55, 0)).normalize();
    const hit = raycastWorld(G.world.boxes, eye, dir, 2.6);
    const dist = hit ? Math.max(0.3, hit.t - 0.25) : 2.6;
    const target = eye.clone().addScaledVector(dir, dist);
    cam.position.lerp(target, Math.min(1, dt * 10));
    cam.rotation.order = 'YXZ';
    const look = eye.clone().addScaledVector(t.forward(tmpV2), 3);
    cam.lookAt(look);
  }
}
