// 静态文件 + WebSocket 房间服务器。每个房间一个权威 World。
import { createServer } from 'node:http';
import { readFile, stat, writeFile, rename, rm } from 'node:fs/promises';
import { mkdirSync, readdirSync, readFileSync, statSync, writeFileSync, rmSync } from 'node:fs';
import zlib, { gzip, brotliCompress } from 'node:zlib';
import { promisify } from 'node:util';
import { performance } from 'node:perf_hooks';
import { extname, join, normalize, dirname, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { networkInterfaces } from 'node:os';
import { randomUUID, createHash } from 'node:crypto';
import { WebSocketServer } from 'ws';
import { World, BOT_ID } from './public/shared/sim.js';
import { encode, decode } from './public/shared/protocol.js';
import { TICK, MAX_PLAYERS, F, DYNAMITE } from './public/shared/constants.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), 'public');
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon', '.txt': 'text/plain; charset=utf-8', '.json': 'application/json' };
const CODE = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const EMPTY_TTL = 10 * 60e3, KEEP_SLOT = 60e3, MAX_SAVES = 2000, SAVE_DAYS = 60;
// 放到公网时的几道闸门，数值都很宽松，正常玩碰不到
const MAX_ROOMS = Number(process.env.MAX_ROOMS) || 200, MAX_CONNS = 600, IP_CONNS = 40, IP_CREATES = 15, IP_OPENS = 900, HELLO_MS = 10e3, IDLE_MS = (Number(process.env.IDLE_MIN) || 15) * 60e3, BUSY = 0.85;

// 静态文件：压缩一次放内存里，带 ETag，第二次打开几乎不走流量
const gz = promisify(gzip), br = promisify(brotliCompress), files = new Map();
async function asset(p) {
  const file = join(ROOT, p); if (!file.startsWith(ROOT + sep)) return null;
  const st = await stat(file); if (!st.isFile()) return null;
  const old = files.get(file); if (old && old.at === st.mtimeMs) return old;
  const raw = await readFile(file), type = MIME[extname(file)] || 'application/octet-stream', small = raw.length < 800 || /png|x-icon/.test(type);
  const [g, b] = small ? [null, null] : await Promise.all([gz(raw, { level: 9 }), br(raw, { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 9 } })]);
  const a = { at: st.mtimeMs, type, raw, gzip: g, br: b, tag: `"${createHash('sha1').update(raw).digest('base64url').slice(0, 16)}"` };
  files.set(file, a); return a;
}
const http = createServer(async (req, res) => {
  const head = { 'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer' };
  try {
    if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405, head); return res.end(); }
    const url = new URL(req.url, 'http://x');
    if (url.pathname === '/api/health') {
      let players = 0, open = 0; for (const r of rooms.values()) { players += r.conns.size; if (r.open) open += r.conns.size; }
      res.writeHead(200, { ...head, 'content-type': MIME['.json'], 'cache-control': 'no-store' }); return res.end(JSON.stringify({ ok: true, game: 'how-to-dig', rooms: rooms.size, players, open }));
    }
    let p = normalize(decodeURIComponent(url.pathname)).replace(/^([/\\]|\.\.[/\\])+/, '');
    if (!p || p === '.' || p.endsWith('/')) p = join(p, 'index.html');
    const a = await asset(p); if (!a) throw new Error('nf');
    Object.assign(head, { 'content-type': a.type, etag: a.tag, vary: 'accept-encoding', 'cache-control': p.startsWith('vendor') ? 'public, max-age=604800' : 'no-cache' });
    if (req.headers['if-none-match']?.includes(a.tag)) { res.writeHead(304, head); return res.end(); }
    const acc = String(req.headers['accept-encoding'] || ''), enc = a.br && /\bbr\b/.test(acc) ? 'br' : a.gzip && /\bgzip\b/.test(acc) ? 'gzip' : null, body = enc ? a[enc] : a.raw;
    if (enc) head['content-encoding'] = enc;
    res.writeHead(200, { ...head, 'content-length': body.length }); res.end(req.method === 'HEAD' ? undefined : body);
  } catch (e) { if (e.syscall && !['ENOENT', 'ENOTDIR', 'ENAMETOOLONG'].includes(e.code)) console.error('静态文件出错', e); res.writeHead(404, { ...head, 'content-type': 'text/plain; charset=utf-8' }); res.end('404'); }
});

const rooms = new Map(), saves = new Map();   // saves：房间空太久收工后留下的进度，凭房间号可以接着玩

// 设了 DATA_DIR 就把进度写到磁盘，重启、更新版本都不丢；没设就只在内存里
const DIR = process.env.DATA_DIR || '';
if (DIR) {
  mkdirSync(DIR, { recursive: true });
  const list = readdirSync(DIR).filter((f) => /^[A-Z0-9]{4}\.json$/.test(f)).map((f) => ({ f, at: statSync(join(DIR, f)).mtimeMs })).sort((a, b) => a.at - b.at);
  for (const [i, { f, at }] of list.entries()) {
    if (Date.now() - at > SAVE_DAYS * 864e5 || i < list.length - MAX_SAVES) { rmSync(join(DIR, f), { force: true }); continue; }
    try { saves.set(f.slice(0, 4), JSON.parse(readFileSync(join(DIR, f), 'utf8'))); } catch { /* 坏文件就算了 */ }
  }
  console.log(`[存档] 读到 ${saves.size} 个工地`);
}
async function persist(code, save) { if (!DIR) return; const f = join(DIR, `${code}.json`); try { await writeFile(f + '.tmp', JSON.stringify(save)); await rename(f + '.tmp', f); } catch (e) { console.error('存档写不进去', e.message); } }
const saveOf = (r) => ({ ...r.world.save(), open: r.open, purse: r.purses() });
// 收工存档。朋友可能过很久才点开邀请链接，所以好友工地没赚到钱也留着；没赚到钱的公共工地就不留了
function shelve(code, r) {
  if (r.open && !(r.world.team.earned > 0)) return;
  const s = saveOf(r); saves.set(code, s); persist(code, s);
  if (saves.size > MAX_SAVES) { let old = null; for (const [c, v] of saves) { old ??= c; if (!(v.earned > 0)) { old = c; break; } } saves.delete(old); if (DIR) rm(join(DIR, `${old}.json`), { force: true }).catch(() => {}); }   // 先丢没赚到钱的
}
// 房间数到顶时，先把没人的房间收掉腾位子（进度照存）
function makeSpace() {
  if (rooms.size < MAX_ROOMS) return true;
  let b = null; const rank = (r) => (r.away.size ? 1e15 : 0) + r.emptyAt;   // 先挑没人等着回来的，再挑空得最久的
  for (const e of rooms) if (!e[1].conns.size && (!b || rank(e[1]) < rank(b[1]))) b = e;
  if (!b) return false; rooms.delete(b[0]); shelve(b[0], b[1]); return true;
}

class Room {
  constructor(code, save, open) {
    this.open = !!open; this.bad = 0; this.savedAt = Date.now();   // open：公共工地，「随机组队」能进来
    this.code = code; this.conns = new Map(); this.lastId = 0; this.emptyAt = Date.now(); this.away = new Map();
    this.purse = new Map(Object.entries(save?.purse || {}));   // 令牌 → 个人的小费和炸药：离开久了、服务器重启后还能拿回来
    this.world = new World({ save, onSend: (pid, msg) => this.out(pid, msg) });
    this.last = performance.now(); this.acc = 0; this.over = 0;
  }
  stash(token, id) { const p = this.world.players.get(id); if (!p || !token || !(p.tips > 0 || p.dyn > 1)) return; this.purse.delete(token); this.purse.set(token, { tips: p.tips, dyn: p.dyn }); if (this.purse.size > 40) this.purse.delete(this.purse.keys().next().value); }
  purses() { for (const ws of this.conns.values()) this.stash(ws.token, ws.pid); for (const [t, a] of this.away) this.stash(t, a.id); return Object.fromEntries(this.purse); }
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
    if (hello.token) for (const o of this.conns.values()) if (o.token === hello.token) { this.leave(o); refuse(o, '你在另一个窗口里上线了', 1); break; }
    const old = hello.token && this.away.get(hello.token);
    if (old) { id = old.id; this.away.delete(hello.token); }
    else {
      if (this.world.humansN() >= MAX_PLAYERS) return refuse(ws, '房间满了（最多 8 台），等会儿再来');
      do this.lastId = this.lastId % (BOT_ID - 1) + 1; while (this.world.players.has(this.lastId)); id = this.lastId;   // 编号循环用，房间开多久都不会用完
    }
    const mine = !old && typeof hello.token === 'string' && this.purse.get(hello.token);
    ws.pid = id; ws.room = this; ws.token = old || mine ? hello.token : randomUUID();
    if (!this.world.players.has(id)) this.world.addPlayer(id, { name: hello.name, color: hello.color, hat: hello.hat, tips: mine ? mine.tips : 0 });   // 只收外观，别的不信
    else { const p = this.world.players.get(id); p.epoch++; p.away = false; p.seen = this.world.time; if (hello.fresh) this.world.setLook(id, hello); }   // fresh：从标题页重新进来的，不是自动重连
    if (mine) { this.world.players.get(id).dyn = Math.max(1, Math.min(DYNAMITE.max, mine.dyn | 0)); this.purse.delete(hello.token); }
    this.conns.set(id, ws);
    this.syncBot();
    ws.send(JSON.stringify({ ...this.world.initMsg(id), room: this.code, open: this.open ? 1 : 0, token: ws.token }));
    ws.send(encode(this.world.fullTerrain()));
    ws.ready = true;
  }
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
    for (const [k, a] of this.away) if (Date.now() - a.at > KEEP_SLOT) { this.stash(k, a.id); this.away.delete(k); this.world.removePlayer(a.id); this.syncBot(); }
    if (!this.conns.size) { this.last = now; return; }
    this.acc = Math.min(this.acc + (now - this.last) / 1000, TICK * 5); this.last = now;
    while (this.acc >= TICK) { this.acc -= TICK; this.world.step(); }
  }
}

const wss = new WebSocketServer({ server: http, path: '/ws', maxPayload: 4096 });
const ips = new Map();   // 每个来源：在线连接数、最近的开房和连接次数
const ipOf = (req) => String(req.headers['x-real-ip'] || req.headers['x-forwarded-for'] || '').split(',')[0].trim() || req.socket.remoteAddress || '?';
let busy = 0, elu = performance.eventLoopUtilization();
setInterval(() => { const e = performance.eventLoopUtilization(elu); elu = performance.eventLoopUtilization(); busy = e.utilization; }, 4000).unref();
setInterval(() => { for (const [k, q] of ips) if (q.n <= 0 && Date.now() - q.at > 600e3) ips.delete(k); }, 60e3).unref();
// gone：房间真的没了，客户端才会丢掉房间号；别的情况都留着「加入工地」按钮
const refuse = (ws, why, gone) => { if (ws.readyState === 1) ws.send(JSON.stringify({ t: 'err', why, gone })); ws.close(); setTimeout(() => ws.terminate(), 1000).unref(); };
let live = 0;   // 正常在线的连接数，被拒绝的不算，免得有人用一堆连接把别人挡在外面
function newRoom(ws, open) {
  if (busy > BUSY || !makeSpace()) return refuse(ws, '服务器现在太挤了，过几分钟再来开新工地');
  if (++ws.ip.creates > IP_CREATES) return refuse(ws, '开工地开得太快了，歇十分钟吧');
  let code; do { code = Array.from({ length: 4 }, () => CODE[(Math.random() * CODE.length) | 0]).join(''); } while (rooms.has(code) || saves.has(code));
  const room = new Room(code, undefined, open); rooms.set(code, room); console.log(`[房间] ${code} 开工${open ? '（公共）' : ''}`); return room;
}
// 随机组队：优先去人多但还宽敞的公共工地，没有就新开一个等人来
function openRoom() { let b = null, bs = -1; for (const r of rooms.values()) { const n = r.world.humansN(); if (!r.open || !r.conns.size || n >= MAX_PLAYERS) continue; const s = n < 6 ? n + 10 : 1; if (s > bs) { bs = s; b = r; } } return b; }
wss.on('connection', (ws, req) => {
  const key = ipOf(req); let ip = ips.get(key); if (!ip) ips.set(key, ip = { n: 0, creates: 0, opens: 0, at: Date.now() });
  if (Date.now() - ip.at > 600e3) { ip.at = Date.now(); ip.creates = ip.opens = 0; }
  ws.ip = ip; ip.n++; ws.once('close', () => { ip.n--; });
  ws.on('error', () => {});
  if (live >= MAX_CONNS || ip.n > IP_CONNS || ++ip.opens > IP_OPENS) return refuse(ws, '服务器现在太挤了，过几分钟再来');
  live++; ws.once('close', () => { live--; });
  setTimeout(() => { if (!ws.room) ws.terminate(); }, HELLO_MS).unref();
  ws.binaryType = 'arraybuffer'; ws.alive = true; ws.n = 0; ws.nT = Date.now();
  // 限流；正常玩每秒三四十条，多出几十倍的就是捣乱。空帧、二进制帧、ping 也都算
  const flood = () => { const now = Date.now(); if (now - ws.nT > 1000) { ws.nT = now; ws.n = 0; } if (++ws.n > 1500) ws.terminate(); return ws.n > 150; };
  ws.on('pong', () => { ws.alive = true; flood(); }); ws.on('ping', flood);
  ws.on('message', (data, bin) => {
    if (flood() || bin) return;
    const now = Date.now();
    let m; try { m = decode(data.toString()); } catch { return; }
    if (!m || typeof m !== 'object') return;
    try {
      if (ws.room) {
        if (m.t === 'p' ? m.th > 0 || (m.f & (F.DIG | F.CHARGE)) || Math.abs((m.a || 0) - (ws.aim || 0)) > 0.02 : m.t !== 'ping' && m.t !== 'away') ws.act = now; if (m.t === 'p') ws.aim = m.a;
        if (m.t === 'chat' && ws.room.open) return;   // 公共工地都是陌生人，只能发快捷语
        return ws.room.world.onMessage(ws.pid, m);
      }
      if (m.t === 'create' || m.t === 'join' || m.t === 'match') {
        ws.act = now;
        let code = String(m.room || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6), room = rooms.get(code);
        if (m.t !== 'join') { room = (m.t === 'match' && openRoom()) || newRoom(ws, m.t === 'match'); if (!room) return; }
        if (!room && saves.has(code) && !makeSpace()) return refuse(ws, '服务器现在太挤了。工地的进度还在，过几分钟再来');
        if (!room && saves.has(code)) { rooms.set(code, room = new Room(code, saves.get(code), saves.get(code).open)); saves.delete(code); console.log(`[房间] ${code} 接着开工`); }
        if (!room) return refuse(ws, `没有找到房间 ${code}`, 1);
        room.join(ws, m);
      }
    } catch (e) { console.error('处理消息出错', e); }
  });
  ws.on('close', (code) => ws.room?.leave(ws, code === 4000));   // 4000 = 玩家点了退出
});

setInterval(() => {
  const now = performance.now();
  for (const [code, r] of rooms) {
    try { r.tick(now); } catch (e) {
      if (r.bad++ < 3) console.error(`[房间 ${code}] 模拟出错`, e);
      if (r.bad > 60) { rooms.delete(code); shelve(code, r); for (const ws of r.conns.values()) refuse(ws, '这个工地出故障了，进度已保存，重新加入试试'); r.conns.clear(); continue; }   // 一直出错就收掉，别拖累别的房间
    }
    if (DIR && r.conns.size && Date.now() - r.savedAt > 30e3) { r.savedAt = Date.now(); if (r.world.team.earned > 0) persist(code, saveOf(r)); }
    if (!r.conns.size && Date.now() - r.emptyAt > EMPTY_TTL) { rooms.delete(code); shelve(code, r); console.log(`[房间] ${code} 收工`); }
  }
}, 1000 / 60);
setInterval(() => {
  for (const ws of wss.clients) {
    if (!ws.alive) { ws.terminate(); continue; } ws.alive = false; ws.ping();
    if (ws.room && Date.now() - ws.act > IDLE_MS) { ws.room.leave(ws); refuse(ws, '挂机太久，先下线了。点「加入工地」可以回来'); }   // 忘了关的标签页别一直占着服务器
  }
}, Math.min(15000, IDLE_MS / 2));

// 平台更新版本、重启时会先发 SIGTERM：存好进度，让玩家的浏览器自动重连到新的进程
let bye = false;
for (const sig of ['SIGTERM', 'SIGINT']) process.on(sig, () => {
  if (bye) process.exit(0); bye = true;
  for (const [code, r] of rooms) if (DIR && (r.conns.size || !r.open || r.world.team.earned > 0)) try { writeFileSync(join(DIR, `${code}.json`), JSON.stringify(saveOf(r))); } catch { /* 尽力而为 */ }
  for (const ws of wss.clients) ws.close(1012);
  setTimeout(() => process.exit(0), 400);
});

const PORT = Number(process.env.PORT) || 5173;
http.listen(PORT, () => {
  console.log('\n  《挖掘机哪家强》 How to Dig');
  console.log(`  本机打开     http://localhost:${PORT}`);
  for (const l of Object.values(networkInterfaces())) for (const a of l || []) if (a.family === 'IPv4' && !a.internal) console.log(`  局域网朋友   http://${a.address}:${PORT}`);
  console.log('  点「和朋友一起挖」建房间，把链接发给朋友即可。\n');
});
