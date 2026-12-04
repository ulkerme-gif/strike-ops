// ============================================================
//  İSTEĞE BAĞLI 3D MODELLER VE SESLER
//  Oyun hiçbir dosya OLMADAN çalışır (her şey kodla üretiliyor).
//  Gerçek model kullanmak istersen .glb dosyasını /models klasörüne
//  koy ve aşağıdaki "url" alanını doldur. Boş bırakılanlar için
//  oyunun kendi (prosedürel) modeli kullanılır.
// ============================================================

export const ASSETS = {
  // Elde görünen silahlar (birinci şahıs) ve botların elindeki silahlar.
  // rot: [x, y, z] radyan — namlu -Z yönüne bakmalı. length: metre cinsinden toplam boy.
  // offset: [x, y, z] — kabzanın modeldeki konumunu düzeltmek için.
  weapons: {
    ak47:   { url: '', length: 0.88, rot: [0, 0, 0], offset: [0, 0, 0] },
    m4a1:   { url: '', length: 0.84, rot: [0, 0, 0], offset: [0, 0, 0] },
    awp:    { url: '', length: 1.18, rot: [0, 0, 0], offset: [0, 0, 0] },
    mp9:    { url: '', length: 0.50, rot: [0, 0, 0], offset: [0, 0, 0] },
    deagle: { url: '', length: 0.27, rot: [0, 0, 0], offset: [0, 0, 0] },
    glock:  { url: '', length: 0.19, rot: [0, 0, 0], offset: [0, 0, 0] },
    usp:    { url: '', length: 0.35, rot: [0, 0, 0], offset: [0, 0, 0] },
    knife:  { url: '', length: 0.30, rot: [0, 0, 0], offset: [0, 0, 0] },
  },

  // Karakter modelleri (riglenmiş .glb önerilir, ör. Mixamo).
  // Animasyon adlarında "idle", "walk/run", "death/die" geçerse otomatik kullanılır.
  characters: {
    T:  { url: '', height: 1.8, rotY: 0 },
    CT: { url: '', height: 1.8, rotY: 0 },
  },

  // Sesler (.mp3/.ogg). Boşsa sentezlenmiş sesler kullanılır.
  sounds: {
    ak: '', m4: '', awp: '', pistol: '', deagle: '', silenced: '', smg: '',
    explosion: '', beep: '', step: '',
  },
};
