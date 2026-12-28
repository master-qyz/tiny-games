// 头版和街坊反应：连着回十次街，每次都要有报纸、都和上次不一样；跳过、减少动态效果也照样登、照样钉上布告栏。
//   node tools/bot-story.mjs news --v          不画，只看对不对
//   node tools/bot-story.mjs news-ten --shots=目录 [--lang=en] [--view=ip13]   十单逐单截图：报纸一张、街坊演的那一刻一张、街一张
const HELP = () => {
  const V = globalThis.__vr, q = (globalThis.__n = {}); const nap = () => new Promise((ok) => setTimeout(ok, 0)); q.nap = nap;
  q.start = async (tier = 2) => { const { demo } = await import('/tools/pages/street.js'), { fresh } = await import('/src/game/fresh.js'), { SOON } = await import('/src/data/ready.js'); for (const k of [...SOON]) if (/^(shop|plaza|kit|relic):/.test(k)) SOON.delete(k); const d = fresh(3); demo(d); d.street.tier = tier; d.street.news = []; d.street.once = ['first', 'home']; d.street.show = []; V.state.load(d); q.no = d.stat.runs; };
  /** 打完一单回街。o 盖在摘要上 */
  q.back = async (o = {}) => { const d = V.state.d; d.stat.runs = ++q.no; const snap = (d.street.snap = { ...d.street.snap, no: q.no, seed: q.no * 7919, ok: true, busted: false, quit: false, empty: false, roadBust: false, best: false, rich: 1.1, fell: 0, dive: false, swish: 0, downs: 0, loud: true, smashed: 0, heavy: 0, stars: 2, ...o }); d.street.show = []; await V.go('street', { mode: 'home', sum: { snap, ok: snap.ok, cash: { before: d.cash, after: d.cash } } }); return V.cur; };
  /** 一帧一帧走，直到 f(S) 为真。→ 走了几秒，没等到是 -1 */
  q.till = async (f, max = 40, dt = 1 / 30) => { for (let t = 0; t < max; t += dt) { if (f(V.cur)) return +t.toFixed(2); V.step(dt); await nap(); } return -1; };
  /** 小票收掉 */
  q.pay = async () => { await q.till((S) => S.ticket || S.runner.id === 'news' || S.mode === 'free', 12); if (V.cur.ticket) V.cur._settled({}); };
};
const JOBS = [{ fell: 9 }, { dive: true }, { swish: 6 }, { downs: 3, loud: true }, { loud: false }, { smashed: 4 }, { ok: false, busted: true }, { heavy: 4, rich: 1.7 }, { rich: 2.4, best: true }, { empty: true, ok: false, gross: 0, total: 0, net: 0, pieces: 0, lines: [] }];

export default [
  {
    id: 'news-ten', async run(c) {
      await c.page.evaluate(HELP); await c.page.evaluate(() => globalThis.__n.start(2)); const seen = [];
      for (const [i, o] of JOBS.entries()) {
        const r = await c.page.evaluate(async (o) => { const V = globalThis.__vr, q = globalThis.__n, S = await q.back(o); await q.pay(); const t = await q.till(() => document.querySelector('.np canvas'), 12); await q.till(() => (S.runner.now?.x.t || 0) > 2.4, 4); const at = S.runner.now?.x.t; return { t, at, id: S.home?.news?.id, reacts: S.home?.reacts, day: V.state.d.street.visit % 12, aria: document.querySelector('.np canvas')?.getAttribute('aria-label') }; }, o);
        await c.shot(`ten-${String(i + 1).padStart(2, '0')}-paper`); c.ok(r.t >= 0, `第 ${i + 1} 单：报纸出来了 ${r.aria}`);
        const k = await c.page.evaluate(async () => { const V = globalThis.__vr, q = globalThis.__n, S = V.cur; await q.till((S) => S.runner.id !== 'news', 8); const has = S.runner.id === 'reacts' || (S.home.reacts || []).length > 0; if (has) { await q.till((S) => S.runner.id === 'reacts' && S.runner.now.x.t > 2.3, 12); } return has ? S.runner.id : ''; }); if (k) await c.shot(`ten-${String(i + 1).padStart(2, '0')}-react`);
        const z = await c.page.evaluate(async () => { const V = globalThis.__vr, q = globalThis.__n, t = await q.till((S) => S.mode === 'free', 40), S = V.cur; S.close(); await q.till(() => false, .8); const d = V.state.d; return { t, last: d.street.news.at(-1)?.id, n: d.street.news.length, day: S.town.plan.visit % 12, left: document.querySelectorAll('.np').length, folk: S.folk.people.filter((p) => !p.loop && !p.gone).map((p) => p.id + p.name + p.x.toFixed(1)).sort().join() }; }); await c.shot(`ten-${String(i + 1).padStart(2, '0')}-street`);
        c.ok(z.t >= 0, `演完能逛，用了 ${z.t} 秒；街坊演：${(r.reacts || []).join('、') || '没有'}；今天第 ${z.day} 样`); c.ok(z.last === r.id && z.left === 0, `登记的就是这张 ${z.last}，屏幕上收干净了`); const p = seen.at(-1); if (p) c.ok(p.id !== r.id && p.day !== z.day, '报纸和街上那样小变化都和上次不同'); if (p) c.ok(p.folk !== z.folk, '街坊站的地方也不全一样'); seen.push({ id: r.id, day: z.day, folk: z.folk });
      } c.ok(new Set(seen.slice(-8).map((x) => x.id)).size === 8, '最近八期没有重样');
    },
  },
  {
    id: 'news-skip', async run(c) {
      await c.page.evaluate(HELP); await c.page.evaluate(() => globalThis.__n.start(3));
      const a = await c.page.evaluate(async () => { const V = globalThis.__vr, q = globalThis.__n, S = await q.back({ fell: 9 }), id = S.home.news.id; await q.till((S) => S.ticket, 12); S._settled({ again: false }); await q.till((S) => S.runner.id === 'news', 3); S.runner.skip(); return { id, last: V.state.d.street.news.at(-1)?.id, left: document.querySelectorAll('.np').length, now: S.runner.id }; }); c.ok(a.id === a.last && !a.left && a.now !== 'news', `点一下就跳过，照样登了：${JSON.stringify(a)}`);
      const b = await c.page.evaluate(async () => { const V = globalThis.__vr, q = globalThis.__n, S = await q.back({ dive: true }), id = S.home.news.id, n = S.street.children.length; await q.till((S) => S.ticket, 12); await q.till(() => false, .3); S._settled({}); await q.till((S) => S.runner.id === 'news', 3); await q.till(() => false, .12); S.runner.skipAll(); await q.till((S) => S.mode === 'free', 4); return { id, last: V.state.d.street.news.at(-1)?.id, more: S.street.children.length - n, mode: S.mode, van: [S.town.van.root.position.x, S.town.van.root.position.z].map((v) => +v.toFixed(2)) }; }); c.ok(b.id === b.last && b.mode === 'free' && b.more <= 0, `一口气全跳：布景没留在街上，车还在原位 ${JSON.stringify(b)}`);
    },
  },
  {
    id: 'news-photos', async run(c) { // 二十种照片都拍得出来；拍完灯、雾、车、人都和拍之前一样；没有新编的着色器
      await c.page.evaluate(HELP); const r = await c.page.evaluate(async () => {
        const V = globalThis.__vr, q = globalThis.__n; await q.start(2); await V.go('street', { mode: 'free' }); const S = V.cur; for (let i = 0; i < 20; i++) V.step(1 / 30); const { darkroom } = await import('/src/street/press.js'), { HEADLINES, SHOTS } = await import('/src/data/headlines.js'), { edition } = await import('/tools/pages/paper.js'), E = { engine: S.engine, scene: S.street, town: S.town, light: S.light, folk: S.folk }, R = S.engine.renderer, out = [];
        const state = () => JSON.stringify([S.light.sun.light.position.toArray(), S.light.sun.light.intensity, S.light.sun.light.color.getHex(), S.light.hemi.intensity, S.street.fog.near, S.street.fog.far, S.town.van.root.position.toArray(), S.town.van.root.rotation.toArray(), S.folk.group.visible, S.street.children.length, S.engine.look.saturation, S.engine.look.dof?.max, S.engine.w, S.engine.h]);
        for (const k of SHOTS) { const e = HEADLINES.find((x) => x.shot === k), was = state(), p0 = R.info.programs?.length || 0, t0 = performance.now(), it = darkroom(E, edition(e.id)); let n = 0, slow = 0, t = t0, x = it.next(); while (!x.done) { const y = performance.now(); slow = Math.max(slow, y - t); t = y; n++; x = it.next(); } const t1 = performance.now(), c = x.value(), g = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let lo = 255, hi = 0; for (let i = 0; i < g.length; i += 401 * 4) { const l = g[i] * .3 + g[i + 1] * .6 + g[i + 2] * .1; lo = Math.min(lo, l); hi = Math.max(hi, l); } out.push({ k, same: was === state(), n, slow: Math.round(slow), snap: Math.round(performance.now() - t1), prog: (R.info.programs?.length || 0) - p0, range: Math.round(hi - lo), w: c.width, h: c.height }); } return out;
      }); for (const x of r) c.say(JSON.stringify(x)); c.ok(r.length === 20 && r.every((x) => x.range > 60), '二十种都拍得出来，不是一片黑也不是一片白'); c.ok(r.every((x) => x.same), '拍完灯、雾、车、人都和之前一样：' + (r.filter((x) => !x.same).map((x) => x.k).join() || '全对')); c.say('多编的着色器：' + r.reduce((a, x) => a + x.prog, 0));
    },
  },
];
