// 路上的提示和飘字：同一时间只亮一块、按谁先撞上排、隔够秒数、来不及的不说；飘字一列一列排、同一件事数字往上加；头几单的折扣表。
//   node tools/say.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { CUE, FLOAT, ESCAPE } from '../src/data/tune.js';

const el = () => ({ style: { setProperty() {} }, classList: { add() {}, remove() {} }, kids: [], textContent: '', append(...k) { for (const x of k) { x.up = this; this.kids.push(x); } }, remove() { const i = this.up?.kids.indexOf(this); if (i >= 0) this.up.kids.splice(i, 1); }, setAttribute() {} });
const { Say } = await import('../src/escape/say.js'), { Floats, shout } = await import('../src/escape/floats.js');
globalThis.Node ??= class {}; globalThis.document = { createElement: el, createTextNode: (t) => ({ textContent: t }) }; // 装完模块再假装有页面：i18n.js 看见 document 会去读网址

/** 假的一关：只有时间和会记账的牌子 */
const world = () => { const g = { t: 10, on: [], hud: { sign: (b) => g.on.push([+g.t.toFixed(2), b.kind, b.text, b.dir]), hush: () => g.on.push([+g.t.toFixed(2), 'off']) } }; g.say = new Say(g); return g; };
const run = (g, secs, each) => { for (let i = 0; i < secs * 60; i++) { g.t += 1 / 60; each?.(g.t); g.say.update(); } };

test('两秒里来五条：一块一块亮，每两块至少隔 CUE.gap 秒', () => {
  const g = world(); for (const [t, k] of [['甲', 2], ['乙', 2.6], ['丙', 3.4], ['丁', 4.4], ['戊', 5.6]]) g.say.sign(t, 'left', 2, k); run(g, 8);
  const L = g.say.log; assert.ok(L.length >= 3); for (let i = 1; i < L.length; i++) assert.ok(L[i][0] - L[i - 1][0] >= CUE.gap - 1e-6, `${L[i - 1]} → ${L[i]}`);
});
test('谁先撞上谁先说，不看谁先喊', () => { const g = world(); g.say.sign('占着', 'up', 2, 1); g.say.sign('远的', 'left', 2, 5); g.say.sign('近的', 'right', 2, 2.4); run(g, 6); assert.deepEqual(g.say.log.map((x) => x[2]), ['占着', '近的', '远的']); });
test('轮到的时候已经来不及看：不说了', () => { const g = world(); g.say.ribbon('大场面', '', { eta: 3 }); g.say.sign('晚了', 'up', 2, 1.2); run(g, 6); assert.deepEqual(g.say.log.map((x) => x[2]), ['大场面']); });
test('红飘带亮着，黄牌等着', () => { const g = world(); g.say.ribbon('大场面', '', { eta: 3, secs: 2.4 }); g.say.sign('后头的', 'left', 2, 4); run(g, 6); const [a, b] = g.say.log; assert.equal(b[2], '后头的'); assert.ok(b[0] - a[0] >= CUE.ribbon - 1e-6); });
test('同一句再喊一遍：接着亮，不重新蹦', () => { const g = world(); g.say.sign('钉刺带', 'left', 2, 2); run(g, .5); g.say.sign('钉刺带', 'left', 2, 2); run(g, 4); assert.equal(g.say.log.length, 1); });
test('刚说过话就说不上话，隔够了才行；结束时全收掉', () => { const g = world(); assert.ok(g.say.clear); g.say.sign('甲', 'up', 2, 2); assert.ok(!g.say.clear && g.say.busy); run(g, CUE.gap + .1); assert.ok(g.say.clear); g.say.end(); assert.ok(!g.say.busy); assert.equal(g.on.at(-1)[1], 'off'); });

const POP = 1.22, pops = () => { const g = { engine: { w: 1280, h: 800 }, vanAt: () => ({ x: 640, y: 500 }) }, F = new Floats(g, el()); return { F, texts: (i) => F.col[i].kids.map((x) => x.textContent) }; };
test('半秒里掉几笔钱：合成一个数；隔久了另起一行', () => {
  const { F, texts } = pops(), lost = (n) => F.say('-$' + n, 'bad', 1, { key: 'lost', n, join: FLOAT.join, fmt: (k) => '-$' + k }); lost(16); F.update(.3); lost(55); assert.deepEqual(texts(0), ['-$71']); F.update(FLOAT.join + .1); lost(9); assert.deepEqual(texts(0), ['-$71', '-$9']);
});
test('“又糊住 1 辆”连着来五回：一行，写 5', () => { const { F, texts } = pops(); for (let i = 0; i < 5; i++) { F.say('又糊住 1 辆', 'good', .9); F.update(.2); } assert.deepEqual(texts(1), ['又糊住 5 辆']); F.say('Olé! ×2', 'gold'); F.say('Olé! ×3', 'gold'); assert.equal(texts(1).at(-1), 'Olé! ×3'); });
test('带钱的话不乱加；坏消息在左、好消息在右；一列最多 FLOAT.rows 行', () => {
  const { F, texts } = pops(); F.say('擦车 +$120', 'good'); F.say('擦车 +$130', 'good'); assert.deepEqual(texts(1), ['擦车 +$120', '擦车 +$130']); for (let i = 0; i < 9; i++) F.say('话' + '甲乙丙丁戊己庚辛壬'[i], 'good'); assert.equal(texts(1).length, FLOAT.rows); assert.equal(texts(0).length, 0);
  F.update(FLOAT.life + .1); assert.equal(texts(1).length, 0);
});
// 竖屏手机：一个字十五像素宽、一行二十五高
const phone = (W = 390, H = 664) => { const mk = () => { const e = el(); Object.defineProperty(e, 'offsetWidth', { get: () => [...e.textContent].reduce((n, c) => n + (c > '\u2e7f' ? 22 : 13), 0) }); e.offsetHeight = 25; e.keys = []; e.animate = (k) => e.keys.push(k); return e; }, was = document.createElement; document.createElement = mk; const g = { engine: { w: W, h: H }, vanAt: () => ({ x: W / 2, y: 400 }) }, F = new Floats(g, el()); return { g, F, done: () => { document.createElement = was; } }; };
/** 每行此刻占多宽多高（k = 放大几倍）；左列让下去的也算上 */
const boxes = (F, k = 1) => [0, 1].flatMap((i) => { let y = F.y[i] - (i ? 0 : F.down); return F.rows[i].toReversed().map((r) => { const c = F.x[i] + r.dx, w = (r.el.offsetWidth / 2) * (k > 1 ? r.pop : 1), b = { i, t: r.text, x0: c - w, x1: c + w, y0: y, y1: y + 25 }; y += 28; return b; }); });
test('竖屏手机：蹦到最大那一下也不出屏幕；左右撞上了左边整列往下让，谁也不压谁；左边空了再回原位', () => {
  for (const W of [320, 390]) { const { g, F, done } = phone(W), clash = () => { const B = boxes(F); return B.some((a, i) => B.some((b, j) => j > i && a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1)); };
    F.say('撞了 -$7,100', 'bad', 1, { key: 'lost', n: 71, fmt: (n) => '-$' + n }); assert.equal(F.down, 0, '没撞上就不动'); F.say('人群堵住 2 辆警车', 'good'); assert.ok(!clash(), JSON.stringify(boxes(F))); assert.ok(F.down >= 25); F.say('-$9', 'bad'); assert.ok(!clash()); F.say('压线入库 +$993', 'gold', 1.2); assert.ok(!clash());
    for (const b of boxes(F, POP)) assert.ok(b.x0 >= 0 && b.x1 <= W, `${W} 宽：${b.t} ${b.x0.toFixed(0)}–${b.x1.toFixed(0)}`); for (const r of F.rows.flat()) assert.ok(r.el.keys.every((k) => k.every((q) => (q.opacity ?? 1) < 1 || (q.scale ?? 1) <= r.pop + 1e-9)), r.text);
    F.update(FLOAT.life + .1); F.say('-$5', 'bad'); assert.equal(F.down, 0, '左边空过一回，回到原位'); F.say('$12', 'good'); assert.ok(!clash()); g.over = true; F.settle(); assert.ok(!clash(), '结局横幅底下也不叠'); done(); }
});
test('撒钱的大字：蹦到最大（1.3 倍）也整句留在竖屏里；宽屏上不缩', () => {
  for (const w of [320, 390]) for (const [t, n] of [['哗——哗——！！', 8], ['整条街都疯了！！！', 9]]) { const [k, half] = shout(t, 1.6, w); assert.ok(n * 27 * k * 1.3 <= w - 8, `${w} 宽：${t} ${(n * 27 * k * 1.3).toFixed(0)}`); assert.ok(k > 0.9 && half <= w / 2); }
  assert.equal(shout('TOTAL CHAOS!!!', 1.6, 390)[0], 1.6); assert.equal(shout('整条街都疯了！！！', 1.8, 750)[0], 1.8);
});
test('头几单的折扣：第 2~4 单比平常轻，第 7 单以后比平常重，中间不倒着走', () => { for (const k of ['road', 'cop']) { const l = ESCAPE.fresh[k]; assert.equal(l[0], 1); for (let i = 1; i <= 3; i++) assert.ok(l[i] < 1); assert.ok(l.at(-1) > 1 && l[6] >= 1); for (let i = 2; i < l.length; i++) assert.ok(l[i] >= l[i - 1]); } });

test('同帧优先报方向，横穿同向合报，方向变了不合并，急事再多人也读得完', () => {
  const g = world(), S = g.say; S.sign('不打方向', 'up', 2, 2); for (let i = 0; i < 3; i++) S.sign('路口横穿', 'left', 2, 2 + i / 2);
  S.sign('路口横穿', 'right', 2, 4); run(g, 5);
  assert.deepEqual(S.log.map((x) => [x[2], x[3]]), [['连着3个路口', 'left'], ['路口横穿', 'right']]);
  let i = 0; run(g, 150, () => { if (++i % 30 === 0) S.sign('险情' + i, i % 60 ? 'left' : 'right'); });
  assert.ok(S.log.length > 20);
  for (let k = 1; k < S.log.length; k++) { assert.ok(S.log[k][0] - S.log[k - 1][0] >= 2 - 1e-6); if (k >= 12) assert.ok(S.log[k][0] - S.log[k - 12][0] >= 60 - 1e-6); }
});
test('警车看原来的时钟，不等字牌读完才出场', () => {
  const g = world(); g.say.sign('路口', 'left'); run(g, 1.1); assert.equal(g.say.clear, true); g.say.sign('后车', 'right'); assert.equal(g.say.log.length, 1); run(g, 1.1); assert.equal(g.say.log.length, 2);
});
