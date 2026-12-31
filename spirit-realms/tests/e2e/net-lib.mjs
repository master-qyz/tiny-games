/** 联机试玩的共用部分：真实服务器进程、断网代理、机器人、开房与入房。浏览器与玩家动作见 lib.mjs。 */
import { execFileSync, spawn } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { connect, createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { dist, open, ROOT, sleep } from './lib.mjs';

const freePort = () => new Promise(ok => { const s = createServer().listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => ok(p)); }); });
/**
 * 联机服务器：与 npm run build:server 同一条命令构建，放进独立临时目录运行，不碰项目里的 dist 与 saves。
 * stop() 后可再 start()，端口与存档不变；close() 连临时目录一起清掉。
 */
export async function gameServer({ web, cheats = true, port, profile = false } = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'spirit-srv-')), js = join(dir, 'dist-server/server.mjs'); mkdirSync(join(dir, 'dist-server')); cpSync(web ?? dist(), join(dir, 'dist'), { recursive: true });
  const banner = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8')).scripts['build:server'].match(/"(--banner:js=[^"]+)"/)[1];
  execFileSync(join(ROOT, 'node_modules/.bin/esbuild'), [profile ? 'tests/e2e/tick-server.ts' : 'src/server/main.ts', '--bundle', '--platform=node', '--format=esm', '--target=node20', `--outfile=${js}`, banner, '--log-level=warning'], { cwd: ROOT, stdio: 'inherit' });
  port ??= await freePort(); const url = `http://127.0.0.1:${port}/`; let proc = null, text = '';
  const s = { url, port, dir, saves: join(dir, 'saves'), log: () => text, get pid() { return proc?.pid; },
    async start() { proc = spawn(process.execPath, [js], { env: { ...process.env, PORT: String(port), HOST: '127.0.0.1', SAVES: s.saves, CHEATS: cheats ? '1' : '' }, stdio: ['ignore', 'pipe', 'pipe'] }); for (const o of [proc.stdout, proc.stderr]) o.on('data', d => { text += d; }); for (let i = 0; i < 100; i++) { try { await fetch(url + 'api/rooms'); return; } catch { await sleep(100); } } throw new Error('服务器没有启动：' + text); },
    async stop(sig = 'SIGTERM') { const p = proc; if (!p || p.exitCode !== null || p.signalCode) return; await new Promise(r => { p.once('exit', r); p.kill(sig); }); }, async close() { await s.stop(); rmSync(dir, { recursive: true, force: true }); } };
  process.once('exit', () => proc?.kill('SIGKILL')); await s.start(); return s;
}
/** 夹在玩家与服务器之间的代理：cut() 立刻断开；freeze() 让数据石沉大海而连接还挂着（拔网线、手机切后台就是这样）；heal() 恢复 */
export async function flakyLink(port) {
  const live = new Set(); let down = false, dead = false;
  const s = createServer(a => { if (down) return a.destroy(); const b = connect(port, '127.0.0.1'), pair = { a, b }; live.add(pair); for (const [x, y] of [[a, b], [b, a]]) { x.on('data', d => { if (!dead) y.write(d); }); x.on('error', () => {}); x.on('close', () => { if (!dead) y.destroy(); live.delete(pair); }); } });
  await new Promise(ok => s.listen(0, '127.0.0.1', ok));
  return { url: `http://127.0.0.1:${s.address().port}/`, cut() { down = true; for (const p of live) { p.a.destroy(); p.b.destroy(); } live.clear(); }, freeze() { dead = down = true; }, heal() { for (const p of live) { p.a.destroy(); p.b.destroy(); } live.clear(); down = dead = false; }, close() { for (const p of live) { p.a.destroy(); p.b.destroy(); } s.close(); } };
}
export const rooms = async (url, ...codes) => (await (await fetch(url + 'api/rooms?codes=' + codes.join())).json()).rooms;
export const makeRoom = async (url, o = {}) => (await (await fetch(url + 'api/rooms', { method: 'POST', body: JSON.stringify({ name: '试炼', seed: 7, ...o }) })).json()).code;

// ───── 页面动作（都走界面） ─────
export async function newPage(b, url, name, o = {}) { const g = await open(b, url, { w: 640, h: 360, name, ...o }); await ease(g); return g; }
/**
 * 软件渲染时几页同开，画面会把键鼠事件拖慢到数秒一个：平时每隔 gap 毫秒才画一帧，模拟、预测、界面照常每帧跑；截图前补画最新的一帧。
 * 顺便把收到的特效事件记在 window.__fx（最近三千条）
 */
export async function ease(g, gap = 1200) {
  await g.ev(gap => { const A = window.__app, W = window; if (!W.__draw) { const f = A.engine.render.bind(A.engine); let at = 0; W.__draw = { gap, now: 0 }; A.engine.render = dt => { const t = performance.now(); if (W.__draw.now > 0) W.__draw.now--; else if (t - at < W.__draw.gap) return; at = t; f(dt); }; W.__fx = []; A.store.on('fx', e => { W.__fx.push(e); if (W.__fx.length > 3000) W.__fx.splice(0, 1000); }); } W.__draw.gap = gap; }, gap);
  if (!g.rawShot) { g.rawShot = g.shot; g.shot = async n => { await g.ev(() => new Promise(ok => { window.__draw.now = 3; const w = () => window.__draw.now > 0 ? requestAnimationFrame(w) : ok(); w(); })); return g.rawShot(n); }; }
}
/** 取出并清空该页收到的特效事件；f 为字段匹配，如 { f: 'emote' } */
export const takeFx = (g, f = {}) => g.ev(f => { const l = window.__fx.filter(e => Object.entries(f).every(([k, v]) => e[k] === v)); window.__fx.length = 0; return l; }, f);
/** 标题 → 联机，并填好名号 */
export async function lobby(g, name = g.tag) { const p = g.p; if (!await p.locator('.online').count()) await p.locator('.title nav .mi', { hasText: '联机' }).click({ timeout: 20000 }); await p.locator('.online .srv input').first().fill(name); await p.locator('.online .rooms').waitFor(); }
/** 走界面开房，返回房间码；o: { name, password, save(存档名片段), pvp } */
export async function host(g, o = {}) {
  const p = g.p; await lobby(g); await p.getByRole('button', { name: '开设房间' }).click(); const f = p.locator('.online section').nth(1); if (o.name) await f.locator('input').nth(0).fill(o.name); if (o.password) await f.locator('input').nth(1).fill(o.password);
  if (o.save) { const v = await f.locator('select option', { hasText: o.save }).first().getAttribute('value'); await f.locator('select').selectOption(v); } if (o.pvp) await f.locator('[role=switch]').click();
  await p.getByRole('button', { name: '开设并进入' }).click(); await g.ready(); return g.ev(() => JSON.parse(localStorage.getItem('sr.net')).code);
}
/** 凭房间码加入；password 为空则遇到口令框也不填 */
export async function joinRoom(g, code, password) { const p = g.p; await lobby(g); await p.locator('.codein').fill(code); await p.getByRole('button', { name: '加入', exact: true }).click(); if (password !== undefined) await answer(g, password); }
/** 填写弹窗里的输入框并确认 */
export async function answer(g, text) { const i = g.p.locator('.card p + input'); await i.fill(text); await i.press('Enter'); }

/** 联机机器人：直连 WebSocket，不画图。y 贴着服务器给的高度走，只适合在平地附近活动 */
export async function bot(server, room, name, { password, token = `bot-${name}-${Math.random().toString(36).slice(2)}` } = {}) {
  const { WebSocket } = await import(pathToFileURL(join(ROOT, 'node_modules/ws/wrapper.mjs')).href), ws = new WebSocket(server.replace(/^http/, 'ws') + 'ws'), got = [], ents = new Map();
  const b = { ws, name, token, got, ents, you: 0, x: 0, y: 0, z: 0, world: '', closed: '', vit: null, self: {}, party: [], seq: 0, bytes: 0,
    send: c => { if (ws.readyState === 1) ws.send(JSON.stringify(c)); }, cheat: (...l) => { for (const cmd of l) b.send({ c: 'cheat', cmd }); },
    move(x, z, a = 'run', y = b.y) { const rot = Math.atan2(x - b.x, z - b.z); b.x = x; b.z = z; b.y = y; b.send({ c: 'move', warp: b.warp, x, y, z, rot, a, seq: ++b.seq }); },
    aim: (e, target) => ({ x: e.x, y: e.y + 0.8, z: e.z, rot: Math.atan2(e.x - b.x, e.z - b.z), pitch: 0, target }), of: m => got.filter(x => x.m === m), close: () => ws.close(),
    async until(f, ms = 15000) { const t = Date.now(); while (!f(b)) { if (Date.now() - t > ms) throw new Error(`机器人 ${name} 等不到：${f}`); await sleep(40); } } };
  ws.on('message', raw => { b.bytes += raw.length; for (const m of JSON.parse(String(raw))) {
    if (m.m !== 'snap' && m.m !== 'ents') { got.push(m); if (got.length > 800) got.shift(); }
    if (m.m === 'world') { ents.clear(); b.you = m.you; b.x = m.x; b.y = m.y; b.z = m.z; b.world = m.worldId; } else if (m.m === 'ents') { for (const v of [...(m.add ?? []), ...(m.upd ?? [])]) ents.set(v.id, v); for (const i of m.del ?? []) ents.delete(i); }
    else if (m.m === 'snap') { b.vit = m.v; for (const u of m.u) { const e = ents.get(u[0]); if (e) { e.x = u[1]; e.y = u[2]; e.z = u[3]; e.anim = u[5]; } } } else if (m.m === 'move') { b.x = m.x; b.y = m.y; b.z = m.z; b.warp = m.warp; } else if (m.m === 'self') Object.assign(b.self, m.s); else if (m.m === 'party') b.party = m.p; else if (m.m === 'kick') b.closed ||= m.why;
  } });
  ws.on('close', (_, why) => { b.closed ||= String(why) || '断开'; }); ws.on('error', e => { b.closed ||= e.message; });
  await new Promise((ok, no) => { ws.once('open', ok); ws.once('error', no); }); b.send({ c: 'join', name, pid: token, look: { hue: Math.floor(Math.random() * 360), hair: 0, skin: 1, robe: 0 }, room, password }); return b;
}
export const ok = (v, why) => { if (!v) throw new Error(why); return v; };
