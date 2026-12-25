import test from 'node:test'; import assert from 'node:assert/strict'; import { spawn } from 'node:child_process'; import { fileURLToPath } from 'node:url'; import WebSocket from 'ws';
import { decode } from '../public/shared/protocol.js';
const PORT = 5391, dir = fileURLToPath(new URL('..', import.meta.url));
let srv; test.before(async () => { srv = spawn(process.execPath, ['server.js'], { cwd: dir, env: { ...process.env, PORT }, stdio: ['ignore', 'pipe', 'inherit'] }); await new Promise((r) => srv.stdout.once('data', r)); }); test.after(() => srv.kill());

const client = (hello) => new Promise((ok, bad) => {
  const ws = new WebSocket(`ws://localhost:${PORT}/ws`), c = { ws, msgs: [], n: {}, wait: (f, ms = 4000) => new Promise((r, j) => { const m = c.msgs.find(f); if (m) return r(m); const T = setTimeout(() => j(new Error('超时')), ms); c.hook = (q) => { if (f(q)) { clearTimeout(T); c.hook = null; r(q); } }; }), send: (m) => ws.send(JSON.stringify(m)) };
  ws.binaryType = 'arraybuffer'; ws.on('open', () => { c.send(hello); ok(c); }); ws.on('error', bad); ws.on('message', (d, bin) => { const m = decode(bin ? d : d.toString()); c.n[m.t] = (c.n[m.t] || 0) + 1; c.msgs.push(m); if (c.msgs.length > 600) c.msgs.shift(); c.hook?.(m); });
});
const J = (o) => ({ name: '测试', color: 0xffb800, hat: 'none', ...o });

test('静态文件与健康检查；不能越权读取', async () => {
  assert.equal((await (await fetch(`http://localhost:${PORT}/api/health`)).json()).game, 'how-to-dig'); const r = await fetch(`http://localhost:${PORT}/`); assert.equal(r.status, 200); assert.match(await r.text(), /挖掘机哪家强/);
  for (const p of ['/%2e%2e/server.js', '/..%2fserver.js', '/%2e%2e%2f%2e%2e%2fetc/passwd', '/nope.js', '/%zz']) assert.notEqual((await fetch(`http://localhost:${PORT}${p}`)).status, 200, p);
});
test('建房 → 加入 → 地形一致 → 断线重连保留身份', async () => {
  const a = await client(J({ t: 'create' })), ia = await a.wait((m) => m.t === 'init'); assert.match(ia.room, /^[A-Z0-9]{4}$/); await a.wait((m) => m.t === 'terr' && m.reset); await a.wait((m) => m.t === 's');
  assert.equal(ia.players.length + 0 >= 1, true);
  const b = await client(J({ t: 'join', room: ia.room.toLowerCase(), name: '乙' })), ib = await b.wait((m) => m.t === 'init'); assert.equal(ib.room, ia.room); assert.notEqual(ib.you, ia.you); assert.equal(ib.seed, ia.seed);
  await a.wait((m) => m.t === 's' && m.E?.some((e) => e[0] === 'join' && e[1].id === ib.you)); assert.ok(!ib.players.some((p) => p.bot), '两个真人时小铲下班');
  b.ws.terminate(); await new Promise((r) => setTimeout(r, 200)); const b2 = await client(J({ t: 'join', room: ia.room, token: ib.token })), i2 = await b2.wait((m) => m.t === 'init'); assert.equal(i2.you, ib.you, '重连后还是同一台车');
  a.ws.close(); b2.ws.close();
});
test('不存在的房间、垃圾数据、满员', async () => {
  const x = await client(J({ t: 'join', room: 'ZZZZ' })); assert.ok((await x.wait((m) => m.t === 'err')).why);
  const g = await client(J({ t: 'create' })), ig = await g.wait((m) => m.t === 'init'); for (const s of ['', '{', 'null', '[]', '{"t":1}', '{"t":"p","v":"x"}', Buffer.from([1, 2, 3])]) g.ws.send(s); await new Promise((r) => setTimeout(r, 200)); const n = g.n.s; await new Promise((r) => setTimeout(r, 300)); assert.ok(g.n.s > n, '服务器还活着');
  const rest = await Promise.all(Array.from({ length: 7 }, () => client(J({ t: 'join', room: ig.room })))); await Promise.all(rest.map((c) => c.wait((m) => m.t === 'init'))); const full = await client(J({ t: 'join', room: ig.room })); assert.match((await full.wait((m) => m.t === 'err')).why, /满/); for (const c of [g, ...rest]) c.ws.close();
});
test('旧连接还没断就带令牌重来：顶掉旧的，不会多出一台车', async () => {
  const a = await client(J({ t: 'create' })), ia = await a.wait((m) => m.t === 'init'), b = await client(J({ t: 'join', room: ia.room, token: ia.token })), ib = await b.wait((m) => m.t === 'init');
  assert.equal(ib.you, ia.you); assert.equal(ib.players.filter((p) => !p.bot).length, 1); assert.ok(ib.players.some((p) => p.bot), '还是一个人，小铲不该下班'); assert.match((await a.wait((m) => m.t === 'err')).why, /另一个窗口/); b.ws.close(4000);
});
test('主动退出马上腾位子；冒充小铲、自带小费都不行', async () => {
  const a = await client(J({ t: 'create' })), ia = await a.wait((m) => m.t === 'init'), b = await client(J({ t: 'join', room: ia.room, bot: true, tips: 9999 })), ib = await b.wait((m) => m.t === 'init');
  assert.equal(ib.players.find((p) => p.id === ib.you).bot, 0); assert.equal((await b.wait((m) => m.t === 'me')).tips, 0);
  b.ws.close(4000); await a.wait((m) => m.t === 's' && m.E?.some((e) => e[0] === 'leave' && e[1].id === ib.you)); await a.wait((m) => m.t === 's' && m.E?.some((e) => e[0] === 'join' && e[1].bot)); a.ws.close(4000);
});
test('刷新后换了名字和颜色：同一台车，新样子，朋友也看得到', async () => {
  const a = await client(J({ t: 'create' })), ia = await a.wait((m) => m.t === 'init'), b = await client(J({ t: 'join', room: ia.room, name: '旧' })), ib = await b.wait((m) => m.t === 'init'); b.ws.terminate(); await new Promise((r) => setTimeout(r, 150));
  const c = await client(J({ t: 'join', room: ia.room, token: ib.token, fresh: true, name: '新', color: 0x3ccf6d, hat: 'cone' })), ic = await c.wait((m) => m.t === 'init'), me = ic.players.find((p) => p.id === ib.you); assert.deepEqual([ic.you, me.name, me.color, me.hat], [ib.you, '新', 0x3ccf6d, 'cone']);
  await a.wait((m) => m.t === 's' && m.E?.some((e) => e[0] === 'look' && e[1].name === '新')); c.ws.terminate(); await new Promise((r) => setTimeout(r, 150));
  const d = await client(J({ t: 'join', room: ia.room, token: ib.token, name: '旧' })), id = await d.wait((m) => m.t === 'init'); assert.equal(id.players.find((p) => p.id === ib.you).name, '新', '自动重连不改样子'); a.ws.close(4000); d.ws.close(4000);
});
test('随机组队：第二个人进到同一个公共工地；私人房间不会被随机进来', async () => {
  const priv = await client(J({ t: 'create' })), ip = await priv.wait((m) => m.t === 'init'); assert.equal(ip.open, 0);
  const a = await client(J({ t: 'match' })), ia = await a.wait((m) => m.t === 'init'), b = await client(J({ t: 'match' })), ib = await b.wait((m) => m.t === 'init');
  assert.equal(ia.open, 1); assert.equal(ib.room, ia.room); assert.notEqual(ia.room, ip.room); assert.notEqual(ib.you, ia.you);
  a.ws.send(JSON.stringify({ t: 'chat', s: '加我微信' })); a.ws.send(JSON.stringify({ t: 'quick', i: 6 })); const said = await b.wait((m) => m.t === 's' && m.E?.some((e) => e[0] === 'chat')); assert.deepEqual(said.E.filter((e) => e[0] === 'chat').map((e) => e[1].s), ['谢谢！']);   // 公共工地只有快捷语
  const h = await (await fetch(`http://localhost:${PORT}/api/health`)).json(); assert.equal(h.open, 2); for (const c of [priv, a, b]) c.ws.close(4000);
});
test('静态文件：压缩、ETag、只许 GET', async () => {
  const u = `http://localhost:${PORT}/vendor/three.module.min.js`, r = await fetch(u, { headers: { 'accept-encoding': 'br' } }); assert.equal(r.headers.get('content-encoding'), 'br'); assert.ok(+r.headers.get('content-length') < 120e3); assert.match(await r.text(), /export/);
  assert.equal((await fetch(u, { headers: { 'if-none-match': r.headers.get('etag') } })).status, 304); assert.equal((await fetch(u, { method: 'POST' })).status, 405); assert.equal((await fetch(u, { method: 'HEAD' })).status, 200);
});
test('同一个来源开房太快会被拦；别的来源不受影响', async () => {
  const from = (ip) => new Promise((ok) => { const ws = new WebSocket(`ws://localhost:${PORT}/ws`, { headers: { 'x-forwarded-for': ip } }); ws.binaryType = 'arraybuffer'; ws.on('open', () => ws.send(JSON.stringify(J({ t: 'create' })))); ws.on('message', (d, bin) => { const m = decode(bin ? d : d.toString()); if (m.t === 'init' || m.t === 'err') { ok(m); ws.close(4000); } }); });
  for (let i = 0; i < 15; i++) assert.equal((await from('203.0.113.7')).t, 'init'); assert.match((await from('203.0.113.7')).why, /太快/); assert.equal((await from('203.0.113.8')).t, 'init');
});
test('公共工地进出过一百多人以后，随机组队照样能进', async () => {
  const stay = await client(J({ t: 'match' })), room = (await stay.wait((m) => m.t === 'init')).room, seen = new Set();
  for (let i = 0; i < 110; i++) { const c = await client(J({ t: 'join', room })), m = await c.wait((q) => q.t === 'init' || q.t === 'err'); assert.equal(m.t, 'init', m.why); assert.ok(m.you > 0 && m.you < 100 && m.you !== 1); seen.add(m.you); const gone = new Promise((r) => c.ws.on('close', r)); c.ws.close(4000); await gone; }
  assert.ok(seen.size > 90); stay.ws.close(4000);
});
test('报错带不带 gone：房间真没了才让客户端丢房间号', async () => {
  const no = await client(J({ t: 'join', room: 'ZZZZ' })); assert.equal((await no.wait((m) => m.t === 'err')).gone, 1);
  const a = await client(J({ t: 'create' })), room = (await a.wait((m) => m.t === 'init')).room, all = [a]; for (let i = 0; i < 7; i++) { const c = await client(J({ t: 'join', room })); await c.wait((m) => m.t === 'init'); all.push(c); }
  const full = await client(J({ t: 'join', room })), e = await full.wait((m) => m.t === 'err'); assert.match(e.why, /满了/); assert.equal(e.gone, undefined); for (const c of all) c.ws.close(4000);
});
test('疯狂刷消息的连接会被断开；被拒绝的连接不占名额', async () => {
  const c = await client(J({ t: 'create' })); await c.wait((m) => m.t === 'init'); const gone = new Promise((r) => c.ws.on('close', r)); for (let i = 0; i < 4000; i++) c.ws.send('1'); await gone;
  for (const how of [(w) => w.send(Buffer.alloc(0)), (w) => w.ping()]) { const d = await client(J({ t: 'create' })); await d.wait((m) => m.t === 'init'); const off = new Promise((r) => d.ws.on('close', r)); for (let i = 0; i < 4000 && d.ws.readyState === 1; i++) how(d.ws); await off; }   // 二进制空帧、ping 也一样
  const raw = (ip) => new Promise((ok) => { const ws = new WebSocket(`ws://localhost:${PORT}/ws`, { headers: { 'x-real-ip': ip } }), o = { ws, closed: new Promise((r) => ws.on('close', r)) }; ws.on('open', () => ok(o)); ws.on('error', () => ok(o)); });
  const many = await Promise.all(Array.from({ length: 60 }, () => raw('198.51.100.9'))); await Promise.race(many.slice(40).map((x) => x.closed)); await new Promise((r) => setTimeout(r, 300)); assert.equal(many.filter((x) => x.ws.readyState === 1).length, 40); for (const x of many) x.ws.terminate();
});
