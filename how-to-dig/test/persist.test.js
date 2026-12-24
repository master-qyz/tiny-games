import test from 'node:test'; import assert from 'node:assert/strict'; import { spawn } from 'node:child_process'; import { mkdtempSync, writeFileSync, readFileSync, rmSync } from 'node:fs'; import { tmpdir } from 'node:os'; import { join } from 'node:path'; import { fileURLToPath } from 'node:url'; import WebSocket from 'ws';
import { decode } from '../public/shared/protocol.js';
const PORT = 5392, dir = fileURLToPath(new URL('..', import.meta.url));
const up = async (env) => { const p = spawn(process.execPath, ['server.js'], { cwd: dir, env: { ...process.env, PORT, ...env }, stdio: ['ignore', 'pipe', 'inherit'] }); await new Promise((r) => p.stdout.on('data', (d) => /本机打开/.test(d) && r())); return p; };
const open = (hello) => new Promise((ok, bad) => { const ws = new WebSocket(`ws://localhost:${PORT}/ws`), c = { ws, code: new Promise((r) => ws.on('close', r)) }; ws.binaryType = 'arraybuffer'; ws.on('error', bad); ws.on('open', () => ws.send(JSON.stringify(hello))); ws.on('message', (d, b) => { const m = decode(b ? d : d.toString()); if (m.t === 'init') ok({ ...c, init: m }); if (m.t === 'err') { c.err = m.why; ok({ ...c, err: m.why }); } }); });

test('进度写磁盘：重启后凭房间号接着玩；坏存档不影响启动；关服时通知客户端重连', async () => {
  const D = mkdtempSync(join(tmpdir(), 'htd-')); writeFileSync(join(D, 'ABCD.json'), JSON.stringify({ v: 1, money: 700, earned: 1500, ch: 2, up: { bucket: 1 }, open: true })); writeFileSync(join(D, 'BADD.json'), '{oops'); writeFileSync(join(D, 'note.txt'), 'x');
  let s = await up({ DATA_DIR: D }); try {
    const a = await open({ t: 'join', room: 'abcd', name: '甲' }); assert.deepEqual([a.init.team.money, a.init.team.ch, a.init.team.up.bucket], [700, 2, 1]);
    assert.equal(a.init.open, 1); const poor = await open({ t: 'create' }), code = poor.init.room;   // 还没赚到钱的房间，重启后也要能接上
    assert.match((await open({ t: 'join', room: 'BADD' })).err, /没有找到/);
    a.ws.send(JSON.stringify({ t: 'chat', s: 'hi' })); const gone = new Promise((r) => s.on('exit', r)); s.kill('SIGTERM'); assert.equal(await a.code, 1012); await gone;
    assert.equal(JSON.parse(readFileSync(join(D, 'ABCD.json'), 'utf8')).earned, 1500);
    s = await up({ DATA_DIR: D }); assert.equal((await open({ t: 'join', room: 'ABCD' })).init.team.earned, 1500); const p2 = await open({ t: 'join', room: code, token: poor.init.token }); assert.deepEqual([p2.init?.room, p2.init?.open], [code, 0]);
  } finally { s.kill('SIGKILL'); rmSync(D, { recursive: true, force: true }); }
});
test('挂机太久会被请下线，动一动就不会', async () => {
  const s = await up({ IDLE_MIN: '0.02' }); try {
    const a = await open({ t: 'create' }), b = await open({ t: 'join', room: a.init.room }); let on = true; b.ws.on('close', () => { on = false; }); const iv = setInterval(() => b.ws.readyState === 1 && b.ws.send(JSON.stringify({ t: 'chat', s: '在' })), 200);
    await a.code; assert.equal(on, true); clearInterval(iv); b.ws.close();
  } finally { s.kill('SIGKILL'); }
});
test('个人小费凭令牌找回；别人的令牌找不到就从零开始', async () => {
  const D = mkdtempSync(join(tmpdir(), 'htd-')); writeFileSync(join(D, 'PRSE.json'), JSON.stringify({ v: 1, money: 1, earned: 5, ch: 0, up: {}, open: false, purse: { 'tok-1': { tips: 77, dyn: 3 } } }));
  let s = await up({ DATA_DIR: D }); const me = (c) => new Promise((r) => c.ws.on('message', (d, b) => { const m = decode(b ? d : d.toString()); if (m.t === 'me') r(m); }));
  try {
    const a = await open({ t: 'join', room: 'PRSE', token: 'tok-1' }); assert.equal(a.init.token, 'tok-1'); const m = await me(a); assert.deepEqual([m.tips, m.dyn], [77, 3]);
    const b = await open({ t: 'join', room: 'PRSE', token: '__proto__' }); assert.notEqual(b.init.token, '__proto__'); assert.equal((await me(b)).tips, 0);
    const gone = new Promise((r) => s.on('exit', r)); s.kill('SIGTERM'); await gone; assert.deepEqual(JSON.parse(readFileSync(join(D, 'PRSE.json'), 'utf8')).purse['tok-1'], { tips: 77, dyn: 3 });
  } finally { s.kill('SIGKILL'); rmSync(D, { recursive: true, force: true }); }
});
test('房间数到顶：先收掉没人的房间，进度不丢；都有人时说清楚进度还在', async () => {
  const D = mkdtempSync(join(tmpdir(), 'htd-')); writeFileSync(join(D, 'GOOD.json'), JSON.stringify({ v: 1, money: 9, earned: 9000, ch: 0, up: {} }));
  const s = await up({ DATA_DIR: D, MAX_ROOMS: '2' }); try {
    const a = await open({ t: 'create' }), b = await open({ t: 'create' }), full = await open({ t: 'join', room: 'GOOD' }); assert.match(full.err, /进度还在/); assert.match((await open({ t: 'create' })).err, /太挤/);
    a.ws.close(4000); await a.code; const g = await open({ t: 'join', room: 'GOOD' }); assert.equal(g.init.team.earned, 9000);
    g.ws.close(4000); await g.code; const again = await open({ t: 'join', room: a.init.room }); assert.equal(again.init?.room, a.init.room); b.ws.close(4000); again.ws.close(4000);
  } finally { s.kill('SIGKILL'); rmSync(D, { recursive: true, force: true }); }
});
