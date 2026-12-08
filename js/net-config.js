// ============================================================
//  ÇOK OYUNCULU BAĞLANTI AYARLARI
//  Oyuncular WebRTC ile doğrudan birbirine bağlanır (sunucu gerekmez).
//  Sadece ilk "tanışma" için ücretsiz PeerJS sunucusu kullanılır.
// ============================================================

export const NET = {
  // null = ücretsiz PeerJS bulut sunucusu (0.peerjs.com).
  // Kendi sunucun olursa: { host: 'ornek.com', port: 443, path: '/', secure: true }
  server: null,

  // STUN: farklı ağlardaki cihazların birbirini bulması için.
  // Bazı mobil ağlarda bağlantı kurulamazsa buraya bir TURN sunucusu eklenebilir:
  // { urls: 'turn:sunucu:3478', username: 'kullanici', credential: 'sifre' }
  iceServers: [
    { urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302', 'stun:stun2.l.google.com:19302'] },
    { urls: 'stun:stun.cloudflare.com:3478' },
  ],

  snapshotRate: 20,   // host -> oyuncular, saniyede kaç durum paketi
  stateRate: 30,      // oyuncu -> host
  interpDelay: 0.1,   // diğer oyuncuları kaç saniye geriden (akıcı) göster
};
