// 界面实测：在正式游戏里把每个面板真的用一遍，鼠标、手指、键盘、手柄四种手各一遍，按完就去看存档和画面变没变。
//   node tools/play.mjs ui4 --do=audit --s=1180x820,844x390          量每屏：出界、截字、热区、小字、互相压、键盘走不到、残留中文
//   --do=hud 看面板以外的：对话、航行、抛竿、搏鱼、字幕、起鱼卡、断线卡（ui4-hud.mjs）
//   node tools/play.mjs ui4 --do=act --how=mouse,touch,keys,pad --s=… --p=chart,quest   按一遍并核对结果
//   --shots=1 每屏留图到 --out；--lang=xx、--set=font:2;calm:1 看长文字、大字号、减少动态、左手
// 面板的家底在 ui4-kit.mjs，流程断言在 ui4-act.mjs。
import { stock, helpers, pages } from './ui4-kit.mjs';
import { flows } from './ui4-act.mjs';
import { hud } from './ui4-hud.mjs';

export default async (api) => {
  const { ev, opt, page, log } = api, bad = []; opt.plain = '1'; await stock(api); await ev(helpers); if (/^(zh|ja)/.test(opt.lang ?? '')) await ev(() => { __U.zhOk = true; });
  const cdp = await page.context().newCDPSession(page), base = await ev(() => JSON.parse(JSON.stringify(__game.ui.settings))), names = ['do', 's', 'how', 'p', 'set', 'tag'];
  // --plan="act/844x390/touch,pad+audit/1180x820///font:2/big"：一次载入排几趟，字段次序 do/s/how/p/set/tag，省得每趟重新等两分钟载入
  for (const o of opt.plan ? opt.plan.split('+').map((x) => ({ ...opt, ...Object.fromEntries(x.split('/').map((v, i) => [names[i], v || undefined])) })) : [opt]) await round({ ...api, opt: o }, cdp, base, bad);
  if (bad.length) log('合计', bad.reduce((m, x) => ({ ...m, [x[2]]: (m[x[2]] ?? 0) + x[3] }), {}));
  await ev(() => __H.quiet());
};
async function round(api, cdp, base, bad) {
  const { ev, step, shot, log, calm, opt, expect, page } = api, turn = async () => { const h = (v) => ev((v) => { document.documentElement.style.display = v; }, v); await h('none'); await api.turn(); await h(''); }; /* 让位等着的时候别让弦和动画还在烧处理器 */
  const doing = (opt.do ?? 'audit').split(','), sizes = (opt.s ?? '1180x820,1440x900,960x540,844x390').split(','), only = opt.p?.split(',');
  const set = { ...base, ...Object.fromEntries((opt.set ?? '').split(';').filter(Boolean).map((x) => { const [k, v] = x.split(':'); return [k, v === 'true' || v === 'false' ? v === 'true' : Number.isFinite(+v) && v !== '' ? (['calm', 'lefty', 'slow', 'shapes'].includes(k) ? !!+v : +v) : v]; })) };
  for (const size of sizes) {
    const [w, h] = size.split('x').map(Number); await page.setViewportSize({ width: w, height: h });
    if (doing.includes('audit')) for (const kind of (opt.kind ?? (w <= 1180 ? 'touch' : 'mouse')).split(',')) {
      await ev(([k, set]) => { __U.kind(k); __U.put(set); }, [kind, set]); await step(0.3, { small: false, dt: 0.1 }); await calm();
      for (const [name, p, arg, tab, prep] of pages) {
        if (only && !only.some((o) => name === o || name.startsWith(o + '-'))) continue; await turn();
        const r = await ev(([p, arg, tab, prep]) => __U.open(p, arg, tab, prep), [p, arg, tab, prep]); if (!expect(!r, `${name} 打得开 ${r}`)) continue;
        await step(0.4); await page.waitForTimeout(320); if (opt.sub) { await ev((l) => { __U.zhOk = true; __U.sub(l); }, opt.sub); await page.waitForTimeout(200); } const o = await ev(() => __U.audit()); if (opt.shots) await shot(`${size}-${name}${opt.tag ? '-' + opt.tag : ''}`, 1);
        for (const [k, l] of Object.entries(o)) if (l.length) { bad.push([size, name, k, l.length]); log(`${size} ${name} ${k}`, l); }
      }
      await ev(() => __H.quiet());
    }
    if (doing.includes('hud')) { const kind = opt.kind ?? (w <= 1180 ? 'touch' : 'mouse'), tag = opt.tag ? '-' + opt.tag : ''; await turn(); await ev(([k, set]) => { __U.kind(k); __U.put(set); }, [kind, set]); try { await hud(api, { size, kind, tag, note: (name, o) => { for (const [k, l] of Object.entries(o)) if (l.length) { bad.push([size, name, k, l.length]); log(`${size} ${name} ${k}`, l); } } }); } catch (e) { expect(false, `${size} hud 走完：${String(e.stack ?? e).slice(0, 400)}`); await ev(() => __H.quiet()); } }
    if (doing.includes('act')) for (const how of (opt.how ?? 'mouse,touch,keys,pad').split(',')) {
      const kit = hand({ ...api, cdp, how, size, w, h }); await ev(([k, set, nav]) => { __U.nav = nav; __U.kind(k); __U.put(set); }, [how === 'touch' ? 'touch' : 'mouse', set, how === 'keys' || how === 'pad']); await step(0.3); await calm();
      for (const [name, f] of Object.entries(flows)) {
        if (only && !only.includes(name)) continue; await turn(); const t0 = Date.now(); kit.name = `${size} ${how} ${name}`;
        try { await ev(() => { __H.quiet(); __U.reset(); }); await calm(); await f(kit); } catch (e) { expect(false, `${kit.name} 走完：${String(e.stack ?? e).split('\n').slice(0, 4).join(' | ')}`); if (opt.shots) await shot(`fail-${size}-${how}-${name}`, 1); }
        if (g_errors(api).length) expect(false, `${kit.name} 控制台：${api.g.errors.splice(0).join(' / ').slice(0, 600)}`); log(`${kit.name} ${kit.ok}/${kit.n} ${((Date.now() - t0) / 1000).toFixed(0)}s`); kit.ok = kit.n = 0;
      }
    }
  }
  await ev(() => __H.quiet());
}
const g_errors = (api) => api.g.errors;

/** 一只手：同一句 press('buy')，四种设备各有各的按法。按之前先问这一点上面是不是真的是它，盖住了就记一笔 */
function hand(api) {
  const { ev, step, page, cdp, how, expect } = api, wait = (n) => page.waitForTimeout(n);
  const touch = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y], i) => ({ x, y, id: i, radiusX: 8, radiusY: 8 })) });
  const pad = async (i, on = true) => { await ev(([i, on]) => __U.pad(i, on), [i, on]); await step(0.05); };
  const BTN = { ArrowUp: 12, ArrowDown: 13, ArrowLeft: 14, ArrowRight: 15, Enter: 0, Escape: 1, KeyQ: 4, KeyE: 5, KeyX: 2, KeyY: 3 };
  const K = {
    ...api, name: '', n: 0, ok: 0, wait,
    say(ok, what) { K.n++; if (ok) K.ok++; else expect(false, `${K.name} ${what}`); return !!ok; },
    async key(code) { if (how === 'pad' && code in BTN) { await pad(BTN[code], true); await pad(BTN[code], false); } else { await page.keyboard.press(code); await step(0.05); } },
    async tapXY(x, y) { if (how === 'touch') { await touch('touchStart', [[x, y]]); await wait(30); await touch('touchEnd', []); } else { await page.mouse.move(x, y); await page.mouse.down(); await wait(20); await page.mouse.up(); } await step(0.1); await wait(60); },
    /** 按 data-f 按一个钮。键盘与手柄沿方向键一步步走过去再确认 */
    async press(f, { hold = 0, opt: soft = false } = {}) {
      let s = await ev((f) => __U.spot(f), f); for (let i = 0; !s && !soft && i < 10; i++) { await wait(120); s = await ev((f) => __U.spot(f), f); } /* 机器忙的时候进场动画还停在透明的第一帧 */ if (!s) { if (!soft) K.say(false, `找不到「${f}」：${(await ev(() => __U.ids())).slice(0, 40).join(' ')}`); return false; }
      if (how === 'keys' || how === 'pad') {
        for (let i = 0; i < 60; i++) { const n = await ev((f) => __U.toward(f), f); if (n === '') break; if (!n) { K.say(false, `方向键走不到「${f}」`); return false; } await K.key(n); }
        if ((await ev((f) => __U.toward(f), f)) !== '') { K.say(false, `方向键没走到「${f}」`); return false; }
        await K.key('Enter'); if (hold) { await wait(140); await step(0.1); await K.key('Enter'); }
      } else {
        if (!s.hit) { K.say(false, `「${f}」被 ${s.who} 盖住`); return false; }
        if (hold) { if (how === 'touch') { await touch('touchStart', [[s.x, s.y]]); } else { await page.mouse.move(s.x, s.y); await page.mouse.down(); } for (let t = 0; t < hold; t += 0.1) { await wait(100); await step(0.1); } if (how === 'touch') await touch('touchEnd', []); else await page.mouse.up(); }
        else await K.tapXY(s.x, s.y);
      }
      await step(0.15); await wait(90); return true;
    },
    /** 拖：从一点拖到另一点 */
    async drag(a, b, n = 8) {
      const at = (i) => [a[0] + ((b[0] - a[0]) * i) / n, a[1] + ((b[1] - a[1]) * i) / n];
      if (how === 'touch') { await touch('touchStart', [a]); for (let i = 1; i <= n; i++) { await touch('touchMove', [at(i)]); await wait(8); } await touch('touchEnd', []); } else { await page.mouse.move(...a); await page.mouse.down(); for (let i = 1; i <= n; i++) await page.mouse.move(...at(i)); await page.mouse.up(); }
      await step(0.1); await wait(60);
    },
    async pinch(c, r0, r1, n = 8) { const two = (r) => [[c[0] - r, c[1]], [c[0] + r, c[1]]]; await touch('touchStart', two(r0)); for (let i = 1; i <= n; i++) { await touch('touchMove', two(r0 + ((r1 - r0) * i) / n)); await wait(8); } await touch('touchEnd', []); await step(0.1); await wait(60); },
    async back() { if (how === 'keys' || how === 'pad') { await K.key('Escape'); await wait(60); } else await K.press('back'); await step(0.1); await wait(200); },
    open: async (p, arg, tab) => { const r = await ev(([p, arg, tab]) => __U.open(p, arg, tab), [p, arg, tab]); K.say(!r, `打开 ${p} ${r}`); await step(0.2); await wait(260); },
    has: (f) => ev((f) => !!__U.el(f), f), top: () => ev(() => __U.top()?.dataset?.panel ?? (__U.top()?.className || '')), S: (f, a) => ev(f, a),
    acts: () => ev(() => __U.acts.splice(0)), toasts: () => ev(() => __U.toasts.splice(0)),
  };
  return K;
}
