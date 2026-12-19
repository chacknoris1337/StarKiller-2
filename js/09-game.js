'use strict';
/* ============================================================
   8. ИГРА
   ============================================================ */
class Game {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.W = 1; this.H = 1; this.dpr = 1;
    this.time = 0;
    this.state = 'menu';
    this.keys = {};
    this.input = {
      mouse: { x: 0, y: 0 }, fire: false, superQueued: false,
      moveVec: { x: 0, y: 0, len: 0 },
      aimAngle: null, shotAngle: null, superAngle: null, autoAim: false
    };
    this.selected = 0;
    this.isTouch = ('ontouchstart' in window) || (navigator.maxTouchPoints > 0);
    this.touches = new Map();
    this.joy = {
      move: { on: false, bx: 0, by: 0, x: 0, y: 0 },
      aim: { on: false, bx: 0, by: 0, x: 0, y: 0 }
    };
    this.menuHeroes = [];
    this.menuHero = null;
    this.cam = { x: 0, y: 0, shake: 0, sx: 0, sy: 0 };
    this.particles = [];
    this.texts = [];
    this.bullets = [];
    this.brawlers = [];
    this.bots = [];
    this.hazards = [];
    this.pickups = [];
    this.timers = [];
    this.fx = [];
    this.bunnies = 0;
    this.kills = 0;
    this.dmgDealt = 0;
    this.matchTime = 0;
    this.overTimer = 0;
    this.pendingEnd = null;
    this.netMatch = false;
    this.flashT = 0;
    this.superBtn = { x: 0, y: 0, r: 54 };
    this.gadgetBtn = { x: 0, y: 0, r: 40 };
    this.hudCache = { kills: -1, alive: -1 };
    this.cellSpriteCache = new Map();

    this.initProgress();
    // стартовая оценка «слабое железо» — дальше подстраивается по времени кадра
    const cores = navigator.hardwareConcurrency || 4;
    const mem = navigator.deviceMemory || 4;
    // стартуем с полной резкости; если железо слабое — калибровка и адаптация опустят масштаб
    let q = (cores <= 1 || mem <= 1) ? 0.9 : 1;
    // тяжёлый экран (много пикселей) — сразу скромнее, адаптация потом уточнит
    const px = (window.innerWidth || 800) * (window.innerHeight || 600) *
      Math.pow(Math.min(window.devicePixelRatio || 1, 2), 2);
    if (px > 2.0e6) q = Math.min(q, 0.75);
    else if (px > 1.2e6) q = Math.min(q, 0.9);
    this.qs = q;
    this.resize();
    this.makeSandPattern();
    this.bindEvents();
    this.reset();
    this.buildRoster();
    if (this.isTouch) document.body.classList.add('touch');
    this.state = 'menu';
  }

  /* ---------------- инфраструктура ---------------- */
  resize() {
    const prevDpr = this.dpr;
    const prevW = this.W, prevH = this.H;
    this.W = window.innerWidth;
    this.H = window.innerHeight;
    const sizeChanged = (prevW !== this.W || prevH !== this.H);
    // плотность пикселей ограничиваем и по площади — большие экраны не тормозят
    let d = Math.min(window.devicePixelRatio || 1, 2) * (this.qs === undefined ? 1 : this.qs);
    // потолок ~1.3 млн пикселей кадра: больше — уже не даёт заметной резкости,
    // зато кратно дороже (проверено на 820×1180 и 1366×768)
    const maxPixels = 1.7e6;
    while (d > 1 && this.W * this.H * d * d > maxPixels) d -= 0.25;
    // ниже 0.5 не опускаемся: сильнее мылит
    this.dpr = Math.max(0.5, Math.round(d * 4) / 4);
    this.canvas.width = Math.floor(this.W * this.dpr);
    this.canvas.height = Math.floor(this.H * this.dpr);
    // при смене плотности спрайты и запечённые слои нужно пересобрать
    if (prevDpr !== undefined && prevDpr !== this.dpr) {
      if (this.cellSpriteCache) this.cellSpriteCache.clear();
      this.menuPod = null;
    }
    this.canvas.style.width = this.W + 'px';
    this.canvas.style.height = this.H + 'px';
    this.superBtn.r = this.isTouch ? 62 : 54;
    this.superBtn.x = this.W - (this.isTouch ? 104 : 100);
    this.superBtn.y = this.H - (this.isTouch ? 116 : 100);

    this.gadgetBtn.r = this.isTouch ? 46 : 40;
    if (this.isTouch) {
      // на тач-экранах — над кнопкой супера, чтобы не лезть на джойстик
      this.gadgetBtn.x = this.superBtn.x;
      this.gadgetBtn.y = this.superBtn.y - this.superBtn.r - this.gadgetBtn.r - 14;
    } else {
      this.gadgetBtn.x = this.superBtn.x - this.superBtn.r - this.gadgetBtn.r - 16;
      this.gadgetBtn.y = this.superBtn.y + 6;
    }
    // виньетка и красная рамка — предзапечённые слои (радиальный градиент каждый кадр дорог)
    this.vignette = this.makeVignetteLayer(0.35, 0.78, 'rgba(20,8,0,0.42)', this.dpr);
    this.lowHpLayer = this.makeVignetteLayer(0.3, 0.7, 'rgba(255,20,20,0.5)', 0.5);

    // меню: линейный градиент фона в пикселях устройства (заливка им ~17 мс на кадр)
    const mb = document.createElement('canvas');
    mb.width = Math.max(1, Math.round(this.W * this.dpr));
    mb.height = Math.max(1, Math.round(this.H * this.dpr));
    const mg = mb.getContext('2d');
    const mlg = mg.createLinearGradient(0, 0, 0, mb.height);
    mlg.addColorStop(0, '#3a92e6');
    mlg.addColorStop(0.45, '#1f5aad');
    mlg.addColorStop(1, '#0e2a5e');
    mg.fillStyle = mlg;
    mg.fillRect(0, 0, mb.width, mb.height);
    this.menuBgLayer = mb;
    this.menuVignette = this.makeVignetteLayer(0.3, 0.8, 'rgba(0,6,20,0.6)', this.dpr);
    this.menuPod = null;
    if (sizeChanged || !this.menuLayout) {
      this.menuLayout = null;
      this.renderHeroInfo();
      this.layoutMenu();
    }
  }

  makeSandPattern() {
    const c = document.createElement('canvas');
    c.width = 200; c.height = 200;
    const g = c.getContext('2d');
    g.fillStyle = '#f3c677';
    g.fillRect(0, 0, 200, 200);
    // пятна песка
    for (let i = 0; i < 46; i++) {
      g.fillStyle = 'rgba(224,168,88,' + rand(0.1, 0.28).toFixed(3) + ')';
      g.beginPath();
      g.ellipse(rand(0, 200), rand(0, 200), rand(4, 18), rand(3, 11), rand(0, TAU), 0, TAU);
      g.fill();
    }
    // светлые крапинки
    for (let i = 0; i < 60; i++) {
      g.fillStyle = 'rgba(255,230,175,' + rand(0.15, 0.4).toFixed(3) + ')';
      g.beginPath();
      g.arc(rand(0, 200), rand(0, 200), rand(1, 2.4), 0, TAU);
      g.fill();
    }
    // сетка плитки (100px)
    g.strokeStyle = 'rgba(206,150,72,0.35)';
    g.lineWidth = 2;
    g.beginPath();
    g.moveTo(0, 0); g.lineTo(200, 0);
    g.moveTo(0, 100); g.lineTo(200, 100);
    g.moveTo(0, 0); g.lineTo(0, 200);
    g.moveTo(100, 0); g.lineTo(100, 200);
    g.stroke();
    // трещинки
    g.strokeStyle = 'rgba(198,138,62,0.45)';
    g.lineWidth = 2;
    for (let i = 0; i < 7; i++) {
      let x = rand(0, 200), y = rand(0, 200);
      g.beginPath();
      g.moveTo(x, y);
      for (let k = 0; k < 4; k++) {
        x += rand(-18, 18); y += rand(-18, 18);
        g.lineTo(x, y);
      }
      g.stroke();
    }
    this.sandPattern = this.ctx.createPattern(c, 'repeat');
    this.sandTile = c;
  }

  /* адаптивное качество: держим кадр в бюджете, опуская внутреннее разрешение.
     Плавно, с гистерезисом и без частых пересборок кэшей */
  tickPerf(dtMs, workMs) {
    if (!(dtMs > 0)) return;
    // вкладка была в фоне / система «задумалась» — такие кадры не считаем
    if (dtMs > 200) {
      this.ftAvg = undefined; this.wkAvg = undefined;
      this.ftT = 0; this.ftSlow = 0; this.wkSlow = 0; this.ftFrames = 0;
      return;
    }
    // «льготное» время после старта боя: спавн, прогревы кэшей — не повод снижать качество
    if (this.graceT > 0) {
      this.graceT -= dtMs;
      this.ftAvg = undefined; this.wkAvg = undefined;
      this.ftT = 0; this.ftSlow = 0; this.wkSlow = 0; this.ftFrames = 0; this.qStrikes = 0;
      return;
    }
    this.ftAvg = this.ftAvg === undefined ? dtMs : this.ftAvg * 0.85 + dtMs * 0.15;
    this.wkAvg = this.wkAvg === undefined ? (workMs || 0) : this.wkAvg * 0.85 + (workMs || 0) * 0.15;
    this.perfT = (this.perfT || 0) + dtMs;
    this.ftFrames = (this.ftFrames || 0) + 1;
    if (dtMs > 40) this.ftSlow = (this.ftSlow || 0) + 1;          // пропущенные кадры (фризы)
    if ((workMs || 0) > 12) this.wkSlow = (this.wkSlow || 0) + 1; // тяжёлые кадры

    const fast = this.perfT < 2500;             // на старте решаем быстрее
    this.ftT = (this.ftT || 0) + dtMs;
    if (this.ftT < (fast ? 250 : 700)) return;
    this.ftT = 0;
    const frames = Math.max(1, this.ftFrames);
    const slowRatio = (this.ftSlow || 0) / frames;
    const wkRatio = (this.wkSlow || 0) / frames;
    this.ftSlow = 0; this.wkSlow = 0; this.ftFrames = 0;
    if (frames < 8 && this.perfT > 2500) return;   // статистики мало

    const qs = this.qs === undefined ? 1 : this.qs;
    const bad = this.qBad === undefined ? 9 : this.qBad;
    const heavy = this.ftAvg > 34 || slowRatio > 0.06 || (wkRatio > 0.35 && this.wkAvg > (fast ? 7 : 9));
    // снижаем только если тяжело два окна подряд — одиночные всплески игнорируем
    if (!heavy) {
      this.qStrikes = 0;
      // три «лёгких» окна подряд — возвращаем резкость на шаг (кроме уровня, где спотыкались)
      const light = this.wkAvg < 5.5 && slowRatio === 0 && this.ftAvg < 18;
      this.qGood = light ? (this.qGood || 0) + 1 : 0;
      if (this.qGood >= 3 && qs + 0.04 < Math.min(1, bad)) {
        this.qGood = 0;
        this.setQuality(Math.min(1, qs + 0.08));
      }
      return;
    }
    this.qStrikes = (this.qStrikes || 0) + 1;
    if (this.qStrikes < 2 || qs <= 0.4) return;
    this.qStrikes = 0;
    this.qBad = Math.min(bad, qs);      // этот уровень не держит — обратно не полезем
    this.setQuality(qs - (fast ? 0.2 : 0.12));
  }

  /* калибровка на старте: оцениваем работу кадра (JS-часть, без чтения пикселей)
     и сразу выставляем разрешение — иначе первые секунды «раскачиваемся» */
  calibrate(workMs) {
    if (this.calibDone) return;
    this.calibFrames = (this.calibFrames || 0) + 1;
    this.calibSum = (this.calibSum || 0) + (workMs || 0);
    if (this.calibFrames < 20) return;
    this.calibDone = true;
    const avg = this.calibSum / 20;
    this.calibCost = avg;
    const qs = this.qs === undefined ? 1 : this.qs;
    if (avg > 11) {
      // работа кадра слишком тяжёлая — снижаем разрешение (стоимость ~ числу пикселей)
      const k = Math.sqrt(11 / avg);
      this.qBad = Math.min(this.qBad === undefined ? 9 : this.qBad, qs);
      this.setQuality(clamp(qs * k, 0.4, 1));
    }
  }

  setQuality(q) {
    q = clamp(q, 0.4, 1);
    if (this.qs !== undefined && Math.abs(q - this.qs) < 0.01) return;
    this.qs = q;
    this.resize();
  }

  /* земля запекается один раз: полностраничная заливка pattern-ом каждый кадр
     стоила ~20 мс (дробный translate убивает быстрый путь), один blit — ~0.8 мс */
  buildGroundLayer() {
    const map = this.map;
    if (!map || !this.sandTile) return;
    const M = 80;
    const k = 1;                              // всегда 1× (мировые единицы), масштаб — при блите
    const w = map.w + M * 2;
    const h = map.h + M * 2;
    const pw = Math.max(1, Math.round(w * k));
    const ph = Math.max(1, Math.round(h * k));
    if (!this.groundLayer || this.groundLayer.width !== pw || this.groundLayer.height !== ph) {
      const c = document.createElement('canvas');
      c.width = pw; c.height = ph;
      c._g = c.getContext('2d');
      this.groundLayer = c;
    }
    const g = this.groundLayer._g;
    const tile = this.sandTile;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, pw, ph);
    g.setTransform(k, 0, 0, k, 0, 0);
    // тайлы 200×200 привязаны к мировым координатам — сетка совпадает с клетками
    for (let y = -200; y < map.h + M; y += 200) {
      for (let x = -200; x < map.w + M; x += 200) g.drawImage(tile, x + M, y + M);
    }
    // «жёсткие» границы карты (тёмная рамка за стенами) — тоже в слое
    g.fillStyle = 'rgba(60,34,14,0.28)';
    g.fillRect(0, 0, w, M);
    g.fillRect(0, M + map.h, w, M);
    g.fillRect(0, 0, M, h);
    g.fillRect(M + map.w, 0, M, h);
    this.groundMX = M;
  }

  /* предзапечённый радиальный слой (виньетка, красная рамка).
     koef = 1 — в пикселях устройства (блит 1:1 без фильтрации, ~1 мс),
     koef = 0.5 — вдвое мельче (для редких слоёв, экономит память) */
  makeVignetteLayer(inR, outR, color, koef) {
    const k = koef || 1;
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(this.W * k));
    c.height = Math.max(1, Math.round(this.H * k));
    const g = c.getContext('2d');
    const rg = g.createRadialGradient(c.width / 2, c.height / 2, Math.min(c.width, c.height) * inR,
      c.width / 2, c.height / 2, Math.max(c.width, c.height) * outR);
    rg.addColorStop(0, 'rgba(0,0,0,0)');
    rg.addColorStop(1, color);
    g.fillStyle = rg;
    g.fillRect(0, 0, c.width, c.height);
    return c;
  }

  bindEvents() {
    window.addEventListener('resize', () => this.resize());

    window.addEventListener('keydown', (e) => {
      this.keys[e.code] = true;
      if (e.code === 'Space' || e.code.startsWith('Arrow')) e.preventDefault();
      const uiOpen = !!(this.passOpen && this.passOpen());
      if (e.code === 'Space') {
        if (this.state === 'playing') this.input.superQueued = true;
        else if (this.state === 'menu' && !uiOpen) this.startGame();
      }
      if (e.code === 'KeyE' || e.code === 'ShiftLeft') {
        if (this.state === 'playing') this.input.gadgetQueued = true;
      }
      if (e.code === 'Enter' && this.state !== 'playing' && !uiOpen) this.startGame();
    });
    window.addEventListener('keyup', (e) => { this.keys[e.code] = false; });
    window.addEventListener('blur', () => { this.keys = {}; this.input.fire = false; });

    const cv = this.canvas;
    cv.addEventListener('mousemove', (e) => {
      this.input.mouse.x = e.clientX;
      this.input.mouse.y = e.clientY;
      this._mouseSeen = true;
      if (this.heroDrag) this.moveHeroDrag(e.clientX, e.clientY);
      // гибридные устройства: мышь перебивает тач-прицел
      if (this.input.aimAngle !== null) this.input.aimAngle = null;
    });
    cv.addEventListener('mousedown', (e) => {
      e.preventDefault();
      this.input.mouse.x = e.clientX;
      this.input.mouse.y = e.clientY;
      if (this.state !== 'playing') {
        if (this.state === 'menu' && e.button === 0) this.beginHeroDrag(e.clientX, e.clientY);
        return;
      }
      if (e.button === 0) {
        if (this.overSuperButton(e.clientX, e.clientY)) {
          this.input.superQueued = true;
          return;
        }
        if (this.overGadgetButton(e.clientX, e.clientY)) {
          this.input.gadgetQueued = true;
          return;
        }
        this.input.fire = true;
      } else if (e.button === 2) {
        this.input.superQueued = true;
      }
    });
    cv.addEventListener('mouseup', (e) => {
      if (e.button === 0) this.input.fire = false;
      this.endHeroDrag();
    });
    cv.addEventListener('contextmenu', (e) => e.preventDefault());
    cv.addEventListener('mouseleave', () => { this.input.fire = false; this.endHeroDrag(); });

    /* ---------------- ТАЧ-УПРАВЛЕНИЕ ---------------- */
    cv.addEventListener('touchstart', (e) => {
      e.preventDefault();
      if (!this.isTouch) { this.isTouch = true; this.resize(); document.body.classList.add('touch'); }
      if (this.state !== 'playing') {
        if (this.state === 'menu' && e.changedTouches.length) {
          const t0 = e.changedTouches[0];
          this.beginHeroDrag(t0.clientX, t0.clientY);
          this.heroTouchId = t0.identifier;
        }
        return;
      }
      for (let i = 0; i < e.changedTouches.length; i++) {
        const t = e.changedTouches[i];
        const x = t.clientX, y = t.clientY;
        let role;
        if (this.overSuperButton(x, y)) role = 'super';
        else if (this.overGadgetButton(x, y)) role = 'gadget';
        else if (x > this.W * 0.46) role = 'aim';
        else role = 'move';
        this.touches.set(t.identifier, { role, sx: x, sy: y, x, y });
        if (role === 'move') {
          this.joy.move.on = true;
          this.joy.move.bx = x; this.joy.move.by = y;
          this.joy.move.x = x; this.joy.move.y = y;
        } else if (role === 'aim') {
          this.joy.aim.on = true;
          this.joy.aim.bx = x; this.joy.aim.by = y;
          this.joy.aim.x = x; this.joy.aim.y = y;
        }
      }
    }, { passive: false });

    cv.addEventListener('touchmove', (e) => {
      e.preventDefault();
      if (this.heroDrag && this.heroTouchId !== null) {
        for (let h = 0; h < e.changedTouches.length; h++) {
          const th = e.changedTouches[h];
          if (th.identifier === this.heroTouchId) this.moveHeroDrag(th.clientX, th.clientY);
        }
        return;
      }
      for (let i = 0; i < e.changedTouches.length; i++) {
        const t = e.changedTouches[i];
        const rec = this.touches.get(t.identifier);
        if (!rec) continue;
        rec.x = t.clientX; rec.y = t.clientY;
        const dx = rec.x - rec.sx, dy = rec.y - rec.sy;
        const d = Math.hypot(dx, dy);
        const max = 68;
        if (rec.role === 'move') {
          if (d > 5) {
            this.input.moveVec.x = dx / d;
            this.input.moveVec.y = dy / d;
            this.input.moveVec.len = Math.min(1, d / max);
            this.joy.move.x = rec.sx + (dx / d) * Math.min(d, max);
            this.joy.move.y = rec.sy + (dy / d) * Math.min(d, max);
          }
        } else if (rec.role === 'aim') {
          if (d > 8) {
            this.input.aimAngle = Math.atan2(dy, dx);
            this.joy.aim.x = rec.sx + (dx / d) * Math.min(d, max);
            this.joy.aim.y = rec.sy + (dy / d) * Math.min(d, max);
          }
        }
      }
    }, { passive: false });

    cv.addEventListener('touchend', (e) => {
      e.preventDefault();
      if (this.heroDrag) {
        for (let h = 0; h < e.changedTouches.length; h++) {
          if (e.changedTouches[h].identifier === this.heroTouchId) { this.heroTouchId = null; this.endHeroDrag(); }
        }
        return;
      }
      for (let i = 0; i < e.changedTouches.length; i++) {
        const t = e.changedTouches[i];
        const rec = this.touches.get(t.identifier);
        if (!rec) continue;
        this.touches.delete(t.identifier);
        const dx = rec.x - rec.sx, dy = rec.y - rec.sy;
        const d = Math.hypot(dx, dy);
        if (rec.role === 'move') {
          this.joy.move.on = false;
          this.input.moveVec.x = 0; this.input.moveVec.y = 0; this.input.moveVec.len = 0;
        } else if (rec.role === 'aim') {
          this.joy.aim.on = false;
          const autoOk = !this.progress || !this.progress.settings || this.progress.settings.autoaim;
          const ang = (d > 22) ? Math.atan2(dy, dx)
            : (autoOk ? this.autoAimAngle() : (this.player ? this.player.aim : 0));
          this.input.aimAngle = ang;
          this.input.shotAngle = ang;
        } else if (rec.role === 'super') {
          if (d > 22) this.input.superAngle = Math.atan2(dy, dx);
          this.input.superQueued = true;
        } else if (rec.role === 'gadget') {
          this.input.gadgetQueued = true;
        }
      }
    }, { passive: false });

    cv.addEventListener('touchcancel', (e) => {
      e.preventDefault();
      for (let i = 0; i < e.changedTouches.length; i++) {
        const rec = this.touches.get(e.changedTouches[i].identifier);
        if (!rec) continue;
        this.touches.delete(e.changedTouches[i].identifier);
        if (rec.role === 'move') {
          this.joy.move.on = false;
          this.input.moveVec.x = 0; this.input.moveVec.y = 0; this.input.moveVec.len = 0;
        } else if (rec.role === 'aim') {
          this.joy.aim.on = false;
        }
      }
    }, { passive: false });

    // не даём странице скроллиться/зумиться жестами
    document.addEventListener('gesturestart', (e) => e.preventDefault());
    document.addEventListener('dblclick', (e) => e.preventDefault());

    const panelBtns = document.querySelectorAll('#menu [data-panel]');
    for (let i = 0; i < panelBtns.length; i++) {
      panelBtns[i].addEventListener('click', () => this.openFromTile(panelBtns[i].getAttribute('data-panel')));
    }
    const psClose = document.getElementById('psClose');
    if (psClose) psClose.addEventListener('click', () => this.closePass());
    const psCloseBtn = document.getElementById('psCloseBtn');
    if (psCloseBtn) psCloseBtn.addEventListener('click', () => this.closePass());
    const psScreen = document.getElementById('passScreen');
    if (psScreen) {
      psScreen.addEventListener('click', (e) => {
        const btn = e.target.closest ? e.target.closest('[data-act]') : null;
        if (btn && !btn.disabled) this.passAction(btn.getAttribute('data-act'));
      });
    }

    const mClose = document.getElementById('modalClose');
    if (mClose) mClose.addEventListener('click', () => this.closePanel());
    const mWrap = document.getElementById('modal');
    if (mWrap) mWrap.addEventListener('mousedown', (e) => { if (e.target === mWrap) this.closePanel(); });
    const mBody = document.getElementById('modalBody');
    if (mBody) {
      mBody.addEventListener('click', (e) => {
        const btn = e.target.closest ? e.target.closest('[data-act]') : null;
        if (btn && !btn.disabled) this.panelAction(btn.getAttribute('data-act'));
      });
    }
    window.addEventListener('keydown', (e) => {
      if (e.code === 'Escape') { this.closePanel(); this.closePass(); }
    });

    const soonBtns = document.querySelectorAll('#menu [data-soon]');
    for (let i = 0; i < soonBtns.length; i++) {
      soonBtns[i].addEventListener('click', (e) => {
        const name = soonBtns[i].getAttribute('data-soon');
        this.toast(name + ' — скоро!');
      });
    }

    document.getElementById('playBtn').addEventListener('click', () => this.startGame());
    document.getElementById('againBtn').addEventListener('click', () => {
      if (this.netMatch) Net.searchAgain(); // после сетевого матча «ЕЩЁ РАЗ» — снова в поиск
      else this.startGame();
    });
    const menuBtn = document.getElementById('menuBtn');
    if (menuBtn) menuBtn.addEventListener('click', () => this.toMenu());
  }

  /* ---------- выбор персонажа ---------- */
  buildRoster() {
    const wrap = document.getElementById('roster');
    if (wrap) wrap.innerHTML = '';
    this.menuHeroes = [];
    for (let i = 0; i < CHARACTERS.length; i++) {
      const def = CHARACTERS[i];
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'hero';
      const circleEl = document.createElement('span');
      circleEl.className = 'hero-circle';
      const cv = document.createElement('canvas');
      cv.width = 148; cv.height = 148;
      circleEl.appendChild(cv);
      const label = document.createElement('span');
      label.className = 'hero-label';
      label.textContent = def.short || def.name;
      btn.appendChild(circleEl);
      btn.appendChild(label);
      btn.addEventListener('click', () => this.selectCharacter(i));
      btn.classList.toggle('locked', !this.progress.brawlers[def.id].unlocked);
      if (!this.progress.brawlers[def.id].unlocked) {
        const lock = document.createElement('span');
        lock.className = 'hero-lock';
        btn.appendChild(lock);
      }
      if (wrap) wrap.appendChild(btn);

      const hero = new Player(this, 0, 0, def);
      hero.aim = -0.5;
      const g = cv.getContext('2d');
      g.setTransform(2, 0, 0, 2, 0, 0);
      hero.yaw3d = -0.5; hero.pitch3d = 0.1;
      hero.drawAt(g, 37, 62, 0.5, 0, false);
      hero.yaw3d = null; hero.pitch3d = undefined;
      this.menuHeroes.push(hero);
    }
    this.selectCharacter(this.selected || 0);
    this.menuLayout = null;
    this.layoutMenu();
    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(() => { this.menuLayout = null; this.layoutMenu(); });
    }
  }

  selectCharacter(i) {
    i = clamp(i, 0, CHARACTERS.length - 1);
    if (this.progress && !this.progress.brawlers[CHARACTERS[i].id].unlocked) {
      this.toast(CHARACTERS[i].name + ' не открыт — ищи в сундуках!');
      this.openPanel('brawlers');
      return;
    }
    this.selected = i;
    if (this.progress) { this.progress.selected = this.selected; this.saveNow(); }
    this.menuHero = new Player(this, 0, 0, CHARACTERS[this.selected]);
    this.menuHero.spawnT0 = this.time; // анимация появления в лобби стартует сейчас
    this.menuHero.spawnKind = animStyleOf(this.menuHero.look).spawn || 'shot';
    const btns = document.querySelectorAll('#roster .hero');
    for (let k = 0; k < btns.length; k++) btns[k].classList.toggle('active', k === this.selected);
    this.renderHeroInfo();
    this.drawProfile();
  }

  /* подпись выбранного бойца в хабе (на низких экранах — коротко) */
  renderHeroInfo() {
    const info = document.getElementById('heroInfo');
    if (!info) return;
    const d = CHARACTERS[clamp(this.selected, 0, CHARACTERS.length - 1)];
    const head = d.name + ' · <span class="role">' + d.role + '</span>';
    info.innerHTML = this.H < 430 ? head : head + ' — ' + d.desc;
  }

  /* Аватар игрока в верхней панели */
  drawProfile() {
    const cv = document.getElementById('profileAvatar');
    if (!cv) return;
    const g = cv.getContext('2d');
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, cv.width, cv.height);
    g.setTransform(2, 0, 0, 2, 0, 0);
    const hero = this.menuHeroes[this.selected] || this.menuHero;
    if (!hero) return;
    const prev = hero.aim;
    hero.aim = -0.35;
    hero.yaw3d = -0.45; hero.pitch3d = 0.1;
    hero.drawAt(g, 32, 56, 0.47, 0, false);
    hero.yaw3d = null; hero.pitch3d = undefined;
    hero.aim = prev;
  }

  /* Всплывающее уведомление */
  toast(msg) {
    const el = document.getElementById('toast');
    if (!el) return;
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(this._toastT);
    this._toastT = setTimeout(() => el.classList.remove('show'), 1500);
  }

  /* Случайная карта для нового матча: любая из MAPS, но без повтора
     той же карты два матча подряд (если карт больше одной) */
  pickRandomMap() {
    if (!MAPS.length) return null;
    if (MAPS.length < 2 || !this._lastMapId) return pick(MAPS);
    const pool = MAPS.filter((m) => m.id !== this._lastMapId);
    return pool.length ? pick(pool) : pick(MAPS);
  }

  /* Подпись текущей карты в карточке режима меню */
  updateMapLabel() {
    const el = document.getElementById('mapName');
    if (el && this.currentMap) el.textContent = 'СВЕРХНОВАЯ — ' + this.currentMap.name;
  }

  /* Карта выбирается случайно при каждом запуске матча */
  updateMapTimer() {
    const el = document.getElementById('mapTimer');
    if (!el) return;
    el.textContent = 'случайно из ' + MAPS.length;
  }

  overSuperButton(mx, my) {
    return dist(mx, my, this.superBtn.x, this.superBtn.y) < this.superBtn.r + 16;
  }

  overGadgetButton(mx, my) {
    if (!this.player || !this.player.gadgetDef) return false;
    return dist(mx, my, this.gadgetBtn.x, this.gadgetBtn.y) < this.gadgetBtn.r + 14;
  }

  /* Автоприцел: тап по экрану стреляет в ближайшего видимого врага */
  autoAimAngle() {
    const p = this.player;
    if (!p) return 0;
    let best = null, bestD = 1e9;
    for (let i = 0; i < this.bots.length; i++) {
      const b = this.bots[i];
      if (!b.alive) continue;
      const d = dist(p.x, p.y, b.x, b.y);
      if (d > 820) continue;
      if (b.inBush && d > 200) continue;
      if (!this.map.hasLineOfSight(p.x, p.y, b.x, b.y)) continue;
      if (d < bestD) { bestD = d; best = b; }
    }
    if (!best) return p.aim;
    return Math.atan2(best.y - p.y, best.x - p.x);
  }

  /* ---------------- старт / ресет ---------------- */
  /* mapDef не задан → карта выбирается случайно (без повтора подряд) */
  reset(mapDef) {
    this.map = new GameMap(CFG.TILE, mapDef || this.pickRandomMap());
    this.currentMap = this.map.def;
    this._lastMapId = this.map.def.id;
    this.updateMapLabel();
    this.buildGroundLayer();
    this.particles.length = 0;
    this.texts.length = 0;
    this.bullets.length = 0;
    this.fx.length = 0;
    this.kills = 0;
    this.dmgDealt = 0;
    this.matchTime = 0;
    this.overTimer = 0;
    this.pendingEnd = null;
    this.netMatch = false;
    this.flashT = 0;
    this.input.fire = false;
    this.input.superQueued = false;
    this.cam.shake = 0;
    const feedEl = document.getElementById('killfeed');
    if (feedEl) feedEl.innerHTML = '';
    const rwEl = document.getElementById('overRewards');
    if (rwEl) rwEl.innerHTML = '';

    if (this.progress && this.selectedBrawlerLocked()) this.selected = this.firstUnlocked();
    this.hazards.length = 0;
    this.pickups.length = 0;
    this.timers.length = 0;
    this.bunnies = 0;
    this.player = new Player(this, this.map.w / 2, this.map.h / 2, CHARACTERS[this.selected]);
    /* страховка спавна: если центр карты вдруг занят стеной/ящиком/кактусом,
       переносим игрока на ближайшую свободную точку к центру */
    if (this.map.circleHitsSolids(this.player.x, this.player.y, this.player.radius)) {
      const cx = this.map.w / 2, cy = this.map.h / 2;
      let best = null, bestD = Infinity;
      const free = this.map.freeSpots(null, 0);
      for (let i = 0; i < free.length; i++) {
        const d = dist2(free[i].x, free[i].y, cx, cy);
        if (d < bestD) { bestD = d; best = free[i]; }
      }
      if (best) { this.player.x = best.x; this.player.y = best.y; }
    }
    this.input.moveVec.x = 0; this.input.moveVec.y = 0; this.input.moveVec.len = 0;
    this.input.aimAngle = null; this.input.shotAngle = null; this.input.superAngle = null;
    this.touches.clear();
    this.joy.move.on = false; this.joy.aim.on = false;

    // свободные точки для спавна ботов
    const spots = this.map.freeSpots(this.player, 620);
    // перемешаем
    for (let i = spots.length - 1; i > 0; i--) {
      const j = randi(0, i);
      const tmp = spots[i]; spots[i] = spots[j]; spots[j] = tmp;
    }
    this.bots = [];
    const used = [];
    const botPool = CHARACTERS.filter((c) => c.id !== this.player.def.id);
    for (let i = botPool.length - 1; i > 0; i--) {
      const j = randi(0, i);
      const tmp = botPool[i]; botPool[i] = botPool[j]; botPool[j] = tmp;
    }
    for (let i = 0; i < CFG.BOT_COUNT && i < spots.length; i++) {
      let s = spots[i];
      let guard = 0;
      while (guard++ < 30 && used.some((u) => dist(u.x, u.y, s.x, s.y) < 260)) {
        s = pick(spots);
      }
      used.push(s);
      // боты — разные бойцы из ростера (без бойца игрока)
      const def = botPool[i % botPool.length];
      const bot = new Bot(this, s.x, s.y, def);
      bot.team = 10 + i; // каждый сам за себя
      this.bots.push(bot);
    }
    this.totalBots = this.bots.length;
    this.brawlers = [this.player].concat(this.bots);

    this.spawnPickups(3);

    this.cam.x = clamp(this.player.x - this.W / 2, 0, Math.max(0, this.map.w - this.W));
    this.cam.y = clamp(this.player.y - this.H / 2, 0, Math.max(0, this.map.h - this.H));

    this.updateHUD(true);
  }

  toMenu() {
    if (this.netMatch && typeof Net !== 'undefined') Net.leaveMatch();
    this.state = 'menu';
    document.getElementById('over').classList.add('hidden');
    document.getElementById('hud').classList.add('hidden');
    document.getElementById('menu').classList.remove('hidden');
    this.refreshHub();
    this.drawProfile();
    this.updateMapTimer();
    if (this.layoutMenu) this.layoutMenu();
  }

  startGame() {
    this.closePanel();
    this.closePass();
    this.reset(this.pickRandomMap());
    this.state = 'playing';
    if (this.currentMap) this.toast('КАРТА: ' + this.currentMap.name);
    // бой тяжелее меню — калибруемся ещё раз на первых кадрах боя
    this.calibDone = false;
    this.calibFrames = 0;
    this.calibSum = 0;
    this.graceT = 900;        // стартовые кадры не считаем «тяжёлыми»
    this.qStrikes = 0;
    document.getElementById('menu').classList.add('hidden');
    document.getElementById('over').classList.add('hidden');
    document.getElementById('hud').classList.remove('hidden');
    this.updateHUD(true);
  }

  /* --- сетевой матч: игрок + прокси соперников вместо ботов (см. js/12-net.js) --- */
  startNetMatch(info) {
    this.closePanel();
    this.closePass();
    const mapDef = MAPS.find((m) => m.id === info.mapId) || MAPS[0];
    this.reset(mapDef); // создаёт игрока и карту (боты из reset заменим прокси ниже)
    this.bots = [];
    this.brawlers = [this.player];
    const spots = this.map.freeSpots(this.player, 620);
    let spot = spots.length ? spots[0] : { x: 200, y: 200 };
    for (let i = 0; i < spots.length; i++) {
      if (dist(spots[i].x, spots[i].y, this.player.x, this.player.y) >
          dist(spot.x, spot.y, this.player.x, this.player.y)) spot = spots[i];
    }
    for (let i = 0; i < info.players.length; i++) {
      const pi = info.players[i];
      if (pi.slot === info.slot) continue;
      const def = CHARACTERS.find((c) => c.look === pi.look) || CHARACTERS[0];
      const proxy = new RemoteBrawler(this, spot.x, spot.y, def, pi.slot, pi.name || 'Игрок');
      this.bots.push(proxy);
      this.brawlers.push(proxy);
    }
    this.totalBots = this.bots.length;
    this.netMatch = true;
    this.state = 'playing';
    this.calibDone = false;
    this.calibFrames = 0;
    this.calibSum = 0;
    this.graceT = 900;
    this.qStrikes = 0;
    document.getElementById('menu').classList.add('hidden');
    document.getElementById('over').classList.add('hidden');
    document.getElementById('hud').classList.remove('hidden');
    if (this.toast) this.toast('СЕТЕВОЙ МАТЧ: ' + this.map.def.name);
    this.updateHUD(true);
  }

  showEnd(kind) {
    this.state = kind;
    const win = kind === 'win';
    const box = document.getElementById('over');
    const title = document.getElementById('overTitle');
    const sub = document.getElementById('overSub');
    const before = { trophies: this.progress.trophies, tokens: this.progress.tokens, level: this.bpLevel() };
    if (win) {
      title.textContent = 'ПОБЕДА!';
      title.classList.remove('lose');
      sub.textContent = 'Арена зачищена! Ты — настоящий бравлер!';
    } else {
      title.textContent = 'ПОРАЖЕНИЕ';
      title.classList.add('lose');
      sub.textContent = 'Тебя вынесли. Попробуй ещё раз!';
    }
    const rewards = this.grantMatchRewards(win);
    this.renderPostMatch(win, before, rewards);
    box.classList.remove('hidden');
    document.getElementById('hud').classList.add('hidden');
  }

  /* Послематчевое меню: кубки, статистика, батл пасс, награды */
  renderPostMatch(win, before, rewards) {
    const p = this.progress;
    const set = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };

    const delta = p.trophies - before.trophies;
    set('pmTrBefore', before.trophies);
    const dEl = document.getElementById('pmTrDelta');
    if (dEl) {
      dEl.textContent = (delta > 0 ? '+' : '') + delta;
      dEl.className = 'pm-delta ' + (delta >= 0 ? 'up' : 'down');
    }

    // анимированный счётчик кубков
    const trEl = document.getElementById('pmTrAfter');
    if (trEl) {
      clearInterval(this._pmTrophTimer);
      trEl.textContent = before.trophies;
      let step = 0;
      const steps = 18;
      this._pmTrophTimer = setInterval(() => {
        step++;
        const t = Math.min(1, step / steps);
        trEl.textContent = Math.round(before.trophies + delta * (1 - Math.pow(1 - t, 3)));
        if (t >= 1) clearInterval(this._pmTrophTimer);
      }, 34);
    }

    set('pmKills', this.kills);
    set('pmDmg', Math.round(this.dmgDealt || 0));
    const tt = Math.round(this.matchTime || 0);
    set('pmTime', Math.floor(tt / 60) + ':' + (tt % 60 < 10 ? '0' : '') + (tt % 60));
    const alive = this.bots.filter((b) => b.alive).length;
    set('pmRank', win ? 1 : alive + 1);

    // батл пасс
    const lvlNow = this.bpLevel();
    set('pmPassLvl', 'уровень ' + lvlNow);
    const fill = document.getElementById('pmXpFill');
    if (fill) {
      fill.style.transition = 'width .85s cubic-bezier(.2,.9,.3,1)';
      fill.style.width = (before.tokens % BP_STEP / BP_STEP * 100) + '%';
      requestAnimationFrame(() => {
        fill.style.width = (p.tokens % BP_STEP / BP_STEP * 100) + '%';
      });
    }
    const gained = p.tokens - before.tokens;
    set('pmXpText', '+' + gained + ' токенов' +
      (lvlNow > before.level ? ' · НОВЫЙ УРОВЕНЬ!' : '') +
      ' · ' + (p.tokens % BP_STEP) + '/' + BP_STEP);
  }

  updateHUD(force) {
    if (!this.player) return;
    const alive = this.state === 'playing' || this.state === 'win' || this.state === 'lose'
      ? this.bots.filter((b) => b.alive).length + (this.player.alive ? 1 : 0)
      : this.bots.length + 1;
    if (force || this.hudCache.kills !== this.kills) {
      this.hudCache.kills = this.kills;
      const el = document.getElementById('killsVal');
      if (el) el.textContent = this.kills;
    }
    if (force || this.hudCache.alive !== alive) {
      this.hudCache.alive = alive;
      const el = document.getElementById('aliveVal');
      if (el) el.textContent = alive;
    }
  }

  /* ---------------- помощники мира ---------------- */
  mouseWorld() {
    return { x: this.input.mouse.x + this.cam.x, y: this.input.mouse.y + this.cam.y };
  }

  spawnParticle(o) {
    if (this.progress && this.progress.settings && !this.progress.settings.particles) {
      if (Math.random() > 0.3) return;
    }
    if (this.particles.length > 900) this.particles.shift();
    this.particles.push(new Particle(o));
  }

  addText(x, y, text, color, size) {
    if (this.texts.length > 120) this.texts.shift();
    this.texts.push(new FloatingText(x, y, text, color, size));
  }

  addShake(v) {
    if (this.progress && this.progress.settings && !this.progress.settings.shake) return;
    this.cam.shake = Math.max(this.cam.shake, v);
  }

  /* отложенное действие (трещина Зевса и т.п.) */
  addDelayed(t, fn) {
    if (this.timers.length > 60) this.timers.shift();
    this.timers.push({ t, fn });
  }

  /* зона урона: яд или воронка */
  spawnHazard(o) {
    if (this.hazards.length > 12) this.hazards.shift();
    const h = new Hazard(this, o);
    this.hazards.push(h);
    return h;
  }

  /* дуга удара ближнего боя */
  spawnMeleeArc(x, y, angle, range, half, color, hit) {
    const game = this;
    this.fx.push({
      x, y, angle, range, half, color: color || '#ffd23f', hit: !!hit, t: 0, life: 0.26,
      update(dt) { this.t += dt; return this.t < this.life; },
      draw(ctx) {
        const k = clamp(this.t / this.life, 0, 1);
        const swing = 0.5 + k * 0.55;
        ctx.save();
        ctx.translate(this.x, this.y);
        ctx.rotate(this.angle);
        ctx.lineCap = 'round';
        ctx.globalAlpha = (1 - k) * 0.9;
        ctx.strokeStyle = this.color;
        ctx.lineWidth = 14 * (1 - k * 0.55);
        ctx.beginPath();
        ctx.arc(0, 0, this.range * swing, -this.half, this.half);
        ctx.stroke();
        ctx.globalAlpha = (1 - k) * 0.6;
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(0, 0, this.range * swing * 0.84, -this.half * 0.92, this.half * 0.92);
        ctx.stroke();
        ctx.lineCap = 'butt';
        ctx.restore();
        if (this.hit) {
          ctx.save();
          ctx.globalAlpha = (1 - k) * 0.8;
          ctx.fillStyle = this.color;
          const a0 = this.angle;
          ctx.beginPath();
          ctx.arc(Math.cos(a0) * this.range * 0.95, Math.sin(a0) * this.range * 0.95 - 0, 10 * (1 - k * 0.6), 0, TAU);
          ctx.fill();
          ctx.restore();
        }
      }
    });
  }

  /* луч лазера РОБОТА06 */
  spawnLaser(x, y, angle, len, width, color) {
    this.fx.push({
      x, y, angle, len, width, color: color || '#39ff88', t: 0, life: 0.6,
      update(dt) { this.t += dt; return this.t < this.life; },
      draw(ctx) {
        const k = clamp(this.t / this.life, 0, 1);
        const a = 1 - k;
        ctx.save();
        ctx.translate(this.x, this.y);
        ctx.rotate(this.angle);
        ctx.globalAlpha = a;
        // свечение тремя слоями вместо shadowBlur (он очень дорогой)
        const gw = this.width * (0.6 + a * 0.4);
        ctx.globalAlpha = a * 0.18;
        ctx.fillStyle = this.color;
        ctx.fillRect(0, -gw * 1.5, this.len, gw * 3);
        ctx.globalAlpha = a * 0.34;
        ctx.fillRect(0, -gw * 0.85, this.len, gw * 1.7);
        ctx.globalAlpha = a;
        ctx.fillStyle = this.color;
        ctx.fillRect(0, -gw * 0.5, this.len, gw);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, -this.width * 0.16 * a, this.len, this.width * 0.32 * a);
        ctx.restore();
        ctx.save();
        ctx.globalAlpha = a * 0.7;
        ctx.strokeStyle = this.color;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(this.x, this.y, 18 + k * 40, 0, TAU);
        ctx.stroke();
        ctx.restore();
      }
    });
  }

  /* пасхалки на карте */
  spawnPickups(n) {
    const map = this.map;
    const p = this.player;
    let guard = 0;
    while (this.pickups.length < n && guard++ < 400) {
      const x = rand(map.w * 0.12, map.w * 0.88);
      const y = rand(map.h * 0.12, map.h * 0.88);
      if (map.circleHitsSolids(x, y, 26)) continue;
      if (p && dist(x, y, p.x, p.y) < 320) continue;
      if (this.pickups.some((q) => dist(q.x, q.y, x, y) < 380)) continue;
      this.pickups.push(new Pickup(this, x, y));
    }
  }

  muzzleFlash(x, y, angle, color, scale) {
    scale = scale || 1;
    for (let i = 0; i < Math.round(7 * scale); i++) {
      const a = angle + rand(-0.45, 0.45);
      const sp = rand(180, 520) * scale;
      this.spawnParticle({
        x, y,
        vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
        life: rand(0.1, 0.22), size: rand(3, 7) * scale,
        color: i % 3 === 0 ? '#ffffff' : color, kind: 'dot', drag: 0.82
      });
    }
    this.spawnParticle({ x, y, life: 0.16, size: 10 * scale, color: '#fff3b0', kind: 'ring', line: 5 });
    this.addShake(2.2 * scale);
  }

  bulletImpactWall(b) {
    const back = Math.atan2(-b.vy, -b.vx);
    for (let i = 0; i < 6; i++) {
      const a = back + rand(-0.9, 0.9);
      this.spawnParticle({
        x: b.x, y: b.y,
        vx: Math.cos(a) * rand(60, 320), vy: Math.sin(a) * rand(60, 320),
        life: rand(0.15, 0.35), size: rand(2, 4.5),
        color: '#ffd987', kind: 'dot', drag: 0.88, grav: 380
      });
    }
    this.spawnParticle({ x: b.x, y: b.y, life: 0.2, size: b.radius * 1.4, color: '#fff0b8', kind: 'ring', line: 4 });
    if (b.superShot) {
      this.spawnParticle({
        x: b.x, y: b.y, vx: rand(-40, 40), vy: rand(-70, -20),
        life: 0.5, size: rand(8, 14), color: '#e8c088', kind: 'smoke', grow: 26, drag: 0.9
      });
      this.addShake(4);
    }
  }

  bulletImpactEntity(b) {
    this.spawnParticle({ x: b.x, y: b.y, life: 0.22, size: b.radius * 1.6, color: '#ffffff', kind: 'ring', line: 4 });
    for (let i = 0; i < 5; i++) {
      const a = rand(0, TAU);
      this.spawnParticle({
        x: b.x, y: b.y,
        vx: Math.cos(a) * rand(60, 240), vy: Math.sin(a) * rand(60, 240) - 60,
        life: rand(0.15, 0.35), size: rand(2, 4),
        color: '#fff6c0', kind: 'dot', drag: 0.88, grav: 300
      });
    }
  }

  /* Лента убийств справа сверху */
  pushKillFeed(text, gold) {
    const feed = document.getElementById('killfeed');
    if (!feed) return;
    const el = document.createElement('div');
    el.className = 'kf' + (gold ? ' gold' : '');
    el.textContent = text;
    feed.appendChild(el);
    while (feed.children.length > 4) feed.removeChild(feed.firstChild);
    setTimeout(() => {
      el.classList.add('out');
      setTimeout(() => { if (el.parentNode) el.parentNode.removeChild(el); }, 420);
    }, 3200);
  }

  /* Взрыв: урон по площади + разрушение ящиков */
  explosion(x, y, radius, dmg, team, owner, knock) {
    for (let i = 0; i < this.brawlers.length; i++) {
      const e = this.brawlers[i];
      if (!e.alive || e.team === team) continue;
      if (dist(x, y, e.x, e.y) > radius + e.radius) continue;
      const a = Math.atan2(e.y - y, e.x - x);
      e.takeDamage(dmg, x, y, { knock: (knock || 60) * 0.7, angle: a, src: owner });
      if (owner && owner.onDealDamage) owner.onDealDamage({ superShot: false });
    }
    const map = this.map, t = map.tile;
    const c0 = Math.floor((x - radius) / t), c1 = Math.floor((x + radius) / t);
    const r0 = Math.floor((y - radius) / t), r1 = Math.floor((y + radius) / t);
    for (let r = r0; r <= r1; r++) {
      for (let c = c0; c <= c1; c++) {
        const cell = map.getCell(c, r);
        if (!cell || cell.type !== 'box') continue;
        if (dist(x, y, cell.x + t / 2, cell.y + t / 2) < radius + t * 0.45) map.breakBox(cell, this);
      }
    }
    for (let i = 0; i < 18; i++) {
      const a = rand(0, TAU);
      this.spawnParticle({
        x, y, vx: Math.cos(a) * rand(80, 460), vy: Math.sin(a) * rand(80, 460) - 60,
        life: rand(0.25, 0.6), size: rand(4, 9),
        color: pick(['#ffd23f', '#ff8a2f', '#fff6b0']), kind: 'dot', drag: 0.88
      });
    }
    for (let i = 0; i < 8; i++) {
      this.spawnParticle({
        x: x + rand(-radius * 0.4, radius * 0.4), y: y + rand(-radius * 0.4, radius * 0.4),
        vx: rand(-60, 60), vy: rand(-120, -30),
        life: rand(0.4, 0.8), size: rand(12, 24),
        color: '#e6d6bd', kind: 'smoke', grow: 34, drag: 0.9
      });
    }
    this.spawnParticle({ x, y, life: 0.32, size: radius * 0.55, color: '#fff3c4', kind: 'ring', line: 8 });
    this.spawnParticle({ x, y, life: 0.45, size: radius * 0.85, color: '#ffb03a', kind: 'ring', line: 5 });
    this.addShake(12);
  }

  superFlash() {
    this.flashT = 0.28;
  }

  onBrawlerDeath(e) {
    // «лопание» в стиле Brawl Stars
    const pal = e.palette;
    const colors = [pal.body, pal.hair, pal.accent, pal.bodyDark];
    for (let i = 0; i < 22; i++) {
      const a = rand(0, TAU);
      const sp = rand(90, 420);
      this.spawnParticle({
        x: e.x, y: e.y - 40,
        vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 120,
        life: rand(0.4, 0.9), size: rand(3, 7),
        color: pick(colors), kind: 'debris',
        drag: 0.92, grav: 620, rot: rand(0, TAU), spin: rand(-12, 12)
      });
    }
    for (let i = 0; i < 3; i++) {
      this.spawnParticle({
        x: e.x, y: e.y - 30,
        life: 0.35 + i * 0.12, size: 16 + i * 12,
        color: '#ffffff', kind: 'ring', line: 6
      });
    }
    for (let i = 0; i < 10; i++) {
      this.spawnParticle({
        x: e.x + rand(-20, 20), y: e.y - rand(10, 60),
        vx: rand(-90, 90), vy: rand(-140, -30),
        life: rand(0.4, 0.8), size: rand(8, 16),
        color: '#f0e0c8', kind: 'smoke', grow: 26, drag: 0.9
      });
    }
    const distToPlayer = this.player ? dist(e.x, e.y, this.player.x, this.player.y) : 9999;
    this.addShake(distToPlayer < 700 ? 14 : 0);

    const bi = this.brawlers.indexOf(e);
    if (bi >= 0) this.brawlers.splice(bi, 1);

    const killer = e.lastKiller;

    if (e === this.player) {
      this.pendingEnd = 'lose';
      this.overTimer = 1.2;
      if (killer && killer !== e) this.pushKillFeed(killer.name + '  ✖  ' + e.name, false);
    } else {
      const i2 = this.bots.indexOf(e);
      if (i2 >= 0) this.bots.splice(i2, 1);

      if (killer === this.player) {
        this.kills++;
        this.addStat('kills', 1);
        this.refreshHub();
        this.addText(e.x, e.y - 90, 'ВЫНЕСЕН!', '#ffd700', 26);
        this.pushKillFeed('ТЫ  ✖  ' + e.name, true);
      } else if (killer && killer !== e) {
        this.pushKillFeed(killer.name + '  ✖  ' + e.name, false);
      }
      this.updateHUD();
      if (this.bots.length === 0) {
        this.pendingEnd = 'win';
        this.overTimer = 1.2;
      }
    }
  }

  /* ---------------- обновление ---------------- */
  update(dt) {
    this.time += dt;

    if (this.state === 'menu') {
      this.updateParticles(dt);
      this.menuT = (this.menuT || 0) + dt;
      if (this.menuT > 1) { this.menuT = 0; this.updateMapTimer(); }
      this.updateHeroSpin(dt);
      if (this.canvas && this.canvas.style.cursor !== 'grab') this.canvas.style.cursor = 'grab';
      return;
    }
    if (this.canvas && this.canvas.style.cursor === 'grab') this.canvas.style.cursor = 'crosshair';

    if (this.state === 'playing') {
      this.matchTime += dt;
      this.player.update(dt);
      for (let i = 0; i < this.bots.length; i++) this.bots[i].update(dt);
      if (this.netMatch) Net.tick(dt); // снимки состояния сопернику ~20/сек

      for (let i = 0; i < this.bullets.length; i++) this.bullets[i].update(dt);
      if (this.bullets.length && this.bullets.some((b) => b.dead)) {
        this.bullets = this.bullets.filter((b) => !b.dead);
      }

      // зоны урона (яд, воронка)
      for (let i = 0; i < this.hazards.length; i++) this.hazards[i].update(dt);
      if (this.hazards.length && this.hazards.some((h) => h.dead)) {
        this.hazards = this.hazards.filter((h) => !h.dead);
      }

      // эффекты (дуги удара, лазеры)
      if (this.fx.length) {
        for (let i = this.fx.length - 1; i >= 0; i--) {
          if (!this.fx[i].update(dt)) this.fx.splice(i, 1);
        }
      }

      // пасхалки
      for (let i = 0; i < this.pickups.length; i++) this.pickups[i].update(dt);
      if (this.pickups.length && this.pickups.some((q) => q.dead)) {
        this.pickups = this.pickups.filter((q) => !q.dead);
      }

      // отложенные действия
      if (this.timers.length) {
        for (let i = this.timers.length - 1; i >= 0; i--) {
          this.timers[i].t -= dt;
          if (this.timers[i].t <= 0) {
            const fn = this.timers[i].fn;
            this.timers.splice(i, 1);
            if (fn) fn();
          }
        }
      }

      if (this.overTimer > 0) {
        this.overTimer -= dt;
        if (this.overTimer <= 0 && this.pendingEnd) {
          this.showEnd(this.pendingEnd);
        }
      }
    }

    this.updateParticles(dt);

    // камера
    const offX = clamp((this.input.mouse.x - this.W / 2) * 0.22, -130, 130);
    const offY = clamp((this.input.mouse.y - this.H / 2) * 0.22, -130, 130);
    let tx = this.player.x + offX - this.W / 2;
    let ty = this.player.y + offY - this.H / 2;
    if (this.map.w <= this.W) tx = (this.map.w - this.W) / 2;
    else tx = clamp(tx, 0, this.map.w - this.W);
    if (this.map.h <= this.H) ty = (this.map.h - this.H) / 2;
    else ty = clamp(ty, 0, this.map.h - this.H);
    this.cam.x = smoothDamp(this.cam.x, tx, 7, dt);
    this.cam.y = smoothDamp(this.cam.y, ty, 7, dt);

    this.cam.shake *= Math.exp(-7 * dt);
    if (this.cam.shake < 0.15) this.cam.shake = 0;
    this.cam.sx = (Math.random() - 0.5) * this.cam.shake * 2;
    this.cam.sy = (Math.random() - 0.5) * this.cam.shake * 2;

    if (this.flashT > 0) this.flashT = Math.max(0, this.flashT - dt);
    this.updateHUD();
  }

  updateParticles(dt) {
    for (let i = 0; i < this.particles.length; i++) {
      this.particles[i].update(dt);
    }
    if (this.particles.length && this.particles.some((p) => p.dead)) {
      this.particles = this.particles.filter((p) => !p.dead);
    }
    for (let i = 0; i < this.texts.length; i++) this.texts[i].update(dt);
    if (this.texts.length && this.texts.some((t) => t.dead)) {
      this.texts = this.texts.filter((t) => !t.dead);
    }
  }

  /* ================= РЕНДЕР ================= */
  render() {
    const ctx = this.ctx;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    // при пониженном разрешении блиты 1×→меньше делаем точечной выборкой (быстро)
    ctx.imageSmoothingEnabled = this.dpr >= 1;

    // в бою земля закрывает весь экран — clearRect не нужен (экономия полосы)
    if (this.state === 'menu' || !this.groundLayer) {
      ctx.clearRect(0, 0, this.W, this.H);
    }

    if (this.state === 'menu') { this.renderMenu(); return; }

    this.renderWorld();
    this.renderScreenUI();
  }

  renderWorld() {
    const ctx = this.ctx;
    // камеру привязываем к целому пикселю устройства: дробный сдвиг включает
    // билинейную фильтрацию во всех blit-ах (дорого) и мылит спрайты
    const snap = 1 / this.dpr;
    const camX = Math.round((this.cam.x + this.cam.sx) / snap) * snap;
    const camY = Math.round((this.cam.y + this.cam.sy) / snap) * snap;

    ctx.save();
    ctx.translate(-camX, -camY);

    // ---------- земля + границы карты: один blit предзапечённого слоя ----------
    if (this.groundLayer) {
      const M = this.groundMX;
      const gx = camX - 60, gy = camY - 60;
      ctx.drawImage(this.groundLayer, gx + M, gy + M, this.W + 120, this.H + 120,
        gx, gy, this.W + 120, this.H + 120);
    } else {
      ctx.fillStyle = this.sandPattern;
      ctx.fillRect(camX - 60, camY - 60, this.W + 120, this.H + 120);
    }

    // ---------- конус прицеливания ----------
    this.drawAimCone(camX, camY);

    // ---------- зоны урона (яд / воронка) ----------
    for (let i = 0; i < this.hazards.length; i++) this.hazards[i].draw(ctx);

    // ---------- сбор списка отрисовки (Y-sorting) ----------
    const map = this.map;
    const t = map.tile;
    const list = [];

    const c0 = Math.max(0, Math.floor(camX / t) - 1);
    const c1 = Math.min(map.cols - 1, Math.floor((camX + this.W) / t) + 1);
    const r0 = Math.max(0, Math.floor(camY / t) - 1);
    const r1 = Math.min(map.rows - 1, Math.floor((camY + this.H) / t) + 1);

    for (let r = r0; r <= r1; r++) {
      for (let c = c0; c <= c1; c++) {
        const cell = map.getCell(c, r);
        if (!cell || cell.type === 'empty') continue;
        list.push({ y: map.sortY(cell), cell });
      }
    }
    for (let i = 0; i < this.brawlers.length; i++) {
      const e = this.brawlers[i];
      if (!e.alive) continue;
      if (e.x < camX - 120 || e.x > camX + this.W + 120 || e.y < camY - 200 || e.y > camY + this.H + 200) continue;
      // враг в кустах далеко от игрока — почти невидим
      let alpha = 1;
      if (e.team !== 0 && e.inBush) {
        const d = dist(e.x, e.y, this.player.x, this.player.y);
        alpha = d > 220 ? 0.12 : 0.5;
      } else if (e.team === 0 && e.inBush) {
        alpha = 0.55;
      }
      list.push({ y: e.y, brawler: e, alpha });
    }
    for (let i = 0; i < this.bullets.length; i++) {
      const b = this.bullets[i];
      list.push({ y: b.y, bullet: b });
    }
    for (let i = 0; i < this.pickups.length; i++) {
      const q = this.pickups[i];
      list.push({ y: q.y, pickup: q });
    }

    list.sort((a, b) => a.y - b.y);

    for (let i = 0; i < list.length; i++) {
      const it = list[i];
      if (it.cell) this.drawCell(ctx, it.cell);
      else if (it.brawler) {
        const jh = it.brawler.jumpH || 0;
        ctx.save();
        ctx.globalAlpha = it.alpha;
        if (jh > 0) {
          ctx.globalAlpha = it.alpha * 0.26 * Math.max(0.2, 1 - jh / 320);
          ctx.fillStyle = '#1b1206';
          ctx.beginPath();
          ctx.ellipse(it.brawler.x, it.brawler.y, 28, 12, 0, 0, TAU);
          ctx.fill();
          ctx.globalAlpha = it.alpha;
        }
        // LOD: свой боец — в полной детализации, ближние боты — средняя,
        // дальние (на экране мелкие) — упрощённая
        const bx = it.brawler;
        let blod;
        if (bx.team === 0) blod = 0;
        else {
          const bd = (this.player && this.player.alive) ? dist(bx.x, bx.y, this.player.x, this.player.y) : 0;
          blod = bx._blod || 1;
          if (blod === 1 && bd > 420) blod = 2;       // далеко — упрощённая модель
          else if (blod === 2 && bd < 340) blod = 1;  // ближе — средняя (полоса 340..420 без переключений)
          bx._blod = blod;
        }
        bx.drawAt(ctx, bx.x, bx.y - jh, 1, this.time, true, blod);
        ctx.restore();
      } else if (it.bullet) it.bullet.draw(ctx);
      else if (it.pickup) it.pickup.draw(ctx, this.time);
    }

    // ---------- эффекты бойцов (дуги удара, лазеры) ----------
    for (let i = 0; i < this.fx.length; i++) this.fx[i].draw(ctx);

    // ---------- частицы и тексты ----------
    for (let i = 0; i < this.particles.length; i++) this.particles[i].draw(ctx);
    for (let i = 0; i < this.texts.length; i++) this.texts[i].draw(ctx);

    ctx.restore();

    // вспышка супера
    if (this.flashT > 0) {
      ctx.save();
      ctx.globalAlpha = clamp(this.flashT / 0.28, 0, 1) * 0.35;
      ctx.fillStyle = '#fff3b0';
      ctx.fillRect(0, 0, this.W, this.H);
      ctx.restore();
    }

    // виньетка — блит 1:1 в пикселях устройства (масштабирование альфа-слоя дорого)
    if (this.vignette) {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.drawImage(this.vignette, 0, 0);
      ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    }

    // красная рамка при низком ХП — слой с модуляцией альфы
    if (this.lowHpLayer && this.player && this.player.alive && this.player.hpPct < 0.32) {
      const a = (0.18 + Math.sin(this.time * 7) * 0.1) * (1 - this.player.hpPct / 0.32);
      ctx.globalAlpha = clamp(a / 0.5, 0, 1);
      ctx.drawImage(this.lowHpLayer, 0, 0, this.W, this.H);
      ctx.globalAlpha = 1;
    }
  }

  /* ---------- конус прицела ---------- */
  drawAimCone(camX, camY) {
    const p = this.player;
    if (!p || !p.alive) return;
    if (this.progress && this.progress.settings && !this.progress.settings.cone && !this.input.fire) return;
    const ctx = this.ctx;
    const isSuper = p.superCharge >= 100;
    const cfg = isSuper ? p.superCfg : p.cfg;
    if (!cfg) return;
    const kind = cfg.kind || 'shot';
    const a = p.aim;
    const range = Math.max(90, cfg.range || 400);
    const count = Math.max(1, cfg.count || 1);
    const spread = cfg.spread || 0;
    const brad = cfg.bulletRadius || 7;
    const px = p.x, py = p.y - 26;
    const rgb = isSuper ? '255,214,0' : '255,255,255';
    const solid = isSuper ? '#ffd23f' : 'rgba(255,255,255,0.8)';
    const atk = isSuper ? '' : (cfg.attack || '');

    ctx.save();
    ctx.translate(px, py);

    // землетрясение ЗЕСУСА: круг вокруг героя
    if (isSuper && kind === 'quake') {
      const r = cfg.radius || 275;
      ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU);
      ctx.setLineDash([14, 12]);
      ctx.lineWidth = 3.4;
      ctx.strokeStyle = 'rgba(' + rgb + ',0.85)';
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.globalAlpha = 0.12;
      ctx.fillStyle = solid;
      ctx.fill();
      ctx.globalAlpha = 1;
      ctx.beginPath(); ctx.arc(0, 0, r * 0.55, 0, TAU);
      ctx.strokeStyle = 'rgba(' + rgb + ',0.5)';
      ctx.lineWidth = 2.4;
      ctx.stroke();
      ctx.restore();
      return;
    }

    // прыжок ЖИРИТА: куда приземлимся
    if (isSuper && kind === 'jump') {
      const d = cfg.dist || 360;
      const tx2 = Math.cos(a) * d, ty2 = Math.sin(a) * d;
      const er = cfg.radius || 195;
      ctx.setLineDash([10, 10]);
      ctx.lineWidth = 2.6;
      ctx.strokeStyle = 'rgba(' + rgb + ',0.6)';
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(tx2, ty2); ctx.stroke();
      ctx.beginPath(); ctx.arc(tx2, ty2, er, 0, TAU);
      ctx.lineWidth = 3.2;
      ctx.strokeStyle = 'rgba(' + rgb + ',0.9)';
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.globalAlpha = 0.14;
      ctx.fillStyle = solid;
      ctx.fill();
      ctx.globalAlpha = 1;
      ctx.restore();
      return;
    }

    // лазер РОБОТА06: линия через всю карту
    if (isSuper && kind === 'laser') {
      const w = cfg.width || 52;
      ctx.fillStyle = 'rgba(' + rgb + ',0.18)';
      ctx.beginPath();
      ctx.moveTo(0, -w * 0.5);
      ctx.lineTo(Math.cos(a) * 4000, Math.sin(a) * 4000 - w * 0.5);
      ctx.lineTo(Math.cos(a) * 4000, Math.sin(a) * 4000 + w * 0.5);
      ctx.lineTo(0, w * 0.5);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = 'rgba(' + rgb + ',0.8)';
      ctx.lineWidth = 2.6;
      ctx.setLineDash([16, 12]);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(Math.cos(a) * 4000, Math.sin(a) * 4000);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
      return;
    }

    // ближний бой: короткая дуга удара
    if (atk === 'melee') {
      const range2 = Math.max(90, cfg.range || 145);
      const half2 = (cfg.meleeArc || 1.2) / 2;
      ctx.beginPath();
      ctx.arc(0, 0, range2, a - half2, a + half2);
      ctx.lineTo(0, 0);
      ctx.closePath();
      ctx.fillStyle = 'rgba(' + rgb + ',0.13)';
      ctx.fill();
      ctx.setLineDash([11, 9]);
      ctx.lineWidth = 3;
      ctx.strokeStyle = 'rgba(' + rgb + ',0.75)';
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.beginPath();
      ctx.arc(Math.cos(a) * range2 * 0.9, Math.sin(a) * range2 * 0.9, 8, 0, TAU);
      ctx.fillStyle = 'rgba(' + rgb + ',0.85)';
      ctx.fill();
      ctx.restore();
      return;
    }

    // навесной бросок: показываем точку падения
    if (atk === 'lob') {
      const d = cfg.range || 520;
      const tx2 = Math.cos(a) * d, ty2 = Math.sin(a) * d;
      const er = cfg.explodeRadius || 100;
      ctx.setLineDash([8, 11]);
      ctx.lineWidth = 2.6;
      ctx.strokeStyle = 'rgba(' + rgb + ',0.5)';
      ctx.beginPath(); ctx.moveTo(Math.cos(a) * 30, Math.sin(a) * 30); ctx.lineTo(tx2, ty2); ctx.stroke();
      ctx.beginPath(); ctx.arc(tx2, ty2, er, 0, TAU);
      ctx.lineWidth = 3;
      ctx.strokeStyle = 'rgba(' + rgb + ',0.85)';
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.globalAlpha = 0.13;
      ctx.fillStyle = solid;
      ctx.fill();
      ctx.globalAlpha = 1;
      ctx.beginPath(); ctx.arc(tx2, ty2, 7, 0, TAU);
      ctx.strokeStyle = 'rgba(' + rgb + ',0.85)';
      ctx.stroke();
      ctx.restore();
      return;
    }

    // ульты-усиления: щит / прокачка — кольцо вокруг героя, а не конус
    if (kind === 'shield' || kind === 'upgrade') {
      const pulse = 60 + Math.sin(this.time * 4) * 4;
      ctx.setLineDash([11, 9]);
      ctx.lineWidth = 3.5;
      ctx.strokeStyle = 'rgba(' + rgb + ',0.85)';
      circle(ctx, 0, 0, pulse);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.globalAlpha = 0.1;
      ctx.fillStyle = solid;
      circle(ctx, 0, 0, pulse);
      ctx.fill();
      ctx.globalAlpha = 1;
      ctx.restore();
      return;
    }

    // половина угла конуса: не уже, чем сам снаряд — иначе показ атаки выглядит ниткой
    const minHalf = Math.asin(Math.min(0.9, (brad + 20) / range));
    const half = Math.max(spread / 2, minHalf);

    // ---- сектор ----
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * 28, Math.sin(a) * 28);
    ctx.arc(0, 0, range, a - half, a + half);
    ctx.closePath();
    ctx.fillStyle = 'rgba(' + rgb + ',' + (isSuper ? 0.17 : 0.11) + ')';
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.setLineDash([16, 12]);
    ctx.strokeStyle = 'rgba(' + rgb + ',' + (isSuper ? 0.85 : 0.55) + ')';
    ctx.stroke();
    ctx.setLineDash([]);

    // ---- линия каждого выстрела + снаряд на конце ----
    const from = 36;
    const shown = Math.min(count, 9);
    for (let i = 0; i < shown; i++) {
      const t = shown === 1 ? 0 : (i / (shown - 1) - 0.5);
      const ang = a + t * spread;
      const ex = Math.cos(ang) * range;
      const ey = Math.sin(ang) * range;
      ctx.beginPath();
      ctx.moveTo(Math.cos(ang) * from, Math.sin(ang) * from);
      ctx.lineTo(ex, ey);
      ctx.lineWidth = shown > 1 ? 2 : 2.6;
      ctx.strokeStyle = 'rgba(' + rgb + ',' + (isSuper ? 0.6 : 0.45) + ')';
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(ex, ey, Math.max(3.4, Math.min(brad, 16)), 0, TAU);
      ctx.fillStyle = 'rgba(' + rgb + ',' + (isSuper ? 0.9 : 0.72) + ')';
      ctx.fill();
    }

    // ---- сплэш: кружок зоны взрыва на конце ----
    if (cfg.explodeRadius) {
      const ex = Math.cos(a) * range;
      const ey = Math.sin(a) * range;
      ctx.beginPath();
      ctx.arc(ex, ey, cfg.explodeRadius, 0, TAU);
      ctx.setLineDash([9, 8]);
      ctx.lineWidth = 2.6;
      ctx.strokeStyle = 'rgba(' + rgb + ',0.7)';
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.globalAlpha = 0.12;
      ctx.fillStyle = solid;
      ctx.fill();
      ctx.globalAlpha = 1;
    }

    // ---- торнадо: показываем радиус урона ----
    if (kind === 'tornado') {
      const ex = Math.cos(a) * range;
      const ey = Math.sin(a) * range;
      ctx.beginPath(); ctx.arc(ex, ey, cfg.radius || 112, 0, TAU);
      ctx.setLineDash([10, 9]);
      ctx.lineWidth = 3;
      ctx.strokeStyle = 'rgba(' + rgb + ',0.8)';
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.globalAlpha = 0.12;
      ctx.fillStyle = solid;
      ctx.fill();
      ctx.globalAlpha = 1;
    }

    // ---- вихрь: показываем, что снаряд вернётся ----
    if (cfg.boomerang) {
      const ex = Math.cos(a) * range;
      const ey = Math.sin(a) * range;
      ctx.beginPath();
      ctx.moveTo(ex, ey);
      ctx.quadraticCurveTo(ex + Math.cos(a + 1.5) * range * 0.45, ey + Math.sin(a + 1.5) * range * 0.45, 0, 0);
      ctx.setLineDash([7, 10]);
      ctx.lineWidth = 2.2;
      ctx.strokeStyle = 'rgba(' + rgb + ',0.5)';
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // ---- трещина Зевса: цепочка взрывов ----
    if (kind === 'crack') {
      const steps = cfg.steps || 6;
      const len = cfg.stepLen || 90;
      const r = cfg.radius || 90;
      for (let i = 1; i <= steps; i++) {
        const cx2 = Math.cos(a) * len * i;
        const cy2 = Math.sin(a) * len * i;
        ctx.beginPath();
        ctx.arc(cx2, cy2, r * 0.62, 0, TAU);
        ctx.lineWidth = i === steps ? 3 : 1.8;
        ctx.strokeStyle = 'rgba(' + rgb + ',' + (i === steps ? 0.85 : 0.45) + ')';
        ctx.stroke();
      }
    }

    // ---- яд / воронка: круг зоны в точке прицела ----
    if (kind === 'poison' || kind === 'vortex') {
      const d = Math.min(cfg.range || 480, 520);
      const tx = Math.cos(a) * d;
      const ty = Math.sin(a) * d;
      ctx.beginPath();
      ctx.arc(tx, ty, cfg.radius || 150, 0, TAU);
      ctx.setLineDash([10, 9]);
      ctx.lineWidth = 3;
      ctx.strokeStyle = 'rgba(' + rgb + ',0.85)';
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.globalAlpha = 0.14;
      ctx.fillStyle = solid;
      ctx.fill();
      ctx.globalAlpha = 1;
    }

    // ---- точка прицеливания ----
    const tx = Math.cos(a) * range;
    const ty = Math.sin(a) * range;
    ctx.beginPath();
    ctx.arc(tx, ty, 7, 0, TAU);
    ctx.lineWidth = 2.6;
    ctx.strokeStyle = 'rgba(' + rgb + ',0.8)';
    ctx.stroke();
    ctx.restore();
  }


  /* ---------- отрисовка клеток ---------- */
  /* статичные объекты карты рисуем в offscreen-спрайт один раз и блитим:
     десятки путей на клетку каждый кадр стоили ~14 мс */
  cellSprite(type, seed) {
    const dpr = this.dpr;
    const key = type + '|' + (seed || 0) + '|' + dpr;
    let sp = this.cellSpriteCache.get(key);
    if (sp) return sp;
    const t = this.map.tile;
    const PX = CFG.CELL_PAD_X, PT = CFG.CELL_PAD_TOP;
    const w = t + PX * 2, h = t + PT + PX;
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.ceil(w * dpr));
    c.height = Math.max(1, Math.ceil(h * dpr));
    const g = c.getContext('2d');
    g.scale(dpr, dpr);
    const fake = { x: PX, y: PT, seed: seed || 0, type };
    if (type === 'wall') this.drawWall(g, fake);
    else if (type === 'box') this.drawBox(g, fake);
    else if (type === 'bush') this.drawBush(g, fake);
    else if (type === 'cactus') this.drawCactus(g, fake);
    sp = { c, w, h };
    this.cellSpriteCache.set(key, sp);
    return sp;
  }

  drawCell(ctx, cell) {
    const sp = this.cellSprite(cell.type, cell.seed);
    if (!sp) return;
    ctx.drawImage(sp.c, cell.x - CFG.CELL_PAD_X, cell.y - CFG.CELL_PAD_TOP, sp.w, sp.h);
  }

  drawWall(ctx, cell) {
    const t = this.map.tile, HC = 34;
    const x = cell.x, y = cell.y;

    // передняя (тёмная) грань
    ctx.fillStyle = '#9c4318';
    rr(ctx, x, y + t - HC, t, HC, 6);
    ctx.fill();
    // кирпичи
    ctx.strokeStyle = 'rgba(70,28,9,0.55)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(x, y + t - HC * 0.45); ctx.lineTo(x + t, y + t - HC * 0.45);
    ctx.moveTo(x + t * 0.5, y + t - HC); ctx.lineTo(x + t * 0.5, y + t - HC * 0.45);
    ctx.moveTo(x + t * 0.22, y + t - HC * 0.45); ctx.lineTo(x + t * 0.22, y + t);
    ctx.moveTo(x + t * 0.78, y + t - HC * 0.45); ctx.lineTo(x + t * 0.78, y + t);
    ctx.stroke();
    ctx.lineWidth = 3.5;
    ctx.strokeStyle = INK;
    rr(ctx, x, y + t - HC, t, HC, 6);
    ctx.stroke();

    // верхняя (светлая) грань
    ctx.fillStyle = '#d97236';
    rr(ctx, x, y - HC, t, t, 8);
    ctx.fill();
    // блик сверху
    ctx.fillStyle = 'rgba(255,186,120,0.35)';
    rr(ctx, x + 9, y - HC + 9, t - 18, 13, 6);
    ctx.fill();
    // камушки
    ctx.fillStyle = 'rgba(156,67,24,0.35)';
    circle(ctx, x + t * 0.3, y - HC + t * 0.55, 6); ctx.fill();
    circle(ctx, x + t * 0.68, y - HC + t * 0.7, 4.5); ctx.fill();
    circle(ctx, x + t * 0.5, y - HC + t * 0.28, 3.5); ctx.fill();
    // контур
    ctx.lineWidth = 3.5;
    ctx.strokeStyle = INK;
    rr(ctx, x, y - HC, t, t, 8);
    ctx.stroke();
  }

  drawBox(ctx, cell) {
    const t = this.map.tile, HC = 26;
    const x = cell.x, y = cell.y;

    // передняя грань
    ctx.fillStyle = '#a05a2c';
    rr(ctx, x, y + t - HC, t, HC, 5);
    ctx.fill();
    ctx.strokeStyle = 'rgba(70,32,10,0.5)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(x + t * 0.33, y + t - HC); ctx.lineTo(x + t * 0.33, y + t);
    ctx.moveTo(x + t * 0.66, y + t - HC); ctx.lineTo(x + t * 0.66, y + t);
    ctx.stroke();
    ctx.lineWidth = 3.5;
    ctx.strokeStyle = INK;
    rr(ctx, x, y + t - HC, t, HC, 5);
    ctx.stroke();

    // верхняя грань
    ctx.fillStyle = '#c98a4b';
    rr(ctx, x + 2, y - HC + 2, t - 4, t - 4, 7);
    ctx.fill();
    ctx.lineWidth = 3.5;
    ctx.strokeStyle = INK;
    ctx.stroke();
    // крестовина
    ctx.strokeStyle = 'rgba(120,62,20,0.8)';
    ctx.lineWidth = 7;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x + 16, y - HC + 16); ctx.lineTo(x + t - 16, y - HC + t - 16);
    ctx.moveTo(x + t - 16, y - HC + 16); ctx.lineTo(x + 16, y - HC + t - 16);
    ctx.stroke();
    ctx.lineCap = 'butt';
    // гвозди
    ctx.fillStyle = '#5d3413';
    [[16, 16], [t - 16, 16], [16, t - 16], [t - 16, t - 16]].forEach((p) => {
      circle(ctx, x + p[0], y - HC + p[1], 3.2);
      ctx.fill();
    });
  }

  drawBush(ctx, cell) {
    const t = this.map.tile;
    const cx = cell.x + t / 2;
    const cy = cell.y + t * 0.55;
    const s = cell.seed;

    // тень
    ctx.fillStyle = 'rgba(30,70,30,0.22)';
    ctx.beginPath();
    ctx.ellipse(cx, cy + 26, 44, 17, 0, 0, TAU);
    ctx.fill();

    const puffs = [
      [0, 0, 30], [-26, 8, 22], [26, 8, 22], [-14, -16, 21], [16, -16, 21], [0, -26, 18]
    ];
    // тёмный контур всей массы
    ctx.fillStyle = '#2c8a37';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 3.5;
    for (let i = 0; i < puffs.length; i++) {
      const p = puffs[i];
      circle(ctx, cx + p[0], cy + p[1], p[2] + 1);
      ctx.fill();
    }
    for (let i = 0; i < puffs.length; i++) {
      const p = puffs[i];
      circle(ctx, cx + p[0], cy + p[1], p[2]);
      ctx.fill();
    }
    // общий контур
    for (let i = 0; i < puffs.length; i++) {
      const p = puffs[i];
      circle(ctx, cx + p[0], cy + p[1], p[2]);
      ctx.stroke();
    }
    // яркие блики
    ctx.fillStyle = '#44b349';
    for (let i = 0; i < puffs.length; i++) {
      const p = puffs[i];
      circle(ctx, cx + p[0] - 2, cy + p[1] - 3, p[2] * 0.72);
      ctx.fill();
    }
    ctx.fillStyle = 'rgba(150,240,140,0.55)';
    circle(ctx, cx - 12 + s * 6, cy - 14, 8);
    ctx.fill();
    circle(ctx, cx + 16, cy - 4, 6);
    ctx.fill();
    // ягодки
    ctx.fillStyle = '#ff5f7e';
    circle(ctx, cx + 18, cy + 12, 3.4); ctx.fill();
    circle(ctx, cx - 20, cy + 10, 3); ctx.fill();
  }

  drawCactus(ctx, cell) {
    const t = this.map.tile;
    const cx = cell.x + t / 2;
    const cy = cell.y + t * 0.9;

    // тень
    ctx.fillStyle = 'rgba(30,16,6,0.24)';
    ctx.beginPath();
    ctx.ellipse(cx, cy - 2, 26, 11, 0, 0, TAU);
    ctx.fill();

    ctx.lineWidth = 3.5;
    ctx.strokeStyle = INK;

    // лапы
    ctx.fillStyle = '#379b42';
    rr(ctx, cx - 30, cy - 46, 12, 26, 6); ctx.fill(); ctx.stroke();
    rr(ctx, cx + 18, cy - 58, 12, 30, 6); ctx.fill(); ctx.stroke();
    // ствол
    ctx.fillStyle = '#3fae4a';
    rr(ctx, cx - 14, cy - 78, 28, 78, 13); ctx.fill(); ctx.stroke();
    // тёмные полосы
    ctx.strokeStyle = 'rgba(20,80,26,0.55)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(cx - 5, cy - 70); ctx.lineTo(cx - 5, cy - 12);
    ctx.moveTo(cx + 5, cy - 66); ctx.lineTo(cx + 5, cy - 10);
    ctx.stroke();
    // светлая грань
    ctx.fillStyle = 'rgba(160,240,150,0.35)';
    rr(ctx, cx - 11, cy - 72, 7, 62, 4); ctx.fill();
    // колючки
    ctx.strokeStyle = '#1c5f24';
    ctx.lineWidth = 2;
    for (let i = 0; i < 5; i++) {
      const yy = cy - 66 + i * 13;
      ctx.beginPath();
      ctx.moveTo(cx - 14, yy); ctx.lineTo(cx - 20, yy - 3);
      ctx.moveTo(cx + 14, yy + 5); ctx.lineTo(cx + 20, yy + 2);
      ctx.stroke();
    }
    // цветок
    ctx.fillStyle = '#ff6fa5';
    circle(ctx, cx, cy - 80, 6); ctx.fill();
    ctx.strokeStyle = INK; ctx.lineWidth = 2.5; ctx.stroke();
  }

  /* ---------- экранный интерфейс ---------- */
  renderScreenUI() {
    const ctx = this.ctx;
    const t = this.time;
    const p = this.player;
    if (!p || !p.alive || this.state !== 'playing') return;

    // ----- кнопка СУПЕР -----
    const bx = this.superBtn.x, by = this.superBtn.y, br = this.superBtn.r;
    const charge = p ? p.superCharge / 100 : 0;
    const ready = charge >= 1;

    ctx.save();
    if (ready) {
      const pulse = 1 + Math.sin(t * 7) * 0.07;
      const glow = ctx.createRadialGradient(bx, by, br * 0.4, bx, by, br * 2.1 * pulse);
      glow.addColorStop(0, 'rgba(255,225,77,0.55)');
      glow.addColorStop(1, 'rgba(255,225,77,0)');
      ctx.fillStyle = glow;
      circle(ctx, bx, by, br * 2.1 * pulse);
      ctx.fill();
    }

    // тень под кнопкой
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    circle(ctx, bx + 2, by + 8, br);
    ctx.fill();

    // фон
    const g = ctx.createLinearGradient(0, by - br, 0, by + br);
    if (ready) { g.addColorStop(0, '#fff6b0'); g.addColorStop(0.5, '#ffd23f'); g.addColorStop(1, '#ff9c00'); }
    else { g.addColorStop(0, '#3a4a68'); g.addColorStop(1, '#1a2338'); }
    ctx.fillStyle = g;
    circle(ctx, bx, by, br);
    ctx.fill();

    // обод
    ctx.lineWidth = 6;
    ctx.strokeStyle = INK;
    ctx.stroke();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = ready ? 'rgba(255,255,255,0.9)' : 'rgba(140,170,220,0.5)';
    circle(ctx, bx, by, br - 6);
    ctx.stroke();

    // радиальный прогресс
    ctx.beginPath();
    ctx.arc(bx, by, br - 3, -Math.PI / 2, -Math.PI / 2 + charge * TAU);
    ctx.lineWidth = 8;
    ctx.lineCap = 'round';
    ctx.strokeStyle = ready ? '#ffffff' : '#ff9f1c';
    ctx.stroke();
    ctx.lineCap = 'butt';

    // иконка / текст
    const superName = (p && p.superCfg && p.superCfg.label) ? p.superCfg.label : 'СУПЕР';
    if (ready) {
      inkText(ctx, superName, bx, by - 2, superName.length > 7 ? 19 : 24, '#ffffff', INK);
      inkText(ctx, this.isTouch ? 'ТАП ИЛИ ТЯНИ' : 'ПКМ / ПРОБЕЛ', bx, by + 23, 11, 'rgba(255,255,255,0.95)', 'rgba(43,24,16,0.85)');
    } else {
      inkText(ctx, Math.floor(charge * 100) + '%', bx, by - 2, 26, '#cfe6ff', INK);
      inkText(ctx, superName, bx, by + 22, 12, '#9fb6d8', 'rgba(43,24,16,0.85)');
    }
    ctx.restore();

    // ----- кнопка ГАДЖЕТ -----
    if (p && p.gadgetDef) this.drawGadgetBtn(ctx, p);

    // ----- сенсорные джойстики -----
    if (this.isTouch) {
      this.drawJoy(ctx, this.joy.move, '#37d3ff');
      this.drawJoy(ctx, this.joy.aim, '#ffd23f');

      if (!this.joy.move.on) {
        ctx.save();
        ctx.globalAlpha = 0.13;
        ctx.fillStyle = '#ffffff';
        circle(ctx, 118, this.H - 118, 68); ctx.fill();
        ctx.globalAlpha = 0.32;
        ctx.lineWidth = 3; ctx.strokeStyle = '#ffffff'; ctx.stroke();
        ctx.restore();
        inkText(ctx, 'ХОДЬБА', 118, this.H - 118, 14, 'rgba(255,255,255,0.5)', 'rgba(43,24,16,0.45)');
      }
      if (!this.joy.aim.on && this.W > 620) {
        const ax = Math.max(150, this.W - 300);
        ctx.save();
        ctx.globalAlpha = 0.11;
        ctx.fillStyle = '#ffffff';
        circle(ctx, ax, this.H - 118, 60); ctx.fill();
        ctx.globalAlpha = 0.28;
        ctx.lineWidth = 3; ctx.strokeStyle = '#ffffff'; ctx.stroke();
        ctx.restore();
        inkText(ctx, 'ОГОНЬ', ax, this.H - 118, 14, 'rgba(255,255,255,0.5)', 'rgba(43,24,16,0.45)');
      }
    }

    // ----- прицел (только мышь) -----
    if (this.isTouch) return;
    const mx = this.input.mouse.x, my = this.input.mouse.y;
    ctx.save();
    ctx.translate(mx, my);
    ctx.strokeStyle = 'rgba(43,24,16,0.85)';
    ctx.lineWidth = 4.5;
    circle(ctx, 0, 0, 12); ctx.stroke();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2.5;
    circle(ctx, 0, 0, 12); ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-18, 0); ctx.lineTo(-7, 0);
    ctx.moveTo(18, 0); ctx.lineTo(7, 0);
    ctx.moveTo(0, -18); ctx.lineTo(0, -7);
    ctx.moveTo(0, 18); ctx.lineTo(0, 7);
    ctx.stroke();
    ctx.fillStyle = p && p.superCharge >= 100 ? '#ffd23f' : '#ffffff';
    circle(ctx, 0, 0, 2.6);
    ctx.fill();
    ctx.restore();
  }

  drawGadgetBtn(ctx, p) {
    const bx = this.gadgetBtn.x, by = this.gadgetBtn.y, br = this.gadgetBtn.r;
    const left = p.gadgetCharges;
    const ready = left > 0;
    ctx.save();

    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    circle(ctx, bx + 2, by + 6, br); ctx.fill();

    const g = ctx.createLinearGradient(0, by - br, 0, by + br);
    if (ready) { g.addColorStop(0, '#b6ffb0'); g.addColorStop(0.5, '#4ecb3f'); g.addColorStop(1, '#1d7a20'); }
    else { g.addColorStop(0, '#39465f'); g.addColorStop(1, '#161e30'); }
    ctx.fillStyle = g;
    circle(ctx, bx, by, br); ctx.fill();
    ctx.lineWidth = 5; ctx.strokeStyle = INK; ctx.stroke();
    ctx.lineWidth = 2;
    ctx.strokeStyle = ready ? 'rgba(255,255,255,.85)' : 'rgba(140,170,220,.4)';
    circle(ctx, bx, by, br - 5); ctx.stroke();

    // молния
    const sc = br / 40;
    ctx.beginPath();
    ctx.moveTo(bx + 3 * sc, by - 18 * sc);
    ctx.lineTo(bx - 9 * sc, by + 3 * sc);
    ctx.lineTo(bx - 1 * sc, by + 3 * sc);
    ctx.lineTo(bx - 4 * sc, by + 19 * sc);
    ctx.lineTo(bx + 10 * sc, by - 4 * sc);
    ctx.lineTo(bx + 1 * sc, by - 4 * sc);
    ctx.closePath();
    ctx.fillStyle = ready ? '#ffffff' : '#7d8cab';
    ctx.fill();
    ctx.lineWidth = 2; ctx.strokeStyle = ready ? '#1d6b26' : '#2a3450'; ctx.stroke();

    // заряды
    inkText(ctx, String(left), bx + br * 0.72, by - br * 0.62, 16, ready ? '#ffffff' : '#8fa0c0', INK);
    inkText(ctx, 'ГАДЖЕТ', bx, by + br + 12, 11, ready ? '#d8ffd0' : 'rgba(180,200,230,.6)', 'rgba(43,24,16,.85)');
    ctx.restore();
  }

  drawJoy(ctx, j, color) {
    if (!j.on) return;
    ctx.save();
    ctx.globalAlpha = 0.24;
    ctx.fillStyle = '#ffffff';
    circle(ctx, j.bx, j.by, 68); ctx.fill();
    ctx.globalAlpha = 0.55;
    ctx.lineWidth = 4; ctx.strokeStyle = INK; circle(ctx, j.bx, j.by, 68); ctx.stroke();
    ctx.lineWidth = 2.5; ctx.strokeStyle = color; ctx.stroke();

    ctx.globalAlpha = 0.95;
    ctx.fillStyle = color;
    circle(ctx, j.x, j.y, 27); ctx.fill();
    ctx.lineWidth = 4; ctx.strokeStyle = INK; ctx.stroke();
    ctx.globalAlpha = 1;
    ctx.fillStyle = 'rgba(255,255,255,0.5)';
    circle(ctx, j.x - 7, j.y - 8, 8); ctx.fill();
    ctx.restore();
  }

  /* Раскладка меню: персонаж стоит прямо над рядом бойцов */
  layoutMenu() {
    const topbar = document.querySelector('.topbar');
    const info = document.getElementById('heroInfo');
    const btn = document.querySelector('.change-btn');
    const lBot = topbar ? topbar.getBoundingClientRect().bottom : this.H * 0.22;
    let iTop = info ? info.getBoundingClientRect().top : this.H * 0.72;
    if (iTop < lBot + 56) iTop = this.H - 86;
    // низ бойца — над подписью, а если сверху есть кнопка смены, то над ней
    let bottom = iTop - 6;
    if (btn) {
      const br = btn.getBoundingClientRect();
      if (br.height > 4 && br.top > lBot + 24) bottom = Math.min(bottom, br.top - 6);
    }
    const space = Math.max(58, bottom - (lBot + 6));
    // боец с подиумом занимает ~146 px по высоте при масштабе 1
    const sc = clamp(space / 146, 0.5, 2.3);
    const footY = bottom - 16 * sc;
    this.menuLayout = { py: footY, sc: sc };
  }

  /* ---------- меню ---------- */
  /* ---------------- вращение бойца в меню ---------------- */
  beginHeroDrag(x, y) {
    if (this.heroSpin === undefined) { this.heroSpin = -0.4; this.heroSpinV = 0; this.heroPitch = 0.14; }
    this.heroDrag = { x: x, y: y, moved: 0, t: performance.now(), vx: 0 };
    this.heroSpinV = 0;
    if (this.canvas) this.canvas.style.cursor = 'grabbing';
  }

  moveHeroDrag(x, y) {
    const d = this.heroDrag;
    if (!d) return;
    const now = performance.now();
    const dx = x - d.x, dy = y - d.y;
    d.x = x; d.y = y;
    d.moved += Math.abs(dx) + Math.abs(dy);
    const k = 0.013;
    this.heroSpin += dx * k;
    this.heroPitch = clamp(this.heroPitch + dy * 0.004, -0.25, 0.7);
    const dtm = Math.max(8, now - d.t) / 1000;
    d.vx = (dx * k) / dtm;
    d.t = now;
  }

  endHeroDrag() {
    const d = this.heroDrag;
    this.heroDrag = null;
    this.heroTouchId = null;
    if (d) this.heroSpinV = clamp(d.vx, -14, 14);
    this.heroCursorYaw = this.heroSpin; // доводчик за курсором стартует от текущей позы
    if (this.canvas && this.state === 'menu') this.canvas.style.cursor = 'grab';
  }

  updateHeroSpin(dt) {
    if (this.heroSpin === undefined) { this.heroSpin = -0.4; this.heroSpinV = 0; this.heroPitch = 0.14; }
    if (this.heroDrag) return;
    let pitchTarget = 0.14;
    if (Math.abs(this.heroSpinV) > 0.12) {
      this.heroSpin += this.heroSpinV * dt;
      this.heroSpinV *= Math.pow(0.02, dt); // плавное затухание
      this.heroCursorYaw = this.heroSpin;
    } else if (this._mouseSeen && this.menuLayout) {
      // персонаж поворачивается за курсором: корпус — в сторону мыши,
      // вертикаль мыши добавляет наклон модели (pitch)
      const cx = this.W / 2;
      const cy = this.menuLayout.py - 70 * this.menuLayout.sc;
      let target = Math.atan2(this.input.mouse.y - cy, this.input.mouse.x - cx) + Math.PI / 2;
      target = Math.atan2(Math.sin(target), Math.cos(target));
      if (this.heroCursorYaw === undefined) this.heroCursorYaw = this.heroSpin;
      this.heroCursorYaw = angleLerp(this.heroCursorYaw, target, 1 - Math.exp(-7 * dt));
      this.heroSpin = angleLerp(this.heroSpin, this.heroCursorYaw, 1 - Math.exp(-9 * dt));
      pitchTarget = clamp(0.14 + (this.input.mouse.y - cy) * 0.0011, -0.12, 0.5);
    } else {
      // мышь ещё не двигалась (старт или тач-устройство): мягкое покачивание лицом к экрану
      const swayIdle = -0.4 + Math.sin(this.time * 0.5) * 0.32;
      this.heroSpin = angleLerp(this.heroSpin, swayIdle, 1 - Math.exp(-2.4 * dt));
    }
    this.heroPitch += (pitchTarget - this.heroPitch) * Math.min(1, dt * 4);
  }
  renderMenu() {
    const ctx = this.ctx;
    const W = this.W, H = this.H, t = this.time;

    // фон — предзапечённый слой, блит 1:1 в пикселях устройства
    if (this.menuBgLayer) {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.drawImage(this.menuBgLayer, 0, 0);
      ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    } else {
      ctx.fillStyle = '#1f5aad';
      ctx.fillRect(0, 0, W, H);
    }

    // вращающиеся лучи
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, W, H);
    ctx.clip();
    ctx.translate(W / 2, H * 0.46);
    ctx.rotate(t * 0.16);
    // радиус — до самого дальнего угла экрана (было 2× больше нужного)
    const R = Math.hypot(W / 2, Math.max(H * 0.46, H * 0.54)) + 12;
    const rays = 26;
    for (let i = 0; i < rays; i++) {
      const a0 = (i / rays) * TAU;
      const a1 = a0 + TAU / rays * 0.5;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, R, a0, a1);
      ctx.closePath();
      ctx.fillStyle = i % 2 ? 'rgba(190,235,255,0.09)' : 'rgba(90,190,255,0.17)';
      ctx.fill();
    }
    ctx.restore();

    // узор из точек
    ctx.save();
    ctx.globalAlpha = 0.16;
    ctx.fillStyle = '#8fd8ff';
    for (let i = 0; i < 70; i++) {
      const a = i * 2.399 + t * 0.25;
      const r = 90 + (i % 12) * 46;
      circle(ctx, W / 2 + Math.cos(a) * r, H * 0.46 + Math.sin(a) * r * 0.55, 3.2);
      ctx.fill();
    }
    ctx.restore();

    // платформа
    if (!this.menuLayout) this.layoutMenu();
    const px = W / 2, py = this.menuLayout.py;
    const podR = 96 * this.menuLayout.sc;
    // платформа статична — рисуем один раз в спрайт
    if (!this.menuPod || this.menuPod.sc !== this.menuLayout.sc) {
      const pw = podR * 3.4, ph = podR * 1.5;
      const pc = document.createElement('canvas');
      pc.width = Math.max(1, Math.ceil(pw * this.dpr));
      pc.height = Math.max(1, Math.ceil(ph * this.dpr));
      const pg = pc.getContext('2d');
      pg.scale(this.dpr, this.dpr);
      pg.translate(pw / 2, ph / 2);
      const pod = pg.createRadialGradient(0, 0, 6, 0, 0, podR * 1.6);
      pod.addColorStop(0, 'rgba(140,225,255,0.35)');
      pod.addColorStop(1, 'rgba(140,225,255,0)');
      pg.fillStyle = pod;
      pg.beginPath();
      pg.ellipse(0, 0, podR * 1.55, podR * 0.6, 0, 0, TAU);
      pg.fill();
      pg.fillStyle = 'rgba(8,22,48,0.55)';
      pg.beginPath();
      pg.ellipse(0, 0, podR * 0.82, podR * 0.29, 0, 0, TAU);
      pg.fill();
      pg.strokeStyle = 'rgba(120,220,255,0.55)';
      pg.lineWidth = 3;
      pg.stroke();
      this.menuPod = { c: pc, w: pw, h: ph, sc: this.menuLayout.sc };
    }
    // привязка к пикселю устройства: дробный сдвиг включает дорогую фильтрацию
    const pk = this.dpr;
    const podX = Math.round((px - this.menuPod.w / 2) * pk) / pk;
    const podY = Math.round((py - this.menuPod.h / 2) * pk) / pk;
    ctx.drawImage(this.menuPod.c, podX, podY, this.menuPod.w, this.menuPod.h);

    // персонаж (выбранный игроком): стоит на подиуме и показывает фирменную атаку,
    // потом спокойно поворачивается за курсором в режиме ожидания
    const p = this.menuHero;
    if (p) {
      if (!this.menuLayout) this.layoutMenu();
      const sc = this.menuLayout.sc;
      const prevAim = p.aim;
      p.aim = -0.28 + Math.sin(t * 0.8) * 0.35;
      const bob = Math.sin(t * 2) * 6;
      /* --- показ при выборе: ноги на подиуме, герой «стреляет»/атакует по кругу --- */
      const showKind = p.spawnKind || 'shot';
      const spEl = (p.spawnT0 === undefined) ? 9 : (t - p.spawnT0);
      const showcasing = spEl < 1.5;
      if (showcasing && (p.atkKind !== showKind || p.atkT > (p.atkDur || 0.3) * 0.9)) {
        p.startAttackAnim(showKind, showKind === 'quake');
      }
      const heroY = py - 14 + bob;
      const yawNow = (this.heroSpin === undefined) ? -0.4 : this.heroSpin;
      p.yaw3d = yawNow;
      p.pitch3d = (this.heroPitch === undefined) ? 0.14 : this.heroPitch;
      let xJitter = 0;
      if (showKind === 'laser' && spEl < 0.9) xJitter = Math.sin(t * 65) * 1.3 * sc * (1 - spEl / 0.9); // робот «запускается» на месте
      ctx.save();
      ctx.translate(Math.sin(t * 0.8) * 3.5 + xJitter, 0);   // живое покачивание на подиуме
      p.drawAt(ctx, px, heroY, sc * 0.98, t, false);
      ctx.restore();
      p.yaw3d = null; p.pitch3d = undefined;
      p.aim = prevAim;
      // вспышка выстрела у ствола — в момент отдачи фирменной атаки
      const ranged = (showKind === 'shotgun' || showKind === 'shot' || showKind === 'laser' || showKind === 'burst');
      if (showcasing && ranged && p.fireAnim > 0.72) {
        const aimAng = yawNow - Math.PI / 2;
        const chestX = px + xJitter, chestY = heroY - 56 * sc * (p.scale || 1);
        const fx = chestX + Math.cos(aimAng) * 54 * sc;
        const fy = chestY + Math.sin(aimAng) * 54 * sc;
        const fr = 15 * sc * p.fireAnim;
        ctx.save();
        ctx.globalAlpha = clamp(p.fireAnim, 0, 1);
        ctx.strokeStyle = '#fff3b0';
        ctx.lineWidth = Math.max(2, 3.5 * sc);
        ctx.lineCap = 'round';
        ctx.beginPath();
        for (let i = 0; i < 4; i++) {
          const a = aimAng + i * Math.PI / 2 + 0.4;
          ctx.moveTo(fx + Math.cos(a) * fr * 0.35, fy + Math.sin(a) * fr * 0.35);
          ctx.lineTo(fx + Math.cos(a) * fr, fy + Math.sin(a) * fr);
        }
        ctx.stroke();
        ctx.fillStyle = (p.palette && p.palette.accent) || '#ffd23f';
        ctx.beginPath();
        ctx.arc(fx, fy, Math.max(2, 5 * sc * p.fireAnim), 0, TAU);
        ctx.fill();
        ctx.restore();
      }
      // наземные эффекты показа: удар в пол / торнадо / воронка — кольцо по подиуму
      if (showcasing && (showKind === 'quake' || showKind === 'tornado' || showKind === 'vortex')) {
        const ru = (spEl / 0.5) % 1;
        ctx.save();
        ctx.globalAlpha = 0.65 * (1 - ru);
        ctx.strokeStyle = (p.palette && p.palette.accent) || '#ffd23f';
        ctx.lineWidth = 1 + 3.5 * sc * (1 - ru);
        ctx.beginPath();
        ctx.ellipse(px, py - 2, (22 + 72 * ru) * sc, (8 + 26 * ru) * sc, 0, 0, TAU);
        ctx.stroke();
        ctx.restore();
      }
    }

    // рамка виньетки — предзапечённый слой
    if (this.menuVignette) {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.drawImage(this.menuVignette, 0, 0);
      ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    }
  }
}

