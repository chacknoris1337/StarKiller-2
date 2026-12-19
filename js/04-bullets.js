'use strict';
/* ============================================================
   4. ПУЛИ
   ============================================================ */
class Bullet {
  constructor(game, x, y, angle, cfg, owner, opts) {
    opts = opts || {};
    this.game = game;
    this.x = x; this.y = y;
    this.vx = Math.cos(angle) * cfg.bulletSpeed;
    this.vy = Math.sin(angle) * cfg.bulletSpeed;
    this.angle = angle;
    this.speed = cfg.bulletSpeed;
    this.dmg = cfg.dmg * (opts.dmgMul || 1);
    this.radius = cfg.bulletRadius;
    this.color = opts.color || cfg.bulletColor;
    this.team = owner.team;
    this.owner = owner;
    this.superShot = !!opts.superShot;
    this.knock = cfg.knock || 0;
    this.explodeRadius = cfg.explodeRadius || 0;
    this.explodeDmg = (cfg.explodeDmg === undefined) ? 0.6 : cfg.explodeDmg;
    this.pierce = !!cfg.pierce;
    this.hitList = null;
    this.life = cfg.range / cfg.bulletSpeed;
    this.dead = false;
    this.spawnT = 0;
    this.boomerang = !!cfg.boomerang;   // вихрь / торнадо — возвращается к хозяину
    this.returning = false;
    this.shape = opts.form || (owner && owner.look) || 'otto';  // вид снаряда
    this.spin = Math.random() * TAU;
    this.hook = !!opts.hook;
    this.noDamage = !!opts.visualOnly; // визуальная пуля сетевого соперника: урон идёт пакетом hit            // крюк ЕЛЕНЫ — подтягивает хозяйку

    // автонаводка (синее перекати-поле ОТТО)
    this.homing = opts.homing || 0;
    // постоянный урон по радиусу в полёте (торнадо ВЕТЕРКА)
    this.aura = opts.aura || 0;
    this.auraDmg = opts.auraDmg || 0;
    this.auraInterval = opts.auraInterval || 0.22;
    this.auraTick = 0;

    // навесной полёт (ноутбуки АМОНИМУСА)
    this.lob = !!opts.lob;
    this.z = 0;
    if (this.lob) {
      this.sx = x; this.sy = y;
      this.tx = opts.tx === undefined ? x : opts.tx;
      this.ty = opts.ty === undefined ? y : opts.ty;
      this.lobH = opts.lobH || 130;
      this.lobDur = opts.lobDur || 0.55;
      this.lobT = 0;
      this.life = 99;
      this.ignoreWalls = true;
    }
  }

  /* вихрь полетел обратно */
  startReturn() {
    this.returning = true;
    this.hitList = null;
    this.life = 3;
    this.speed = Math.max(this.speed, 520) * 1.15;
    this.explodeRadius = 0;
  }

  /* крюк добрался до цели — подтягиваем хозяйку к точке попадания */
  doHook() {
    this.dead = true;
    const o = this.owner;
    if (!o) return;
    if (!this.noDamage && o.pullTo) o.pullTo(this.x, this.y);
    else if (!this.noDamage && o.teleportTo) o.teleportTo(this.x, this.y);
    this.game.spawnParticle({ x: this.x, y: this.y, life: 0.35, size: 26, color: '#ffd23f', kind: 'ring', line: 7 });
  }

  updateReturn(dt) {
    const o = this.owner;
    if (!o || !o.alive) { this.dead = true; return; }
    const a = Math.atan2(o.y - this.y, o.x - this.x);
    this.angle = a;
    this.vx = Math.cos(a) * this.speed;
    this.vy = Math.sin(a) * this.speed;
    this.x += this.vx * dt;
    this.y += this.vy * dt;
    if (dist(this.x, this.y, o.x, o.y) < 32) { this.dead = true; return; }
    const brawlers = this.game.brawlers;
    for (let k = 0; k < brawlers.length; k++) {
      const e = brawlers[k];
      if (!e.alive || e.team === this.team) continue;
      const rr2 = e.radius + this.radius;
      if (dist2(this.x, this.y, e.x, e.y) < rr2 * rr2) {
        if (!this.hitList) this.hitList = [];
        if (this.hitList.indexOf(e) >= 0) continue;
        this.hitList.push(e);
        if (!this.noDamage) {
          e.takeDamage(this.dmg, this.x, this.y, { superShot: this.superShot, knock: this.knock, angle: a, src: o });
          if (o.onDealDamage) o.onDealDamage(this);
        }
        this.game.bulletImpactEntity(this);
      }
    }
  }

  explode() {
    if (!this.explodeRadius) return;
    if (this.noDamage) { // визуальный взрыв без урона
      this.game.spawnParticle({ x: this.x, y: this.y, life: 0.4, size: this.explodeRadius * 0.5, color: '#fff3c4', kind: 'ring', line: 7 });
      return;
    }
    this.game.explosion(this.x, this.y, this.explodeRadius,
      this.dmg * this.explodeDmg, this.team, this.owner, this.knock);
  }

  /* ноутбук летит по дуге над стенами и падает в точку прицела */
  updateLob(dt) {
    this.lobT += dt;
    const k = clamp(this.lobT / this.lobDur, 0, 1);
    this.x = lerp(this.sx, this.tx, k);
    this.y = lerp(this.sy, this.ty, k);
    this.z = 4 * this.lobH * k * (1 - k);
    this.spin += dt * 7;
    if (Math.random() < dt * 26) {
      this.game.spawnParticle({
        x: this.x + rand(-8, 8), y: this.y - this.z * 0.4,
        vx: rand(-20, 20), vy: rand(-30, 0), life: 0.28, size: rand(3, 6),
        color: this.color, kind: 'dot', drag: 0.9
      });
    }
    if (k >= 1) {
      this.z = 0;
      this.dead = true;
      this.explode();
      this.game.spawnParticle({ x: this.x, y: this.y, life: 0.45, size: (this.explodeRadius || 60) * 0.45, color: this.color, kind: 'ring', line: 8 });
    }
  }

  /* автонаводка: снаряд подруливает к ближайшему врагу */
  steerHoming(dt) {
    const game = this.game;
    let best = null, bestD = 1e9;
    for (let i = 0; i < game.brawlers.length; i++) {
      const e = game.brawlers[i];
      if (!e.alive || e.team === this.team) continue;
      const d = dist(this.x, this.y, e.x, e.y);
      if (d < bestD) { bestD = d; best = e; }
    }
    if (!best) return;
    const want = Math.atan2(best.y - this.y, best.x - this.x);
    const turn = this.homing * dt;
    this.angle += clamp(angleDiff(this.angle, want), -turn, turn);
    this.vx = Math.cos(this.angle) * this.speed;
    this.vy = Math.sin(this.angle) * this.speed;
    if (Math.random() < dt * 34) {
      game.spawnParticle({
        x: this.x + rand(-10, 10), y: this.y + rand(-10, 10),
        vx: rand(-40, 40), vy: rand(-40, 40), life: 0.3,
        size: rand(3, 7), color: this.color, kind: 'dot', drag: 0.9
      });
    }
  }

  /* урон по радиусу каждый тик (торнадо) */
  updateAura(dt) {
    const game = this.game;
    if (Math.random() < dt * 40) {
      const a = rand(0, TAU), rr2 = this.aura * rand(0.3, 1);
      game.spawnParticle({
        x: this.x + Math.cos(a) * rr2, y: this.y + Math.sin(a) * rr2 * 0.6,
        vx: Math.cos(a + 1.6) * rand(60, 200), vy: Math.sin(a + 1.6) * rand(60, 200) - 40,
        life: rand(0.3, 0.6), size: rand(3, 8), color: this.color, kind: 'smoke', drag: 0.92, grow: 14
      });
    }
    this.auraTick -= dt;
    if (this.auraTick > 0) return;
    this.auraTick = this.auraInterval;
    if (this.noDamage) return; // визуальная аура урона не наносит
    for (let i = 0; i < game.brawlers.length; i++) {
      const e = game.brawlers[i];
      if (!e.alive || e.team === this.team) continue;
      if (dist(this.x, this.y, e.x, e.y) > this.aura + e.radius) continue;
      const ang = Math.atan2(e.y - this.y, e.x - this.x);
      e.takeDamage(this.auraDmg, this.x, this.y, {
        knock: (this.knock || 0) * 0.45, angle: ang, src: this.owner, superShot: this.superShot
      });
      if (this.owner && this.owner.onDealDamage) this.owner.onDealDamage({ superShot: true });
    }
  }

  update(dt) {
    this.spawnT += dt;
    this.spin += dt * 9;
    if (this.lob) { this.updateLob(dt); return; }
    if (this.aura) this.updateAura(dt);
    if (this.homing) this.steerHoming(dt);
    this.life -= dt;
    if (this.returning) { this.updateReturn(dt); return; }
    if (this.life <= 0) {
      if (this.hook) { this.doHook(); return; }
      if (this.boomerang) { this.startReturn(); return; }
      this.dead = true;
      this.explode();
      return;
    }

    const map = this.game.map;
    const steps = Math.max(1, Math.ceil(this.speed * dt / 16));
    const st = dt / steps;

    for (let i = 0; i < steps; i++) {
      this.x += this.vx * st;
      this.y += this.vy * st;

      if (this.x < 8 || this.y < 8 || this.x > map.w - 8 || this.y > map.h - 8) {
        this.dead = true;
        return;
      }

      const cell = map.cellAtPoint(this.x, this.y);
      if (cell && map.blocksBullet(cell)) {
        // Супер и «пробивающие» пули ломают ящики насквозь
        if (cell.type === 'box' && (this.superShot || this.pierce || this.explodeRadius)) {
          this.game.map.breakBox(cell, this.game);
          if (this.explodeRadius) { this.dead = true; this.explode(); return; }
          this.x += this.vx * st * 0.5;
          continue;
        }
        if (this.hook) { this.doHook(); return; }
        if (this.boomerang) { this.startReturn(); return; }
        this.dead = true;
        if (this.explodeRadius) this.explode();
        else this.game.bulletImpactWall(this);
        return;
      }

      const brawlers = this.game.brawlers;
      for (let k = 0; k < brawlers.length && !this.aura; k++) {
        const e = brawlers[k];
        if (!e.alive || e.team === this.team) continue;
        const rr2 = e.radius + this.radius;
        if (dist2(this.x, this.y, e.x, e.y) < rr2 * rr2) {
          if (this.pierce) {
            if (!this.hitList) this.hitList = [];
            if (this.hitList.indexOf(e) >= 0) continue;
            this.hitList.push(e);
            if (!this.noDamage) {
              e.takeDamage(this.dmg, this.x, this.y, { superShot: this.superShot, knock: this.knock, angle: this.angle, src: this.owner });
              if (this.owner && this.owner.onDealDamage) this.owner.onDealDamage(this);
            }
            this.game.bulletImpactEntity(this);
            continue;
          }
          this.dead = true;
          this.hitEntity(e);
          if (this.hook) { this.dead = false; this.doHook(); return; }
          if (this.boomerang) { this.dead = false; this.startReturn(); return; }
          return;
        }
      }
    }
  }

  hitEntity(e) {
    if (!this.noDamage) {
      e.takeDamage(this.dmg, this.x, this.y, {
        superShot: this.superShot,
        knock: this.knock,
        angle: this.angle,
        src: this.owner
      });
      if (this.owner && this.owner.onDealDamage) this.owner.onDealDamage(this);
    }
    this.game.bulletImpactEntity(this);
    if (this.explodeRadius) this.explode();
  }

  draw(ctx) {
    const trailX = this.x - this.vx * 0.028;
    const trailY = this.y - this.vy * 0.028;
    const r = this.radius;
    ctx.save();

    if (this.lob) {
      // тень на земле, пока ноутбук летит
      ctx.globalAlpha = 0.3;
      ctx.fillStyle = '#1b1206';
      ctx.beginPath();
      ctx.ellipse(this.x, this.y, r * 0.95, r * 0.45, 0, 0, TAU);
      ctx.fill();
      ctx.globalAlpha = 1;
    }

    // светящийся след
    ctx.globalAlpha = 0.32;
    ctx.strokeStyle = this.color;
    ctx.lineCap = 'round';
    ctx.lineWidth = r * (this.shape === 'robot' ? 0.9 : 1.5);
    ctx.beginPath();
    ctx.moveTo(trailX, trailY);
    ctx.lineTo(this.x, this.y);
    ctx.stroke();
    ctx.lineCap = 'butt';

    ctx.translate(this.x, this.y - this.z);
    ctx.rotate(this.angle);
    ctx.globalAlpha = 1;

    if (this.shape === 'robot') {
      // лазерный луч
      ctx.fillStyle = this.color;
      rr(ctx, -r * 4.2, -r * 0.55, r * 6.2, r * 1.1, r * 0.55); ctx.fill();
      ctx.fillStyle = '#fff6f6';
      rr(ctx, -r * 3.4, -r * 0.22, r * 4.6, r * 0.44, r * 0.22); ctx.fill();
    } else if (this.shape === 'otto') {
      // энергосгусток
      ctx.fillStyle = this.color;
      ctx.beginPath();
      ctx.ellipse(0, 0, r * 1.7, r * 0.95, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = '#eafdff';
      ctx.beginPath();
      ctx.ellipse(-r * 0.2, 0, r * 0.9, r * 0.45, 0, 0, TAU); ctx.fill();
    } else if (this.shape === 'airman') {
      // плазменный сгусток с шипами
      ctx.fillStyle = this.color;
      for (let i = 0; i < 4; i++) {
        const a = i * Math.PI / 2 + 0.4;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * r * 0.4, Math.sin(a) * r * 0.4);
        ctx.lineTo(Math.cos(a) * r * 2.6, Math.sin(a) * r * 2.6);
        ctx.lineTo(Math.cos(a + 0.7) * r * 0.5, Math.sin(a + 0.7) * r * 0.5);
        ctx.closePath(); ctx.fill();
      }
      circle(ctx, 0, 0, r); ctx.fill();
      ctx.fillStyle = '#eaffee';
      circle(ctx, -r * 0.25, -r * 0.2, r * 0.42); ctx.fill();
    } else if (this.shape === 'anon') {
      // ноутбук
      ctx.rotate(this.spin * 0.4);
      ctx.fillStyle = '#cfd8e6';
      rr(ctx, -r * 1.1, -r * 0.85, r * 2.2, r * 1.7, r * 0.3); ctx.fill();
      ctx.lineWidth = 2.6; ctx.strokeStyle = INK; ctx.stroke();
      ctx.fillStyle = this.color;
      rr(ctx, -r * 0.8, -r * 0.55, r * 1.6, r * 1.05, r * 0.2); ctx.fill();
    } else if (this.shape === 'zeus') {
      // золотой удар-волна
      ctx.fillStyle = this.color;
      ctx.beginPath();
      ctx.ellipse(0, 0, r * 1.45, r * 1.1, 0, 0, TAU);
      ctx.fill();
      ctx.lineWidth = 2.8; ctx.strokeStyle = INK; ctx.stroke();
      ctx.fillStyle = '#fff6c4';
      circle(ctx, r * 0.1, 0, r * 0.62); ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.9)';
      ctx.lineWidth = 2.4;
      ctx.beginPath(); ctx.arc(0, 0, r * 1.05, -0.7, 0.7); ctx.stroke();
    } else if (this.shape === 'mikrt') {
      // колба с реактивом
      ctx.rotate(this.spin * 0.5);
      ctx.fillStyle = '#e8fbff';
      circle(ctx, 0, 0, r * 0.95); ctx.fill();
      ctx.lineWidth = 2.6; ctx.strokeStyle = INK; ctx.stroke();
      ctx.fillStyle = this.color;
      circle(ctx, 0, r * 0.12, r * 0.6); ctx.fill();
      ctx.fillStyle = '#dff7ff';
      rr(ctx, -r * 0.28, -r * 1.5, r * 0.56, r * 0.7, r * 0.2); ctx.fill();
      ctx.lineWidth = 2.2; ctx.strokeStyle = INK; ctx.stroke();
    } else if (this.shape === 'elena') {
      // нож
      ctx.fillStyle = '#e8eef8';
      ctx.beginPath();
      ctx.moveTo(r * 2.1, 0); ctx.lineTo(-r * 0.4, -r * 0.62); ctx.lineTo(-r * 0.4, r * 0.62);
      ctx.closePath(); ctx.fill();
      ctx.lineWidth = 2.2; ctx.strokeStyle = INK; ctx.stroke();
      ctx.fillStyle = '#3a2a1c';
      rr(ctx, -r * 1.5, -r * 0.34, r * 1.1, r * 0.68, r * 0.2); ctx.fill(); ctx.stroke();
    } else if (this.shape === 'veter') {
      // вихрь
      ctx.strokeStyle = this.color;
      ctx.lineWidth = r * 0.4;
      ctx.lineCap = 'round';
      for (let i = 0; i < 3; i++) {
        const a0 = this.spin + i * (TAU / 3);
        ctx.beginPath();
        ctx.arc(0, 0, r * (0.55 + i * 0.22), a0, a0 + 2.1);
        ctx.stroke();
      }
      ctx.lineCap = 'butt';
      ctx.fillStyle = '#eafcff';
      circle(ctx, 0, 0, r * 0.42); ctx.fill();
    } else if (this.shape === 'tumble' || this.shape === 'tumbleBlue') {
      // перекати-поле ОТТО: катящийся клубок сухих веток
      const blue = this.shape === 'tumbleBlue';
      ctx.scale(1.45, 1.45);
      ctx.globalAlpha = blue ? 0.5 : 0.3;
      ctx.fillStyle = blue ? '#7fd0ff' : '#e6cf9a';
      circle(ctx, 0, 0, r * 1.15); ctx.fill();
      ctx.globalAlpha = 1;
      ctx.save();
      ctx.rotate(this.spin);
      ctx.strokeStyle = blue ? '#d6f2ff' : '#9c7a44';
      ctx.lineWidth = Math.max(2.2, r * 0.11);
      ctx.lineCap = 'round';
      // клубок веток
      for (let i = 0; i < 7; i++) {
        const a0 = i * (TAU / 7);
        ctx.beginPath();
        ctx.arc(0, 0, r * (0.5 + (i % 3) * 0.22), a0, a0 + 2.1);
        ctx.stroke();
      }
      // торчащие веточки
      ctx.lineWidth = Math.max(1.8, r * 0.09);
      for (let i = 0; i < 9; i++) {
        const a0 = i * (TAU / 9) + 0.35;
        const r0 = r * (0.85 + (i % 3) * 0.12);
        ctx.beginPath();
        ctx.moveTo(Math.cos(a0) * r0 * 0.6, Math.sin(a0) * r0 * 0.6);
        ctx.lineTo(Math.cos(a0 + 0.18) * r0 * 1.12, Math.sin(a0 + 0.18) * r0 * 1.12);
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.moveTo(-r * 0.9, -r * 0.5); ctx.lineTo(r * 0.85, r * 0.55);
      ctx.moveTo(-r * 0.8, r * 0.6); ctx.lineTo(r * 0.8, -r * 0.6);
      ctx.stroke();
      ctx.lineCap = 'butt';
      ctx.restore();
      ctx.lineWidth = 3;
      ctx.strokeStyle = blue ? '#1f6fc4' : INK;
      circle(ctx, 0, 0, r * 1.12); ctx.stroke();
      if (blue) {
        ctx.globalAlpha = 0.35 + Math.sin(this.spawnT * 16) * 0.2;
        ctx.strokeStyle = '#9de0ff';
        ctx.lineWidth = 3;
        circle(ctx, 0, 0, r * 1.5); ctx.stroke();
        ctx.globalAlpha = 1;
      }
    } else if (this.shape === 'pellet') {
      // дробь МАЙКА
      ctx.fillStyle = this.color;
      circle(ctx, 0, 0, r * 0.82); ctx.fill();
      ctx.lineWidth = 2.4; ctx.strokeStyle = INK; ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      circle(ctx, -r * 0.24, -r * 0.26, r * 0.28); ctx.fill();
    } else if (this.shape === 'neon') {
      // неоновая пуля РОБОТА06 (без shadowBlur — он дорогой)
      ctx.globalAlpha = 0.35;
      ctx.fillStyle = this.color;
      rr(ctx, -r * 3.4, -r * 1.0, r * 6.4, r * 2.0, r * 1.0); ctx.fill();
      ctx.globalAlpha = 1;
      ctx.fillStyle = this.color;
      rr(ctx, -r * 3, -r * 0.55, r * 5.6, r * 1.1, r * 0.55); ctx.fill();
      ctx.fillStyle = '#f2fff8';
      rr(ctx, -r * 2.2, -r * 0.22, r * 3.8, r * 0.44, r * 0.22); ctx.fill();
    } else if (this.shape === 'airpuff') {
      // поток воздуха ВЕТЕРКА / ВОЗДУХАНА
      ctx.globalAlpha = 0.32;
      ctx.fillStyle = this.color;
      ctx.beginPath();
      ctx.ellipse(-r * 0.2, 0, r * 2.1, r * 1.05, 0, 0, TAU); ctx.fill();
      ctx.globalAlpha = 0.95;
      ctx.fillStyle = this.color;
      ctx.beginPath();
      ctx.ellipse(0, 0, r * 1.35, r * 0.92, 0, 0, TAU); ctx.fill();
      ctx.lineWidth = 2.6;
      ctx.strokeStyle = '#ffffff';
      ctx.stroke();
      ctx.globalAlpha = 1;
      ctx.strokeStyle = 'rgba(255,255,255,0.95)';
      ctx.lineWidth = 2.6;
      ctx.lineCap = 'round';
      for (let i = 0; i < 3; i++) {
        ctx.beginPath();
        ctx.arc(-r * 0.2, 0, r * (0.4 + i * 0.33), 1.1, 2.75);
        ctx.stroke();
      }
      ctx.lineCap = 'butt';
      ctx.fillStyle = 'rgba(255,255,255,0.9)';
      circle(ctx, r * 0.35, 0, r * 0.3); ctx.fill();
    } else if (this.shape === 'tornado') {
      // торнадо ВЕТЕРКА: вихрь + видимая зона урона
      const aura = this.aura || r;
      ctx.globalAlpha = 0.2;
      ctx.fillStyle = this.color;
      ctx.beginPath();
      ctx.ellipse(0, 0, aura, aura * 0.7, 0, 0, TAU); ctx.fill();
      ctx.globalAlpha = 1;
      ctx.save();
      ctx.rotate(this.spin * 0.4);
      ctx.strokeStyle = this.color;
      ctx.lineWidth = 4.5;
      ctx.lineCap = 'round';
      for (let i = 0; i < 4; i++) {
        const a0 = i * (TAU / 4) + this.spin;
        ctx.beginPath();
        ctx.arc(0, 0, r * (0.55 + i * 0.16), a0, a0 + 1.9);
        ctx.stroke();
      }
      ctx.lineCap = 'butt';
      ctx.restore();
      ctx.globalAlpha = 0.92;
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.ellipse(0, 0, r * 0.34, r * 0.26, 0, 0, TAU); ctx.fill();
      ctx.globalAlpha = 0.75;
      ctx.strokeStyle = 'rgba(255,255,255,0.85)';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.ellipse(0, 0, aura * 0.96, aura * 0.68, 0, 0, TAU); ctx.stroke();
      ctx.globalAlpha = 1;
    } else {
      // тяжёлая пуля / револьвер
      ctx.fillStyle = this.color;
      circle(ctx, 0, 0, r); ctx.fill();
      ctx.lineWidth = 3; ctx.strokeStyle = INK; ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      circle(ctx, -r * 0.3, -r * 0.32, r * 0.38); ctx.fill();
    }

    // супер-снаряды подсвечиваем кольцом
    if (this.superShot) {
      ctx.globalAlpha = 0.45 + Math.sin(this.spawnT * 22) * 0.2;
      ctx.strokeStyle = this.color;
      ctx.lineWidth = 3;
      circle(ctx, 0, 0, r * 1.7);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }

    ctx.restore();
  }

}


