import http from 'http';
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { WebSocketServer } from 'ws';
import * as E from './public/engine.js';

const PORT = process.env.PORT || 8080;
const ROOT = process.env.SITE_DIR || path.join(process.cwd(), 'public');
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.png': 'image/png', '.svg': 'image/svg+xml', '.json': 'application/json' };
const rooms = new Map();
const ALPHA = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function newCode() {
  let s = '';
  for (let i = 0; i < 5; i++) s += ALPHA[Math.floor(Math.random() * ALPHA.length)];
  return rooms.has(s) ? newCode() : s;
}
function newRoom() {
  const r = { state: E.newState(), players: new Map(), hostId: null, last: Date.now() };
  r.timer = setInterval(() => {
    const s = r.state;
    if (!s.started || s.phase === 'over' || !s.turnStart) return;
    const secs = (s.settings && s.settings.turnSeconds) || 0;
    if (secs > 0 && Date.now() - s.turnStart > secs * 1000) { E.endTurn(s); broadcast(r); }
  }, 2000);
  return r;
}
function broadcast(r) {
  const msg = JSON.stringify({ type: 'state', state: r.state });
  for (const p of r.players.values()) { if (p.ws && p.ws.readyState === 1) p.ws.send(msg); }
}
function send(ws, obj) { try { if (ws.readyState === 1) ws.send(JSON.stringify(obj)); } catch (e) { } }

const server = http.createServer((req, res) => {
  const url = new URL(req.url, 'http://localhost');
  if (url.pathname === '/healthz') { res.writeHead(200); res.end('ok'); return; }
  let file = url.pathname === '/' ? '/index.html' : url.pathname;
  const full = path.join(ROOT, path.normalize(file).replace(/^(\.\.[/\\])+/, ''));
  fs.readFile(full, (err, data) => {
    if (err) { res.writeHead(404); res.end('not found'); return; }
    if (full.endsWith('index.html')) {
      data = Buffer.from(data.toString().replace('<script src="peerjs.min.js"></script>', '<script>window.SERVER_MODE=true</script>'));
    }
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(full)] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
    res.end(data);
  });
});

const wss = new WebSocketServer({ server, path: '/ws' });

wss.on('connection', (ws) => {
  let room = null, playerId = null;

  ws.on('message', (raw) => {
    let m;
    try { m = JSON.parse(raw.toString()); } catch (e) { return; }

    if (m.t === 'hello') {
      const name = String(m.name || 'Player').slice(0, 14) || 'Player';
      let code = String(m.room || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
      if (m.create) { code = newCode(); room = newRoom(); rooms.set(code, room); }
      else room = rooms.get(code);
      if (!room) { send(ws, { type: 'error', message: 'Room not found. Check the code, or create a new room.' }); return; }
      if (!room.state.started && room.players.size >= 6) { send(ws, { type: 'error', message: 'That room is full.' }); return; }

      let token = m.token && room.players.has(m.token) ? m.token : null;
      if (token) {
        playerId = token;
        const p = room.players.get(playerId);
        p.ws = ws; p.connected = true;
        const st = room.state.players.find(x => x.id === playerId);
        if (st) st.offline = false;
      } else {
        playerId = crypto.randomUUID();
        token = playerId;
        room.players.set(playerId, { name, ws, connected: true });
        if (!room.hostId) room.hostId = playerId;
        E.addPlayer(room.state, playerId, name, room.state.players.length);
      }
      ws.roomCode = code; ws.playerId = playerId;
      send(ws, { type: 'welcome', playerId, token, room: code, host: room.hostId });
      broadcast(room);
      return;
    }

    if (!room || !playerId) return;
    if (m.t === 'start') {
      if (playerId !== room.hostId) return;
      if (room.state.players.length < 2) return;
      E.startGame(room.state);
      broadcast(room);
      return;
    }
    if (m.t === 'act') {
      const s = room.state;
      switch (m.a) {
        case 'roll': E.doRoll(s); break;
        case 'buy': E.buy(s, playerId); break;
        case 'pass': E.pass(s, playerId); break;
        case 'end': E.endTurn(s); break;
        case 'build': E.build(s, playerId, m.tile); break;
        case 'sell': E.sell(s, playerId, m.tile); break;
        case 'mortgage': E.mortgage(s, playerId, m.tile); break;
        case 'unmortgage': E.unmortgage(s, playerId, m.tile); break;
        case 'payJail': E.payJail(s, playerId); break;
        case 'useCard': E.useJailCard(s, playerId); break;
        case 'trade': E.proposeTrade(s, playerId, { to: m.to, give: m.give, want: m.want, giveCash: m.giveCash, wantCash: m.wantCash }); break;
        case 'acceptTrade': E.acceptTrade(s, playerId); break;
        case 'declineTrade': E.declineTrade(s, playerId); break;
        case 'settings': {
          if (playerId === room.hostId) {
            const patch = m.patch || {};
            if (patch.preset && E.PRESETS && E.PRESETS[patch.preset]) E.setSettings(s, E.PRESETS[patch.preset]);
            else E.setSettings(s, patch);
          }
          break;
        }
        case 'chat': {
          const sender = s.players.find(x => x.id === playerId);
          if (!s.chat) s.chat = [];
          s.chat.push({ name: sender ? sender.name : 'Player', text: String(m.text || '').slice(0, 120) });
          if (s.chat.length > 80) s.chat.shift();
          break;
        }
        case 'restart': {
          if (playerId !== room.hostId) return;
          const players = s.players.slice();
          room.state = E.newState();
          players.forEach((p, i) => E.addPlayer(room.state, p.id, p.name, i));
          E.startGame(room.state);
          break;
        }
      }
      broadcast(room);
    }
  });

  ws.on('close', () => {
    if (!room || !playerId) return;
    const p = room.players.get(playerId);
    if (p) { p.connected = false; p.ws = null; }
    const st = room.state.players.find(x => x.id === playerId);
    if (st && room.state.started) st.offline = true;
    broadcast(room);
  });
});

server.listen(PORT, () => console.log('listening on ' + PORT));
