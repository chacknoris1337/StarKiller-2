'use strict';
/* ============================================================
   5. БАЗОВЫЙ КЛАСС БОЙЦА (общая логика и отрисовка)
   ============================================================ */
/* ============================================================
   СТИЛИ АНИМАЦИИ БОЙЦОВ
   freq — частота шагов, legAmp/bobAmp/sway — походка,
   armSwing — взмах рук при ходьбе, hunch — наклон корпуса,
   breathe — дыхание в покое, recoil — отдача руки при выстреле,
   spawn — фирменная атака в лобби при выборе бойца (atkKind),
   twoHand — двуручный хват оружия (опорная рука доводится к стволу)
   ============================================================ */
const ANIM_STYLE = {
  mike:   { freq: 0.95, legAmp: 0.85,  bobAmp: 0.9,  sway: 0.05, yawSway: 0.06, armSwing: 0.5,  hunch: 0.05,  breathe: 1.1, headBob: 0.05, recoil: 0.5,  twoHand: true, spawn: 'shotgun' },
  otto:   { freq: 1.28, legAmp: 0.65, bobAmp: 0.6, sway: 0.07, yawSway: 0.10, armSwing: 0.85, hunch: 0.12,  breathe: 0.8, headBob: 0.12, recoil: 0.4,  spawn: 'tumble' },
  anon:   { freq: 1.05, legAmp: 0.7,  bobAmp: 0.55, sway: 0.035, yawSway: 0.05, armSwing: 0.55, hunch: 0.2,   breathe: 0.6, headBob: 0.04, recoil: 0.35, spawn: 'lob' },
  zeus:   { freq: 0.9,  legAmp: 0.9, bobAmp: 0.9,  sway: 0.06, yawSway: 0.07, armSwing: 0.7,  hunch: 0.02,  breathe: 1.2, headBob: 0.03, recoil: 0.5,  spawn: 'quake' },
  mikrt:  { freq: 1.22, legAmp: 0.7, bobAmp: 0.8, sway: 0.10, yawSway: 0.12, armSwing: 0.6, hunch: 0.15,  breathe: 1.3, headBob: 0.08, recoil: 0.4,  spawn: 'melee' },
  elena:  { freq: 1.1,  legAmp: 0.8,  bobAmp: 0.75,  sway: 0.04, yawSway: 0.06, armSwing: 0.65, hunch: 0.04,  breathe: 0.9, headBob: 0.05, recoil: 0.35, spawn: 'shot' },
  robot:  { freq: 1.0,  legAmp: 0.75, bobAmp: 0.45, sway: 0.0,  yawSway: 0.0,  armSwing: 0.4, hunch: 0.0,   breathe: 0.4, headBob: 0.02, recoil: 0.3,  twoHand: true, robot: true, spawn: 'laser' },
  veter:  { freq: 1.16, legAmp: 0.7,  bobAmp: 1.1,  sway: 0.05, yawSway: 0.06, armSwing: 0.6, hunch: -0.02, breathe: 1.0, headBob: 0.07, recoil: 0.3,  spawn: 'tornado' },
  airman: { freq: 1.05, legAmp: 0.6, bobAmp: 0.5, sway: 0.03, yawSway: 0.05, armSwing: 0.55, hunch: 0.14,  breathe: 0.7, headBob: 0.05, recoil: 0.3,  spawn: 'vortex' }
};
const ANIM_DEFAULT = { freq: 1, legAmp: 0.75, bobAmp: 0.8, sway: 0.04, yawSway: 0.05, armSwing: 0.6, hunch: 0.08, breathe: 1, headBob: 0.04, recoil: 0.4, spawn: 'shot' };
function animStyleOf(look) { return ANIM_STYLE[look] || ANIM_DEFAULT; }

class Brawler {
  constructor(game, x, y, cfg, palette, name) {
    this.game = game;
    this.cfg = cfg;
    this.palette = palette;
    this.name = name || '';
    this.x = x; this.y = y;
    this.radius = cfg.radius;
    this.maxHp = cfg.hp;
    this.hp = cfg.hp;
    this.speed = cfg.speed;
    this.team = 1;
    this.alive = true;

    this.aim = Math.PI / 2;
    this.walkPhase = Math.random() * TAU;
    this.bobOffset = Math.random() * TAU;
    this.moving = false;

    this.hitFlash = 0;
    this.lastHit = 99;
    this.lastShot = 99;
    this.ammo = cfg.ammoMax;
    this.reloadT = 0;
    this.fireT = 0;
    this.atkT = 9;          // время с начала анимации атаки
    this.atkKind = 'shot';
    this.atkDur = 0.3;
    this.atkSuper = false;
    this.superCharge = 0;
    this.knockX = 0;
    this.knockY = 0;
    this.inBush = false;
    this.regenTextT = 0;
    this.scale = 1;
    this.hat = null;
    this.look = 'otto';
    this.shieldT = 0;
    this.shieldPower = 1;
    this.shieldHp = 0;      // доп. здоровье щита АМОНИМУСА
    this.shieldMax = 0;
    this.robotLvl = 1;
    this.jumping = false;   // прыжок ЖИРИТА
    this.jumpT = 0;
    this.jumpDur = 0;
    this.jumpH = 0;
    this.streamT = 0;       // таймер потока ВОЗДУХАНА / ВЕТЕРКА
    this.streamAcc = 0;
    this.pulling = false;   // подтягивание крюком ЕЛЕНЫ
    this.pullT = 0;
    this.pullDur = 0;
  }

  get hpPct() { return clamp(this.hp / this.maxHp, 0, 1); }

  /* --- перемещение с учётом столкновений (раздельно по осям = скольжение) --- */
  moveBy(dx, dy) {
    const map = this.game.map;
    if (dx !== 0) {
      if (!map.circleHitsSolids(this.x + dx, this.y, this.radius)) this.x += dx;
      else if (!map.circleHitsSolids(this.x + dx * 0.35, this.y, this.radius)) this.x += dx * 0.35;
    }
    if (dy !== 0) {
      if (!map.circleHitsSolids(this.x, this.y + dy, this.radius)) this.y += dy;
      else if (!map.circleHitsSolids(this.x, this.y + dy * 0.35, this.radius)) this.y += dy * 0.35;
    }
    this.x = clamp(this.x, this.radius, map.w - this.radius);
    this.y = clamp(this.y, this.radius, map.h - this.radius);
  }

  /* --- общие таймеры --- */
  tick(dt) {
    if (this.shieldT > 0) {
      this.shieldT = Math.max(0, this.shieldT - dt);
      if (this.shieldT === 0) { this.shieldPower = 1; this.shieldHp = 0; this.shieldMax = 0; }
    }
    this.hitFlash = Math.max(0, this.hitFlash - dt);
    this.lastHit += dt;
    this.lastShot += dt;
    this.fireT += dt;
    this.inBush = this.game.map.isBushAt(this.x, this.y);

    // перезарядка патронов
    if (this.ammo < this.cfg.ammoMax) {
      this.reloadT += dt;
      if (this.reloadT >= this.cfg.reload) {
        this.reloadT -= this.cfg.reload;
        this.ammo++;
      }
    } else {
      this.reloadT = 0;
    }

    // отталкивание
    if (Math.abs(this.knockX) > 1 || Math.abs(this.knockY) > 1) {
      this.moveBy(this.knockX * dt, this.knockY * dt);
      const d = Math.pow(0.0025, dt);
      this.knockX *= d; this.knockY *= d;
    } else { this.knockX = 0; this.knockY = 0; }

    // регенерация
    if (this.alive && this.lastHit > CFG.REGEN.delay && this.lastShot > CFG.REGEN.delay && this.hp < this.maxHp) {
      this.hp = Math.min(this.maxHp, this.hp + CFG.REGEN.rate * dt);
      this.regenTextT -= dt;
      if (this.regenTextT <= 0) {
        this.regenTextT = 0.35;
        this.game.addText(this.x + rand(-14, 14), this.y - 70, '+' + Math.round(CFG.REGEN.rate * 0.35), '#6cf06c', 17);
        this.game.spawnParticle({
          x: this.x + rand(-16, 16), y: this.y - rand(0, 40),
          vx: rand(-14, 14), vy: -50, life: 0.7, size: 3.2,
          color: '#8dff8d', kind: 'dot', drag: 0.94
        });
      }
    }
  }

  /* старт анимации атаки: поза в drawAt строится по atkKind/atkT */
  startAttackAnim(kind, superShot) {
    this.atkKind = kind || 'shot';
    this.atkSuper = !!superShot;
    this.atkT = 0;
    const durs = {
      melee: 0.36, lob: 0.42, tumble: 0.4, tumbleHoming: 0.42, shotgun: 0.28,
      burst: 0.34, stream: 0.24, shot: 0.26, hook: 0.4, laser: 0.45, quake: 0.5,
      jump: 0.45, shield: 0.5, tornado: 0.45, vortex: 0.5, poison: 0.42, crack: 0.45, upgrade: 0.4
    };
    this.atkDur = (durs[this.atkKind] || 0.3) * (superShot ? 1.25 : 1);
    this.fireAnim = 1;
    // сетевой матч: анимация выстрела/супера уходит сопернику
    if (this.game && this.game.netMatch && this === this.game.player) Net.sendFireAnim(this.atkKind, this.atkSuper);
  }

  /* --- атака: у каждого бойца своя механика --- */
  shoot(cfg, spreadMul, opts) {
    opts = opts || {};
    this.startAttackAnim(opts.superShot ? (cfg.kind || 'shot') : cfg.attack, !!opts.superShot);
    const atk = cfg.attack;
    if (atk === 'melee') return this.meleeAttack(cfg, opts);
    if (atk === 'lob') return this.lobAttack(cfg, opts);
    if (atk === 'burst' && !opts.burstShot) return this.burstAttack(cfg, spreadMul, opts);
    return this.fireProjectile(cfg, spreadMul, opts);
  }

  /* --- веер снарядов (обычный выстрел любого дальнобойного бойца) --- */
  fireProjectile(cfg, spreadMul, opts) {
    opts = opts || {};
    const n = Math.max(1, cfg.count || 1);
    const jit = cfg.inaccuracy || 0.02;
    const base = this.aim + rand(-jit, jit);
    const muzzle = 30;
    const mx = this.x + Math.cos(base) * muzzle;
    const my = this.y + Math.sin(base) * muzzle;
    const dmgMul = opts.dmgMul || this.dmgMul || 1;
    const spread = (cfg.spread || 0) * (spreadMul === undefined ? 1 : spreadMul);
    for (let i = 0; i < n; i++) {
      const t = n === 1 ? 0 : (i / (n - 1) - 0.5);
      const a = base + t * spread;
      const bopts = Object.assign({}, opts, {
        dmgMul: dmgMul,
        superShot: !!opts.superShot,
        form: opts.form || cfg.form || this.look,
        homing: opts.homing || cfg.homing || 0,
        aura: opts.aura || cfg.aura || 0,
        auraDmg: opts.auraDmg || cfg.auraDmg || 0,
        auraInterval: opts.auraInterval || cfg.auraInterval || 0.22,
        auraColor: opts.auraColor || cfg.bulletColor
      });
      this.game.bullets.push(new Bullet(this.game, mx, my, a, cfg, this, bopts));
    }
    // вспышка дула + отдача модели
    this.fireAnim = 1;
    this.game.muzzleFlash(mx, my, base, cfg.bulletColor, opts.superShot ? 1.6 : 1);
    this.lastShot = 0;
    this.fireT = 0;
    if (!opts.superShot && !opts.freeAmmo && !opts.stream) {
      this.ammo--;
      if (this.ammo < this.cfg.ammoMax && this.reloadT === 0) this.reloadT = 0.0001;
    }
    // отдача
    const kb = opts.superShot ? 90 : 26;
    this.knockX -= Math.cos(base) * kb;
    this.knockY -= Math.sin(base) * kb;
    return true;
  }

  /* --- ближний бой: конус удара, ящики вдребезги --- */
  meleeAttack(cfg, opts) {
    opts = opts || {};
    this.fireAnim = 1;
    const game = this.game;
    const map = game.map;
    const range = (cfg.range || 145) * (this.reachMul || 1);
    const half = (cfg.meleeArc || cfg.spread || 1.1) / 2;
    const dmg = (cfg.dmg || 400) * (opts.dmgMul || this.dmgMul || 1);
    const knock = cfg.knock || 200;
    let hits = 0;

    if (!opts.visualOnly) { // визуальный удар сетевого соперника — без урона и сломанных ящиков
    const list = game.brawlers;
    for (let i = 0; i < list.length; i++) {
      const e = list[i];
      if (!e.alive || e === this || e.team === this.team) continue;
      const d = dist(this.x, this.y, e.x, e.y);
      if (d > range + e.radius) continue;
      const ang = Math.atan2(e.y - this.y, e.x - this.x);
      if (Math.abs(angleDiff(this.aim, ang)) > half) continue;
      e.takeDamage(dmg, this.x, this.y, { knock, angle: ang, superShot: !!opts.superShot, src: this });
      if (this.onDealDamage) this.onDealDamage({ superShot: !!opts.superShot });
      hits++;
    }

    // ящики в зоне удара тоже страдают
    const t = map.tile;
    const c0 = Math.floor((this.x - range) / t), c1 = Math.floor((this.x + range) / t);
    const r0 = Math.floor((this.y - range) / t), r1 = Math.floor((this.y + range) / t);
    for (let r = r0; r <= r1; r++) {
      for (let c = c0; c <= c1; c++) {
        const cell = map.getCell(c, r);
        if (!cell || cell.type !== 'box') continue;
        const cx = cell.x + t / 2, cy = cell.y + t / 2;
        if (dist(this.x, this.y, cx, cy) > range + t * 0.45) continue;
        const ang = Math.atan2(cy - this.y, cx - this.x);
        if (Math.abs(angleDiff(this.aim, ang)) > half + 0.3) continue;
        map.breakBox(cell, game);
      }
    }

    } // /visualOnly
    game.spawnMeleeArc(this.x, this.y - 36, this.aim, range, half, cfg.bulletColor || '#ffd23f', hits > 0);
    game.addShake(hits ? 9 : 3.5);
    if (hits) game.addText(this.x + Math.cos(this.aim) * 26, this.y - 96, 'ХРЯСЬ!', cfg.bulletColor || '#ffd23f', 22);
    this.lastShot = 0;
    this.fireT = 0;
    if (!opts.superShot) {
      this.ammo--;
      if (this.ammo < this.cfg.ammoMax && this.reloadT === 0) this.reloadT = 0.0001;
    }
    this.knockX -= Math.cos(this.aim) * 46;
    this.knockY -= Math.sin(this.aim) * 46;
    return true;
  }

  /* --- ноутбук по дуге: перелетает препятствия и падает в точку прицела --- */
  lobAttack(cfg, opts) {
    this.fireAnim = 1;
    opts = opts || {};
    const game = this.game;
    const map = game.map;
    let d = Math.min(cfg.range || 520, 900);
    // если в конусе прицела есть враг — роняем ноутбук прямо на него
    let bestD = 1e9;
    const list = game.brawlers;
    for (let i = 0; i < list.length; i++) {
      const e = list[i];
      if (!e.alive || e.team === this.team) continue;
      const dd = dist(this.x, this.y, e.x, e.y);
      if (dd < 90 || dd > d) continue;
      const ea = Math.atan2(e.y - this.y, e.x - this.x);
      if (Math.abs(angleDiff(this.aim, ea)) > 0.45) continue;
      if (dd < bestD) bestD = dd;
    }
    if (bestD < 1e9) d = Math.max(120, bestD);
    const tx = clamp(this.x + Math.cos(this.aim) * d, 46, map.w - 46);
    const ty = clamp(this.y + Math.sin(this.aim) * d, 46, map.h - 46);
    const bopts = {
      dmgMul: opts.dmgMul || this.dmgMul || 1,
      superShot: !!opts.superShot,
      visualOnly: !!opts.visualOnly,
      form: opts.form || 'anon',
      lob: true, tx, ty,
      lobH: cfg.lobH || 130,
      lobDur: clamp(d / (cfg.bulletSpeed || 700), 0.35, 1.15)
    };
    game.bullets.push(new Bullet(game, this.x + Math.cos(this.aim) * 26, this.y - 42, this.aim, cfg, this, bopts));
    game.muzzleFlash(this.x + Math.cos(this.aim) * 22, this.y - 42, this.aim, cfg.bulletColor, 1);
    this.lastShot = 0;
    this.fireT = 0;
    if (!opts.superShot) {
      this.ammo--;
      if (this.ammo < this.cfg.ammoMax && this.reloadT === 0) this.reloadT = 0.0001;
    }
    this.knockX -= Math.cos(this.aim) * 20;
    this.knockY -= Math.sin(this.aim) * 20;
    return true;
  }

  /* --- очередь: несколько пуль подряд, патрон тратится один --- */
  burstAttack(cfg, spreadMul, opts) {
    this.fireAnim = 1;
    opts = opts || {};
    const n = Math.max(2, cfg.burst || 3);
    const gap = cfg.burstGap || 0.07;
    this.fireProjectile(cfg, spreadMul, opts);
    for (let i = 1; i < n; i++) {
      this.game.addDelayed(gap * i, () => {
        if (!this.alive || this.jumping) return;
        this.fireProjectile(cfg, spreadMul, Object.assign({}, opts, { burstShot: true, freeAmmo: true }));
      });
    }
    return true;
  }

  /* --- урон --- */
  takeDamage(dmg, sx, sy, opts) {
    if (!this.alive) return;
    opts = opts || {};
    // сетевой матч: урон по прокси соперника начисляет стрелок —
    // локально не применяем, шлём пакет hit жертве
    if (this.isRemoteProxy && this.game.netMatch) {
      this.lastKiller = opts.src || this.lastKiller;
      Net.sendHit(this.slot, dmg, opts);
      return;
    }
    // доп. здоровье щита АМОНИМУСА принимает урон первым
    if (this.shieldHp > 0) {
      const absorb = Math.min(this.shieldHp, dmg);
      this.shieldHp -= absorb;
      dmg -= absorb;
      this.game.spawnParticle({
        x: this.x + rand(-22, 22), y: this.y - 46 + rand(-16, 16), life: 0.3,
        size: 8, color: '#7cf86b', kind: 'ring', line: 4
      });
      if (this.shieldHp <= 0) {
        this.shieldHp = 0;
        this.game.addText(this.x, this.y - 104, 'ЩИТ ПАЛ', '#7cf86b', 20);
      }
      if (dmg <= 0.5) {
        this.hitFlash = 0.06;
        return;
      }
    }
    if (this.shieldT > 0) {
      dmg *= this.shieldPower;
      if (this.game.spawnParticle) {
        this.game.spawnParticle({
          x: this.x + rand(-14, 14), y: this.y - 40 + rand(-10, 10), life: 0.25,
          size: 6, color: '#7cf86b', kind: 'ring', line: 3
        });
      }
    }
    const real = Math.round(dmg);
    if (opts.src) this.lastKiller = opts.src;
    if (opts.src && this.game.player && opts.src === this.game.player && this.team !== 0) {
      this.game.dmgDealt = (this.game.dmgDealt || 0) + Math.min(real, Math.max(0, Math.round(this.hp)));
    }
    this.hp -= dmg;
    this.hitFlash = 0.1;
    this.lastHit = 0;

    this.game.addText(this.x + rand(-16, 16), this.y - 64, '-' + real,
      this.team === 0 ? '#ff5252' : '#ffe14d', opts.superShot ? 34 : 26);

    // брызги
    const ang = Math.atan2(this.y - sy, this.x - sx);
    for (let i = 0; i < (opts.superShot ? 10 : 5); i++) {
      this.game.spawnParticle({
        x: this.x, y: this.y - 40,
        vx: Math.cos(ang + rand(-0.9, 0.9)) * rand(60, 240),
        vy: Math.sin(ang + rand(-0.9, 0.9)) * rand(60, 240) - 60,
        life: rand(0.25, 0.5), size: rand(2.5, 5),
        color: '#fff3b0', kind: 'dot', drag: 0.9, grav: 420
      });
    }

    if (opts.knock) {
      this.knockX += Math.cos(opts.angle) * opts.knock;
      this.knockY += Math.sin(opts.angle) * opts.knock;
    }

    const nearPlayer = this.game.player && this.game.player.alive
      && dist(this.x, this.y, this.game.player.x, this.game.player.y) < 520;
    this.game.addShake(this.team === 0 ? 13 : (nearPlayer ? 2.5 : 0));

    if (this.hp <= 0) {
      this.hp = 0;
      this.die();
    }
  }

  die() {
    if (!this.alive) return;
    this.alive = false;
    if (this.game.netMatch && this === this.game.player) Net.sendDead(); // соперник узнает о победе
    this.game.onBrawlerDeath(this);
  }

  addSuperCharge(v) {
    if (this.superCharge >= 100) return;
    this.superCharge = clamp(this.superCharge + v, 0, 100);
  }

  /* ===================== ОТРИСОВКА ===================== */
  drawAt(ctx, x, y, s, time, drawHud, lodOverride) {
    const pal = this.palette;
    const flash = this.hitFlash > 0;
    const F = (c) => (flash ? '#ffffff' : c);
    // стиль анимации этого бойца: своя походка, дыхание и отдача
    const stA = animStyleOf(this.look);
    let phA = this.walkPhase * (stA.freq || 1);
    if (stA.robot) phA = Math.round(phA / (Math.PI / 4)) * (Math.PI / 4); // робот шагает рывками
    const wAmpPrev = (this.walkAmp === undefined) ? (this.moving ? 1 : 0) : this.walkAmp;
    const bob = this.moving
      ? Math.abs(Math.sin(phA)) * 6.2 * stA.bobAmp * wAmpPrev + (1 - wAmpPrev) * Math.sin(time * 2.6 + this.bobOffset) * 1.6
      : Math.sin(time * 2.6 + this.bobOffset) * 1.6 * (0.6 + 0.4 * stA.breathe);
    const lean = this.moving
      ? Math.sin(phA) * stA.sway * wAmpPrev
      : Math.sin(time * 1.3 + this.bobOffset) * stA.sway * 0.45;
    const walkYaw = Math.sin(phA) * (stA.yawSway || 0) * wAmpPrev;
    // squash-and-stretch от атаки (присед перед ударом / отдача)
    const atkSqOn = (this.atkT !== undefined && this.atkT < (this.atkDur || 0.3));
    const atkSq = atkSqOn ? Math.sin(Math.PI * clamp(this.atkT / (this.atkDur || 0.3), 0, 1)) : 0;
    const sqMul = (this.atkKind === 'melee' || this.atkKind === 'quake' || this.atkKind === 'lob' || this.atkKind === 'tumble') ? 1 : 0.45;
    const squash = atkSq * 0.032 * sqMul * (this.atkSuper ? 1.4 : 1);

    ctx.save();
    ctx.translate(x, y);
    ctx.scale(s * this.scale * (1 + squash), s * this.scale * (1 - squash * 0.85));

    // тень
    ctx.fillStyle = 'rgba(30,16,6,0.26)';
    ctx.beginPath();
    ctx.ellipse(0, 0, 25, 11, 0, 0, TAU);
    ctx.fill();

    // кольцо под ногами + стрелка направления + супер-кольцо
    this.drawRing(ctx, time);

    ctx.translate(0, -bob);
    ctx.save();
    ctx.rotate(lean);

    // ---- трёхмерная модель бойца ----
    const model = MODELS3D.get(this.look, pal);
    const aimYaw = this.aim + Math.PI / 2;
    const fixed = (this.yaw3d !== null && this.yaw3d !== undefined);
    let yaw = aimYaw;
    let hy = 0;
    if (fixed) {
      yaw = this.yaw3d;
      this.bodyYaw3d = yaw;
    } else {
      // корпус доворачивается плавно, голова и оружие смотрят точно в прицел
      const prev = (this.bodyYaw3d === undefined) ? aimYaw : this.bodyYaw3d;
      const now = time || 0;
      const dt = Math.min(0.06, Math.max(0, now - (this._yawT === undefined ? now : this._yawT)));
      this._yawT = now;
      const yawSpeed = this.moving ? 14 : 24; // корпус поворачивается за курсором (на месте — почти сразу)
      yaw = angleLerp(prev, aimYaw, 1 - Math.exp(-yawSpeed * dt));
      this.bodyYaw3d = yaw;
      hy = clamp(angleDiff(yaw, aimYaw), -0.7, 0.7);
    }
    let pitch = (this.pitch3d === undefined) ? 0.2 : this.pitch3d;

    // ---- процедурная анимация: походка бойца, дыхание, прыжок, атака ----
    const animNow = time || 0;
    const adt = Math.min(0.06, Math.max(0, animNow - (this._animT === undefined ? animNow : this._animT)));
    this._animT = animNow;
    const kSm = Math.min(1, adt * 12);
    const wantWalk = this.moving ? 1 : 0;
    this.walkAmp = (this.walkAmp === undefined) ? wantWalk
      : this.walkAmp + (wantWalk - this.walkAmp) * kSm;
    if (this.fireAnim === undefined) this.fireAnim = 0;
    this.fireAnim = Math.max(0, this.fireAnim - adt * 4.5);
    if (this.atkT === undefined) this.atkT = 9;
    this.atkT += adt;
    const air = clamp((this.jumpH || 0) / 70, 0, 1);             // поджатие в прыжке
    const fire = this.fireAnim;
    const breathe = this.moving ? 0 : Math.sin(animNow * 2.6 + this.bobOffset) * 0.05 * stA.breathe;
    // пока оружие перезаряжается (нет патронов) рука опущена
    const noAmmoWant = (this.ammo <= 0 && this.alive) ? 1 : 0;
    this.reloadAmp = (this.reloadAmp === undefined ? 0 : this.reloadAmp)
      + (noAmmoWant - (this.reloadAmp || 0)) * kSm;
    const swBase = Math.sin(phA);

    /* ---- поза атаки: у каждого типа своя хореография ----
       wind — замах (рука уходит назад), strike — резкий удар вперёд,
       fire — короткий импульс отдачи от самого выстрела */
    const atkDur = this.atkDur || 0.3;
    const atkOn = this.atkT < atkDur;
    const ak = atkOn ? clamp(this.atkT / atkDur, 0, 1) : 1;
    const atkMul = this.atkSuper ? 1.45 : 1;
    const strike = atkOn ? Math.sin(Math.PI * Math.min(1, ak * 1.3)) : 0;
    const wind = atkOn ? Math.sin(Math.PI * Math.min(1, ak * 2.4)) : 0;
    let atkArmR = 0, atkArmL = 0, atkYawL = 0, atkYawR = 0;
    let atkTwist = 0, atkCrouch = 0, atkHead = 0, atkPitch = 0;
    switch (this.atkKind || 'shot') {
      case 'melee': // короткий удар с замахом, без размахивания через голову
        atkArmR = (0.55 * wind - 0.95 * strike) * atkMul; atkArmL = -0.35 * strike;
        atkTwist = 0.22 * wind - 0.18 * strike; atkCrouch = 0.35 * strike;
        atkHead = 0.18 * strike; atkPitch = 0.14 * strike;
        break;
      case 'lob': case 'tumble': case 'tumbleHoming': case 'poison': case 'crack': // аккуратный бросок сверху
        atkArmR = (0.7 * wind - 1.05 * strike) * atkMul; atkArmL = 0.3 * wind - 0.2 * strike;
        atkTwist = 0.25 * wind - 0.18 * strike; atkCrouch = 0.25 * strike;
        atkHead = -0.08 * strike; atkPitch = 0.1 * strike;
        break;
      case 'hook': // рывок крюком из короткого замаха
        atkArmR = (0.55 * wind - 0.9 * strike) * atkMul; atkArmL = -0.3 * strike;
        atkTwist = 0.2 * wind; atkCrouch = 0.25 * strike; atkHead = 0.1 * strike;
        break;
      case 'shotgun': // дробовик в обеих руках: короткая отдача, помпа — в grp ниже
        atkArmR = 0.38 * fire * atkMul; atkArmL = -0.25 * fire;
        atkCrouch = 0.3 * fire; atkHead = -0.1 * fire; atkPitch = -0.05 * fire;
        break;
      case 'shot': // револьвер: лёгкий подброс кисти, ствол остаётся на цели
        atkArmR = 0.3 * fire * atkMul; atkArmL = -0.2 * fire;
        atkCrouch = 0.15 * fire; atkHead = -0.08 * fire;
        break;
      case 'burst': // очередь: короткие импульсы, у робота — мелкая дрожь головы
        atkArmR = 0.22 * fire; atkHead = -0.05 * fire;
        if (stA.robot) atkHead += Math.sin(animNow * 63) * 0.015 * fire;
        break;
      case 'stream': // поток воздуха: обе руки вперёд, слегка дрожат
        atkArmR = -0.55 * fire + Math.sin(animNow * 44 + this.bobOffset) * 0.05 * fire;
        atkArmL = -0.55 * fire; atkYawL = 0.25 * fire;
        atkCrouch = 0.15 * fire; atkPitch = 0.08 * fire;
        break;
      case 'laser': // робот целится обеими руками вперёд
        atkArmR = -0.85 * strike * atkMul; atkArmL = -0.85 * strike * atkMul;
        atkYawL = 0.25 * strike; atkYawR = -0.25 * strike;
        atkCrouch = 0.2 * strike; atkHead = 0.08 * strike;
        break;
      case 'quake': // обе руки в пол — землетрясение
        atkArmR = -0.85 * strike * atkMul; atkArmL = -0.85 * strike * atkMul;
        atkCrouch = 0.6 * strike; atkPitch = 0.2 * strike; atkHead = 0.25 * strike;
        break;
      case 'shield': // руки вперёд в защитную стойку
        atkArmR = -1.1 * strike; atkArmL = -1.1 * strike;
        atkHead = 0.3 * strike; atkCrouch = 0.2 * strike;
        break;
      case 'jump': // присед в замахе — и тело вверх
        atkArmR = -1.0 * strike; atkArmL = -0.9 * strike;
        atkCrouch = -0.2 * wind + 0.3 * strike;
        break;
      case 'tornado': // закрутка торнадо: корпус разворачивается, руки в стороны
        atkTwist = 0.7 * strike; atkYawL = 0.7 * strike; atkYawR = -0.7 * strike;
        atkArmR = -0.45 * strike; atkArmL = -0.45 * strike; atkCrouch = 0.15 * strike;
        break;
      case 'vortex': // воронка: руки собраны перед собой, тянут врагов
        atkArmR = -0.7 * strike; atkArmL = -0.7 * strike;
        atkYawL = -0.3 * strike; atkYawR = 0.3 * strike;
        atkCrouch = 0.3 * strike; atkPitch = 0.12 * strike; atkHead = 0.15 * strike;
        break;
      default: // прочая стрельба: короткая отдача
        atkArmR = 0.3 * fire * atkMul;
    }
    /* Двуручный хват (Майк с дробовиком, Робот с очередью):
       левая рука доводится к стволу через roll, обе руки «ведут» оружие
       и не машут при ходьбе; у дробовика после выстрела — помпа. */
    let gripRollL = 0, gripRollR = 0, gripPitchL = null, gripPitchR = null;
    if (stA.twoHand && this.alive) {
      const pump = (this.atkKind === 'shotgun' && atkOn) ? Math.sin(Math.PI * clamp((ak - 0.3) / 0.55, 0, 1)) : 0;
      gripPitchL = -0.62 - 0.22 * pump + atkArmL * 0.4 + this.reloadAmp * 0.5 + swBase * this.walkAmp * 0.22;
      gripRollL = 1.02 + Math.sin(phA) * this.walkAmp * 0.09;
      gripRollR = -0.3 - Math.sin(phA) * this.walkAmp * 0.08;
      gripPitchR = -0.38 + atkArmR + breathe + this.reloadAmp * 0.55 + air * 0.2 + swBase * this.walkAmp * 0.18;
    } else if (this.atkKind === 'stream' && fire > 0.05) {
      gripRollL = 0.45; gripRollR = -0.18;
    }
    // при атаке шаг замирает (боец упирается ногами), корпус скручивается за ударом
    const brace = atkOn ? (1 - 0.45 * Math.max(strike, fire)) : 1;
    const sw = swBase * this.walkAmp * stA.legAmp * brace;
    yaw += walkYaw * brace + atkTwist;
    hy = clamp(hy - atkTwist * 0.6, -0.9, 0.9); // голова остаётся на цели, крутится только корпус
    pitch += (stA.hunch || 0) * this.walkAmp + atkPitch;

    const grp = {
      head: { yaw: hy, pitch: breathe * 0.5 + swBase * this.walkAmp * (stA.headBob || 0) + atkHead, pivot: model.head }
    };
    if (model.legL) {
      grp.legL = { pitch: -sw * 1.0 - air * 0.62, pivot: model.legL };
      grp.legR = { pitch: sw * 1.0 - air * 0.62, pivot: model.legR };
    }
    if (model.armL) {
      grp.armL = {
        yaw: hy * 0.55 + atkYawL,
        pitch: (gripPitchL !== null) ? gripPitchL : (-sw * 0.85 * stA.armSwing + air * 0.35 + atkArmL + breathe * 1.1),
        roll: gripRollL, pivot: model.armL
      };
    }
    if (model.armR) {
      // правая рука держит оружие: отдача короткая, без патронов рука опускается
      grp.armR = {
        yaw: hy + atkYawR,
        pitch: (gripPitchR !== null) ? gripPitchR : (sw * 0.55 * stA.armSwing + air * 0.3 - fire * 0.45 * stA.recoil + atkArmR + breathe + this.reloadAmp * 0.55),
        roll: gripRollR, pivot: model.armR
      };
    }
    ctx.translate(0, atkCrouch * 5); // присед в момент удара
    M3.draw(ctx, model, {
      scale: 1, yaw: yaw, pitch: pitch, flash: flash, twoPass: !drawHud,
      lod: lodOverride !== undefined ? lodOverride : (drawHud ? 1 : 0), grp: grp
    });

    ctx.restore(); // lean

    // щит АМОНИМУСА: светящийся пузырь + остаток доп. здоровья
    if (this.shieldHp > 0) {
      const k = clamp(this.shieldHp / (this.shieldMax || 1), 0, 1);
      const pulse = 1 + Math.sin(time * 8) * 0.03;
      ctx.save();
      ctx.globalAlpha = 0.16 + 0.1 * k;
      ctx.fillStyle = '#7cf86b';
      ctx.beginPath();
      ctx.ellipse(0, -46, 44 * pulse, 58 * pulse, 0, 0, TAU);
      ctx.fill();
      ctx.globalAlpha = 0.55 + 0.35 * k;
      ctx.strokeStyle = '#c8ff9a';
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.ellipse(0, -46, 44 * pulse, 58 * pulse, 0, 0, TAU);
      ctx.stroke();
      ctx.globalAlpha = 1;
      ctx.restore();
    }

    ctx.restore(); // translate/scale

    if (drawHud) this.drawHud(ctx, x, y, s, flash);
  }

  drawHat(ctx, pal, F) {
    const h = this.hat;
    ctx.lineWidth = 3;
    ctx.strokeStyle = INK;
    if (h === 'sheriff') {
      ctx.fillStyle = F('#e3a63c');
      rr(ctx, -11, -96, 22, 20, 8); ctx.fill(); ctx.stroke();
      ctx.fillStyle = F('#b3701f');
      rr(ctx, -12, -84, 24, 7, 3); ctx.fill(); ctx.stroke();
      ctx.fillStyle = F('#f0b64a');
      ctx.beginPath();
      ctx.ellipse(0, -76, 27, 8.5, 0, 0, TAU);
      ctx.fill(); ctx.stroke();
    } else if (h === 'cap') {
      ctx.fillStyle = F(pal.body);
      ctx.beginPath();
      ctx.ellipse(0, -80, 19, 15, 0, Math.PI, TAU);
      ctx.closePath();
      ctx.fill(); ctx.stroke();
      ctx.fillStyle = F(pal.bodyDark);
      rr(ctx, 5, -80, 23, 8, 4); ctx.fill(); ctx.stroke();
      ctx.fillStyle = F(pal.accent);
      circle(ctx, 0, -94, 4); ctx.fill(); ctx.stroke();
    } else if (h === 'spiky') {
      ctx.fillStyle = F(pal.accent);
      for (let i = -1; i <= 1; i++) {
        ctx.beginPath();
        ctx.moveTo(i * 11 - 6, -78);
        ctx.lineTo(i * 11, -101);
        ctx.lineTo(i * 11 + 6, -78);
        ctx.closePath();
        ctx.fill(); ctx.stroke();
      }
    } else if (h === 'bandana') {
      ctx.fillStyle = F('#e2483c');
      rr(ctx, -19, -86, 38, 11, 5); ctx.fill(); ctx.stroke();
      ctx.fillStyle = F('#c0342a');
      circle(ctx, -19, -81, 6); ctx.fill(); ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-22, -77); ctx.lineTo(-35, -69); ctx.lineTo(-30, -60); ctx.lineTo(-20, -70);
      ctx.closePath(); ctx.fill(); ctx.stroke();
    }
  }

  drawGun(ctx, pal, F) {
    ctx.save();
    ctx.translate(0, -36);
    ctx.rotate(this.aim);
    if (Math.cos(this.aim) < 0) ctx.scale(1, -1);
    // кисть руки
    ctx.fillStyle = F(pal.skin);
    circle(ctx, 1, 5, 6.5); ctx.fill();
    ctx.lineWidth = 2.5; ctx.strokeStyle = INK; ctx.stroke();
    // рукоять
    ctx.fillStyle = F(pal.gun);
    rr(ctx, -4, 2, 16, 10, 4); ctx.fill();
    ctx.lineWidth = 2.5; ctx.strokeStyle = INK; ctx.stroke();
    // ствол
    ctx.fillStyle = F(pal.gun);
    rr(ctx, 2, -7, 30, 13, 5); ctx.fill();
    ctx.lineWidth = 3; ctx.strokeStyle = INK; ctx.stroke();
    // акцент
    ctx.fillStyle = F(pal.gunAccent);
    rr(ctx, 8, -4, 9, 6, 3); ctx.fill();
    ctx.strokeStyle = INK; ctx.lineWidth = 2; ctx.stroke();
    // дуло
    ctx.fillStyle = F('#2a2333');
    rr(ctx, 29, -5, 7, 9, 3); ctx.fill();
    ctx.strokeStyle = INK; ctx.lineWidth = 2; ctx.stroke();
    ctx.restore();
  }

  drawRing(ctx, time) {
    const isPlayerSide = this.team === 0;
    const color = isPlayerSide ? '#37d3ff' : '#ff3b3b';

    ctx.save();
    ctx.scale(1, 0.5);

    // свечение
    ctx.beginPath();
    ctx.arc(0, 0, 30, 0, TAU);
    ctx.lineWidth = 8;
    ctx.strokeStyle = color;
    ctx.globalAlpha = 0.35;
    ctx.stroke();
    ctx.globalAlpha = 1;

    // само кольцо
    ctx.beginPath();
    ctx.arc(0, 0, 30, 0, TAU);
    ctx.lineWidth = 5.5;
    ctx.strokeStyle = color;
    ctx.stroke();
    ctx.lineWidth = 2;
    ctx.strokeStyle = 'rgba(43,24,16,0.85)';
    ctx.stroke();

    // стрелка направления взгляда
    ctx.save();
    ctx.rotate(this.aim);
    ctx.beginPath();
    ctx.moveTo(37, 0);
    ctx.lineTo(27, -8);
    ctx.lineTo(27, 8);
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.fill();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = 'rgba(43,24,16,0.9)';
    ctx.stroke();
    ctx.restore();

    // супер готов — пульсирующее вращающееся жёлтое кольцо
    if (isPlayerSide && this.superCharge >= 100) {
      const pulse = 1 + Math.sin(time * 7) * 0.06;
      ctx.save();
      ctx.rotate(time * 2.4);
      ctx.beginPath();
      ctx.arc(0, 0, 44 * pulse, 0, TAU);
      ctx.setLineDash([17, 12]);
      ctx.lineWidth = 9;
      ctx.strokeStyle = '#ffe14d';
      ctx.globalAlpha = 0.95;
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();

      ctx.save();
      ctx.rotate(-time * 1.7);
      ctx.beginPath();
      ctx.arc(0, 0, 52, 0, TAU);
      ctx.lineWidth = 3.5;
      ctx.strokeStyle = 'rgba(255,225,77,0.6)';
      ctx.stroke();
      ctx.restore();
    }
    ctx.restore();
  }

  drawHud(ctx, x, y, s, flash) {
    const w = 56, h = 9;
    const bx = x - w / 2, by = y - 106 * this.scale;

    // фон полоски
    ctx.fillStyle = 'rgba(43,24,16,0.85)';
    rr(ctx, bx - 3, by - 3, w + 6, h + 6, 7);
    ctx.fill();

    ctx.fillStyle = '#1d1108';
    rr(ctx, bx, by, w, h, 5);
    ctx.fill();

    // заполнение
    const pct = this.hpPct;
    ctx.save();
    rr(ctx, bx, by, w, h, 5);
    ctx.clip();
    const grad = ctx.createLinearGradient(0, by, 0, by + h);
    if (this.team === 0) { grad.addColorStop(0, '#a6ff7a'); grad.addColorStop(1, '#2fc93f'); }
    else { grad.addColorStop(0, '#ff8a7a'); grad.addColorStop(1, '#e01f1f'); }
    ctx.fillStyle = flash ? '#ffffff' : grad;
    ctx.fillRect(bx, by, w * pct, h);
    ctx.restore();

    ctx.lineWidth = 2;
    ctx.strokeStyle = INK;
    rr(ctx, bx, by, w, h, 5);
    ctx.stroke();

    // доп. здоровье щита — тонкая полоска над ХП
    if (this.shieldHp > 0) {
      ctx.fillStyle = 'rgba(16,52,26,0.9)';
      rr(ctx, bx - 1, by - 10, w + 2, 6, 3); ctx.fill();
      ctx.fillStyle = '#7cf86b';
      rr(ctx, bx, by - 9, w * clamp(this.shieldHp / (this.shieldMax || 1), 0, 1), 4, 2); ctx.fill();
      ctx.strokeStyle = INK; ctx.lineWidth = 1.6;
      rr(ctx, bx - 1, by - 10, w + 2, 6, 3); ctx.stroke();
    }

    // цифра ХП
    inkText(ctx, String(Math.ceil(this.hp)), x, by - (this.shieldHp > 0 ? 24 : 13), 16, '#ffffff');

    // патроны (только у игрока — прямо под полоской ХП)
    if (this.team === 0 && this.cfg.ammoMax) {
      const n = this.cfg.ammoMax;
      const aw = 15, gap = 4;
      const total = n * aw + (n - 1) * gap;
      let ax = x - total / 2;
      const ay = by + 15;
      for (let i = 0; i < n; i++) {
        const full = i < this.ammo;
        const reloading = (i === this.ammo && this.ammo < n);
        ctx.fillStyle = 'rgba(30,18,10,0.85)';
        rr(ctx, ax - 1, ay - 1, aw + 2, 9, 5);
        ctx.fill();
        if (full) {
          ctx.fillStyle = '#ff9f1c';
          rr(ctx, ax, ay, aw, 7, 4); ctx.fill();
        } else if (reloading) {
          const p = clamp(this.reloadT / this.cfg.reload, 0, 1);
          ctx.fillStyle = '#ffce6b';
          rr(ctx, ax, ay, aw * p, 7, 3); ctx.fill();
        }
        ctx.strokeStyle = INK;
        ctx.lineWidth = 1.6;
        rr(ctx, ax, ay, aw, 7, 4);
        ctx.stroke();
        ax += aw + gap;
      }
    }
  }
}

