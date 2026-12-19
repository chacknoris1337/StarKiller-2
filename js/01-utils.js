'use strict';
/* ============================================================
   0. УТИЛИТЫ
   ============================================================ */
const TAU = Math.PI * 2;
const clamp = (v, a, b) => (v < a ? a : (v > b ? b : v));
const lerp  = (a, b, t) => a + (b - a) * t;
const rand  = (a, b) => a + Math.random() * (b - a);
const randi = (a, b) => Math.floor(a + Math.random() * (b - a + 1));
const pick  = (arr) => arr[Math.floor(Math.random() * arr.length)];
const dist2 = (x1, y1, x2, y2) => { const dx = x2 - x1, dy = y2 - y1; return dx * dx + dy * dy; };
const dist  = (x1, y1, x2, y2) => Math.sqrt(dist2(x1, y1, x2, y2));
const smoothDamp = (cur, target, speed, dt) => cur + (target - cur) * (1 - Math.exp(-speed * dt));
const angleDiff = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a));
const angleLerp = (a, b, t) => a + angleDiff(a, b) * t;
/* расстояние от точки до отрезка (для лазера) */
const pointSegDist = (px, py, x1, y1, x2, y2) => {
  const dx = x2 - x1, dy = y2 - y1;
  const l2 = dx * dx + dy * dy;
  let t = l2 ? ((px - x1) * dx + (py - y1) * dy) / l2 : 0;
  t = clamp(t, 0, 1);
  return Math.hypot(px - (x1 + dx * t), py - (y1 + dy * t));
};
const FONT = "'Lilita One','Russo One',Impact,sans-serif";
const INK = '#2b1810';

function rr(ctx, x, y, w, h, r) {
  if (w < 0) { x += w; w = -w; }
  if (h < 0) { y += h; h = -h; }
  r = Math.min(r, w * 0.5, h * 0.5);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function circle(ctx, x, y, r) {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
}

/* Текст с жирной «чернильной» обводкой */
function inkText(ctx, text, x, y, size, fill, stroke, align) {
  ctx.font = '900 ' + size + 'px ' + FONT;
  ctx.textAlign = align || 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  ctx.miterLimit = 2;
  ctx.lineWidth = Math.max(3, size * 0.26);
  ctx.strokeStyle = stroke || INK;
  ctx.strokeText(text, x, y);
  ctx.fillStyle = fill || '#fff';
  ctx.fillText(text, x, y);
}

/* ============================================================
   1. КОНФИГУРАЦИЯ
   ============================================================ */
const CFG = {
  TILE: 100,
  CELL_PAD_X: 10,
  CELL_PAD_TOP: 48,
  BOT: {
    speed: 208, hp: 3200, radius: 20,
    ammoMax: 3, reload: 1.9, fireCd: 0.72,
    count: 4, spread: 0.38, dmg: 148,
    bulletSpeed: 950, bulletRadius: 7, range: 540,
    bulletColor: '#ff8a4d'
  },
  REGEN: { delay: 3.0, rate: 400 },
  BOT_COUNT: 5
};

/* ============================================================
   СВОИ БРАВЛЕРЫ — играбельные персонажи
   ============================================================ */
const CHARACTERS = [
  /* ---------------- 1. МАЙК · обычный · из сундуков ---------------- */
  {
    id: 'mike', name: 'МАЙК', short: 'МАЙК', role: 'ОБЫЧНЫЙ КАЧОК',
    look: 'mike', rarity: 'ОБЫЧНЫЙ', rarityColor: '#9fb6d8', unlock: 'chest', price: 0,
    charge: 9, scale: 1.12,
    desc: 'Качок из Техаса. Дробовик бьёт дробью вблизи, ульта — большими сильными пулями.',
    palette: { body: '#d8402c', bodyDark: '#9a2617', hair: '#6b4a2a', accent: '#ffe14d', skin: '#f2c393', legs: '#3c4d6b', gun: '#4a4458', gunAccent: '#ffcf6b' },
    stats: {
      scale: 1.12, speed: 262, hp: 3400, radius: 22, ammoMax: 3, reload: 1.5, fireCd: 0.7,
      attack: 'shotgun', form: 'pellet', count: 6, spread: 0.46, dmg: 112, bulletSpeed: 1000,
      bulletRadius: 9, range: 420, bulletColor: '#ffd166', inaccuracy: 0.05
    },
    superCfg: {
      kind: 'shot', label: 'БОЛЬШИЕ ПУЛИ', count: 3, spread: 0.16, dmg: 540, bulletSpeed: 1300,
      bulletRadius: 21, range: 820, knock: 260, pierce: true, bulletColor: '#ffb03a'
    },
    gadget: { name: 'ПЕРЕЗАРЯД', kind: 'ammo', power: 3, charges: 2, desc: 'Мгновенно заряжает все патроны' },
    passive: { name: 'КРЕПКАЯ ШЕЯ', kind: 'hp', value: 0.15, desc: '+15% здоровья' }
  },

  /* ---------------- 2. ОТТО · обычный · стартовый ---------------- */
  {
    id: 'otto', name: 'ОТТО', short: 'ОТТО', role: 'БЕЗУМНЫЙ УЧЁНЫЙ',
    look: 'otto', rarity: 'ОБЫЧНЫЙ', rarityColor: '#9fb6d8', unlock: 'start', price: 0,
    charge: 7, scale: 0.96,
    desc: 'Безумный учёный из Техаса. Кидает перекати-поле, ульта — синее поле с автонаводкой.',
    palette: { body: '#d8392e', bodyDark: '#93211a', hair: '#1d1a1f', accent: '#6cf0ff', skin: '#f7cfae', legs: '#23242c', gun: '#3d4a5c', gunAccent: '#6cf0ff' },
    stats: {
      scale: 0.96, speed: 278, hp: 2900, radius: 19, ammoMax: 3, reload: 1.25, fireCd: 0.55,
      attack: 'tumble', form: 'tumble', count: 1, spread: 0.03, dmg: 400, bulletSpeed: 830,
      bulletRadius: 21, range: 640, bulletColor: '#c9a86a', pierce: true, inaccuracy: 0.02
    },
    superCfg: {
      kind: 'tumbleHoming', label: 'СИНЕЕ ПОЛЕ', form: 'tumbleBlue', count: 1, spread: 0.02, dmg: 1180,
      bulletSpeed: 640, bulletRadius: 34, range: 1050, pierce: true, knock: 260,
      bulletColor: '#4aa8ff', homing: 3.4
    },
    gadget: { name: 'РЫВОК', kind: 'dash', power: 270, charges: 2, desc: 'Мгновенный рывок вперёд' },
    passive: { name: 'ЛАБОРАТОРИЯ', kind: 'dmg', value: 0.14, desc: '+14% урона' }
  },

  /* ---------------- 3. АМОНИМУС · редкий · 10 пасхалок ---------------- */
  {
    id: 'anon', name: 'АМОНИМУС', short: 'АМОН', role: 'ХАКЕР',
    look: 'anon', rarity: 'РЕДКИЙ', rarityColor: '#5bd94f', unlock: 'eggs', price: 0, eggs: 10,
    charge: 8, scale: 1.02,
    desc: 'Хакер в маске. Швыряет ноутбуки по дуге — они перелетают стены и падают сверху.',
    palette: { body: '#2b2f3d', bodyDark: '#161a24', hair: '#101319', accent: '#7cf86b', skin: '#e8eefc', legs: '#1b1f2b', gun: '#2f3542', gunAccent: '#7cf86b' },
    stats: {
      scale: 1.02, speed: 264, hp: 3600, radius: 20, ammoMax: 3, reload: 1.55, fireCd: 0.78,
      attack: 'lob', count: 1, spread: 0.02, dmg: 520, bulletSpeed: 700, bulletRadius: 17,
      range: 540, bulletColor: '#7cf86b', explodeRadius: 108, explodeDmg: 1, lobH: 130
    },
    superCfg: {
      kind: 'shield', label: 'ЩИТ', time: 7, power: 0.45, extraHp: 1400, count: 1, dmg: 1,
      bulletSpeed: 100, bulletRadius: 6, range: 1, bulletColor: '#7cf86b'
    },
    gadget: { name: 'ВЗЛОМ', kind: 'nova', power: 420, radius: 170, knock: 280, charges: 2, desc: 'Взрыв вокруг себя' },
    passive: { name: 'БРОНЯ', kind: 'hp', value: 0.16, desc: '+16% здоровья' }
  },

  /* ---------------- 4. ЗЕСУС · эпический · 120 гемов ---------------- */
  {
    id: 'zeus', name: 'ЗЕСУС', short: 'ЗЕСУС', role: 'МОЛОДИЛЬНЫЙ КАЧОК',
    look: 'zeus', rarity: 'ЭПИЧЕСКИЙ', rarityColor: '#b47cff', unlock: 'gems', price: 120,
    charge: 11, scale: 1.18,
    desc: 'Молодильный качок из древности. Бьёт кулаками вблизи, ульта — землетрясение с уроном каждую секунду.',
    palette: { body: '#e8b17a', bodyDark: '#c08048', hair: '#1b1410', accent: '#5bd94f', skin: '#e8b17a', legs: '#3aa03a', gun: '#8a6a44', gunAccent: '#ffe14d' },
    stats: {
      scale: 1.18, speed: 250, hp: 4800, radius: 24, ammoMax: 3, reload: 1.35, fireCd: 0.52,
      attack: 'melee', meleeArc: 1.2, knock: 250, count: 1, spread: 1.2, dmg: 520, bulletSpeed: 900,
      bulletRadius: 18, range: 158, bulletColor: '#ffd23f'
    },
    superCfg: {
      kind: 'quake', label: 'ЗЕМЛЕТРЯСЕНИЕ', dmg: 430, radius: 275, time: 5, interval: 1,
      count: 1, bulletSpeed: 100, bulletRadius: 6, range: 1, bulletColor: '#ffd23f'
    },
    gadget: { name: 'ЗЕМЛЕТРЯСЕНИЕ', kind: 'nova', power: 520, radius: 200, knock: 340, charges: 2, desc: 'Взрыв вокруг себя' },
    passive: { name: 'ТИТАН', kind: 'hp', value: 0.20, desc: '+20% здоровья' }
  },

  /* ---------------- 5. ЖИРИТ · эпический · 120 гемов ---------------- */
  {
    id: 'mikrt', name: 'ЖИРИТ', short: 'ЖИРИТ', role: 'ТОЛСТЫЙ КОТ',
    look: 'mikrt', rarity: 'ЭПИЧЕСКИЙ', rarityColor: '#b47cff', unlock: 'gems', price: 120,
    charge: 9, scale: 1.1,
    desc: 'Толстый кот из лаборатории. Бьёт лапами вблизи, ульта — прыжок через препятствия и удар по площади.',
    palette: { body: '#f4f6fb', bodyDark: '#22242c', hair: '#22242c', accent: '#9dff5e', skin: '#f4f6fb', legs: '#22242c', gun: '#5a6474', gunAccent: '#9dff5e' },
    stats: {
      scale: 1.1, speed: 274, hp: 3800, radius: 22, ammoMax: 3, reload: 1.3, fireCd: 0.5,
      attack: 'melee', meleeArc: 1.32, knock: 210, count: 1, spread: 1.32, dmg: 430, bulletSpeed: 900,
      bulletRadius: 16, range: 145, bulletColor: '#9dff5e'
    },
    superCfg: {
      kind: 'jump', label: 'ПРЫЖОК', dmg: 950, radius: 195, dist: 360, time: 0.8,
      count: 1, bulletSpeed: 100, bulletRadius: 6, range: 1, bulletColor: '#9dff5e'
    },
    gadget: { name: 'КОТИЙ ПРЫЖОК', kind: 'speedbuff', power: 1.6, ratemul: 1.5, time: 4, charges: 2, desc: '+60% скорости на 4 секунды' },
    passive: { name: 'ЖИР', kind: 'hp', value: 0.18, desc: '+18% здоровья' }
  },

  /* ---------------- 6. ЕЛЕНА · мифическая · 299 гемов ---------------- */
  {
    id: 'elena', name: 'ЕЛЕНА', short: 'ЕЛЕНА', role: 'ПОЛИЦЕЙСКАЯ',
    look: 'elena', rarity: 'МИФИЧЕСКИЙ', rarityColor: '#ff5fa8', unlock: 'gems', price: 299,
    charge: 7, scale: 1.0,
    desc: 'Сильная полицейская из Техаса. Стреляет из револьвера, ульта — крюк, который подтягивает её к цели.',
    palette: { body: '#c98a4b', bodyDark: '#8a5a2a', hair: '#3b2416', accent: '#ffd23f', skin: '#ffd3a6', legs: '#4a3a2a', gun: '#b9c2cf', gunAccent: '#ffd23f' },
    stats: {
      scale: 1.0, speed: 284, hp: 2900, radius: 19, ammoMax: 3, reload: 1.3, fireCd: 0.5,
      attack: 'shot', form: 'bullet', count: 1, spread: 0.02, dmg: 430, bulletSpeed: 1350,
      bulletRadius: 9, range: 500, bulletColor: '#dfe8f5'
    },
    superCfg: {
      kind: 'hook', label: 'КРЮК', count: 1, spread: 0.01, dmg: 300, bulletSpeed: 1500,
      bulletRadius: 13, range: 860, bulletColor: '#ffd23f'
    },
    gadget: { name: 'ПРИЦЕЛ', kind: 'dmgbuff', power: 2.0, time: 5, charges: 2, desc: 'x2 урона на 5 секунд' },
    passive: { name: 'ШЕРИФ', kind: 'speed', value: 0.12, desc: '+12% скорости' }
  },

  /* ---------------- 7. РОБОТ06 · мифический · 299 гемов ---------------- */
  {
    id: 'robot', name: 'РОБОТ06', short: 'РОБОТ06', role: 'АНИМАТРОНИК',
    look: 'robot', rarity: 'МИФИЧЕСКИЙ', rarityColor: '#ff5fa8', unlock: 'gems', price: 299,
    charge: 3, scale: 1.06,
    desc: 'Пластиковый аниматроник. Стреляет очередью неоновых пуль, ульта — лазер через всю карту.',
    palette: { body: '#b9c2cf', bodyDark: '#7c8698', hair: '#5a4a3a', accent: '#ff3b3b', skin: '#cfd8e6', legs: '#6b7484', gun: '#8c96a6', gunAccent: '#ff3b3b' },
    stats: {
      scale: 1.06, speed: 254, hp: 3800, radius: 21, ammoMax: 4, reload: 1.1, fireCd: 0.72,
      attack: 'burst', form: 'neon', burst: 3, burstGap: 0.07, count: 1, spread: 0.04, dmg: 148,
      bulletSpeed: 1700, bulletRadius: 7, range: 720, bulletColor: '#39ff88', inaccuracy: 0.02
    },
    superCfg: {
      kind: 'laser', label: 'ЛАЗЕР', dmg: 1600, width: 52, count: 1, bulletSpeed: 100,
      bulletRadius: 6, range: 1, bulletColor: '#39ff88'
    },
    gadget: { name: 'РАЗГОН', kind: 'dmgbuff', power: 1.8, time: 5, charges: 2, desc: '+80% урона на 5 секунд' },
    passive: { name: 'ПЛАСТИК', kind: 'dmg', value: 0.12, desc: '+12% урона' }
  },

  /* ---------------- 8. ВЕТЕРОК · легендарный · 699 гемов ---------------- */
  {
    id: 'veter', name: 'ВЕТЕРОК', short: 'ВЕТЕРОК', role: 'СУПЕРГЕРОЙ ВОЗДУХА',
    look: 'veter', rarity: 'ЛЕГЕНДАРНЫЙ', rarityColor: '#ffd23f', unlock: 'gems', price: 699,
    charge: 8, scale: 1.0,
    desc: 'Супергерой воздуха. Стреляет потоками воздуха, ульта — торнадо, что бьёт по радиусу и возвращается.',
    palette: { body: '#5a7dab', bodyDark: '#33507a', hair: '#eef4ff', accent: '#8fe3ff', skin: '#ffd9b8', legs: '#2b3d59', gun: '#4a6484', gunAccent: '#8fe3ff' },
    stats: {
      scale: 1.0, speed: 292, hp: 3000, radius: 19, ammoMax: 4, reload: 1.0, fireCd: 0.18,
      attack: 'stream', form: 'airpuff', streamGap: 0.18, ammoGap: 0.9, count: 1, spread: 0.08,
      dmg: 108, bulletSpeed: 1150, bulletRadius: 13, range: 560, bulletColor: '#b9f2ff', inaccuracy: 0.05
    },
    superCfg: {
      kind: 'tornado', label: 'ТОРНАДО', form: 'tornado', dmg: 200, radius: 112, interval: 0.22,
      knock: 150, count: 1, spread: 0.02, bulletSpeed: 480, bulletRadius: 44, range: 600,
      bulletColor: '#d8fbff', boomerang: true
    },
    gadget: { name: 'ПОПУТНЫЙ', kind: 'speedbuff', power: 1.6, ratemul: 1.6, time: 4, charges: 2, desc: '+60% скорости на 4 секунды' },
    passive: { name: 'ЛЁГКОСТЬ', kind: 'speed', value: 0.12, desc: '+12% скорости' }
  },

  /* ---------------- 9. ВОЗДУХАН · легендарный · 699 гемов ---------------- */
  {
    id: 'airman', name: 'ВОЗДУХАН', short: 'ВОЗДУХ', role: 'ВОИН ПЛАНЕТЫ',
    look: 'airman', rarity: 'ЛЕГЕНДАРНЫЙ', rarityColor: '#ffd23f', unlock: 'gems', price: 699,
    charge: 5, scale: 1.06,
    desc: 'Воин планеты. Держи кнопку огня — поток воздуха не кончается. Ульта — воронка, что засасывает врагов.',
    palette: { body: '#2a2d3a', bodyDark: '#15171f', hair: '#0f1116', accent: '#7cffb0', skin: '#8b93a6', legs: '#191b24', gun: '#39404f', gunAccent: '#7cffb0' },
    stats: {
      scale: 1.06, speed: 264, hp: 3600, radius: 21, ammoMax: 4, reload: 0.95, fireCd: 0.16,
      attack: 'stream', form: 'airpuff', streamGap: 0.14, ammoGap: 0.8, count: 1, spread: 0.1,
      dmg: 88, bulletSpeed: 1300, bulletRadius: 10, range: 620, bulletColor: '#7cffb0', inaccuracy: 0.045
    },
    superCfg: {
      kind: 'vortex', label: 'ВОРОНКА', dmg: 145, radius: 185, time: 4.5, interval: 0.3,
      range: 520, count: 1, bulletSpeed: 100, bulletRadius: 6, bulletColor: '#a9ffcd'
    },
    gadget: { name: 'РЫВОК ВЕТРА', kind: 'dash', power: 290, charges: 2, desc: 'Мгновенный рывок вперёд' },
    passive: { name: 'ПЛАНЕТАРНЫЙ', kind: 'dmg', value: 0.15, desc: '+15% урона' }
  }

];

/* Боты — это те же бойцы из ростера, но слабее (ИИ-версии).
   Каждый бот получает модель, палитру, атаку и ульту своего бойца. */
const BOT_MUL = { hp: 0.82, dmg: 0.6, fireCd: 1.3, speed: 0.94, reload: 1.15 };

/* стартовый боец — открыт с самого начала */
function startBrawlerIndex() {
  for (let i = 0; i < CHARACTERS.length; i++) if (CHARACTERS[i].unlock === 'start') return i;
  return 0;
}
function startBrawlerId() { return CHARACTERS[startBrawlerIndex()].id; }

function botStatsFor(def) {
  const s = Object.assign({}, def.stats);
  s.hp = Math.round(s.hp * BOT_MUL.hp);
  s.dmg = Math.round(s.dmg * BOT_MUL.dmg);
  s.fireCd = +(s.fireCd * BOT_MUL.fireCd).toFixed(3);
  s.speed = Math.round(s.speed * BOT_MUL.speed);
  s.reload = +(s.reload * BOT_MUL.reload).toFixed(2);
  return s;
}

