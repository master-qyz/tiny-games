/**
 * 端到端试玩的共用部分：静态服务、浏览器，以及「像玩家一样」的键鼠动作。
 * 动作一律走 Playwright 的真实键盘鼠标事件；window.__app 只用来读状态（自己在哪、准星指着谁、背包有什么）。
 * 只有名字以 cheat 开头的方法会用调试命令。
 *
 * 需要 playwright（不在项目依赖里）：npm i -g playwright && npx playwright install chromium，或设 NODE_PATH 指向已装好的位置。
 * 环境变量：E2E_DIST=已构建目录（缺省现场构建到系统临时目录）；E2E_OUT=截图目录；E2E_QUALITY=low|mid|high（缺省 low，软件渲染也跑得动）
 */
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFile } from 'node:fs';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { extname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
export const ROOT = resolve(fileURLToPath(import.meta.url), '../../..');
export const OUT = process.env.E2E_OUT ?? join(tmpdir(), 'spirit-e2e');
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.png': 'image/png' };
export const sleep = ms => new Promise(r => setTimeout(r, ms));

/** 构建一次并返回目录；已设 E2E_DIST 则直接用 */
export function dist() {
  if (process.env.E2E_DIST) return resolve(process.env.E2E_DIST);
  const d = join(tmpdir(), 'spirit-e2e-dist'); execFileSync('npx', ['vite', 'build', '--outDir', d, '--emptyOutDir'], { cwd: ROOT, stdio: 'ignore' }); return d;
}
export const serve = dir => new Promise(ok => {
  const s = createServer((q, a) => { let f = join(dir, decodeURIComponent(q.url.split('?')[0])); if (f.endsWith('/')) f += 'index.html'; readFile(f, (e, b) => e ? a.writeHead(404).end() : a.writeHead(200, { 'content-type': MIME[extname(f)] ?? 'application/octet-stream' }).end(b)); });
  s.listen(0, '127.0.0.1', () => ok({ url: `http://127.0.0.1:${s.address().port}/`, close: () => s.close() }));
});
/** 用完整版浏览器的无头模式：精简版(headless shell)锁定鼠标后，移动事件里没有位移，转不了视角 */
export const launch = async () => { const pw = require('playwright').chromium, o = { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] }; try { return await pw.launch({ ...o, channel: 'chromium' }); } catch { return pw.launch(o); } };

/** 开一页并返回玩家；o: { w, h, touch, quality, name, url, cls=自己的 Player 子类 } */
export async function open(browser, url, o = {}) {
  const ctx = o.ctx ?? await browser.newContext({ viewport: { width: o.w ?? 1280, height: o.h ?? 720 }, deviceScaleFactor: o.dpr ?? 1, hasTouch: !!o.touch, isMobile: !!o.touch, locale: 'zh-CN' });
  await ctx.addInitScript(q => { try { localStorage.getItem('sr.settings') ?? localStorage.setItem('sr.settings', JSON.stringify({ quality: q })); } catch { /* 无存储 */ } }, o.quality ?? process.env.E2E_QUALITY ?? 'low');
  if (o.init) await ctx.addInitScript(o.init);
  const p = await ctx.newPage(), g = new (o.cls ?? Player)(p, o); g.ctx = ctx;
  p.on('console', m => { if ((m.type() === 'error' || m.type() === 'warning') && !/GPU stall|GL Driver Message/.test(m.text())) g.logs.push(`${m.type()}: ${m.text().slice(0, 400)}`); });
  p.on('pageerror', e => g.logs.push(`页面异常: ${e.message} ${(e.stack ?? '').split('\n').slice(1, 3).join(' | ')}`));
  await p.goto(url + (o.query ?? '')); await p.waitForFunction(() => window.__app, null, { timeout: 30000 }); return g;
}

const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
/** 每个像素转过的弧度（与 input/index.ts 的视角换算一致，灵敏度为 1、视场 62 时） */
const RAD = 0.0024;

export class Player {
  logs = []; /** 记下的步骤：[名, 是否通过, 说明] */ steps = []; mx = 0; my = 0; t0 = Date.now(); keys = new Set();
  constructor(p, o = {}) { this.p = p; this.tag = o.name ?? 'e2e'; this.touch = !!o.touch; }
  // ── 记录 ──
  say(...a) { console.log(`[${((Date.now() - this.t0) / 1000).toFixed(0).padStart(4)}s]`, ...a); }
  /** 执行一步并记录成败；失败不中断（除非 must） */
  async step(name, f, must = false) {
    const t = Date.now(); let ok = true, note = '';
    try { const r = await f(); if (r === false) ok = false; else if (typeof r === 'string') note = r; } catch (e) { ok = false; note = String(e.message ?? e).split('\n')[0].slice(0, 300); }
    this.steps.push([name, ok, note]); this.say(ok ? '通过' : '失败', name, note, `(${((Date.now() - t) / 1000).toFixed(0)}s)`); if (!ok) await this.shot('失败-' + name).catch(() => {}); if (!ok && must) throw new Error(`「${name}」失败：${note}`); return ok;
  }
  /** 打印小结并返回失败数（控制台报错也算失败） */
  report() { const bad = this.steps.filter(s => !s[1]), err = [...new Set(this.logs)]; console.log(`\n${this.steps.length - bad.length}/${this.steps.length} 步通过`); for (const b of bad) console.log('  ✗', b[0], b[2]); console.log(err.length ? `控制台 ${err.length} 种报错：\n  ` + err.slice(0, 20).join('\n  ') : '控制台无报错'); return bad.length + err.length; }
  async shot(n) { mkdirSync(OUT, { recursive: true }); const f = join(OUT, `${this.tag}-${n}.png`); await this.p.screenshot({ path: f }); return f; }
  // ── 读取 ──
  ev(f, a) { return this.p.evaluate(f, a); }
  wait(ms) { return this.p.waitForTimeout(ms); }
  async until(f, a, ms = 15000, why = '') { try { await this.p.waitForFunction(f, a, { timeout: ms, polling: 120 }); return true; } catch { if (why) throw new Error(`等不到：${why}`); return false; } }
  /** 任务卡现在写着什么；没有卡为 null。k=触屏放大倍数 */
  card() { return this.p.evaluate(() => { const c = document.querySelector('.hud .track'); if (!c) return null; const T = s => c.querySelector(s)?.innerText.replace(/\s+/g, ' ').trim() ?? '', r = c.getBoundingClientRect(), k = +getComputedStyle(document.documentElement).getPropertyValue('--tk') || 1; return { open: c.classList.contains('open'), n: document.querySelectorAll('.track').length, tag: T('.hd em'), name: T('.nm'), goals: [...c.querySelectorAll('.goal')].filter(e => e.checkVisibility()).map(e => ({ text: e.querySelector('span').innerText.trim(), num: e.querySelector('b')?.innerText ?? '', ok: e.classList.contains('ok'), now: e.classList.contains('now') })), how: T('.how').replace(/^怎么做 ?/, ''), label: T('.how>b'), box: { x: r.x, y: r.y, r: r.right, b: r.bottom }, w: r.width / k, h: r.height / k }; }); }
  /** 等任务卡里「怎么做」那一行变成 re 的样子，且正做的目标是 goal */
  async how(re, goal, ms = 6000) { const t0 = Date.now(); let c; do { c = await this.card(); if (c?.open && re.test(c.how) && c.label === '怎么做' && (!goal || c.goals.some(g => g.now && g.text === goal))) return c; await sleep(150); } while (Date.now() - t0 < ms); throw new Error(`「怎么做」不对，要 ${re}${goal ? '（' + goal + '）' : ''}，卡上是：${JSON.stringify(c)}`); }
  text(sel = '#ui') { return this.p.evaluate(s => (document.querySelector(s)?.innerText ?? '').replace(/\s+/g, ' '), sel); }
  /** 自身状态快照 */
  me() {
    return this.p.evaluate(() => {
      const a = window.__app, s = a.store, m = s.me, v = s.vit.value, p = s.profile.value, c = a.ctl, f = c.hud.focus.value, bag = {}; for (const i of s.realm.value?.bag ?? s.bag.value) if (i) bag[i.id] = (bag[i.id] ?? 0) + i.n;
      return { x: m.x, y: m.y, z: m.z, yaw: c.yaw, pitch: c.pitch, fov: a.engine.camera.fov, hp: v?.hp, maxHp: v?.maxHp, sp: v?.sp, st: v?.st, hunger: v?.hunger, down: v?.downed !== undefined, lv: p?.lv, xp: p?.xp, bag, hot: s.hot.value, sel: s.hotSel.value, time: s.time.value, day: s.day.value, world: s.info?.def.id, panel: a.ui.current, mode: c.hud.mode.value, target: c.hud.target.value, focus: f && { id: f.id, label: f.label, note: f.note, acts: f.acts.map(x => x.key + x.label) }, locked: c.hud.locked.value, quests: s.quests.value.active.map(q => [q.id, ...q.prog]), done: s.quests.value.done, beasts: s.beasts.value.map(b => ({ uid: b.uid, sp: b.sp, lv: b.lv })), lo: s.presets.value[p?.preset ?? 0], fps: +a.fps.toFixed(1) };
    });
  }
  /** 周围实体，由近到远；q: {k,def,sp,r,alive,foe,owner,name} */
  near(q = {}) {
    return this.p.evaluate(q => {
      const a = window.__app, m = a.store.me, out = [];
      for (const e of a.store.ents.values()) {
        const v = e.v, d = Math.hypot(e.x - m.x, e.z - m.z); if (e.id === a.store.you || d > (q.r ?? 90)) continue; if (q.k && v.k !== q.k) continue; if (q.def && !(Array.isArray(q.def) ? q.def : [q.def]).includes(v.def)) continue; if (q.sp && !(Array.isArray(q.sp) ? q.sp : [q.sp]).includes(v.sp)) continue;
        if (q.id && e.id !== q.id) continue; if (q.wild && (v.owner !== undefined || v.boss || v.data?.mode !== 'wild')) continue; if (q.alive && (e.hpr <= 0 || (v.hp ?? 1) <= 0)) continue; if (q.item && v.item !== q.item) continue;
        out.push({ id: e.id, k: v.k, def: v.def, sp: v.sp, item: v.item, n: v.n, lv: v.lv, name: v.name, mood: v.mood, x: e.x, y: e.y, z: e.z, d, hpr: e.hpr, hpp: v.hpp, owner: v.owner, data: v.data, dy: e.y - m.y });
      }
      return out.sort((x, y) => x.d - y.d).slice(0, q.max ?? 40);
    }, q);
  }
  count(id) { return this.p.evaluate(id => (window.__app.store.realm.value?.bag ?? window.__app.store.bag.value).reduce((n, s) => n + (s?.id === id ? s.n : 0), 0), id); }
  // ── 键鼠 ──
  async down(k) { if (!this.keys.has(k)) { this.keys.add(k); await this.p.keyboard.down(k); } }
  async up(...l) { for (const k of l.length ? l : [...this.keys]) if (this.keys.delete(k)) await this.p.keyboard.up(k); }
  async key(k, ms = 60) { await this.p.keyboard.down(k); await sleep(ms); await this.p.keyboard.up(k); }
  /** 在画面上点一下，取得镜头控制权 */
  async grab() { const v = this.p.viewportSize(); this.mx = v.width / 2; this.my = v.height / 2; await this.p.mouse.move(this.mx, this.my); if (!(await this.ev(() => window.__app.ctl.hud.locked.value))) { await this.p.mouse.click(this.mx, this.my); await this.until(() => window.__app.ctl.hud.locked.value, null, 3000); } }
  /** 移动鼠标转视角：dx、dy 为像素。单次事件不超过 200 像素 */
  async look(dx, dy) { const n = Math.max(1, Math.ceil(Math.max(Math.abs(dx), Math.abs(dy)) / 200)); for (let i = 0; i < n; i++) { this.mx += dx / n; this.my += dy / n; await this.p.mouse.move(this.mx, this.my); } }
  /** 把镜头转向某点；h=看向的离地高度 */
  async face(x, z, y, tol = 0.05) {
    for (let i = 0; i < 14; i++) {
      const s = await this.me(), dx = x - s.x, dz = z - s.z, dyaw = wrap(Math.atan2(dx, dz) - s.yaw), dp = y === undefined ? 0 : Math.max(0.02, Math.min(1.1, Math.atan2(s.y + 1.5 - y, Math.hypot(dx, dz)))) - s.pitch, q = RAD * Math.min(1.2, Math.max(0.5, s.fov / 62));
      if (Math.abs(dyaw) < tol && Math.abs(dp) < 0.08) return true; await this.look(-dyaw / q, dp / q); await sleep(90);
    }
    return false;
  }
  /** 把准星压到实体身上：按屏幕投影的偏差修正（真人就是这么瞄的） */
  async aimAt(id, k = 0.5, tol = 14) {
    for (let i = 0; i < 16; i++) {
      const r = await this.ev(([id, k]) => { const a = window.__app, e = a.store.ents.get(id); if (!e) return null; const cam = a.engine.camera, h = a.ents.model(id)?.height ?? 1, v = cam.position.clone().set(e.x, e.y + h * k, e.z).project(cam), c = a.ctl.hud.cursor.value; return { x: (v.x + 1) / 2 * innerWidth - c[0], y: (1 - v.y) / 2 * innerHeight - c[1], back: v.z > 1, w: innerWidth, fov: cam.fov, h: innerHeight, ex: e.x, ez: e.z }; }, [id, k]);
      if (!r) return false; if (r.back) { await this.face(r.ex, r.ez); continue; } if (Math.hypot(r.x, r.y) < tol) return true;
      const f = r.fov / 180 * Math.PI / r.h / (RAD * Math.min(1.2, Math.max(0.5, r.fov / 62))); await this.look(r.x * f * 0.9, r.y * f * 0.9); await sleep(80);
    }
    return false;
  }
  /** 走到某点附近：按住 W、用鼠标修方向，卡住就跳或绕 */
  async walk(x, z, o = {}) {
    const r = o.r ?? 1.6, t0 = Date.now(); let best = 1e9, bt = Date.now(), side = 1, dodge = 0; await this.grab();
    try {
      while (Date.now() - t0 < (o.ms ?? 60000)) {
        const s = await this.me(); if (s.down) throw new Error('途中倒下'); if (s.panel) { await this.key('Escape'); await sleep(200); await this.grab(); } const d = Math.hypot(x - s.x, z - s.z); if (d < r) return true; if (o.stop && await o.stop(s)) return true;
        if (d < best - 0.4) { best = d; bt = Date.now(); } const stuck = Date.now() - bt; if (stuck > 1500 && Date.now() > dodge) { side = -side; dodge = Date.now() + 1100 + stuck / 5; await this.key('Space', 120); best = d + 0.5; }
        const off = Date.now() < dodge ? side * 1.25 : 0, dy = wrap(Math.atan2(x - s.x, z - s.z) + off - s.yaw), q = RAD * Math.min(1.2, Math.max(0.5, s.fov / 62)); await this.look(-dy / q, (0.3 - s.pitch) / q * 0.5);
        if (Math.abs(dy) < 1.2) await this.down('KeyW'); if (d > 9 && o.run !== false && s.st > 25) await this.down('ShiftLeft'); else if (s.st < 8 || d < 5) await this.up('ShiftLeft'); await sleep(d < 4 ? 50 : 110);
      }
      return false;
    } finally { await this.up('KeyW', 'ShiftLeft'); }
  }
  /** 走到实体旁；目标会动时持续更新 */
  async goto(id, o = {}) { const t0 = Date.now(); while (Date.now() - t0 < (o.ms ?? 60000)) { const [e] = await this.near({ id, r: 200 }); if (!e) return false; if (e.d < (o.r ?? 1.8)) return true; let n = 0; await this.walk(e.x, e.z, { ...o, ms: 8000, stop: async () => { if (++n % 6) return false; const [q] = await this.near({ id, r: 200 }); return !q || q.d < (o.r ?? 1.8) || Math.hypot(q.x - e.x, q.z - e.z) > 2; } }); } return false; }
  /** 按住左键一段时间，或直到条件成立 */
  async hold(ms, until, button = 'left') { await this.p.mouse.down({ button }); const t0 = Date.now(); try { while (Date.now() - t0 < ms) { if (until && await until()) return true; await sleep(120); } return !until; } finally { await this.p.mouse.up({ button }); } }
  // ── 界面 ──
  /** 点界面上的文字（在 sel 范围内） */
  async click(t, sel = '#ui', o = {}) { const l = this.p.locator(sel).locator('button, [role=button], label, li, .card, .cell', { hasText: t }).first(); await l.click({ timeout: o.ms ?? 5000, ...o }); }
  /** 用热键开面板并等它出现 */
  async panel(k, id) { if ((await this.me()).panel !== id) await this.key(k); await this.until(id => window.__app.ui.current === id, id, 5000, `面板 ${id}`); await sleep(250); }
  async close() { for (let i = 0; i < 4 && (await this.me()).panel; i++) { await this.key('Escape'); await sleep(350); } }
  /** 标题 → 新建存档 → 进入世界 */
  async begin(name = '试玩') {
    const p = this.p; await p.getByText('开始游戏').first().click({ timeout: 30000 }); await p.locator('.create .pri').waitFor({ timeout: 20000 }); if (await p.locator('.cr-next').isVisible()) await p.locator('.cr-next').click(); const go = p.getByText('踏入灵境').first(); await go.waitFor({ timeout: 20000 }); const box = p.locator('#ui input[type=text], #ui input:not([type])').first(); if (await box.count()) await box.fill(name); await go.click(); await this.ready();
  }
  /** 等世界载入完、墨幕揭开 */
  ready(ms = 60000) { return this.until(() => { const a = window.__app; return a.store.info && a.store.vit.value && !a.world.loading && !a.engine.veiled && !document.querySelector('.veil'); }, null, ms, '进入世界'); }
  // ── 调试命令（注明用了作弊的地方才调） ──
  async cheat(...c) { await this.ev(c => { for (const x of c) window.__app.send({ c: 'cheat', cmd: x }); }, c); await sleep(350); }
}
