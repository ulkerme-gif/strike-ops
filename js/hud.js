// Ekran arayüzü: can, cephane, zaman, radar, öldürme akışı, satın alma, skor tablosu
import { WEAPONS, SHOP, ROUND, TEAM_NAMES, CELL } from './config.js';

const $ = id => document.getElementById(id);
const WNAME = { knife: 'BIÇAK', c4: 'C4', he: 'HE', flash: 'FLAŞ', smoke: 'SİS' };
const wShort = id => (WEAPONS[id] ? WEAPONS[id].name : id).toUpperCase();

export class Hud {
  constructor(G) {
    this.G = G;
    this.el = {};
    for (const id of ['hud', 'radar', 'timer', 'score-t', 'score-ct', 'alive-t', 'alive-ct', 'round-label', 'killfeed', 'crosshair', 'hitmarker', 'big-msg', 'notice', 'progress', 'progress-label', 'progress-fill', 'money', 'hp', 'armor', 'helmet', 'hpfill', 'inv', 'weapon-name', 'mag', 'reserve', 'bomb-icon', 'kit-icon', 'spectate', 'dmg-dir', 'scope', 'hurt', 'flash', 'buymenu', 'buy-items', 'buy-money', 'buy-msg', 'scoreboard', 'buyhint', 'netinfo', 't-weapons', 't-alt', 't-use'])
      this.el[id] = $(id);
    this.rctx = this.el.radar.getContext('2d');
    this.flashT = 0; this.flashMax = 0; this.hurtA = 0;
    this.noticeT = 0; this.bigT = 0; this.hitT = 0;
    this.buyOpen = false;
    this.cache = {};
    this.radarT = 0;
    this.el.crosshairParts = this.el.crosshair.querySelectorAll('i');
    $('buy-close').onclick = () => this.toggleBuy(false);
  }

  show(on) { this.el.hud.classList.toggle('hidden', !on); }

  set(key, val, fn) {
    if (this.cache[key] === val) return;
    this.cache[key] = val;
    fn(val);
  }

  // ---------- mesajlar ----------
  notice(text, dur = 2) {
    this.el.notice.textContent = text;
    this.el.notice.classList.add('on');
    this.noticeT = dur;
  }
  bigMessage(html, dur = 2, color = '') {
    this.el['big-msg'].innerHTML = html;
    this.el['big-msg'].style.color = color;
    this.el['big-msg'].classList.add('on');
    this.bigT = dur;
  }
  hitmarker(head, killed) {
    const h = this.el.hitmarker;
    h.classList.toggle('hs', !!head);
    h.classList.add('on');
    this.hitT = killed ? 0.25 : 0.12;
  }
  damageFrom(angle, dmg) {
    this.hurtA = Math.min(0.9, this.hurtA + 0.25 + dmg / 120);
    if (angle === null || angle === undefined) return;
    const a = document.createElement('div');
    a.className = 'arc';
    a.style.transform = `rotate(${-angle}rad)`;
    this.el['dmg-dir'].appendChild(a);
    requestAnimationFrame(() => { a.style.opacity = '0'; });
    setTimeout(() => a.remove(), 700);
  }
  flash(dur) { this.flashT = dur; this.flashMax = dur; }

  killfeed(killer, victim, weaponId, headshot) {
    const d = document.createElement('div');
    const me = this.G.game.player;
    if (killer === me || victim === me) d.className = 'mine';
    const w = WNAME[weaponId] || wShort(weaponId);
    const kn = killer && killer !== victim ? `<span class="${killer.team}">${esc(killer.name)}</span>` : '';
    d.innerHTML = `${kn}<span class="w">${weaponId === 'c4' ? '💥' : '▸ ' + w}</span>${headshot ? '<span class="hs">◉ KAFA</span>' : ''}<span class="${victim.team}">${esc(victim.name)}</span>`;
    this.el.killfeed.appendChild(d);
    while (this.el.killfeed.children.length > 6) this.el.killfeed.firstChild.remove();
    setTimeout(() => d.remove(), 7000);
  }

  died(killer, weaponId, headshot) {
    if (killer && killer !== this.G.game.player) this.bigMessage(`Öldün<small>${esc(killer.name)} · ${WNAME[weaponId] || wShort(weaponId)}${headshot ? ' · kafadan' : ''} · ${killer.hp} can kaldı</small>`, 3, '#ff8070');
    else this.bigMessage('Öldün', 2.5, '#ff8070');
  }

  roundStart(game) {
    this.el.killfeed.innerHTML = '';
    this.el['round-label'].textContent = `RAUNT ${game.round}`;
    this.bigMessage(`Raunt ${game.round}<small>${TEAM_NAMES[game.player.team]} · B ile satın al</small>`, 2.5);
    this.flashT = 0; this.hurtA = 0;
    if (game.round === 1 && !this.G.isTouch) setTimeout(() => this.notice('Satın alma menüsü: B · Skor: Tab', 3), 1200);
  }
  roundEnd(winner, title, why, won) {
    this.bigMessage(`${title}<small>${why}</small>`, 4.5, winner === 'T' ? 'var(--t)' : 'var(--ct)');
  }
  matchOver(game) {
    const won = game.winner === game.player.team;
    $('over-title').textContent = won ? 'ZAFER!' : 'MAĞLUBİYET';
    $('over-score').innerHTML = `<span class="T">${game.score.T}</span> : <span class="CT">${game.score.CT}</span>`;
    const rows = [...game.chars].sort((a, b) => b.kills - a.kills).map(c => `<tr><td style="color:var(--${c.team === 'T' ? 't' : 'ct'})">${esc(c.name)}</td><td>${c.kills} / ${c.deaths}</td></tr>`).join('');
    $('over-table').innerHTML = `<table>${rows}</table>`;
    const mpClient = game.isClient, mpHost = game.isHost;
    $('again').classList.toggle('hidden', mpClient);
    $('again').textContent = mpHost ? 'Yeni maç (aynı oda)' : 'Tekrar oyna';
    $('over-lobby').classList.toggle('hidden', !mpHost);
    $('over-wait').classList.toggle('hidden', !mpClient);
    $('over').classList.remove('hidden');
    this.G.onMatchOver();
  }

  // ---------- satın alma ----------
  toggleBuy(force) {
    const game = this.G.game, p = game.player;
    const open = force !== undefined ? force : !this.buyOpen;
    if (open && !game.canBuy(p)) { this.notice('Satın alma süresi bitti veya doğma bölgesinde değilsin', 1.6); this.G.audio.ui('deny'); return; }
    this.buyOpen = open;
    this.el.buymenu.classList.toggle('hidden', !open);
    if (open) this.renderBuy();
    this.G.onBuyMenu(open);
  }

  renderBuy() {
    const game = this.G.game, p = game.player;
    const items = SHOP.filter(s => !s.team || s.team === p.team);
    const cats = [['TABANCALAR', ['glock', 'usp', 'deagle']], ['SİLAHLAR', ['mp9', 'ak47', 'm4a1', 'awp']], ['EKİPMAN', ['vest', 'vesthelm', 'kit']], ['BOMBALAR', ['he', 'flash', 'smoke']]];
    let html = '';
    for (const [title, ids] of cats) {
      const list = items.filter(i => ids.includes(i.id));
      if (!list.length) continue;
      html += `<div class="cat">${title}</div>`;
      for (const it of list) {
        const name = it.name || WEAPONS[it.id].name;
        const price = game.itemPrice(p, it.id);
        const owned = (WEAPONS[it.id] && WEAPONS[it.id].slot !== 'grenade' && p.inv[WEAPONS[it.id].slot] && p.inv[WEAPONS[it.id].slot].id === it.id) || (it.id === 'kit' && p.defuseKit) || (it.id === 'vesthelm' && p.helmet && p.armor >= 100) || (it.id === 'vest' && p.armor >= 100);
        html += `<button class="item ${price > p.money ? 'no' : ''} ${owned ? 'owned' : ''}" data-id="${it.id}"><span><span class="k">${it.key}</span>${name}</span><span class="p">$${price}</span></button>`;
      }
    }
    this.el['buy-items'].innerHTML = html;
    this.el['buy-items'].querySelectorAll('button').forEach(b => b.onclick = () => this.buyItem(b.dataset.id));
    this.el['buy-money'].textContent = '$' + p.money;
  }

  buyItem(id) {
    const game = this.G.game, p = game.player;
    if (!game.canBuy(p)) { this.toggleBuy(false); return; }
    if (game.isClient) { this.G.net.send({ t: 'buy', item: id }); this.el['buy-msg'].textContent = '…'; return; }
    const err = game.buy(p, id);
    this.buyResult(err);
  }

  buyResult(err) {
    this.el['buy-msg'].textContent = err || '';
    this.G.audio.ui(err ? 'deny' : 'buy');
    if (this.buyOpen) this.renderBuy();
  }

  buyKey(key) {
    const p = this.G.game.player;
    const it = SHOP.find(s => s.key.toLowerCase() === key.toLowerCase() && (!s.team || s.team === p.team));
    if (it) this.buyItem(it.id);
  }

  // ---------- skor tablosu ----------
  scoreboard(show) {
    const sb = this.el.scoreboard;
    if (!show) { sb.classList.add('hidden'); return; }
    const game = this.G.game, me = game.player;
    let html = '';
    for (const team of ['CT', 'T']) {
      const list = game.chars.filter(c => c.team === team).sort((a, b) => b.kills - a.kills);
      const mp = !!game.net;
      html += `<h3 class="${team}"><span>${TEAM_NAMES[team]}</span><span>${game.score[team]}</span></h3><table><tr><th>OYUNCU</th><th>PARA</th><th>LEŞ</th><th>ÖLÜM</th>${mp ? '<th>PİNG</th>' : ''}</tr>`;
      for (const c of list) {
        const money = c.team === me.team ? '$' + c.money : '';
        const isBot = c.isBot || (c.diff !== undefined);
        let ping = '';
        if (mp) { const pg = c.netId !== undefined && c.netId !== null ? this.G.net.pingOf(c.netId) : null; ping = isBot ? 'BOT' : (c.netId === 0 ? 'HOST' : (pg === -1 || c.away ? 'KOPTU' : (pg ? pg + ' ms' : '—'))); }
        html += `<tr class="${c.alive ? '' : 'dead'} ${c === me ? 'me' : ''}"><td>${esc(c.name)}${c.hasBomb && c.team === me.team ? ' 💣' : ''}</td><td>${money}</td><td>${c.kills}</td><td>${c.deaths}</td>${mp ? `<td class="ping">${ping}</td>` : ''}</tr>`;
      }
      html += '</table>';
    }
    sb.innerHTML = html;
    sb.classList.remove('hidden');
  }

  // ---------- her kare ----------
  update(dt) {
    const G = this.G, game = G.game, p = game.player;
    if (!p) return;
    const el = this.el;
    // zamanlayıcı
    let tstr, tcls = '';
    if (game.state === 'freeze') { tstr = fmt(game.timer); tcls = 'freeze'; }
    else if (game.bomb.planted && game.state === 'live') { tstr = 'C4'; tcls = 'bomb'; }
    else tstr = fmt(game.state === 'live' ? game.timer : 0);
    this.set('timer', tstr + tcls, () => { el.timer.textContent = tstr; el.timer.className = tcls; });
    this.set('score', game.score.T + ':' + game.score.CT, () => { el['score-t'].textContent = game.score.T; el['score-ct'].textContent = game.score.CT; });
    for (const team of ['T', 'CT']) {
      const list = game.chars.filter(c => c.team === team);
      const key = list.map(c => c.alive ? 1 : 0).join('');
      this.set('alive' + team, key, () => { el['alive-' + team.toLowerCase()].innerHTML = list.map(c => `<i class="${c.alive ? '' : 'dead'}"></i>`).join(''); });
    }
    // can / para
    this.set('hp', p.hp, v => { el.hp.textContent = v; el.hp.classList.toggle('low', v <= 25); el.hpfill.style.width = v + '%'; });
    this.set('armor', p.armor + (p.helmet ? 'h' : ''), () => { el.armor.textContent = p.armor; el.helmet.classList.toggle('on', p.helmet); });
    this.set('money', p.money, v => { el.money.textContent = '$' + v; });
    // cephane
    const d = p.def(), ws = p.weaponState();
    let magTxt = '', resTxt = '';
    if (ws) { magTxt = ws.mag; resTxt = '/ ' + ws.reserve; }
    else if (d.slot === 'grenade') { magTxt = p.inv[d.id]; resTxt = ''; }
    this.set('ammo', magTxt + '|' + resTxt, () => {
      el.mag.textContent = magTxt; el.reserve.textContent = resTxt;
      el.mag.classList.toggle('low', ws ? ws.mag <= Math.ceil(WEAPONS[ws.id].mag * 0.2) : false);
    });
    this.set('wname', d.name + (p.reloadT > 0 ? ' · şarjör' : ''), v => { el['weapon-name'].textContent = v.toUpperCase(); });
    const invKey = [p.inv.primary && p.inv.primary.id, p.inv.secondary && p.inv.secondary.id, p.inv.he, p.inv.flash, p.inv.smoke, p.hasBomb, p.slot, p.grenadeType].join(',');
    this.set('inv', invKey, () => {
      const rows = [];
      if (p.inv.primary) rows.push(['1', WEAPONS[p.inv.primary.id].name, p.slot === 'primary']);
      if (p.inv.secondary) rows.push(['2', WEAPONS[p.inv.secondary.id].name, p.slot === 'secondary']);
      rows.push(['3', 'Bıçak', p.slot === 'knife']);
      const g = ['he', 'flash', 'smoke'].filter(t => p.inv[t] > 0).map(t => WNAME[t] + (p.inv[t] > 1 ? '×' + p.inv[t] : '')).join(' ');
      if (g) rows.push(['4', g, p.slot === 'grenade']);
      if (p.hasBomb) rows.push(['5', 'C4', p.slot === 'bomb']);
      el.inv.innerHTML = rows.map(([k, n, s]) => `<div class="${s ? 'sel' : ''}"><span class="k">${k}</span>${n}</div>`).join('');
    });
    this.set('bomb', p.hasBomb, v => el['bomb-icon'].classList.toggle('hidden', !v));
    this.set('kit', p.defuseKit && p.alive, v => el['kit-icon'].classList.toggle('hidden', !v));
    this.set('buyhint', game.canBuy(p) && !this.buyOpen, v => el.buyhint.classList.toggle('hidden', !v));
    if (this.buyOpen && !game.canBuy(p)) this.toggleBuy(false);
    if (this.buyOpen) this.set('buyst', [p.money, p.armor, p.helmet, p.defuseKit, invKey].join('|'), () => this.renderBuy());

    // nişangah
    const scoped = d.id === 'awp' && p.scope > 0;
    el.scope.classList.toggle('hidden', !(scoped && p.alive));
    const showCross = p.alive && !scoped && d.slot !== 'bomb';
    el.crosshair.style.display = showCross ? '' : 'none';
    if (showCross) {
      const fovR = 74 * Math.PI / 180;
      const px = (G.renderer.domElement.clientHeight / 2) / Math.tan(fovR / 2);
      const gap = Math.round(3 + Math.min(80, p.spreadNow() * px * 0.6));
      this.set('gap', gap, g => {
        const [t, b, l, r] = el.crosshairParts;
        t.style.top = (-g - 8) + 'px'; b.style.top = g + 'px'; l.style.left = (-g - 8) + 'px'; r.style.left = g + 'px';
      });
    }
    // ilerleme çubuğu
    if (p.action) {
      const need = p.action === 'plant' ? ROUND.plantTime : game.defuseTime(p);
      el.progress.classList.add('on');
      el['progress-label'].textContent = p.action === 'plant' ? 'Bomba kuruluyor…' : 'Bomba imha ediliyor…';
      el['progress-fill'].style.width = Math.min(100, (p.actT / need) * 100) + '%';
    } else el.progress.classList.remove('on');

    // izleyici
    if (!p.alive) {
      const t = game.spectateTarget(p);
      this.set('spec', t ? t.name + t.hp : '-', () => {
        el.spectate.classList.remove('hidden');
        el.spectate.innerHTML = t ? `İzleniyor: <span style="color:var(--${t.team === 'T' ? 't' : 'ct'})">${esc(t.name)}</span> · ${t.hp} can<small>Sonraki oyuncu: sol tık / ATEŞ</small>` : '';
      });
    } else this.set('spec', 'alive', () => el.spectate.classList.add('hidden'));

    // zamanlı efektler
    if (this.noticeT > 0) { this.noticeT -= dt; if (this.noticeT <= 0) el.notice.classList.remove('on'); }
    if (this.bigT > 0) { this.bigT -= dt; if (this.bigT <= 0) el['big-msg'].classList.remove('on'); }
    if (this.hitT > 0) { this.hitT -= dt; if (this.hitT <= 0) el.hitmarker.classList.remove('on'); }
    this.hurtA = Math.max(0, this.hurtA - dt * 1.2);
    const lowHp = p.alive && p.hp < 30 ? 0.25 + Math.sin(G.time * 4) * 0.08 : 0;
    el.hurt.style.opacity = Math.max(this.hurtA, lowHp).toFixed(3);
    if (this.flashT > 0) {
      this.flashT -= dt;
      const k = this.flashT / Math.max(0.01, this.flashMax);
      el.flash.style.opacity = Math.min(1, this.flashT > 1 ? 1 : this.flashT).toFixed(3);
      void k;
    } else el.flash.style.opacity = '0';

    this.radarT -= dt;
    if (this.radarT <= 0) { this.radarT = 1 / 20; this.drawRadar(); }
    if (G.touchMode) this.updateTouch(p, game);
    if (game.net) {
      this.netT = (this.netT || 0) - dt;
      if (this.netT <= 0) {
        this.netT = 0.5;
        const n = G.net;
        el.netinfo.classList.remove('hidden');
        el.netinfo.textContent = n.isHost ? `Oda ${n.code} · Host · ${n.clients.size} oyuncu bağlı` : `Oda ${n.code} · Ping ${n.ping || '—'} ms`;
      }
    } else this.set('netinfo', 'off', () => el.netinfo.classList.add('hidden'));
  }

  updateTouch(p, game) {
    const el = this.el;
    // silah çubuğu
    const key = [p.alive, p.slot, p.grenadeType, p.inv.primary && p.inv.primary.id, p.inv.secondary && p.inv.secondary.id, p.inv.he, p.inv.flash, p.inv.smoke, p.hasBomb].join(',');
    this.set('tbar', key, () => {
      if (!p.alive) { el['t-weapons'].innerHTML = ''; return; }
      const b = [];
      if (p.inv.primary) b.push(`<button data-slot="1" class="${p.slot === 'primary' ? 'sel' : ''}">${WEAPONS[p.inv.primary.id].name}</button>`);
      if (p.inv.secondary) b.push(`<button data-slot="2" class="${p.slot === 'secondary' ? 'sel' : ''}">${WEAPONS[p.inv.secondary.id].name}</button>`);
      b.push(`<button data-slot="3" class="${p.slot === 'knife' ? 'sel' : ''}">Bıçak</button>`);
      for (const g of ['he', 'flash', 'smoke']) if (p.inv[g] > 0) b.push(`<button data-slot="4" data-g="${g}" class="${p.slot === 'grenade' && p.grenadeType === g ? 'sel' : ''}">${WNAME[g]}${p.inv[g] > 1 ? '×' + p.inv[g] : ''}</button>`);
      if (p.hasBomb) b.push(`<button data-slot="5" class="${p.slot === 'bomb' ? 'sel' : ''}">C4</button>`);
      el['t-weapons'].innerHTML = b.join('');
    });
    // ikinci tuş (dürbün / ağır bıçak / yakın atış)
    const id = p.weaponId();
    const alt = !p.alive ? '' : id === 'awp' ? (p.scope ? 'ÇIK' : 'DÜRBÜN') : id === 'knife' ? 'AĞIR' : WEAPONS[id] && WEAPONS[id].slot === 'grenade' ? 'YAKIN' : '';
    this.set('talt', alt, v => { el['t-alt'].classList.toggle('hidden', !v); el['t-alt'].textContent = v; });
    // E tuşu: kurulabilir / imha edilebilir yerde parlar
    let use = 'dim', label = 'E';
    if (p.alive && game.state === 'live') {
      if (p.hasBomb && this.G.world.zoneAt(p.pos.x, p.pos.z)) { use = 'ready'; label = 'KUR'; }
      else if (p.team === 'CT' && game.bomb.planted && Math.hypot(game.bomb.pos.x - p.pos.x, game.bomb.pos.z - p.pos.z) < 1.6) { use = 'ready'; label = 'İMHA'; }
    }
    if (p.action) { use = 'ready'; label = p.action === 'plant' ? 'KUR' : 'İMHA'; }
    this.set('tuse', use + label, () => { el['t-use'].className = 'tb sm ' + use; el['t-use'].textContent = label; });
  }

  drawRadar() {
    const G = this.G, game = G.game, p = game.player, W = G.world;
    const ctx = this.rctx, cw = 200, ch = 160;
    ctx.clearRect(0, 0, cw, ch);
    // oyuncu merkezli, 2.2x yakınlaştırılmış radar
    const center = p.alive ? p.pos : (game.spectateTarget(p) || p).pos;
    const scale = 2.6; // piksel / metre
    const rs = W.radarScale; // radar görüntüsü: piksel / hücre
    ctx.save();
    ctx.translate(cw / 2, ch / 2);
    ctx.scale(scale / (rs / CELL), scale / (rs / CELL));
    ctx.translate(-center.x / CELL * rs, -center.z / CELL * rs);
    ctx.globalAlpha = 0.85;
    ctx.drawImage(W.radar, 0, 0);
    ctx.restore();
    const toR = (x, z) => [cw / 2 + (x - center.x) * scale, ch / 2 + (z - center.z) * scale];
    const now = G.time;
    for (const c of game.chars) {
      if (c === p) continue;
      const ally = c.team === p.team;
      let show = ally && c.alive;
      if (!ally && c.alive) { const t = game.spotted[p.team].get(c); show = t !== undefined && now - t < 1.0; }
      if (!ally && !c.alive) show = false;
      if (ally && !c.alive) {
        const [x, y] = toR(c.pos.x, c.pos.z);
        ctx.strokeStyle = 'rgba(255,255,255,0.5)'; ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.moveTo(x - 3, y - 3); ctx.lineTo(x + 3, y + 3); ctx.moveTo(x + 3, y - 3); ctx.lineTo(x - 3, y + 3); ctx.stroke();
        continue;
      }
      if (!show) continue;
      const [x, y] = toR(c.pos.x, c.pos.z);
      ctx.fillStyle = ally ? (c.team === 'T' ? '#e8a33c' : '#6ea8e8') : '#ff3b30';
      ctx.beginPath(); ctx.arc(x, y, 3.5, 0, 7); ctx.fill();
      if (c.hasBomb && ally) { ctx.fillStyle = '#ff5544'; ctx.fillRect(x - 2, y - 9, 4, 4); }
    }
    // bomba
    const b = game.bomb;
    if ((b.state === 'dropped' && p.team === 'T') || b.state === 'planted') {
      const [x, y] = toR(b.pos.x, b.pos.z);
      ctx.fillStyle = b.state === 'planted' ? (Math.sin(now * 8) > 0 ? '#ff2a1a' : '#ffaa00') : '#ffaa00';
      ctx.fillRect(x - 4, y - 3, 8, 6);
    }
    // oyuncu oku
    if (p.alive) {
      ctx.save();
      ctx.translate(cw / 2, ch / 2);
      ctx.rotate(-p.yaw);
      ctx.fillStyle = '#fff';
      ctx.beginPath(); ctx.moveTo(0, -7); ctx.lineTo(5, 5); ctx.lineTo(0, 2); ctx.lineTo(-5, 5); ctx.closePath(); ctx.fill();
      ctx.restore();
    }
  }
}

function fmt(t) {
  t = Math.max(0, Math.ceil(t));
  return Math.floor(t / 60) + ':' + String(t % 60).padStart(2, '0');
}
function esc(s) { return String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])); }
