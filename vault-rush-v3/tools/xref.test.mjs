// 数据表之间的 id 交叉引用：谁引用了谁，那一头都得真有。改名、删条目、加新内容以后跑它：node --test tools/xref.test.mjs
// 只查“名字对不对得上”。数值归 eco / price / deal / maps 那几套测试，字归 glossary。查出来的一次全列出来，不是遇到第一个就停
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { PLACES, banks, isPlace, placeOf, specials, BORROW } from '../src/data/places.js';
import { SHOPS, SHOP_IDS, PLAZA, RELICS, SETS, PARTS } from '../src/data/street.js';
import { FIXED } from '../src/data/town.js';
import { ITEMS, CREW, SCHOOLS, COLS, TEXT, HOW, BTN, ODD, ROAD_USE, roadTool } from '../src/data/kit.js';
import { MANIFESTS, OK, EVENTS, BOUNTIES, CLASH, NOT_AT, NOT_WITH } from '../src/data/deals.js';
import { CHAPTERS, TREATS, QUOTA, TIER_RULES, BEATS, fits } from '../src/data/chapters.js';
import { BIGJOBS } from '../src/data/bigjobs.js';
import { MINIS, GATES, SHOTS } from '../src/data/finale.js';
import { LAMPS, LAMP_TEN } from '../src/data/lamps.js';
import { SKILLS } from '../src/data/skills.js';
import { GEAR, GEAR_GROUPS, GEAR_IDS, ON_VAN } from '../src/data/gear.js';
import { STAGES } from '../src/data/stages.js';
import { LOOT, METHODS, METHOD_ORDER, BOX_DROPS } from '../src/data/loot.js';
import { SPECIALS, ORDER, NIGHTS, NIGHT_NAME, NEST, CARGO, LISTS, CLUES, SAY, HACK, MAXN, LOOK4, FLOOR4 } from '../src/data/special.js';
import { BIG_SPOTS, TIERS } from '../src/data/spots.js';
import { PILE, CARDS, BAD, FILL, FIT, FIX, TOP, NIGHT, FIRST, DRESS, ICON, BIG, SAFE_DROPS, UNIT } from '../src/data/rooms.js';
import { SOON } from '../src/data/ready.js';
import * as TUNE from '../src/data/tune.js';
import { fillMap, MAPS as TABLE } from '../src/data/maps/index.js';
import { MAPS as BANK_MAPS } from '../src/data/maps/banks.js';
import { MAPS as SPECIAL_MAPS } from '../src/data/maps/special.js';
import { MAPS as ZERO_MAPS } from '../src/data/maps/zero.js';
import { build, nightsOf } from '../src/game/deal.js';
import { createRun } from '../src/game/run.js';
import { fresh } from '../src/game/fresh.js';
import { fairGear } from '../src/game/eco.js';
import { fix, modList } from '../src/game/kit.js';
import { nightOf } from '../src/game/special.js';
import { script } from '../src/game/story.js';
import { ROUTES, FINALE_LEN } from '../src/escape/routes.js';
import { timeOf } from '../src/art/times.js';
import { TRACKS } from '../src/audio/tracks.js';
import { ICONS as BASE_ICONS, ALIAS } from '../src/ui/icons/base.js';
import { ICONS as KIT_ICONS } from '../src/ui/icons/kit.js';

const RAW = { ...BANK_MAPS, ...SPECIAL_MAPS, ...ZERO_MAPS }, MAPS = Object.fromEntries(Object.entries(RAW).map(([id, m]) => [id, fillMap(id, m)]));
const keys = Object.keys, has = (t, id) => Object.hasOwn(t, id), BANK = banks().map((p) => p.id), SPEC = specials().map((p) => p.id), RULES = Object.values(TIER_RULES).flat(), chapterOfPlace = (id) => placeOf(id).chapter;
/** 攒一张单子，最后一起报 */
const list = () => { const bad = []; return { ok: (yes, say) => { if (!yes) bad.push(say); }, same: (a, b, say) => { const x = [...a].sort().join(' '), y = [...b].sort().join(' '); if (x !== y) bad.push(`${say}：${x} ≠ ${y}`); }, end: () => assert.deepEqual(bad, [], '\n' + bad.join('\n')) }; };
const pair = (t) => Array.isArray(t) && t.length === 2 && t.every((s) => typeof s === 'string' && s.trim());
const WAIT = new Set(SOON); SOON.clear(); // 名单先抄一份；下面开单、走剧本都当全部内容已经做好
const SRC = new URL('../src/', import.meta.url), file = (p) => existsSync(new URL(p, SRC));

// ---------- 店、老物件、金猫 ----------
test('每张表里的键和自己写的 id 一样', () => { const c = list(); for (const [n, t] of Object.entries({ SHOPS, PLAZA, RELICS, SETS, PARTS, SPECIALS, MINIS, GATES, LAMPS, CARGO })) for (const k in t) c.ok(t[k].id === k, `${n}.${k} 写的是 ${t[k].id}`); c.end(); });
test('店和老物件互相指着：三级要的那件就住在这家；摆广场的在 PLAZA 有位子', () => {
  const c = list(); for (const id of SHOP_IDS) { const r = SHOPS[id].relic; c.ok(RELICS[r]?.home === id, `${id} 三级要 ${r}，它住在 ${RELICS[r]?.home}`); c.ok(SHOPS[id].open === 0 || SHOPS[id].open <= SHOPS[id].two, id + ' 二级比一级还早'); }
  for (const id in RELICS) { const r = RELICS[id]; c.ok(BANK.includes(r.from), `${id} 从 ${r.from} 搬`); c.ok(SETS[r.set]?.items.includes(id), `${id} 不在 ${r.set} 那一套里`); c.ok(r.home === 'plaza' ? PLAZA[id]?.relic === id : SHOPS[r.home]?.relic === id, `${id} 回 ${r.home}，那边没认`); }
  for (const b of BANK) c.ok(keys(RELICS).filter((k) => RELICS[k].from === b).length === 2, b + ' 不是两件老物件'); c.same(keys(TUNE.RELIC).filter((k) => TUNE.RELIC[k].how), keys(RELICS), 'tune 的 RELIC'); c.end();
});
test('四套 ↔ 特殊地点 ↔ 广场上送的那样，三头对得上', () => {
  const c = list(); c.same(ORDER, keys(SPECIALS), 'ORDER'); for (const s in SETS) { const o = SETS[s].opens; c.ok(SPECIALS[o]?.set === s, `${s} 开 ${o}，${o} 说自己归 ${SPECIALS[o]?.set}`); c.ok(SETS[s].items.length === 3 && SETS[s].items.every((k) => RELICS[k]?.set === s), s + ' 的三件'); }
  for (const id in SPECIALS) { const d = SPECIALS[id].deco; c.ok(PLAZA[d]?.gift === id, `${id} 送 ${d}，广场上写的是 ${PLAZA[d]?.gift}`); c.ok(SPECIALS[id].live || PLAZA[d]?.later, `${id} 还没开，${d} 却算进 40 处`); c.ok(!!FIXED[d]?.later === !SPECIALS[id].live, `${id} 开没开和 ${d} 搭不搭得出来对不上`); }
  for (const id in PLAZA) { const p = PLAZA[id]; c.ok(['price', 'gift', 'relic'].filter((k) => p[k]).length === 1, `${id} 怎么来的写了不止一种`); c.ok(p.gift ? isPlace(p.gift) : p.relic ? has(RELICS, p.relic) : p.ch >= 1 && p.ch <= 6, id + ' 的来源'); c.ok(p.spots >= 1, id + ' 没地方摆'); } c.end();
});
test('金猫六件 ↔ 六次大活 ↔ 六章六家，外加猫头门和六个投奔的员工', () => {
  const c = list(); c.same(keys(BIGJOBS), keys(PARTS), '大活和部件'); const seen = new Set();
  for (const id in BIGJOBS) { const b = BIGJOBS[id]; c.ok(PARTS[id].from === b.place, `${id} 一处说在 ${PARTS[id].from} 一处说在 ${b.place}`); c.ok(CHAPTERS[b.ch - 1].place === b.place && chapterOfPlace(b.place) === b.ch, `${id} 的章`); c.ok(b.name[0] === PARTS[id].name || b.name[1] === PARTS[id].name, id + ' 两处名字不一样'); c.ok([b.name, b.say, b.head].every(pair), id + ' 缺一边文字'); c.ok(b.staff && !seen.has(b.staff), `${id} 的员工 ${b.staff} 重了`); seen.add(b.staff); c.ok(has(TUNE.BIG, id), id + ' 在 tune 里没有数'); c.ok(MAPS[b.place].cat?.at && 'NSWE'.includes(MAPS[b.place].cat.face), b.place + ' 没有猫头门'); }
  for (const p in BIG_SPOTS) c.ok(BANK.includes(p), 'BIG_SPOTS ' + p); c.end();
});

// ---------- 口袋 ----------
test('道具、伙计的来源：店开着、级数对，每家一级送两样、二级送一样', () => {
  const c = list(), gives = Object.fromEntries(SHOP_IDS.map((s) => [s, [0, 0]]));
  for (const [n, t] of [['道具', ITEMS], ['伙计', CREW]]) for (const id in t) { const [w, lv] = t[id].from; c.ok(has(SHOPS, w) ? lv === 1 || lv === 2 : SPEC.includes(w) && lv === 1, `${n} ${id} 来自 ${w} ${lv} 级`); if (has(SHOPS, w)) gives[w][lv - 1]++; c.ok(t[id].size === 1 || t[id].size === 2, id + ' 的格数'); }
  for (const s of SHOP_IDS) { const [a, b] = gives[s]; c.ok(a >= 1 && b >= (s === 'laundry' ? 0 : 1), `${s} 一级 ${a} 样、二级 ${b} 样`); } // 洗衣店二级给的是多一格口袋
  for (const id in CREW) c.ok(has(SHOPS, CREW[id].shop) && CREW[id].shop === CREW[id].from[0], `${id} 归 ${CREW[id].shop} 定级`);
  for (const id in ITEMS) { const t = ITEMS[id]; c.ok(t.col === null || COLS.includes(t.col), `${id} 是 ${t.col} 派`); c.ok(['auto', 'action', 'throw', 'tool'].includes(t.uses), `${id} 用 ${t.uses}`); c.ok(!!t.key === (t.uses === 'tool'), id + ' 占不占道具键两处写得不一样'); for (const b of t.ban || []) c.ok(ITEMS[b]?.ban?.includes(id), `${id} 不能配 ${b}，反过来没写`); } c.end();
});
test('八派：招牌、教室、关口、灯，一派一样不缺', () => {
  const c = list(); c.same(keys(SCHOOLS), COLS, 'SCHOOLS'); c.ok(new Set(COLS.map((k) => SCHOOLS[k].sign)).size === 8, '招牌重名'); c.same(keys(GATES).map((g) => GATES[g].sect), COLS, '八处关口的派'); c.same(keys(LAMPS).map((l) => LAMPS[l].school).filter(Boolean), COLS, '八盏灯的派');
  for (const k of COLS) c.ok(keys(ITEMS).filter((id) => ITEMS[id].col === k && ITEMS[id].size === 2).length === 1, k + ' 派应当正好有一件大家伙'); c.end();
});
test('道具的文字、按键说明、调的数，都认得道具', () => {
  const all = [...keys(ITEMS), ...keys(CREW), 'flash'], c = list(); c.same(keys(TEXT), all, 'TEXT'); for (const k in HOW) c.ok(all.includes(k), 'HOW.' + k); for (const k in ITEMS) if (['action', 'throw', 'tool'].includes(ITEMS[k].uses)) c.ok(has(HOW, k), k + ' 要按键却没写怎么用');
  for (const k in BTN) c.ok(all.includes(k) || all.some((id) => k.startsWith(id)) || k === 'hook' || k === 'hang', 'BTN.' + k); for (const [a, b] of ODD) c.ok(has(ITEMS, a) && has(ITEMS, b), `ODD ${a} ${b}`);
  c.same(keys(CREW), keys(CREW).filter((id) => has(TUNE.MATE, id)), 'tune 的 MATE 里缺伙计'); for (const k in TUNE.ROAD) c.ok([...COLS.map((x) => SCHOOLS[x].sign), 'horn', ...keys(EVENTS)].includes(k), 'ROAD.' + k); for (const k of [...TUNE.NOISE.paws, ...TUNE.NOISE.horn]) c.ok(has(TUNE.NOISE.lv, k), '盖得住的响声 ' + k); c.end();
});
test('手艺：编排里、数字表里、手艺表里是同一批', () => { const c = list(); c.same(keys(TUNE.SKILL), keys(SKILLS), 'tune 的 SKILL'); c.same(TREATS.filter((t) => t.id.startsWith('skill.')).map((t) => t.id.slice(6)), keys(SKILLS), 'TREATS'); c.ok(new Set(keys(SKILLS).map((k) => SKILLS[k].move)).size === keys(SKILLS).length, '两招记同一种次数'); c.end(); });
test('装备：换样的级数、属性、买在车上还是身上', () => { const c = list(), st = keys(createRun(fresh(0)).stats); for (const id of GEAR_IDS) { const g = GEAR[id]; for (const k in g.eff) c.ok(st.includes(k), `${id} 改 ${k}，属性表上没有`); c.ok(STAGES[id]?.length === g.at.length, id + ' 外形节点'); c.ok(g.at.every((n, i) => n >= 1 && n <= g.max && (!i || n > g.at[i - 1])), id + ' 换样的级数'); c.ok(has(TUNE.GROW, id), id + ' 没有价钱和数值'); c.ok(GEAR_GROUPS.some((x) => x.id === g.group), id + ' 不在任何一组'); } for (const id of ON_VAN) c.ok(has(GEAR, id), id); c.end(); });

// ---------- 主线 ----------
test('七章：地点、步子、规矩、开场那一句', () => {
  const c = list(), ONCE = ['cover', 'alarm', 'relic', 'kick', 'cut', 'locks', 'fakecat'], used = [];
  for (const h of CHAPTERS) { c.ok(isPlace(h.place) && chapterOfPlace(h.place) === h.n, `第 ${h.n} 章去 ${h.place}`); for (const b of h.beats) { if (b === 'big') c.ok(keys(BIGJOBS).some((k) => BIGJOBS[k].ch === h.n), `第 ${h.n} 章没有大活`); else if (h.n === 7) c.ok(has(MINIS, b) || b === 'act1', '第七章的 ' + b); else if (has(RELICS,b)) c.ok(RELICS[b].from === h.place && SHOPS[RELICS[b].home]?.relic === b,'失物归属 ' + b); else if (['wok','tray'].includes(b)) c.ok(h.n === 1 && ITEMS[b].size === 2 && h.beats[h.beats.indexOf(b)-1] === SHOPS[ITEMS[b].from[0]].relic,'借用次序 ' + b); else if (b !== 'free') used.push(ONCE.includes(b) ? b : `${h.place}.${b}`); } }
  c.ok(!CHAPTERS[0].beats.includes('tier3'),'第一章没有三档'); used.push('corner.tier3'); // 第二章回信用社时教
  c.same(keys(BEATS), used, 'BEATS 和各章的步子'); c.same(keys(TIER_RULES), BANK, 'TIER_RULES'); for (const b of BANK) { c.ok(TIER_RULES[b].length === 2, b + ' 不是两条档位规矩'); c.same(keys(TIERS[b]), TIER_RULES[b], `${b} 规矩的点位`); for (const r of TIER_RULES[b]) c.ok(has(TUNE.TIER, r), `规矩 ${r} 在 tune 里没有数`); } c.same(keys(TUNE.TIER), RULES, 'tune 的 TIER');
  for (const k in TUNE.CHASE.place) c.ok(BANK.includes(k), 'CHASE.place.' + k); c.ok(BANK.every((b) => has(TUNE.CHASE.place, b)), 'CHASE.place 少一家'); c.end();
});
test('小新鲜：每一样都存在，写着能去的地方都真去得成，而且那一章已经开了', () => {
  const c = list(), T = { bad: { W: 1, E: 1, M: 1 }, list: MANIFESTS, ev: EVENTS, job: BOUNTIES, skill: SKILLS }; c.ok(new Set(TREATS.map((t) => t.id)).size === TREATS.length, 'TREATS 有重名'); c.ok(QUOTA.length === 6 && QUOTA.at(-1) === TREATS.length, `末尾要放完 ${QUOTA.at(-1)} 样，表里 ${TREATS.length} 样`);
  for (const t of TREATS) {
    const [pre, id] = t.id.split('.'), open = BANK.filter((b) => fits(t, b)), can = { list: (b) => OK[b].includes(id) && nightsOf(b).includes(id), ev: (b) => !NOT_AT[id]?.includes(b), bad: (b) => PILE[b].includes(id), job: (b) => OK[b].some((m) => !CLASH.some(([j, ms, , at]) => j === id && (ms.includes(m) || at.includes(b)))), skill: () => true }[pre];
    c.ok(T[pre] && has(T[pre], id), t.id + ' 不认识'); for (const b of [...(t.at || []), ...(t.not || [])]) c.ok(BANK.includes(b), `${t.id} 写了地点 ${b}`); c.ok(!t.after || has(BEATS, t.after), `${t.id} 排在 ${t.after} 后面`);
    for (const b of open) c.ok(can(b), `${t.id} 说能在 ${b} 第一次出，那边出不了`); c.ok(open.some((b) => chapterOfPlace(b) <= t.ch), `${t.id} 第 ${t.ch} 章就排上了，那时去不了一家能出它的`);
  }
  for (const [pre, t] of [['list', MANIFESTS], ['ev', EVENTS], ['job', BOUNTIES]]) c.same(keys(t).filter((k) => k !== 'plain'), TREATS.filter((x) => x.id.startsWith(pre + '.')).map((x) => x.id.slice(pre.length + 1)), pre); c.end();
});
test('今晚卡：货单、突发、委托、相克表里的名字', () => {
  const c = list(); c.same(keys(OK), BANK, 'OK'); for (const b of BANK) for (const m of OK[b]) { c.ok(has(MANIFESTS, m), `${b} 能出 ${m}`); c.ok(nightsOf(b).includes(m), `${b} 能出 ${m}，房间牌发不出来`); } for (const m in MANIFESTS) c.ok(m === 'plain' || has(NIGHT, m), `${m} 没有对应的满仓牌`);
  for (const [j, ms, evs, at] of CLASH) { c.ok(has(BOUNTIES, j), 'CLASH ' + j); for (const m of ms) c.ok(has(MANIFESTS, m), `${j} 不配 ${m}`); for (const e of evs) c.ok(has(EVENTS, e), `${j} 不配 ${e}`); for (const p of at) c.ok(BANK.includes(p), `${j} 不去 ${p}`); } c.same(CLASH.map((x) => x[0]), keys(BOUNTIES), 'CLASH 一条一行');
  for (const e in NOT_AT) c.ok(has(EVENTS, e) && NOT_AT[e].every((p) => BANK.includes(p)), 'NOT_AT ' + e); for (const e in NOT_WITH) c.ok(has(EVENTS, e) && NOT_WITH[e].every((r) => RULES.includes(r)), 'NOT_WITH ' + e); for (const e in EVENTS) { c.ok(EVENTS[e].at === 'heist' || EVENTS[e].at === 'escape', `${e} 发生在 ${EVENTS[e].at}`); c.ok(EVENTS[e].at !== 'heist' || has(TUNE.DEAL, e), `${e} 在 tune 里没有数`); c.ok(EVENTS[e].at !== 'escape' || has(TUNE.ROAD, e), `${e} 在 ROAD 里没有数`); }
  c.same(keys(TUNE.DEAL.pay), keys(BOUNTIES), '奖金'); c.same(keys(TUNE.DEAL.floor), keys(BOUNTIES), '门槛'); c.ok(TUNE.CHAIN.open.startsWith('big') && +TUNE.CHAIN.open.slice(3) <= keys(BIGJOBS).length, '连环劫第几次大活开'); c.end();
});
test('第七章：八处关口的帮手、最快的那件，和地图上的关口一一对上', () => {
  const c = list(), at = (m) => MAPS[m].gates.map((g) => g.id); for (const id in GATES) { const g = GATES[id]; c.ok(has(SHOPS, g.shop), `${id} 的帮手来自 ${g.shop}`); for (const k of g.any) c.ok(ITEMS[k]?.col === g.sect, `${id} 要 ${k}，它是 ${ITEMS[k]?.col} 派不是 ${g.sect}`); c.ok([g.name, g.help, g.tip.kit, g.tip.friend, g.tip.slow].every(pair), id + ' 的字'); }
  c.ok(new Set(keys(GATES).map((g) => GATES[g].shop)).size === 8, '有两处关口是同一家来帮'); for (const act of [1, 2]) { const m = MAPS['zero' + act]; c.ok(at('zero' + act).join() === keys(GATES).filter((g) => GATES[g].act === act).join(), `第 ${act} 幕地图上的关口 ${at('zero' + act)}`); for (const g of m.gates) c.ok(GATES[g.id]?.sect === g.sect, `${g.id} 两处写的派不一样`); for (const d of m.doors) c.ok(d.id === 'hall' || d.id === 'lift' || d.id === 'cat' || has(GATES, d.id), '门 ' + d.id); }
  c.same(SHOTS, at('zero1'), '踩点的四处'); for (const id in MINIS) c.ok(MINIS[id].map === null || has(MAPS, MINIS[id].map), `${id} 的图 ${MINIS[id].map}`); c.ok(CHAPTERS[6].beats.filter((b) => has(MINIS, b)).length === keys(MINIS).length, '三单小活'); c.end();
});
test('灯会：地方、招牌、货单、委托、断哪里、哪种夜晚；要数的那几样是同一批名字', () => {
  const T = 'hoops stack dodges leave pre3 big3 seen jack swap pcs rich bigs side crewPcs fed tokens nest5 asleep butler stops crates'.split(' '), c = list(); c.ok(LAMP_TEN.length === 10, '不是十盏');
  for (const id in LAMPS) { const l = LAMPS[id], p = isPlace(l.place) ? placeOf(l.place) : null; c.ok(p && p.kind !== 'finale', `${id} 在 ${l.place}`); c.ok(l.school === null ? p?.kind === 'special' && l.place === id : COLS.includes(l.school) && p?.kind === 'bank', `${id} 的派`); c.ok(p?.kind === 'special' ? l.manifest === 'plain' && l.tier === 1 : OK[l.place].includes(l.manifest), `${id} 的货单 ${l.manifest}`); c.ok(!l.bounty || has(BOUNTIES, l.bounty), `${id} 的委托`); c.ok(!l.cutAt || MAPS[l.place].cuts.some((q) => q.id === l.cutAt), `${id} 断 ${l.cutAt}`); c.ok(!l.night || has(NIGHTS, l.night), `${id} 的夜晚`); c.ok(l.extra || (SPECIALS[l.place]?.live ?? true), `${id} 的地方还没开，却算进十盏`); for (const k of [l.key, ...(l.yes || []), ...keys(l.max || {})]) c.ok(T.includes(k), `${id} 数 ${k}，灯会账上没有`); if (l.bounty) c.ok(!CLASH.some(([j, ms]) => j === l.bounty && ms.includes(l.manifest)), `${id} 的委托和货单相克`); }
  c.end();
});

// ---------- 地图和房间牌 ----------
test('地点：路线、时间、终局、音乐、钱、长相，都有对应的那一份', () => {
  const c = list(), dusk = timeOf('dusk'); for (const p of [...PLACES, { id: 'borrow', route: BORROW }]) { const r = p.route; c.ok(has(ROUTES, r.key), `${p.id} 走 ${r.key}`); c.ok(has(FINALE_LEN, r.finale), `${p.id} 终局 ${r.finale}`); c.ok(r.time === 'dusk' || timeOf(r.time).top !== dusk.top, `${p.id} 的时间 ${r.time}`); }
  for (const p of PLACES) { if (p.kind !== 'finale') c.ok(has(TUNE.ECO.base, p.id), p.id + ' 没有基准收入'); c.ok(p.features.every((f) => ['camera', 'laser', 'patrol', 'gate'].includes(f)), p.id + ' 的 features'); c.ok(p.skin >= 0 && p.skin <= 5 && p.rank >= 0 && p.rank <= 5, p.id + ' 的 skin rank'); }
  for (const id of keys(TUNE.ECO.base)) c.ok(isPlace(id), 'ECO.base ' + id); c.same(keys(LOOK4), SPEC, 'LOOK4'); c.same(keys(FLOOR4), SPEC, 'FLOOR4'); c.same(SPEC, keys(SPECIAL_MAPS), '特殊地点的图'); c.same(BANK, keys(BANK_MAPS), '银行的图');
  for (const p of specials()) if (!WAIT.has('place:' + p.id)) c.ok(has(TRACKS, p.music) || file(`audio/tracks/${p.music}.js`), `${p.id} 的曲子 ${p.music}`); c.end();
});
test('房间牌：一摞比房间多三张，发出来的房号、钥匙、老物件、断口，地图上都有', () => {
  const c = list(); for (const b of BANK) {
    const m = MAPS[b], ids = m.rooms.map((r) => r.id); c.ok(PILE[b].length === ids.length + 3, `${b} ${ids.length} 间房一摞 ${PILE[b].length} 张`); c.ok([...PILE[b]].every((k) => has(CARDS, k)), b + ' 的牌'); c.ok(has(BAD, b) && has(TOP, b), b + ' 的坏牌上限、补货');
    for (const w of m.windows) c.ok(ids.includes(w.room), `${b} 的侧窗通进 ${w.room}`); for (const k of m.cracks) c.ok(k.room === null || ids.includes(k.room), `${b} 的裂缝通进 ${k.room}`); for (const r of m.rooms) { c.ok(pair(r.name) && has(DRESS, r.style || 'vault'), `${b} ${r.id} 的名字、家具`); for (const s of r.spots) c.ok('wcpfra'.includes(s[0]), `${b} ${r.id} 的点位 ${s[0]}`); }
    for (let k = 0; k < 40; k++) { const h = build(b, { seed: k * 7919 + 3, tier: 3, map: m, plan: { locks: 2, badOk: 'EWM' }, relic: keys(RELICS)[0] }); c.ok(h.rooms.map((r) => r.id).join() === ids.join(), `${b} 第 ${k} 副的房号`); c.ok([h.trophyRoom, h.relicRoom, ...h.locks].every((r) => r == null || ids.includes(r)), `${b} 第 ${k} 副写了没有的房间`); c.ok(h.cutOrder.every((q) => m.cuts.some((v) => v.id === q)) && h.cutOrder.length === m.cuts.length, `${b} 第 ${k} 副的断口 ${h.cutOrder}`); }
  }
  c.ok(FIRST.rooms.map((r) => r.id).join() === MAPS.corner.rooms.map((r) => r.id).join(), '第一单那副牌的房号'); for (const p of BIG) c.ok(BANK.includes(p), 'BIG ' + p); c.end();
});
test('每家每种牌里写的货：认得、有点位放、有价、有图标', () => {
  const c = list(), KIND = keys(FIT); for (const b of BANK) { const spots = new Set(MAPS[b].rooms.flatMap((r) => r.spots.map((s) => s[0]))), F = FILL[b]; for (const line of [...F.N, ...F.J, ...F.W, ...(F.M || []), ...Object.values(F.F), TOP[b]]) for (const k of line.split(' ')) { c.ok(KIND.includes(k), `${b} 的牌里有 ${k}`); c.ok([...(FIT[k] || '')].some((s) => spots.has(s)), `${b} 没有能放 ${k} 的点位`); c.ok(k === 'nap' || UNIT[k] > 0, k + ' 没有价'); } for (const k in F.F) c.ok(Object.values(NIGHT).includes(k), `${b} 的满仓牌 ${k}`); }
  for (const k of [...FIX, ...keys(UNIT)]) c.ok(KIND.includes(k), 'UNIT / FIX ' + k); for (const k in ICON) c.ok(KIND.includes(k) || k === 'trophy' || k === 'relic', 'ICON ' + k); for (const [k] of [...SAFE_DROPS, ...BOX_DROPS]) c.ok(has(LOOT, k), '开出来的 ' + k); c.end();
});
test('特殊地点：断口开哪扇窗、谁守着，窗通进哪间，肥房瘦房、镇店货摆哪', () => {
  const c = list(); for (const p of SPEC) { const m = MAPS[p], ids = m.rooms.map((r) => r.id), win = m.windows.map((w) => w.id), cut = m.cuts.map((q) => q.id); for (const w of m.windows) c.ok(w.room === undefined || ids.includes(w.room), `${p} 的窗 ${w.id} 通进 ${w.room}`); for (const q of m.cuts) { for (const o of q.open || []) c.ok(win.includes(o), `${p} 断 ${q.id} 开 ${o}`); c.ok(!q.guard || win.includes(q.guard) || cut.includes(q.guard), `${p} 断 ${q.id} 守 ${q.guard}`); } for (const l of m.loot) c.ok(has(FIT, l[0]) || l[0] === 'till' || l[0] === 'sack', `${p} 的货 ${l[0]}`); for (const k of MAPS[p].rooms) c.ok(pair(k.name), `${p} ${k.id} 的名字`);
    for (let s = 4; s < 400; s += 4) { const sp = nightOf(p, fresh(0), s); for (const r of [...sp.fat, ...sp.thin]) c.ok(ids.includes(r), `${p} 的肥瘦房 ${r}`); if (TABLE[p]) c.ok(m.spots.some((q) => q.join() === sp.spot?.join()), `${p} 镇店货摆在 ${sp.spot}`); } }
  for (const k in MAXN) c.ok(has(FIT, k) || k === 'till', 'MAXN ' + k); c.end();
});
test('赌场、套娃、集装箱自己的小表', () => {
  const c = list(); c.same(keys(NIGHTS), keys(NIGHT_NAME), '三种夜晚'); c.same(keys(NIGHTS), keys(TUNE.TIGER.odds), '抽签比重'); for (const k in NIGHTS) { c.ok(NIGHTS[k].length === MAPS.casino.tigers.length, `${k} 有 ${NIGHTS[k].length} 只老虎，图上 ${MAPS.casino.tigers.length} 只`); c.ok(has(HACK, k) && has(SAY.casino, k), k + ' 没有台词'); }
  NEST.forEach((_, i) => c.ok(has(LOOT, 'nest' + (i + 1)), 'nest' + (i + 1))); c.ok(TUNE.DOLL.pay.length === NEST.length && TUNE.DOLL.locks.length === NEST.length, '套娃几层'); for (const p in SAY) c.ok(p === 'useless' || SPEC.includes(p), 'SAY ' + p);
  for (const k in CARGO) c.ok(!CARGO[k].loot || has(LOOT, CARGO[k].loot[0]), `${k} 开出 ${CARGO[k].loot?.[0]}`); LISTS.forEach((l, i) => { c.ok(l.length === 6 && new Set(l).size === 6 && l.every((k) => has(CARGO, k)), `第 ${i + 1} 套舱单`); }); c.ok(MAPS.port.boxes.length === 6, '港口的箱子'); for (const k in CLUES) c.ok(pair(CLUES[k]), 'CLUES ' + k); c.end();
});
test('货：每样有搬法，每种搬法有字', () => { const c = list(); c.same(METHOD_ORDER, keys(METHODS), 'METHOD_ORDER'); for (const k in LOOT) c.ok(has(METHODS, LOOT[k].method), `${k} 用 ${LOOT[k].method} 搬`); for (const k of TUNE.PRICE.exempt || []) c.ok(has(LOOT, k), k); c.end(); });

// ---------- 图标、名单、插件 ----------
const PIC = new Set([...keys(BASE_ICONS), ...keys(ALIAS), ...keys(KIT_ICONS)]); // 三处合起来是全部图标
test('点名的图标都画了；同义的指得到', () => { const c = list(); for (const k in ALIAS) c.ok(has(BASE_ICONS, ALIAS[k]) || has(KIT_ICONS, ALIAS[k]), `${k} → ${ALIAS[k]}`); for (const [n, t] of Object.entries({ MANIFESTS, EVENTS, BOUNTIES })) for (const k in t) c.ok(PIC.has(t[k].ic), `${n}.${k} 的图标 ${t[k].ic}`); for (const k of [...keys(ITEMS), ...keys(CREW), 'flash', ...COLS.map((x) => 'sch_' + x)]) c.ok(PIC.has(k), '图标 ' + k); for (const k in ICON) c.ok(PIC.has(ICON[k]), `盖板上的 ${k} → ${ICON[k]}`); c.end(); });
test('没做好的名单：每一行都是真名字，每张表的每一样都登记得进去', () => {
  const T = { beat: CHAPTERS.flatMap((h) => h.beats.filter((b) => b !== 'big' && b !== 'free' && b !== 'bank').map((b) => `${h.place}.${b}`)), treat: TREATS.map((t) => t.id), place: PLACES.map((p) => p.id), big: [...keys(BIGJOBS), 'fakecat'], relic: keys(RELICS), shop: SHOP_IDS, plaza: keys(PLAZA), kit: [...keys(ITEMS), ...keys(CREW)] };
  const c = list(); for (const s of WAIT) { const i = s.indexOf(':'); c.ok(T[s.slice(0, i)]?.includes(s.slice(i + 1)), 'SOON 里的 ' + s); } c.ok(!WAIT.has('place:corner') && !WAIT.has('kit:rabbit'), '信用社和兔子不能关掉'); c.end();
});
/** 磁盘上有哪些插件，名字算法和 core/mods.js 的 table 一样 */
const walk = (d) => (file(d) ? readdirSync(new URL(d, SRC)).flatMap((f) => (statSync(new URL(d + f, SRC)).isDirectory() ? walk(`${d}${f}/`) : [d + f])) : []);
const disk = (area, dirs) => new Set(dirs.flatMap((d) => walk(`${area}/${d}/`)).filter((f) => f.endsWith('.js')).map((f) => f.slice(area.length + 1).replace(/^mods\/|(\/index)?\.js$/g, '')));
const HEIST = disk('heist', ['mods', 'rooms', 'chase', 'big', 'finale']), ESCAPE = disk('escape', ['mods']);
test('放出来的内容，文件都在：从没做好的名单里删掉一行，它的插件、店、摆设就得交齐', () => {
  const c = list(), on = (pre, t) => t.filter((id) => !WAIT.has(`${pre}:${id}`)), need = (set, id, why) => c.ok(set.has(id), `${why} 放出来了，没有插件 ${id}`); if (on('kit', keys(ITEMS)).length) for (const id of ['kit/flash', 'skill/count']) need(HEIST, id, '道具');
  for (const id of on('kit', keys(ITEMS))) { if (ITEMS[id].plug) need(HEIST, 'kit/' + id, '道具 ' + id); if (id === 'trailer') need(ESCAPE, 'road/trailer', id); } if (!WAIT.has('kit:driver')) need(ESCAPE, 'road/driver', 'driver'); need(ESCAPE, 'road/parcel', '快递箱');
  for (const t of on('treat', TREATS.map((x) => x.id))) { const [pre, id] = t.split('.'); if (pre === 'skill') need(HEIST, t.replace('.', '/'), t); if (pre === 'ev') need(EVENTS[id].at === 'heist' ? HEIST : ESCAPE, 'night/' + id, t); if (pre === 'job') need(HEIST, 'night/bounty', t); if (pre === 'bad') need(HEIST, 'rooms', t); }
  for (const id of on('relic', keys(RELICS))) c.ok(HEIST.has('relic/' + id) || HEIST.has('relic/any'), `老物件 ${id} 放出来了，没有插件`); for (const id of on('big', [...keys(BIGJOBS), 'fakecat'])) { need(HEIST, 'big/' + id, '大活 ' + id); if (id !== 'fakecat') need(ESCAPE, 'big/onroof', '大活 ' + id); }
  for (const p of on('place', SPEC)) { need(HEIST, 'place/' + p, p); c.ok(file(`heist/show/${p}.js`), `${p} 放出来了，没有进场演出`); c.ok(file(`street/decor/${SPECIALS[p].deco}.js`), `${p} 放出来了，没有它送的摆设`); }
  for (const b of BANK) TIER_RULES[b].forEach((r, i) => { if (!WAIT.has(`beat:${b}.tier${i + 2}`)) need(HEIST, 'tier/' + r, `${b} ${i + 2} 档`); }); for (const b of ['cover', 'kick', 'locks']) if (![...WAIT].some((s) => s.startsWith('beat:') && s.endsWith('.' + b))) need(HEIST, 'rooms', b); for (const b of ['alarm', 'cut']) if (![...WAIT].some((s) => s.startsWith('beat:') && s.endsWith('.' + b))) need(HEIST, 'chase', b);
  for (const [b, set, ids] of [['mini1', ESCAPE, ['big/borrow']], ['mini2', HEIST, ['finale/scout']], ['mini3', HEIST, ['finale/drill']], ['act1', HEIST, ['finale/base', 'finale/tally']]]) if (!WAIT.has('beat:zero.' + b)) for (const id of ids) need(set, id, b);
  for (const id of on('shop', SHOP_IDS)) c.ok(file(`street/shops/${id}.js`), `店 ${id} 放出来了，没有模型`); for (const id of on('plaza', keys(PLAZA).filter((k) => !PLAZA[k].relic))) c.ok(file(`street/decor/${id}.js`), `摆设 ${id} 放出来了，没有模型`); c.end();
});
test('插件文件名都在名单里：不会有一个写错名字、永远装不上的', () => {
  const road = COLS.map((k) => 'road/' + SCHOOLS[k].sign), H = new Set([...keys(ITEMS).filter((k) => ITEMS[k].plug).map((k) => 'kit/' + k), 'kit/flash', ...COLS.map((k) => 'sign/' + SCHOOLS[k].sign), ...keys(SKILLS).map((k) => 'skill/' + k), 'skill/count', 'rooms', 'chase', 'big/base', ...SPEC.map((p) => 'place/' + p), ...RULES.map((r) => 'tier/' + r), ...keys(EVENTS).filter((e) => EVENTS[e].at === 'heist').map((e) => 'night/' + e), 'night/bounty', ...keys(RELICS).map((r) => 'relic/' + r), 'relic/any', ...keys(BIGJOBS).map((b) => 'big/' + b), 'big/fakecat', 'coach/first', 'finale/base', 'finale/scout', 'finale/drill', 'finale/tally']);
  const E = new Set([...road, 'road/parcel', 'road/kit', 'road/trailer', 'road/driver', 'road/relic', ...keys(EVENTS).filter((e) => EVENTS[e].at === 'escape').map((e) => 'night/' + e), 'big/onroof', 'big/borrow', 'big/catpaw']), c = list();
  c.ok(ESCAPE.has('road/kit'), '随身道具没有路上插件');
  for (const id in ROAD_USE) c.ok(ITEMS[id]?.key && roadTool({tool:id})===id, id+' 路上的按键和说明对不上');
  // 真开几百单，名单里出现的每一个 id 都得在上面这两张单子里
  for (const ch of [1, 4, 8]) for (const p of PLACES) for (const tier of [1, 3]) for (const items of [['wok', 'tramp', 'trailer'], ['paws', 'steth', 'hammer', 'horn'], ['wok','tray'], ['cape', 'whistle', 'loupe', 'skates']]) for (const plan of [{}, { big: 'bell' }, { lamp: 'fly' }, { act: 1 }, { act: 3 }, { mini: 'mini1', act: 0 }, { mini: 'mini3', act: 0 }]) {
    const d = fresh(0); d.stat.runs = 3; d.story.ch = ch; d.gear = fairGear(ch); const card = { id: 'x', place: p.id, kind: p.kind === 'special' ? 'special' : p.kind === 'finale' ? 'zero' : 'bank', tier, manifest: 'plain', seed: 9, hint: keys(EVENTS)[ch % 6], hits: true, bounty: 'silent', pay: 5, shadow: null, badge: null, script: null }, r = createRun(d, card, { take: true, kit: { items, crew: ['driver'], seat: 'driver' }, force: { kit: true, tier, plan, relic: 'pot' } });
    for (const id of r.mods.heist) c.ok(H.has(id), `银行插件 ${id}`); for (const id of r.mods.escape) c.ok(E.has(id), `路上插件 ${id}`);
  }
  const helper = (f) => !/export default/.test(readFileSync(new URL(f, SRC), 'utf8')); for (const [area, dirs, ok] of [['heist', ['mods', 'rooms', 'chase', 'big', 'finale'], H], ['escape', ['mods'], E]]) for (const f of dirs.flatMap((d) => walk(`${area}/${d}/`)).filter((x) => x.endsWith('.js') && !helper(x))) { const id = f.slice(area.length + 1).replace(/^mods\/|(\/index)?\.js$/g, ''); c.ok(ok.has(id) || id.startsWith('rooms/') || id.startsWith('chase/'), `${f} 不会被任何一单装上`); } c.end();
});
test('标准剧本走一遍：每一单的牌、教的、放的，名字都查得到', () => { const c = list(), T = new Set(TREATS.map((t) => t.id)); for (const s of script()) { c.ok(isPlace(s.place), `第 ${s.no} 单去 ${s.place}`); c.ok(!s.beat || s.beat === 'free' || has(BEATS, s.beat), `教 ${s.beat}`); c.ok(!s.treat || T.has(s.treat), `放 ${s.treat}`); } c.end(); });
