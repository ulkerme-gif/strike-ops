// Harita temaları: malzemeler, gökyüzü/ışık ve süs yoğunlukları.
// tex: textures/ klasöründeki doku seti (stone, plaster, concrete, site, plat, ground, planks)
// color / tints: dokuyla çarpılan renk (1'den büyük değerler açar)
export const THEMES = {
  // ---------- çöl (de_kumtepe) ----------
  desert: {
    walls: [
      { tex: 'stone', w: 0.55, uv: 2.4, color: [1.55, 1.45, 1.35] },
      { tex: 'plaster', w: 0.45, uv: 3.6, color: [1.12, 1.06, 0.98] },
    ],
    outer: { tex: 'concrete', uv: 4.5, color: [1.0, 0.86, 0.66] },
    wallH: { outer: 9, min: 6.2, steps: 3, step: 0.9 },
    lip: { tex: 'concrete', color: [0.72, 0.65, 0.53] },
    ground: { tex: 'ground', tile: 4.5, color: [1.12, 1.0, 0.8] },
    site: { tex: 'site', uv: 3.5, color: [0.85, 0.8, 0.72] },
    plat: { tex: 'plat', uv: 2.6, color: [0.93, 0.89, 0.8] },
    low: { tex: 'plaster', color: [1.1, 1.03, 0.92] },
    trim: { tex: 'plaster', color: [0.78, 0.7, 0.6] },
    roof: 'planks',
    tree: 'palm',
    decor: {
      winUp: 0.4, winLow: 0.12, door: 0.13, shutter: 0.15, awning: 0.4, band: 0.45, lamp: 0.05, ac: 0.08, pipe: 0.05,
      balcony: 0, wires: 8, laundry: 2, parapet: true, roofTiles: false, skirting: true,
      frameTints: [[0.62, 0.48, 0.34], [0.5, 0.38, 0.28], [0.85, 0.82, 0.75]],
      shutterTints: [[0.55, 0.42, 0.3], [0.3, 0.45, 0.55]],
      clothTints: [[0.78, 0.25, 0.17], [0.2, 0.45, 0.62], [0.88, 0.72, 0.32], [0.36, 0.56, 0.3], [0.85, 0.82, 0.75]],
      doorTints: [[0.55, 0.38, 0.24], [0.32, 0.45, 0.52], [0.6, 0.25, 0.18]],
    },
    carTints: [[0.78, 0.74, 0.64], [0.6, 0.16, 0.1], [0.22, 0.32, 0.46], [0.88, 0.88, 0.85], [0.3, 0.32, 0.26]],
    sky: {
      horizon: [0.93, 0.85, 0.70], zenith: [0.36, 0.58, 0.85], sunDir: [-0.45, 0.75, 0.35],
      sunColor: 0xfff0d6, sunI: 2.9, hemiSky: 0xcfe0ff, hemiGround: 0xb3936a, hemiI: 0.75,
      fog: 0xe3d2b0, fogNear: 60, fogFar: 260, envGround: 0xa88a60, envI: 0.55, below: [0.75, 0.65, 0.5],
    },
    skyline: 'desert',
    radar: { floor: '#8d7b5a', site: '#a8785a', prop: '#4e4130', plat: '#b3a17a', water: '#2f5566' },
  },

  // ---------- liman (de_liman) ----------
  harbor: {
    walls: [
      { tex: 'concrete', w: 0.65, uv: 4.5, color: [0.95, 0.94, 0.92] },
      { tex: 'plaster', w: 0.35, uv: 3.6, color: [0.78, 0.84, 0.9] },
    ],
    outer: { tex: 'concrete', uv: 4.5, color: [0.82, 0.82, 0.82] },
    wallH: { outer: 9, min: 6.4, steps: 3, step: 0.9 },
    lip: { tex: 'concrete', color: [0.55, 0.56, 0.58] },
    ground: { tex: 'site', tile: 4, color: [1.05, 1.04, 1.02] },
    site: { tex: 'plat', uv: 3, color: [0.86, 0.88, 0.9] },
    plat: { tex: 'concrete', uv: 3, color: [0.8, 0.8, 0.8] },
    low: { tex: 'concrete', color: [0.85, 0.85, 0.85] },
    trim: { tex: 'concrete', color: [0.6, 0.6, 0.62] },
    roof: 'corr',
    tree: 'palm',
    decor: {
      winUp: 0.25, winLow: 0.05, door: 0.1, shutter: 0, awning: 0, band: 0, lamp: 0.12, ac: 0.14, pipe: 0.22,
      balcony: 0, wires: 3, laundry: 0, parapet: false, roofTiles: false, skirting: true, stripes: true,
      frameTints: [[0.55, 0.6, 0.65], [0.4, 0.45, 0.5]],
      shutterTints: [], clothTints: [[0.85, 0.55, 0.12]],
      doorTints: [[0.45, 0.52, 0.6], [0.6, 0.6, 0.6], [0.7, 0.45, 0.15]],
    },
    containerTints: [[0.62, 0.12, 0.08], [0.1, 0.28, 0.52], [0.14, 0.42, 0.24], [0.86, 0.46, 0.1], [0.5, 0.52, 0.54], [0.82, 0.82, 0.8], [0.5, 0.32, 0.16], [0.08, 0.45, 0.48]],
    carTints: [[0.86, 0.6, 0.1], [0.8, 0.8, 0.78], [0.2, 0.3, 0.45]],
    water: true,
    sky: {
      horizon: [0.80, 0.84, 0.88], zenith: [0.40, 0.54, 0.72], sunDir: [0.5, 0.6, -0.4],
      sunColor: 0xffe4c4, sunI: 2.5, hemiSky: 0xd4dfec, hemiGround: 0x6f7276, hemiI: 0.95,
      fog: 0xc6d0d9, fogNear: 70, fogFar: 340, envGround: 0x56616b, envI: 0.65, below: [0.45, 0.52, 0.58],
    },
    skyline: 'harbor',
    radar: { floor: '#7d8288', site: '#9a8a6a', prop: '#3a3f45', plat: '#a0a4a8', water: '#2c4f63' },
  },

  // ---------- Akdeniz kasabası (de_kasaba) ----------
  town: {
    walls: [
      { tex: 'plaster', w: 1, uv: 3.6, tints: [[1.5, 1.45, 1.34], [1.5, 1.3, 0.98], [1.45, 1.18, 0.92], [1.42, 1.16, 1.08], [1.28, 1.34, 1.32], [1.52, 1.4, 1.15]] },
    ],
    outer: { tex: 'plaster', uv: 3.6, color: [1.18, 1.08, 0.94] },
    wallH: { outer: 9, min: 6.4, steps: 4, step: 0.8 },
    lip: { tex: 'plaster', color: [0.95, 0.9, 0.82] },
    ground: { tex: 'stone', tile: 2.6, color: [1.25, 1.18, 1.08] },
    outerGround: { tex: 'ground', color: [1.0, 0.92, 0.75] },
    site: { tex: 'site', uv: 3.5, color: [0.95, 0.88, 0.78] },
    plat: { tex: 'stone', uv: 2.2, color: [1.3, 1.22, 1.1] },
    low: { tex: 'plaster', color: [1.25, 1.18, 1.05] },
    trim: { tex: 'concrete', color: [0.95, 0.88, 0.76] },
    roof: 'plaster',
    tree: 'cypress',
    decor: {
      winUp: 0.5, winLow: 0.14, door: 0.17, shutter: 0.85, awning: 0.18, band: 0.35, lamp: 0.07, ac: 0.03, pipe: 0.04,
      balcony: 0.2, wires: 5, laundry: 7, parapet: false, roofTiles: true, skirting: true, flowers: true,
      frameTints: [[0.92, 0.9, 0.84], [0.62, 0.45, 0.3]],
      shutterTints: [[0.22, 0.45, 0.3], [0.18, 0.34, 0.56], [0.55, 0.24, 0.14], [0.32, 0.5, 0.55], [0.7, 0.6, 0.3]],
      clothTints: [[0.9, 0.9, 0.88], [0.75, 0.25, 0.2], [0.25, 0.4, 0.7], [0.92, 0.78, 0.3], [0.5, 0.7, 0.45]],
      doorTints: [[0.45, 0.3, 0.18], [0.22, 0.38, 0.3], [0.2, 0.32, 0.5], [0.55, 0.22, 0.14]],
    },
    carTints: [[0.85, 0.82, 0.72], [0.25, 0.4, 0.6], [0.6, 0.2, 0.12]],
    sky: {
      horizon: [0.98, 0.80, 0.62], zenith: [0.38, 0.54, 0.80], sunDir: [-0.62, 0.52, -0.42],
      sunColor: 0xffd4a4, sunI: 2.7, hemiSky: 0xd6dfff, hemiGround: 0xa07a5a, hemiI: 0.85,
      fog: 0xe9d2b6, fogNear: 60, fogFar: 260, envGround: 0x9c7c5c, envI: 0.6, below: [0.75, 0.62, 0.5],
    },
    skyline: 'town',
    radar: { floor: '#9a8a78', site: '#b08060', prop: '#4a3a30', plat: '#b8a890', water: '#2f5566' },
  },
};
