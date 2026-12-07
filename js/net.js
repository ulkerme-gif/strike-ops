// Oda kodlu çok oyunculu: PeerJS (WebRTC). Odayı kuran cihaz (host) maçı yönetir:
// raunt, ekonomi, botlar, hasar. Diğer oyuncular kendi hareketlerini gönderir, host herkese durum yayınlar.
import { NET } from './net-config.js';

const PREFIX = 'strikeops-v1-';
const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const VERSION = 1;

export class Net {
  constructor(G) {
    this.G = G;
    this.role = null;           // 'host' | 'client'
    this.peer = null;
    this.code = null;
    this.myId = 0;              // lobi kimliği (host = 0)
    this.clients = new Map();   // host: netId -> { conn, id, name, team, ping }
    this.conn = null;           // client: host bağlantısı
    this.lobby = { players: [], settings: {}, inMatch: false };
    this.nextNetId = 1;
    this.snapT = 0; this.stT = 0; this.pingT = 0;
    this.ping = 0;
    this.on = { lobby: null, status: null, start: null, closed: null };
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
        peer.on('open', () => { done = true; this.peer = peer; this.code = code; this.status('Oda hazır'); resolve(code); });
        peer.on('error', e => {
          if (!done && e.type === 'unavailable-id' && attempt < 5) { peer.destroy(); tryOpen(attempt + 1); return; }
          if (!done) { reject(e); peer.destroy(); return; }
          console.warn('peer error', e);
          if (e.type === 'network' || e.type === 'server-error') this.status('Eşleştirme sunucusuna bağlantı koptu (oyun devam eder)', true);
        });
        peer.on('connection', conn => this.acceptConn(conn));
        peer.on('disconnected', () => { try { peer.reconnect(); } catch (e) { /* */ } });
      };
      tryOpen(0);
      setTimeout(() => { if (!this.peer) reject(new Error('Sunucuya ulaşılamadı')); }, 12000);
    });
  }

  acceptConn(conn) {
    conn.on('data', m => this.hostRecv(conn, m));
    conn.on('close', () => this.dropConn(conn));
    conn.on('error', () => this.dropConn(conn));
  }

  dropConn(conn) {
    for (const [id, c] of this.clients) {
      if (c.conn !== conn) continue;
      this.clients.delete(id);
      this.lobby.players = this.lobby.players.filter(p => p.id !== id);
      this.broadcastLobby();
      if (this.G.game && this.G.game.state !== 'menu') this.G.game.remoteLeft(id, c.name);
      this.status(`${c.name} ayrıldı`);
    }
  }

  hostRecv(conn, m) {
    if (!m || typeof m !== 'object') return;
    for (const c of this.clients.values()) if (c.conn === conn) c.last = performance.now();
    if (m.t === 'hello') {
      if (m.v !== VERSION) { conn.send({ t: 'reject', reason: 'Oyun sürümleri farklı — sayfayı yenileyin' }); setTimeout(() => conn.close(), 300); return; }
      if (this.lobby.inMatch) { conn.send({ t: 'reject', reason: 'Maç devam ediyor. Bitince tekrar katıl.' }); setTimeout(() => conn.close(), 300); return; }
      if (this.clients.size >= 9) { conn.send({ t: 'reject', reason: 'Oda dolu' }); setTimeout(() => conn.close(), 300); return; }
      const id = this.nextNetId++;
      const nT = this.lobby.players.filter(p => p.team === 'T').length;
      const nCT = this.lobby.players.length - nT;
      const name = String(m.name || 'Oyuncu').slice(0, 16);
      const P = { conn, id, name, team: nT <= nCT ? 'T' : 'CT', ping: 0, last: performance.now() };
      this.clients.set(id, P);
      this.lobby.players.push({ id, name, team: P.team });
      conn.send({ t: 'welcome', id, code: this.code, lobby: this.lobby });
      this.broadcastLobby();
      this.status(`${name} katıldı`);
      return;
    }
    const P = [...this.clients.values()].find(c => c.conn === conn);
    if (!P) return;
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
      case 'ping': conn.send({ t: 'pong', ct: m.ct }); if (m.rtt) P.ping = m.rtt; break;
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
    for (const [id, c] of this.clients) if (id !== exceptId && c.conn.open) { try { c.conn.send(m); } catch (e) { /* */ } }
  }
  sendTo(id, m) { const c = this.clients.get(id); if (c && c.conn.open) { try { c.conn.send(m); } catch (e) { /* */ } } }
  emit(ev, exceptId) { if (this.isHost) this.broadcast({ t: 'ev', ...ev }, exceptId); }
  emitTo(id, ev) { if (this.isHost) this.sendTo(id, { t: 'ev', ...ev }); }

  startMatch(roster, settings) {
    this.lobby.inMatch = true;
    this.broadcast({ t: 'start', roster, settings });
  }
  endMatch() {
    this.lobby.inMatch = false;
    this.broadcastLobby();
  }

  // ---------------- CLIENT ----------------
  join(code, name) {
    if (!window.Peer) return Promise.reject(new Error('PeerJS yüklenemedi'));
    this.leave(true);
    this.role = 'client';
    code = String(code).trim().toUpperCase();
    return new Promise((resolve, reject) => {
      const peer = new window.Peer(this.peerOptions());
      this.peer = peer;
      let settled = false;
      const fail = (msg) => { if (!settled) { settled = true; reject(new Error(msg)); this.leave(true); } };
      peer.on('error', e => {
        if (e.type === 'peer-unavailable') fail('Oda bulunamadı. Kodu kontrol et.');
        else if (!settled) fail('Bağlantı hatası: ' + (e.type || e.message));
        else console.warn('peer error', e);
      });
      peer.on('open', () => {
        const conn = peer.connect(PREFIX + code, { reliable: true, serialization: 'json' });
        this.conn = conn;
        conn.on('open', () => conn.send({ t: 'hello', name, v: VERSION }));
        conn.on('data', m => {
          this.lastRecv = performance.now();
          if (m.t === 'welcome') { this.myId = m.id; this.code = m.code; this.lobby = m.lobby; settled = true; resolve(m); if (this.on.lobby) this.on.lobby(this.lobby); return; }
          if (m.t === 'reject') { fail(m.reason); return; }
          this.clientRecv(m);
        });
        conn.on('close', () => { if (settled && this.role === 'client') { this.role = null; if (this.on.closed) this.on.closed('Host ile bağlantı koptu'); } else fail('Bağlantı kapandı'); });
        conn.on('error', () => fail('Bağlantı hatası'));
      });
      setTimeout(() => fail('Zaman aşımı — oda kodu doğru mu? Host aynı anda açık olmalı.'), 15000);
    });
  }

  clientRecv(m) {
    const game = this.G.game;
    switch (m.t) {
      case 'ping': break;
      case 'lobby': this.lobby = m.lobby; if (this.on.lobby) this.on.lobby(this.lobby); break;
      case 'start': if (this.on.start) this.on.start(m); break;
      case 'snap': if (game && game.isClient) game.applySnapshot(m); break;
      case 'ev': if (game && game.isClient) game.netEvent(m); break;
      case 'pong': this.ping = Math.round(performance.now() - m.ct); break;
    }
  }

  send(m) { if (this.conn && this.conn.open) { try { this.conn.send(m); } catch (e) { /* */ } } }
  setTeam(team) { this.send({ t: 'team', team }); }

  // ---------------- her kare ----------------
  tick(dt) {
    const game = this.G.game;
    // kalp atışı: sessiz kalan bağlantıyı kopmuş say
    const now = performance.now();
    // sayfa uzun süre donduysa (harita kurma, sekme arka planda) karşı tarafı suçlama
    if (this.lastTick && now - this.lastTick > 1500) {
      for (const c of this.clients.values()) c.last = now;
      if (this.lastRecv) this.lastRecv = now;
    }
    this.lastTick = now;
    if (this.isHost) {
      for (const c of [...this.clients.values()]) if (now - c.last > 9000) { try { c.conn.close(); } catch (e) { /* */ } this.dropConn(c.conn); }
    } else if (this.isClient && this.lobby.inMatch !== undefined) {
      // gerçek zamana göre (kare hızı düşükken dt kısılır)
      if (!this.pingAt || now - this.pingAt > 2000) { this.pingAt = now; this.send({ t: 'ping', ct: now, rtt: this.ping }); }
      if (this.lastRecv && now - this.lastRecv > 9000 && this.role === 'client') {
        this.role = null;
        if (this.on.closed) this.on.closed('Host yanıt vermiyor — bağlantı koptu');
        return;
      }
    }
    if (!game || game.state === 'menu') return;
    if (this.isHost) {
      this.snapT -= dt;
      if (this.snapT <= 0) {
        this.snapT = 1 / NET.snapshotRate;
        const base = game.buildSnapshot();
        for (const [id, c] of this.clients) {
          if (!c.conn.open) continue;
          const me = game.snapshotFor(id);
          try { c.conn.send(me ? { ...base, me } : base); } catch (e) { /* */ }
        }
      }
    } else if (this.isClient) {
      this.stT -= dt;
      if (this.stT <= 0) { this.stT = 1 / NET.stateRate; const s = game.localState(); if (s) this.send(s); }

    }
  }

  pingOf(netId) { if (this.isClient) return netId === this.myId ? this.ping : null; const c = this.clients.get(netId); return c ? c.ping : null; }

  leave(silent) {
    const wasClient = this.isClient;
    try { if (this.conn) this.conn.close(); } catch (e) { /* */ }
    for (const c of this.clients.values()) { try { c.conn.close(); } catch (e) { /* */ } }
    try { if (this.peer) this.peer.destroy(); } catch (e) { /* */ }
    this.peer = null; this.conn = null; this.clients.clear(); this.role = null; this.code = null;
    this.nextNetId = 1;
    void silent; void wasClient;
  }
}
