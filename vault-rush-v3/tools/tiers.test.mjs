// 六家二、三档的规矩：摆位、数字、挑假箱子、跟班的脚印、闸门和罩子的钟点、地秤的上限、模型的面数、插件登记。真跑一遍在 tools/bot-tiers.mjs。node --test tools/tiers.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { BEATS, TIER_RULES } from '../src/data/chapters.js';
import { NOISE, RULE, TIER } from '../src/data/tune.js';
import { LOOT } from '../src/data/loot.js';
import { TIERS } from '../src/data/spots.js';
import { MAPS } from '../src/data/maps/index.js';
import { HOOKS } from '../src/heist/mods.js';
import { table } from '../src/core/mods.js';
import { auditTiers } from './map/tiers.mjs';

// 贴图要画布：给个什么都接得住的假画布，几何照样是真的
const nop = () => {}, ctx = new Proxy({}, { get: (_, k) => (k === 'measureText' ? () => ({ width: 1 }) : k === 'getImageData' || k === 'createImageData' ? (a, b, w, h) => ({ data: new Uint8ClampedArray(4 * (w || a) * (h || b)) }) : /Gradient|Pattern/.test(String(k)) ? () => ({ addColorStop: nop }) : nop), set: () => true });
const el = () => ({ width: 1, height: 1, style: {}, dataset: {}, classList: { add: nop, remove: nop, toggle: nop }, append: nop, appendChild: nop, setAttribute: nop, addEventListener: nop, getContext: () => ctx }); globalThis.Node ||= class {}; globalThis.addEventListener ||= nop; globalThis.matchMedia ||= () => ({ matches: false, addEventListener: nop }); globalThis.location ||= { search: '', href: '', hash: '' }; globalThis.localStorage ||= { getItem: () => null, setItem: nop }; globalThis.document ||= { createElement: el, createElementNS: el, head: el(), body: el(), documentElement: el(), querySelector: () => null, getElementById: () => null, addEventListener: nop };

const MINE = ['corner', 'savings', 'jewel', 'central', 'museum', 'reserve'], ids = MINE.flatMap((p) => TIER_RULES[p]), DIR = new URL('../src/heist/mods/tier/', import.meta.url), mods = Object.fromEntries(await Promise.all(ids.map(async (id) => [id, await import(new URL(id + '.js', DIR))])));
const rng = (n) => () => (n = (n * 16807) % 2147483647) / 2147483647, tris = (o) => { let n = 0; o.traverse((m) => { if (m.isMesh) n += m.geometry.index.count / 3; }); return n; };

test('摆位：不压东西、绕得开、每间房还走得到', () => { for (const id of MINE) assert.deepEqual(auditTiers(id).bad, [], id); });
test('十二条都有文件、有登记、钩子名字没写错', () => {
  const T = table(Object.fromEntries(ids.map((id) => ['./mods/tier/' + id + '.js', mods[id]]))); for (const id of ids) {
    const C = mods[id].default; assert.equal(typeof C, 'function', id); assert.equal(C.order, 300, id + ' 的次序'); assert.ok([...(T.keys?.() ?? Object.keys(T))].includes('tier/' + id), id + ' 没登记上');
    for (const k of Object.getOwnPropertyNames(C.prototype)) if (HOOKS[k]) assert.equal(typeof Object.getOwnPropertyDescriptor(C.prototype, k).value, 'function', `${id}.${k} 占了钩子的名字`);
  }
  for (const f of readdirSync(DIR)) { const src = readFileSync(new URL(f, DIR), 'utf8'); assert.ok(!/Math\.random/.test(src), f + ' 用了 Math.random'); }
});
test('每条都有头一晚的那句话，两种字都不长', () => { for (const p of MINE) for (const t of ['tier2', 'tier3']) { const [zh, en] = BEATS[`${p}.${t}`]; assert.ok(zh && zh.length <= 14, zh); assert.ok(en && en.length <= 44, en); } });
test('铁锤的票签：升降栅栏说“砸开闸门”，押钞柜台的卷帘、断路的卷闸还是“砸开卷闸”；拿着货先提醒放下，放下了又说回自己那句', async () => {
  const { default: Hammer } = await import('../src/heist/mods/kit/hammer.js'), H = Object.assign(Object.create(Hammer.prototype), { S: { player: { held: null }, run: { kit: { has: {} } }, api: {}, alarm: false } }), of = (C, self) => { let t = null; C.prototype._target.call({ S: { interact: { add: (o) => (t = o) } }, q: { x0: 0, x1: 1 }, ...self }, { at: '9', x: 0, z: 0, x0: 0, x1: 1 }); return t; };
  const gate = of(mods.turns.default, {}), zh = '砸开闸门', en = 'Smash the gate', ok = (s) => assert.ok(s === zh || s === en, s); H.prompt(gate); ok(gate.verb); ok(H._plan(gate)[1]); H.S.player.held = { kind: 'bars' }; H.prompt(gate); assert.ok(!/闸/.test(gate.verb), gate.verb); ok(H._plan(gate)[1]); H.S.player.held = null; H.prompt(gate); ok(gate.verb);
  const bar = { kind: 'bar', verb: '砸开卷闸' }; H.prompt(bar); assert.equal(H._plan(bar)[1], '砸开卷闸');
});
test('等级和秒数：假箱子、红地板、夹手、被看见都是 2 级，地秤 3 级', () => {
  for (const k of ['fakebox', 'tile', 'dome', 'spotted']) assert.equal(NOISE.lv[k], 2, k); assert.equal(NOISE.lv.scale, 3); assert.equal(TIER.domes.sec, 5); assert.equal(TIER.scale.sec, 6); assert.equal(TIER.dummy.sec, 5); assert.equal(TIER.tiles.sec, 5); assert.equal(RULE.clerk.sec, 2);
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

test('双岗：跟班站在脚印上往回数一米半，拐弯也不抄近路；掉头认得出', () => {
  const { tailAt, turnsBack } = mods.duo, near = (a, b) => assert.ok(Math.abs(a.x - b.x) < 1e-6 && Math.abs(a.z - b.z) < 1e-6, JSON.stringify([a, b]));
  near(tailAt([{ x: 0, z: 0 }, { x: 2, z: 0 }], 3, 0, 1.5), { x: 1.5, z: 0 }); near(tailAt([{ x: 0, z: 0 }, { x: 2, z: 0 }], 2, 1, 1.5), { x: 1.5, z: 0 }); near(tailAt([{ x: 2, z: 0 }], 3, 0, 1.5), { x: 2, z: 0 }); near(tailAt([], 3, 1, 1.5), { x: 3, z: 1 });
  const way = MAPS.central.patrol[0].map(([x, z]) => ({ x, z })), n = way.length, back = way.map((p, i) => turnsBack(way[(i + n - 1) % n], p, way[(i + 1) % n])); assert.deepEqual(back, [true, false, true, false], '商业银行那条路只在两头掉头');
});
test('闸门：任何一刻至少开着一道，一人五秒、换手 0.8 秒两道都开，关着的最多等 3.4 秒', () => {
  const { gatesAt } = mods.turns, { open, lap } = TIER.turns; let both = 0, wait = 0, n = 0; for (let t = 0; t < 84; t += 0.01, n++) { const q = gatesAt(t); assert.ok(q[0].open || q[1].open, String(t)); both += q[0].open && q[1].open; for (const g of q) { assert.ok(g.left > 0 && g.left <= open + 1e-9); if (!g.open) wait = Math.max(wait, g.left); } }
  assert.ok(Math.abs((both / n) * 2 * (open - lap) - 2 * lap) < 0.05); assert.ok(wait <= open - 2 * lap + 1e-6, String(wait)); const a = gatesAt(3.2)[0]; assert.ok(a.open && Math.abs(a.left - (open - 3.2)) < 1e-9); // 灯亮几盏就是还有几秒，数得准
});
test('罩子：升着的时候够抱起镇店货（换沙袋也够），落之前闪得来得及缩手；几只不会一起落', () => {
  const { domeAt } = mods.domes, T = TIER.domes, LAP = T.up + T.down; assert.ok(T.up > 1.6 + T.warn, '软垫换沙袋 1.6 秒'); assert.ok(T.warn >= 0.5); assert.equal(domeAt(0, 0).up, true); assert.equal(domeAt(T.up + 0.01, 0).up, false); assert.ok(Math.abs(domeAt(T.up + 0.4, 0).left - (T.down - 0.4)) < 1e-9);
  for (const n of [3, 4, 6]) for (let s = 1; s < 60; s++) { const r = rng(s * 97), at = Array.from({ length: n }, (_, i) => LAP * ((i + r() * 0.4) / n)); for (let t = 0; t < LAP; t += 0.05) assert.ok(at.some((a) => domeAt(t, a).up), `${n} 只全落着`); }
});
test('地秤：十根金条、一垛钞票过得去；搬两块过十八根，四块全搬正好放巨像过去；指针顺着重量走', () => {
  const { limitOf, dialAt } = mods.scale, H = (k) => LOOT[k].heft, L = TIER.scale; assert.ok(10 * H('gold') <= limitOf(0) && 11 * H('gold') > limitOf(0)); assert.ok(H('pallet') <= limitOf(0)); assert.ok(18 * H('gold') <= limitOf(2) && 19 * H('gold') > limitOf(2)); assert.ok(H('statue') <= limitOf(4) && H('statue') > limitOf(3)); assert.equal(L.n, 4);
  let last = 9; for (let w = 0; w <= 300; w += 10) { const a = dialAt(w); assert.ok(a < last); last = a; } assert.equal(L.n % TIERS.reserve.scale.at.length, 0, '配重要能平分到两个架子上');
});
test('传送带：按一下改往大厅送；镇店货和老物件到头停住，别的掉进回收口', () => { const { beltDir, staysPut } = mods.belt; assert.equal(beltDir(0), 1); assert.equal(beltDir(3), -1); for (const k of ['trophy', 'relic', 'part']) assert.ok(staysPut({ type: k }), k); for (const k of ['cash', 'gold', 'coin', 'painting', 'jewel']) assert.ok(!staysPut({ type: k }), k); assert.ok(TIER.belt.v < 1.7, '比巡逻走得慢，逆着也走得动'); });
test('后三家的模型：每条规矩的面数不超', () => {
  const sum = (...l) => l.reduce((a, o) => a + (o.isBufferGeometry ? o.index.count / 3 : tris(o)), 0), T = mods.turns.turnGate(6), S = mods.scale, D = mods.domes, B = mods.belt;
  const gate = sum(T.fence, T.slot, T.box, T.box) * 2, scale = sum(S.scalePlate(6, 1.6), S.scaleFrame(6, 1.6), S.weightRack(), S.scaleDial(), S.scaleNeedle()) * 2 + sum(S.weightBlock()) * TIER.scale.n + sum(S.scaleRed(1, 0.4)) * 10, dome = sum(D.domeFrame()) * 3, belt = sum(B.beltFrame(11.6, 1.4), B.beltHole(1.4)) * 2 + sum(...Object.values(B.beltLever()));
  for (const [k, n] of Object.entries({ gate, scale, dome, belt })) { assert.ok(n <= 4000, `${k} ${n} 面`); }
});
