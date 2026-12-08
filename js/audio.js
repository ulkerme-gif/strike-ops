// Web Audio ile sentezlenmiş sesler (dosya gerekmez). İsteğe bağlı dosyalar assets-config.js'den.
import { ASSETS } from './assets-config.js';

const SHOTS = {
  ak:       { lp: 3200, hp: 120, decay: 0.32, vol: 0.9, thump: 0.9, tf: 140, tail: 0.35 },
  m4:       { lp: 4800, hp: 180, decay: 0.24, vol: 0.75, thump: 0.6, tf: 170, tail: 0.3 },
  smg:      { lp: 5200, hp: 250, decay: 0.14, vol: 0.6, thump: 0.4, tf: 190, tail: 0.15 },
  pistol:   { lp: 5600, hp: 300, decay: 0.13, vol: 0.6, thump: 0.35, tf: 200, tail: 0.15 },
  deagle:   { lp: 3000, hp: 100, decay: 0.35, vol: 0.95, thump: 1.0, tf: 120, tail: 0.4 },
  silenced: { lp: 1600, hp: 400, decay: 0.07, vol: 0.35, thump: 0.15, tf: 220, tail: 0 },
  awp:      { lp: 2400, hp: 60, decay: 0.7, vol: 1.0, thump: 1.4, tf: 95, tail: 0.9 },
  tec9:     { lp: 4600, hp: 220, decay: 0.15, vol: 0.65, thump: 0.45, tf: 170, tail: 0.18 },
  mac10:    { lp: 4200, hp: 200, decay: 0.12, vol: 0.62, thump: 0.5, tf: 160, tail: 0.14 },
  galil:    { lp: 3600, hp: 140, decay: 0.28, vol: 0.85, thump: 0.75, tf: 150, tail: 0.32 },
  famas:    { lp: 5000, hp: 200, decay: 0.2, vol: 0.72, thump: 0.55, tf: 180, tail: 0.26 },
  shotgun:  { lp: 2200, hp: 70, decay: 0.45, vol: 1.0, thump: 1.5, tf: 80, tail: 0.6 },
};

export class AudioSys {
  constructor() { this.ctx = null; this.volume = 0.7; this.files = {}; }

  init() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const ctx = this.ctx = new AC();
    this.master = ctx.createGain(); this.master.gain.value = this.volume;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14; comp.ratio.value = 6;
    this.master.connect(comp); comp.connect(ctx.destination);
    const len = ctx.sampleRate * 2;
    this.noise = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    this.loadFiles();
  }

  async loadFiles() {
    for (const [k, url] of Object.entries(ASSETS.sounds)) {
      if (!url) continue;
      try {
        const buf = await (await fetch(url)).arrayBuffer();
        this.files[k] = await this.ctx.decodeAudioData(buf);
      } catch (e) { console.warn('Ses yüklenemedi', k, e); }
    }
  }

  setVolume(v) { this.volume = v; if (this.master) this.master.gain.value = v; }

  setListener(p, f) {
    if (!this.ctx) return;
    const L = this.ctx.listener;
    if (L.positionX) {
      L.positionX.value = p.x; L.positionY.value = p.y; L.positionZ.value = p.z;
      L.forwardX.value = f.x; L.forwardY.value = f.y; L.forwardZ.value = f.z;
      L.upX.value = 0; L.upY.value = 1; L.upZ.value = 0;
    } else {
      L.setPosition(p.x, p.y, p.z);
      L.setOrientation(f.x, f.y, f.z, 0, 1, 0);
    }
    this.lp = p;
  }

  out(pos, ref = 4) {
    if (!pos) return this.master;
    const p = this.ctx.createPanner();
    p.panningModel = 'equalpower';
    p.distanceModel = 'inverse';
    p.refDistance = ref; p.maxDistance = 150; p.rolloffFactor = 1.2;
    if (p.positionX) { p.positionX.value = pos.x; p.positionY.value = pos.y; p.positionZ.value = pos.z; }
    else p.setPosition(pos.x, pos.y, pos.z);
    p.connect(this.master);
    return p;
  }

  dist(pos) { return pos && this.lp ? Math.hypot(pos.x - this.lp.x, pos.y - this.lp.y, pos.z - this.lp.z) : 0; }

  noiseBurst(dest, t, { type = 'lowpass', f = 2000, f2 = null, q = 0.7, dur = 0.1, vol = 0.5, attack = 0.002, hp = 0 }) {
    const c = this.ctx;
    const n = c.createBufferSource(); n.buffer = this.noise; n.loop = true;
    const fl = c.createBiquadFilter(); fl.type = type; fl.Q.value = q;
    fl.frequency.setValueAtTime(f, t);
    if (f2) fl.frequency.exponentialRampToValueAtTime(f2, t + dur);
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    let node = n;
    if (hp) { const h = c.createBiquadFilter(); h.type = 'highpass'; h.frequency.value = hp; node.connect(h); node = h; }
    node.connect(fl).connect(g).connect(dest);
    n.start(t, Math.random() * 1.5);
    n.stop(t + dur + 0.05);
  }

  tone(dest, t, { type = 'sine', f = 440, f2 = null, dur = 0.1, vol = 0.3, attack = 0.003 }) {
    const c = this.ctx;
    const o = c.createOscillator(); o.type = type;
    o.frequency.setValueAtTime(f, t);
    if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + dur);
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(dest);
    o.start(t); o.stop(t + dur + 0.05);
  }

  playFile(name, pos, vol = 1) {
    const b = this.files[name]; if (!b) return false;
    const s = this.ctx.createBufferSource(); s.buffer = b;
    const g = this.ctx.createGain(); g.gain.value = vol;
    s.connect(g).connect(this.out(pos, 5)); s.start();
    return true;
  }

  shot(kind, pos) {
    if (!this.ctx) return;
    if (this.playFile(kind, pos)) return;
    const P = SHOTS[kind] || SHOTS.pistol;
    const t = this.ctx.currentTime;
    const out = this.out(pos, 5);
    const far = Math.min(1, this.dist(pos) / 60);
    const lp = P.lp * (1 - far * 0.65);
    this.noiseBurst(out, t, { f: lp, f2: lp * 0.2, dur: P.decay, vol: P.vol, hp: P.hp });
    this.noiseBurst(out, t, { type: 'bandpass', f: 2500 * (1 - far * 0.5), q: 1.2, dur: 0.03, vol: P.vol * 0.6 });
    if (P.thump) this.tone(out, t, { f: P.tf, f2: 35, dur: 0.14, vol: P.thump * 0.7 });
    if (P.tail) this.noiseBurst(out, t + 0.02, { f: 900, f2: 200, dur: P.tail + far * 0.4, vol: P.vol * 0.25, attack: 0.03 });
  }

  step(pos, vol = 0.25) {
    if (!this.ctx) return;
    if (this.playFile('step', pos, vol)) return;
    const t = this.ctx.currentTime, out = this.out(pos, 2);
    this.noiseBurst(out, t, { type: 'bandpass', f: 380 + Math.random() * 300, q: 1.5, dur: 0.07, vol });
    this.noiseBurst(out, t + 0.025, { type: 'highpass', f: 3000, dur: 0.03, vol: vol * 0.3 });
  }

  click(vol = 0.25, pos) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.noiseBurst(this.out(pos, 2), t, { type: 'highpass', f: 2500, dur: 0.025, vol });
  }

  reload(dur) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.noiseBurst(this.master, t + 0.15, { type: 'bandpass', f: 1800, q: 2, dur: 0.05, vol: 0.3 });
    this.noiseBurst(this.master, t + dur * 0.55, { type: 'bandpass', f: 1200, q: 2, dur: 0.06, vol: 0.35 });
    this.noiseBurst(this.master, t + dur * 0.85, { type: 'highpass', f: 2200, dur: 0.05, vol: 0.4 });
  }

  empty() { this.click(0.3); }

  // pompalıya fişek sürme
  shell() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.noiseBurst(this.master, t, { type: 'bandpass', f: 1400, q: 2.5, dur: 0.045, vol: 0.35 });
    this.noiseBurst(this.master, t + 0.05, { type: 'bandpass', f: 2600, q: 3, dur: 0.03, vol: 0.25 });
  }

  // molotof: cam kırılması + alev "püf"
  glass(pos) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime, out = this.out(pos, 6);
    for (let i = 0; i < 6; i++) this.noiseBurst(out, t + i * 0.018 + Math.random() * 0.02, { type: 'bandpass', f: 3500 + Math.random() * 4000, q: 6, dur: 0.06 + Math.random() * 0.08, vol: 0.35 });
    this.noiseBurst(out, t + 0.04, { f: 700, f2: 2400, dur: 0.5, vol: 0.7, attack: 0.05 });
  }
  fizzle(pos) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.noiseBurst(this.out(pos, 5), t, { type: 'highpass', f: 2500, dur: 0.9, vol: 0.4, attack: 0.03 });
  }

  // yanan alan: çıtırtılı alev sesi (döngü). Dönüş: durdurma fonksiyonu
  fire(pos, dur) {
    if (!this.ctx) return () => {};
    const c = this.ctx, t = c.currentTime, out = this.out(pos, 4);
    const n = c.createBufferSource(); n.buffer = this.noise; n.loop = true;
    const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 900;
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.32, t + 0.4);
    g.gain.setValueAtTime(0.32, t + Math.max(0.5, dur - 0.8));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    n.connect(lp).connect(g).connect(out);
    n.start(t, Math.random()); n.stop(t + dur + 0.1);
    // çıtırtılar
    const crack = Math.min(60, Math.floor(dur * 7));
    for (let i = 0; i < crack; i++) this.noiseBurst(out, t + 0.2 + Math.random() * (dur - 0.4), { type: 'bandpass', f: 1500 + Math.random() * 3000, q: 4, dur: 0.02 + Math.random() * 0.03, vol: 0.12 + Math.random() * 0.15 });
    let stopped = false;
    return () => {
      if (stopped) return; stopped = true;
      const now = c.currentTime;
      try { g.gain.cancelScheduledValues(now); g.gain.setValueAtTime(Math.max(0.0001, g.gain.value), now); g.gain.exponentialRampToValueAtTime(0.0001, now + 0.4); n.stop(now + 0.5); } catch (e) {}
    };
  }

  knife(hit) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.noiseBurst(this.master, t, { type: 'bandpass', f: 1500, f2: 4000, q: 1, dur: 0.15, vol: 0.25 });
    if (hit) this.noiseBurst(this.master, t + 0.05, { f: 600, dur: 0.1, vol: 0.5 });
  }

  hit(head, helmet) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    if (head) {
      this.tone(this.master, t, { f: helmet ? 2600 : 1900, dur: 0.18, vol: 0.25, type: 'triangle' });
      this.tone(this.master, t, { f: helmet ? 3900 : 2900, dur: 0.12, vol: 0.12 });
    } else this.noiseBurst(this.master, t, { f: 500, dur: 0.07, vol: 0.35 });
  }

  hurt() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.noiseBurst(this.master, t, { f: 400, dur: 0.12, vol: 0.5 });
  }

  impact(pos) {
    if (!this.ctx || Math.random() < 0.6) return;
    const t = this.ctx.currentTime;
    this.noiseBurst(this.out(pos, 2), t, { type: 'bandpass', f: 2000 + Math.random() * 2000, q: 3, dur: 0.06, vol: 0.2 });
  }

  bounce(pos) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.noiseBurst(this.out(pos, 2), t, { type: 'bandpass', f: 2600, q: 4, dur: 0.04, vol: 0.4 });
  }

  explosion(pos, big) {
    if (!this.ctx) return;
    if (this.playFile('explosion', pos, big ? 1.4 : 1)) return;
    const t = this.ctx.currentTime, out = this.out(pos, big ? 20 : 8);
    this.noiseBurst(out, t, { f: big ? 1200 : 2000, f2: 80, dur: big ? 2.5 : 1.2, vol: 1.0 });
    this.tone(out, t, { f: 90, f2: 25, dur: big ? 1.5 : 0.6, vol: 1.0 });
  }

  flashbang(pos) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.noiseBurst(this.out(pos, 8), t, { type: 'highpass', f: 1500, dur: 0.4, vol: 1 });
  }

  ring(dur) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.tone(this.master, t, { f: 3600, dur, vol: 0.12, attack: 0.05 });
  }

  smoke(pos) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.noiseBurst(this.out(pos, 5), t, { type: 'highpass', f: 1800, dur: 2.2, vol: 0.35, attack: 0.1 });
  }

  beep(pos, high) {
    if (!this.ctx) return;
    if (this.playFile('beep', pos, 0.6)) return;
    const t = this.ctx.currentTime;
    this.tone(this.out(pos, 6), t, { type: 'square', f: high ? 2300 : 1750, dur: 0.07, vol: 0.18 });
  }

  plantBeeps() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    for (let i = 0; i < 3; i++) this.tone(this.master, t + i * 0.12, { type: 'square', f: 1500 + i * 200, dur: 0.05, vol: 0.12 });
  }

  ui(kind) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    if (kind === 'buy') { this.tone(this.master, t, { f: 900, dur: 0.06, vol: 0.15 }); this.noiseBurst(this.master, t + 0.03, { type: 'highpass', f: 3000, dur: 0.04, vol: 0.2 }); }
    if (kind === 'deny') this.tone(this.master, t, { type: 'square', f: 180, dur: 0.12, vol: 0.12 });
    if (kind === 'go') { this.tone(this.master, t, { f: 523, dur: 0.15, vol: 0.18, type: 'triangle' }); this.tone(this.master, t + 0.15, { f: 784, dur: 0.3, vol: 0.18, type: 'triangle' }); }
    if (kind === 'win') [523, 659, 784, 1046].forEach((f, i) => this.tone(this.master, t + i * 0.12, { f, dur: 0.3, vol: 0.15, type: 'triangle' }));
    if (kind === 'lose') [392, 330, 262].forEach((f, i) => this.tone(this.master, t + i * 0.16, { f, dur: 0.35, vol: 0.15, type: 'triangle' }));
    if (kind === 'kill') this.tone(this.master, t, { f: 1200, dur: 0.08, vol: 0.1, type: 'triangle' });
  }

  jumpLand(vol = 0.3) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.noiseBurst(this.master, t, { f: 300, dur: 0.12, vol });
  }
}
