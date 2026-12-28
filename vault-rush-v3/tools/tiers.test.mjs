// 前三家二、三档的规矩：摆位、数字、挑假箱子、模型的面数、插件登记。真跑一遍在 tools/bot-tiers.mjs。node --test tools/tiers.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { BEATS, TIER_RULES } from '../src/data/chapters.js';
import { NOISE, RULE, TIER } from '../src/data/tune.js';
import { TIERS } from '../src/data/spots.js';
import { MAPS } from '../src/data/maps/index.js';
import { HOOKS } from '../src/heist/mods.js';
import { table } from '../src/core/mods.js';
import { auditTiers } from './map/tiers.mjs';

// 贴图要画布：给个什么都接得住的假画布，几何照样是真的
const nop = () => {}, ctx = new Proxy({}, { get: (_, k) => (k === 'measureText' ? () => ({ width: 1 }) : k === 'getImageData' || k === 'createImageData' ? (a, b, w, h) => ({ data: new Uint8ClampedArray(4 * (w || a) * (h || b)) }) : /Gradient|Pattern/.test(String(k)) ? () => ({ addColorStop: nop }) : nop), set: () => true });
const el = () => ({ width: 1, height: 1, style: {}, dataset: {}, classList: { add: nop, remove: nop, toggle: nop }, append: nop, appendChild: nop, setAttribute: nop, addEventListener: nop, getContext: () => ctx }); globalThis.Node ||= class {}; globalThis.addEventListener ||= nop; globalThis.matchMedia ||= () => ({ matches: false, addEventListener: nop }); globalThis.location ||= { search: '', href: '', hash: '' }; globalThis.localStorage ||= { getItem: () => null, setItem: nop }; globalThis.document ||= { createElement: el, createElementNS: el, head: el(), body: el(), documentElement: el(), querySelector: () => null, getElementById: () => null, addEventListener: nop };

const MINE = ['corner', 'savings', 'jewel'], ids = MINE.flatMap((p) => TIER_RULES[p]), DIR = new URL('../src/heist/mods/tier/', import.meta.url), mods = Object.fromEntries(await Promise.all(ids.map(async (id) => [id, await import(new URL(id + '.js', DIR))])));
const rng = (n) => () => (n = (n * 16807) % 2147483647) / 2147483647, tris = (o) => { let n = 0; o.traverse((m) => { if (m.isMesh) n += m.geometry.index.count / 3; }); return n; };

test('摆位：不压东西、绕得开、每间房还走得到', () => { for (const id of MINE) assert.deepEqual(auditTiers(id).bad, [], id); });
test('六条都有文件、有登记、钩子名字没写错', () => {
  const T = table(Object.fromEntries(ids.map((id) => ['./mods/tier/' + id + '.js', mods[id]]))); for (const id of ids) {
    const C = mods[id].default; assert.equal(typeof C, 'function', id); assert.equal(C.order, 300, id + ' 的次序'); assert.ok([...(T.keys?.() ?? Object.keys(T))].includes('tier/' + id), id + ' 没登记上');
    for (const k of Object.getOwnPropertyNames(C.prototype)) if (HOOKS[k]) assert.equal(typeof Object.getOwnPropertyDescriptor(C.prototype, k).value, 'function', `${id}.${k} 占了钩子的名字`);
  }
  for (const f of readdirSync(DIR)) { const src = readFileSync(new URL(f, DIR), 'utf8'); assert.ok(!/Math\.random/.test(src), f + ' 用了 Math.random'); }
});
test('每条都有头一晚的那句话，两种字都不长', () => { for (const p of MINE) for (const t of ['tier2', 'tier3']) { const [zh, en] = BEATS[`${p}.${t}`]; assert.ok(zh && zh.length <= 14, zh); assert.ok(en && en.length <= 44, en); } });
test('等级和秒数：假箱子、红地板、被看见都是 2 级', () => {
  for (const k of ['fakebox', 'tile', 'spotted']) assert.equal(NOISE.lv[k], 2, k); assert.equal(TIER.dummy.sec, 5); assert.equal(TIER.tiles.sec, 5); assert.equal(RULE.clerk.sec, 2);
  assert.ok(TIER.clerk.pause >= RULE.gap, '背过身的时间够溜过去'); assert.ok(TIER.shutter.warn >= 3); assert.ok(TIER.dog.run < TIER.dog.ear && RULE.dog.give > TIER.dog.run, '打哈欠时跑得开');
});
test('押钞员绕一圈里，两头歇的时间占两成多：总等得到空当', () => { const { clerk } = TIERS.corner, [a, b] = clerk.ways[0], walk = (Math.hypot(a[0] - b[0], a[1] - b[1]) * 2) / TIER.clerk.v; assert.ok(TIER.clerk.pause / (walk + TIER.clerk.pause) > 0.22, String(walk)); });

test('挑假箱子：总数对、每面墙最多一半、保险柜不掺假、同一个种子挑的一样', () => {
  const { pickFakes } = mods.dummy, make = (walls) => walls.flatMap((n, w) => Array.from({ length: n }, (_, i) => ({ wall: w, i, safe: false }))).concat([{ wall: 99, safe: true }]);
  for (const walls of [[6, 6, 6], [6, 6], [6], [6, 6, 6, 6, 6]]) for (let s = 1; s <= 200; s++) {
    const l = make(walls), n = l.length - 1, f = pickFakes(l, rng(s)); assert.equal(f.size, Math.max(TIER.dummy.min, Math.round(n * TIER.dummy.part))); assert.ok(![...f].some((b) => b.safe));
    walls.forEach((k, w) => assert.ok([...f].filter((b) => b.wall === w).length <= k * RULE.dummy.halfWall)); assert.deepEqual([...pickFakes(l, rng(s))], [...f]);
  }
  assert.equal(pickFakes([{ wall: 0 }], rng(3)).size, 0); assert.equal(pickFakes([], rng(3)).size, 0); // 只有一只的墙不掺假，不然整面都是假的
});

test('模型：面数不超；狗的节点和任务表一样；垫子是单独一件', async () => {
  const { createDog, PIVOT } = await import('../src/art/dog.js'), dog = createDog(), body = tris(dog.root); assert.ok(body > 500 && body <= 3000, `狗 ${body} 面`); assert.ok(tris(dog.bed) < 1200, `垫子 ${tris(dog.bed)} 面`); assert.deepEqual(Object.keys(PIVOT).sort(), ['belly', 'earL', 'earR', 'head', 'jaw', 'legBL', 'legBR', 'legFL', 'legFR', 'tail']);
  let bedIn = false; dog.root.traverse((o) => (bedIn ||= o === dog.bed)); assert.ok(!bedIn, '狗走了垫子要留下');
  for (const w of [{ sleep: 1, bed: 1 }, { sit: 1, wag: 1 }, { hang: 1 }, { yawn: 1, ear: 1 }]) { Object.assign(dog.want, { sleep: 0, bed: 0, sit: 0, wag: 0, hang: 0, yawn: 0, ear: 0 }, w); for (let i = 0; i < 60; i++) dog.animate(1 / 30, { speed: i % 6 }); dog.root.updateMatrixWorld(true); dog.root.traverse((o) => assert.ok(o.matrixWorld.elements.every(Number.isFinite), JSON.stringify(w))); }
  const { counterShutter } = mods.shutter, p = counterShutter(11.6), all = Object.values(p).reduce((a, m) => a + tris(m), 0); assert.ok(all <= 4000, `卷帘 ${all} 面`); assert.deepEqual(Object.keys(p).sort(), ['bar', 'frame', 'lamp', 'slats']);
  const marks = 18 * tris(mods.dummy.scratches()) + tris(mods.dummy.springFist()), shine = tris(mods.dummy.shinyPlate()); assert.ok(marks <= 4000 && shine < 200, `划痕 ${marks}`); assert.ok(tris(mods.clerk.cashBox()) < 900); const n = mods.fakeart.copperCorners().index.count / 3; assert.ok(n * 4 <= 4000, `包角 ${n}`);
});
test('规矩里要的地图尺寸都在：卷帘挡得住柜台整排、狗窝不在院子里', () => { const M = MAPS.corner, r = TIERS.corner.shutter.solid[0]; assert.ok(r[2] - r[0] >= 5); assert.equal(M.rows?.[TIERS.savings.dog.at[0][1]]?.includes(','), M.rows ? false : undefined); });
