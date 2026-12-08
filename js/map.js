// Haritayı bir ASCII ızgaradan üretir. Harita verileri js/maps/ klasöründe, temalar js/themes.js'te.
// Hücre = 2 m. Kuzey (satır 0) genelde CT tarafı.
import * as THREE from 'three';
import { PERF } from './perf.js';
import { CELL } from './config.js';
import * as TX from './textures.js';
import { THEMES } from './themes.js';
import * as DC from './decor.js';

export const FLOOR_H = { '1': 0.4, '2': 0.8, '3': 1.2 };
export const BLOCK = new Set(['#', 'c', 'C', 'o', '=', 's', 'n', 'N', 'v', 'p', 'f', 'w']);

// ---------- geometri biriktirici (aynı malzemeli her şey tek ağda) ----------
const _v = new THREE.Vector3(), _n = new THREE.Vector3(), _nm = new THREE.Matrix3();
const _ico = {};
export class GeoBuilder {
  constructor(uvScale = 1, shadeFn) {
    this.p = []; this.n = []; this.uv = []; this.c = []; this.i = [];
    this.s = uvScale; this.shade = shadeFn || (() => 1);
    this.tint = [1, 1, 1];
  }
  get empty() { return this.p.length === 0; }
  _col(y, nrm, t) { const k = this.shade(y, nrm); t = t || this.tint; this.c.push(k * t[0], k * t[1], k * t[2]); }
  quad(v, nrm, uvFn) {
    const base = this.p.length / 3;
    for (const q of v) {
      this.p.push(q[0], q[1], q[2]);
      this.n.push(nrm[0], nrm[1], nrm[2]);
      const [u, w] = uvFn(q);
      this.uv.push(u / this.s, w / this.s);
      this._col(q[1], nrm);
    }
    this.i.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }
  quadUV(v, nrm, uvs, tint) {
    const base = this.p.length / 3;
    const l = Math.hypot(nrm[0], nrm[1], nrm[2]) || 1;
    v.forEach((q, k) => {
      this.p.push(q[0], q[1], q[2]);
      this.n.push(nrm[0] / l, nrm[1] / l, nrm[2] / l);
      this.uv.push(uvs[k][0], uvs[k][1]);
      this._col(q[1], nrm, tint);
    });
    this.i.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }
  // kendi düzleminden dünya ölçekli UV'li dörtgen / üçgen
  _planar(v, tint) {
    const o = new THREE.Vector3(...v[0]);
    const e1 = new THREE.Vector3(...v[1]).sub(o), e2 = new THREE.Vector3(...v[v.length - 1]).sub(o);
    const n = new THREE.Vector3().crossVectors(e1, e2).normalize();
    const ua = e1.clone().normalize(), va = new THREE.Vector3().crossVectors(n, ua);
    const base = this.p.length / 3;
    for (const q of v) {
      _v.set(q[0], q[1], q[2]).sub(o);
      this.p.push(q[0], q[1], q[2]); this.n.push(n.x, n.y, n.z);
      this.uv.push(_v.dot(ua) / this.s, _v.dot(va) / this.s);
      this._col(q[1], [n.x, n.y, n.z], tint);
    }
    return base;
  }
  quadW(v, tint) { const b = this._planar(v, tint); this.i.push(b, b + 1, b + 2, b, b + 2, b + 3); }
  tri(v, tint) { const b = this._planar(v, tint); this.i.push(b, b + 1, b + 2); }
  box(x0, y0, z0, x1, y1, z1, skip = {}) {
    if (!skip.px) this.quad([[x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1]], [1, 0, 0], q => [-q[2], q[1]]);
    if (!skip.nx) this.quad([[x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]], [-1, 0, 0], q => [q[2], q[1]]);
    if (!skip.pz) this.quad([[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]], [0, 0, 1], q => [q[0], q[1]]);
    if (!skip.nz) this.quad([[x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0]], [0, 0, -1], q => [-q[0], q[1]]);
    if (!skip.py) this.quad([[x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0]], [0, 1, 0], q => [q[0], q[2]]);
    if (!skip.ny) this.quad([[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]], [0, -1, 0], q => [q[0], q[2]]);
  }
  // hazır geometri ekle (matris ve renk ile)
  addGeometry(geo, m, tint, keep = false) {
    const pos = geo.attributes.position, nor = geo.attributes.normal, uv = geo.attributes.uv;
    if (m) _nm.getNormalMatrix(m);
    const base = this.p.length / 3;
    const t = tint || this.tint;
    for (let k = 0; k < pos.count; k++) {
      _v.fromBufferAttribute(pos, k); if (m) _v.applyMatrix4(m);
      this.p.push(_v.x, _v.y, _v.z);
      if (nor) { _n.fromBufferAttribute(nor, k); if (m) _n.applyMatrix3(_nm).normalize(); } else _n.set(0, 1, 0);
      this.n.push(_n.x, _n.y, _n.z);
      if (uv) this.uv.push(uv.getX(k), uv.getY(k)); else this.uv.push(0, 0);
      this.c.push(t[0], t[1], t[2]);
    }
    if (geo.index) for (let k = 0; k < geo.index.count; k++) this.i.push(base + geo.index.getX(k));
    else for (let k = 0; k < pos.count; k++) this.i.push(base + k);
    if (!keep) geo.dispose();
  }
  addIco(pos, scale, tint, detail = 1) {
    const g = _ico[detail] || (_ico[detail] = new THREE.IcosahedronGeometry(1, detail));
    const m = new THREE.Matrix4().compose(new THREE.Vector3(...pos), new THREE.Quaternion(), new THREE.Vector3(...scale));
    this.addGeometry(g, m, tint, true);
  }
  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    g.setIndex(this.p.length / 3 > 65535 ? new THREE.Uint32BufferAttribute(this.i, 1) : new THREE.Uint16BufferAttribute(this.i, 1));
    g.computeBoundingSphere();
    return g;
  }
}

const colorOf = c => Array.isArray(c) ? new THREE.Color().setRGB(c[0], c[1], c[2], THREE.LinearSRGBColorSpace) : new THREE.Color(c ?? 0xffffff);

export function createMap(scene, quality, def) {
  const theme = THEMES[def.theme] || THEMES.desert;
  const GRID = def.grid;
  const H = GRID.length, W = GRID[0].length;
  for (const row of GRID) if (row.length !== W) console.warn('Harita satırı hatalı uzunlukta:', row);
  const at = (c, r) => (c < 0 || r < 0 || c >= W || r >= H) ? '#' : GRID[r][c];
  const floorH = (c, r) => FLOOR_H[at(c, r)] || 0;
  const walkable = (c, r) => !BLOCK.has(at(c, r));
  const boxes = [];
  const group = new THREE.Group();
  scene.add(group);
  const owned = [];    // haritaya ait dokular (silinirken atılır)
  const updaters = [];

  const greedy = (pred) => {
    const used = new Uint8Array(W * H), rects = [];
    for (let r = 0; r < H; r++) for (let c = 0; c < W; c++) {
      if (used[r * W + c] || !pred(c, r)) continue;
      let w = 1;
      while (c + w < W && !used[r * W + c + w] && pred(c + w, r)) w++;
      let h = 1;
      outer: while (r + h < H) {
        for (let k = 0; k < w; k++) if (used[(r + h) * W + c + k] || !pred(c + k, r + h)) break outer;
        h++;
      }
      for (let rr = r; rr < r + h; rr++) for (let cc = c; cc < c + w; cc++) used[rr * W + cc] = 1;
      rects.push({ c, r, w, h });
    }
    return rects;
  };

  const RT = TX.MAPTEX; // gerçek dokular (yüklendiyse)
  const real = k => !!RT[k];
  const wallTx = TX.wallTextures();
  const fallback = {
    stone: () => wallTx.blocks, plaster: () => wallTx.plaster, concrete: () => TX.concreteTexture(),
    site: () => TX.tileTexture(), plat: () => TX.concreteTexture(), ground: () => TX.sandTexture(), planks: () => TX.crateTexture(),
  };
  // doku setinden malzeme (gerçek doku yoksa prosedürel)
  const texMat = (key, opts = {}) => {
    const t = RT[key];
    const params = { vertexColors: opts.vc ?? true, color: colorOf(opts.color ?? [1, 1, 1]), side: opts.side ?? THREE.FrontSide };
    if (t) Object.assign(params, { map: t.col, normalMap: t.nrm, roughnessMap: t.rgh || null, roughness: t.rgh ? 1 : 0.9, normalScale: new THREE.Vector2(opts.nrm ?? 1, opts.nrm ?? 1) });
    else { const f = (fallback[key] || fallback.concrete)(); Object.assign(params, { map: f.map, normalMap: f.normal, roughness: opts.rough ?? 0.92 }); }
    return new THREE.MeshStandardMaterial(params);
  };
  const uvOf = (key, realUv, fakeUv = 4) => real(key) ? realUv : fakeUv;
  const rnd = TX.rng(def.seed || 1234);
  const shadeWall = (y, n) => n[1] > 0.5 ? 0.9 : 0.72 + 0.28 * Math.min(1, y / 2.6);
  const meshes = [];
  const addMesh = (geo, mat, { cast = true, receive = true } = {}) => {
    const m = new THREE.Mesh(geo, mat);
    m.castShadow = cast; m.receiveShadow = receive;
    group.add(m); meshes.push(m);
    return m;
  };

  // ---------- duvar stilleri ----------
  const styles = theme.walls.map(s => ({ ...s, b: new GeoBuilder(uvOf(s.tex, s.uv || 3.6), shadeWall), m: texMat(s.tex, { color: s.tints ? [1, 1, 1] : s.color }) }));
  const outerSt = { ...theme.outer, b: new GeoBuilder(uvOf(theme.outer.tex, theme.outer.uv || 4.5), shadeWall), m: texMat(theme.outer.tex, { color: theme.outer.color }) };
  const pickStyle = () => { let x = rnd() * styles.reduce((a, s) => a + s.w, 0); for (const s of styles) { x -= s.w; if (x <= 0) return s; } return styles[0]; };
  const gLip = new GeoBuilder(2, () => 0.75);
  const gBeam = new GeoBuilder(2.4, () => 0.8);
  const wallTopArr = new Float32Array(W * H);
  const WH = theme.wallH || { outer: 9, min: 6.2, steps: 3, step: 0.9 };

  const isOuterRect = R => R.c === 0 || R.r === 0 || R.c + R.w === W || R.r + R.h === H;
  const wallRects = greedy((c, r) => at(c, r) === '#');
  for (const R of wallRects) {
    const x0 = R.c * CELL, z0 = R.r * CELL, x1 = (R.c + R.w) * CELL, z1 = (R.r + R.h) * CELL;
    R.outer = isOuterRect(R);
    const hgt = R.outer ? WH.outer : WH.min + Math.floor(rnd() * WH.steps) * WH.step;
    R.hgt = hgt;
    const st = R.outer ? outerSt : pickStyle();
    st.b.tint = st.tints ? st.tints[(rnd() * st.tints.length) | 0] : [1, 1, 1];
    st.b.box(x0, 0, z0, x1, hgt, z1, { ny: true });
    gLip.box(x0 - 0.08, hgt - 0.22, z0 - 0.08, x1 + 0.08, hgt + 0.06, z1 + 0.08, { ny: false });
    boxes.push({ minX: x0, minY: 0, minZ: z0, maxX: x1, maxY: hgt, maxZ: z1, kind: 'wall' });
    for (let r = R.r; r < R.r + R.h; r++) for (let c = R.c; c < R.c + R.w; c++) wallTopArr[r * W + c] = hgt;
  }
  const rectIdx = new Int32Array(W * H).fill(-1);
  wallRects.forEach((R, i) => { for (let r = R.r; r < R.r + R.h; r++) for (let c = R.c; c < R.c + R.w; c++) rectIdx[r * W + c] = i; });
  const outerCells = new Uint8Array(W * H);
  for (const R of wallRects) if (R.outer) for (let r = R.r; r < R.r + R.h; r++) for (let c = R.c; c < R.c + R.w; c++) outerCells[r * W + c] = 1;

  // ---------- tavanlar / kemerler ----------
  const roofs = def.roofs || [];
  const roofYArr = new Float32Array(W * H).fill(Infinity);
  const gRoofSlab = new GeoBuilder(theme.roof === 'corr' ? 4 : theme.roof === 'plaster' ? 3.6 : 2.4, () => 0.85);
  for (const R of roofs) {
    const x0 = R.c0 * CELL, z0 = R.r0 * CELL, x1 = (R.c1 + 1) * CELL, z1 = (R.r1 + 1) * CELL;
    gRoofSlab.box(x0, R.y0, z0, x1, R.y1, z1);
    boxes.push({ minX: x0, minY: R.y0, minZ: z0, maxX: x1, maxY: R.y1, maxZ: z1, kind: 'wall' });
    gBeam.box(x0, R.y0 - 0.25, z0 + 0.3, x1, R.y0, z0 + 0.6);
    gBeam.box(x0, R.y0 - 0.25, z1 - 0.6, x1, R.y0, z1 - 0.3);
    for (let r = R.r0; r <= R.r1; r++) for (let c = R.c0; c <= R.c1; c++) roofYArr[r * W + c] = Math.min(roofYArr[r * W + c], R.y0);
  }

  // ---------- süs malzemeleri ----------
  const atlas = DC.decorAtlas();
  const corr = TX.corrugatedTexture(), roofT = TX.roofTileTexture();
  const M = {
    atlas: new THREE.MeshStandardMaterial({ map: atlas.map, roughnessMap: atlas.rough, roughness: 1, metalness: 0.05, vertexColors: true, side: THREE.DoubleSide }),
    wood: texMat('planks', { color: [1, 1, 1] }),
    metal: new THREE.MeshStandardMaterial({ map: TX.metalTexture('#9a9a9a'), roughness: 0.55, metalness: 0.45, vertexColors: true }),
    paint: new THREE.MeshStandardMaterial({ roughness: 0.38, metalness: 0.25, vertexColors: true }),
    trim: texMat(theme.trim.tex, { color: theme.trim.color }),
    roof: new THREE.MeshStandardMaterial({ map: roofT.map, normalMap: roofT.normal, roughness: 0.85, vertexColors: true, side: THREE.DoubleSide }),
    frond: new THREE.MeshStandardMaterial({ map: TX.frondTexture(), alphaTest: 0.45, side: THREE.DoubleSide, roughness: 0.85, vertexColors: true }),
    leaf: new THREE.MeshStandardMaterial({ map: TX.leafTexture(), alphaTest: 0.45, side: THREE.DoubleSide, roughness: 0.9, vertexColors: true }),
    plant: new THREE.MeshStandardMaterial({ roughness: 0.95, vertexColors: true }),
    container: new THREE.MeshStandardMaterial({ map: corr.map, normalMap: corr.normal, roughness: 0.62, metalness: 0.35, vertexColors: true }),
    glow: new THREE.MeshBasicMaterial({ color: 0xffd9a0 }),
    lowSt: texMat(theme.low.tex, { color: theme.low.color }),
    lip: texMat(theme.lip.tex, { color: theme.lip.color }),
    beam: texMat('planks', { color: [0.9, 0.85, 0.8] }),
    roofSlab: theme.roof === 'corr' ? new THREE.MeshStandardMaterial({ map: corr.map, normalMap: corr.normal, roughness: 0.6, metalness: 0.4, vertexColors: true, color: 0x9aa3aa })
      : theme.roof === 'concrete' ? texMat('concrete', {}) : theme.roof === 'plaster' ? texMat('plaster', { color: [1.2, 1.12, 1.0] }) : texMat('planks', { color: [0.9, 0.82, 0.74] }),
  };
  const B = {
    atlas: new GeoBuilder(1), wood: new GeoBuilder(2), metal: new GeoBuilder(1.5), paint: new GeoBuilder(1),
    trim: new GeoBuilder(2), roof: new GeoBuilder(2), frond: new GeoBuilder(1), leaf: new GeoBuilder(1), plant: new GeoBuilder(1),
    container: new GeoBuilder(4), glow: new GeoBuilder(1), low: new GeoBuilder(uvOf(theme.low.tex, 3)),
    skyCont: new GeoBuilder(4), skyRoof: new GeoBuilder(2), skyDome: new GeoBuilder(3),
  };

  // ---------- zemin (su hücreleri hariç) ----------
  const gt = theme.ground;
  const groundTile = real(gt.tex) ? gt.tile : 6;
  const gFloor = new GeoBuilder(groundTile, () => 1);
  for (const R of greedy((c, r) => at(c, r) !== 'w')) {
    const x0 = R.c * CELL, z0 = R.r * CELL, x1 = (R.c + R.w) * CELL, z1 = (R.r + R.h) * CELL;
    gFloor.quad([[x0, 0, z1], [x1, 0, z1], [x1, 0, z0], [x0, 0, z0]], [0, 1, 0], q => [q[0], q[2]]);
  }
  const floorMat = texMat(gt.tex, { color: gt.color, vc: false, nrm: 0.9 });
  if (real(gt.tex)) TX.antiTile(floorMat, 1);
  addMesh(gFloor.build(), floorMat, { cast: false });
  // liman: haritanın batısı kara (rıhtım çizgisi denizin başladığı sütunda)
  if (theme.water) {
    let edge = W;
    for (let c = 0; c < W; c++) if (at(c, Math.floor(H / 2)) === 'w') { edge = c; break; }
    const ex = edge * CELL, S = 500;
    const gL = new GeoBuilder(groundTile, () => 1);
    const z0 = -S, z1 = H * CELL + S;
    // haritanın kendisi hariç (kuzey, güney, batı şeritleri)
    const strips = [[-S, z0, ex, 0], [-S, H * CELL, ex, z1], [-S, 0, 0, H * CELL]];
    for (const [a, b, c2, d] of strips) gL.quad([[a, -0.02, d], [c2, -0.02, d], [c2, -0.02, b], [a, -0.02, b]], [0, 1, 0], q => [q[0], q[2]]);
    const lm = texMat(gt.tex, { color: gt.color, vc: false });
    lm.color = colorOf(gt.color).multiplyScalar(0.85);
    if (real(gt.tex)) TX.antiTile(lm, 1.3);
    addMesh(gL.build(), lm, { cast: false });
    B.trim.tint = [0.7, 0.7, 0.7];
    B.trim.box(ex - 0.3, -2.4, z0, ex, -0.02, 0);
    B.trim.box(ex - 0.3, -2.4, H * CELL, ex, -0.02, z1);
  }
  // harita dışındaki geniş zemin (menü kamerasından boşluk görünmesin)
  if (!theme.water) {
    const gOut = new GeoBuilder(groundTile, () => 1);
    const S = 700, cx = W * CELL / 2, cz = H * CELL / 2;
    gOut.quad([[cx - S, -0.06, cz + S], [cx + S, -0.06, cz + S], [cx + S, -0.06, cz - S], [cx - S, -0.06, cz - S]], [0, 1, 0], q => [q[0], q[2]]);
    const og = theme.outerGround || gt;
    const om = og === gt ? floorMat.clone() : texMat(og.tex, { color: og.color, vc: false });
    om.color = colorOf(og.color).multiplyScalar(0.92);
    if (real(og.tex)) TX.antiTile(om, 1.3);
    addMesh(gOut.build(), om, { cast: false });
  }

  // Bomba bölgesi zemini
  const sb = theme.site;
  const gTile = new GeoBuilder(uvOf(sb.tex, sb.uv || 3.5), () => 1);
  for (const R of greedy((c, r) => at(c, r) === 'a' || at(c, r) === 'b')) {
    gTile.quad([[R.c * CELL, 0.012, (R.r + R.h) * CELL], [(R.c + R.w) * CELL, 0.012, (R.r + R.h) * CELL], [(R.c + R.w) * CELL, 0.012, R.r * CELL], [R.c * CELL, 0.012, R.r * CELL]], [0, 1, 0], q => [q[0], q[2]]);
  }
  addMesh(gTile.build(), texMat(sb.tex, { color: sb.color }), { cast: false });

  // ---------- yükseltilmiş zeminler ----------
  const pl = theme.plat;
  const gPlat = new GeoBuilder(uvOf(pl.tex, pl.uv || 2.6, 2), (y, n) => n[1] > 0.5 ? 1 : 0.72);
  for (const ch of ['1', '2', '3']) {
    for (const R of greedy((c, r) => at(c, r) === ch)) {
      const x0 = R.c * CELL, z0 = R.r * CELL, x1 = (R.c + R.w) * CELL, z1 = (R.r + R.h) * CELL, h = FLOOR_H[ch];
      gPlat.box(x0, 0, z0, x1, h, z1, { ny: true });
      boxes.push({ minX: x0, minY: 0, minZ: z0, maxX: x1, maxY: h, maxZ: z1, kind: 'floor' });
    }
  }
  if (!gPlat.empty) addMesh(gPlat.build(), texMat(pl.tex, { color: pl.color }));

  // ---------- sandıklar & variller ----------
  const crate = real('crate') ? { map: RT.crate.col, normal: RT.crate.nrm, rough: RT.crate.rgh } : TX.crateTexture();
  if (real('crate')) for (const t of [crate.map, crate.normal, crate.rough]) t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  const crateMat = new THREE.MeshStandardMaterial({ map: crate.map, normalMap: crate.normal, roughnessMap: crate.rough || null, roughness: crate.rough ? 1 : 0.88 });
  const barrelMat = new THREE.MeshStandardMaterial({ map: TX.metalTexture('#7d2a1c'), roughness: 0.6, metalness: 0.3 });
  const barrelMat2 = new THREE.MeshStandardMaterial({ map: TX.metalTexture('#2f4f6a'), roughness: 0.6, metalness: 0.3 });
  const crateGeo = new THREE.BoxGeometry(1, 1, 1);
  const barrelGeo = new THREE.CylinderGeometry(0.42, 0.42, 1.2, 16);
  const treeKind = theme.tree || 'palm';
  for (let r = 0; r < H; r++) for (let c = 0; c < W; c++) {
    const ch = at(c, r);
    const cx = (c + 0.5) * CELL, cz = (r + 0.5) * CELL;
    if (ch === 'c' || ch === 'C') {
      const s = 1.8, h = ch === 'C' ? 1.8 : 1.0;
      if (ch === 'C') {
        const m1 = new THREE.Mesh(crateGeo, crateMat); m1.scale.set(s, 0.9, s); m1.position.set(cx, 0.45, cz);
        const m2 = new THREE.Mesh(crateGeo, crateMat); m2.scale.set(s - 0.1, 0.9, s - 0.1); m2.position.set(cx, 1.35, cz); m2.rotation.y = (rnd() - 0.5) * 0.12;
        for (const m of [m1, m2]) { m.castShadow = m.receiveShadow = true; group.add(m); }
      } else {
        const m = new THREE.Mesh(crateGeo, crateMat); m.scale.set(s, h, s); m.position.set(cx, h / 2, cz);
        m.castShadow = m.receiveShadow = true; group.add(m);
      }
      boxes.push({ minX: cx - s / 2, minY: 0, minZ: cz - s / 2, maxX: cx + s / 2, maxY: h, maxZ: cz + s / 2, kind: 'crate' });
    } else if (ch === 'o') {
      for (let k = 0; k < 2; k++) {
        const ox = (k ? 0.45 : -0.45), oz = (k ? -0.3 : 0.3);
        const m = new THREE.Mesh(barrelGeo, k ? barrelMat2 : barrelMat);
        m.position.set(cx + ox, 0.6, cz + oz);
        m.castShadow = m.receiveShadow = true; group.add(m);
      }
      boxes.push({ minX: cx - 0.9, minY: 0, minZ: cz - 0.75, maxX: cx + 0.9, maxY: 1.2, maxZ: cz + 0.75, kind: 'crate' });
    } else if (ch === 's') {
      DC.sandbags(B, c * CELL, r * CELL, rnd);
      boxes.push({ minX: c * CELL + 0.05, minY: 0, minZ: r * CELL + 0.1, maxX: (c + 1) * CELL - 0.05, maxY: 1.0, maxZ: (r + 1) * CELL - 0.1, kind: 'crate' });
    } else if (ch === 'p') {
      const x = cx + (rnd() - 0.5) * 0.4, z = cz + (rnd() - 0.5) * 0.4;
      if (treeKind === 'cypress') DC.cypress(B, x, z, rnd); else DC.palm(B, x, z, rnd);
      boxes.push({ minX: x - 0.3, minY: 0, minZ: z - 0.3, maxX: x + 0.3, maxY: 7, maxZ: z + 0.3, kind: 'crate' });
    }
  }
  // alçak duvarlar
  for (const R of greedy((c, r) => at(c, r) === '=')) {
    const x0 = R.c * CELL + 0.25, z0 = R.r * CELL + 0.25, x1 = (R.c + R.w) * CELL - 0.25, z1 = (R.r + R.h) * CELL - 0.25;
    const alongX = R.w >= R.h;
    const bx0 = alongX ? R.c * CELL : x0, bx1 = alongX ? (R.c + R.w) * CELL : x1;
    const bz0 = alongX ? z0 : R.r * CELL, bz1 = alongX ? z1 : (R.r + R.h) * CELL;
    const tz0 = alongX ? R.r * CELL + 0.55 : bz0, tz1 = alongX ? (R.r + 1) * CELL - 0.55 : bz1;
    const tx0 = alongX ? bx0 : R.c * CELL + 0.55, tx1 = alongX ? bx1 : (R.c + 1) * CELL - 0.55;
    B.low.tint = [1, 1, 1];
    B.low.box(tx0, 0, tz0, tx1, 1.05, tz1, { ny: true });
    B.trim.tint = [0.9, 0.88, 0.85];
    B.trim.box(tx0 - 0.06, 1.05, tz0 - 0.06, tx1 + 0.06, 1.15, tz1 + 0.06);
    boxes.push({ minX: tx0, minY: 0, minZ: tz0, maxX: tx1, maxY: 1.15, maxZ: tz1, kind: 'crate' });
  }
  // konteynerler
  for (const ch of ['n', 'N']) {
    const levels = ch === 'N' ? 2 : 1;
    for (const R of greedy((c, r) => at(c, r) === ch)) {
      const alongX = R.w >= R.h;
      const lines = alongX ? R.h : R.w, len = alongX ? R.w : R.h;
      for (let li = 0; li < lines; li++) {
        let k = 0;
        while (k < len) {
          let n = len - k >= 3 ? 3 : len - k;
          if (len - k === 4) n = 2;
          const a = k, b = k + n;
          if (alongX) DC.container(B, (R.c + a) * CELL, (R.r + li) * CELL, (R.c + b) * CELL, (R.r + li + 1) * CELL, levels, rnd, theme.containerTints || [[0.5, 0.5, 0.5]]);
          else DC.container(B, (R.c + li) * CELL, (R.r + a) * CELL, (R.c + li + 1) * CELL, (R.r + b) * CELL, levels, rnd, theme.containerTints || [[0.5, 0.5, 0.5]]);
          k = b;
        }
      }
      boxes.push({ minX: R.c * CELL + 0.04, minY: 0, minZ: R.r * CELL + 0.04, maxX: (R.c + R.w) * CELL - 0.04, maxY: 2.6 * levels, maxZ: (R.r + R.h) * CELL - 0.04, kind: 'wall' });
    }
  }
  // araçlar
  for (const R of greedy((c, r) => at(c, r) === 'v')) {
    const alongX = R.w >= R.h;
    const cx = (R.c + R.w / 2) * CELL, cz = (R.r + R.h / 2) * CELL;
    const len = Math.min(4.3, Math.max(R.w, R.h) * CELL - 0.2);
    DC.vehicle(B, cx, cz, alongX ? 0 : Math.PI / 2, len, rnd, theme.carTints || [[0.7, 0.7, 0.7]], !!theme.water);
    const hl = len / 2, hw = 0.92;
    boxes.push(alongX ? { minX: cx - hl, minY: 0, minZ: cz - hw, maxX: cx + hl, maxY: 1.45, maxZ: cz + hw, kind: 'crate' }
      : { minX: cx - hw, minY: 0, minZ: cz - hl, maxX: cx + hw, maxY: 1.45, maxZ: cz + hl, kind: 'crate' });
  }
  // çeşme
  for (const R of greedy((c, r) => at(c, r) === 'f')) {
    const cx = (R.c + R.w / 2) * CELL, cz = (R.r + R.h / 2) * CELL;
    DC.fountain(B, cx, cz);
    boxes.push({ minX: cx - 1.8, minY: 0, minZ: cz - 1.8, maxX: cx + 1.8, maxY: 0.88, maxZ: cz + 1.8, kind: 'crate' });
    boxes.push({ minX: cx - 0.3, minY: 0, minZ: cz - 0.3, maxX: cx + 0.3, maxY: 2.6, maxZ: cz + 0.3, kind: 'crate' });
  }
  // su: görünmez duvar + rıhtım kenarı
  for (const R of greedy((c, r) => at(c, r) === 'w')) {
    boxes.push({ minX: R.c * CELL, minY: -3, minZ: R.r * CELL, maxX: (R.c + R.w) * CELL, maxY: 9, maxZ: (R.r + R.h) * CELL, kind: 'water' });
  }
  if (theme.water) {
    for (let r = 0; r < H; r++) for (let c = 0; c < W; c++) {
      if (at(c, r) === 'w') continue;
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        if (at(c + dx, r + dz) !== 'w' || c + dx < 0 || c + dx >= W || r + dz < 0 || r + dz >= H) continue;
        const ex = dx > 0 ? (c + 1) * CELL : dx < 0 ? c * CELL : null;
        const ez = dz > 0 ? (r + 1) * CELL : dz < 0 ? r * CELL : null;
        B.trim.tint = [0.75, 0.75, 0.74];
        if (ex !== null) {
          B.trim.box(ex - 0.25, -2.2, r * CELL, ex, 0.16, (r + 1) * CELL);          // rıhtım kenarı ve bordür
          B.paint.tint = [0.82, 0.62, 0.08];
          B.paint.box(ex - 0.22, 0.16, r * CELL, ex - 0.03, 0.2, (r + 1) * CELL);
          if ((r % 3) === 1) B.metal.addGeometry(new THREE.CylinderGeometry(0.16, 0.2, 0.5, 10), new THREE.Matrix4().makeTranslation(ex - 0.5, 0.25, (r + 0.5) * CELL), [0.12, 0.12, 0.12]);
          if ((r % 5) === 3) B.metal.addGeometry(new THREE.TorusGeometry(0.35, 0.13, 6, 12), new THREE.Matrix4().makeRotationY(Math.PI / 2).premultiply(new THREE.Matrix4().makeTranslation(ex + 0.12, -0.45, (r + 0.5) * CELL)), [0.08, 0.08, 0.08]);
        }
        if (ez !== null) B.trim.box(c * CELL, -2.2, ez - 0.25, (c + 1) * CELL, 0.16, ez);
      }
    }
  }

  // ---------- duvar süsleri ----------
  const rects = { walls: wallRects };
  DC.decorate({
    at, W, H, theme, rnd, B, rects,
    wallTop: (c, r) => wallTopArr[r * W + c] || 0,
    floorH, roofY: (c, r) => (c < 0 || r < 0 || c >= W || r >= H) ? Infinity : roofYArr[r * W + c],
    isOuterCell: (c, r) => !!outerCells[r * W + c],
    rectAt: (c, r) => wallRects[rectIdx[r * W + c]] || null,
  });
  // özel yapılar
  for (const p of (def.props || [])) {
    if (p.type === 'crane') DC.crane(B, p.x, p.z, rnd);
    if (p.type === 'ship') DC.ship(B, p.x, p.z, p.rot || 0, rnd, theme.containerTints || [[0.5, 0.5, 0.5]]);
    if (p.type === 'tower') {
      const st = styles[0];
      const x0 = p.c0 * CELL, z0 = p.r0 * CELL, x1 = (p.c1 + 1) * CELL, z1 = (p.r1 + 1) * CELL;
      DC.tower(B, x0, z0, x1, z1, 0, p.h || 15, st.b);
      boxes.push({ minX: x0, minY: 0, minZ: z0, maxX: x1, maxY: p.h || 15, maxZ: z1, kind: 'wall' });
    }
  }
  // uzak manzara
  const skyWall = styles.map(s => ({ b: new GeoBuilder(s.b.s, () => 0.9), m: s.m, tints: s.tints, color: s.tints ? null : [1, 1, 1] }));
  DC.skyline(B, theme.skyline || 'desert', W, H, rnd, theme, skyWall);

  // ---------- ağlar ----------
  for (const s of styles) if (!s.b.empty) addMesh(s.b.build(), s.m);
  if (!outerSt.b.empty) addMesh(outerSt.b.build(), outerSt.m);
  for (const s of skyWall) if (!s.b.empty) addMesh(s.b.build(), s.m, { cast: false, receive: false });
  addMesh(gLip.build(), M.lip);
  if (!gBeam.empty) addMesh(gBeam.build(), M.beam);
  if (!gRoofSlab.empty) addMesh(gRoofSlab.build(), M.roofSlab);
  const deco = [['atlas', false], ['wood', true], ['metal', true], ['paint', true], ['trim', true], ['roof', true], ['frond', true], ['leaf', true], ['plant', true], ['container', true], ['glow', false], ['low', true]];
  for (const [k, cast] of deco) {
    const b = B[k];
    if (b.empty) continue;
    const mat = k === 'low' ? M.lowSt : M[k];
    const m = addMesh(b.build(), mat, { cast });
    if (k === 'atlas' || k === 'glow') m.receiveShadow = k === 'atlas';
  }
  if (!B.skyCont.empty) addMesh(B.skyCont.build(), M.container, { cast: false, receive: false });
  if (!B.skyRoof.empty) addMesh(B.skyRoof.build(), M.roof, { cast: false, receive: false });
  if (!B.skyDome.empty) addMesh(B.skyDome.build(), M.plant, { cast: false, receive: false });

  // ---------- su ----------
  if (theme.water) {
    const wn = TX.waterNormal();
    wn.repeat.set(90, 90);
    const wm = new THREE.MeshStandardMaterial({ color: 0x24434f, roughness: 0.06, metalness: 0.15, normalMap: wn, normalScale: new THREE.Vector2(0.35, 0.35) });
    const water = new THREE.Mesh(new THREE.PlaneGeometry(1400, 1400), wm);
    water.rotation.x = -Math.PI / 2;
    water.position.set(W * CELL / 2, -0.9, H * CELL / 2);
    water.receiveShadow = true;
    group.add(water); meshes.push(water);
    updaters.push(dt => { wn.offset.x += dt * 0.012; wn.offset.y += dt * 0.007; });
  }

  // ---------- tabelalar ----------
  for (const s of (def.signs || [])) {
    const t = TX.signTexture(s.text, s.color, s.arrow || '');
    owned.push(t);
    const m = new THREE.Mesh(new THREE.PlaneGeometry(1.8, 1.8), new THREE.MeshStandardMaterial({ map: t, transparent: true, roughness: 1, polygonOffset: true, polygonOffsetFactor: -2 }));
    const cx = (s.c + 0.5) * CELL, cz = (s.r + 0.5) * CELL, y = floorH(s.c, s.r) + 1.9;
    const off = CELL / 2 - 0.02;
    if (s.dir === 'N') { m.position.set(cx, y, cz - off); }
    if (s.dir === 'S') { m.position.set(cx, y, cz + off); m.rotation.y = Math.PI; }
    if (s.dir === 'E') { m.position.set(cx + off, y, cz); m.rotation.y = -Math.PI / 2; }
    if (s.dir === 'W') { m.position.set(cx - off, y, cz); m.rotation.y = Math.PI / 2; }
    group.add(m);
  }

  // ---------- bölgeler ----------
  const zones = { A: [], B: [] }, spawns = { T: [], CT: [] };
  for (let r = 0; r < H; r++) for (let c = 0; c < W; c++) {
    const ch = at(c, r);
    if (ch === 'a') zones.A.push([c, r]);
    if (ch === 'b') zones.B.push([c, r]);
    if (ch === 't') spawns.T.push([c, r]);
    if (ch === 'k') spawns.CT.push([c, r]);
  }
  const zoneCenter = {};
  for (const k of ['A', 'B']) {
    let sx = 0, sz = 0;
    for (const [c, r] of zones[k]) { sx += (c + 0.5) * CELL; sz += (r + 0.5) * CELL; }
    zoneCenter[k] = new THREE.Vector3(sx / zones[k].length, 0, sz / zones[k].length);
    const t = TX.signTexture(k, '#a3241a');
    owned.push(t);
    const m = new THREE.Mesh(new THREE.PlaneGeometry(4, 4), new THREE.MeshStandardMaterial({ map: t, transparent: true, opacity: 0.55, roughness: 1, polygonOffset: true, polygonOffsetFactor: -4 }));
    m.rotation.x = -Math.PI / 2;
    m.position.copy(zoneCenter[k]).setY(0.02);
    group.add(m);
  }

  // ---------- radar görüntüsü ----------
  const RS = 5, RC = theme.radar || {};
  const radar = document.createElement('canvas');
  radar.width = W * RS; radar.height = H * RS;
  const rx = radar.getContext('2d');
  for (let r = 0; r < H; r++) for (let c = 0; c < W; c++) {
    const ch = at(c, r);
    let col = RC.floor || '#8d7b5a';
    if (ch === '#') col = 'rgba(0,0,0,0)';
    else if (ch === 'w') col = RC.water || '#2f5566';
    else if (ch === 'a' || ch === 'b') col = RC.site || '#a8785a';
    else if (BLOCK.has(ch)) col = RC.prop || '#4e4130';
    else if (FLOOR_H[ch]) col = RC.plat || '#b3a17a';
    rx.fillStyle = col; rx.fillRect(c * RS, r * RS, RS, RS);
  }
  rx.font = 'bold 18px sans-serif'; rx.fillStyle = 'rgba(255,255,255,0.85)'; rx.textAlign = 'center'; rx.textBaseline = 'middle';
  for (const k of ['A', 'B']) rx.fillText(k, zoneCenter[k].x / CELL * RS, zoneCenter[k].z / CELL * RS);

  const toCell = (x, z) => [Math.floor(x / CELL), Math.floor(z / CELL)];
  const cellCenter = (c, r) => new THREE.Vector3((c + 0.5) * CELL, floorH(c, r), (r + 0.5) * CELL);
  const zoneAt = (x, z) => {
    const [c, r] = toCell(x, z);
    const ch = at(c, r);
    return ch === 'a' ? 'A' : ch === 'b' ? 'B' : null;
  };
  const groundAt = (x, z) => { const [c, r] = toCell(x, z); return floorH(c, r); };

  return {
    id: def.id, def, theme, W, H, group, boxes, at, floorH, walkable, zones, zoneCenter, spawns, radar, radarScale: RS,
    toCell, cellCenter, zoneAt, groundAt, spots: def.spots,
    size: { x: W * CELL, z: H * CELL },
    update(dt) { for (const u of updaters) u(dt); },
    dispose() {
      scene.remove(group);
      const mats = new Set();
      group.traverse(o => {
        if (o.geometry && o.geometry !== crateGeo && o.geometry !== barrelGeo) o.geometry.dispose();
        if (o.material) mats.add(o.material);
      });
      crateGeo.dispose(); barrelGeo.dispose();
      for (const m of mats) m.dispose();
      for (const t of owned) t.dispose();
    },
  };
}

export function createSky(scene, renderer, quality, def) {
  const theme = THEMES[def.theme] || THEMES.desert;
  const S = theme.sky;
  const W = def.grid[0].length, H = def.grid.length;
  const skyGeo = new THREE.SphereGeometry(450, 32, 16);
  const sunDir = new THREE.Vector3(...S.sunDir).normalize();
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: {
      sunDir: { value: sunDir }, horizon: { value: new THREE.Vector3(...S.horizon) }, zenith: { value: new THREE.Vector3(...S.zenith) },
      below: { value: new THREE.Vector3(...(S.below || [0.75, 0.65, 0.5])) },
    },
    vertexShader: `varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
    fragmentShader: `uniform vec3 sunDir; uniform vec3 horizon; uniform vec3 zenith; uniform vec3 below; varying vec3 vDir;
      void main(){
        float h = clamp(vDir.y, -0.2, 1.0);
        vec3 col = mix(horizon, zenith, pow(max(h,0.0), 0.55));
        float s = max(dot(normalize(vDir), sunDir), 0.0);
        col += vec3(1.0, 0.85, 0.6) * pow(s, 300.0) * 3.0 + vec3(1.0,0.8,0.5) * pow(s, 8.0) * 0.25;
        if (vDir.y < 0.0) col = mix(horizon, below, clamp(-vDir.y*4.0,0.0,1.0));
        gl_FragColor = vec4(col, 1.0);
      }`,
  });
  const sky = new THREE.Mesh(skyGeo, skyMat);
  sky.renderOrder = -10;
  sky.frustumCulled = false;
  scene.add(sky);
  scene.fog = new THREE.Fog(S.fog, S.fogNear, S.fogFar);

  // gökyüzünden ortam aydınlatması
  const pm = new THREE.PMREMGenerator(renderer);
  const envScene = new THREE.Scene();
  envScene.add(new THREE.Mesh(skyGeo, skyMat));
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(900, 900), new THREE.MeshBasicMaterial({ color: S.envGround }));
  ground.rotation.x = -Math.PI / 2; ground.position.y = -2; envScene.add(ground);
  const envRT = pm.fromScene(envScene, 0.02, 1, 1000);
  scene.environment = envRT.texture;
  scene.environmentIntensity = S.envI;
  pm.dispose(); ground.geometry.dispose(); ground.material.dispose();

  const hemi = new THREE.HemisphereLight(S.hemiSky, S.hemiGround, S.hemiI);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(S.sunColor, S.sunI);
  const center = new THREE.Vector3(W * CELL / 2, 0, H * CELL / 2);
  sun.position.copy(center).addScaledVector(sunDir, 90);
  sun.target.position.copy(center);
  scene.add(sun); scene.add(sun.target);
  if (quality !== 'low') {
    sun.castShadow = true;
    const s = PERF.shadow || (quality === 'high' ? 4096 : 2048);
    sun.shadow.mapSize.set(s, s);
    const cam = sun.shadow.camera;
    const ext = Math.max(W, H) * CELL * 0.62 + 8;
    cam.left = -ext; cam.right = ext; cam.top = ext * 0.86; cam.bottom = -ext * 0.86; cam.near = 10; cam.far = 220;
    sun.shadow.bias = -0.0004;
    sun.shadow.normalBias = 0.04;
  }
  return {
    sky, sun, hemi,
    dispose() {
      scene.remove(sky, hemi, sun, sun.target);
      skyGeo.dispose(); skyMat.dispose();
      envRT.dispose();
      if (sun.shadow && sun.shadow.map) sun.shadow.map.dispose();
      scene.environment = null;
    },
  };
}
