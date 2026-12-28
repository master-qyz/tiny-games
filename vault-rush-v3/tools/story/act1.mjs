// 零号金库第一幕：四道关各三种过法真走一遍，失手一次再来街坊到场，每幕前的配道具页，半路关网页。跑法：node tools/bot-story.mjs act1 --v（单写 act1-kit / act1-slow / act1-friend / act1-ways / act1-flow / act1-look）
//   act1-look 带画面：node tools/bot-story.mjs act1-look --v --shots=目录 [--view=ipadl|ip13] [--lang=en]；只拍几张：前面加 LOOK=door,nap-slow
const SAVE = async () => { const { SOON } = await import('/src/data/ready.js'), { fresh } = await import('/src/game/fresh.js'), { late } = await import('/tools/pages/zero.js'), V = globalThis.__vr; globalThis.__soon ||= [...SOON]; SOON.clear(); const d = late(fresh(7)); Object.assign(d.story.finale, { act: 1, minis: ['mini1', 'mini2', 'mini3'] }); for (const k in d.street.shops) d.street.shops[k] = 2; d.kit.sets[0] = { name: '', items: [], crew: [], seat: 'rabbit' }; V.state._swap(d); return true; };
const SHUT = async () => { const { SOON } = await import('/src/data/ready.js'); for (const k of globalThis.__soon || []) SOON.add(k); globalThis.__vr.ui.closeAll(); };
const guard = (fn) => async (c) => { await c.page.evaluate(SAVE); try { await fn(c); } finally { await c.page.evaluate(SHUT); } };
/** 打一趟第一幕：kit 带哪几样，friends 哪几关有街坊。只看场景里的结果，打完停在那儿，不往下走 */
const PLAY = async ({ kit = [], friends = [], skill = 'normal', seed = 1 }) => {
  const V = globalThis.__vr, keep = V.finishHeist; V.finishHeist = () => {}; V.state.d.story.finale.friends = Object.fromEntries(friends.map((k) => [k, true]));
  try {
    await V.debug.start({ place: 'zero', seed: seed * 37, plan: { act: 1 }, ch: 7, kit: kit.join() }); const S = V.cur, A = globalThis.__zero.base(), ways = A.gates.map((g) => g.way); const r = globalThis.__bots.run({ skill, seed, leave: 'never', only: ['zero1'], max: 200 }), err = r.errors.slice(0, 2).map((e) => String(e).slice(0, 400));
    return { ways, secs: Math.round((S.run.zero?.gates.at(-1)?.t ?? 999) * 10) / 10, log: A.log.map((g) => ({ ...g })), ok: !!S.run.zero?.ok, bust: !!S.run.busted, alarm: !!S.alarm, grabs: S.run.grabs, bag: S.run.kit.items, err, stuck: S.run.stuck || null };
  } finally { V.finishHeist = keep; }
};
const play = (c, o) => c.page.evaluate(PLAY, o), line = (r) => `${r.log.map((g) => `${g.id} ${g.way} ${g.t.toFixed(1)}`).join('，')}；带了 ${r.bag.join(' ') || '空手'}${r.bust ? '；被抓了' : ''}${r.err.length ? '；' + r.err[0] : ''}`;
const used = (r, id) => r.log.find((g) => g.id === id)?.way;

/** 游戏自己的路：点一下页面上的钮，一直走到 until 说好 */
const WAIT = async (f, secs = 60) => { const V = globalThis.__vr, ok = (0, eval)(`(${f})`), t0 = Date.now(); while (!ok(V) && Date.now() - t0 < secs * 1000) { for (let i = 0; i < 6 && !ok(V); i++) V.step(1 / 30); await new Promise((r) => setTimeout(r, 4)); } return !!ok(V); };
const wait = (c, f) => c.page.evaluate(([w, f]) => (0, eval)(`(${w})`)(f), [String(WAIT), String(f)]), click = (c, s) => c.page.evaluate((s) => { const b = document.querySelector(s); b?.click(); return !!b; }, s);
const PAGE = '.zk-page', page = (c) => c.page.evaluate(() => { const p = document.querySelector('.zk-page'); return p && { title: p.querySelector('h2').textContent, text: p.querySelector('.zk-top').innerText.replace(/\s+/g, ' '), ways: [...p.querySelectorAll('.zk-gate')].map((b) => b.dataset.way), done: p.querySelectorAll('.zk-old.done i').length, eight: p.querySelectorAll('.zk-gate, .zk-old i').length, scene: globalThis.__vr.name }; });
/** 盘上那一份：换一页打开会看到什么（真的走开机那一步 resumeOut） */
const DISK = async () => { const { State } = await import('/src/game/state.js'), { createRun } = await import('/src/game/run.js'), s = new State(); s.load(); const was = { out: s.d.out?.card.kind || null, quits: s.d.night.quits, fails: s.d.story.finale.fails.join(), cash: s.d.cash }, save = s.save; s.save = () => true; s.resumeOut(); clearTimeout(s._t); s.save = save; const f = s.d.story.finale; return { was, act: f.act, fails: f.fails.join(), quits: s.d.night.quits, statq: s.d.stat.quits, cash: s.d.cash, out: s.d.out, next: createRun(s.d, { id: 'zero:zero', place: 'zero', kind: 'zero', tier: 1, manifest: 'plain', seed: 5 }).plan.act }; };
/** 今晚那张零号金库的卡，从老街点出发 */
const CARD = async () => { const { ensure } = await import('/src/game/night.js'), V = globalThis.__vr, c = ensure(V.state.d).find((x) => x.kind === 'zero'); globalThis.__go = V.startRun(c); return !!c; };

export default [
  { id: 'act1-kit', bots: ['zero1'], run: guard(async (c) => { // 带对道具：60 秒内走到大门
    for (const seed of c.seeds) for (const kit of [['mitts', 'strap', 'dyna'], ['mitts', 'tray', 'dyna']]) { const r = await play(c, { kit, seed }); c.say(line(r)); c.ok(r.ok && r.secs <= 60, `带 ${kit.join(' ')}（第 ${seed} 局）：${r.secs} 秒到大门`); c.ok(['plate', 'keys', 'queue'].every((id) => used(r, id) === 'kit'), '带对的三关都走了最快那条'); }
  }) },
  { id: 'act1-slow', bots: ['zero1'], run: guard(async (c) => { // 一件都不带：150 秒内
    for (const skill of ['slow', 'normal']) for (const seed of c.seeds) { const r = await play(c, { skill, seed }); c.say(line(r)); c.ok(r.ok && r.secs <= 150 && r.log.every((g) => g.way === 'slow'), `空手、${skill === 'slow' ? '手慢' : '一般'}（第 ${seed} 局）：${r.secs} 秒到大门，四关全用笨办法`); }
  }) },
  { id: 'act1-friend', bots: ['zero1'], run: guard(async (c) => { // 卡在哪关，下回那家店主就来
    const { ids, help } = await c.page.evaluate(async () => { const { actDone, gateState } = await import('/src/game/story.js'), { fresh } = await import('/src/game/fresh.js'), help = {}; for (const id of ['plate', 'keys', 'queue', 'nap']) { const d = fresh(1); d.story.ch = 7; d.story.finale.act = 1; actDone(d, 1, false, id); help[id] = gateState(d, null)[id]; } return { ids: Object.keys(help), help }; });
    for (const id of ids) { const r = await play(c, { friends: [id], seed: c.seeds[0] }); c.say(line(r)); c.ok(help[id] === 'friend' && r.ways[ids.indexOf(id)] === 'friend' && used(r, id) === 'friend' && r.ok, `${id} 失手一次再来：街坊到场，${r.log.find((g) => g.id === id)?.t} 秒过了这关`); }
    const all = await play(c, { friends: ids, seed: c.seeds[0] }); c.say(line(all)); c.ok(all.ok && all.log.every((g) => g.way === 'friend'), `四位都来：${all.secs} 秒`);
  }) },
  { id: 'act1-ways', bots: ['zero1'], run: guard(async (c) => { // 四关 × 三种 = 12 条，配的每件道具都用一次
    const seen = {}, add = (r) => { for (const g of r.log) (seen[g.id] ||= new Set()).add(g.way); c.say(line(r)); c.ok(r.ok && !r.err.length, `${r.bag.join(' ') || '空手'}：走完了，${r.secs} 秒`); }; for (const o of [{}, { kit: ['mitts', 'strap', 'hammer'] }, { kit: ['tray', 'paws', 'dyna'] }, { friends: ['plate', 'keys', 'queue', 'nap'] }]) add(await play(c, { ...o, seed: c.seeds[0] }));
    for (const id of ['plate', 'keys', 'queue', 'nap']) c.ok(seen[id]?.size === 3, `${id} 三种都真走过：${[...(seen[id] || [])].join(' ')}`);
  }) },
  { id: 'act1-flow', bots: ['zero1'], run: guard(async (c) => { // 今晚的卡 → 配道具 → 第一幕失手 → 配道具（街坊来）→ 过了 → 配道具（第二幕）→ 先回老街；每一步看盘上那份
    await c.page.evaluate(() => globalThis.__vr.go('street', { mode: 'free' })); c.ok(await c.page.evaluate(CARD), '今晚有零号金库那张卡'); await wait(c, () => document.querySelector('.zk-page')); let p = await page(c); c.say(JSON.stringify(p)); c.ok(p?.ways.length === 4 && p.eight === 8, '出门前先配道具：八个关口图标都在'); if (!p) return;
    const before = p.ways[2]; await c.page.evaluate(() => document.querySelector('.zk-kit [data-focus=dyna]')?.click()); p = await page(c); c.ok(before === 'slow' && p.ways[2] === 'kit', '放进炸药，排队栏杆那格从“慢慢来”变成“你带了”');
    await click(c, PAGE + ' [data-focus=go]'); c.ok(await wait(c, (V) => V.name === 'heist' && !V.switching && V.cur.phase === 'play'), '进场：第一幕'); const k = await c.look((S) => ({ act: S.run.plan.act, items: S.run.kit.items, clock: Math.round(S.time) })); c.ok(k.act === 1 && k.items.includes('dyna'), `第 ${k.act} 幕，带着 ${k.items.join(' ')}`);
    let d = await c.page.evaluate(DISK); c.ok(d.was.out === 'zero' && d.next === 1 && d.fails === '0,0,0' && d.quits === d.was.quits && d.statq === 0 && !d.out, `这时关网页再打开：回标题，还是第 ${d.next} 幕，退出、失手都没记`);
    const cash = d.cash; await c.look((S) => S.busted()); c.ok(await wait(c, () => document.querySelector('.zk-page')), '失手：不回老街，直接配道具'); p = await page(c); c.say(JSON.stringify(p)); d = await c.page.evaluate(DISK); c.ok(p.ways.includes('friend') && p.scene === 'heist' && d.fails === '1,0,0' && d.next === 1 && d.cash === cash, `失手一次：多一位街坊（${p.ways.join(' ')}），钱一分没动，还是第一幕`);
    d = await c.page.evaluate(DISK); c.ok(!d.was.out && d.next === 1, '停在这一页关网页：还是第一幕'); await click(c, PAGE + ' [data-focus=go]'); await wait(c, (V) => V.name === 'heist' && !V.switching && V.cur.phase === 'play'); const r = await c.go({ only: ['zero1'], max: 200 }); c.ok(!r.errors.length && r.ended && !r.busted, '再来一遍：打完了 ' + (r.errors[0] || '')); await c.page.evaluate(() => { const V = globalThis.__vr; if (V.name === 'heist' && !V.switching) V.finishHeist(V.cur.run); }); /* 司机跑的时候把收场拦住了，这里接着走 */
    c.ok(await wait(c, () => document.querySelector('.zk-page')), '第一幕过了：又先配道具'); p = await page(c); c.say(JSON.stringify(p)); d = await c.page.evaluate(DISK); c.ok(d.next === 2 && d.fails === '1,0,0' && p.done === 4, '过了就记下：下一幕是第二幕，前四关打了勾');
    await click(c, PAGE + ' [data-focus=home]'); c.ok(await wait(c, (V) => V.name === 'street' && !V.switching), '先回老街'); const s = await c.page.evaluate(() => { const { d } = globalThis.__vr.state; return { act: d.story.finale.act, out: d.out, card: d.night.cards?.some((x) => x.kind === 'zero') }; }); c.ok(s.act === 2 && !s.out, '回到街上，第二幕留着');
  }) },
  { id: 'act1-look', bots: ['zero1'], draw: true, run: guard(async (c) => { // 四道关和大门各拍一张
    const at = async (name, o, until, view) => { if (process.env.LOOK && !process.env.LOOK.split(',').includes(name)) return; await c.page.evaluate(([f, a]) => { const V = globalThis.__vr; V.finishHeist = () => {}; V.state.d.story.finale.friends = Object.fromEntries((a.friends || []).map((k) => [k, true])); void f; return V.debug.start({ place: 'zero', seed: 37, plan: { act: 1 }, ch: 7, kit: (a.kit || []).join() }); }, ['', o]); const r = await c.go({ only: ['zero1'], max: 160, ...o.go }, until); if (view) await c.look(view); await c.shot(name); const m = await c.look((S) => { const i = globalThis.__vr.engine.renderer.info; return { draws: i.render.calls, tris: i.render.triangles, t: +S.t.toFixed(1), gate: S.api.zero.gate }; }); c.say(`${name} ${JSON.stringify(m)} ${r.errors[0] || ''}`); c.ok(!r.errors.length, name); };
    await at('plate-slow', {}, (S) => S.player.pos.z > -14.5); await at('plate-friend', { friends: ['plate'] }, () => { const A = globalThis.__zero.base(); return A.helpers.find((h) => h.g.id === 'plate')?.u > 0.45; }); await at('keys-slow', {}, () => globalThis.__zero.base().gates[1].on && globalThis.__vr.cur.player.held?.kind === 'zkey'); await at('keys-kit', { kit: ['strap', 'mitts'] }, () => globalThis.__zero.base().gates[1].count('hand') >= 5);
    await at('queue-slow', {}, () => { const A = globalThis.__zero.base(), P = globalThis.__vr.cur.player.pos; return A.gates[2].on && P.z > 3; }); await at('queue-friend', { friends: ['queue'] }, () => globalThis.__zero.base().helpers.find((h) => h.g.id === 'queue')?.u > 0.3); await at('nap-slow', {}, () => { const A = globalThis.__zero.base(); const P = globalThis.__vr.cur.player.pos; return A.gates[3].on && P.z > 16 && P.x > -7; }); await at('door', { friends: ['plate', 'keys', 'queue', 'nap'] }, () => globalThis.__zero.base().endT > 0 && globalThis.__zero.base().endT < 0.7);
  }) },
];
