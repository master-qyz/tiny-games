// 第三版的十三张地图：六家银行每家发 60 副牌逐副体检，四处特殊地点、三张零号金库图各一遍，外加裂缝、猫头门、规矩点位、停车位、房间几何。
// 跑：node --test tools/maps.test.mjs（约 10 秒）。只想看一家的细数：node tools/map/audit.mjs savings --n=200
import test from 'node:test';
import assert from 'node:assert/strict';
import { Group, Mesh } from 'three';
import { MAPS, BANKS, SPECIALS, auditBank, auditSpecial, truckSpot, world, deal, boxDist, Areas, Grid, rectOf, spanOf } from './map/audit.mjs';
import { auditCat } from './map/catdoors.mjs';
import { auditCracks, shortcut } from './map/cracks.mjs';
import { auditTiers } from './map/tiers.mjs';
import { auditZero, ZERO } from './map/zero.mjs';
import { fillMap } from '../src/data/maps/index.js';
import { MAPS as RAW_BANKS } from '../src/data/maps/banks.js';
import { MAPS as RAW_SPECIAL, NEW_FURN } from '../src/data/maps/special.js';
import { MAPS as RAW_ZERO } from '../src/data/maps/zero.js';
import { DRILL, TIERS } from '../src/data/spots.js';
import { PLACES } from '../src/data/places.js';
import { TIER_RULES } from '../src/data/chapters.js';

const HANDS = 60, clean = (bad) => assert.deepEqual(bad, [], '\n' + bad.join('\n')), ALL = Object.keys(MAPS), wall = (c) => c === '#' || c === '%';
const cells = (o) => Array.from({ length: o.n ?? 1 }, (_, k) => (o.dir === 'v' || o.side === 'E' || o.side === 'W' ? [o.at[0], o.at[1] + k] : [o.at[0] + k, o.at[1]])), ch = (m, [x, z]) => m.rows[z]?.[x];

// ---------- 数据 ----------
test('地点表里每一处都有图，图也不多', () => {
  const want = PLACES.map((p) => p.id); for (const id of want) if (id !== 'zero') assert.ok(MAPS[id], id + ' 没有图'); assert.deepEqual(ZERO.slice().sort(), ['drill', 'zero1', 'zero2']); assert.equal(ALL.length, 13);
  assert.equal(DRILL, RAW_ZERO.drill); for (const id of ALL) assert.ok(typeof MAPS[id].sign === 'string' && MAPS[id].sign, id + ' 没有招牌字');
});
test('盖着的房间：六家 2 4 4 5 4 5 共 24 间；特殊地点每间都盖着、不发牌', () => {
  assert.deepEqual(BANKS.map((b) => MAPS[b].rooms.length), [2, 4, 4, 5, 4, 5]); for (const b of BANKS) for (const r of MAPS[b].rooms) assert.ok(r.spots.length >= 5 && r.w > 0 && r.trap && r.key && /^(near|deep)$/.test(r.zone), b + r.id);
  assert.deepEqual(MAPS.casino.rooms.map((r) => r.name[0]), ['酒廊', '后台', '账房', '经理室']); for (const s of SPECIALS) for (const r of MAPS[s].rooms) assert.ok(r.lid === true && !r.spots, s + r.id);
  for (const b of BANKS) { const n = MAPS[b].rooms.filter((r) => r.jack).length; assert.ok(b === 'corner' ? n === 2 : n >= 3 && n <= 4, `${b} 有 ${n} 间能放镇店货`); }
});
test('缺省字段：每张图都有 rooms cuts cracks windows，window 就是第一扇；原图没被改过', () => {
  for (const id of ALL) {
    const m = MAPS[id], raw = { ...RAW_BANKS, ...RAW_SPECIAL, ...RAW_ZERO }[id]; for (const k of ['rooms', 'cuts', 'cracks', 'windows']) assert.ok(Array.isArray(m[k]), `${id} 没有 ${k}`); assert.equal(m.window, m.windows[0] ?? null, id);
    for (const w of m.windows) assert.ok(w.id && w.n >= 1 && /^[hv]$/.test(w.dir) && w.name.length === 2, id + ' 的窗'); for (const c of m.cracks) assert.ok(c.n >= 1 && /^[hv]$/.test(c.dir), id + ' 的裂缝'); assert.deepEqual(fillMap(id, raw), m); assert.ok(!('window' in raw && raw.window?.id), id + ' 原图被改了');
  }
  for (const b of BANKS.slice(1)) assert.deepEqual([MAPS[b].window.id, MAPS[b].window.n, MAPS[b].window.dir, MAPS[b].window.name], ['window', 1, 'h', ['侧窗', 'Side Window']]); assert.equal(MAPS.corner.window, null);
});
test('门、断点、侧窗、裂缝都开在该开的格子上', () => {
  for (const id of [...BANKS, ...SPECIALS]) {
    const m = MAPS[id], names = new Set(); for (const c of [...m.cuts, ...m.windows]) { assert.ok(!names.has(c.id), `${id} 有两个 ${c.id}`); names.add(c.id); assert.equal(c.name.length, 2); }
    for (const w of m.windows) { for (const c of cells(w)) assert.equal(ch(m, c), 'w', `${id} 侧窗 ${w.id} 不在 w 上`); if (id !== 'port') assert.ok(m.rooms.some((r) => r.id === w.room), `${id} 侧窗通进哪间`); else assert.equal(w.room, undefined); /* 码头的小闸口直接通院子 */ } assert.equal(m.rows.join('').split('w').length - 1, m.windows.reduce((a, w) => a + w.n, 0), id + ' 有没登记的 w');
    for (const c of m.cuts) { for (const at of cells(c)) assert.ok(!wall(ch(m, at)), `${id} 断点 ${c.id} 在墙里`); for (const o of c.open || []) assert.ok(m.windows.some((w) => w.id === o)); if (c.guard) assert.ok(names.has(c.guard)); }
    if (m.cuts.length) assert.ok(m.cuts[0].id === 'front' && m.cuts[0].exit, id + ' 第一处不是正门'); for (const c of m.cracks) for (const at of cells(c)) assert.ok(wall(ch(m, at)), `${id} 裂缝不在墙上`);
    for (const r of m.rooms) {
      const [a, b, c, d] = r.r; for (let z = b; z <= d; z++) for (let x = a; x <= c; x++) assert.ok('.:;'.includes(ch(m, [x, z])), `${id} ${r.id} 房 ${x},${z} 不是地面`); assert.ok(r.at[0] >= a && r.at[0] <= c && r.at[1] >= b - 0.5 && r.at[1] <= d + 0.5, `${id} ${r.id} 的字写在屋外`); assert.ok(r.doors.length, r.id + ' 没有门');
      for (const q of r.doors) for (const at of cells(q)) { assert.ok(!wall(ch(m, at)), `${id} ${r.id} 的门 ${q.id} 在墙里`); assert.equal({ N: at[1] === b - 1, S: at[1] === d + 1, W: at[0] === a - 1, E: at[0] === c + 1 }[q.side], true, `${id} ${r.id} 的门 ${q.id} 不在 ${q.side} 面`); }
    }
  }
});
test('铁锤内墙和港口的裂缝位置', () => { assert.deepEqual(BANKS.map((b) => MAPS[b].cracks.map((c) => `${c.at}${c.dir}`).join()), ['1,9h,7,9h,8,9h', '2,9h,4,9h', '1,10h,8,6v', '3,13h,13,13h', '9,10h', '13,12h']); assert.equal(MAPS.port.cracks.length, 0); });
test('每个裂口都在内墙，库内搬货或断路后同起点到车至少省六米', () => {
  const hands = { corner: [1, 0, 0], savings: [2, 2], jewel: [2, 1], central: [4, 1], museum: [0], reserve: [1] };
  for (const id of BANKS) for (const [k, c] of MAPS[id].cracks.entries()) {
    const [x, z] = c.at, h = c.dir === 'h';
    for (const d of [-1, 1]) assert.ok('.:;'.includes(MAPS[id].rows[z + (h ? d : 0)][x + (h ? 0 : d)]), id + c.at);
    const a = shortcut(id, c, hands[id][k]); assert.ok(a?.save >= 6, id + c.at + ' ' + JSON.stringify(a));
  }
});
test('新家具都写了占地，地图里用到的家具都认得', () => { for (const [k, f] of Object.entries(NEW_FURN)) assert.ok(f.w > 0 && f.d > 0 && f.h > 0, k); for (const id of ALL) assert.doesNotThrow(() => world(MAPS[id]), id); });
test('档位规矩的点位：十二条都有份', () => { for (const b of BANKS) for (const k of Object.keys(TIERS[b])) assert.ok(JSON.stringify(TIER_RULES[b]).includes(k), `${b} 的 ${k} 不在规矩表里`); assert.equal(Object.values(TIERS).flatMap((t) => Object.keys(t)).length, 12); });

// ---------- 体检 ----------
for (const b of BANKS) test(`${b}：${HANDS} 副牌过全部规矩`, () => {
  const r = auditBank(b, HANDS); clean(r.bad); assert.ok(r.lane >= 1.45 && r.empty <= 3.4);
  if (b !== 'corner') { const seen = Object.keys(r.cuts); assert.equal(seen.length, MAPS[b].rooms.filter((q) => q.jack).length, '有的房间一次都没轮上镇店货'); for (const id of seen) assert.ok(Math.max(...Object.entries(r.cuts[id]).filter((e) => e[0] !== 'n').map((e) => e[1])) === r.cuts[id].n, `${id} 房有的晚上最稳的那一处也断不得`); }
});
for (const s of SPECIALS) test(`${s}：镇店货每个位置、每处断法`, () => { const r = auditSpecial(s); clean(r.bad); assert.equal(r.spots.length, MAPS[s].spots.length); });
for (const z of ZERO) test(`${z}：关口拦得住、过得去`, () => clean(auditZero(z).bad));
for (const id of [...BANKS, ...SPECIALS]) if (MAPS[id].cracks.length) test(`${id}：裂缝墙炸开以后两边都是空地`, () => { for (const c of auditCracks(id, HANDS)) clean(c.bad); });
test('六扇猫头门：摆得下、门前空着、那一件走得到车尾', () => { for (const b of BANKS) clean(auditCat(b, 20).bad); });
test('十二条规矩的点位不压东西、不堵路', () => { for (const b of BANKS) clean(auditTiers(b).bad); });
test('运钞车停的位置不挡装卸', () => { for (const b of BANKS) clean(truckSpot(b).bad); });
test('体检真的查得出毛病：往好图里塞几样坏东西', () => {
  const good = MAPS.savings, hurt = (o, re) => { MAPS.savings = { ...good, ...o }; try { const { bad } = auditBank('savings', 4); assert.ok(bad.some((s) => re.test(s)), `${re} 没查出来：${bad.slice(0, 3)}`); } finally { MAPS.savings = good; } };
  hurt({ props: [...good.props, ['cabinet', 9, 4.6, 0]] }, /正门口有 cabinet/); hurt({ props: [...good.props, ['crates', 8.5, 10.2]] }, /够不着|通道太窄|没有一处能断|走不到/); hurt({ props: good.props.filter((p) => p[0] !== 'counter'), loot: [] }, /太空/);
  hurt({ loot: [...good.loot, ['coins', 2.7, 13.4]] }, /几何上却在 B/); hurt({ cuts: good.cuts.filter((c) => c.id === 'west') }, /没有一处能断/); hurt({ rooms: good.rooms.map((r) => ({ ...r, key: [r.key[0] + 0.6, r.key[1], 1] })) }, /钥匙没贴墙/);
});

// ---------- 房间几何（heist/rooms/areas.js） ----------
test('房间边界贴着墙面；屋里的点认得回来，门洞算屋外', () => {
  for (const id of [...BANKS, ...SPECIALS]) {
    const w = world(MAPS[id]), W = w.G.solids.filter((s) => s.tag === 'wall'); assert.equal(w.areas.on, true, id); assert.equal(w.areas.rooms.length, MAPS[id].rooms.length);
    for (const r of w.areas.rooms) {
      const holes = [...r.doors, ...w.raw.windows.map((c) => spanOf(w.G, c))], free = (x, z) => holes.every((d) => x < d.x0 - 0.1 || x > d.x1 + 0.1 || z < d.z0 - 1.2 || z > d.z1 + 1.2), near = (x, z) => Math.min(...W.map((s) => boxDist(s, x, z)));
      for (let k = 0.1; k < 1; k += 0.1) for (const [x, z] of [[r.x0 + (r.x1 - r.x0) * k, r.z0], [r.x0 + (r.x1 - r.x0) * k, r.z1]]) if (free(x, z)) assert.ok(near(x, z) < 0.21, `${id} ${r.id} 的南北边 (${x.toFixed(1)},${z.toFixed(1)}) 离墙 ${near(x, z).toFixed(2)}`);
      assert.equal(w.areas.at((r.x0 + r.x1) / 2, (r.z0 + r.z1) / 2), r); assert.equal(w.areas.under(r.x0 + 0.3, r.z0 + 0.3), r); assert.ok(r.hid && !r.grp.visible);
      for (const d of r.doors) { const x = (d.x0 + d.x1) / 2, z = (d.z0 + d.z1) / 2; assert.notEqual(w.areas.at(x - d.nx * 0.2, z - d.nz * 0.2), r, `${id} ${r.id} 的门洞被算进屋里`); assert.equal(w.areas.at(x + d.nx * 1.2, z + d.nz * 1.2), r, `${id} ${r.id} 门里一步不在屋里`); }
    }
    assert.equal(w.areas.at(w.G.start.x, w.G.start.z), null); const n = w.raw.rooms.flatMap((r) => w.areas.rooms.filter((q) => q.id !== r.id && overlaps(q, rectOf(w.G, r.r)))); assert.deepEqual(n, [], id + ' 有两间叠在一起');
  }
});
const overlaps = (a, b) => Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0) > 0.6 && Math.min(a.z1, b.z1) - Math.max(a.z0, b.z0) > 0.6;
test('锁、内门、归房、分批、盖着的货先不摆', () => {
  const m = MAPS.savings, hand = deal.build('savings', { map: m, seed: 4, plan: { locks: 2 } }), G = new Grid(deal.compose(m, hand)), A = new Areas(G, m, hand), by = Object.fromEntries(A.rooms.map((r) => [r.id, r]));
  assert.deepEqual(A.rooms.filter((r) => r.locked).map((r) => r.id).sort(), hand.locks.slice().sort()); for (const r of A.rooms) { assert.equal(r.card, hand.rooms.find((q) => q.id === r.id).card); assert.ok(r.doors.every((d) => !r.locked || d.state === 'locked')); }
  const a = by.B.doors.find((d) => d.id === 'ab'), b = by.C.doors.find((d) => d.id === 'ab'), s = {}; a.solid = s; a.state = 'open'; assert.equal(b.solid, s, '内门两边不是同一扇'); assert.equal(b.state, 'open'); assert.ok(a.nx === -b.nx && a.nx !== 0); assert.equal(a.room, by.B);
  const r = by.B, c = { x: (r.x0 + r.x1) / 2, z: (r.z0 + r.z1) / 2 }, mesh = new Mesh(); mesh.position.set(c.x, 0, c.z); assert.equal(A.own(mesh), r); assert.equal(mesh.visible, false); assert.equal(A.own(new Mesh(), G.start.x, G.start.z), null);
  const inn = new Mesh(), out = new Mesh(); inn.position.set(c.x, 0, c.z); out.position.set(G.start.x, 0, G.start.z); const got = []; assert.deepEqual(A.split([inn, out], (l) => { got.push(...l); return new Group(); }), [out]); assert.deepEqual(got, [inn]); assert.equal(r.grp.children.length, 1);
  const h = {}, pose = [c.x, 0.4, c.z, 1, 0, 0, 1, 1]; assert.equal(A.gate(h, pose), false); assert.equal(h.room, r); assert.deepEqual(h.fa, pose); assert.deepEqual(r.h, [h]); A.gate(h, pose); assert.equal(r.h.length, 1, '同一件货记了两次');
  r.hid = false; assert.equal(A.under(c.x, c.z), null); assert.equal(A.gate(h, pose), true); assert.equal(h.fa, null); assert.equal(A.gate({}, [G.start.x, 0, G.start.z, 0, 0, 0, 1, 1]), true);
});
test('没有房间的图一律放行', () => { for (const z of ZERO) { const A = new Areas(new Grid(MAPS[z]), MAPS[z]), list = [new Mesh()]; assert.equal(A.on, false); assert.equal(A.under(0, 0), null); assert.equal(A.split(list, () => assert.fail('不该合批')), list); assert.equal(A.gate({}, [0, 0, 0, 0, 0, 0, 1, 1]), true); assert.equal(A.own(list[0]), null); } });
