// de_kumtepe — CS tarzı çöl haritası. Harita bir ASCII ızgaradan üretilir.
//  #  duvar            .  zemin           a / b  bomba bölgesi A / B
//  t  T doğma          k  CT doğma        c  alçak sandık (1 m)
//  C  yüksek sandık    o  varil           1 2 3  yükseltilmiş zemin (0.4 / 0.8 / 1.2 m)
// Hücre = 2 m. Kuzey (satır 0) CT tarafı, güney T tarafı.
import * as THREE from 'three';
import { CELL } from './config.js';
import * as TX from './textures.js';

export const GRID = [
  '########################################', // 0
  '#CC.........####........####333......CC#', // 1
  '#c.bbbbbb...####.kkkkkk.####333aaaaaa.c#', // 2
  '#..bbbbbb...####.kkkkkk.####222aaaaaa..#', // 3
  '#..bbCbbb........kkkkkk.....111aaCaaa..#', // 4
  '#..bbbbbbc.....................aaaaaa..#', // 5
  '#o.bbbbbb...####........####...aaaaaac.#', // 6
  '#...........####c......c####...........#', // 7
  '#.c....C....####..####..####c.......o..#', // 8
  '#...........######......####...........#', // 9
  '##....#############..#######11####....##', // 10
  '##....############....######22####....##', // 11
  '##....############....12333333####....##', // 12
  '##....############....12333333####....##', // 13
  '##....############....############....##', // 14
  '##....############c...############....##', // 15
  '##....................############....##', // 16
  '##........o...........############....##', // 17
  '##....############....#############..###', // 18
  '##....############....############....##', // 19
  '##......##########....##########......##', // 20
  '##..c...##########....##########.C....##', // 21
  '##......##########....##########......##', // 22
  '##....############....############....##', // 23
  '##....############....############....##', // 24
  '##....................................##', // 25
  '##.......c....................c.......##', // 26
  '##########....tttttttttttt....##########', // 27
  '##########....tttttttttttt....##########', // 28
  '##########....tttttttttttt....##########', // 29
  '##########....................##########', // 30
  '########################################', // 31
];

const FLOOR_H = { '1': 0.4, '2': 0.8, '3': 1.2 };
const BLOCK = new Set(['#', 'c', 'C', 'o']);

// Tavan / kemer kutuları (hücre koordinatı: c0,r0,c1,r1 dahil) — tünel hissi verir
const ROOFS = [
  { c0: 19, r0: 10, c1: 20, r1: 10, y0: 3.4, y1: 6.5 },  // orta kapılar
  { c0: 35, r0: 18, c1: 36, r1: 18, y0: 3.4, y1: 6.5 },  // uzun A kapıları
  { c0: 2, r0: 10, c1: 5, r1: 15, y0: 3.1, y1: 6.5 },    // B tüneli (üst)
  { c0: 6, r0: 16, c1: 17, r1: 17, y0: 3.1, y1: 6.5 },   // alt tünel
  { c0: 12, r0: 4, c1: 15, r1: 5, y0: 3.2, y1: 6.5 },    // B kapıları
];

export const SIGNS = [
  { c: 38, r: 5, dir: 'E', text: 'A', color: '#b8281c' },
  { c: 1, r: 4, dir: 'W', text: 'B', color: '#b8281c' },
  { c: 34, r: 12, dir: 'W', text: 'A', arrow: '↑', color: '#b8281c' },
  { c: 5, r: 18, dir: 'E', text: 'B', arrow: '↑', color: '#b8281c' },
  { c: 18, r: 21, dir: 'W', text: 'ORTA', color: '#2a4f8a' },
  { c: 22, r: 13, dir: 'S', text: 'A', arrow: '→', color: '#b8281c' },
  { c: 17, r: 17, dir: 'S', text: 'B', arrow: '←', color: '#b8281c' },
  { c: 10, r: 28, dir: 'W', text: 'T', color: '#a0601c' },
  { c: 19, r: 1, dir: 'N', text: 'CT', color: '#2a4f8a' },
];

// Botların kullandığı bilinen noktalar (hücre)
export const SPOTS = {
  holdA: [
    { c: 37, r: 3, look: [35.5, 11] },
    { c: 29, r: 1, look: [35.5, 11] },
    { c: 33, r: 7, look: [28.5, 11] },
    { c: 26, r: 5, look: [31, 7] },
  ],
  holdB: [
    { c: 10, r: 2, look: [3.5, 11] },
    { c: 4, r: 1, look: [3.5, 11] },
    { c: 10, r: 8, look: [3.5, 11] },
    { c: 14, r: 5, look: [7, 6] },
  ],
  holdMid: [
    { c: 19, r: 9, look: [19.5, 22] },
    { c: 22, r: 7, look: [20, 10] },
  ],
  routes: {
    A: [
      [[35, 23], [35, 15], [35, 10]],               // uzun A
      [[19, 22], [20, 15], [25, 12], [28, 10]],     // orta → kedi yolu
    ],
    B: [
      [[3, 22], [3, 13]],                           // B tüneli
      [[19, 21], [12, 16], [4, 14]],                // orta → alt tünel
    ],
  },
};

class GeoBuilder {
  constructor(uvScale, shadeFn) {
    this.p = []; this.n = []; this.uv = []; this.c = []; this.i = [];
    this.s = uvScale; this.shade = shadeFn || (() => 1);
  }
  quad(v, nrm, uvFn) {
    const base = this.p.length / 3;
    for (const q of v) {
      this.p.push(q[0], q[1], q[2]);
      this.n.push(nrm[0], nrm[1], nrm[2]);
      const [u, w] = uvFn(q);
      this.uv.push(u / this.s, w / this.s);
      const k = this.shade(q[1], nrm);
      this.c.push(k, k, k);
    }
    this.i.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }
  box(x0, y0, z0, x1, y1, z1, skip = {}) {
    if (!skip.px) this.quad([[x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1]], [1, 0, 0], q => [-q[2], q[1]]);
    if (!skip.nx) this.quad([[x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]], [-1, 0, 0], q => [q[2], q[1]]);
    if (!skip.pz) this.quad([[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]], [0, 0, 1], q => [q[0], q[1]]);
    if (!skip.nz) this.quad([[x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0]], [0, 0, -1], q => [-q[0], q[1]]);
    if (!skip.py) this.quad([[x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0]], [0, 1, 0], q => [q[0], q[2]]);
    if (!skip.ny) this.quad([[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]], [0, -1, 0], q => [q[0], q[2]]);
  }
  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    g.setIndex(this.i);
    g.computeBoundingSphere();
    return g;
  }
}

export function createMap(scene, quality) {
  const H = GRID.length, W = GRID[0].length;
  for (const row of GRID) if (row.length !== W) console.warn('Harita satırı hatalı uzunlukta:', row);
  const at = (c, r) => (c < 0 || r < 0 || c >= W || r >= H) ? '#' : GRID[r][c];
  const floorH = (c, r) => FLOOR_H[at(c, r)] || 0;
  const walkable = (c, r) => !BLOCK.has(at(c, r));
  const boxes = [];
  const group = new THREE.Group();
  scene.add(group);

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
  const shadeWall = real('stone')
    ? (y, n) => n[1] > 0.5 ? 0.9 : 0.72 + 0.28 * Math.min(1, y / 2.6)
    : (y, n) => n[1] > 0.5 ? 0.85 : 0.6 + 0.4 * Math.min(1, y / 3.2);
  const gBlocks = new GeoBuilder(real('stone') ? 2.4 : 4, shadeWall);
  const gPlaster = new GeoBuilder(real('plaster') ? 3.6 : 4, shadeWall);
  const gConc = new GeoBuilder(real('concrete') ? 4.5 : 4, shadeWall);
  const gLip = new GeoBuilder(2, () => 0.75);
  const gBeam = new GeoBuilder(2.4, () => 0.8);
  const rnd = TX.rng(1234);

  // ---------- Duvarlar ----------
  const wallRects = greedy((c, r) => at(c, r) === '#');
  wallRects.forEach((R, idx) => {
    const x0 = R.c * CELL, z0 = R.r * CELL, x1 = (R.c + R.w) * CELL, z1 = (R.r + R.h) * CELL;
    const outer = R.c === 0 || R.r === 0 || R.c + R.w === W || R.r + R.h === H;
    const hgt = outer ? 9 : 6.2 + Math.floor(rnd() * 3) * 0.9;
    const gb = outer && real('concrete') ? gConc : rnd() < 0.55 ? gBlocks : gPlaster;
    gb.box(x0, 0, z0, x1, hgt, z1, { ny: true });
    gLip.box(x0 - 0.08, hgt - 0.22, z0 - 0.08, x1 + 0.08, hgt + 0.06, z1 + 0.08, { ny: false });
    boxes.push({ minX: x0, minY: 0, minZ: z0, maxX: x1, maxY: hgt, maxZ: z1, kind: 'wall' });
  });
  // ---------- Tavanlar / kemerler ----------
  for (const R of ROOFS) {
    const x0 = R.c0 * CELL, z0 = R.r0 * CELL, x1 = (R.c1 + 1) * CELL, z1 = (R.r1 + 1) * CELL;
    (real('planks') ? gBeam : gBlocks).box(x0, R.y0, z0, x1, R.y1, z1);
    boxes.push({ minX: x0, minY: R.y0, minZ: z0, maxX: x1, maxY: R.y1, maxZ: z1, kind: 'wall' });
    // ahşap kiriş detayı
    gBeam.box(x0, R.y0 - 0.25, z0 + 0.3, x1, R.y0, z0 + 0.6);
    gBeam.box(x0, R.y0 - 0.25, z1 - 0.6, x1, R.y0, z1 - 0.3);
  }

  // Gerçek doku varsa onu, yoksa prosedürel olanı kullanan malzeme
  const pbr = (key, fallback, opts = {}) => {
    const t = RT[key];
    if (t) {
      return new THREE.MeshStandardMaterial({
        map: t.col, normalMap: t.nrm, roughnessMap: t.rgh || null, roughness: t.rgh ? 1 : 0.9,
        normalScale: new THREE.Vector2(opts.nrm ?? 1, opts.nrm ?? 1),
        color: Array.isArray(opts.color) ? new THREE.Color().setRGB(...opts.color, THREE.LinearSRGBColorSpace) : new THREE.Color(opts.color ?? 0xffffff),
        vertexColors: opts.vc ?? true,
      });
    }
    return new THREE.MeshStandardMaterial({ map: fallback.map, normalMap: fallback.normal, normalScale: new THREE.Vector2(1, 1), roughness: opts.rough ?? 0.92, color: opts.fbColor ?? 0xffffff, vertexColors: opts.vc ?? true });
  };
  const wallMatB = pbr('stone', wallTx.blocks, { color: [1.55, 1.45, 1.35] });
  const wallMatP = pbr('plaster', wallTx.plaster, { rough: 0.94, color: [1.12, 1.06, 0.98] });
  const wallMatC = pbr('concrete', wallTx.blocks, { color: [1.0, 0.86, 0.66] });
  const lipMat = pbr('concrete', wallTx.blocks, { color: 0xb8a588, fbColor: 0x9a8566, rough: 1 });
  const beamMat = pbr('planks', TX.crateTexture(), { fbColor: 0x6b4c27, rough: 0.9 });
  for (const [g, m] of [[gBlocks, wallMatB], [gPlaster, wallMatP], [gConc, wallMatC], [gLip, lipMat], [gBeam, beamMat]]) {
    if (!g.p.length) continue;
    const mesh = new THREE.Mesh(g.build(), m);
    mesh.castShadow = true; mesh.receiveShadow = true;
    group.add(mesh);
  }

  // ---------- Zemin ----------
  const groundTile = real('ground') ? 4.5 : 6;
  const sand = real('ground') ? { map: RT.ground.col, normal: RT.ground.nrm, rough: RT.ground.rgh } : TX.sandTexture();
  for (const t of [sand.map, sand.normal, sand.rough]) if (t) t.repeat.set(W * CELL / groundTile, H * CELL / groundTile);
  const floorMat = new THREE.MeshStandardMaterial({ color: real('ground') ? new THREE.Color().setRGB(1.12, 1.0, 0.8, THREE.LinearSRGBColorSpace) : 0xffffff, map: sand.map, normalMap: sand.normal, roughnessMap: sand.rough || null, normalScale: new THREE.Vector2(0.9, 0.9), roughness: 1 });
  if (real('ground')) TX.antiTile(floorMat, 1);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(W * CELL, H * CELL), floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(W * CELL / 2, 0, H * CELL / 2);
  floor.receiveShadow = true;
  group.add(floor);

  // Bomba bölgesi zemini
  const gTile = new GeoBuilder(real('site') ? 3.5 : 4, () => 1);
  for (const R of greedy((c, r) => at(c, r) === 'a' || at(c, r) === 'b')) {
    gTile.quad([[R.c * CELL, 0.012, (R.r + R.h) * CELL], [(R.c + R.w) * CELL, 0.012, (R.r + R.h) * CELL], [(R.c + R.w) * CELL, 0.012, R.r * CELL], [R.c * CELL, 0.012, R.r * CELL]], [0, 1, 0], q => [q[0], q[2]]);
  }
  const tileTx = real('site') ? null : TX.tileTexture();
  const tileMat = real('site') ? pbr('site', null, { color: 0xd8ccb8 }) : new THREE.MeshStandardMaterial({ map: tileTx.map, normalMap: tileTx.normal, roughness: 0.82, vertexColors: true });
  const tileMesh = new THREE.Mesh(gTile.build(), tileMat);
  tileMesh.receiveShadow = true;
  group.add(tileMesh);

  // ---------- Yükseltilmiş zeminler ----------
  const gPlat = new GeoBuilder(real('plat') ? 2.6 : 2, (y, n) => n[1] > 0.5 ? 1 : 0.72);
  for (const ch of ['1', '2', '3']) {
    for (const R of greedy((c, r) => at(c, r) === ch)) {
      const x0 = R.c * CELL, z0 = R.r * CELL, x1 = (R.c + R.w) * CELL, z1 = (R.r + R.h) * CELL, h = FLOOR_H[ch];
      gPlat.box(x0, 0, z0, x1, h, z1, { ny: true });
      boxes.push({ minX: x0, minY: 0, minZ: z0, maxX: x1, maxY: h, maxZ: z1, kind: 'floor' });
    }
  }
  const platMat = pbr('plat', TX.concreteTexture(), { color: 0xeee2cc, rough: 0.95 });
  const platMesh = new THREE.Mesh(gPlat.build(), platMat);
  platMesh.castShadow = true; platMesh.receiveShadow = true;
  group.add(platMesh);

  // ---------- Sandıklar & variller ----------
  const crate = real('crate') ? { map: RT.crate.col, normal: RT.crate.nrm, rough: RT.crate.rgh } : TX.crateTexture();
  if (real('crate')) for (const t of [crate.map, crate.normal, crate.rough]) t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  const crateMat = new THREE.MeshStandardMaterial({ map: crate.map, normalMap: crate.normal, roughnessMap: crate.rough || null, roughness: crate.rough ? 1 : 0.88 });
  const barrelMat = new THREE.MeshStandardMaterial({ map: TX.metalTexture('#7d2a1c'), roughness: 0.6, metalness: 0.3 });
  const barrelMat2 = new THREE.MeshStandardMaterial({ map: TX.metalTexture('#2f4f6a'), roughness: 0.6, metalness: 0.3 });
  const crateGeo = new THREE.BoxGeometry(1, 1, 1);
  for (let r = 0; r < H; r++) for (let c = 0; c < W; c++) {
    const ch = at(c, r);
    const cx = (c + 0.5) * CELL, cz = (r + 0.5) * CELL;
    if (ch === 'c' || ch === 'C') {
      const s = 1.8, h = ch === 'C' ? 1.8 : 1.0;
      if (ch === 'C') {
        // iki sandık üst üste, üstteki hafif dönük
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
        const m = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 1.2, 16), k ? barrelMat2 : barrelMat);
        m.position.set(cx + ox, 0.6, cz + oz);
        m.castShadow = m.receiveShadow = true; group.add(m);
      }
      boxes.push({ minX: cx - 0.9, minY: 0, minZ: cz - 0.75, maxX: cx + 0.9, maxY: 1.2, maxZ: cz + 0.75, kind: 'crate' });
    }
  }

  // ---------- Tabelalar ----------
  for (const s of SIGNS) {
    const t = TX.signTexture(s.text, s.color, s.arrow || '');
    const m = new THREE.Mesh(new THREE.PlaneGeometry(1.8, 1.8), new THREE.MeshStandardMaterial({ map: t, transparent: true, roughness: 1, polygonOffset: true, polygonOffsetFactor: -2 }));
    const cx = (s.c + 0.5) * CELL, cz = (s.r + 0.5) * CELL, y = floorH(s.c, s.r) + 1.9;
    const off = CELL / 2 - 0.02;
    if (s.dir === 'N') { m.position.set(cx, y, cz - off); }
    if (s.dir === 'S') { m.position.set(cx, y, cz + off); m.rotation.y = Math.PI; }
    if (s.dir === 'E') { m.position.set(cx + off, y, cz); m.rotation.y = -Math.PI / 2; }
    if (s.dir === 'W') { m.position.set(cx - off, y, cz); m.rotation.y = Math.PI / 2; }
    group.add(m);
  }

  // ---------- Bölgeler ----------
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
    // yere boyanmış harf
    const t = TX.signTexture(k, '#a3241a');
    const m = new THREE.Mesh(new THREE.PlaneGeometry(4, 4), new THREE.MeshStandardMaterial({ map: t, transparent: true, opacity: 0.55, roughness: 1, polygonOffset: true, polygonOffsetFactor: -4 }));
    m.rotation.x = -Math.PI / 2;
    m.position.copy(zoneCenter[k]).setY(0.02);
    group.add(m);
  }

  // ---------- Radar görüntüsü ----------
  const RS = 5;
  const radar = document.createElement('canvas');
  radar.width = W * RS; radar.height = H * RS;
  const rx = radar.getContext('2d');
  for (let r = 0; r < H; r++) for (let c = 0; c < W; c++) {
    const ch = at(c, r);
    let col = '#8d7b5a';
    if (ch === '#') col = 'rgba(0,0,0,0)';
    else if (ch === 'a' || ch === 'b') col = '#a8785a';
    else if (ch === 'c' || ch === 'C' || ch === 'o') col = '#4e4130';
    else if (FLOOR_H[ch]) col = '#b3a17a';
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
    W, H, group, boxes, at, floorH, walkable, zones, zoneCenter, spawns, radar, radarScale: RS,
    toCell, cellCenter, zoneAt, groundAt,
    size: { x: W * CELL, z: H * CELL },
  };
}

export function createSky(scene, renderer, quality) {
  const skyGeo = new THREE.SphereGeometry(450, 32, 16);
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { sunDir: { value: new THREE.Vector3(-0.45, 0.75, 0.35).normalize() } },
    vertexShader: `varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
    fragmentShader: `uniform vec3 sunDir; varying vec3 vDir;
      void main(){
        float h = clamp(vDir.y, -0.2, 1.0);
        vec3 horizon = vec3(0.93, 0.85, 0.70);
        vec3 zenith = vec3(0.36, 0.58, 0.85);
        vec3 col = mix(horizon, zenith, pow(max(h,0.0), 0.55));
        float s = max(dot(normalize(vDir), sunDir), 0.0);
        col += vec3(1.0, 0.85, 0.6) * pow(s, 300.0) * 3.0 + vec3(1.0,0.8,0.5) * pow(s, 8.0) * 0.25;
        if (vDir.y < 0.0) col = mix(horizon, vec3(0.75,0.65,0.5), clamp(-vDir.y*4.0,0.0,1.0));
        gl_FragColor = vec4(col, 1.0);
      }`,
  });
  const sky = new THREE.Mesh(skyGeo, skyMat);
  sky.renderOrder = -10;
  sky.frustumCulled = false;
  scene.add(sky);
  scene.fog = new THREE.Fog(0xe3d2b0, 60, 260);

  // gökyüzünden ortam aydınlatması (metal ve pürüzlü yüzeyler daha gerçekçi görünür)
  {
    const pm = new THREE.PMREMGenerator(renderer);
    const envScene = new THREE.Scene();
    envScene.add(new THREE.Mesh(skyGeo, skyMat));
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(900, 900), new THREE.MeshBasicMaterial({ color: 0xa88a60 }));
    ground.rotation.x = -Math.PI / 2; ground.position.y = -2; envScene.add(ground);
    scene.environment = pm.fromScene(envScene, 0.02, 1, 1000).texture;
    scene.environmentIntensity = 0.55;
    pm.dispose();
  }
  const hemi = new THREE.HemisphereLight(0xcfe0ff, 0xb3936a, 0.75);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xfff0d6, 2.9);
  const sd = skyMat.uniforms.sunDir.value;
  const center = new THREE.Vector3(40, 0, 32);
  sun.position.copy(center).addScaledVector(sd, 80);
  sun.target.position.copy(center);
  scene.add(sun); scene.add(sun.target);
  if (quality !== 'low') {
    sun.castShadow = true;
    const s = quality === 'high' ? 4096 : 2048;
    sun.shadow.mapSize.set(s, s);
    const cam = sun.shadow.camera;
    cam.left = -58; cam.right = 58; cam.top = 50; cam.bottom = -50; cam.near = 10; cam.far = 200;
    sun.shadow.bias = -0.0004;
    sun.shadow.normalBias = 0.04;
  }
  return { sky, sun, hemi };
}
