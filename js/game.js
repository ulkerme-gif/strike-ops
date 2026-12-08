// Maç / raunt yönetimi, ekonomi, bomba, takım stratejisi + çok oyunculu senkronizasyon
import * as THREE from 'three';
import { ROUND, ECON, WEAPONS, BOT_NAMES, TEAM_NAMES, CELL, PHYS, GRENADES } from './config.js';
import { Player } from './player.js';
import { Bot } from './bots.js';
import { RemotePlayer, NetChar } from './netchars.js';
import { buildBombModel } from './models.js';
import { lineClear } from './physics.js';
import { showShotFx } from './weapons.js';
import { NET } from './net-config.js';

const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.random() * (i + 1) | 0; [a[i], a[j]] = [a[j], a[i]]; } return a; };
const pick = a => a[Math.random() * a.length | 0];
const r2 = v => Math.round(v * 100) / 100;
const r3 = v => Math.round(v * 1000) / 1000;
const PARTS = new Set(['head', 'chest', 'stomach', 'legs']);

export class Game {
  constructor(G) {
    this.G = G;
    this.state = 'menu';
    this.chars = []; this.bots = []; this.player = null;
    this.byId = new Map(); this.byNet = new Map();
    this.score = { T: 0, CT: 0 };
    this.round = 0; this.lossStreak = { T: 0, CT: 0 };
    this.timer = 0;
    this.bomb = { state: 'none', pos: new THREE.Vector3(), timer: 0, site: null, defuser: null, beepT: 0, get planted() { return this.state === 'planted'; } };
    this.bombMesh = buildBombModel();
    this.bombMesh.visible = false;
    G.scene.add(this.bombMesh);
    this.spotted = { T: new Map(), CT: new Map() };
    this.calloutT = { A: -99, B: -99 };
    this.specTarget = null;
    this.winner = null;
    this.clockOff = null;
  }

  get net() { return this.G.net && this.G.net.role ? this.G.net : null; }
  get isHost() { return !!(this.net && this.net.isHost); }
  get isClient() { return !!(this.net && this.net.isClient); }
  get playerTeam() { return this.player ? this.player.team : 'CT'; }
  timeLeft() { return this.state === 'live' ? this.timer : ROUND.time; }

  // Mesaj: hedef yoksa herkese, varsa sadece o oyuncuya
  say(kind, text, dur = 2, color = '', target = null) {
    const G = this.G;
    if (!target || target === this.player) {
      if (kind === 'big') G.hud.bigMessage(text, dur, color); else G.hud.notice(text, dur);
    }
    if (this.isHost) {
      const ev = { e: 'msg', k: kind, x: text, d: dur, c: color };
      if (!target) this.net.emit(ev);
      else if (target.isRemote) this.net.emitTo(target.netId, ev);
    }
  }

  clearChars() {
    const G = this.G;
    for (const c of this.chars) c.dispose();
    if (this.player && this.player.vm) G.vmScene.remove(this.player.vm);
    this.chars = []; this.bots = []; this.player = null;
    this.byId.clear(); this.byNet.clear();
  }

  index() {
    this.byId.clear(); this.byNet.clear();
    for (const c of this.chars) {
      this.byId.set(c.id, c);
      if (c.netId !== undefined && c.netId !== null) this.byNet.set(c.netId, c);
    }
  }

  // ---------- maç (tek oyunculu veya host) ----------
  startMatch(opts) {
    const G = this.G;
    this.opts = opts;
    this.clearChars();
    this.score = { T: 0, CT: 0 }; this.round = 0; this.lossStreak = { T: 0, CT: 0 };
    this.winner = null;
    const pt = opts.team;
    this.player = new Player(G, pt, opts.name || 'Sen');
    this.player.netId = this.isHost ? 0 : null;
    this.chars.push(this.player);
    for (const h of (opts.humans || [])) {
      const r = new RemotePlayer(G, h.team, h.name, h.id);
      this.chars.push(r);
    }
    const names = { T: shuffle([...BOT_NAMES.T]), CT: shuffle([...BOT_NAMES.CT]) };
    for (const team of ['T', 'CT']) {
      const humans = this.chars.filter(c => c.team === team).length;
      for (let i = 0; i < opts.teamSize - humans; i++) this.addBot(team, names[team][i % names[team].length] + (i >= names[team].length ? i : ''));
    }
    this.chars.forEach((c, i) => { c.id = i; c.money = ECON.start; c.resetLoadout(); c.spawnSeq = 0; });
    this.index();
    if (this.isHost) {
      const roster = this.roster();
      this.net.startMatch(roster, { roundsToWin: opts.roundsToWin, teamSize: opts.teamSize, difficulty: opts.difficulty, map: opts.map || G.world.id });
    }
    this.startRound(true);
  }

  // şu anki karakter listesi (yeniden bağlanan oyuncu maçı bununla kurar)
  roster() {
    return this.chars.map(c => ({ id: c.id, name: c.name, team: c.team, net: c.netId ?? null, bot: c instanceof Bot }));
  }

  addBot(team, name) {
    const b = new Bot(this.G, team, 'BOT ' + name, this.opts.difficulty);
    this.chars.push(b); this.bots.push(b);
  }

  // ---------- maç (çok oyunculu istemci) ----------
  startClient(m) {
    const G = this.G, net = this.net;
    this.clearChars();
    this.opts = m.settings;
    this.score = { T: 0, CT: 0 }; this.round = 0; this.winner = null;
    this.clockOff = null;
    for (const r of m.roster) {
      let c;
      if (r.net === net.myId) { c = new Player(G, r.team, r.name); this.player = c; c.spawnSeq = -1; }
      else { c = new NetChar(G, r.team, r.name, r.id); c.spawnSeq = -1; }
      c.id = r.id; c.netId = r.net; c.isBot = r.bot;
      this.chars.push(c);
    }
    this.index();
    const p = this.player;
    p.resetLoadout(); p.invSeqApplied = -1; p.invResetApplied = -1;
    p.slot = p.bestSlot(); p.vmId = null; p.refreshViewmodel();
    this.state = 'freeze'; this.timer = ROUND.freeze;
    this.bomb.state = 'none'; this.bombMesh.visible = false;
    G.effects.clear(); G.grenades.clear();
  }

  // ---------- raunt ----------
  startRound(first = false) {
    const G = this.G;
    this.round++;
    G.effects.clear(); G.grenades.clear();
    G.soundEvents.length = 0;
    this.spotted.T.clear(); this.spotted.CT.clear();
    const b = this.bomb;
    b.state = 'none'; b.site = null; b.defuser = null; b.timer = 0;
    this.bombMesh.visible = false;
    this.rushOrdered = false;
    this.specTarget = null;
    for (const team of ['T', 'CT']) {
      const cells = shuffle([...G.world.spawns[team]]);
      const members = this.chars.filter(c => c.team === team);
      members.forEach((c, i) => {
        if (!c.alive || first) c.resetLoadout();
        const [cc, rr] = cells[i % cells.length];
        c.pos.set((cc + 0.5) * CELL + (Math.random() - 0.5) * 0.4, 0, (rr + 0.5) * CELL + (Math.random() - 0.5) * 0.4);
        c.vel.set(0, 0, 0);
        c.yaw = team === 'T' ? 0 : Math.PI; c.pitch = 0;
        c.hp = 100; c.alive = true; c.deathT = 0; c.crouch = 0; c.height = PHYS.standHeight;
        c.action = null; c.actT = 0; c.blind = 0; c.recoil = 0; c.reloadT = 0; c.scope = 0; c.tagT = 0;
        c.hasBomb = false; c.fireCd = 0; c.netPos = null; c.useHeld = false;
        c.spawnSeq = (c.spawnSeq || 0) + 1;
        if (!c.isRemote) for (const s of ['primary', 'secondary']) if (c.inv[s]) { const d = WEAPONS[c.inv[s].id]; const tot = c.inv[s].mag + c.inv[s].reserve; c.inv[s].mag = Math.min(d.mag, tot); c.inv[s].reserve = Math.max(0, tot - c.inv[s].mag); }
        if (c instanceof Bot) {
          c.path = null; c.objective = null; c.investigate = null; c.target = null; c.visible = false;
          c.alertPos = null; c.heardIdx = 0; c.waypoints = [];
          this.botBuy(c);
          c.slot = c.bestWeaponSlot();
        }
      });
    }
    const ts = this.chars.filter(c => c.team === 'T');
    if (ts.length) { const carrier = pick(ts); carrier.hasBomb = true; b.state = 'carried'; b.carrier = carrier; }
    const p = this.player;
    p.slot = p.bestSlot(); p.vmId = null; p.refreshViewmodel(); p.deployT = 0;
    p.lastSlot = 'knife';
    this.state = 'freeze';
    this.timer = ROUND.freeze;
    this.assignObjectives();
    if (this.isHost) this.net.emit({ e: 'rs', r: this.round });
    G.hud.roundStart(this);
    for (const h of this.chars) {
      if (!(h === p || h.isRemote)) continue;
      if (h.hasBomb) setTimeout(() => this.say('notice', `Bomba sende! Takım ${this.tSite} bölgesine gidiyor — orada E'ye basılı tut.`, 5, '', h), 2800);
      else if (h.team === 'T' && this.bots.some(x => x.team === 'T')) setTimeout(() => this.say('notice', `Takım planı: ${this.tSite} bölgesi`, 3, '', h), 2800);
    }
  }

  endRound(winner, reason) {
    if (this.state !== 'live') return;
    const G = this.G;
    this.state = 'post';
    this.timer = ROUND.post;
    this.score[winner]++;
    const loser = winner === 'T' ? 'CT' : 'T';
    const winMoney = { elim: ECON.winElim, bomb: ECON.winBomb, defuse: ECON.winDefuse, time: ECON.winTime }[reason];
    const lossMoney = ECON.lossBase + ECON.lossStep * Math.min(this.lossStreak[loser], ECON.lossMaxSteps);
    for (const c of this.chars) {
      let add = c.team === winner ? winMoney : lossMoney;
      if (c.team === 'T' && loser === 'T' && this.bomb.state === 'defused') add += ECON.plantedLossBonus;
      c.money = Math.min(ECON.max, c.money + add);
    }
    this.lossStreak[loser]++;
    this.lossStreak[winner] = Math.max(0, this.lossStreak[winner] - 1);
    const why = { elim: 'Rakip takım yok edildi', bomb: 'Bomba patladı', defuse: 'Bomba imha edildi', time: 'Süre doldu' }[reason];
    const title = TEAM_NAMES[winner] + ' kazandı';
    const won = winner === this.playerTeam;
    G.audio.ui(won ? 'win' : 'lose');
    G.hud.roundEnd(winner, title, why, won);
    if (this.isHost) this.net.emit({ e: 're', w: winner, ti: title, wy: why });
    if (this.score[winner] >= this.opts.roundsToWin) this.winner = winner;
  }

  // ---------- ekonomi ----------
  canBuy(c) {
    if (!c.alive) return false;
    const inTime = this.state === 'freeze' || (this.state === 'live' && ROUND.time - this.timer < ROUND.buyTime);
    if (!inTime) return false;
    const cells = this.G.world.spawns[c.team];
    for (const [cc, rr] of cells) if (Math.hypot((cc + 0.5) * CELL - c.pos.x, (rr + 0.5) * CELL - c.pos.z) < 9) return true;
    return false;
  }

  itemPrice(c, id) {
    if (id === 'vest') return 650;
    if (id === 'vesthelm') return c.armor >= 100 && !c.helmet ? 350 : 1000;
    if (id === 'kit') return 400;
    return WEAPONS[id] ? WEAPONS[id].price : 99999;
  }

  buy(c, id) {
    const price = this.itemPrice(c, id);
    if (c.money < price) return 'Yetersiz para';
    const w = WEAPONS[id];
    if (w) {
      if (w.team && w.team !== c.team) return 'Bu silah diğer takım için';
      if (w.slot === 'grenade') {
        if (c.inv[id] >= w.max) return 'Daha fazla taşıyamazsın';
        if (c.grenadeCount() >= 4) return 'En fazla 4 bomba';
      } else if (w.slot === 'knife' || w.slot === 'bomb') return 'Satılmıyor';
      else if (c.inv[w.slot] && c.inv[w.slot].id === id) return 'Zaten sende var';
      c.money -= price;
      c.give(id);
      if (c.isPlayer && w.slot !== 'grenade') c.switchTo(w.slot, true);
      return null;
    }
    if (id === 'vest') { if (c.armor >= 100) return 'Zırhın zaten tam'; c.armor = 100; }
    else if (id === 'vesthelm') { if (c.armor >= 100 && c.helmet) return 'Zaten sende var'; c.armor = 100; c.helmet = true; }
    else if (id === 'kit') { if (c.team !== 'CT') return 'Sadece CT'; if (c.defuseKit) return 'Zaten sende var'; c.defuseKit = true; }
    else return 'Bilinmeyen eşya';
    c.money -= price;
    return null;
  }

  botBuy(b) {
    const T = b.team === 'T';
    // her botun kendi M4 tercihi (M4A4 / M4A1-S)
    if (!b.m4pref) b.m4pref = Math.random() < 0.5 ? 'm4a4' : 'm4a1';
    const rifle = T ? 'ak47' : b.m4pref;
    const cheap = T ? 'galil' : 'famas';
    const smg = T ? 'mac10' : 'mp9';
    const pistol = T ? 'tec9' : 'fiveseven';
    const P = id => WEAPONS[id].price;
    const teamAwp = this.chars.some(c => c.team === b.team && c.inv.primary && c.inv.primary.id === 'awp');
    const pistolRound = this.round === 1;
    const force = this.lossStreak[b.team] >= 2;
    const r = Math.random();
    if (!b.inv.primary && !pistolRound) {
      if (b.money >= P('awp') + 650 && !teamAwp && r < 0.3) this.buy(b, 'awp');
      else if (b.money >= P(rifle) + 650) this.buy(b, rifle);
      else if (b.money >= P(rifle) && r < 0.5) this.buy(b, rifle);
      else if (b.money >= P(cheap) + 650 && (force || r < 0.45)) this.buy(b, cheap);
      else if (b.money >= P('xm1014') + 650 && force && r < 0.15) this.buy(b, 'xm1014');
      else if (b.money >= P(smg) + 650 && b.money < 2700 && force && r < 0.6) this.buy(b, smg);
    }
    if (pistolRound) {
      if (r < 0.45) this.buy(b, 'vest');
      else if (r < 0.7) this.buy(b, pistol);
      else if (r < 0.85) this.buy(b, 'deagle');
    } else {
      if (b.money >= 1000 && !(b.armor >= 100 && b.helmet)) this.buy(b, 'vesthelm');
      else if (b.money >= 650 && b.armor < 100) this.buy(b, 'vest');
      const sec = b.inv.secondary && b.inv.secondary.id;
      if (sec !== 'deagle' && b.money > 2500 && Math.random() < 0.3) this.buy(b, 'deagle');
      else if (!b.inv.primary && sec === b.defaultPistol() && b.money >= P(pistol) && Math.random() < 0.5) this.buy(b, pistol);
    }
    if (b.team === 'CT' && b.money >= 400 && Math.random() < 0.6) this.buy(b, 'kit');
  }

  // ---------- bomba ----------
  progressPlant(c, dt) {
    if (!c.hasBomb || this.state !== 'live') return false;
    const zone = this.G.world.zoneAt(c.pos.x, c.pos.z);
    if (!zone || !c.onGround) {
      if (c.isPlayer || c.isRemote) { c.zoneWarnT = (c.zoneWarnT || 0) - dt; if (c.zoneWarnT <= 0) { c.zoneWarnT = 1.5; this.say('notice', 'Bomba yalnızca A veya B bölgesine kurulabilir', 1.5, '', c); } }
      return false;
    }
    if (c.action !== 'plant') { c.action = 'plant'; c.actT = 0; if (c.isPlayer) c.switchTo('bomb', true); }
    if (c.actT === 0) this.G.audio.plantBeeps();
    c.actT += dt;
    if (c.actT >= ROUND.plantTime) { c.action = null; c.actT = 0; this.plantBomb(c, zone); }
    return true;
  }

  defuseTime(c) { return c.defuseKit ? ROUND.defuseKitTime : ROUND.defuseTime; }
  defuseFrac(c) { return c.action === 'defuse' ? (c.actT || 0) / this.defuseTime(c) : 0; }

  progressDefuse(c, dt) {
    const b = this.bomb;
    if (b.state !== 'planted' || c.team !== 'CT' || this.state !== 'live') return false;
    if (Math.hypot(b.pos.x - c.pos.x, b.pos.z - c.pos.z) > 1.6 || Math.abs(b.pos.y - c.pos.y) > 1.5) return false;
    if (b.defuser && b.defuser !== c && b.defuser.alive && b.defuser.action === 'defuse') return false;
    if (c.action !== 'defuse') {
      c.action = 'defuse'; c.actT = 0; this.G.audio.click(0.3, b.pos);
      if (c.isPlayer || c.isRemote) this.say('notice', c.defuseKit ? 'İmha ediliyor (kit ile 5 sn)…' : 'İmha ediliyor (10 sn)…', 1.5, '', c);
    }
    b.defuser = c;
    c.actT += dt;
    if (c.actT >= this.defuseTime(c)) {
      c.action = null; c.actT = 0;
      b.state = 'defused';
      c.money = Math.min(ECON.max, c.money + ECON.defuseReward);
      this.say('notice', `${c.name} bombayı imha etti!`, 3);
      this.endRound('CT', 'defuse');
    }
    return true;
  }

  cancelAction(c) {
    if (this.bomb.defuser === c) this.bomb.defuser = null;
    c.action = null; c.actT = 0;
  }

  plantBomb(c, zone) {
    const b = this.bomb, G = this.G;
    b.state = 'planted'; b.site = zone; b.timer = ROUND.bombTimer; b.beepT = 0; b.defuser = null;
    b.pos.copy(c.pos);
    c.hasBomb = false;
    c.money = Math.min(ECON.max, c.money + ECON.plantReward);
    this.bombMesh.position.copy(b.pos).setY(b.pos.y + 0.005);
    this.bombMesh.rotation.y = c.yaw;
    this.bombMesh.visible = true;
    this.say('big', `Bomba ${zone} bölgesine kuruldu!`, 2.5, '#ff5544');
    G.soundEvent(b.pos, 'plant', c.team, 80);
    if (c.isPlayer) c.switchTo(c.bestSlot(), true);
    this.onPlanted();
  }

  dropBomb(c) {
    const b = this.bomb;
    c.hasBomb = false;
    b.state = 'dropped';
    b.pos.copy(c.pos);
    this.bombMesh.position.copy(c.pos).setY(c.pos.y + 0.005);
    this.bombMesh.visible = true;
    if (this.state === 'live' || this.state === 'freeze') this.assignFetcher();
  }

  explode() {
    const b = this.bomb, G = this.G;
    b.state = 'exploded';
    this.bombMesh.visible = false;
    G.effects.explosion(b.pos, true);
    G.audio.explosion(b.pos, true);
    G.shake(b.pos, 1.6, 60);
    if (this.isHost) this.net.emit({ e: 'boom', p: [r2(b.pos.x), r2(b.pos.y), r2(b.pos.z)] });
    const sigma = 11.5;
    for (const c of this.chars) {
      if (!c.alive) continue;
      const d = c.pos.distanceTo(b.pos);
      const dmg = 500 * Math.exp(-(d * d) / (2 * sigma * sigma));
      if (dmg >= 1) c.applyDamage(dmg, 'chest', null, 'c4', 0.5, c.pos.clone().sub(b.pos).normalize(), true);
    }
    this.endRound('T', 'bomb');
  }

  // ---------- olaylar ----------
  onKill(victim, killer, weaponId, headshot) {
    const G = this.G;
    if (killer && killer !== victim && killer.team !== victim.team) {
      killer.kills++;
      const reward = (WEAPONS[weaponId] && WEAPONS[weaponId].killReward) || 300;
      killer.money = Math.min(ECON.max, killer.money + reward);
      if (killer.isPlayer) G.audio.ui('kill');
      if (killer.isPlayer || killer.isRemote) this.say('notice', `+$${reward} — ${victim.name} öldürüldü`, 1.6, '', killer);
    }
    if (victim.hasBomb) this.dropBomb(victim);
    if (victim.action) this.cancelAction(victim);
    G.hud.killfeed(killer, victim, weaponId, headshot);
    if (this.isHost) this.net.emit({ e: 'kill', k: killer ? killer.id : -1, v: victim.id, w: weaponId, hs: headshot ? 1 : 0 });
    if (victim.isPlayer) {
      G.hud.died(killer, weaponId, headshot);
      victim.vmFlash.visible = false;
    }
    if (this.bomb.planted && victim.team === 'CT' && victim.objective && victim.objective.kind === 'defuse') this.assignDefuser();
  }

  markSpotted(enemy, byTeam) {
    const team = byTeam || (enemy.team === 'T' ? 'CT' : 'T');
    this.spotted[team].set(enemy, this.G.time);
  }

  botSpotted(bot, enemy) {
    const G = this.G;
    for (const m of this.bots) {
      if (m === bot || !m.alive || m.team !== bot.team || m.visible) continue;
      if (m.pos.distanceTo(enemy.pos) < 25) { m.alertPos = enemy.pos.clone(); m.alertUntil = G.time + 2; }
    }
    if (bot.team !== 'CT' || this.bomb.planted || this.state !== 'live') return;
    let site = null;
    for (const s of ['A', 'B']) if (enemy.pos.distanceTo(G.world.zoneCenter[s]) < 24) site = s;
    if (!site || G.time - this.calloutT[site] < 6) return;
    this.calloutT[site] = G.time;
    const n = this.chars.filter(c => c.team === 'T' && c.alive && c.pos.distanceTo(G.world.zoneCenter[site]) < 30).length;
    for (const m of this.bots) {
      if (!m.alive || m.team !== 'CT' || m.visible || m.role === site) continue;
      if (Math.random() < (n >= 2 ? 0.7 : 0.35)) {
        const SPOTS = G.world.spots;
        const spots = site === 'A' ? SPOTS.holdA : SPOTS.holdB;
        const s = pick(spots);
        m.role = site;
        m.setObjective({ kind: 'hold', pos: G.world.cellCenter(s.c, s.r), look: G.world.cellCenter(s.look[0] | 0, s.look[1] | 0) });
      }
    }
  }

  // ---------- strateji ----------
  assignObjectives() {
    const G = this.G, W = G.world, SPOTS = W.spots;
    const site = this.tSite = Math.random() < 0.5 ? 'A' : 'B';
    const tBots = this.bots.filter(b => b.team === 'T' && b.alive);
    tBots.forEach((b, i) => {
      let s = site;
      if (!b.hasBomb && tBots.length > 2 && i === tBots.length - 1 && Math.random() < 0.35) s = site === 'A' ? 'B' : 'A';
      const route = pick(SPOTS.routes[s]);
      const wps = route.map(([c, r]) => W.cellCenter(c, r));
      const [zc, zr] = pick(W.zones[s]);
      b.setObjective({ kind: 'site', site: s, pos: W.cellCenter(zc, zr), waypoints: wps, look: W.zoneCenter[s] });
    });
    const ctBots = this.bots.filter(b => b.team === 'CT' && b.alive);
    const roles = shuffle(['A', 'B', 'A', 'B', 'MID']).slice(0, ctBots.length);
    if (ctBots.length && !roles.includes('A')) roles[0] = 'A';
    const used = new Set();
    ctBots.forEach((b, i) => {
      const role = roles[i] || 'A';
      b.role = role;
      const list = role === 'A' ? SPOTS.holdA : role === 'B' ? SPOTS.holdB : SPOTS.holdMid;
      const s = list.find(x => !used.has(x)) || pick(list);
      used.add(s);
      b.setObjective({ kind: 'guard', pos: W.cellCenter(s.c, s.r), look: W.cellCenter(s.look[0] | 0, s.look[1] | 0) });
    });
  }

  assignFetcher() {
    const ts = this.bots.filter(b => b.team === 'T' && b.alive);
    if (!ts.length) return;
    ts.sort((a, b) => a.pos.distanceTo(this.bomb.pos) - b.pos.distanceTo(this.bomb.pos));
    ts[0].setObjective({ kind: 'fetch', pos: this.bomb.pos.clone() });
  }

  onPickup(c) {
    if (c instanceof Bot) {
      const W = this.G.world, s = this.tSite;
      const [zc, zr] = pick(W.zones[s]);
      c.setObjective({ kind: 'site', site: s, pos: W.cellCenter(zc, zr), look: W.zoneCenter[s] });
    } else this.say('notice', 'Bombayı aldın! (5 tuşu)', 2, '', c);
  }

  onPlanted() {
    const G = this.G, b = this.bomb;
    this.bots.filter(x => x.team === 'T' && x.alive).forEach((t, i) => {
      const p = G.nav.randomCellNear(b.pos.x, b.pos.z, 3, 10);
      const look = i % 2 ? b.pos.clone() : p.clone().add(p.clone().sub(b.pos).setY(0).normalize().multiplyScalar(10));
      t.setObjective({ kind: 'hold', pos: p, look });
    });
    this.assignDefuser();
  }

  assignDefuser() {
    const G = this.G, b = this.bomb;
    const cts = this.bots.filter(x => x.team === 'CT' && x.alive);
    if (!cts.length) return;
    cts.sort((x, y) => x.pos.distanceTo(b.pos) - y.pos.distanceTo(b.pos));
    cts.forEach((c, i) => {
      if (i === 0) c.setObjective({ kind: 'defuse', pos: b.pos.clone() });
      else c.setObjective({ kind: 'hold', pos: G.nav.randomCellNear(b.pos.x, b.pos.z, 2, 7), look: b.pos.clone() });
    });
  }

  spectateTarget(p) {
    const ok = c => c && c.alive && this.chars.includes(c);
    if (ok(this.specTarget)) return this.specTarget;
    this.specTarget = this.chars.find(c => c.alive && c.team === p.team) || this.chars.find(c => c.alive) || null;
    return this.specTarget;
  }
  nextSpectate(p) {
    const list = this.chars.filter(c => c.alive && c.team === p.team);
    const all = list.length ? list : this.chars.filter(c => c.alive);
    if (!all.length) return;
    const i = all.indexOf(this.specTarget);
    this.specTarget = all[(i + 1) % all.length];
  }

  // ---------- güncelleme ----------
  update(dt, inp) {
    const G = this.G;
    if (this.state === 'menu' || this.state === 'over') return;
    if (this.isClient) { this.clientUpdate(dt, inp); return; }
    if (this.state === 'freeze') {
      this.timer -= dt;
      if (this.timer <= 0) { this.state = 'live'; this.timer = ROUND.time; G.audio.ui('go'); G.hud.bigMessage('Başla!', 1.2); }
    } else if (this.state === 'live') {
      const b = this.bomb;
      if (!b.planted) this.timer -= dt;
      const aliveT = this.chars.filter(c => c.alive && c.team === 'T').length;
      const aliveCT = this.chars.filter(c => c.alive && c.team === 'CT').length;
      if (b.planted) {
        b.timer -= dt;
        this.bombBeep(dt);
        if (b.timer <= 0) this.explode();
        else if (aliveCT === 0) this.endRound('T', 'elim');
      } else if (aliveCT === 0) this.endRound('T', 'elim');
      else if (aliveT === 0) this.endRound('CT', 'elim');
      else if (this.timer <= 0) this.endRound('CT', 'time');
      this.fetchCheckT = (this.fetchCheckT || 0) - dt;
      if (this.state === 'live' && b.state === 'dropped' && this.fetchCheckT <= 0) {
        this.fetchCheckT = 1.5;
        if (!this.bots.some(x => x.alive && x.team === 'T' && x.objective && x.objective.kind === 'fetch')) this.assignFetcher();
      }
      if (this.state === 'live' && !b.planted && this.timer < 35 && !this.rushOrdered) {
        this.rushOrdered = true;
        const W = G.world;
        for (const t of this.bots) if (t.team === 'T' && t.alive) {
          const [zc, zr] = pick(W.zones[this.tSite]);
          t.setObjective({ kind: 'site', site: this.tSite, pos: W.cellCenter(zc, zr), look: W.zoneCenter[this.tSite] });
        }
        if (b.state === 'dropped') this.assignFetcher();
      }
    } else if (this.state === 'post') {
      this.timer -= dt;
      if (this.timer <= 0) {
        if (this.winner) {
          this.state = 'over';
          if (this.isHost) this.net.emit({ e: 'over', w: this.winner });
          G.hud.matchOver(this);
        } else this.startRound();
      }
    }

    this.player.update(dt, inp);
    if (!this.player.alive && inp.firePressed) this.nextSpectate(this.player);
    for (const c of this.chars) if (c !== this.player) c.update(dt);
    this.separate();

    if (this.bomb.state === 'dropped') {
      for (const c of this.chars) {
        if (!c.alive || c.team !== 'T') continue;
        if (Math.hypot(c.pos.x - this.bomb.pos.x, c.pos.z - this.bomb.pos.z) < 1.1 && Math.abs(c.pos.y - this.bomb.pos.y) < 1.2) {
          c.hasBomb = true; this.bomb.state = 'carried'; this.bomb.carrier = c;
          this.bombMesh.visible = false;
          this.onPickup(c);
          break;
        }
      }
    }
    this.playerSpotting(dt);
  }

  bombBeep(dt) {
    const b = this.bomb, G = this.G;
    b.beepT -= dt;
    if (b.beepT <= 0) {
      b.beepT = Math.max(0.12, 0.95 * (b.timer / ROUND.bombTimer));
      G.audio.beep(b.pos, b.timer < 10);
      this.bombMesh.userData.light.visible = true;
      setTimeout(() => { this.bombMesh.userData.light.visible = false; }, 80);
    }
  }

  playerSpotting(dt) {
    const G = this.G;
    this.playerSpotT = (this.playerSpotT || 0) - dt;
    if (this.playerSpotT > 0 || !this.player.alive) return;
    this.playerSpotT = 0.2;
    const p = this.player, eye = p.eyePos(new THREE.Vector3()), f = p.forward(new THREE.Vector3());
    for (const c of this.chars) {
      if (!c.alive || c.team === p.team) continue;
      const h = c.eyePos(new THREE.Vector3());
      const to = h.clone().sub(eye); const d = to.length(); to.divideScalar(d);
      if (to.dot(f) < 0.5 || d > 90) continue;
      if (lineClear(G.world.boxes, eye, h) && !G.grenades.smokeBlocks(eye, h)) this.markSpotted(c, p.team);
    }
  }

  separate() {
    const cs = this.chars;
    for (let i = 0; i < cs.length; i++) {
      const a = cs[i]; if (!a.alive) continue;
      for (let j = i + 1; j < cs.length; j++) {
        const b = cs[j]; if (!b.alive) continue;
        const dx = b.pos.x - a.pos.x, dz = b.pos.z - a.pos.z;
        if (Math.abs(a.pos.y - b.pos.y) > 1.6) continue;
        const d2 = dx * dx + dz * dz, min = 0.72;
        if (d2 >= min * min || d2 < 1e-8) continue;
        const d = Math.sqrt(d2), push = (min - d) / 2, nx = dx / d, nz = dz / d;
        const boxes = this.G.world.boxes;
        const movable = c => !(c.isNet || c.isRemote);
        const ka = movable(a) ? (movable(b) ? push : push * 2) : 0, kb = movable(b) ? (movable(a) ? push : push * 2) : 0;
        const ax = a.pos.x - nx * ka, az = a.pos.z - nz * ka, bx = b.pos.x + nx * kb, bz = b.pos.z + nz * kb;
        if (ka && !overlapAt(boxes, ax, a.pos.y, az, a)) { a.pos.x = ax; a.pos.z = az; }
        if (kb && !overlapAt(boxes, bx, b.pos.y, bz, b)) { b.pos.x = bx; b.pos.z = bz; }
      }
    }
  }

  // =====================================================================
  //  ÇOK OYUNCULU — HOST TARAFI
  // =====================================================================
  buildSnapshot() {
    const b = this.bomb, now = this.G.time;
    const spotT = this.spotted.T, spotCT = this.spotted.CT;
    return {
      t: 'snap', T: r3(this.G.time),
      g: { s: this.state, tm: r2(this.timer), r: this.round, sc: [this.score.T, this.score.CT], b: [b.state, r2(b.pos.x), r2(b.pos.y), r2(b.pos.z), r2(b.timer), b.site] },
      c: this.chars.map(c => {
        let f = (c.alive ? 1 : 0) | (c.hasBomb ? 2 : 0) | (c.defuseKit ? 4 : 0) | (c.helmet ? 8 : 0) | (c.onGround ? 16 : 0) | (c.scope ? 32 : 0);
        const st = spotT.get(c), sct = spotCT.get(c);
        if (st !== undefined && now - st < 1) f |= 64;
        if (sct !== undefined && now - sct < 1) f |= 128;
        return [c.id, r2(c.pos.x), r2(c.pos.y), r2(c.pos.z), r3(c.yaw), r3(c.pitch), r2(c.crouch), r2(c.vel.x), r2(c.vel.z), f,
          c.hp, c.armor, c.money, c.kills, c.deaths, c.weaponId(), c.action === 'plant' ? 1 : c.action === 'defuse' ? 2 : 0, r2(c.actT || 0), c.spawnSeq || 0];
      }),
    };
  }

  snapshotFor(netId) {
    const c = this.byNet.get(netId);
    if (!c) return null;
    const inv = c.inv, w = x => x ? [x.id, x.mag, x.reserve] : null;
    return { iq: c.invSeq || 0, ir: c.invReset || 0, inv: { p: w(inv.primary), s: w(inv.secondary), g: GRENADES.map(t => inv[t] || 0) } };
  }

  remoteState(netId, m) {
    const c = this.byNet.get(netId);
    if (!c || !c.alive || m.sq !== c.spawnSeq || !Array.isArray(m.p)) return;
    c.applyState(m);
  }

  remoteShot(netId, m) {
    const c = this.byNet.get(netId);
    if (!c || !c.alive || !m.e) return;
    const def = WEAPONS[m.w];
    if (!def || !def.damage) return;
    c.remoteWeapon = m.w;
    const q = m.q ? 1 : 0;
    if (!q) this.G.soundEvent(c.pos, 'shot', c.team, def.sound === 'silenced' ? 12 : 45);
    showShotFx(this.G, c, m.e, m.k, m.n, m.w, m.m, q);
    this.net.emit({ e: 'fx', s: c.id, w: m.w, x: m.e, k: m.k, n: m.n, m: m.m, q }, netId);
    if (m.h) {
      const t = this.byId.get(m.h.id);
      if (t && t.alive && t.team !== c.team && PARTS.has(m.h.p)) {
        const dmg = def.damage * Math.pow(def.rangeMod || 1, Math.max(0, +m.h.d || 0) / 12.7);
        const dir = new THREE.Vector3(...(m.dir || [0, 0, -1]));
        t.applyDamage(dmg, m.h.p, c, m.w, def.armorPen ?? 1, dir);
      }
    }
  }

  remoteKnife(netId, m) {
    const c = this.byNet.get(netId);
    if (!c || !c.alive) return;
    this.G.audio.knife(false);
    const t = this.byId.get(m.id);
    if (t && t.alive && t.team !== c.team && t.pos.distanceTo(c.pos) < 3.5) {
      const dmg = Math.max(0, Math.min(180, +m.dmg || 0));
      t.applyDamage(dmg, PARTS.has(m.p) ? m.p : 'chest', c, 'knife', 0.85, t.pos.clone().sub(c.pos).normalize());
    }
  }

  remoteNade(netId, m) {
    const c = this.byNet.get(netId);
    if (!c || !c.alive || !GRENADES.includes(m.ty) || c.inv[m.ty] <= 0) return;
    c.inv[m.ty]--;
    this.G.grenades.throw(c, m.ty, new THREE.Vector3(...m.o), new THREE.Vector3(...m.v));
  }

  remoteBuy(netId, item) {
    const c = this.byNet.get(netId);
    if (!c) return 'Oyuncu bulunamadı';
    if (!this.canBuy(c)) return 'Satın alma süresi bitti veya doğma bölgesinde değilsin';
    return this.buy(c, item);
  }

  // oyuncunun bağlantısı koptu / geri geldi (yeri saklanıyor)
  remoteAway(netId, name, away) {
    const c = this.byNet.get(netId);
    if (!c) return;
    c.away = away;
    if (away) {
      c.vel.set(0, 0, 0); c.useHeld = false;
      if (c.netPos) c.netPos.copy(c.pos);
      if (c.alive && c.action) this.cancelAction(c);
      this.say('notice', `${name} bağlantısı koptu — bekleniyor`, 3);
    } else {
      this.say('notice', `${name} geri döndü`, 3);
    }
  }

  remoteLeft(netId, name) {
    const c = this.byNet.get(netId);
    if (!c) return;
    if (c.alive) { if (c.hasBomb) this.dropBomb(c); if (c.action) this.cancelAction(c); c.alive = false; }
    c.dispose();
    this.chars = this.chars.filter(x => x !== c);
    this.index();
    this.say('notice', `${name} oyundan ayrıldı`, 3);
    if (this.isHost) this.net.emit({ e: 'left', id: c.id });
  }

  // =====================================================================
  //  ÇOK OYUNCULU — İSTEMCİ TARAFI
  // =====================================================================
  localState() {
    const p = this.player;
    if (!p || !p.alive) return null;
    return {
      t: 'st', sq: p.spawnSeq, p: [r2(p.pos.x), r2(p.pos.y), r2(p.pos.z)], v: [r2(p.vel.x), r2(p.vel.y), r2(p.vel.z)],
      y: r3(p.yaw), pi: r3(p.pitch), c: r2(p.crouch), g: p.onGround ? 1 : 0, w: p.weaponId(), s: p.scope || 0, u: p.useHeld ? 1 : 0,
    };
  }

  renderTime() {
    if (this.clockOff === null) return 0;
    return performance.now() / 1000 + this.clockOff - NET.interpDelay;
  }

  applySnapshot(m) {
    const G = this.G;
    const est = m.T - performance.now() / 1000;
    if (this.clockOff === null || Math.abs(est - this.clockOff) > 1) this.clockOff = est;
    else this.clockOff += (est - this.clockOff) * 0.08;
    const g = m.g, prev = this.state;
    if (this.state !== 'over') this.state = g.s;
    this.timer = g.tm; this.round = g.r; this.score.T = g.sc[0]; this.score.CT = g.sc[1];
    const b = this.bomb, bs = g.b;
    b.state = bs[0]; b.pos.set(bs[1], bs[2], bs[3]); b.timer = bs[4]; b.site = bs[5];
    this.bombMesh.visible = b.state === 'dropped' || b.state === 'planted';
    if (this.bombMesh.visible) this.bombMesh.position.copy(b.pos).setY(b.pos.y + 0.005);
    if (prev === 'freeze' && this.state === 'live') { G.audio.ui('go'); G.hud.bigMessage('Başla!', 1.2); }
    const p = this.player;
    for (const e of m.c) {
      const c = this.byId.get(e[0]);
      if (!c) continue;
      const f = e[9];
      const alive = !!(f & 1);
      c.hasBomb = !!(f & 2); c.defuseKit = !!(f & 4); c.helmet = !!(f & 8);
      c.hp = e[10]; c.armor = e[11]; c.money = e[12]; c.kills = e[13]; c.deaths = e[14];
      c.action = e[16] === 1 ? 'plant' : e[16] === 2 ? 'defuse' : null; c.actT = e[17];
      if (c.team !== p.team) {
        if (f & (p.team === 'T' ? 64 : 128)) this.spotted[p.team].set(c, G.time);
      }
      const seq = e[18];
      if (c === p) {
        if (seq !== p.spawnSeq) { this.respawnLocal(e, seq); if (!alive) p.deathT = 3; }
        if (!alive && p.alive) { p.alive = false; p.deathT = p.deathT || 0; p.vel.set(0, 0, 0); p.vmFlash.visible = false; p.useHeld = false; }
      } else {
        if (seq !== c.spawnSeq) { c.spawnSeq = seq; c.snapTo(); c.deathT = 0; }
        if (!alive && c.alive) c.deathT = 0;
        c.alive = alive;
        c.wid = e[15]; c.scope = (f & 32) ? 1 : 0;
        c.push(m.T, e);
      }
    }
    if (m.me) this.applyInventory(m.me);
  }

  respawnLocal(e, seq) {
    const p = this.player;
    p.spawnSeq = seq;
    p.pos.set(e[1], e[2], e[3]); p.yaw = e[4]; p.pitch = 0;
    p.vel.set(0, 0, 0); p.crouch = 0; p.height = PHYS.standHeight;
    p.alive = true; p.deathT = 0; p.reloadT = 0; p.scope = 0; p.rescope = 0; p.recoil = 0; p.blind = 0; p.tagT = 0;
    p.useHeld = false; p.throwT = 0;
    p.slot = p.bestSlot(); p.vmId = null; p.refreshViewmodel(); p.deployT = 0;
    this.specTarget = null;
  }

  applyInventory(me) {
    const p = this.player;
    if (me.iq === p.invSeqApplied && me.ir === p.invResetApplied) return;
    const full = me.ir !== p.invResetApplied;
    p.invSeqApplied = me.iq; p.invResetApplied = me.ir;
    const oldP = p.inv.primary, oldS = p.inv.secondary;
    const conv = (a, old) => { if (!a) return null; if (!full && old && old.id === a[0]) return old; return { id: a[0], mag: a[1], reserve: a[2] }; };
    const np = conv(me.inv.p, oldP), ns = conv(me.inv.s, oldS);
    const gotPrimary = np && (!oldP || oldP.id !== np.id) && !full;
    const gotSecondary = ns && (!oldS || oldS.id !== ns.id) && !full;
    p.inv.primary = np; p.inv.secondary = ns;
    GRENADES.forEach((t, i) => { p.inv[t] = (me.inv.g && me.inv.g[i]) || 0; });
    if (gotPrimary) p.switchTo('primary', true);
    else if (gotSecondary) p.switchTo('secondary', true);
    if (full) p.slot = p.bestSlot();
    if (!p.availableSlots().includes(p.slot)) p.switchTo(p.bestSlot(), true);
  }

  netEvent(m) {
    const G = this.G, p = this.player;
    const C = id => this.byId.get(id) || null;
    switch (m.e) {
      case 'kill': {
        const k = C(m.k), v = C(m.v);
        if (!v) break;
        G.hud.killfeed(k, v, m.w, !!m.hs);
        if (v === p) { p.alive = false; p.deathT = 0; p.vel.set(0, 0, 0); p.vmFlash.visible = false; G.hud.died(k, m.w, !!m.hs); }
        else { v.alive = false; v.deathT = 0; }
        if (k === p && v !== p) G.audio.ui('kill');
        break;
      }
      case 'fx': { const s = C(m.s); if (s) showShotFx(G, s, m.x, m.k, m.n, m.w, m.m, m.q); break; }
      case 'nade': G.grenades.throwVisual(m.id, m.ty, m.o, m.v); break;
      case 'det': G.grenades.detonateVisual(m.id, m.ty, m.p, m.f); break;
      case 'fireout': G.grenades.fireOut(m.id, false); break;
      case 'hurt': if (p.alive) p.onHurt(m.d, C(m.a)); break;
      case 'flash': p.flashed(m.d); break;
      case 'msg': if (m.k === 'big') G.hud.bigMessage(m.x, m.d, m.c); else G.hud.notice(m.x, m.d); break;
      case 'rs':
        this.round = m.r;
        G.effects.clear(); G.grenades.clear();
        this.spotted.T.clear(); this.spotted.CT.clear();
        this.bomb.state = 'none'; this.bombMesh.visible = false;
        this.state = 'freeze'; this.timer = ROUND.freeze;
        for (const s of ['primary', 'secondary']) if (p.inv[s]) { const d = WEAPONS[p.inv[s].id]; const tot = p.inv[s].mag + p.inv[s].reserve; p.inv[s].mag = Math.min(d.mag, tot); p.inv[s].reserve = Math.max(0, tot - p.inv[s].mag); }
        G.hud.roundStart(this);
        break;
      case 're': {
        const won = m.w === p.team;
        G.audio.ui(won ? 'win' : 'lose');
        G.hud.roundEnd(m.w, m.ti, m.wy, won);
        this.state = 'post';
        break;
      }
      case 'boom': {
        const v = new THREE.Vector3(...m.p);
        G.effects.explosion(v, true); G.audio.explosion(v, true); G.shake(v, 1.6, 60);
        this.bombMesh.visible = false;
        break;
      }
      case 'over': this.winner = m.w; this.state = 'over'; G.hud.matchOver(this); break;
      case 'buyres': G.hud.buyResult(m.err); break;
      case 'left': {
        const c = C(m.id);
        if (c) { c.dispose(); this.chars = this.chars.filter(x => x !== c); this.index(); G.hud.notice(`${c.name} oyundan ayrıldı`, 3); }
        break;
      }
      case 'tolobby': if (G.onToLobby) G.onToLobby(); break;
    }
  }

  clientUpdate(dt, inp) {
    const G = this.G;
    if (this.state === 'freeze') this.timer = Math.max(0, this.timer - dt);
    else if (this.state === 'live' && !this.bomb.planted) this.timer = Math.max(0, this.timer - dt);
    else if (this.state === 'post') this.timer = Math.max(0, this.timer - dt);
    if (this.bomb.planted && this.state === 'live') { this.bomb.timer = Math.max(0, this.bomb.timer - dt); this.bombBeep(dt); }
    this.player.update(dt, inp);
    if (!this.player.alive && inp.firePressed) this.nextSpectate(this.player);
    const rt = this.renderTime();
    for (const c of this.chars) if (c !== this.player) c.update(dt, rt);
    // yerel oyuncuyu diğerlerinin içinden it
    const p = this.player;
    if (p.alive) for (const c of this.chars) {
      if (c === p || !c.alive) continue;
      const dx = p.pos.x - c.pos.x, dz = p.pos.z - c.pos.z, d = Math.hypot(dx, dz);
      if (d < 0.7 && d > 1e-4 && Math.abs(p.pos.y - c.pos.y) < 1.6) {
        const nx = p.pos.x + dx / d * (0.7 - d), nz = p.pos.z + dz / d * (0.7 - d);
        if (!overlapAt(G.world.boxes, nx, p.pos.y, nz, p)) { p.pos.x = nx; p.pos.z = nz; }
      }
    }
    this.playerSpotting(dt);
  }
}

function overlapAt(boxes, x, y, z, c) {
  for (const b of boxes) {
    if (x + c.hw > b.minX && x - c.hw < b.maxX && z + c.hw > b.minZ && z - c.hw < b.maxZ && y + c.height > b.minY && y < b.maxY - 0.01) return true;
  }
  return false;
}
