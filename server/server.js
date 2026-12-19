'use strict';
/* ============================================================
   StarKiller-2 — сервер мультиплеера (матчмейкинг + ретрансляция)
   Один процесс: раздаёт статику игры (index.html, css/, js/)
   и держит WebSocket для глобального поиска матча.
   Подходит для бесплатного тарифа Render (Web Service).

   Протокол (JSON):
   клиент → сервер:
     {t:'queue', name, look}          встать в очередь поиска матча
     {t:'cancel'}                     выйти из очереди
     {t:'leave'}                      покинуть комнату (матч)
     {t:'state', ...}                 снимок своего бойца (~20/сек)
     {t:'fire', k, s, a}              анимация выстрела/супера
     {t:'hit', target, dmg, ...}      урон по сопернику (от стрелка)
     {t:'dead'}                       свой боец погиб
     {t:'ping', ts}                   замер задержки
   сервер → клиент:
     {t:'queued', inQueue}
     {t:'matchfound', room, slot, mapId, players:[{slot,name,look}]}
     {t:'relay', from, m}             чужой пакет (state/fire/hit/dead)
     {t:'peerleft', slot}             соперник вышел/отключился
     {t:'pong', ts}
     {t:'error', message}
   ============================================================ */
const http = require('http');
const fs = require('fs');
const path = require('path');
const { WebSocketServer } = require('ws');

const PORT = parseInt(process.env.PORT || '3000', 10);
const ROOM_SIZE = Math.max(2, parseInt(process.env.NET_ROOM_SIZE || '2', 10));
const ROOT = path.resolve(__dirname, '..'); // репозиторий: index.html, css/, js/
// id карт должны совпадать с MAPS в js/02-map.js
const MAP_IDS = ['carambola', 'crossroads', 'canyon', 'cacti', 'ruins'];

// ---------------- статика + health ----------------
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon'
};
const server = http.createServer((req, res) => {
  const url = decodeURIComponent((req.url || '/').split('?')[0]);
  if (url === '/health') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({
      ok: true, queue: queue.length, rooms: rooms.size,
      roomSize: ROOM_SIZE, uptime: Math.round(process.uptime())
    }));
    return;
  }
  const rel = url === '/' ? 'index.html' : url.replace(/^\/+/, '');
  if (!/\.(html|css|js|json|svg|png|ico)$/.test(rel)) {
    res.writeHead(404); res.end('not found'); return;
  }
  const file = path.resolve(ROOT, rel);
  if (file !== ROOT && !file.startsWith(ROOT + path.sep)) {
    res.writeHead(403); res.end('forbidden'); return;
  }
  fs.readFile(file, (err, data) => {
    if (err) { res.writeHead(404); res.end('not found'); return; }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream' });
    res.end(data);
  });
});

// ---------------- матчмейкинг и комнаты ----------------
const queue = [];           // записи {ws, name, look, since}
const rooms = new Map();    // roomId -> {id, mapId, members: Map<slot, rec>}
let roomSeq = 0;

function send(ws, obj) {
  if (ws.readyState === 1) ws.send(JSON.stringify(obj));
}
function cleanStr(v, max) {
  const s = String(v == null ? '' : v).slice(0, max || 32).trim();
  return s;
}
function rateOk(rec, kind, maxPerSec, now) {
  if (now - rec.winStart >= 1000) { rec.winStart = now; rec.cnt = {}; }
  rec.cnt[kind] = (rec.cnt[kind] || 0) + 1;
  return rec.cnt[kind] <= maxPerSec;
}

function tryFormRooms() {
  while (queue.length >= ROOM_SIZE) {
    const members = queue.splice(0, ROOM_SIZE);
    const roomId = 'r' + (++roomSeq) + Date.now().toString(36).slice(-4);
    const mapId = MAP_IDS[Math.floor(Math.random() * MAP_IDS.length)];
    const room = { id: roomId, mapId, members: new Map() };
    rooms.set(roomId, room);
    const players = members.map((rec, slot) => {
      rec.slot = slot; rec.room = room; rec.queued = false;
      room.members.set(slot, rec);
      return { slot, name: rec.name, look: rec.look };
    });
    for (const rec of members) {
      send(rec.ws, { t: 'matchfound', room: roomId, slot: rec.slot, mapId, players });
    }
    console.log('[rooms] formed', roomId, 'map=' + mapId, players.map(p => p.name).join(' vs '));
  }
}

function removeFromQueue(rec) {
  const i = queue.indexOf(rec);
  if (i >= 0) queue.splice(i, 1);
  rec.queued = false;
}

function dissolveRoom(room, exceptRec) {
  if (!room) return;
  rooms.delete(room.id);
  for (const rec of room.members.values()) {
    if (rec.room === room) { rec.room = null; rec.slot = -1; }
  }
  room.members.clear();
}

function leaveRoom(rec, notifyOthers) {
  const room = rec.room;
  if (!room) return;
  const slot = rec.slot;
  rec.room = null; rec.slot = -1;
  room.members.delete(slot);
  if (notifyOthers) {
    for (const other of room.members.values()) send(other.ws, { t: 'peerleft', slot });
  }
  dissolveRoom(room);
  console.log('[rooms] dissolved', room.id, '(slot ' + slot + ' left)');
}

function relayToRoom(rec, msg, onlySlot) {
  const room = rec.room;
  if (!room) return;
  for (const [slot, other] of room.members) {
    if (other === rec) continue;
    if (onlySlot !== undefined && slot !== onlySlot) continue;
    send(other.ws, { t: 'relay', from: rec.slot, m: msg });
  }
}

const wss = new WebSocketServer({ server, maxPayload: 16384 });

wss.on('connection', (ws) => {
  const rec = {
    ws, name: 'Игрок', look: 'otto', queued: false,
    slot: -1, room: null, winStart: Date.now(), cnt: {}
  };
  ws._rec = rec;

  ws.on('message', (data) => {
    let msg;
    try { msg = JSON.parse(data.toString()); } catch (e) { return; }
    if (!msg || typeof msg.t !== 'string') return;
    const now = Date.now();

    switch (msg.t) {
      case 'queue': {
        rec.name = cleanStr(msg.name, 24) || 'Игрок';
        rec.look = cleanStr(msg.look, 16) || 'otto';
        if (!rec.queued && !rec.room) {
          rec.queued = true; rec.since = now;
          queue.push(rec);
        }
        send(ws, { t: 'queued', inQueue: queue.length });
        tryFormRooms();
        break;
      }
      case 'cancel':
        removeFromQueue(rec);
        break;
      case 'leave':
        removeFromQueue(rec);
        leaveRoom(rec, true);
        break;
      case 'ping':
        if (rateOk(rec, 'ping', 10, now)) send(ws, { t: 'pong', ts: msg.ts || 0 });
        break;
      case 'state':
        if (rec.room && rateOk(rec, 'state', 90, now)) relayToRoom(rec, msg);
        break;
      case 'fire':
        if (rec.room && rateOk(rec, 'fire', 40, now)) relayToRoom(rec, msg);
        break;
      case 'hit': {
        if (!rec.room || !rateOk(rec, 'hit', 80, now)) break;
        const target = Number.isInteger(msg.target) ? msg.target : undefined;
        relayToRoom(rec, msg, target);
        break;
      }
      case 'dead': {
        if (!rec.room || !rateOk(rec, 'dead', 5, now)) break;
        const room = rec.room;
        relayToRoom(rec, msg);       // соперник узнаёт о гибели -> победа
        dissolveRoom(room);          // матч завершён: комната больше не нужна
        console.log('[rooms] dissolved', room.id, '(dead reported by slot ' + rec.slot + ')');
        break;
      }
      default:
        send(ws, { t: 'error', message: 'unknown message type' });
    }
  });

  ws.on('close', () => {
    removeFromQueue(rec);
    leaveRoom(rec, true);
  });
  ws.on('error', () => { /* close прилетит следом */ });
});

// ---------------- запуск ----------------
server.listen(PORT, '0.0.0.0', () => {
  console.log('[server] StarKiller-2 listening on port ' + PORT + ' (roomSize=' + ROOM_SIZE + ')');
});

function shutdown() {
  console.log('[server] shutting down');
  wss.clients.forEach((c) => { try { c.close(); } catch (e) { /* noop */ } });
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(0), 3000).unref();
}
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
