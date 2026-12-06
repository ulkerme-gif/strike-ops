// Prosedürel dokular — hiçbir resim dosyası gerektirmez.
import * as THREE from 'three';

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
  t.anisotropy = 8;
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
      t.anisotropy = 8;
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
