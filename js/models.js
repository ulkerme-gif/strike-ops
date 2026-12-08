// Prosedürel silah ve karakter modelleri + isteğe bağlı GLB yükleme
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { CharRig, ViewArms, gripKind } from './rig.js';
import { PERF, shrinkObjectTextures, shrinkTexture } from './perf.js';

// Bir grubun doğrudan çocuğu olan tüm parçaları renklerini köşe rengine yazarak TEK mesh'e birleştir
// (karakter başına çizim çağrısı ~45'ten ~10'a iner)
const charMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, metalness: 0.05 });
function mergeChildren(group) {
  const parts = [];
  for (const o of [...group.children]) {
    if (!o.isMesh || o.children.length) continue;
    o.updateMatrix();
    const g = (o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone()).applyMatrix4(o.matrix);
    for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k);
    if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
    const c = o.material.color || new THREE.Color(1, 1, 1);
    const n = g.attributes.position.count, col = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b; }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    parts.push({ o, g });
  }
  if (parts.length < 2) return;
  const merged = mergeGeometries(parts.map(x => x.g), false);
  if (!merged) return;
  for (const { o } of parts) group.remove(o);
  group.add(new THREE.Mesh(merged, charMat));
}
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
  xm1014() {
    const g = new THREE.Group();
    B(g, 0.05, 0.075, 0.24, metalBlack(), 0, 0.01, -0.02);
    C(g, 0.012, 0.5, metalDark(), 0, 0.035, -0.38);
    C(g, 0.014, 0.42, metalBlack(), 0, 0.005, -0.33);
    B(g, 0.05, 0.05, 0.18, polymer(), 0, 0.0, -0.22);
    B(g, 0.036, 0.11, 0.045, polymer(), 0, -0.08, 0.1, -0.35);
    B(g, 0.042, 0.075, 0.28, polymer(), 0, -0.02, 0.3, 0.12);
    muzzle(g, 0, 0.035, -0.63);
    g.userData.hands = { r: [0, -0.07, 0.1], l: [0, -0.03, -0.24] };
    return g;
  },
  molotov() {
    const g = new THREE.Group();
    const glass = mat('bottle', 0x6b3a12, 0.15, 0.1);
    const b = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.14, 14), glass); b.position.y = -0.04; g.add(b);
    const n = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.03, 0.06, 14), glass); n.position.y = 0.06; g.add(n);
    const rag = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.014, 0.06, 8), mat('rag', 0x8a2a30, 0.9, 0)); rag.position.y = 0.11; g.add(rag);
    muzzle(g, 0, 0.14, 0);
    g.userData.hands = { r: [0, -0.03, 0] };
    g.userData.wick = true;
    return g;
  },
  incgrenade() { return grenade(0x8a3a28, 0.032, 0.12, true); },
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

export async function loadAssets(onProgress) {
  const jobs = [];
  const byUrl = new Map();
  for (const [id, cfg] of Object.entries(ASSETS.weapons)) {
    if (!cfg.url) continue;
    if (!byUrl.has(cfg.url)) byUrl.set(cfg.url, loader.loadAsync(cfg.url));
    jobs.push(byUrl.get(cfg.url).then(gltf => {
      gltf.scene.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = false; if (o.material.map) o.material.map.anisotropy = 4; } });
      shrinkObjectTextures(gltf.scene, PERF.weaponTex);
      loaded.weapons[id] = { scene: gltf.scene, cfg };
    }).catch(e => console.warn('Silah modeli yüklenemedi:', id, e)));
  }
  for (const [team, cfg] of Object.entries(ASSETS.characters)) {
    if (!cfg.url) continue;
    jobs.push(Promise.all([loader.loadAsync(cfg.url), loadTexSet(cfg.tex)]).then(([gltf, mat]) => {
      loaded.characters[team] = prepCharacter(gltf, cfg, mat);
    }).catch(e => console.warn('Karakter modeli yüklenemedi:', team, e)));
  }
  if (ASSETS.arms && ASSETS.arms.url) {
    const a = ASSETS.arms;
    jobs.push(Promise.all([loader.loadAsync(a.url), loadTexSet(a.tex.T), loadTexSet(a.tex.CT)]).then(([gltf, mT, mCT]) => {
      loaded.arms = { gltf, cfg: a, mats: { T: mT, CT: mCT } };
    }).catch(e => console.warn('Kol modeli yüklenemedi:', e)));
  }
  let done = 0;
  for (const j of jobs) j.then(() => onProgress && onProgress(++done / jobs.length));
  await Promise.all(jobs);
}


// ---------- iskeletli karakter yardımcıları ----------
const texLoader = new THREE.TextureLoader();
function loadTexSet(spec) {
  if (!spec) return Promise.resolve(null);
  // spec: 'yol/önek' (önek_col.jpg, önek_nrm.jpg, önek_orm.jpg) veya { col, nrm, orm }
  const files = typeof spec === 'string' ? { col: spec + '_col.jpg', nrm: spec + '_nrm.jpg', orm: spec + '_orm.jpg' } : spec;
  const ld = (url, srgb) => texLoader.loadAsync(url).then(t => { t.flipY = false; t.anisotropy = 4; if (srgb) t.colorSpace = THREE.SRGBColorSpace; shrinkTexture(t, PERF.charTex); return t; });
  return Promise.all([ld(files.col, true), ld(files.nrm), ld(files.orm)]).then(([col, nrm, orm]) =>
    new THREE.MeshStandardMaterial({ map: col, normalMap: nrm, roughnessMap: orm, metalnessMap: orm, aoMap: orm, roughness: 1, metalness: 1 }));
}
// Ölçek ve yön: baş kemiği standart göz hizasının biraz altına gelsin, yüz -Z'ye baksın
function fitInfo(scene, headY) {
  scene.updateMatrixWorld(true);
  const find = re => { let b = null; scene.traverse(o => { if (!b && o.isBone && re.test(o.name)) b = o; }); return b; };
  const head = find(/^head$|^DEF-spine\.?006$/);
  const tl = find(/^thigh_l$|^DEF-thigh\.?L$/), tr = find(/^thigh_r$|^DEF-thigh\.?R$/);
  const p = new THREE.Vector3();
  const hy = head ? head.getWorldPosition(p).y : 1.6;
  const lx = tl ? tl.getWorldPosition(p).x : -1, rx = tr ? tr.getWorldPosition(p).x : 1;
  return { scale: headY / hy, rotY: lx > rx ? Math.PI : 0 };
}
function prepCharacter(gltf, cfg, mat) {
  const fit = fitInfo(gltf.scene, cfg.headY || 1.58);
  gltf.scene.traverse(o => { if (o.isMesh) { if (mat) o.material = mat; o.castShadow = true; o.receiveShadow = false; o.frustumCulled = false; } });
  return { gltf, cfg, fit };
}

export function hasRiggedCharacters() { return !!(loaded.characters.T || loaded.characters.CT); }

// Birinci şahıs kollar (her takım için bir kez kurulur)
export function buildViewArms(team) {
  const L = loaded.arms; if (!L) return null;
  const model = SkeletonUtils.clone(L.gltf.scene);
  const mat = L.mats[team] || L.mats.T;
  model.traverse(o => { if (o.isMesh) { if (mat) o.material = mat; o.frustumCulled = false; o.castShadow = false; o.receiveShadow = false; } });
  const fit = fitInfo(L.gltf.scene, L.cfg.headY || 1.58);
  const holder = new THREE.Group();
  model.scale.setScalar(fit.scale * (L.cfg.scale || 1));
  model.rotation.y = fit.rotY + (L.cfg.yaw || 0);
  holder.add(model);
  holder.updateMatrixWorld(true);
  // omuz merkezini kameraya göre yerleştir
  const arms = new ViewArms(model, L.cfg);
  const R = arms.rig;
  if (R && R.arms.l && R.arms.r) {
    const c = R.arms.l.upper.getWorldPosition(new THREE.Vector3()).add(R.arms.r.upper.getWorldPosition(new THREE.Vector3())).multiplyScalar(0.5);
    const want = new THREE.Vector3(...(L.cfg.shoulder || [0, -0.28, -0.1]));
    model.position.sub(c).add(want);
  }
  holder.userData.arms = arms;
  return holder;
}

export function hasModel(id) { return !!loaded.weapons[id]; }

const silencerMat = () => mat('silencer', 0x1d1e20, 0.45, 0.6);
// Kendi modeli olmayan silahlar için kodla çizilen yedekler
const FALLBACK = { tec9: 'glock', fiveseven: 'glock', mac10: 'mp9', galil: 'ak47', famas: 'm4a1', m4a4: 'm4a1' };
const tinted = new Map();
export function buildWeapon(id) {
  const L = loaded.weapons[id];
  if (L) {
    const g = new THREE.Group();
    const sc = L.scene.clone(true);
    const cfg = L.cfg;
    if (cfg.tint) {
      // aynı modeli başka renge boya (malzemeler bir kez kopyalanır)
      sc.traverse(o => {
        if (!o.isMesh) return;
        const k = id + '|' + o.material.uuid;
        if (!tinted.has(k)) { const m = o.material.clone(); m.color.setRGB(cfg.tint[0], cfg.tint[1], cfg.tint[2]); tinted.set(k, m); }
        o.material = tinted.get(k);
      });
    }
    g.add(sc);
    g.userData.hands = cfg.hands;
    const m = cfg.muzzle;
    const mz = new THREE.Object3D();
    mz.position.set(m[0], m[1], m[2]);
    if (cfg.silencer) {
      const [sr, sl] = Array.isArray(cfg.silencer) ? cfg.silencer : [0.0155, 0.15];
      const sil = C(g, sr, sl, silencerMat(), m[0], m[1], m[2] - sl * 0.48, 16);
      sil.castShadow = true;
      mz.position.z -= sl;
    }
    g.add(mz); g.userData.muzzle = mz;
    g.userData.real = true;
    g.userData.wick = !!cfg.wick;
    g.userData.vmOffset = cfg.vm || null; // birinci şahısta ek kaydırma [x, y, z]
    return g;
  }
  const b = BUILDERS[id] || BUILDERS[FALLBACK[id]] || BUILDERS.glock;
  return b();
}

// ---------- Birinci şahıs kollar ----------
function limb(parent, from, to, thick, m) {
  const a = new THREE.Vector3(...from), b = new THREE.Vector3(...to);
  const len = a.distanceTo(b);
  const o = new THREE.Mesh(new THREE.CapsuleGeometry(thick * 0.5, Math.max(0.01, len - thick), 4, 12), m);
  o.scale.set(1, 1, 0.85);
  o.position.copy(a).add(b).multiplyScalar(0.5);
  o.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize());
  parent.add(o);
  return o;
}

export function buildViewmodel(id, team, withArms = true) {
  const root = new THREE.Group();
  const w = buildWeapon(id);
  root.add(w);
  const h = w.userData.hands;
  const r0 = h.r || [0, 0, 0];
  // silahı kaydır: sağ el (kabza) kökün orijinine gelsin
  w.position.set(-r0[0], -r0[1], -r0[2]);
  const sleeve = mat('sleeve' + team, team === 'T' ? 0x7d6a4a : 0x34465f, 0.92, 0);
  const cuff = mat('cuff' + team, team === 'T' ? 0x5c4e36 : 0x243245, 0.9, 0);
  const gl = mat('glove2', 0x2a2622, 0.75, 0.05);
  const real = !!w.userData.real;
  root.userData.hands = h;
  root.userData.muzzle = w.userData.muzzle;
  root.userData.weapon = w;
  if (!withArms) {
    root.traverse(o => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = false; o.frustumCulled = false; } });
    return root;
  }
  const hand = (x, y, z, rz, side) => {
    const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.set(-0.25, 0, rz); root.add(g);
    const palm = new THREE.Mesh(rbox(0.034, 0.075, 0.085), gl); g.add(palm);
    const fingers = new THREE.Mesh(rbox(0.03, 0.06, 0.03), gl); fingers.position.set(-0.022 * side, -0.005, -0.03); g.add(fingers);
    const thumb = new THREE.Mesh(new THREE.CapsuleGeometry(0.011, 0.035, 3, 8), gl); thumb.position.set(-0.018 * side, 0.03, -0.012); thumb.rotation.set(1.2, 0, 0.3 * side); g.add(thumb);
    return g;
  };
  {
    const elbowR = [0.12, -0.2, 0.26];
    limb(root, [0.17, -0.36, 0.56], elbowR, 0.08, sleeve);
    limb(root, elbowR, [0.03, -0.04, 0.07], 0.06, sleeve);
    limb(root, [0.035, -0.045, 0.085], [0.02, -0.025, 0.045], 0.062, cuff);
    hand(real ? 0.022 : 0.012, -0.01, 0.005, -0.15, 1);
  }
  if (h.l) {
    const hl = [h.l[0] - r0[0], h.l[1] - r0[1], h.l[2] - r0[2]];
    const elbowL = [hl[0] - 0.19, hl[1] - 0.23, hl[2] + 0.2];
    limb(root, [hl[0] - 0.3, hl[1] - 0.36, hl[2] + 0.55], elbowL, 0.08, sleeve);
    limb(root, elbowL, [hl[0] - 0.035, hl[1] - 0.06, hl[2] + 0.03], 0.06, sleeve);
    hand(hl[0] - (real ? 0.012 : 0.016), hl[1] - (real ? 0.045 : 0.03), hl[2], 0.35, -1);
  }
  root.userData.muzzle = w.userData.muzzle;
  root.userData.weapon = w;
  root.traverse(o => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = false; o.frustumCulled = false; } });
  return root;
}

// ---------- Karakterler ----------
function Cap(p, r, len, m, x, y, z) {
  const o = new THREE.Mesh(new THREE.CapsuleGeometry(r, len, 4, 10), m);
  o.position.set(x, y, z); p.add(o); return o;
}
function Sph(p, r, m, x, y, z, sx = 1, sy = 1, sz = 1, part) {
  const g = part ? new THREE.SphereGeometry(r, 18, 10, 0, Math.PI * 2, 0, part) : new THREE.SphereGeometry(r, 18, 12);
  const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.scale.set(sx, sy, sz); p.add(o); return o;
}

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
  B(hips, 0.34, 0.18, 0.22, pants, 0, 0, 0);
  B(hips, 0.36, 0.05, 0.24, mat('belt', 0x2a2520, 0.7, 0.1), 0, 0.07, 0);
  const legs = [];
  for (const s of [-1, 1]) {
    const thigh = new THREE.Group(); thigh.position.set(s * 0.1, -0.04, 0); hips.add(thigh);
    Cap(thigh, 0.085, 0.3, pants, 0, -0.23, 0);
    if (s > 0) B(thigh, 0.07, 0.12, 0.14, vestM, 0.075, -0.2, 0); // bacak çantası / kılıf
    const knee = new THREE.Group(); knee.position.y = -0.46; thigh.add(knee);
    Cap(knee, 0.068, 0.28, pants, 0, -0.2, 0);
    B(knee, 0.13, 0.1, 0.26, boots, 0, -0.42, -0.04);
    if (!T) B(knee, 0.14, 0.11, 0.06, vestM, 0, -0.02, -0.06); // dizlik
    legs.push({ thigh, knee });
  }
  const spine = new THREE.Group(); spine.position.y = 0.08; hips.add(spine);
  B(spine, 0.38, 0.52, 0.22, cloth, 0, 0.27, 0);
  Cap(spine, 0.08, 0.34, cloth, 0, 0.47, 0).rotation.z = Math.PI / 2; // omuzlar
  B(spine, 0.42, 0.37, 0.27, vestM, 0, 0.3, 0);
  B(spine, 0.12, 0.1, 0.03, accent, 0.1, 0.38, -0.142);
  for (const px of [-0.13, 0, 0.13]) B(spine, 0.1, 0.12, 0.055, vestM, px, 0.2, -0.16); // şarjör cepleri
  const neck = new THREE.Group(); neck.position.y = 0.56; spine.add(neck);
  Cap(neck, 0.05, 0.05, T ? head : skin, 0, 0.02, 0);
  if (T) {
    Sph(neck, 0.115, head, 0, 0.14, 0, 0.95, 1.12, 1.02);       // kar maskesi
    B(neck, 0.15, 0.04, 0.03, skin, 0, 0.165, -0.098);            // göz açıklığı
    Sph(neck, 0.012, mat('eyes', 0x111111, 0.4, 0), -0.035, 0.165, -0.112);
    Sph(neck, 0.012, mat('eyes', 0x111111, 0.4, 0), 0.035, 0.165, -0.112);
  } else {
    Sph(neck, 0.105, skin, 0, 0.13, -0.005, 0.95, 1.12, 1.0);    // yüz
    Sph(neck, 0.13, head, 0, 0.17, 0.005, 1, 0.95, 1.08, Math.PI * 0.55); // kask
    B(neck, 0.17, 0.045, 0.04, mat('goggles', 0x101820, 0.15, 0.6), 0, 0.2, -0.105); // gözlük
    B(neck, 0.16, 0.07, 0.04, head, 0, 0.07, -0.09);              // yüz maskesi
  }
  // kollar (silahı tutar pozda)
  const arms = [];
  for (const s of [-1, 1]) {
    const sh = new THREE.Group(); sh.position.set(s * 0.25, 0.47, 0); spine.add(sh);
    Cap(sh, 0.062, 0.18, cloth, 0, -0.14, 0);
    const el = new THREE.Group(); el.position.y = -0.28; sh.add(el);
    Cap(el, 0.054, 0.18, cloth, 0, -0.13, 0);
    Sph(el, 0.05, glove(), 0, -0.29, 0, 1, 1.2, 1.1);
    arms.push({ sh, el, s });
  }
  // sağ kol: kabza, sol kol: el kundağı
  arms[1].sh.rotation.set(0.6, 0, -0.3); arms[1].el.rotation.set(0.9, 0, 0);
  arms[0].sh.rotation.set(1.2, 0, 0.45); arms[0].el.rotation.set(0.25, 0, 0);
  const gunHolder = new THREE.Group(); gunHolder.position.set(0.08, 0.27, -0.26); spine.add(gunHolder);

  root.userData = { kind: 'proc', body, hips, spine, neck, legs, arms, gunHolder };
  for (const g of [hips, spine, neck, ...legs.flatMap(l => [l.thigh, l.knee]), ...arms.flatMap(a => [a.sh, a.el])]) mergeChildren(g);
  root.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = false; } });
  return root;
}

function buildGLBCharacter(L, team) {
  const root = new THREE.Group();
  const model = SkeletonUtils.clone(L.gltf.scene);
  model.scale.setScalar(L.fit.scale);
  model.rotation.y = L.fit.rotY;
  root.add(model);
  const rig = new CharRig(model, L.gltf.animations || [], L.cfg);
  root.add(rig.anchor);
  root.userData = { kind: 'rig', rig, gunHolder: rig.anchor };
  return root;
}

export function setCharacterWeapon(model, id) {
  const ud = model.userData;
  if (ud.weaponId === id) return;
  ud.weaponId = id;
  if (ud.kind === 'rig') {
    if (!id) { ud.rig.setWeapon(null); return; }
    ud.wcache = ud.wcache || {};
    let w = ud.wcache[id];
    if (!w) {
      w = buildWeapon(id);
      const r = (w.userData.hands && w.userData.hands.r) || [0, 0, 0];
      const inner = new THREE.Group();
      w.position.set(-r[0], -r[1], -r[2]);
      inner.add(w);
      inner.userData.hands = w.userData.hands;
      inner.userData.muzzle = w.userData.muzzle;
      w.traverse(o => { if (o.isMesh) o.castShadow = false; });
      ud.wcache[id] = w = inner;
    }
    ud.rig.setWeapon(w, gripKind(id));
    return;
  }
  const gh = ud.gunHolder;
  while (gh.children.length) gh.remove(gh.children[0]);
  if (!id) return;
  const w = buildWeapon(id);
  const r = (w.userData.hands && w.userData.hands.r) || [0, 0, 0];
  w.position.set(-r[0], -r[1], -r[2]);
  w.traverse(o => { if (o.isMesh) o.castShadow = false; }); // performans: botların silahı gölge çizmez
  gh.add(w);
}

// Karakterin silah namlusunun dünya konumu (yoksa null)
const _mz = new THREE.Vector3();
export function characterMuzzle(model) {
  const ud = model.userData;
  if (ud.kind !== 'rig' || !ud.rig.muzzle || !model.visible || !ud.rig.gun || !ud.rig.gun.visible) return null;
  return ud.rig.muzzle.getWorldPosition(_mz).clone();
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
export function animateCharacter(model, dt, speed, crouch, pitch, phase, dead, deathT, st) {
  const ud = model.userData;
  if (ud.kind === 'rig') { ud.rig.update(dt, model, st); return; }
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
  const g = new THREE.Group();
  const real = !!loaded.weapons.c4;
  const inner = buildWeapon('c4');
  if (real) inner.position.y = 0.03; else { inner.scale.setScalar(1.6); inner.position.y = 0.044; }
  g.add(inner);
  const light = new THREE.Mesh(new THREE.SphereGeometry(0.008, 8, 6), new THREE.MeshBasicMaterial({ color: 0xff2020 }));
  light.position.set(real ? 0.0 : -0.048, real ? 0.064 : 0.1, real ? 0.0 : 0.048);
  g.add(light);
  g.userData.light = light;
  g.traverse(o => { if (o.isMesh) o.castShadow = true; });
  return g;
}
