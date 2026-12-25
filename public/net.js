const ALPHA = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export const PREFIX = 'be-empire-';
const ICE = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:global.stun.twilio.com:3478' },
    {
      urls: ['turn:openrelay.metered.ca:80', 'turn:openrelay.metered.ca:443'],
      username: 'openrelayproject', credential: 'openrelayproject'
    }
  ]
};

export function randomCode(len = 5) {
  let s = '';
  for (let i = 0; i < len; i++) s += ALPHA[Math.floor(Math.random() * ALPHA.length)];
  return s;
}

export class Net {
  constructor() {
    this.peer = null;
    this.conns = [];
    this.isHost = false;
    this.code = '';
    this.handlers = {};
  }
  on(ev, fn) { this.handlers[ev] = fn; }
  emit(ev, ...a) { if (this.handlers[ev]) this.handlers[ev](...a); }

  host(code) {
    return new Promise((resolve, reject) => {
      this.isHost = true;
      this.code = code;
      const peer = new Peer(PREFIX + code, { config: ICE, debug: 1 });
      this.peer = peer;
      let settled = false;
      peer.on('open', (id) => { if (!settled) { settled = true; resolve(id); } });
      peer.on('error', (err) => {
        if (!settled && (err.type === 'unavailable-id' || err.type === 'network')) { settled = true; reject(err); }
        else if (!settled) { settled = true; reject(err); }
        else this.emit('error', err);
      });
      peer.on('connection', (conn) => {
        this.conns.push(conn);
        conn.on('data', (d) => this.emit('data', conn, d));
        conn.on('close', () => this.emit('leave', conn));
        conn.on('error', () => this.emit('leave', conn));
        this.emit('join', conn);
      });
    });
  }

  join(code) {
    return new Promise((resolve, reject) => {
      this.isHost = false;
      this.code = code;
      const peer = new Peer({ config: ICE, debug: 1 });
      this.peer = peer;
      let settled = false;
      const fail = (err) => { if (!settled) { settled = true; reject(err); } };
      peer.on('error', (err) => { if (!settled) fail(err); else this.emit('error', err); });
      peer.on('open', () => {
        const conn = peer.connect(PREFIX + code, { reliable: true, metadata: { v: 1 } });
        this.conns.push(conn);
        const timer = setTimeout(() => fail(new Error('timeout')), 15000);
        conn.on('open', () => { clearTimeout(timer); if (!settled) { settled = true; resolve(conn); } });
        conn.on('data', (d) => this.emit('data', conn, d));
        conn.on('close', () => this.emit('close', conn));
        conn.on('error', (e) => { clearTimeout(timer); fail(e); });
      });
    });
  }

  send(conn, msg) { try { conn.send(msg); } catch (e) { } }
  broadcast(msg) { this.conns.forEach(c => { if (c.open) this.send(c, msg); }); }
  destroy() { try { if (this.peer) this.peer.destroy(); } catch (e) { } }
}
