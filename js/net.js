// Oda kodlu çok oyunculu: PeerJS (WebRTC). Odayı kuran cihaz (host) maçı yönetir:
// raunt, ekonomi, botlar, hasar. Diğer oyuncular kendi hareketlerini gönderir, host herkese durum yayınlar.
//
// Kopmalara karşı:
//  - Bağlantı koparsa oyuncu kendiliğinden yeniden bağlanır (anahtarla aynı yere döner, maç sürüyorsa maça).
//  - Host, kopan oyuncunun yerini saklar (maçta 90 sn, lobide 3 dk). Kodu paylaşmak için
//    WhatsApp'a geçen oyuncu (iPhone/iPad sayfayı uyutur) dönünce kendiliğinden yerine oturur.
//  - Geçici bağlantı hataları oyuncuyu atmaz; yalnızca uzun sessizlik veya gerçek kopma sayılır.
//  - Sayfa yenilenirse (ör. iPad sekmeyi kapatıp açarsa) oturum hatırlanır ve odaya geri dönülür.
import { NET } from './net-config.js';

const PREFIX = 'strikeops-v1-';
const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const VERSION = 2;   // v7: yeni silahlar + molotof (eski sürümle aynı odaya girilmesin)
const HOST_SILENCE = 20000;     // host: oyuncudan bu kadar ses gelmezse "koptu" say
const CLIENT_SILENCE = 12000;   // oyuncu: hosttan bu kadar ses gelmezse yeniden bağlan
const GRACE_MATCH = 90000;      // host: maçta kopan oyuncunun yeri
const GRACE_LOBBY = 180000;     // host: lobide kopan oyuncunun yeri (bekleme sırasında başka uygulamaya geçilebilir)
const REJOIN_FOR = 180000;      // oyuncu: bu süre boyunca yeniden bağlanmayı dene (sayfa uyurken geçen süre sayılmaz)
const HEARTBEAT = 1500;
const SESSION_KEY = 'strikeops.session.v1';
const rid = () => Math.random().toString(36).slice(2, 10) + Math.random().toString(36).slice(2, 10);
const now = () => performance.now();

export class Net {
  constructor(G) {
    this.G = G;
    this.role = null;           // 'host' | 'client'
    this.peer = null;
    this.code = null;
    this.myId = 0;              // lobi kimliği (host = 0)
    this.clients = new Map();   // host: netId -> { conn, id, name, team, ping, key, away, awayAt, last }
    this.conn = null;           // client: host bağlantısı
    this.key = null;            // client: yeniden bağlanma anahtarı
    this.lobby = { players: [], settings: {}, inMatch: false };
    this.nextNetId = 1;
    this.snapT = 0; this.stT = 0;
    this.ping = 0;
    this.reconnecting = false;
    this.on = { lobby: null, status: null, start: null, closed: null, reconnect: null };
  }

  get isHost() { return this.role === 'host'; }
  get isClient() { return this.role === 'client'; }

  peerOptions() {
    const o = { debug: 1, config: { iceServers: NET.iceServers } };
    const q = new URLSearchParams(location.search).get('peer');
    if (q) {
      const [host, port] = q.split(':');
      Object.assign(o, { host, port: +port || 9000, path: '/', secure: location.protocol === 'https:' && host !== 'localhost', config: { iceServers: [] } });
    } else if (NET.server) Object.assign(o, NET.server);
    return o;
  }

  status(text, err) { if (this.on.status) this.on.status(text, !!err); }

  // Eşleştirme sunucusu bağlantısı koparsa (veri bağlantıları sürer) sessizce yeniden dene
  keepSignaling(peer) {
    if (this._sigTimer) return;
    const attempt = () => {
      this._sigTimer = null;
      if (this.peer !== peer || peer.destroyed || !peer.disconnected) return;
      try { peer.reconnect(); } catch (e) { /* */ }
      this._sigTimer = setTimeout(attempt, 4000);
    };
    this._sigTimer = setTimeout(attempt, 600);
  }

  // ---------------- HOST ----------------
  host(name, team) {
    if (!window.Peer) return Promise.reject(new Error('PeerJS yüklenemedi'));
    this.leave(true);
    this.role = 'host';
    this.myId = 0;
    this.lobby = { players: [{ id: 0, name, team, host: true }], settings: {}, inMatch: false };
    return new Promise((resolve, reject) => {
      const tryOpen = (attempt) => {
        const code = Array.from({ length: 4 }, () => CODE_CHARS[Math.random() * CODE_CHARS.length | 0]).join('');
        const peer = new window.Peer(PREFIX + code, this.peerOptions());
        let done = false;
        peer.on('open', () => {
          if (!done) { done = true; this.peer = peer; this.code = code; this.status('Oda hazır'); resolve(code); }
        });
        peer.on('error', e => {
          if (!done && e.type === 'unavailable-id' && attempt < 5) { peer.destroy(); tryOpen(attempt + 1); return; }
          if (!done) { reject(e); peer.destroy(); return; }
          console.warn('peer error', e.type);
          if (['network', 'server-error', 'socket-error', 'socket-closed', 'unavailable-id'].includes(e.type)) this.keepSignaling(peer);
        });
        peer.on('connection', conn => this.acceptConn(conn));
        peer.on('disconnected', () => this.keepSignaling(peer));
      };
      tryOpen(0);
      setTimeout(() => { if (!this.peer) reject(new Error('Sunucuya ulaşılamadı')); }, 12000);
    });
  }

  acceptConn(conn) {
    conn.on('data', m => this.hostRecv(conn, m));
    conn.on('close', () => this.connLost(conn));
    // hata olayları çoğu zaman geçicidir; gerçekten kopunca 'close' gelir
    conn.on('error', e => console.warn('bağlantı hatası', e && e.type));
  }

  // bağlantı koptu: yeri sakla, oyuncunun dönmesini bekle
  connLost(conn) {
    for (const [id, c] of this.clients) {
      if (c.conn !== conn) continue;
      c.conn = null; c.away = true; c.awayAt = now();
      const lp = this.lobby.players.find(p => p.id === id); if (lp) lp.away = true;
      this.broadcastLobby();
      const game = this.G.game;
      if (game && game.state !== 'menu' && game.remoteAway) game.remoteAway(id, c.name, true);
      this.status(`${c.name} bağlantısı koptu — geri dönmesi bekleniyor`);
    }
  }

  // oyuncu kalıcı olarak ayrıldı
  removeClient(id, voluntary) {
    const c = this.clients.get(id); if (!c) return;
    this.clients.delete(id);
    this.lobby.players = this.lobby.players.filter(p => p.id !== id);
    this.broadcastLobby();
    if (this.G.game && this.G.game.state !== 'menu') this.G.game.remoteLeft(id, c.name);
    this.status(voluntary ? `${c.name} ayrıldı` : `${c.name} geri dönmedi, odadan çıkarıldı`);
    const cn = c.conn; c.conn = null;
    try { if (cn) cn.close(); } catch (e) { /* */ }
  }

  reject(conn, reason) {
    try { conn.send({ t: 'reject', reason }); } catch (e) { /* */ }
    setTimeout(() => { try { conn.close(); } catch (e) { /* */ } }, 400);
  }

  hello(conn, m) {
    if (m.v !== VERSION) { this.reject(conn, 'Oyun sürümleri farklı — sayfayı yenileyin'); return; }
    // yeniden bağlanan oyuncu: anahtarıyla eski yerine
    if (m.key) {
      const P = [...this.clients.values()].find(c => c.key === m.key);
      if (P) {
        const old = P.conn;
        P.conn = conn; P.away = false; P.last = now();
        if (old && old !== conn) { try { old.close(); } catch (e) { /* */ } }
        const lp = this.lobby.players.find(p => p.id === P.id); if (lp) delete lp.away;
        const game = this.G.game;
        const inMatch = !!(this.lobby.inMatch && game && game.state !== 'menu');
        if (inMatch && game.remoteAway) game.remoteAway(P.id, P.name, false);
        conn.send({ t: 'welcome', id: P.id, code: this.code, key: P.key, lobby: this.lobby, rejoin: true,
          match: inMatch ? { roster: game.roster(), settings: this.matchSettings } : null });
        this.broadcastLobby();
        this.status(`${P.name} yeniden bağlandı`);
        return;
      }
    }
    if (this.lobby.inMatch) { this.reject(conn, m.key ? 'Bekleme süresi doldu, maç devam ediyor. Bitince tekrar katıl.' : 'Maç devam ediyor. Bitince tekrar katıl.'); return; }
    if (this.clients.size >= 9) { this.reject(conn, 'Oda dolu'); return; }
    const id = this.nextNetId++;
    const nT = this.lobby.players.filter(p => p.team === 'T').length;
    const nCT = this.lobby.players.length - nT;
    const name = String(m.name || 'Oyuncu').slice(0, 16);
    const P = { conn, id, name, team: nT <= nCT ? 'T' : 'CT', ping: 0, last: now(), key: rid(), away: false };
    this.clients.set(id, P);
    this.lobby.players.push({ id, name, team: P.team });
    conn.send({ t: 'welcome', id, code: this.code, key: P.key, lobby: this.lobby });
    this.broadcastLobby();
    this.status(`${name} katıldı`);
  }

  hostRecv(conn, m) {
    if (!m || typeof m !== 'object') return;
    if (m.t === 'hello') { this.hello(conn, m); return; }
    let P = null;
    for (const c of this.clients.values()) if (c.conn === conn) { P = c; break; }
    if (!P) return;
    P.last = now();
    const game = this.G.game;
    switch (m.t) {
      case 'team':
        if (!this.lobby.inMatch && (m.team === 'T' || m.team === 'CT')) {
          P.team = m.team;
          const lp = this.lobby.players.find(p => p.id === P.id); if (lp) lp.team = m.team;
          this.broadcastLobby();
        }
        break;
      case 'st': if (game) game.remoteState(P.id, m); break;
      case 'shot': if (game) game.remoteShot(P.id, m); break;
      case 'knife': if (game) game.remoteKnife(P.id, m); break;
      case 'nade': if (game) game.remoteNade(P.id, m); break;
      case 'buy': if (game) this.sendTo(P.id, { t: 'ev', e: 'buyres', err: game.remoteBuy(P.id, m.item) }); break;
      case 'ping': try { conn.send({ t: 'pong', ct: m.ct }); } catch (e) { /* */ } if (m.rtt) P.ping = m.rtt; break;
      case 'bye': this.removeClient(P.id, true); break;
    }
  }

  setHostTeam(team) {
    const p = this.lobby.players.find(x => x.id === 0); if (p) p.team = team;
    this.broadcastLobby();
  }
  setSettings(s) { this.lobby.settings = s; this.broadcastLobby(); }

  broadcastLobby() {
    this.broadcast({ t: 'lobby', lobby: this.lobby });
    if (this.on.lobby) this.on.lobby(this.lobby);
  }

  broadcast(m, exceptId) {
    for (const [id, c] of this.clients) if (id !== exceptId && c.conn && c.conn.open) { try { c.conn.send(m); } catch (e) { /* */ } }
  }
  sendTo(id, m) { const c = this.clients.get(id); if (c && c.conn && c.conn.open) { try { c.conn.send(m); } catch (e) { /* */ } } }
  emit(ev, exceptId) { if (this.isHost) this.broadcast({ t: 'ev', ...ev }, exceptId); }
  emitTo(id, ev) { if (this.isHost) this.sendTo(id, { t: 'ev', ...ev }); }

  startMatch(roster, settings) {
    this.lobby.inMatch = true;
    this.matchSettings = settings;
    this.broadcast({ t: 'start', roster, settings });
  }
  endMatch() {
    this.lobby.inMatch = false;
    this.broadcastLobby();
  }

  // ---------------- CLIENT ----------------
  join(code, name, key) {
    if (!window.Peer) return Promise.reject(new Error('PeerJS yüklenemedi'));
    this.leave(true);
    this.role = 'client';
    this.code = String(code).trim().toUpperCase();
    this.myName = name;
    this.key = key || null;
    return this.connect({ t: 'hello', name, v: VERSION, key: this.key || undefined }, 15000).then(m => {
      this.welcome(m);
      return m;
    }).catch(e => {
      if (!this.reconnecting) this.leave(true);
      throw e;
    });
  }

  // sayfa yenilendikten sonra kayıtlı oturumla odaya dön (sunucu geç açılsa da dener)
  resume(sess) {
    if (!window.Peer) return;
    this.leave(true);
    this.role = 'client';
    this.code = sess.code; this.key = sess.key; this.myName = sess.name;
    this.reconnecting = true;
    this.lostAt = now();
    if (this.on.reconnect) this.on.reconnect('start');
    this.rejoinLoop();
  }

  welcome(m) {
    this.myId = m.id; this.code = m.code; this.key = m.key; this.lobby = m.lobby;
    this.lastRecv = now();
    this.saveSession();
    if (this.on.lobby) this.on.lobby(this.lobby);
  }

  // eşleştirme sunucusuna bağlı bir Peer hazırla
  readyPeer(timeout) {
    return new Promise((resolve, reject) => {
      let p = this.peer;
      if (p && !p.destroyed && p.open) { resolve(p); return; }
      if (!p || p.destroyed) {
        p = new window.Peer(this.peerOptions());
        this.peer = p;
        p.on('error', e => { if (this.peer === p) this.peerError(e); });
        p.on('disconnected', () => { if (this.peer === p && this.role === 'client') this.keepSignaling(p); });
      } else if (p.disconnected) {
        try { p.reconnect(); } catch (e) { /* */ }
      }
      const t = setTimeout(() => { p.off('open', ok); reject(new Error('Eşleştirme sunucusuna ulaşılamadı')); }, timeout);
      const ok = () => { clearTimeout(t); resolve(p); };
      p.once('open', ok);
    });
  }

  peerError(e) {
    console.warn('peer error', e.type);
    if (this._pending && e.type === 'peer-unavailable') this._pending.fail('Oda bulunamadı. Kodu kontrol et.', !this.reconnecting);
  }

  // hosta bağlan ve 'welcome' bekle
  connect(hello, timeout) {
    return new Promise((resolve, reject) => {
      let settled = false;
      const pend = {
        fail: (msg, fatal) => {
          if (settled) return; settled = true; this._pending = null;
          const e = new Error(msg); e.fatal = !!fatal; reject(e);
        },
      };
      this._pending = pend;
      const timer = setTimeout(() => {
        pend.fail('Zaman aşımı — oda kodu doğru mu? Host aynı anda açık olmalı.', false);
        if (conn) { try { conn.close(); } catch (e) { /* */ } }
      }, timeout);
      let conn = null;
      this.readyPeer(Math.min(timeout, 10000)).then(peer => {
        if (settled) return;
        conn = peer.connect(PREFIX + this.code, { reliable: true, serialization: 'json' });
        this.conn = conn;
        conn.on('open', () => { try { conn.send(hello); } catch (e) { /* */ } });
        conn.on('data', m => {
          if (this.conn !== conn) return;
          this.lastRecv = now();
          if (!m || typeof m !== 'object') return;
          if (m.t === 'welcome') {
            if (settled) return;
            settled = true; this._pending = null; clearTimeout(timer);
            resolve(m); return;
          }
          if (m.t === 'reject') { clearTimeout(timer); pend.fail(m.reason, true); return; }
          if (settled) this.clientRecv(m);
        });
        conn.on('close', () => {
          if (this.conn !== conn) return;
          if (!settled) { clearTimeout(timer); pend.fail('Bağlantı kapandı', false); return; }
          this.lost('kapandı');
        });
        conn.on('error', e => console.warn('bağlantı hatası', e && e.type));
      }).catch(err => { clearTimeout(timer); pend.fail(err.message, false); });
    });
  }

  // bağlantı koptu -> sessizce yeniden bağlanmayı dene
  lost(why) {
    if (this.role !== 'client' || this.reconnecting || !this.key) return;
    console.warn('host bağlantısı koptu:', why);
    this.reconnecting = true;
    this.lostAt = now();
    const old = this.conn; this.conn = null;
    try { if (old) old.close(); } catch (e) { /* */ }
    if (this.on.reconnect) this.on.reconnect('start');
    this.rejoinLoop();
  }

  rejoinLoop() {
    if (!this.reconnecting || this.role !== 'client') return;
    if (now() - this.lostAt > REJOIN_FOR) { this.giveUp('Host ile bağlantı koptu ve yeniden kurulamadı'); return; }
    this.connect({ t: 'hello', name: this.myName, v: VERSION, key: this.key, rejoin: true }, 8000).then(m => {
      if (!this.reconnecting) return;
      this.reconnecting = false;
      this.welcome(m);
      if (this.on.reconnect) this.on.reconnect('ok', m);
      if (m.match && this.on.start) this.on.start({ t: 'start', roster: m.match.roster, settings: m.match.settings, rejoin: true });
    }).catch(e => {
      if (!this.reconnecting) return;
      if (e.fatal) { this.giveUp(e.message); return; }
      this._rjTimer = setTimeout(() => this.rejoinLoop(), 2000);
    });
  }

  giveUp(reason) {
    this.reconnecting = false;
    this.clearSession();
    if (this.on.reconnect) this.on.reconnect('fail');
    this.leave(true);
    if (this.on.closed) this.on.closed(reason);
  }

  clientRecv(m) {
    const game = this.G.game;
    switch (m.t) {
      case 'ping': case 'hb': break;
      case 'lobby': this.lobby = m.lobby; if (this.on.lobby) this.on.lobby(this.lobby); break;
      case 'start': if (this.on.start) this.on.start(m); break;
      case 'snap': if (game && game.isClient) game.applySnapshot(m); break;
      case 'ev': if (game && game.isClient) game.netEvent(m); break;
      case 'pong': this.ping = Math.round(now() - m.ct); break;
    }
  }

  send(m) { if (this.conn && this.conn.open) { try { this.conn.send(m); } catch (e) { /* */ } } }
  setTeam(team) { this.send({ t: 'team', team }); }

  // sayfa yenilenirse odaya geri dönebilmek için
  saveSession() {
    try { sessionStorage.setItem(SESSION_KEY, JSON.stringify({ code: this.code, key: this.key, name: this.myName, t: Date.now() })); } catch (e) { /* */ }
  }
  clearSession() { try { sessionStorage.removeItem(SESSION_KEY); } catch (e) { /* */ } }
  static savedSession() {
    try {
      const s = JSON.parse(sessionStorage.getItem(SESSION_KEY) || 'null');
      if (s && s.code && s.key && Date.now() - s.t < 150000) return s;
    } catch (e) { /* */ }
    return null;
  }

  // sekme arka plandan döndü: bağlantı ölmüşse beklemeden yeniden bağlan
  resumed() {
    if (this.isClient && !this.reconnecting && this.lastRecv && now() - this.lastRecv > 4000) this.lost('sekme geri geldi');
  }

  // ---------------- her kare ----------------
  tick(dt) {
    const game = this.G.game;
    const t = now();
    // sayfa uzun süre donduysa (harita kurma, sekme arka planda) karşı tarafı suçlama
    if (this.lastTick && t - this.lastTick > 1500) {
      const gap = t - this.lastTick;
      for (const c of this.clients.values()) { c.last = t; if (c.away) c.awayAt += gap; }
      if (this.lastRecv) this.lastRecv = t;
      if (this.reconnecting) this.lostAt += gap;
    }
    this.lastTick = t;
    if (this.isHost) {
      const grace = this.lobby.inMatch ? GRACE_MATCH : GRACE_LOBBY;
      for (const [id, c] of [...this.clients]) {
        if (c.away) { if (t - c.awayAt > grace) this.removeClient(id, false); continue; }
        if (t - c.last > HOST_SILENCE) { const cn = c.conn; this.connLost(cn); try { cn.close(); } catch (e) { /* */ } }
      }
      if (!this.hbAt || t - this.hbAt > HEARTBEAT) { this.hbAt = t; this.broadcast({ t: 'hb' }); }
    } else if (this.isClient && !this.reconnecting && this.conn) {
      if (!this.pingAt || t - this.pingAt > HEARTBEAT) { this.pingAt = t; this.send({ t: 'ping', ct: t, rtt: this.ping }); }
      if (!this.sessAt || t - this.sessAt > 5000) { this.sessAt = t; this.saveSession(); }
      if (this.lastRecv && t - this.lastRecv > CLIENT_SILENCE) { this.lost('host sessiz'); return; }
    }
    if (!game || game.state === 'menu') return;
    if (this.isHost) {
      this.snapT -= dt;
      if (this.snapT <= 0) {
        this.snapT = 1 / NET.snapshotRate;
        const base = game.buildSnapshot();
        for (const [id, c] of this.clients) {
          if (!c.conn || !c.conn.open) continue;
          const me = game.snapshotFor(id);
          try { c.conn.send(me ? { ...base, me } : base); } catch (e) { /* */ }
        }
      }
    } else if (this.isClient && !this.reconnecting) {
      this.stT -= dt;
      if (this.stT <= 0) { this.stT = 1 / NET.stateRate; const s = game.localState(); if (s) this.send(s); }
    }
  }

  pingOf(netId) {
    if (this.isClient) return netId === this.myId ? this.ping : null;
    const c = this.clients.get(netId);
    return c ? (c.away ? -1 : c.ping) : null;
  }

  // isteyerek ayrılma: host yeri boşaltsın
  leave(silent) {
    clearTimeout(this._rjTimer); clearTimeout(this._sigTimer); this._sigTimer = null;
    this.reconnecting = false;
    if (this.isClient && this.conn && this.conn.open) { try { this.conn.send({ t: 'bye' }); } catch (e) { /* */ } }
    if (this.isClient) this.clearSession();
    const conn = this.conn, peer = this.peer, clients = [...this.clients.values()];
    this.peer = null; this.conn = null; this.clients.clear(); this.role = null; this.code = null; this.key = null;
    this.nextNetId = 1;
    // 'bye' gitsin diye kapatmayı biraz geciktir
    setTimeout(() => {
      try { if (conn) conn.close(); } catch (e) { /* */ }
      for (const c of clients) { try { if (c.conn) c.conn.close(); } catch (e) { /* */ } }
      try { if (peer) peer.destroy(); } catch (e) { /* */ }
    }, 150);
    void silent;
  }
}
