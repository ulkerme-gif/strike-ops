// Ateş etme mantığı (oyuncu ve botlar ortak kullanır) + çok oyunculu senkron
import * as THREE from 'three';
import { raycastWorld } from './physics.js';
import { WEAPONS } from './config.js';
import { characterMuzzle } from './models.js';

const tmpO = new THREE.Vector3(), tmpD = new THREE.Vector3(), tmpE = new THREE.Vector3();
const r2 = v => Math.round(v * 100) / 100;
const r3 = v => Math.round(v * 1000) / 1000;

// Yön vektörü: yaw/pitch + ofsetler + rastgele koni
export function shotDir(yaw, pitch, offYaw, offPitch, spread, out = new THREE.Vector3()) {
  const y = yaw - offYaw, p = pitch + offPitch;
  const cp = Math.cos(p), sp = Math.sin(p), cy = Math.cos(y), sy = Math.sin(y);
  out.set(-sy * cp, sp, -cy * cp);
  if (spread > 0) {
    // koni içinde rastgele sapma (sağ ve yukarı vektörleri boyunca)
    const a = Math.random() * Math.PI * 2, r = Math.random() * spread;
    const ca = Math.cos(a) * r, sa = Math.sin(a) * r;
    out.x += cy * ca + sy * sp * sa;
    out.y += cp * sa;
    out.z += -sy * ca + cy * sp * sa;
    out.normalize();
  }
  return out;
}

// Başka bir oyuncunun atışının görsel/işitsel efekti (ağdan gelen)
export function showShotFx(G, s, e, k, n, w, tracer, quiet) {
  const def = WEAPONS[w] || {};
  const eye = s.eyePos(new THREE.Vector3());
  const f = s.forward(new THREE.Vector3());
  const muzzle = (s.model && characterMuzzle(s.model)) || eye.addScaledVector(f, 0.65).add(new THREE.Vector3(Math.cos(s.yaw) * 0.12, -0.2, -Math.sin(s.yaw) * 0.12));
  const end = new THREE.Vector3(e[0], e[1], e[2]);
  if (tracer) G.effects.tracer(muzzle, end);
  if (!quiet) {
    if (def.sound !== 'silenced') G.effects.muzzle(muzzle, w === 'awp' || !!def.pellets);
    G.audio.shot(def.sound || 'pistol', muzzle);
  }
  if (k === 2) G.effects.blood(end, end.clone().sub(muzzle).normalize());
  else if (k === 1 && n) G.effects.impact({ x: end.x, y: end.y, z: end.z, nx: n[0], ny: n[1], nz: n[2] });
}

// Bir mermi ateşle. Dönüş: { hitChar, part, point }
// quiet: pompalının 2. ve sonraki saçmaları (ses/namlu ışığı ilk saçmada çıkar)
export function fireBullet(G, shooter, origin, dir, def, muzzlePos, quiet = false) {
  const game = G.game;
  const maxDist = 150;
  const wh = raycastWorld(G.world.boxes, origin, dir, maxDist);
  let hitT = wh ? wh.t : maxDist;
  let hitChar = null, part = null;
  for (const c of game.chars) {
    if (c === shooter || !c.alive || c.team === shooter.team) continue;
    const r = c.hitTest(origin, dir, hitT);
    if (r && r.t < hitT) { hitT = r.t; hitChar = c; part = r.part; }
  }
  const end = tmpE.copy(origin).addScaledVector(dir, hitT);
  if (muzzlePos) G.effects.tracer(muzzlePos, end);
  const wet = !!(wh && wh.box && wh.box.kind === 'water');   // denizin görünmez duvarı: iz bırakma
  const kind = hitChar ? 2 : (wh && !wet) ? 1 : 0;
  const normal = wh && !hitChar ? [wh.nx, wh.ny, wh.nz] : null;

  // ---- çok oyunculu istemci: isabeti host'a bildir ----
  if (game.isClient) {
    if (hitChar) {
      G.effects.blood(end, dir);
      const head = part === 'head';
      G.hud.hitmarker(head, false);
      if (shooter._hitSnd !== G.time) { shooter._hitSnd = G.time; G.audio.hit(head, head && hitChar.helmet); }
    } else if (wh && !wet) { G.effects.impact(wh); if (!quiet) G.audio.impact(end); }
    G.net.send({ t: 'shot', w: def.id, e: [r2(end.x), r2(end.y), r2(end.z)], k: kind, n: normal, m: muzzlePos ? 1 : 0, q: quiet ? 1 : 0,
      h: hitChar ? { id: hitChar.id, p: part, d: r2(hitT) } : null, dir: [r3(dir.x), r3(dir.y), r3(dir.z)] });
    return { hitChar, part, point: end.clone() };
  }

  let res = null;
  if (hitChar) {
    const dmg = def.damage * Math.pow(def.rangeMod || 1, hitT / 12.7);
    res = hitChar.applyDamage(dmg, part, shooter, def.id, def.armorPen ?? 1, dir);
    G.effects.blood(end, dir);
    if (shooter.isPlayer && res) {
      G.hud.hitmarker(res.headshot, res.killed);
      if (shooter._hitSnd !== G.time) { shooter._hitSnd = G.time; G.audio.hit(res.headshot, res.helmet); }
    }
  } else if (wh && !wet) {
    G.effects.impact(wh);
    if (!quiet) G.audio.impact(end);
  }
  if (game.isHost) G.net.emit({ e: 'fx', s: shooter.id, w: def.id, x: [r2(end.x), r2(end.y), r2(end.z)], k: kind, n: normal, m: muzzlePos ? 1 : 0, q: quiet ? 1 : 0 });
  return { hitChar, part, point: end.clone(), res };
}

// Bıçak darbesi
export function knifeAttack(G, attacker, heavy) {
  const game = G.game;
  const o = attacker.eyePos(tmpO);
  const d = attacker.forward(tmpD);
  let best = null, bt = 1.9, part = null;
  for (const c of game.chars) {
    if (c === attacker || !c.alive || c.team === attacker.team) continue;
    const r = c.hitTest(o, d, bt);
    if (r && r.t < bt) { bt = r.t; best = c; part = r.part === 'head' ? 'chest' : r.part; }
  }
  if (best) {
    // arkadan bıçak = ağır hasar
    const back = Math.cos(best.yaw - attacker.yaw) > 0.5;
    const dmg = back ? (heavy ? 180 : 90) : (heavy ? 65 : 40);
    G.effects.blood(o.clone().addScaledVector(d, bt), d);
    if (game.isClient) {
      G.net.send({ t: 'knife', id: best.id, p: part, dmg });
      G.hud.hitmarker(false, false);
      return true;
    }
    const r = best.applyDamage(dmg, part, attacker, 'knife', 0.85, d);
    if (attacker.isPlayer && r) G.hud.hitmarker(false, r.killed);
    return true;
  }
  const wh = raycastWorld(G.world.boxes, o, d, 1.9);
  if (wh) { G.effects.impact(wh); G.audio.impact(wh); }
  return false;
}
