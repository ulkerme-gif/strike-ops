// Prosedürel silah ve karakter modelleri + isteğe bağlı GLB yükleme
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { ASSETS } from './assets-config.js';

const M = {};
function mat(key, color, rough = 0.6, metal = 0.2) {
  if (!M[key]) M[key] = new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal });
  return M[key];
}
const metalDark = () => mat('metalDark', 0x45484d, 0.38, 0.55);
const metalBlack = () => mat('metalBlack', 0x2e3034, 0.42, 0.45);
const polymer = () => mat('polymer', 0x35373a, 0.7, 0.05);
const wood = () => mat('wood', 0x8a4f24, 0.5, 0.0);
const woodDark = () => mat('woodDark', 0x5a3318, 0.55, 0.0);
const steel = () => mat('steel', 0xc8ccd2, 0.22, 0.9);
const silver = () => mat('silver', 0xb0b4b9, 0.28, 0.85);
const awpGreen = () => mat('awpGreen', 0x4f6136, 0.65, 0.05);
const glove = () => mat('glove', 0x2a2724, 0.85, 0.0);

const GEO = new Map();
function rbox(w, h, d) {
  const k = w + '|' + h + '|' + d;
  let g = GEO.get(k);
  if (!g) { g = new RoundedBoxGeometry(w, h, d, 2, Math.min(w, h, d) * 0.22); GEO.set(k, g); }
  return g;
}

function B(p, w, h, d, m, x, y, z, rx = 0, ry = 0, rz = 0) {
  const o = new THREE.Mesh(rbox(w, h, d), m);
  o.position.set(x, y, z); o.rotation.set(rx, ry, rz);
  p.add(o); return o;
}
function C(p, r, len, m, x, y, z, seg = 12, r2 = r) {
  const o = new THREE.Mesh(new THREE.CylinderGeometry(r, r2, len, seg), m);
  o.rotation.x = Math.PI / 2; o.position.set(x, y, z);
  p.add(o); return o;
}
function muzzle(g, x, y, z) { const m = new THREE.Object3D(); m.position.set(x, y, z); g.add(m); g.userData.muzzle = m; }

// Silahlar: namlu -Z yönünde, kabza orijine yakın. userData.hands = { r: [..], l: [..] }
const BUILDERS = {
  ak47() {
    const g = new THREE.Group();
    B(g, 0.055, 0.075, 0.40, metalDark(), 0, 0, -0.08);
    B(g, 0.05, 0.022, 0.34, metalBlack(), 0, 0.046, -0.05);
    B(g, 0.062, 0.058, 0.2, wood(), 0, -0.004, -0.38);
    B(g, 0.05, 0.03, 0.17, wood(), 0, 0.043, -0.37);
    C(g, 0.011, 0.32, metalDark(), 0, 0.012, -0.62);
    B(g, 0.012, 0.055, 0.02, metalDark(), 0, 0.042, -0.70);
    C(g, 0.017, 0.06, metalBlack(), 0, 0.012, -0.79);
    B(g, 0.03, 0.016, 0.04, metalDark(), 0, 0.052, -0.24);
    B(g, 0.036, 0.14, 0.075, mat('akmag', 0x6b3a1a, 0.5, 0.3), 0, -0.1, -0.16, 0.18);
    B(g, 0.036, 0.12, 0.07, mat('akmag', 0x6b3a1a, 0.5, 0.3), 0, -0.21, -0.2, 0.45);
    B(g, 0.036, 0.11, 0.045, woodDark(), 0, -0.085, 0.06, -0.35);
    B(g, 0.01, 0.012, 0.07, metalDark(), 0, -0.045, -0.01);
    B(g, 0.042, 0.085, 0.30, wood(), 0, -0.035, 0.27, 0.1);
    B(g, 0.044, 0.115, 0.02, metalBlack(), 0, -0.058, 0.42, 0.1);
    muzzle(g, 0, 0.012, -0.83);
    g.userData.hands = { r: [0, -0.07, 0.07], l: [0, -0.03, -0.36] };
    return g;
  },
  m4a1() {
    const g = new THREE.Group();
    B(g, 0.05, 0.07, 0.25, metalBlack(), 0, -0.005, -0.03);
    B(g, 0.052, 0.058, 0.30, metalDark(), 0, 0.055, -0.07);
    B(g, 0.03, 0.016, 0.30, metalBlack(), 0, 0.092, -0.07);
    B(g, 0.022, 0.04, 0.05, metalBlack(), 0, 0.12, 0.04);
    B(g, 0.012, 0.075, 0.02, metalBlack(), 0, 0.09, -0.46);
    B(g, 0.062, 0.066, 0.26, polymer(), 0, 0.045, -0.35);
    C(g, 0.01, 0.2, metalDark(), 0, 0.045, -0.58);
    C(g, 0.015, 0.05, metalBlack(), 0, 0.045, -0.7);
    B(g, 0.03, 0.16, 0.07, metalDark(), 0, -0.11, -0.1, 0.14);
    B(g, 0.036, 0.11, 0.045, polymer(), 0, -0.08, 0.07, -0.35);
    C(g, 0.016, 0.16, metalBlack(), 0, 0.04, 0.17);
    B(g, 0.046, 0.1, 0.16, polymer(), 0, 0.02, 0.28);
    muzzle(g, 0, 0.045, -0.73);
    g.userData.hands = { r: [0, -0.07, 0.07], l: [0, 0.0, -0.34] };
    return g;
  },
  awp() {
    const g = new THREE.Group();
    B(g, 0.06, 0.08, 0.62, awpGreen(), 0, 0, -0.02);
    B(g, 0.05, 0.15, 0.26, awpGreen(), 0, -0.045, 0.34);
    B(g, 0.04, 0.1, 0.05, awpGreen(), 0, -0.1, 0.1, -0.3);
    C(g, 0.014, 0.5, metalDark(), 0, 0.02, -0.57);
    C(g, 0.021, 0.07, metalBlack(), 0, 0.02, -0.85);
    C(g, 0.024, 0.3, metalBlack(), 0, 0.105, -0.04);
    C(g, 0.034, 0.07, metalBlack(), 0, 0.105, -0.22, 14, 0.026);
    C(g, 0.03, 0.06, metalBlack(), 0, 0.105, 0.13, 14, 0.026);
    B(g, 0.02, 0.04, 0.02, metalBlack(), 0, 0.065, -0.12);
    B(g, 0.02, 0.04, 0.02, metalBlack(), 0, 0.065, 0.06);
    B(g, 0.06, 0.012, 0.012, steel(), 0.04, 0.03, 0.08);
    B(g, 0.04, 0.07, 0.08, metalBlack(), 0, -0.07, -0.06);
    muzzle(g, 0, 0.02, -0.9);
    g.userData.hands = { r: [0, -0.1, 0.11], l: [0, -0.04, -0.3] };
    return g;
  },
  mp9() {
    const g = new THREE.Group();
    B(g, 0.045, 0.07, 0.28, polymer(), 0, 0.02, -0.06);
    B(g, 0.03, 0.02, 0.2, metalBlack(), 0, 0.064, -0.06);
    B(g, 0.03, 0.09, 0.035, polymer(), 0, -0.06, -0.17);
    B(g, 0.032, 0.17, 0.045, metalDark(), 0, -0.1, 0.03, -0.15);
    C(g, 0.011, 0.07, metalDark(), 0, 0.02, -0.23);
    B(g, 0.04, 0.025, 0.16, polymer(), 0, 0.03, 0.15);
    muzzle(g, 0, 0.02, -0.27);
    g.userData.hands = { r: [0, -0.07, 0.03], l: [0, -0.08, -0.17] };
    return g;
  },
  deagle() {
    const g = new THREE.Group();
    B(g, 0.036, 0.05, 0.25, silver(), 0, 0.03, -0.08);
    B(g, 0.032, 0.03, 0.2, mat('dsilver', 0x6c6f73, 0.35, 0.8), 0, -0.005, -0.06);
    B(g, 0.035, 0.12, 0.055, polymer(), 0, -0.07, 0.02, -0.25);
    B(g, 0.008, 0.012, 0.05, metalDark(), 0, -0.035, -0.04);
    muzzle(g, 0, 0.035, -0.21);
    g.userData.hands = { r: [0, -0.07, 0.02], l: [-0.02, -0.08, 0.0] };
    return g;
  },
  glock() {
    const g = new THREE.Group();
    B(g, 0.03, 0.04, 0.19, metalBlack(), 0, 0.03, -0.06);
    B(g, 0.03, 0.025, 0.17, polymer(), 0, 0, -0.05);
    B(g, 0.03, 0.1, 0.05, polymer(), 0, -0.06, 0.015, -0.3);
    muzzle(g, 0, 0.03, -0.155);
    g.userData.hands = { r: [0, -0.06, 0.015], l: [-0.02, -0.07, 0.0] };
    return g;
  },
  usp() {
    const g = new THREE.Group();
    B(g, 0.031, 0.04, 0.2, mat('uspslide', 0x3a3b3e, 0.4, 0.6), 0, 0.03, -0.06);
    B(g, 0.03, 0.025, 0.18, polymer(), 0, 0, -0.05);
    B(g, 0.031, 0.1, 0.05, polymer(), 0, -0.06, 0.015, -0.3);
    C(g, 0.017, 0.16, metalBlack(), 0, 0.03, -0.24);
    muzzle(g, 0, 0.03, -0.33);
    g.userData.hands = { r: [0, -0.06, 0.015], l: [-0.02, -0.07, 0.0] };
    return g;
  },
  knife() {
    const g = new THREE.Group();
    B(g, 0.026, 0.032, 0.11, polymer(), 0, 0, 0.01);
    B(g, 0.045, 0.04, 0.012, steel(), 0, 0, -0.05);
    B(g, 0.005, 0.036, 0.17, steel(), 0, 0.004, -0.14);
    B(g, 0.005, 0.02, 0.04, steel(), 0, 0.012, -0.235, 0.5);
    muzzle(g, 0, 0, -0.25);
    g.userData.hands = { r: [0, 0, 0.01] };
    return g;
  },
  he() { return grenade(0x4a5a2a, 0.034, 0.075); },
  flash() { return grenade(0xb8b8b0, 0.028, 0.11); },
  smoke() { return grenade(0x5a5f63, 0.032, 0.12, true); },
  c4() {
    const g = new THREE.Group();
    B(g, 0.17, 0.055, 0.11, mat('c4', 0xa08a5c, 0.8, 0), 0, 0, 0);
    B(g, 0.08, 0.012, 0.06, mat('c4disp', 0x1a3a1a, 0.4, 0), 0.02, 0.033, 0);
    B(g, 0.02, 0.01, 0.1, mat('wire', 0xaa2222, 0.6, 0), -0.06, 0.03, 0);
    muzzle(g, 0, 0, -0.06);
    g.userData.hands = { r: [0.06, -0.02, 0.03], l: [-0.06, -0.02, 0.03] };
    return g;
  },
};

function grenade(color, r, len, stripe) {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, 14), mat('gren' + color, color, 0.6, 0.3));
  g.add(body);
  if (stripe) B(g, r * 2.05, 0.015, r * 2.05, mat('stripe', 0xd8d8d0, 0.6, 0), 0, 0.02, 0);
  const top = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.45, r * 0.5, 0.025, 10), metalDark());
  top.position.y = len / 2 + 0.012; g.add(top);
  B(g, 0.01, 0.06, 0.018, steel(), r + 0.004, len / 2 - 0.02, 0);
  muzzle(g, 0, len / 2, 0);
  g.userData.hands = { r: [0, -0.02, 0.02] };
  return g;
}

// ---------- GLB yükleme ----------
const loaded = { weapons: {}, characters: {} };
const loader = new GLTFLoader();

function fitObject(obj, targetLen, rot, offset) {
  obj.rotation.set(rot[0], rot[1], rot[2]);
  const wrap = new THREE.Group();
  wrap.add(obj);
  wrap.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(wrap);
  const size = box.getSize(new THREE.Vector3());
  const s = targetLen / Math.max(size.x, size.y, size.z, 1e-4);
  obj.scale.multiplyScalar(s);
  wrap.updateMatrixWorld(true);
  const box2 = new THREE.Box3().setFromObject(wrap);
  const c = box2.getCenter(new THREE.Vector3());
  obj.position.sub(c).add(new THREE.Vector3(offset[0], offset[1], offset[2]));
  return wrap;
}

export async function loadAssets(onProgress) {
  const jobs = [];
  for (const [id, cfg] of Object.entries(ASSETS.weapons)) {
    if (!cfg.url) continue;
    jobs.push(loader.loadAsync(cfg.url).then(gltf => {
      loaded.weapons[id] = { scene: gltf.scene, cfg };
    }).catch(e => console.warn('Silah modeli yüklenemedi:', id, e)));
  }
  for (const [team, cfg] of Object.entries(ASSETS.characters)) {
    if (!cfg.url) continue;
    jobs.push(loader.loadAsync(cfg.url).then(gltf => {
      loaded.characters[team] = { gltf, cfg };
    }).catch(e => console.warn('Karakter modeli yüklenemedi:', team, e)));
  }
  let done = 0;
  for (const j of jobs) j.then(() => onProgress && onProgress(++done / jobs.length));
  await Promise.all(jobs);
}

export function buildWeapon(id) {
  const L = loaded.weapons[id];
  if (L) {
    const obj = L.scene.clone(true);
    const g = fitObject(obj, L.cfg.length, L.cfg.rot, L.cfg.offset);
    const proc = BUILDERS[id] ? BUILDERS[id]() : null;
    g.userData.hands = proc ? proc.userData.hands : { r: [0, -0.06, 0.05], l: [0, -0.03, -0.3] };
    const mz = new THREE.Object3D();
    mz.position.set(0, 0, -L.cfg.length / 2);
    g.add(mz); g.userData.muzzle = mz;
    g.traverse(o => { if (o.isMesh) { o.castShadow = true; } });
    return g;
  }
  const b = BUILDERS[id] || BUILDERS.glock;
  return b();
}

// ---------- Birinci şahıs kollar ----------
function limb(parent, from, to, thick, m) {
  const a = new THREE.Vector3(...from), b = new THREE.Vector3(...to);
  const len = a.distanceTo(b);
  const o = new THREE.Mesh(new RoundedBoxGeometry(thick, len, thick, 2, thick * 0.35), m);
  o.position.copy(a).add(b).multiplyScalar(0.5);
  o.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize());
  parent.add(o);
  return o;
}

export function buildViewmodel(id, team) {
  const root = new THREE.Group();
  const w = buildWeapon(id);
  root.add(w);
  const sleeve = mat('sleeve' + team, team === 'T' ? 0x8a7450 : 0x3d5173, 0.9, 0);
  const sleeve2 = mat('cuff' + team, team === 'T' ? 0x6e5c3e : 0x2f405c, 0.9, 0);
  const h = w.userData.hands;
  const twoHand = !!h.l;
  if (h.r) {
    const hr = h.r;
    const elbowR = [hr[0] + 0.13, hr[1] - 0.2, hr[2] + 0.25];
    limb(root, [hr[0] + 0.18, hr[1] - 0.35, hr[2] + 0.55], elbowR, 0.085, sleeve);
    limb(root, elbowR, [hr[0] + 0.01, hr[1] - 0.02, hr[2] + 0.05], 0.07, sleeve2);
    B(root, 0.06, 0.075, 0.09, glove(), hr[0] + 0.005, hr[1] - 0.005, hr[2], -0.3);
  }
  if (twoHand) {
    const hl = h.l;
    const elbowL = [hl[0] - 0.2, hl[1] - 0.22, hl[2] + 0.2];
    limb(root, [hl[0] - 0.32, hl[1] - 0.35, hl[2] + 0.55], elbowL, 0.085, sleeve);
    limb(root, elbowL, [hl[0] - 0.02, hl[1] - 0.03, hl[2] + 0.02], 0.07, sleeve2);
    B(root, 0.065, 0.06, 0.09, glove(), hl[0] - 0.012, hl[1] - 0.02, hl[2], 0, 0, 0.3);
  }
  root.userData.muzzle = w.userData.muzzle;
  root.userData.weapon = w;
  root.traverse(o => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = false; o.frustumCulled = false; } });
  return root;
}

// ---------- Karakterler ----------
export function buildCharacter(team) {
  const L = loaded.characters[team];
  if (L) return buildGLBCharacter(L, team);
  const T = team === 'T';
  const cloth = mat('cloth' + team, T ? 0x8b7550 : 0x2f3f5c, 0.9, 0);
  const pants = mat('pants' + team, T ? 0x5c5040 : 0x283449, 0.9, 0);
  const vestM = mat('vest' + team, T ? 0x47483a : 0x1c222c, 0.8, 0.05);
  const skin = mat('skin', 0xc39072, 0.8, 0);
  const boots = mat('boots', 0x221d18, 0.8, 0);
  const head = mat('headgear' + team, T ? 0x262626 : 0x202733, 0.8, 0.1);
  const accent = mat('accent' + team, T ? 0x6d3b20 : 0x3a6ea5, 0.7, 0);

  const root = new THREE.Group();
  const body = new THREE.Group(); root.add(body);
  const hips = new THREE.Group(); hips.position.y = 0.92; body.add(hips);
  B(hips, 0.36, 0.18, 0.22, pants, 0, 0, 0);
  const legs = [];
  for (const s of [-1, 1]) {
    const thigh = new THREE.Group(); thigh.position.set(s * 0.1, -0.04, 0); hips.add(thigh);
    B(thigh, 0.16, 0.46, 0.18, pants, 0, -0.23, 0);
    const knee = new THREE.Group(); knee.position.y = -0.46; thigh.add(knee);
    B(knee, 0.14, 0.42, 0.16, pants, 0, -0.21, 0);
    B(knee, 0.15, 0.1, 0.27, boots, 0, -0.42, -0.04);
    if (!T) B(knee, 0.155, 0.12, 0.17, vestM, 0, -0.02, -0.01); // dizlik
    legs.push({ thigh, knee });
  }
  const spine = new THREE.Group(); spine.position.y = 0.08; hips.add(spine);
  B(spine, 0.4, 0.52, 0.23, cloth, 0, 0.27, 0);
  B(spine, 0.44, 0.38, 0.28, vestM, 0, 0.3, 0);
  B(spine, 0.12, 0.1, 0.03, accent, 0.1, 0.36, -0.145);
  B(spine, 0.1, 0.12, 0.05, vestM, -0.12, 0.2, -0.16);
  B(spine, 0.1, 0.12, 0.05, vestM, 0.02, 0.2, -0.16);
  const neck = new THREE.Group(); neck.position.y = 0.56; spine.add(neck);
  if (T) {
    B(neck, 0.21, 0.25, 0.23, head, 0, 0.13, 0);
    B(neck, 0.17, 0.045, 0.02, skin, 0, 0.16, -0.112);
    B(neck, 0.1, 0.06, 0.02, mat('eyes', 0x111111, 0.5, 0), 0, 0.16, -0.122);
  } else {
    B(neck, 0.2, 0.23, 0.21, skin, 0, 0.12, 0);
    B(neck, 0.25, 0.12, 0.26, head, 0, 0.25, 0.005);
    B(neck, 0.18, 0.05, 0.03, mat('goggles', 0x111820, 0.2, 0.5), 0, 0.15, -0.105);
    B(neck, 0.16, 0.06, 0.03, head, 0, 0.06, -0.1);
  }
  // kollar (silahı tutar pozda)
  const arms = [];
  for (const s of [-1, 1]) {
    const sh = new THREE.Group(); sh.position.set(s * 0.25, 0.47, 0); spine.add(sh);
    B(sh, 0.12, 0.3, 0.13, cloth, 0, -0.14, 0);
    const el = new THREE.Group(); el.position.y = -0.28; sh.add(el);
    B(el, 0.105, 0.28, 0.11, cloth, 0, -0.13, 0);
    B(el, 0.09, 0.1, 0.1, glove(), 0, -0.3, 0);
    arms.push({ sh, el, s });
  }
  // sağ kol: kabza, sol kol: el kundağı
  arms[1].sh.rotation.set(0.6, 0, -0.3); arms[1].el.rotation.set(0.9, 0, 0);
  arms[0].sh.rotation.set(1.2, 0, 0.45); arms[0].el.rotation.set(0.25, 0, 0);
  const gunHolder = new THREE.Group(); gunHolder.position.set(0.08, 0.27, -0.26); spine.add(gunHolder);

  root.userData = { kind: 'proc', body, hips, spine, neck, legs, arms, gunHolder };
  root.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = false; } });
  return root;
}

function buildGLBCharacter(L, team) {
  const root = new THREE.Group();
  const model = SkeletonUtils.clone(L.gltf.scene);
  const box = new THREE.Box3().setFromObject(model);
  const h = box.max.y - box.min.y || 1;
  const s = L.cfg.height / h;
  model.scale.setScalar(s);
  model.position.y = -box.min.y * s;
  model.rotation.y = L.cfg.rotY || 0;
  root.add(model);
  const mixer = new THREE.AnimationMixer(model);
  const clips = L.gltf.animations || [];
  const find = re => clips.find(c => re.test(c.name));
  const actions = {};
  for (const [k, re] of [['idle', /idle/i], ['run', /run|walk/i], ['death', /death|die|dying/i]]) {
    const c = find(re);
    if (c) actions[k] = mixer.clipAction(c);
  }
  if (actions.death) { actions.death.setLoop(THREE.LoopOnce); actions.death.clampWhenFinished = true; }
  let hand = null;
  model.traverse(o => { if (o.isBone && /right.?hand|hand.?r\b|hand_r/i.test(o.name) && !hand) hand = o; if (o.isMesh) o.castShadow = true; });
  const gunHolder = new THREE.Group();
  if (hand) { hand.add(gunHolder); gunHolder.scale.setScalar(1 / s); }
  else { gunHolder.position.set(0.12, 1.3, -0.35); root.add(gunHolder); }
  root.userData = { kind: 'glb', mixer, actions, current: null, gunHolder };
  return root;
}

export function setCharacterWeapon(model, id) {
  const gh = model.userData.gunHolder;
  if (model.userData.weaponId === id) return;
  model.userData.weaponId = id;
  while (gh.children.length) gh.remove(gh.children[0]);
  if (!id) return;
  const w = buildWeapon(id);
  w.traverse(o => { if (o.isMesh) o.castShadow = true; });
  gh.add(w);
}

function playGLB(ud, name) {
  if (ud.current === name || !ud.actions[name]) return;
  const next = ud.actions[name];
  const prev = ud.current && ud.actions[ud.current];
  next.reset().fadeIn(0.2).play();
  if (prev) prev.fadeOut(0.2);
  ud.current = name;
}

// speed: m/s, crouch: 0..1, pitch: rad
export function animateCharacter(model, dt, speed, crouch, pitch, phase, dead, deathT) {
  const ud = model.userData;
  if (ud.kind === 'glb') {
    if (dead) { if (ud.actions.death) playGLB(ud, 'death'); else model.rotation.x = Math.min(1, deathT * 3) * Math.PI / 2; }
    else playGLB(ud, speed > 0.5 ? 'run' : 'idle');
    ud.mixer.update(dt);
    return;
  }
  if (dead) {
    const t = Math.min(1, deathT * 2.8);
    const e = t * t;
    ud.body.rotation.x = e * Math.PI / 2 * 0.96;
    ud.body.position.y = 0.05 * e;
    ud.body.position.z = 0.35 * e;
    ud.arms[0].sh.rotation.x = 1.2 + e * 1.1;
    ud.arms[1].sh.rotation.x = 0.6 + e * 1.5;
    ud.spine.rotation.x = 0;
    return;
  }
  ud.body.rotation.x = 0; ud.body.position.set(0, 0, 0);
  const amp = Math.min(1, speed / 5) * (1 - crouch * 0.5);
  const sw = Math.sin(phase) * 0.65 * amp;
  const cb = crouch;
  ud.hips.position.y = 0.92 - 0.38 * cb + Math.abs(Math.cos(phase)) * 0.03 * amp;
  ud.legs[0].thigh.rotation.x = sw + 1.15 * cb;
  ud.legs[1].thigh.rotation.x = -sw + 1.15 * cb;
  ud.legs[0].knee.rotation.x = -(Math.max(0, Math.sin(phase + 1.2)) * 0.9 * amp + 1.9 * cb);
  ud.legs[1].knee.rotation.x = -(Math.max(0, Math.sin(phase + 1.2 + Math.PI)) * 0.9 * amp + 1.9 * cb);
  ud.spine.rotation.x = -0.18 * cb + pitch * 0.55;
  ud.neck.rotation.x = pitch * 0.35;
  ud.arms[0].sh.rotation.set(1.2, 0, 0.45);
  ud.arms[1].sh.rotation.set(0.6, 0, -0.3);
  ud.arms[0].el.rotation.set(0.25, 0, 0);
  ud.arms[1].el.rotation.set(0.9, 0, 0);
}

export function buildBombModel() {
  const g = BUILDERS.c4();
  g.scale.setScalar(1.6);
  const light = new THREE.Mesh(new THREE.SphereGeometry(0.012, 8, 6), new THREE.MeshBasicMaterial({ color: 0xff2020 }));
  light.position.set(-0.03, 0.035, 0.03);
  g.add(light);
  g.userData.light = light;
  g.traverse(o => { if (o.isMesh) o.castShadow = true; });
  return g;
}
