// Harita süsleri: pencereler, kapılar, tenteler, balkonlar, teller, çamaşırlar, kiremit çatılar,
// konteynerler, araçlar, ağaçlar, çeşme, kum torbaları, uzak manzara ve özel yapılar (vinç, gemi, çan kulesi).
// Hepsi malzemeye göre birkaç büyük ağda birleştirilir (az çizim çağrısı).
import * as THREE from 'three';
import { CELL } from './config.js';
import * as TX from './textures.js';

const DIRS = { N: [0, -1], S: [0, 1], E: [1, 0], W: [-1, 0] };

// ---------- süs atlası (pencere, kapı, panjur, klima, kumaş) ----------
const AT = 512;
const REG = {
  win: [0, 0, 128, 160], door: [128, 0, 128, 256], shut: [256, 0, 64, 160], ac: [320, 0, 128, 96],
  cloth: [0, 256, 128, 128], plain: [448, 0, 48, 48], poster: [128, 288, 192, 128],
};
const uvr = k => { const [x, y, w, h] = REG[k]; return [x / AT, 1 - (y + h) / AT, (x + w) / AT, 1 - y / AT]; };
let _atlas = null;
export function decorAtlas() {
  if (_atlas) return _atlas;
  const c = document.createElement('canvas'); c.width = c.height = AT;
  const x = c.getContext('2d');
  const r = document.createElement('canvas'); r.width = r.height = AT;
  const rx = r.getContext('2d');
  x.fillStyle = '#ffffff'; x.fillRect(0, 0, AT, AT);
  rx.fillStyle = '#d0d0d0'; rx.fillRect(0, 0, AT, AT);
  const draw = (k, t) => { const [px, py, w, h] = REG[k]; x.drawImage(t.image, px, py, w, h); };
  draw('win', TX.windowTexture()); draw('door', TX.doorTexture()); draw('shut', TX.shutterTexture());
  draw('ac', TX.acTexture()); draw('cloth', TX.clothTexture());
  // eski afiş / tabela
  {
    const [px, py, w, h] = REG.poster;
    x.fillStyle = '#e9e2cf'; x.fillRect(px, py, w, h);
    x.fillStyle = '#b8281c'; x.fillRect(px + 8, py + 8, w - 16, 26);
    x.fillStyle = '#2a2a2a'; x.font = 'bold 22px sans-serif'; x.textAlign = 'center';
    x.fillText('KİRALIK', px + w / 2, py + 70); x.font = '15px sans-serif'; x.fillText('0 532 ··· ·· ··', px + w / 2, py + 100);
  }
  // pürüzlülük: cam parlak, gerisi mat
  { const [px, py, w, h] = REG.win; rx.fillStyle = '#e0e0e0'; rx.fillRect(px, py, w, h); rx.fillStyle = '#262626'; rx.fillRect(px + 10, py + 10, w - 20, h - 20); }
  rx.fillStyle = '#f4f4f4'; { const [px, py, w, h] = REG.cloth; rx.fillRect(px, py, w, h); }
  const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8;
  const rough = new THREE.CanvasTexture(r);
  _atlas = { map, rough };
  return _atlas;
}

// ---------- yardımcılar ----------
const pick = (rnd, a) => a[(rnd() * a.length) | 0];
const mul = (t, k) => [t[0] * k, t[1] * k, t[2] * k];
const jit = (rnd, t, a = 0.08) => { const k = 1 + (rnd() - 0.5) * a * 2; return [t[0] * k, t[1] * k, t[2] * k]; };

// duvar yüzü: yerel (u: duvar boyunca sağa, y: yukarı, d: dışarı) -> dünya
function face(c, r, dir, at, wallTop, floorH, roofY) {
  const [dx, dz] = DIRS[dir];
  const nx = dx, nz = dz;
  let cx, cz;
  if (dir === 'E') { cx = (c + 1) * CELL; cz = (r + 0.5) * CELL; }
  if (dir === 'W') { cx = c * CELL; cz = (r + 0.5) * CELL; }
  if (dir === 'S') { cx = (c + 0.5) * CELL; cz = (r + 1) * CELL; }
  if (dir === 'N') { cx = (c + 0.5) * CELL; cz = r * CELL; }
  const oc = c + dx, or = r + dz;
  return { c, r, dir, cx, cz, nx, nz, ux: nz, uz: -nx, top: wallTop(c, r), base: floorH(oc, or), roof: roofY(oc, or), oc, or, open: at(oc, or) };
}
const P = (f, u, y, d) => [f.cx + f.ux * u + f.nx * d, y, f.cz + f.uz * u + f.nz * d];
function fbox(B, f, u0, u1, y0, y1, d0, d1, tint) {
  const a = P(f, u0, y0, d0), b = P(f, u1, y1, d1);
  B.tint = tint || [1, 1, 1];
  B.box(Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.min(a[2], b[2]), Math.max(a[0], b[0]), Math.max(a[1], b[1]), Math.max(a[2], b[2]));
}
function fquad(B, f, u0, u1, y0, y1, d, rect, tint) {
  const [a, b, c2, e] = rect;
  B.quadUV([P(f, u0, y0, d), P(f, u1, y0, d), P(f, u1, y1, d), P(f, u0, y1, d)], [f.nx, 0, f.nz], [[a, b], [c2, b], [c2, e], [a, e]], tint);
}

// ---------- ana süsleme ----------
export function decorate(ctx) {
  const { at, W, H, wallTop, floorH, roofY, theme, rnd, B, rects, isOuterCell, rectAt } = ctx;
  const D = theme.decor || {};
  const open = (c, r) => { const ch = at(c, r); return ch !== '#' && ch !== 'w'; };
  const WIN = uvr('win'), DOOR = uvr('door'), SHUT = uvr('shut'), AC = uvr('ac'), CLOTH = uvr('cloth'), PLAIN = uvr('plain'), POSTER = uvr('poster');
  const trimT = [1, 1, 1];
  const faces = [];
  for (let r = 0; r < H; r++) for (let c = 0; c < W; c++) {
    if (at(c, r) !== '#') continue;
    for (const dir of ['N', 'S', 'E', 'W']) {
      const [dx, dz] = DIRS[dir];
      if (c + dx < 0 || r + dz < 0 || c + dx >= W || r + dz >= H) continue;
      if (!open(c + dx, r + dz)) continue;
      faces.push(face(c, r, dir, at, wallTop, floorH, roofY));
    }
  }
  const frameT = () => jit(rnd, pick(rnd, D.frameTints || [[0.6, 0.45, 0.3]]));
  const shutT = () => jit(rnd, pick(rnd, D.shutterTints && D.shutterTints.length ? D.shutterTints : [[0.5, 0.4, 0.3]]));
  const clothT = () => jit(rnd, pick(rnd, D.clothTints || [[0.8, 0.8, 0.8]]), 0.04);
  const doorT = () => jit(rnd, pick(rnd, D.doorTints || [[0.5, 0.36, 0.24]]));

  const window_ = (f, y0, y1, w = 0.45) => {
    const ft = frameT();
    fbox(B.trim, f, -w - 0.12, w + 0.12, y0 - 0.14, y0 - 0.02, 0, 0.14, trimT);          // denizlik
    fbox(B.trim, f, -w - 0.08, w + 0.08, y1, y1 + 0.1, 0, 0.06, trimT);                // lento
    fquad(B.atlas, f, -w, w, y0, y1, 0.02, WIN, ft);
    if (D.shutter && rnd() < D.shutter) {
      const st = shutT();
      const open = rnd() < 0.75;
      if (open) { fquad(B.atlas, f, -2 * w - 0.06, -w - 0.04, y0, y1, 0.03, SHUT, st); fquad(B.atlas, f, w + 0.04, 2 * w + 0.06, y0, y1, 0.03, SHUT, st); }
      else { fquad(B.atlas, f, -w, 0, y0, y1, 0.04, SHUT, st); fquad(B.atlas, f, 0, w, y0, y1, 0.04, SHUT, st); }
    }
  };
  const awning = (f, u0, u1, y, depth = 0.9, drop = 0.4) => {
    const t = clothT();
    const [a, b, c2, e] = CLOTH;
    // eğik tente (iki yüzlü malzeme)
    B.atlas.quadUV([P(f, u0, y - drop, depth), P(f, u1, y - drop, depth), P(f, u1, y, 0.02), P(f, u0, y, 0.02)], [f.nx * 0.4, 0.9, f.nz * 0.4], [[a, b], [c2, b], [c2, e], [a, e]], t);
    // ön saçak
    B.atlas.quadUV([P(f, u0, y - drop - 0.22, depth), P(f, u1, y - drop - 0.22, depth), P(f, u1, y - drop, depth), P(f, u0, y - drop, depth)], [f.nx, 0, f.nz], [[a, b], [c2, b], [c2, b + (e - b) * 0.3], [a, b + (e - b) * 0.3]], t);
    // taşıyıcı demirler
    fbox(B.metal, f, u0 + 0.02, u0 + 0.05, y - drop - 0.02, y, 0.02, depth, [0.25, 0.25, 0.25]);
    fbox(B.metal, f, u1 - 0.05, u1 - 0.02, y - drop - 0.02, y, 0.02, depth, [0.25, 0.25, 0.25]);
  };

  for (const f of faces) {
    const base = f.base;
    const top = Math.min(f.top, f.roof);
    const h = top - base;
    if (h < 2.4) continue;
    const outer = isOuterCell(f.c, f.r);
    // süpürgelik
    if (D.skirting) fbox(B.trim, f, -1, 1, base, base + 0.38, 0, 0.03, trimT);
    // duvar bloğuna göre ortak kararlar (kuşak, şerit) — tüm yüzlerde aynı olsun
    const R = rectAt ? rectAt(f.c, f.r) : null;
    if (R && R._d === undefined) {
      R._d = 1;
      R._band = !R.outer && D.band && rnd() < D.band ? 2.85 + rnd() * 0.35 : 0;
      R._stripe = D.stripes && rnd() < 0.4;
    }
    if (R && R._stripe) fbox(B.paint, f, -1, 1, base + 0.38, base + 0.62, 0, 0.012, [0.85, 0.65, 0.05]);
    if (R && R._band && h > R._band + 0.5) fbox(B.trim, f, -1.0, 1.0, base + R._band, base + R._band + 0.16, 0, 0.07, trimT);
    // korkuluk / mazgal (duvar üstü)
    if (D.parapet && f.top === top) {
      for (let k = 0; k < 4; k++) {
        if (rnd() < 0.15) continue;
        const u = -0.75 + k * 0.5;
        fbox(B.trim, f, u - 0.14, u + 0.14, top + 0.06, top + 0.36 + rnd() * 0.06, -0.32, 0.06, trimT);
      }
    }
    // ---- üst kat ----
    let upper = false;
    if (h >= 5 && !outer && rnd() < D.winUp) {
      upper = true;
      const y0 = base + 3.05, y1 = base + 4.3;
      window_(f, y0, y1);
      if (D.balcony && rnd() < D.balcony) {
        const t = [0.95, 0.92, 0.86];
        fbox(B.trim, f, -0.95, 0.95, y0 - 0.32, y0 - 0.16, 0, 0.78, t);
        for (let k = 0; k <= 7; k++) { const u = -0.9 + k * (1.8 / 7); fbox(B.metal, f, u - 0.015, u + 0.015, y0 - 0.16, y0 + 0.62, 0.72, 0.75, [0.12, 0.12, 0.12]); }
        fbox(B.metal, f, -0.92, 0.92, y0 + 0.6, y0 + 0.65, 0.7, 0.77, [0.12, 0.12, 0.12]);
        for (const s of [-1, 1]) fbox(B.metal, f, s * 0.92 - 0.015, s * 0.92 + 0.015, y0 - 0.16, y0 + 0.62, 0.02, 0.77, [0.12, 0.12, 0.12]);
        if (D.flowers) {
          fbox(B.wood, f, -0.7, 0.7, y0 + 0.62, y0 + 0.8, 0.62, 0.84, [0.45, 0.28, 0.18]);
          for (let k = 0; k < 6; k++) {
            const u = -0.6 + k * 0.24;
            B.plant.addIco(P(f, u, y0 + 0.88, 0.73), [0.16, 0.13, 0.13], pick(rnd, [[0.85, 0.15, 0.25], [0.95, 0.5, 0.7], [0.2, 0.5, 0.18], [0.95, 0.85, 0.2], [0.25, 0.55, 0.2]]));
          }
        }
      } else if (D.flowers && rnd() < 0.35) {
        fbox(B.wood, f, -0.5, 0.5, y0 - 0.02, y0 + 0.18, 0.02, 0.26, [0.45, 0.28, 0.18]);
        for (let k = 0; k < 4; k++) B.plant.addIco(P(f, -0.38 + k * 0.25, y0 + 0.26, 0.14), [0.15, 0.12, 0.12], pick(rnd, [[0.85, 0.15, 0.25], [0.2, 0.5, 0.18], [0.95, 0.85, 0.2]]));
      }
      if (D.awning && rnd() < D.awning * 0.4) awning(f, -0.7, 0.7, y1 + 0.35, 0.6, 0.3);
    }
    // ---- zemin kat ----
    const roll = rnd();
    let acc = 0;
    const pickGround = (p) => { acc += p || 0; return roll < acc; };
    if (outer) {
      if (rnd() < 0.06) fquad(B.atlas, f, -0.55, 0.55, base + 1.5, base + 2.2, 0.015, POSTER, [1, 1, 1]);
    } else if (pickGround(D.door)) {
      const dt = doorT();
      fquad(B.atlas, f, -0.55, 0.55, base, base + 2.2, 0.03, DOOR, dt);
      const ft = frameT();
      fbox(B.wood, f, -0.68, -0.55, base, base + 2.32, 0, 0.09, ft);
      fbox(B.wood, f, 0.55, 0.68, base, base + 2.32, 0, 0.09, ft);
      fbox(B.wood, f, -0.68, 0.68, base + 2.2, base + 2.34, 0, 0.09, ft);
      fbox(B.trim, f, -0.75, 0.75, base, base + 0.1, 0, 0.28, trimT);   // eşik
      if (D.awning && rnd() < D.awning) awning(f, -0.95, 0.95, base + 2.95, 1.05, 0.45);
      else if (rnd() < 0.5 && top - base > 3.2) {
        // kapı üstü lamba
        fbox(B.metal, f, -0.04, 0.04, base + 2.62, base + 2.66, 0, 0.32, [0.15, 0.15, 0.15]);
        fbox(B.metal, f, -0.11, 0.11, base + 2.45, base + 2.62, 0.22, 0.42, [0.15, 0.15, 0.15]);
        fbox(B.glow, f, -0.08, 0.08, base + 2.44, base + 2.47, 0.25, 0.39, [1, 1, 1]);
      }
    } else if (pickGround(D.winLow)) {
      window_(f, base + 1.15, base + 2.3, 0.4);
      if (rnd() < 0.6) for (let k = 0; k < 5; k++) { const u = -0.32 + k * 0.16; fbox(B.metal, f, u - 0.012, u + 0.012, base + 1.15, base + 2.3, 0.05, 0.07, [0.1, 0.1, 0.1]); }
    } else if (pickGround(D.ac) && top - base > 3.4) {
      const y = base + 2.5;
      fbox(B.metal, f, -0.42, 0.42, y, y + 0.62, 0, 0.36, [0.86, 0.86, 0.83]);
      fquad(B.atlas, f, -0.42, 0.42, y, y + 0.62, 0.362, AC, [1, 1, 1]);
      fbox(B.metal, f, -0.38, -0.34, y - 0.1, y, 0.02, 0.32, [0.3, 0.3, 0.3]);
      fbox(B.metal, f, 0.34, 0.38, y - 0.1, y, 0.02, 0.32, [0.3, 0.3, 0.3]);
      // gider borusu
      fbox(B.metal, f, 0.3, 0.33, base + 0.3, y, 0.02, 0.05, [0.85, 0.85, 0.85]);
    } else if (pickGround(D.lamp) && top - base > 3.6) {
      const y = base + 3.2;
      fbox(B.metal, f, -0.03, 0.03, y, y + 0.05, 0, 0.45, [0.12, 0.12, 0.12]);
      fbox(B.metal, f, -0.16, 0.16, y - 0.22, y + 0.02, 0.32, 0.56, [0.12, 0.12, 0.12]);
      fbox(B.glow, f, -0.12, 0.12, y - 0.24, y - 0.21, 0.35, 0.53, [1, 1, 1]);
    }
    // yağmur borusu
    if (D.pipe && rnd() < D.pipe && h > 3) {
      const u = rnd() < 0.5 ? -0.85 : 0.85;
      const pt = theme.water ? [0.55, 0.57, 0.6] : [0.45, 0.42, 0.38];
      fbox(B.metal, f, u - 0.06, u + 0.06, base, top - 0.2, 0.03, 0.15, pt);
      fbox(B.metal, f, u - 0.09, u + 0.09, base, base + 0.25, 0.02, 0.2, pt);
      if (theme.water && rnd() < 0.5) fbox(B.metal, f, -1, 1, top - 1.2, top - 1.05, 0.05, 0.2, [0.5, 0.52, 0.55]);   // yatay boru
    }
  }

  // ---------- kiremit çatılar (kasaba) ----------
  if (D.roofTiles) {
    for (const R of rects.walls) {
      if (R.outer || R.w * R.h < 2) continue;
      const x0 = R.c * CELL - 0.45, x1 = (R.c + R.w) * CELL + 0.45, z0 = R.r * CELL - 0.45, z1 = (R.r + R.h) * CELL + 0.45;
      const y = R.hgt + 0.05;
      const alongX = (x1 - x0) >= (z1 - z0);
      const span = alongX ? (z1 - z0) : (x1 - x0);
      const rise = Math.min(2.4, span * 0.28);
      const rf = B.roof, gt = [1, 1, 1];
      if (alongX) {
        const zm = (z0 + z1) / 2;
        rf.quadW([[x0, y, z1], [x1, y, z1], [x1, y + rise, zm], [x0, y + rise, zm]], gt);
        rf.quadW([[x1, y, z0], [x0, y, z0], [x0, y + rise, zm], [x1, y + rise, zm]], gt);
        for (const x of [x0 + 0.45, x1 - 0.45]) B.trim.tri([[x, y, z0 + 0.45], [x, y, z1 - 0.45], [x, y + rise * ((span - 0.9) / span), zm]], trimT);
        B.trim.tint = [0.55, 0.3, 0.2]; B.trim.box(x0, y + rise - 0.08, zm - 0.12, x1, y + rise + 0.1, zm + 0.12);
      } else {
        const xm = (x0 + x1) / 2;
        rf.quadW([[x1, y, z1], [x1, y, z0], [xm, y + rise, z0], [xm, y + rise, z1]], gt);
        rf.quadW([[x0, y, z0], [x0, y, z1], [xm, y + rise, z1], [xm, y + rise, z0]], gt);
        for (const z of [z0 + 0.45, z1 - 0.45]) B.trim.tri([[x0 + 0.45, y, z], [x1 - 0.45, y, z], [xm, y + rise * ((span - 0.9) / span), z]], trimT);
        B.trim.tint = [0.55, 0.3, 0.2]; B.trim.box(xm - 0.12, y + rise - 0.08, z0, xm + 0.12, y + rise + 0.1, z1);
      }
    }
  }

  // ---------- sokak üstü teller ve çamaşırlar ----------
  const spans = [];
  for (const f of faces) {
    if (f.top < 5.5 || f.roof < 20) continue;
    let k = 1;
    while (k <= 7 && open(f.c + f.nx * k, f.r + f.nz * k)) k++;
    if (k < 2 || k > 7) continue;
    const oc = f.c + f.nx * k, or = f.r + f.nz * k;
    if (at(oc, or) !== '#') continue;
    spans.push({ f, k, otop: wallTop(oc, or) });
  }
  const wire = (a, b, sag, list) => {
    const pts = [];
    for (let i = 0; i <= 10; i++) {
      const t = i / 10;
      pts.push(new THREE.Vector3(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - sag * 4 * t * (1 - t), a[2] + (b[2] - a[2]) * t));
    }
    const curve = new THREE.CatmullRomCurve3(pts);
    B.metal.addGeometry(new THREE.TubeGeometry(curve, 12, 0.016, 3, false), null, [0.06, 0.06, 0.06]);
    if (list) list.push(curve);
    return curve;
  };
  const shuffled = spans.sort(() => rnd() - 0.5);
  let nW = 0, nL = 0;
  for (const s of shuffled) {
    const { f, k } = s;
    const span = k * CELL;
    if (nW < (D.wires || 0)) {
      nW++;
      const y = Math.min(f.top, s.otop) - 0.5 - rnd() * 0.8;
      const u = (rnd() - 0.5) * 1.4;
      wire(P(f, u, y, 0), P(f, u + (rnd() - 0.5) * 1.2, y - 0.3 + rnd() * 0.6, span), 0.25 + span * 0.06);
    } else if (nL < (D.laundry || 0) && Math.min(f.top, s.otop) > 5) {
      nL++;
      const y = 3.9 + rnd() * 0.6;
      const u = (rnd() - 0.5) * 1.2;
      const curve = wire(P(f, u, y, 0), P(f, u, y, span), 0.15 + span * 0.03);
      const dirx = f.nx, dirz = f.nz;
      for (let t = 0.12; t < 0.88; t += 0.1 + rnd() * 0.12) {
        const p = curve.getPoint(t);
        const w = 0.32 + rnd() * 0.3, hh = 0.4 + rnd() * 0.45;
        const ax = dirx * w / 2, az = dirz * w / 2;
        const [a, b, c2, e] = CLOTH;
        B.atlas.quadUV([[p.x - ax, p.y - hh, p.z - az], [p.x + ax, p.y - hh, p.z + az], [p.x + ax, p.y, p.z + az], [p.x - ax, p.y, p.z - az]], [dirz, 0, -dirx],
          [[a + 0.01, b + 0.08], [a + 0.1, b + 0.08], [a + 0.1, e - 0.02], [a + 0.01, e - 0.02]], clothT());
      }
    }
    if (nW >= (D.wires || 0) && nL >= (D.laundry || 0)) break;
  }
  return { faces };
}

// ---------- ızgara nesneleri ----------
// konteyner sırası: x0,z0 -> x1,z1 (dünya), levels: 1 veya 2
export function container(B, x0, z0, x1, z1, levels, rnd, tints) {
  const alongX = (x1 - x0) >= (z1 - z0);
  for (let L = 0; L < levels; L++) {
    const y0 = L * 2.6, y1 = y0 + 2.58;
    const t = jit(rnd, pick(rnd, tints), 0.06);
    const C = B.container;
    C.tint = t; C.box(x0 + 0.04, y0, z0 + 0.04, x1 - 0.04, y1, z1 - 0.04);
    // köşe direkleri ve kirişler
    const ft = mul(t, 0.62), M = B.metal;
    const e = 0.1;
    for (const [px, pz] of [[x0, z0], [x1 - e, z0], [x0, z1 - e], [x1 - e, z1 - e]]) { M.tint = ft; M.box(px + 0.02, y0, pz + 0.02, px + e, y1 + 0.02, pz + e); }
    M.tint = ft;
    if (alongX) {
      for (const pz of [z0 + 0.02, z1 - e]) { M.box(x0, y1 - 0.1, pz, x1, y1 + 0.02, pz + e - 0.02); M.box(x0, y0, pz, x1, y0 + 0.14, pz + e - 0.02); }
      // kapı tarafı (x1 ucu): kilit çubukları
      for (let k = 0; k < 4; k++) { const z = z0 + 0.35 + k * ((z1 - z0 - 0.7) / 3); M.tint = [0.3, 0.3, 0.3]; M.box(x1 - 0.04, y0 + 0.15, z - 0.02, x1 + 0.01, y1 - 0.15, z + 0.02); }
    } else {
      for (const px of [x0 + 0.02, x1 - e]) { M.box(px, y1 - 0.1, z0, px + e - 0.02, y1 + 0.02, z1); M.box(px, y0, z0, px + e - 0.02, y0 + 0.14, z1); }
      for (let k = 0; k < 4; k++) { const x = x0 + 0.35 + k * ((x1 - x0 - 0.7) / 3); M.tint = [0.3, 0.3, 0.3]; M.box(x - 0.02, y0 + 0.15, z1 - 0.04, x + 0.02, y1 - 0.15, z1 + 0.01); }
    }
  }
}

// araç (otomobil / kamyonet), merkez (cx,cz), uzun eksen açısı ang
export function vehicle(B, cx, cz, ang, len, rnd, tints, van = false) {
  const m = new THREE.Matrix4();
  const place = (geo, x, y, z, rx = 0, rz = 0) => {
    m.makeRotationY(ang).multiply(new THREE.Matrix4().makeTranslation(x, y, z)).multiply(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, 0, rz)));
    m.premultiply(new THREE.Matrix4().makeTranslation(cx, 0, cz));
    return m.clone();
  };
  const t = jit(rnd, pick(rnd, tints), 0.05);
  const W = 1.78, L = len, hl = L / 2;
  const box = (Bd, w, h, l, x, y, z, tint) => Bd.addGeometry(new THREE.BoxGeometry(l, h, w), place(null, x, y, z), tint);
  // gövde
  box(B.paint, W, 0.62, L, 0, 0.62, 0, t);
  if (van) {
    box(B.paint, W - 0.04, 0.95, L * 0.72, -L * 0.12, 1.4, 0, t);
    box(B.paint, W - 0.12, 0.5, 0.05, hl * 0.52, 1.32, 0, [0.05, 0.06, 0.07]);         // ön cam
    for (const s of [-1, 1]) box(B.paint, 0.02, 0.42, L * 0.2, hl * 0.32, 1.42, s * (W / 2 - 0.01), [0.05, 0.06, 0.07]);
  } else {
    box(B.paint, W - 0.14, 0.5, L * 0.46, -L * 0.06, 1.18, 0, t);                         // kabin
    box(B.paint, W - 0.2, 0.42, 0.04, L * 0.18, 1.16, 0, [0.05, 0.06, 0.07]);            // ön cam
    box(B.paint, W - 0.2, 0.38, 0.04, -L * 0.3, 1.16, 0, [0.05, 0.06, 0.07]);            // arka cam
    for (const s of [-1, 1]) box(B.paint, 0.02, 0.34, L * 0.4, -L * 0.06, 1.18, s * (W / 2 - 0.07), [0.05, 0.06, 0.07]);
  }
  // tamponlar, farlar
  for (const s of [-1, 1]) box(B.metal, W + 0.02, 0.16, 0.12, s * (hl + 0.02), 0.42, 0, [0.12, 0.12, 0.12]);
  for (const z of [-0.6, 0.6]) { box(B.glow, 0.26, 0.1, 0.03, hl + 0.005, 0.72, z, [1, 1, 1]); box(B.paint, 0.26, 0.1, 0.03, -hl - 0.005, 0.72, z, [0.6, 0.05, 0.04]); }
  // tekerlekler
  const wheel = new THREE.CylinderGeometry(0.34, 0.34, 0.24, 14);
  for (const x of [hl - 0.75, -hl + 0.75]) for (const s of [-1, 1]) B.metal.addGeometry(wheel, place(null, x, 0.34, s * (W / 2 - 0.06), Math.PI / 2), [0.07, 0.07, 0.07]);
}

export function palm(B, x, z, rnd) {
  const h = 5.4 + rnd() * 2.2;
  const la = rnd() * Math.PI * 2, lean = 0.5 + rnd() * 1.0;
  const segs = 7;
  const pt = t => [x + Math.cos(la) * lean * t * t, h * t, z + Math.sin(la) * lean * t * t];
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
  for (let i = 0; i < segs; i++) {
    const a = pt(i / segs), b = pt((i + 1) / segs);
    const d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    const len = d.length();
    const r0 = 0.24 - i * 0.012, r1 = 0.24 - (i + 1) * 0.012;
    const g = new THREE.CylinderGeometry(r1, r0 + 0.02, len * 1.02, 8, 1, true);
    q.setFromUnitVectors(up, d.normalize());
    m.compose(new THREE.Vector3((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2), q, new THREE.Vector3(1, 1, 1));
    B.wood.addGeometry(g, m, [0.62, 0.52, 0.4]);
  }
  const top = pt(1);
  const n = 10 + (rnd() * 4 | 0);
  for (let i = 0; i < n; i++) {
    const yaw = i / n * Math.PI * 2 + rnd() * 0.3;
    const L = 2.4 + rnd() * 0.9, wdt = 0.55 + rnd() * 0.2;
    let pitch = 0.45 + rnd() * 0.25;
    let p = new THREE.Vector3(...top);
    const dir = new THREE.Vector3(Math.cos(yaw), 0, Math.sin(yaw));
    const side = new THREE.Vector3(-dir.z, 0, dir.x).multiplyScalar(wdt / 2);
    const tint = jit(rnd, [0.9, 1, 0.85], 0.12);
    for (let s = 0; s < 3; s++) {
      const step = dir.clone().multiplyScalar(Math.cos(pitch) * L / 3).add(new THREE.Vector3(0, Math.sin(pitch) * L / 3, 0));
      const q2 = p.clone().add(step);
      const sw = side.clone().multiplyScalar(s === 2 ? 0.75 : 1);
      const u0 = s / 3, u1 = (s + 1) / 3;
      B.frond.quadUV([
        [p.x - side.x, p.y, p.z - side.z], [q2.x - sw.x, q2.y, q2.z - sw.z], [q2.x + sw.x, q2.y, q2.z + sw.z], [p.x + side.x, p.y, p.z + side.z],
      ], [0, 1, 0], [[u0, 0], [u1, 0], [u1, 1], [u0, 1]], tint);
      p = q2; pitch -= 0.55 + rnd() * 0.15;
    }
  }
  // hurma salkımı
  for (let i = 0; i < 3; i++) B.plant.addIco([top[0] + (rnd() - 0.5) * 0.4, top[1] - 0.3, top[2] + (rnd() - 0.5) * 0.4], [0.22, 0.3, 0.22], [0.5, 0.32, 0.12]);
}

export function cypress(B, x, z, rnd) {
  const h = 6 + rnd() * 2.5;
  B.wood.addGeometry(new THREE.CylinderGeometry(0.1, 0.14, 1.2, 6), new THREE.Matrix4().makeTranslation(x, 0.6, z), [0.45, 0.35, 0.25]);
  const g = jit(rnd, [0.2, 0.32, 0.16], 0.1);
  B.plant.addIco([x, 0.9 + (h - 0.9) * 0.42, z], [0.85, (h - 0.9) * 0.48, 0.85], g, 2);
  B.plant.addIco([x, h - 0.9, z], [0.5, 1.1, 0.5], mul(g, 1.08), 1);
  B.leaf.addIco([x, 0.9 + (h - 0.9) * 0.45, z], [1.0, (h - 0.9) * 0.52, 1.0], mul(g, 1.4), 1);
}

export function fountain(B, cx, cz) {
  const T = (x, y, z) => new THREE.Matrix4().makeTranslation(x, y, z);
  const st = [1.15, 1.08, 0.98];
  B.trim.addGeometry(new THREE.CylinderGeometry(1.95, 2.05, 0.8, 12), T(cx, 0.4, cz), st);
  B.trim.addGeometry(new THREE.CylinderGeometry(2.08, 2.08, 0.12, 12), T(cx, 0.82, cz), mul(st, 1.05));
  B.paint.addGeometry(new THREE.CylinderGeometry(1.8, 1.8, 0.05, 20), T(cx, 0.72, cz), [0.12, 0.3, 0.33]);
  B.trim.addGeometry(new THREE.CylinderGeometry(0.22, 0.32, 1.6, 10), T(cx, 1.3, cz), st);
  B.trim.addGeometry(new THREE.CylinderGeometry(0.85, 0.28, 0.3, 14), T(cx, 2.1, cz), st);
  B.paint.addGeometry(new THREE.CylinderGeometry(0.75, 0.75, 0.04, 16), T(cx, 2.22, cz), [0.12, 0.3, 0.33]);
  B.trim.addGeometry(new THREE.CylinderGeometry(0.08, 0.12, 0.6, 8), T(cx, 2.5, cz), st);
}

export function sandbags(B, x0, z0, rnd) {
  // hücre (2x2 m) içinde 4 sıra torba
  for (let L = 0; L < 4; L++) {
    const y = 0.13 + L * 0.24;
    for (let row = 0; row < 3; row++) for (let k = 0; k < 3; k++) {
      const off = (L % 2) * 0.28;
      const x = x0 + 0.38 + k * 0.62 + off * (row % 2 ? 1 : -1) * 0.5;
      const z = z0 + 0.42 + row * 0.58;
      if (x > x0 + 1.75) continue;
      B.trim.addIco([x, y, z], [0.33, 0.14, 0.24], jit(rnd, [0.72, 0.62, 0.45], 0.1), 1);
    }
  }
}

// ---------- özel yapılar ----------
export function crane(B, x, z, rnd) {
  const Y = [0.9, 0.62, 0.08], R = [0.72, 0.12, 0.08];
  const pt = (B2, x0, y0, z0, x1, y1, z1, t) => { B2.tint = t; B2.box(Math.min(x0, x1), Math.min(y0, y1), Math.min(z0, z1), Math.max(x0, x1), Math.max(y0, y1), Math.max(z0, z1)); };
  const H = 30, hw = 6, hd = 7;
  for (const dx of [-hw, hw]) for (const dz of [-hd, hd]) pt(B.paint, x + dx - 0.5, -1, z + dz - 0.5, x + dx + 0.5, H, z + dz + 0.5, Y);
  for (const dz of [-hd, hd]) { pt(B.paint, x - hw, H - 1.2, z + dz - 0.5, x + hw, H, z + dz + 0.5, Y); pt(B.paint, x - hw, 12, z + dz - 0.4, x + hw, 12.8, z + dz + 0.4, Y); }
  for (const dx of [-hw, hw]) pt(B.paint, x + dx - 0.5, H - 1.2, z - hd, x + dx + 0.5, H, z + hd, Y);
  // çaprazlar
  for (const dz of [-hd, hd]) for (let k = 0; k < 4; k++) {
    const y0 = 1 + k * 7;
    const g = new THREE.BoxGeometry(0.3, 9.2, 0.3);
    const m = new THREE.Matrix4().makeRotationZ(k % 2 ? 0.7 : -0.7).premultiply(new THREE.Matrix4().makeTranslation(x, y0 + 3.5, z + dz));
    B.paint.addGeometry(g, m, Y);
  }
  // bom (denize ve karaya uzanan)
  pt(B.paint, x - 26, H + 1, z - 1.2, x + 46, H + 2.6, z + 1.2, Y);
  pt(B.paint, x - 3, H, z - 3, x + 3, H + 6, z + 3, R);              // makine dairesi
  pt(B.paint, x - 0.5, H + 6, z - 0.5, x + 0.5, H + 14, z + 0.5, Y); // kule
  // gergi halatları
  for (const tx of [x - 24, x + 44]) {
    const curve = new THREE.LineCurve3(new THREE.Vector3(x, H + 14, z), new THREE.Vector3(tx, H + 2.6, z));
    B.metal.addGeometry(new THREE.TubeGeometry(curve, 2, 0.12, 4, false), null, [0.15, 0.15, 0.15]);
  }
  // spreader (konteyner tutucu) ve kablo
  pt(B.metal, x + 14, H - 9, z - 0.05, x + 14.1, H + 1, z + 0.05, [0.1, 0.1, 0.1]);
  pt(B.paint, x + 11, H - 9.6, z - 1.3, x + 17, H - 9, z + 1.3, Y);
  pt(B.paint, x - 3.5, H + 2.6, z - 1.6, x + 1, H + 4.6, z + 1.6, [0.95, 0.95, 0.92]);  // kabin
}

export function ship(B, x, z, ang, rnd, tints) {
  const g = new THREE.Group();
  const L = 90, Wd = 14;
  const m = new THREE.Matrix4();
  const add = (Bd, sx, sy, sz, px, py, pz, t) => {
    m.makeRotationY(ang).multiply(new THREE.Matrix4().makeTranslation(px, py, pz)).premultiply(new THREE.Matrix4().makeTranslation(x, 0, z));
    Bd.addGeometry(new THREE.BoxGeometry(sx, sy, sz), m.clone(), t);
  };
  add(B.paint, L, 7, Wd, 0, 2, 0, [0.12, 0.12, 0.14]);
  add(B.paint, L, 1.6, Wd + 0.1, 0, -0.8, 0, [0.55, 0.1, 0.08]);
  add(B.paint, 12, 6, Wd - 2, L / 2 + 4, 2.5, 0, [0.12, 0.12, 0.14]);
  add(B.paint, 10, 12, Wd - 1, -L / 2 + 6, 11, 0, [0.92, 0.92, 0.9]);
  add(B.paint, 3, 6, 3, -L / 2 + 6, 20, 0, [0.85, 0.2, 0.1]);
  for (let i = 0; i < 9; i++) for (let j = 0; j < 4; j++) {
    const lv = 1 + (rnd() * 3 | 0);
    for (let k = 0; k < lv; k++) add(B.container, 6, 2.5, 2.4, -L / 2 + 18 + i * 6.6, 5.5 + 1.3 + k * 2.6, -4.2 + j * 2.8, jit(rnd, pick(rnd, tints), 0.06));
  }
  return g;
}

export function tower(B, x0, z0, x1, z1, base, h, wallB) {
  const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
  wallB.tint = [1.28, 1.22, 1.1];
  wallB.box(x0, base, z0, x1, h, z1);
  B.trim.tint = [0.9, 0.84, 0.72];
  B.trim.box(x0 - 0.15, h - 4.2, z0 - 0.15, x1 + 0.15, h - 3.9, z1 + 0.15);
  B.trim.box(x0 - 0.2, h, z0 - 0.2, x1 + 0.2, h + 0.3, z1 + 0.2);
  // çan açıklıkları
  const w = Math.min(x1 - x0, z1 - z0) * 0.32;
  const dark = [0.04, 0.04, 0.04];
  const q = (pts, n) => B.paint.quadUV(pts, n, [[0, 0], [1, 0], [1, 1], [0, 1]], dark);
  const y0 = h - 3.4, y1 = h - 0.8;
  q([[cx - w, y0, z1 + 0.01], [cx + w, y0, z1 + 0.01], [cx + w, y1, z1 + 0.01], [cx - w, y1, z1 + 0.01]], [0, 0, 1]);
  q([[cx + w, y0, z0 - 0.01], [cx - w, y0, z0 - 0.01], [cx - w, y1, z0 - 0.01], [cx + w, y1, z0 - 0.01]], [0, 0, -1]);
  q([[x1 + 0.01, y0, cz + w], [x1 + 0.01, y0, cz - w], [x1 + 0.01, y1, cz - w], [x1 + 0.01, y1, cz + w]], [1, 0, 0]);
  q([[x0 - 0.01, y0, cz - w], [x0 - 0.01, y0, cz + w], [x0 - 0.01, y1, cz + w], [x0 - 0.01, y1, cz - w]], [-1, 0, 0]);
  // piramit çatı
  const roof = new THREE.ConeGeometry((x1 - x0) * 0.78, 4.2, 4, 1);
  B.roof.addGeometry(roof, new THREE.Matrix4().makeRotationY(Math.PI / 4).premultiply(new THREE.Matrix4().makeTranslation(cx, h + 0.3 + 2.1, cz)), [1, 1, 1]);
  B.metal.addGeometry(new THREE.CylinderGeometry(0.05, 0.05, 1.6, 4), new THREE.Matrix4().makeTranslation(cx, h + 5, cz), [0.2, 0.2, 0.2]);
  B.metal.addGeometry(new THREE.BoxGeometry(0.7, 0.07, 0.07), new THREE.Matrix4().makeTranslation(cx, h + 5.3, cz), [0.2, 0.2, 0.2]);
}

// ---------- uzak manzara (harita dışı) ----------
export function skyline(B, kind, W, H, rnd, theme, wallBs) {
  const SX = W * CELL, SZ = H * CELL;
  const ring = [];
  const pad = 2;
  // haritayı çevreleyen bant içinde bloklar
  for (let i = 0; i < 70; i++) {
    const side = (rnd() * 4) | 0;
    const d = pad + rnd() * 34;
    let x, z;
    if (side === 0) { x = -d; z = rnd() * (SZ + 60) - 30; }
    if (side === 1) { x = SX + d; z = rnd() * (SZ + 60) - 30; }
    if (side === 2) { z = -d; x = rnd() * (SX + 60) - 30; }
    if (side === 3) { z = SZ + d; x = rnd() * (SX + 60) - 30; }
    ring.push({ x, z, side });
  }
  for (const p of ring) {
    if (theme.water && p.side === 1) continue;  // doğu deniz
    const w = 6 + rnd() * 10, dpt = 6 + rnd() * 10;
    // kutu tamamen harita dışında kalsın
    const ex = kind === 'harbor' ? 6 : Math.max(w, dpt) / 2 + 0.5;
    if (p.side === 0) p.x -= ex; if (p.side === 1) p.x += ex; if (p.side === 2) p.z -= ex; if (p.side === 3) p.z += ex;
    if (kind === 'harbor') {
      if (p.x > SX - 12) continue;   // deniz tarafında yığın olmasın
      // konteyner yığınları
      const lv = 1 + (rnd() * 4 | 0);
      const alongX = rnd() < 0.5;
      // zemine oturtan koyu taban (gölge yerine)
      const bx = alongX ? 6 : 2.4, bz = alongX ? 2.4 : 6;
      B.paint.tint = [0.16, 0.16, 0.17];
      B.paint.quadUV([[p.x - 0.6, 0.01, p.z + bz + 0.6], [p.x + bx + 0.6, 0.01, p.z + bz + 0.6], [p.x + bx + 0.6, 0.01, p.z - 0.6], [p.x - 0.6, 0.01, p.z - 0.6]], [0, 1, 0], [[0, 0], [1, 0], [1, 1], [0, 1]], [0.16, 0.16, 0.17]);
      for (let k = 0; k < lv; k++) {
        const t = jit(rnd, pick(rnd, theme.containerTints), 0.06);
        B.skyCont.tint = t;
        if (alongX) B.skyCont.box(p.x, k * 2.6, p.z, p.x + 6, k * 2.6 + 2.58, p.z + 2.4);
        else B.skyCont.box(p.x, k * 2.6, p.z, p.x + 2.4, k * 2.6 + 2.58, p.z + 6);
      }
      continue;
    }
    const h = (kind === 'town' ? 7 : 5) + rnd() * 9;
    const wb = pick(rnd, wallBs);
    wb.b.tint = wb.tints ? pick(rnd, wb.tints) : (wb.color || [1, 1, 1]);
    wb.b.box(p.x - w / 2, -0.5, p.z - dpt / 2, p.x + w / 2, h, p.z + dpt / 2);
    if (kind === 'town') {
      const x0 = p.x - w / 2 - 0.4, x1 = p.x + w / 2 + 0.4, z0 = p.z - dpt / 2 - 0.4, z1 = p.z + dpt / 2 + 0.4, zm = p.z, rise = Math.min(3, dpt * 0.3);
      B.skyRoof.quadW([[x0, h, z1], [x1, h, z1], [x1, h + rise, zm], [x0, h + rise, zm]], [1, 1, 1]);
      B.skyRoof.quadW([[x1, h, z0], [x0, h, z0], [x0, h + rise, zm], [x1, h + rise, zm]], [1, 1, 1]);
    } else if (rnd() < 0.35) {
      // kubbe
      B.skyDome.addGeometry(new THREE.SphereGeometry(Math.min(w, dpt) * 0.35, 14, 7, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.Matrix4().makeTranslation(p.x, h, p.z), [0.92, 0.88, 0.8]);
    }
  }
}
