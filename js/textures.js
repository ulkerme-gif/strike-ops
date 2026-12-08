// Prosedürel dokular — hiçbir resim dosyası gerektirmez.
import * as THREE from 'three';
import { PERF, shrinkTexture } from './perf.js';

export function rng(seed) {
  let s = seed >>> 0;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}

function cv(w, h = w) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return c;
}

function tex(c, { srgb = true, repeat = true } = {}) {
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = PERF.aniso;
  t.needsUpdate = true;
  return t;
}

function grain(ctx, w, h, r, amt) {
  const img = ctx.getImageData(0, 0, w, h);
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    const n = (r() - 0.5) * amt;
    d[i] += n; d[i + 1] += n; d[i + 2] += n;
  }
  ctx.putImageData(img, 0, 0);
}

function blotches(ctx, w, h, r, n, colors, alpha, size) {
  for (let i = 0; i < n; i++) {
    ctx.globalAlpha = alpha * (0.4 + r() * 0.6);
    ctx.fillStyle = colors[(r() * colors.length) | 0];
    const x = r() * w, y = r() * h, rx = size * (0.3 + r()), ry = size * (0.3 + r());
    for (const ox of [-w, 0, w]) for (const oy of [-h, 0, h]) {
      ctx.beginPath();
      ctx.ellipse(x + ox, y + oy, rx, ry, r() * 3, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.globalAlpha = 1;
}

// Yükseklik görüntüsünden normal haritası (Sobel). Işık-gölge kabartmayı çok daha gerçekçi gösterir.
export function normalFromCanvas(src, strength = 2, repeat = true) {
  const W = src.width, H = src.height;
  const sd = src.getContext('2d').getImageData(0, 0, W, H).data;
  const h = new Float32Array(W * H);
  for (let i = 0; i < W * H; i++) h[i] = (sd[i * 4] * 0.3 + sd[i * 4 + 1] * 0.59 + sd[i * 4 + 2] * 0.11) / 255;
  const c = cv(W, H), x = c.getContext('2d'), img = x.createImageData(W, H), d = img.data;
  const at = (u, v) => h[((v + H) % H) * W + ((u + W) % W)];
  for (let v = 0; v < H; v++) for (let u = 0; u < W; u++) {
    const dx = (at(u + 1, v - 1) + 2 * at(u + 1, v) + at(u + 1, v + 1)) - (at(u - 1, v - 1) + 2 * at(u - 1, v) + at(u - 1, v + 1));
    const dy = (at(u - 1, v + 1) + 2 * at(u, v + 1) + at(u + 1, v + 1)) - (at(u - 1, v - 1) + 2 * at(u, v - 1) + at(u + 1, v - 1));
    let nx = -dx * strength, ny = dy * strength, nz = 1;
    const l = Math.hypot(nx, ny, nz); nx /= l; ny /= l; nz /= l;
    const i = (v * W + u) * 4;
    d[i] = (nx * 0.5 + 0.5) * 255; d[i + 1] = (ny * 0.5 + 0.5) * 255; d[i + 2] = (nz * 0.5 + 0.5) * 255; d[i + 3] = 255;
  }
  x.putImageData(img, 0, 0);
  return tex(c, { srgb: false, repeat });
}

export function sandTexture() {
  const S = 512, c = cv(S), x = c.getContext('2d'), r = rng(11);
  x.fillStyle = '#c9a877'; x.fillRect(0, 0, S, S);
  blotches(x, S, S, r, 90, ['#bf9c69', '#d4b585', '#b8965f', '#cfae7c'], 0.35, 60);
  blotches(x, S, S, r, 400, ['#a5865a', '#dcc196', '#9a7b52'], 0.3, 4);
  for (let i = 0; i < 260; i++) {
    x.fillStyle = r() < 0.5 ? 'rgba(90,70,45,0.5)' : 'rgba(240,225,190,0.5)';
    x.fillRect(r() * S, r() * S, 1 + r() * 2, 1 + r() * 2);
  }
  grain(x, S, S, r, 22);
  // kum dalgaları + taneler için yükseklik
  const hc = cv(S), hx = hc.getContext('2d');
  hx.fillStyle = '#808080'; hx.fillRect(0, 0, S, S);
  for (let i = 0; i < 26; i++) {
    hx.strokeStyle = `rgba(${r() < 0.5 ? '255,255,255' : '0,0,0'},0.18)`; hx.lineWidth = 6 + r() * 10;
    hx.beginPath(); const y0 = r() * S;
    for (let xx = -20; xx <= S + 20; xx += 16) hx.lineTo(xx, y0 + Math.sin(xx / 60 + i) * 12);
    hx.stroke();
  }
  blotches(hx, S, S, r, 500, ['#ffffff', '#000000', '#999999'], 0.25, 3);
  return { map: tex(c), normal: normalFromCanvas(hc, 1.6) };
}

function stoneBlocks(seed, base, mortar, rows, perRow, plaster) {
  const S = 512, c = cv(S), x = c.getContext('2d'), r = rng(seed);
  const b = cv(S), bx = b.getContext('2d');
  x.fillStyle = mortar; x.fillRect(0, 0, S, S);
  bx.fillStyle = '#3a3a3a'; bx.fillRect(0, 0, S, S);
  const rh = S / rows, bw = S / perRow;
  for (let row = 0; row < rows; row++) {
    const off = (row % 2) * bw * 0.5;
    for (let i = -1; i <= perRow; i++) {
      const x0 = i * bw + off + 2, y0 = row * rh + 2, w = bw - 4, h = rh - 4;
      const v = (r() - 0.5) * 26;
      const [R, G, B] = base;
      x.fillStyle = `rgb(${R + v},${G + v * 0.9},${B + v * 0.8})`;
      x.fillRect(x0, y0, w, h);
      x.fillStyle = 'rgba(255,245,220,0.18)'; x.fillRect(x0, y0, w, 3);
      x.fillStyle = 'rgba(60,40,20,0.22)'; x.fillRect(x0, y0 + h - 4, w, 4);
      const g = 150 + r() * 60 | 0;
      bx.fillStyle = `rgb(${g},${g},${g})`; bx.fillRect(x0, y0, w, h);
    }
  }
  blotches(x, S, S, r, 120, ['#8d7350', '#e2cfa8', '#a38660'], 0.12, 18);
  if (plaster) {
    // sıva: blokların çoğunu kapat, bazı yerlerde tuğla görünsün
    const p = cv(S), px = p.getContext('2d');
    px.fillStyle = '#dcc7a0'; px.fillRect(0, 0, S, S);
    blotches(px, S, S, r, 60, ['#d2bb92', '#e6d5b2', '#cdb58b'], 0.5, 70);
    px.globalCompositeOperation = 'destination-out';
    for (let i = 0; i < 5; i++) {
      px.beginPath();
      const cx = r() * S, cy = r() * S, rr = 30 + r() * 60;
      for (let a = 0; a < Math.PI * 2; a += 0.4) {
        const rad = rr * (0.6 + r() * 0.5);
        px.lineTo(cx + Math.cos(a) * rad, cy + Math.sin(a) * rad);
      }
      px.fill();
    }
    x.drawImage(p, 0, 0);
    bx.drawImage(p, 0, 0); // sıva blokların üstünde (kabartma için)
  }
  // çatlaklar
  x.strokeStyle = 'rgba(70,50,30,0.35)'; x.lineWidth = 1;
  for (let i = 0; i < 14; i++) {
    let px0 = r() * S, py0 = r() * S;
    x.beginPath(); x.moveTo(px0, py0);
    for (let k = 0; k < 6; k++) { px0 += (r() - 0.5) * 30; py0 += r() * 20; x.lineTo(px0, py0); }
    x.stroke();
  }
  grain(x, S, S, r, 18);
  return { map: tex(c), bump: tex(b, { srgb: false }), normal: normalFromCanvas(b, plaster ? 2.2 : 3.2) };
}

export function wallTextures() {
  return {
    blocks: stoneBlocks(21, [212, 184, 140], '#9c8461', 8, 4, false),
    plaster: stoneBlocks(37, [196, 160, 118], '#8f7552', 10, 5, true),
  };
}

export function crateTexture() {
  const S = 256, c = cv(S), x = c.getContext('2d'), r = rng(5);
  const b = cv(S), bx = b.getContext('2d');
  x.fillStyle = '#8a673b'; x.fillRect(0, 0, S, S);
  bx.fillStyle = '#777'; bx.fillRect(0, 0, S, S);
  for (let i = 0; i < 8; i++) {
    const v = (r() - 0.5) * 30;
    x.fillStyle = `rgb(${138 + v},${103 + v},${59 + v * 0.6})`;
    x.fillRect(0, i * 32 + 1, S, 30);
    x.fillStyle = 'rgba(40,25,10,0.6)'; x.fillRect(0, i * 32, S, 2);
    bx.fillStyle = '#222'; bx.fillRect(0, i * 32, S, 2);
    for (let k = 0; k < 12; k++) {
      x.fillStyle = 'rgba(70,45,20,0.25)';
      x.fillRect(r() * S, i * 32 + r() * 30, 20 + r() * 60, 1);
    }
  }
  const frame = (fx, fy, fw, fh) => {
    x.fillStyle = '#6b4c27'; x.fillRect(fx, fy, fw, fh);
    x.fillStyle = 'rgba(255,230,180,0.15)'; x.fillRect(fx, fy, fw, 2);
    x.fillStyle = 'rgba(30,15,5,0.5)'; x.fillRect(fx, fy + fh - 2, fw, 2);
    bx.fillStyle = '#ddd'; bx.fillRect(fx, fy, fw, fh);
  };
  frame(0, 0, S, 24); frame(0, S - 24, S, 24); frame(0, 0, 24, S); frame(S - 24, 0, 24, S);
  x.save(); bx.save();
  x.translate(S / 2, S / 2); x.rotate(Math.PI / 4); x.fillStyle = '#6b4c27'; x.fillRect(-S * 0.7, -12, S * 1.4, 24);
  bx.translate(S / 2, S / 2); bx.rotate(Math.PI / 4); bx.fillStyle = '#ddd'; bx.fillRect(-S * 0.7, -12, S * 1.4, 24);
  x.restore(); bx.restore();
  x.fillStyle = '#3a3a3a';
  for (const [nx, ny] of [[12, 12], [S - 12, 12], [12, S - 12], [S - 12, S - 12]]) { x.beginPath(); x.arc(nx, ny, 3, 0, 7); x.fill(); }
  grain(x, S, S, r, 16);
  return { map: tex(c, { repeat: false }), bump: tex(b, { srgb: false, repeat: false }), normal: normalFromCanvas(b, 3, false) };
}

export function tileTexture() {
  const S = 512, c = cv(S), x = c.getContext('2d'), r = rng(77);
  x.fillStyle = '#8e7a5c'; x.fillRect(0, 0, S, S);
  const n = 8, t = S / n;
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
    const v = (r() - 0.5) * 24;
    x.fillStyle = `rgb(${190 + v},${170 + v},${135 + v * 0.8})`;
    x.fillRect(i * t + 2, j * t + 2, t - 4, t - 4);
    if (r() < 0.15) { x.fillStyle = 'rgba(80,60,40,0.25)'; x.fillRect(i * t + 2, j * t + 2, t - 4, t - 4); }
  }
  blotches(x, S, S, r, 60, ['#7d6a4e', '#d8c6a0'], 0.12, 30);
  grain(x, S, S, r, 14);
  const hc = cv(S), hx = hc.getContext('2d');
  hx.fillStyle = '#202020'; hx.fillRect(0, 0, S, S);
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { const v = 200 + (r() - 0.5) * 30 | 0; hx.fillStyle = `rgb(${v},${v},${v})`; hx.fillRect(i * t + 3, j * t + 3, t - 6, t - 6); }
  blotches(hx, S, S, r, 300, ['#ffffff', '#000000'], 0.12, 3);
  return { map: tex(c), normal: normalFromCanvas(hc, 2.5) };
}

export function concreteTexture() {
  const S = 256, c = cv(S), x = c.getContext('2d'), r = rng(91);
  x.fillStyle = '#b5a17f'; x.fillRect(0, 0, S, S);
  blotches(x, S, S, r, 80, ['#a28d6b', '#c9b793', '#8f7b5c'], 0.25, 22);
  x.fillStyle = 'rgba(80,60,40,0.35)'; x.fillRect(0, 0, S, 3);
  grain(x, S, S, r, 20);
  return { map: tex(c), normal: normalFromCanvas(c, 1.2) };
}

export function metalTexture(color = '#8a2d1e') {
  const S = 256, c = cv(S), x = c.getContext('2d'), r = rng(3);
  x.fillStyle = color; x.fillRect(0, 0, S, S);
  blotches(x, S, S, r, 50, ['#5a3a22', '#704530', '#3d2a1c'], 0.35, 14);
  for (const y of [S * 0.2, S * 0.5, S * 0.8]) {
    x.fillStyle = 'rgba(0,0,0,0.35)'; x.fillRect(0, y - 4, S, 8);
    x.fillStyle = 'rgba(255,255,255,0.12)'; x.fillRect(0, y - 4, S, 2);
  }
  grain(x, S, S, r, 20);
  return tex(c);
}

export function signTexture(text, color = '#c0392b', arrow = '') {
  const S = 256, c = cv(S), x = c.getContext('2d');
  x.clearRect(0, 0, S, S);
  x.fillStyle = color;
  x.shadowColor = color; x.shadowBlur = 6;
  x.font = `900 ${text.length > 2 ? 70 : 150}px Impact, "Arial Black", sans-serif`;
  x.textAlign = 'center'; x.textBaseline = 'middle';
  x.globalAlpha = 0.85;
  x.fillText(text, S / 2, arrow ? S * 0.4 : S / 2);
  if (arrow) {
    x.font = `900 90px "Arial Black", sans-serif`;
    x.fillText(arrow, S / 2, S * 0.8);
  }
  // sprey efekti: rastgele delikler
  const r = rng(text.length * 13 + 7);
  x.globalCompositeOperation = 'destination-out';
  for (let i = 0; i < 400; i++) { x.globalAlpha = r() * 0.5; x.fillRect(r() * S, r() * S, 2, 2); }
  return tex(c, { repeat: false });
}

export function bulletHoleTexture() {
  const S = 64, c = cv(S), x = c.getContext('2d');
  const g = x.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
  g.addColorStop(0, 'rgba(10,8,6,1)');
  g.addColorStop(0.25, 'rgba(25,20,15,0.95)');
  g.addColorStop(0.45, 'rgba(70,55,40,0.6)');
  g.addColorStop(1, 'rgba(70,55,40,0)');
  x.fillStyle = g; x.fillRect(0, 0, S, S);
  return tex(c, { repeat: false });
}

export function softTexture(inner = 'rgba(255,255,255,1)', outer = 'rgba(255,255,255,0)') {
  const S = 64, c = cv(S), x = c.getContext('2d');
  const g = x.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
  g.addColorStop(0, inner); g.addColorStop(1, outer);
  x.fillStyle = g; x.fillRect(0, 0, S, S);
  return tex(c, { repeat: false });
}

export function smokeTexture() {
  const S = 128, c = cv(S), x = c.getContext('2d'), r = rng(8);
  for (let i = 0; i < 30; i++) {
    const px = S / 2 + (r() - 0.5) * S * 0.45, py = S / 2 + (r() - 0.5) * S * 0.45, rad = S * (0.15 + r() * 0.25);
    const g = x.createRadialGradient(px, py, 0, px, py, rad);
    g.addColorStop(0, 'rgba(255,255,255,0.22)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = g; x.fillRect(0, 0, S, S);
  }
  return tex(c, { repeat: false });
}

export function flashTexture() {
  const S = 128, c = cv(S), x = c.getContext('2d');
  x.translate(S / 2, S / 2);
  const g = x.createRadialGradient(0, 0, 0, 0, 0, S / 2);
  g.addColorStop(0, 'rgba(255,255,230,1)');
  g.addColorStop(0.2, 'rgba(255,220,120,0.9)');
  g.addColorStop(0.5, 'rgba(255,140,40,0.35)');
  g.addColorStop(1, 'rgba(255,100,0,0)');
  x.fillStyle = g;
  for (let i = 0; i < 6; i++) {
    x.rotate(Math.PI / 3);
    x.beginPath(); x.moveTo(0, -6); x.lineTo(S * 0.5, 0); x.lineTo(0, 6); x.fill();
  }
  x.beginPath(); x.arc(0, 0, S * 0.22, 0, 7); x.fill();
  return tex(c, { repeat: false });
}

// Alev dili (molotof yangını, fitil)
let _flame = null;
export function flameTexture() {
  if (_flame) return _flame;
  const W = 64, H = 128, c = cv(W, H), x = c.getContext('2d');
  // damla biçimli alev: altta geniş ve parlak, yukarı doğru incelen
  for (let i = 0; i < 3; i++) {
    const k = 1 - i * 0.28;
    const g = x.createRadialGradient(W / 2, H * 0.78, 2, W / 2, H * 0.7, H * 0.55 * k);
    g.addColorStop(0, i === 2 ? 'rgba(255,250,220,1)' : 'rgba(255,230,140,0.9)');
    g.addColorStop(0.35, 'rgba(255,150,40,0.75)');
    g.addColorStop(0.7, 'rgba(220,60,10,0.25)');
    g.addColorStop(1, 'rgba(160,20,0,0)');
    x.fillStyle = g;
    x.beginPath();
    x.moveTo(W / 2, H * (0.05 + i * 0.12));
    x.bezierCurveTo(W * (0.95 - i * 0.12), H * 0.45, W * (0.92 - i * 0.1), H * 0.95, W / 2, H * 0.97);
    x.bezierCurveTo(W * (0.08 + i * 0.1), H * 0.95, W * (0.05 + i * 0.12), H * 0.45, W / 2, H * (0.05 + i * 0.12));
    x.fill();
  }
  return (_flame = tex(c, { repeat: false }));
}

// Yanık izi (zemindeki kararmış daire)
let _scorch = null;
export function scorchTexture() {
  if (_scorch) return _scorch;
  const S = 256, c = cv(S), x = c.getContext('2d');
  const R = rng(91);
  for (let i = 0; i < 60; i++) {
    const a = R() * 6.28, r = Math.pow(R(), 0.7) * S * 0.36, s = S * (0.05 + R() * 0.12);
    const px = S / 2 + Math.cos(a) * r, py = S / 2 + Math.sin(a) * r;
    const g = x.createRadialGradient(px, py, 0, px, py, s);
    g.addColorStop(0, 'rgba(12,10,8,0.55)'); g.addColorStop(1, 'rgba(12,10,8,0)');
    x.fillStyle = g; x.beginPath(); x.arc(px, py, s, 0, 7); x.fill();
  }
  const g = x.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S * 0.48);
  g.addColorStop(0, 'rgba(8,6,5,0.75)'); g.addColorStop(0.6, 'rgba(15,12,10,0.45)'); g.addColorStop(1, 'rgba(20,16,12,0)');
  x.fillStyle = g; x.fillRect(0, 0, S, S);
  return (_scorch = tex(c, { repeat: false }));
}

// ---------- Fotogerçekçi harita dokuları (textures/ klasörü) ----------
// Dosyalar yoksa harita prosedürel dokularla açılır.
const MAP_SETS = ['ground', 'stone', 'plaster', 'concrete', 'site', 'plat', 'planks', 'crate'];
export const MAPTEX = {};
export async function loadMapTextures(onProgress) {
  const loader = new THREE.TextureLoader();
  const kinds = ['col', 'nrm', 'rgh'];
  const total = MAP_SETS.length * kinds.length;
  let done = 0;
  await Promise.all(MAP_SETS.flatMap(k => kinds.map(async kind => {
    try {
      const t = await loader.loadAsync(`textures/${k}_${kind}.jpg`);
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.anisotropy = PERF.aniso;
      if (kind !== 'col') shrinkTexture(t, PERF.mapNrm);
      if (kind === 'col') t.colorSpace = THREE.SRGBColorSpace;
      (MAPTEX[k] ||= {})[kind] = t;
    } catch (e) { console.warn('Doku yüklenemedi:', k, kind); }
    finally { onProgress && onProgress(++done / total); }
  })));
  for (const k of MAP_SETS) if (MAPTEX[k] && !(MAPTEX[k].col && MAPTEX[k].nrm)) delete MAPTEX[k];
}

// Büyük düz yüzeylerde dokunun tekrar ettiği belli olmasın: aynı doku iki farklı ölçekte
// karıştırılır ve çok düşük frekanslı bir örnekle renk dalgalanması eklenir.
export function antiTile(mat, strength = 1) {
  if (PERF.lite) {
    // hafif mod: dokunun kendisi + çok düşük frekanslı tek örnekle renk dalgalanması (2 okuma)
    mat.onBeforeCompile = sh => {
      sh.uniforms.atK = { value: strength };
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform float atK;')
        .replace('#include <map_fragment>', `
#ifdef USE_MAP
  vec4 tex = texture2D( map, vMapUv );
  float nA = dot( texture2D( map, vMapUv * 0.0313 ).rgb, vec3( 0.333 ) );
  tex.rgb *= 1.0 + clamp( ( nA - 0.5 ) * 3.0, -1.0, 1.0 ) * 0.09 * atK;
  diffuseColor *= tex;
#endif`);
    };
    mat.customProgramCacheKey = () => 'antitileL' + strength;
    return;
  }
  mat.onBeforeCompile = sh => {
    sh.uniforms.atK = { value: strength };
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float atK;')
      .replace('#include <map_fragment>', `
#ifdef USE_MAP
  vec4 tA = texture2D( map, vMapUv );
  vec4 tB = texture2D( map, vMapUv * 0.371 + vec2( 0.137, 0.719 ) );
  float nA = dot( texture2D( map, vMapUv * 0.0313 ).rgb, vec3( 0.333 ) );
  float nB = dot( texture2D( map, vMapUv * 0.0171 + vec2( 0.5, 0.25 ) ).rgb, vec3( 0.333 ) );
  float nd = ( nA - nB ) * 6.0;
  vec4 tex = mix( tA, tB, smoothstep( -0.35, 0.35, nd ) );
  tex.rgb *= 1.0 + clamp( nd, -1.0, 1.0 ) * 0.09 * atK;
  diffuseColor *= tex;
#endif`);
  };
  mat.customProgramCacheKey = () => 'antitile' + strength;
}

// ---------- Harita süsleri için prosedürel dokular ----------
const _cache = {};
const once = (k, f) => _cache[k] || (_cache[k] = f());

// Oluklu konteyner sacı (gri tonlu; renk köşe rengiyle verilir)
export function corrugatedTexture() {
  return once('corr', () => {
    const W = 256, c = cv(W), x = c.getContext('2d'), r = rng(77);
    const h = cv(W), hx = h.getContext('2d');
    for (let i = 0; i < W; i++) {
      const v = 0.5 + 0.5 * Math.sin(i / W * Math.PI * 2 * 16);
      const g = Math.round(150 + v * 70);
      x.fillStyle = `rgb(${g},${g},${g})`; x.fillRect(i, 0, 1, W);
      const hv = Math.round(v * 255); hx.fillStyle = `rgb(${hv},${hv},${hv})`; hx.fillRect(i, 0, 1, W);
    }
    blotches(x, W, W, r, 40, ['#6b4a2e', '#4a3a2a', '#2f2f2f'], 0.12, 18);   // pas / kir
    x.globalAlpha = 0.35; x.fillStyle = '#5a3d22';
    for (let i = 0; i < 30; i++) { const px = r() * W; x.fillRect(px, W * 0.75 + r() * W * 0.25, 2 + r() * 3, 10 + r() * 40); }
    x.globalAlpha = 1;
    grain(x, W, W, r, 18);
    return { map: tex(c), normal: normalFromCanvas(h, 3) };
  });
}

// Kiremit çatı
export function roofTileTexture() {
  return once('roof', () => {
    const W = 256, c = cv(W), x = c.getContext('2d'), r = rng(31);
    const h = cv(W), hx = h.getContext('2d');
    x.fillStyle = '#9c4a2c'; x.fillRect(0, 0, W, W);
    hx.fillStyle = '#000'; hx.fillRect(0, 0, W, W);
    const rows = 8, cols = 8, rh = W / rows, cw = W / cols;
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
      const ox = (j % 2) * cw / 2;
      const cx0 = i * cw + ox;
      const tone = 0.8 + r() * 0.4;
      for (const dx of [-W, 0]) {
        const gx = x.createLinearGradient(cx0 + dx, 0, cx0 + dx + cw, 0);
        gx.addColorStop(0, `rgb(${110 * tone | 0},${48 * tone | 0},${30 * tone | 0})`);
        gx.addColorStop(0.5, `rgb(${190 * tone | 0},${96 * tone | 0},${60 * tone | 0})`);
        gx.addColorStop(1, `rgb(${110 * tone | 0},${48 * tone | 0},${30 * tone | 0})`);
        x.fillStyle = gx; x.fillRect(cx0 + dx, j * rh, cw - 1, rh - 2);
        const gh = hx.createLinearGradient(cx0 + dx, 0, cx0 + dx + cw, 0);
        gh.addColorStop(0, '#202020'); gh.addColorStop(0.5, '#f0f0f0'); gh.addColorStop(1, '#202020');
        hx.fillStyle = gh; hx.fillRect(cx0 + dx, j * rh, cw - 1, rh - 2);
      }
      x.fillStyle = 'rgba(30,15,8,0.55)'; x.fillRect(cx0, j * rh + rh - 3, cw, 3);
    }
    blotches(x, W, W, r, 30, ['#5a5a40', '#3a2a1a', '#c9b48a'], 0.12, 14);
    grain(x, W, W, r, 14);
    return { map: tex(c), normal: normalFromCanvas(h, 2.2) };
  });
}

// Tente / çamaşır kumaşı (beyaz şeritli; renk köşe rengiyle)
export function clothTexture() {
  return once('cloth', () => {
    const W = 128, c = cv(W), x = c.getContext('2d'), r = rng(5);
    x.fillStyle = '#ffffff'; x.fillRect(0, 0, W, W);
    x.fillStyle = '#d8d8d8';
    for (let i = 0; i < 8; i += 2) x.fillRect(i * W / 8, 0, W / 8, W);
    // saçak
    for (let i = 0; i < W; i += 8) { x.beginPath(); x.moveTo(i, W - 10); x.lineTo(i + 8, W - 10); x.lineTo(i + 4, W); x.fill(); }
    grain(x, W, W, r, 16);
    return tex(c);
  });
}

// Pencere: çerçeve + kayıtlar + koyu cam (çerçeve rengi köşe rengiyle değişir)
export function windowTexture() {
  return once('win', () => {
    const W = 128, Hh = 160, c = cv(W, Hh), x = c.getContext('2d'), r = rng(9);
    x.fillStyle = '#e8e0d0'; x.fillRect(0, 0, W, Hh);
    const g = x.createLinearGradient(0, 0, W, Hh);
    g.addColorStop(0, '#3c4a58'); g.addColorStop(0.45, '#1b232c'); g.addColorStop(0.55, '#2c3846'); g.addColorStop(1, '#10151b');
    x.fillStyle = g; x.fillRect(10, 10, W - 20, Hh - 20);
    x.fillStyle = 'rgba(255,255,255,0.08)';
    x.beginPath(); x.moveTo(14, Hh - 20); x.lineTo(W - 40, 14); x.lineTo(W - 20, 14); x.lineTo(30, Hh - 14); x.fill();
    x.fillStyle = '#e8e0d0'; x.fillRect(W / 2 - 4, 10, 8, Hh - 20); x.fillRect(10, Hh * 0.42, W - 20, 7);
    x.strokeStyle = 'rgba(0,0,0,0.35)'; x.lineWidth = 2; x.strokeRect(10, 10, W - 20, Hh - 20);
    grain(x, W, Hh, r, 10);
    return tex(c, { repeat: false });
  });
}

// Panjur (ahşap lambalar)
export function shutterTexture() {
  return once('shut', () => {
    const W = 64, Hh = 160, c = cv(W, Hh), x = c.getContext('2d'), r = rng(12);
    x.fillStyle = '#d8d8d8'; x.fillRect(0, 0, W, Hh);
    for (let y = 8; y < Hh - 8; y += 8) {
      const g = x.createLinearGradient(0, y, 0, y + 8);
      g.addColorStop(0, '#f4f4f4'); g.addColorStop(1, '#8a8a8a');
      x.fillStyle = g; x.fillRect(6, y, W - 12, 7);
    }
    x.strokeStyle = '#777'; x.lineWidth = 3; x.strokeRect(3, 3, W - 6, Hh - 6);
    grain(x, W, Hh, r, 20);
    return tex(c, { repeat: false });
  });
}

// Ahşap kapı
export function doorTexture() {
  return once('door', () => {
    const W = 128, Hh = 256, c = cv(W, Hh), x = c.getContext('2d'), r = rng(21);
    x.fillStyle = '#c9c0b0'; x.fillRect(0, 0, W, Hh);
    for (let i = 0; i < 6; i++) {
      x.fillStyle = `rgb(${200 + r() * 30 | 0},${190 + r() * 30 | 0},${175 + r() * 30 | 0})`;
      x.fillRect(8 + i * 19, 8, 18, Hh - 16);
      x.fillStyle = 'rgba(0,0,0,0.25)'; x.fillRect(8 + i * 19 + 17, 8, 1, Hh - 16);
    }
    x.fillStyle = 'rgba(0,0,0,0.3)'; x.fillRect(8, 60, W - 16, 6); x.fillRect(8, Hh - 70, W - 16, 6);
    x.fillStyle = '#3a3a3a'; x.beginPath(); x.arc(W - 24, Hh / 2 + 8, 5, 0, Math.PI * 2); x.fill();
    x.strokeStyle = '#555'; x.lineWidth = 6; x.strokeRect(3, 3, W - 6, Hh - 3);
    grain(x, W, Hh, r, 26);
    return tex(c, { repeat: false });
  });
}

// Klima dış ünitesi
export function acTexture() {
  return once('ac', () => {
    const W = 128, c = cv(W, 96), x = c.getContext('2d'), r = rng(3);
    x.fillStyle = '#d9d9d4'; x.fillRect(0, 0, W, 96);
    x.fillStyle = '#5a5d60'; x.beginPath(); x.arc(84, 48, 34, 0, Math.PI * 2); x.fill();
    x.strokeStyle = '#2a2d30'; x.lineWidth = 2;
    for (let k = 6; k < 34; k += 5) { x.beginPath(); x.arc(84, 48, k, 0, Math.PI * 2); x.stroke(); }
    for (let i = 0; i < 6; i++) { x.fillRect(8, 12 + i * 12, 34, 4); }
    grain(x, W, 96, r, 14);
    return tex(c, { repeat: false });
  });
}

// Palmiye yaprağı / ağaç yaprak kümesi (alfa kanallı)
export function frondTexture() {
  return once('frond', () => {
    const W = 256, Hh = 64, c = cv(W, Hh), x = c.getContext('2d'), r = rng(44);
    x.clearRect(0, 0, W, Hh);
    x.strokeStyle = '#4c5a26'; x.lineWidth = 3;
    x.beginPath(); x.moveTo(0, Hh / 2); x.lineTo(W, Hh / 2); x.stroke();
    for (let i = 4; i < W - 4; i += 4) {
      const t = i / W, len = (Hh / 2 - 2) * Math.sin(t * Math.PI) * (0.8 + r() * 0.25);
      const g = 80 + r() * 50;
      x.strokeStyle = `rgb(${g * 0.6 | 0},${g | 0},${g * 0.35 | 0})`; x.lineWidth = 2.2;
      for (const s of [-1, 1]) { x.beginPath(); x.moveTo(i, Hh / 2); x.lineTo(i + 10, Hh / 2 + s * len); x.stroke(); }
    }
    const t = tex(c, { repeat: false });
    return t;
  });
}
export function leafTexture() {
  return once('leaf', () => {
    const W = 128, c = cv(W), x = c.getContext('2d'), r = rng(8);
    x.clearRect(0, 0, W, W);
    for (let i = 0; i < 260; i++) {
      const a = r() * Math.PI * 2, d = Math.sqrt(r()) * W * 0.44;
      const px = W / 2 + Math.cos(a) * d, py = W / 2 + Math.sin(a) * d;
      const g = 70 + r() * 70;
      x.fillStyle = `rgb(${g * 0.55 | 0},${g | 0},${g * 0.4 | 0})`;
      x.beginPath(); x.ellipse(px, py, 5 + r() * 3, 2.5 + r() * 2, r() * 3, 0, Math.PI * 2); x.fill();
    }
    return tex(c, { repeat: false });
  });
}

// Su yüzeyi normali (döşenebilir dalgalar)
export function waterNormal() {
  return once('water', () => {
    const W = 256, h = cv(W), x = h.getContext('2d'), r = rng(101);
    x.fillStyle = '#808080'; x.fillRect(0, 0, W, W);
    blotches(x, W, W, r, 160, ['#ffffff', '#000000'], 0.08, 22);
    blotches(x, W, W, r, 300, ['#ffffff', '#000000'], 0.06, 7);
    const t = normalFromCanvas(h, 1.6);
    return t;
  });
}
