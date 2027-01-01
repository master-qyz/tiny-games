// 存档：读写、补缺、坏档、备份、存档码：node --test tools/save.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { SCHEMA, fresh } from '../src/game/fresh.js';
import { KEY, BAK, parse, read, write, replace, backup, readBak, oldTimer, toCode, fromCode, toFile, fromFile } from '../src/game/save.js';
import { createRun } from '../src/game/run.js';
import { depart, resumeOut, settle } from '../src/game/settle.js';
import { landed, sites, sets, cat, queue } from '../src/game/progress.js';
import { canBuy, newest } from '../src/game/eco.js';
import { points } from '../src/game/level.js';
import { GEAR } from '../src/data/gear.js';
import { SHOPS, PLAZA } from '../src/data/street.js';
import { stats } from '../src/game/stats.js';

const V1 = 'vault-rush-save-v1', V2 = 'vault-rush-save-v2', DIR = new URL('./fixtures/', import.meta.url), clone = (o) => JSON.parse(JSON.stringify(o));
const file = (n) => JSON.parse(readFileSync(new URL(n, DIR), 'utf8')), FIX = readdirSync(DIR).filter((n) => /^save-\d+-.*\.json$/.test(n)), same = (a, b, m) => assert.deepEqual(clone(a), clone(b), m);
/** 假 localStorage。raw 直接看盘 */
const mem = (o = {}) => { const raw = new Map(Object.entries(o)); return { raw, getItem: (k) => raw.get(k) ?? null, setItem: (k, v) => { raw.set(k, String(v)); }, removeItem: (k) => { raw.delete(k); } }; };
const makeRng = (s) => () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
/** 全身没有 NaN、Infinity、undefined */
const clean = (o, at = '') => { if (typeof o === 'number') assert.ok(Number.isFinite(o), `${at} = ${o}`); else if (o && typeof o === 'object') for (const k in o) { assert.notEqual(o[k], undefined, `${at}.${k}`); clean(o[k], `${at}.${k}`); } };
/** a 里有的 b 里都一样 */
const inside = (a, b, at = '') => { for (const k in a) if (a[k] && typeof a[k] === 'object' && !Array.isArray(a[k])) { assert.ok(b?.[k], `${at}.${k} 丢了`); inside(a[k], b[k], `${at}.${k}`); } else assert.deepEqual(b?.[k], a[k], `${at}.${k}`); };

test('空档存进去再读出来一模一样，rev 每存一次加一', () => {
  const s = mem(), d = fresh(); assert.equal(read(s).from, 'none'); assert.ok(write(s, d)); assert.equal(d.rev, 1); const r = read(s); assert.equal(r.from, 'main'); assert.equal(r.newer, false); same(r.d, d);
  d.cash = 5; d.street.plaza.lamp = { at: 1, on: 3 }; d.relics.home.pot = 2; assert.ok(write(s, d)); assert.equal(d.rev, 2); same(read(s).d, d);
});
test('盘上只写和空档不同的字段', () => { const s = mem(), d = fresh(); d.cash = 7; write(s, d); assert.deepEqual(Object.keys(JSON.parse(s.raw.get(KEY))).sort(), ['app', 'born', 'cash', 'last', 'rev', 'seed', 'v']); });
test('删掉任意一个字段都能补回来', () => {
  const full = parse(file('save-2-late.json')), walk = (o, path = []) => { for (const k of Object.keys(o)) { const x = clone(full); let p = x; for (const q of path) p = p[q]; delete p[k]; if (k !== 'app' || path.length) { const y = parse(x); assert.ok(y, [...path, k].join('.')); clean(y); same(Object.keys(y).sort(), Object.keys(fresh()).sort()); stats(y); } if (o[k] && typeof o[k] === 'object' && !Array.isArray(o[k])) walk(o[k], [...path, k]); } }; walk(full);
});
test('每份样本都读得进、一个字段不丢、来回一致', () => {
  assert.ok(FIX.length >= 4); for (const n of FIX) { const o = file(n), d = parse(o); assert.ok(d, n); clean(d); if (o.v === SCHEMA) inside(o, d, n); else { const { v, gear, cash, ...rest } = clone(o); assert.ok(v < SCHEMA);
    for (const c of rest.night?.cards || []) c.pay *= 8; if (rest.out?.card?.pay) rest.out.card.pay *= 8;
    if (rest.earned) rest.earned *= 8; if (rest.stat?.bestHaul) rest.stat.bestHaul *= 8;
    for (const p of Object.values(rest.places || {})) p.best *= 8;
    for (const r of rest.stat?.pay || []) r[3] *= 8;
    for (const w of rest.wars || []) if (w.best) w.best *= 8;
    for (const e of rest.street?.news || []) if (typeof e.v === 'number') e.v *= 8;
    for (const set of rest.kit?.sets || []) if (set) { set.items = [...new Set(set.items.map((id) => ({ mitts:'wok',score:'wok',strap:'tray',dyna:'hammer' })[id] || id))]; set.crew = []; }
    inside(rest, d, n); assert.equal(d.v, SCHEMA); assert.ok(d.cash >= cash * 8, n + ' 升级以后钱少了'); } same(parse(d), d, n + ' 再校验一次不该变'); same(fromCode(toCode(d)), d, n); const s = mem({ [KEY]: JSON.stringify(o) }); same(read(s).d, d); assert.ok(write(s, d)); same(read(s).d, d); }
});
test('空档的默认值没有悄悄变（发布以后一个字都不许改，要加字段先 SCHEMA+1）', () => {
  const now = { ...fresh(0), seed: 0 }, was = file(`fresh-${SCHEMA}.json`); same(now, was, '默认值和 tools/fixtures/fresh-*.json 对不上：还没发布就一起改样本；发布以后要升 SCHEMA、写 MIGRATE、加一份新样本');
});
test('第一版升第二版：装备对到外形、属性一样的那一级，花过的钱不亏，打过的单补发经验', () => {
  const o = file('save-1-late.json'), d = parse(o), at = (id, n) => GEAR[id].at[n - 1]; for (const id of ['backpack', 'gloves', 'exo', 'shoes', 'jammer', 'cargo', 'engine', 'armor', 'nitro']) assert.equal(d.gear[id], at(id, o.gear[id]), id); assert.deepEqual(['tires', 'flash', 'vest'].map((id) => d.gear[id]), [6, 0, 0]);
  const e = parse({ app: 'vault-rush-3', v: 1, cash: 10, gear: { armor: 2, cargo: 5, jammer: 'x', ufo: 3 }, stat: { runs: 10, wins: 7 } }); assert.equal(e.gear.armor, 3); assert.equal(e.gear.tires, 3, '防钉刺带的本事不能丢'); assert.equal(stats(e).spikeProof, true); assert.equal(e.gear.jammer, 0); assert.equal(e.gear.ufo, undefined); const paid = 15000 + 25000 + 8000 + 25000 + 60000 + 95000 + 150000, worth = ['armor', 'cargo'].reduce((a, id) => a + GEAR[id].price.slice(0, e.gear[id]).reduce((x, y) => x + y, 0), 0); assert.ok(e.cash - 80 + worth >= paid * 8); assert.equal(e.xp, 7 * 150 + 3 * 50); assert.ok(points(e) > 4);
  const z = parse({ app: 'vault-rush-3', v: 1 }); assert.deepEqual([z.xp, z.cash, z.gear.cargo], [0, 0, 0]);
});
test('技能点对不上：全退回来重点，不留超出的级数', () => { const o = clone(fresh()); o.tal = { power: 9, calm: 3, ufo: 2 }; o.xp = 100; const d = parse(o); assert.deepEqual(Object.values(d.tal).filter(Boolean), []); assert.equal(d.tal.ufo, undefined); o.xp = 1e5; const e = parse(o); assert.equal(e.tal.power, 5); assert.equal(e.tal.calm, 3); });
test('打完的大档不到 60 KB', () => { const s = mem(); write(s, parse(file('save-2-late.json'))); assert.ok(s.raw.get(KEY).length < 60000, `${s.raw.get(KEY).length}`); assert.ok(toCode(parse(file('save-2-late.json'))).length < 60000); });
test('随机改坏 1000 次：不抛错、没有 NaN、改完照样能出门、结算', () => {
  const r = makeRng(7), junk = [null, -1, -1e9, 1e999, 1.5, 1e300, '', 'x', '__proto__', true, false, [], {}, [null], [[]], { a: 1 }, [1, 'a', {}], { at: -3, on: 'x' }, 'corner', 'casino', 'pot', 99], base = FIX.map(file);
  const nodes = (o, a = []) => { for (const k of Object.keys(o)) { a.push([o, k]); if (o[k] && typeof o[k] === 'object') nodes(o[k], a); } return a; };
  for (let i = 0; i < 1000; i++) {
    const o = clone(i % 3 ? base[i % base.length] : parse(base[i % base.length])); for (let n = 1 + (r() * 6 | 0); n--;) { const all = nodes(o), [p, k] = all[r() * all.length | 0]; if (r() < .2) delete p[k]; else p[r() < .1 ? 'zz' + n : k] = structuredClone(junk[r() * junk.length | 0]); }
    o.app = 'vault-rush-3'; if (r() < .9) o.v = 1 + (r() * SCHEMA | 0); const d = parse(o), tag = `第 ${i} 次`; assert.ok(d, tag); clean(d, tag); same(parse(d), d, tag + ' 校验两次结果不同'); for (const t of [d.stat.loot, d.stat, d.seen, d.lamps, d.gear, d.street.shops, d.relics.home, d.relics.heard, d.story.got, d.story.seen, d.story.ease, d.special.done, d.skill.n]) for (const k in t) if (!['loot', 'pay'].includes(k) && !(t === d.stat && !(k in fresh().stat))) assert.ok(Number.isFinite(t[k]), `${tag} ${k} = ${t[k]}`);
    stats(d); sites(d); sets(d); cat(d); queue(d); newest(d); canBuy(d, 'gear:cargo'); resumeOut(d); clean(d, tag); const run = createRun(d, null); depart(d, run); run.escaped = true; run.cargo.push({ type: 'cash', value: 100, n: 1, slots: .125 }); settle(d, run); landed(d); clean(d, tag); assert.ok(d.cash >= 0);
  }
});
test('原型污染的键不收', () => { const o = JSON.parse('{"app":"vault-rush-3","v":1,"__proto__":{"hack":1},"street":{"constructor":{"x":1},"shops":{"__proto__":{"noodle":3}}}}'), d = parse(o); assert.equal({}.hack, undefined); assert.equal(d.street.shops.noodle, 0); assert.equal(Object.hasOwn(d.street, 'constructor'), false); });
test('主档坏了用备份，两份都坏给空档；读不动存储也给空档', () => {
  const s = mem(), d = fresh(); d.cash = 77; write(s, d); assert.ok(backup(s, d)); same(readBak(s), d); for (const bad of ['{"app":"vault', 'null', '[]', '{}', '{"app":"other"}', '']) { s.raw.set(KEY, bad); const r = read(s); assert.equal(r.from, 'bak', bad); assert.equal(r.d.cash, 77); } s.raw.set(BAK, '}{'); assert.equal(read(s).from, 'none'); assert.equal(readBak(s), null);
  const no = { getItem() { throw 1; }, setItem() { throw 1; }, removeItem() { throw 1; } }; for (const x of [null, undefined, no]) { assert.equal(read(x).from, 'none'); const e = fresh(); assert.equal(write(x, e), false); assert.equal(e.rev, 0); assert.equal(oldTimer(x), false); }
});
test('配额满了：写不进去返回 false，盘上旧的还在', () => { const s = mem(), d = fresh(); write(s, d); const old = s.raw.get(KEY); s.setItem = () => { throw new Error('QuotaExceeded'); }; d.cash = 9; assert.equal(write(s, d), false); assert.equal(d.rev, 1); assert.equal(s.raw.get(KEY), old); });
test('更新的版本写的存档：能看，不覆盖', () => { const o = { ...file(FIX[0]), v: SCHEMA + 1, future: { a: 1 } }, txt = JSON.stringify(o), s = mem({ [KEY]: txt }), r = read(s); assert.equal(r.newer, true); assert.equal(write(s, r.d), false); assert.equal(write(s, fresh()), false); assert.equal(replace(s, fresh()), false); assert.equal(s.raw.get(KEY), txt); });
test('两个标签页：别人存得更新就不盖，导入和清空一定写得进', () => {
  const s = mem(), a = fresh(); write(s, a); const b = read(s).d; b.cash = 5; write(s, b); write(s, b); a.cash = 1; assert.equal(write(s, a), false); assert.equal(read(s).d.cash, 5); const c = fresh(); c.cash = 3; assert.ok(replace(s, c)); assert.equal(read(s).d.cash, 3); assert.ok(read(s).d.rev > b.rev);
});
test('前两版的存档只读：从头到尾一个字节不变', () => {
  const v1 = '{"cash":12,"up":{"bag":3}}', v2 = '{"v":2,"cash":9e9,"banks":[1]}', s = mem({ [V1]: v1, [V2]: v2 }), touched = [], set = s.setItem, del = s.removeItem; s.setItem = (k, v) => { touched.push(k); set(k, v); }; s.removeItem = (k) => { touched.push(k); del(k); };
  assert.equal(read(s).from, 'none'); assert.equal(oldTimer(s), true); const d = read(s).d; write(s, d); backup(s, d); replace(s, fresh()); read(s); assert.equal(s.raw.get(V1), v1); assert.equal(s.raw.get(V2), v2); assert.deepEqual([...new Set(touched)].sort(), [KEY, BAK].sort()); assert.equal(oldTimer(mem()), false); assert.equal(oldTimer(mem({ [V1]: '{}' })), false);
});
test('存档码：来回一致，换行空格不怕，少一截、改一个字都认得出', () => {
  const d = parse(file('save-1-early.json')), c = toCode(d); assert.match(c, /^VR3\.[\w-]+\.[0-9a-f]{8}$/); same(fromCode(c), d); same(fromCode(` ${c.slice(0, 40)}\n${c.slice(40)}\u200b `), d); for (const x of [c.slice(0, -1), c.slice(1), c.replace(/.(?=\.[^.]*$)/, (q) => (q === 'A' ? 'B' : 'A')), c.slice(0, 200) + c.slice(201), '', 'hello', null, 'VR3.', 'VR3.AAAA.00000000']) assert.deepEqual(fromCode(x), { err: 'bad' }, String(x).slice(0, 20));
  const enc = (o) => Buffer.from(JSON.stringify(o)).toString('base64'); assert.deepEqual(fromCode(enc({ v: 2, cash: 5, banks: { 0: {} } })), { err: 'v2' }); assert.deepEqual(fromCode(enc({ hello: 1 })), { err: 'bad' });
  const nw = toCode({ ...d, v: SCHEMA + 1 }); assert.deepEqual(fromCode(nw), { err: 'newer' });
});
test('存档文件：来回一致，直接贴码也收', () => { const d = parse(file('save-1-early.json')), f = toFile(d, new Date(2026, 0, 2, 3, 4)); assert.equal(f.name, 'flat-broke-20260102-0304.json'); same(fromFile(f.text), d); same(fromFile(toCode(d)), d); assert.deepEqual(fromFile('{}'), { err: 'bad' }); assert.deepEqual(fromFile('not json'), { err: 'bad' }); });
test('不认识的 id 删掉，对不上的工地拆掉退钱', () => {
  const o = clone(fresh()); o.cash = 100; o.gear.rocket = 9; o.gear.cargo = 99; o.street.shops.tea = 1; o.street.shops.casino = 2; o.street.build = [{ k: 'shop', id: 'tea', to: 1, at: 0, on: 1 }, { k: 'plaza', id: 'lamp', to: 1, at: 9, on: 1 }, { k: 'plaza', id: 'lamp', to: 1, at: 0, on: 1 }]; o.relics.home.ufo = 3; o.night.cards = [{ place: 'nowhere' }]; o.places.moon = { runs: 1 };
  const d = parse(o); assert.equal(d.gear.rocket, undefined); assert.equal(d.gear.cargo, GEAR.cargo.max); assert.equal(d.street.shops.casino, undefined); assert.deepEqual(d.street.build, [{ k: 'plaza', id: 'lamp', to: 1, at: 2, on: 1 }]); assert.equal(d.cash, 100 + SHOPS.tea.price[0] + PLAZA.lamp.price); assert.deepEqual(d.relics.home, {}); assert.equal(d.night.cards, null); assert.deepEqual(d.places, {});
});

test('第四版导出文件、短码、主档和备份只换一次，票面和现钱各自取整，计数不动', () => {
  const file4 = file('file-4.json'), raw = Buffer.from(file4.code.split('.')[1],'base64url').toString(), o = JSON.parse(raw), store = mem({ [KEY]:raw });
  assert.equal(o.v,4); const d = read(store).d; assert.equal(store.getItem(BAK),raw); assert.ok(write(store,d));
  for (const x of [parse(o),fromFile(JSON.stringify(file4)),fromCode(file4.code),readBak(store),read(store).d,parse(d),fromCode(toCode(d))]) {
    assert.equal(x.v,6); const s = x.street, t = s.snap;
    assert.deepEqual([x.cash,x.earned,x.seen['up:back'],s.owe,s.fest,s.show[1].v],[1620,1600001,121,870,7,1440000]);
    assert.deepEqual([x.stat.bestHaul,x.stat.pay[0],x.stat.loot.cash,x.places.corner.best],[144154,[2,0,2,4490,51,1.04],51,144154]);
    assert.deepEqual([x.wars[0].best,x.wars[0].mine.pts,x.night.cards[0].pay,x.out.card.pay,x.chain.cards[0].pay,x.chain.total,x.chain.pay],[3001,921,1956,1956,1956,4175,1761]);
    assert.deepEqual([s.news[0].v,s.news[1].v],[{p:'corner',m:3910,n:53},2073]); assert.deepEqual(s.show[0].snap,t);
    assert.deepEqual([t.gross,t.lost,t.retained,t.net,t.mult,t.total,t.nearCash,t.stuntCash,t.job.v,t.best],[3910,41,3869,4334,undefined,4490,94,20,25,true]);
    assert.deepEqual([t.lines[0].value,t.lines[1].value,t.kitUse.wok.value,t.spilled[0].value,t.bonus[0].v,t.bonus[1].v,t.bill[0].v],[2600,1200,1200,400,110,18,-206]);
    assert.deepEqual(t.cash,{before:147,after:4637}); assert.deepEqual(t.prev,{total:2236,lost:9});
  }
  store.setItem(KEY,'{'); same(read(store).d,parse(o));
});
test('调价不追账：面馆开张、升级、正在盖的都只换单位', () => {
  for (const v of [1,2,3,4]) for (const lv of [0,1,2,3]) {
    const d = fresh(1); d.v = v; d.street.shops.noodle = lv; d.cash = v === 4 ? 1235 : 25;
    const base = v === 4 ? 198 : 200;
    assert.equal(parse(d).cash,base);
    if (lv < 2) {
      d.street.build = [{k:'shop',id:'noodle',to:lv+1,on:1}];
      const x = parse(d); assert.equal(x.cash,base); assert.equal(x.street.build.length,1); landed(x,1); assert.equal(x.cash,base); assert.equal(x.street.shops.noodle,lv+1); assert.equal(parse(x).cash,x.cash);
    }
  }
});

test('已买的装备、店和摆设不退补。降价和涨价的工地一起到期，照原单交货', () => {
  for (const v of [4,5]) {
    const d = fresh(1), k = v === 4 ? 10 : 1; d.v = v; d.gear.backpack = 2; d.cash = 12345*k;
    d.street.shops.club = 1; d.street.plaza.chess = { at:1, on:1 };
    d.street.build = [{ k:'shop', id:'club', to:2, on:2, paid:1300000*k }, { k:'plaza', id:'lamp', to:1, at:2, on:2, paid:200000*k }];
    const a = parse(d); assert.deepEqual(a.street.build.map(b => b.paid),[2080000,320000]); assert.equal(a.cash,19752);
    const b = fromCode(toCode(a)); assert.equal(landed(b,1).length,0); assert.equal(landed(b,2).length,2); assert.equal(landed(b,2).length,0);
    assert.deepEqual([b.gear.backpack,b.street.shops.club,b.street.plaza.chess.at,b.street.plaza.lamp.at,parse(b).cash],[2,2,1,2,19752]);
  }
});
test('第五版发行档：原档备份，钱包、报纸、纪录和两批面额分别换一次，战书分数原样留着',()=>{
  const text=readFileSync(new URL('file-5.json',DIR),'utf8'), old=JSON.parse(text), from=fromFile(toFile(old).text), raw=text, disk=mem({[KEY]:raw});
  const d=read(disk).d;assert.equal(disk.getItem(BAK),raw);assert.equal(d.cash,51374);assert.equal(read(disk).d.cash,51374);
  for(const a of [from,fromCode(toCode(old)),d,parse(from),fromFile(toFile(from).text)]){
    assert.deepEqual([a.v,a.cash,a.earned,a.street.owe,a.places.corner.best,a.stat.bestHaul,a.stat.pay[0][3]],[6,51374,1066666,69,19752,19752,19378]);
    assert.deepEqual([a.street.snap.gross,a.street.snap.lost,a.street.snap.net,a.street.snap.total,a.street.snap.lines[0].value,a.street.show[0].snap.gross],[18000,400,21120,21120,18000,9000]);
    assert.equal(a.street.snap.mult,undefined);assert.equal(a.street.news[0].v.m,18000);assert.equal(a.wars[0].mine.pts,701);assert.equal(a.wars[0].best,72514);assert.equal(a.seen['up:cash'],1);
  }
  delete from.seen['up:cash'];assert.equal(parse(from).seen['up:cash'],undefined);assert.equal(fresh().seen['up:cash'],undefined);
});
