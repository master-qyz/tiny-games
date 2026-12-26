/** 联机服务器端到端：真实进程 + 真实 WebSocket。 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { spawn, spawnSync, type ChildProcess } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, utimesSync, writeFileSync } from 'node:fs';
import { brotliDecompressSync } from 'node:zlib';
import { connect } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import WebSocket from 'ws';
import type { Cmd, SMsg } from '../src/shared/protocol';
import type { GameSave } from '../src/shared/types';
import { Game, newPlayer } from '../src/sim/game';
import { repairSave } from '../src/sim/repair';
import { Rooms } from '../src/server/rooms';
import { Flow, Site, sourceOf } from '../src/server/guard';
import { intake } from '../src/server/intake';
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
    const sit = async () => { const h: Record<string, (...a: any[]) => void> = {}, ms: SMsg[] = [], s = { readyState: 1, bufferedAmount: 0, on: (k: string, f: any) => { h[k] = f; }, send: (t: string) => ms.push(...JSON.parse(t)), close() {}, ping() {} }; rs.connect(s); h.message(JSON.stringify({ c: 'join', name: 'a', pid: 'tk', look, room: code })); for (let i = 0; i < 300 && !ms.some(m => m.m === 'welcome'); i++) await wait(20); return { leave: () => h.close(), game: rs.rooms.get(code).game as Game }; };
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
  it('大厅只列公开且有人的房间，其余要报得出房间码；没填口令只提醒，不算试错', async () => {
    const mk = async (o: object) => ((await (await post('5.5.5.1', JSON.stringify(o))).json()) as { code: string }).code, open = await mk({ name: '公开' }), shut = await mk({ name: '私下', listed: false, password: 'k' }), list = async (q = '') => ((await (await fetch(rb + '/api/rooms' + q)).json()) as { rooms: { code: string; locked: boolean }[] }).rooms;
    expect((await list()).some(r => r.code === open || r.code === shut)).toBe(false); expect(await list(`?codes=${shut},ZZZZZ,../x`)).toMatchObject([{ code: shut, locked: true }]);
    const join1 = async (room: string, password?: string) => { const d = await dial('5.5.5.2'), got = new Promise<string>(ok => d.ws.on('message', m => { for (const x of JSON.parse(String(m))) if (x.m === 'kick') ok(x.why); else if (x.m === 'welcome') ok('进'); })); d.ws.send(JSON.stringify({ c: 'join', name: 'a', pid: 'w' + room, look, room, password })); return [await got, d.ws] as const; };
    for (let i = 0; i < 14; i++) { const [w, ws] = await join1(shut); expect(w).toBe('需要口令'); ws.close(); } const a = await join1(open), b = await join1(shut, 'k'); expect([a[0], b[0]]).toEqual(['进', '进']); const now = (await list()).map(r => r.code); expect(now).toContain(open); expect(now).not.toContain(shut); a[1].close(); b[1].close();
  }, 30000);
  it('不与浏览器协商压缩', async () => { const d = await dial('4.4.4.1'); expect(d.ws.extensions).toBe(''); d.ws.close(); await wait(50); });
  it('慢吞吞的上传只占自己的名额', async () => {
    const drip = () => new Promise<ReturnType<typeof connect>>(ok => { const s = connect(RP, '127.0.0.1', () => { s.write('POST /api/rooms HTTP/1.1\r\nHost: x\r\nX-Real-IP: 3.3.3.3\r\nContent-Length: 9999\r\n\r\n{'); setTimeout(() => ok(s), 80); }); s.on('error', () => {}); }), l = [await drip(), await drip(), await drip()]; expect((await post('3.3.3.3', '{}')).status).toBe(503); expect((await post('3.3.3.4', '{}')).status).toBe(200); for (const s of l) s.destroy(); await wait(150); expect((await post('3.3.3.3', '{}')).status).toBe(200);
  }, 30000);
  it('口令试错按来源累计，换连接不清零', async () => {
    const { code } = await (await post('6.6.6.1', '{"password":"zz"}')).json() as { code: string }; const go = async (ip: string, password: string) => { const d = await dial(ip); const got = new Promise<string>(ok => d.ws.on('message', m => { for (const x of JSON.parse(String(m))) if (x.m === 'kick') ok(x.why); else if (x.m === 'welcome') ok('进'); })); d.ws.send(JSON.stringify({ c: 'join', name: 'a', pid: 'q' + ip, look, room: code, password })); const r = await got; d.ws.close(); return r; };
    for (let i = 0; i < 12; i++) expect(await go('6.6.6.6', 'no' + i)).toBe('密码错误'); expect(await go('6.6.6.6', 'zz')).toContain('尝试过多'); expect(await go('6.6.6.7', 'zz')).toBe('进');
  }, 30000);
});

describe('存档回收与内存上限', () => {
  const day = 864e5, sit = async (rs: any, room: string, pid = 'tk') => { const h: Record<string, (...a: any[]) => void> = {}, ms: SMsg[] = [], s = { readyState: 1, bufferedAmount: 0, on: (k: string, f: any) => { h[k] = f; }, send: (t: string) => ms.push(...JSON.parse(t)), close() {}, ping() {} }; rs.connect(s); h.message(JSON.stringify({ c: 'join', name: 'a', pid, look, room })); for (let i = 0; i < 300 && !ms.some(m => m.m === 'welcome' || m.m === 'kick'); i++) await wait(20); return { leave: () => h.close(), why: (ms.find(m => m.m === 'kick') as any)?.why as string | undefined }; };
  it('链路积压：对方迟迟没收到就停发快照，收到后立刻接上；其他人不受影响', async () => {
    let t = 0, asked: number[] = []; const f = new Flow(n => asked.push(n), () => t); expect(f.busy()).toBe(false); for (let i = 0; i < 12; i++) f.sent(1000); expect(asked.length).toBe(1); t = 60; f.got(asked[0]); for (let i = 0; i < 30; i++) f.sent(1000); expect(f.busy()).toBe(false); t = 600; expect(f.busy()).toBe(true); f.got(1e9); expect(f.busy()).toBe(true); f.got(asked.at(-1)!); expect(f.busy()).toBe(false); f.sent(70000); expect(f.busy()).toBe(true); f.got(asked.at(-1)!); expect(f.busy()).toBe(false);
    const rs = new Rooms(join(dir, 'flow'), false, 120e3) as any, { code } = await rs.create({ name: 'r' }), seat = async (pid: string, ack: boolean) => { const h: Record<string, (...a: any[]) => void> = {}, ms: SMsg[] = [], o = { ack, last: 0, snaps: () => ms.filter(m => m.m === 'snap').length, leave: () => h.close(), pong: () => h.pong(Buffer.from(String(o.last))) }; rs.connect({ readyState: 1, bufferedAmount: 0, on: (k: string, f: any) => { h[k] = f; }, send: (t: string) => ms.push(...JSON.parse(t)), close() {}, ping: (n: string) => { o.last = +n; if (o.ack) setTimeout(o.pong, 5); } }); h.message(JSON.stringify({ c: 'join', name: pid, pid, look, room: code })); for (let i = 0; i < 300 && !ms.some(m => m.m === 'welcome'); i++) await wait(20); return o; };
    const a = await seat('fast', true), b = await seat('slow', false); await wait(2200); const [x, y] = [a.snaps(), b.snaps()]; expect(x).toBeGreaterThan(30); await wait(500); expect(b.snaps()).toBe(y); expect(a.snaps()).toBeGreaterThan(x + 4); b.ack = true; b.pong(); await wait(300); expect(b.snaps()).toBeGreaterThan(y + 2); a.leave(); b.leave(); await rs.shutdown();
  }, 30000);
  it('没人进过的房间隔天回收，住过人的只在设了保留期时回收，正在用的不动', async () => {
    const d = join(dir, 'gc'), lim = { open: 9, saved: 9, disk: 1e9, keep: 0 }, a = new Rooms(d, false, 120e3, lim) as any, mk = async (r: any, name: string) => ((await r.create({ name })) as { code: string }).code; const empty = await mk(a, '空'), lived = await mk(a, '住过'), young = await mk(a, '刚开'); const guest = await sit(a, lived); await wait(1300); guest.leave(); await wait(100); await a.shutdown();
    const old = (c: string, n: number) => utimesSync(join(d, c + '.json'), new Date(Date.now() - n * day), new Date(Date.now() - n * day)); old(empty, 2); old(lived, 40); writeFileSync(join(d, 'ABCDE.json.tmp'), 'x');
    const b = new Rooms(d, false, 120e3, lim) as any; expect(await b.list()).toEqual([]); expect((await b.list([empty, lived, young])).map((r: any) => r.code).sort()).toEqual([lived, young].sort()); expect(existsSync(join(d, empty + '.json'))).toBe(false); expect(existsSync(join(d, 'ABCDE.json.tmp'))).toBe(false); await b.shutdown();
    old(lived, 40); const c = new Rooms(d, false, 120e3, { ...lim, keep: 30 * day }) as any; expect((await c.list([lived, young])).map((r: any) => r.code)).toEqual([young]); await c.shutdown();
  }, 30000);
  it('内存里的房间到上限时让出空房，全都有人才拒绝；让出的房间仍可回来', async () => {
    const rs = new Rooms(join(dir, 'cap'), false, 120e3, { open: 2, saved: 5, disk: 1e9, keep: 0 }) as any, mk = async () => (await rs.create({ name: 'r' })) as { code: string; error?: string }; const a = await mk(), sa = await sit(rs, a.code); let halts = 0; rs.rooms.get(a.code).game.bus.on('halt', () => halts++); sa.leave(); const b = await mk(), sb = await sit(rs, b.code), c = await mk(); expect(c.error).toBeUndefined(); expect(halts).toBe(1); await wait(150); expect(rs.rooms.has(a.code)).toBe(false); const sc = await sit(rs, c.code); expect(sc.why).toBeUndefined();
    expect((await mk()).error).toContain('已满'); expect((await sit(rs, a.code)).why).toContain('已满'); sb.leave(); const back = await sit(rs, a.code); expect(back.why).toBeUndefined(); back.leave(); sc.leave(); await rs.shutdown();
  }, 30000);
  it('存满时先请走只短暂来过人的旧房，玩得久的与刚离开的都留着；上传存档自带的时长不算数', async () => {
    const d = join(dir, 'squeeze'), rs = new Rooms(d, false, 120e3, { open: 9, saved: 3, disk: 1e9, keep: 0 }) as any, mk = async (o = {}) => (await rs.create({ name: 'r', ...o })) as { code: string; error?: string };
    const e = boot(1); e.game.save.played = 9e5; e.game.saveNow(); const fake = await mk({ save: JSON.parse(JSON.stringify(e.game.save)), token: 'x' }), long = await mk(), fresh = await mk(); expect(rs.meta.get(fake.code).lived).toBe(0);
    for (const [c, s] of [[fake.code, 30], [long.code, 4000], [fresh.code, 30]] as const) rs.rooms.get(c).game.save.played += s; await rs.shutdown(); for (const [c, h] of [[fake.code, 5], [long.code, 50], [fresh.code, 0.2]] as const) utimesSync(join(d, c + '.json'), new Date(Date.now() - h * 3600e3), new Date(Date.now() - h * 3600e3));
    const b = new Rooms(d, false, 120e3, { open: 9, saved: 3, disk: 1e9, keep: 0 }) as any, n = await b.create({ name: '新' }); expect(n.error).toBeUndefined(); expect(existsSync(join(d, fake.code + '.json'))).toBe(false); expect(existsSync(join(d, long.code + '.json'))).toBe(true); expect(existsSync(join(d, fresh.code + '.json'))).toBe(true); expect((await b.create({})).error).toContain('已满'); await b.shutdown();
  }, 30000);
  it('盘写不进去时如实说开不了房，不留半截', async () => { const d = join(dir, 'ro'), rs = new Rooms(d, false, 120e3) as any; await rs.ready; rs.dir = join(d, '没有这个目录'); const mute = console.error; console.error = () => {}; try { expect(await rs.create({})).toEqual({ error: '服务器暂时无法存盘' }); } finally { console.error = mute; } expect(rs.rooms.size).toBe(0); expect(rs.meta.size).toBe(0); await rs.shutdown(); });
  it('来过的人太多时抹掉只露过一面的，练起来的角色一个不少', async () => {
    const rs = new Rooms(join(dir, 'crowd'), false) as any, { code } = await rs.create({}); const save = rs.rooms.get(code).game.save as GameSave; for (let i = 0; i < 160; i++) save.players['g' + i] = { ...newPlayer('g' + i, 'x', look), lv: i < 20 ? 5 : 1 }; const a = await sit(rs, code, 'new'); expect(a.why).toBeUndefined(); expect(Object.keys(save.players).length).toBe(21); a.leave();
    for (const s of Object.values(save.players)) s.lv = 5; for (let i = 0; i < 160; i++) save.players['h' + i] = { ...newPlayer('h' + i, 'x', look), lv: 5 }; expect((await sit(rs, code, 'other')).why).toContain('太多'); expect((await sit(rs, code, 'new')).why).toBeUndefined(); await rs.shutdown();
  }, 30000);
  it('盘上房间数到上限便不再开新房', async () => { const rs = new Rooms(join(dir, 'full'), false, 120e3, { open: 9, saved: 2, disk: 1e9, keep: 0 }); await rs.create({}); await rs.create({}); expect(await rs.create({})).toEqual({ error: '服务器存档已满' }); await rs.shutdown(); });
});

describe('恶意存档', () => {
  const P = PORT + 4200, ub = `http://127.0.0.1:${P}`; let p3: ChildProcess, n = 0;
  beforeAll(async () => { p3 = spawn(process.execPath, ['--max-old-space-size=300', out], { env: { ...process.env, PORT: String(P), SAVES: join(dir, 'evil'), TRUST_PROXY: '1' }, stdio: ['ignore', 'pipe', 'inherit'] }); for (let i = 0; i < 100; i++) { try { await fetch(ub + '/api/health'); return; } catch { await wait(100); } } throw new Error('未启动'); }, 20000);
  afterAll(() => { p3.kill('SIGKILL'); });
  /** 开房并进入，返回最慢一次健康检查的毫秒数 */
  const attack = async (body: string, enter = true) => {
    let worst = 0, on = true; const watch = (async () => { while (on) { const t = Date.now(); await fetch(ub + '/api/health', { signal: AbortSignal.timeout(8000) }); worst = Math.max(worst, Date.now() - t); await wait(20); } })(); const r = await fetch(ub + '/api/rooms', { method: 'POST', headers: { 'x-real-ip': '1.1.' + (n >> 8) + '.' + (n++ & 255) }, body }), j = await r.json() as { code?: string; error?: string }; let got = '';
    if (enter && j.code) { const ws = new WebSocket(ub.replace('http', 'ws') + '/ws'); got = await new Promise<string>(ok => { const t = setTimeout(() => ok('超时'), 8000); ws.on('error', () => {}); ws.on('open', () => ws.send(JSON.stringify({ c: 'join', name: 'e', pid: 'evil', look, room: j.code }))); let snaps = 0; ws.on('message', m => { for (const x of JSON.parse(String(m))) if (x.m === 'kick') { clearTimeout(t); ok(x.why); } else if (x.m === 'snap' && ++snaps > 12) { clearTimeout(t); ok('进'); } }); }); ws.close(); }
    on = false; await watch; expect(p3.exitCode).toBeNull(); return { status: r.status, error: j.error, got, worst };
  };
  const wrap = (o: object) => JSON.stringify({ name: 'e', token: 'evil', save: { v: 1, worlds: [], players: { q: {} }, ...o } }), bld = (d: string, data: object, p: unknown = [4, 0, 4, 0]) => ({ worldState: { 'verdant:build': [{ d, p, o: '', data }] } });
  it('种植床多到超过开垦上限的农田一块不少；残缺的灵蛋当作空巢，完好的留着', () => {
    const G = boot(), s = JSON.parse(JSON.stringify(G.game.save)) as GameSave, inst = svc.newInst('mossbun', 1, {}), egg = { inst, pid: 'p0' }, look1 = { sp: 'mossbun', left: 30, total: 60 }; s.worldState['verdant:farm'] = Array.from({ length: 829 }, (_, i) => [i % 40, 0, Math.floor(i / 40), 'p0', 0, 0, 0, 1, {}, 0, 0, 0, 0]);
    s.worldState['verdant:build'] = [{ _egg: egg, egg: look1, _left: 30 }, { _egg: egg, egg: null, _left: 30 }, { _egg: { pid: 'p0' }, egg: look1, _left: 30 }, { egg: look1 }].map(data => ({ d: 'nest', p: [4, 0, 4, 0], o: '', data }));
    const r = intake(s, 'zz') as GameSave; expect(typeof r).toBe('object'); expect((r.worldState['verdant:farm'] as unknown[]).length).toBe(829); expect((r.worldState['verdant:build'] as { data: { _egg?: { pid: string }; egg?: unknown; _left?: number } }[]).map(b => [!!b.data._egg, !!b.data.egg, b.data._left])).toEqual([[true, true, 30], [true, true, 30], [false, false, undefined], [false, false, undefined]]);
  });
  it('离谱的坐标、数量与订单不会让推进走不到头', async () => {
    const cases: Record<string, object> = {
      玩家坐标: { players: { q: { world: 'verdant', x: 1e300, z: 0 } } }, 玩家坐标2: { players: { q: { world: 'verdant', x: 1e17, z: -1e17 } } }, 建筑坐标: bld('wall_wood', {}, [1e300, 0, 0, 0]), 秘境凭据: { worldState: { 'realm:runs': { q: { realm: 'x', tier: 1, key: 'x', world: 'verdant', x: 1e300, z: 0 } } } },
      工坊: bld('workbench', { uid: 'u', queue: [{ r: 'plank_bench', n: 1e300, left: 0, total: 0, p: 'q' }], out: [{ id: 'plank', n: -1e300 }] }), 牧场: { players: { q: { beasts: [{ uid: 'b', sp: SPECIES[0].id, at: 'bld:u' }] } }, ...bld('ranch', { uid: 'u', _beasts: [{ uid: 'b', pid: 'q', t: 1e300 }], out: [{ id: 'herb', n: -1e300 }] }) }, 超频: bld('workbench', { uid: 'u', _boost: { left: 1e300, mul: 1e300 }, queue: [{ r: 'plank_bench', n: 99999, left: 1, total: 1, p: 'q' }] }),
    };
    for (const [k, o] of Object.entries(cases)) { const r = await attack(wrap(o)); expect([k, r.got]).toEqual([k, '进']); expect(r.worst, k).toBeLessThan(3000); }
  }, 60000);
  it('塞满空对象、海量玩家、成片建筑的存档：或拒收，或裁到正常大小，内存不膨胀', async () => {
    const many = (k: number, f: (i: number) => string) => Array.from({ length: k }, (_, i) => f(i)).join(), raw = (inner: string) => `{"token":"evil","save":{"v":1,"worlds":[],${inner}}}`;
    for (const b of [raw(`"players":{"q":{}},"worldState":{"zz":[${many(6e5, () => '{}')}]}`), raw(`"players":{${many(9e4, i => `"${i}":{}`)}}`), raw(`"players":{"q":{}},"worldState":{"verdant:build":[${many(6e4, i => `{"d":"planter","p":[${i % 200},0,${i / 200 | 0},0]}`)}]}`)]) expect((await attack(b, false)).status).toBe(413);
    for (const b of [raw(`"players":{${many(4e4, i => `"${i}":{}`)}}`), raw(`"players":{"q":{"beasts":[${many(3e4, i => `{"uid":"${i}","sp":"a"}`)}]}}`), raw(`"players":{"q":{}},"worldState":{"zz":[${many(7e4, () => '{}')}]}`), raw(`"players":{"q":{}},"worldState":{"verdant:build":[${many(15000, i => `{"d":"planter","p":[${i % 100 - 50},0,${(i / 100 | 0) - 50},0]}`)}]}`), raw(`"players":{"q":${'['.repeat(40000) + ']'.repeat(40000)}}`)]) for (let i = 0; i < 3; i++) { const r = await attack(b); expect(['进', ''], r.error).toContain(r.got); expect(r.worst).toBeLessThan(4000); }
    const rss = +/VmRSS:\s+(\d+)/.exec(readFileSync(`/proc/${p3.pid}/status`, 'utf8'))![1] / 1024; expect(rss).toBeLessThan(420); for (const f of readdirSync(join(dir, 'evil'))) expect(statSync(join(dir, 'evil', f)).size).toBeLessThan(3.2e6);
  }, 120000);
});

describe('看门狗', () => {
  it('主线程卡死时结束进程，并把正在推进的房间存档隔离', async () => {
    const d = join(dir, 'dog'), js = join(dir, 'dog.mjs'); mkdirSync(d); writeFileSync(join(d, 'ABCDE.json'), '{}'); writeFileSync(join(d, 'dog.ts'), `import { watchdog } from ${JSON.stringify(join(process.cwd(), 'src/server/watchdog.ts'))}; const m = watchdog(process.argv[2], 2); setInterval(() => {}, 1e4); setTimeout(() => { m('ZZZZZ'); m('ABCDE'); for (;;); }, 2500);`);
    expect(spawnSync('npx', ['esbuild', join(d, 'dog.ts'), '--bundle', '--platform=node', '--format=esm', `--outfile=${js}`]).status).toBe(0); const p = spawn(process.execPath, [js, d], { stdio: ['ignore', 'ignore', 'pipe'] }); let err = ''; p.stderr!.on('data', x => { err += x; }); const sig = await new Promise<string | null>(ok => p.once('exit', (_c, s) => ok(s)));
    expect(sig).toBe('SIGKILL'); expect(err).toContain('ABCDE.json.stuck'); expect(existsSync(join(d, 'ABCDE.json.stuck'))).toBe(true); expect(existsSync(join(d, 'ABCDE.json'))).toBe(false);
  }, 30000);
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
