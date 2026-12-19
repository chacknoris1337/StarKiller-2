'use strict';
/* ============================================================
   7. БОТ (ИИ)
   ============================================================ */
class Bot extends Brawler {
  constructor(game, x, y, def, name) {
    def = def || CHARACTERS[0];
    const stats = botStatsFor(def);
    super(game, x, y, stats, def.palette, name || def.short || def.name);
    this.def = def;
    this.look = def.look || 'otto';
    this.cfg = stats;
    this.superCfg = Object.assign({}, def.superCfg);
    this.robotLvl = 1;
    this.team = 1; // перезапишется в Game.reset — у каждого бота своя команда
    this.killerName = null;
    this.brains = rand(0.8, 1.15);
    this.state = 'wander';
    this.target = null;
    this.waypoint = null;
    this.thinkT = 0;
    this.lastSeenT = 0;
    this.canSee = false;
    this.strafeSign = Math.random() < 0.5 ? -1 : 1;
    this.strafeT = rand(0.6, 1.6);
    this.reactionT = rand(0.1, 0.5);
    this.aimNoise = rand(-0.1, 0.1);
    this.stuckT = 0;
    this.lastPos = { x, y };
    this.avoidSide = Math.random() < 0.5 ? 1 : -1;
    this.name = name || def.short || def.name;
    this.hat = def.hat || null;
  }

  update(dt) {
    if (!this.alive) return;
    this.tick(dt);

    this.thinkT -= dt;
    if (this.thinkT <= 0) { this.thinkT = rand(0.15, 0.3); this.think(); }

    const tgt = this.target;
    const d = (tgt && tgt.alive) ? dist(this.x, this.y, tgt.x, tgt.y) : 9999;

    // ---- движение ----
    let dirX = 0, dirY = 0;
    if (this.state === 'wander') {
      if (!this.waypoint || dist(this.x, this.y, this.waypoint.x, this.waypoint.y) < 70 || this.stuckT > 1.1) {
        this.pickWaypoint();
      }
      const a = Math.atan2(this.waypoint.y - this.y, this.waypoint.x - this.x);
      dirX = Math.cos(a); dirY = Math.sin(a);
      this.aim = angleLerp(this.aim, a, 1 - Math.exp(-4 * dt));
    } else if (this.state === 'attack' && this.target) {
      const a = Math.atan2(this.target.y - this.y, this.target.x - this.x);
      const toX = Math.cos(a), toY = Math.sin(a);
      this.strafeT -= dt;
      if (this.strafeT <= 0) { this.strafeT = rand(0.7, 1.8); this.strafeSign *= -1; }
      // бойцы ближнего боя подходят вплотную, дальнобойные держат дистанцию
      const pref = this.cfg.attack === 'melee' ? Math.max(70, this.cfg.range * 0.55) : 300;
      if (d > pref + 70) { dirX = toX; dirY = toY; }
      else if (d < pref - 60) { dirX = -toX; dirY = -toY; }
      else { dirX = -toY * this.strafeSign * 0.9 + toX * 0.15; dirY = toX * this.strafeSign * 0.9 + toY * 0.15; }
      this.aim = angleLerp(this.aim, a + this.aimNoise, 1 - Math.exp(-9 * dt));
    } else if (this.state === 'flee' && this.target) {
      const a = Math.atan2(this.y - this.target.y, this.x - this.target.x);
      dirX = Math.cos(a); dirY = Math.sin(a);
      // ищем куст рядом для укрытия
      if (this.inBush) { dirX *= 0.15; dirY *= 0.15; }
      this.aim = angleLerp(this.aim, Math.atan2(this.target.y - this.y, this.target.x - this.x), 1 - Math.exp(-5 * dt));
    }

    const dl = Math.hypot(dirX, dirY);
    this.moving = dl > 0.05 && this.speed > 0;
    if (this.moving) {
      dirX /= dl; dirY /= dl;
      const step = this.speed * dt * (this.state === 'flee' ? 1.15 : 1);
      this.steerMove(dirX, dirY, step, dt);
      this.walkPhase += dt * 11;
    }

    // мягкое расталкивание ботов
    const others = this.game.bots;
    for (let i = 0; i < others.length; i++) {
      const o = others[i];
      if (o === this || !o.alive) continue;
      const dd = dist(this.x, this.y, o.x, o.y);
      if (dd < 54 && dd > 0.001) {
        const a = Math.atan2(this.y - o.y, this.x - o.x);
        this.moveBy(Math.cos(a) * (54 - dd) * dt * 4.5, Math.sin(a) * (54 - dd) * dt * 4.5);
      }
    }

    // застревание
    if (dist(this.x, this.y, this.lastPos.x, this.lastPos.y) < 2) this.stuckT += dt;
    else this.stuckT = 0;
    this.lastPos.x = this.x; this.lastPos.y = this.y;

    // ---- стрельба ----
    const melee = this.cfg.attack === 'melee';
    if (this.canSee && this.reactionT <= 0 && this.ammo > 0 && this.fireT >= this.cfg.fireCd / this.brains && d < this.cfg.range * (melee ? 0.95 : 0.92)) {
      this.shoot(this.cfg, this.state === 'attack' ? 1 : 0.7);
      this.reactionT = rand(0.05, 0.25);
    }
    if (this.reactionT > 0) this.reactionT -= dt;
  }

  /* Обход стен: пробуем отклониться, если путь перекрыт */
  steerMove(dirX, dirY, step, dt) {
    const map = this.game.map;
    const base = Math.atan2(dirY, dirX);
    const tries = [0, 0.5 * this.avoidSide, -0.5 * this.avoidSide, 1.0 * this.avoidSide, -1.0 * this.avoidSide, 1.6 * this.avoidSide, -1.6 * this.avoidSide, Math.PI];
    for (let i = 0; i < tries.length; i++) {
      const a = base + tries[i];
      const nx = Math.cos(a) * step, ny = Math.sin(a) * step;
      if (!map.circleHitsSolids(this.x + nx, this.y + ny, this.radius)) {
        this.x = clamp(this.x + nx, this.radius, map.w - this.radius);
        this.y = clamp(this.y + ny, this.radius, map.h - this.radius);
        if (i > 0) this.avoidSide = Math.random() < 0.5 ? this.avoidSide : -this.avoidSide;
        return;
      }
    }
    this.pickWaypoint();
  }

  think() {
    // Враги — все бойцы с другой командой: игрок И другие боты
    const map = this.game.map;
    const list = this.game.brawlers;
    let best = null, bestD = 1e9;
    const vision = 560;
    for (let i = 0; i < list.length; i++) {
      const e = list[i];
      if (!e.alive || e.team === this.team) continue;
      const dd = dist(this.x, this.y, e.x, e.y);
      if (dd > vision) continue;
      if (e.inBush && dd > 165) continue;
      if (!map.hasLineOfSight(this.x, this.y, e.x, e.y)) {
        // слышим стрельбу за стеной — идём проверять
        if (!(e.lastShot < 0.3 && dd < 380)) continue;
      }
      if (dd < bestD) { bestD = dd; best = e; }
    }

    // игрок в приоритете, если он рядом и виден
    const pl = this.game.player;
    if (pl && pl.alive) {
      const dp = dist(this.x, this.y, pl.x, pl.y);
      if (dp < 430 && (!pl.inBush || dp < 165) && map.hasLineOfSight(this.x, this.y, pl.x, pl.y)) {
        best = pl; bestD = dp;
      }
    }

    // последняя известная цель, если она ещё жива и недавно видна
    const prev = this.target;
    if (!best && prev && prev.alive && this.lastSeenT > 0) best = prev;

    this.canSee = !!best && (bestD < vision);
    if (best) {
      this.target = best;
      this.lastSeenT = 2.4;
      this.aimNoise = rand(-0.09, 0.09);
    } else {
      this.lastSeenT -= 0.25;
      if (this.lastSeenT <= 0) this.target = null;
    }

    if (this.target && this.hp < this.maxHp * 0.3) this.state = 'flee';
    else if (this.target) this.state = 'attack';
    else this.state = 'wander';

    // при бегстве ищем куст поблизости
    if (this.state === 'flee' && !this.waypoint && Math.random() < 0.5) {
      const cell = this.findNearbyBush();
      if (cell) this.waypoint = { x: cell.x + this.game.map.tile / 2, y: cell.y + this.game.map.tile / 2 };
    }
  }

  findNearbyBush() {
    const map = this.game.map;
    const c0 = Math.floor(this.x / map.tile), r0 = Math.floor(this.y / map.tile);
    let best = null, bestD = 1e9;
    for (let r = r0 - 6; r <= r0 + 6; r++) {
      for (let c = c0 - 6; c <= c0 + 6; c++) {
        const cell = map.getCell(c, r);
        if (!cell || cell.type !== 'bush') continue;
        const cx = cell.x + map.tile / 2, cy = cell.y + map.tile / 2;
        const d = dist(this.x, this.y, cx, cy);
        if (d < bestD) { bestD = d; best = cell; }
      }
    }
    return best;
  }

  pickWaypoint() {
    const map = this.game.map;
    const t = map.tile;
    for (let i = 0; i < 22; i++) {
      const c = randi(1, map.cols - 2);
      const r = randi(1, map.rows - 2);
      const cell = map.getCell(c, r);
      if (!cell || map.blocksMove(cell)) continue;
      const x = (c + 0.5) * t, y = (r + 0.5) * t;
      if (dist(this.x, this.y, x, y) < 250) continue;
      this.waypoint = { x, y };
      return;
    }
    this.waypoint = { x: map.w / 2, y: map.h / 2 };
  }
}

