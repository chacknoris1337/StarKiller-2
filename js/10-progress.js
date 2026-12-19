'use strict';
/* ============================================================
   9. ПРОГРЕСС: кубки, батл пасс, квесты, валюта, настройки
   ============================================================ */
const SAVE_KEY = 'brawlclone_save_v5';
const SAVE_OLD_KEYS = ['brawlclone_save_v4', 'brawlclone_save_v3', 'brawlclone_save_v2', 'brawlclone_save_v1'];
const SAVE_VER = 5;
/* старые бойцы (до замены ростера) → новые */
const OLD_BRAWLER_MAP = { kai: 'mike', grom: 'zeus', mira: 'elena', vzhik: 'otto' };
const EGGS_FOR_ANON = 10;

/* шансы выпадения по редкости из сундуков */
const RARITY_W = {
  small: { 'ОБЫЧНЫЙ': 70, 'РЕДКИЙ': 22, 'ЭПИЧЕСКИЙ': 7, 'МИФИЧЕСКИЙ': 1, 'ЛЕГЕНДАРНЫЙ': 0.3 },
  big: { 'ОБЫЧНЫЙ': 45, 'РЕДКИЙ': 30, 'ЭПИЧЕСКИЙ': 17, 'МИФИЧЕСКИЙ': 6, 'ЛЕГЕНДАРНЫЙ': 2 },
  mega: { 'ОБЫЧНЫЙ': 20, 'РЕДКИЙ': 30, 'ЭПИЧЕСКИЙ': 27, 'МИФИЧЕСКИЙ': 16, 'ЛЕГЕНДАРНЫЙ': 7 }
};
const HISTORY_MAX = 20;
const BP_TIERS = 30;
const BP_STEP = 200;          // токенов на уровень батл пасса
const BP_PREMIUM_COST = 170;
const MAX_LVL = 11;

const ICO = {
  gem: '<svg class="i18" viewBox="0 0 24 24"><path d="M7 2h10l4 6-9 14L3 8Z" fill="#ff5fd2" stroke="#7a1a6b" stroke-width="1.6"/><path d="M7 2 12 8l5-6" stroke="#ffd1f2" stroke-width="1.3" fill="none"/></svg>',
  coin: '<svg class="i18" viewBox="0 0 24 24"><circle cx="12" cy="12" r="10" fill="#ffc12b" stroke="#a86b00" stroke-width="2"/><path d="M12 6l1.8 3.8 4.2.6-3 2.9.7 4.1L12 15.5 8.3 17.4l.7-4.1-3-2.9 4.2-.6Z" fill="#ffe9a0"/></svg>',
  pp: '<svg class="i18" viewBox="0 0 24 24"><path d="M12 2 21 7v10l-9 5-9-5V7Z" fill="#5bd94f" stroke="#1d6b26" stroke-width="2"/><path d="M13 6 8 13h3l-1 5 5-7h-3Z" fill="#eaffd0"/></svg>',
  trophy: '<svg class="i18" viewBox="0 0 24 24"><path d="M7 3h10v5a5 5 0 0 1-10 0Z" fill="#ffc12b" stroke="#7a4a00" stroke-width="1.8"/><path d="M7 4H4v2a4 4 0 0 0 4 4M17 4h3v2a4 4 0 0 1-4 4" stroke="#7a4a00" stroke-width="1.8" fill="none"/><path d="M10 13h4v4h-4z" fill="#ffc12b" stroke="#7a4a00" stroke-width="1.6"/><path d="M8 20h8" stroke="#7a4a00" stroke-width="2.4" stroke-linecap="round"/></svg>',
  token: '<svg class="i18" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9" fill="#7a5bd6" stroke="#2a1a5e" stroke-width="2"/><path d="M12 7l1.6 3.4 3.7.5-2.7 2.5.6 3.6-3.2-1.7-3.2 1.7.6-3.6-2.7-2.5 3.7-.5Z" fill="#e8dcff"/></svg>',
  skull: '<svg class="i18" viewBox="0 0 24 24"><path d="M12 2C7 2 3.5 5.6 3.5 10.4c0 2.6 1.1 4.4 2.4 5.6.6.5.9 1 .9 1.7v1.6c0 .9.7 1.7 1.7 1.7h.8v-2.2h1.6V21h2.2v-2.2h1.6V21h.8c1 0 1.7-.8 1.7-1.7v-1.6c0-.7.3-1.2.9-1.7 1.3-1.2 2.4-3 2.4-5.6C20.5 5.6 17 2 12 2Z" fill="#e8eefc" stroke="#0c1326" stroke-width="1.4"/><circle cx="8.7" cy="10.6" r="2.3" fill="#1a2438"/><circle cx="15.3" cy="10.6" r="2.3" fill="#1a2438"/></svg>',
  chest: '<svg class="i18" viewBox="0 0 24 24"><path d="M3 9c0-2.5 4-4.6 9-4.6S21 6.5 21 9v1H3V9Z" fill="#e8a44e" stroke="#5a3410" stroke-width="2" stroke-linejoin="round"/><rect x="3" y="9" width="18" height="11.5" rx="2.5" fill="#c98a3c" stroke="#5a3410" stroke-width="2"/><rect x="10.2" y="10.4" width="3.6" height="6" rx="1.4" fill="#ffd23f" stroke="#5a3410" stroke-width="1.6"/><path d="M3 13.4h18" stroke="#5a3410" stroke-width="1.6"/></svg>',
  gift: '<svg class="i18" viewBox="0 0 24 24"><rect x="3" y="9" width="18" height="12" rx="2" fill="#5cd0ff" stroke="#0d5c86" stroke-width="1.8"/><rect x="2" y="6" width="20" height="5" rx="2" fill="#9be6ff" stroke="#0d5c86" stroke-width="1.8"/><path d="M12 6v15" stroke="#0d5c86" stroke-width="2"/></svg>'
};

function todayKey() {
  const d = new Date();
  return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate();
}

function dayKey(d) {
  return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate();
}

function yesterdayKey() {
  const d = new Date();
  d.setDate(d.getDate() - 1);
  return dayKey(d);
}

function fmtClock(sec) {
  sec = Math.max(0, Math.round(sec || 0));
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return m + ':' + (s < 10 ? '0' : '') + s;
}

function fmtTotal(sec) {
  sec = Math.max(0, Math.round(sec || 0));
  const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60);
  if (h > 0) return h + 'ч ' + m + 'м';
  if (m > 0) return m + 'м ' + (sec % 60) + 'с';
  return sec + 'с';
}

const SEASON_NAMES = ['ДИКИЙ ЗАПАД', 'ПЫЛЬНЫЕ КАНЬОНЫ', 'ЗОЛОТАЯ ЛИХОРАДКА', 'НОЧНЫЕ РЕЙДЕРЫ'];

function seasonInfo() {
  const span = 30 * 86400000;
  const now = Date.now();
  const n = Math.floor(now / span) % 97 + 1;
  const left = span - (now % span);
  return {
    n: n,
    name: SEASON_NAMES[n % SEASON_NAMES.length],
    days: Math.floor(left / 86400000),
    hours: Math.floor((left % 86400000) / 3600000)
  };
}

function fmtDate(ts) {
  const d = new Date(ts);
  const p = (n) => (n < 10 ? '0' + n : '' + n);
  return p(d.getDate()) + '.' + p(d.getMonth() + 1) + ' ' + p(d.getHours()) + ':' + p(d.getMinutes());
}

function defaultQuests() {
  return [
    { id: 'kills', title: 'Вынеси 5 бойцов', stat: 'kills', need: 5, prog: 0, claimed: false, reward: { coins: 250 } },
    { id: 'wins', title: 'Победи в бою', stat: 'wins', need: 1, prog: 0, claimed: false, reward: { gems: 10, tokens: 100 } },
    { id: 'supers', title: 'Примени СУПЕР 3 раза', stat: 'supers', need: 3, prog: 0, claimed: false, reward: { pp: 120, coins: 100 } }
  ];
}

function defaultSave() {
  const br = {};
  for (let i = 0; i < CHARACTERS.length; i++) {
    br[CHARACTERS[i].id] = { lvl: 1, unlocked: CHARACTERS[i].unlock === 'start', gadget: false, passive: false };
  }
  return {
    v: SAVE_VER,
    gems: 120, coins: 800, pp: 200, trophies: 0, tokens: 0,
    bpPremium: false, bpClaimed: [], bpClaimedPrem: [],
    brawlers: br,
    bunnies: 0,
    selected: startBrawlerIndex(),
    quests: defaultQuests(), questsDate: todayKey(),
    settings: { shake: true, particles: true, cone: true, autoaim: true, hpBars: true },
    stats: {
      kills: 0, wins: 0, matches: 0, supers: 0, winsToday: 0, winsDate: todayKey(),
      dmg: 0, time: 0, bestKills: 0, bestDmg: 0, bestTime: 0,
      streak: 0, lastDay: '', winStreak: 0, bestWinStreak: 0
    },
    history: [],
    created: Date.now(),
    lastPlayed: 0
  };
}

function deepMerge(base, extra) {
  if (extra === undefined || extra === null) return base;
  if (Array.isArray(base)) return Array.isArray(extra) ? extra : base;
  if (typeof base === 'object') {
    const out = {};
    for (const k in base) out[k] = deepMerge(base[k], extra[k]);
    return out;
  }
  return (typeof extra === typeof base) ? extra : base;
}

const CHESTS = {
  small: { name: 'СУНДУК', drops: 3, brawler: 0.22, mult: 1, cost: { coins: 450 }, color: '#5cd0ff' },
  big: { name: 'БОЛЬШОЙ СУНДУК', drops: 4, brawler: 0.5, mult: 1.7, cost: { gems: 55 }, color: '#b47cff' },
  mega: { name: 'МЕГА-СУНДУК', drops: 5, brawler: 1, mult: 2.6, cost: { gems: 150 }, color: '#ffb300' }
};

function bpFreeReward(t) {
  if (t === 30) return { kind: 'chest', chest: 'mega', label: 'МЕГА-СУНДУК', ico: 'chest' };
  if (t === 25) return { kind: 'chest', chest: 'big', label: 'БОЛЬШОЙ СУНДУК', ico: 'chest' };
  if (t === 15) return { kind: 'chest', chest: 'small', label: 'СУНДУК', ico: 'chest' };
  if (t % 10 === 0) return { kind: 'gems', gems: 20, label: '20 гемов', ico: 'gem' };
  if (t % 5 === 0) return { kind: 'pp', pp: 150, label: '150 очков', ico: 'pp' };
  if (t % 2 === 0) return { kind: 'coins', coins: 200, label: '200 монет', ico: 'coin' };
  return { kind: 'coins', coins: 120, label: '120 монет', ico: 'coin' };
}

function bpPremReward(t) {
  if (t === 30) return { kind: 'gems', gems: 120, label: '120 гемов', ico: 'gem' };
  if (t === 20 || t === 10) return { kind: 'chest', chest: 'big', label: 'БОЛЬШОЙ СУНДУК', ico: 'chest' };
  if (t % 4 === 0) return { kind: 'chest', chest: 'small', label: 'СУНДУК', ico: 'chest' };
  if (t % 2 === 0) return { kind: 'pp', pp: 250, label: '250 очков', ico: 'pp' };
  return { kind: 'gems', gems: 12, label: '12 гемов', ico: 'gem' };
}

const SHOP_ITEMS = [
  { id: 'coins', title: '500 монет', sub: 'Валюта для улучшения бойцов', ico: 'coin', cost: { gems: 25 }, give: { coins: 500 } },
  { id: 'pp', title: '120 очков силы', sub: 'Прокачка бойца', ico: 'pp', cost: { coins: 250 }, give: { pp: 120 } }
];

Object.assign(Game.prototype, {

  /* ---------------- сохрание / загрузка ---------------- */
  initProgress() {
    // ищем сохранение: новая схема, затем старые версии
    const keys = [SAVE_KEY].concat(SAVE_OLD_KEYS);
    let parsed = null;
    let usedKey = null;
    for (let i = 0; i < keys.length; i++) {
      let raw = null;
      try { raw = localStorage.getItem(keys[i]); } catch (e) { raw = null; }
      if (!raw) continue;
      try { parsed = JSON.parse(raw); } catch (e) { parsed = null; }
      if (parsed && typeof parsed === 'object') { usedKey = keys[i]; break; }
      parsed = null;
    }
    this.progress = deepMerge(defaultSave(), parsed);
    // сырое сохранение нужно для переноса старых бойцов (kai/grom/mira/vzhik)
    this._rawBrawlers = (parsed && parsed.brawlers && typeof parsed.brawlers === 'object') ? parsed.brawlers : null;
    const oldVer = parsed ? (Number(parsed.v) || 0) : SAVE_VER;
    this.progress.v = SAVE_VER;
    // до 4-й схемы все бойцы были уже открыты — не отбираем их у старых сейвов
    if (parsed && oldVer < 4) {
      for (let i = 0; i < CHARACTERS.length; i++) {
        const id = CHARACTERS[i].id;
        if (!this.progress.brawlers[id]) this.progress.brawlers[id] = { lvl: 1 };
        this.progress.brawlers[id].unlocked = true;
      }
    }
    this.sanitizeSave();

    // миграция со старых версий: выбранный боец и перенос данных
    if (parsed && typeof parsed.selected === 'number') {
      this.selected = clamp(Math.round(parsed.selected), 0, CHARACTERS.length - 1);
    } else {
      this.selected = this.progress.selected;
    }

    this.rollDaily();
    if (!this.progress.brawlers[CHARACTERS[this.selected].id].unlocked) this.selected = this.firstUnlocked();
    this.progress.selected = this.selected;
    this.currentPanel = null;
    this.saveNow();
    // старые ключи больше не нужны — данные уже перенесены
    for (let i = 0; i < SAVE_OLD_KEYS.length; i++) {
      if (SAVE_OLD_KEYS[i] === usedKey) {
        try { localStorage.removeItem(SAVE_OLD_KEYS[i]); } catch (e) { /* ignore */ }
      }
    }
    this.refreshHub();
    this.bindAutoSave();
  },

  /* Проверка и починка любых данных, пришедших из localStorage или импорта */
  sanitizeSave() {
    const p = this.progress;
    const base = defaultSave();
    const num = (v, def, min, max) => {
      const n = Math.round(Number(v));
      if (!isFinite(n)) return def;
      return clamp(n, min === undefined ? 0 : min, max === undefined ? 999999999 : max);
    };

    p.gems = num(p.gems, base.gems, 0);
    p.coins = num(p.coins, base.coins, 0);
    p.pp = num(p.pp, base.pp, 0);
    p.trophies = num(p.trophies, 0, 0);
    p.tokens = num(p.tokens, 0, 0);
    p.created = num(p.created, Date.now(), 0, 1e15);
    p.lastPlayed = num(p.lastPlayed, 0, 0, 1e15);
    p.bpPremium = !!p.bpPremium;
    p.selected = num(p.selected, startBrawlerIndex(), 0, CHARACTERS.length - 1);
    p.bpClaimed = this.cleanTiers(p.bpClaimed);
    p.bpClaimedPrem = this.cleanTiers(p.bpClaimedPrem);

    // бойцы
    const br = {};
    let anyUnlocked = false;
    // миграция: у старых сохранений были kai/grom/mira/vzhik
    const oldBr = Object.assign({}, this._rawBrawlers || {}, p.brawlers || {});
    const carried = {};
    for (const oldId in OLD_BRAWLER_MAP) {
      const o = oldBr[oldId];
      if (o && o.unlocked) carried[OLD_BRAWLER_MAP[oldId]] = o;
    }
    for (let i = 0; i < CHARACTERS.length; i++) {
      const id = CHARACTERS[i].id;
      let src = p.brawlers && p.brawlers[id] ? Object.assign({}, p.brawlers[id]) : {};
      const legacy = carried[id] || null;
      if (legacy) {
        if (legacy.unlocked) src.unlocked = true;
        if ((Number(legacy.lvl) || 1) > (Number(src.lvl) || 1)) src.lvl = legacy.lvl;
        if (legacy.gadget) src.gadget = true;
        if (legacy.passive) src.passive = true;
      }
      const unlocked = src.unlocked !== undefined ? !!src.unlocked : (CHARACTERS[i].unlock === 'start');
      if (unlocked) anyUnlocked = true;
      br[id] = {
        lvl: num(src.lvl, 1, 1, MAX_LVL),
        unlocked: unlocked,
        gadget: !!src.gadget,
        passive: !!src.passive
      };
    }
    // стартовый боец доступен всегда
    br[startBrawlerId()].unlocked = true;
    if (!anyUnlocked) br[startBrawlerId()].unlocked = true;
    p.brawlers = br;
    p.bunnies = num(p.bunnies, 0, 0, 99);

    // настройки
    const sdef = base.settings;
    const s = p.settings || {};
    p.settings = {
      shake: s.shake !== false, particles: s.particles !== false, cone: s.cone !== false,
      autoaim: s.autoaim !== false, hpBars: s.hpBars !== false
    };

    // статистика
    const st = p.stats || {};
    const stBase = base.stats;
    p.stats = {
      kills: num(st.kills, 0, 0), wins: num(st.wins, 0, 0), matches: num(st.matches, 0, 0),
      supers: num(st.supers, 0, 0), winsToday: num(st.winsToday, 0, 0),
      winsDate: typeof st.winsDate === 'string' ? st.winsDate : stBase.winsDate,
      dmg: num(st.dmg, 0, 0), time: num(st.time, 0, 0),
      bestKills: num(st.bestKills, 0, 0), bestDmg: num(st.bestDmg, 0, 0), bestTime: num(st.bestTime, 0, 0),
      streak: num(st.streak, 0, 0), lastDay: typeof st.lastDay === 'string' ? st.lastDay : '',
      winStreak: num(st.winStreak, 0, 0), bestWinStreak: num(st.bestWinStreak, 0, 0)
    };

    // квесты
    const dq = defaultQuests();
    if (!Array.isArray(p.quests) || p.quests.length !== dq.length) p.quests = dq;
    p.quests = p.quests.map((q, i) => {
      const b = dq[i];
      const o = q && typeof q === 'object' ? q : {};
      return {
        id: b.id, title: b.title, stat: b.stat, need: b.need, reward: b.reward,
        prog: clamp(Math.round(Number(o.prog) || 0), 0, b.need),
        claimed: !!o.claimed
      };
    });
    p.questsDate = typeof p.questsDate === 'string' ? p.questsDate : base.questsDate;

    // история боёв
    const hist = Array.isArray(p.history) ? p.history : [];
    p.history = hist.filter((h) => h && typeof h === 'object' && Number.isFinite(Number(h.t)))
      .slice(0, HISTORY_MAX)
      .map((h) => ({
        t: Number(h.t), w: !!h.w, br: String(h.br || ''),
        n: String(h.n || 'БОЕЦ'), k: Math.max(0, Math.round(Number(h.k) || 0)),
        d: Math.max(0, Math.round(Number(h.d) || 0)),
        s: Math.max(0, Math.round(Number(h.s) || 0)),
        tr: Math.round(Number(h.tr) || 0),
        c: Math.max(0, Math.round(Number(h.c) || 0)),
        tk: Math.max(0, Math.round(Number(h.tk) || 0))
      }));

    p.v = SAVE_VER;
    return p;
  },

  cleanTiers(arr) {
    const out = [];
    if (!Array.isArray(arr)) return out;
    for (let i = 0; i < arr.length; i++) {
      const n = Math.round(Number(arr[i]));
      if (n >= 1 && n <= BP_TIERS && out.indexOf(n) < 0) out.push(n);
    }
    return out.sort((a, b) => a - b);
  },

  /* Ежедневные сбросы (квесты, победы дня) */
  rollDaily() {
    const p = this.progress;
    if (p.questsDate !== todayKey()) {
      p.questsDate = todayKey();
      p.quests = defaultQuests();
    }
    if (p.stats.winsDate !== todayKey()) {
      p.stats.winsDate = todayKey();
      p.stats.winsToday = 0;
    }
    this.saveNow();
  },

  /* Сохранение при закрытии/сворачивании вкладки */
  bindAutoSave() {
    if (this._autoSaveBound) return;
    this._autoSaveBound = true;
    const flush = () => this.saveNow();
    window.addEventListener('beforeunload', flush);
    window.addEventListener('pagehide', flush);
    document.addEventListener('visibilitychange', () => { if (document.hidden) flush(); });
    document.addEventListener('visibilitychange', () => { if (!document.hidden) this.rollDaily(); });
  },

  saveNow() {
    if (!this.progress) return;
    try {
      this.progress.lastPlayed = Date.now();
      localStorage.setItem(SAVE_KEY, JSON.stringify(this.progress));
      this._saveOk = true;
    } catch (e) {
      this._saveOk = false;
    }
  },

  /* ---------------- валюта ---------------- */
  addRewards(r) {
    const p = this.progress;
    if (!r) return;
    if (r.gems) p.gems = Math.max(0, p.gems + r.gems);
    if (r.coins) p.coins = Math.max(0, p.coins + r.coins);
    if (r.pp) p.pp = Math.max(0, p.pp + r.pp);
    if (r.tokens) p.tokens = Math.max(0, p.tokens + r.tokens);
    if (r.trophies) p.trophies = Math.max(0, p.trophies + r.trophies);
    this.saveNow();
  },

  canAfford(cost) {
    const p = this.progress;
    if (cost.gems && p.gems < cost.gems) return false;
    if (cost.coins && p.coins < cost.coins) return false;
    if (cost.pp && p.pp < cost.pp) return false;
    return true;
  },

  pay(cost) {
    const p = this.progress;
    if (cost.gems) p.gems -= cost.gems;
    if (cost.coins) p.coins -= cost.coins;
    if (cost.pp) p.pp -= cost.pp;
    this.saveNow();
  },

  addStat(key, v) {
    if (!v) return;
    const p = this.progress;
    p.stats[key] = (p.stats[key] || 0) + v;
    for (let i = 0; i < p.quests.length; i++) {
      const q = p.quests[i];
      if (q.stat === key && q.prog < q.need) q.prog = Math.min(q.need, q.prog + v);
    }
    this.saveNow();
  },

  /* ---------------- батл пасс ---------------- */
  bpLevel() { return Math.min(BP_TIERS, 1 + Math.floor(this.progress.tokens / BP_STEP)); },
  bpInTier() { return this.progress.tokens % BP_STEP; },
  bpReady() {
    let n = 0;
    const lvl = this.bpLevel();
    for (let t = 1; t <= lvl; t++) {
      if (this.progress.bpClaimed.indexOf(t) < 0) n++;
      if (this.progress.bpPremium && this.progress.bpClaimedPrem.indexOf(t) < 0) n++;
    }
    return n;
  },

  /* ---------------- прокачка ---------------- */
  lvlCost(lvl) { return { pp: 40 + lvl * 25, coins: 60 + lvl * 45 }; },
  brawlerData(id) { return this.progress.brawlers[id] || { lvl: 1, pp: 0 }; },

  /* выпадение бойца из сундука с учётом редкости */
  pickBrawlerDrop(kind) {
    const pool = this.lockedBrawlers().filter((b) => b.unlock !== 'eggs');
    if (!pool.length) return null;
    const w = RARITY_W[kind] || RARITY_W.small;
    let total = 0;
    const weights = pool.map((b) => {
      const v = w[b.rarity] === undefined ? 1 : w[b.rarity];
      total += v;
      return v;
    });
    if (total <= 0) return pool[0];
    let r = Math.random() * total;
    for (let i = 0; i < pool.length; i++) {
      r -= weights[i];
      if (r <= 0) return pool[i];
    }
    return pool[pool.length - 1];
  },

  findBrawler(id) {
    for (let i = 0; i < CHARACTERS.length; i++) if (CHARACTERS[i].id === id) return CHARACTERS[i];
    return null;
  },

  /* открыть бойца без оплаты (пасхалки, награды) */
  unlockBrawler(id, silent) {
    const def = this.findBrawler(id);
    const d = def ? this.progress.brawlers[id] : null;
    if (!def || !d || d.unlocked) return false;
    d.unlocked = true;
    this.saveNow();
    this.refreshHub();
    this.buildRoster();
    if (!silent) this.toast(def.name + ' открыт!');
    return true;
  },

  /* покупка бойца в магазине */
  buyBrawler(id) {
    const def = this.findBrawler(id);
    if (!def) return;
    const d = this.progress.brawlers[id];
    if (!d || d.unlocked) { this.toast('Боец уже открыт'); return; }
    if (def.unlock === 'gems') {
      if (this.progress.gems < def.price) { this.toast('Не хватает гемов'); return; }
      this.progress.gems -= def.price;
    } else if (def.unlock === 'eggs') {
      if ((this.progress.bunnies || 0) < EGGS_FOR_ANON) { this.toast('Нужно ' + EGGS_FOR_ANON + ' пасхалок'); return; }
    } else {
      this.toast('Этот боец выпадает из сундуков');
      return;
    }
    d.unlocked = true;
    this.saveNow();
    this.refreshHub();
    this.buildRoster();
    this.showLoot('НОВЫЙ БОЕЦ', [{ t: 'brawler', id: id, label: def.name, ico: 'chest' }]);
    if (this.currentPanel) this.renderPanel(this.currentPanel);
  },
  levelMult(id) { return 1 + 0.08 * (this.brawlerData(id).lvl - 1); },

  /* ---------------- хаб ---------------- */
  refreshHub() {
    const p = this.progress;
    const set = (id, val) => { const el = document.getElementById(id); if (el) el.textContent = val; };
    set('gemsVal', p.gems);
    set('coinsVal', p.coins);
    set('ppVal', p.pp);
    set('trophyVal', p.trophies);

    const bpBadge = document.getElementById('bpBadge');
    if (bpBadge) {
      const ready = this.bpReady();
      bpBadge.textContent = ready > 0 ? ready : this.bpLevel();
      bpBadge.style.background = ready > 0
        ? 'linear-gradient(180deg,#a6ff6b,#3ec93a)'
        : 'linear-gradient(180deg,#ff7a6b,#c81b1b)';
      bpBadge.style.color = ready > 0 ? '#0a3d10' : '#fff';
    }

    const fill = document.getElementById('xpFill');
    if (fill) fill.style.width = (this.bpInTier() / BP_STEP * 100) + '%';
    const xpv = document.getElementById('xpVal');
    if (xpv) xpv.textContent = this.bpInTier() + '/' + BP_STEP;

    const qb = document.querySelector('.quest-card .badge-num');
    if (qb) {
      const readyQ = p.quests.filter((q) => !q.claimed && q.prog >= q.need).length;
      qb.textContent = readyQ > 0 ? readyQ : p.quests.filter((q) => !q.claimed).length;
      qb.style.display = qb.textContent === '0' ? 'none' : 'grid';
    }

    const boxes = document.querySelectorAll('.daily-boxes .dbox');
    for (let i = 0; i < boxes.length; i++) {
      boxes[i].classList.toggle('on', i < Math.min(boxes.length, p.stats.winsToday));
    }

    const brBadge = document.getElementById('brBadge');
    if (brBadge) brBadge.textContent = CHARACTERS.length - this.lockedBrawlers().length;

    const lvlBadge = document.querySelector('.lvl-badge');
    if (lvlBadge) lvlBadge.textContent = Math.min(99, 1 + Math.floor(p.trophies / 100));
  },

  /* ---------------- сундуки и лут ---------------- */
  lockedBrawlers() {
    const out = [];
    for (let i = 0; i < CHARACTERS.length; i++) {
      if (!this.progress.brawlers[CHARACTERS[i].id].unlocked) out.push(CHARACTERS[i]);
    }
    return out;
  },

  rollChestItems(kind) {
    const c = CHESTS[kind] || CHESTS.small;
    const items = [];
    const locked = this.lockedBrawlers().filter((b) => b.unlock !== 'eggs');
    let brawler = null;
    if (locked.length && Math.random() < c.brawler) brawler = this.pickBrawlerDrop(kind);
    for (let i = 0; i < c.drops; i++) {
      const r = Math.random();
      if (r < 0.40) {
        const a = Math.round(rand(70, 200) * c.mult / 10) * 10;
        items.push({ t: 'coins', a: a, label: a + ' монет', ico: 'coin' });
      } else if (r < 0.72) {
        const a = Math.round(rand(40, 120) * c.mult / 5) * 5;
        items.push({ t: 'pp', a: a, label: a + ' очков', ico: 'pp' });
      } else if (r < 0.90) {
        const a = Math.max(2, Math.round(rand(3, 10) * c.mult));
        items.push({ t: 'gems', a: a, label: a + ' гемов', ico: 'gem' });
      } else {
        const a = Math.round(rand(30, 70) * c.mult / 5) * 5;
        items.push({ t: 'tokens', a: a, label: a + ' токенов', ico: 'token' });
      }
    }
    if (brawler) items.unshift({ t: 'brawler', id: brawler.id, label: brawler.name, ico: 'chest' });
    return items;
  },

  applyItems(items) {
    let coins = 0, pp = 0, gems = 0, tokens = 0;
    let unlockedNew = false;
    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      if (it.t === 'coins') coins += it.a;
      else if (it.t === 'pp') pp += it.a;
      else if (it.t === 'gems') gems += it.a;
      else if (it.t === 'tokens') tokens += it.a;
      else if (it.t === 'brawler' && this.progress.brawlers[it.id]) {
        if (!this.progress.brawlers[it.id].unlocked) unlockedNew = true;
        this.progress.brawlers[it.id].unlocked = true;
      }
    }
    this.addRewards({ coins: coins, pp: pp, gems: gems, tokens: tokens });
    this.saveNow();
    this.refreshHub();
    if (unlockedNew) this.buildRoster();
    if (this.selectedBrawlerLocked()) this.selectCharacter(this.firstUnlocked());
  },

  selectedBrawlerLocked() {
    const id = CHARACTERS[this.selected] ? CHARACTERS[this.selected].id : null;
    return id ? !this.progress.brawlers[id].unlocked : true;
  },

  firstUnlocked() {
    for (let i = 0; i < CHARACTERS.length; i++) {
      if (this.progress.brawlers[CHARACTERS[i].id].unlocked) return i;
    }
    return 0;
  },

  rewardToItems(rew) {
    if (rew.kind === 'chest') return this.rollChestItems(rew.chest);
    const a = rew.gems || rew.pp || rew.coins || 0;
    return [{ t: rew.kind, a: a, label: rew.label, ico: rew.ico }];
  },

  showLoot(title, items) {
    this.loot = { title: title, items: items };
    if (this.currentPanel) {
      this.renderPanel(this.currentPanel);
      return;
    }
    // панель не открыта — показываем модалку поверх экрана пасса
    this.lootOverlay = this.passOpen() ? 'pass' : 'none';
    const modal = document.getElementById('modal');
    if (modal) modal.classList.remove('hidden');
    this.renderPanel('pass');
  },

  openChest(kind) {
    const c = CHESTS[kind] || CHESTS.small;
    const items = this.rollChestItems(kind);
    this.applyItems(items);
    this.showLoot(c.name, items);
  },

  claimAllPass() {
    const p = this.progress;
    const lvl = this.bpLevel();
    const items = [];
    let n = 0;
    for (let t = 1; t <= lvl; t++) {
      if (p.bpClaimed.indexOf(t) < 0) {
        p.bpClaimed.push(t); n++;
        const rw = this.rewardToItems(bpFreeReward(t));
        for (let k = 0; k < rw.length; k++) items.push(rw[k]);
      }
      if (p.bpPremium && p.bpClaimedPrem.indexOf(t) < 0) {
        p.bpClaimedPrem.push(t); n++;
        const rw2 = this.rewardToItems(bpPremReward(t));
        for (let k = 0; k < rw2.length; k++) items.push(rw2[k]);
      }
    }
    p.bpClaimed.sort((a, b) => a - b);
    p.bpClaimedPrem.sort((a, b) => a - b);
    if (!n) return;
    this.applyItems(items);
    this.saveNow();
    this.showLoot('БАТЛ ПАСС · ' + n + (n === 1 ? ' НАГРАДА' : ' НАГРАД'), items);
  },

  lootHTML(items) {
    let hasBrawler = false;
    let cards = '';
    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      if (it.t === 'brawler') hasBrawler = true;
      cards += '<div class="loot' + (it.t === 'brawler' ? ' big' : '') + '" style="animation-delay:' + (0.05 + i * 0.08).toFixed(2) + 's">' +
        '<div class="loot-ico">' + (ICO[it.ico] || ICO.gift) + '</div>' +
        '<div class="loot-tx">' + it.label + '</div>' +
        (it.t === 'brawler' ? '<div class="loot-tag">НОВЫЙ БОЕЦ</div>' : '') +
        '</div>';
    }
    return '<div class="loot-wrap">' +
      '<div class="loot-chest">' + ICO.chest + '</div>' +
      '<div class="loot-title">' + (hasBrawler ? 'НОВЫЙ БОЕЦ!' : 'НАГРАДЫ') + '</div>' +
      '<div class="loot-grid">' + cards + '</div>' +
      '<button class="btn-sm green loot-ok" data-act="loot-close">ПРОДОЛЖИТЬ</button>' +
      '</div>';
  },

  /* ---------------- меню батл пасса ---------------- */
  openFromTile(name) {
    if (name === 'pass') { this.openPass(); return; }
    this.openPanel(name);
  },

  openPass() {
    this.closePanel();
    const el = document.getElementById('passScreen');
    if (!el) return;
    el.classList.remove('hidden');
    this.renderPass();
  },

  closePass() {
    const el = document.getElementById('passScreen');
    if (el) el.classList.add('hidden');
  },

  passOpen() {
    const el = document.getElementById('passScreen');
    return !!el && !el.classList.contains('hidden');
  },

  renderPass() {
    const p = this.progress;
    const lvl = this.bpLevel();
    const set = (id, v) => { const e = document.getElementById(id); if (e) e.textContent = v; };

    const si = seasonInfo();
    set('psSeason', 'СЕЗОН ' + si.n + ' · ' + si.name);
    set('psLeft', si.days + 'д ' + si.hours + 'ч');
    set('psGems', p.gems);
    set('psTotalTokens', p.tokens);
    set('psLevel', 'УРОВЕНЬ ' + lvl + ' / ' + BP_TIERS);
    set('psTokens', this.bpInTier() + ' / ' + BP_STEP);
    const fill = document.getElementById('psFill');
    if (fill) fill.style.width = (this.bpInTier() / BP_STEP * 100) + '%';

    const prem = document.getElementById('psPrem');
    if (prem) prem.classList.toggle('on', p.bpPremium);
    const premBtn = document.getElementById('psPremBtn');
    if (premBtn) {
      if (p.bpPremium) {
        premBtn.textContent = 'АКТИВЕН';
        premBtn.className = 'btn-sm done';
        premBtn.disabled = true;
      } else {
        premBtn.textContent = 'ОТКРЫТЬ · ' + BP_PREMIUM_COST + ' гемов';
        premBtn.className = 'btn-sm green' + (p.gems >= BP_PREMIUM_COST ? '' : ' off');
        premBtn.disabled = false;
      }
    }

    const track = document.getElementById('psTrack');
    if (track) {
      track.innerHTML = this.passTrackHTML();
      const card = track.querySelector('.ps-tier[data-tier="' + lvl + '"]');
      if (card) {
        requestAnimationFrame(() => {
          const rel = card.offsetLeft - track.offsetLeft;
          track.scrollLeft = Math.max(0, rel - track.clientWidth / 2 + card.offsetWidth / 2);
        });
      }
    }

    const all = document.getElementById('psClaimAll');
    if (all) {
      const ready = this.bpReady();
      all.textContent = ready > 0 ? 'ЗАБРАТЬ ВСЁ · ' + ready : 'ЗАБРАТЬ ВСЁ';
      all.classList.toggle('off', ready === 0);
      all.disabled = ready === 0;
    }
  },

  passTrackHTML() {
    const p = this.progress;
    const lvl = this.bpLevel();
    const prem = p.bpPremium;
    const card = (rew, claimed, unlocked, act, isPrem) => {
      const can = unlocked && (!isPrem || prem);
      let cls = 'ps-card ' + (isPrem ? 'prem' : 'free');
      if (claimed) cls += ' done';
      else if (can) cls += ' ready';
      else cls += ' locked';
      const st = claimed ? '✓' : (can ? 'ЗАБРАТЬ' : (isPrem && !prem ? 'ПРЕМИУМ' : 'ЗАКРЫТО'));
      return '<button class="' + cls + '" data-act="' + act + '"' + ((claimed || !can) ? ' disabled' : '') + '>' +
        '<span class="ps-ic">' + (ICO[rew.ico] || ICO.gift) + '</span>' +
        '<span class="ps-lbl">' + rew.label + '</span>' +
        '<span class="ps-state">' + st + '</span>' +
        '</button>';
    };
    let out = '';
    for (let t = 1; t <= BP_TIERS; t++) {
      const unlocked = lvl >= t;
      out += '<div class="ps-tier' + (unlocked ? ' open' : '') + '" data-tier="' + t + '">' +
        '<div class="ps-num">' + t + '</div>' +
        card(bpPremReward(t), p.bpClaimedPrem.indexOf(t) >= 0, unlocked, 'bp-prem:' + t, true) +
        card(bpFreeReward(t), p.bpClaimed.indexOf(t) >= 0, unlocked, 'bp-free:' + t, false) +
        '</div>';
    }
    return out;
  },

  passAction(act) {
    this.panelAction(act);
    if (!this.loot) this.renderPass();
  },

  /* ---------------- панели ---------------- */
  openPanel(name) {
    this.currentPanel = name;
    this.loot = null;
    const modal = document.getElementById('modal');
    if (!modal) return;
    modal.classList.remove('hidden');
    this.renderPanel(name);
  },

  closePanel() {
    this.currentPanel = null;
    this.loot = null;
    this.lootOverlay = null;
    const modal = document.getElementById('modal');
    if (modal) modal.classList.add('hidden');
  },

  renderPanel(name) {
    const titles = { pass: 'БАТЛ ПАСС', shop: 'МАГАЗИН', brawlers: 'БОЙЦЫ', quests: 'КВЕСТЫ', settings: 'НАСТРОЙКИ', profile: 'ПРОФИЛЬ' };
    const tEl = document.getElementById('modalTitle');
    const body = document.getElementById('modalBody');
    if (!body) return;
    if (this.loot) {
      if (tEl) tEl.textContent = this.loot.title;
      body.innerHTML = this.lootHTML(this.loot.items);
      body.scrollTop = 0;
      return;
    }
    if (tEl) tEl.textContent = titles[name] || 'ПАНЕЛЬ';
    body.innerHTML = this.panelHTML(name);
    if (name === 'brawlers' || name === 'profile' || name === 'shop') this.paintPortraits();
    if (name === 'pass') {
      const tiers = body.querySelectorAll('.tier');
      const cur = tiers[Math.min(tiers.length - 1, Math.max(0, this.bpLevel() - 1))];
      if (cur) body.scrollTop = Math.max(0, cur.offsetTop - body.offsetTop - 90);
    } else {
      body.scrollTop = 0;
    }
  },

  paintPortraits() {
    const list = document.querySelectorAll('#modalBody canvas[data-portrait]');
    for (let i = 0; i < list.length; i++) {
      const cv = list[i];
      const id = cv.getAttribute('data-portrait');
      let idx = -1;
      for (let k = 0; k < CHARACTERS.length; k++) if (CHARACTERS[k].id === id) idx = k;
      const hero = idx >= 0 && this.menuHeroes ? this.menuHeroes[idx] : null;
      if (!hero) continue;
      const g = cv.getContext('2d');
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.clearRect(0, 0, cv.width, cv.height);
      g.setTransform(2, 0, 0, 2, 0, 0);
      const prev = hero.aim;
      hero.aim = -0.32;
      hero.yaw3d = -0.45; hero.pitch3d = 0.08;
      hero.drawAt(g, 22, 42, 0.35, 0, false);
      hero.yaw3d = null; hero.pitch3d = undefined;
      hero.aim = prev;
    }
  },

  panelHTML(name) {
    const p = this.progress;
    if (name === 'pass') {
      const lvl = this.bpLevel();
      const prem = p.bpPremium;
      const ready = this.bpReady();
      let html = '';

      // шапка: уровень и токены
      html += '<div class="bp-head">' +
        '<div class="bp-token">' + ICO.token + '<b>' + p.tokens + '</b></div>' +
        '<div class="p-col">' +
        '<div class="p-title">УРОВЕНЬ ' + lvl + ' / ' + BP_TIERS + '</div>' +
        '<div class="p-bar"><i style="width:' + (this.bpInTier() / BP_STEP * 100) + '%"></i></div>' +
        '<div class="p-sub">' + this.bpInTier() + ' / ' + BP_STEP + ' до следующего уровня</div>' +
        '</div></div>';

      // премиум-баннер
      html += '<div class="bp-banner' + (prem ? ' on' : '') + '">' +
        '<div class="bp-crown">' + ICO.chest + '</div>' +
        '<div class="p-col">' +
        '<div class="p-title">' + (prem ? 'ПРЕМИУМ-ПРОПУСК АКТИВЕН' : 'ПРЕМИУМ-ПРОПУСК') + '</div>' +
        '<div class="p-sub">' + (prem ? 'Вторая награда на каждом уровне доступна' : 'Дополнительные награды на всех 30 уровнях') + '</div>' +
        '</div>' +
        (prem
          ? '<div class="bp-prem-on">АКТИВЕН</div>'
          : '<button class="btn-sm green" data-act="bp-premium">ОТКРЫТЬ · ' + BP_PREMIUM_COST + ' гемов</button>') +
        '</div>';

      html += '<div class="bp-legend">' +
        '<span class="lg free">БЕСПЛАТНО</span>' +
        '<span class="lg prem">ПРЕМИУМ</span>' +
        (ready > 0 ? '<button class="btn-sm" data-act="bp-claimall">ЗАБРАТЬ ВСЁ · ' + ready + '</button>' : '') +
        '</div>';

      const slot = (rew, claimed, unlocked, act, isPrem) => {
        let cls = 'bp-slot ' + (isPrem ? 'prem' : 'free');
        const can = unlocked && (!isPrem || prem);
        if (claimed) cls += ' done';
        else if (can) cls += ' ready';
        else cls += ' locked';
        let st = '';
        if (claimed) st = '<span class="bp-st">✓</span>';
        else if (can) st = '<span class="bp-st">ЗАБРАТЬ</span>';
        else st = '<span class="bp-st">' + (isPrem && !prem ? 'ПРЕМИУМ' : 'ЗАКРЫТО') + '</span>';
        return '<button class="' + cls + '" data-act="' + act + '"' +
          ((claimed || !can) ? ' disabled' : '') + '>' +
          '<span class="bp-ic">' + (ICO[rew.ico] || ICO.gift) + '</span>' +
          '<span class="bp-tx">' + rew.label + '</span>' + st + '</button>';
      };

      for (let t = 1; t <= BP_TIERS; t++) {
        const unlocked = lvl >= t;
        html += '<div class="bp-tier' + (unlocked ? ' open' : '') + '">' +
          '<div class="bp-num">' + t + '</div>' +
          slot(bpFreeReward(t), p.bpClaimed.indexOf(t) >= 0, unlocked, 'bp-free:' + t, false) +
          slot(bpPremReward(t), p.bpClaimedPrem.indexOf(t) >= 0, unlocked, 'bp-prem:' + t, true) +
          '</div>';
      }
      html += '<div class="panel-note">Токены дают за бои и квесты · премиум открывает вторую дорожку</div>';
      return html;
    }

    if (name === 'shop') {
      let html = '';

      html += '<div class="pm-label">СУНДУКИ</div>';
      const keys = ['small', 'big', 'mega'];
      for (let i = 0; i < keys.length; i++) {
        const id = keys[i];
        const c = CHESTS[id];
        const can = this.canAfford(c.cost);
        const costTxt = c.cost.gems ? c.cost.gems + ' гемов' : c.cost.coins + ' монет';
        const lockedCount = this.lockedBrawlers().length;
        html += '<div class="p-row chest-row">' +
          '<div class="p-ico chest-ico" style="background:radial-gradient(circle at 50% 30%,' + c.color + ',#141c33)">' + ICO.chest + '</div>' +
          '<div class="p-col"><div class="p-title">' + c.name + '</div>' +
          '<div class="p-sub">' + c.drops + ' награды · шанс бойца ' + Math.round(c.brawler * 100) + '%' +
          (lockedCount ? ' · не открыто бойцов: ' + lockedCount : '') + '</div></div>' +
          '<button class="btn-sm' + (can ? '' : ' off') + '" data-act="chest:' + id + '">' + costTxt + '</button>' +
          '</div>';
      }

      html += '<div class="pm-label">БОЙЦЫ</div>';
      for (let i = 0; i < CHARACTERS.length; i++) {
        const c = CHARACTERS[i];
        if (c.unlock === 'start') continue;
        const d = this.brawlerData(c.id);
        const rar = '<span class="rar-chip" style="background:' + c.rarityColor + '">' + c.rarity + '</span>';
        let right;
        if (d.unlocked) {
          right = '<span class="chip on">ОТКРЫТ</span>';
        } else if (c.unlock === 'gems') {
          const can = p.gems >= c.price;
          right = '<button class="btn-sm' + (can ? '' : ' off') + '" data-act="unlock:' + c.id + '">' + c.price + ' гемов</button>';
        } else if (c.unlock === 'eggs') {
          right = '<span class="chip' + ((p.bunnies || 0) >= EGGS_FOR_ANON ? ' on' : ' off') + '">ПАСХАЛКИ ' +
            Math.min(p.bunnies || 0, EGGS_FOR_ANON) + ' / ' + EGGS_FOR_ANON + '</span>';
        } else {
          right = '<span class="chip off">ИЗ СУНДУКОВ</span>';
        }
        html += '<div class="p-row">' +
          '<div class="p-ico p-portrait"><canvas data-portrait="' + c.id + '" width="88" height="88"></canvas></div>' +
          '<div class="p-col"><div class="p-title">' + c.name + ' ' + rar + '</div>' +
          '<div class="p-sub">' + c.role + ' · ' + c.desc + '</div></div>' +
          '<div class="p-btns">' + right + '</div></div>';
      }

      html += '<div class="pm-label">ВАЛЮТА</div>';
      for (let i = 0; i < SHOP_ITEMS.length; i++) {
        const it = SHOP_ITEMS[i];
        const costTxt = it.cost.gems ? it.cost.gems + ' гемов' : it.cost.coins + ' монет';
        const can = this.canAfford(it.cost);
        html += '<div class="p-row">' +
          '<div class="p-ico">' + ICO[it.ico] + '</div>' +
          '<div class="p-col"><div class="p-title">' + it.title + '</div>' +
          '<div class="p-sub">' + it.sub + '</div></div>' +
          '<button class="btn-sm' + (can ? '' : ' off') + '" data-act="buy:' + it.id + '">' + costTxt + '</button>' +
          '</div>';
      }
      html += '<div class="p-row"><div class="p-ico">' + ICO.gem + '</div>' +
        '<div class="p-col"><div class="p-title">Обменять кубки</div>' +
        '<div class="p-sub">100 кубков → 30 гемов</div></div>' +
        '<button class="btn-sm blue' + (p.trophies >= 100 ? '' : ' off') + '" data-act="buy:trophy">ОБМЕНЯТЬ</button></div>';
      html += '<div class="panel-note">Бойцы выпадают из сундуков — мега-сундук даёт нового бойца всегда</div>';
      return html;
    }

    if (name === 'brawlers') {
      const lockedN = this.lockedBrawlers().length;
      let html = '';
      html += '<div class="br-top">' +
        '<div class="pm-label">СПИСОК БОЙЦОВ</div>' +
        '<div class="br-count">' + (CHARACTERS.length - lockedN) + ' / ' + CHARACTERS.length + ' открыто</div>' +
        (lockedN ? '<button class="btn-sm" data-act="goto:shop">СУНДУКИ</button>' : '') +
        '</div>';

      for (let i = 0; i < CHARACTERS.length; i++) {
        const c = CHARACTERS[i];
        const d = this.brawlerData(c.id);
        const cost = this.lvlCost(d.lvl);
        const maxed = d.lvl >= MAX_LVL;
        const hp = Math.round(c.stats.hp * this.levelMult(c.id) * (d.passive && c.passive.kind === 'hp' ? 1 + c.passive.value : 1));
        const dmg = Math.round(c.stats.dmg * this.levelMult(c.id) * (d.passive && c.passive.kind === 'dmg' ? 1 + c.passive.value : 1));
        const pct = (d.lvl - 1) / (MAX_LVL - 1) * 100;
        const selected = this.selected === i;

        if (!d.unlocked) {
          let how;
          if (c.unlock === 'gems') {
            how = '<button class="btn-sm' + (p.gems >= c.price ? '' : ' off') + '" data-act="unlock:' + c.id + '">' + c.price + ' гемов</button>';
          } else if (c.unlock === 'eggs') {
            how = '<span class="chip' + ((p.bunnies || 0) >= EGGS_FOR_ANON ? ' on' : ' off') + '">ПАСХАЛКИ ' +
              Math.min(p.bunnies || 0, EGGS_FOR_ANON) + ' / ' + EGGS_FOR_ANON + '</span>';
          } else {
            how = '<button class="btn-sm blue" data-act="goto:shop">ИЗ СУНДУКОВ</button>';
          }
          html += '<div class="p-row br-row locked-row">' +
            '<div class="p-ico p-portrait lock"><canvas data-portrait="' + c.id + '" width="88" height="88"></canvas></div>' +
            '<div class="p-col">' +
            '<div class="p-title">' + c.name + ' <span class="rar-chip" style="background:' + c.rarityColor + '">' + c.rarity + '</span></div>' +
            '<div class="p-sub">' + c.role + ' · не открыт</div>' +
            '</div>' +
            '<div class="p-btns">' + how + '</div>' +
            '</div>';
          continue;
        }

        const gCost = { pp: 250, coins: 300 };
        const pCost = { pp: 450, coins: 700 };
        const pReady = d.lvl >= 5;

        let gadgetChip;
        if (d.gadget) {
          gadgetChip = '<span class="chip on">ГАДЖЕТ ✓ ' + c.gadget.name + '</span>';
        } else {
          const can = p.pp >= gCost.pp && p.coins >= gCost.coins;
          gadgetChip = '<button class="chip' + (can ? '' : ' off') + '" data-act="gadget:' + c.id + '">' +
            'ГАДЖЕТ · ' + gCost.pp + ' оч. + ' + gCost.coins + ' мон.</button>';
        }

        let passiveChip;
        if (d.passive) {
          passiveChip = '<span class="chip on">ПАССИВКА ✓ ' + c.passive.name + '</span>';
        } else if (!pReady) {
          passiveChip = '<span class="chip off">ПАССИВКА · с 5 уровня</span>';
        } else {
          const canP = p.pp >= pCost.pp && p.coins >= pCost.coins;
          passiveChip = '<button class="chip' + (canP ? '' : ' off') + '" data-act="passive:' + c.id + '">' +
            'ПАССИВКА · ' + pCost.pp + ' оч. + ' + pCost.coins + ' мон.</button>';
        }

        html += '<div class="p-row br-row' + (selected ? ' hl' : '') + '">' +
          '<div class="p-ico p-portrait"><canvas data-portrait="' + c.id + '" width="88" height="88"></canvas></div>' +
          '<div class="p-col">' +
          '<div class="p-title">' + c.name + ' <span class="rar-chip" style="background:' + c.rarityColor + '">' + c.rarity + '</span> · УР. ' + d.lvl + (maxed ? ' MAX' : '') + '</div>' +
          '<div class="p-bar blue"><i style="width:' + pct + '%"></i></div>' +
          '<div class="p-sub">HP ' + hp + ' · урон ' + dmg + ' · супер «' + (c.superCfg.label || 'СУПЕР') + '»</div>' +
          '<div class="chips">' + gadgetChip + passiveChip + '</div>' +
          '</div>' +
          '<div class="p-btns">' +
          (maxed
            ? '<button class="btn-sm done">MAX</button>'
            : '<button class="btn-sm green' + (p.pp >= cost.pp && p.coins >= cost.coins ? '' : ' off') + '" data-act="lvl:' + c.id + '">УЛУЧШИТЬ<br><small>' + cost.pp + ' оч · ' + cost.coins + ' мон</small></button>') +
          '<button class="btn-sm blue' + (selected ? ' off' : '') + '" data-act="pick:' + c.id + '">' + (selected ? 'ВЫБРАН' : 'ВЫБРАТЬ') + '</button>' +
          '</div></div>';
      }
      html += '<div class="panel-note">Уровень +8% HP и урона · гаджет — активный навык в бою · пассивка работает всегда</div>';
      return html;
    }

    if (name === 'quests') {
      let html = '';
      for (let i = 0; i < p.quests.length; i++) {
        const q = p.quests[i];
        const done = q.prog >= q.need;
        const rw = [];
        if (q.reward.coins) rw.push(ICO.coin + ' ' + q.reward.coins);
        if (q.reward.gems) rw.push(ICO.gem + ' ' + q.reward.gems);
        if (q.reward.pp) rw.push(ICO.pp + ' ' + q.reward.pp);
        if (q.reward.tokens) rw.push(ICO.token + ' ' + q.reward.tokens);
        html += '<div class="p-row' + (done && !q.claimed ? ' hl' : '') + '">' +
          '<div class="p-ico">' + ICO.skull + '</div>' +
          '<div class="p-col">' +
          '<div class="p-title">' + q.title + '</div>' +
          '<div class="p-bar"><i style="width:' + Math.min(100, q.prog / q.need * 100) + '%"></i></div>' +
          '<div class="p-sub">' + Math.min(q.prog, q.need) + ' / ' + q.need + ' · награда: ' + rw.join(' + ') + '</div>' +
          '</div>' +
          (q.claimed
            ? '<button class="btn-sm done">ПОЛУЧЕНО</button>'
            : '<button class="btn-sm' + (done ? '' : ' off') + '"' + (done ? '' : ' disabled') + ' data-act="quest:' + i + '">ЗАБРАТЬ</button>') +
          '</div>';
      }
      html += '<div class="panel-note">Квесты обновляются каждый день</div>';
      return html;
    }

    if (name === 'profile') {
      const st = p.stats;
      const wr = st.matches ? Math.round(st.wins / st.matches * 100) : 0;
      const cell = (v, l) => '<div><b>' + v + '</b><span>' + l + '</span></div>';
      const cur = CHARACTERS[clamp(p.selected, 0, CHARACTERS.length - 1)];
      let html = '';

      html += '<div class="p-row hl">' +
        '<div class="p-ico p-portrait"><canvas data-portrait="' + cur.id + '" width="88" height="88"></canvas></div>' +
        '<div class="p-col"><div class="p-title">BRAWLER · УР. ' + Math.min(99, 1 + Math.floor(p.trophies / 100)) + '</div>' +
        '<div class="p-sub">' + p.trophies + ' кубков · дней подряд: ' + st.streak + ' · серия побед: ' + st.winStreak + '</div></div>' +
        '</div>';

      html += '<div class="pm-card pv-card"><div class="pm-label">ОБЩАЯ СТАТИСТИКА</div><div class="pm-stats">' +
        cell(st.matches, 'боёв') + cell(st.wins, 'побед') +
        cell(wr + '%', 'винрейт') + cell(st.kills, 'убийств') +
        cell(Math.round(st.dmg), 'урона') + cell(fmtTotal(st.time), 'в игре') +
        '</div></div>';

      html += '<div class="pm-card pv-card"><div class="pm-label">ПАСХАЛКИ <span>' + Math.min(p.bunnies || 0, EGGS_FOR_ANON) + ' / ' + EGGS_FOR_ANON + '</span></div>' +
        '<div class="p-sub">Пасхалки лежат на карте в бою. 10 штук открывают АМОНИМУСА' +
        (p.brawlers.anon.unlocked ? ' — уже открыт!' : '') + '</div>' +
        '<div class="p-bar"><i style="width:' + Math.min(100, (p.bunnies || 0) / EGGS_FOR_ANON * 100) + '%"></i></div>' +
        '</div>';

      html += '<div class="pm-card pv-card"><div class="pm-label">ЛУЧШИЙ БОЙ</div><div class="pm-stats">' +
        cell(st.bestKills, 'убийств') + cell(Math.round(st.bestDmg), 'урона') +
        cell(st.bestTime ? fmtClock(st.bestTime) : '—', 'быстрая победа') +
        cell(st.bestWinStreak, 'серия побед') +
        '</div></div>';

      html += '<div class="pm-card pv-card"><div class="pm-label">ИСТОРИЯ БОЁВ <span>' + p.history.length + ' / ' + HISTORY_MAX + '</span></div>';
      if (!p.history.length) {
        html += '<div class="panel-note">Боёв ещё не было</div>';
      } else {
        for (let i = 0; i < p.history.length; i++) {
          const h = p.history[i];
          html += '<div class="pv-h ' + (h.w ? 'win' : 'lose') + '">' +
            '<b>' + (h.w ? 'ПОБЕДА' : 'ПОРАЖЕНИЕ') + '</b>' +
            '<span>' + h.n + '</span>' +
            '<span class="sp"></span>' +
            '<span>' + h.k + ' уб · ' + Math.round(h.d) + ' ур · ' + fmtClock(h.s) + '</span>' +
            '<span class="' + (h.tr >= 0 ? 'up' : 'down') + '">' + (h.tr > 0 ? '+' : '') + h.tr + '</span>' +
            '<span class="dt">' + fmtDate(h.t) + '</span>' +
            '</div>';
        }
      }
      html += '</div>';

      html += '<div class="pm-card pv-card"><div class="pm-label">СОХРАНЕНИЕ <span>' + (this._saveOk ? 'автосохранение включено' : 'нет доступа к localStorage') + '</span></div>' +
        '<textarea id="saveIO" class="save-io" spellcheck="false" placeholder="Нажми ЭКСПОРТ, чтобы получить код сохранения, или вставь сюда свой код и нажми ЗАГРУЗИТЬ"></textarea>' +
        '<div class="p-btns">' +
        '<button class="btn-sm blue" data-act="save-export">ЭКСПОРТ</button>' +
        '<button class="btn-sm green" data-act="save-import">ЗАГРУЗИТЬ</button>' +
        '<button class="btn-sm red" data-act="reset">СБРОС</button>' +
        '</div>' +
        '<div class="panel-note">Все данные хранятся в браузере: валюта, кубки, батл пасс, квесты, бойцы, настройки, статистика и история</div>' +
        '</div>';
      return html;
    }

    if (name === 'settings') {
      const s = p.settings;
      const row = (key, title, sub) => {
        return '<div class="p-row">' +
          '<div class="p-col"><div class="p-title">' + title + '</div><div class="p-sub">' + sub + '</div></div>' +
          '<div class="tog' + (s[key] ? ' on' : '') + '" data-act="set:' + key + '"><i></i></div>' +
          '</div>';
      };
      let html = '';
      /* на узких экранах боковые плитки скрыты — даём быстрый переход из настроек */
      html += '<div class="panel-nav only-narrow">' +
        '<button class="btn-sm gold" data-act="goto:pass">БАТЛ ПАСС</button>' +
        '<button class="btn-sm" data-act="goto:shop">МАГАЗИН</button>' +
        '<button class="btn-sm" data-act="goto:brawlers">БОЙЦЫ</button>' +
        '<button class="btn-sm" data-act="goto:quests">КВЕСТЫ</button>' +
        '<button class="btn-sm" data-act="goto:profile">ПРОФИЛЬ</button></div>';
      html += row('shake', 'Тряска экрана', 'Взрывы и попадания трясут камеру');
      html += row('particles', 'Частицы', 'Пыль, искры и обломки');
      html += row('cone', 'Конус прицела', 'Показывать всегда (иначе — только при стрельбе)');
      html += row('hpBars', 'Полоски здоровья', 'Полоски HP над бойцами');
      html += row('autoaim', 'Автоприцел', 'Тап по экрану целится в ближайшего врага');
      html += '<div class="p-row"><div class="p-col"><div class="p-title">Сбросить прогресс</div>' +
        '<div class="p-sub">Кубки, валюта, уровни и батл пасс обнулятся</div></div>' +
        '<button class="btn-sm red" data-act="reset">СБРОС</button></div>';
      html += '<div class="panel-note">Прогресс хранится локально в браузере</div>';
      return html;
    }
    return '';
  },

  panelAction(act) {
    const p = this.progress;
    const parts = act.split(':');
    const cmd = parts[0];
    const arg = parts[1];

    if (cmd === 'goto') { this.openFromTile(arg); return; }
    if (cmd === 'unlock') { this.buyBrawler(arg); return; }

    if (cmd === 'save-export') {
      const code = JSON.stringify(this.progress);
      this.renderPanel('profile');
      const ta = document.getElementById('saveIO');
      if (ta) {
        ta.value = code;
        ta.focus();
        if (ta.select) ta.select();
      }
      this.toast('Код готов — скопируй его');
      return;
    }
    if (cmd === 'save-import') {
      const ta = document.getElementById('saveIO');
      const code = ta ? ta.value.trim() : '';
      if (!code) { this.toast('Сначала вставь код в поле'); return; }
      let data = null;
      try { data = JSON.parse(code); } catch (e) { data = null; }
      if (!data || typeof data !== 'object') { this.toast('Это не код сохранения'); return; }
      this.progress = deepMerge(defaultSave(), data);
      this.progress.v = SAVE_VER;
      this.sanitizeSave();
      this.rollDaily();
      this.selected = this.progress.selected;
      this.saveNow();
      this.refreshHub();
      this.menuHero = new Player(this, 0, 0, CHARACTERS[this.selected]);
    this.menuHero.spawnT0 = this.time; // анимация появления в лобби стартует сейчас
    this.menuHero.spawnKind = animStyleOf(this.menuHero.look).spawn || 'shot';
      const btns = document.querySelectorAll('#roster .hero');
      for (let k = 0; k < btns.length; k++) btns[k].classList.toggle('active', k === this.selected);
      this.drawProfile();
      this.renderPanel('profile');
      this.toast('Сохранение загружено');
      return;
    }

    if (cmd === 'set') {
      p.settings[arg] = !p.settings[arg];
      this.saveNow();
    } else if (cmd === 'reset') {
      if (this._resetArmed) {
        this.progress = defaultSave();
        this.saveNow();
        this._resetArmed = false;
        this.refreshHub();
        this._saveOk = true;
        this.selectCharacter(0);
        this.openPanel('settings');
        this.toast('Прогресс сброшен');
        return;
      }
      this._resetArmed = true;
      this.toast('Нажми СБРОС ещё раз для подтверждения');
      setTimeout(() => { this._resetArmed = false; }, 3000);
    } else if (cmd === 'bp-premium') {
      if (p.bpPremium) return;
      if (p.gems < BP_PREMIUM_COST) { this.toast('Не хватает гемов'); return; }
      p.gems -= BP_PREMIUM_COST;
      p.bpPremium = true;
      this.saveNow();
      this.toast('Премиум-пропуск активирован!');
    } else if (cmd === 'bp-free') {
      const t = parseInt(arg, 10);
      if (this.bpLevel() < t || p.bpClaimed.indexOf(t) >= 0) return;
      p.bpClaimed.push(t);
      p.bpClaimed.sort((a, b) => a - b);
      this.saveNow();
      const rwF = bpFreeReward(t);
      if (rwF.kind === 'chest') { this.openChest(rwF.chest); return; }
      this.addRewards({ coins: rwF.coins || 0, pp: rwF.pp || 0, gems: rwF.gems || 0 });
    } else if (cmd === 'bp-prem') {
      const t = parseInt(arg, 10);
      if (!p.bpPremium || this.bpLevel() < t || p.bpClaimedPrem.indexOf(t) >= 0) return;
      p.bpClaimedPrem.push(t);
      p.bpClaimedPrem.sort((a, b) => a - b);
      this.saveNow();
      const rwP = bpPremReward(t);
      if (rwP.kind === 'chest') { this.openChest(rwP.chest); return; }
      this.addRewards({ coins: rwP.coins || 0, pp: rwP.pp || 0, gems: rwP.gems || 0 });
    } else if (cmd === 'bp-claimall') {
      this.claimAllPass();
      return;
    } else if (cmd === 'chest') {
      const ch = CHESTS[arg];
      if (!ch) return;
      if (!this.canAfford(ch.cost)) { this.toast('Не хватает валюты'); return; }
      this.pay(ch.cost);
      this.openChest(arg);
      return;
    } else if (cmd === 'loot-close') {
      this.loot = null;
      if (this.lootOverlay) {
        const back = this.lootOverlay;
        this.lootOverlay = null;
        const modal = document.getElementById('modal');
        if (modal) modal.classList.add('hidden');
        this.currentPanel = null;
        if (back === 'pass') this.renderPass();
        return;
      }
      if (this.currentPanel) this.renderPanel(this.currentPanel);
      return;
    } else if (cmd === 'buy') {
      const item = SHOP_ITEMS.filter((s) => s.id === arg)[0];
      if (arg === 'trophy') {
        if (p.trophies < 100) return;
        p.trophies -= 100;
        this.addRewards({ gems: 30 });
      } else if (item) {
        if (!this.canAfford(item.cost)) { this.toast('Не хватает валюты'); return; }
        this.pay(item.cost);
        if (item.give) {
          this.addRewards(item.give);
        } else {
          const roll = Math.random();
          if (roll < 0.4) this.addRewards({ coins: 200 + Math.floor(Math.random() * 400) });
          else if (roll < 0.8) this.addRewards({ pp: 100 + Math.floor(Math.random() * 200) });
          else this.addRewards({ gems: 5 + Math.floor(Math.random() * 16) });
          this.toast('Из ящика что-то выпало!');
        }
      }
    } else if (cmd === 'lvl') {
      const d = this.brawlerData(arg);
      if (d.lvl >= MAX_LVL) return;
      const cost = this.lvlCost(d.lvl);
      if (p.pp < cost.pp) { this.toast('Мало очков силы'); return; }
      if (p.coins < cost.coins) { this.toast('Мало монет'); return; }
      p.pp -= cost.pp;
      p.coins -= cost.coins;
      d.lvl++;
      this.saveNow();
      this.toast('Уровень повышен!');
    } else if (cmd === 'gadget') {
      const d = this.brawlerData(arg);
      if (d.gadget) return;
      if (p.pp < 250 || p.coins < 300) { this.toast('Нужно 250 очков и 300 монет'); return; }
      p.pp -= 250; p.coins -= 300; d.gadget = true;
      this.saveNow();
      this.toast('Гаджет открыт!');
    } else if (cmd === 'passive') {
      const d = this.brawlerData(arg);
      if (d.passive) return;
      if (d.lvl < 5) { this.toast('Пассивка доступна с 5 уровня'); return; }
      if (p.pp < 450 || p.coins < 700) { this.toast('Нужно 450 очков и 700 монет'); return; }
      p.pp -= 450; p.coins -= 700; d.passive = true;
      this.saveNow();
      this.toast('Пассивка открыта!');
    } else if (cmd === 'goto') {
      if (arg === 'shop') { this.openPanel('shop'); return; }
    } else if (cmd === 'pick') {
      const idx = CHARACTERS.findIndex((c) => c.id === arg);
      if (idx >= 0) this.selectCharacter(idx);
    } else if (cmd === 'quest') {
      const q = p.quests[parseInt(arg, 10)];
      if (!q || q.claimed || q.prog < q.need) return;
      q.claimed = true;
      this.addRewards(q.reward);
      this.toast('Квест выполнен!');
    }

    this.refreshHub();
    if (this.currentPanel) this.renderPanel(this.currentPanel);
  },

  /* ---------------- итоги боя ---------------- */
  grantMatchRewards(win) {
    const kills = this.kills;
    const r = {
      coins: 40 + kills * 35 + (win ? 60 : 0),
      pp: 15 + kills * 9,
      tokens: 20 + kills * 6 + (win ? 40 : 0),
      trophies: win ? (10 + kills * 2) : Math.max(-5, kills - 5)
    };
    this.lastRewards = r;
    this.addRewards(r);
    // пасхалки, собранные на карте
    if (this.bunnies > 0) {
      this.progress.bunnies = Math.min(EGGS_FOR_ANON, (this.progress.bunnies || 0) + this.bunnies);
      r.bunnies = this.bunnies;
      if ((this.progress.bunnies || 0) >= EGGS_FOR_ANON && !this.progress.brawlers.anon.unlocked) {
        this.unlockBrawler('anon', true);
        r.anonUnlocked = true;
      }
    }
    this.addStat('matches', 1);
    if (win) {
      this.addStat('wins', 1);
      this.progress.stats.winsToday++;
      this.progress.stats.winsDate = todayKey();
    }

    const st = this.progress.stats;
    const secs = Math.round(this.matchTime || 0);
    const dmg = Math.round(this.dmgDealt || 0);
    st.dmg += dmg;
    st.time += secs;
    if (kills > st.bestKills) st.bestKills = kills;
    if (dmg > st.bestDmg) st.bestDmg = dmg;
    if (win && (st.bestTime === 0 || secs < st.bestTime)) st.bestTime = secs;
    st.winStreak = win ? st.winStreak + 1 : 0;
    if (st.winStreak > st.bestWinStreak) st.bestWinStreak = st.winStreak;
    const day = todayKey();
    if (st.lastDay !== day) {
      st.streak = st.lastDay === yesterdayKey() ? st.streak + 1 : 1;
      st.lastDay = day;
    }
    this.progress.history.unshift({
      t: Date.now(), w: win, br: this.player.def.id, n: this.player.def.name,
      k: kills, d: dmg, s: secs, tr: r.trophies, c: r.coins, tk: r.tokens
    });
    if (this.progress.history.length > HISTORY_MAX) this.progress.history.length = HISTORY_MAX;

    this.saveNow();
    this.refreshHub();
    this.renderRewards(r);
    return r;
  },

  renderRewards(r) {
    const el = document.getElementById('overRewards');
    if (!el) return;
    const chip = (ico, val, cls) => '<span class="rw' + (cls ? ' ' + cls : '') + '">' + ico + ' ' + val + '</span>';
    let html = '';
    html += chip(ICO.trophy, (r.trophies > 0 ? '+' : '') + r.trophies, r.trophies >= 0 ? 'gold' : 'minus');
    html += chip(ICO.coin, '+' + r.coins, '');
    html += chip(ICO.pp, '+' + r.pp, '');
    html += chip(ICO.token, '+' + r.tokens, '');
    if (r.bunnies) html += chip('🥚', '+' + r.bunnies + ' пасхалок', 'gold');
    if (r.anonUnlocked) html += chip(ICO.chest, 'АМОНИМУС ОТКРЫТ', 'gold');
    el.innerHTML = html;
  }
});

