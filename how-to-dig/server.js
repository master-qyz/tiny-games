// 静态文件 + WebSocket 房间服务器。每个房间一个权威 World。
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { extname, join, normalize, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { networkInterfaces } from 'node:os';
import { randomUUID } from 'node:crypto';
import { WebSocketServer } from 'ws';
import { World, BOT_ID } from './public/shared/sim.js';
import { encode, decode } from './public/shared/protocol.js';
import { TICK, MAX_PLAYERS } from './public/shared/constants.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), 'public');
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon', '.txt': 'text/plain; charset=utf-8', '.json': 'application/json' };
const CODE = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const EMPTY_TTL = 10 * 60e3, MAX_ROOMS = 200, KEEP_SLOT = 60e3, MAX_SAVES = 500;

const http = createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://x');
    if (url.pathname === '/api/health') { res.writeHead(200, { 'content-type': MIME['.json'], 'cache-control': 'no-store' }); return res.end(JSON.stringify({ ok: true, game: 'how-to-dig', rooms: rooms.size })); }
    let p = normalize(decodeURIComponent(url.pathname)).replace(/^([/\\]|\.\.[/\\])+/, '');
    if (!p || p === '.' || p.endsWith('/')) p = join(p, 'index.html');
    const file = join(ROOT, p);
    if (!file.startsWith(ROOT)) { res.writeHead(403); return res.end(); }
    const st = await stat(file);
    if (!st.isFile()) throw new Error('nf');
    res.writeHead(200, { 'content-type': MIME[extname(file)] || 'application/octet-stream', 'cache-control': p.startsWith('vendor') ? 'public, max-age=604800' : 'no-cache' });
    res.end(await readFile(file));
  } catch { res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' }); res.end('404'); }
});

const rooms = new Map(), saves = new Map();   // saves：房间空太久收工后留下的进度，凭房间号可以接着玩（服务器重启就没了）

class Room {
  constructor(code, save) {
    this.code = code; this.conns = new Map(); this.nextId = 1; this.emptyAt = Date.now(); this.away = new Map();
    this.world = new World({ save, onSend: (pid, msg) => this.out(pid, msg) });
    this.last = performance.now(); this.acc = 0; this.over = 0;
  }
  out(pid, msg) {
    if (!this.conns.size) return;
    if (pid !== null) { const ws = this.conns.get(pid); if (ws && ws.readyState === 1) ws.send(encode(msg)); return; }
    const data = encode(msg);
    for (const ws of this.conns.values()) {
      if (ws.readyState !== 1 || !ws.ready) continue;
      if (ws.bufferedAmount > 1 << 20) { ws.terminate(); continue; }         // 积压太多：断开让它重连拿全量
      if (msg.t === 's' && ws.bufferedAmount > 160e3 && !msg.E) continue;     // 网慢时丢纯位置快照
      ws.send(data);
    }
  }
  join(ws, hello) {
    let id = 0;
    // 换网、刷新时旧连接可能还没断：同一个令牌再来，就顶掉旧的那条，而不是多出一台车
    if (hello.token) for (const o of this.conns.values()) if (o.token === hello.token) { this.leave(o); this.fail(o, '你在另一个窗口里上线了'); break; }
    const old = hello.token && this.away.get(hello.token);
    if (old) { id = old.id; this.away.delete(hello.token); }
    else { if (this.world.humansN() >= MAX_PLAYERS) return this.fail(ws, '房间满了（最多 8 台）'); id = this.nextId++; if (id >= BOT_ID) return this.fail(ws, '房间太老了，开个新的吧'); }
    ws.pid = id; ws.room = this; ws.token = old ? hello.token : randomUUID();
    if (!this.world.players.has(id)) this.world.addPlayer(id, { name: hello.name, color: hello.color, hat: hello.hat });   // 只收外观，别的不信
    else { const p = this.world.players.get(id); p.epoch++; p.away = false; p.seen = this.world.time; if (hello.fresh) this.world.setLook(id, hello); }   // fresh：从标题页重新进来的，不是自动重连
    this.conns.set(id, ws);
    this.syncBot();
    ws.send(JSON.stringify({ ...this.world.initMsg(id), room: this.code, token: ws.token }));
    ws.send(encode(this.world.fullTerrain()));
    ws.ready = true;
  }
  fail(ws, why) { ws.send(JSON.stringify({ t: 'err', why })); ws.close(); }
  leave(ws, quit) {
    if (this.conns.get(ws.pid) !== ws) return;
    this.conns.delete(ws.pid);
    if (!this.conns.size) this.emptyAt = Date.now();
    if (quit) { this.world.removePlayer(ws.pid); if (this.conns.size) this.syncBot(); return; }   // 主动退出：不留空车
    const p = this.world.players.get(ws.pid); if (p) { p.away = true; p.f = 0; }
    this.away.set(ws.token, { id: ws.pid, at: Date.now() });
  }
  // 只有一个真人时，学徒小铲来帮忙；人多了它就下班
  syncBot() {
    const n = this.world.humansN(), has = this.world.players.has(BOT_ID);
    if (n <= 1 && !has) this.world.addPlayer(BOT_ID, { name: '学徒小铲', color: 0x3ccf6d, hat: 'helmet', bot: true });
    if (n > 1 && has) this.world.removePlayer(BOT_ID);
  }
  tick(now) {
    for (const [k, a] of this.away) if (Date.now() - a.at > KEEP_SLOT) { this.away.delete(k); this.world.removePlayer(a.id); this.syncBot(); }
    if (!this.conns.size) { this.last = now; return; }
    this.acc = Math.min(this.acc + (now - this.last) / 1000, TICK * 5); this.last = now;
    while (this.acc >= TICK) { this.acc -= TICK; this.world.step(); }
  }
}

const wss = new WebSocketServer({ server: http, path: '/ws', maxPayload: 4096 });
wss.on('connection', (ws) => {
  ws.binaryType = 'arraybuffer'; ws.alive = true; ws.n = 0; ws.nT = Date.now();
  ws.on('pong', () => { ws.alive = true; });
  ws.on('message', (data, bin) => {
    if (bin) return;
    const now = Date.now(); if (now - ws.nT > 1000) { ws.nT = now; ws.n = 0; } if (++ws.n > 150) return;   // 限流
    let m; try { m = decode(data.toString()); } catch { return; }
    if (!m || typeof m !== 'object') return;
    try {
      if (ws.room) return ws.room.world.onMessage(ws.pid, m);
      if (m.t === 'create' || m.t === 'join') {
        let code = String(m.room || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6), room = rooms.get(code);
        if (m.t === 'create') {
          if (rooms.size >= MAX_ROOMS) { ws.send(JSON.stringify({ t: 'err', why: '服务器房间已满' })); return ws.close(); }
          do { code = Array.from({ length: 4 }, () => CODE[(Math.random() * CODE.length) | 0]).join(''); } while (rooms.has(code) || saves.has(code));
          rooms.set(code, room = new Room(code));
          console.log(`[房间] ${code} 开工`);
        }
        if (!room && saves.has(code) && rooms.size < MAX_ROOMS) { rooms.set(code, room = new Room(code, saves.get(code))); saves.delete(code); console.log(`[房间] ${code} 接着开工`); }
        if (!room) { ws.send(JSON.stringify({ t: 'err', why: `没有找到房间 ${code}` })); return ws.close(); }
        room.join(ws, m);
      }
    } catch (e) { console.error('处理消息出错', e); }
  });
  ws.on('close', (code) => ws.room?.leave(ws, code === 4000));   // 4000 = 玩家点了退出
  ws.on('error', () => {});
});

setInterval(() => {
  const now = performance.now();
  for (const [code, r] of rooms) {
    try { r.tick(now); } catch (e) { console.error(`[房间 ${code}] 模拟出错`, e); }
    if (!r.conns.size && Date.now() - r.emptyAt > EMPTY_TTL) { rooms.delete(code); if (r.world.team.earned > 0) { saves.set(code, r.world.save()); if (saves.size > MAX_SAVES) saves.delete(saves.keys().next().value); } console.log(`[房间] ${code} 收工`); }
  }
}, 1000 / 60);
setInterval(() => { for (const ws of wss.clients) { if (!ws.alive) { ws.terminate(); continue; } ws.alive = false; ws.ping(); } }, 15000);

const PORT = Number(process.env.PORT) || 5173;
http.listen(PORT, () => {
  console.log('\n  《挖掘机哪家强》 How to Dig');
  console.log(`  本机打开     http://localhost:${PORT}`);
  for (const l of Object.values(networkInterfaces())) for (const a of l || []) if (a.family === 'IPv4' && !a.internal) console.log(`  局域网朋友   http://${a.address}:${PORT}`);
  console.log('  点「和朋友一起挖」建房间，把链接发给朋友即可。\n');
});
