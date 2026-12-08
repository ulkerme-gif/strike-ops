// ============================================================
//  PERFORMANS — tablet / düşük grafik için hafif mod
//  lite = true iken:
//   • sahnede nokta ışığı yok (namlu ve yangın ışığı yerine sadece parlak efekt)
//   • zemin/duvar dokusunda ucuz "tekrar gizleme" (4 yerine 2 doku okuması)
//   • silah dokuları 512, karakter dokuları 1024 piksele küçültülür (bellek ve pil)
//   • sis ve yangın efektinde daha az, daha büyük parça
//  Ayrıca main.js: kare hızı sınırı (60 / 30), otomatik çözünürlük, menüde 30 FPS.
// ============================================================

export const PERF = {
  lite: false,
  weaponTex: 1024,   // silah dokularının en büyük kenarı (px)
  charTex: 2048,     // karakter dokuları
  mapNrm: 1024,      // harita normal dokuları
  aniso: 8,
};

export function setLite(on) {
  PERF.lite = on;
  PERF.weaponTex = on ? 512 : 1024;
  PERF.charTex = on ? 1024 : 2048;
  PERF.mapNrm = on ? 512 : 1024;
  PERF.aniso = on ? 4 : 8;
}

// Dokuyu küçült (yüklendikten sonra, GPU'ya gönderilmeden önce). Bellekte büyük görüntü tutulmaz.
export function shrinkTexture(tex, max) {
  const img = tex && tex.image;
  if (!img || !img.width || Math.max(img.width, img.height) <= max) return;
  const k = max / Math.max(img.width, img.height);
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(img.width * k)); c.height = Math.max(1, Math.round(img.height * k));
  const x = c.getContext('2d');
  x.imageSmoothingQuality = 'high';
  x.drawImage(img, 0, 0, c.width, c.height);
  if (typeof img.close === 'function') img.close(); // ImageBitmap belleğini hemen bırak
  tex.image = c;
  tex.needsUpdate = true;
}

const TEX_KEYS = ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap', 'emissiveMap', 'alphaMap'];
// Bir modeldeki tüm dokuları küçült (aynı doku bir kez işlenir)
export function shrinkObjectTextures(root, max) {
  const seen = new Set();
  root.traverse(o => {
    if (!o.isMesh) return;
    for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
      for (const k of TEX_KEYS) {
        const t = m && m[k];
        if (t && !seen.has(t)) { seen.add(t); shrinkTexture(t, max); if (PERF.lite) t.anisotropy = Math.min(t.anisotropy || 1, 4); }
      }
    }
  });
}

// Modeldeki dokular (önceden GPU'ya yüklemek için)
export function collectTextures(root, out = new Set()) {
  root.traverse(o => {
    const mats = o.material ? (Array.isArray(o.material) ? o.material : [o.material]) : [];
    for (const m of mats) for (const k of TEX_KEYS) if (m[k]) out.add(m[k]);
  });
  return out;
}
