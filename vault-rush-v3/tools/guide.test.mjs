// 指引和买东西的手感：该教哪一步、老存档不教、大手笔才要按住、新道具能当场换上、结算说得出比上一单好在哪：node --test tools/guide.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';

registerHooks({ load: (url, ctx, next) => (/\.css(\?|$)/.test(url) ? { format: 'module', source: '', shortCircuit: true } : next(url, ctx)) });
const { SOON } = await import('../src/data/ready.js'), { fresh } = await import('../src/game/fresh.js'), { buy } = await import('../src/game/eco.js'), { parse } = await import('../src/game/save.js');
/* 页面文件一装进来就会往根上写几张纸纹：给一个什么都接得住的假页面。要等 i18n 先装好，它靠有没有页面判断在哪儿跑 */ const any = () => new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => '' : k === Symbol.iterator ? function* () {} : k === 'then' ? undefined : any()), set: () => true, apply: () => any(), construct: () => any() }); for (const k of ['document', 'window', 'matchMedia', 'Image', 'ResizeObserver', 'localStorage', 'addEventListener', 'location', 'requestAnimationFrame']) globalThis[k] ??= any(); globalThis.Node ??= class {};
const { lesson, begin } = await import('../src/street/ui/guide.js'), { heavy, FEEL, press } = await import('../src/street/ui/fx.js'), { words } = await import('../src/street/ui/said.js'), { bring, gifts } = await import('../src/street/ui/unlock.js'), { better } = await import('../src/street/ui/result.js'), { points } = await import('../src/game/level.js');
const { canBuy, done, goal, income, todo } = await import('../src/street/ui/model.js');
const { fix, owned } = await import('../src/game/kit.js'), { prefs } = await import('../src/core/prefs.js');
SOON.clear();

/** 第 runs 单回来、兜里 cash、经验 xp 的存档 */
const back = (runs, cash, xp = 89) => { const d = fresh(0); d.stat.runs = d.stat.wins = runs; d.cash = cash; d.xp = xp; d.street.shops.noodle = 1; return d; };
/** 照着教的做一遍：→ 依次教了哪几样 */
const walk = (d) => { const got = []; for (let i = 0; i < 12; i++) { const l = lesson(d); if (!l) break; got.push(l.id); if (l.id === 'go') break; if (l.id === 'kit') { d.seen['guide:kit'] = d.stat.runs; continue; } if (l.id === 'skill') while (points(d) && lesson(d)?.id === 'skill') assert.ok(buy(d, lesson(d).key), lesson(d).key); else assert.ok(buy(d, l.key), l.key); d.seen['guide:' + l.id] = d.stat.runs; } return got; };

test('第一单回来：买一件装备 → 花技能点 → 出发，一次一步', () => {
  const d = back(1, 8006); assert.equal(lesson(d), null, '还没开始逛就不教'); begin(d); assert.deepEqual(walk(d), ['buy', 'skill', 'go']);
});
test('兜里的钱够修店，第二步就是修店；技能点留到下一单教', () => {
  const d = back(1, 60000); begin(d); const l = walk(d); assert.deepEqual(l.slice(0, 2), ['buy', 'shop'], l.join()); assert.equal(l.at(-1), 'go'); assert.ok(!l.includes('skill'), '一趟最多两样');
  d.stat.runs = 2; d.seen['guide:go'] = 1; if (points(d)) assert.equal(lesson(d)?.id, 'skill');
});
test('第二单、第三单各补一样；教过的不再教', () => {
  const d = back(1, 8006); begin(d); walk(d); d.seen['guide:go'] = 1; d.stat.runs = 2; d.cash = 13000; d.xp = 200; const two = walk(d); assert.equal(two.length, 1, two.join()); assert.equal(two[0], 'kit'); d.stat.runs = 3; assert.ok(!walk(d).includes('kit')); d.stat.runs = 4; d.cash = 1e6; const four = walk(d); assert.ok(!four.includes('buy') && !four.includes('go'), four.join());
});
test('什么也买不起、没有技能点：直接指出发，不会卡住', () => { const d = back(1, 0, 0); begin(d); assert.equal(lesson(d)?.id, 'go'); });
test('自己先买了，那一步就不演', () => { const d = back(1, 8006); assert.ok(buy(d, 'gear:backpack')); begin(d); assert.notEqual(lesson(d)?.id, 'buy'); });
test('老存档：早就打过几单，没有记号，一步都不教', () => { for (const runs of [2, 5, 80]) { const d = back(runs, 1e6, 900); begin(d); assert.equal(lesson(d), null); } });
test('教过没有存得住：存档检查不会把记号清掉', () => { const d = back(1, 8006); begin(d); d.seen['guide:buy'] = 1; const e = parse(JSON.parse(JSON.stringify(d))); assert.equal(e.seen['guide:buy'], 1); assert.equal(e.seen['guide:on'], 1); });

test('下一步：有技能点先提醒去用掉，用完回到主目标；没有就一直是主目标', () => {
  const d = back(3, 7000, 0); buy(d, 'gear:gloves'); const main = goal(d); assert.equal(todo(d).id, main.id); d.xp = 300; const t = todo(d); assert.equal(t.id, 'skill'); assert.ok(canBuy(d, t.go.key).ok); while (points(d)) assert.ok(buy(d, todo(d).go.key)); assert.equal(todo(d).id, main.id);
});
test('攒钱修店的时候，下一单照样够的那部分钱先升级：连着买，买到再花就耽误了为止，每样都算做完打勾', () => {
  const d = back(2, 20600, 0); buy(d, 'gear:gloves'); d.stat.pay = [[1, 1, 1, 14000], [1, 2, 1, 15000]]; const main = goal(d); assert.equal(main.id, 'shop'); let n = 0;
  for (let t = todo(d); t.extra; t = todo(d)) { assert.match(t.id, /^up:/); assert.ok(!done(d, t)); assert.ok(buy(d, t.go.key)); assert.ok(done(d, t)); assert.ok(d.cash + income(d) >= main.need, '花过头了，下一单修不成店'); assert.ok(++n < 12); }
  assert.ok(n >= 2, `才买了 ${n} 样`); assert.equal(todo(d).id, 'shop'); d.cash = main.need; assert.equal(todo(d).id, 'shop', '修得起了就先修店');
});
test('兜里没几个钱：不劝人花，直接写主目标', () => { const d = back(2, 3000, 0); buy(d, 'gear:gloves'); d.cash = 3000; d.stat.pay = [[1, 1, 1, 9000]]; assert.equal(todo(d).id, 'shop'); });
test('一下花掉九成以上才要按住；买不起的不算', () => {
  assert.equal(heavy(89, 100), false); assert.equal(heavy(90, 100), false); assert.equal(heavy(91, 100), true); assert.equal(heavy(100, 100), true); assert.equal(heavy(101, 100), false); assert.equal(heavy(0, 100), false); assert.ok(FEEL.hold <= .5 && FEEL.hold >= .25);
});
/** 假按钮：只够 press 用 */
const btn = (hv = false) => { const c = new Set(); return { heavy: hv, isConnected: true, offsetWidth: 1, classList: { add: (x) => c.add(x), remove: (...x) => x.forEach((y) => c.delete(y)), contains: (x) => c.has(x) }, style: { removeProperty() {}, setProperty() {} }, setPointerCapture() {}, addEventListener() {} }; };
test('平常的东西：点一下就买一件，连着点连着买', () => { const b = btn(); let n = 0; const fn = () => n++; for (let i = 0; i < 5; i++) { press.down(b, { pointerId: 1, button: 0 }, fn); press.up(b); press.click(b, { detail: 1 }, fn, false); } assert.equal(n, 5); });
test('大手笔：点一下不买；按住设置改成“按一下”就点一下买', () => {
  const b = btn(true); let n = 0; const fn = () => n++; press.down(b, { pointerId: 1, button: 0 }, fn); press.up(b); press.click(b, { detail: 1 }, fn, false); assert.equal(n, 0); const was = prefs.tapHold; prefs.tapHold = true; press.down(b, { pointerId: 1, button: 0 }, fn); press.up(b); press.click(b, { detail: 1 }, fn, false); assert.equal(n, 1); prefs.tapHold = was;
});

test('下一单进门说什么：只说新买的，最多三句，写的是数', () => {
  const d = back(2, 1e6, 900); buy(d, 'gear:backpack'); const w = words(d); assert.ok(w.length === 1 && /\d/.test(w[0]), w.join('|')); for (const k of ['gear:gloves', 'gear:shoes', 'gear:cargo', 'gear:engine']) buy(d, k); assert.equal(words(d).length, 3);
});
test('结算：多搬了写“多搬了几样”，少了不写风凉话，第一单不比', () => {
  const s = (pieces, total, prev, used = []) => better({ pieces, total, prev, used, ok: true }); const a = s(37, 9000, { pieces: 29, total: 8000 }, [{ key: 'gear:backpack', name: '大容量背包', text: '背包 24 格', from: 0, to: 1 }]); assert.match(a?.b || '', /8/, JSON.stringify(a)); assert.ok(!s(20, 5000, { pieces: 29, total: 8000 })); assert.ok(!s(20, 5000, null));
});

test('店开张送的道具：只列真到手的；带上它一定装得进去，满了就换', () => {
  const d = back(3, 0); d.street.shops.tea = 1; d.street.shops.grocer = 1; const g = gifts(d, [{ k: 'shop', id: 'grocer', from: 0, to: 1 }, { k: 'shop', id: 'tea', from: 0, to: 1 }, { k: 'box' }]), mine = [...owned(d).items, ...owned(d).crew]; assert.ok(g.length >= 1, '两家店开张一样东西都没送');
  for (const x of g) for (const id of x.ids) { assert.ok(mine.includes(id)); const k = fix(d, d.kit.sets[d.kit.cur]), r = bring(d, k, id); assert.ok(r, `${id} 带不上`); const all = [...r.kit.items, ...r.kit.crew]; assert.ok(all.includes(id) || r.kit.seat === id, id); for (const y of r.drop) assert.ok(!all.includes(y)); }
  const k = { ...fix(d, d.kit.sets[0]), items: ['mitts', 'score'], crew: [] }; assert.deepEqual(bring(d, k, 'tray').drop, ['mitts'], '两格的换两格的就够了，不多拿一样'); assert.deepEqual(bring(d, k, 'strap').drop, ['score']);
});
