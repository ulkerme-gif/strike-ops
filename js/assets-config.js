// ============================================================
//  3D MODELLER VE SESLER
//  Silahlar /models/weapons klasöründeki .glb dosyalarından yüklenir.
//  Bu GLB'ler hazırlanırken yönleri ve ölçekleri düzeltildi:
//  namlu -Z yönünde, yukarı +Y, gerçek boyutlarında (metre), merkezleri orijinde.
//  Bir dosya silinirse veya yüklenemezse oyun o silah için kodla çizilen modeli kullanır.
//
//  hands.r = sağ el (kabza), hands.l = sol el (el kundağı), muzzle = namlu ağzı  [x, y, z] metre
// ============================================================

export const ASSETS = {
  weapons: {
    ak47:   { url: 'models/weapons/ak47.glb',   hands: { r: [0, -0.03, 0.18],   l: [0, 0.042, -0.14] },  muzzle: [0, 0.062, -0.44] },
    // M4A1-S: M4 modeli + susturucu
    m4a1:   { url: 'models/weapons/m4a1.glb',   hands: { r: [0, -0.035, 0.15],  l: [0, 0.035, -0.17] },  muzzle: [0, 0.065, -0.42], silencer: [0.019, 0.17] },
    // M4A4 için Zbroyar Z-15 (AR-15 ailesi) modeli kullanıldı
    m4a4:   { url: 'models/weapons/m4a4.glb',   hands: { r: [0, -0.01, 0.12],   l: [0, 0.042, -0.2] },   muzzle: [0, 0.072, -0.43] },
    galil:  { url: 'models/weapons/galil.glb',  hands: { r: [0, -0.03, 0.21],   l: [0, 0.04, -0.1] },    muzzle: [0, 0.05, -0.478] },
    famas:  { url: 'models/weapons/famas.glb',  hands: { r: [0, -0.03, 0.048],  l: [0, -0.04, -0.185] }, muzzle: [0, 0.045, -0.378] },
    // XM1014 için Benelli M4 Super 90 modeli (gerçekte XM1014 = Benelli M4)
    xm1014: { url: 'models/weapons/xm1014.glb', hands: { r: [0, -0.035, 0.184], l: [0, 0.03, -0.14] },   muzzle: [0, 0.065, -0.49] },
    mac10:  { url: 'models/weapons/mac10.glb',  hands: { r: [0, 0.075, -0.015], l: [0, 0.105, -0.125] }, muzzle: [0, 0.154, -0.25] },
    awp:    { url: 'models/weapons/awp.glb',    hands: { r: [0, -0.035, 0.285], l: [0, -0.015, -0.09] }, muzzle: [0, 0.038, -0.60] },
    mp9:    { url: 'models/weapons/mp9.glb',    hands: { r: [0, -0.01, 0.025],  l: [0, -0.025, -0.098] }, muzzle: [0, 0.06, -0.31] },
    deagle: { url: 'models/weapons/deagle.glb', hands: { r: [0, -0.02, 0.07],   l: [-0.022, -0.03, 0.06] }, muzzle: [0, 0.055, -0.133] },
    glock:  { url: 'models/weapons/glock.glb',  hands: { r: [0, -0.015, 0.055], l: [-0.02, -0.025, 0.045] }, muzzle: [0, 0.05, -0.093] },
    tec9:   { url: 'models/weapons/tec9.glb',   hands: { r: [0, 0.02, 0.095],   l: [-0.02, 0.008, 0.085] }, muzzle: [0, 0.092, -0.148] },
    fiveseven: { url: 'models/weapons/fiveseven.glb', hands: { r: [0, -0.005, 0.065], l: [-0.02, -0.015, 0.055] }, muzzle: [0, 0.05, -0.103] },
    // USP-S için ayrı model gelmedi: Glock modeli + susturucu kullanılıyor
    usp:    { url: 'models/weapons/glock.glb',  hands: { r: [0, -0.015, 0.055], l: [-0.02, -0.025, 0.045] }, muzzle: [0, 0.05, -0.093], silencer: true },
    knife:  { url: 'models/weapons/knife.glb',  hands: { r: [0, -0.008, 0.025] }, muzzle: [0, -0.02, -0.1] },
    he:     { url: 'models/weapons/he.glb',     hands: { r: [0, -0.01, 0] },  muzzle: [0, 0.05, 0] },
    flash:  { url: 'models/weapons/flash.glb',  hands: { r: [0, -0.01, 0] },  muzzle: [0, 0.06, 0] },
    smoke:  { url: 'models/weapons/smoke.glb',  hands: { r: [0, -0.01, 0] },  muzzle: [0, 0.07, 0] },
    molotov: { url: 'models/weapons/molotov.glb', hands: { r: [0, -0.035, 0] }, muzzle: [0, 0.112, 0.004], wick: true, vm: [0.015, -0.05, 0] },
    // Yangın bombası için ayrı model gelmedi: sis bombası modeli kırmızıya boyanıyor
    incgrenade: { url: 'models/weapons/smoke.glb', hands: { r: [0, -0.01, 0] }, muzzle: [0, 0.07, 0], tint: [0.42, 0.11, 0.07] },
    c4:     { url: 'models/weapons/c4.glb',     hands: { r: [0.1, -0.02, 0.03], l: [-0.1, -0.02, 0.03] }, muzzle: [0, 0, -0.06] },
  },

  // Karakter modelleri (iskeletli .glb + atlas dokuları). Boşsa kodla çizilen askerler kullanılır.
  //  T  = SK_Military_Survivalist (Unreal iskeleti), CT = Special Force (Rigify iskeleti)
  //  Animasyonlar: idle, walk, run, crouch, jump, death (CT'ye Unreal animasyonları aktarıldı)
  //  speeds = animasyonun doğal yürüme hızı (m/s) — ayak kaymasın diye oynatma hızı buna göre ayarlanır
  characters: {
    T:  { url: 'models/characters/t.glb',  tex: 'models/characters/t',  headY: 1.58, speeds: { walk: 1.45, run: 3.5, crouch: 1.45 } },
    CT: { url: 'models/characters/ct.glb', tex: 'models/characters/ct', headY: 1.58, speeds: { walk: 2.4, run: 6.5, crouch: 1.42 } },
  },
  // Birinci şahıs kollar (T modelinin FPS kolları; CT için kollar koyu renge boyandı)
  arms: {
    url: 'models/characters/arms.glb', headY: 1.58, shoulder: [0, -0.28, -0.1], yaw: -0.6, scale: 1.1,
    tex: {
      T: 'models/characters/arms',
      CT: { col: 'models/characters/arms_ct_col.jpg', nrm: 'models/characters/arms_nrm.jpg', orm: 'models/characters/arms_orm.jpg' },
    },
  },

  // Sesler (.mp3/.ogg). Boşsa sentezlenmiş sesler kullanılır.
  sounds: {
    ak: '', m4: '', awp: '', pistol: '', deagle: '', silenced: '', smg: '',
    tec9: '', mac10: '', galil: '', famas: '', shotgun: '',
    explosion: '', beep: '', step: '',
  },
};
