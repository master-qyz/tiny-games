// 自动画质：假一块显卡，照真代码走完两局，看每一段从哪一级起步、卡几秒。真毛病是这么来的：老街一流畅就升回最高，下一单进银行又从头卡一遍
import { test } from 'node:test';
import assert from 'node:assert/strict';
globalThis.document ??= { hidden: false }; globalThis.matchMedia ??= () => ({ matches: false }); globalThis.localStorage ??= { getItem: () => null, setItem() {} };
const { Engine } = await import('../src/core/engine.js');

const TIER = [.22, .42, 1], SC = [1, .85, .7], cost = (l, base, cpu = 4) => Math.max(cpu, base * TIER[Math.floor(l / 3)] * (.25 + .75 * SC[2 - (l % 3)] ** 2));
/** M：最高档下每种场景画一帧要几毫秒。返回每一段 { sc, from, to, slow } */
function walk(M, plan, q = 'high') {
  let now = 0; const real = performance.now; performance.now = () => now;
  try {
    const e = Object.create(Engine.prototype); Object.assign(e, { auto: true, quality: q, scale: 1, learned: null, stood: {}, kind: '', fails: {}, fall: null, locked: false, calm: 0, frozen: false, _fps: { t: 0, n: 0, bad: 0, good: 0, sum: 0 }, _apply() {}, resize() {}, onlearn() {} });
    return plan.map(([sc, secs]) => { e.rest(sc); for (let i = 0; i < 2 && !e.locked; i++) if (!e._judge(cost(e.level, M[sc], 0) + (M.cpu || 4), e.level, e.stood[sc])) break; now += 1500; e.calm = now + 4000; Object.assign(e._fps, { t: 0, n: 0, bad: 0 }); const from = e.level, lv = Engine.prototype._level; let t = 0, slow = 0, sw = 0; e._level = (...a) => { sw++; lv.apply(e, a); }; while (t < secs) { let ms = Math.max(16.7, cost(e.level, M[sc], M.cpu)); if (M.sync) ms = Math.ceil(ms / 16.7 - .02) * 16.7; now += ms; t += ms / 1000; if (ms > 21.3) slow += ms / 1000; e._adapt(ms / 1000); } delete e._level; return { sc, sw, from, to: e.level, slow: Math.round(slow) }; });
  } finally { performance.now = real; }
}
const NIGHTS = [['street', 20], ['heist', 70], ['escape', 60], ['street', 60], ['heist', 80], ['escape', 60], ['street', 60], ['heist', 80]], say = (r) => r.map((x) => `${x.sc} ${x.from}→${x.to} 卡 ${x.slow} 秒`).join(' | ');

const GRID = []; for (const heist of [12, 16, 20, 25, 30, 36, 45, 60, 80]) for (const cpu of [4, 8, 12]) for (const k of [.5, .8, 1.1]) for (const q of ['high', 'mid', 'low']) GRID.push([{ heist, escape: heist * .9, street: heist * k, cpu }, q]);
test('第二局、第三局进银行不比第一局卡：画质不会偷偷升回带不动的那一档', () => {
  for (const [M, q] of GRID) { const r = walk(M, NIGHTS, q), h = r.filter((x) => x.sc === 'heist'); assert.ok(h[1].slow <= h[0].slow + 1 && h[2].slow <= h[0].slow + 1, `${JSON.stringify(M)} ${q}：` + say(r)); }
});
test('一开幕就在带得动的那一档：不拿玩家的头十几秒来试', () => { let n = 0; for (const [M, q] of GRID) for (const x of walk(M, NIGHTS, q)) if (x.slow > 9) n++; assert.ok(n <= GRID.length * NIGHTS.length * .02, `${n} 段卡了 9 秒以上`); });
test('带得动的机器一直是最高档；老街轻，照样给最好的画面', () => {
  assert.ok(walk({ heist: 8, escape: 8, street: 6 }, NIGHTS).every((x) => x.from === 8 && x.to === 8 && !x.slow));
  const r = walk({ heist: 30, escape: 28, street: 8, cpu: 2 }, NIGHTS); assert.ok(r.filter((x) => x.sc === 'street').every((x) => x.to === 8), say(r));
});
test('脚本慢、被垂直同步锁在 30 帧的机器：试过一次就认了，后面几局不再来回换档', () => {
  for (const heist of [12, 20, 36, 60]) for (const cpu of [18, 24]) for (const q of ['high', 'mid']) { const r = walk({ heist, escape: heist * .9, street: heist * .5, cpu, sync: true }, NIGHTS, q), h = r.filter((x) => x.sc === 'heist'); assert.ok(h[1].sw <= 1 && h[2].sw <= 1, `${heist}/${cpu}/${q}：` + r.map((x) => `${x.sc} ${x.from}→${x.to} 换 ${x.sw}`).join(' | ')); }
});
test('平板：自动档从 mid 起步，试画很轻松就往更清晰的几级升，没撑住就退回并记住；稳稳 30 帧、主线程又忙，就往下降，不当成省电锁帧', () => {
  const mm = globalThis.matchMedia; globalThis.matchMedia = () => ({ matches: true }); let now = 0; const real = performance.now; performance.now = () => now;
  try {
    const e = Object.create(Engine.prototype); Object.assign(e, { learned: 'high', scale: 1, kind: 'heist', calm: 0, frozen: false, _fps: {}, _apply() {}, resize() {} }); e.setQuality('auto'); assert.equal(e.quality, 'mid'); const l = e.level;
    e._judge(7, l); assert.equal(e.level, l, '余量不够就不升'); e._judge(6, l); assert.equal(e.level, 6); e._judge(1, 6); assert.equal(e.level, 8); assert.equal(e.quality, 'mid', '只加清晰度，不换特效档');
    e._judge(8, 8); assert.equal(e.level, 8); let told; e.onlearn = (x) => { told = x; }; for (let i = 0; i < 60 * 20 && e.level === 8; i++) { now += 1000 / 45; e._adapt(1 / 45, 5); } assert.equal(e.level, 7); assert.equal(told.levels['top:heist'], 7); e._judge(1, 7); assert.equal(e.level, 7, '记下的那级以后不再试');
    let old = e.level; for (let i = 0; i < 30 * 240; i++) { now += 1000 / 30; e._adapt(1 / 30, 12); assert.ok(e.level <= old); old = e.level; } assert.equal(e.level, 0); assert.equal(e.locked, false);
  } finally { performance.now = real; globalThis.matchMedia = mm; }
});
