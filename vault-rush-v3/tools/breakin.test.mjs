// 破门演出里能单独算的：每套几秒、第一次演哪套、再来挑哪套、慢动作；还有几条写法上的规矩（不许掷骰子、说的话不超长）
import test from 'node:test';
import a from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { BREAK, SHOW } from '../src/data/tune/heist.js';
import { OPEN } from '../src/data/tune/street.js';
import { actOf, blocks, lasts, slowmo, timeline } from '../src/heist/breakin/pick.js';

const src = (p) => readFileSync(new URL('../src/' + p, import.meta.url), 'utf8');

test('头一次 8 到 10 秒，再来 3.5 到 5 秒', () => {
  for (const id of BREAK.first) { const s = lasts(id, 'full'); a.ok(s >= 8 && s <= 10, `${id} 全套 ${s.toFixed(2)}`); } for (const id of BREAK.pool) { const s = lasts(id, 'short'); a.ok(s >= 3.5 && s <= 5, `${id} 短版 ${s.toFixed(2)}`); }
  for (const id of BREAK.pool) for (const m of ['full', 'short']) { const T = timeline(id, m); a.ok(T.bang < T.cut && T.cut < T.slap && T.slap < T.back && T.back < T.end, id); let p = T.cut; for (const t of T.tries) { a.ok(t > p && t < T.slap); p = t; } }
});
test('六家银行头一次各演各的；再来按这一单的种子挑，同一单挑到同一套，不接连重样', () => {
  a.equal(new Set(BREAK.first).size, 6); a.ok(BREAK.pool.length >= 6); for (let k = 0; k < 6; k++) a.equal(actOf({ skin: k, seed: k * 99, first: true }), BREAK.first[k]);
  const n = {}; let last = null; for (let i = 1; i < 3000; i++) { const o = { seed: i * 104729 + 7, first: false, last }, id = actOf(o); a.equal(id, actOf(o)); a.notEqual(id, last); a.ok(BREAK.pool.includes(id)); n[id] = (n[id] || 0) + 1; last = id; } for (const id of BREAK.pool) a.ok(n[id] > 150, `${id} 三千单只轮到 ${n[id]} 回`);
});
test('赌场、豪宅、印钞厂、码头：头一次 6 到 9 秒，以后不超过 3 秒，几个点一个接一个', () => {
  const up = { casino: ['gear', 'clang', 'dud', 'fire', 'turn', 'park', 'look', 'end'], mansion: ['park', 'door', 'meet', 'slip', 'fix', 'bow', 'in', 'peek', 'back', 'end'], mint: ['bump', 'hold', 'go', 'stop', 'pop', 'park', 'btn', 'back', 'end'], port: ['pass', 'leap', 'splash', 'score', 'van', 'park', 'flash', 'boom', 'end'] };
  for (const id in SHOW) { const { full: F, short: Q } = SHOW[id]; a.ok(F.end >= 6 && F.end <= 9, id); a.ok(Q.end <= 3, id); up[id].reduce((p, k) => { a.ok(F[k] > p, `${id}.${k}`); return F[k]; }, 0); } a.ok(SHOW.casino.full.look + .12 + SHOW.casino.full.still < SHOW.casino.full.end - .4);
});
test('慢动作只在门开那一下和大家举手的时候', () => { a.equal(slowmo(-1, true), 1); a.ok(slowmo(.1, false) < .5); a.equal(slowmo(.6, false), 1); a.ok(slowmo(.6, true) < 1); a.equal(slowmo(1, true), 1); });
test('开场的几场一场接一场，22 到 28 秒', () => { a.ok(OPEN.secs >= 22 && OPEN.secs <= 28); const k = ['snap', 'door', 'sign', 'mate', 'cat', 'tower', 'plan', 'cool', 'van'].map((x) => OPEN[x]); for (let i = 1; i < k.length; i++) a.ok(k[i] > k[i - 1]); a.ok(k.at(-1) < OPEN.secs - 3); });
test('演出不掷骰子；字幕和喊话每句不超过十二个汉字；桥段和登记的对得上', () => {
  const files = ['heist/breakin.js', ...readdirSync(new URL('../src/heist/breakin/', import.meta.url)).map((f) => 'heist/breakin/' + f), ...['casino', 'mansion', 'mint', 'port'].map((f) => `heist/show/${f}.js`), 'street/show/opening.js', 'street/show/openprops.js']; for (const f of files) { const s = src(f); a.ok(!/Math\.random/.test(s), f); a.ok(s.split('\n').length <= 600, f); for (const [, zh] of s.matchAll(/(?<![\w.])(?:L|tr)\('([^']*[\u4e00-\u9fff][^']*)'/g)) { const n = zh.replace(/[^\u4e00-\u9fff]/g, '').length; a.ok(n <= 12, `${f}：${zh} ${n} 个字`); } }
  const s = src('heist/breakin/acts.js'); for (const id of BREAK.pool) { a.ok(new RegExp(`^  ${id}: \\{`, 'm').test(s), id); a.ok(BREAK.acts[id].short); } for (const id of BREAK.first) a.ok(BREAK.acts[id].full, id);
});
test('破门时客人的后脑勺不挡主角：挡在正中的不画，镜头退远才回来，站在边上的照旧', () => {
  const at = (d, s, was) => blocks({ x: 0, z: 0 }, { x: 0, z: -4 }, { x: s * d * .5, z: -d }, .5, was);
  a.ok(at(1.5, .51, false), '踹门转圈那段'); a.ok(at(2.3, .64, true), '不画了就别半路冒出来'); a.ok(at(2.5, .49, false), '随手关门那段，镜头正往前推'); a.ok(at(1, .9, false), '贴着镜头');
  a.ok(!at(2.8, .72, true), '退远了回来'); a.ok(!at(3, .6, false), '拉门那段站着看的'); a.ok(!at(1.7, .69, false), '边上的前景');
});
