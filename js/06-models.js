'use strict';
/* ============================================================
   5. МОДЕЛИ БОЙЦОВ — 9 персонажей, всё рисуется кодом (Canvas 2D)
   Каждая модель: ноги → торс → руки/оружие → голова → лицо → причёска.
   Координаты: ступни на y=0, голова примерно y=-61, масштаб 1 = ~105 px.
   ============================================================ */

/* глаза со зрачками, следящими за прицелом */
function lookEyes(ctx, self, F, o) {
  o = o || {};
  const lx = Math.cos(self.aim) * 2.4;
  const ly = Math.sin(self.aim) * 1.5;
  const y = o.y === undefined ? -62 : o.y;
  const dx = o.dx === undefined ? 6.5 : o.dx;
  const r = o.r === undefined ? 4.4 : o.r;
  const col = o.color || '#241a2c';
  ctx.fillStyle = F(o.flash ? '#ffffff' : col);
  circle(ctx, -dx + lx, y + ly, r); ctx.fill();
  circle(ctx, dx + lx, y + ly, r); ctx.fill();
  if (!o.flash && o.glint !== false) {
    ctx.fillStyle = o.glintColor || '#ffffff';
    circle(ctx, -dx + lx - r * 0.3, y - r * 0.35 + ly, r * 0.34); ctx.fill();
    circle(ctx, dx + lx - r * 0.3, y - r * 0.35 + ly, r * 0.34); ctx.fill();
  }
}

/* брови */
function lookBrows(ctx, self, F, y, w, col) {
  const lx = Math.cos(self.aim) * 2.4;
  const ly = Math.sin(self.aim) * 1.5;
  ctx.strokeStyle = F(col || INK);
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.moveTo(-w + lx, y + ly);
  ctx.lineTo(-w * 0.3 + lx, y - 1.5 + ly);
  ctx.moveTo(w * 0.3 + lx, y - 1.5 + ly);
  ctx.lineTo(w + lx, y + ly);
  ctx.stroke();
}

/* улыбка / рот */
function lookMouth(ctx, self, F, y, r, curve, col) {
  const lx = Math.cos(self.aim) * 1.2;
  ctx.strokeStyle = F(col || INK);
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.arc(lx, y, r, (0.5 - curve * 0.5) * Math.PI, (0.5 + curve * 0.5) * Math.PI);
  ctx.stroke();
}

/* оружие в руке: повёрнуто по направлению прицела */
function lookWeapon(self, ctx, draw) {
  ctx.save();
  ctx.translate(0, -38);
  ctx.rotate(self.aim);
  if (Math.cos(self.aim) < 0) ctx.scale(1, -1);
  draw(ctx);
  ctx.restore();
}

/* ============================================================
   4.0 ТРЁХМЕРНЫЕ МОДЕЛИ БОЙЦОВ (свой мини-3D на Canvas 2D)
   Без внешних библиотек: боксы и призмы, плоское затенение,
   отсечение задних граней, сортировка по глубине.
   ============================================================ */
const M3 = (function () {
  const LIGHT = (function () {
    const v = [-0.34, 0.66, 0.67];
    const l = Math.hypot(v[0], v[1], v[2]);
    return [v[0] / l, v[1] / l, v[2] / l];
  })();
  const DARK = '#241609';

  const shadeCache = new Map();
  function shade(hex, k) {
    const q = Math.round(k * 200) / 200;
    const key = hex + '|' + q;
    let v = shadeCache.get(key);
    if (v !== undefined) return v;
    const r = clamp(Math.round(parseInt(hex.substr(1, 2), 16) * q), 0, 255);
    const g = clamp(Math.round(parseInt(hex.substr(3, 2), 16) * q), 0, 255);
    const b = clamp(Math.round(parseInt(hex.substr(5, 2), 16) * q), 0, 255);
    v = 'rgb(' + r + ',' + g + ',' + b + ')';
    shadeCache.set(key, v);
    return v;
  }

  /* --- примитивы (x вправо, y вверх, z на зрителя) --- */
  function box(w, h, d, x, y, z, color, o) {
    return Object.assign({ k: 'box', w: w, h: h, d: d, x: x, y: y, z: z, color: color, hh: h / 2 }, o || {});
  }
  /* цилиндр/усечённый конус: r2 — радиус верхней грани (0 = конус) */
  function cyl(r, h, seg, x, y, z, color, o) {
    return Object.assign({ k: 'cyl', r: r, r2: (o && o.r2 !== undefined) ? o.r2 : r, h: h, seg: seg, x: x, y: y, z: z, color: color, hh: h / 2 }, o || {});
  }
  /* эллипсоид */
  function sph(rx, ry, rz, seg, rings, x, y, z, color, o) {
    return Object.assign({ k: 'sph', rx: rx, ry: ry, rz: rz, seg: seg, rings: rings, x: x, y: y, z: z, color: color, hh: ry }, o || {});
  }

  const TAU2 = Math.PI * 2;

  /* --- грани примитива (кэш по уровню детализации) --- */
  function facesOf(p, lod) {
    const L = lod >= 2 ? 2 : (lod ? 1 : 0);
    if (!p._f) p._f = [[], [], []];
    else if (p._f.length < 3) p._f.push([]);
    if (p._f[L].length) return p._f[L];
    const out = p._f[L];

    if (p.k === 'box') {
      const hw = p.w * 0.5, hh = p.h * 0.5, hd = p.d * 0.5;
      const X = p.x, Y = p.y, Z = p.z;
      const v = [
        [X - hw, Y - hh, Z - hd], [X + hw, Y - hh, Z - hd],
        [X + hw, Y - hh, Z + hd], [X - hw, Y - hh, Z + hd],
        [X - hw, Y + hh, Z - hd], [X + hw, Y + hh, Z - hd],
        [X + hw, Y + hh, Z + hd], [X - hw, Y + hh, Z + hd]
      ];
      out.push({ v: [v[4], v[5], v[6], v[7]], n: [0, 1, 0] });
      out.push({ v: [v[0], v[3], v[2], v[1]], n: [0, -1, 0] });
      out.push({ v: [v[3], v[7], v[6], v[2]], n: [0, 0, 1] });
      out.push({ v: [v[1], v[5], v[4], v[0]], n: [0, 0, -1] });
      out.push({ v: [v[0], v[4], v[7], v[3]], n: [-1, 0, 0] });
      out.push({ v: [v[2], v[6], v[5], v[1]], n: [1, 0, 0] });
      return out;
    }

    if (p.k === 'cyl') {
      const seg = Math.max(5, lod >= 2 ? Math.min(p.seg || 8, 6)
        : (lod ? Math.min(p.seg || 8, 7) : (p.seg || 8)));
      const hh = p.h * 0.5, r2 = (p.r2 === undefined) ? p.r : p.r2;
      const top = [], bot = [];
      for (let i = 0; i < seg; i++) {
        const a = (i / seg) * TAU2;
        top.push([p.x + Math.cos(a) * r2, p.y + hh, p.z + Math.sin(a) * r2]);
        bot.push([p.x + Math.cos(a) * p.r, p.y - hh, p.z + Math.sin(a) * p.r]);
      }
      if (r2 > 0.001) out.push({ v: top, n: [0, 1, 0] });
      out.push({ v: bot.slice().reverse(), n: [0, -1, 0] });
      const slope = (p.r - r2) / Math.max(1, p.h);
      for (let i = 0; i < seg; i++) {
        const j = (i + 1) % seg;
        const a = ((i + 0.5) / seg) * TAU2;
        const nx = Math.cos(a), nz = Math.sin(a);
        const nl = Math.hypot(nx, slope, nz) || 1;
        out.push({ v: [top[i], top[j], bot[j], bot[i]], n: [nx / nl, slope / nl, nz / nl] });
      }
      return out;
    }

    // эллипсоид
    const seg = Math.max(4, lod >= 2 ? Math.min(p.seg, 5) : (lod ? Math.min(p.seg, 6) : p.seg));
    const rings = Math.max(2, lod >= 2 ? Math.min(p.rings, 2) : (lod ? Math.min(p.rings, 2) : p.rings));
    const grid = [];
    for (let i = 0; i <= rings; i++) {
      const phi = -Math.PI / 2 + (i / rings) * Math.PI;
      const cp = Math.cos(phi), sp = Math.sin(phi);
      const row = [];
      for (let j = 0; j < seg; j++) {
        const a = (j / seg) * TAU2;
        row.push([p.x + p.rx * cp * Math.cos(a), p.y + p.ry * sp, p.z + p.rz * cp * Math.sin(a)]);
      }
      grid.push(row);
    }
    for (let i = 0; i < rings; i++) {
      const phi = -Math.PI / 2 + ((i + 0.5) / rings) * Math.PI;
      const cpm = Math.cos(phi), spm = Math.sin(phi);
      for (let j = 0; j < seg; j++) {
        const jj = (j + 1) % seg;
        const a = ((j + 0.5) / seg) * TAU2;
        const nx = cpm * Math.cos(a) / p.rx, ny = spm / p.ry, nz = cpm * Math.sin(a) / p.rz;
        const nl = Math.hypot(nx, ny, nz) || 1;
        out.push({ v: [grid[i][j], grid[i][jj], grid[i + 1][jj], grid[i + 1][j]], n: [nx / nl, ny / nl, nz / nl] });
      }
    }
    return out;
  }

  /* уникальные вершины примитива — для силуэта */
  function vertsOf(p) {
    if (p._v) return p._v;
    const v = [];
    if (p.k === 'box') {
      const hw = p.w * 0.5, hh = p.h * 0.5, hd = p.d * 0.5;
      for (let i = 0; i < 8; i++) {
        v.push([p.x + (i & 1 ? hw : -hw), p.y + (i & 2 ? hh : -hh), p.z + (i & 4 ? hd : -hd)]);
      }
    } else if (p.k === 'cyl') {
      const seg = Math.min(14, Math.max(8, p.seg || 8)), hh = p.h * 0.5;
      const r2 = (p.r2 === undefined) ? p.r : p.r2;
      for (let i = 0; i < seg; i++) {
        const a = (i / seg) * TAU2;
        v.push([p.x + Math.cos(a) * r2, p.y + hh, p.z + Math.sin(a) * r2]);
        v.push([p.x + Math.cos(a) * p.r, p.y - hh, p.z + Math.sin(a) * p.r]);
      }
    } else {
      const seg = Math.min(12, p.seg), rings = Math.max(3, p.rings);
      for (let i = 0; i <= rings; i++) {
        const phi = -Math.PI / 2 + (i / rings) * Math.PI;
        const cp = Math.cos(phi), sp = Math.sin(phi);
        for (let j = 0; j < seg; j++) {
          const a = (j / seg) * TAU2;
          v.push([p.x + p.rx * cp * Math.cos(a), p.y + p.ry * sp, p.z + p.rz * cp * Math.sin(a)]);
        }
      }
    }
    p._v = v;
    return v;
  }

  /* --- отрисовка модели ---
     o: {x,y,scale,yaw,pitch,flash,lod,twoPass,grp:{head:{yaw,pitch,pivot}}}   */
  const SCR = {
    pts: new Float32Array(16384),     // проекции точек граней
    hull: new Float32Array(8192),    // точки силуэтов деталей
    items: [],                       // пул записей о гранях
    partHull: [],                    // силуэты деталей текущего вызова
    idx: [],                         // индексы для сортировки
    seen: [],                        // штамп «силуэт уже нарисован»
    stamp: 0,
    nPts: 0, nHull: 0, nItems: 0
  };

  function hullPath(ctx, buf, off, len) {
    const n = len >> 1;
    if (n < 3) return false;
    // сортировка индексов по x (простая вставками — точек немного)
    const order = [];
    for (let i = 0; i < n; i++) order.push(i);
    order.sort(function (a, b) {
      const ax = buf[off + a * 2], bx = buf[off + b * 2];
      return ax - bx || buf[off + a * 2 + 1] - buf[off + b * 2 + 1];
    });
    const h = [];
    const cross = function (o, a, b) {
      return (buf[off + a * 2] - buf[off + o * 2]) * (buf[off + b * 2 + 1] - buf[off + o * 2 + 1]) -
             (buf[off + a * 2 + 1] - buf[off + o * 2 + 1]) * (buf[off + b * 2] - buf[off + o * 2]);
    };
    const lower = [], upper = [];
    for (let i = 0; i < n; i++) {
      while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], order[i]) <= 0) lower.pop();
      lower.push(order[i]);
    }
    for (let i = n - 1; i >= 0; i--) {
      while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], order[i]) <= 0) upper.pop();
      upper.push(order[i]);
    }
    lower.pop(); upper.pop();
    const hull = lower.concat(upper);
    if (hull.length < 3) return false;
    ctx.beginPath();
    ctx.moveTo(buf[off + hull[0] * 2], buf[off + hull[0] * 2 + 1]);
    for (let i = 1; i < hull.length; i++) ctx.lineTo(buf[off + hull[i] * 2], buf[off + hull[i] * 2 + 1]);
    ctx.closePath();
    return true;
  }

  function draw(ctx, model, o) {
    const parts = model.parts || model;
    const s = o.scale || 1;
    const yaw = o.yaw || 0;
    const pitch = (o.pitch === undefined) ? 0.12 : o.pitch;
    const ox = o.x || 0, oy = o.y || 0;
    const lod = o.lod || 0;
    const cy = Math.cos(yaw), sy = Math.sin(yaw);
    const cp = Math.cos(pitch), sp = Math.sin(pitch);
    const flash = !!o.flash;
    const twoPass = o.twoPass !== false;
    const grp = o.grp || null;

    const pts = SCR.pts, hull = SCR.hull;
    let nPts = 0, nHull = 0, nItems = 0;
    const items = SCR.items;

    for (let i = 0; i < parts.length; i++) {
      const part = parts[i];
      if (lod && part.det) continue;
      const g = (part.g && grp) ? grp[part.g] : null;
      let gcy = 1, gsy = 0, gcp = 1, gsp = 0, gcr = 1, gsr = 0, gpx = 0, gpy = 0, gpz = 0;
      if (g) {
        const gy = g.yaw || 0, gp = g.pitch || 0, gr = g.roll || 0, pv = g.pivot || [0, 0, 0];
        gcy = Math.cos(gy); gsy = Math.sin(gy);
        gcp = Math.cos(gp); gsp = Math.sin(gp);
        gcr = Math.cos(gr); gsr = Math.sin(gr);
        gpx = pv[0]; gpy = pv[1]; gpz = pv[2];
      }

      // --- размер детали по 3D-экстенту: не зависит от поворота, ---
      // --- поэтому LOD-отсечение и обводка не мигают при вращении  ---
      let sz3 = part._sz3;
      if (sz3 === undefined) {
        const vr0 = vertsOf(part);
        let mnx = 1e9, mxx = -1e9, mny = 1e9, mxy = -1e9, mnz = 1e9, mxz = -1e9;
        for (let q0 = 0; q0 < vr0.length; q0++) {
          const vx0 = vr0[q0][0], vy0 = vr0[q0][1], vz0 = vr0[q0][2];
          if (vx0 < mnx) mnx = vx0; if (vx0 > mxx) mxx = vx0;
          if (vy0 < mny) mny = vy0; if (vy0 > mxy) mxy = vy0;
          if (vz0 < mnz) mnz = vz0; if (vz0 > mxz) mxz = vz0;
        }
        sz3 = part._sz3 = (mxx - mnx) + (mxy - mny) + (mxz - mnz);
      }
      if (lod && sz3 * s < (lod >= 2 ? 24 : 13)) continue;
      const size = sz3 * s;
      // --- силуэт детали: точки идут подряд в общий буфер ---
      const vr = vertsOf(part);
      const hOff = nHull, hStart = nHull;
      for (let q = 0; q < vr.length; q++) {
        let x = vr[q][0], y = vr[q][1], z = vr[q][2];
        if (g) {
          let dx = x - gpx, dy = y - gpy; const dz = z - gpz;
          if (gsr) { const rx0 = dx * gcr - dy * gsr, ry0 = dx * gsr + dy * gcr; dx = rx0; dy = ry0; } // roll: рука тянется внутрь к оружию
          const rx = dx * gcy + dz * gsy, rz = -dx * gsy + dz * gcy;
          const ry2 = dy * gcp - rz * gsp, rz2 = dy * gsp + rz * gcp;
          x = gpx + rx; y = gpy + ry2; z = gpz + rz2;
        }
        const vx = x * cy + z * sy, vz = -x * sy + z * cy;
        const py = y * cp - vz * sp, pz = y * sp + vz * cp;
        const per = 1 / (1 + pz * 0.0018);
        hull[nHull] = ox + vx * s * per; hull[nHull + 1] = oy - py * s * per;
        nHull += 2;
      }

      // --- видимые грани ---
      const fs = facesOf(part, lod);
      let drawn = 0;
      for (let f = 0; f < fs.length; f++) {
        const face = fs[f];
        let nx = face.n[0], ny = face.n[1], nz = face.n[2];
        if (g) {
          if (gsr) { const rx0 = nx * gcr - ny * gsr, ry0 = nx * gsr + ny * gcr; nx = rx0; ny = ry0; } // roll для нормалей
          const rx = nx * gcy + nz * gsy, rz = -nx * gsy + nz * gcy;
          const ry2 = ny * gcp - rz * gsp, rz2 = ny * gsp + rz * gcp;
          nx = rx; ny = ry2; nz = rz2;
        }
        const wnx = nx * cy + nz * sy, wnz = -nx * sy + nz * cy;
        const rny = ny * cp - wnz * sp, rnz = ny * sp + wnz * cp;
        if (rnz <= 0.006) continue;

        const fOff = nPts;
        const vs = face.v;
        let fz = 0;
        for (let k = 0; k < vs.length; k++) {
          let x = vs[k][0], y = vs[k][1], z = vs[k][2];
          if (g) {
            let dx = x - gpx, dy = y - gpy; const dz = z - gpz;
            if (gsr) { const rx0 = dx * gcr - dy * gsr, ry0 = dx * gsr + dy * gcr; dx = rx0; dy = ry0; } // roll: рука тянется внутрь к оружию
            const rx = dx * gcy + dz * gsy, rz = -dx * gsy + dz * gcy;
            const ry2 = dy * gcp - rz * gsp, rz2 = dy * gsp + rz * gcp;
            x = gpx + rx; y = gpy + ry2; z = gpz + rz2;
          }
          const vx = x * cy + z * sy, vz = -x * sy + z * cy;
          const py = y * cp - vz * sp, pz = y * sp + vz * cp;
          const per = 1 / (1 + pz * 0.0018);
          pts[nPts] = ox + vx * s * per;
          pts[nPts + 1] = oy - py * s * per;
          nPts += 2;
          fz += pz;
        }
        fz /= vs.length;
        drawn++;
        const lum = 0.64 + 0.56 * Math.max(0, wnx * LIGHT[0] + rny * LIGHT[1] + rnz * LIGHT[2]);
        let it = items[nItems];
        if (!it) { it = items[nItems] = { off: 0, len: 0, z: 0, i: 0, color: '', sz: 0, qz: 0 }; }
        it.off = fOff; it.len = vs.length * 2; it.z = fz; it.i = i; it.sz = size; it.qz = Math.round(fz * 4);
        it.color = flash ? '#ffffff' : shade(part.color, lum);
        nItems++;
      }
      if (!drawn) { nHull = hStart; continue; }
      let ph = SCR.partHull[i];
      if (!ph) ph = SCR.partHull[i] = { hOff: 0, hLen: 0, big: false };
      ph.hOff = hOff; ph.hLen = nHull - hOff;
      ph.big = !part.ns && (size > (lod >= 2 ? 30 : (lod ? 24 : 8)));
    }

    // сортировка граней по глубине (пузырьковая сортировка индексов — стабильна и без мусора)
    const idx = SCR.idx;
    idx.length = nItems;
    for (let i = 0; i < nItems; i++) idx[i] = i;
    idx.sort(function (a, b) { return (items[a].qz - items[b].qz) || (a - b); });

    ctx.lineJoin = 'round';
    ctx.strokeStyle = flash ? '#ffffff' : DARK;
    ctx.lineWidth = Math.max(1.6, (twoPass ? 4.9 : 3.4) * s);

    const stamp = ++SCR.stamp;
    const seen = SCR.seen;
    for (let k = 0; k < nItems; k++) {
      const it = items[idx[k]];
      const ph = SCR.partHull[it.i];
      if (ph && seen[it.i] !== stamp) {
        seen[it.i] = stamp;
        if (ph.big && hullPath(ctx, hull, ph.hOff, ph.hLen)) ctx.stroke();
      }
      ctx.beginPath();
      const off = it.off, len = it.off + it.len;
      ctx.moveTo(pts[off], pts[off + 1]);
      for (let q = off + 2; q < len; q += 2) ctx.lineTo(pts[q], pts[q + 1]);
      ctx.closePath();
      ctx.fillStyle = it.color;
      ctx.fill();
    }
  }

  return { box: box, cyl: cyl, sph: sph, draw: draw, shade: shade, facesOf: facesOf, vertsOf: vertsOf };
})();

/* ============================================================
   4.0.1 МОДЕЛИ БОЙЦОВ: округлые формы + детали
   ============================================================ */
const MODELS3D = (function () {
  const B = M3.box, C = M3.cyl, S = M3.sph;
  const W = '#ffffff';
  // оси конечностей последней собранной базы: get() переносит их в объект модели,
  // иначе drawAt не находит pivots и анимация групп не включается
  let AX = null;
  const INKC = '#2a1d16';

  /* --- корпус: обувь, ноги, бёдра, торс, руки, кисти, плечи --- */
  function base(pal, o) {
    o = o || {};
    const p = [];
    const shoeH = o.shoeH || 8;
    const legH = o.legH || 27;
    const legR = o.legR || 8;
    const legX = o.legX || 12;
    const hipY = shoeH + legH;
    const tH = o.tH || 33;
    const tR = o.tR || 18;
    const torsoY = hipY + tH * 0.5;
    const armR = o.armR || 7;
    const armX = o.armX || (tR + armR + 1);
    const armY = hipY + tH * 0.5;
    const armH = o.armH || tH * 0.9;
    const headRx = o.headRx || 16, headRy = o.headRy || 15, headRz = o.headRz || 15.5;
    const neckH = (o.neckH === undefined) ? 4 : o.neckH;
    const headY = hipY + tH + neckH + headRy;
    const shoe = o.shoe || '#2c2433';

    // ноги — в группы legL/legR: дают шаг при ходьбе и поджатие в прыжке
    p.push(Object.assign(B(legR * 2 + 2, shoeH, legR * 2 + 7, -legX, shoeH * 0.5, 4, shoe), { g: 'legL' }));
    p.push(Object.assign(B(legR * 2 + 2, shoeH, legR * 2 + 7, legX, shoeH * 0.5, 4, shoe), { g: 'legR' }));
    p.push(Object.assign(B(legR * 2 + 3, 2.2, legR * 2 + 8, -legX, 1.3, 4, '#1d1722'), { g: 'legL' }));
    p.push(Object.assign(B(legR * 2 + 3, 2.2, legR * 2 + 8, legX, 1.3, 4, '#1d1722'), { g: 'legR' }));
    p.push(Object.assign(C(legR, legH, 8, -legX, shoeH + legH * 0.5, 0, o.legs || pal.legs), { g: 'legL' }));
    p.push(Object.assign(C(legR, legH, 8, legX, shoeH + legH * 0.5, 0, o.legs || pal.legs), { g: 'legR' }));
    // голенище ботинка и наколенник
    const bootCol = o.boots || pal.bodyDark || pal.legs;
    p.push(Object.assign(B(legR * 2 + 1.8, 3.6, legR * 2 + 8, -legX, shoeH - 0.6, 4, bootCol), { g: 'legL', det: true }));
    p.push(Object.assign(B(legR * 2 + 1.8, 3.6, legR * 2 + 8, legX, shoeH - 0.6, 4, bootCol), { g: 'legR', det: true }));
    p.push(Object.assign(S(legR * 0.96, 3.8, legR * 0.96, 7, 3, -legX, shoeH + legH * 0.5, legR * 0.7, o.knee || '#2b2433', { det: true }), { g: 'legL' }));
    p.push(Object.assign(S(legR * 0.96, 3.8, legR * 0.96, 7, 3, legX, shoeH + legH * 0.5, legR * 0.7, o.knee || '#2b2433', { det: true }), { g: 'legR' }));
    if (o.hips !== false) p.push(S(tR * 0.98, 8, tR * 0.88, 10, 4, 0, hipY - 1, 0, o.hipsColor || o.legs || pal.legs));
    // торс: слегка сужается кверху
    p.push(C(tR, tH, 12, 0, torsoY, 0, o.body || pal.body, { r2: o.tR2 || tR * 0.94 }));
    // воротник и шов на спине: без них со спины боец выглядел бесформенным пятном
    p.push(C(tR * 0.72, 5, 10, 0, hipY + tH - 1, 0, o.collar || pal.bodyDark || pal.accent));
    p.push(B(tR * 0.34, tH * 0.62, 2.2, 0, torsoY, -tR * 0.9, o.collar || pal.bodyDark || pal.accent, { ns: true }));
    if (o.belly) p.push(S(tR * 0.92, tH * 0.4, tR * 0.85, 10, 5, 0, torsoY - tH * 0.12, 3, o.bellyColor || o.body || pal.body, { ns: true }));
    // --- рельеф: грудные, пресс, бицепсы (тон в тон, объём рисует затенение) ---
    if (o.muscles !== false) {
      const mBody = o.muscleTone || o.body || pal.body;
      p.push(S(tR * 0.44, tH * 0.17, tR * 0.36, 6, 3, -tR * 0.4, torsoY + tH * 0.26, tR * 0.6, mBody, { ns: true, det: true }));
      p.push(S(tR * 0.44, tH * 0.17, tR * 0.36, 6, 3, tR * 0.4, torsoY + tH * 0.26, tR * 0.6, mBody, { ns: true, det: true }));
      if (!o.belly) {
        for (let r = 0; r < 3; r++) {
          const ay = torsoY + tH * (0.04 - r * 0.13);
          p.push(S(tR * 0.19, tH * 0.075, tR * 0.17, 6, 3, -tR * 0.2, ay, tR * 0.73, mBody, { ns: true, det: true }));
          p.push(S(tR * 0.19, tH * 0.075, tR * 0.17, 6, 3, tR * 0.2, ay, tR * 0.73, mBody, { ns: true, det: true }));
        }
      }
    }
    // плечи и руки
    p.push(S(armR + 4.5, armR + 4, armR + 4.5, 8, 4, -armX, hipY + tH - armR - 2, 0, o.shoulder || o.body || pal.body));
    p.push(S(armR + 4.5, armR + 4, armR + 4.5, 8, 4, armX, hipY + tH - armR - 2, 0, o.shoulder || o.body || pal.body));
    // руки — в группы armL/armR: машут при ходьбе, отдача при выстреле
    p.push(Object.assign(C(armR, armH, 8, -armX, armY, 0, o.arm || pal.skin), { g: 'armL' }));
    p.push(Object.assign(C(armR, armH, 8, armX, armY, 0, o.arm || pal.skin), { g: 'armR' }));
    p.push(Object.assign(S(armR + 1.6, armR + 1.2, armR + 1.6, 7, 4, -armX, armY - armH * 0.5 - 1, 1, o.hand || pal.skin), { g: 'armL' }));
    p.push(Object.assign(S(armR + 1.6, armR + 1.2, armR + 1.6, 7, 4, armX, armY - armH * 0.5 - 1, 1, o.hand || pal.skin), { g: 'armR' }));
    // бицепс + манжета перчатки — в группе руки, чтобы махали вместе с ней
    const gloveCol = o.glove || pal.bodyDark || pal.legs;
    p.push(Object.assign(S(armR + 1.3, armH * 0.19, armR + 1.2, 7, 3, -armX, armY + armH * 0.16, 0, o.arm || pal.skin, { ns: true, det: true }), { g: 'armL' }));
    p.push(Object.assign(S(armR + 1.3, armH * 0.19, armR + 1.2, 7, 3, armX, armY + armH * 0.16, 0, o.arm || pal.skin, { ns: true, det: true }), { g: 'armR' }));
    p.push(Object.assign(C(armR + 0.8, 3.6, 8, -armX, armY - armH * 0.5 + 1.4, 0.5, gloveCol), { g: 'armL', det: true }));
    p.push(Object.assign(C(armR + 0.8, 3.6, 8, armX, armY - armH * 0.5 + 1.4, 0.5, gloveCol), { g: 'armR', det: true }));

    const m = {
      hipY: hipY, torsoY: torsoY, tH: tH, tR: tR, shoeH: shoeH, legH: legH,
      armX: armX, armR: armR, armY: armY, armH: armH,
      neckY: hipY + tH, headY: headY, headRx: headRx, headRy: headRy, headRz: headRz,
      headTop: headY + headRy, faceZ: headRz * 0.72, pivot: [0, hipY + tH - 1, 1],
      // оси конечностей для анимации
      legL: [-legX, hipY, 0], legR: [legX, hipY, 0],
      armL: [-armX, hipY + tH - armR - 2, 0], armR: [armX, hipY + tH - armR - 2, 0],
      hipYv: hipY, tHv: tH
    };
    AX = { legL: m.legL, legR: m.legR, armL: m.armL, armR: m.armR, hip: [0, hipY, 0] };
    return { p: p, m: m };
  }

  /* --- голова: шея + эллипсоид + базовые черты лица --- */
  function head(m, pal, o) {
    o = o || {};
    const h = [];
    const skin = o.skin || pal.skin;
    if (o.neck !== false) h.push(C(6, 7, 8, 0, m.neckY + 3, 0, skin));
    h.push(S(m.headRx, m.headRy, m.headRz, 11, 6, 0, m.headY, 1, skin));
    if (o.face !== false) {
      const ey = m.headY + (o.eyeY === undefined ? 2 : o.eyeY);
      const ex = o.eyeX || 6.5;
      // точка на поверхности эллипсоида, чтобы черты лица не проваливались внутрь
      const surfAt = function (dx, dy, extra) {
        const u = dx / m.headRx, v = dy / m.headRy;
        const k = Math.max(0.04, 1 - u * u - v * v);
        return m.headRz * Math.sqrt(k) + extra;
      };
      const ez = surfAt(ex, ey - m.headY, 0.2);
      h.push(S(4.2, 4.7, 2.8, 6, 4, -ex, ey, ez - 1.2, W, { ns: true }));
      h.push(S(4.2, 4.7, 2.8, 6, 4, ex, ey, ez - 1.2, W, { ns: true }));
      const irisCol = o.iris || o.pupil || '#26314a';
      h.push(S(2.5, 2.9, 1.8, 5, 3, -ex + 0.3, ey - 0.4, ez + 1.2, irisCol, { ns: true, det: true }));
      h.push(S(2.5, 2.9, 1.8, 5, 3, ex + 0.3, ey - 0.4, ez + 1.2, irisCol, { ns: true, det: true }));
      h.push(S(1.3, 1.5, 1.0, 4, 2, -ex + 0.5, ey - 0.5, ez + 2.1, INKC, { ns: true, det: true }));
      h.push(S(1.3, 1.5, 1.0, 4, 2, ex + 0.5, ey - 0.5, ez + 2.1, INKC, { ns: true, det: true }));
      // блик в глазу — взгляд становится живым
      h.push(S(0.9, 1.0, 0.7, 4, 2, -ex - 0.5, ey + 0.7, ez + 2.5, W, { ns: true, det: true }));
      h.push(S(0.9, 1.0, 0.7, 4, 2, ex - 0.5, ey + 0.7, ez + 2.5, W, { ns: true, det: true }));
      if (o.brow !== false) {
        h.push(B(7.4, 2.6, 2.6, -ex, ey + 5.6, surfAt(ex, ey + 5.6 - m.headY, 0.6), o.browColor || pal.hair, { ns: true, det: true }));
        h.push(B(7.4, 2.6, 2.6, ex, ey + 5.6, surfAt(ex, ey + 5.6 - m.headY, 0.6), o.browColor || pal.hair, { ns: true, det: true }));
      }
      if (o.mouth !== false) h.push(B(o.mouthW || 9, 2.6, 2.6, 0, ey - 6.5, surfAt(0, ey - 6.5 - m.headY, 0.6), o.mouthColor || '#8a4a3a', { ns: true, det: true }));
      // нос
      if (o.nose !== false) h.push(S(3.2, 2.8, 3.4, 6, 4, 0, ey - 3.2, surfAt(0, ey - 3.2 - m.headY, 0.4), pal.skin, { ns: true, det: true }));
    }
    return h;
  }

  /* причёска: объём сверху и на затылке */
  function hairMass(m, color, o) {
    o = o || {};
    const k = o.k || 1;
    return [
      S(m.headRx * (1 + 0.06 * k), 9 * k, m.headRz * (1 + 0.06 * k), 10, 4, 0, m.headY + m.headRy * (0.42 + 0.05 * k), -1, color),
      S(m.headRx * 0.94, m.headRy * 0.72, m.headRz * 0.62, 9, 4, 0, m.headY + m.headRy * 0.1, -m.headRz * 0.45, color)
    ];
  }

  /* оружие в правой руке (ствол вдоль +z) */
  function gun(m, pal, o) {
    o = o || {};
    const g = [];
    const x = m.armX, y = m.armY - m.armH * 0.5 + 2, z0 = 3;
    const L = o.len || 26, R = o.r || 3.6;
    g.push(B(o.w || 7, o.h || 8, L * 0.55, x, y + 1, z0 + L * 0.28, o.color || pal.gun));
    g.push(C(R, L, 8, x, y + 2, z0 + L * 0.55 + R, o.barrel || '#3a3448', { r2: R * 0.8 }));
    g.push(B(9, 7, 8, x, y - 3, z0 + L * 0.22, o.accent || pal.gunAccent));
    g.push(B(6, 9, 6, x, y - 6, z0 + 1, '#2a2333'));
    g.push(B(4, 3, 4, x, y + 5.5, z0 + L * 0.55, '#d8dee9'));
    for (let i = 0; i < g.length; i++) g[i].g = 'armR';
    return { parts: g, pivot: [x, y, 0] };
  }

  /* ---------------- 1. МАЙК: толстый качок с дробовиком ---------------- */
  function mike(pal) {
    const b = base(pal, { tR: 22, tH: 32, legR: 9.5, legX: 12.5, legH: 26, armR: 8, armX: 26, belly: true, body: pal.body, shoulder: pal.body });
    const m = b.m, p = b.p;
    p.push(B(50, 7, 34, 0, m.hipY + 2, 1, pal.bodyDark));                           // ремень
    p.push(B(9, 9, 4, 0, m.hipY + 2, 18, pal.accent));                               // пряжка
    for (let i = -1; i <= 1; i++) p.push(B(4, 9, 4, i * 8, m.hipY + 2, 17, '#c9a227')); // патроны
    p.push(B(7, 26, 3, -9, m.torsoY + 8, 15, pal.bodyDark, { ns: true, }));          // лямка
    const h = head(m, pal, { eyeX: 6.8, eyeY: 1.5 });
    // шапка волос + борода
    hairMass(m, pal.hair, { k: 1.15 }).forEach(function (x) { h.push(x); });
    h.push(S(m.headRx * 0.55, 7, m.headRz * 0.6, 8, 4, 0, m.headY + m.headRy * 0.85, -2, pal.hair));
    h.push(S(m.headRx * 0.8, 8, m.headRz * 0.65, 8, 4, 0, m.headY - m.headRy * 0.55, m.faceZ - 1, pal.hair, { ns: true }));
    // нос
    h.push(S(3.4, 3, 3.6, 6, 4, 0, m.headY + 0.5, m.faceZ + 3, pal.skin, { ns: true }));
    const g = gun(m, pal, { len: 30, w: 8, h: 9, barrel: '#4c4459' });
    return { parts: p.concat(h, g.parts), head: m.pivot, arm: g.pivot };
  }

  /* ---------------- 2. ОТТО: безумный учёный ---------------- */
  function otto(pal) {
    const b = base(pal, { tR: 18, tH: 33, legR: 8, legX: 11, legH: 26, armR: 6.5, body: '#eef4ff', shoulder: '#eef4ff', arm: pal.skin, tR2: 17 });
    const m = b.m, p = b.p;
    p.push(B(12, 30, 4, 0, m.torsoY + 1, 16, pal.body));                              // рубашка под халатом
    p.push(B(13, 13, 3, -6, m.torsoY + 5, 18, '#eef4ff'));                            // отвороты
    p.push(B(13, 13, 3, 6, m.torsoY + 5, 18, '#eef4ff'));
    p.push(B(8, 6, 3, 0, m.torsoY + 6, 19, pal.accent, { ns: true }));                // бейдж
    p.push(C(6, 10, 7, -m.armX - 2, m.armY - m.armH * 0.5 + 4, 6, '#cfe8ff', { ns: true })); // колба
    p.push(C(4.6, 5, 7, -m.armX - 2, m.armY - m.armH * 0.5 + 1.5, 6, pal.accent, { ns: true }));
    const h = head(m, pal, { eyeX: 6.2 });
    // гогглы
    h.push(C(5.4, 3, 8, -6.4, m.headY + 7, m.faceZ + 3, '#5c6470'));
    h.push(C(5.4, 3, 8, 6.4, m.headY + 7, m.faceZ + 3, '#5c6470'));
    h.push(C(4, 1.6, 8, -6.4, m.headY + 7, m.faceZ + 4.6, '#bff4ff', { ns: true }));
    h.push(C(4, 1.6, 8, 6.4, m.headY + 7, m.faceZ + 4.6, '#bff4ff', { ns: true }));
    h.push(B(14, 2.4, 2.4, 0, m.headY + 7, m.faceZ + 3, pal.accent, { ns: true }));
    // вихры
    hairMass(m, pal.hair, { k: 1 }).forEach(function (x) { h.push(x); });
    h.push(S(7, 9, 7, 7, 4, -8, m.headY + m.headRy * 0.95, -2, pal.hair));
    h.push(S(6, 8, 6, 7, 4, 6, m.headY + m.headRy * 1.1, 1, pal.hair));
    h.push(S(5, 7, 5, 6, 4, -1, m.headY + m.headRy * 1.35, -4, pal.hair));
    const g = gun(m, pal, { len: 20, w: 6, h: 7, barrel: '#5a6474' });
    return { parts: p.concat(h, g.parts), head: m.pivot, arm: g.pivot };
  }

  /* ---------------- 3. АМОНИМУС: хакер в капюшоне ---------------- */
  function anon(pal) {
    const b = base(pal, { tR: 19, tH: 33, legR: 8, legX: 11, legH: 26, armR: 6.5, body: pal.body, shoulder: pal.body, hipsColor: pal.bodyDark });
    const m = b.m, p = b.p;
    p.push(S(15, 8, 12, 8, 4, 0, m.torsoY - 10, 14, pal.bodyDark, { ns: true }));      // карман
    p.push(B(3, 12, 2.6, -5, m.torsoY + 6, 18, pal.accent, { ns: true }));             // шнурки
    p.push(B(3, 12, 2.6, 5, m.torsoY + 6, 18, pal.accent, { ns: true }));
    p.push(B(16, 4, 2.6, 0, m.torsoY + 10, 17.5, pal.accent, { ns: true }));           // свечение
    p.push(B(9, 4, 2.6, 0, m.torsoY + 2, 17.5, pal.accent, { ns: true }));
    // ноутбук
    p.push(B(22, 3, 15, 0, m.armY - m.armH * 0.5 + 2, 15, '#b9c2cf'));
    p.push(B(22, 13, 2.5, 0, m.armY - m.armH * 0.5 + 9, 21, '#2b3242'));
    p.push(B(18, 9, 1.6, 0, m.armY - m.armH * 0.5 + 9, 22.4, pal.accent, { ns: true }));
    p.push(B(12, 2, 1.6, -2, m.armY - m.armH * 0.5 + 11, 23.2, '#0d2a12', { ns: true }));
    const h = head(m, pal, { eyeX: 6.4 });
    // капюшон
    h.push(S(m.headRx + 4, m.headRy + 4, m.headRz + 3, 10, 5, 0, m.headY + 1, -3, pal.body));
    h.push(S(m.headRx + 2, 6, m.headRz + 1, 9, 4, 0, m.headY + m.headRy * 0.9, -4, pal.bodyDark));
    // маска
    h.push(S(m.headRx * 0.78, m.headRy * 0.68, 6, 9, 5, 0, m.headY - 1, m.faceZ + 3, pal.skin, { ns: true }));
    h.push(B(7, 4.4, 2.4, -6, m.headY + 2, m.faceZ + 7, '#1b1f2b', { ns: true }));
    h.push(B(7, 4.4, 2.4, 6, m.headY + 2, m.faceZ + 7, '#1b1f2b', { ns: true }));
    h.push(B(13, 2.4, 2.4, 0, m.headY - 6, m.faceZ + 7, '#1b1f2b', { ns: true }));
    return { parts: p.concat(h), head: m.pivot };
  }

  /* ---------------- 4. ЗЕСУС: качок из древности ---------------- */
  function zeus(pal) {
    const b = base(pal, { tR: 21, tH: 32, legR: 9, legX: 12, legH: 25, armR: 8.5, armX: 25, body: pal.skin, shoulder: pal.skin, arm: pal.skin, hipsColor: pal.legs, hips: true });
    const m = b.m, p = b.p;
    p.push(C(21.5, 13, 12, 0, m.hipY + 2, 0, pal.legs, { r2: 21 }));                   // шорты
    p.push(S(15, 11, 11, 10, 5, -8, m.torsoY + 8, 9, pal.skin, { ns: true }));         // грудь
    p.push(S(15, 11, 11, 10, 5, 8, m.torsoY + 8, 9, pal.skin, { ns: true }));
    p.push(S(6, 4, 5, 7, 3, -5, m.torsoY - 4, 12, pal.skin, { ns: true }));            // пресс
    p.push(S(6, 4, 5, 7, 3, 5, m.torsoY - 4, 12, pal.skin, { ns: true }));
    p.push(B(5, 12, 2.6, 0, m.torsoY + 4, 15, pal.accent, { ns: true }));              // молния
    // браслеты и кулаки
    p.push(C(9, 5, 9, -m.armX, m.armY - m.armH * 0.5 + 4, 0, '#c9a227'));
    p.push(C(9, 5, 9, m.armX, m.armY - m.armH * 0.5 + 4, 0, '#c9a227'));
    const h = head(m, pal, { eyeX: 6.6, eyeY: -1, browColor: pal.hair });
    h.push(C(m.headRx + 0.8, 5, 14, 0, m.headY + m.headRy * 0.62, 1, pal.accent));      // повязка
    hairMass(m, pal.hair, { k: 0.9 }).forEach(function (x) { h.push(x); });
    h.push(S(m.headRx * 0.85, 8, m.headRz * 0.7, 9, 4, 0, m.headY - m.headRy * 0.55, m.faceZ - 2, pal.hair, { ns: true }));
    h.push(S(3.6, 3.2, 3.8, 6, 4, 0, m.headY + 0.5, m.faceZ + 3, pal.skin, { ns: true }));
    return { parts: p.concat(h), head: m.pivot };
  }

  /* ---------------- 5. ЖИРИТ: толстый кот ---------------- */
  function mikrt(pal) {
    const p = [];
    const legR = 10, legH = 14;
    p.push(C(legR, legH, 8, -11, legH * 0.5 + 8, 2, pal.body));
    p.push(C(legR, legH, 8, 11, legH * 0.5 + 8, 2, pal.body));
    p.push(S(12, 7, 13, 8, 4, -11, 9, 9, W, { ns: true }));                            // лапки
    p.push(S(12, 7, 13, 8, 4, 11, 9, 9, W, { ns: true }));
    const bodyY = 46;
    p.push(S(28, 26, 24, 12, 6, 0, bodyY, 0, pal.body));                               // тело
    p.push(S(20, 18, 12, 10, 5, 0, bodyY - 3, 14, W, { ns: true }));                   // пузо
    p.push(S(11, 11, 10, 8, 4, -26, bodyY - 6, 8, pal.body));                          // лапы-кулаки
    p.push(S(11, 11, 10, 8, 4, 26, bodyY - 6, 8, pal.body));
    // хвост
    p.push(S(6, 7, 6, 7, 4, 7, bodyY - 12, -24, pal.body));
    p.push(S(6.5, 7, 6.5, 7, 4, 14, bodyY - 2, -27, pal.body));
    p.push(S(8, 8, 8, 8, 4, 23, bodyY + 9, -24, pal.hair));
    const m = { headY: bodyY + 34, headRx: 21, headRy: 19, headRz: 18, faceZ: 14, pivot: [0, bodyY + 18, 0] };
    const h = [];
    h.push(S(m.headRx, m.headRy, m.headRz, 10, 6, 0, m.headY, 1, pal.body));           // голова
    h.push(S(m.headRx * 0.95, 7, m.headRz * 0.9, 10, 4, 0, m.headY + m.headRy * 0.55, -2, pal.hair)); // пятно
    h.push(C(10, 15, 6, -14, m.headY + 15, 0, pal.body, { r2: 1 }));                   // уши
    h.push(C(10, 15, 6, 14, m.headY + 15, 0, pal.body, { r2: 1 }));
    h.push(C(6, 10, 6, -14, m.headY + 14, 2, pal.accent, { r2: 0.6 }));
    h.push(C(6, 10, 6, 14, m.headY + 14, 2, pal.accent, { r2: 0.6 }));
    h.push(S(13, 10, 9, 9, 4, 0, m.headY - 6, 15, W, { ns: true }));                   // морда
    h.push(C(4, 5, 6, 0, m.headY - 3, 22, '#ff9fb0', { r2: 0.6, ns: true }));          // нос
    h.push(B(2.6, 7, 2.6, 0, m.headY - 10, 22, '#6b4a4a', { ns: true }));             // рот
    h.push(B(22, 2, 2, -13, m.headY - 8, 19, '#b8b8c2', { ns: true }));                // усы
    h.push(B(22, 2, 2, 13, m.headY - 10, 19, '#b8b8c2', { ns: true }));
    h.push(S(4.6, 5, 3.4, 7, 4, -7.6, m.headY - 1, 15, '#7dff8a', { ns: true }));      // глаза
    h.push(S(4.6, 5, 3.4, 7, 4, 7.6, m.headY - 1, 15, '#7dff8a', { ns: true }));
    h.push(S(2.2, 3.2, 2, 6, 3, -7.6, m.headY - 1, 17.4, '#1d2a18', { ns: true }));
    h.push(S(2.2, 3.2, 2, 6, 3, 7.6, m.headY - 1, 17.4, '#1d2a18', { ns: true }));
    return { parts: p.concat(h), head: m.pivot };
  }

  /* ---------------- 6. ЕЛЕНА: полицейская ---------------- */
  function elena(pal) {
    const b = base(pal, { tR: 18, tH: 33, legR: 8, legX: 11, legH: 26, armR: 6.5, body: pal.body, shoulder: pal.bodyDark });
    const m = b.m, p = b.p;
    p.push(B(3, 26, 3, 0, m.torsoY, 17, pal.bodyDark, { ns: true }));                  // молния куртки
    p.push(B(9, 8, 3, -10, m.torsoY + 7, 16, pal.accent, { ns: true }));               // значок
    p.push(C(19, 4, 12, 0, m.hipY + 3, 0, '#3a2a1a'));                                 // ремень
    p.push(B(10, 7, 3, 0, m.hipY + 3, 18, '#c9a227', { ns: true }));
    const h = head(m, pal, { eyeX: 6.4, mouthColor: '#b05a5a' });
    hairMass(m, pal.hair, { k: 1.05 }).forEach(function (x) { h.push(x); });
    h.push(S(7, 9, 7, 8, 4, 0, m.headY + 3, -m.headRz - 3, pal.hair, { ns: true }));   // хвостик
    h.push(C(m.headRx + 12, 3.4, 14, 0, m.headTop + 1, 1, '#6b4a2a'));                 // поля шляпы
    h.push(C(m.headRx * 0.72, 11, 12, 0, m.headTop + 7, 1, '#7d5731', { r2: m.headRx * 0.66 }));
    h.push(C(m.headRx * 0.73, 3, 12, 0, m.headTop + 3, 1, pal.accent));
    const g = gun(m, pal, { len: 18, w: 6, h: 7, barrel: '#aab4c2', color: '#8c96a6' });
    g.parts.push(Object.assign(C(4.4, 5, 8, m.armX, m.armY - m.armH * 0.5 + 7, 12, '#6b7484'), { g: 'arm' })); // барабан
    return { parts: p.concat(h, g.parts), head: m.pivot, arm: g.pivot };
  }

  /* ---------------- 7. РОБОТ06: аниматроник ---------------- */
  function robot(pal) {
    const b = base(pal, { tR: 19, tH: 33, legR: 8.5, legX: 11.5, legH: 26, armR: 7, body: pal.body, shoulder: pal.bodyDark, arm: pal.bodyDark, hips: false });
    const m = b.m, p = b.p;
    p.push(C(19, 9, 10, 0, m.hipY + 1, 0, pal.bodyDark));
    p.push(S(9, 9, 9, 8, 5, -m.armX, m.armY + m.armH * 0.5, 0, pal.bodyDark));         // суставы
    p.push(S(9, 9, 9, 8, 5, m.armX, m.armY + m.armH * 0.5, 0, pal.bodyDark));
    p.push(C(8, 6, 8, 0, m.neckY + 1, 0, pal.bodyDark));
    p.push(B(20, 16, 4, 0, m.torsoY + 2, 15, '#8c96a6'));                              // панель
    p.push(C(3, 2, 8, -5, m.torsoY + 5, 18, pal.accent, { ns: true }));
    p.push(C(3, 2, 8, 5, m.torsoY + 5, 18, pal.accent, { ns: true }));
    p.push(B(12, 3, 2.6, 0, m.torsoY - 3, 18, '#5b6470', { ns: true }));
    for (let i = 0; i < 3; i++) p.push(B(3, 7, 2.6, -6 + i * 6, m.torsoY - 8, 17, '#7c8698', { ns: true })); // вентиляция
    const h = [];
    h.unshift(C(15, 20, 10, 0, m.headY, 1, pal.body));                                  // голова-цилиндр
    h.unshift(S(15, 8, 15, 10, 4, 0, m.headY + 10, 1, pal.body));                       // купол
    h.push(B(22, 13, 3.4, 0, m.headY + 1, m.faceZ + 4, '#7c8698'));                     // лицо
    h.push(S(3.4, 3.4, 2.4, 6, 4, -6.5, m.headY + 3, m.faceZ + 8, pal.accent, { ns: true })); // глаза
    h.push(S(3.4, 3.4, 2.4, 6, 4, 6.5, m.headY + 3, m.faceZ + 8, pal.accent, { ns: true }));
    h.push(B(12, 3, 2.4, 0, m.headY - 5, m.faceZ + 8, '#41474f', { ns: true }));        // рот
    h.push(C(2, 12, 6, 0, m.headTop + 8, 0, '#5b6470'));                               // антенна
    h.push(S(4, 4, 4, 8, 5, 0, m.headTop + 15, 0, pal.accent));
    return { parts: p.concat(h), head: m.pivot };
  }

  /* ---------------- 8. ВЕТЕРОК: супергерой воздуха ---------------- */
  function veter(pal) {
    const b = base(pal, { tR: 18, tH: 33, legR: 8, legX: 11, legH: 26, armR: 6.5, body: pal.body, shoulder: pal.body, hipsColor: pal.bodyDark });
    const m = b.m, p = b.p;
    // плащ: три вложенных слоя
    p.push(S(26, 26, 8, 12, 5, 0, m.torsoY + 2, -15, pal.bodyDark));
    p.push(S(23, 20, 7, 12, 4, 0, m.torsoY - 14, -17, pal.bodyDark));
    p.push(S(19, 14, 6, 12, 4, 0, m.torsoY - 26, -19, pal.bodyDark));
    p.push(C(15, 8, 10, 0, m.neckY + 1, -2, pal.bodyDark));                             // воротник
    p.push(C(19, 4, 12, 0, m.hipY + 3, 0, pal.accent));                                 // пояс
    p.push(B(5, 14, 2.6, -6, m.torsoY + 3, 17, pal.accent, { ns: true }));              // эмблема
    p.push(B(5, 9, 2.6, 1, m.torsoY + 6, 17, pal.accent, { ns: true }));
    p.push(B(5, 5, 2.6, 8, m.torsoY + 9, 17, pal.accent, { ns: true }));
    p.push(B(9, 6, 2.6, 0, m.torsoY + 8, 16, pal.bodyDark, { ns: true }));
    const h = head(m, pal, { eyeX: 6.4, pupil: '#2f4a6a', mouthColor: '#c98a6a' });
    hairMass(m, pal.hair, { k: 1 }).forEach(function (x) { h.push(x); });
    h.push(S(8, 8, 8, 8, 4, -10, m.headY + m.headRy * 0.85, -3, pal.hair));
    h.push(S(7, 7, 7, 8, 4, 9, m.headY + m.headRy * 0.75, -5, pal.hair));
    h.push(S(5, 9, 5, 7, 4, -4, m.headY + m.headRy * 1.1, -6, pal.hair));
    const g = gun(m, pal, { len: 18, w: 6, h: 7, barrel: '#5a7dab' });
    return { parts: p.concat(h, g.parts), head: m.pivot, arm: g.pivot };
  }

  /* ---------------- 9. ВОЗДУХАН: воин планеты ---------------- */
  function airman(pal) {
    const b = base(pal, { tR: 20, tH: 33, legR: 8.5, legX: 11.5, legH: 26, armR: 7, body: pal.body, shoulder: pal.bodyDark, arm: pal.bodyDark, shoe: '#181a22' });
    const m = b.m, p = b.p;
    p.push(S(12, 10, 12, 8, 5, -m.armX - 1, m.armY + m.armH * 0.5 - 1, 0, pal.bodyDark)); // наплечники
    p.push(S(12, 10, 12, 8, 5, m.armX + 1, m.armY + m.armH * 0.5 - 1, 0, pal.bodyDark));
    p.push(S(4, 4, 4, 7, 4, -m.armX - 1, m.armY + m.armH * 0.5 + 6, 5, pal.accent, { ns: true }));
    p.push(S(4, 4, 4, 7, 4, m.armX + 1, m.armY + m.armH * 0.5 + 6, 5, pal.accent, { ns: true }));
    p.push(B(26, 22, 4, 0, m.torsoY + 2, 16, pal.bodyDark));                            // нагрудник
    p.push(S(5, 5, 4, 8, 4, 0, m.torsoY + 5, 18, pal.accent, { ns: true }));            // ядро
    p.push(B(3, 14, 2.6, -9, m.torsoY - 4, 17, '#41474f', { ns: true }));
    p.push(B(3, 14, 2.6, 9, m.torsoY - 4, 17, '#41474f', { ns: true }));
    // рюкзак
    p.push(S(14, 15, 9, 10, 5, 0, m.torsoY + 4, -15, pal.bodyDark));
    p.push(C(5, 12, 8, -7, m.torsoY + 2, -18, '#39404f'));
    p.push(C(5, 12, 8, 7, m.torsoY + 2, -18, '#39404f'));
    const h = [];
    h.push(S(m.headRx + 5, m.headRy + 5, m.headRz + 4, 10, 6, 0, m.headY + 1, 0, pal.body)); // шлем
    h.push(S(m.headRx - 1, 8, 7, 10, 5, 0, m.headY + 2, m.faceZ + 3, '#41474f', { ns: true })); // визор
    h.push(B(20, 4.4, 3, 0, m.headY + 3, m.faceZ + 8, pal.accent, { ns: true }));
    h.push(S(5, 9, 5, 7, 4, 0, m.headY + m.headRy + 6, 1, pal.accent));                  // гребень
    h.push(C(2.6, 14, 6, -m.headRx - 2, m.headY - 2, -2, '#5b6470'));                   // шланги
    h.push(C(2.6, 14, 6, m.headRx + 2, m.headY - 2, -2, '#5b6470'));
    const g = gun(m, pal, { len: 24, w: 7, h: 8, barrel: '#39404f' });
    return { parts: p.concat(h, g.parts), head: m.pivot, arm: g.pivot };
  }

  const BUILD = { mike: mike, otto: otto, anon: anon, zeus: zeus, mikrt: mikrt, elena: elena, robot: robot, veter: veter, airman: airman };
  const built = {};

  function get(id, pal) {
    if (!built[id]) {
      const f = BUILD[id] || mike;
      const mdl = f(pal || CHARACTERS[0].palette);
      if (AX) {
        mdl.legL = AX.legL; mdl.legR = AX.legR;
        mdl.armL = AX.armL; mdl.armR = AX.armR; mdl.hip = AX.hip;
      }
      built[id] = mdl;
    }
    return built[id];
  }

  return { get: get, build: BUILD };
})();

/* Плоские 2D-модели (LOOKS) удалены: бойцы рисуются трёхмерными моделями MODELS3D. */

