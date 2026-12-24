// 两种传输，同一套消息：LocalNet 在浏览器里直接跑 World（单机）；RemoteNet 连 Node 服务器（联机）
import { World, BOT_ID } from '../shared/sim.js';
import { decode, encode } from '../shared/protocol.js';
import { TICK } from '../shared/constants.js';

export class LocalNet {
  constructor({ profile, save, seed, onMsg, lag = 0, demo = false }) {
    this.local = true; this.onMsg = onMsg; this.lag = lag; this.q = []; this.acc = 0; this.paused = false; this.closed = false; this.up = [];
    this.world = new World({ save, seed, onSend: (id, m) => { if (id === null || id === 1) this.push(m); } });
    if (demo) { this.world.ev = []; this.push(this.world.initMsg(0)); this.push(this.world.fullTerrain()); return; }
    this.world.addPlayer(1, { ...profile, tips: save?.tips });
    if (save) this.world.players.get(1).dyn = Math.max(1, save.dyn | 0);
    this.world.addPlayer(BOT_ID, { name: '学徒小铲', color: 0x3ccf6d, hat: 'helmet', bot: true });
    this.world.ev = [];
    this.push(this.world.initMsg(1)); this.push(this.world.fullTerrain());
  }
  push(m) { this.q.push([performance.now() + this.lag, this.lag ? decode(encode(m)) : m]); }
  send(m) { if (this.lag) this.up.push([performance.now() + this.lag, m]); else this.world.onMessage(1, m); }
  update(dt) {
    const now = performance.now();
    while (this.up.length && this.up[0][0] <= now) this.world.onMessage(1, this.up.shift()[1]);
    if (!this.paused && this.world.players.size) {
      this.acc = Math.min(this.acc + dt, TICK * 5);
      while (this.acc >= TICK) { this.acc -= TICK; this.world.step(); }
    }
    while (this.q.length && this.q[0][0] <= now) { const m = this.q.shift()[1]; this.onMsg(m); if (this.closed) return; }
  }
  save() { const p = this.world.players.get(1); return { ...this.world.save(), tips: p ? p.tips : 0, dyn: p ? p.dyn : 0 }; }
  close() { this.closed = true; this.q.length = 0; }
}

export class RemoteNet {
  constructor({ hello, onMsg, onState }) {
    this.local = false; this.onMsg = onMsg; this.onState = onState; this.hello = hello; this.closed = false; this.tries = 0; this.room = hello.room; this.token = hello.t === 'join' ? tokenOf(hello.room) : null;   // 刷新页面也能认回自己的车
    this.rtt = 0; this.connect();
  }
  connect() {
    const url = new URL('./ws', location.href); url.protocol = location.protocol === 'https:' ? 'wss:' : 'ws:'; url.search = url.hash = '';   // 相对当前页面，放在子目录下也能连
    let ws; try { ws = this.ws = new WebSocket(url); } catch { return this.retry(); }
    ws.binaryType = 'arraybuffer';
    ws.onopen = () => { const again = this.token; ws.send(JSON.stringify({ ...this.hello, fresh: !this.live, t: again || this.hello.t === 'join' ? 'join' : this.hello.t, room: this.room, token: this.token })); };
    ws.onmessage = (e) => {
      if (this.closed || ws !== this.ws) return;
      const m = decode(e.data);
      if (m.t === 'init') { this.token = m.token; this.room = m.room; this.tries = 0; this.live = true; tokenOf(m.room, m.token); this.onState('ok'); }
      else if (m.t === 'err') { this.closed = true; if (m.gone) tokenOf(this.room, ''); this.onState('err', m.why, !m.gone); ws.close(); return; }
      else if (m.t === 'pong') { this.rtt = Math.round(performance.now() - m.n); return; }
      this.onMsg(m);
    };
    ws.onclose = () => { if (ws === this.ws && !this.closed) this.retry(); };
    ws.onerror = () => {};
  }
  retry() {
    if (++this.tries > (this.live ? 12 : 4)) { this.closed = true; this.onState('err', this.live ? '和服务器断开了，点「加入工地」回到原来的房间' : '连不上服务器，过一会儿再试', true); return; }
    this.onState('retry', this.tries);
    setTimeout(() => { if (!this.closed) this.connect(); }, Math.min(4000, 500 * this.tries));
  }
  get down() { return this.ws?.readyState !== 1; }
  send(m) { if (this.ws && this.ws.readyState === 1 && this.live) this.ws.send(JSON.stringify(m)); }
  update(dt) { this.pt = (this.pt || 0) + dt; if (this.pt > 2) { this.pt = 0; this.send({ t: 'ping', n: performance.now(), p: this.rtt }); } }
  // 4000：告诉服务器是主动退出。断着网时告诉不了，就留着令牌，回来还能认回原来的车
  close() { if (!this.closed && this.ws?.readyState === 1) tokenOf(this.room, ''); this.closed = true; this.ws?.close(4000); }
}

function tokenOf(room, v) {   // 每个标签页一份
  const k = 'htd.tok.' + String(room || '').toUpperCase();
  try { if (v === undefined) return sessionStorage.getItem(k) || null; if (v) sessionStorage.setItem(k, v); else sessionStorage.removeItem(k); } catch { /* 存不了就当新玩家 */ }
  return null;
}
