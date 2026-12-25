/** 联机服务器端到端：真实进程 + 真实 WebSocket。 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { spawn, spawnSync, type ChildProcess } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, rmSync, utimesSync, writeFileSync } from 'node:fs';
import { brotliDecompressSync } from 'node:zlib';
import { connect } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import WebSocket from 'ws';
import type { Cmd, SMsg } from '../src/shared/protocol';
import { Game } from '../src/sim/game';
import { repairSave } from '../src/sim/repair';
import { Rooms } from '../src/server/rooms';
import { Site, sourceOf } from '../src/server/guard';
import { svc } from '../src/sim/services';
import { BUILDINGS, SPECIES } from '../src/shared/data';
import { boot, FakeConn } from './helpers';

const PORT = 18000 + Math.floor(Math.random() * 2000), base = `http://127.0.0.1:${PORT}`, dir = mkdtempSync(join(tmpdir(), 'sr-')), out = join(dir, 'server.mjs'); let proc: ChildProcess;
const look = { hue: 0, hair: 0, skin: 0, robe: 0 }, wait = (ms: number) => new Promise(r => setTimeout(r, ms));
async function start() {
  proc = spawn(process.execPath, [out], { env: { ...process.env, PORT: String(PORT), SAVES: join(dir, 'saves'), NODE_PATH: join(process.cwd(), 'node_modules') }, stdio: ['ignore', 'pipe', 'inherit'] });
  for (let i = 0; i < 100; i++) { try { await fetch(base + '/api/rooms'); return; } catch { await wait(100); } } throw new Error('服务器未启动');
}
const stop = () => new Promise<void>(r => { proc.once('exit', () => r()); proc.kill('SIGTERM'); });
class Cli {
  ms: SMsg[] = []; ws!: WebSocket; closed = '';
  constructor(public token: string, public room: string, public pw?: string) {}
  async open() { this.ws = new WebSocket(base.replace('http', 'ws') + '/ws'); this.ws.on('message', d => this.ms.push(...JSON.parse(String(d)))); this.ws.on('close', (_c, r) => { this.closed = String(r) || 'closed'; }); await new Promise((ok, no) => { this.ws.on('open', ok); this.ws.on('error', no); }); this.send({ c: 'join', name: '灵师' + this.token, pid: this.token, look, room: this.room, password: this.pw }); return this; }
  send(c: Cmd) { this.ws.send(JSON.stringify(c)); }
  of<M extends SMsg['m']>(m: M) { return this.ms.filter(x => x.m === m) as Extract<SMsg, { m: M }>[]; }
  async until(f: () => boolean, ms = 6000) { const t = Date.now(); while (!f()) { if (Date.now() - t > ms) throw new Error('等待超时：' + f); await wait(30); } }
}
const create = async (b: object) => (await (await fetch(base + '/api/rooms', { method: 'POST', body: JSON.stringify(b) })).json()) as { code: string; error?: string };
beforeAll(async () => { const r = spawnSync('npx', ['esbuild', 'src/server/main.ts', '--bundle', '--platform=node', '--format=esm', '--target=node20', `--outfile=${out}`, "--banner:js=import{createRequire as _r}from'module';const require=_r(import.meta.url);"], { encoding: 'utf8' }); if (r.status) throw new Error(r.stderr); await start(); }, 30000);
afterAll(async () => { await stop(); rmSync(dir, { recursive: true, force: true }); });
describe('联机服务器', () => {
  it('10 人同房、第 11 人被拒、互相可见、聊天、断线重连保留进度', async () => {
    const { code } = await create({ name: '测试房' }); expect(code).toMatch(/^[A-Z0-9]{5}$/); const cs: Cli[] = [];
    for (let i = 0; i < 10; i++) cs.push(await new Cli('tok' + i, code).open());
    for (const c of cs) await c.until(() => c.of('welcome').length === 1 && c.of('self').some(s => !!s.s.bag));
    await cs[0].until(() => new Set(cs[0].of('ents').flatMap(e => e.add ?? []).filter(e => e.k === 'player').map(e => e.id)).size === 10);
    const late = await new Cli('late', code).open(); await late.until(() => late.of('kick').length > 0); expect(late.of('kick')[0].why).toContain('10'); late.ws.close();
    cs[3].send({ c: 'chat', text: '大家好' }); await cs[7].until(() => cs[7].of('chat').some(m => m.text === '大家好'));
    expect(JSON.stringify(cs[1].ms)).not.toContain('"tok3"'); // 令牌不外泄
    const you = cs[2].of('welcome')[0].pid, w = cs[2].of('world').at(-1)!; cs[2].send({ c: 'move', x: w.x + 1, y: w.y, z: w.z, rot: 0, a: 'walk', seq: 1 }); await wait(300);
    cs[2].ws.close(); await wait(300); const re = await new Cli('tok2', code).open(); await re.until(() => re.of('welcome').length === 1); expect(re.of('welcome')[0].pid).toBe(you);
    const list = (await (await fetch(base + '/api/rooms')).json()) as { rooms: { code: string; players: number }[] }; expect(list.rooms.find(r => r.code === code)?.players).toBe(10);
    for (const c of [...cs, re]) c.ws.close();
  }, 40000);
  it('密码房、非法消息、重启后存档仍在', async () => {
    const { code } = await create({ name: '密室', password: 'abc' }); const bad = await new Cli('x', code, 'nope').open(); await bad.until(() => bad.of('kick').length > 0); expect(bad.of('kick')[0].why).toContain('密码'); bad.ws.close();
    const a = await new Cli('x', code, 'abc').open(); await a.until(() => a.of('welcome').length === 1);
    for (const j of ['{', '[]', '{"c":"__proto__"}', '{"c":"constructor"}', '{"c":"move","x":"1"}', '{"c":"inv","op":"move","a":-5,"b":99999}', '{"c":"cheat","cmd":"lv 60"}', '{"c":"craft","recipe":"talisman1","n":-3}']) a.ws.send(j);
    await wait(400); expect(a.closed).toBe(''); expect(a.of('self').map(s => s.s.profile?.lv).filter(Boolean).at(-1)).toBe(1);
    const pid = a.of('welcome')[0].pid; a.ws.close(); await wait(200); await stop(); await start();
    const b = await new Cli('x', code, 'abc').open(); await b.until(() => b.of('welcome').length === 1); expect(b.of('welcome')[0].pid).toBe(pid); b.ws.close();
  }, 40000);
  it('畸形地址与残缺存档只影响当事人，服务器与其他房间照常', async () => {
    const ok = await create({ name: '好房' }), a = await new Cli('good', ok.code).open(); await a.until(() => a.of('welcome').length === 1);
    for (const u of ['//', 'http://[']) { const t = await new Promise<string>(r => { const s = connect(PORT, '127.0.0.1', () => s.write(`GET ${u} HTTP/1.1\r\nHost: x\r\nConnection: close\r\n\r\n`)); let o = ''; s.on('data', d => { o += d; }); s.on('close', () => r(o)); }); expect(t).toContain(' 400 '); }
    const { code } = await create({ name: '残档', token: 'h', save: { v: 1, worlds: [], players: { solo: { name: 'z', beasts: [{ uid: 'u1', sp: 'mossfox' }, null] } } } }); const b = await new Cli('h', code).open(); await b.until(() => b.of('self').some(s => !!s.s.presets)); expect(b.of('self').find(s => s.s.beasts)!.s.beasts!.length).toBe(1);
    expect(a.closed).toBe(''); expect(proc.exitCode).toBeNull(); a.ws.close(); b.ws.close();
  }, 40000);
  it('以单机存档开房：驻守归属随角色走；离开即刻存盘，强行停机也不丢进度', async () => {
    const e = boot(1); e.p.save.jade = 4321; const i = svc.newInst(SPECIES[0].id, 9, { at: 'bld:bx' }); e.p.save.beasts.push(i); e.game.saveNow(); (e.game.save.worldState['verdant:build'] as unknown[]).push({ d: BUILDINGS.find(b => b.func.t === 'pillar')!.id, p: [e.p.x + 6, e.p.y, e.p.z, 0], o: 'p0', h: 100, data: { uid: 'bx', _core: { uid: i.uid, pid: 'p0' } } }); const { code } = await create({ name: '旧档', token: 'h2', save: JSON.parse(JSON.stringify(e.game.save)) }); const a = await new Cli('h2', code).open(); await a.until(() => a.of('welcome').length === 1 && a.of('self').some(s => !!s.s.profile)); expect(a.of('self').find(s => s.s.profile)!.s.profile!.jade).toBe(4321); expect(a.of('self').filter(s => s.s.beasts).at(-1)!.s.beasts!.find(b => b.uid === i.uid)!.at).toBe('bld:bx');
    await a.until(() => a.of('ents').some(m => m.add?.some(v => v.k === 'bld' && (v as any).data?.sp === i.sp)));
    a.send({ c: 'tutorial', step: 77 }); await wait(200); a.ws.close(); await wait(500); await new Promise<void>(r => { proc.once('exit', () => r()); proc.kill('SIGKILL'); }); await start();
    const b = await new Cli('h2', code).open(); await b.until(() => b.of('self').some(s => !!s.s.profile)); expect(b.of('self').find(s => s.s.profile)!.s.profile!.tutorial).toBe(77); b.ws.close();
  }, 40000);
  it('不可越权读取文件', async () => { for (const p of ['/..%2f..%2fpackage.json', '/%2e%2e/%2e%2e/etc/passwd', '/../saves']) { const t = await (await fetch(base + p)).text(); expect(t).not.toContain('"dependencies"'); expect(t).not.toContain('root:'); } });
});

describe('房间卸载', () => {
  it('写完盘才卸载：写盘期间回来的人接着原来的局，之后回来则从盘上读到最新进度', async () => {
    const rs = new Rooms(join(dir, 'idle'), false, 150) as any, { code } = await rs.create({ name: '小憩' }), raw = rs.write.bind(rs); let slow = 0;
    rs.write = (r: any) => { if (r.writing) return raw(r); if (!slow) return raw(r); const p = wait(slow).then(() => { r.writing = undefined; return raw(r); }); r.writing = p; return p; };
    const sit = async () => { const h: Record<string, (...a: any[]) => void> = {}, ms: SMsg[] = [], s = { readyState: 1, bufferedAmount: 0, on: (k: string, f: any) => { h[k] = f; }, send: (t: string) => ms.push(...JSON.parse(t)), close() {} }; rs.connect(s); h.message(JSON.stringify({ c: 'join', name: 'a', pid: 'tk', look, room: code })); for (let i = 0; i < 300 && !ms.some(m => m.m === 'welcome'); i++) await wait(20); return { leave: () => h.close(), game: rs.rooms.get(code).game as Game }; };
    const me = (g: Game) => Object.values(g.save.players)[0]; const a = await sit(); me(a.game).jade = 777; slow = 500; a.leave(); await wait(350); const b = await sit(); expect(b.game).toBe(a.game); expect(me(b.game).jade).toBe(777); await wait(700); expect(rs.rooms.has(code)).toBe(true);
    slow = 0; me(b.game).jade = 888; b.leave(); for (let i = 0; i < 100 && rs.rooms.has(code); i++) await wait(20); expect(rs.rooms.has(code)).toBe(false); const c = await sit(); expect(c.game).not.toBe(b.game); expect(me(c.game).jade).toBe(888); c.leave(); await rs.shutdown();
  }, 30000);
});

describe('公网防护', () => {
  const RP = PORT + 2100, rb = `http://127.0.0.1:${RP}`; let p2: ChildProcess;
  beforeAll(async () => { p2 = spawn(process.execPath, [out], { env: { ...process.env, PORT: String(RP), SAVES: join(dir, 'pub'), TRUST_PROXY: '1', MAX_ONLINE: '34' }, stdio: ['ignore', 'pipe', 'inherit'] }); for (let i = 0; i < 100; i++) { try { await fetch(rb + '/api/health'); return; } catch { await wait(100); } } throw new Error('未启动'); }, 20000);
  afterAll(() => { p2.kill('SIGKILL'); });
  const from = (ip: string) => ({ 'x-real-ip': ip }), post = (ip: string, body: string) => fetch(rb + '/api/rooms', { method: 'POST', headers: from(ip), body });
  const dial = (ip: string) => new Promise<{ ws: WebSocket; why: () => string }>(ok => { const ws = new WebSocket(rb.replace('http', 'ws') + '/ws', { headers: from(ip) }); let why = ''; ws.on('close', (_c, r) => { why = String(r) || '断开'; }); ws.on('error', () => {}); ws.on('open', () => setTimeout(() => ok({ ws, why: () => why }), 60)); });
  it('同一来源开房有限额，别的来源不受牵连；过大的存档不收', async () => {
    const codes: number[] = []; for (let i = 0; i < 22; i++) codes.push((await post('9.9.9.9', '{}')).status); expect(codes.slice(0, 20).every(c => c === 200)).toBe(true); expect(codes.slice(20)).toEqual([429, 429]); expect((await post('9.9.9.8', '{}')).status).toBe(200);
    const big = await post('9.9.9.7', JSON.stringify({ save: 'x'.repeat(7e6) })).then(r => r.status, () => 413); expect(big).toBe(413); for (const b of ['null', '3', '[']) expect((await post('9.9.9.6', b)).status).toBe(400); expect((await fetch(rb + '/api/health')).status).toBe(200);
  }, 30000);
  it('连接数按来源与总量封顶，走一个补一个', async () => {
    const a = await Promise.all(Array.from({ length: 30 }, () => dial('7.7.7.7'))); expect(a.every(x => !x.why())).toBe(true); expect((await dial('7.7.7.7')).why()).toContain('过多'); const b = await Promise.all(Array.from({ length: 4 }, () => dial('7.7.7.8'))); expect(b.every(x => !x.why())).toBe(true); expect((await dial('7.7.7.9')).why()).toContain('已满');
    a[0].ws.close(); await wait(150); const c = await dial('7.7.7.9'); expect(c.why()).toBe(''); for (const x of [...a, ...b, c]) x.ws.close(); await wait(100);
  }, 30000);
  it('口令试错按来源累计，换连接不清零', async () => {
    const { code } = await (await post('6.6.6.1', '{"password":"zz"}')).json() as { code: string }; const go = async (ip: string, password: string) => { const d = await dial(ip); const got = new Promise<string>(ok => d.ws.on('message', m => { for (const x of JSON.parse(String(m))) if (x.m === 'kick') ok(x.why); else if (x.m === 'welcome') ok('进'); })); d.ws.send(JSON.stringify({ c: 'join', name: 'a', pid: 'q' + ip, look, room: code, password })); const r = await got; d.ws.close(); return r; };
    for (let i = 0; i < 12; i++) expect(await go('6.6.6.6', 'no' + i)).toBe('密码错误'); expect(await go('6.6.6.6', 'zz')).toContain('尝试过多'); expect(await go('6.6.6.7', 'zz')).toBe('进');
  }, 30000);
});

describe('存档回收与内存上限', () => {
  const day = 864e5, sit = async (rs: any, room: string, pid = 'tk') => { const h: Record<string, (...a: any[]) => void> = {}, ms: SMsg[] = [], s = { readyState: 1, bufferedAmount: 0, on: (k: string, f: any) => { h[k] = f; }, send: (t: string) => ms.push(...JSON.parse(t)), close() {} }; rs.connect(s); h.message(JSON.stringify({ c: 'join', name: 'a', pid, look, room })); for (let i = 0; i < 300 && !ms.some(m => m.m === 'welcome' || m.m === 'kick'); i++) await wait(20); return { leave: () => h.close(), why: (ms.find(m => m.m === 'kick') as any)?.why as string | undefined }; };
  it('没人进过的房间隔天回收，住过人的只在设了保留期时回收，正在用的不动', async () => {
    const d = join(dir, 'gc'), lim = { open: 9, saved: 9, disk: 1e9, keep: 0 }, a = new Rooms(d, false, 120e3, lim) as any, mk = async (r: any, name: string) => ((await r.create({ name })) as { code: string }).code; const empty = await mk(a, '空'), lived = await mk(a, '住过'), young = await mk(a, '刚开'); (await sit(a, lived)).leave(); await wait(100); await a.shutdown();
    const old = (c: string, n: number) => utimesSync(join(d, c + '.json'), new Date(Date.now() - n * day), new Date(Date.now() - n * day)); old(empty, 2); old(lived, 40); writeFileSync(join(d, 'ABCDE.json.tmp'), 'x');
    const b = new Rooms(d, false, 120e3, lim) as any; expect((await b.list()).map((r: any) => r.code).sort()).toEqual([lived, young].sort()); expect(existsSync(join(d, empty + '.json'))).toBe(false); expect(existsSync(join(d, 'ABCDE.json.tmp'))).toBe(false); await b.shutdown();
    old(lived, 40); const c = new Rooms(d, false, 120e3, { ...lim, keep: 30 * day }) as any; expect((await c.list()).map((r: any) => r.code)).toEqual([young]); await c.shutdown();
  }, 30000);
  it('内存里的房间到上限时让出空房，全都有人才拒绝；让出的房间仍可回来', async () => {
    const rs = new Rooms(join(dir, 'cap'), false, 120e3, { open: 2, saved: 5, disk: 1e9, keep: 0 }) as any, mk = async () => (await rs.create({ name: 'r' })) as { code: string; error?: string }; const a = await mk(), sa = await sit(rs, a.code); sa.leave(); const b = await mk(), sb = await sit(rs, b.code), c = await mk(); expect(c.error).toBeUndefined(); await wait(150); expect(rs.rooms.has(a.code)).toBe(false); const sc = await sit(rs, c.code); expect(sc.why).toBeUndefined();
    expect((await mk()).error).toContain('已满'); expect((await sit(rs, a.code)).why).toContain('已满'); sb.leave(); const back = await sit(rs, a.code); expect(back.why).toBeUndefined(); back.leave(); sc.leave(); await rs.shutdown();
  }, 30000);
  it('盘上房间数到上限便不再开新房', async () => { const rs = new Rooms(join(dir, 'full'), false, 120e3, { open: 9, saved: 2, disk: 1e9, keep: 0 }); await rs.create({}); await rs.create({}); expect(await rs.create({})).toEqual({ error: '服务器存档已满' }); await rs.shutdown(); });
});

describe('网页文件', () => {
  it('按浏览器能力压缩、可核对缓存；旧代码块答 404 而不是首页', async () => {
    const root = join(dir, 'web'); mkdirSync(join(root, 'assets'), { recursive: true }); writeFileSync(join(root, 'index.html'), '<canvas id="gl">' + 'x'.repeat(4000)); writeFileSync(join(root, 'assets/a-1.js'), 'let a=1;'.repeat(900)); writeFileSync(join(dir, 'secret.txt'), 's'); const s = new Site(root);
    const j = (await s.get('/assets/a-1.js', 'gzip, br'))!; expect(j.enc).toBe('br'); expect(brotliDecompressSync(j.body).toString()).toContain('let a=1;'); expect(j.cache).toContain('immutable'); expect((await s.get('/assets/a-1.js', 'gzip'))!.enc).toBe('gzip'); expect((await s.get('/assets/a-1.js'))!.body.length).toBe(7200);
    const i = (await s.get('/'))!; expect(i.cache).toBe('no-cache'); expect((await s.get('/some/where'))!.etag).toBe(i.etag); await expect(s.get('/assets/old-9.js')).rejects.toMatchObject({ code: 'ENOENT' }); expect(await s.get('/..%2fsecret.txt')).toBeNull(); writeFileSync(join(root, 'index.html'), 'new'); expect((await s.get('/'))!.etag).not.toBe(i.etag);
  });
  it('来源标识：代理头只在受信时采用，IPv6 取前 64 位', () => {
    const q = (addr: string, ip?: string) => ({ headers: ip ? { 'x-real-ip': ip } : {}, socket: { remoteAddress: addr } }) as any; expect(sourceOf(q('::ffff:1.2.3.4', '8.8.8.8'), false)).toBe('1.2.3.4'); expect(sourceOf(q('10.0.0.1', '8.8.8.8'), true)).toBe('8.8.8.8'); expect(sourceOf(q('10.0.0.1'), true)).toBe('10.0.0.1');
    expect(sourceOf(q('2001:db8:1:2:aaaa::1'), false)).toBe(sourceOf(q('2001:0db8:0001:0002::9'), false)); expect(sourceOf(q('2001:db8:1:3::1'), false)).not.toBe(sourceOf(q('2001:db8:1:2::1'), false)); expect(sourceOf(q('::1'), false)).toBe('0:0:0:0');
  });
});

describe('存档修复', () => {
  const base = () => { const e = boot(1, 9); for (const c of ['/lv 30', '/beast all 20', '/kit']) e.cmd({ c: 'chat', text: c }); e.run(1); e.game.saveNow(); return JSON.parse(JSON.stringify(e.game.save)); };
  const enter = (s: any) => { const g = new Game(s, { solo: true }), c = new FakeConn('a'); g.handle(c, { c: 'join', name: 'a', pid: 'p0', look }); return [g, c] as const; };
  it('完好的存档一字不改', () => { const s = base(), t = JSON.stringify(s); expect(JSON.stringify(repairSave(s))).toBe(t); });
  it('缺任一字段、类型错乱、条目损坏都能进入并继续游玩', () => {
    const src = JSON.stringify(base()), S = JSON.parse(src), P = S.players.p0, bad: string[] = [], cases: [string, (s: any) => void][] = [
      ...Object.keys(S).flatMap(k => [[`-${k}`, (s: any) => { delete s[k]; }], [`${k}=null`, (s: any) => { s[k] = null; }]] as [string, (s: any) => void][]).filter(([n]) => !n.includes('players')),
      ...Object.keys(P).flatMap(k => [[`玩家-${k}`, (s: any) => { delete s.players.p0[k]; }], [`玩家 ${k}=5`, (s: any) => { s.players.p0[k] = 5; }]] as [string, (s: any) => void][]), ...Object.keys(P.beasts[0]).map(k => [`灵兽-${k}`, (s: any) => { for (const b of s.players.p0.beasts) delete b[k]; }] as [string, (s: any) => void]),
      ['世界列表损坏', s => { s.worldState['verdant:build'] = [null, { d: 'x' }, 7]; s.worldState['verdant:farm'] = [[null], 3]; s.worldState['realm:runs'] = [1]; }],
    ];
    for (const [n, f] of cases) { const s = JSON.parse(src); f(s); try { repairSave(s); const q = s.players.p0; if (!q || ![q.lv, q.xp, q.jade, q.insight, q.hunger, q.hp, s.time, s.day, s.played].every(Number.isFinite) || !Array.isArray(q.bag) || q.bag.length < 48 || q.presets.length < 3 || !Array.isArray(s.tech) || !s.worlds.includes('verdant')) bad.push(n); } catch (e) { bad.push(`${n}: ${(e as Error).message}`); } } expect(bad).toEqual([]);
    // 全部残缺叠加在一起，真正开一局跑起来
    const all = JSON.parse(src); for (const k of ['tech', 'worlds', 'offered', 'bossKills', 'worldState', 'rules']) delete all[k]; for (const k of Object.keys(P)) if (k !== 'beasts') delete all.players.p0[k]; for (const b of all.players.p0.beasts) for (const k of Object.keys(b)) if (k !== 'uid' && k !== 'sp') delete b[k];
    const [g, c] = enter(all); expect(c.of('kick')).toEqual([]); expect(g.players.get('p0')!.save.beasts.length).toBe(P.beasts.length); for (let i = 0; i < 40; i++) g.tick(); g.saveNow(); expect(JSON.stringify(g.save)).not.toContain('NaN');
  }, 30000);
  it('联机时密集的存盘请求合并执行，单机仍即时', () => {
    let n = 0; const e = boot(2); e.game.opts.onSave = () => { n++; }; e.run(2); for (let i = 0; i < 50; i++) e.cmd({ c: 'save' }); expect(n).toBe(1); e.run(0.05); expect(n).toBe(2); const s = boot(1); n = 0; s.game.opts.onSave = () => { n++; }; s.cmd({ c: 'save' }); s.cmd({ c: 'save' }); expect(n).toBe(2);
    e.run(3); n = 0; for (let i = 0; i < 100; i++) { e.cmd({ c: 'save' }); e.run(0.05); } expect(n).toBeGreaterThanOrEqual(5); expect(n).toBeLessThanOrEqual(7);   // 每 tick 都来一条也不会每 tick 都存
  });
  it('单个系统出错不冻结整个世界：其余系统与消息照常，错误仍抛给宿主', () => {
    const e = boot(1), w = e.w(); e.run(0.2); e.game.systems = [{ id: 'boom', tick() { throw new Error('boom'); } }, ...e.game.systems]; const t = w.time; e.conn.clear(); expect(() => e.game.tick()).toThrow('boom'); expect(w.time).toBeGreaterThan(t); expect(e.conn.of('snap').length).toBe(1);
  });
});
