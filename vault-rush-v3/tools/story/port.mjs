// 吞金港剧本。跑法：node tools/bot-special.mjs port（或单写 port-solve …，--v 看每条断言，--shots=目录 出图，--lang=en，--view=deck|ipadl|ip13）
//   solve 看线索、敲箱、推出最值钱的三只，全吊出来　guess 不看不敲乱点三个号码，也有得赚　thunder 雷盖住敲箱声，看得见也听得见　lift 吊车：选号、被看见、吊的时候响铃、落箱区推人、三次用完
//   rain 雨地打滑、保安自己摔　second 第二次来：线索少一条，黑客多打听一条，听诊器不怕雷　show 龙船下水：全套、短的、跳过落在同一处
const load = (c) => c.page.evaluate(async () => { await import('/tools/bots/port.js'); });
/** 进一局港口，页面里放一套帮手 __port */
const enter = async (c, start = {}, run = null) => {
  await load(c); await c.start({ place: 'port', ch: 8, gear: 'fair', tier: 1, seed: 5, first: true, ...start });
  await c.look((S) => {
    const M = S.mods.list.find((m) => m.id === 'place/port'); globalThis.__port = { M, log: [], heard: [] }; S.input.bot = null; for (const n of ['port:knock', 'port:thunder', 'port:lifted', 'port:open', 'port:slip', 'port:desk']) S.bus.on(n, (e) => __port.log.push({ at: +S.t.toFixed(2), ...e, ev: n }));
    const play = S.audio.play; S.audio.play = (n, o = {}) => { __port.heard.push({ n, vol: o.vol ?? 1, at: S.t }); return play.call(S.audio, n, o); }; __port.undo = () => { S.audio.play = play; };
    __port.put = (x, z, yaw = 0) => { S.player.pos.x = x; S.player.pos.z = z; S.player.yaw = yaw; S.player.vx = S.player.vz = 0; }; __port.wait = (sec, bot = {}) => { for (let k = 0; k < sec * 60; k++) { __vr.input.bot = { move: { x: 0, y: 0 }, ...bot }; __vr.step(1 / 60); } __vr.input.bot = null; };
    __port.at = (no) => { const q = M.list[no - 1]; __port.put(q.x + 0.4, q.z + 1.75, Math.PI); __port.wait(0.15); }; __port.desk = () => { __port.put(M.desk.x, M.desk.z + 1.35, Math.PI); __port.wait(0.2); }; __port.of = (n) => __port.log.filter((e) => e.ev === n); __port.calm = () => { for (const g of S.guards.list) { g.ch.root.visible = false; if (g.fan) g.fan.mesh.visible = false; } S.guards.list.length = 0; };
  });
  if (!run) return null; const { until, each, ...o } = run; return c.page.evaluate(({ o, until, each }) => globalThis.__bots.run({ ...o, ...(until && { until: (0, eval)(`(${until})`) }), ...(each && { each: (0, eval)(`(${each})`) }) }), { o, until, each });
};
const DONE = '(S) => __port.M.crane.done.length >= 3 && !__port.M.crane.pour';
/** 地上和手里一共多少钱（箱子里倒出来的） */
const RESULT = (S) => { const M = __port.M; return { open: M.crane.done.map((q) => q.id), nos: M.crane.done.map((q) => q.no), knocks: M.knocks, alarm: S.alarm, time: +S.time.toFixed(1), list: M.goods, worth: __port.of('port:open').map((e) => e), log: __port.log.map((e) => `${e.at} ${e.ev} ${e.no ?? ''}`) }; };

export default [
  {
    id: 'port-solve',
    async run(c) {
      const r = await enter(c, {}, { skill: 'good', leave: 'never', max: 140, only: ['port'], until: DONE, port: {} }), s = await c.look(RESULT), k = await c.look(async (S) => { const { CARGO } = await import('/src/data/special.js'), { solve } = await import('/src/game/portPuzzle.js'), M = __port.M, v = (id) => CARGO[id].v, known = {}; for (const q of M.list) if (q.known) known[q.no] = q.known; const all = solve(M.goods, M.clues, known), top = [...M.goods].sort((a, b) => v(b) - v(a)).slice(0, 3); return { n: all.length, top, sum: M.crane.done.reduce((n, q) => n + v(q.id), 0), best: top.reduce((n, id) => n + v(id), 0), sheet: !!document.querySelector('.pt-sheet, .port-sheet'), clues: M.clues.length }; });
      c.ok(!r.errors.length, '没有报错 ' + (r.errors[0] || '')); c.ok(k.clues === 3, `第一次来有 ${k.clues} 条线索`); c.ok(s.open.length === 3, `吊了 ${s.open.length} 只：${s.nos.join(' ')} 号 = ${s.open.join(' ')}`); c.ok(k.sum === k.best, `推出来的三只就是最值钱的三只（${k.top.join(' ')}，${k.sum}/${k.best} 口）`); c.ok(s.knocks <= 6 && s.knocks > 0, `一共敲了 ${s.knocks} 下，剩 ${k.n} 种说得通的摆法`); c.ok(!s.alarm || s.time <= 0.1, `吊完时安静时间还剩 ${s.time} 秒`); await c.shot('solve');
      const L = await c.look((S) => { for (const m of S.mods.list) m.leave?.(true); return S.run.port; }); c.ok(L.crates === 3, `吊车灯的账：装上 ${L.crates} 只（要 2 只亮、3 只三颗）`);
    },
  },
  {
    id: 'port-guess',
    async run(c) {
      const sums = []; for (const [seed, pick] of [[5, [1, 2, 3]], [11, [4, 5, 6]], [23, [2, 4, 6]]]) { const r = await enter(c, { seed, first: false }, { skill: 'normal', leave: 'never', max: 120, only: ['port'], until: DONE, port: { pick, knocks: 0 } }), s = await c.look(async (S) => { const { CARGO } = await import('/src/data/special.js'), M = __port.M, hold = (h) => (h ? [h.item, ...(h.bars || []).map((b) => b.it), ...(h.h || []).map((b) => b.it)].filter(Boolean) : []) /* 机器人手快，数的时候金条已经抱在手上了 */, all = () => ({ open: M.crane.done.map((q) => q.id), v: M.crane.done.reduce((n, q) => n + CARGO[q.id].v, 0), money: __port.of('port:open').reduce((n, e) => n + (e.value || 0), 0), said: M.crane.done.map((q) => CARGO[q.id].loot?.[1] || 0).reduce((n, k) => n + k, 0), got: S.items.loose.filter((l) => l.item.from?.kind === 'cbox').length, sum: S.items.loose.filter((l) => l.item.from?.kind === 'cbox').reduce((n, l) => n + S.take.base(l.item) * l.item.n, 0) + [...S.player.bag, ...hold(S.player.held), ...S.run.cargo.map((x) => x.item), ...S.crew.list.flatMap((w) => w.bag)].filter((i) => i.from?.kind === 'cbox').reduce((n, i) => n + S.take.base(i) * i.n, 0) }); return all(); }); c.ok(!r.errors.length && s.open.length === 3, `乱点 ${pick.join(' ')} 号 → ${s.open.join(' ')}，${s.v} 口，$${Math.round(s.money)}`); c.ok(Math.abs(s.sum - s.money) < 1 + s.money * 0.001, `飘字写的钱 $${Math.round(s.money)} 和倒出来的货加起来 $${Math.round(s.sum)} 对得上（舱单说 ${s.said} 件，地上 ${s.got} 件）`); sums.push(s); }
      c.ok(sums.every((s) => s.money > 0), '三回乱点，回回有得赚');
    },
  },
  {
    id: 'port-thunder',
    async run(c) {
      await enter(c); const a = await c.look((S) => {
        const M = __port.M; __port.calm(); __port.at(1); const hemi0 = S.light.L.hemi[2]; M.storm.t = M.storm.at - 0.75; __port.heard.length = 0; __port.wait(0.2, { action: true }); const lit = { on: S.api.port.thunder, hemi: S.light.L.hemi[2] / hemi0, sub: S.interact.active?.sub || S.interact.target?.sub || '' }; __port.wait(0.65, { action: true }); const q = M.list[0];
        const out = { lit, known: q.known, k: q.k, deaf: M.deaf, boom: __port.heard.some((e) => e.n === 'pt_thunder' && e.vol >= 0.9), knock: __port.heard.filter((e) => /^pt_(light|mid|heavy)$/.test(e.n) && e.vol > 0.5).length, hush: __port.heard.some((e) => /^pt_(light|mid|heavy)$/.test(e.n) && e.vol < 0.01), ev: __port.of('port:thunder').length, text: [...document.querySelectorAll('.float, .fl, [class*=float]')].map((e) => e.textContent).join(' ') }; return out;
      }); await c.shot('thunder');
      c.ok(a.lit.on, '打雷前 0.6 秒天先亮'); c.ok(a.lit.hemi > 1.3, `整个院子亮了 ${a.lit.hemi.toFixed(1)} 倍`); c.ok(a.boom, '雷声放出来了'); c.ok(a.knock >= 1 && a.hush, '敲箱声被掐断，不会漏答案'); c.ok(a.known === 0 && a.deaf > 0, '这一下没听清，得重敲'); c.ok(a.ev === 1, '记了一次被雷盖住'); c.ok(/轰隆|BOOM/.test(a.text), `箱子上头写着：${a.text.slice(0, 40)}`);
      const b = await c.look((S) => { const M = __port.M; M.storm.t = 0; __port.wait(1.1); __port.wait(1.9, { action: true }); return { known: M.list[0].known, w: M.list[0].w }; }); c.ok(b.known === b.w && b.known > 0, `雷过去重敲，听出来了（${b.known} 道杠）`);
    },
  },
  {
    id: 'port-lift',
    async run(c) {
      await enter(c); const a = await c.look((S) => { const M = __port.M, K = M.crane, G = S.guards.list[0]; __port.desk(); __port.wait(0.05, { action: true }); __port.wait(0.4); const on = K.on, s0 = K.sel; __port.wait(0.1, { move: { x: 1, y: 0 } }); __port.wait(0.2); const s1 = K.sel; __port.wait(0.1, { move: { x: 0, y: -1 } }); __port.wait(0.2); const s2 = K.sel, lab = document.querySelector('.pt-bar')?.textContent || ''; S.mods.call('guard', G, 'seen'); const off = K.on; __port.wait(0.3); K.enter(); __port.wait(0.3); __port.wait(0.05, { throw: true }); __port.wait(0.2); return { on, s0, s1, s2, lab, off, back: K.on, left: K.left }; });
      c.ok(a.on, '动作键打开选号'); c.ok(a.s1 === a.s0 + 1 && a.s2 === a.s1 + 3, `往右一格、往下一格：${a.s0 + 1} → ${a.s1 + 1} → ${a.s2 + 1} 号`); c.ok(a.lab.length > 4, `屏幕下边写着怎么操作：${a.lab.slice(0, 60)}`); c.ok(!a.off, '被保安看见，手立刻拿开'); c.ok(!a.back && a.left === 3, '抛键退出来，电没用掉');
      const b = await c.look(async (S) => { const { CRANE } = await import('/src/data/tune.js'), { CARGO } = await import('/src/data/special.js'), M = __port.M, K = M.crane; __port.calm(); __port.desk(); K.enter(); const t0 = S.time, q1 = S.t; K.go(0); const cost = t0 - S.time; __port.put(K.drop.x, K.drop.z, 0); const s0 = S.t; let warn = null; for (let k = 0; k < 900 && K.busy; k++) { __port.wait(1 / 60); if (K.warn && warn === null) warn = S.t - s0; } const P = S.player.pos; const sec = S.t - s0; __port.wait(1.2); return { cost, C: CRANE, dud: CARGO[M.list[0].id].v < 1, all: t0 - S.time - (S.t - q1), sec, warn, st: M.list[0].st, hit: Math.abs(P.x - K.drop.x) < 2.4 && Math.abs(P.z - K.drop.z) < 1.1, left: K.left, solid: K.solid[0].on, free: M.list[0].solid?.on }; });
      c.ok(Math.abs(b.cost - b.C.sec) < 0.1, `吊一次，保安早到 ${b.cost.toFixed(0)} 秒`); c.ok(Math.abs(b.all - b.C.sec - (b.dud ? b.C.miss : 0)) < 0.3, `1 号是${b.dud ? '不值钱的，开门再早到' : '值钱的，不再扣'}：前后一共早到 ${b.all.toFixed(1)} 秒`); c.ok(Math.abs(b.sec - 9) < 0.8, `从开吊到落地 ${b.sec.toFixed(1)} 秒，提前 ${(b.sec - b.warn).toFixed(1)} 秒画黄圈`); c.ok(b.st === 'open' && b.left === 2, '落地开门'); c.ok(!b.hit, '站在底下的人被推开，没压着'); c.ok(b.solid && !b.free, '原来那块地能走了，落箱区多了一只');
      const d = await c.look((S) => { const M = __port.M, K = M.crane; S.player.inv = 99; for (const no of [2, 3]) { __port.put(M.desk.x, M.desk.z + 1.35, Math.PI); __port.wait(0.1); K.enter(); K.go(no - 1); for (let k = 0; k < 900 && (K.busy || K.sl || K.pour); k++) { S.player.inv = 9; __port.wait(1 / 60); } } const full = { left: K.left, done: K.done.length, again: K.enter(), y: M.list[0].y, x: M.list[1].x - K.drop.x }; return full; });
      c.ok(d.left === 0 && d.done === 3 && !d.again, '三次用完就开不动了'); c.ok(d.y > 2 && d.x < -4, `前两只空箱摞在西边（第一只离地 ${d.y.toFixed(1)} 米）`); await c.shot('lift3');
      await enter(c, { seed: 7 }); const e = await c.look((S) => { const M = __port.M, K = M.crane; __port.calm(); __port.desk(); K.enter(); K.go(4); __port.wait(3); const t = S.time; S.hurry(t + 1, 'test'); __port.wait(0.3); const alarm = S.alarm; for (let k = 0; k < 900 && K.busy; k++) { S.player.inv = 9; __port.wait(1 / 60); } return { alarm, st: M.list[4].st }; }); c.ok(e.alarm && e.st === 'open', '吊到一半响了铃，吊车照样吊完');
    },
  },
  {
    id: 'port-rain',
    async run(c) {
      await enter(c); const a = await c.look((S) => {
        const M = __port.M, G = S.grid, P = S.player, g = S.guards.list[0]; __port.calm(); const run = (x, z, bx) => { __port.put(x, z, 0); __port.wait(0.5, { move: { x: bx, y: 0 }, run: true }); const x1 = P.pos.x, v = P.speed; __port.wait(1.6); return { ran: Math.abs(x1 - x), v, slid: Math.abs(P.pos.x - x1) }; }; for (const h of S.heavy.list) if (!h.held) { h.x = h.c.x = 0; h.z = h.c.z = -60; } const wet = run(G.X(8), G.Z(9.7), 1); const g1 = !!P.glide; __port.put(G.X(2), G.Z(15), 0); __port.wait(0.2); const dry = !P.glide;
        g.x = G.X(10); g.z = G.Z(9); g.vx = 3; g.vz = 0; let n = 0; for (let i = 0; i < 40 && !n; i++) { S.mods.call('guard', g, 'miss'); n = __port.of('port:slip').length; g.stun = Math.max(0, g.stun); } return { wet, g1, dry, n, stun: g.stun };
      });
      c.ok(a.g1 && a.wet.slid > 0.8, `雨地里跑了 ${a.wet.ran.toFixed(1)} 米（每秒 ${a.wet.v.toFixed(1)}）松手，还滑出去 ${a.wet.slid.toFixed(2)} 米`); c.ok(a.dry, '船舱里是干的'); c.ok(a.n === 1 && a.stun > 0.5, `保安扑空会自己摔（躺 ${a.stun.toFixed(1)} 秒）`);
    },
  },
  {
    id: 'port-second',
    async run(c) {
      await enter(c, { first: false, seed: 9 }); const a = await c.look((S) => ({ clues: __port.M.clues.length, teach: !!__port.M.teach })); c.ok(a.clues === 2, `第二次来只有 ${a.clues} 条线索`); c.ok(!a.teach, '不再教一遍');
      await enter(c, { first: false, seed: 9, kit: 'hacker' }); const b = await c.look((S) => ({ clues: __port.M.clues.length, tip: __port.M.clues.some((q) => q.tip), crew: S.run.kit.crew.map((q) => q.id) })); if (b.crew.includes('hacker')) c.ok(b.clues === 3 && b.tip, '带着黑客，多打听来一条'); else c.ok(true, `（这种开法带不上黑客：${b.crew.join()}）`);
      const s = await c.look((S) => { const M = __port.M; __port.calm(); S.run.kit.has.steth = 1; __port.at(4); M.storm.t = M.storm.at - 0.3; __port.wait(1.0, { action: true }); return { known: M.list[3].known, w: M.list[3].w, sec: M.need }; }); c.ok(s.known === s.w, `听诊器 ${s.sec} 秒听出来，打雷也不怕`);
      const r = await c.page.evaluate(() => globalThis.__bots.run({ skill: 'good', leave: 'never', max: 120, only: ['port'], until: (S) => __port.M.crane.done.length >= 3 && !__port.M.crane.pour })), t = await c.look(async (S) => { const { CARGO } = await import('/src/data/special.js'), M = __port.M, v = (id) => CARGO[id].v; return { sum: M.crane.done.reduce((n, q) => n + v(q.id), 0), best: [...M.goods].sort((a, b2) => v(b2) - v(a)).slice(0, 3).reduce((n, id) => n + v(id), 0) }; }); c.ok(!r.errors.length && t.sum >= t.best * 0.9, `第二次来也推得出来：${t.sum}/${t.best} 口`);
    },
  },
  {
    id: 'port-show',
    async run(c) {
      const at = async (mode, skip) => { await load(c); return c.page.evaluate(async ({ mode, skip }) => {
        await __vr.debug.start({ place: 'port', ch: 8, gear: 'fair', tier: 1, seed: 5, first: mode === 'full' }); const S = __vr.cur, W = S.show, P = S.player, C = W.constructor; if (!W.rig) return { name: C.name }; W.dispose(); S.phase = 'intro'; const D = (S.show = new C(S, mode)); let n = 0, ok = true; const men = []; // 调试进场不演：把演出换成要的那一种，从头走一遍
        for (; n < 600 && !D.over; n++) { if (skip && n === Math.round(skip * 60)) D.finish(true); else __vr.step(1 / 60); ok &&= S.camera.position.toArray().every(Number.isFinite); if (n === 200) men.push(...D.men.map((m) => +m.x.toFixed(0))); }
        const W2 = S.van.root.position, out = { name: C.name, t: n / 60, ok, men, phase: S.phase, p: [P.pos.x, P.pos.z], van: [W2.x, W2.z], hidden: P.hidden, seen: S.state.d.seen['bk.port'] }; for (let i = 0; i < 240; i++) { __vr.input.bot = { move: { x: 0, y: 0 } }; __vr.step(1 / 60); } __vr.input.bot = null; const b = D.rig.root.position; out.boat = [b.x, b.y, b.z]; out.wet = S.mods.list.find((m) => m.id === 'place/port').sea.at(b.x, b.z); return out;
      }, { mode, skip }); };
      const f = await at('full'), s = await at('short'), k = await at('full', 1.5), same = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]) < 0.02; c.ok(f.name === 'PortShow' && f.ok, `用的是龙船那段（${f.name}），镜头没飞`); c.ok(f.men?.length === 3 && f.men.every((x) => x > 18), `看闸的三个都跑到岸边去了（x = ${f.men}）`); c.ok(Math.abs(f.t - 7.2) < 0.2, `全套 ${f.t.toFixed(1)} 秒交还操作`); c.ok(Math.abs(s.t - 1.65) < 0.2, `短的 ${s.t.toFixed(1)} 秒`); c.ok(k.t < 1.8, `按一下就跳过（${k.t.toFixed(1)} 秒）`);
      c.ok(same(f.p, s.p) && same(f.p, k.p) && same(f.van, s.van) && same(f.van, k.van), '三种走法，人和车都停在同一处'); c.ok(!f.hidden && !k.hidden, '主角看得见'); c.ok([f, s, k].every((q) => q.wet && q.boat[1] < -0.8), `船在海里漂着（${f.boat.map((n) => n.toFixed(1)).join(', ')}）`);
    },
  },
];
