// 追逐小试玩的账本与存档测试（纯逻辑，不开浏览器）：node --test tools/trial.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

globalThis.__TRIAL__ = 'chase'; // 小试玩开关，得赶在 state.js 之前立起来，所以下面用动态 import
const { State } = await import('../src/game/state.js');
const { KEY, GEAR, PLAY, WAYS, TEN, freshBook, nextPlan, record, firstTen, extras, judge, verdict, copyText, prizeText, rate, renew, sync } = await import('../src/trial/log.js');
const REAL = 'vault-rush-save-v2', OLD = 'vault-rush-save-v1';

// ---------- 工具 ----------
/** 记下每一次读写的假存档 */
class SpyStore {
  constructor(init = {}) { this.m = new Map(Object.entries(init)); this.wrote = []; this.read = []; }
  getItem(k) { this.read.push(k); return this.m.get(k) ?? null; }
  setItem(k, v) { this.wrote.push(k); this.m.set(k, String(v)); }
  removeItem(k) { this.wrote.push(k); this.m.delete(k); }
}
const rngOf = (seed) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
/** 造一单打完的样子。take 拿没拿，secs 响铃到开走（没响铃给 null） */
function done(book, { take = true, secs = 12, busted = false, how = 'leap', home = take && !busted, van = 1e5, rate = null, near = 2.4, ...more } = {}) {
  const plan = nextPlan(book), cargo = van ? [{ type: 'cash', value: van - (home ? 5e4 : 0) }] : []; if (home) cargo.push({ type: 'trophy', value: 5e4, quality: 0.8 });
  const run = { plan, cargo, busted, grabs: busted ? 4 : 0, stats: { insure: 0.6 }, chase: { ...plan, cut: take ? plan.cut : null, took: take, clock: false, secs: busted ? null : secs, home, q: home ? 0.8 : null, shield: 0, flash: 0, grabs: busted ? 4 : 0, near, close: false, how: busted ? 'busted' : how, ...more } };
  const r = record(book, run); r.rate = rate; return r;
}
const of = (book, id) => judge(book).find((x) => x.id === id);

// ---------- 排单 ----------
test('排单：第一单固定正门加右边；四种轮完再洗；从不连着重复', () => {
  for (let seed = 1; seed <= 300; seed++) {
    const book = freshBook(), rng = rngOf(seed), seq = [];
    for (let i = 0; i < 40; i++) { const p = nextPlan(book, rng); seq.push(`${p.cut}-${p.spot}`); book.last = book.queue.shift(); }
    assert.equal(seq[0], 'front-right');
    for (let i = 1; i < seq.length; i++) assert.notEqual(seq[i], seq[i - 1], `种子 ${seed} 第 ${i + 1} 单和上一单一样`);
    for (let i = 0; i < seq.length; i += 4) assert.deepEqual([...seq.slice(i, i + 4)].sort(), [...WAYS].sort(), '每四单四种各一次');
  }
});
test('排单：只看不打不会往下走，放弃的单重开还是同一种；同一单不会记两次', () => {
  const s = new State(new SpyStore()); s.load();
  const a = s.createRun(1), b = s.createRun(1); assert.deepEqual(a.plan, b.plan); assert.equal(s.d.chase.n, 0);
  record(s.d.chase, a); record(s.d.chase, a); assert.equal(s.d.chase.n, 1); assert.notDeepEqual(s.createRun(1).plan, a.plan);
});

// ---------- 记账 ----------
test('记账：四种结局、失手保住六成、没人追过记空', () => {
  const book = freshBook();
  assert.equal(done(book).how, 'leap'); assert.equal(done(book, { how: 'door' }).how, 'door');
  const bust = done(book, { busted: true, van: 1e5 }); assert.equal(bust.how, 'busted'); assert.equal(bust.kept, 6e4); assert.equal(bust.van, 1e5); assert.equal(bust.home, false); assert.equal(bust.took, true);
  const none = done(book, { take: false, secs: null, van: 0, near: null }); assert.equal(none.how, 'empty'); assert.equal(none.near, null); assert.equal(none.secs, null); assert.equal(done(book, { near: 99 }).near, null);
});
test('记账：钟先走完才去拿的，另写抱起后几秒；标准仍按铃响到开走', () => {
  const book = freshBook(); done(book, { secs: 31.2, takeSecs: 13.4, clock: true }); done(book, { secs: 12, takeSecs: 12.5 });
  const t = copyText(book); assert.match(t, /31\.2 秒扑上车（钟先走完的，抱起后 13\.4 秒）/); assert.equal(t.match(/抱起后/g).length, 1); assert.equal(of(book, 'secs').n, 1);
});
test('开打条件只有一份：外壳开单和规则进场用的是同一组数', () => { const s = new State(new SpyStore()); s.load(); const r = s.createRun(1); assert.deepEqual([r.time, r.stats.hearts, r.stats.flash, r.stats.insure], [PLAY.time, PLAY.hearts, PLAY.flash, PLAY.insure]); });
test('记账：规则那边什么都没填，也能记出一行', () => {
  const book = freshBook(), r = record(book, { cargo: [{ type: 'trophy', value: 100, quality: 0.5 }], busted: false, grabs: 2 });
  assert.equal(r.took, true); assert.equal(r.home, true); assert.equal(r.q, 0.5); assert.equal(r.grabs, 2); assert.equal(r.secs, null); assert.ok(copyText(book).includes('第 1 单'));
});
test('记账：打再多单，存档也有上限，前十单一直都在', () => {
  const book = freshBook(); for (let i = 0; i < 200; i++) done(book);
  assert.equal(book.n, 200); assert.equal(book.runs.length, 60); assert.deepEqual(firstTen(book).map((r) => r.i), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]); assert.equal(book.runs.at(-1).i, 200); assert.equal(extras(book).length, 50);
});

// ---------- 四条标准 ----------
test('标准：正好压线算过', () => {
  const book = freshBook();
  for (const secs of [8, 18, 12, 9, 10, 17.9]) done(book, { secs }); done(book, { secs: 25, rate: 'tell' }); done(book, { take: false, secs: null, how: 'door' }); done(book, { take: false, busted: true }); done(book, { take: false, busted: true });
  const v = verdict(book); assert.deepEqual(v.list.map((x) => [x.id, x.n, x.state]), [['took', 7, 'ok'], ['secs', 6, 'ok'], ['bust', 2, 'ok'], ['tell', 1, 'ok']]); assert.equal(v.ok, true); assert.equal(v.pass, 4);
});
test('标准：差一点就是没过', () => {
  const book = freshBook();
  for (const secs of [7.9, 18.1, 12, 9, 10]) done(book, { secs }); done(book, { secs: 11, busted: true }); done(book, { take: false, secs: 12 }); done(book, { take: false, busted: true }); done(book, { take: false, busted: true }); done(book, { take: false });
  const v = verdict(book); assert.deepEqual(v.list.map((x) => [x.id, x.n, x.state]), [['took', 6, 'no'], ['secs', 3, 'no'], ['bust', 3, 'no'], ['tell', 0, 'no']]); assert.equal(v.done, true); assert.equal(v.ok, false);
});
test('标准：没打满时，已成定局的先判，其余写还没定', () => {
  const book = freshBook(); for (const x of judge(book)) assert.equal(x.state, 'wait');
  for (let i = 0; i < 4; i++) done(book, { take: false, secs: null }); assert.equal(of(book, 'took').state, 'no', '剩六单全拿也凑不够七单'); assert.equal(of(book, 'secs').state, 'wait'); assert.equal(of(book, 'bust').state, 'wait');
  for (let i = 0; i < 3; i++) done(book, { busted: true }); assert.equal(of(book, 'bust').state, 'no'); assert.equal(verdict(book).done, false); assert.equal(verdict(book).ok, false);
});
test('标准：只看前十单，加玩的不算', () => {
  const book = freshBook(); for (let i = 0; i < TEN; i++) done(book, { take: false, secs: null });
  const was = JSON.stringify(judge(book)); for (let i = 0; i < 12; i++) done(book, { rate: 'tell' }); assert.equal(JSON.stringify(judge(book)), was); assert.equal(verdict(book).ok, false);
});

// ---------- 复制出去的文字 ----------
test('复制：没打、打一半、打满、加玩，都是看得懂的纯文字', () => {
  const book = freshBook(); assert.match(copyText(book), /打了 0 \/ 10 单[\s\S]*还没有打过/);
  done(book, { secs: 12.4, rate: 'tell' }); done(book, { busted: true }); done(book, { take: false, secs: null, how: 'door' });
  let t = copyText(book, '（触屏）'); assert.match(t, /打了 3 \/ 10 单/); assert.ok(!/标准|过了|没过|还没定/.test(t), '没打满十单不给看标准'); assert.match(t, /第 1 单，封正门，12\.4 秒扑上车，没被抓，镇店货到手 80%，保安最近 2\.4 米，带走 \$10万，想讲给别人听/); assert.match(t, /第 2 单，.*失手，被抓 4 次，镇店货丢了/); assert.match(t, /第 3 单，没封路，没响铃，驾驶门开走/); assert.match(t, /（触屏）$/);
  for (let i = 3; i < 12; i++) done(book); t = copyText(book); assert.match(t, /十单打完/); assert.equal(t.match(/（标准：/g).length, 4); assert.match(t, /加玩的，不算进上面四条：\n第 11 单/);
  for (const bad of ['undefined', 'null', 'NaN', '[object', '<', 'trophy', '宝物', '镇馆之宝']) assert.ok(!t.includes(bad), `不该出现 ${bad}`);
});

test('失手那一单，镇店货已经在车上：不写“到手”，写保住六成', () => {
  const book = freshBook(), r = done(book, { busted: true, home: true }); assert.equal(r.home, true); assert.equal(prizeText(r), '在车上，保住六成'); const t = copyText(book); assert.match(t, /镇店货在车上，保住六成/); assert.ok(!t.includes('到手'));
});
test('钟先走完才去拿的单子：标准照旧，旁边另写从抱起算有几单在时限里', () => {
  const book = freshBook(); done(book, { secs: 22, takeSecs: 12, clock: true }); done(book, { secs: 30, takeSecs: 20, clock: true }); for (let i = 0; i < 8; i++) done(book, { secs: 12, takeSecs: 12.5 });
  const x = of(book, 'secs'); assert.equal(x.n, 8); assert.match(x.note, /有 2 单.*1 单在 8 到 18 秒里/); assert.match(copyText(book), /有 2 单是钟先走完才去拿的/); const none = freshBook(); done(none); assert.equal(of(none, 'secs').note, '');
});
test('评价：再点一下是收回', () => { const book = freshBook(), r = done(book), v = book.rev; rate(book, r, 'ok'); assert.equal(r.rate, 'ok'); rate(book, r, 'tell'); assert.equal(r.rate, 'tell'); rate(book, r, 'tell'); assert.equal(r.rate, null); assert.equal(book.rev, v + 3, '每改一回都记一笔，别的标签页才认得出哪边新'); });

// ---------- 存档 ----------
/** 同一个浏览器里开两个标签页：两份 State 共用一个存储 */
function tabs() { const store = new SpyStore(), a = new State(store), b = new State(store); a.load(); b.load(); return { a, b, kept: () => JSON.parse(store.m.get(KEY)).chase }; }
const oneMore = (s) => { sync(s); done(s.d.chase); s.save(); }; // main.js 的 finishHeist 就是这么三步
test('两个标签页：旧页自动存盘，不会把新页打的几单盖掉，还会跟着换成新的', () => {
  const { a, b, kept } = tabs(); oneMore(a); assert.equal(kept().n, 1); for (let i = 0; i < 3; i++) oneMore(b); assert.equal(kept().n, 4); assert.equal(a.d.chase.n, 1);
  a.save(); assert.equal(kept().n, 4, '旧页存一次盘，四单还在'); assert.equal(a.d.chase.n, 4, '旧页手里也换成新的了'); oneMore(a); assert.equal(kept().n, 5); assert.deepEqual(kept().runs.map((r) => r.i), [1, 2, 3, 4, 5]);
});
test('两个标签页：一边打完一单，另一边正好也打完，两单都记上', () => { const { a, b, kept } = tabs(); oneMore(a); oneMore(b); assert.deepEqual(kept().runs.map((r) => r.i), [1, 2]); });
test('两个标签页：清掉重来以后，旧页那本盖不回来；评价也不会被盖掉', () => {
  const { a, b, kept } = tabs(); for (let i = 0; i < 3; i++) oneMore(b); a.save(); rate(b.d.chase, b.d.chase.runs[2], 'tell'); b.save(); a.save(); assert.equal(kept().runs[2].rate, 'tell');
  renew(b.d.chase); b.save(); assert.equal(kept().n, 0); a.save(); assert.equal(kept().n, 0, '旧页还捏着三单，存盘时换成清空后的'); assert.equal(a.d.chase.n, 0); oneMore(a); assert.equal(kept().n, 1);
});
test('两个标签页：老版本留下的账本没有这两个数，也读得了、比得出', () => {
  const store = new SpyStore({ [KEY]: '{"v":1,"settings":{},"seen":{},"chase":{"v":1,"n":0,"runs":[],"queue":["vault-left"],"last":null}}' }), a = new State(store), b = new State(store); a.load(); b.load(); oneMore(b); a.save(); assert.equal(JSON.parse(store.m.get(KEY)).chase.n, 1);
});
const real = JSON.stringify({ v: 1, cash: 987654, level: 9, up: { backpack: 1 }, biz: { a: 3 }, seen: { door_1: true }, settings: { music: 0.2, sfx: 0.3, quality: 'low', tier: 'low', shake: 0.5, junk: 7 }, last: 5 });
test('存档：从头玩到尾，一次都不写正式存档，也不碰 V1', () => {
  const store = new SpyStore({ [REAL]: real, [OLD]: '{"v":1,"cash":5}' }), s = new State(store); s.load();
  for (let i = 0; i < 11; i++) { const run = s.createRun(1); run.cargo.push({ type: 'cash', value: 100 }); record(s.d.chase, run); s.save(); }
  s.reset(); s.save(); assert.equal(store.m.get(REAL), real); assert.equal(store.m.get(OLD), '{"v":1,"cash":5}');
  const keys = new Set(store.wrote); assert.ok(keys.has(KEY)); assert.ok(!keys.has(REAL)); assert.ok(!keys.has(OLD)); assert.ok(!store.read.includes(OLD), 'V1 连读都不读');
});
test('存档：第一次只抄音量、画质、震动；以后不再看正式存档', () => {
  const store = new SpyStore({ [REAL]: real }), s = new State(store); s.load();
  assert.deepEqual(s.d.settings, { music: 0.2, sfx: 0.3, quality: 'low', tier: 'low', shake: 0.5 }); assert.equal(s.d.cash, 0); assert.equal(s.d.level, 1); assert.deepEqual(s.d.up, GEAR); assert.deepEqual(s.d.biz, {}); assert.ok(!s.d.seen.door_1, '破门演出从头算');
  s.d.settings.music = 0.7; s.save(); store.read.length = 0; const again = new State(store); again.load(); assert.equal(again.d.settings.music, 0.7); assert.ok(!store.read.includes(REAL));
});
test('存档：正式存档坏了、没有、或者浏览器不让存，都照样能开', () => {
  for (const bad of ['', '{', '[]', '{"v":9}', '{"v":1,"settings":{"music":"大","quality":"x","shake":99}}']) { const s = new State(new SpyStore({ [REAL]: bad })); s.load(); assert.deepEqual(s.d.settings, { music: 0.6, sfx: 0.9, quality: 'auto', tier: null, shake: 1 }, bad); }
  const s = new State(null); s.load(); assert.equal(s.createRun(1).plan.cut, 'front');
});
test('存档：账本和下一单存得住、读得回；自己的存档坏了就从头来', () => {
  const store = new SpyStore(), s = new State(store); s.load(); for (let i = 0; i < 3; i++) done(s.d.chase, { rate: 'ok' }); s.d.seen.door_1 = true; s.save();
  const t = new State(store); t.load(); assert.deepEqual(t.d.chase, s.d.chase); assert.deepEqual(t.createRun(1).plan, s.createRun(1).plan); assert.ok(t.d.seen.door_1);
  store.m.set(KEY, '{"v":1,"chase":{"v":1,"runs":"x"}}'); const u = new State(store); u.load(); assert.equal(u.d.chase.n, 0);
});

// ---------- 固定条件 ----------
test('开单：不管要哪家银行，都是同一套固定条件', () => {
  const s = new State(new SpyStore({ [REAL]: real })); s.load();
  for (const bank of [0, 1, 4]) {
    const run = s.createRun(bank, { seed: 7 }); assert.equal(run.bankId, 1); assert.equal(run.stats.hearts, 3); assert.equal(run.stats.flash, 1); assert.equal(run.stats.insure, 0.6); assert.equal(run.time, 100); assert.equal(run.intel.id, 'none');
    assert.equal(run.trophyTaken, false); assert.equal(run.jobText, ''); assert.equal(run.jobReward, 0); assert.ok(!run.job.test()); assert.ok(['front', 'vault'].includes(run.plan.cut)); assert.ok(['left', 'right'].includes(run.plan.spot));
  }
  assert.equal(s.claimOffline()?.amount || 0, 0, '没有离线收入');
});

// ---------- 正式版不受影响 ----------
test('src/trial 里被正式文件引用的模块，顶层只写字面量（否则开关关着时成品会变）', () => {
  for (const f of ['log.js', 'help.js']) for (const line of readFileSync(new URL(`../src/trial/${f}`, import.meta.url), 'utf8').split('\n')) if (/^(export )?const \w+ = /.test(line) && !/=>/.test(line)) assert.ok(!/\w\(|\bnew /.test(line.replace(/\/\/.*$/, '').replace(/'[^']*'/g, "''")), `${f}: ${line.slice(0, 80)}`);
});
test('打包：开关开着时不许往正式版的目录里构建；build:pages 自己会把开关关掉', async () => {
  process.env.VITE_TRIAL = 'chase'; const { default: conf } = await import('../vite.config.js'), page = conf.plugins.find((p) => p.name === 'trial-page'), root = new URL('..', import.meta.url).pathname, go = (outDir) => page.configResolved({ command: 'build', root, build: { outDir } });
  assert.throws(() => go('../docs/vault-rush-v2'), /不能往正式版的目录里构建/); assert.throws(() => go('/tmp/x/vault-rush-v2/'), /不能/); go('../docs/vault-rush-chase'); go('dist'); page.configResolved({ command: 'serve', root, build: { outDir: 'dist' } });
  const { scripts } = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')); assert.match(scripts['build:pages'], /^VITE_TRIAL= vite build /); assert.match(scripts['build:chase'], /^VITE_TRIAL=chase .*vault-rush-chase/);
});
