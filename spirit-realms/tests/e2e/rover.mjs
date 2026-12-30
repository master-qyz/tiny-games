/**
 * 远行用的玩家：在 lib.mjs 的 Player 上加 寻路行走、交互、打斗、渲染开关。
 * 平时不画场景（软件渲染一帧要上百毫秒），只在截图时打开；玩法、界面、输入照常逐帧推进。E2E_DRAW=1 可全程渲染。
 */
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { dist, launch, open, Player, ROOT, serve, sleep } from './lib.mjs';

const require = createRequire(import.meta.url);
let src = '';
/** 步行寻路（与游戏同一套碰撞），打包后注入页面，挂在 window.__nav */
const nav = () => src ||= require('esbuild').buildSync({ entryPoints: [join(ROOT, 'tests/e2e/nav.ts')], bundle: true, format: 'iife', write: false, target: 'es2022', define: { __SINGLE__: 'false' } }).outputFiles[0].text;

export class Rover extends Player {
  on = true;
  /** 新建存档进世界，并装上寻路与消息记录 */
  async begin(name = '远行者') { if (!process.env.E2E_DRAW) await this.draw(false); await super.begin(name); await this.hook(); }
  async hook() {
    await this.p.evaluate(nav());
    await this.ev(() => { const s = window.__app.store, w = window; if (w.__toasts) return; w.__toasts = []; w.__ends = []; w.__phase = []; w.__opens = 0; s.on('toast', t => { w.__toasts.push(t.text); if (w.__toasts.length > 600) w.__toasts.splice(0, 300); }); s.on('realmEnd', r => w.__ends.push(r)); s.on('open', () => w.__opens++); w.__hits = {}; w.__died = {}; s.on('fx', e => { if (e.f === 'dmg' && !e.heal && e.n > 0 && e.id !== s.you) { const h = w.__hits[e.id] ??= { mine: 0, all: 0, n: 0 }; h.all++; h.n += e.n; if (e.src === s.you) h.mine++; } else if (e.f === 'die') w.__died[e.id] = 1; }); s.on('upd', e => { if (e.v.boss && e.v.phase > 1) w.__phase.push([e.id, e.v.phase]); }); });
  }
  /** 渲染开关；关掉时仍走一遍空场景，换世界的墨幕才会照常推进 */
  async draw(on) { await this.ev(on => { const e = window.__app.engine; e.__render ??= e.render; e.render = on ? e.__render : dt => { e.scene.visible = false; e.__render(dt); e.scene.visible = true; }; }, on); this.on = on; }
  frames(n) { return this.ev(n => new Promise(r => { const f = () => n-- > 0 ? requestAnimationFrame(f) : r(); f(); }), n); }
  /** 截图。不画场景时：当场画一帧拷成图片垫在界面下面再截，免得为一张图让整局掉到每秒一帧 */
  async shot(n, o = {}) {
    if (this.on) { await this.frames(o.frames ?? 3); return super.shot(n); }
    await this.ev(async () => { const e = window.__app.engine, c = e.renderer.domElement; e.__render(1 / 60); const u = c.toDataURL('image/jpeg', 0.92), i = document.getElementById('__shot') ?? document.createElement('img'); i.id = '__shot'; i.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;pointer-events:none'; i.src = u; await i.decode(); c.after(i); }); try { return await super.shot(n); } finally { await this.ev(() => document.getElementById('__shot')?.remove()); }
  }
  /** 等到身处某界（或 realm:xxx）且画面就绪 */
  async arrive(key, ms = 40000) { await this.until(k => { const a = window.__app, s = a.store; return !!s.info && s.info.key.startsWith(k) && !!s.vit.value && !s.loading.value && !a.world.loading; }, key, ms, `进入 ${key}`); await sleep(300); }
  /** 直接发一条玩家指令（只用于备场与善后，不代替要验证的操作） */
  send(cmd) { return this.ev(c => window.__app.send(c), cmd); }
  toasts() { return this.ev(() => window.__toasts); }
  async sawToast(t, ms = 5000) { return this.until(t => window.__toasts.some(x => x.includes(t)), t, ms); }
  perf() { return this.ev(() => { const a = window.__app, i = a.engine.renderer.info; return { fps: +a.fps.toFixed(1), calls: i.render.calls, tris: i.render.triangles, geo: i.memory.geometries, tex: i.memory.textures, prog: i.programs.length, ents: a.store.ents.size }; }); }
  /** 对某个目标的战果：mine 我打中几下，all 连同随行一共几下，n 总伤害，died 是否真的被打倒 */
  score(id) { return this.ev(id => ({ mine: 0, all: 0, n: 0, ...window.__hits[id], died: !!window.__died[id] }), id); }
  one(id) { return this.near({ id, r: 400 }).then(l => l[0]); }
  /** 当前世界的地标 */
  pois(kind) { return this.ev(k => window.__app.store.info.terrain.pois.filter(p => !k || p.kind === k).map(p => ({ kind: p.kind, id: p.id, x: p.x, y: p.y, z: p.z, r: p.r })), kind); }

  /** 按住 W 沿寻得的路走到 (x,z) 附近；走不到返回 false。o: { r 停步距离, ms, run, until 途中条件(每步查一次) } */
  async go(x, z, o = {}) {
    const stop = o.r ?? 1.6, end = Date.now() + (o.ms ?? 60000); let last = null, stuck = 0, path = null, i = 0, tries = 0, void_ = 0; await this.grab();
    try {
      while (Date.now() < end) {
        const s = await this.me(), d = Math.hypot(x - s.x, z - s.z); if (d <= stop) return true; if (s.down || s.hp <= 0) throw new Error('途中倒下'); if (o.until && await o.until(s)) return false; /* 先问该不该停，再收挡路的界面：不然秘境结算页一弹出就被自己按 Esc 关掉了 */ if (s.panel) { await this.up(); await this.key('Escape'); await sleep(200); await this.grab(); continue; }
        if (!path || i >= path.length) { path = await this.ev(([x, z, r]) => window.__nav.path(window.__app.store, x, z, r), [x, z, stop]); i = 0; if (!path.length) { if (d < stop + 2) return true; if (++void_ > 6) return false; await this.up('KeyW', 'ShiftLeft'); if (void_ > 2) { const k = void_ % 2 ? 'KeyS' : 'KeyA'; await this.down(k); await sleep(250); await this.up(k); } await sleep(450); path = null; continue; }   /* 人在半空或刚好挤在构件边上时算不出路：等落地、挪一步再算 */ if (++tries > 12) return false; }
        while (i < path.length - 1 && Math.hypot(path[i][0] - s.x, path[i][1] - s.z) < 1) i++;
        const w = path[i], wd = Math.hypot(w[0] - s.x, w[1] - s.z); if (i === path.length - 1 && wd < 0.6) { path = null; continue; }
        const dy = wrap(Math.atan2(w[0] - s.x, w[1] - s.z) - s.yaw), q = rad(s.fov); await this.look(-dy / q, (0.3 - s.pitch) / q * 0.5); if (Math.abs(dy) > 1) await this.up('ShiftLeft', 'KeyW'); else { await this.down('KeyW'); if (d > 8 && wd > 2 && o.run !== false && s.st > 20) await this.down('ShiftLeft'); else if (s.st < 8 || d < 5) await this.up('ShiftLeft'); }
        last ??= { x: s.x, z: s.z, t: Date.now() }; if (Date.now() - last.t > 900) { if (process.env.E2E_VERBOSE) this.say(`${s.x.toFixed(1)},${s.z.toFixed(1)} 余 ${d.toFixed(0)} 路点 ${i}/${path.length} ${w} 俯仰 ${s.pitch.toFixed(2)} 帧 ${s.fps} 卡 ${stuck}`); if (Math.hypot(last.x - s.x, last.z - s.z) < 0.5) { stuck++; await this.key('Space', 80); if (stuck % 2 === 0) { const side = stuck % 4 ? 'KeyA' : 'KeyD'; await this.down(side); await sleep(320); await this.up(side); path = null; } if (stuck > 10) return false; } else stuck = Math.max(0, stuck - 1); last = { x: s.x, z: s.z, t: Date.now() }; }
        await sleep(45);
      }
      return false;
    } finally { await this.up('KeyW', 'ShiftLeft'); }
  }
  /** 走近实体并对准，直到交互提示指着它；press 时按 F */
  async use(id, o = {}) {
    const e0 = await this.one(id); if (!e0) throw new Error('目标不见了'); await this.go(e0.x, e0.z, { r: o.r ?? 2.2, ms: o.ms ?? 60000 }); const on = () => this.ev(id => window.__app.ctl.hud.focus.value?.id === id, id);
    for (let k = 0; k < 16 && !(await on()); k++) { const e = await this.one(id); if (!e) throw new Error('目标不见了'); await this.face(e.x, e.z, e.y + 0.4); if (k > 1) { await this.down('KeyW'); await sleep(k > 7 ? 240 : 120); await this.up('KeyW'); } if (k % 5 === 4) { const side = k % 2 ? 'KeyA' : 'KeyD'; await this.down(side); await sleep(260); await this.up(side); } await sleep(160); }
    if (!(await on())) { const f = await this.me(); throw new Error(`没能对准 ${e0.def ?? e0.sp ?? e0.k}（相距 ${(await this.one(id))?.d.toFixed(1)}），焦点是 ${f.focus?.label ?? '无'}`); } if (o.press !== false) await this.key('KeyF');
  }
  /** 边走边打：按住左键，轮流放幻技。返回 done | dead | gone | timeout */
  async fight(id, o = {}) {
    const end = Date.now() + (o.ms ?? 60000), keys = o.keys ?? ['right', 'KeyE', 'KeyR', 'KeyQ', 'KeyZ']; let lmb = false, k = 0, far = 0; const hold = async on => { if (on !== lmb) { await this.p.mouse[on ? 'down' : 'up'](); lmb = on; } }; await this.grab();
    try {
      while (Date.now() < end) {
        const s = await this.me(), e = await this.one(id); if (s.down || s.hp <= 0) return 'dead'; if (!e) return (await this.score(id)).died ? 'done' : 'gone'; if (e.hpr <= 0 || (o.done && await o.done(e, s))) return 'done'; if (s.panel) { if (process.env.E2E_VERBOSE) this.say('界面', s.panel); await hold(false); await this.up(); await this.key('Escape'); await sleep(150); await this.grab(); continue; }
        if (e.d > 14) { if (process.env.E2E_VERBOSE) this.say('追', e.d.toFixed(0), s.x.toFixed(0), s.z.toFixed(0)); await hold(false); await this.up('KeyW'); if (++far > 14) return 'gone'; await this.go(e.x, e.z, { r: 7, ms: 6000 }); continue; }
        const q = rad(s.fov), dy = wrap(Math.atan2(e.x - s.x, e.z - s.z) - s.yaw); await this.look(-dy / q, ((o.pitch ?? 0.3) - s.pitch) / q); if (e.d > (o.reach ?? 2.4)) await this.down('KeyW'); else await this.up('KeyW'); await hold(true);
        if ((o.morph ?? (!o.stopAt && keys.includes('right'))) && await this.ev(() => !!document.querySelector('.core.full,.core.art.charged'))) await this.key('KeyV', 40);
        if (++k % 5 === 0) { const c = keys[(k / 5 | 0) % keys.length]; if (c === 'right') await this.p.mouse.click(this.mx, this.my, { button: 'right' }); else if (c) await this.key(c, 40); } await sleep(80);
      }
      return 'timeout';
    } finally { await hold(false); await this.up(); }
  }
}
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a)), rad = fov => 0.0024 * Math.min(1.2, Math.max(0.5, fov / 62));

/** 起服务与浏览器并开一页。返回 { g, b, url, close } */
export async function start(o = {}) { const s = await serve(o.dir ?? dist()), b = await launch(), close = async () => { await b.close().catch(() => {}); s.close(); }; const g = await open(b, s.url, { cls: Rover, ...o }); return { g, b, url: s.url, close }; }
