// 突发「修路」不开浏览器的那一半：占多长、放在哪、飞得过掉得进、警车掉坑、同一颗种子一模一样：node --test tools/night5.test.mjs
// 路上的逻辑是真的（bots/roadlab.mjs 把画面、声音换成空壳）。运钞车、喷淋要有银行场景，在 tools/story/events2.mjs 里。
import test from 'node:test';
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { roadlab } from './bots/roadlab.mjs';

const ROOT = resolve(new URL('..', import.meta.url).pathname), lab = await roadlab(ROOT), { MODS } = await import('../src/escape/modlist.js'), { ROAD } = await import('../src/data/tune.js'); MODS['night/roadwork'] = (await import('../src/escape/mods/night/roadwork.js')).default;
const UP = { cargo: 10, engine: 7, armor: 7, tires: 5, nitro: 6 }, mod = (E) => E.mods.list.find((m) => m.id === 'night/roadwork'), STOP = Symbol('stop');
/** 开一趟；each 返回 STOP 就不开了 */
const trip = async (bank, seed, each, up = {}) => { try { return await lab.trip({ bank, wins: 2, up: { ...UP, ...up }, skill: 'normal', seed, set: { mods: { heist: [], escape: ['night/roadwork'] } }, each: (E, t) => { if (each(E, t) === STOP) throw STOP; } }); } catch (e) { if (e !== STOP) throw e; } };
/** 把车摆到第一个坑跟前 34 米，按 how 开过去：ramp 对正冲坡、side 从旁边开进坑、free 走没挖的那边 */
const pass = async (how, v, up = {}, bank = 2) => {
  const o = { air: 0 }; let a = null; await trip(bank, 7919, (E, t) => {
    const m = mod(E), van = E.van, p = m.pits[0]; if (t < 3) { van.hp = van.maxHp; return null; } if (!a) { a = { near: E.run.nearCash, lost: E.run.lost, nitro: van.nitro }; van.s = p.ramp - 34; van.nitro = 0; van.boosting = false; } for (const q of E.police.list) q.s = van.s - 400; E.traffic.list.length = 0; van.hp = van.maxHp;
    if (!van.air) van.v = v; van.vx = 0; const x = how === 'ramp' ? p.x : how === 'free' ? -p.sd * 3 : van.s < p.s0 + 1 ? p.x - p.sd * 4.6 : p.x - p.sd * 1.4; if (van.s < p.s1 + 8) van.x = x; o.flat ||= van.flat > 0; if (van.air) o.air = Math.max(o.air, van.airT); if (van.s < p.s1 + 30 || (van.air && van.s < p.s1 + 260)) return null; // 等落了地再算账
    Object.assign(o, m.n, { cash: (E.run.nearCash - a.near) / E.nearPay, lost: (E.run.lost - a.lost) / (E.gross - a.lost), flat: van.flat > 0 || o.flat }); return STOP;
  }, up); return o;
};

test('五家银行都放得下：占一成四上下、离终局三百米以外、不挨窄道、段落首尾相接', async () => {
  for (const bank of [1, 2, 3, 4, 5]) for (const seed of [3, 4]) await trip(bank, seed, (E) => {
    const S = E.plan.sections, i = S.findIndex((x) => x.type === 'roadwork'), body = S.at(-1).s0, x = S[i], k = i >= 0 && (x.s1 - x.s0) / body; assert.ok(i >= 0, `第 ${bank + 1} 家没放上`); assert.ok(k > 0.06 && k < ROAD.roadwork.share + 0.07, `占 ${k.toFixed(2)}`); assert.ok(body - x.s1 >= 300); assert.notEqual(S[i - 1]?.type, 'narrow'); assert.notEqual(S[i + 1]?.type, 'narrow'); S.forEach((q, j) => j && assert.equal(q.s0, S[j - 1].s1));
    const m = mod(E); assert.ok(m.pits.length >= 1 && m.pits.length <= 4); m.pits.forEach((p, j) => { assert.ok(p.s1 < x.s1 && p.ramp > x.s0); if (j) assert.equal(p.sd, -m.pits[j - 1].sd, '一左一右轮着来'); assert.ok(E.track.half(p.ramp) + p.sd * p.x * -1 + 2.3 > 0); }); return STOP;
  });
});
test('冲上土坡飞过去：两份特技钱、不掉货', async () => { for (const v of [30, 45, 60]) { const r = await pass('ramp', v); assert.equal(r.fly, 1, `每秒 ${v} 米没飞过去：${JSON.stringify(r)}`); assert.equal(r.fall, 0); assert.ok(r.cash >= 4, `特技钱 ${r.cash}`); assert.ok(r.lost < 0.001, `飞过去掉了 ${r.lost}`); } });
test('太慢就飞不过去，掉坑里', async () => { const r = await pass('ramp', 14); assert.equal(r.fly, 0); assert.equal(r.fall, 1); });
test('从旁边开进坑：爆胎，掉百分之三的货，一个坑只掉一回；防爆胎不瘪，坑还是坑', async () => { const r = await pass('side', 40, { tires: 1 }), k = await pass('side', 40); assert.equal(r.fall, 1); assert.ok(r.flat, '没爆胎'); assert.equal(k.fall, 1); assert.ok(!k.flat); assert.ok(r.lost > 0.015 && r.lost < 0.045, `掉了 ${r.lost}`); });
test('走没挖的那边：什么事都没有', async () => { const r = await pass('free', 40); assert.deepEqual([r.fly, r.fall, r.flat], [0, 0, false]); assert.ok(r.lost < 0.001); });
test('真开几趟：警车会掉坑里；同一颗种子两趟一样', async () => { let cops = 0; const run = async (s) => { let n = null; const r = await trip(2, s, (E) => { n = { ...mod(E).n }; }); return { ...n, ok: r.ok, T: r.T, lost: +r.lost.toFixed(4) }; }; for (const s of [11, 12, 13]) cops += (await run(s)).cops; assert.ok(cops > 0); assert.deepEqual(await run(11), await run(11)); });

// ---------------------------------------------------------------- 连环劫两站之间那几笔账（页面在 ui/kit/chain.js，走一遍在 tools/story/chain.mjs）
const { mend, tills, goHome, done } = await import('../src/game/chain.js'), { CHAIN } = await import('../src/data/tune.js'), { fresh } = await import('../src/game/fresh.js');
test('站间修车：只补不扣，伤得越重补得越多，满的还是满的', () => { assert.equal(mend(1), 1); assert.equal(mend(), 1); let b = -1; for (let d = 0; d <= 1.001; d += 0.1) { const v = mend(d); assert.ok(v >= d - 1e-9 && v <= 1 && v > b - 1e-9); assert.ok(Math.abs(v - (d + (1 - d) * CHAIN.repair)) < 1e-9); b = v; } });
test('每站进账：按先后排，中途退出的那家补在最后', () => { const d = fresh(9); d.stat.pay = [[5, 1, 1, 100, 1], [5, 1, 1, 200, 1], [5, 1, 1, 300, 1]]; assert.deepEqual(tills(d, 2), [200, 300]); assert.deepEqual(tills(d, 3), [100, 200, 300]); assert.deepEqual(tills(d, 3, 0), [200, 300, 0]); assert.deepEqual(tills(d, 1, 0), [0]); });
test('回家：临时道具清空、串散了，打成几家算几家', () => { const d = fresh(9); d.chain = { n: 3, temp: ['horn'], used: ['corner', 'savings'], step: 'pick' }; assert.equal(goHome(d), 2); assert.equal(d.chain, null); assert.equal(goHome(d), 1, '头一家打完没往下走也算一家'); d.chain = { n: CHAIN.max, temp: [], used: [], step: 'cards' }; done(d, true); assert.equal(d.chain, null, '满四站自己散'); d.chain = { n: 2, temp: [], used: [], step: 'cards' }; done(d, true); assert.equal(d.chain.n, 3); });
