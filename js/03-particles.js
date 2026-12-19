'use strict';
/* ============================================================
   3. ЧАСТИЦЫ И ВСПЛЫВАЮЩИЙ ТЕКСТ
   ============================================================ */
/* ============================================================
   4.1 ОПАСНЫЕ ЗОНЫ (яд МИКРТА, воронка ВОЗДУХАНА)
   ============================================================ */
class Hazard {
  constructor(game, o) {
    this.game = game;
    this.type = o.type || 'poison';
    this.x = o.x; this.y = o.y;
    this.r = o.r || 150;
    this.dmg = o.dmg || 100;
    this.life = o.life || 5;
    this.interval = o.interval || 0.5;
    this.team = o.team;
    this.owner = o.owner;
    this.color = o.color || (this.type === 'poison' ? '#9dff5e' : '#a9ffcd');
    this.t = 0;
    this.tick = 0.25;
    this.spin = 0;
    this.dead = false;
  }

  update(dt) {
    this.t += dt;
    this.spin += dt * (this.type === 'vortex' ? 7 : (this.type === 'quake' ? 1.4 : 2));
    if (this.t >= this.life) { this.dead = true; return; }
    this.tick -= dt;
    const hitTick = this.tick <= 0;
    if (hitTick) this.tick = this.interval;

    const list = this.game.brawlers;
    for (let i = 0; i < list.length; i++) {
      const e = list[i];
      if (!e.alive || e.team === this.team) continue;
      const d = dist(this.x, this.y, e.x, e.y);
      if (this.type === 'vortex' && d < this.r * 2.1 && d > 8) {
        const pull = 620 * dt;
        e.knockX += (this.x - e.x) / d * pull;
        e.knockY += (this.y - e.y) / d * pull;
      }
      if (hitTick && d < this.r + e.radius * 0.5) {
        e.takeDamage(this.dmg, this.x, this.y, { superShot: false, src: this.owner });
        if (this.owner && this.owner.onDealDamage) this.owner.onDealDamage({ superShot: true });
      }
    }

    // землетрясение: тряска, пыль и обломки каждый тик
    if (this.type === 'quake') {
      const game = this.game;
      if (hitTick) {
        game.addShake(15);
        const pl = game.player;
        if (pl && pl.alive && dist(pl.x, pl.y, this.x, this.y) < 700) game.addShake(6);
        for (let i = 0; i < 10; i++) {
          const a = rand(0, TAU), rad = rand(0, this.r);
          game.spawnParticle({
            x: this.x + Math.cos(a) * rad, y: this.y + Math.sin(a) * rad * 0.7,
            vx: rand(-70, 70), vy: rand(-240, -70), life: rand(0.35, 0.8),
            size: rand(4, 9), color: pick(['#c8a06a', '#a9855a', '#e6cf9a']),
            kind: 'debris', drag: 0.92, grav: 760
          });
        }
        game.spawnParticle({ x: this.x, y: this.y, life: 0.5, size: this.r * 0.75, color: '#ffd23f', kind: 'ring', line: 9 });
      }
      if (Math.random() < dt * 18) {
        game.spawnParticle({
          x: this.x + rand(-this.r, this.r), y: this.y + rand(-this.r * 0.6, this.r * 0.6),
          vx: rand(-16, 16), vy: rand(-40, -10), life: rand(0.5, 1.1),
          size: rand(8, 16), color: '#d8b98a', kind: 'smoke', drag: 0.94, grow: 20
        });
      }
    }

    if (this.type === 'poison' && Math.random() < dt * 26) {
      this.game.spawnParticle({
        x: this.x + rand(-this.r, this.r) * 0.85, y: this.y + rand(-this.r, this.r) * 0.6,
        vx: rand(-10, 10), vy: rand(-40, -12), life: rand(0.4, 0.9),
        size: rand(4, 9), color: this.color, kind: 'smoke', drag: 0.95, grow: 6
      });
    }
  }

  draw(ctx) {
    const k = clamp(this.t / this.life, 0, 1);
    const alpha = this.t < 0.25 ? this.t / 0.25 : (k > 0.8 ? (1 - k) / 0.2 : 1);
    ctx.save();
    ctx.globalAlpha = 0.22 * alpha;
    ctx.fillStyle = this.color;
    ctx.beginPath();
    ctx.ellipse(this.x, this.y, this.r, this.r * 0.72, 0, 0, TAU);
    ctx.fill();

    ctx.globalAlpha = 0.75 * alpha;
    ctx.strokeStyle = this.color;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.ellipse(this.x, this.y, this.r, this.r * 0.72, 0, 0, TAU);
    ctx.stroke();

    if (this.type === 'quake') {
      // трещины, расходящиеся от центра
      ctx.globalAlpha = 0.85 * alpha;
      ctx.strokeStyle = '#8a5a2a';
      ctx.lineWidth = 4;
      const seed = Math.floor(this.t * 2) % 3;
      ctx.beginPath();
      for (let i = 0; i < 9; i++) {
        const a = (i / 9) * TAU + seed * 0.4;
        const len = this.r * (0.55 + ((i * 37) % 40) / 100);
        ctx.moveTo(this.x, this.y);
        let px = this.x, py = this.y;
        for (let s = 1; s <= 3; s++) {
          const aa = a + Math.sin(i * 3 + s + seed) * 0.28;
          px = this.x + Math.cos(aa) * len * (s / 3);
          py = this.y + Math.sin(aa) * len * (s / 3) * 0.7;
          ctx.lineTo(px, py);
        }
      }
      ctx.stroke();
      ctx.globalAlpha = 0.5 * alpha;
      ctx.strokeStyle = '#ffd23f';
      ctx.lineWidth = 2.4;
      ctx.stroke();
    }

    // вращающиеся лопасти / пузыри
    ctx.globalAlpha = 0.8 * alpha;
    ctx.lineWidth = 5;
    for (let i = 0; i < 3; i++) {
      const a = this.spin + (i / 3) * TAU;
      ctx.beginPath();
      ctx.moveTo(this.x + Math.cos(a) * this.r * 0.22, this.y + Math.sin(a) * this.r * 0.16);
      ctx.lineTo(this.x + Math.cos(a) * this.r * 0.78, this.y + Math.sin(a) * this.r * 0.56);
      ctx.stroke();
    }
    ctx.restore();
  }
}

/* ============================================================
   4.2 ПАСХАЛКИ (10 штук открывают АНОНИМУСА)
   ============================================================ */
class Pickup {
  constructor(game, x, y) {
    this.game = game;
    this.x = x; this.y = y;
    this.t = 0;
    this.bob = Math.random() * TAU;
    this.dead = false;
  }

  update(dt) {
    this.t += dt;
    this.bob += dt * 3;
    const p = this.game.player;
    if (p && p.alive && dist(p.x, p.y, this.x, this.y) < 52) this.collect();
  }

  collect() {
    if (this.dead) return;
    this.dead = true;
    const g = this.game;
    g.bunnies = (g.bunnies || 0) + 1;
    g.addText(this.x, this.y - 44, 'ПАСХАЛКА!', '#ffe14d', 26);
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * TAU;
      g.spawnParticle({
        x: this.x, y: this.y - 16,
        vx: Math.cos(a) * rand(80, 260), vy: Math.sin(a) * rand(80, 260) - 70,
        life: rand(0.3, 0.6), size: rand(3, 6), color: i % 2 ? '#ffe14d' : '#fff6b0',
        kind: 'dot', drag: 0.9
      });
    }
    g.spawnParticle({ x: this.x, y: this.y - 16, life: 0.45, size: 22, color: '#ffe14d', kind: 'ring', line: 7 });
  }

  draw(ctx, time) {
    const bob = Math.sin(this.bob) * 5;
    ctx.save();
    ctx.translate(this.x, this.y - 22 + bob);
    // тень
    ctx.fillStyle = 'rgba(30,16,6,0.25)';
    ctx.beginPath();
    ctx.ellipse(0, 22 - bob, 16, 6, 0, 0, TAU);
    ctx.fill();
    // яйцо-пасхалка
    ctx.fillStyle = '#fff3c4';
    ctx.beginPath();
    ctx.ellipse(0, 0, 12, 16, 0, 0, TAU);
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = INK;
    ctx.stroke();
    ctx.fillStyle = '#ff7ab8';
    ctx.beginPath();
    ctx.ellipse(0, 2, 7, 9, 0, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#5bd94f';
    ctx.beginPath();
    ctx.ellipse(0, -6, 5, 4, 0.4, 0, TAU);
    ctx.fill();
    // блик
    ctx.fillStyle = 'rgba(255,255,255,0.8)';
    ctx.beginPath();
    ctx.ellipse(-4, -8, 2.4, 3.4, -0.4, 0, TAU);
    ctx.fill();
    ctx.restore();
  }
}

class Particle {
  constructor(o) {
    this.x = o.x; this.y = o.y;
    this.vx = o.vx || 0; this.vy = o.vy || 0;
    this.life = o.life || 0.5;
    this.maxLife = this.life;
    this.size = o.size || 4;
    this.color = o.color || '#fff';
    this.kind = o.kind || 'dot';
    this.grav = o.grav || 0;
    this.drag = (o.drag === undefined) ? 0.9 : o.drag;
    this.rot = o.rot || 0;
    this.spin = o.spin || 0;
    this.grow = o.grow || 0;
    this.line = o.line || 3;
    this.dead = false;
  }
  update(dt) {
    this.life -= dt;
    if (this.life <= 0) { this.dead = true; return; }
    this.x += this.vx * dt;
    this.y += this.vy * dt;
    this.vy += this.grav * dt;
    const d = Math.pow(this.drag, dt * 60);
    this.vx *= d; this.vy *= d;
    this.rot += this.spin * dt;
    this.size += this.grow * dt;
  }
  draw(ctx) {
    const t = clamp(this.life / this.maxLife, 0, 1);
    ctx.save();
    if (this.kind === 'dot') {
      ctx.globalAlpha = t;
      ctx.fillStyle = this.color;
      circle(ctx, this.x, this.y, Math.max(0.5, this.size));
      ctx.fill();
    } else if (this.kind === 'ring') {
      ctx.globalAlpha = t * 0.9;
      ctx.strokeStyle = this.color;
      ctx.lineWidth = this.line * t + 1;
      circle(ctx, this.x, this.y, this.size * (1.9 - t * 0.9));
      ctx.stroke();
    } else if (this.kind === 'debris') {
      ctx.globalAlpha = Math.min(1, t * 2);
      ctx.translate(this.x, this.y);
      ctx.rotate(this.rot);
      ctx.fillStyle = this.color;
      rr(ctx, -this.size, -this.size, this.size * 2, this.size * 2, this.size * 0.35);
      ctx.fill();
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = INK;
      ctx.stroke();
    } else if (this.kind === 'smoke') {
      ctx.globalAlpha = t * 0.5;
      ctx.fillStyle = this.color;
      circle(ctx, this.x, this.y, this.size);
      ctx.fill();
    } else if (this.kind === 'spark') {
      ctx.globalAlpha = t;
      ctx.strokeStyle = this.color;
      ctx.lineWidth = Math.max(1, this.size * 0.5);
      ctx.beginPath();
      ctx.moveTo(this.x, this.y);
      ctx.lineTo(this.x - this.vx * 0.025, this.y - this.vy * 0.025);
      ctx.stroke();
    }
    ctx.restore();
  }
}

class FloatingText {
  constructor(x, y, text, color, size) {
    this.x = x; this.y = y;
    this.vx = rand(-26, 26);
    this.vy = -120;
    this.text = text;
    this.color = color || '#ffd93b';
    this.size = size || 26;
    this.life = 0.95;
    this.maxLife = this.life;
    this.dead = false;
  }
  update(dt) {
    this.life -= dt;
    if (this.life <= 0) { this.dead = true; return; }
    this.x += this.vx * dt;
    this.y += this.vy * dt;
    this.vy += 150 * dt;
    this.vx *= Math.pow(0.9, dt * 60);
  }
  draw(ctx) {
    const t = clamp(this.life / this.maxLife, 0, 1);
    const s = this.size * (1 + (1 - t) * 0.25);
    ctx.save();
    ctx.globalAlpha = Math.min(1, t * 2.2);
    inkText(ctx, this.text, this.x, this.y, s, this.color);
    ctx.restore();
  }
}

