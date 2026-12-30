/**
 * 单文件版放进沙盒 iframe：同源沙盒、无同源沙盒（localStorage / IndexedDB 一碰就抛异常）、Worker 起不来、发布平台式安全策略（禁一切外部请求，连 Worker 也禁）等情形下都要能进游戏、走路、出招、开界面。
 *   node tests/e2e/sandbox.mjs [same] [only] [main] [csp] [cspnw]    自动构建单文件版；E2E_SINGLE=<目录或 html> 用已有的
 * 沙盒里没有 allow-pointer-lock，鼠标锁定必被拒，正好验证「按住右键拖动转视角」的退路。
 */
import { execFileSync } from 'node:child_process';
import { copyFileSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { launch, open, ROOT, serve, sleep } from './lib.mjs';
import { Rover } from './rover.mjs';

const dir = join(tmpdir(), `spirit-e2e-sandbox-${process.pid}`); mkdirSync(dir, { recursive: true });
let html = process.env.E2E_SINGLE && resolve(process.env.E2E_SINGLE); if (!html) { execFileSync('npx', ['vite', 'build', '--mode', 'single', '--outDir', join(dir, 'single'), '--logLevel', 'error'], { cwd: ROOT, stdio: 'inherit' }); html = join(dir, 'single'); } if (statSync(html).isDirectory()) html = join(html, 'index.html');
const size = statSync(html).size; copyFileSync(html, join(dir, 'game.html'));
const page = sandbox => `<!DOCTYPE html><meta charset="utf-8"><title>host</title><link rel="icon" href="data:,"><style>html,body{margin:0;height:100%;overflow:hidden}iframe{border:0;width:100%;height:100%;display:block}</style><iframe id="f" sandbox="${sandbox}" src="game.html"></iframe>`;
const host = (name, sandbox, file) => writeFileSync(join(dir, name), page(sandbox).replace('game.html', file)); host('same.html', 'allow-scripts allow-same-origin', 'game.html'); host('only.html', 'allow-scripts', 'game.html');
/** 发布平台式的安全策略：只许内联脚本与样式、data/blob 图片，不许任何外部请求；worker 一项另给 */
const csp = (name, worker) => { const raw = readFileSync(html, 'utf8'); writeFileSync(join(dir, `game-${name}.html`), raw.replace(/<head>/i, `<head><meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; font-src data:; media-src data: blob:; connect-src 'none'; worker-src ${worker}">`)); host(`${name}.html`, 'allow-scripts', `game-${name}.html`); }; csp('csp', 'blob:'); csp('cspnw', "'none'");

/** 让 Player 的读写落到 iframe 里：键鼠与截图用外层页面，其余用框架 */
const inside = (page, frame) => new Proxy(page, { get(t, k) { const o = ['evaluate', 'waitForFunction', 'getByText', 'getByRole', 'locator'].includes(k) ? frame : t, v = o[k]; return typeof v === 'function' ? v.bind(o) : v; } });
const s = await serve(dir), b = await launch(); let bad = 0;
async function round(name, file, o = {}) {
  const ctx = await b.newContext({ viewport: { width: 1120, height: 630 }, locale: 'zh-CN' }), p = await ctx.newPage(), g = new Rover(p, { name: 'sandbox' }); g.ctx = ctx; console.log(`\n── ${name} ──`);
  p.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') { const t = m.text(); if (!/GPU stall|GL Driver Message/.test(t) && !(o.allow ?? []).some(a => a.test(t))) g.logs.push(`${m.type()}: ${t.slice(0, 300)}`); } }); p.on('pageerror', e => g.logs.push('页面异常: ' + e.message)); if (o.init) await p.addInitScript(o.init);
  const step = (t, f, must) => g.step(`${name}：${t}`, f, must);
  try {
    await step('载入', async () => { await p.goto(s.url + file); let f; for (let k = 0; k < 100 && !(f = p.frames().find(f => /game[-\w]*\.html$/.test(f.url()))); k++) await sleep(100); if (!f) throw new Error('没有 iframe'); g.p = inside(p, f); await g.until(() => window.__app, null, 30000, '启动'); return await g.ev(() => { let ls = '可用'; try { localStorage.setItem('x', '1'); } catch (e) { ls = e.name; } return `origin ${self.origin}，localStorage ${ls}`; }); }, true);
    await step('新建存档进世界', async () => { await g.begin('盒中客'); await g.shot(name + '-in'); return '模拟在' + (await g.ev(() => window.__app.session.kind)) + (o.main ? '主线程' : ''); }, true);
    await step('锁鼠标被拒后仍能转视角', async () => { await g.p.mouse.move(560, 315); await g.p.mouse.click(560, 315); await sleep(600); const m = await g.me(); if (m.locked) throw new Error('居然锁住了'); await g.p.mouse.down({ button: 'right' }); for (let k = 1; k < 9; k++) { await g.p.mouse.move(560 + k * 25, 315); await sleep(20); } await g.p.mouse.up({ button: 'right' }); await sleep(300); const n = await g.me(), d = Math.abs(Math.atan2(Math.sin(n.yaw - m.yaw), Math.cos(n.yaw - m.yaw))); if (d < 0.2) throw new Error(`视角只转了 ${d.toFixed(2)}`); if (!(await g.until(() => [...document.querySelectorAll('.toasts .toast')].some(e => e.textContent.includes('按住右键拖动')), null, 1000))) throw new Error('没有说明怎么转视角'); return `转了 ${d.toFixed(2)} 弧度`; });
    await step('WASD 行走与跳', async () => { const a = await g.me(); await g.p.keyboard.down('KeyW'); await sleep(1500); await g.key('Space'); await g.p.keyboard.up('KeyW'); await sleep(300); const c = await g.me(), d = Math.hypot(c.x - a.x, c.z - a.z); if (d < 3) throw new Error(`只走了 ${d.toFixed(1)} 米`); return `${d.toFixed(1)} 米`; });
    await step('装灵兽、轻点右键施放兵技、左键普攻', async () => {
      await g.cheat('lv 12', 'beast leafox 12', 'beast galehawk 12', 'spawn mossbun 4 2'); await sleep(700); await g.ev(() => { const a = window.__app; for (const b of a.store.beasts.value) a.send({ c: 'loadout', slot: b.sp === 'leafox' ? 'weapon' : 'wing', uid: b.uid }); window.__cast = []; a.store.on('fx', e => { if (e.f === 'cast' && e.src === a.store.you) window.__cast.push(e.key); }); }); await sleep(600);
      const v = await g.ev(() => { const a = window.__app, e = [...a.store.ents.values()].find(e => e.v.sp === 'mossbun' && e.v.data?.mode === 'wild'), c = a.engine.camera; const q = c.position.clone().set(e.x, e.y + 0.5, e.z).project(c); const s = q.z > 1 ? -1 : 1; /* 目标可能在画面外或身后，夹在中间一带，别点到小地图、按键和上方的开位横幅 */ return [Math.max(innerWidth * .25, Math.min(innerWidth * .7, (q.x * s + 1) / 2 * innerWidth)), Math.max(innerHeight * .42, Math.min(innerHeight * .65, (1 - q.y) / 2 * innerHeight))]; });
      await g.p.mouse.move(v[0], v[1]); await sleep(200); await g.p.mouse.click(v[0], v[1], { button: 'right' }); await sleep(900); await g.p.mouse.down(); await sleep(1200); await g.p.mouse.up(); await g.key('KeyE'); await sleep(600); const c = await g.ev(() => window.__cast); await g.shot(name + '-cast'); for (const k of ['weapon', 'attack', 'wing']) if (!c.includes(k)) throw new Error(`没有施放 ${k}：${[...new Set(c)]}`); return [...new Set(c)].join(' ');
    });
    await step('开关界面', async () => { for (const [k, id] of [['KeyK', 'array'], ['Tab', 'bag'], ['KeyC', 'craft'], ['KeyM', 'map']]) { await g.panel(k, id); if (id === 'array') await g.shot(name + '-array'); await g.close(); } });
    await step('存档：退回标题能看到并继续', async () => { await g.send({ c: 'save' }); await sleep(700); await g.key('Escape'); await g.until(() => window.__app.ui.current === 'menu', null, 4000, '菜单'); const note = await g.text(); await g.p.getByText('保存并回到标题').first().click(); await g.p.getByRole('button', { name: '离开', exact: true }).click(); await g.until(() => !window.__app.playing, null, 6000, '回标题'); await sleep(900); await g.shot(name + '-title'); const t = await g.text(); await g.p.getByText(/继续|开始游戏/).first().click(); await sleep(900); if (!(await g.ev(() => window.__app.playing))) { const l = g.p.locator('.saves .go').first(); if (await l.count()) await l.click(); } await g.ready(); return /导出|不让本页保存/.test(note + t + (await g.toasts()).join('')) ? '有「不能保存，请导出」的提醒' : ''; });
  } catch (e) { console.log('中断：', e.message); } bad += g.report(); await ctx.close();
}
const only = process.argv.slice(2);
console.log(`单文件 ${(size / 1048576).toFixed(2)} MiB`); if (size > 16 * 1048576) { console.log('✗ 超过 16 MiB'); bad++; }
try {
  if (!only.length || only.includes('same')) await round('同源沙盒', 'same.html');
  if (!only.length || only.includes('only')) await round('仅脚本沙盒', 'only.html');
  if (!only.length || only.includes('main')) await round('无 Worker', 'only.html', { main: true, init: () => { window.Worker = class { constructor() { throw new Error('此处禁用 Worker'); } }; }, allow: [/Worker 不可用/] });
  if (!only.length || only.includes('csp')) await round('安全策略', 'csp.html');
  if (!only.length || only.includes('cspnw')) await round('安全策略且禁 Worker', 'cspnw.html', { main: true, allow: [/Worker 不可用/, /worker-src|Creating a worker/i] });
} finally { await b.close(); s.close(); } process.exitCode = bad ? 1 : 0;
