// 撤离自动试玩：无渲染快进。开车的人在 tools/bots/road.js，这里只管出题、记数、验收。
//   node tools/bot-escape.mjs                          验收：六条路的时长和逃脱率、十二条路线、插件钩子、同种子重现、警察早晚到、连环劫。有一条没过退出码就是 1
//   node tools/bot-escape.mjs --only=hooks,seed        只验这几样：roads routes hooks seed lead chain bare
//   node tools/bot-escape.mjs --only=roads --banks=corner,savings  六条路太久，分几次验
//   node tools/bot-escape.mjs --table [--place=corner,reserve] [--gear=bare,fair,max] [--stars=0,5] [--skill=normal] [--seeds=6] [--kit=wok,bear] [--ch=7] [--first] [--roof=1 --load=1.5]     只打表，不验收。加 --sim 用模拟页面
//     stars 0 = 这家原来几颗；skill 见 bots/road.js（good normal casual lazy slow newbie none）；first 从没成功撤离过的新存档（第 1 家有新手保护）
import { cli, isMain, launch, loadBots } from './drive.mjs';

export const BANKS = ['corner', 'savings', 'jewel', 'central', 'museum', 'reserve'];
/** 十二条路线：进得去、跑得完、长度对得上 */
const ROUTES = [...BANKS.map((place) => ({ place })), { place: 'casino' }, { place: 'mansion' }, { place: 'mint' }, { place: 'port' }, { place: 'zero', plan: { mini: 'mini1' }, name: 'borrow' }, { place: 'zero', plan: { act: 3 }, name: 'home' }];

/** 页面里：备好存档、造一单、进撤离关。spy 给了就先登记成插件。返回 run */
export async function enter({ first = false, gear = 'fair', mods = null, lead = 0, set = {}, wins = 0, ...o }) {
  const G = __vr, { GEAR } = await import('/src/data/gear.js'); G.finishEscape = (r) => { G._res = r; }; G._res = null; G.state.reset(); const d = G.state.d; if (!first) { d.stat.wins = Math.max(1, d.stat.wins); d.stat.runs = Math.max(1, d.stat.runs); d.seen.escape = 1; } if (d.places[o.place]) d.places[o.place].wins = wins; else if (wins) d.places[o.place] = { runs: wins, wins, best: 0, jack: 0 };
  if (wins && gear === 'fair') { const { fairGear } = await import('/src/game/eco.js'), { placeOf } = await import('/src/data/places.js'), ch = placeOf(o.place).chapter; d.story.ch = Math.max(d.story.ch, ch); Object.assign(d.gear, fairGear(ch)); } G.state.touch(); // 风声看的是存档里的车，只在 force 里给底子它不知道
  const run = G.fakeRun(o.place, { ...o, stars: o.stars || undefined, gear: gear === 'max' ? Object.fromEntries(Object.keys(GEAR).map((k) => [k, GEAR[k].max])) : gear === 'bare' ? Object.fromEntries(Object.keys(GEAR).map((k) => [k, 0])) : gear }); Object.assign(run, set); if (mods) run.mods.escape = [...run.mods.escape, ...mods];
  await G.go('escape', { run }); const E = G.cur; if (G.name !== 'escape' || !E.van) throw new Error('没进撤离关：' + G.name); if (lead) E.lead += lead; return run;
}
/** 页面里：开完一趟，返回统计 */
export async function drive({ skill = 'normal', seed = 1, max = 140, ...o }) {
  await globalThis.__enter({ seed, ...o }); const G = __vr, E = G.cur, gross = E.gross, top = E.van.maxHp; let t0 = -1, mem = null, hurt = 0, hp = E.van.hp;
  const r = __bots.run({ skill: 'normal', road: skill, seed: seed * 13 + 7, max, only: ['road'], each: (S, t) => { if (t0 < 0 && S.police.active) t0 = S.t; if (S.van.hp < hp) hurt += hp - S.van.hp; hp = S.van.hp; return !!G._res; } });
  mem = r.drivers.length; const run = E.run, c = E.count;
  return { ok: !!run.escaped, done: r.ended || !!G._res, errors: r.errors, bots: mem, T: +E.t.toFixed(2), end: E.plan.total, s: +E.van.s.toFixed(2), lost: run.lost / gross, near: run.nearCash / (gross * run.mult || 1), nm: run.nearMiss, hp: run.escaped ? run.armorLeft : 0, hurt: hurt / top, why: E.loseKind || '', fin: run.jumped ? '飞桥' : run.beatTrain ? '抢道' : E.fin?.over ? '飞火车' : E.fin?.torn ? '撞门' : E.fin?.res || '', kills: E.police.kills, hits: c.hits, throws: c.throws, rams: c.rams || 0, copAt: +t0.toFixed(2), stars: run.stars };
}
/** 页面里：装一个把每个钩子都写上的假插件，把一趟里该发生的事都逼出来，数一数叫了几次、次序对不对、返回值管不管用 */
export async function hooks() {
  const { MODS } = await import('/src/escape/modlist.js'), { HOOKS } = await import('/src/escape/mods.js'), n = {}, order = [], bad = [], G = __vr; let save = 1, saw = null;
  const say = { hurt: (dmg, H) => { if (!H || typeof H.what !== 'string') bad.push('hurt 没带 what'); saw = H.what; return dmg * .5; }, lose: () => 0, dying: () => save-- > 0, plan: (l) => { if (!Array.isArray(l) || !l.length) bad.push('plan 没给段落'); }, buttons: () => ({ action: '铃铛', tool: ['礼花\n×2', 'cash'] }), act: () => true, tool: () => true, police: (p) => p.fake === true, ram: (p, H) => { if (!H || H.me !== 1 || !H.mass) bad.push('ram 的 H 不对'); H.me = 0; }, drive: (c) => { if (!('nitro' in c)) bad.push('drive 没给操作'); }, end: (ok) => { if (typeof ok !== 'boolean') bad.push('end 没给成败'); } };
  MODS['test/spy'] = class { static order = 500; constructor(E) { this.E = E; for (const k in HOOKS) { n[k] = 0; this[k] = (...a) => { if (!n[k]++) order.push(k); return say[k]?.(...a); }; } } };
  const run = await globalThis.__enter({ place: 'central', seed: 3, mods: ['test/spy'], stars: 5 }), E = G.cur, van = E.van, cash = () => run.cargo.reduce((a, c) => a + c.value, 0); delete MODS['test/spy']; if (!E.mods.list.length) return { bad: ['假插件没装上'] };
  const I = G.input, go = (secs, f) => G.fast(secs, f), b = (I.bot = { move: { x: 0, y: 1 }, action: false, throw: false, tool: false }), until = (secs, k, f) => { const was = n[k]; go(secs, (i, t) => { f?.(i, t); return n[k] > was || !!G._res; }); if (n[k] === was) bad.push(`${k} 没叫到`); };
  until(12, 'start'); go(3); const label = [...document.querySelectorAll('.eh-key')].map((x) => x.textContent); if (!label.some((t) => t.includes('铃铛')) || !label.some((t) => t.includes('礼花 ×2'))) bad.push('按钮字没换：' + label.join('|'));
  const m0 = cash(); b.action = true; go(.2); b.action = false; go(.2); if (cash() !== m0) bad.push('act 说用掉了还是撒了钱'); b.tool = true; go(.2); b.tool = false; go(.2);
  van.inv = 0; const h0 = van.hp; E.crash({ dmg: 1, loss: .1, shake: 0, at: [van.s, van.x, 1], side: 0, what: 'car' }); const h1 = van.hp, one = h0 - h1; if (!(one > 0)) bad.push('撞了没掉车况'); if (saw !== 'car') bad.push('what 没传过来：' + saw); if (Math.abs(cash() - m0) > 1) bad.push('lose 说不掉还是掉了');
  E.mods.on.hurt = []; van.hp = van.maxHp; van.inv = 0; E.crash({ dmg: 1, loss: 0, shake: 0, at: [van.s, van.x, 1], side: 0, what: 'car' }); const full = van.maxHp - van.hp; if (Math.abs(one / full - .5) > .02) bad.push(`hurt 减半没管用 ${one} ${full}`); van.hp = van.maxHp; E.mods.on.hurt = [E.mods.list.find((m) => m.id === 'test/spy')];
  E.noSpawn = false; until(25, 'near', () => { const a = E.traffic.list.find((c) => c.mode !== 'wreck' && !c.cross && c.s > van.s && c.s - van.s < 60); b.move.x = a ? Math.max(-1, Math.min(1, (a.x + (a.x > 0 ? -1 : 1) * (a.t.hw + van.hw + .5) - van.x) * .6)) : 0; van.hp = van.maxHp; });
  until(30, 'police', () => { van.hp = van.maxHp; }); until(40, 'ram', () => { const p = E.police.list.find((c) => c.mode !== 'wreck' && c.mode !== 'parked'); b.move.x = p ? Math.max(-1, Math.min(1, p.x - van.x)) : 0; van.hp = van.maxHp; b.move.y = -.4; });
  { const p = E.police.list.find((c) => c.mode !== 'wreck' && c.mode !== 'parked'); if (p) E.police.kill(p, 1, '试'); else bad.push('没有警车可以报废'); }
  E.throwCd = 0; E.throwCash(); if (!n.threw) bad.push('threw 没叫到'); b.move.y = 1; b.move.x = 0;
  const near = (kind) => { const o = E.obs.list.find((x) => x.kind === kind && x.s > van.s + 5); return o; };
  for (const [k, kinds] of [['flung', ['cone', 'crate', 'barrel', 'barrier']], ['spikes', ['spikes']], ['jump', ['ramp']]]) { E.obs.spawn({ kind: kinds[0], s: van.s + 45, x: van.x, yaw: 0 }); until(20, k, () => { const o = kinds.map(near).find(Boolean); b.move.x = o ? Math.max(-1, Math.min(1, (o.x - van.x) * .8)) : 0; van.hp = van.maxHp; }); }
  until(6, 'land'); van.hp = .01; E.crash({ dmg: 9, loss: 0, shake: 0, at: [van.s, van.x, 1], side: 0, what: 'cross' }); if (!(van.hp >= 1) || E.over) bad.push(`dying 说救回来了，车况 ${van.hp}，结束 ${!!E.over}`);
  van.hp = van.maxHp; if (!E.over) E.win('试', '试'); go(12, () => !!G._res); if (!G._res) bad.push('赢了没交回主流程'); I.bot = null; await G.go('street', { mode: 'home' });
  for (const k in HOOKS) if (!n[k]) bad.push(`${k} 一次没叫`); const at = (k) => order.indexOf(k); for (const [a, c] of [['plan', 'build'], ['build', 'hud'], ['hud', 'start'], ['win', 'end'], ['end', 'dispose']]) if (at(a) > at(c)) bad.push(`${a} 应该在 ${c} 前面`);
  return { n, order, bad: [...new Set(bad)] };
}

/** 给 overlap.mjs 用的旧口径：bank 序号、tier low/mid/high、star lo/hi，开一趟。送进页面执行的是一整段文字，所以把要用的两个函数拼在里面 */
export const play = new Function('o', `return (async () => { globalThis.__enter = ${enter}; for (const n of ['core', 'road']) await import('/tools/bots/' + n + '.js');
  return (${drive})({ place: ${JSON.stringify(BANKS)}[o.bank], gear: { low: 'bare', high: 'max' }[o.tier] || 'fair', stars: o.star === 'hi' ? 5 : 0, skill: o.skill, first: o.first, seed: o.seed * 7919 + o.bank * 131 }); })()`);

if (isMain(import.meta.url)) {
  const a = cli(), t0 = Date.now(), g = await (a.sim ? (await import('./sim/page.mjs')).launch : launch)({ params: 'debug&fresh&q=low&noloop&norender', w: 320, h: 200 }), run = (o) => g.page.evaluate(drive, o), red = [], pct = (v) => (v * 100).toFixed(0), avg = (R, k) => R.reduce((s, r) => s + r[k], 0) / R.length;
  await loadBots(g.page, ['road']); await g.page.evaluate(`globalThis.__enter = ${enter}`);
  const row = (name, R) => { const ok = R.filter((r) => r.ok), T = ok.map((r) => r.T).sort((x, y) => x - y); console.log(`${name.padEnd(24)} 逃脱 ${ok.length}/${R.length}  时长 ${T.length ? `${T[0].toFixed(0)}–${T.at(-1).toFixed(0)}（中 ${T[T.length >> 1].toFixed(0)}）` : '—'}  掉货 ${pct(avg(R, 'lost'))}%  剩车况 ${ok.length ? pct(avg(ok, 'hp')) : '—'}%  擦车 ${avg(R, 'nm').toFixed(1)}（${pct(avg(R, 'near'))}%）  翻警车 ${avg(R, 'kills').toFixed(1)}  受撞 ${avg(R, 'hits').toFixed(1)}  侧撞 ${avg(R, 'rams').toFixed(1)}  撒钱 ${avg(R, 'throws').toFixed(1)}  收场 ${Object.entries(R.reduce((m, r) => { const k = r.why || r.fin || '到家'; m[k] = (m[k] || 0) + 1; return m; }, {})).map(([k, v]) => k + '×' + v).join(' ')}`); const e = R.flatMap((r) => r.errors); if (e.length) { red.push(`${name} 报错：${e[0]}`); } const un = R.filter((r) => !r.done).length; if (un) red.push(`${name} 有 ${un} 趟没开完`); return { rate: ok.length / R.length, mid: T[T.length >> 1] || 0 }; };
  const many = async (o, n) => { const R = []; for (let s = 1; s <= n; s++) R.push(await run({ ...o, seed: s * 7919 })); return R; };
  const say = (ok, t) => { console.log(`${ok ? '过  ' : '没过'} ${t}`); if (!ok) red.push(t); };
  const CHECK = {
    async roads() { // 试玩反馈以后的口径：55–75 秒；搬过两次的时候一般人失手第 1 家 10–20%、后几家 20–30%。二十趟的误差有九个百分点，所以两头各放宽十个。细账看 tools/bot-wind.mjs
      for (const place of BANKS.filter((b) => !a.banks || String(a.banks).split(',').includes(b))) { const R = await many({ place, skill: 'normal', wins: 2 }, +a.seeds || 20), { rate, mid } = row(place, R); const [lo, hi] = place === 'corner' ? [.7, 1] : [.6, .9]; say(mid >= 54.5 && mid <= 75.5, `${place} 时长中位 ${mid.toFixed(1)} 秒（55–75）`); say(rate >= lo && rate <= hi, `${place} 逃脱 ${pct(rate)}%（${lo * 100}–${hi * 100}）`); }
    },
    async routes() {
      for (const r of ROUTES) { const x = await run({ ...r, skill: 'good', seed: 77 }), want = await g.page.evaluate(async ({ place, plan }) => { const { planSections, routeOf } = await import('/src/escape/routes.js'), { ESCAPE } = await import('/src/data/tune.js'), E = __vr.cur; return { len: planSections(E.route, plan ? 1 : ESCAPE.trim).total, key: E.route.plan || E.route.key, ok: !!routeOf(E.route), place }; }, r); say(x.done && x.end === want.len && !x.errors.length, `${(r.name || r.place).padEnd(8)} ${want.key} ${x.end} 米，${x.ok ? `${x.T.toFixed(0)} 秒开到` : `没开到（${x.why}）`}${x.errors[0] || ''}`); }
    },
    async hooks() { const r = await g.page.evaluate(hooks); if (r.n) console.log(Object.entries(r.n).map(([k, v]) => `${k} ${v}`).join('  ')); say(!r.bad.length, `插件钩子 ${Object.keys(r.n || {}).length} 个都叫到、次序和返回值都对${r.bad.length ? '：' + r.bad.join('；') : ''}`); },
    async seed() { for (const place of ['savings', 'reserve']) { const o = { place, skill: 'normal', seed: 4242 }, x = await run(o), y = await run(o); say(JSON.stringify(x) === JSON.stringify(y), `${place} 同一个种子两趟一模一样：${x.T}/${y.T} 秒，停在 ${x.s}/${y.s} 米`); } },
    async lead() { const o = { place: 'central', skill: 'good', seed: 31 }, [x, y, z] = [await run(o), await run({ ...o, lead: 10 }), await run({ ...o, lead: -8 })]; await run({ ...o, kit: 'horn', max: 1 }); const horn = await g.page.evaluate(() => __vr.cur.lead); say(!horn, `口袋里有大喇叭：只在银行里改声源，路上警察不早到（${horn} 秒）`); say(y.copAt <= x.copAt && z.copAt >= Math.max(8, x.copAt), `第一辆警车几秒出现：照常 ${x.copAt}，早 10 秒 ${y.copAt}，晚 8 秒 ${z.copAt}（前 8 秒一辆都没有）`); },
    async chain() { const o = { place: 'jewel', skill: 'normal', seed: 9 }, x = await run(o), y = await run({ ...o, set: { chainN: 2, armor0: .5 } }), hp = await g.page.evaluate(() => __vr.cur.run.armor0); say(y.end < x.end * .9 && hp === .5 && y.done, `连环劫第二站 ${x.end} 米缩到 ${y.end} 米，${y.T.toFixed(0)} 秒，带着半车车况上路`); },
    async bare() { const x = await run({ place: 'zero', plan: { act: 3 }, skill: 'normal', seed: 5 }), v = await g.page.evaluate(() => ({ bare: __vr.cur.bare, loot: getComputedStyle(document.querySelector('.eh-loot')).display, lost: __vr.cur.run.lost || 0, cash: __vr.cur.run.nearCash || 0 })); say(v.bare && v.loot === 'none' && !v.lost && !v.cash && x.done, `空车上路：没有赃款那一栏，掉货 ${v.lost}，擦车钱 ${v.cash}`); },
  };
  try {
    if (a.table || a.place || a.gear || a.stars) { const split = (v, d) => String(v ?? d).split(','); for (const place of split(a.place, BANKS)) for (const gear of split(a.gear, 'fair')) for (const st of split(a.stars, '0')) for (const skill of split(a.skill, 'normal')) row([place, gear, +st ? st + '星' : '', skill, a.kit || ''].filter(Boolean).join(' '), await many({ place, gear: gear === 'cargo' ? undefined : gear, stars: +st, skill, first: !!a.first, ...(a.kit && { kit: a.kit }), ...(a.ch && { ch: +a.ch }), ...(a.roof != null && { over: !!+a.roof }), ...(a.load != null && { load: +a.load }) }, +a.seeds || 6)); }
    else for (const k of a.only ? a.only.split(',') : Object.keys(CHECK)) { const t = Date.now(); await CHECK[k](); console.log(`     —— ${k} 用了 ${((Date.now() - t) / 1000).toFixed(0)} 秒`); }
  } catch (e) { red.push('异常 ' + e.message.slice(0, 900)); }
  if (g.errors.length) red.push('页面报错 ' + g.errors[0]); await g.close();
  console.log(red.length ? `\n没过 ${red.length} 条：\n${red.join('\n')}` : `\n都过了，用了 ${((Date.now() - t0) / 1000).toFixed(0)} 秒`); process.exit(red.length ? 1 : 0);
}
