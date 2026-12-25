import { BOARD, CHANCE, CHEST, boardFor } from './board.js';
const B = (s) => (s && s.board) || BOARD;

export const DEFAULT_SETTINGS = {
  startCash: 1500, lapBase: 200, lapBonus: 100, lapBonusChance: 25,
  turnSeconds: 60, freeParkingPot: false, jailFine: 50, maxPlayers: 6, map: 'world'
};
export const PRESETS = {
  classic: { startCash: 1500, lapBase: 200, lapBonus: 100, lapBonusChance: 25, turnSeconds: 60, freeParkingPot: false, jailFine: 50, maxPlayers: 6 },
  fast: { startCash: 1000, lapBase: 250, lapBonus: 150, lapBonusChance: 35, turnSeconds: 30, freeParkingPot: true, jailFine: 75, maxPlayers: 6 },
  long: { startCash: 2500, lapBase: 200, lapBonus: 100, lapBonusChance: 15, turnSeconds: 90, freeParkingPot: false, jailFine: 50, maxPlayers: 6 }
};
export const LAP_BASE = 200;
export const LAP_BONUS = 100;
export const LAP_BONUS_CHANCE = 0.25;

export const COLORS = ['#e74c3c','#3498db','#2ecc71','#f1c40f','#9b59b6','#e67e22'];

export function newState() {
  return {
    phase: 'lobby', players: [], turn: 0, dice: [1, 1], doubles: 0,
    owners: {}, log: [], chat: [], card: null, winner: null, started: false, round: 1, turnStart: Date.now(), trade: null, pot: 0, settings: Object.assign({}, DEFAULT_SETTINGS)
  };
}

export function addPlayer(state, id, name, colorIdx) {
  if (state.started) return;
  const cap = (state.settings && state.settings.maxPlayers) || 6;
  if (state.players.length >= cap) return;
  if (state.players.some(p => p.id === id)) return;
  state.players.push({
    id, name: name.slice(0, 14), color: COLORS[colorIdx % COLORS.length],
    pos: 0, money: 1500, inJail: false, jailTurns: 0, jailCards: 0, alive: true
  });
}

export function startGame(state) {
  if (state.players.length < 2) return;
  state.started = true;
  state.phase = 'roll';
  state.turn = 0;
  state.owners = {};
  state.log = [];
  const cash = (state.settings && state.settings.startCash) || 1500;
  state.board = boardFor((state.settings && state.settings.map) || 'world');
  state.pot = 0;
  for (const p of state.players) { p.pos = 0; p.money = cash; p.inJail = false; p.jailTurns = 0; p.jailCards = 0; p.alive = true; }
  state.turnStart = Date.now();
  push(state, 'Game started. ' + state.players[0].name + ' rolls first.', 'sys');
}

function addPot(state, amount) {
  if (!state.settings || !state.settings.freeParkingPot) return;
  state.pot = (state.pot || 0) + amount;
  if (state.pot > 0) push(state, '$' + amount + ' added to Free Parking (pot $' + state.pot + ').', 'info');
}

export function setSettings(state, patch) {
  if (state.started || !patch) return;
  const s = Object.assign({}, state.settings);
  const num = (v, lo, hi, dflt) => {
    const n = Math.floor(Number(v));
    return isFinite(n) ? Math.max(lo, Math.min(hi, n)) : dflt;
  };
  if (patch.startCash !== undefined) s.startCash = num(patch.startCash, 100, 20000, 1500);
  if (patch.lapBase !== undefined) s.lapBase = num(patch.lapBase, 0, 2000, 200);
  if (patch.lapBonus !== undefined) s.lapBonus = num(patch.lapBonus, 0, 2000, 100);
  if (patch.lapBonusChance !== undefined) s.lapBonusChance = num(patch.lapBonusChance, 0, 100, 25);
  if (patch.turnSeconds !== undefined) s.turnSeconds = num(patch.turnSeconds, 0, 600, 60);
  if (patch.jailFine !== undefined) s.jailFine = num(patch.jailFine, 0, 500, 50);
  if (patch.maxPlayers !== undefined) s.maxPlayers = num(patch.maxPlayers, 2, 6, 6);
  if (patch.freeParkingPot !== undefined) s.freeParkingPot = !!patch.freeParkingPot;
  if (patch.map !== undefined) s.map = ['world', 'neon', 'paper'].indexOf(patch.map) >= 0 ? patch.map : 'world';
  state.settings = s;
  push(state, 'Room settings updated by the host.', 'sys');
}

function push(state, text, tone) {
  state.log.push({ text, tone: tone || 'info', n: state.log.length });
  if (state.log.length > 120) state.log.shift();
}

function p(state, id) { return state.players.find(x => x.id === id); }
function current(state) { return state.players[state.turn]; }

export function ownsGroup(state, playerId, group) {
  const tiles = B(state).map((b, i) => ({ b, i })).filter(x => x.b.t === 'prop' && x.b.g === group);
  return tiles.every(x => state.owners[x.i] && state.owners[x.i].owner === playerId);
}

export function rentFor(state, tile, rollTotal) {
  const o = state.owners[tile];
  if (!o || o.mortgaged) return 0;
  const b = B(state)[tile];
  if (b.t === 'rail') {
    const n = Object.keys(state.owners).filter(k => B(state)[k].t === 'rail' && state.owners[k].owner === o.owner).length;
    return [25, 50, 100, 200][Math.min(n, 4) - 1];
  }
  if (b.t === 'util') {
    const n = Object.keys(state.owners).filter(k => B(state)[k].t === 'util' && state.owners[k].owner === o.owner).length;
    return (n === 2 ? 10 : 4) * (rollTotal || 7);
  }
  if (o.houses > 0) return b.rent[o.houses];
  return ownsGroup(state, o.owner, b.g) ? b.rent[0] * 2 : b.rent[0];
}

function shuffle(a) { const b = a.slice(); for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; } return b; }
let chanceDeck = [], chestDeck = [];

export function lapPay(state, player) {
  const st = state.settings || DEFAULT_SETTINGS;
  const chance = (st.lapBonusChance || 0) / 100;
  const bonus = chance > 0 && Math.random() < chance;
  const amount = (st.lapBase || 0) + (bonus ? (st.lapBonus || 0) : 0);
  player.money += amount;
  push(state, player.name + ' completed a lap and collected $' + amount + (bonus ? ' - bonus lap!' : '') + '.', 'good');
  return amount;
}

function moveTo(state, player, target, collectGo) {
  const from = player.pos;
  let steps = (target - from + 40) % 40;
  if (collectGo && target < from) lapPay(state, player);
  player.pos = target;
  return steps;
}

function pay(state, player, amount, toPlayer) {
  if (amount <= 0) return;
  const total = player.money;
  if (total >= amount) {
    player.money -= amount;
    if (toPlayer) toPlayer.money += amount;
    return;
  }
  player.money = 0;
  if (toPlayer) toPlayer.money += total;
  bankrupt(state, player, toPlayer);
}

function bankrupt(state, player, creditor) {
  player.alive = false;
  for (const k of Object.keys(state.owners)) {
    if (state.owners[k].owner === player.id) {
      if (creditor && creditor.alive) state.owners[k].owner = creditor.id;
      else delete state.owners[k];
    }
  }
  push(state, player.name + ' went bankrupt and is out of the game.', 'bad');
  const alive = state.players.filter(x => x.alive);
  if (alive.length === 1) { state.phase = 'over'; state.winner = alive[0].id; push(state, alive[0].name + ' wins the game!', 'good'); }
}

export function doRoll(state) {
  if (state.phase !== 'roll') return;
  const player = current(state);
  const d1 = 1 + Math.floor(Math.random() * 6);
  const d2 = 1 + Math.floor(Math.random() * 6);
  state.dice = [d1, d2];
  const total = d1 + d2;
  state.card = null;

  if (player.inJail) {
    if (d1 === d2) {
      player.inJail = false; player.jailTurns = 0;
      push(state, player.name + ' rolled doubles and got out of jail.', 'good');
    } else {
      player.jailTurns++;
      if (player.jailTurns >= 3) {
        player.inJail = false; player.jailTurns = 0;
        push(state, player.name + ' paid $50 after 3 tries and is out of jail.', 'info');
        pay(state, player, 50, null);
      } else {
        push(state, player.name + ' is still in jail (try ' + player.jailTurns + '/3).', 'info');
        state.phase = 'end';
        return;
      }
    }
  } else if (d1 === d2) {
    state.doubles++;
    if (state.doubles === 3) {
      push(state, player.name + ' rolled 3 doubles and goes to jail.', 'bad');
      player.pos = 10; player.inJail = true; player.jailTurns = 0;
      state.doubles = 0; state.phase = 'end';
      return;
    }
  } else {
    state.doubles = 0;
  }

  if (!player.alive) { state.phase = 'end'; return; }
  player.pos = (player.pos + total) % 40;
  if (player.pos < total) lapPay(state, player);
  push(state, player.name + ' rolled ' + d1 + ' + ' + d2 + ' = ' + total + '.', 'roll');
  land(state, player, total);
}

function land(state, player, total) {
  const b = B(state)[player.pos];
  const o = state.owners[player.pos];
  if (b.t === 'prop' || b.t === 'rail' || b.t === 'util') {
    if (!o) {
      if (player.money >= b.price) { state.phase = 'buy'; push(state, b.name + ' is unowned. Buy it for $' + b.price + '?', 'info'); }
      else { push(state, b.name + ' is unowned and ' + player.name + ' cannot afford it.', 'info'); state.phase = 'end'; }
      return;
    }
    if (o.owner === player.id) { push(state, player.name + ' landed on own ' + b.name + '.', 'info'); state.phase = 'end'; return; }
    const owner = p(state, o.owner);
    const rent = rentFor(state, player.pos, total);
    push(state, player.name + ' pays $' + rent + ' rent to ' + owner.name + ' for ' + b.name + '.', 'bad');
    pay(state, player, rent, owner);
    state.phase = 'end';
    return;
  }
  if (b.t === 'tax') { push(state, player.name + ' pays $' + b.amount + ' ' + b.name + '.', 'bad'); pay(state, player, b.amount, null); addPot(state, b.amount); state.phase = 'end'; return; }
  if (b.t === 'gotojail') { push(state, player.name + ' goes to jail.', 'bad'); player.pos = 10; player.inJail = true; player.jailTurns = 0; state.phase = 'end'; return; }
  if (b.t === 'chance' || b.t === 'chest') { drawCard(state, player, b.t); return; }
  if (b.t === 'parking' && state.settings && state.settings.freeParkingPot && state.pot > 0) {
    push(state, player.name + ' collects the Free Parking pot: $' + state.pot + '.', 'good');
    player.money += state.pot;
    state.pot = 0;
    state.phase = 'end';
    return;
  }
  push(state, player.name + ' landed on ' + b.name + '.', 'info');
  state.phase = 'end';
}

function drawCard(state, player, kind) {
  let deck = kind === 'chance' ? chanceDeck : chestDeck;
  if (!deck.length) deck = kind === 'chance' ? shuffle(CHANCE) : shuffle(CHEST);
  const card = deck.pop();
  if (kind === 'chance') chanceDeck = deck; else chestDeck = deck;
  state.card = { text: card.text, kind };
  push(state, (kind === 'chance' ? 'Chance: ' : 'Community Chest: ') + card.text, 'card');
  const c = card;
  if (c.act === 'go') { player.pos = 0; lapPay(state, player); }
  else if (c.act === 'move') { moveTo(state, player, c.to, true); land(state, player, 7); return; }
  else if (c.act === 'money') { if (c.amount > 0) { player.money += c.amount; push(state, player.name + ' collected $' + c.amount + '.', 'good'); } else pay(state, player, -c.amount, null); }
  else if (c.act === 'jailcard') { player.jailCards++; }
  else if (c.act === 'back') { player.pos = (player.pos - c.steps + 40) % 40; land(state, player, 7); return; }
  else if (c.act === 'jail') { player.pos = 10; player.inJail = true; player.jailTurns = 0; }
  else if (c.act === 'each') {
    for (const other of state.players) {
      if (other.id === player.id || !other.alive) continue;
      if (c.amount > 0) { pay(state, other, c.amount, player); }
      else { pay(state, player, -c.amount, other); }
    }
  }
  else if (c.act === 'repairs') {
    let bill = 0;
    for (const k of Object.keys(state.owners)) if (state.owners[k].owner === player.id) bill += state.owners[k].houses === 5 ? c.hotel : state.owners[k].houses * c.house;
    if (bill > 0) { push(state, player.name + ' pays $' + bill + ' in repairs.', 'bad'); pay(state, player, bill, null); }
  }
  state.phase = 'end';
}

export function buy(state, playerId) {
  if (state.phase !== 'buy') return;
  const player = current(state);
  if (player.id !== playerId) return;
  const b = B(state)[player.pos];
  if (state.owners[player.pos] || player.money < b.price) return;
  player.money -= b.price;
  state.owners[player.pos] = { owner: player.id, houses: 0 };
  push(state, player.name + ' bought ' + b.name + ' for $' + b.price + '.', 'good');
  state.phase = 'end';
}

export function pass(state, playerId) {
  if (state.phase !== 'buy') return;
  if (current(state).id !== playerId) return;
  const tile = current(state).pos;
  push(state, current(state).name + ' passed on ' + B(state)[tile].name + '.', 'info');
  state.phase = 'end';
}

export function proposeTrade(state, fromId, offer) {
  if (state.trade || !offer) return;
  const from = p(state, fromId), to = p(state, offer.to);
  if (!from || !to || !from.alive || !to.alive || from.id === to.id) return;
  const give = (offer.give || []).filter(t => state.owners[t] && state.owners[t].owner === fromId);
  const want = (offer.want || []).filter(t => state.owners[t] && state.owners[t].owner === to.id);
  const giveCash = Math.max(0, Math.min(from.money, Math.floor(offer.giveCash || 0)));
  const wantCash = Math.max(0, Math.min(to.money, Math.floor(offer.wantCash || 0)));
  if (!give.length && !want.length && !giveCash && !wantCash) return;
  state.trade = { from: fromId, to: to.id, give, want, giveCash, wantCash };
  push(state, from.name + ' sent a trade offer to ' + to.name + '.', 'card');
}

export function acceptTrade(state, byId) {
  const t = state.trade;
  if (!t || t.to !== byId) return;
  const from = p(state, t.from), to = p(state, t.to);
  state.trade = null;
  if (!from || !to || !from.alive || !to.alive) return;
  if (t.give.some(x => !state.owners[x] || state.owners[x].owner !== from.id)) { push(state, 'Trade cancelled: a property moved.', 'bad'); return; }
  if (t.want.some(x => !state.owners[x] || state.owners[x].owner !== to.id)) { push(state, 'Trade cancelled: a property moved.', 'bad'); return; }
  if (from.money < t.giveCash || to.money < t.wantCash) { push(state, 'Trade cancelled: not enough cash.', 'bad'); return; }
  t.give.forEach(x => { state.owners[x].owner = to.id; });
  t.want.forEach(x => { state.owners[x].owner = from.id; });
  from.money -= t.giveCash; to.money += t.giveCash;
  to.money -= t.wantCash; from.money += t.wantCash;
  push(state, 'Trade done between ' + from.name + ' and ' + to.name + '.', 'good');
}

export function declineTrade(state, byId) {
  const t = state.trade;
  if (!t) return;
  if (byId !== t.to && byId !== t.from) return;
  push(state, 'Trade offer cancelled.', 'info');
  state.trade = null;
}

export function build(state, playerId, tile) {
  const player = p(state, playerId);
  const o = state.owners[tile];
  if (!player || !o || o.owner !== playerId) return;
  const b = B(state)[tile];
  if (b.t !== 'prop') return;
  if (!ownsGroup(state, playerId, b.g)) return;
  if (o.houses >= 5) return;
  const groupTiles = B(state).map((x, i) => ({ x, i })).filter(y => y.x.t === 'prop' && y.x.g === b.g).map(y => y.i);
  const minH = Math.min(...groupTiles.map(i => (state.owners[i] ? state.owners[i].houses : 0)));
  if (o.houses > minH) { push(state, 'Build evenly: finish the cheaper houses in this colour first.', 'bad'); return; }
  if (player.money < b.house) { push(state, 'Not enough cash to build.', 'bad'); return; }
  player.money -= b.house;
  o.houses++;
  push(state, player.name + (o.houses === 5 ? ' built a hotel on ' : ' built a house on ') + b.name + '.', 'good');
}

export function sell(state, playerId, tile) {
  const player = p(state, playerId);
  const o = state.owners[tile];
  if (!player || !o || o.owner !== playerId || o.houses === 0) return;
  const b = B(state)[tile];
  const groupTiles = B(state).map((x, i) => ({ x, i })).filter(y => y.x.t === 'prop' && y.x.g === b.g).map(y => y.i);
  const maxH = Math.max(...groupTiles.map(i => (state.owners[i] ? state.owners[i].houses : 0)));
  if (o.houses < maxH) { push(state, 'Sell evenly: sell from the most built property first.', 'bad'); return; }
  o.houses--;
  player.money += Math.floor(b.house / 2);
  push(state, player.name + ' sold a building on ' + b.name + ' for $' + Math.floor(b.house / 2) + '.', 'info');
}

export function mortgage(state, playerId, tile) {
  const player = p(state, playerId);
  const o = state.owners[tile];
  if (!player || !o || o.owner !== playerId || o.mortgaged) return;
  if (o.houses > 0) { push(state, 'Sell the buildings on this group before mortgaging.', 'bad'); return; }
  o.mortgaged = true;
  const cash = Math.floor(B(state)[tile].price / 2);
  player.money += cash;
  push(state, player.name + ' mortgaged ' + B(state)[tile].name + ' for $' + cash + '.', 'info');
}

export function unmortgage(state, playerId, tile) {
  const player = p(state, playerId);
  const o = state.owners[tile];
  if (!player || !o || o.owner !== playerId || !o.mortgaged) return;
  const cost = Math.ceil(B(state)[tile].price * 0.55);
  if (player.money < cost) { push(state, 'Not enough cash to lift the mortgage.', 'bad'); return; }
  player.money -= cost;
  o.mortgaged = false;
  push(state, player.name + ' lifted the mortgage on ' + B(state)[tile].name + ' for $' + cost + '.', 'info');
}

export function payJail(state, playerId) {
  const player = p(state, playerId);
  if (!player || !player.inJail || state.phase !== 'roll') return;
  const fine = (state.settings && state.settings.jailFine) || 50;
  if (player.money < fine) return;
  player.money -= fine; player.inJail = false; player.jailTurns = 0;
  addPot(state, fine);
  push(state, player.name + ' paid $50 to get out of jail.', 'info');
}

export function useJailCard(state, playerId) {
  const player = p(state, playerId);
  if (!player || !player.inJail || player.jailCards < 1) return;
  player.jailCards--; player.inJail = false; player.jailTurns = 0;
  push(state, player.name + ' used a Get Out of Jail Free card.', 'info');
}

export function endTurn(state) {
  if (state.phase === 'over') return;
  state.card = null;
  const player = current(state);
  if (player && player.alive && state.dice[0] === state.dice[1] && !player.inJail && state.phase !== 'end') { /* doubles handled below */ }
  const wasDoubles = state.dice[0] === state.dice[1] && !player.inJail;
  if (wasDoubles && player.alive && state.phase !== 'over' && state.doubles > 0) {
    state.phase = 'roll';
    push(state, player.name + ' rolled doubles and rolls again.', 'roll');
    return;
  }
  let guard = 0;
  do {
    state.turn = (state.turn + 1) % state.players.length;
    guard++;
  } while (!state.players[state.turn].alive && guard < 10);
  if (state.turn === 0) state.round++;
  state.doubles = 0;
  state.phase = 'roll';
  state.turnStart = Date.now();
  push(state, 'It is ' + current(state).name + "'s turn.", 'turn');
}
