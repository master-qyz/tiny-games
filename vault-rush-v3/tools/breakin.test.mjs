// 破门演出里能单独算的：每套几秒、第一次演哪套、再来挑哪套、慢动作；还有几条写法上的规矩（不许掷骰子、说的话不超长）
import test from 'node:test';
import a from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { BREAK } from '../src/data/tune/heist.js';
import { OPEN } from '../src/data/tune/street.js';
import { actOf, lasts, slowmo, timeline } from '../src/heist/breakin/pick.js';

const src = (p) => readFileSync(new URL('../src/' + p, import.meta.url), 'utf8');

test('头一次 8 到 10 秒，再来 3.5 到 5 秒', () => {
  for (const id of BREAK.first) { const s = lasts(id, 'full'); a.ok(s >= 8 && s <= 10, `${id} 全套 ${s.toFixed(2)}`); } for (const id of BREAK.pool) { const s = lasts(id, 'short'); a.ok(s >= 3.5 && s <= 5, `${id} 短版 ${s.toFixed(2)}`); }
  for (const id of BREAK.pool) for (const m of ['full', 'short']) { const T = timeline(id, m); a.ok(T.bang < T.cut && T.cut < T.slap && T.slap < T.back && T.back < T.end, id); let p = T.cut; for (const t of T.tries) { a.ok(t > p && t < T.slap); p = t; } }
});
test('六家银行头一次各演各的；再来按这一单的种子挑，同一单挑到同一套，不接连重样', () => {
  a.equal(new Set(BREAK.first).size, 6); a.ok(BREAK.pool.length >= 6); for (let k = 0; k < 6; k++) a.equal(actOf({ skin: k, seed: k * 99, first: true }), BREAK.first[k]);
  const n = {}; let last = null; for (let i = 1; i < 3000; i++) { const o = { seed: i * 104729 + 7, first: false, last }, id = actOf(o); a.equal(id, actOf(o)); a.notEqual(id, last); a.ok(BREAK.pool.includes(id)); n[id] = (n[id] || 0) + 1; last = id; } for (const id of BREAK.pool) a.ok(n[id] > 150, `${id} 三千单只轮到 ${n[id]} 回`);
});
test('慢动作只在门开那一下和大家举手的时候', () => { a.equal(slowmo(-1, true), 1); a.ok(slowmo(.1, false) < .5); a.equal(slowmo(.6, false), 1); a.ok(slowmo(.6, true) < 1); a.equal(slowmo(1, true), 1); });
test('开场的几场一场接一场，22 到 28 秒', () => { a.ok(OPEN.secs >= 22 && OPEN.secs <= 28); const k = ['snap', 'door', 'sign', 'mate', 'cat', 'tower', 'plan', 'cool', 'van'].map((x) => OPEN[x]); for (let i = 1; i < k.length; i++) a.ok(k[i] > k[i - 1]); a.ok(k.at(-1) < OPEN.secs - 3); });
test('演出不掷骰子；字幕和喊话每句不超过十二个汉字；桥段和登记的对得上', () => {
  const files = ['heist/breakin.js', ...readdirSync(new URL('../src/heist/breakin/', import.meta.url)).map((f) => 'heist/breakin/' + f), 'street/show/opening.js', 'street/show/openprops.js']; for (const f of files) { const s = src(f); a.ok(!/Math\.random/.test(s), f); a.ok(s.split('\n').length <= 600, f); for (const [, zh] of s.matchAll(/(?<![\w.])(?:L|tr)\('([^']*[\u4e00-\u9fff][^']*)'/g)) { const n = zh.replace(/[^\u4e00-\u9fff]/g, '').length; a.ok(n <= 12, `${f}：${zh} ${n} 个字`); } }
  const s = src('heist/breakin/acts.js'); for (const id of BREAK.pool) { a.ok(new RegExp(`^  ${id}: \\{`, 'm').test(s), id); a.ok(BREAK.acts[id].short); } for (const id of BREAK.first) a.ok(BREAK.acts[id].full, id);
});
