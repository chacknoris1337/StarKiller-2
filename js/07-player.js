'use strict';
/* ============================================================
   6. ИГРОК
   ============================================================ */
/* ============================================================
   6. ИГРОК
   ============================================================ */
class Player extends Brawler {
  constructor(game, x, y, def) {
    def = def || CHARACTERS[0];
    super(game, x, y, def.stats, def.palette, def.name);
    this.def = def;
    this.team = 0;
    this.look = def.look || 'otto';
    this.robotLvl = 1;
    this.hat = def.hat || null;
    this.scale = def.stats.scale || 1;
    this.superCfg = def.superCfg;
    this.superCharge = 0;

    // уровень из прогресса: +8% HP и урона за уровень
    const br = (game.progress && game.progress.brawlers) ? game.progress.brawlers[def.id] : null;
    const lvl = br ? (br.lvl || 1) : 1;
    const mult = 1 + 0.08 * (lvl - 1);
    this.level = lvl;
    this.dmgMul = mult;
    this.maxHp = Math.round(def.stats.hp * mult);
    this.hp = this.maxHp;

    // личные копии конфигов: пассивки не должны менять ботов
    this.cfg = Object.assign({}, def.stats);
    this.superCfg = Object.assign({}, def.superCfg);
    this.baseDmgMul = mult;
    this.baseSpeed = this.speed;
    this.rateMul = 1;
    this.buffT = 0;

    // пассивка (звёздная сила)
    if (br && br.passive && def.passive) {
      const pas = def.passive;
      if (pas.kind === 'dmg') this.dmgMul = mult * (1 + pas.value);
      else if (pas.kind === 'hp') { this.maxHp = Math.round(this.maxHp * (1 + pas.value)); this.hp = this.maxHp; }
      else if (pas.kind === 'speed') this.speed = def.stats.speed * (1 + pas.value);
      else if (pas.kind === 'range') {
        this.cfg.range = Math.round(this.cfg.range * (1 + pas.value));
        this.superCfg.range = Math.round(this.superCfg.range * (1 + pas.value));
      }
    }
    this.baseDmgMul = this.dmgMul;
    this.baseSpeed = this.speed;

    // гаджет
    this.gadgetDef = (br && br.gadget && def.gadget) ? def.gadget : null;
    this.gadgetCharges = this.gadgetDef ? (this.gadgetDef.charges || 2) : 0;
  }

  /* активный навык — гаджет */
  useGadget() {
    if (!this.alive || !this.gadgetDef || this.gadgetCharges <= 0) return false;
    const g = this.gadgetDef;
    const game = this.game;
    const accent = this.palette.accent || '#ffe14d';
    this.gadgetCharges--;

    if (g.kind === 'dash') {
      const steps = 14;
      for (let i = 0; i < steps; i++) {
        this.moveBy(Math.cos(this.aim) * (g.power / steps), Math.sin(this.aim) * (g.power / steps));
        game.spawnParticle({
          x: this.x - Math.cos(this.aim) * 10, y: this.y - 20 - Math.sin(this.aim) * 10,
          life: 0.35, size: 10, color: accent, kind: 'smoke', drag: 0.9, grow: 34
        });
      }
      game.addShake(7);
    } else if (g.kind === 'nova') {
      const list = game.brawlers.slice();
      for (let i = 0; i < list.length; i++) {
        const e = list[i];
        if (e === this || !e.alive || e.team === this.team) continue;
        if (dist(this.x, this.y, e.x, e.y) > g.radius) continue;
        const a = Math.atan2(e.y - this.y, e.x - this.x);
        e.takeDamage(g.power * this.baseDmgMul, this.x, this.y, { knock: g.knock, angle: a, src: this });
      }
      game.spawnParticle({ x: this.x, y: this.y - 20, life: 0.5, size: 21, color: accent, kind: 'ring', line: 10 });
      game.addShake(17);
    } else if (g.kind === 'dmgbuff') {
      this.buffT = g.time;
      this.dmgMul = this.baseDmgMul * g.power;
    } else if (g.kind === 'speedbuff') {
      this.buffT = g.time;
      this.speed = this.baseSpeed * g.power;
      this.rateMul = g.ratemul || 1;
    } else if (g.kind === 'ammo') {
      this.ammo = this.cfg.ammoMax;
      this.reloadT = 0;
      this.fireT = 0;
      game.addText(this.x, this.y - 92, 'ПАТРОНЫ!', accent, 22);
    }

    for (let i = 0; i < 14; i++) {
      const a = rand(0, TAU);
      game.spawnParticle({
        x: this.x + Math.cos(a) * 16, y: this.y + Math.sin(a) * 16,
        vx: Math.cos(a) * rand(80, 260), vy: Math.sin(a) * rand(80, 260),
        life: rand(0.25, 0.5), size: rand(3, 6), color: accent, kind: 'dot', drag: 0.88
      });
    }
    game.addText(this.x, this.y - 115, g.name, accent, 20);
    return true;
  }

  update(dt) {
    if (!this.alive) return;
    this.tick(dt);
    const inp = this.game.input;
    // прыжок ЖИРИТА: летим по дуге, ввод игнорируется
    if (this.jumping) { this.updateJump(dt); return; }
    // подтягивание крюком ЕЛЕНЫ
    if (this.pulling) { this.updatePull(dt); return; }

    // баффы от гаджета
    if (this.buffT > 0) {
      this.buffT -= dt;
      if (this.buffT <= 0) {
        this.buffT = 0;
        this.dmgMul = this.baseDmgMul;
        this.speed = this.baseSpeed;
        this.rateMul = 1;
      }
    }
    if (inp.gadgetQueued) {
      inp.gadgetQueued = false;
      this.useGadget();
    }

    // --- движение: джойстик (тач) или клавиатура ---
    let mx = 0, my = 0;
    const mv = inp.moveVec;
    if (mv && mv.len > 0.08) {
      mx = mv.x * mv.len;
      my = mv.y * mv.len;
    } else {
      const keys = this.game.keys;
      if (keys['KeyW'] || keys['ArrowUp'] || keys['KeyZ']) my -= 1;
      if (keys['KeyS'] || keys['ArrowDown']) my += 1;
      if (keys['KeyA'] || keys['ArrowLeft'] || keys['KeyQ']) mx -= 1;
      if (keys['KeyD'] || keys['ArrowRight']) mx += 1;
    }
    const len = Math.hypot(mx, my);
    this.moving = len > 0.06;
    if (this.moving) {
      mx /= len; my /= len;
      this.moveBy(mx * this.speed * dt, my * this.speed * dt);
      this.walkPhase += dt * 12;
      // пыль из-под ног
      this.dustTimer = (this.dustTimer || 0) - dt;
      if (this.dustTimer <= 0) {
        this.dustTimer = 0.1;
        this.game.spawnParticle({
          x: this.x - mx * 10 + rand(-6, 6), y: this.y + rand(-3, 3),
          vx: -mx * rand(20, 60) + rand(-20, 20), vy: -my * rand(20, 60) + rand(-20, 20),
          life: rand(0.25, 0.45), size: rand(3, 6),
          color: 'rgba(226,190,130,0.9)', kind: 'smoke', drag: 0.88, grow: 12
        });
      }
    } else {
      this.walkPhase = this.walkPhase * 0.9;
    }

    // --- прицел ---
    if (inp.aimAngle != null) {
      this.aim = inp.aimAngle;
    } else {
      const wm = this.game.mouseWorld();
      this.aim = Math.atan2(wm.y - this.y, wm.x - this.x);
    }

    // --- стрельба ---
    const canFire = this.fireT >= this.cfg.fireCd / (this.rateMul || 1) && this.ammo > 0;
    if (this.cfg.attack === 'stream') {
      // ВОЗДУХАН / ВЕТЕРОК: держи кнопку — поток не прекращается
      this.streamT -= dt;
      const gap = (this.cfg.streamGap || 0.16) / (this.rateMul || 1);
      if (inp.fire && this.ammo > 0) {
        if (this.streamT <= 0) {
          this.streamT = gap;
          this.shoot(this.cfg, 1, { stream: true });
        }
        this.streamAcc += dt;
        const perAmmo = this.cfg.ammoGap || 0.5;
        if (this.streamAcc >= perAmmo) {
          this.streamAcc -= perAmmo;
          this.ammo = Math.max(0, this.ammo - 1);
          if (this.ammo < this.cfg.ammoMax && this.reloadT === 0) this.reloadT = 0.0001;
        }
      } else {
        this.streamAcc = 0;
        this.streamT = Math.min(this.streamT, 0.05);
      }
    } else if (inp.fire && canFire) {
      this.shoot(this.cfg, 1);
    }
    if (inp.shotAngle != null) {
      this.aim = inp.shotAngle;
      inp.shotAngle = null;
      if (canFire) this.shoot(this.cfg, 1);
    }

    // --- супер ---
    if (inp.superQueued) {
      inp.superQueued = false;
      if (this.superCharge >= 100) {
        if (inp.superAngle != null) { this.aim = inp.superAngle; }
        inp.superAngle = null;
        this.doSuper();
      }
    }
  }

  doSuper() {
    this.superCharge = 0;
    if (this.game.addStat) this.game.addStat('supers', 1);
    const sc = this.superCfg || {};
    const kind = sc.kind || 'shot';
    this.startAttackAnim(kind, true);
    if (kind === 'shield') this.shieldUp(sc);
    else if (kind === 'upgrade') this.robotUpgrade();
    else if (kind === 'crack') this.groundCrack(sc);
    else if (kind === 'poison' || kind === 'vortex') this.throwHazard(sc, kind);
    else if (kind === 'quake') this.quakeSuper(sc);
    else if (kind === 'jump') this.jumpSuper(sc);
    else if (kind === 'laser') this.laserSuper(sc);
    else if (kind === 'tornado') this.tornadoSuper(sc);
    else if (kind === 'hook') this.shoot(sc, 1, { superShot: true, hook: true });
    else this.shoot(sc, 1, { superShot: true });
    this.game.addShake(20);
    this.game.superFlash();
    const accent = this.palette.accent || '#ffe14d';
    for (let i = 0; i < 26; i++) {
      const a = (i / 26) * TAU;
      this.game.spawnParticle({
        x: this.x + Math.cos(a) * 20, y: this.y + Math.sin(a) * 20,
        vx: Math.cos(a) * rand(180, 420), vy: Math.sin(a) * rand(180, 420),
        life: rand(0.3, 0.6), size: rand(4, 8),
        color: i % 2 ? accent : '#fff6b0', kind: 'dot', drag: 0.88
      });
    }
    this.game.spawnParticle({ x: this.x, y: this.y - 20, life: 0.45, size: 20, color: accent, kind: 'ring', line: 8 });
  }

  /* ---- ульта РОБОТА: прокачка до 3 уровня, каждый уровень = +1 лазер ---- */
  robotUpgrade() {
    const before = this.robotLvl || 1;
    this.robotLvl = clamp(before + 1, 1, 3);
    this.cfg.count = this.robotLvl;
    this.dmgMul = (this.baseDmgMul || 1) * (1 + 0.25 * (this.robotLvl - 1));
    if (this.robotLvl === before) {
      this.game.addText(this.x, this.y - 88, 'МАКС. УРОВЕНЬ', '#ffb03a', 22);
    } else {
      this.game.addText(this.x, this.y - 88, 'УРОВЕНЬ ' + this.robotLvl + ' · ЛАЗЕРЫ ' + this.robotLvl, '#ffb03a', 24);
    }
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * TAU;
      this.game.spawnParticle({
        x: this.x, y: this.y - 40,
        vx: Math.cos(a) * rand(90, 260), vy: Math.sin(a) * rand(90, 260) - 60,
        life: rand(0.3, 0.6), size: rand(3, 7), color: '#ffb03a', kind: 'dot', drag: 0.9
      });
    }
    this.game.spawnParticle({ x: this.x, y: this.y - 40, life: 0.5, size: 26, color: '#ffb03a', kind: 'ring', line: 8 });
  }

  /* ---- ульта АНОНИМУСА: щит ---- */
  shieldUp(sc) {
    this.shieldT = sc.time || 6;
    this.shieldPower = sc.power || 0.45;
    this.shieldMax = Math.round((sc.extraHp || 1200) * (1 + 0.05 * ((this.level || 1) - 1)));
    this.shieldHp = this.shieldMax;
    this.game.addText(this.x, this.y - 84, '+' + this.shieldMax + ' ЩИТ', '#7cf86b', 24);
    this.game.spawnParticle({ x: this.x, y: this.y - 36, life: 0.5, size: 30, color: '#7cf86b', kind: 'ring', line: 10 });
  }

  /* ---- ульта ЗЕВСА: трещина вдоль прицела ---- */
  groundCrack(sc) {
    const game = this.game;
    const steps = sc.steps || 6;
    const len = sc.stepLen || 90;
    const r = sc.radius || 90;
    const dmg = sc.dmg || 320;
    for (let i = 1; i <= steps; i++) {
      const px = this.x + Math.cos(this.aim) * len * i;
      const py = this.y + Math.sin(this.aim) * len * i;
      game.addDelayed(i * 0.06, () => {
        game.explosion(px, py, r, dmg, this.team, this, 120);
        game.spawnParticle({ x: px, y: py, life: 0.45, size: r * 0.55, color: '#ffd23f', kind: 'ring', line: 7 });
        for (let k = 0; k < 5; k++) {
          game.spawnParticle({
            x: px + rand(-18, 18), y: py + rand(-12, 12),
            vx: rand(-90, 90), vy: rand(-200, -60), life: rand(0.3, 0.6),
            size: rand(3, 6), color: '#c8a06a', kind: 'debris', drag: 0.92, grav: 700
          });
        }
      });
    }
  }

  /* ---- ульта ЗЕСУСА: землетрясение вокруг себя ---- */
  quakeSuper(sc) {
    const game = this.game;
    const r = sc.radius || 275;
    game.spawnHazard({
      type: 'quake', x: this.x, y: this.y, r,
      dmg: Math.round((sc.dmg || 430) * (this.dmgMul || 1)),
      life: sc.time || 5, interval: sc.interval || 1,
      team: this.team, owner: this, color: '#ffd23f'
    });
    game.addText(this.x, this.y - 120, 'ЗЕМЛЕТРЯСЕНИЕ!', '#ffd23f', 26);
    game.addShake(26);
    game.spawnParticle({ x: this.x, y: this.y, life: 0.6, size: r * 0.7, color: '#ffd23f', kind: 'ring', line: 12 });
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * TAU;
      game.spawnParticle({
        x: this.x + Math.cos(a) * 24, y: this.y + Math.sin(a) * 24,
        vx: Math.cos(a) * rand(150, 420), vy: Math.sin(a) * rand(150, 420) - 60,
        life: rand(0.35, 0.8), size: rand(5, 10), color: pick(['#c8a06a', '#e6cf9a', '#ffd23f']),
        kind: 'debris', drag: 0.9, grav: 620
      });
    }
  }

  /* ---- ульта ЖИРИТА: высокий прыжок через препятствия ---- */
  jumpSuper(sc) {
    const game = this.game;
    const map = game.map;
    const d = sc.dist || 360;
    let tx = clamp(this.x + Math.cos(this.aim) * d, this.radius + 8, map.w - this.radius - 8);
    let ty = clamp(this.y + Math.sin(this.aim) * d, this.radius + 8, map.h - this.radius - 8);
    // приземление не должно оказаться внутри стены
    for (let i = 0; i < 40 && map.circleHitsSolids(tx, ty, this.radius); i++) {
      const a = (i / 40) * TAU;
      const rad = 24 + i * 3;
      tx = clamp(this.x + Math.cos(this.aim) * d + Math.cos(a) * rad, this.radius + 8, map.w - this.radius - 8);
      ty = clamp(this.y + Math.sin(this.aim) * d + Math.sin(a) * rad, this.radius + 8, map.h - this.radius - 8);
    }
    this.jumping = true;
    this.jumpDur = sc.time || 0.8;
    this.jumpT = this.jumpDur;
    this.jumpFrom = { x: this.x, y: this.y };
    this.jumpTo = { x: tx, y: ty };
    this.jumpPeak = Math.max(120, dist(this.x, this.y, tx, ty) * 0.55);
    this.knockX = 0; this.knockY = 0;
    game.addText(this.x, this.y - 118, 'ПРЫЖОК!', '#9dff5e', 24);
    game.spawnParticle({ x: this.x, y: this.y, life: 0.4, size: 44, color: '#9dff5e', kind: 'ring', line: 8 });
  }

  updateJump(dt) {
    const game = this.game;
    this.jumpT -= dt;
    const k = clamp(1 - this.jumpT / this.jumpDur, 0, 1);
    this.x = lerp(this.jumpFrom.x, this.jumpTo.x, k);
    this.y = lerp(this.jumpFrom.y, this.jumpTo.y, k);
    this.jumpH = Math.sin(Math.PI * k) * this.jumpPeak;
    this.moving = false;
    if (Math.random() < dt * 34) {
      game.spawnParticle({
        x: this.x + rand(-12, 12), y: this.y - this.jumpH * 0.4,
        vx: rand(-30, 30), vy: rand(-20, 10), life: rand(0.2, 0.4),
        size: rand(3, 7), color: '#9dff5e', kind: 'dot', drag: 0.92
      });
    }
    if (this.jumpT <= 0) this.endJump();
  }

  endJump() {
    const game = this.game;
    const sc = this.superCfg || {};
    this.jumping = false;
    this.jumpH = 0;
    const r = sc.radius || 195;
    const dmg = Math.round((sc.dmg || 950) * (this.dmgMul || 1));
    this.x = this.jumpTo ? this.jumpTo.x : this.x;
    this.y = this.jumpTo ? this.jumpTo.y : this.y;
    game.explosion(this.x, this.y, r, dmg, this.team, this, 340);
    game.addShake(24);
    game.addText(this.x, this.y - 110, 'БАМ!', '#9dff5e', 30);
    game.spawnParticle({ x: this.x, y: this.y, life: 0.55, size: r * 0.62, color: '#9dff5e', kind: 'ring', line: 11 });
    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * TAU;
      game.spawnParticle({
        x: this.x + Math.cos(a) * 22, y: this.y + Math.sin(a) * 22,
        vx: Math.cos(a) * rand(140, 420), vy: Math.sin(a) * rand(140, 420) - 50,
        life: rand(0.3, 0.75), size: rand(5, 11),
        color: pick(['#9dff5e', '#e8ffd6', '#c8a06a']), kind: 'debris', drag: 0.9, grav: 560
      });
    }
  }

  /* ---- ульта РОБОТА06: лазер через всю карту ---- */
  laserSuper(sc) {
    const game = this.game;
    const map = game.map;
    const width = sc.width || 52;
    const dmg = Math.round((sc.dmg || 1600) * (this.dmgMul || 1));
    const a = this.aim;
    const ox = this.x, oy = this.y - 34;
    const len = Math.hypot(map.w, map.h) + 200;
    const ex = ox + Math.cos(a) * len, ey = oy + Math.sin(a) * len;

    // урон всем, кто оказался на линии луча
    const list = game.brawlers;
    for (let i = 0; i < list.length; i++) {
      const e = list[i];
      if (!e.alive || e.team === this.team) continue;
      const d = pointSegDist(e.x, e.y - 30, ox, oy, ex, ey);
      if (d > width * 0.5 + e.radius) continue;
      e.takeDamage(dmg, ox, oy, { knock: 220, angle: a, superShot: true, src: this });
      if (this.onDealDamage) this.onDealDamage({ superShot: true });
      game.spawnParticle({ x: e.x, y: e.y - 40, life: 0.4, size: 30, color: '#39ff88', kind: 'ring', line: 8 });
    }
    // ящики на линии тоже плавятся
    const t = map.tile;
    for (let r = 0; r < map.rows; r++) {
      for (let c = 0; c < map.cols; c++) {
        const cell = map.getCell(c, r);
        if (!cell || cell.type !== 'box') continue;
        const cx = cell.x + t / 2, cy = cell.y + t / 2 - 20;
        if (pointSegDist(cx, cy, ox, oy, ex, ey) > width * 0.5 + t * 0.4) continue;
        map.breakBox(cell, game);
      }
    }
    game.spawnLaser(ox, oy, a, len, width, sc.bulletColor || '#39ff88');
    game.addShake(26);
    game.addText(this.x, this.y - 120, 'ЛАЗЕР!', '#39ff88', 26);
  }

  /* ---- ульта ВЕТЕРКА: торнадо, бьющее по радиусу и возвращающееся ---- */
  tornadoSuper(sc) {
    const cfg = Object.assign({}, sc, { pierce: true, boomerang: true });
    this.shoot(cfg, 1, {
      superShot: true,
      form: 'tornado',
      aura: sc.radius || 112,
      auraDmg: Math.round((sc.dmg || 200) * (this.dmgMul || 1)),
      auraInterval: sc.interval || 0.22,
      auraColor: sc.bulletColor
    });
    this.game.addText(this.x, this.y - 118, 'ТОРНАДО!', sc.bulletColor || '#d8fbff', 24);
  }

  /* ---- ульта МИКРТА / ВОЗДУХАНА: облако яда или воронка в точку прицела ---- */
  throwHazard(sc, kind) {
    const game = this.game;
    const map = game.map;
    const d = Math.min(sc.range || 480, 520);
    let x = this.x + Math.cos(this.aim) * d;
    let y = this.y + Math.sin(this.aim) * d;
    x = clamp(x, 60, map.w - 60);
    y = clamp(y, 60, map.h - 60);
    const color = kind === 'poison' ? '#9dff5e' : '#a9ffcd';
    game.spawnHazard({
      type: kind, x, y, r: sc.radius || 150, dmg: sc.dmg || 100,
      life: sc.time || 5, interval: sc.interval || 0.5,
      team: this.team, owner: this, color
    });
    game.spawnParticle({ x, y, life: 0.5, size: 34, color, kind: 'ring', line: 9 });
  }

  /* ---- плавное подтягивание крюком ---- */
  pullTo(x, y) {
    const map = this.game.map;
    let tx = clamp(x, this.radius + 6, map.w - this.radius - 6);
    let ty = clamp(y, this.radius + 6, map.h - this.radius - 6);
    for (let i = 0; i < 32 && map.circleHitsSolids(tx, ty, this.radius); i++) {
      const a = (i / 32) * TAU;
      const rad = 26 + i * 2.5;
      tx = clamp(x + Math.cos(a) * rad, this.radius + 6, map.w - this.radius - 6);
      ty = clamp(y + Math.sin(a) * rad, this.radius + 6, map.h - this.radius - 6);
    }
    this.pulling = true;
    this.pullT = 0;
    this.pullDur = 0.16;
    this.pullFrom = { x: this.x, y: this.y };
    this.pullDest = { x: tx, y: ty };
    this.knockX = 0; this.knockY = 0;
    this.game.addText(this.x, this.y - 100, 'КРЮК!', '#ffd23f', 22);
  }

  updatePull(dt) {
    const game = this.game;
    this.pullT += dt;
    const k = clamp(this.pullT / this.pullDur, 0, 1);
    const ease = 1 - Math.pow(1 - k, 2);
    this.x = lerp(this.pullFrom.x, this.pullDest.x, ease);
    this.y = lerp(this.pullFrom.y, this.pullDest.y, ease);
    this.moving = true;
    this.walkPhase += dt * 16;
    if (Math.random() < dt * 50) {
      game.spawnParticle({
        x: this.x + rand(-12, 12), y: this.y - rand(0, 50),
        vx: rand(-50, 50), vy: rand(-60, 20), life: rand(0.2, 0.4),
        size: rand(3, 6), color: '#ffe9a0', kind: 'dot', drag: 0.9
      });
    }
    if (k >= 1) {
      this.pulling = false;
      this.moving = false;
      game.addShake(9);
      game.spawnParticle({ x: this.x, y: this.y, life: 0.4, size: 26, color: '#ffd23f', kind: 'ring', line: 7 });
    }
  }

  /* ---- телепорт (запасной вариант) ---- */
  teleportTo(x, y) {
    const map = this.game.map;
    let tx = clamp(x, this.radius + 6, map.w - this.radius - 6);
    let ty = clamp(y, this.radius + 6, map.h - this.radius - 6);
    for (let i = 0; i < 28 && map.circleHitsSolids(tx, ty, this.radius); i++) {
      const a = (i / 28) * TAU;
      const rad = 30 + i * 2;
      tx = clamp(x + Math.cos(a) * rad, this.radius + 6, map.w - this.radius - 6);
      ty = clamp(y + Math.sin(a) * rad, this.radius + 6, map.h - this.radius - 6);
    }
    const ox = this.x, oy = this.y;
    this.x = tx; this.y = ty;
    this.knockX = 0; this.knockY = 0;
    const game = this.game;
    for (let i = 0; i < 12; i++) {
      game.spawnParticle({
        x: ox + rand(-16, 16), y: oy - rand(0, 50), vx: rand(-40, 40), vy: rand(-90, 20),
        life: rand(0.25, 0.5), size: rand(3, 6), color: '#ffe9a0', kind: 'dot', drag: 0.9
      });
      game.spawnParticle({
        x: tx + rand(-16, 16), y: ty - rand(0, 50), vx: rand(-40, 40), vy: rand(-90, 20),
        life: rand(0.25, 0.5), size: rand(3, 6), color: '#ffe9a0', kind: 'dot', drag: 0.9
      });
    }
    game.spawnParticle({ x: tx, y: ty - 20, life: 0.4, size: 24, color: '#ffd23f', kind: 'ring', line: 7 });
    game.addShake(10);
  }

  onDealDamage(bullet) {
    if (bullet.superShot) return;
    this.addSuperCharge(this.def.charge || 7);
  }
}

