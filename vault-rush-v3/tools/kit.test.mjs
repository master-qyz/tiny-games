// 口袋：底表、来源、格数、互斥、招牌、归一化、改属性、插件名单、起名、文字两种语言：node --test tools/kit.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { BTN, COLS, CREW, HOW, ITEMS, NAMES, ODD, SCHOOLS, TEXT } from '../src/data/kit.js';
import { SHOPS } from '../src/data/street.js';
import { SPECIALS } from '../src/data/special.js';
import { SOON } from '../src/data/ready.js';
import { BODY, KIT, MATE } from '../src/data/tune.js';
import { fresh } from '../src/game/fresh.js';
import { stats } from '../src/game/stats.js';
import { makeRng } from '../src/game/deal.js';
import * as K from '../src/game/kit.js';

const NOW = new Set(SOON), IDS = Object.keys(ITEMS), MATES = Object.keys(CREW); SOON.clear(); // 测规矩，当全部内容都做好了
const save = (ch = 6, shops = {}, done = {}) => { const d = fresh(0); d.story.ch = ch; Object.assign(d.street.shops, shops); d.special.done = done; return d; };
/** 什么都有的存档：八家店二级、两处特殊地点去成过；洗衣店二级 = 6 格 */
const rich = (ch = 6) => save(ch, Object.fromEntries(Object.keys(SHOPS).map((id) => [id, 2])), { casino: 1, mansion: 1 });
const kit = (items = [], crew = [], seat = 'rabbit') => ({ name: '', items, crew, seat });
/** 合不合法：格数、一件要按的、不互斥、不重复、副驾驶不在格子里 */
const legal = (d, k, n = K.cells(d)) => K.used(k) <= n && k.items.filter((id) => ITEMS[id].key).length <= 1 && !(k.items.includes('roadster') && k.items.includes('trailer')) && new Set([...k.items, ...k.crew, k.seat]).size === k.items.length + k.crew.length + 1 && k.items.every((id) => ITEMS[id]) && k.crew.every((id) => CREW[id]);

test('底表：22 件道具、5 个伙计，颜色、来源、互斥都对得上', () => {
  assert.equal(IDS.length, 22); assert.equal(MATES.length, 5); assert.equal(COLS.length, 8);
  for (const id of IDS) { const t = ITEMS[id], [from, lv] = t.from; assert.ok(t.col === null || COLS.includes(t.col), id); assert.ok([1, 2].includes(t.size), id); assert.ok(['auto', 'action', 'throw', 'tool'].includes(t.uses), id); assert.equal(!!t.key, t.uses === 'tool', id + ' 道具键'); assert.ok(from in SHOPS ? [1, 2].includes(lv) : from in SPECIALS && lv === 1, id); for (const b of t.ban || []) assert.ok(ITEMS[b].ban.includes(id), `${id} 和 ${b} 要互相写`); }
  for (const id of MATES) { assert.ok(CREW[id].shop in SHOPS); assert.ok(CREW[id].from[0] in SHOPS); } for (const c of COLS) assert.ok(IDS.filter((id) => ITEMS[id].col === c).reduce((a, id) => a + ITEMS[id].size, 0) + (c === 'crew' ? MATES.length : 0) >= KIT.signAt, c + ' 凑得出招牌'); assert.equal(new Set(COLS.map((c) => SCHOOLS[c].sign)).size, 8);
});
test('有哪些：跟着店几级、特殊地点去成过没有；没做好的不出现', () => {
  const d = save(1); assert.deepEqual(K.owned(d), { items: ['jack'], crew: ['rabbit'] }); d.street.shops.noodle = 1; assert.deepEqual(K.owned(d).items, ['jack', 'mitts', 'score']); d.street.shops.noodle = 2; assert.ok(K.owned(d).items.includes('tramp')); d.street.shops.tea = 1; assert.deepEqual(K.owned(d).crew, ['rabbit', 'bear']);
  assert.ok(!K.owned(d).items.includes('vacuum')); d.special.done.casino = 1; assert.ok(K.owned(d).items.includes('vacuum')); const all = K.owned(rich()); assert.equal(all.items.length, 22); assert.equal(all.crew.length, 5);
  for (const x of NOW) SOON.add(x); const none = K.owned(rich()); for (const id of [...none.items, ...none.crew]) assert.ok(id === 'rabbit' || !NOW.has('kit:' + id)); assert.ok(none.crew.includes('rabbit'), '兔子永远在'); SOON.clear();
});
test('格数：开局 3，储蓄 4，珠宝 5，车库二级再加 1，封顶 6', () => { assert.deepEqual([1, 2, 3, 4, 6, 8].map((ch) => K.cells(save(ch))), [3, 4, 5, 5, 5, 5]); assert.equal(K.cells(save(1, { garage: 2 })), 4); assert.equal(K.cells(save(6, { garage: 1 })), 5); assert.equal(K.cells(save(6, { garage: 3 })), 6); });
test('放和拿：不动传进来的；格子不够说 full；要按的只有一件；拖斗和小跑车互相换出来', () => {
  const d = save(1, { noodle: 2, barber: 1, tea: 1 }), a = kit(), was = JSON.stringify(a), b = K.put(a, 'mitts', d); assert.equal(JSON.stringify(a), was); assert.deepEqual(b.items, ['mitts']); assert.deepEqual(K.take(b, 'mitts').items, []); assert.deepEqual(b.items, ['mitts']);
  assert.deepEqual(K.canAdd(d, b, 'tray'), { ok: false, drop: [], why: 'full' }); assert.deepEqual(K.put(b, 'tray', d).items, ['mitts']); assert.deepEqual(K.canAdd(d, b, 'mitts'), { ok: false, drop: [], why: null }, '已经在里面'); assert.deepEqual(K.canAdd(d, b, 'nope'), { ok: false, drop: [], why: null });
  const c = kit(['tramp', 'score']), r = K.canAdd(d, c, 'cape'); assert.deepEqual(r, { ok: true, drop: ['tramp'], why: 'key' }); assert.deepEqual(K.put(c, 'cape', d).items, ['score', 'cape']); const big = rich(), t = kit(['trailer', 'jack']); assert.deepEqual(K.canAdd(big, t, 'roadster'), { ok: true, drop: ['trailer'], why: 'ban' }); assert.deepEqual(K.put(t, 'roadster', big).items, ['jack', 'roadster']); assert.deepEqual(K.put(kit(['roadster']), 'trailer', big).items, ['trailer']);
  assert.deepEqual(K.canAdd(save(1, { barber: 1, noodle: 2 }), kit(['tramp', 'mitts']), 'cape'), { ok: false, drop: ['tramp'], why: 'full' }, '换下来还是放不下'); assert.deepEqual(K.put(kit(), 'bear', d).crew, ['bear']); assert.equal(K.canAdd(d, kit(), 'rabbit').ok, false, '已经坐在副驾驶');
});
test('副驾驶：不占格、不算颜色；从格子里请过来就换个位置', () => { const k = kit(['score'], ['bear', 'raccoon'], 'rabbit'); assert.equal(K.used(k), 3); assert.deepEqual(K.colors(k), { fly: 1, crew: 2 }); assert.deepEqual(K.signs(k), []); const s = K.seat(k, 'bear'); assert.equal(s.seat, 'bear'); assert.deepEqual(s.crew, ['rabbit', 'raccoon']); assert.equal(K.used(s), 3); assert.equal(K.seat(k, 'driver').seat, 'driver'); assert.deepEqual(K.seat(k, 'driver').crew, ['bear', 'raccoon']); assert.deepEqual(K.signs(kit(['whistle'], ['bear'])), ['crew']); assert.equal(K.seat(k, 'nope').seat, 'rabbit'); });
test('3–6 格随便放两万次：每一步都合法，招牌最多两块，格子够就放得进', () => {
  const r = makeRng(9), all = [...IDS, ...MATES]; for (let g = 0; g < 1000; g++) { const d = rich(1 + (g % 6)); if (g % 3) d.street.shops.garage = 1; const o = K.owned(d), own = all.filter((x) => o.items.includes(x) || o.crew.includes(x)); let k = kit(); const n = K.cells(d);
    for (let i = 0; i < 20; i++) { const id = r.pick(own), can = K.canAdd(d, k, id), was = k; if (r() < .2) k = K.take(k, id); else if (r() < .1 && CREW[id]) k = K.seat(k, id); else { k = K.put(k, id, d); if (can.ok) { assert.ok([...k.items, ...k.crew].includes(id)); for (const x of can.drop) assert.ok(!k.items.includes(x)); } else assert.deepEqual(k, was); }
      assert.ok(legal(d, k), JSON.stringify(k)); assert.ok(K.signs(k).length <= 2); assert.deepEqual(K.fix(d, k), { ...k, skills: [] }, '合法的归一化后不变'); } assert.ok(n >= 3 && n <= 6); }
});
test('归一化：再乱的口袋出来都合法，没有的、今晚不许的、放不下的都丢掉', () => {
  const r = makeRng(21), all = [...IDS, ...MATES, 'nope', 'vault', 'cash']; for (let g = 0; g < 4000; g++) { const d = g % 2 ? rich(1 + (g % 6)) : save(1 + (g % 6), { noodle: g % 3, tea: g % 2, garage: 1 + (g % 2) }), pick = () => Array.from({ length: Math.floor(r() * 9) }, () => r.pick(all)), force = r() < .3, forbid = r() < .3 ? ['trailer', 'roadster', 'rabbit'] : [], n = r() < .3 ? 4 : undefined, k = K.fix(d, { items: pick(), crew: pick(), seat: r.pick(all) }, { force, forbid, cells: n }), own = K.owned(d); assert.ok(legal(d, k, n), JSON.stringify(k)); if (!force) for (const id of [...k.items, ...k.crew]) assert.ok(own.items.includes(id) || own.crew.includes(id)); for (const id of [...k.items, ...k.crew]) assert.ok(!forbid.includes(id)); }
  for (const x of [null, undefined, {}, { items: null, crew: null }]) assert.deepEqual(K.fix(save(), x), { name: '', items: [], crew: [], seat: 'rabbit', skills: [] }); assert.deepEqual(K.fix(rich(1), kit(['hammer', 'mitts', 'score'], ['bear']), { cells: 4 }), { ...kit(['hammer', 'mitts']), skills: [] }, '从最后一件往外丢');
});
test('招牌、道具键、车壳、伙计几级', () => {
  assert.deepEqual(K.signs(kit(['cape', 'ticker', 'mitts', 'score'])), ['fly', 'risk'], '按 COLS 的次序'); assert.deepEqual(K.signs(kit(['mitts'])), []); assert.equal(K.toolOf(kit()), 'flash'); assert.equal(K.toolOf(kit(['mitts', 'whistle'])), 'whistle'); assert.equal(K.toolOf(kit(['cape', 'score', 'dyna'])), 'dyna', '连环劫：键给最后抽到的那件'); assert.equal(K.shellOf(kit(['roadster'])), 'roadster'); assert.equal(K.shellOf(kit(['trailer'])), 'van');
  const d = save(6, { tea: 2, garage: 3, club: 0 }); assert.deepEqual(K.crewList(kit([], ['bear', 'driver']), d), [{ id: 'rabbit', seat: true, lv: 3 }, { id: 'bear', seat: false, lv: 2 }, { id: 'driver', seat: false, lv: 1 }]);
});
test('改属性：C 稿 6.4 那张表一行一行对；空口袋一个数都不动', () => {
  const d = save(1), b = { ...BODY }, st = (items = [], crew = [], seat = 'rabbit', e = d) => stats(e, K.fix(e, kit(items, crew, seat), { force: true, cells: 9 })), diff = (s) => Object.fromEntries(Object.keys(BODY).filter((k) => s[k] !== b[k]).map((k) => [k, typeof s[k] === 'number' ? +s[k].toFixed(3) : s[k]]));
  assert.deepEqual(diff(st()), {}); assert.deepEqual(diff(st(['trailer'])), { vanSlots: b.vanSlots * 2, hitMult: 1.2 }); assert.deepEqual(diff(st(['roadster'])), { vanSlots: Math.round(b.vanSlots * .55), topSpeed: 1.12, hitMult: .8, noBig: true }); assert.deepEqual(diff(st(['mitts'])), { grabRate: +(b.grabRate * .85).toFixed(3), stackRate: +(b.stackRate * .85).toFixed(3), holdRate: .85, throwRange: 9 });
  assert.deepEqual(diff(st(['tray'])), { stackMax: Math.round(b.stackMax * 2.2), sway: +(b.sway * .7).toFixed(3) }); assert.deepEqual(diff(st(['steth'])), { lockPins: b.lockPins - 1 }); assert.deepEqual(diff(st(['jack'])), { jackSpeed: 1.3 }); assert.deepEqual(diff(st(['paws'])), { canRun: false }); assert.deepEqual(diff(st([], [], 'driver')), { nearBonus: 1.1, hitMult: .8 }); assert.deepEqual(diff(st([], ['driver'], 'rabbit', save(1, { club: 3 }))), { nearBonus: MATE.driver.near[2], hitMult: MATE.driver.hurt[2] });
  assert.deepEqual(diff(st(['cape', 'ticker'])), { nearBonus: 2 }); assert.equal(st(['roadster', 'loupe']).nitroCap, b.nitroCap + 1); for (const id of ['score', 'strap', 'skates', 'hammer', 'horn', 'dyna', 'hoodie', 'uniform', 'loupe', 'whistle', 'twin', 'vacuum', 'tramp']) assert.deepEqual(diff(st([id])), {}, id + ' 只在插件里做'); assert.equal(K.applyKit(b, null, d), b);
});
test('插件名单：只列有插件文件的，招牌两边都有，拖斗和车神上路也装，会的手艺带上', () => {
  const d = rich(); d.skill.has = ['ride', 'slide', 'nope']; assert.deepEqual(K.modList(K.fix(d, kit(['mitts', 'score', 'trailer'], [], 'driver'))), { heist: ['kit/mitts', 'kit/score', 'kit/trailer', 'sign/net', 'skill/slide', 'skill/ride'], escape: ['road/net', 'road/trailer', 'road/driver'] }); assert.deepEqual(K.modList(kit(['tray', 'ticker', 'roadster'])), { heist: ['kit/ticker'], escape: [] });
  for (const id of IDS) assert.equal(K.modList(kit([id])).heist.includes('kit/' + id), !!ITEMS[id].plug, id);
});
test('缺什么：按表里的次序，最多两句，只在真有东西可放的时候才提空格', () => {
  const d = save(2, { noodle: 1 }), zh = (k, c, e = d) => K.advice(e, k, c).map((x) => x[0]), c = (o) => ({ place: 'corner', kind: 'bank', manifest: 'plain', ...o }), full = kit(['mitts', 'score', 'jack']);
  assert.deepEqual(zh(full, null), []); assert.deepEqual(zh(kit(['mitts']), null), ['道具格还空着 2 格']); assert.deepEqual(zh(kit(), null, save(1, { garage: 0 })), [], '一件都没有就别念叨'); { const at = (e, k = full) => zh(k, c({ place: 'savings' }), e), miss = '这家有人巡逻，你没带对付的东西'; assert.deepEqual(at(save(2, { noodle: 2 })), [miss], '家里有蹦床才说没带'); assert.deepEqual(at(d), ['这家有人巡逻。修好阿强理发，送你斗牛红布对付他们'], '一样都没有，说去哪家店'); assert.deepEqual(at(save(1, { noodle: 1 })), [], '这一章哪家店都弄不到就不提'); assert.match(at(save(3, { noodle: 1, barber: 0, grocer: 1 }))[0], /阿强理发/); const e = save(3, { noodle: 1, grocer: 1 }); e.street.build = [{ k: 'shop', id: 'grocer', to: 2 }]; assert.deepEqual(K.source(e, 'uniform cape whistle dyna tramp').id, 'dyna', '正在盖的排最前'); assert.match(at(e)[0], /快盖好了/); SOON.add('shop:barber').add('kit:tramp'); assert.deepEqual(at(save(2, { noodle: 1 })), [], '店和东西没放出来就不提'); SOON.clear(); } assert.deepEqual(zh(kit(['cape', 'score', 'jack']), c({ place: 'savings' })), []);
  assert.match(zh(full, c({ manifest: 'box' }))[0], /箱子/); assert.deepEqual(zh(kit(['mitts', 'score'], ['raccoon']), c({ manifest: 'box' })), []); assert.match(zh(kit(['roadster']), c({ manifest: 'big' }))[0], /小跑车/); assert.match(zh(kit(['mitts']), c({ manifest: 'big' }))[0], /搬大件的家伙/); assert.deepEqual(zh(full, c({ manifest: 'big' })), []);
  for (const [bounty, k, re] of [['twotrips', kit(['mitts', 'score', 'horn']), /两趟/], ['silent', kit(['hammer', 'jack', 'horn']), /不出大响/], ['encore', full, /铃响/]]) { assert.match(zh(k, c({ bounty, take: true }))[0], re); assert.ok(!zh(k, c({ bounty })).some((s) => re.test(s)), '没接就不提'); } assert.equal(zh(kit(), c({ place: 'reserve', manifest: 'box', bounty: 'twotrips', take: true }), rich()).length, 2);
  assert.match(zh(kit(['twin', 'mitts', 'horn']), c({ place: 'casino', kind: 'special' }))[0], /用不上/, '那里没有金像，带绞盘等于空占一格'); assert.ok(!zh(kit(['twin', 'mitts', 'horn']), c({ place: 'reserve' })).some((s) => /用不上/.test(s)));
});
test('叫什么：自己起的 → 招牌 → 杂牌军；起名去掉脏东西、按宽度截断', () => {
  const d = rich(); assert.equal(K.kitName(d), '杂牌军'); K.saveKit(d, kit(['mitts', 'score'])); assert.equal(K.kitName(d), '灌篮手一队'); K.saveKit(d, kit(['mitts', 'score', 'cape', 'ticker'])); assert.equal(K.nameKit(d, '  深夜\n快递队\u200b '), '深夜 快递队'); assert.equal(K.kitName(d, 1), '杂牌军'); K.useKit(d, 1); assert.equal(d.kit.cur, 1); assert.deepEqual(d.kit.sets[1], kit()); assert.equal(K.nameKit(d, '   '), '杂牌军'); K.useKit(d, 9); assert.equal(d.kit.cur, 1);
  assert.equal(K.cleanName('一二三四五六七八九十'), '一二三四五六七八'); assert.equal(K.cleanName('abcdefghijklmnopqrst'), 'abcdefghijklmnop'); assert.equal(K.cleanName('猫\u0000\u0007\t猫'), '猫 猫'); assert.equal(K.cleanName('<b>x</b>'), '<b>x</b>', '只当字，不当网页'); assert.equal(K.cleanName(null), ''); assert.equal(K.cleanName('👨‍👩‍👧'.repeat(20)), '👨‍👩‍👧'.repeat(8), '表情不拆开'); for (const n of NAMES) assert.equal(K.cleanName(n), n);
  assert.ok(!('skills' in K.saveKit(d, K.fix(d, kit(['mitts'])))), '存回去不带多余的');
});

// ---------- 字 ----------
const DUMP = "import('./src/data/kit.js').then(m=>console.log(JSON.stringify({TEXT:m.TEXT,HOW:m.HOW,BTN:m.BTN,NAMES:m.NAMES,S:m.SCHOOLS})))", dump = (lang) => JSON.parse(execFileSync(process.execPath, ['-e', DUMP], { cwd: new URL('..', import.meta.url).pathname, env: { ...process.env, VR_LANG: lang }, encoding: 'utf8' }));
test('文字：22 + 5 + 闪光弹，中英都有、不超长、没有写死的按键', () => {
  const zh = dump('zh'), en = dump('en'), ids = [...IDS, ...MATES, 'flash'], han = /[\u4e00-\u9fff]/; assert.deepEqual(Object.keys(TEXT).sort(), ids.slice().sort());
  for (const id of ids) for (const k of ['name', 'does', 'cost']) { const a = zh.TEXT[id][k], b = en.TEXT[id][k]; assert.ok(han.test(a), `${id}.${k} 中文`); assert.ok(b && !han.test(b), `${id}.${k} 英文`); assert.ok([...a].length <= 34, `${id}.${k} ${[...a].length} 个字`); assert.ok(b.length <= 92, `${id}.${k} ${b.length}`); assert.ok(!/treasure/i.test(b), id); }
  assert.ok([...Object.values(zh.TEXT)].every((t) => [...t.name].length <= 6)); assert.ok([...Object.values(en.TEXT)].every((t) => t.name.length <= 20)); for (const k in zh.BTN) { assert.ok([...zh.BTN[k]].length <= 4, zh.BTN[k]); assert.ok(en.BTN[k].length <= 7, en.BTN[k]); assert.ok(!han.test(en.BTN[k])); }
  for (const k in HOW) { const p = (s) => (s.match(/\{\w+\}/g) || []).sort().join(); assert.equal(p(zh.HOW[k]), p(en.HOW[k]), k); assert.ok(ITEMS[k] || k === 'flash'); assert.ok(p(en.HOW[k]), k); const u = ITEMS[k]?.uses || 'tool'; assert.ok(zh.HOW[k].includes(`{${u}}`), `${k} 用的是 ${u}`); } for (const id of IDS) assert.equal(ITEMS[id].uses !== 'auto', id in HOW, id); for (const k in BTN) assert.ok(BTN[k]);
  for (const c of COLS) for (const k of ['tag', 'name', 'mark', 'bank', 'road']) { assert.ok(han.test(zh.S[c][k])); assert.ok(en.S[c][k] && !han.test(en.S[c][k])); } assert.equal(zh.NAMES.length, 30); assert.equal(en.NAMES.length, 30); assert.equal(new Set(en.NAMES).size, 30); for (const n of [...zh.NAMES, ...en.NAMES]) assert.equal(K.cleanName(n), n); for (const [a, b] of ODD) assert.ok(ITEMS[a] && ITEMS[b]);
});
test('词表和表里的字一字不差', () => { const g = JSON.parse(readFileSync(new URL('glossary/kit.json', import.meta.url), 'utf8')), en = dump('en'), zh = dump('zh'), map = new Map(g.map((x) => [x.zh + '|' + (x.note || ''), x.en])); for (const id in TEXT) assert.equal(map.get(zh.TEXT[id].name + '|'), en.TEXT[id].name, id); for (const c of COLS) { assert.equal(map.get(zh.S[c].name + '|' + (c === 'fine' ? 'school' : '')), en.S[c].name, c); assert.equal(map.get(zh.S[c].mark + '|'), en.S[c].mark, c); } });
test('图标：每件都有，和别的块不撞名', async () => {
  const dir = new URL('../src/ui/icons/', import.meta.url), { ICONS } = await import('../src/ui/icons/kit.js'), all = new Map(); for (const id of [...IDS, ...MATES]) assert.ok(ICONS[id], id); for (const c of COLS) assert.ok(ICONS['sch_' + c], c); assert.ok(existsSync(dir));
  for (const f of readdirSync(dir)) { const m = await import(new URL(f, dir)); for (const k in m.ICONS) { assert.ok(!all.has(k), `${k} 在 ${all.get(k)} 和 ${f} 里都有`); all.set(k, f); } } const { EVENTS, BOUNTIES, MANIFESTS } = await import('../src/data/deals.js'); for (const t of [EVENTS, BOUNTIES, MANIFESTS]) for (const k in t) assert.ok(all.has(t[k].ic) || t[k].ic === 'fragile' || t[k].ic === 'push', k + ' 图标 ' + t[k].ic);
});
