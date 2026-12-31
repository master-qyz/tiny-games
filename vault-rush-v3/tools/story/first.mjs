// 第一单：六步教学照着箭头走完、撤离、回街。跑法：node tools/bot-story.mjs first --v
import { ECO } from '../../src/data/tune/eco.js';
import { STORY } from '../../src/data/tune/story.js';

/** 从空白存档按“出发”进第一单（不经过调试口子的改动），跳过开场和破门 */
const BEGIN = async () => {
  const V = globalThis.__vr, { fresh } = await import('/src/game/fresh.js'); V.state.load(fresh(7)); V.state._swap(V.state.d); /* 盘上也是新档 */ const { firstCard } = await import('/src/game/story.js'); await V.startRun(firstCard(V.state.d)); const S = V.cur; for (let i = 0; i < 900 && S.phase !== 'play'; i++) V.step(1 / 30);
  globalThis.__steps = []; const old = S.tut._done.bind(S.tut); S.tut._done = (s) => { globalThis.__steps.push([S.tut.i + 1, +(S.t - S._t0).toFixed(1)]); old(s); };
  return { mods: S.run.mods.heist, step: S.api.coach?.step, guards: S.guards.plan.first, time: S.time, hand: S.run.hand.rooms?.map((r) => r.id + ':' + r.card), title: document.querySelector('.hh-tut')?.textContent };
};
/** 开走以后：真的走撤离、真的回街，不用机器人的假收工 */
const HOME = async () => {
  const V = globalThis.__vr, S = V.cur, run = S.run, wait = async (f, n = 2000) => { for (let i = 0; i < n && !f(); i++) { V.step(1 / 30); if (V.switching || i % 60 === 0) await new Promise((r) => setTimeout(r, V.switching ? 25 : 0)); /* 机器忙的时候转场要好几秒，按真时间等 */ } return f(); };
  await wait(() => V.name === 'escape' && !V.switching); const heist = { ok: V.name === 'escape', secs: +run.used.toFixed(1), cargo: run.cargo.length, grabs: run.grabs }, E = V.cur; const go = V.finishEscape.bind(V); let road = null; V.finishEscape = async (r) => { road = r; };
  const out = globalThis.__bots.run({ skill: 'slow', max: 180 }); V.finishEscape = go; const st = V.state, old = st.settle; let show = []; st.settle = (r) => { const q = old.call(st, r); show = st.d.street.show.map((x) => x.k + (x.id ? ':' + x.id : '')); return q; }; await go(run); delete st.settle; const { tabs } = await import('/src/game/progress.js'); const d = V.state.d; return { heist, road: { secs: +run.roadSecs.toFixed(1), escaped: run.escaped, armor: run.armorLeft, errors: out.errors }, name: V.name, noodle: d.street.shops.noodle, cash: d.cash, owe: d.street.owe, show, tabs: tabs(d), runs: d.stat.runs, seen: d.seen.tut };
};

export default [
  {
    id: 'first', async run(c) {
      const a = await c.page.evaluate(BEGIN); c.say(JSON.stringify(a)); c.ok(a.mods.includes('coach/first'), '装上了教学插件'); c.ok(a.step === 1, '从第 1 步开始'); c.ok(a.guards === STORY.first.guards && Math.abs(a.time - STORY.first.quiet) < 1, `安静 ${STORY.first.quiet} 秒、铃响后只来 ${STORY.first.guards} 个保安`);
      const r = await c.go({ skill: 'normal', only: ['coach'], leave: 'never', max: 200 }, (S) => S.api.coach.step === 6), s = await c.look(() => globalThis.__steps); c.say(`打勾 ${JSON.stringify(s)}`); c.ok(s.map((q) => q[0]).join() === '1,2,3,4,5', '前五步依次打勾'); c.ok(!r.errors.length, '机器人没有报错 ' + r.errors.join());
      const t = await c.look((S) => ({ t: S.time, alarm: S.alarm, stacks: S.api.coach.tall })); c.say(JSON.stringify(t)); await c.shot('first-6');
      await c.page.evaluate(() => { const V = globalThis.__vr, S = V.cur, D = S.grid.van.door, B = new globalThis.__bots.Body(S, { skill: 'normal', seed: 1 }); for (let i = 0; i < 900 && S.phase === 'play'; i++) { const b = { move: { x: 0, y: 0 }, run: false, action: false, throw: false, tool: false }; B.t += 1 / 30; if (B.go(b, D.x - 0.2, D.z, { near: 0.6 })) b.action = true; V.input.bot = b; V.step(1 / 30); } V.input.bot = null; });
      const h = await c.page.evaluate(HOME); c.say(JSON.stringify(h)); c.ok(h.heist.ok && h.heist.grabs === 0, '必定得手，没有被抓记录'); c.ok(h.show.includes('box'), '回街轮到小豆放纸箱猫'); c.ok(h.runs === 1 && h.noodle === 0 && h.owe === 0 && h.tabs.join() === 'job,gear', '第一单回街只开行动和装备，面馆未开、不欠账'); c.ok(h.cash >= ECO.gift[h.road.escaped ? 0 : 1], '街坊凑够第一笔装备钱'); const all = h.heist.secs + h.road.secs; c.ok(all <= 210, `整单 ${all.toFixed(0)} 秒 ≤ 210`); c.ok(h.name === 'street', '回到老街');
    },
  },
  {
    id: 'first-caught', async run(c) { // 什么都不会的新手：站着不动等铃响，再站着让保安扑
      await c.page.evaluate(BEGIN); await c.look((S) => { S.time = Math.min(S.time, 24); S.player.stow(S.take.make('cash', { kind: 'cash' })); });
      const r = await c.look((S) => { const V = globalThis.__vr, P = S.player, out = { spins: 0, hearts: P.hearts, max: 0 }, C = S.mods.list.find((m) => m.id === 'coach/first'); let was = 0; V.input.bot = { move: { x: 0, y: 0 }, run: false, action: false, throw: false, tool: false }; for (let i = 0; i < 30 * 70 && S.phase === 'play'; i++) { V.step(1 / 30); if (C.spin > was) out.spins++; was = C.spin; out.max = Math.max(out.max, S.guards.list.filter((g) => g.state !== 'gone').length); } V.input.bot = null; return { ...out, left: P.hearts, grabs: S.run.grabs, phase: S.phase, alarm: S.alarm, step: S.api.coach.step }; });
      c.say(JSON.stringify(r)); c.ok(r.alarm && r.step === 6, '铃响了直接教第 6 步'); c.ok(r.spins >= 2, `被扑 ${r.spins} 次，每次只是转一圈`); c.ok(r.grabs === 0 && r.left === r.hearts && r.phase === 'play', '不计挣脱次数，一直没失手'); c.ok(r.max === 1, `场上最多 ${r.max} 个保安`);
    },
  },
];
