// ============================================================
//  STRIKE OPS — oyun ayarları (sayılarla oynamak istersen burası)
//  Birimler: metre, saniye. 1 hücre = 2 metre.
// ============================================================

export const CELL = 2;
export const D2R = Math.PI / 180;

export const PHYS = {
  gravity: 20,
  jumpVel: 6.9,        // ~1.2 m zıplama
  stepHeight: 0.5,     // merdiven basamağı
  friction: 5.2,
  stopSpeed: 2.0,
  accel: 5.5,
  airAccel: 12,
  airWishCap: 0.76,    // havada strafe (CS tarzı)
  standHeight: 1.8,
  crouchHeight: 1.3,
  standEye: 1.62,
  crouchEye: 1.15,
  halfWidth: 0.38,
  walkMult: 0.52,
  crouchMult: 0.34,
};

export const ROUND = {
  freeze: 6,          // donma süresi (satın alma)
  time: 115,          // raunt süresi 1:55
  buyTime: 20,        // raunt başladıktan sonra satın alma süresi
  bombTimer: 40,
  plantTime: 3.2,
  defuseTime: 10,
  defuseKitTime: 5,
  post: 6,
};

export const ECON = {
  start: 800,
  max: 16000,
  winElim: 3250,
  winBomb: 3500,
  winDefuse: 3500,
  winTime: 3250,
  lossBase: 1400,
  lossStep: 500,
  lossMaxSteps: 4,
  plantedLossBonus: 800,
  plantReward: 300,
  defuseReward: 300,
};

// Sprey desenleri (derece). [x = sağa, y = yukarı], mermi başına kümülatif.
const AK = [[0,0],[0,0.3],[0.05,0.75],[-0.05,1.35],[0.05,2.05],[0.1,2.8],[0.2,3.5],[-0.1,4.1],[-0.55,4.55],[-1.05,4.85],[-1.4,5.05],[-1.1,5.25],[-0.55,5.35],[0.2,5.45],[1.0,5.5],[1.65,5.6],[2.05,5.7],[2.25,5.75],[1.95,5.85],[1.25,5.95],[0.6,6.0],[0.15,6.05],[-0.45,6.1],[-1.05,6.15],[-1.45,6.2],[-1.65,6.25],[-1.35,6.3],[-0.85,6.35],[-0.25,6.4],[0.3,6.45]];
export const PATTERNS = {
  ak: AK.map(([x, y]) => [x * 1.15, y * 1.15]),
  m4: AK.map(([x, y], i) => [(i > 13 ? -x : x) * 0.8, y * 0.92]),
  smg: AK.map(([x, y]) => [x * 0.55, y * 0.6]),
};

// slot: primary | secondary | knife | grenade | bomb
export const WEAPONS = {
  knife: {
    id: 'knife', name: 'Bıçak', slot: 'knife', price: 0, damage: 40, damage2: 65, range: 1.9,
    rate: 0.45, rate2: 1.0, speed: 6.35, killReward: 1500, sound: 'knife',
  },
  glock: {
    id: 'glock', name: 'Glock-18', slot: 'secondary', team: 'T', price: 200,
    damage: 30, armorPen: 0.47, rangeMod: 0.85, rpm: 400, auto: false, mag: 20, reserve: 120, reload: 2.2,
    speed: 6.1, spread: { stand: 0.011, crouch: 0.009, move: 0.035, air: 0.2 },
    kick: 0.9, recover: 9, killReward: 300, sound: 'pistol', deploy: 0.6,
  },
  usp: {
    id: 'usp', name: 'USP-S', slot: 'secondary', team: 'CT', price: 200,
    damage: 35, armorPen: 0.505, rangeMod: 0.79, rpm: 352, auto: false, mag: 12, reserve: 24, reload: 2.2,
    speed: 6.1, spread: { stand: 0.006, crouch: 0.005, move: 0.03, air: 0.2 },
    kick: 1.0, recover: 9, killReward: 300, sound: 'silenced', deploy: 0.6,
  },
  deagle: {
    id: 'deagle', name: 'Desert Eagle', slot: 'secondary', price: 700,
    damage: 63, armorPen: 0.932, rangeMod: 0.81, rpm: 267, auto: false, mag: 7, reserve: 35, reload: 2.2,
    speed: 5.8, spread: { stand: 0.008, crouch: 0.006, move: 0.07, air: 0.3 },
    kick: 3.2, recover: 5, killReward: 300, sound: 'deagle', deploy: 0.7,
  },
  mp9: {
    id: 'mp9', name: 'MP9', slot: 'primary', price: 1250,
    damage: 26, armorPen: 0.6, rangeMod: 0.87, rpm: 857, auto: true, mag: 30, reserve: 120, reload: 2.1,
    speed: 6.1, spread: { stand: 0.009, crouch: 0.007, move: 0.03, air: 0.15 },
    pattern: 'smg', recover: 14, killReward: 600, sound: 'smg', deploy: 0.6,
  },
  ak47: {
    id: 'ak47', name: 'AK-47', slot: 'primary', team: 'T', price: 2700,
    damage: 36, armorPen: 0.775, rangeMod: 0.98, rpm: 600, auto: true, mag: 30, reserve: 90, reload: 2.45,
    speed: 5.46, spread: { stand: 0.0045, crouch: 0.0032, move: 0.11, air: 0.3 },
    pattern: 'ak', recover: 12, killReward: 300, sound: 'ak', deploy: 0.9,
  },
  m4a1: {
    id: 'm4a1', name: 'M4A1', slot: 'primary', team: 'CT', price: 3100,
    damage: 33, armorPen: 0.70, rangeMod: 0.97, rpm: 666, auto: true, mag: 30, reserve: 90, reload: 3.1,
    speed: 5.72, spread: { stand: 0.0038, crouch: 0.0028, move: 0.1, air: 0.3 },
    pattern: 'm4', recover: 12, killReward: 300, sound: 'm4', deploy: 0.9,
  },
  awp: {
    id: 'awp', name: 'AWP', slot: 'primary', price: 4750,
    damage: 115, armorPen: 0.975, rangeMod: 0.99, rpm: 41, auto: false, mag: 5, reserve: 30, reload: 3.6,
    speed: 5.08, scopedSpeed: 2.54, spread: { stand: 0.07, scoped: 0.0006, crouch: 0.06, move: 0.2, air: 0.4 },
    scope: [40, 14], kick: 4, recover: 3, killReward: 100, sound: 'awp', deploy: 1.1,
  },
  he: { id: 'he', name: 'HE Bombası', slot: 'grenade', price: 300, speed: 6.2, max: 1 },
  flash: { id: 'flash', name: 'Flaş Bombası', slot: 'grenade', price: 200, speed: 6.2, max: 2 },
  smoke: { id: 'smoke', name: 'Sis Bombası', slot: 'grenade', price: 300, speed: 6.2, max: 1 },
  c4: { id: 'c4', name: 'C4 Bomba', slot: 'bomb', price: 0, speed: 6.1 },
};

export const SHOP = [
  { id: 'glock', key: '1', team: 'T' },
  { id: 'usp', key: '1', team: 'CT' },
  { id: 'deagle', key: '2' },
  { id: 'mp9', key: '3' },
  { id: 'ak47', key: '4', team: 'T' },
  { id: 'm4a1', key: '4', team: 'CT' },
  { id: 'awp', key: '5' },
  { id: 'vest', key: '6', name: 'Çelik Yelek', price: 650 },
  { id: 'vesthelm', key: '7', name: 'Yelek + Kask', price: 1000 },
  { id: 'he', key: '8' },
  { id: 'flash', key: '9' },
  { id: 'smoke', key: '0' },
  { id: 'kit', key: 'K', name: 'İmha Kiti', price: 400, team: 'CT' },
];

export const DIFFICULTY = {
  // reaction: saniye (görünce ateşe başlama), aimError: derece (ilk mermideki sapma), turnSpeed: derece/sn
  easy:   { label: 'Kolay',  reaction: 0.85, aimError: 8.0, turnSpeed: 180, headChance: 0.08, errDecay: 1.2,  sprayControl: 0.1,  strafe: false },
  normal: { label: 'Normal', reaction: 0.5,  aimError: 4.5, turnSpeed: 330, headChance: 0.22, errDecay: 0.65, sprayControl: 0.45, strafe: true },
  hard:   { label: 'Zor',    reaction: 0.3,  aimError: 2.4, turnSpeed: 560, headChance: 0.4,  errDecay: 0.38, sprayControl: 0.75, strafe: true },
};

export const BOT_NAMES = {
  T: ['Kemal', 'Tayfun', 'Rıza', 'Ferhat', 'Cengiz', 'Bora', 'Sinan'],
  CT: ['Arda', 'Kaan', 'Efe', 'Mert', 'Onur', 'Deniz', 'Selim'],
};

export const TEAM_NAMES = { T: 'Teröristler', CT: 'Anti-Terör' };
