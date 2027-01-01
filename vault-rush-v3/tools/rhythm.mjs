// 节奏表：照界面上的“推荐”买东西、照“今晚去哪”第一张卡走的人，第几单出现什么新东西，最长连着几晚没有。
// 加 --roof 时按同一手货的车顶增收估算。默认沿用给定货款，方便和旧账对比。
// 和 pace.mjs 分工：那边看整局几小时、三种玩家；这边逐晚查一晚最多一件新事、连续三晚里至少有一件新事。
// 抽卡、开单、结算、价格、推荐全是游戏里的真规则；这里只填“得没得手、搬了几成、老物件找没找到”。
// 算新东西的只有这几样：新店（带着它的新道具）、新今晚卡（坏牌、货单、突发、委托、手艺）、新规矩、新老物件（头一回听见、到家）、新地方、大活（零号金库同）。
// 大活失手再来那晚也算：每失手一次规矩松一档、金库里多来一位街坊，不是老样子。摆设、街坊、买装备升级都不算。
// 改过 data/chapters.js、data/tune/eco.js、data/street.js 以后重跑。
// 用法：node tools/rhythm.mjs                 六个种子各打一局，列出每局最长空档
//       node tools/rhythm.mjs --log=11        打一局逐单（MD=1 出表格）
//       node tools/rhythm.mjs --many=200      多打几局看有几成不合格
//       node tools/rhythm.mjs --who=慢手      换成搬得少、常失手的人
//       node tools/rhythm.mjs --soon          照现在 data/ready.js 锁着的样子算（没有它就当全放行）
import { pathToFileURL } from 'node:url';
import { MAPS, fillMap } from '../src/data/maps/index.js';
import { MAPS as BANKS } from '../src/data/maps/banks.js';
import { MAPS as FOUR } from '../src/data/maps/special.js';
import { RELICS, SETS, SHOPS } from '../src/data/street.js';
import { ITEMS, CREW, TEXT } from '../src/data/kit.js';
import { SOON } from '../src/data/ready.js';
import { advise } from '../src/game/advise.js';
import { makeRng } from '../src/game/deal.js';
import { buy, canBuy } from '../src/game/eco.js';
import { fresh } from '../src/game/fresh.js';
import { owned } from '../src/game/kit.js';
import { ensure } from '../src/game/night.js';
import { blocked } from '../src/game/story.js';
import { delivery, sites, tabs } from '../src/game/progress.js';
import { playCard, shopping } from '../src/game/storyScript.js';
import { best } from '../src/street/ui/model.js';

if (!MAPS.casino) for (const [id, m] of Object.entries({ ...BANKS, ...FOUR })) MAPS[id] = fillMap(id, m);

/** 正式盯着的六个种子 */
export const SEEDS = [11, 12, 21, 34, 55, 89];
/** 两种人。fail 失手几成、key 大活失手几成、fin 零号金库、haul 搬回来是平时的几成（上下各两成）、find 老物件第一二三晚找得到的机会、carry 找到了带得回来
 *  慢手照真机器人连打的记录填：手气常年只有五六成，三单里丢一单，修街最慢，空档都出在他身上 */
export const WHO = {
  普通: { fail: .15, key: .3, fin: .4, haul: 1, find: [.55, .8, 1], carry: .85 },
  慢手: { fail: .3, key: .4, fin: .6, haul: .6, find: [.4, .65, 1], carry: .72 },
};

/** 照“推荐”一样一样买，直到界面上没有推荐为止；技能点挑建议第一条。how 给了就按 storyScript 那几种花钱习惯 */
function spend(d, how) {
  if (how !== 'best') return shopping(d, how); for (let a; (a = advise(d, 'tal').find((x) => x.ok)); ) buy(d, a.key); let n = 0;
  for (let k; n < 40 && (k = best(d)) && canBuy(d, k).ok; n++) buy(d, k); return n;
}
/** 打一局 → { log:[{ no 第几单, ch, place, ok, big 这晚是大活, nov:[新东西], more:[不算数的小变化], street }], gap 最长连着几晚没新东西, at 空档到第几单为止, first 第一次大活在第几单, ended } */
export function rhythm(seed, { how = 'best', max = 160, who = WHO.普通 } = {}) {
  const r = makeRng(seed * 7919 + 13), d = fresh(0), log = [], known = new Set(), tries = {}; d.seed = Math.floor(r() * 2 ** 28) || 1; let gap = 0, dry = 0, at = 0;
  const once = (id, text) => (known.has(id) ? [] : (known.add(id), [text])), all = () => { const o = owned(d); return [...o.items, ...o.crew]; }; for (const id of all()) known.add('kit ' + id);
  while (!d.story.ended && log.length < max) {
    const block = delivery(d) && blocked(d), waiting = !!block?.street && !block.beats; // 交货夜，规矩已经跑完，只等修街
    const pages = tabs(d), list = ensure(d), sp = list.find((x) => x.kind === 'special'), card = sp && !d.special.done[sp.place] ? sp : list[0].kind === 'mini' ? list.filter((x) => x.kind === 'mini').sort((a, b) => (tries[a.script.mini] || 0) - (tries[b.script.mini] || 0))[0] : list[0], ch = d.story.ch, pals = Object.keys(d.story.finale.friends).length, s0 = { ...d.story.seen }, h0 = { ...d.relics.home }, tried = d.story.finale.fails.reduce((a, b) => a + b, 0);
    const lose = card.kind === 'big' ? who.key : card.kind === 'zero' ? who.fin * .6 ** tried : who.fail, heard = d.relics.heard[card.shadow] || 0;
    const run = playCard(d, card, { roof: process.argv.includes('--roof'), ok: r() >= lose, k: who.haul * (.8 + .4 * r()), relic: r() < who.find[Math.min(2, heard)] * who.carry }), p = run.plan, nov = [], more = [];
    if (p.beat && p.beat !== 'free' && !s0[p.beat]) nov.push('规矩 ' + p.beat); if (p.treat && d.story.seen[p.treat] && !s0[p.treat]) nov.push('今晚卡 ' + p.treat);
    for (const [x, w] of [[p.big !== 'fakecat' && p.big, '大活 '], [p.mini, '小活 '], [p.act && 'act' + p.act, '零号金库 ']]) if (x) nov.push(known.has(w + x) ? w + x + ' 再来' : once(w + x, w + x)[0]);
    if (p.mini) tries[p.mini] = (tries[p.mini] || 0) + 1;
    if (Object.keys(d.story.finale.friends).length > pals) more.push('街坊帮忙');
    const special = run.place.kind === 'special' && !known.has('去 ' + card.place);
    if (special) nov.push(...once('去 ' + card.place,'新地方 ' + card.place));
    const loan = run.kit.loan;
    if (loan) nov.push(...once('kit ' + loan,'借用 ' + TEXT[loan].name));
    for (const x of run.sum?.show || []) {
      if (x.k === 'opening') nov.push('开张 ' + SHOPS[x.id].name);
      if (x.k === 'shop') more.push(SHOPS[x.id].name + ' ' + x.to + ' 级');
      if (['plaza','set','part','fake'].includes(x.k)) more.push(x.k === 'set' ? SETS[x.id].name : x.id || x.k);
    }
    if (run.relic && !p.hint) {
      const id = run.relic.id, home = d.relics.home[id] && !h0[id];
      if (home && RELICS[id].home === 'plaza') nov.push('到家 ' + RELICS[id].name);
      else if (!home) nov.push(...once('find ' + id,'找 ' + RELICS[id].name));
    }
    // 二级一套零件和伙计一起交付。修下借过的家伙没有第二遍初见。
    const packs = new Map();
    for (const id of all()) if (!known.has('kit ' + id)) {
      known.add('kit ' + id); const shop = (ITEMS[id] || CREW[id]).from[0];
      if (special && shop === card.place) { more.push(TEXT[id].name); continue; }
      if (!packs.has(shop)) packs.set(shop,[]); packs.get(shop).push(TEXT[id].name);
    }
    for (const names of packs.values()) nov.push('新道具 ' + names.join('、'));
    // 方案表中同一步带出的入口只能是指定页签。任何多出来的页签单独计数。
    const add = tabs(d).filter((x) => !pages.includes(x)), paired = p.beat === 'alarm' ? 'van' : p.hint === 'pot' ? 'skill' : p.find === 'pot' ? 'street' : loan === 'wok' ? 'kit' : p.big === 'coin' ? 'trophy' : '';
    for (const k of add) (k === paired && nov.length ? more : nov).push('页签 ' + k);
    dry = nov.length ? 0 : dry + 1; log.push({ no: log.length + 1, ch, waiting, place: card.place, ok: run.ok ?? true, big: !!p.big && p.big !== 'fakecat', nov, more, street: sites(d) }); if (dry > gap) { gap = dry; at = log.length; } const x = log.at(-1); x.take = run.sum?.total || 0; x.back = d.cash; x.buy = spend(d, how); x.cash = d.cash;
    // 车库修发动机直接升二级，配件就在还拖斗的这晚给，别算到下一单。
    for (const id of all()) if (!known.has('kit ' + id)) { known.add('kit ' + id); if (loan && ITEMS[loan].from[0] === (ITEMS[id] || CREW[id]).from[0]) more.push(TEXT[id].name); else nov.push('新道具 ' + TEXT[id].name); }
  }
  return { log, gap, at, crowded:log.filter((x) => x.nov.length > 1), first: log.find((x) => x.big)?.no ?? null, ended: d.story.ended, save: d };
}
/** 当全放行 / 照现在锁着的样子，跑一段 */
export function live(soon, fn) { const keep = [...SOON]; if (!soon) SOON.clear(); try { return fn(); } finally { keep.forEach((x) => SOON.add(x)); } }

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  const o = Object.fromEntries(process.argv.slice(2).map((a) => a.replace(/^--/, '').split('='))), how = o.how || 'best', who = WHO[o.who || '普通'], max = +(o.max || ('soon' in o ? 70 : 160));
  live('soon' in o, () => {
    if (o.log) { const s = rhythm(+o.log, { how, max, who }); if (s.crowded.length) process.exitCode = 1; for (const x of s.log) console.log(process.env.MD ? `| ${x.no} | ${x.ch} | ${x.place}${x.big ? ' 大活' : ''}${x.ok ? '' : '（失手）'} | ${x.nov.join('；') || '—'} | ${x.more.join('；') || '—'} | ${x.street} |` : `${String(x.no).padStart(3)} 章${x.ch} ${x.place}${x.big ? ' 大活' : ''}${x.ok ? '' : ' 失手'}  ${x.nov.join('；') || '—'}${x.more.length ? '  （' + x.more.join('；') + '）' : ''}  街 ${x.street}  到手 ${x.take}  买 ${x.buy} 样剩 ${x.cash}`); console.log(`最长空档 ${s.gap} 晚（到第 ${s.at} 单），第一次大活第 ${s.first} 单`); return; }
    const S = o.many ? Array.from({ length: +o.many }, (_, i) => i + 1) : SEEDS, R = S.map((s) => [s, rhythm(s, { how, max, who })]), bad = R.filter(([, x]) => x.gap > 2 || x.crowded.length), big = R.map(([, x]) => x.first), q = (a, p) => a.slice().sort((x, y) => x - y)[Math.floor((a.length - 1) * p)];
    if (!o.many) for (const [s, x] of R) console.log(`种子 ${s}：${x.log.length} 单${x.ended ? '到结局' : ''}，最长空档 ${x.gap} 晚（到第 ${x.at} 单），第一次大活第 ${x.first} 单，各章从第几单 ${[1, 2, 3, 4, 5, 6, 7].map((n) => x.log.find((y) => y.ch === n)?.no ?? '-').join(' ')}`);
    const many = R.flatMap(([seed,x]) => x.crowded.map((y) => [seed,y.no,y.nov])); console.log('同晚多项',many.length,JSON.stringify(many.slice(0,5)));
    console.log(`${R.length} 局：节奏不合格的 ${bad.length} 局；最长空档 中位 ${q(R.map(([, x]) => x.gap), .5)}、最坏 ${Math.max(...R.map(([, x]) => x.gap))}；第一次大活 ${q(big, 0)}–${q(big, 1)}，中位 ${q(big, .5)}；几单到结局 中位 ${q(R.map(([, x]) => x.log.length), .5)}`); process.exitCode = bad.length ? 1 : 0;
  });
}
