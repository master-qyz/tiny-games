/** 联机服务器端到端：真实进程 + 真实 WebSocket。 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { spawn, spawnSync, type ChildProcess } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import WebSocket from 'ws';
import type { Cmd, SMsg } from '../src/shared/protocol';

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
  it('不可越权读取文件', async () => { for (const p of ['/..%2f..%2fpackage.json', '/%2e%2e/%2e%2e/etc/passwd', '/../saves']) { const t = await (await fetch(base + p)).text(); expect(t).not.toContain('"dependencies"'); expect(t).not.toContain('root:'); } });
});
