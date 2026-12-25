import { BOARD, GROUP_COLORS, MAPS, boardFor } from './board.js';
let currentBoard = BOARD;
let currentMap = 'world';
import { rentFor, ownsGroup } from './engine.js';
import { sfx } from './sounds.js';
import { FLAGS } from './flags.js';
const GROUPS = ['brown', 'lightblue', 'pink', 'orange', 'red', 'yellow', 'green', 'darkblue'];
const labelEls = [];

function hexA(hex, a) {
  const h = hex.replace('#', '');
  return 'rgba(' + parseInt(h.slice(0, 2), 16) + ',' + parseInt(h.slice(2, 4), 16) + ',' + parseInt(h.slice(4, 6), 16) + ',' + a + ')';
}

export function fitLabels() {
  layoutRim();
  labelEls.forEach((rec) => {
    const el = rec.el;
    if (!el.isConnected) return;
    const tw = el.parentElement ? el.parentElement.clientWidth : 60;
    const dyn = Math.min(rec.max, Math.max(5, tw * 0.3));
    let size = dyn;
    let guard = 0;
    el.style.fontSize = size + 'px';
    const floor = Math.max(rec.min, 3.0);
    while (size > floor && guard++ < 40 && (el.scrollWidth > el.clientWidth + 0.5 || el.scrollHeight > el.clientHeight + 0.5)) {
      size -= 0.4;
      el.style.fontSize = size.toFixed(2) + 'px';
    }
  });
}
let fitTimer = null;
function scheduleFit() { clearTimeout(fitTimer); fitTimer = setTimeout(fitLabels, 120); }
if (typeof window !== 'undefined') { window.addEventListener('resize', scheduleFit); window.addEventListener('orientationchange', scheduleFit); }

let infoEl = null;
function showTileInfo(i) {
  if (infoEl) { infoEl.remove(); infoEl = null; }
  const b = currentBoard[i];
  const s = timerState;
  const tile = document.querySelector('.tile[data-i="' + i + '"]');
  if (!tile) return;
  const r = tile.getBoundingClientRect();
  const o = s && s.owners ? s.owners[i] : null;
  const owner = o && s ? s.players.find(p => p.id === o.owner) : null;
  let html = '<div class="ti-name">' + escapeHtml(b.name) + '</div>';
  if (b.g) {
    const mates = currentBoard.map((x, k) => ({ x, k })).filter(y => y.x.g === b.g && y.k !== i).map(y => y.x.name);
    html += '<div class="ti-row">Group ' + (GROUPS.indexOf(b.g) + 1) + ' with ' + escapeHtml(mates.join(', ')) + '</div>';
  }
  if (b.price) html += '<div class="ti-row">Price $' + b.price + '</div>';
  if (b.rent) html += '<div class="ti-row">Rent $' + b.rent[0] + ' - houses $' + b.rent[1] + ' / $' + b.rent[2] + ' / $' + b.rent[3] + ' - hotel $' + b.rent[5] + '</div>';
  if (b.t === 'rail') html += '<div class="ti-row">Rent $25 / $50 / $100 / $200 by airports owned</div>';
  if (b.t === 'util') html += '<div class="ti-row">Rent 4x the dice, 10x with both companies</div>';
  if (b.t === 'tax') html += '<div class="ti-row">Pay $' + b.amount + '</div>';
  html += '<div class="ti-row">' + (owner ? 'Owner: <b style="color:' + owner.color + '">' + escapeHtml(owner.name) + '</b>' + (o.houses ? ' - ' + (o.houses === 5 ? 'hotel' : o.houses + ' house' + (o.houses === 1 ? '' : 's')) : '') + (o.mortgaged ? ' - mortgaged' : '') : 'Unowned') + '</div>';
  const d = document.createElement('div');
  d.className = 'tile-info';
  d.innerHTML = html;
  document.body.appendChild(d);
  const w = 236;
  const left = Math.min(window.innerWidth - w - 10, Math.max(10, r.left + r.width / 2 - w / 2));
  let top = r.top - d.offsetHeight - 10;
  if (top < 10) top = Math.min(window.innerHeight - d.offsetHeight - 10, r.bottom + 10);
  d.style.left = left + 'px';
  d.style.top = top + 'px';
  infoEl = d;
  setTimeout(() => { if (infoEl === d) { d.remove(); infoEl = null; } }, 4000);
}

export function paintOwners(state, myId) {
  document.querySelectorAll('.tile').forEach((t) => {
    const i = Number(t.dataset.i);
    const o = state.owners ? state.owners[i] : null;
    const old = t.querySelector('.houses');
    if (old) old.remove();
    if (!o) { t.style.background = ''; t.style.boxShadow = ''; t.classList.remove('mine', 'owned'); return; }
    const owner = state.players.find((p) => p.id === o.owner);
    const c = owner ? owner.color : '#8fa2c8';
    t.classList.add('owned');
    t.classList.toggle('mine', o.owner === myId);
    t.style.background = 'linear-gradient(165deg, ' + hexA(c, 0.45) + ', ' + hexA(c, 0.2) + ' 60%, #101a2e)';
    t.style.boxShadow = 'inset 0 0 0 2px ' + c + (o.owner === myId ? ', 0 0 14px ' + hexA(c, 0.5) : '');
    if (o.houses) {
      const hd = document.createElement('div');
      hd.className = 'houses';
      const n = o.houses === 5 ? 1 : o.houses;
      for (let k = 0; k < n; k++) {
        const dd = document.createElement('div');
        dd.className = 'house' + (o.houses === 5 ? ' hotel' : '');
        hd.appendChild(dd);
      }
      t.appendChild(hd);
    }
  });
}

const $ = (id) => document.getElementById(id);
const PIPS = {
  1:[4], 2:[0,8], 3:[0,4,8], 4:[0,2,6,8], 5:[0,2,4,6,8], 6:[0,2,3,5,6,8]
};
let built = false;
let tokenEls = {};
let prevPos = {};
let animGen = {};
let animating = {};
let lastDice = [0,0];
let lastLogN = -1;
let prevCash = {};
let timerState = null;
function tickTimer() {
  const el = $('timer');
  if (!el) return;
  if (!timerState || !timerState.started || !timerState.turnStart) { el.textContent = '1:00'; return; }
  const total = (timerState.settings && timerState.settings.turnSeconds) || 0;
  if (!total) { el.textContent = '\u221e'; el.style.color = '#5d719a'; return; }
  const left = Math.max(0, total - Math.floor((Date.now() - timerState.turnStart) / 1000));
  el.textContent = Math.floor(left / 60) + ':' + String(left % 60).padStart(2, '0');
  el.style.color = left <= 10 ? '#ff5d5d' : '#f3c34a';
}
setInterval(tickTimer, 500);

const rimEls = [];
export function buildRim() {
  const board = $('board');
  if (!board || rimEls.length) return;
  currentBoard.forEach((b, i) => {
    if (!b.code || i % 10 === 0) return;
    const d = document.createElement('div');
    d.className = 'rimflag';
    d.dataset.i = i;
    d.innerHTML = FLAGS[b.code] || '';
    board.appendChild(d);
    rimEls.push(d);
  });
  layoutRim();
}

export function layoutRim() {
  const board = $('board');
  if (!board) return;
  const cs = getComputedStyle(board);
  const pad = parseFloat(cs.paddingTop) || 0;
  const W = board.clientWidth, H = board.clientHeight;
  rimEls.forEach((d) => {
    const i = Number(d.dataset.i);
    const t = board.querySelector('.tile[data-i="' + i + '"]');
    if (!t) return;
    const cx = t.offsetLeft + t.offsetWidth / 2;
    const cy = t.offsetTop + t.offsetHeight / 2;
    let x = cx, y = cy, rot = 0;
    if (i >= 1 && i <= 9) { y = H - pad / 2; }
    else if (i >= 21 && i <= 29) { y = pad / 2; }
    else if (i >= 11 && i <= 19) { x = pad / 2; rot = 90; }
    else { x = W - pad / 2; rot = 90; }
    d.style.left = x + 'px';
    d.style.top = y + 'px';
    d.style.transform = 'translate(-50%,-50%)' + (rot ? ' rotate(90deg)' : '');
  });
}

export function tilePos(i) {
  if (i <= 10) return { col: 11 - i, row: 11 };
  if (i <= 20) return { col: 1, row: 11 - (i - 10) };
  if (i <= 30) return { col: 1 + (i - 20), row: 1 };
  // Right column runs down from the top-right corner towards GO: 31 sits just
  // below Go To Jail and 39 just above GO.
  return { col: 11, row: i - 29 };
}

function sideOf(i) {
  if (i <= 10) return 'bottom';
  if (i <= 20) return 'left';
  if (i <= 30) return 'top';
  return 'right';
}

export function buildBoard() {
  if (built) return;
  const board = $('board');
  currentBoard.forEach((b, i) => {
    const { col, row } = tilePos(i);
    const el = document.createElement('div');
    el.className = 'tile' + (i % 10 === 0 ? ' corner' : '');
    el.dataset.i = i;
    el.style.gridColumn = col;
    el.style.gridRow = row;
    const side = sideOf(i);
    const isCorner = i % 10 === 0;
    const barSide = null;
    if (b.g) {
      const gm = document.createElement('div');
      gm.className = 'gmark';
      gm.textContent = String(GROUPS.indexOf(b.g) + 1);
      el.appendChild(gm);
    }
    const body = document.createElement('div');
    body.className = 'body';
    let icon = '';
    if (isCorner) { icon = ''; }
    if (b.t === 'rail') icon = 'RR';
    if (b.t === 'util') icon = i === 12 ? 'ELEC' : 'WATER';
    if (b.t === 'chance') icon = '?';
    if (b.t === 'chest') icon = '\u2605';
    if (b.t === 'tax') icon = '$';
    if (b.t === 'gotojail') icon = '\u2192';
    if (icon) {
      const ic = document.createElement('div');
      ic.className = 'icon';
      ic.textContent = icon;
      body.appendChild(ic);
    }
    const nm = document.createElement('div');
    nm.className = 'nm';
    nm.textContent = (window.innerWidth <= 520 && b.t === 'chest') ? 'Chest' : b.name;
    body.appendChild(nm);
    labelEls.push({ el: nm, max: isCorner ? 12 : 11, min: 3.4 });
    if (b.price) {
      const pr = document.createElement('div');
      pr.className = 'pr';
      pr.textContent = '$' + b.price;
      body.appendChild(pr);
    }
    el.appendChild(body);
    el.addEventListener('click', () => showTileInfo(i));
    board.appendChild(el);
  });
  built = true;
  buildRim();
  scheduleFit();
}

function tokenSlot(count, idx) {
  const cols = count <= 4 ? 2 : 3;
  const rows = Math.ceil(count / cols);
  const c = idx % cols, r = Math.floor(idx / cols);
  return { fx: (c + 0.5) / cols, fy: (r + 0.5) / rows };
}

export function placeTokens(state) {
  const board = $('board');
  const n = state.players.length;
  state.players.forEach((p, idx) => {
    let el = tokenEls[p.id];
    if (!el) {
      el = document.createElement('div');
      el.className = 'token';
      el.style.background = p.color;
      el.style.color = p.color;
      el.textContent = p.name.slice(0, 1).toUpperCase();
      el.title = p.name;
      board.appendChild(el);
      tokenEls[p.id] = el;
      prevPos[p.id] = p.pos;
    }
    const set = (pos) => {
      const { col, row } = tilePos(pos);
      const s = tokenSlot(n, idx);
      const cellW = 100 / 11, cellH = 100 / 11;
      const tw = cellW * 0.34, th = cellH * 0.34;
      const left = (col - 1) * cellW + s.fx * cellW - tw / 2;
      const top = (row - 1) * cellH + s.fy * cellH - th / 2;
      el.style.left = left + '%';
      el.style.top = top + '%';
    };
    el.classList.toggle('dead', !p.alive);
    // A re-render while the token is mid-hop (a chat message, a timer tick, any
    // state push) must not yank it to the end of the path and then back. Let the
    // running hop finish; it re-syncs to the newest position when it lands.
    if (animating[p.id]) return;
    const from = prevPos[p.id];
    if (from !== p.pos) {
      const steps = (p.pos - from + 40) % 40;
      if (steps > 0 && steps <= 12) {
        animGen[p.id] = (animGen[p.id] || 0) + 1;
        const gen = animGen[p.id];
        const end = (from + steps) % 40;
        let s = 0;
        animating[p.id] = true;
        const done = () => {
          if (animGen[p.id] !== gen) { animating[p.id] = false; return; }
          animating[p.id] = false;
          prevPos[p.id] = end;
          el.classList.remove('hop');
          if (p.pos !== end) placeTokens(state);
        };
        const step = () => {
          if (animGen[p.id] !== gen) { animating[p.id] = false; return; }
          s++;
          set((from + s) % 40);
          el.classList.remove('hop');
          void el.offsetWidth;
          el.classList.add('hop');
          sfx.hop();
          if (s < steps) setTimeout(step, 168);
          else setTimeout(done, 180);
        };
        setTimeout(step, 30);
        return;
      }
      set(p.pos);
    } else {
      set(p.pos);
    }
    prevPos[p.id] = p.pos;
  });
  for (const id of Object.keys(tokenEls)) {
    if (!state.players.some(p => p.id === id)) { tokenEls[id].remove(); delete tokenEls[id]; }
  }
}

function pipHtml(v) {
  let h = '';
  for (let i = 0; i < 9; i++) h += '<span class="' + (PIPS[v] || []).includes(i) ? '' : '' + '"></span>';
  return h;
}

export function renderDice(dice) {
  [0, 1].forEach((k) => {
    const el = k === 0 ? $('die1') : $('die2');
    let spans = el.querySelectorAll('span');
    if (spans.length !== 9) {
      el.innerHTML = '';
      for (let i = 0; i < 9; i++) el.appendChild(document.createElement('span'));
      spans = el.querySelectorAll('span');
    }
    const val = Math.max(1, Math.min(6, dice[k] || 1));
    spans.forEach((s, i) => s.classList.toggle('on', PIPS[val].includes(i)));
  });
  if (dice[0] !== lastDice[0] || dice[1] !== lastDice[1]) {
    lastDice = dice.slice();
    sfx.dice();
    [0, 1].forEach(k => {
      const el = k === 0 ? $('die1') : $('die2');
      el.classList.remove('rolling');
      void el.offsetWidth;
      el.classList.add('rolling');
    });
  }
}

export function renderState(state, myId, isHost, actions) {
  const started = state.started;
  if (!started) return;
  timerState = state;
  placeTokens(state);
  paintOwners(state, myId);
  renderDice(state.dice);

  const turnP = state.players[state.turn];
  const you = state.players.find(p => p.id === myId);
  $('turnLine').innerHTML = state.phase === 'over'
    ? '<b>' + (state.players.find(p => p.id === state.winner) || { name: 'Nobody' }).name + '</b> wins!'
    : (state.phase === 'roll' ? 'Waiting for <b>' + (turnP ? turnP.name : '') + '</b> to roll' : '<b>' + (turnP ? turnP.name : '') + '</b> is playing');

  const rb = $('roundBadge');
  if (rb) rb.textContent = 'Round ' + (state.round || 1);
  const card = $('cardPop');
  if (state.card) {
    card.classList.remove('hidden');
    card.innerHTML = '<span class="k">' + (state.card.kind === 'chance' ? 'Chance' : 'Community Chest') + '</span>' + escapeHtml(state.card.text);
  } else card.classList.add('hidden');

  const playersEl = $('players');
  playersEl.innerHTML = '';
  state.players.forEach((p) => {
    const props = Object.keys(state.owners).filter(k => state.owners[k].owner === p.id).length;
    const div = document.createElement('div');
    div.className = 'pl' + (p.id === turnP.id && state.phase !== 'over' ? ' turn' : '') + (p.alive ? '' : ' out');
    div.innerHTML =
      '<div class="dot" style="background:' + p.color + '">' + p.name.slice(0, 1).toUpperCase() + '</div>' +
      '<div class="info"><div class="nm">' + escapeHtml(p.name) + (p.id === myId ? ' <span class="you">YOU</span>' : '') + '</div>' +
      '<div class="meta">' + props + ' properties' + (p.inJail ? ' · in jail' : '') + (p.jailCards ? ' · 🎟' + p.jailCards : '') + (p.offline ? ' · offline' : '') + '</div></div>' +
      '<div class="cash' + (p.money < 200 ? ' low' : '') + '">$' + (prevCash[p.id] === undefined ? p.money : prevCash[p.id]) + '</div>';
    const cashEl = div.querySelector('.cash');
    const prev = prevCash[p.id];
    if (cashEl && prev !== undefined && prev !== p.money) {
      const start = prev, end = p.money, t0 = performance.now();
      const tick = () => {
        const k = Math.min(1, (performance.now() - t0) / 450);
        const v = Math.round(start + (end - start) * (1 - Math.pow(1 - k, 3)));
        if (cashEl.isConnected) cashEl.textContent = '$' + v;
        if (k < 1) requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    }
    if (prev !== undefined && prev !== p.money) {
      const d = document.createElement('div');
      d.className = 'cashfly ' + (p.money > prev ? 'up' : 'down');
      d.textContent = (p.money > prev ? '+$' : '-$') + Math.abs(p.money - prev);
      div.style.position = 'relative';
      div.appendChild(d);
      setTimeout(() => d.remove(), 1400);
    }
    prevCash[p.id] = p.money;
    playersEl.appendChild(div);
  });

  const logEl = $('log');
  const newN = state.log.length ? state.log[state.log.length - 1].n : -1;
  if (newN !== lastLogN && lastLogN >= 0) {
    const fresh = state.log.filter(l => l.n > lastLogN);
    fresh.forEach((l) => {
      const t = l.text;
      if (t.indexOf('wins the game') >= 0) sfx.win();
      else if (t.indexOf('bought') >= 0 || t.indexOf('passed GO') >= 0 || t.indexOf('collected') >= 0 || t.indexOf('wins ') >= 0) sfx.coin();
      else if (t.indexOf('pays') >= 0) sfx.pay();
      else if (t.indexOf('jail') >= 0) sfx.jail();
      else if (t.indexOf('Chance') === 0 || t.indexOf('Community Chest') === 0) sfx.card();
      else if (t.indexOf('turn.') >= 0) sfx.turn();
    });
  }
  if (newN !== lastLogN) {
    logEl.innerHTML = state.log.slice(-40).map(l => '<div class="' + l.tone + '">' + escapeHtml(l.text) + '</div>').join('');
    logEl.scrollTop = logEl.scrollHeight;
    lastLogN = newN;
  }

  renderActions(state, myId, isHost, actions);
  const cm = $('chatMsgs');
  if (cm) {
    cm.innerHTML = (state.chat || []).map(m => '<div><b>' + escapeHtml(m.name) + '</b> ' + escapeHtml(m.text) + '</div>').join('');
    cm.scrollTop = cm.scrollHeight;
  }
  const eb = $('endTurnBtn');
  if (eb) {
    const cur2 = state.players[state.turn];
    eb.disabled = state.phase === 'over' || !(cur2 && (cur2.id === myId || (isHost && cur2.offline)));
  }
  tickTimer();
}

function escapeHtml(s) {
  return String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
}

function me2(state, id) { return state.players.find(x => x.id === id) || { money: 0 }; }

function renderActions(state, myId, isHost, actions) {
  const box = $('actions');
  box.innerHTML = '';
  if (state.phase === 'over') {
    const b = document.createElement('button');
    b.className = 'btn primary';
    b.textContent = isHost ? 'Play again' : 'Waiting for host';
    b.disabled = !isHost;
    if (isHost) b.onclick = actions.restart;
    box.appendChild(b);
    return;
  }
  const cur = state.players[state.turn];
  const override = isHost && cur && cur.offline;
  const me = override ? cur : state.players.find(p => p.id === myId);
  const myTurn = cur && (cur.id === myId || override);
  if (!myTurn) {
    const bb = document.createElement('button');
    bb.className = 'btn';
    bb.textContent = 'Manage buildings';
    bb.onclick = actions.buildings;
    box.appendChild(bb);
    return;
  }
  if (state.phase === 'roll') {
    if (me.inJail) {
      const r1 = document.createElement('div');
      r1.className = 'row2';
      const pay = document.createElement('button');
      pay.className = 'btn warn';
      pay.textContent = 'Pay $50';
      pay.disabled = me.money < 50;
      pay.onclick = actions.payJail;
      r1.appendChild(pay);
      if (me.jailCards > 0) {
        const uc = document.createElement('button');
        uc.className = 'btn good';
        uc.textContent = 'Use card';
        uc.onclick = actions.useCard;
        r1.appendChild(uc);
      }
      box.appendChild(r1);
    }
    const b = document.createElement('button');
    b.className = 'btn primary';
    b.textContent = 'Roll dice';
    b.onclick = actions.roll;
    box.appendChild(b);
  } else if (state.phase === 'buy') {
    const b = currentBoard[me.pos];
    const r = document.createElement('div');
    r.className = 'row2';
    const buy = document.createElement('button');
    buy.className = 'btn good';
    buy.textContent = 'Buy $' + b.price;
    buy.disabled = me.money < b.price;
    buy.onclick = actions.buy;
    const pass = document.createElement('button');
    pass.className = 'btn';
    pass.textContent = 'Pass';
    pass.onclick = actions.pass;
    r.appendChild(buy); r.appendChild(pass);
    box.appendChild(r);
  } else {
    const b = document.createElement('button');
    b.className = 'btn primary';
    b.textContent = 'End turn';
    b.onclick = actions.endTurn;
    box.appendChild(b);
  }
  const bb = document.createElement('button');
  bb.className = 'btn';
  bb.textContent = 'Manage buildings';
  bb.onclick = actions.buildings;
  box.appendChild(bb);
  if (state.trade) {
    const t = state.trade;
    const from = state.players.find(x => x.id === t.from) || { name: '?' };
    const to = state.players.find(x => x.id === t.to) || { name: '?' };
    const line = document.createElement('div');
    line.className = 'note';
    line.innerHTML = 'Trade offer: ' + escapeHtml(from.name) + ' → ' + escapeHtml(to.name) +
      ' (they give ' + t.give.length + ' + $' + t.giveCash + ', they want ' + t.want.length + ' + $' + t.wantCash + ')';
    box.appendChild(line);
  }
}

export function openTrade(state, myId, actions) {
  const wrap = document.createElement('div');
  wrap.className = 'modal';
  const card = document.createElement('div');
  card.className = 'modal-card';
  const h = document.createElement('h3');
  h.textContent = 'Trade';
  card.appendChild(h);
  const t = state.trade;
  if (t) {
    const from = state.players.find(x => x.id === t.from) || { name: '?' };
    const to = state.players.find(x => x.id === t.to) || { name: '?' };
    const list = (arr) => arr.map(i => currentBoard[i].name).join(', ') || 'nothing';
    const box = document.createElement('div');
    box.className = 'trade-note';
    box.innerHTML = '<b>' + escapeHtml(from.name) + '</b> gives: ' + escapeHtml(list(t.give)) + ' + $' + t.giveCash +
      '<br><b>' + escapeHtml(to.name) + '</b> gives: ' + escapeHtml(list(t.want)) + ' + $' + t.wantCash;
    card.appendChild(box);
    if (t.to === myId) {
      const ok = document.createElement('button');
      ok.className = 'btn good'; ok.style.width = '100%'; ok.textContent = 'Accept trade';
      ok.onclick = () => { actions.acceptTrade(); close(); };
      card.appendChild(ok);
    }
    const no = document.createElement('button');
    no.className = 'btn'; no.style.width = '100%'; no.style.marginTop = '8px';
    no.textContent = (t.to === myId) ? 'Decline' : 'Cancel offer';
    no.onclick = () => { actions.declineTrade(); close(); };
    card.appendChild(no);
    const cb = document.createElement('button');
    cb.className = 'btn'; cb.style.width = '100%'; cb.style.marginTop = '8px'; cb.textContent = 'Close';
    cb.onclick = close;
    card.appendChild(cb);
  } else {
    const partners = state.players.filter(p => p.alive && p.id !== myId);
    if (!partners.length) {
      const p = document.createElement('div'); p.className = 'trade-note'; p.textContent = 'No one to trade with yet.';
      card.appendChild(p);
    } else {
      const sel = document.createElement('select');
      sel.className = 'trade-select';
      partners.forEach(p => { const o = document.createElement('option'); o.value = p.id; o.textContent = p.name; sel.appendChild(o); });
      card.appendChild(sel);
      const mk = (title, items) => {
        const d = document.createElement('div');
        d.className = 'trade-col';
        const hh = document.createElement('div'); hh.className = 'trade-h'; hh.textContent = title; d.appendChild(hh);
        if (!items.length) { const e = document.createElement('div'); e.className = 'trade-note'; e.textContent = 'none'; d.appendChild(e); }
        items.forEach(i => {
          const lab = document.createElement('label');
          lab.className = 'trade-item';
          lab.innerHTML = '<input type="checkbox" value="' + i + '"> ' + escapeHtml(currentBoard[i].name);
          d.appendChild(lab);
        });
        return d;
      };
      const cols = document.createElement('div');
      cols.className = 'trade-cols';
      const mine = Object.keys(state.owners).map(Number).filter(i => state.owners[i].owner === myId);
      cols.appendChild(mk('You give', mine));
      const otherBox = document.createElement('div');
      otherBox.className = 'trade-col';
      const drawOther = () => {
        const pid = sel.value;
        otherBox.innerHTML = '';
        const theirs = Object.keys(state.owners).map(Number).filter(i => state.owners[i].owner === pid);
        otherBox.appendChild(mk('They give', theirs));
      };
      cols.appendChild(otherBox);
      drawOther();
      sel.onchange = drawOther;
      card.appendChild(cols);
      const cash = document.createElement('div');
      cash.className = 'trade-cash';
      cash.innerHTML = 'You pay $<input id="tgCash" type="number" min="0" value="0"> They pay $<input id="twCash" type="number" min="0" value="0">';
      card.appendChild(cash);
      const send = document.createElement('button');
      send.className = 'btn primary'; send.style.width = '100%'; send.style.marginTop = '10px';
      send.textContent = 'Send offer';
      send.onclick = () => {
        const give = Array.from(card.querySelectorAll('.trade-cols .trade-col:first-child input:checked')).map(x => Number(x.value));
        const want = Array.from(otherBox.querySelectorAll('input:checked')).map(x => Number(x.value));
        actions.offerTrade(sel.value, give, want, Number($('tgCash').value) || 0, Number($('twCash').value) || 0);
        close();
      };
      card.appendChild(send);
    }
    const cb = document.createElement('button');
    cb.className = 'btn'; cb.style.width = '100%'; cb.style.marginTop = '8px'; cb.textContent = 'Close';
    cb.onclick = close;
    card.appendChild(cb);
  }
  wrap.appendChild(card);
  wrap.onclick = (e) => { if (e.target === wrap) close(); };
  function close() { wrap.remove(); }
  document.body.appendChild(wrap);
}

export function openBuildings(state, myId, doBuild, doSell, doMortgage, doUnmortgage) {
  const mine = Object.keys(state.owners).map(Number).filter(t => state.owners[t].owner === myId);
  const wrap = document.createElement('div');
  wrap.className = 'modal';
  const card = document.createElement('div');
  card.className = 'modal-card';
  const h = document.createElement('h3');
  h.textContent = 'Your properties';
  card.appendChild(h);
  if (!mine.length) {
    const p = document.createElement('div');
    p.className = 'note';
    p.textContent = 'You do not own any property yet.';
    card.appendChild(p);
  }
  mine.sort((a, b) => a - b).forEach(t => {
    const b = currentBoard[t];
    const o = state.owners[t];
    const row = document.createElement('div');
    row.className = 'mrow';
    const bar = document.createElement('div');
    bar.className = 'cbar';
    bar.style.background = b.g ? GROUP_COLORS[b.g] : (b.t === 'rail' ? '#8fa2c8' : '#5fa8d3');
    const nm = document.createElement('div');
    nm.className = 'mname';
    nm.innerHTML = escapeHtml(b.name) + (o.mortgaged ? ' <span style="color:#ff8b8b">mortgaged</span>' : '') + '<div class="mh">' + (b.t === 'prop' ? (o.houses === 5 ? 'Hotel' : o.houses + ' house' + (o.houses === 1 ? '' : 's')) : 'No buildings') + (b.t === 'prop' && ownsGroup(state, myId, b.g) ? ' · full set' : '') + '</div>';
    row.appendChild(bar); row.appendChild(nm);
    const mbtn = document.createElement('button');
    mbtn.className = 'btn';
    mbtn.textContent = o.mortgaged ? 'Unmortgage' : 'Mortgage';
    mbtn.onclick = () => { if (o.mortgaged) doUnmortgage(t); else doMortgage(t); close(); };
    row.appendChild(mbtn);
    if (b.t === 'prop' && ownsGroup(state, myId, b.g)) {
      const minus = document.createElement('button');
      minus.className = 'btn'; minus.textContent = '−';
      minus.disabled = o.houses === 0;
      minus.onclick = () => { doSell(t); close(); };
      const plus = document.createElement('button');
      plus.className = 'btn'; plus.textContent = o.houses === 5 ? 'Max' : '+ $' + b.house;
      plus.disabled = o.houses === 5 || state.players.find(p => p.id === myId).money < b.house;
      plus.onclick = () => { doBuild(t); close(); };
      row.appendChild(minus); row.appendChild(plus);
    }
    card.appendChild(row);
  });
  const closeBtn = document.createElement('button');
  closeBtn.className = 'btn';
  closeBtn.style.width = '100%';
  closeBtn.style.marginTop = '8px';
  closeBtn.textContent = 'Close';
  closeBtn.onclick = close;
  card.appendChild(closeBtn);
  wrap.appendChild(card);
  wrap.onclick = (e) => { if (e.target === wrap) close(); };
  function close() { wrap.remove(); }
  document.body.appendChild(wrap);
}

export function resetUi() {
  Object.values(tokenEls).forEach(e => e.remove());
  tokenEls = {}; prevPos = {}; lastLogN = -1; lastDice = [0, 0]; animGen = {}; animating = {};
}

export function applyMap(state) {
  const id = (state && state.settings && state.settings.map) || 'world';
  if (id === currentMap && built) return;
  const first = !built;
  currentMap = id;
  currentBoard = boardFor(id);
  const theme = (MAPS[id] || MAPS.world).theme;
  document.body.classList.remove('theme-world', 'theme-neon', 'theme-paper');
  document.body.classList.add(theme);
  if (first) return;
  const board = $('board');
  if (board) Array.from(board.querySelectorAll('.tile, .rimflag')).forEach((el) => el.remove());
  labelEls.length = 0; rimEls.length = 0; tokenEls = {}; prevPos = {}; prevCash = {}; animGen = {}; animating = {};
  built = false;
  buildBoard();
}

export function renderSettings(state, myId, isHost, onChange) {
  applyMap(state);
  const box = $('settings');
  if (!box) return;
  const s = state.settings || {};
  box.innerHTML = '';
  const head = document.createElement('div');
  head.className = 'set-head';
  head.innerHTML = 'Room settings' + (isHost ? '' : ' <span class="set-lock">set by the host</span>');
  box.appendChild(head);

  const grid = document.createElement('div');
  grid.className = 'set-grid';

  const row = (label, value, type, key, min, max, step, suffix) => {
    const d = document.createElement('div');
    d.className = 'set-row';
    const l = document.createElement('label');
    l.textContent = label;
    const i = document.createElement('input');
    i.type = type;
    i.value = value;
    if (min !== undefined) i.min = min;
    if (max !== undefined) i.max = max;
    if (step) i.step = step;
    i.disabled = !isHost;
    if (type === 'number') {
      i.addEventListener('change', () => {
        const patch = {};
        patch[key] = Number(i.value);
        onChange(patch);
      });
    }
    d.appendChild(l);
    d.appendChild(i);
    if (suffix) {
      const sp = document.createElement('span');
      sp.className = 'set-suffix';
      sp.textContent = suffix;
      d.appendChild(sp);
    }
    grid.appendChild(d);
  };

  row('Starting cash', s.startCash, 'number', 'startCash', 100, 20000, 100, '$');
  row('Lap bonus', s.lapBase, 'number', 'lapBase', 0, 2000, 50, '$');
  row('Bonus lap extra', s.lapBonus, 'number', 'lapBonus', 0, 2000, 50, '$');
  row('Bonus lap chance', s.lapBonusChance, 'number', 'lapBonusChance', 0, 100, 5, '%');
  row('Turn timer (0 = off)', s.turnSeconds, 'number', 'turnSeconds', 0, 600, 15, 's');
  row('Jail fine', s.jailFine, 'number', 'jailFine', 0, 500, 25, '$');
  row('Max players', s.maxPlayers, 'number', 'maxPlayers', 2, 6, 1, '');

  const tog = (label, key, val) => {
    const d = document.createElement('label');
    d.className = 'set-toggle';
    const i = document.createElement('input');
    i.type = 'checkbox';
    i.checked = !!val;
    i.disabled = !isHost;
    i.addEventListener('change', () => { const p = {}; p[key] = i.checked; onChange(p); });
    d.appendChild(i);
    const t = document.createElement('span');
    t.textContent = label;
    d.appendChild(t);
    grid.appendChild(d);
  };
  tog('Free parking pot', 'freeParkingPot', s.freeParkingPot);

  box.appendChild(grid);

  const mp = document.createElement('div');
  mp.className = 'set-maps';
  const mlabel = document.createElement('div');
  mlabel.className = 'set-maplabel';
  mlabel.textContent = 'Map';
  mp.appendChild(mlabel);
  const mrow = document.createElement('div');
  mrow.className = 'set-maprow';
  ['world', 'neon', 'paper'].forEach((mid) => {
    const m = MAPS[mid];
    const b = document.createElement('button');
    b.className = 'map-btn' + (((s.map || 'world') === mid) ? ' on' : '');
    b.disabled = !isHost;
    b.dataset.map = mid;
    b.innerHTML = '<span class="map-swatch ' + m.theme + '"></span><span>' + m.label + '</span>';
    b.onclick = () => onChange({ map: mid });
    mrow.appendChild(b);
  });
  mp.appendChild(mrow);
  box.appendChild(mp);

  if (isHost) {
    const pr = document.createElement('div');
    pr.className = 'set-presets';
    ['classic', 'fast', 'long'].forEach((name) => {
      const b = document.createElement('button');
      b.className = 'btn tiny';
      b.textContent = name.charAt(0).toUpperCase() + name.slice(1);
      b.onclick = () => onChange({ preset: name });
      pr.appendChild(b);
    });
    box.appendChild(pr);
  }
}

export function openProps(state) {
  const body = $('propsBody');
  if (!body) return;
  body.innerHTML = '';
  const rows = [];
  currentBoard.forEach((b, i) => {
    if (!b.price) return;
    const o = state.owners ? state.owners[i] : null;
    const owner = o && state.players ? state.players.find((p) => p.id === o.owner) : null;
    rows.push({ b, i, o, owner });
  });
  const groupOf = (r) => (r.b.g ? GROUPS.indexOf(r.b.g) + 1 : (r.b.t === 'rail' ? 'A' : 'U'));
  const rank = (g) => (g === 'A' ? 9 : g === 'U' ? 10 : g);
  rows.sort((a, c) => (rank(groupOf(a)) - rank(groupOf(c))) || (a.i - c.i));
  let lastG = null;
  rows.forEach((r) => {
    const g = groupOf(r);
    if (g !== lastG) {
      lastG = g;
      const gh = document.createElement('div');
      gh.className = 'props-group';
      gh.textContent = g === 'A' ? 'Airports' : g === 'U' ? 'Utilities' : 'Group ' + g;
      body.appendChild(gh);
    }
    const d = document.createElement('div');
    d.className = 'props-row' + (r.owner ? ' owned' : '');
    const dot = document.createElement('span');
    dot.className = 'props-dot';
    dot.style.background = r.owner ? r.owner.color : 'transparent';
    dot.style.boxShadow = r.owner ? 'none' : 'inset 0 0 0 1px #44506b';
    d.appendChild(dot);
    const nm = document.createElement('span');
    nm.className = 'props-name';
    nm.textContent = r.b.name;
    d.appendChild(nm);
    const meta = document.createElement('span');
    meta.className = 'props-meta';
    if (r.owner) {
      let m = r.owner.name;
      if (r.o.mortgaged) m += ' · mortgaged';
      if (r.o.houses === 5) m += ' · hotel';
      else if (r.o.houses) m += ' · ' + r.o.houses + ' house' + (r.o.houses === 1 ? '' : 's');
      meta.textContent = m;
      meta.style.color = r.owner.color;
    } else {
      meta.textContent = '$' + r.b.price;
    }
    d.appendChild(meta);
    body.appendChild(d);
  });
}
