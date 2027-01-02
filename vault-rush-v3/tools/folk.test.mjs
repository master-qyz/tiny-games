// 街坊：台词够不够、长不长、任何存档都有话说；五档人数对不对；站的地方不穿东西、不叠人；路人走的路不擦东西：node --test tools/folk.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { FOLK, NAMED, SAY, holds, linesOf, pickLine, talkCtx } from '../src/data/folk.js';
import { CREW, LOOPS, SEATS, cast, headcount, onGround, seatAt } from '../src/data/cast.js';
import { EDGES, EXITS, NODES, PHASES, SHOP_AT, SPOTS } from '../src/data/town.js';
import { PART_IDS, PLAZA, PLAZA_BUY, RELICS, RELIC_IDS, SHOPS, SHOP_IDS } from '../src/data/street.js';
import { BIGJOBS } from '../src/data/bigjobs.js';
import { CHAPTERS } from '../src/data/chapters.js';
import { sites } from '../src/game/progress.js';
import { fresh } from '../src/game/fresh.js';
import { makeRng } from '../src/core/util.js';
import { Paths } from '../src/street/people/paths.js';

const hyp = Math.hypot, size = (s) => [...s].length;
/** 随机过到第 ch 章、修了 n 处的存档；处数至少够进这一章 */
function journey(seed) {
  const r = makeRng(seed), d = fresh(1), st = d.street, ch = 1 + Math.floor(r() * 7.99), low = ch > 1 ? CHAPTERS[Math.min(ch, 7) - 2].need : 2, want = low + Math.floor(r() * r() * (41 - low)); d.story.ch = ch; d.story.ended = ch === 8; st.visit = Math.floor(r() * 40); d.stat.runs = 1 + st.visit; st.shops.noodle = r() < .9 || ch > 1 ? 1 : 0;
  for (const id of PART_IDS) if (BIGJOBS[id].ch < ch) { d.story.got[id] = BIGJOBS[id].ch * 4; d.story.staff.push(BIGJOBS[id].staff); }
  for (const id of RELIC_IDS) if (r() < ch / 9) { d.relics.home[id] = 3; if (RELICS[id].home === 'plaza') st.plaza[id] = { at: 0, on: 3 }; }
  for (let i = 0; i < 900 && sites(d) < want; i++) { const k = r() < .55; if (k) { const id = r.pick(SHOP_IDS), lv = st.shops[id]; if (lv === 0 && SHOPS[id].open <= ch) st.shops[id] = 1; else if (lv === 1 && SHOPS[id].two <= ch) st.shops[id] = d.relics.home[SHOPS[id].relic] ? 3 : 2; } else { const id = r.pick(PLAZA_BUY); if (!st.plaza[id] && PLAZA[id].ch <= ch) st.plaza[id] = { at: Math.floor(r() * SPOTS[id].length), on: 1 + Math.floor(r() * d.stat.runs) }; } }
  if (ch >= 4 && r() < .5) st.plaza.tiger = { at: 0, on: 5 }; if (ch >= 5 && r() < .5) st.plaza.bed = { at: 0, on: 5 };
  st.tier = d.story.ended ? 5 : PHASES.filter((p) => p.id < 5 && p.from <= sites(d)).at(-1).id; st.snap = { ok: r() < .7, busted: r() < .2, rich: r() * 2.4, fell: r() < .3 ? 5 : 0, dive: r() < .2, dodges: Math.floor(r() * 3), downs: 0, smashed: Math.floor(r() * 2), loud: Math.floor(r() * 4), near: Math.floor(r() * 12), dent: r() }; if (r() < .4 && ch > 4) d.story.seen.fakecat = 1; return d;
}
const SAVES = Array.from({ length: 600 }, (_, i) => journey(i + 1));

test('台词：有名字的每人至少 6 句，公用的至少 3 句；中文不超过 12 个字；一句不重；条件都看得懂', () => {
  const seen = new Map(), ctx = talkCtx(fresh(1)); for (const [id, f] of Object.entries(FOLK)) {
    assert.ok(f.name.length === 2 && f.say.length >= (NAMED.includes(id) ? 6 : 3), `${id} 只有 ${f.say.length} 句`);
    for (const x of f.say) { const [zh, en] = x.slice(-2); assert.ok(size(zh) <= 12, `${id}「${zh}」${size(zh)} 个字`); assert.ok(en && !/[\u3400-\u9fff]/.test(en) && en.length <= 52, `${id}「${zh}」的英文 ${en.length}`); assert.ok(!seen.has(zh), `${id} 和 ${seen.get(zh)} 都说「${zh}」`); seen.set(zh, id); if (x.length === 3) holds(x[0], ctx); }
  }
  for (const id of NAMED) if (id !== 'player') assert.ok(FOLK[id], id); for (const [k, x] of Object.entries(SAY)) assert.ok(x.length === 3 && size(x[1]) <= 12 && (FOLK[x[0]] || ['owner', 'all'].includes(x[0])), k); for (const id of SHOP_IDS) assert.ok(FOLK[SHOP_AT[id].who], id); for (const b of Object.values(BIGJOBS)) assert.ok(FOLK[b.staff], b.staff);
});
test('任何存档：街上每个人至少有两句可说，连着点不重样', () => {
  for (const d of SAVES) { const ctx = talkCtx(d); for (const e of cast(d)) { if (e.id === 'player') continue; const { now, any } = linesOf(e.who, ctx); assert.ok(now.length + any.length >= 2, `${e.who} 只剩 ${now.length + any.length} 句`); let p = null; for (let i = 0; i < 6; i++) { const x = pickLine(e.who, ctx, p); assert.notEqual(x[0], p, e.who); p = x[0]; } } }
});
test('条件：大于小于、反过来、同时成立', () => {
  const c = { lv: { tea: 2 }, relic: {}, ended: false, last: { busted: true }, tier: 1 }; for (const [k, v] of [['', true], ['lv.tea>=2', true], ['lv.tea<2', false], ['lv.club=0', true], ['!relic.pot', true], ['last.busted&!ended', true], ['last.busted&ended', false], ['tier=1', true]]) assert.equal(holds(k, c), v, k); assert.throws(() => holds('a > b', c));
});
test('五档人数：3 / 12 / 20 / 25–30 / 30，差不超过 2；低画质、庙会按给的数', () => {
  const near = (n, want, why) => assert.ok(Math.abs(n - want) <= 2, `${why}：${n} 人，要 ${want}`), by = {}; for (const d of SAVES) { const t = d.street.tier, n = headcount(cast(d)); near(n, PHASES[t - 1].folk, `第 ${t} 档 ${sites(d)} 处`); (by[t] ||= []).push(n); if (t > 1) assert.ok(headcount(cast(d, null, PHASES[t - 1].low)) <= PHASES[t - 1].low + 2); if (t === 5) near(headcount(cast(d, null, PHASES[4].high)), 45, '庙会'); }
  for (const t of [1, 2, 3, 4, 5]) assert.ok(by[t]?.length > 5, `没试到第 ${t} 档`); assert.equal(headcount(cast(fresh(1))), 3, '新存档街上三个人'); assert.deepEqual(cast(fresh(1)).filter((e) => !e.free).map((e) => e.id), ['sun', 'chen', 'bean']);
});
test('该在的人都在：开了张的店主、来投奔的员工；id 不重；同一个存档排两次一样', () => {
  for (const d of SAVES) { const l = cast(d), ids = l.map((e) => e.id); assert.equal(new Set(ids).size, ids.length); assert.deepEqual(cast(d), l); for (const id of SHOP_IDS) if (id !== 'garage' && d.street.shops[id] && (id !== 'gallery' || d.street.tier > 1)) assert.ok(ids.includes(SHOP_AT[id].who), `${id} 开着，${SHOP_AT[id].who} 不在`); for (const id of d.story.staff) if (id !== 'teller' || d.street.shops.noodle) assert.ok(ids.includes(id) || id === 'guide', `${id} 没来上班`); if (d.street.tier > 1) assert.ok(l.some((e) => e.loop && !CREW.includes(e.id) && e.id !== 'sun') || headcount(l) >= PHASES[d.street.tier - 1].folk, '街上没人走路'); }
});
test('站着的不站在别的东西里、不叠人；坐着的坐在自己那张凳子上', () => {
  const bad = new Set(); for (const d of SAVES) for (const at of [0, 1]) { for (const id in d.street.plaza) if (SPOTS[id]?.[at]) d.street.plaza[id].at = at; const l = cast(d).filter((e) => !e.loop && !e.y), G = onGround(d);
    for (const e of l) for (const { id, c } of G) { const q = hyp(e.x - c[0], e.z - c[1]); if (e.seat || c[3] === 0) continue; if (q < c[2] && q > .01 && q < c[3] && !(id in SEATS) && !OWN[id]?.some((k) => e.id.startsWith(k))) bad.add(`${e.id} 站在 ${id} 里 ${q.toFixed(2)}`); }
    l.forEach((a, i) => l.slice(i + 1).forEach((b) => { const q = hyp(a.x - b.x, a.z - b.z); if (q < .46 && !(a.with === b.id)) bad.add(`${a.id} 和 ${b.id} 只隔 ${q.toFixed(2)}`); })); }
  assert.deepEqual([...bad], []); for (const k in SEATS) for (let i = 0; i < SEATS[k].a.length; i++) { const p = seatAt(k, 1, 2, i); assert.ok(Math.abs(hyp(p[0] - 1, p[1] - 2) - SEATS[k].r) < 1e-9); }
});
const OWN = { cat: ['bean', 'player'], grill: ['griller', 'snack'], candy: ['candyman', 'kid'], toycar: ['toymaker', 'kid'], dance: ['dance'], chess: ['chess', 'watcher'], piano: ['pianist', 'listener'], bed: ['jumper'], tiger: ['rider'], van: ['rabbit', 'driver'], stool: ['sun'], bench: ['chen', 'mei'], teatable: ['gossip'], tree: ['shade'] };
test('路人走的圈都沿着连线；从任何一个街口走到任何岗位、任何店门都不穿东西', () => {
  const roads = new Set(EDGES.split(',').flatMap((c) => { const q = c.split('-'); return q.slice(1).flatMap((b, i) => [q[i] + b, b + q[i]]); })); for (const l of LOOPS) l.slice(1).forEach((b, i) => assert.ok(roads.has(l[i] + b), `${l[i]}-${b} 没有路`));
  const bad = new Set(); for (const d of SAVES.slice(0, 40)) { const G = onGround(d), P = new Paths(G), men = cast(d).filter((e) => !e.y && !e.loop && !e.seat && e.id !== 'bean' && e.id !== 'player'); for (const from of Object.values(EXITS)) for (const to of [...men.map((e) => [e.id, [e.x, e.z]]), ...SHOP_IDS.map((id) => [id, SHOP_AT[id].door])]) {
    const w = P.route(NODES[from], to[1]); if (!w) { bad.add(`${from} 走不到 ${to[0]}`); continue; } for (let i = 1; i < w.length; i++) for (const { id, c } of G) { if (!c[3] || hyp(to[1][0] - c[0], to[1][1] - c[1]) < c[3] + .12) continue; const [a, b] = [w[i - 1], w[i]], dx = b[0] - a[0], dz = b[1] - a[1], t = Math.max(0, Math.min(1, ((c[0] - a[0]) * dx + (c[1] - a[1]) * dz) / (dx * dx + dz * dz || 1))), q = hyp(a[0] + dx * t - c[0], a[1] + dz * t - c[1]); if (q < c[3] + .09) bad.add(`去 ${to[0]} 擦着 ${id} ${(q - c[3]).toFixed(2)}`); } } }
  assert.deepEqual([...bad], []);
});

// ---------------------------------------------------------------- 人和演出：建模要一点点假的网页环境，等台词那几条引完再装上
const FAKE = () => new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => 0 : k === 'width' || k === 'height' ? 64 : k === 'data' ? new Uint8ClampedArray(64 * 64 * 4) : FAKE()), set: () => true, apply: () => FAKE() });
globalThis.document ||= { createElement: () => ({ width: 1, height: 1, style: {}, getContext: () => FAKE() }), createElementNS: () => ({ style: {} }), getElementById: () => null, querySelector: () => null, addEventListener() {}, documentElement: { style: {}, dataset: {} } }; globalThis.location ||= { search: '', hash: '', href: 'http://x/' };
await import('../src/art/cast3/street.js'); await import('../src/art/cast3/folk.js');
const from = (p) => import('../src/street/' + p), { ACTS, N, pose } = await from('people/acts.js'), { NB, solve } = await from('people/bones.js'), { dataOf, specOf } = await from('people/looks.js'), { HOLDS } = await from('people/props.js'), { Folk } = await from('people/folk.js');
const { Runner } = await from('show/runner.js'), { playlist, rewind, PARK } = await from('show/arrive.js'), { default: depart } = await from('show/depart.js'), { default: combine } = await from('show/combine.js'), { default: band } = await from('show/combine/band.js'), { planOf } = await from('town.js');
const { SETS } = await import('../src/data/street.js'), THREE = await import('three'), tick = () => new Promise((ok) => setImmediate(ok));

test('岗位上写的动作都有；要拿东西的动作，那样东西做得出来；姿势和骨头里没有坏数', () => {
  const need = new Set(), T = new Float32Array(N), M = new Float32Array(NB * 16); for (const d of SAVES) for (const e of cast(d)) { need.add(e.act); if (e.stop) need.add(e.stop); for (const s of e.stops || []) need.add(s[3]); } for (const a of need) assert.ok(ACTS[a], '没有动作 ' + a);
  for (const a in ACTS) { if (ACTS[a].hold) assert.ok(HOLDS.includes(ACTS[a].hold), `${a} 拿的 ${ACTS[a].hold} 没做`); for (const t of [0, .3, 1.7, 9]) for (const sp of [0, 1.4, 5]) { pose(a, t, T); solve(T, { ph: t * 4, sp, t, blink: 1, talk: .5 }, { x: 1, y: 0, z: 2, yaw: t, s: 1 }, { scale: 1, bulk: 1, head: 1, tail: false }, M, 0); assert.ok(M.every(Number.isFinite), a); assert.ok(M.every((v) => Math.abs(v) < 9), `${a} 骨头飞出去了`); } }
});
test('有名字的人外形一个个都建得出来、互相不一样；贴图街坊远处连装备不超过 1500 面', () => {
  const seen = new Set(); for (const id of NAMED) { const d = dataOf(id, 0), n = d.idx.length / 3; if (id === 'parrot') { assert.equal(n, 0); continue; } assert.ok(n > 700 && (d.uv ? n <= 1500 : n < 3000), `${id} ${n} 面`); assert.ok(d.pos.every(Number.isFinite), id); let s = 0; for (let i = 0; i < d.col.length; i++) s = (s * 31 + Math.round(d.col[i] * 255)) | 0; if (d.uv) for (const u of d.uv) s = (s * 31 + Math.round(u * 4096)) | 0; assert.ok(!seen.has(s), id + ' 和别人长得一样'); seen.add(s); assert.ok(specOf(id).scale > .5 && specOf(id).scale < 1.6, id); }
});

/** 假的老街：只记“哪一块是什么样”，规矩和 street/town.js 一样（swap 先备着、commit 才换、sync 全照计划） */
class FakeTown {
  constructor(plan) { this.chunks = new Map(); this.pending = new Map(); this.plinth = { kind: 'none', n: [], cat: null, setCat: (k, n) => { this.plinth.kind = k; this.plinth.n = n; this.plinth.cat = k === 'none' ? null : { root: new THREE.Group() }; } }; this.movers = { find: () => null }; this.sync(plan); this.builds = 0; }
  key(id, p) { return SHOPS[id] ? [p.lv, +p.wreck, +p.step].join() : [p.at, +p.wreck].join(); }
  mk(id, p) { this.builds++; return { id, key: this.key(id, p), lv: p.lv, at: p.at, group: new THREE.Group() }; }
  _key(id, s) { return this.key(id, s); }
  swap(id, n, o = {}) { return tick().then(() => { const c = this.mk(id, SHOPS[id] ? { lv: n, wreck: false, step: false, ...o } : { at: n, wreck: false, ...o }); this.pending.set(id, c); return c; }); }
  commit(id) { const c = this.pending.get(id); if (!c) return null; this.pending.delete(id); this.chunks.set(id, c); if (SHOPS[id]) this.plan.shops[id] = { ...this.plan.shops[id], lv: c.lv, wreck: false }; else this.plan.plaza[id] = { at: c.at, wreck: false }; return c; }
  sync(plan) { this.plan = structuredClone(plan); this.pending.clear(); for (const id of SHOP_IDS) if (this.chunks.get(id)?.key !== this.key(id, plan.shops[id])) this.chunks.set(id, this.mk(id, plan.shops[id])); for (const id in PLAZA) { const p = plan.plaza[id]; if (!p) this.chunks.delete(id); else if (this.chunks.get(id)?.key !== this.key(id, p)) this.chunks.set(id, this.mk(id, p)); } this.plinth.setCat(plan.cat.kind, plan.cat.parts); }
  pop(c) { c.group.scale.setScalar(.5); return Promise.resolve(); } corner(p) { Object.assign(this.plan, p); } setTier(n) { this.plan.tier = n; return tick(); }
  spot(id) { const p = SHOP_AT[id] ? SHOP_AT[id].door : (SPOTS[id]?.[this.plan.plaza[id]?.at || 0]?.[0] || [2, 3]); return { x: p[0], z: p[1], yaw: 0 }; }
}
/** 一条能放演出的假街 */
async function street(save) {
  const live = rewind(save), over = new Map(), scene = new THREE.Scene(), folk = new Folk({}); for (const _ of folk.cast(live)) void _; scene.add(folk.group); const van = { root: new THREE.Group(), rear: -2.4, hop: 0, hoop: { y: 1.35, r: 1 }, load: 0, open: 0, kind: null, roof: null, animate() {}, setLoad(k) { van.load = k; }, roofLoad(m) { van.roof = m; }, seat(k) { van.kind = k; }, doors: { open(k) { van.open = +k.toFixed(3); } } }; van.root.position.set(PARK[0], 0, PARK[1]);
  const env = { scene, folk, van, live, save: () => save, town: new FakeTown(planOf(live)), light: { tier: live.street.tier, setLit: (id, k) => (k === null ? over.delete(id) : over.set(id, k)), enter(n) { this.tier = n; } }, cam: { shot: 'over', get over() { return this.shot === 'over'; }, to(s) { this.shot = s; return Promise.resolve(); }, skip() {} }, talk: { line: (k, who, secs = 1) => new Promise((ok) => setImmediate(ok, secs)), hush() {} }, fx: { emit() {} }, audio: { names: new Set(), play(n) { this.names.add(n); } }, shown(it) { const i = save.street.show.findIndex((q) => q.k === it.k && q.id === it.id); if (i >= 0) save.street.show.splice(i, 1); }, ui: {} };
  const things = scene.children.length, R = new Runner(env); return { env, R, over, async run(secs, dt = 1 / 30, each = null) { for (let t = 0; t < secs; t += dt) { R.update(dt); folk.update(dt); each?.(t); await tick(); } }, state() {
    const c = [...env.town.chunks.values()].map((q) => q.id + ':' + q.key + ':' + q.group.scale.x.toFixed(2)).sort(), v = van.root; return { town: c, tier: env.town.plan.tier, light: env.light.tier, cat: env.town.plinth.kind + env.town.plinth.n, lit: [...over.keys()], left: scene.children.length - things, van: [v.position.x, v.position.z, v.rotation.y, van.hop, van.open, van.load, van.kind, !!van.roof].map((x) => (typeof x === 'number' ? +x.toFixed(2) : x)), cam: env.cam.shot, show: save.street.show.length,
      folk: folk.people.filter((p) => !p.gone).map((p) => [p.id, p.key, p.e.act, p.loop ? '走' : [p.x, p.y, p.z, p.yaw], p.s, !!p.item, !!p.temp, folk.doll.near[p.slot]?.key.includes('rope') || false]).sort((a, b) => (a[0] < b[0] ? -1 : 1)) }; } };
}
/** 上一单带回来各种东西的存档 → [存档, homecoming] */
function returns(kind) {
  const d = fresh(1), s = d.street; d.stat.runs = 6; d.story.ch = 3; s.shops.noodle = 1; s.shops.tea = 1; s.plaza.chess = { at: 0, on: 2 }; const h = { snap: { pieces: 9, rich: 1 }, first: false, unveils: [], relic: null, kit: null, box: false, part: null, fake: false, tierUp: null, news: null, reacts: [] }, show = (it) => { s.show.push(it); return it; };
  if (kind === '第一单') { d.stat.runs = 1; d.story.ch = 1; s.shops.noodle = s.shops.tea = 0; delete s.plaza.chess; h.first = h.box = true; show({ k: 'box' }); }
  if (kind === '一家店加一样摆设') { s.shops.barber = 1; s.plaza.lamp = { at: 1, on: 6 }; h.unveils = [show({ k: 'shop', id: 'barber', from: 0, to: 1 }), show({ k: 'plaza', id: 'lamp', at: 1 })]; }
  if (kind === '被抓，四处一起') { h.snap = { busted: true, pieces: 2 }; s.shops.noodle = 2; s.shops.grocer = 1; s.plaza.grill = { at: 0, on: 6 }; s.plaza.line = { at: 1, on: 6 }; h.unveils = [show({ k: 'shop', id: 'noodle', from: 1, to: 2 }), show({ k: 'shop', id: 'grocer', from: 0, to: 1 }), show({ k: 'plaza', id: 'grill', at: 0 }), show({ k: 'plaza', id: 'line', at: 1 })]; }
  if (kind === '老物件凑齐一套') { d.relics.home = { pot: 2, parrot: 3, cannon: 6 }; s.shops.tea = 3; s.shops.noodle = 3; s.shops.grocer = 3; h.relic = { id: 'cannon', at: 'shop' }; h.kit = 'band'; show({ k: 'relic', id: 'cannon' }); show({ k: 'set', id: 'band' }); h.unveils = [show({ k: 'shop', id: 'grocer', from: 2, to: 3 })]; h.tierUp = 3; }
  s.tier = PHASES.filter((p) => p.id < 5 && p.from <= sites(d)).at(-1).id; return [d, h];
}
const shows = (h) => playlist({ ...h, kit: null }).concat(h.kit ? [combine(h.kit, { art: band, items: [{ k: 'set', id: h.kit }] })] : []);
/** 一样：数差不过 0.15（人站到位有一点点差、角度差一整圈都算一样），别的一个字不差 */
const same = (a, b, why) => { if (typeof b === 'number') { const d = Math.abs(a - b); assert.ok(d < .15 || Math.abs(d - Math.PI * 2) < .15, `${why}：${a} 和 ${b}`); } else if (b && typeof b === 'object') { assert.deepEqual(Object.keys(a), Object.keys(b), why); for (const k in b) same(a[k], b[k], `${why}.${Array.isArray(b[k]) && typeof b[k][0] === 'string' ? b[k][0] : k}`); } else assert.equal(a, b, why); };
const say = console.warn; for (const kind of ['第一单', '一家店加一样摆设', '被抓，四处一起', '老物件凑齐一套']) test(`回街「${kind}」：看完、每段第 1.2 秒跳、一口气全跳、减少动态效果，终点都一样`, async () => {
  const warn = []; console.warn = (...a) => warn.push(a.map((x) => x?.stack || x).join(' ')); const ends = {}; for (const how of ['看完', '1.2 秒跳', '马上全跳', '减少动态']) {
    const [d, h] = returns(kind), S = await street(d), L0 = shows(h); if (how === '减少动态') S.R.still = true; let done = false; S.R.push(L0).then(() => { done = true; }); if (how === '马上全跳') { await S.run(.4); S.R.skipAll(); } let secs = 0; for (; !done && secs < 80; secs += 1) await S.run(1, 1 / 30, () => { if (how === '1.2 秒跳' && S.R.now?.x.t >= 1.2) S.R.skip(); }); assert.ok(done, `${kind} ${how} 80 秒还没完`); await S.run(26); ends[how] = S.state();
    if (how === '看完') assert.ok(secs < (kind === '第一单' ? 42 : 40), `${kind} 要 ${secs} 秒`); assert.deepEqual(S.state().town.map((x) => x.split(':').slice(0, 2).join(':')), Object.entries(planOf(d).shops).map(([id, p]) => id + ':' + S.env.town.key(id, p)).concat(Object.entries(planOf(d).plaza).map(([id, p]) => id + ':' + S.env.town.key(id, p))).sort()); S.env.folk.dispose();
  }
  console.warn = say; assert.deepEqual(warn, []); assert.deepEqual(ends['看完'].show, 0); assert.deepEqual(ends['看完'].left, 0); assert.deepEqual(ends['看完'].lit, []); for (const how in ends) same(ends[how], ends['看完'], `${kind} ${how}`);
});
test('回街：从停好车到能挑下一单不超过 1.7 秒，一次也不用点；第一单也不提前开店或投袋', async () => {
  for (const kind of ['一家店加一样摆设', '第一单']) { const [d, h] = returns(kind), S = await street(d); let ready = null, taps = 0, t = 0; S.env.ui = { ready: () => { ready ??= t; }, lamp: () => { taps++; return Promise.resolve(); } }; S.R.push(shows(h)); while (S.R.busy && t < 60) { t += 1 / 30; assert.notEqual(S.R.id,'gift'); await S.run(1 / 30); } assert.ok(ready <= 1.7, `${ready}`); assert.equal(taps, 0); assert.ok(!S.R.busy); S.env.folk.dispose(); }
});
test('出发：1.6 秒演完；跳过也一样——车开出去了，伙计和猫都在车里，再回来又都站好', async () => {
  const ends = []; for (const cut of [false, true]) { const [d] = returns('一家店加一样摆设'); d.street.show = []; const S = await street(d); let t = 0, done = false; S.R.push(depart({ crew: ['rabbit', 'bear', 'raccoon'], seat: 'runner' })).then(() => { done = true; }); while (!done && t < 5) { t += 1 / 60; await S.run(1 / 60, 1 / 60); if (cut && t > .5) S.R.skip(); } assert.ok(t <= 1.9, `${t}`); await S.run(1); const p = ['rabbit', 'player', 'bear'].map((id) => S.env.folk.find(id)); assert.ok(p.every((q) => !q || q.s < .05)); const q = S.state(); ends.push({ van: q.van, left: q.left }); for (const _ of S.env.folk.cast(d)) void _; assert.ok(S.env.folk.people.every((x) => x.s === 1), '回来以后有人没露面'); S.env.folk.dispose(); } assert.deepEqual(ends[0], ends[1]);
});
test('拼装短版 4 秒；演出里报错、卡住都不会把玩家关在里面', async () => {
  const warn = []; console.warn = (...a) => warn.push(a); const [d] = returns('老物件凑齐一套'); d.street.show = []; const S = await street(d); let done = false, t = 0; S.R.push(combine('band', { short: true, art: band })).then(() => { done = true; }); while (!done && t < 9) { t += 1 / 30; await S.run(1 / 30); } assert.ok(done && t < 5, `${t}`); assert.equal(warn.length, 0); assert.equal(S.state().left, 0);
  let set = 0; const bad = [{ id: '坏一', secs: 1, run() { throw new Error('x'); }, settle() { set++; } }, { id: '坏二', secs: 1, async run(x) { await x.wait(.2); null.x; }, settle() { set++; } }, { id: '坏三', secs: 1, run: () => new Promise(() => {}), settle() { set++; } }, { id: '坏四', secs: 1, async run(x) { await x.wait(.1); }, settle() { set++; throw new Error('y'); } }]; done = false; S.R.push(bad).then(() => { done = true; }); await S.run(12); assert.ok(done); assert.equal(set, 4); console.warn = say; assert.throws(() => S.R.push({ id: '没收尾', run() {} }), /settle/); S.env.folk.dispose();
});
test('远近切换：近身的最多 8 个（低画质 4 个以内），其余都在一张网格里；走两分钟没有坏数、不叠人，站着的人不挪窝', async () => {
  const d = SAVES.reduce((a, s) => (cast(s).length > cast(a).length ? s : a)); for (const low of [false, true]) {
    const F = new Folk({ low }); for (const _ of F.cast(d)) void _; const lim = low ? 4 : 8, stay = F.people.filter((p) => !p.loop).map((p) => [p, p.x, p.z]); assert.ok(F.people.length >= 25); for (let i = 0; i < 2400; i++) { if (i % 160 === 0) F.focus(-8 + (i / 160) * 1.4, 2, i % 320 === 0); F.update(1 / 20); await Promise.resolve(); if (i % 20) continue; const near = F.people.filter((p) => p.slot >= 0); assert.ok(near.length <= lim, `近身 ${near.length} 个`); assert.equal(new Set(near.map((p) => p.slot)).size, near.length); for (const p of F.people) assert.ok(Number.isFinite(p.x + p.z + p.yaw), p.id); }
    for (const r of F.rota) r.left = Infinity; // 停止新一轮换位，等正在走的人到岗
    for (let i = 0; i < 240 && F.rota.some((r) => r.list.some((p) => !p.home0 || p.temp || p.go)); i++) { F.update(1 / 20); await Promise.resolve(); }
    assert.ok(F.doll.rig.boneMatrices.every(Number.isFinite)); for (const [p, x, z] of stay) if (!p.loop && !p.e.stops) {
      const rota = F.rota.find((r) => r.list.includes(p)), post = rota ? rota.posts[rota.list.indexOf(p)] : { x,z }; // 排队、骑虎按轮班后的岗位验
      assert.ok(Math.hypot(p.x - post.x, p.z - post.z) < .3, `${p.id} 自己走开了`);
    } assert.ok(F.group.children.filter((m) => m.visible).length <= lim + 1); F.dispose();
  }
});
test('假金猫那段还没演：街上先倒回没有它的样子，演完（advance）才摆到石阶角上，真存档一个字没动', async () => {
  const { advance } = await from('show/unveil.js'), d = fresh(1); d.stat.runs = 40; d.story.ch = 5; for (const b of ['coin', 'bell', 'eye', 'plaque']) d.story.got[b] = 9; d.story.seen.fakecat = 1; d.street.show = [{ k: 'fake' }]; const was = JSON.stringify(d), live = rewind(d);
  assert.equal(planOf(d).cat.fake, true); assert.equal(planOf(live).cat.fake, false); assert.equal(planOf(advance(live, { k: 'fake' }, d)).cat.fake, true); assert.equal(JSON.stringify(d), was); d.street.show = []; assert.equal(planOf(rewind(d)).cat.fake, true, '看过以后一直在');
});

test('换装只清主角，街上的人和照片都用完才释放旧几何', async () => {
  const { geoOf, dressPlayer, dropNear } = await from('people/looks.js'), { Crowd, Solo } = await from('people/doll.js');
  dropNear(); dressPlayer({ backpack: 1 }); const crowd = new Crowd({ near: 1 }), shot = new Solo('player'), old = shot.mesh.geometry, other = geoOf('wang'), held = geoOf('player#broom');
  let gone = 0, spare = 0; old.addEventListener('dispose', () => gone++); held.addEventListener('dispose', () => spare++);
  crowd.take(0, 0, 'player'); assert.equal(crowd.near[0].m.geometry, old);
  assert.equal(dressPlayer({ backpack: 1 }), false); assert.equal(geoOf('player'), old);
  assert.equal(dressPlayer({ backpack: 1, tires: 3 }), false, '换轮胎不该重新做一只猫'); assert.equal(geoOf('player'), old);
  dressPlayer({ backpack: 4 }); assert.equal(geoOf('wang'), other); assert.notEqual(geoOf('player'), old); assert.equal(spare, 1); assert.equal(gone, 0);
  shot.dispose(); assert.equal(gone, 0); crowd.take(0, -1); assert.equal(gone, 1);
  crowd.take(0, 0, 'player'); assert.equal(crowd.near[0].m.geometry, geoOf('player')); crowd.dispose(); dropNear(); assert.equal(gone, 1);
});

test('杂货店换回二级，陈伯三级的装束不会留在细模型缓存里', async () => {
  const { geoOf, dressKeepers, dropNear } = await from('people/looks.js'), { Solo } = await from('people/doll.js'), d = fresh(1);
  dropNear(); d.street.shops.grocer = 3; const photo = new Solo('chen+3'), held = geoOf('chen+3#newspaper'), other = geoOf('wang');
  let gone = 0; for (const g of [held, photo.mesh.geometry]) g.addEventListener('dispose', () => gone++);
  dressKeepers(d); assert.equal(gone, 0); d.street.shops.grocer = 2; dressKeepers(d);
  assert.equal(gone, 1); assert.equal(geoOf('chen+3', 1, true), null); assert.equal(geoOf('wang'), other);
  photo.dispose(); assert.equal(gone, 2); dropNear();
});

test('细模型缓存满了，正在拍照的街坊还能接着用原来那份', async () => {
  const { geoOf, dropNear } = await from('people/looks.js'), { Solo } = await from('people/doll.js');
  dropNear(); const shot = new Solo('wang'), g = shot.mesh.geometry, idle = geoOf('chen'); let gone = 0, freed = 0;
  g.addEventListener('dispose', () => gone++); idle.addEventListener('dispose', () => freed++);
  for (let i = 0; i < 30; i++) geoOf('n:auntie:' + i);
  assert.equal(freed, 1); assert.equal(gone, 0); assert.equal(geoOf('wang'), g);
  dropNear(); assert.equal(gone, 0); shot.dispose(); assert.equal(gone, 1);
});

for (const shell of ['van', 'roadster']) test(shell + ' 换副驾，旧乘客的几何和骨架都要收掉', async () => {
  const { createVan } = await import('../src/art/van.js'), { disposeTree } = await import('../src/core/engine.js'), v = createVan({ shell });
  const before = new Set(); v.root.traverse((m) => before.add(m)); v.seat('runner'); let ch; v.root.traverse((m) => { if (m.isSkinnedMesh && !before.has(m)) ch = m; }); assert.ok(ch);
  let geo = 0, rig = 0; ch.geometry.addEventListener('dispose', () => geo++); ch.skeleton.dispose = () => rig++;
  v.seat('muscle'); v.seat(null); disposeTree(v.root); assert.equal(geo, 1); assert.equal(rig, 1);
});

test('车库换掉的伙计跟着离场，留下的那位不动', async () => {
  const { KitShow } = await import('../src/hub/kitShow.js'), { disposeTree } = await import('../src/core/engine.js'), d = fresh(1), scene = new THREE.Scene(), show = new KitShow({ d, scene });
  d.street.shops.tea = 2; d.kit.sets[0].seat = 'bear'; show.focus('kit');
  let gone = 0, kept = 0; show.crew.get('bear').ch.mesh.geometry.addEventListener('dispose', () => gone++); assert.equal(show.crew.size,1);
  d.kit.sets[0].seat = 'rabbit'; show.sync(d); assert.equal(gone, 1); show.crew.get('rabbit').ch.mesh.geometry.addEventListener('dispose', () => kept++); show.sync(d); assert.equal(kept, 0); disposeTree(scene); assert.equal(kept, 1);
});

test('头版拍完收警车，灯和烟放掉，车身还给下一张用', async () => {
  const { createPolice } = await import('../src/art/vehicles.js'), car = createPolice(), lights = car.root.getObjectByName('carlights'), smoke = car.root.getObjectByName('sprites');
  let gone = 0, kept = 0; for (const x of [lights.geometry, lights.material, smoke.geometry]) x.addEventListener('dispose', () => gone++);
  car.body.children[0].geometry.addEventListener('dispose', () => kept++); car.dispose(); assert.equal(gone, 3); assert.equal(kept, 0);
});

test('街上新摆一件东西，登记的招牌材质也要跟着换图集', async () => {
  const { matsOf, syncMats } = await from('chunk.js'), { ToyMaterial } = await import('../src/art/materials.js'), old = new THREE.Texture(), next = new THREE.Texture(), made = [];
  // 收下这次创建的材质，包括没挂上网格却登记了环境反射的那份。
  const add = Set.prototype.add; syncMats(old);
  try {
    Set.prototype.add = function (m) { if (m instanceof ToyMaterial) made.push(m); return add.call(this, m); };
    const { sign } = matsOf('test-sign'); assert.equal(sign.map, old); assert.ok(made.includes(sign));
    syncMats(next); assert.equal(sign.map, next); assert.equal(made.filter((m) => m.map === old).length, 0);
  } finally { Set.prototype.add = add; syncMats(null); old.dispose(); next.dispose(); }
});

test('收场只清指定的闲置零件，最近又用过的留下', async () => {
  const { cachedGeo, trimGeos } = await import('../src/art/kit.js'), part = (id) => cachedGeo(id, () => new THREE.BoxGeometry()), a = part('old-a'), b = part('old-b'), c = part('busy');
  const gone = []; for (const g of [a, b, c]) g.addEventListener('dispose', () => gone.push(g.id));
  assert.equal(part('old-a'), a); trimGeos((k) => k.startsWith('old-'), 1); assert.deepEqual(gone, [b.id]);
  assert.notEqual(part('old-b'), b); assert.equal(part('old-a'), a); assert.equal(part('busy'), c);
  trimGeos((k) => k === 'busy' || k.startsWith('old-'), 0);
});
