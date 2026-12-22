// Live co-build with friends: peer-to-peer (WebRTC via the free PeerJS cloud broker).
import Peer from 'peerjs';

const COLORS = ['#ff5e5b', '#00bbf9', '#06d6a0', '#ffb703', '#9b5de5', '#f15bb5'];
const RELAY = new Set(['items', 'room', 'cursor', 'chat', 'react', 'hello', 'bye']);

export class Live extends EventTarget {
  constructor() {
    super();
    this.peer = null;
    this.conns = new Map();
    this.role = null;
    this.people = new Map(); // peerId -> {name, avatar, color}
  }

  emit(type, detail) { this.dispatchEvent(new CustomEvent(type, { detail })); }
  get active() { return !!this.role; }
  get count() { return this.conns.size; }

  _peer() {
    return new Promise((resolve, reject) => {
      const id = 'sb-' + Math.random().toString(36).slice(2, 10);
      const p = new Peer(id, { debug: 0 });
      const t = setTimeout(() => reject(new Error('timeout')), 15000);
      p.on('open', (pid) => { clearTimeout(t); resolve(p); });
      p.on('error', (e) => { clearTimeout(t); this.emit('error', e); reject(e); });
      p.on('disconnected', () => { try { p.reconnect(); } catch { /* ignore */ } });
    });
  }

  async host(me) {
    if (this.role === 'host') return this.peer.id;
    this.stop();
    this.me = { ...me, color: COLORS[0] };
    this.peer = await this._peer();
    this.role = 'host';
    this.peer.on('connection', (conn) => this._attach(conn));
    return this.peer.id;
  }

  async join(hostId, me) {
    this.stop();
    this.me = { ...me, color: COLORS[1 + Math.floor(Math.random() * (COLORS.length - 1))] };
    this.peer = await this._peer();
    this.role = 'guest';
    const conn = this.peer.connect(hostId, { reliable: true });
    this._attach(conn);
    return new Promise((resolve, reject) => {
      const t = setTimeout(() => reject(new Error('Could not reach your friend')), 15000);
      conn.on('open', () => { clearTimeout(t); resolve(); });
      conn.on('error', (e) => { clearTimeout(t); reject(e); });
    });
  }

  _attach(conn) {
    conn.on('open', () => {
      this.conns.set(conn.peer, conn);
      conn.send({ t: 'hello', ...this.me });
    });
    conn.on('data', (d) => {
      if (!d || typeof d !== 'object') return;
      if (d.t === 'hello') {
        const color = this.role === 'host' ? COLORS[(this.people.size + 1) % COLORS.length] : d.color;
        this.people.set(conn.peer, { name: String(d.name || 'Friend').slice(0, 20), avatar: d.avatar, color });
        this.emit('join', { id: conn.peer, ...this.people.get(conn.peer) });
      }
      if (this.role === 'host' && RELAY.has(d.t)) {
        for (const [id, c] of this.conns) if (id !== conn.peer && c.open) c.send({ ...d, from: d.from || conn.peer });
      }
      this.emit('msg', { ...d, from: d.from || conn.peer });
    });
    conn.on('close', () => {
      const who = this.people.get(conn.peer);
      this.conns.delete(conn.peer);
      this.people.delete(conn.peer);
      this.emit('leave', { id: conn.peer, ...who });
      if (this.role === 'guest') this.emit('ended');
    });
  }

  send(msg, to) {
    for (const [id, c] of this.conns) if ((!to || id === to) && c.open) c.send(msg);
  }

  colorOf(id) { return this.people.get(id)?.color || '#9b5de5'; }

  stop() {
    if (!this.peer) return;
    this.send({ t: 'bye' });
    for (const c of this.conns.values()) c.close();
    this.conns.clear();
    this.people.clear();
    this.peer.destroy();
    this.peer = null;
    this.role = null;
  }
}
