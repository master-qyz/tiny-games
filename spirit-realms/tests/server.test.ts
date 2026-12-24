/** 联机服务器端到端：真实进程 + 真实 WebSocket。 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { spawn, spawnSync, type ChildProcess } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { connect } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import WebSocket from 'ws';
import type { Cmd, SMsg } from '../src/shared/protocol';
import { Game } from '../src/sim/game';
import { repairSave } from '../src/sim/repair';
import { Rooms } from '../src/server/rooms';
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
