'use strict';
/* ============================================================
   2. КАРТА
   ============================================================ */
// Карты собираются из тех же клеток, что и раньше:
// W = стена, X = ящик, B = куст, C = кактус, . = пусто.
// Каждая карта задаётся левой половиной (10 колонок × 20 строк),
// правая — её зеркальная копия, поэтому поле всегда симметрично.
// ВАЖНО: центральные клетки (конец строк 10 и 11 в half, индексы 9 и 10)
// должны оставаться проходимыми — там спавнится игрок.
// При запуске матча карта выбирается случайно (см. Game.pickRandomMap).
const MAPS = [
  {
    id: 'carambola', name: 'КАРАМБОЛА',
    half: [
      'WWWWWWWWWW',
      'W.........',
      'W..BB..XX.',
      'W..BB..XX.',
      'W.........',
      'W.W.....C.',
      'W.W.......',
      'W....XX...',
      'W....XX...',
      'W.........',
      'W.........',
      'W...BB....',
      'W...BB.C..',
      'W.........',
      'W..X....X.',
      'W..X....X.',
      'W.........',
      'W.BB...BB.',
      'W.........',
      'WWWWWWWWWW'
    ]
  },
  {
    id: 'crossroads', name: 'ПЕРЕКРЁСТОК',
    half: [
      'WWWWWWWWWW',
      'W....WW...',
      'W....W....',
      'W..BB..XX.',
      'W..BB.....',
      'W...WWWW..',
      'W........C',
      'W.XX....C.',
      'W.XX..WW..',
      'W.........',
      'W.........',
      'W..WW..XX.',
      'W....C.XX.',
      'W.........',
      'W..WWWW...',
      'W.........',
      'W.C..BB...',
      'W.C..BB.X.',
      'W.........',
      'WWWWWWWWWW'
    ]
  },
  {
    id: 'canyon', name: 'УЩЕЛЬЕ',
    half: [
      'WWWWWWWWWW',
      'W.........',
      'W..BBBB...',
      'W..BBBBCC.',
      'W.........',
      'W.....XXXX',
      'W........W',
      'W..CC...C.',
      'W..C......',
      'W.........',
      'W.........',
      'W......C..',
      'W..XX..BBB',
      'W..XX.....',
      'W.WWW..XXX',
      'W.W.......',
      'W.W...XX..',
      'W....XX...',
      'W.........',
      'WWWWWWWWWW'
    ]
  },
  {
    id: 'cacti', name: 'КАКТУСОВАЯ РОЩА',
    half: [
      'WWWWWWWWWW',
      'W.C...C...',
      'W.C.C.....',
      'W.....BB..',
      'W..C..BB..',
      'W..C......',
      'W...XX.C..',
      'W...XX....',
      'W.C.......',
      'W....C....',
      'W....C....',
      'W.......C.',
      'W....XX...',
      'W....XX.C.',
      'W.C.......',
      'W..C..BB..',
      'W.....BB..',
      'W.C.C.....',
      'W....C....',
      'WWWWWWWWWW'
    ]
  },
  {
    id: 'ruins', name: 'РАЗВАЛИНЫ',
    half: [
      'WWWWWWWWWW',
      'W....XX...',
      'W.W..XX.W.',
      'W.W.......',
      'W.W..BBB..',
      'W....BBB..',
      'W..WW..C..',
      'W..W......',
      'W.....XX..',
      'W..C..XX..',
      'W..C......',
      'W.....XX..',
      'W..CC..XX.',
      'W......W..',
      'W..WW..W..',
      'W..W......',
      'W......BB.',
      'W.XX...BB.',
      'W.XX......',
      'WWWWWWWWWW'
    ]
  }
];
/* первая карта — запасная (фолбэк, если определение карты повреждено) */
const LAYOUT_HALF = MAPS[0].half;

class GameMap {
  constructor(tile, mapDef) {
    this.tile = tile;
    /* карта по умолчанию — первая из списка, если определение битое/не задано */
    this.def = (mapDef && mapDef.half && mapDef.half.length === 20) ? mapDef : MAPS[0];
    this.id = this.def.id;
    this.name = this.def.name;
    this.cols = this.def.half[0].length * 2;
    this.rows = this.def.half.length;
    this.w = this.cols * tile;
    this.h = this.rows * tile;
    this.cells = [];
    this.build();
  }

  build() {
    for (let r = 0; r < this.rows; r++) {
      const half = this.def.half[r];
      const full = half + half.split('').reverse().join('');
      const row = [];
      for (let c = 0; c < this.cols; c++) {
        const ch = full[c];
        let type = 'empty';
        if (ch === 'W') type = 'wall';
        else if (ch === 'X') type = 'box';
        else if (ch === 'B') type = 'bush';
        else if (ch === 'C') type = 'cactus';
        row.push({
          type, col: c, row: r,
          x: c * this.tile, y: r * this.tile,
          w: this.tile, h: this.tile,
          seed: Math.random()
        });
      }
      this.cells.push(row);
    }
  }

  getCell(c, r) {
    if (c < 0 || r < 0 || c >= this.cols || r >= this.rows) return null;
    return this.cells[r][c];
  }

  cellAtPoint(x, y) {
    return this.getCell(Math.floor(x / this.tile), Math.floor(y / this.tile));
  }

  blocksMove(cell) {
    return cell.type === 'wall' || cell.type === 'box' || cell.type === 'cactus';
  }

  blocksBullet(cell) {
    return cell.type === 'wall' || cell.type === 'box';
  }

  solidRect(cell) {
    const t = this.tile;
    if (cell.type === 'cactus') {
      return { x: cell.x + t * 0.32, y: cell.y + t * 0.46, w: t * 0.36, h: t * 0.34 };
    }
    return { x: cell.x, y: cell.y, w: t, h: t };
  }

  sortY(cell) {
    if (cell.type === 'bush') return cell.y + this.tile * 0.82;
    if (cell.type === 'cactus') return cell.y + this.tile * 0.92;
    return cell.y + this.tile;
  }

  circleHitsSolids(x, y, r) {
    const t = this.tile;
    const c0 = Math.floor((x - r) / t), c1 = Math.floor((x + r) / t);
    const r0 = Math.floor((y - r) / t), r1 = Math.floor((y + r) / t);
    for (let rr2 = r0; rr2 <= r1; rr2++) {
      for (let cc = c0; cc <= c1; cc++) {
        const cell = this.getCell(cc, rr2);
        if (!cell || !this.blocksMove(cell)) continue;
        const s = this.solidRect(cell);
        const nx = clamp(x, s.x, s.x + s.w);
        const ny = clamp(y, s.y, s.y + s.h);
        if (dist2(x, y, nx, ny) < r * r) return true;
      }
    }
    return false;
  }

  hasLineOfSight(x1, y1, x2, y2) {
    const d = dist(x1, y1, x2, y2);
    const steps = Math.ceil(d / 20);
    for (let i = 1; i < steps; i++) {
      const t = i / steps;
      const cell = this.cellAtPoint(lerp(x1, x2, t), lerp(y1, y2, t));
      if (cell && (cell.type === 'wall' || cell.type === 'box')) return false;
    }
    return true;
  }

  isBushAt(x, y) {
    const cell = this.cellAtPoint(x, y);
    return !!cell && cell.type === 'bush';
  }

  /* Разрушение ящика Супер-атакой */
  breakBox(cell, game) {
    if (!cell || cell.type !== 'box') return;
    cell.type = 'empty';
    const t = this.tile;
    const cx = cell.x + t / 2, cy = cell.y + t / 2;
    if (game) {
      for (let i = 0; i < 16; i++) {
        const a = rand(0, TAU);
        const sp = rand(90, 430);
        game.spawnParticle({
          x: cx + rand(-18, 18), y: cy + rand(-18, 18),
          vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 120,
          life: rand(0.4, 0.9), size: rand(3, 7),
          color: pick(['#c98a4b', '#a05a2c', '#e0a566']),
          kind: 'debris', drag: 0.92, grav: 640,
          rot: rand(0, TAU), spin: rand(-14, 14)
        });
      }
      for (let i = 0; i < 8; i++) {
        game.spawnParticle({
          x: cx + rand(-24, 24), y: cy + rand(-24, 24),
          vx: rand(-90, 90), vy: rand(-150, -30),
          life: rand(0.4, 0.8), size: rand(10, 20),
          color: '#e3d2bb', kind: 'smoke', grow: 30, drag: 0.9
        });
      }
      game.spawnParticle({ x: cx, y: cy, life: 0.35, size: 22, color: '#fff3c4', kind: 'ring', line: 6 });
      game.addShake(11);
      if (Math.random() < 0.45) game.addText(cx, cy - 40, 'БУМ!', '#ffd23f', 24);
    }
  }

  /* Подбирает свободную точку на карте */
  freeSpots(minDistFrom, minD) {
    const out = [];
    const t = this.tile;
    for (let r = 1; r < this.rows - 1; r++) {
      for (let c = 1; c < this.cols - 1; c++) {
        const cell = this.getCell(c, r);
        if (!cell || this.blocksMove(cell)) continue;
        const x = (c + 0.5) * t, y = (r + 0.5) * t;
        if (minDistFrom && dist(x, y, minDistFrom.x, minDistFrom.y) < minD) continue;
        if (this.circleHitsSolids(x, y, 26)) continue;
        out.push({ x, y });
      }
    }
    return out;
  }
}

