import { newState, addPlayer, startGame, doRoll, buy, pass, endTurn, build, sell, payJail, useJailCard, mortgage, unmortgage, proposeTrade, acceptTrade, declineTrade, setSettings, PRESETS } from './engine.js';
import { buildBoard, renderState, resetUi, openBuildings, openTrade, renderDice, renderSettings, openProps } from './ui.js';
import { Net, randomCode } from './net.js';
import { unlock, setMuted, isMuted } from './sounds.js';

const $ = (id) => document.getElementById(id);
const SERVER = !!window.SERVER_MODE;
let ws = null;

function setConn(ok) {
  const c = $('connState');
  if (!c) return;
  c.innerHTML = ok ? '' : '<span style="color:#ff5d5d">Reconnecting…</span>';
}

let reconnecting = false;
function scheduleReconnect() {
  if (!SERVER || reconnecting) return;
  const code = roomCode || (new URLSearchParams(location.search).get('room') || '').toUpperCase();
  if (!code) return;
  let token = null;
  try { token = sessionStorage.getItem('be-token-' + code); } catch (e) { }
  if (!token) return;
  reconnecting = true;
  let tries = 0;
  const attempt = async () => {
    tries++;
    try {
      await connectWS({ t: 'hello', room: code, name: myName || 'Player', token });
      reconnecting = false;
    } catch (e) {
      if (tries < 40) setTimeout(attempt, 3000);
      else reconnecting = false;
    }
  };
  setTimeout(attempt, 1500);
}

function connectWS(opts) {
  return new Promise((resolve, reject) => {
    const proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
    ws = new WebSocket(proto + '//' + location.host + '/ws');
    const t = setTimeout(() => reject(new Error('Could not reach the game server.')), 15000);
    ws.onopen = () => ws.send(JSON.stringify(opts));
    ws.onerror = () => { clearTimeout(t); reject(new Error('Could not reach the game server.')); };
    ws.onclose = () => {
      setConn(false);
      scheduleReconnect();
    };
    ws.onmessage = (ev) => {
      let msg;
      try { msg = JSON.parse(ev.data); } catch (e) { return; }
      if (msg.type === 'welcome') {
        clearTimeout(t);
        setConn(true);
        myId = msg.playerId;
        roomCode = msg.room;
        try { sessionStorage.setItem('be-token-' + msg.room, msg.token); } catch (e) { }
        resolve(msg);
      } else if (msg.type === 'state') {
        setConn(true);
        state = msg.state;
        renderAll();
      } else if (msg.type === 'error') {
        clearTimeout(t);
        reject(new Error(msg.message));
      }
    };
  });
}

function showRoomPanel(isHostUser) {
  $('lobbyRoom').classList.remove('hidden');
  const jr = $('lobby').querySelector('.join-row');
  if (jr) jr.classList.add('hidden');
  $('createBtn').classList.add('hidden');
  $('topCode').textContent = roomCode;
  $('startBtn').classList.toggle('hidden', !isHostUser);
  renderLobby();
}
let state = newState();
let net = null;
let isHost = false;
let myId = null;
let roomCode = '';
let myName = '';

const params = new URLSearchParams(location.search);
const roomParam = (params.get('room') || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);

function inviteLink(code) {
  return location.origin + location.pathname + '?room=' + code;
}

function status(msg, isErr) {
  const el = $('lobbyStatus');
  el.textContent = msg || '';
  el.classList.toggle('err', !!isErr);
}

function renderLobby() {
  $('roomCode').textContent = roomCode;
  $('topCode').textContent = roomCode;
  const box = $('lobbyPlayers');
  box.innerHTML = '';
  state.players.forEach((p) => {
    const d = document.createElement('div');
    d.className = 'lp';
    d.innerHTML = '<span class="dot" style="background:' + p.color + '">' + p.name.slice(0, 1).toUpperCase() + '</span>' + escapeHtml(p.name) + (p.id === myId ? ' (you)' : '');
    box.appendChild(d);
  });
  renderSettings(state, myId, isHost, (patch) => act({ a: 'settings', patch }));
  $('startBtn').disabled = !isHost || state.players.length < 2;
  $('startBtn').textContent = isHost ? 'Start game' + (state.players.length < 2 ? ' (need 2+)' : '') : 'Waiting for host to start';
}

function escapeHtml(s) {
  return String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
}

function broadcast() {
  if (!isHost) return;
  net.broadcast({ type: 'state', state });
}

function applyLocal(playerId, msg) {
  switch (msg.a) {
    case 'roll': doRoll(state); break;
    case 'buy': buy(state, playerId); break;
    case 'pass': pass(state, playerId); break;
    case 'end': endTurn(state); break;
    case 'build': build(state, playerId, msg.tile); break;
    case 'sell': sell(state, playerId, msg.tile); break;
    case 'payJail': payJail(state, playerId); break;
    case 'mortgage': mortgage(state, playerId, msg.tile); break;
    case 'trade': proposeTrade(state, playerId, { to: msg.to, give: msg.give, want: msg.want, giveCash: msg.giveCash, wantCash: msg.wantCash }); break;
    case 'acceptTrade': acceptTrade(state, playerId); break;
    case 'declineTrade': declineTrade(state, playerId); break;
    case 'unmortgage': unmortgage(state, playerId, msg.tile); break;
    case 'useCard': useJailCard(state, playerId); break;
    case 'settings': {
      if (!state.started && state.players[0] && state.players[0].id === playerId) {
        const patch = msg.patch || {};
        if (patch.preset && PRESETS[patch.preset]) setSettings(state, PRESETS[patch.preset]);
        else setSettings(state, patch);
      }
      break;
    }
    case 'chat': {
      const sender = state.players.find(x => x.id === playerId);
      if (!state.chat) state.chat = [];
      state.chat.push({ name: sender ? sender.name : 'Player', text: String(msg.text || '').slice(0, 120) });
      if (state.chat.length > 80) state.chat.shift();
      break;
    }
    case 'restart': {
      const players = state.players.slice();
      state = newState();
      players.forEach((p, i) => addPlayer(state, p.id, p.name, i));
      startGame(state);
      break;
    }
  }
}

function act(msg) {
  if (SERVER) { if (ws && ws.readyState === 1) ws.send(JSON.stringify({ t: 'act', ...msg })); return; }
  if (isHost) {
    const selfActs = ['chat', 'trade', 'acceptTrade', 'declineTrade'];
    const pid = selfActs.indexOf(msg.a) >= 0 ? myId : (state.players[state.turn] ? state.players[state.turn].id : myId);
    applyLocal(pid, msg);
    broadcast();
    renderAll();
  } else if (net && net.conns[0]) {
    net.send(net.conns[0], { type: 'act', ...msg });
  }
}

const actions = {
  roll: () => act({ a: 'roll' }),
  buy: () => act({ a: 'buy' }),
  pass: () => act({ a: 'pass' }),
  endTurn: () => act({ a: 'end' }),
  payJail: () => act({ a: 'payJail' }),
  useCard: () => act({ a: 'useCard' }),
  restart: () => act({ a: 'restart' }),
  offerTrade: (to, give, want, giveCash, wantCash) => act({ a: 'trade', to, give, want, giveCash, wantCash }),
  acceptTrade: () => act({ a: 'acceptTrade' }),
  declineTrade: () => act({ a: 'declineTrade' }),
  buildings: () => openBuildings(state, myId, (t) => act({ a: 'build', tile: t }), (t) => act({ a: 'sell', tile: t }), (t) => act({ a: 'mortgage', tile: t }), (t) => act({ a: 'unmortgage', tile: t }))
};

function renderAll() {
  if (state.started) {
    $('lobby').classList.add('hidden');
    $('game').classList.remove('hidden');
    buildBoard();
    renderState(state, myId, isHost, actions);
  } else {
    renderLobby();
  }
}

async function createRoom() {
  myName = ($('nameInput').value || '').trim() || 'Player';
  if (SERVER) {
    status('Creating room…');
    try {
      const w = await connectWS({ t: 'hello', create: true, name: myName });
      isHost = true;
      $('lobbyRoom').classList.remove('hidden');
      showRoomPanel(true);
      status('Room ready. Share the link with your friends.');
    } catch (e) { status(e.message, true); }
    return;
  }
  if (net) net.destroy();
  net = new Net();
  status('Creating room…');
  let code = randomCode();
  let ok = false;
  for (let attempt = 0; attempt < 4 && !ok; attempt++) {
    try {
      await net.host(code);
      ok = true;
    } catch (e) {
      code = randomCode();
      net.destroy();
      net = new Net();
    }
  }
  if (!ok) { status('Could not create a room. Check your connection and try again.', true); return; }
  isHost = true;
  try { localStorage.setItem('be-name', myName); } catch (e) { }
  roomCode = code;
  myId = net.peer.id;
  state = newState();
  addPlayer(state, myId, myName, 0);
  $('lobbyRoom').classList.remove('hidden');
  $('lobby').querySelector('.join-row').classList.add('hidden');
  $('createBtn').classList.add('hidden');
  $('topCode').textContent = code;
  status('Room ready. Share the link with your friends.');
  renderLobby();

  net.on('join', (conn) => { });
  net.on('data', (conn, msg) => {
    if (!msg) return;
    if (msg.type === 'hello') {
      const nm = (msg.name || 'Player').trim();
      const back = state.players.filter((p) => p.offline && p.name.toLowerCase() === nm.toLowerCase());
      if (back.length === 1) {
        const p = back[0];
        const prev = p.id;
        p.id = conn.peer;
        p.offline = false;
        Object.keys(state.owners).forEach((k) => { if (state.owners[k].owner === prev) state.owners[k].owner = conn.peer; });
        if (state.trade) {
          if (state.trade.from === prev) state.trade.from = conn.peer;
          if (state.trade.to === prev) state.trade.to = conn.peer;
        }
        state.log.push({ text: p.name + ' reconnected.', tone: 'good', n: state.log.length });
        broadcast();
        renderLobby();
        if (state.started) renderAll();
        return;
      }
      const idx = state.players.length;
      addPlayer(state, conn.peer, nm, idx);
      broadcast();
      renderLobby();
      if (state.started) renderAll();
    } else if (msg.type === 'act') {
      applyLocal(conn.peer, msg);
      broadcast();
      renderAll();
    }
  });
  net.on('leave', (conn) => {
    const p = state.players.find(x => x.id === conn.peer);
    if (p) {
      p.offline = true;
      state.log.push({ text: p.name + ' disconnected.', tone: 'bad', n: state.log.length });
      broadcast();
      renderAll();
    }
  });
  net.on('error', (e) => { console.warn(e); });
}

async function joinRoom() {
  myName = ($('nameInput').value || '').trim() || 'Player';
  const code = (($('codeInput').value || '') + '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (code.length < 4) { status('Enter the room code your friend sent you.', true); return; }
  if (SERVER) {
    status('Connecting…');
    let token = null;
    try { token = sessionStorage.getItem('be-token-' + code); } catch (e) { }
    try {
      const w = await connectWS({ t: 'hello', room: code, name: myName, token: token || undefined });
      isHost = w.host === myId;
      showRoomPanel(isHost);
      status('Connected.');
    } catch (e) { status(e.message, true); }
    return;
  }
  try { localStorage.setItem('be-name', myName); } catch (e) { }
  if (net) net.destroy();
  net = new Net();
  status('Connecting…');
  try {
    const conn = await net.join(code);
    roomCode = code;
    myId = net.peer.id;
    status('Connected. Waiting for the host to start…');
    net.send(conn, { type: 'hello', name: myName });
    $('lobbyRoom').classList.remove('hidden');
    $('lobby').querySelector('.join-row').classList.add('hidden');
    $('createBtn').classList.add('hidden');
    $('roomCode').textContent = code;
    $('startBtn').classList.add('hidden');
    renderLobby();
    net.on('data', (c, msg) => {
      if (!msg) return;
      if (msg.type === 'state') { state = msg.state; renderAll(); }
    });
    net.on('close', () => {
      $('connState').innerHTML = '<span style="color:#ff5d5d">Disconnected</span>';
    });
  } catch (e) {
    status('Could not join that room. Check the code and that the host still has the page open.', true);
  }
}

$('createBtn').onclick = createRoom;
$('joinBtn').onclick = joinRoom;
$('codeInput').addEventListener('keydown', (e) => { if (e.key === 'Enter') joinRoom(); });
$('nameInput').addEventListener('keydown', (e) => { if (e.key === 'Enter') createRoom(); });
$('startBtn').onclick = () => {
  if (SERVER) { if (ws && ws.readyState === 1) ws.send(JSON.stringify({ t: 'start' })); return; }
  if (!isHost || state.players.length < 2) return;
  startGame(state);
  broadcast();
  renderAll();
};
$('soundBtn').onclick = () => { setMuted(!isMuted()); $('soundBtn').textContent = isMuted() ? 'Sound off' : 'Sound on'; };
document.addEventListener('pointerdown', unlock, { once: true });
$('endTurnBtn').onclick = () => act({ a: 'end' });
$('chatBtn').onclick = () => { $('chatPanel').classList.toggle('hidden'); $('tradePanel').classList.add('hidden'); $('propsPanel').classList.add('hidden'); };
$('chatClose').onclick = () => $('chatPanel').classList.add('hidden');
$('tradeBtn').onclick = () => { $('chatPanel').classList.add('hidden'); $('tradePanel').classList.add('hidden'); $('propsPanel').classList.add('hidden'); if (state.started) openTrade(state, myId, actions); };
$('tradeClose').onclick = () => $('tradePanel').classList.add('hidden');
$('propsBtn').onclick = () => {
  $('chatPanel').classList.add('hidden');
  $('tradePanel').classList.add('hidden');
  const p = $('propsPanel');
  const willOpen = p.classList.contains('hidden');
  p.classList.toggle('hidden');
  if (willOpen && state.started) openProps(state);
};
$('propsClose').onclick = () => $('propsPanel').classList.add('hidden');
function sendChat() {
  const inp = $('chatInput');
  const t = (inp.value || '').trim();
  if (!t) return;
  inp.value = '';
  act({ a: 'chat', text: t });
}
$('chatSend').onclick = sendChat;
$('chatInput').addEventListener('keydown', (e) => { if (e.key === 'Enter') sendChat(); });
setInterval(() => {
  if (!isHost || !state.started || state.phase === 'over' || !state.turnStart) return;
  const secs = (state.settings && state.settings.turnSeconds) || 0;
  if (secs > 0 && Date.now() - state.turnStart > secs * 1000) { applyLocal(myId, { a: 'end' }); broadcast(); renderAll(); }
}, 1500);
$('copyBtn').onclick = async () => {
  const link = inviteLink(roomCode);
  try {
    await navigator.clipboard.writeText(link);
    $('copyBtn').textContent = 'Link copied';
  } catch (e) {
    const ta = document.createElement('textarea');
    ta.value = link; document.body.appendChild(ta); ta.select();
    try { document.execCommand('copy'); $('copyBtn').textContent = 'Link copied'; } catch (e2) { prompt('Copy this link', link); }
    ta.remove();
  }
  setTimeout(() => { $('copyBtn').textContent = 'Copy invite link'; }, 1800);
};

if (roomParam) {
  let savedToken = null;
  try { savedToken = sessionStorage.getItem('be-token-' + roomParam); } catch (e) { }
  if (SERVER && savedToken) {
    $('nameInput').value = '';
    status('Reconnecting to room ' + roomParam + '…');
    myName = 'Player';
    $('codeInput').value = roomParam;
    setTimeout(() => joinRoom(), 50);
  }
  $('codeInput').value = roomParam;
  $('joinBtn').textContent = 'Join room';
  let savedName = null;
  try { savedName = localStorage.getItem('be-name'); } catch (e) { }
  if (savedName) $('nameInput').value = savedName;
  if (!SERVER && savedName) {
    status('Rejoining room ' + roomParam + '…');
    setTimeout(() => joinRoom(), 80);
  } else {
    status('Room ' + roomParam + ' — type your name and join.');
    $('nameInput').focus();
  }
} else {
  $('nameInput').focus();
}

renderDice([1, 1]);
