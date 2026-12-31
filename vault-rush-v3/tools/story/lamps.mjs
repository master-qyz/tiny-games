// 灯会的剧本：十盏灯逐盏真进场、真结账，刚好够亮、差一点不亮；没成降档；灯会放完戴上金帽兜；半道关网页接着演；连环劫还能玩。
// 跑法：node tools/bot-story.mjs lamps --v（单写 lamp-all / lamp-dim / lamp-fest / lamp-chain）。lamp-all 一次跑不完就分段：--from=1 --seeds=5，再 --from=6 --seeds=5
// 搬货、投篮、扑空各有自己的机器人测过，这里直接把那几样的账记到场景里（事件照真的发），看从上车那一刻往后的整条路
const SAVE = async (n) => {
  const V = globalThis.__vr, [{ SOON }, { fresh }, { ended }, { lampRun }, { LAMPS, lampGoal }, { GEAR }, B, chain, { ensure }, { KEY }] = await Promise.all(['/src/data/ready.js', '/src/game/fresh.js', '/tools/pages/lamps.js', '/src/game/story.js', '/src/data/lamps.js', '/src/data/gear.js', '/src/street/lampbook.js', '/src/game/chain.js', '/src/game/night.js', '/src/game/save.js'].map((f) => import(f)));
  globalThis.__soon ||= [...SOON]; SOON.clear(); const d = ended(n)(fresh(7)); d.special.done.mansion = 2; delete d.seen['lamp:all']; delete d.story.lampDim.fly; d.look.hood = 'red'; d.look.gift = 2; for (const k in d.gear) d.gear[k] = GEAR[k]?.max || d.gear[k]; V.state.load(d); V.state._swap(V.state.d); /* 盘上也换成这一份，不然下一次并盘又变回上一个剧本的 */
  const wait = async (f, k = 6000) => { for (let i = 0; i < k && !f(); i++) { V.step(1 / 30); if (i % 10 === 0) await new Promise((r) => setTimeout(r, 0)); } return !!f(); };
  /** 把这盏灯要的账记到场景里。ok 刚好够；不然差一点 */
  const feed = (S, id, ok) => {
    const dim = V.state.d.story.lampDim[id] || 0, g = lampGoal(id, dim), T = S.mods.list.find((m) => m.id === 'finale/tally'), run = S.run, load = (type, o = {}, v = 0) => { const it = S.take.make(type, { kind: type, room: null, x: 0, z: 0 }), r = S.van.load(it, { by: 'me', ...o }); if (!r) throw new Error(`${type} 装不上车`); if (v) S.van.reprice(r.c, v); return r; }, n = ok ? g : g - 1;
    ({ fly: () => { for (let i = 0; i < n; i++) load('cash', { hoop: true }); }, high: () => { const its = Array.from({ length: n }, () => S.take.make('gold', { kind: 'gold', room: null, x: 0, z: 0 })), was = S.player.held; S.bus.emit('tower:start', {}); S.player.held = { kind: 'stack', bars: its.map((it) => ({ it })) }; T.C.tick(.05); S.player.held = was; for (const it of its) if (!S.van.load(it, { by: 'me' })) throw new Error('金条装不上车'); }, loud: () => { for (let i = 0; i < n; i++) S.bus.emit('noise', { kind: 'hammer', lv: 3, sec: 0, raw: 0, x: 0, z: 0 }); load('trophy'); },
      risk: () => { run.dodges = n; load('cash'); }, hush: () => { run.decoy = 1; load('trophy'); for (let i = 0; i < (ok ? g : g + 1); i++) S.bus.emit('noise', { kind: 'spotted', lv: 2, sec: 0, raw: 0, x: 0, z: 0 }); }, fine: () => { for (let i = 0; i < 12; i++) load('jewel', {}, run.par / run.mult * g * (ok ? 1.002 : .98) / 12); }, heavy: () => { for (let i = 0; i < n; i++) load('piano'); load('cash'); },
      crew: () => { for (let i = 0; i < n; i++) load('cash', { by: i & 1 ? 'crew:bear' : 'crew:rabbit' }); }, casino: () => { S.mods.list.find((m) => m.id === 'place/casino').list.slice(0, n).forEach((q) => { q.o.fed = 1; }); load('token', {}, 900); /* 金虎币值多少由老虎定，这里写个数 */ }, mansion: () => { load('nest5'); for (let i = 0; i < (ok ? g : g + 1); i++) S.bus.emit('butler:saw', { n: i + 1 }); } })[id](); return T;
  };
  /** 手上有的：装备、搬回家的老物件、店、口袋里那几样。广场上的摆设另外比（回街时可能多出新的，只查没少） */
  const own = (d) => JSON.stringify([d.gear, Object.keys(d.relics.home).sort(), d.street.shops, d.kit.sets.map((k) => k && [k.items, k.crew]), Object.keys(d.lamps)]);
  globalThis.__lp = {
    wait, LAMPS, disk: () => { try { return JSON.parse(localStorage[KEY]); } catch { return null; } },
    /** 去点这盏灯，把账做成刚好够或差一点，开走，逃回街上 */
    night: async (id, ok, { how = 'ok' } = {}) => {
      const d0 = V.state.d, was = { cash: d0.cash, have: own(d0), plaza: Object.keys(d0.street.plaza) }, c = B.lampCard(d0, id); V.startRun(lampRun(d0, id)); await wait(() => V.name === 'heist' && !V.switching); const S = V.cur, r = S.run; await wait(() => S.phase === 'play', 60);
      const T = feed(S, id, ok); T._show(); const chip = T.told, state = T.state().ok; if (how === 'bust') { r.busted = true; S.mods.call('leave', false); r.how = 'busted'; } else { S.leave('door'); r.escaped = true; } r.roadSecs = 60; r.used ||= 30; V.home(r); await wait(() => V.name === 'street' && !V.switching); const d = V.state.d, now = own(d);
      return { id, place: r.place.id, tier: r.plan.tier, seed: r.seed, sign: c.state, chip, state, lit: !!d.lamps[id], dim: d.story.lampDim[id] || 0, got: d.cash - was.cash, same: now === was.have && was.plaza.every((k) => d.street.plaza[k]), diff: now === was.have ? '' : was.have + ' → ' + now, tally: r.tally, disk: __lp.disk()?.story?.lampDim?.[id] || 0, notes: V.cur.home?.notes?.map((x) => x.id) };
    },
    /** 看完小票，站到街上：演出一段段记下来，skip 真就每段都跳 */
    settle: async ({ skip = false, stop = null } = {}) => { const S = V.cur, seen = []; for (let i = 0; i < 6000 && S.mode !== 'free'; i++) { V.step(1 / 30); if (i % 10 === 0) await new Promise((r) => setTimeout(r, 0)); if (S.ticket) { document.querySelector('.r-foot [data-focus=back], .result [data-focus=back]')?.click(); if (S.ticket && i % 6 === 0) S.ticket.skip?.(); } const id = S.runner.id; if (id && seen.at(-1) !== id) seen.push(id); if (stop && id === stop.id && S.runner.now?.x.t >= stop.t) break; if (id === 'outro') { if (S.runner.now.x.t > 1) document.querySelector('.lp-end .btn')?.click(); } else if (skip && id) S.runner.skip(); } return seen; },
    chainOk: () => { const d = V.state.d; return chain.canStart(d, { plan: {}, ok: true, place: { kind: 'bank', id: 'corner' } }); }, cards: () => ensure(V.state.d).map((c) => c.place),
  }; await V.go('street', { mode: 'free' }); return true;
};
const SHUT = async () => { const { SOON } = await import('/src/data/ready.js'); for (const k of globalThis.__soon || []) SOON.add(k); };
const guard = (n, fn) => async (c) => { await c.page.evaluate(SAVE, n); try { await fn(c); } finally { await c.page.evaluate(SHUT); } };
const night = (c, id, ok, o = {}) => c.page.evaluate(([id, ok, o]) => globalThis.__lp.night(id, ok, o), [id, ok, o]);
const TEN = ['fly', 'high', 'loud', 'risk', 'hush', 'fine', 'heavy', 'crew', 'casino', 'mansion'];

export default [
  {
    id: 'lamp-all', run: guard(0, async (c) => { // 逐盏：差一点不亮、降一档、钱照拿；接着刚好够这一档的数，亮
      const from = +(c.args.from || 1) - 1, n = +(c.args.seeds || 10); for (const id of TEN.slice(from, from + n)) {
        const a = await night(c, id, false), b = await night(c, id, true); c.say(`${id} ${a.place}·${a.tier}：差一点「${a.chip}」${JSON.stringify(a.tally)}；够了「${b.chip}」`);
        if (a.diff) c.say(a.diff); c.ok(!a.lit && a.dim === 1 && a.state !== true && a.got > 0 && a.same, `${id} 差一点：没亮，降到第 ${a.dim} 档，钱 +${Math.round(a.got)}，家当没少`); c.ok(b.lit && b.dim === 0 && b.state === true && a.seed === b.seed && a.place === b.place, `${id} 刚好够：亮了，两晚的地点和地图一样`);
      }
    }),
  },
  {
    id: 'lamp-dim', draw: true, run: guard(3, async (c) => { // 连着没成：1、2、2；被抓那晚也一样；盘上记着
      const got = []; for (const o of [{}, { how: 'bust' }, {}]) { const r = await night(c, 'crew', false, o); got.push(r); } c.ok(got.map((r) => r.dim).join() === '1,2,2', `降档 ${got.map((r) => r.dim).join('、')}，最多两档`); c.ok(got.every((r) => r.same && r.got >= 0), '三晚都没少东西、没倒扣钱'); c.ok(got.every((r) => r.disk === r.dim), `盘上记着 ${got.map((r) => r.disk).join('、')}`);
      const seen = await c.page.evaluate(() => globalThis.__lp.settle({ stop: { id: 'lampmiss', t: 2 } })); c.ok(seen.at(-1) === 'lampmiss', `回街先看一眼布告栏，说下次要几个：${seen.join(' ')}`); await c.shot('miss-2s');
      const w = await night(c, 'crew', true); c.ok(w.lit, `降到第二档以后做到「${w.chip}」，亮了`);
    }),
  },
  {
    id: 'lamp-fest', draw: true, run: guard(9, async (c) => { // 点亮第十盏：挂灯 → 灯会 → 最后那屏字 → 金帽兜；放到一半重进，从头放
      const r = await night(c, 'mansion', true); c.ok(r.lit && r.notes?.includes('mansion'), '第十盏亮了，回街有一段要演'); const half = await c.page.evaluate(() => globalThis.__lp.settle({ stop: { id: 'lanterns', t: 9 } })); c.say('一段段：' + half.join(' ')); c.ok(half.includes('lamplit') && half.at(-1) === 'lanterns', '先挂灯，再放灯会'); await c.shot('fest-9s');
      const back = await c.page.evaluate(async () => { // 当成演到一半关了网页：拿那一刻盘上的存档重新进街
        const V = globalThis.__vr, keep = JSON.stringify(globalThis.__lp.disk()), seen = !!JSON.parse(keep).seen['lamp:all']; await V.go('street', { mode: 'title' }); V.state.load(JSON.parse(keep)); V.state._swap(V.state.d); V.cur.feted = 0; await V.go('street', { mode: 'free' }); return { seen, list: await globalThis.__lp.settle() }; }); c.ok(!back.seen && back.list.includes('lanterns') && back.list.includes('outro'), `放到一半走了，回来从头放：${back.list.join(' ')}`);
      const end = await c.look((S) => ({ mode: S.mode, page: S.page, hood: __vr.state.d.look.hood, seen: __vr.state.d.seen['lamp:all'], left: !!S.street.getObjectByName('fest'), end: !!document.querySelector('.lp-end'), lit: S.town.plan.lit?.length })); c.ok(end.mode === 'free' && end.page && end.hood === 'gold' && end.seen === 1 && !end.left && !end.end, `回到街上能接着逛：${JSON.stringify(end)}`); c.ok(end.lit === 10, `十盏挂在街上（${end.lit}）`);
      const no = await c.page.evaluate(async () => { const V = globalThis.__vr; await V.go('street', { mode: 'free' }); await globalThis.__lp.wait(() => false, 60); return V.cur.runner.id; }); c.ok(!no, '第二次进街不再放');
    }),
  },
  {
    id: 'lamp-chain', run: guard(10, async (c) => { // 结局以后：今晚卡照抽、连环劫照旧、布告栏翻得开、从那里能出发
      const r = await c.page.evaluate(async () => { const V = globalThis.__vr, d = V.state.d; await globalThis.__lp.settle({ skip: true }); delete d.lamps.casino; /* 先把灯会放过去 */ return { chain: globalThis.__lp.chainOk(), cards: globalThis.__lp.cards() }; }); c.ok(r.chain && r.cards.length >= 2 && new Set(r.cards).size === r.cards.length, `连环劫还能接着打，今晚有 ${r.cards.join('、')}`);
      const g = await c.page.evaluate(async () => { const V = globalThis.__vr, S = V.cur; S.go('board'); await globalThis.__lp.wait(() => document.querySelector('[data-focus=board-fest], .modal.lamps'), 30); document.querySelector('[data-focus=board-fest]')?.click(); /* 战书开了以后，布告栏先问看哪张 */ await globalThis.__lp.wait(() => document.querySelector('.modal.lamps'), 30); const at = document.querySelector('.modal.lamps .lp-lamp.sel')?.dataset.focus, b = document.querySelector('.modal.lamps [data-focus=lamp-go]'); b?.click(); await globalThis.__lp.wait(() => V.name === 'heist' && !V.switching, 1500); return { at, name: V.name, lamp: V.cur.run?.plan?.lamp, place: V.cur.run?.place.id }; }); c.ok(g.at === 'lamp-casino' && g.name === 'heist' && g.lamp === 'casino' && g.place === 'casino', `布告栏翻开停在能去的那盏，一按就出发：${JSON.stringify(g)}`);
    }),
  },
];
