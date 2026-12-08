// Oyuncu ve botların ortak temel sınıfı: can, zırh, envanter, vuruş kutuları
import * as THREE from 'three';
import { PHYS, WEAPONS, PATTERNS, D2R, GRENADES } from './config.js';
import { buildCharacter, setCharacterWeapon, animateCharacter } from './models.js';
import { rayBox, raySphere } from './physics.js';

const tmpBox = { minX: 0, minY: 0, minZ: 0, maxX: 0, maxY: 0, maxZ: 0 };
export function emptyInventory() {
  const o = { primary: null, secondary: null };
  for (const g of GRENADES) o[g] = 0;
  return o;
}

export class Character {
  constructor(G, team, name) {
    this.G = G; this.team = team; this.name = name;
    this.isPlayer = false;
    this.pos = new THREE.Vector3(); this.vel = new THREE.Vector3();
    this.yaw = 0; this.pitch = 0;
    this.hp = 100; this.armor = 0; this.helmet = false;
    this.alive = true; this.crouch = 0; this.onGround = true;
    this.hw = PHYS.halfWidth; this.height = PHYS.standHeight;
    this.money = 800; this.kills = 0; this.deaths = 0;
    this.inv = emptyInventory();
    this.slot = 'secondary'; this.grenadeType = 'he';
    this.hasBomb = false; this.defuseKit = false;
    this.model = buildCharacter(team);
    G.scene.add(this.model);
    this.walkPhase = 0; this.deathT = 0; this.blind = 0; this.blindMax = 0;
    this.stepDist = 0; this.tagT = 0;
    this.reloadT = 0; this.fireCd = 0; this.recoil = 0; this.lastShot = -9; this.deployT = 1;
    this.scope = 0;
  }

  // Source motoru tarzı hareket (yer sürtünmesi + ivmelenme + hava strafe)
  applyMovement(wx, wz, wishSpeed, dt, jump) {
    const v = this.vel;
    let jumped = false;
    if (this.onGround && jump) { v.y = PHYS.jumpVel; this.onGround = false; jumped = true; }
    if (this.onGround) {
      const sp = Math.hypot(v.x, v.z);
      if (sp > 0.001) {
        const control = Math.max(sp, PHYS.stopSpeed);
        const ns = Math.max(0, sp - control * PHYS.friction * dt);
        v.x *= ns / sp; v.z *= ns / sp;
      }
      this.accelerate(wx, wz, wishSpeed, PHYS.accel, dt, wishSpeed);
    } else {
      this.accelerate(wx, wz, Math.min(wishSpeed, PHYS.airWishCap), PHYS.airAccel, dt, wishSpeed);
    }
    v.y -= PHYS.gravity * dt;
    return jumped;
  }

  accelerate(wx, wz, wishSpeed, accel, dt, fullWish) {
    if (wishSpeed <= 0) return;
    const cur = this.vel.x * wx + this.vel.z * wz;
    const add = wishSpeed - cur;
    if (add <= 0) return;
    const a = Math.min(accel * dt * fullWish, add);
    this.vel.x += a * wx; this.vel.z += a * wz;
  }

  dispose() { this.G.scene.remove(this.model); }

  get eyeHeight() { return PHYS.standEye + (PHYS.crouchEye - PHYS.standEye) * this.crouch; }
  eyePos(out = new THREE.Vector3()) { return out.set(this.pos.x, this.pos.y + this.eyeHeight, this.pos.z); }
  forward(out = new THREE.Vector3()) {
    const cp = Math.cos(this.pitch);
    return out.set(-Math.sin(this.yaw) * cp, Math.sin(this.pitch), -Math.cos(this.yaw) * cp);
  }

  // ---------- envanter ----------
  defaultPistol() { return this.team === 'T' ? 'glock' : 'usp'; }
  give(id) {
    const d = WEAPONS[id];
    this.invSeq = (this.invSeq || 0) + 1;
    if (d.slot === 'grenade') { this.inv[id] = Math.min(d.max, this.inv[id] + 1); return; }
    this.inv[d.slot] = { id, mag: d.mag, reserve: d.reserve };
  }
  resetLoadout() {
    this.inv = emptyInventory();
    this.invReset = (this.invReset || 0) + 1;
    this.give(this.defaultPistol());
    this.armor = 0; this.helmet = false; this.defuseKit = false;
    this.slot = 'secondary';
  }
  weaponId() {
    switch (this.slot) {
      case 'primary': return this.inv.primary ? this.inv.primary.id : 'knife';
      case 'secondary': return this.inv.secondary ? this.inv.secondary.id : 'knife';
      case 'grenade': return this.grenadeType;
      case 'bomb': return 'c4';
      default: return 'knife';
    }
  }
  weaponState() { return this.slot === 'primary' ? this.inv.primary : this.slot === 'secondary' ? this.inv.secondary : null; }
  def() { return WEAPONS[this.weaponId()]; }
  bestSlot() { return this.inv.primary ? 'primary' : this.inv.secondary ? 'secondary' : 'knife'; }
  grenadeCount() { let n = 0; for (const g of GRENADES) n += this.inv[g] || 0; return n; }

  // ---------- şarjör değiştirme (pompalıda fişekler tek tek) ----------
  beginReload(d) {
    this.shellReload = !!d.shells;
    this.reloadT = d.shells ? d.reloadStart + d.reloadShell : d.reload;
    this.reloadTotal = this.reloadT;
  }
  // true: bir fişek/şarjör yerine oturdu
  tickReload(dt, d, ws) {
    if (this.reloadT <= 0) return false;
    this.reloadT -= dt;
    if (this.reloadT > 0) return false;
    this.reloadT = 0;
    if (!ws) return false;
    if (d.shells) {
      if (ws.reserve > 0 && ws.mag < d.mag) { ws.mag++; ws.reserve--; }
      if (ws.mag < d.mag && ws.reserve > 0) { this.reloadT = d.reloadShell; this.reloadTotal = d.reloadShell; }
      return true;
    }
    const take = Math.min(d.mag - ws.mag, ws.reserve);
    ws.mag += take; ws.reserve -= take;
    return true;
  }

  moveSpeed() {
    const d = this.def();
    let s = d.speed || 6.1;
    if (d.id === 'awp' && this.scope > 0) s = d.scopedSpeed;
    if (this.tagT > 0) s *= 0.55;
    return s;
  }

  // Mermi saçılımı (radyan)
  spreadNow() {
    const d = this.def();
    if (!d.spread) return 0;
    const sp = d.spread;
    let base = this.crouch > 0.5 ? sp.crouch : sp.stand;
    if (d.id === 'awp' && this.scope > 0) base = sp.scoped;
    const hs = Math.hypot(this.vel.x, this.vel.z);
    const max = d.speed;
    const mf = Math.min(1, Math.max(0, (hs - max * 0.34) / (max * 0.66)));
    let s = base + mf * sp.move;
    if (!this.onGround) s += sp.air;
    if (!d.pattern) s += Math.min(this.recoil, 4) * 0.004;
    else s += Math.min(this.recoil, 10) * 0.0012;
    return s;
  }

  recoilOffset() {
    const d = this.def();
    if (d.pattern) {
      const P = PATTERNS[d.pattern];
      const i = Math.min(P.length - 1, Math.max(0, Math.floor(this.recoil)));
      const f = this.recoil - Math.floor(this.recoil);
      const a = P[i], b = P[Math.min(P.length - 1, i + 1)];
      return [(a[0] + (b[0] - a[0]) * f) * D2R, (a[1] + (b[1] - a[1]) * f) * D2R];
    }
    if (d.kick) return [0, Math.min(this.recoil, 5) * d.kick * D2R];
    return [0, 0];
  }

  updateRecoil(dt) {
    const d = this.def();
    const rate = d.rpm ? 60 / d.rpm : 0.3;
    if (this.G.time - this.lastShot > rate * 1.15) this.recoil = Math.max(0, this.recoil - dt * (d.recover || 10));
  }

  // ---------- vuruş testi ----------
  hitTest(o, dir, maxT) {
    if (!this.alive) return null;
    const px = this.pos.x, py = this.pos.y, pz = this.pos.z;
    // hızlı eleme
    const cx = px - o.x, cz = pz - o.z;
    const along = cx * dir.x + cz * dir.z;
    const hd = Math.hypot(dir.x, dir.z) || 1e-6;
    const perp = Math.abs(cx * dir.z - cz * dir.x) / hd;
    if (perp > 1.0 || along < -1) return null;
    const c = this.crouch, k = 1 - 0.28 * c;
    let best = null, bt = maxT;
    const hy = py + PHYS.standEye + 0.04 + (PHYS.crouchEye - PHYS.standEye) * c;
    const th = raySphere(o.x, o.y, o.z, dir.x, dir.y, dir.z, px, hy, pz, 0.145);
    if (th >= 0 && th < bt) { bt = th; best = 'head'; }
    const parts = [['chest', 0.24, 1.13 * k, 1.5 * k], ['stomach', 0.22, 0.85 * k, 1.13 * k], ['legs', 0.2, 0, 0.85 * k]];
    for (const [name, w, y0, y1] of parts) {
      tmpBox.minX = px - w; tmpBox.maxX = px + w; tmpBox.minZ = pz - w; tmpBox.maxZ = pz + w;
      tmpBox.minY = py + y0; tmpBox.maxY = py + y1;
      const t = rayBox(o.x, o.y, o.z, dir.x, dir.y, dir.z, tmpBox, bt, null);
      if (t >= 0 && t < bt) { bt = t; best = name; }
    }
    return best ? { t: bt, part: best } : null;
  }

  applyDamage(raw, part, attacker, weaponId, armorPen, dir, explosive = false) {
    if (!this.alive) return null;
    const mult = { head: 4, chest: 1, stomach: 1.25, legs: 0.75 }[part] || 1;
    let d = raw * mult;
    const armored = this.armor > 0 && (part === 'head' ? this.helmet : part !== 'legs');
    if (armored) {
      const reduced = d * armorPen;
      this.armor = Math.max(0, Math.round(this.armor - (d - reduced) * 0.5));
      d = reduced;
    }
    d = Math.max(1, Math.floor(d));
    this.hp -= d;
    this.tagT = 0.35;
    this.lastHitBy = attacker; this.lastHitDir = dir;
    this.onHurt(d, attacker, dir, part);
    let killed = false;
    if (this.hp <= 0) {
      this.hp = 0; killed = true;
      this.die(attacker, weaponId, part === 'head' && !explosive);
    }
    return { damage: d, killed, headshot: part === 'head', helmet: armored && part === 'head' };
  }

  onHurt() {}

  flashed(dur) {
    if (dur <= this.blind) return;
    this.blind = dur; this.blindMax = dur;
  }

  die(attacker, weaponId, headshot) {
    this.alive = false;
    this.deathT = 0;
    this.deaths++;
    this.vel.set(0, 0, 0);
    this.G.game.onKill(this, attacker, weaponId, headshot);
  }

  updateModel(dt, visible = true) {
    const m = this.model;
    m.visible = visible;
    if (!visible) return;
    m.position.copy(this.pos);
    m.rotation.y = this.yaw;
    const sp = Math.hypot(this.vel.x, this.vel.z);
    if (this.alive) {
      this.walkPhase += dt * sp * 1.9;
      setCharacterWeapon(m, this.weaponId() === 'c4' ? 'c4' : this.weaponId());
    } else this.deathT += dt;
    // ekranda görünmeyen karakterin iskelet animasyonu atlanır (geçen süre birikir, görününce telafi edilir);
    // uzaktakiler yarım hızda güncellenir. Botların yapay zekâsı ve vuruş kutuları bundan etkilenmez.
    const G = this.G;
    if (!this.isPlayer && G.inView) {
      const d2 = G.camera.position.distanceToSquared(this.pos);
      let skip = d2 > 4 && !G.inView(this.pos, 2.2);
      if (!skip && d2 > 35 * 35) skip = (this._lod = !this._lod);
      if (skip) { this._animAcc = Math.min(0.5, (this._animAcc || 0) + dt); return; }
      if (this._animAcc) { dt += this._animAcc; this._animAcc = 0; }
    }
    const st = this._st || (this._st = {});
    st.speed = sp; st.vx = this.vel.x; st.vz = this.vel.z; st.yaw = this.yaw; st.pitch = this.pitch;
    st.crouch = this.crouch; st.onGround = this.onGround; st.dead = !this.alive;
    st.shotAge = this.G.time - this.lastShot; st.reloading = this.reloadT > 0;
    animateCharacter(m, dt, sp, this.crouch, this.pitch, this.walkPhase, !this.alive, this.deathT, st);
  }
}
