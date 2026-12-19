'use strict';
/* ============================================================
   12. СЕТЬ: глобальный поиск матча (WebSocket)
   Сервер: server/server.js — матчмейкинг в очередь + комнаты
   и ретрансляция пакетов между соперниками.

   Модель сети (MVP):
   - каждый клиент симулирует СВОЕГО бойца и шлёт снимки состояния
     (state) ~20 раз/сек; соперник интерполируется из снимков
     (RemoteBrawler);
   - выстрел соперника воспроизводится как ВИЗУАЛЬНЫЙ
     (visualOnly: пули без урона, анимация атаки);
   - урон начисляет СТРЕЛОК: попадание по прокси не применяется
     локально, а уходит пакету hit жертве, которая применяет его
     обычным takeDamage (со щитами, нокбэком и килл-фидом).
   ============================================================ */
const NETCFG = {
  url: null, // null = тот же хост, что раздаёт игру; при file:// — ws://localhost:3000
  stateHz: 20
};

function netWsUrl() {
  if (NETCFG.url) return NETCFG.url;
  const loc = window.location || {};
  if (loc.protocol === 'http:' || loc.protocol === 'https:') {
    return (loc.protocol === 'https:' ? 'wss://' : 'ws://') + loc.host;
  }
  return 'ws://localhost:3000';
}

/* --- сетевой прокси соперника: боец, которым управляет сеть --- */
class RemoteBrawler extends Brawler {
  constructor(game, x, y, def, slot, name) {
    super(game, x, y, def.stats, def.palette, name);
    this.def = def;
    this.look = def.look || 'otto';
    this.team = 10 + slot; // у каждого свой: враждебен игроку (team 0)
    this.slot = slot;
    this.isRemoteProxy = true;
    this._net = null; // последний снимок состояния от владельца
  }

  update(dt) {
    super.tick(dt); // таймеры/перезарядка базового класса
    const t = this._net;
    if (!t) return;
    const k = 1 - Math.exp(-20 * dt);
    this.x += (t.x - this.x) * k;
    this.y += (t.y - this.y) * k;
    if (Math.abs(t.x - this.x) > 420 || Math.abs(t.y - this.y) > 420) { this.x = t.x; this.y = t.y; }
    this.aim = angleLerp(this.aim, t.a, 1 - Math.exp(-30 * dt));
    this.moving = !!t.mv;
    if (this.moving) this.walkPhase += dt * 11;
    else this.walkPhase *= Math.pow(0.9, Math.max(0, dt * 60));
    this.hp = t.hp;
    this.ammo = t.am;
    this.superCharge = t.sup || 0;
    this.shieldHp = t.sh || 0;
    if (t.shm) this.shieldMax = t.shm;
    this.jumpH = t.jh || 0;
    this.jumping = this.jumpH > 0;
    if (this.hp <= 0 && this.alive) { this.hp = 0; this.die(); }
  }
}

/* --- сетевой клиент: соединение, очередь, матч, пакеты --- */
const Net = {
  ws: null,
  state: 'idle', // idle | connecting | searching | inmatch
  slot: -1,
  room: null,
  peers: new Map(), // slot -> RemoteBrawler
  pingMs: 0,
  _stateAcc: 0,
  _pingAcc: 0,
  _lastFireT: 0,
  _wantQueue: false,

  send(obj) {
    if (this.ws && this.ws.readyState === 1) {
      try { this.ws.send(JSON.stringify(obj)); } catch (e) { /* noop */ }
    }
  },

  connect(cb) {
    if (this.ws && this.ws.readyState === 1) { cb(null); return; }
    if (typeof WebSocket === 'undefined') { cb(new Error('no websockets')); return; }
    const ws = new WebSocket(netWsUrl());
    this.ws = ws;
    let done = false;
    const finish = (err) => { if (!done) { done = true; cb(err); } };
    ws.onopen = () => finish(null);
    ws.onerror = () => finish(new Error('ws error'));
    ws.onmessage = (ev) => {
      let m;
      try { m = JSON.parse(ev.data); } catch (e) { return; }
      this._onMsg(m);
    };
    ws.onclose = () => {
      if (this.ws === ws) this.ws = null;
      finish(new Error('closed'));
      this._onDrop();
    };
  },

  /* кнопка «ГЛОБАЛЬНЫЙ МАТЧ»: подключение + очередь */
  search() {
    const g = window.GAME;
    if (!g) return;
    if (this.state === 'searching' || this.state === 'connecting') return;
    if (this.state === 'inmatch') this.leaveMatch();
    this._wantQueue = true;
    this.state = 'connecting';
    NetUI.show('Подключение к серверу…');
    this.connect((err) => {
      if (err) {
        this.state = 'idle';
        this._wantQueue = false;
        NetUI.setStatus('Сервер недоступен. Попробуй позже.');
        NetUI.hideSoon(1700);
        return;
      }
      const def = CHARACTERS[g.selected] || CHARACTERS[0];
      this.state = 'searching';
      this.send({ t: 'queue', name: def.name || 'Игрок', look: def.look || 'otto' });
      NetUI.setStatus('Поиск соперника…');
    });
  },

  cancel() {
    this._wantQueue = false;
    this.send({ t: 'cancel' });
    if (this.state === 'searching') this.state = 'idle';
    NetUI.hide();
  },

  /* выход из матча (в меню / по окончании): пакеты больше не шлём */
  leaveMatch() {
    const g = window.GAME;
    this.send({ t: 'leave' });
    this.peers.clear();
    this.slot = -1;
    this.room = null;
    if (this.state === 'inmatch') this.state = 'idle';
    if (g) g.netMatch = false;
  },

  /* кнопка «ЕЩЁ РАЗ» после сетевого матча — снова в поиск */
  searchAgain() {
    const g = window.GAME;
    if (g) g.netMatch = false;
    this.peers.clear();
    this.slot = -1;
    this.room = null;
    this.state = 'idle';
    this.search();
  },

  /* вызывается из Game.update, пока идёт сетевой матч */
  tick(dt) {
    this._stateAcc += dt;
    if (this._stateAcc >= 1 / NETCFG.stateHz) {
      this._stateAcc = 0;
      this._sendState();
    }
    this._pingAcc += dt;
    if (this._pingAcc >= 2) {
      this._pingAcc = 0;
      this.send({ t: 'ping', ts: Date.now() });
    }
  },

  _sendState() {
    const g = window.GAME;
    const p = g && g.player;
    if (!p || !p.alive) return;
    const r1 = (v) => Math.round(v * 10) / 10;
    this.send({
      t: 'state',
      x: r1(p.x), y: r1(p.y), a: +p.aim.toFixed(3), mv: p.moving ? 1 : 0,
      hp: Math.ceil(p.hp), am: p.ammo, sup: Math.round(p.superCharge || 0),
      sh: Math.round(p.shieldHp || 0), shm: p.shieldMax || 0, jh: Math.round(p.jumpH || 0)
    });
  },

  /* хук из Brawler.startAttackAnim: анимация выстрела/супера сопернику */
  sendFireAnim(kind, superShot) {
    const now = performance.now();
    const gap = kind === 'stream' ? 140 : 70; // поток стреляет непрерывно — реже шлём
    if (now - this._lastFireT < gap) return;
    this._lastFireT = now;
    const g = window.GAME;
    const p = g && g.player;
    this.send({ t: 'fire', k: kind, s: superShot ? 1 : 0, a: p ? +p.aim.toFixed(3) : 0 });
  },

  /* хук из Brawler.takeDamage: урон по прокси начисляет стрелок */
  sendHit(slot, dmg, opts) {
    this.send({
      t: 'hit', target: slot, dmg: Math.round(dmg),
      ang: opts && opts.angle ? +opts.angle.toFixed(3) : 0,
      knock: opts && opts.knock ? Math.round(opts.knock) : 0,
      sup: opts && opts.superShot ? 1 : 0
    });
  },

  sendDead() { this.send({ t: 'dead' }); },

  _onDrop() {
    if (this.state === 'searching' || this.state === 'connecting') {
      if (this._wantQueue) {
        this.state = 'idle';
        this._wantQueue = false;
        NetUI.setStatus('Соединение потеряно');
        NetUI.hideSoon(1700);
      }
      return;
    }
    if (this.state === 'inmatch') {
      const g = window.GAME;
      this.state = 'idle';
      if (g) {
        g.netMatch = false;
        for (const px of this.peers.values()) {
          if (px.alive) { px.hp = 0; px.lastKiller = g.player; px.die(); }
        }
        if (g.toast) g.toast('Соединение потеряно — победа за тобой');
      }
      this.peers.clear();
      this.slot = -1;
      this.room = null;
    }
  },

  _onMsg(m) {
    const g = window.GAME;
    switch (m.t) {
      case 'queued':
        if (this.state === 'searching') NetUI.setStatus('Поиск соперника… (' + m.inQueue + ' в очереди)');
        break;
      case 'pong':
        this.pingMs = Math.max(1, Date.now() - (m.ts || Date.now()));
        NetUI.setPing(this.pingMs);
        break;
      case 'matchfound': {
        this.slot = m.slot;
        this.room = m.room;
        this.state = 'inmatch';
        NetUI.hide();
        if (g) {
          g.startNetMatch(m);
          this.peers.clear();
          for (const b of g.bots) if (b.isRemoteProxy) this.peers.set(b.slot, b);
        }
        break;
      }
      case 'relay':
        this._onRelay(m.from, m.m || {});
        break;
      case 'peerleft': {
        const px = this.peers.get(m.slot);
        if (px && px.alive && g) {
          px.hp = 0;
          px.lastKiller = g.player;
          px.die();
          if (g.toast) g.toast('Соперник вышел из матча');
        }
        break;
      }
      case 'error':
        NetUI.setStatus('Ошибка сервера');
        break;
    }
  },

  _onRelay(from, m) {
    const g = window.GAME;
    if (!g || !g.netMatch) return;
    const px = this.peers.get(from) || null;
    if (m.t === 'state') {
      if (px) px._net = m;
    } else if (m.t === 'fire') {
      if (px && px.alive) this._remoteFire(px, m);
    } else if (m.t === 'hit') {
      const p = g.player;
      if (p && p.alive) {
        const ang = m.ang || 0;
        p.takeDamage(m.dmg, p.x - Math.cos(ang) * 40, p.y - Math.sin(ang) * 40,
          { angle: ang, knock: m.knock || 0, superShot: !!m.sup, src: px });
      }
    } else if (m.t === 'dead') {
      if (px && px.alive) { px.hp = 0; px.lastKiller = g.player; px.die(); }
    }
  },

  /* визуальное воспроизведение выстрела соперника: пули без урона,
     настоящий урон уже идёт пакетами hit от стрелка */
  _remoteFire(px, m) {
    px.aim = m.a || px.aim;
    const sup = !!m.s;
    px.startAttackAnim(m.k, sup);
    const atk = px.cfg.attack;
    if (sup) px.fireProjectile(px.cfg, 1, { visualOnly: true, superShot: true });
    else if (atk === 'melee') px.meleeAttack(px.cfg, { visualOnly: true });
    else if (atk === 'lob') px.lobAttack(px.cfg, { visualOnly: true });
    else if (atk === 'burst') px.burstAttack(px.cfg, 1, { visualOnly: true });
    else px.fireProjectile(px.cfg, 1, { visualOnly: true });
  }
};

/* --- оверлей поиска матча --- */
const NetUI = {
  _hideTimer: 0,
  _el(id) { return document.getElementById(id); },
  show(status) {
    const o = this._el('netOverlay');
    if (!o) return;
    clearTimeout(this._hideTimer);
    o.classList.remove('hidden');
    this.setStatus(status || 'Поиск соперника…');
    this.setPing(Net.pingMs);
  },
  hide() {
    const o = this._el('netOverlay');
    if (o) o.classList.add('hidden');
  },
  hideSoon(ms) {
    clearTimeout(this._hideTimer);
    this._hideTimer = setTimeout(() => this.hide(), ms || 1500);
  },
  setStatus(s) {
    const el = this._el('netStatus');
    if (el) el.textContent = s;
  },
  setPing(ms) {
    const el = this._el('netPing');
    if (el) el.textContent = ms ? ('пинг: ' + ms + ' мс') : '';
  }
};

/* --- привязка кнопок меню --- */
(function bindNetUI() {
  const play = document.getElementById('netPlayBtn');
  if (play) play.addEventListener('click', () => Net.search());
  const cancel = document.getElementById('netCancelBtn');
  if (cancel) cancel.addEventListener('click', () => Net.cancel());
})();
