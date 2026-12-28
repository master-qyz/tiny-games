// 老街的界面外壳：小票加得平、每样买得到的东西都有一页一行、七页的名字和图标都在：node --test tools/shell.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';

registerHooks({ load: (url, ctx, next) => (/\.css(\?|$)/.test(url) ? { format: 'module', source: '', shortCircuit: true } : next(url, ctx)) }); // 样式在 node 里不用管
const { SOON } = await import('../src/data/ready.js'), { fresh } = await import('../src/game/fresh.js'), { createRun } = await import('../src/game/run.js'), { settle } = await import('../src/game/settle.js');
/* 页面文件一装进来就会往根上写几张纸纹：给一个什么都接得住的假页面。要等 i18n 先装好，它靠有没有页面判断在哪儿跑 */ const any = () => new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => '' : k === Symbol.iterator ? function* () {} : k === 'then' ? undefined : any()), set: () => true, apply: () => any(), construct: () => any() }); for (const k of ['document', 'window', 'matchMedia', 'Image', 'ResizeObserver', 'localStorage', 'addEventListener', 'location', 'requestAnimationFrame']) globalThis[k] ??= any(); globalThis.Node ??= class {};
const { ICON, PIC, lines } = await import('../src/street/ui/result.js'), { LOOT } = await import('../src/data/loot.js'), { TABS, PAGES, INDOOR } = await import('../src/street/ui/shell.js'), M = await import('../src/street/ui/model.js'), { readdirSync } = await import('node:fs'), HAVE = new Set(); for (const f of readdirSync(new URL('../src/ui/icons/', import.meta.url))) { const m = await import('../src/ui/icons/' + f); for (const o of [m.ICONS, m.ALIAS]) for (const k in o || {}) HAVE.add(k); }
const { GEAR_IDS } = await import('../src/data/gear.js'), { TALENT_IDS } = await import('../src/data/talents.js'), { PLAZA_BUY, SHOP_IDS } = await import('../src/data/street.js');
SOON.clear();

const PLAN = { beat: null, treat: null, on: [], big: null, act: 0, mini: null, lamp: null, fixed: null };
/** 打一单，拿它的小票。end：win | bust | road | quit */
function bill({ runs = 4, noodle = 1, end = 'win', value = 21000, ch = 2, place = 'savings', ...o } = {}) {
  const d = fresh(0); Object.assign(d, { seed: 5, cash: 1000 }); d.story.ch = ch; d.stat.runs = d.stat.wins = runs; d.street.shops.noodle = noodle; Object.assign(d.street.shops, o.shops); delete o.shops; const c = { id: 'x', place, kind: 'bank', tier: 1, manifest: 'plain', seed: 99, hint: null, hits: false, bounty: null, pay: 0, shadow: null, badge: null, script: null, ...o.card }; delete o.card;
  const r = createRun(d, c, { take: !!c.bounty, force: { relic: null, plan: PLAN } }); for (let i = 0; i < 6; i++) r.cargo.push({ type: i ? 'cash' : 'gold', value: value / 6, n: 1, slots: .5 });
  r.how = { bust: 'busted', quit: 'quit' }[end] || 'door'; r.busted = end === 'bust'; r.quit = end === 'quit'; r.escaped = end === 'win'; r.used = 100; r.roadSecs = 80; r.alarmAt = 60; Object.assign(r, o); return settle(d, r).snap || d.street.snap;
}
const near = (s) => { const sum = lines(s).reduce((a, x) => a + x.v, 0); assert.ok(Math.abs(sum - s.total) <= 3, `小票逐行加起来 ${sum}，到手写的是 ${s.total}：${JSON.stringify(lines(s).map((x) => [x.t, x.v]))}`); };

test('页面里写死的图标名都画过，没有一个空白格子', async () => {
  const { readFileSync } = await import('node:fs'), dir = new URL('../src/street/ui/', import.meta.url), bad = []; for (const f of [...readdirSync(dir).filter((x) => x.endsWith('.js')), ...readdirSync(new URL('pages/', dir)).map((x) => 'pages/' + x)]) for (const m of readFileSync(new URL(f, dir), 'utf8').matchAll(/\bicon\('([a-z0-9_]+)'/g)) if (!m[1].endsWith('_') && !HAVE.has(m[1])) bad.push(`${f}：${m[1]}`); for (const [k, v] of Object.entries({ ...Object.fromEntries(Object.keys(LOOT).map((k) => [k, k])), ...ICON, ...PIC })) if (!HAVE.has(v)) bad.push(`小票上的 ${k}：${v}`); assert.deepEqual(bad, []);
});
test('小票：每一行加起来就是到手的数，得手、失手、没逃掉、提前收工、掉了货、擦车、开了店都一样', () => {
  near(bill()); near(bill({ end: 'bust' })); near(bill({ end: 'road', lost: 3000 })); near(bill({ end: 'quit' })); near(bill({ lost: 4200, nearMiss: 5, nearCash: 900 })); near(bill({ stars: 4, shops: { grocer: 3, gallery: 2, apprais: 2, laundry: 2 } })); near(bill({ stars: 4, end: 'road', lost: 2000, nearMiss: 3, nearCash: 500, shops: { grocer: 3, laundry: 3 } }));
});
test('第一单：到手不是 0，点亮面馆的钱另算一行，不混在到手里', () => {
  const s = bill({ runs: 0, noodle: 0, value: 7400, ch: 1, place: 'corner' }); near(s); assert.ok(s.total > 0, `到手 ${s.total}`); assert.ok(s.bill?.length === 1 && s.bill[0].v < 0, JSON.stringify(s.bill)); assert.ok(!lines(s).some((x) => x.v === s.bill[0].v)); assert.ok(s.cash.after >= 0);
});
test('每样买得到的东西都落在七页里的一页，目标点了也到得了', () => {
  for (const k of [...GEAR_IDS.map((x) => 'gear:' + x), ...TALENT_IDS.map((x) => 'tal:' + x), ...SHOP_IDS.map((x) => 'shop:' + x), ...PLAZA_BUY.map((x) => 'plaza:' + x)]) { const w = M.pageOf(k); assert.ok(PAGES.includes(w.page), `${k} → ${w.page}`); assert.ok(w.item, k); const d = fresh(0), n = M.next(d, k); assert.ok(n.say.length === 2 && n.say.every((x) => typeof x === 'string'), `${k} 没写现在、以后`); assert.ok(n.max > 0 && n.name, k); }
  for (let ch = 1; ch <= 7; ch++) for (const runs of [0, 1, 3, 30]) { const d = fresh(0); d.story.ch = ch; d.stat.runs = runs; if (runs) d.street.shops.noodle = 1; const g = M.goal(d); assert.ok(!g || PAGES.includes(g.go.page), JSON.stringify(g)); }
});
test('七页：名字不重、都有图标；车库的三页在名单里；一分钱没有的时候红点是零', () => {
  assert.equal(TABS.length, 7); assert.equal(new Set(TABS.map((t) => t[1])).size, 7); assert.ok(INDOOR.every((k) => PAGES.includes(k))); for (const t of TABS) assert.ok(HAVE.has(t[2] || 'tab_' + t[0]), `${t[0]} 没有图标 ${t[2] || 'tab_' + t[0]}`);
  const d = fresh(0); assert.deepEqual([M.dots(d).gear, M.dots(d).van, M.dots(d).skill, M.dots(d).street], [0, 0, 0, 0]); d.cash = 1e9; d.stat.runs = 3; d.street.shops.noodle = 1; assert.ok(M.dots(d).gear === M.CAT.length && M.dots(d).van === M.VAN.length);
});

test('面板开着，从哪个近景切回总览都不会退进雾里', async () => {
  const { ShellCam, widen } = await import('../src/street/ui/view.js'), { PerspectiveCamera } = await import('three'), { SHOTS } = await import('../src/data/town.js'), { readFileSync } = await import('node:fs');
  const far = Math.min(...[...readFileSync(new URL('../src/street/light.js', import.meta.url), 'utf8').matchAll(/fog: \['#[0-9a-f]{6}', [\d.]+, ([\d.]+)/g)].map((m) => +m[1])); assert.ok(far > 40, '雾的远处没读到');
  for (const [name, W, H, r] of [['电脑', 1280, 800, { x: 640, y: 70, w: 640, h: 730 }], ['平板横', 1180, 820, { x: 615, y: 70, w: 565, h: 750 }], ['平板竖', 820, 1180, { x: 0, y: 70, w: 820, h: 380 }], ['手机竖', 390, 844, { x: 0, y: 62, w: 390, h: 215 }], ['手机横', 844, 390, { x: 510, y: 52, w: 334, h: 338 }]]) {
    const make = () => { const c = new ShellCam(new PerspectiveCamera(30, W / H, .5, 420)); c.still = true; return c; }, a = make(); a.frame(W, H, r); const want = a.cur.d;
    assert.ok(want < far * .8, `${name} 总览离 ${want.toFixed(1)} 米，雾到 ${far} 米就全白了`);
    for (const from of Object.keys(SHOTS).filter((k) => !['over', 'photo'].includes(k))) { const c = make(); c.frame(W, H, r); c.to(from, 0); c.frame(W, H, r); c.to('over', 0); assert.ok(Math.abs(c.cur.d - want) < .01, `${name} 从 ${from} 切回总览离 ${c.cur.d.toFixed(1)} 米，该是 ${want.toFixed(1)}`); assert.deepEqual(c.rect, r); }
    const w = widen(r, W, H); assert.ok(Math.abs(w.x + w.w / 2 - r.x - r.w / 2) < .01 && Math.abs(w.y + w.h / 2 - r.y - r.h / 2) < .01, '放宽了中心也不能挪');
  }
});
