// STRIKE OPS — giriş noktası
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { createMap, createSky } from './map.js';
import { MAPS, mapById } from './maps/index.js';
import { Nav } from './nav.js';
import { Effects } from './effects.js';
import { Grenades } from './grenades.js';
import { AudioSys } from './audio.js';
import { Hud } from './hud.js';
import { Input } from './input.js';
import { Game } from './game.js';
import { Net } from './net.js';
import { loadAssets, buildWeapon } from './models.js';
import { loadMapTextures } from './textures.js';
import { PERF, setLite, collectTextures } from './perf.js';
import { ASSETS } from './assets-config.js';

const touchDevice = (matchMedia('(pointer: coarse)').matches && navigator.maxTouchPoints > 0) || /iPad|iPhone|Android/.test(navigator.userAgent)
  || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1); // iPadOS masaüstü modu

// ---------- ayarlar ----------
const KEY = 'strikeops.settings.v1';
const defaults = {
  team: 'CT', map: 'kumtepe', difficulty: 'normal', teamSize: 5, roundsToWin: 8, quality: touchDevice ? 'low' : 'medium',
  sens: 2.0, vol: 0.7, touchSens: 1, invertY: false, control: 'auto', touchSize: 1, aimAssist: true, autoFire: false, name: '',
  fps: touchDevice ? 60 : 0,   // kare hızı sınırı: 0 = sınırsız, 60, 30 (pil tasarrufu)
  showFps: false,
};
const settings = { ...defaults };
try { Object.assign(settings, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch (e) { /* yok say */ }
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(settings)); } catch (e) { /* yok say */ } };
const touchMode = settings.control === 'touch' || (settings.control === 'auto' && touchDevice);

const G = { settings, time: 0, soundEvents: [], paused: false, isTouch: touchMode, touchMode };
window.G = G; // hata ayıklama için

// ---------- render ----------
const Q = settings.quality;
// Tablette (ve Düşük grafikte) hafif mod: nokta ışığı yok, küçük dokular, ucuz efektler (perf.js)
setLite(touchDevice || Q === 'low');
PERF.shadow = touchDevice ? (Q === 'high' ? 2048 : 1024) : (Q === 'high' ? 4096 : 2048);
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
// Çözünürlük: tablette ekranın tam piksel yoğunluğu yerine bir piksel bütçesi kullanılır
// (iPad'de "Yüksek" bile 2160×1620 yerine ~1500×1130 çizer). Otomatik çözünürlük bunun altına inebilir.
const BASE_PR = Math.min(window.devicePixelRatio, touchDevice ? (Q === 'high' ? 1.4 : Q === 'medium' ? 1.2 : 1) : (Q === 'high' ? 2 : Q === 'medium' ? 1.5 : 1));
renderer.setPixelRatio(BASE_PR);
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
renderer.shadowMap.enabled = Q !== 'low';
renderer.shadowMap.type = touchDevice ? THREE.PCFShadowMap : THREE.PCFSoftShadowMap;
document.getElementById('game').appendChild(renderer.domElement);
G.renderer = renderer;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(74, window.innerWidth / window.innerHeight, 0.05, 600);
camera.rotation.order = 'YXZ';
const vmScene = new THREE.Scene();
const vmCamera = new THREE.PerspectiveCamera(62, window.innerWidth / window.innerHeight, 0.01, 10);
vmScene.add(new THREE.HemisphereLight(0xe6eeff, 0x8a7450, 1.5));
const vmSun = new THREE.DirectionalLight(0xfff0d6, 2.6); vmSun.position.set(-1, 2, 1.2); vmScene.add(vmSun);
const vmRim = new THREE.DirectionalLight(0xbfd6ff, 1.2); vmRim.position.set(1.5, 0.5, -1); vmScene.add(vmRim);
{
  const pm = new THREE.PMREMGenerator(renderer);
  vmScene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture;
  vmScene.environmentIntensity = 0.55;
}
Object.assign(G, { scene, camera, vmScene, vmCamera, renderer, THREE });

window.addEventListener('resize', () => {
  renderer.setSize(window.innerWidth, window.innerHeight);
  camera.aspect = vmCamera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix(); vmCamera.updateProjectionMatrix();
});

// ---------- yardımcılar ----------
G.soundEvent = (pos, kind, team, radius) => { G.soundEvents.push({ pos: pos.clone(), kind, team, radius, time: G.time }); };
let shakeAmt = 0;
G.shake = (pos, strength, radius) => {
  const d = camera.position.distanceTo(pos);
  shakeAmt = Math.max(shakeAmt, strength * Math.max(0, 1 - d / radius));
};
const $ = id => document.getElementById(id);

// ---------- harita ----------
let skyObj = null;
function setMap(id, initial = false) {
  const def = mapById(id);
  if (G.world && G.world.id === def.id) return false;
  if (G.world) G.world.dispose();
  if (skyObj) skyObj.dispose();
  G.world = createMap(scene, Q, def);
  skyObj = createSky(scene, renderer, Q, def);
  G.nav = new Nav(G.world);
  document.title = `STRIKE OPS — ${def.code}`;
  const mn = document.querySelector('.mapname'); if (mn) mn.textContent = `${def.code} · ${def.desc}`;
  if (!initial) renderer.compile(scene, camera);
  return true;
}
G.setMap = setMap;

// ---------- ısınma ----------
// Bir silah ya da efekt ilk kez görününce tarayıcı gölgelendiriciyi derler ve dokuyu GPU'ya yükler;
// bu da maç ortasında anlık takılmaya ("kasma") yol açar. Hepsi yükleme ekranında bir kez yapılır.
async function prewarm() {
  const fx = G.effects;
  const grp = new THREE.Group(), vgrp = new THREE.Group();
  camera.updateMatrixWorld();
  const ids = Object.keys(ASSETS.weapons);
  ids.forEach((id, i) => {
    const a = buildWeapon(id); a.position.set((i % 6) * 0.6 - 1.5, 0, -3 - Math.floor(i / 6)); grp.add(a);
    const b = buildWeapon(id); b.position.set(0, 0, -0.5); vgrp.add(b);
  });
  const fl = new THREE.Sprite(fx.flameMat); fl.position.set(0, 0, -4); grp.add(fl);
  const pooled = [fx.points, fx.flashes[0].s, fx.tracers[0].line, fx.decals[0]];
  const was = pooled.map(o => o.visible);
  pooled.forEach(o => { o.visible = true; });
  grp.position.copy(camera.position); grp.quaternion.copy(camera.quaternion);
  scene.add(grp); vmScene.add(vgrp);
  try {
    if (renderer.compileAsync && renderer.extensions.has('KHR_parallel_shader_compile')) { await renderer.compileAsync(scene, camera); await renderer.compileAsync(vmScene, vmCamera); }
    else { renderer.compile(scene, camera); renderer.compile(vmScene, vmCamera); }
    for (const t of collectTextures(grp)) renderer.initTexture(t);
  } catch (e) { console.warn('ısınma', e); }
  scene.remove(grp); vmScene.remove(vgrp);
  pooled.forEach((o, i) => { o.visible = was[i]; });
}

// ---------- kurulum ----------
const loadMsg = $('load-msg');
async function init() {
  let pM = 0, pT = 0;
  const prog = () => { $('loading').textContent = `Yükleniyor… %${Math.round((pM * 0.6 + pT * 0.4) * 100)}`; };
  try {
    await Promise.all([
      loadAssets(p => { pM = p; prog(); }),
      loadMapTextures(p => { pT = p; prog(); }),
    ]);
  } catch (e) { console.warn(e); }
  setMap(settings.map, true);
  G.effects = new Effects(scene);
  G.grenades = new Grenades(G);
  G.audio = new AudioSys(); G.audio.volume = settings.vol;
  G.hud = new Hud(G);
  G.input = new Input(G);
  G.net = new Net(G);
  G.game = new Game(G);
  setupMenu();
  setupLobby();
  $('loading').textContent = 'Hazırlanıyor…';
  await prewarm();
  $('loading').classList.add('hidden');
  requestAnimationFrame(loop);
}

// ---------- menü ----------
let tab = 'solo';
function setupMenu() {
  // harita düğmeleri haritalar listesinden üretilir
  const mapSeg = document.querySelector('.seg[data-key="map"]');
  if (mapSeg) mapSeg.innerHTML = MAPS.map(m => `<button data-v="${m.id}" title="${m.desc}">${m.name}</button>`).join('');
  if (!MAPS.some(m => m.id === settings.map)) settings.map = MAPS[0].id;
  document.querySelectorAll('.seg').forEach(seg => {
    const key = seg.dataset.key;
    const refresh = () => seg.querySelectorAll('button').forEach(b => b.classList.toggle('on', String(settings[key]) === b.dataset.v));
    seg.querySelectorAll('button').forEach(b => b.onclick = () => {
      const v = b.dataset.v;
      const old = settings[key];
      settings[key] = v === 'true' ? true : v === 'false' ? false : /^[\d.]+$/.test(v) ? +v : v;
      save(); refresh();
      if ((key === 'quality' || key === 'control') && old !== settings[key]) {
        if (G.net.role) { loadMsg.textContent = 'Bu ayar sayfa yenilenince uygulanır.'; return; }
        loadMsg.textContent = 'Ayar uygulanıyor…'; setTimeout(() => location.reload(), 150);
      }
      if (key === 'touchSize') applyTouchSize();
      if (key === 'showFps') applyFpsCounter();
      if (key === 'map') setMap(settings.map);
      if (G.net.isHost && ['difficulty', 'teamSize', 'roundsToWin', 'map'].includes(key)) pushHostSettings();
    });
    refresh();
  });
  const ranges = [['sens', 'sens-v', 'sens', v => v.toFixed(1)], ['sens2', 'sens-v2', 'sens', v => v.toFixed(1)],
    ['tsens', 'tsens-v', 'touchSens', v => v.toFixed(2)], ['tsens2', 'tsens-v2', 'touchSens', v => v.toFixed(2)], ['vol', 'vol-v', 'vol', v => Math.round(v * 100) + '%']];
  const sync = () => { for (const [id, lbl, key, fmt] of ranges) { $(id).value = settings[key]; $(lbl).textContent = fmt(settings[key]); } };
  for (const [id, , key] of ranges) $(id).oninput = () => { settings[key] = +$(id).value; save(); sync(); if (key === 'vol') G.audio.setVolume(settings.vol); };
  sync();
  if (touchMode) { document.body.classList.add('touch'); G.input.setupTouch(); }
  applyTouchSize();

  document.querySelectorAll('.tabs button').forEach(b => b.onclick = () => setTab(b.dataset.tab));
  $('play').onclick = () => { if (tab === 'mp') { if (G.net.isHost) startGame(); } else startGame(); };
  $('resume').onclick = () => { pause(false); lock(); };
  $('quit').onclick = () => toMenu(false);
  $('again').onclick = () => { $('over').classList.add('hidden'); startGame(); };
  $('over-menu').onclick = () => { $('over').classList.add('hidden'); toMenu(false); };
  $('over-lobby').onclick = () => { $('over').classList.add('hidden'); hostToLobby(); };
  renderer.domElement.addEventListener('click', () => { if (inGame() && !G.paused && !G.hud.buyOpen) lock(); });
  document.addEventListener('pointerlockchange', () => {
    if (!document.pointerLockElement && inGame() && !G.hud.buyOpen && !G.ignoreUnlock && !touchMode) pause(true);
    G.ignoreUnlock = false;
  });
  document.addEventListener('visibilitychange', () => { if (document.hidden && inGame()) pause(true); });
}

function applyTouchSize() { $('touch').style.setProperty('--ts', settings.touchSize || 1); }

function setTab(t) {
  tab = t;
  document.querySelectorAll('.tabs button').forEach(b => b.classList.toggle('on', b.dataset.tab === t));
  $('tab-solo').classList.toggle('hidden', t !== 'solo');
  $('tab-mp').classList.toggle('hidden', t !== 'mp');
  refreshPlayButton();
}

function refreshPlayButton() {
  const play = $('play');
  if (tab === 'solo') { play.classList.remove('hidden'); play.disabled = !!G.net.role; play.textContent = 'OYNA'; $('shared-opts').classList.remove('locked'); return; }
  if (G.net.isHost) { play.classList.remove('hidden'); play.disabled = false; play.textContent = 'MAÇI BAŞLAT'; $('shared-opts').classList.remove('locked'); }
  else { play.classList.add('hidden'); $('shared-opts').classList.toggle('locked', G.net.isClient); }
}

// ---------- lobi ----------
function mpStatus(text, err) { const s = $('mp-status'); s.textContent = text || ''; s.classList.toggle('err', !!err); }
function myName() { const n = ($('mp-name').value || '').trim(); return n || 'Oyuncu' + (Math.random() * 90 + 10 | 0); }

function setupLobby() {
  const net = G.net;
  $('mp-name').value = settings.name || '';
  $('mp-name').oninput = () => { settings.name = $('mp-name').value.trim(); save(); };
  const code = new URLSearchParams(location.search).get('oda');
  if (code) { setTab('mp'); $('mp-code').value = code.toUpperCase(); }

  net.on.status = (t, err) => mpStatus(t, err);
  net.on.lobby = lobby => renderLobby(lobby);
  net.on.start = m => startClientGame(m);
  net.on.closed = reason => { netWarn(null); toMenu(false, true); setTab('mp'); mpStatus(reason, true); };
  net.on.reconnect = (phase, m) => {
    if (phase === 'start') { netWarn('Bağlantı koptu — yeniden bağlanılıyor…'); mpStatus('Bağlantı koptu — yeniden bağlanılıyor…', true); }
    else if (phase === 'ok') {
      netWarn(null);
      mpStatus('Yeniden bağlandın');
      refreshPlayButton();
      // host bu arada lobiye döndüyse oyuncu da lobiye
      if (!m.match && inGame()) toMenu(true);
      if (!m.match) showLobby(true);
    } else netWarn(null);
  };
  G.onToLobby = () => { toMenu(true); setTab('mp'); mpStatus('Lobiye dönüldü — host yeni maçı başlatacak'); };

  $('mp-host').onclick = async () => {
    G.audio.init();
    const name = myName(); settings.name = name; $('mp-name').value = name; save();
    mpStatus('Oda kuruluyor…');
    try {
      await net.host(name, settings.team);
      showLobby(true);
      pushHostSettings();
      mpStatus('Arkadaşlarına oda kodunu ver. Herkes gelince MAÇI BAŞLAT.');
    } catch (e) { mpStatus('Oda kurulamadı: ' + (e.message || e.type || e) + ' — internet bağlantını kontrol et.', true); net.leave(); }
    refreshPlayButton();
  };
  $('mp-join').onclick = async () => {
    G.audio.init();
    const c = $('mp-code').value.trim().toUpperCase();
    if (c.length !== 4) { mpStatus('4 karakterlik oda kodunu yaz', true); return; }
    const name = myName(); settings.name = name; $('mp-name').value = name; save();
    mpStatus('Bağlanılıyor…');
    try { await net.join(c, name); showLobby(true); mpStatus('Bağlandın! Host maçı başlatınca oyun açılacak.'); }
    catch (e) { mpStatus(e.message || 'Bağlanılamadı', true); }
    refreshPlayButton();
  };
  $('mp-code').addEventListener('keydown', e => { if (e.key === 'Enter') $('mp-join').click(); });
  $('mp-leave').onclick = () => { net.leave(); showLobby(false); mpStatus('Odadan çıktın'); refreshPlayButton(); };
  // sayfa yenilendiyse (iPad sekmeyi kapatıp açtıysa) aynı odaya geri dön
  const sess = Net.savedSession();
  if (sess && !code) {
    setTab('mp'); $('mp-code').value = sess.code;
    net.resume(sess);
  }
  $('mp-share').onclick = () => {
    const url = location.origin + location.pathname + '?oda=' + net.code;
    const done = () => mpStatus('Link kopyalandı: ' + url);
    if (navigator.share && touchMode) navigator.share({ title: 'STRIKE OPS', text: `Odama gel! Kod: ${net.code}`, url }).catch(() => {});
    else if (navigator.clipboard) navigator.clipboard.writeText(url).then(done, () => mpStatus(url));
    else mpStatus(url);
  };
  document.querySelectorAll('.jointeam').forEach(b => b.onclick = () => {
    const team = b.dataset.team;
    if (net.isHost) { settings.team = team; save(); net.setHostTeam(team); }
    else net.setTeam(team);
  });
}

function showLobby(on) {
  $('mp-lobby').classList.toggle('hidden', !on);
  $('mp-join-box').classList.toggle('hidden', on);
  $('mp-name').disabled = on;
  if (on) renderLobby(G.net.lobby);
}

function pushHostSettings() {
  G.net.setSettings({ difficulty: settings.difficulty, teamSize: settings.teamSize, roundsToWin: settings.roundsToWin, map: settings.map });
}

function renderLobby(lobby) {
  const net = G.net;
  $('lobby-code').textContent = net.code || '----';
  const st = lobby.settings || {};
  const size = st.teamSize || settings.teamSize;
  for (const team of ['T', 'CT']) {
    const pl = lobby.players.filter(p => p.team === team);
    const bots = Math.max(0, size - pl.length);
    $('lobby-' + team).innerHTML = pl.map(p => `<div class="pl ${p.id === net.myId ? 'me' : ''} ${p.away ? 'away' : ''}">${escapeHtml(p.name)} ${p.host ? '<small>(host)</small>' : ''}${p.away ? ' <small>(bağlantı bekleniyor)</small>' : ''}</div>`).join('')
      + (bots ? `<div class="bots">+ ${bots} bot</div>` : '');
  }
  const diffName = { easy: 'Kolay', normal: 'Normal', hard: 'Zor' }[st.difficulty] || '';
  const mapName = st.map ? mapById(st.map).name : '';
  $('lobby-info').textContent = `${lobby.players.length} oyuncu · ${mapName ? mapName + ' · ' : ''}${size}v${size} · ${st.roundsToWin || '?'} raunt · botlar ${diffName}` + (net.isClient ? ' — ayarları host belirler' : '');
  if (net.isClient) {
    // istemci ekranında hostun ayarlarını göster (harita önizlemesi de)
    if (st.map) setMap(st.map);
    for (const k of ['difficulty', 'teamSize', 'roundsToWin', 'map']) {
      const seg = document.querySelector(`.seg[data-key="${k}"]`);
      if (seg && st[k] !== undefined) seg.querySelectorAll('button').forEach(b => b.classList.toggle('on', String(st[k]) === b.dataset.v));
    }
  }
}
function escapeHtml(s) { return String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])); }

const inGame = () => G.game && G.game.state !== 'menu' && G.game.state !== 'over';

function lock() {
  if (touchMode) return;
  const el = renderer.domElement;
  const fail = () => { if (inGame() && !document.pointerLockElement) G.hud.notice('Devam etmek için ekrana tıkla', 3); };
  try {
    const p = el.requestPointerLock({ unadjustedMovement: true });
    if (p && p.catch) p.catch(() => { try { const q = el.requestPointerLock(); if (q && q.catch) q.catch(fail); } catch (e) { fail(); } });
  } catch (e) { try { el.requestPointerLock(); } catch (e2) { fail(); } }
}

function enterGameUI() {
  $('menu').classList.add('hidden');
  $('pause').classList.add('hidden');
  $('over').classList.add('hidden');
  G.hud.show(true);
  if (touchMode) {
    $('touch').classList.remove('hidden');
    const de = document.documentElement;
    try { const f = de.requestFullscreen || de.webkitRequestFullscreen; if (f && !document.fullscreenElement) f.call(de); } catch (e) { /* */ }
  }
  G.input.reset();
  G.paused = false;
}

function startGame() {
  G.audio.init();
  G.audio.setVolume(settings.vol);
  const net = G.net;
  setMap(settings.map);
  const opts = { team: settings.team, map: settings.map, difficulty: settings.difficulty, teamSize: settings.teamSize, roundsToWin: settings.roundsToWin };
  if (net.isHost) {
    const me = net.lobby.players.find(p => p.id === 0);
    opts.team = me ? me.team : settings.team;
    opts.name = settings.name || 'Host';
    opts.humans = net.lobby.players.filter(p => p.id !== 0).map(p => ({ id: p.id, name: p.name, team: p.team }));
    for (const team of ['T', 'CT']) opts.teamSize = Math.max(opts.teamSize, net.lobby.players.filter(p => p.team === team).length);
  }
  enterGameUI();
  G.time = 0;
  G.game.startMatch(opts);
  try { renderer.compile(scene, camera); } catch (e) { /* yok say */ }
  lock();
}

function startClientGame(m) {
  G.audio.setVolume(settings.vol);
  if (m.settings && m.settings.map) setMap(m.settings.map);
  enterGameUI();
  G.game.startClient(m);
  try { renderer.compile(scene, camera); } catch (e) { /* yok say */ }
  if (!touchMode) {
    // tarayıcı fare kilidi için tıklama ister
    G.paused = true;
    $('pause-title').textContent = 'Maç başladı!';
    $('resume').textContent = 'Oyuna gir';
    $('pause-note').classList.add('hidden');
    $('pause').classList.remove('hidden');
  }
}

function pause(on) {
  if (!inGame()) return;
  if (on && G.hud.buyOpen) G.hud.toggleBuy(false);
  G.paused = on;
  $('pause-title').textContent = 'Duraklatıldı';
  $('resume').textContent = 'Devam et';
  $('pause-note').classList.toggle('hidden', !G.net.role);
  $('quit').textContent = G.net.role ? (G.net.isHost ? 'Maçı bitir (odayı kapat)' : 'Maçtan ayrıl') : 'Ana menüye dön';
  $('pause').classList.toggle('hidden', !on);
  G.input.reset();
  if (on && document.pointerLockElement) { G.ignoreUnlock = true; document.exitPointerLock(); }
}
G.pause = pause;

// keepRoom: çok oyunculuda odada kal (lobiye dön)
function toMenu(keepRoom, silent) {
  G.paused = false;
  $('pause').classList.add('hidden');
  $('over').classList.add('hidden');
  $('touch').classList.add('hidden');
  G.hud.show(false);
  G.hud.scoreboard(false);
  if (G.hud.buyOpen) G.hud.toggleBuy(false);
  G.game.clearChars();
  G.game.state = 'menu';
  G.game.bombMesh.visible = false;
  G.effects.clear(); G.grenades.clear();
  $('menu').classList.remove('hidden');
  if (!keepRoom && G.net.role) { G.net.leave(); showLobby(false); if (!silent) mpStatus(''); }
  else if (keepRoom && G.net.role) { showLobby(true); setTab('mp'); }
  refreshPlayButton();
  if (document.pointerLockElement) { G.ignoreUnlock = true; document.exitPointerLock(); }
}

function hostToLobby() {
  G.net.emit({ e: 'tolobby' });
  G.net.endMatch();
  toMenu(true);
  mpStatus('Lobidesin. Yeni oyuncular katılabilir.');
}

G.onBuyMenu = open => {
  if (touchMode) return;
  if (open) { if (document.pointerLockElement) { G.ignoreUnlock = true; document.exitPointerLock(); } }
  else lock();
};
G.onMatchOver = () => {
  G.hud.scoreboard(false);
  if (document.pointerLockElement) { G.ignoreUnlock = true; document.exitPointerLock(); }
};

// ---------- bağlantı uyarısı ----------
function netWarn(text) {
  let el = document.getElementById('netwarn');
  if (!el) { el = document.createElement('div'); el.id = 'netwarn'; document.body.appendChild(el); }
  el.textContent = text || '';
  el.classList.toggle('show', !!text);
}

// ---------- hata yakalama: bir hata bağlantıyı düşürmesin ----------
const seenErr = new Set();
G.errors = [];
function reportError(where, e) {
  const msg = `${where}: ${e && e.message ? e.message : e}`;
  if (seenErr.has(msg)) return;
  seenErr.add(msg);
  G.errors.push(msg);
  console.error('[STRIKE OPS]', msg, e && e.stack ? e.stack : '');
}

// ---------- sekme arka plandayken de çalış ----------
// Tarayıcı arka plandaki sekmede çizimi durdurur; çok oyunculuda bağlantı ve maç sürsün diye
// bir zamanlayıcı (Worker) oyunu çizim yapmadan çalıştırmaya devam eder.
let bgTicker = null;
try {
  const src = 'let t=null;onmessage=e=>{clearInterval(t);t=null;if(e.data>0)t=setInterval(()=>postMessage(0),e.data);};';
  bgTicker = new Worker(URL.createObjectURL(new Blob([src], { type: 'text/javascript' })));
  bgTicker.onmessage = () => { if (document.hidden) frame(performance.now(), true); };
} catch (e) { bgTicker = null; }
document.addEventListener('visibilitychange', () => {
  if (!G.net) return;
  if (bgTicker) bgTicker.postMessage(document.hidden && G.net.role ? 50 : 0);
  if (!document.hidden) { last = performance.now(); G.net.resumed(); }
});
window.addEventListener('pageshow', () => { if (G.net) G.net.resumed(); });

// ---------- döngü ----------
let last = performance.now();
let menuAng = 0;
const tmpF = new THREE.Vector3();
// kamera görüş konisi: ekranda olmayan karakterlerin animasyonu atlanır
const frustum = new THREE.Frustum(), projView = new THREE.Matrix4(), tmpSphere = new THREE.Sphere();
let frustumReady = false;
G.inView = (pos, r) => {
  if (!frustumReady) return true;
  tmpSphere.center.set(pos.x, pos.y + 0.9, pos.z); tmpSphere.radius = r;
  return frustum.intersectsSphere(tmpSphere);
};
function updateFrustum() {
  camera.updateMatrixWorld();
  projView.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
  frustum.setFromProjectionMatrix(projView);
  frustumReady = true;
}

// ---------- kare hızı sınırı + otomatik çözünürlük ----------
// Menüde 30, duraklatınca 20 FPS: ekran değişmezken pil harcanmaz.
function frameCap() {
  const g = G.game;
  if (!g || g.state === 'menu') return 30;
  if (G.paused && !(G.net && G.net.role)) return 20;
  return settings.fps || 0;
}
const DRS = { scale: 1, min: touchDevice ? 0.62 : 0.72, sum: 0, n: 0, good: 0, last: 0, t0: 0, cool: 0 };
function setRenderScale(k) {
  DRS.scale = k;
  renderer.setPixelRatio(BASE_PR * k);
}
function drsTick(now, gameplay) {
  const dtMs = DRS.last ? now - DRS.last : 0;
  DRS.last = now;
  if (!gameplay || !dtMs) { DRS.sum = DRS.n = 0; DRS.t0 = now; return; }
  if (dtMs > 250) { DRS.sum = DRS.n = 0; DRS.t0 = now; return; } // takılma / sekme değişimi: ölçme
  DRS.sum += dtMs; DRS.n++;
  if (now - DRS.t0 < 1200) return;
  const avg = DRS.sum / DRS.n, enough = DRS.n >= 12;
  DRS.sum = DRS.n = 0; DRS.t0 = now;
  if (fpsEl) fpsEl.textContent = `${Math.round(1000 / avg)} FPS · çözünürlük %${Math.round(DRS.scale * 100)}`;
  if (!enough) return;
  const target = 1000 / (frameCap() || 60);
  if (now < DRS.cool) return;
  if (avg > target * 1.22 && DRS.scale > DRS.min + 0.001) {
    setRenderScale(Math.max(DRS.min, DRS.scale - (avg > target * 1.6 ? 0.15 : 0.08)));
    DRS.good = 0; DRS.cool = now + 1500;
  } else if (avg < target * 1.06) {
    if (++DRS.good >= 4 && DRS.scale < 1) { setRenderScale(Math.min(1, DRS.scale + 0.05)); DRS.good = 0; DRS.cool = now + 2500; }
  } else DRS.good = 0;
}
// FPS sayacı (Ayarlar → FPS göster)
let fpsEl = null;
function applyFpsCounter() {
  if (settings.showFps && !fpsEl) { fpsEl = document.createElement('div'); fpsEl.id = 'fpsc'; fpsEl.textContent = '— FPS'; document.body.appendChild(fpsEl); }
  else if (!settings.showFps && fpsEl) { fpsEl.remove(); fpsEl = null; }
}
applyFpsCounter();
const EMPTY = { moveX: 0, moveY: 0, lookX: 0, lookY: 0, fire: false, firePressed: false, alt: false, altPressed: false, jumpPressed: false, crouch: false, walk: false, reloadPressed: false, use: false, slot: null, gtype: null, lastPressed: false, wheel: 0, buyPressed: false, scoreboard: false };

let lastDraw = 0;
function loop(now) {
  requestAnimationFrame(loop);
  const cap = frameCap();
  if (cap) {
    // bu kareyi atla: 60 Hz ekranda 30 sınırı = bir çiz bir atla; 120 Hz ekranda 60 sınırı da aynı
    if (now - lastDraw < (1000 / cap) * 0.8) return;
  }
  lastDraw = now;
  frame(now, false);
  const g = G.game;
  drsTick(now, !!(g && g.state !== 'menu' && !G.paused));
}

function frame(now, hidden) {
  const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
  last = now;
  const game = G.game;

  if (game.state === 'menu') {
    try {
      if (G.world.update) G.world.update(dt);
      menuAng += dt * 0.05;
      const cx = G.world.size.x / 2, cz = G.world.size.z / 2;
      const mc = G.world.def.menuCam || {};
      camera.position.set(cx + Math.cos(menuAng) * 70 * (mc.r || 1), mc.h || 44, cz + Math.sin(menuAng) * 60 * (mc.r || 1));
      camera.lookAt(cx, 0, cz);
      if (camera.fov !== 60) { camera.fov = 60; camera.updateProjectionMatrix(); }
    } catch (e) { reportError('menü', e); }
    try { G.net.tick(dt); } catch (e) { reportError('ağ', e); }
    if (!hidden) { try { renderer.render(scene, camera); } catch (e) { reportError('çizim', e); } }
    return;
  }

  // Çok oyunculuda oyun duraklatılamaz: menü açıkken bile simülasyon sürer
  const simulate = !G.paused || !!G.net.role;
  if (simulate) {
    let inp = EMPTY;
    try {
      if (G.world.update) G.world.update(dt);
      G.time += dt;
      inp = G.input.frame();
      if (G.paused || hidden) inp = { ...EMPTY };
      if (inp.buyPressed) G.hud.toggleBuy();
      if (G.hud.buyOpen) { inp.fire = inp.firePressed = inp.alt = inp.altPressed = false; if (!touchMode) { inp.lookX = inp.lookY = 0; } inp.slot = null; inp.gtype = null; inp.wheel = 0; }
      if (game.state !== 'over') {
        game.update(dt, inp);
        G.grenades.update(dt);
      }
    } catch (e) { reportError('oyun', e); }
    // ağ her durumda çalışsın (oyun kodunda bir hata olsa bile bağlantı kopmasın)
    try { G.net.tick(dt); } catch (e) { reportError('ağ', e); }
    if (hidden) return;
    try {
      G.effects.update(dt, G.camera.position);
      if (game.player) {
        game.player.updateCamera(camera, dt);
        if (shakeAmt > 0.001) {
          camera.position.x += (Math.random() - 0.5) * shakeAmt * 0.12;
          camera.position.y += (Math.random() - 0.5) * shakeAmt * 0.12;
          camera.rotation.z += (Math.random() - 0.5) * shakeAmt * 0.03;
          shakeAmt *= Math.exp(-dt * 5);
        }
        camera.getWorldDirection(tmpF);
        G.audio.setListener(camera.position, tmpF);
        G.hud.scoreboard(inp.scoreboard);
        G.hud.update(dt);
      }
    } catch (e) { reportError('arayüz', e); }
  }
  if (hidden) return;

  try {
    updateFrustum();
    renderer.render(scene, camera);
    const p = game.player;
    if (p && p.alive && p.vm && p.vm.visible) {
      renderer.autoClear = false;
      renderer.clearDepth();
      renderer.render(vmScene, vmCamera);
      renderer.autoClear = true;
    }
  } catch (e) { reportError('çizim', e); renderer.autoClear = true; }
}

init();
