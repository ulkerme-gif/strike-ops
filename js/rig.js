// İskeletli (riglenmiş) karakterler: animasyon karışımı, yan yürüme, nişan eğimi
// ve kolların silahı tutması için iki kemikli IK. Birinci şahıs kollar da aynı kodu kullanır.
import * as THREE from 'three';

// ---------- iskelet tanımları ----------
// Unreal mankeni (T, FPS kolları) ve Rigify (CT) kemik adları
const SKELETONS = {
  ue: {
    test: b => b.has('pelvis') && b.has('spine_01'),
    hips: 'pelvis', spine: ['spine_01', 'spine_02', 'spine_03'], chest: 'spine_03', neck: 'neck_01', head: 'head',
    thighL: 'thigh_l', thighR: 'thigh_r',
    arm: s => ({ clav: `clavicle_${s}`, upper: `upperarm_${s}`, fore: `lowerarm_${s}`, hand: `hand_${s}`, twist: `lowerarm_twist_01_${s}` }),
    fingers: s => ({
      index: [`index_01_${s}`, `index_02_${s}`, `index_03_${s}`], middle: [`middle_01_${s}`, `middle_02_${s}`, `middle_03_${s}`],
      ring: [`ring_01_${s}`, `ring_02_${s}`, `ring_03_${s}`], pinky: [`pinky_01_${s}`, `pinky_02_${s}`, `pinky_03_${s}`],
      thumb: [`thumb_01_${s}`, `thumb_02_${s}`, `thumb_03_${s}`],
    }),
    side: { l: 'l', r: 'r' },
  },
  rigify: {
    test: b => b.has('DEF-spine') && b.has('DEF-spine003'),
    hips: 'DEF-spine', spine: ['DEF-spine.001', 'DEF-spine.002', 'DEF-spine.003'], chest: 'DEF-spine.003', neck: 'DEF-spine.004', head: 'DEF-spine.006',
    thighL: 'DEF-thigh.L', thighR: 'DEF-thigh.R',
    arm: s => ({ clav: `DEF-shoulder.${s}`, upper: `DEF-upper_arm.${s}`, fore: `DEF-forearm.${s}`, hand: `DEF-hand.${s}`, twist: `DEF-forearm.${s}.001` }),
    fingers: s => ({
      index: [`DEF-f_index.01.${s}`, `DEF-f_index.02.${s}`, `DEF-f_index.03.${s}`], middle: [`DEF-f_middle.01.${s}`, `DEF-f_middle.02.${s}`, `DEF-f_middle.03.${s}`],
      ring: [`DEF-f_ring.01.${s}`, `DEF-f_ring.02.${s}`, `DEF-f_ring.03.${s}`], pinky: [`DEF-f_pinky.01.${s}`, `DEF-f_pinky.02.${s}`, `DEF-f_pinky.03.${s}`],
      thumb: [`DEF-thumb.01.${s}`, `DEF-thumb.02.${s}`, `DEF-thumb.03.${s}`],
    }),
    side: { l: 'L', r: 'R' },
  },
};

const _v1 = new THREE.Vector3(), _v2 = new THREE.Vector3(), _v3 = new THREE.Vector3(), _v4 = new THREE.Vector3(), _v5 = new THREE.Vector3();
const _q1 = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _q3 = new THREE.Quaternion();
const _m1 = new THREE.Matrix4(), _m2 = new THREE.Matrix4();
const UP = new THREE.Vector3(0, 1, 0);

function wpos(o, out) { return out.setFromMatrixPosition(o.matrixWorld); }
function wquat(o, out) { o.matrixWorld.decompose(_v5, out, _v4); return out; }
function setWorldQuat(bone, q) {
  wquat(bone.parent, _q3);
  bone.quaternion.copy(_q3.invert().multiply(q));
  bone.updateMatrixWorld(true);
}
function rotateWorld(bone, dq) {
  wquat(bone, _q2);
  setWorldQuat(bone, _q2.premultiply(dq));
}
function basis(F, S, out) {
  // F ve S'den ortonormal taban (F, S⊥, F×S⊥)
  const f = _v1.copy(F).normalize();
  const s = _v2.copy(S).addScaledVector(f, -S.dot(f)).normalize();
  const n = _v3.crossVectors(f, s);
  return out.makeBasis(f, s, n);
}

// ---------- iskelet hazırlığı ----------
export function prepareRig(root) {
  // GLTFLoader kemik adlarından '.' gibi karakterleri siler (DEF-spine.003 -> DEF-spine003)
  const key = n => n.replace(/[.:\/\[\]]/g, '');
  const bones = new Map();
  root.traverse(o => { if (o.isBone) bones.set(key(o.name), o); });
  const names = new Set(bones.keys());
  const def = Object.values(SKELETONS).find(d => d.test(names));
  if (!def) return null;
  root.updateMatrixWorld(true);
  const get = n => bones.get(key(n)) || null;
  const rig = {
    def, bones,
    hips: get(def.hips), spine: def.spine.map(get).filter(Boolean), chest: get(def.chest), neck: get(def.neck), head: get(def.head),
    thighL: get(def.thighL), thighR: get(def.thighR),
    arms: {},
  };
  for (const side of ['l', 'r']) {
    const s = def.side[side];
    const a = def.arm(s);
    const arm = { clav: get(a.clav), upper: get(a.upper), fore: get(a.fore), hand: get(a.hand), twist: get(a.twist) };
    if (!arm.upper || !arm.fore || !arm.hand) continue;
    // el çerçevesi: F = bilek→orta parmak kökü, S = serçe→işaret (eklem ekseni)
    const fn = def.fingers(s);
    const fingers = {};
    for (const [k, arr] of Object.entries(fn)) fingers[k] = arr.map(get).filter(Boolean);
    const hp = wpos(arm.hand, new THREE.Vector3());
    const mid = fingers.middle[0] ? wpos(fingers.middle[0], new THREE.Vector3()) : null;
    const idx = fingers.index[0] ? wpos(fingers.index[0], new THREE.Vector3()) : null;
    const pin = fingers.pinky[0] ? wpos(fingers.pinky[0], new THREE.Vector3()) : null;
    const thb = fingers.thumb[1] ? wpos(fingers.thumb[1], new THREE.Vector3()) : null;
    if (mid && idx && pin) {
      const F = mid.clone().sub(hp).normalize();
      const S = idx.clone().sub(pin).normalize();
      const N = new THREE.Vector3().crossVectors(F, S);
      const qh = wquat(arm.hand, new THREE.Quaternion());
      const qhi = qh.clone().invert();
      arm.Fl = F.clone().applyQuaternion(qhi);
      arm.Sl = S.clone().applyQuaternion(qhi);
      arm.Ml = basis(arm.Fl, arm.Sl, new THREE.Matrix4());
      arm.MlInv = arm.Ml.clone().invert();
      // avuç tarafı: başparmak hangi yanda
      const palmSign = thb ? Math.sign(thb.clone().sub(hp).dot(N)) || 1 : 1;
      // S ekseni etrafında +açı parmak ucunu nereye götürür?
      const curlSign = Math.sign(new THREE.Vector3().crossVectors(S, F).dot(N) * palmSign) || 1;
      arm.palmSign = palmSign;
      // her parmak kemiği için yerel bükülme ekseni
      arm.fingerData = [];
      for (const [k, arr] of Object.entries(fingers)) {
        arr.forEach((b, i) => {
          const qb = wquat(b, new THREE.Quaternion());
          const qi = qb.clone().invert();
          const axis = S.clone().applyQuaternion(qi).normalize();
          const axisF = F.clone().applyQuaternion(qi).normalize();
          arm.fingerData.push({ bone: b, finger: k, i, rest: b.quaternion.clone(), axis, axisF, sign: curlSign, psign: palmSign });
        });
      }
    }
    arm.handLen = mid ? mid.distanceTo(hp) : 0.09;
    arm.a = wpos(arm.upper, _v1).distanceTo(wpos(arm.fore, _v2));
    arm.b = wpos(arm.fore, _v1).distanceTo(wpos(arm.hand, _v2));
    rig.arms[side] = arm;
  }
  return rig;
}

// İki kemikli IK: omuz sabit, el hedefe. pole: dirseğin gideceği yön (dünya noktası)
export function solveArm(arm, target, pole, F, S, curl, palm = 0, palmN = 0.28) {
  // hedef = avuç içi; el kemiği bilekte olduğundan bileği parmak yönünün tersine
  // ve avuç yüzeyinden geriye kaydır
  if (F && palm) {
    target = target.clone().addScaledVector(F, -palm * arm.handLen);
    if (palmN && S) {
      const P = new THREE.Vector3().crossVectors(F, S).normalize().multiplyScalar(arm.palmSign || 1);
      target.addScaledVector(P, -palmN * arm.handLen);
    }
  }
  const A = wpos(arm.upper, new THREE.Vector3());
  const a = arm.a, b = arm.b;
  const toT = _v1.copy(target).sub(A);
  let d = toT.length();
  const dir = toT.clone().divideScalar(d || 1);
  d = Math.min(Math.max(d, Math.abs(a - b) + 1e-3), (a + b) * 0.999);
  const cosA = (a * a + d * d - b * b) / (2 * a * d);
  const sinA = Math.sqrt(Math.max(0, 1 - cosA * cosA));
  const pp = _v2.copy(pole).sub(A);
  const perp = pp.addScaledVector(dir, -pp.dot(dir));
  if (perp.lengthSq() < 1e-8) perp.set(0, -1, 0);
  perp.normalize();
  const E = A.clone().addScaledVector(dir, a * cosA).addScaledVector(perp, a * sinA);
  const Tc = A.clone().addScaledVector(dir, d);
  // üst kol
  const B = wpos(arm.fore, _v3);
  _q1.setFromUnitVectors(B.sub(A).normalize(), _v4.copy(E).sub(A).normalize());
  rotateWorld(arm.upper, _q1);
  // ön kol
  const B2 = wpos(arm.fore, new THREE.Vector3());
  const C2 = wpos(arm.hand, _v3);
  _q1.setFromUnitVectors(C2.sub(B2).normalize(), _v4.copy(Tc).sub(B2).normalize());
  rotateWorld(arm.fore, _q1);
  // el yönü
  if (F && arm.Ml) {
    basis(F, S, _m1);
    _m2.multiplyMatrices(_m1, arm.MlInv);
    const qh = new THREE.Quaternion().setFromRotationMatrix(_m2);
    // ön kol bükülme kemiği dönüşün bir kısmını alsın (bilek burulması azalır)
    if (arm.twist) {
      wquat(arm.hand, _q2);
      const delta = qh.clone().multiply(_q2.clone().invert());
      const fa = _v4.copy(Tc).sub(B2).normalize();
      // delta'nın ön kol ekseni etrafındaki bileşeni (swing-twist)
      const r = new THREE.Vector3(delta.x, delta.y, delta.z);
      const p = fa.clone().multiplyScalar(r.dot(fa));
      const tw = new THREE.Quaternion(p.x, p.y, p.z, delta.w).normalize();
      const half = new THREE.Quaternion().slerp(tw, 0.5);
      rotateWorld(arm.twist, half);
    }
    setWorldQuat(arm.hand, qh);
  }
  if (curl && arm.fingerData) {
    for (const fd of arm.fingerData) {
      const c = curl[fd.finger] ?? curl.all ?? 0;
      if (fd.finger === 'thumb') {
        fd.bone.quaternion.copy(fd.rest);
        if (fd.i > 0) fd.bone.quaternion.multiply(_q1.setFromAxisAngle(fd.axis, c * 0.5 * fd.sign));
        continue;
      }
      const ang = c * (fd.i === 0 ? 0.9 : 1.0) * fd.sign;
      fd.bone.quaternion.copy(fd.rest).multiply(_q1.setFromAxisAngle(fd.axis, ang));
    }
    arm.hand.updateMatrixWorld(true);
    // başparmak: kökünü avuca doğru, parmakların üstüne çevir
    const th = arm.fingerData.filter(f => f.finger === 'thumb');
    if (th.length > 1 && F && S && (curl.thumb ?? curl.all)) {
      const c = curl.thumb ?? curl.all;
      const P = new THREE.Vector3().crossVectors(F, S).normalize().multiplyScalar(arm.palmSign || 1);
      const td = curl.thumbDir || [0.75, -0.45, 0.5];
      const want = new THREE.Vector3().addScaledVector(F, td[0]).addScaledVector(S, td[1]).addScaledVector(P, td[2]).normalize();
      const p0 = wpos(th[0].bone, new THREE.Vector3()), p1 = wpos(th[1].bone, new THREE.Vector3());
      const cur = p1.sub(p0).normalize();
      const k = Math.min(1, c);
      const tgt = cur.clone().lerp(want, k).normalize();
      _q1.setFromUnitVectors(cur, tgt);
      rotateWorld(th[0].bone, _q1);
    }
  }
}

// ---------- tutuş pozları (silah uzayında: +X sağ, +Y yukarı, -Z namlu) ----------
// F = bilekten parmak köküne, S = serçeden işaret parmağına
export const GRIPS = {
  rifle:   { r: { F: [-0.1, -0.2, -1], S: [0.1, 1, 0.2], curl: { all: 1.25, index: 0.75, thumb: 0.8 } },
             l: { F: [0.45, 0.1, -0.88], S: [-0.7, 0.55, -0.35], curl: { all: 0.85, thumb: 0.4 } } },
  pistol:  { r: { F: [-0.1, -0.25, -1], S: [0.1, 1, 0.15], curl: { all: 1.25, index: 0.7, thumb: 0.7 } },
             l: { F: [0.3, -0.35, -0.9], S: [0.05, 1, 0.25], curl: { all: 1.15, thumb: 0.5 } } },
  knife:   { r: { F: [0, -0.15, -1], S: [0.05, 1, 0.1], curl: { all: 1.4, thumb: 0.9 } } },
  grenade: { r: { F: [-0.1, 0.1, -1], S: [0, 1, 0.1], curl: { all: 1.1, thumb: 0.8 } } },
  c4:      { r: { F: [-0.5, 0, -0.85], S: [0, 1, 0], curl: { all: 0.6, thumb: 0.3 } },
             l: { F: [0.5, 0, -0.85], S: [0, 1, 0], curl: { all: 0.6, thumb: 0.3 } } },
};
export const gripKind = id => ({
  ak47: 'rifle', m4a1: 'rifle', m4a4: 'rifle', galil: 'rifle', famas: 'rifle', awp: 'rifle', xm1014: 'rifle', mp9: 'rifle', mac10: 'rifle',
  glock: 'pistol', usp: 'pistol', deagle: 'pistol', tec9: 'pistol', fiveseven: 'pistol', knife: 'knife',
  he: 'grenade', flash: 'grenade', smoke: 'grenade', molotov: 'grenade', incgrenade: 'grenade', c4: 'c4',
}[id] || 'pistol');

const tmpF = new THREE.Vector3(), tmpS = new THREE.Vector3();
export function gripDirs(g, q) {
  return [tmpF.set(...g.F).normalize().applyQuaternion(q).clone(), tmpS.set(...g.S).normalize().applyQuaternion(q).clone()];
}

// ---------- üçüncü şahıs karakter ----------
// silah çapası, göğüs kemiğine göre (karakter uzayı, ileri = -Z)
// omuz merkezine göre (iki üst kol kemiğinin ortası)
const ANCHOR = {
  rifle:   { pivot: [0.13, -0.02, -0.03], grip: [0, -0.09, -0.2] },
  pistol:  { pivot: [0.03, 0.0, 0], grip: [0.02, -0.12, -0.42] },
  knife:   { pivot: [0.17, -0.02, 0], grip: [0.03, -0.42, -0.2] },
  grenade: { pivot: [0.17, -0.02, 0], grip: [0.02, -0.36, -0.24] },
  c4:      { pivot: [0, -0.05, 0], grip: [0.1, -0.32, -0.3] },
};
const _right = new THREE.Vector3();

export class CharRig {
  constructor(model, gltfAnims, cfg) {
    this.model = model;                // ölçeklenmiş/döndürülmüş klon
    this.rig = prepareRig(model);
    this.cfg = cfg;
    this.mixer = new THREE.AnimationMixer(model);
    this.act = {};
    for (const c of gltfAnims) {
      const a = this.mixer.clipAction(c);
      a.enabled = true; a.setEffectiveWeight(0); a.play();
      this.act[c.name] = a;
    }
    if (this.act.death) { this.act.death.setLoop(THREE.LoopOnce); this.act.death.clampWhenFinished = true; this.act.death.stop(); }
    if (this.act.jump) { this.act.jump.setLoop(THREE.LoopOnce); this.act.jump.clampWhenFinished = true; }
    this.w = { idle: 1, walk: 0, run: 0, crouch: 0, jump: 0 };
    this.legYaw = 0; this.airT = 0; this.wasDead = false;
    this.anchor = new THREE.Object3D();
    this.gun = null; this.kind = 'rifle'; this.hands = null;
    this.muzzle = null;
  }

  setWeapon(w, kind) {
    if (this.gun) this.anchor.remove(this.gun);
    this.gun = w; this.kind = kind;
    this.hands = w ? w.userData.hands : null;
    this.muzzle = w ? w.userData.muzzle : null;
    if (w) this.anchor.add(w);
  }

  // st: { speed, vx, vz (dünya), yaw, pitch, crouch, onGround, dead, shotAge, reloading }
  update(dt, root, st) {
    const A = this.act, sp = this.cfg.speeds || {};
    // ---------- ölüm ----------
    if (st.dead) {
      if (!this.wasDead && A.death) {
        for (const k of Object.keys(this.w)) if (A[k]) A[k].setEffectiveWeight(0);
        A.death.reset(); A.death.setEffectiveWeight(1); A.death.play();
      }
      this.wasDead = true;
      if (this.gun) this.gun.visible = false;
      this.mixer.update(dt);
      return;
    }
    if (this.wasDead) { this.wasDead = false; if (A.death) A.death.stop(); if (this.gun) this.gun.visible = true; }
    // ---------- hareket yönü (yan / geri yürüme) ----------
    const cy = Math.cos(st.yaw), sy = Math.sin(st.yaw);
    const fwd = -st.vx * sy - st.vz * cy;     // ileri bileşen
    const right = st.vx * cy - st.vz * sy;    // sağ bileşen
    const speed = st.speed;
    let back = false, targetYaw = 0;
    if (speed > 0.4) {
      let ang = Math.atan2(-right, fwd);       // + = sola
      if (Math.abs(ang) > 1.95) { back = true; ang = ang > 0 ? ang - Math.PI : ang + Math.PI; }
      targetYaw = THREE.MathUtils.clamp(ang, -1.15, 1.15);
    }
    this.legYaw += (targetYaw - this.legYaw) * Math.min(1, dt * 10);
    // ---------- karışım ağırlıkları ----------
    this.airT = st.onGround ? 0 : this.airT + dt;
    const tw = { idle: 0, walk: 0, run: 0, crouch: 0, jump: 0 };
    if (this.airT > 0.12 && A.jump) {
      tw.jump = 1;
      if (this.w.jump < 0.05) { A.jump.reset(); A.jump.time = 0.22; A.jump.play(); }
    } else if (st.crouch > 0.5) tw.crouch = 1;
    else {
      const walkS = 2.2, runS = 4.6;
      if (speed < 0.3) tw.idle = 1;
      else if (speed < walkS) { const t = (speed - 0.3) / (walkS - 0.3); tw.idle = 1 - t; tw.walk = t; }
      else { const t = Math.min(1, (speed - walkS) / (runS - walkS)); tw.walk = 1 - t; tw.run = t; }
    }
    const k = Math.min(1, dt * 9);
    for (const n of Object.keys(tw)) {
      this.w[n] += (tw[n] - this.w[n]) * k;
      if (A[n]) A[n].setEffectiveWeight(this.w[n]);
    }
    const dirSign = back ? -1 : 1;
    if (A.walk) A.walk.timeScale = dirSign * THREE.MathUtils.clamp(speed / (sp.walk || 1.5), 0.5, 1.8);
    if (A.run) A.run.timeScale = dirSign * THREE.MathUtils.clamp(speed / (sp.run || 3.5), 0.6, 1.75);
    if (A.crouch) {
      if (speed < 0.25) { A.crouch.timeScale = 0; A.crouch.time += (0.0 - A.crouch.time) * Math.min(1, dt * 6); }
      else A.crouch.timeScale = dirSign * THREE.MathUtils.clamp(speed / (sp.crouch || 1.45), 0.4, 2);
    }
    this.mixer.update(dt);
    root.updateMatrixWorld(true);
    const R = this.rig;
    if (!R) return;
    // ---------- bacaklar hareket yönüne, gövde nişan yönüne ----------
    if (R.hips && Math.abs(this.legYaw) > 0.01) {
      _q1.setFromAxisAngle(UP, this.legYaw);
      rotateWorld(R.hips, _q1);
      const n = R.spine.length;
      for (let i = 0; i < Math.min(2, n); i++) { _q1.setFromAxisAngle(UP, -this.legYaw / Math.min(2, n)); rotateWorld(R.spine[i], _q1); }
    }
    // ---------- nişan eğimi ----------
    const rightAxis = _right.set(cy, 0, -sy);
    const pitch = THREE.MathUtils.clamp(st.pitch, -1.2, 1.2);
    for (const b of R.spine.slice(1)) { _q1.setFromAxisAngle(rightAxis, pitch * 0.3); rotateWorld(b, _q1); }
    if (R.head) { _q1.setFromAxisAngle(rightAxis, pitch * 0.3); rotateWorld(R.head, _q1); }
    // ---------- silah çapası ----------
    if (!this.gun || !R.arms.r || !R.arms.l) return;
    const an = ANCHOR[this.kind] || ANCHOR.rifle;
    const chestP = wpos(R.arms.r.upper, new THREE.Vector3()).add(wpos(R.arms.l.upper, _v3)).multiplyScalar(0.5);
    const qYaw = new THREE.Quaternion().setFromAxisAngle(UP, st.yaw);
    const qAim = qYaw.clone().multiply(_q1.setFromAxisAngle(_v4.set(1, 0, 0), pitch));
    const pivot = new THREE.Vector3(...an.pivot).applyQuaternion(qYaw).add(chestP);
    const kick = st.shotAge < 0.1 ? (0.1 - st.shotAge) * 0.4 : 0;
    const rl = st.reloading ? 1 : 0;
    const grip = new THREE.Vector3(an.grip[0], an.grip[1] - rl * 0.06, an.grip[2] + kick);
    const gripW = grip.applyQuaternion(qAim).add(pivot);
    // çapa: kök uzayında (kök = karakter grubu)
    this.anchor.position.copy(root.worldToLocal(gripW.clone()));
    const qRootInv = wquat(root, new THREE.Quaternion()).invert();
    const qGun = qAim.clone().multiply(_q1.setFromAxisAngle(_v4.set(1, 0, 0), rl * -0.35 + kick * 1.5));
    this.anchor.quaternion.copy(qRootInv.multiply(qGun));
    this.anchor.updateMatrixWorld(true);
    // ---------- kollar ----------
    const g = GRIPS[this.kind] || GRIPS.rifle;
    const qG = wquat(this.anchor, new THREE.Quaternion());
    const hr = this.hands && this.hands.r ? this.hands.r : [0, 0, 0];
    const armR = R.arms.r, armL = R.arms.l;
    const side = new THREE.Vector3(cy, 0, -sy);
    if (armR && g.r) {
      const [F, S] = gripDirs(g.r, qG);
      const sh = wpos(armR.upper, new THREE.Vector3());
      const pole = sh.clone().addScaledVector(side, 0.35).add(_v4.set(0, -0.8, 0)).addScaledVector(new THREE.Vector3(sy, 0, cy), 0.25);
      solveArm(armR, gripW, pole, F, S, g.r.curl, g.r.palm ?? 0.55);
    }
    if (armL && g.l && this.hands && this.hands.l) {
      const hl = this.hands.l;
      const lp = new THREE.Vector3(hl[0] - hr[0], hl[1] - hr[1] - rl * 0.12, hl[2] - hr[2] + rl * 0.12);
      if (this.kind === 'rifle') lp.y -= 0.02;
      const tgt = lp.applyQuaternion(qG).add(gripW);
      const [F, S] = gripDirs(g.l, qG);
      const sh = wpos(armL.upper, new THREE.Vector3());
      const pole = sh.clone().addScaledVector(side, -0.45).add(_v4.set(0, -0.8, 0)).addScaledVector(new THREE.Vector3(sy, 0, cy), 0.1);
      solveArm(armL, tgt, pole, F, S, g.l.curl, g.l.palm ?? 0.55);
    }
  }
}

// ---------- birinci şahıs kollar ----------
// Kol modeli kameraya göre sabit durur; eller her karede silahın kabzasına uzanır.
export class ViewArms {
  constructor(model, cfg) {
    this.model = model;
    this.rig = prepareRig(model);
    this.cfg = cfg;
  }
  // vm: görünüm modeli kökü (orijin = sağ el kabzası), kind: tutuş türü, hands: silah el noktaları
  solve(vm, kind, hands, opts = {}) {
    const R = this.rig; if (!R) return;
    // kol modelinin kendisini (iskelet kökü) kamera uzayında konumlandır
    const m = this.model;
    m.updateMatrixWorld(true);
    // önce dinlenme pozuna dön
    for (const b of R.bones.values()) if (b.userData.restQ) b.quaternion.copy(b.userData.restQ); else b.userData.restQ = b.quaternion.clone();
    m.updateMatrixWorld(true);
    vm.updateMatrixWorld(true);
    const g = GRIPS[kind] || GRIPS.rifle;
    const qG = wquat(vm, new THREE.Quaternion());
    const gripR = wpos(vm, new THREE.Vector3());
    const hr = hands && hands.r ? hands.r : [0, 0, 0];
    if (R.arms.r && g.r) {
      const [F, S] = gripDirs(g.r, qG);
      const sh = wpos(R.arms.r.upper, new THREE.Vector3());
      const pole = sh.clone().add(_v4.set(0.55, -1, 0.35));
      solveArm(R.arms.r, gripR, pole, F, S, g.r.curl, g.r.palm ?? 0.55);
    }
    if (R.arms.l) {
      if (g.l && hands && hands.l) {
        const hl = hands.l;
        const lp = new THREE.Vector3(hl[0] - hr[0], hl[1] - hr[1], hl[2] - hr[2]);
        if (opts.leftOffset) lp.add(opts.leftOffset);
        const tgt = vm.localToWorld(lp);
        const [F, S] = gripDirs(g.l, qG);
        const sh = wpos(R.arms.l.upper, new THREE.Vector3());
        const pole = sh.clone().add(_v4.set(-0.6, -1, 0.3));
        solveArm(R.arms.l, tgt, pole, F, S, g.l.curl, g.l.palm ?? 0.55);
      } else {
        // sol el görüş dışında, aşağıda
        const sh = wpos(R.arms.l.upper, new THREE.Vector3());
        solveArm(R.arms.l, sh.clone().add(_v4.set(-0.05, -0.55, -0.05)), sh.clone().add(_v4.set(-1, 0, 0.5)), null, null, { all: 0.6, thumb: 0.3 });
      }
    }
  }
}
