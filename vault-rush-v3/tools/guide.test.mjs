// 指引和买东西的手感：该教哪一步、老存档不教、大手笔才要按住、新道具能当场换上、结算说得出比上一单好在哪：node --test tools/guide.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';

registerHooks({ load: (url, ctx, next) => (/\.css(\?|$)/.test(url) ? { format: 'module', source: '', shortCircuit: true } : next(url, ctx)) });
const { SOON } = await import('../src/data/ready.js'), { fresh } = await import('../src/game/fresh.js'), { buy } = await import('../src/game/eco.js'), { parse } = await import('../src/game/save.js');
/* 页面文件一装进来就会往根上写几张纸纹：给一个什么都接得住的假页面。要等 i18n 先装好，它靠有没有页面判断在哪儿跑 */ const any = () => new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => '' : k === Symbol.iterator ? function* () {} : k === 'then' ? undefined : any()), set: () => true, apply: () => any(), construct: () => any() }); for (const k of ['document', 'window', 'matchMedia', 'Image', 'ResizeObserver', 'localStorage', 'addEventListener', 'location', 'requestAnimationFrame']) globalThis[k] ??= any(); globalThis.Node ??= class {};
const { lesson, begin } = await import('../src/street/ui/guide.js'), { heavy, FEEL, press } = await import('../src/street/ui/fx.js'), { words } = await import('../src/street/ui/said.js'), { bring, gifts } = await import('../src/street/ui/unlock.js'), { better } = await import('../src/street/ui/result.js'), { points } = await import('../src/game/level.js');
const { best, canBuy, done, goal, income, jobsTo, tips, todo } = await import('../src/street/ui/model.js');
const { fix, owned } = await import('../src/game/kit.js'), { prefs } = await import('../src/core/prefs.js');
const { next } = await import('../src/street/ui/model.js'), { guess } = await import('../src/game/guess.js'), { SHOPS, SHOP_IDS } = await import('../src/data/street.js'), { ShellCam } = await import('../src/street/ui/view.js'), { StreetCam } = await import('../src/street/cam.js'), { SHOTS } = await import('../src/data/town.js'), { PerspectiveCamera } = await import('three');
SOON.clear();

/** 第 runs 单回来、兜里 cash、经验 xp 的存档 */
const back = (runs, cash, xp = 89) => { const d = fresh(0); d.stat.runs = d.stat.wins = runs; d.cash = cash * 50; d.xp = xp; if (runs >= 5) d.street.shops.noodle = 1; if (runs >= 9) { d.street.returned.tea = 9; d.relics.home.parrot = 8; } return d; };
/** 照着教的做一遍：→ 依次教了哪几样 */
const walk = (d) => { const got = []; for (let i = 0; i < 40; i++) { const l = lesson(d); if (!l) break; got.push(l.id); if (l.id === 'go') break; if (l.id === 'kit') { d.seen['guide:kit'] = d.stat.runs; continue; } if (l.id === 'skill') while (points(d) && lesson(d)?.id === 'skill') { const k = lesson(d).key; assert.ok(buy(d, k).ok,k); } else assert.ok(buy(d, l.key).ok,l.key); if (l.id !== 'more') d.seen['guide:' + l.id] = d.stat.runs; } return got; };

test('首单只买装备，点数留到第三单', () => {
  const d = back(1,60000,900); assert.equal(lesson(d),null); begin(d); const p = points(d); assert.deepEqual(walk(d),['buy']); assert.equal(points(d),p); assert.deepEqual(walk(d),[]);
  d.stat.runs = 2; assert.deepEqual(walk(d),['van']); assert.equal(points(d),p); assert.deepEqual(walk(d),[]);
  d.stat.runs = 3; assert.deepEqual(walk(d),['skill']); assert.ok(points(d)<p); assert.deepEqual(walk(d),[]);
});
test('身家再厚，取锅当晚也买不下店',() => { const d = back(1,1e7); begin(d); d.stat.runs = 4; d.relics.home.pot = 4; d.street.loan = 'wok'; assert.deepEqual(walk(d),[]); assert.equal(canBuy(d,'shop:noodle').why,'loan'); });
test('没花完的点数留着，没教过的也不挤进下一晚',() => { const d = back(1,20000,900); begin(d); d.stat.runs = 3; assert.deepEqual(walk(d),['skill']); assert.ok(points(d)); d.stat.runs++; assert.deepEqual(walk(d),[]); });
test('先修面馆，再看道具，下次轮到茶馆',() => {
  const d = back(1,60000); begin(d); d.stat.runs = 5; d.relics.home.pot = 4; d.street.returned.noodle = 5; assert.deepEqual(walk(d),['shop']); assert.equal(d.street.shops.noodle,1);
  d.stat.runs = 6; assert.deepEqual(walk(d),['kit']); assert.deepEqual(walk(d),[]);
  d.stat.runs = 9; d.street.returned.tea = 9; d.relics.home.parrot = 8; assert.deepEqual(walk(d),['tea']); assert.equal(d.street.shops.tea,1);
});
test('钱不够就不指，主目标仍留着修店',() => { const d = back(9,0,0); d.gear.gloves = 1; d.seen['guide:on'] = 1; assert.deepEqual(walk(d),[]); assert.equal(todo(d).id,'shop'); });
test('空手回街不指买不起的按钮',() => { const d = back(1,0,0); begin(d); assert.equal(lesson(d),null); });
test('自己先买了，那一步就不演', () => { const d = back(1, 8006); assert.ok(buy(d, 'gear:backpack')); begin(d); assert.notEqual(lesson(d)?.id, 'buy'); });
test('老存档：早就打过几单，没有记号，一步都不教', () => { for (const runs of [2, 5, 80]) { const d = back(runs, 1e6, 900); begin(d); assert.equal(lesson(d), null); } });
test('旧版升上来的存档不连补两课', () => {
  const d = back(9, 9000, 900); d.gear.gloves = 2; d.seen['up:new'] = 1; begin(d); const l = walk(d); assert.deepEqual([...new Set(l)], [], l.join()); assert.equal(lesson(d), null);
  const e = back(9, 0, 0); e.gear.gloves = 4; e.seen['up:new'] = 1; begin(e); assert.equal(lesson(e), null, '没有点数、没有钱：不教');
});
test('教过没有存得住：存档检查不会把记号清掉', () => { const d = back(1, 8006); begin(d); d.seen['guide:buy'] = 1; const e = parse(JSON.parse(JSON.stringify(d))); assert.equal(e.seen['guide:buy'], 1); assert.equal(e.seen['guide:on'], 1); });

test('下一步：有技能点先提醒去用掉，用完回到主目标；没有就一直是主目标', () => {
  const d = back(3, 7000, 0); buy(d, 'gear:gloves'); d.cash = 45000; const main = goal(d); assert.equal(todo(d).id, main.id); d.xp = 300; const t = todo(d); assert.equal(t.id, 'skill'); assert.ok(canBuy(d, t.go.key).ok); while (points(d)) assert.ok(buy(d, todo(d).go.key)); assert.equal(todo(d).id, main.id);
});
test('攒钱修店的时候，下一单照样够的那部分钱先升级：连着买，买到再花就耽误了为止，每样都算做完打勾', () => {
  const d = back(9, 20600, 0); buy(d, 'gear:gloves'); d.stat.pay = [[1, 1, 1, 700000], [1, 2, 1, 750000]]; const main = goal(d); assert.equal(main.id, 'shop'); let n = 0;
  for (let t = todo(d); t.extra; t = todo(d)) { assert.match(t.id, /^up:/); assert.ok(!done(d, t)); assert.ok(buy(d, t.go.key)); assert.ok(done(d, t)); assert.ok(d.cash + income(d) >= main.need, '花过头了，下一单修不成店'); assert.ok(++n < 12); }
  assert.ok(n >= 2, `才买了 ${n} 样`); assert.equal(todo(d).id, 'shop'); d.cash = main.need; assert.equal(todo(d).id, 'shop', '修得起了就先修店');
});
test('钱一花就要多干一单才修得成店：不劝人花，直接写主目标；修店还远的时候，花了不耽误的那部分照样劝', () => {
  const d = back(9, 3000, 0); buy(d, 'gear:gloves'); d.stat.pay = [[1, 'corner', 1, 450000]]; const need = goal(d).need; d.cash = Math.ceil(need - income(d) * .8 + 15000); assert.equal(todo(d).id, 'shop', '只能花 15000，哪样都不够'); assert.equal(best(d), null, '也不打“推荐”');
  d.cash = 150000; const t = todo(d); assert.match(t.id, /^up:/); assert.equal(best(d), t.go.key, '“推荐”和“下一步”是同一样');
});
test('小票上的两条建议：修得起店先推店；差不到一单也写店，不推会耽误它的；和“下一步”永远是同一件事', () => {
  const d = back(9, 0, 0); buy(d, 'gear:gloves'); d.gear.gloves = 1; d.stat.pay = [[1, 'corner', 1, 700000]]; const need = goal(d).need; d.cash = need + 75000; let t = tips(d); assert.equal(t[0].key, 'shop:tea'); assert.equal(todo(d).id, 'shop'); assert.equal(best(d), 'shop:tea'); assert.ok(t.length < 2 || canBuy(d, t[1].key).cost <= 75000 || t[1].key.startsWith('tal:'), JSON.stringify(t));
  d.cash = need - 150000; t = tips(d); assert.ok(t.some((x) => x.key === 'shop:tea' && x.kind === 'near'), JSON.stringify(t)); for (const x of t) if (x.key.startsWith('gear:')) assert.ok(d.cash - canBuy(d, x.key).cost + income(d) * .8 >= need, x.key + ' 买了就耽误修店');
  for (let i = 0; i < 40; i++) { d.cash = i * 45000; const a = tips(d), b = todo(d); assert.ok(a.length >= 1 && a.length <= 2); if (b.extra) assert.equal(a[0].key, b.go.key, `兜里 ${d.cash}：小票说 ${a[0].key}，下一步说 ${b.go.key}`); }
});
test('要干几单：指引、票根、老街页都是一个数', () => { const d = back(2, 5000, 0); buy(d, 'gear:gloves'); const need = goal(d).need - d.cash; assert.equal(jobsTo(d, need), Math.max(1, Math.ceil(need / income(d)))); assert.equal(jobsTo(d, 1), 1); });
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
  const k = { ...fix(d,d.kit.sets[0]), items:['wok','hammer','jack','horn'],crew:[] }; assert.deepEqual(bring(d,k,'tray').drop,['wok']); assert.deepEqual(bring(d,k,'skates').drop,['jack']);
});
test('升级卡写明大家伙的用法', () => {
  const d = back(3, 0); for (const id of ['tea', 'grocer', 'noodle', 'garage']) if (SHOPS[id]) d.street.shops[id] = 1; const g = gifts(d, [{ k: 'shop', id: 'tea', from: 0, to: 1 }, { k: 'shop', id: 'grocer', from: 0, to: 1 }, { k: 'plaza', id: 'lamp' }]); assert.deepEqual(g.map((x) => x.shop).sort(), ['grocer', 'tea']);
  for (const id of ['tea', 'grocer', 'noodle']) { const n = next(d, 'shop:' + id), zero = next({ ...d, street: { ...d.street, shops: { ...d.street.shops, [id]: 0 } } }, 'shop:' + id); assert.ok(n.say[0]); assert.equal(zero.gain,n.say[0]); assert.doesNotMatch(zero.gain,/%/); }
});
test('预计收益：买了装备当场就涨，涨多少说得出；装备那一份单算', () => {
  const d = back(3, 1e6, 900), c = { place: 'corner', kind: 'bank', tier: 1 }, a = guess(d, c, fix(d, d.kit.sets[0])); assert.equal(Math.round(a.was), Math.round(a.mid), '没买就没涨'); for (const k of ['gear:backpack', 'gear:gloves', 'gear:exo']) assert.ok(buy(d, k), k); const b = guess(d, c, fix(d, d.kit.sets[0]));
  assert.ok(b.mid > a.mid * 1.03, `${a.mid} → ${b.mid}`); assert.ok(Math.abs(b.was - a.mid) < a.mid * .02); assert.ok(b.gear > 0 && b.gear < b.mid && b.lo < b.mid && b.hi > b.mid);
});
test('竖着拿手机：单店近景、街坊演你那段都离得近，不退进雾里、不退到牌坊外头；横着拿还是原来的', () => {
  const c = new ShellCam(new PerspectiveCamera(), {}), room = ([x, z]) => ({ yaw: .75, pitch: .26, fov: 32, look: [x, 1, z], w: 6.8, h: 4.4, tall: { fov: 42, w: 5.44, h: 5.4 } });
  for (const [W, H] of [[390, 844], [360, 740], [430, 932]]) for (const rect of [null, { x: 0, y: 118, w: W, h: 215 }]) {
    c.frame(W, H, rect, true); for (const id of [...SHOP_IDS, 'plinth', 'van']) { const p = c._pose(id); assert.ok(p.d <= 20.01 && p.fov <= 68.01, `${W}×${H} ${id} 离 ${p.d.toFixed(1)} 米、张 ${p.fov.toFixed(0)} 度`); const wide = (2 * Math.tan((p.fov * Math.PI) / 360) * p.d * W) / H; assert.ok(wide > SHOTS[id].w * .6, `${id} 只看得见 ${wide.toFixed(1)} 米宽`); }
    if (!rect) for (const at of [[-3.1, 1.2], [-3.1, 3.2], [-1.6, 2.6], [8.6, 2.2]]) { const p = c._pose(room(at)), z = p.z + Math.cos(p.yaw) * Math.cos(p.pitch) * p.d; assert.ok(z < 10.3, `站在 ${at} 演，镜头退到 z ${z.toFixed(1)}，在牌坊外头`); }
  }
  const flat = new StreetCam(new PerspectiveCamera(), {}); for (const k of [c, flat]) k.frame(1280, 800, { x: 660, y: 70, w: 620, h: 730 }, true); for (const id of [...SHOP_IDS, 'plinth', 'van']) assert.deepEqual(c._pose(id), flat._pose(id), id);
});
test('照着“推荐”买：第一家店第五单就修得起，第十单开大活，每次回来都有一样可买；技能点先花后花都一样，不会劝人把修店的钱花光', async () => {
  const { createRun } = await import('../src/game/run.js'), { settle } = await import('../src/game/settle.js'), { ensure } = await import('../src/game/night.js'), { bigReady } = await import('../src/game/story.js'), { advise } = await import('../src/game/advise.js'), { buy } = await import('../src/game/eco.js');
  for (const late of [false, true]) {
    const d = fresh(5); let shop = 0, big = 0; for (let n = 1; n <= 10 && !big; n++) {
      const c = ensure(d)[0], r = createRun(d, c), v = guess(d, c).mid / r.mult; for (let i = 0; i < 6; i++) r.cargo.push({ type: 'gold', value: v / 6, n: 1, slots: .5 }); Object.assign(r, { how: 'door', escaped: true, used: 80, roadSecs: 60, alarmAt: 70 }); if (r.plan.find) r.relic.state = 'van'; if (r.kit.loan) r.kitUse[r.kit.loan] = { n:1,value:v }; settle(d, r); d.street.show = []; if (bigReady(d)) { big = n; break; }
      const learn = () => { for (let i = 0; i < 20 && points(d); i++) { const a = advise(d, 'tal')[0]; if (!a?.ok || !buy(d, a.key).ok) break; } }, spend = () => { let got = 0; for (let i = 0; i < 12; i++) { const k = best(d); if (!k) break; got++; assert.ok(buy(d, k).ok, k); if (k.startsWith('shop')) shop ||= n; } assert.ok(got, `第 ${n} 单回来兜里 ${d.cash}，一样推荐都没有`); }; if (late) { spend(); learn(); } else { learn(); spend(); } if (bigReady(d)) big = n + 1;
    }
    assert.equal(shop,5); assert.equal(big,10);
  }
});
test('第一次回街的头版停得比平时短，也还念得完：标题加一句三十来个字，留两秒以上', async () => {
  const news = (await import('../src/street/show/news.js')).default, ed = { id: 'first', shot: 'noodle' }, a = news({ first: true, news: ed }).secs, b = news({ news: ed }).secs; assert.ok(b - a >= .5, `${a} ${b}`); assert.ok(a - 1.6 >= 2.2);
});

test('结局后先点灯，手里有钱、有技能点、没买过装备也不插队；全亮后照常提示', async () => {
  const { LAMP_IDS } = await import('../src/data/lamps.js'), d = back(80, 183000, 0); d.story.ended = true; d.story.ch = 8; d.street.shops.tea = 1;
  for (const [lv, xp] of [[1, 0], [0, 0], [1, 300]]) { d.gear.backpack = lv; d.xp = xp; assert.equal(goal(d).id, 'lamps'); assert.equal(todo(d).go.page, 'lamps'); }
  for (const id of LAMP_IDS) d.lamps[id] = 80; assert.equal(todo(d).id, 'skill'); d.xp = 0; assert.equal(todo(d).id, 'street');
  for (const id of SHOP_IDS) d.street.shops[id] = 3; for (const id of (await import('../src/data/street.js')).PLAZA_BUY) d.street.plaza[id] = { at: 0, on: 1 }; assert.match(todo(d).id, /^up:/);
});
