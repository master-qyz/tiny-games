// 节奏推演：三种玩家从新档打到结局、再打到全部做完，要几单、几小时，中间有没有连着几单没新东西。
// 加 --roof 时按同一手货的车顶增收估算。默认沿用给定货款，方便和旧账对比。
// 抽卡、教什么、开单、结算、价格、老物件、特殊地点、连环劫全用游戏里的真规则；这里只有“人”：每单几分钟、失手几成、挑哪张卡、怎么花钱。
// 改过 data/chapters.js、价格、货量以后重跑。普通玩家看到结局不在 6–6.5 小时、全部做完不在 8.5–9.5 小时，或者最长空档的中间值超过 2 单，就报红。
// 用法：node tools/pace.mjs [局数]          三种玩家各跑几局（默认 200）
//       LOG=普通 SEED=5 node tools/pace.mjs   打一局逐单
//       EAGER=1 node tools/pace.mjs           换成一有特殊地点的卡就爱去的人（只看，不作合格线）
//       MD=1 node tools/pace.mjs              标准剧本（一次不失手）的逐单表
import { pathToFileURL } from 'node:url';
import { LAMPS } from '../src/data/lamps.js';
import { MAPS, fillMap } from '../src/data/maps/index.js';
import { MAPS as BANKS } from '../src/data/maps/banks.js';
import { MAPS as FOUR } from '../src/data/maps/special.js';
import { RELICS, SETS, SHOPS } from '../src/data/street.js';
import { SOON } from '../src/data/ready.js';
import { STORY } from '../src/data/tune.js';
import { makeRng } from '../src/game/deal.js';
import { canStart, cards as chainCards, offers, pick, start } from '../src/game/chain.js';
import { fresh } from '../src/game/fresh.js';
import { ensure } from '../src/game/night.js';
import { sites } from '../src/game/progress.js';
import { playCard, script, shopping } from '../src/game/storyScript.js';
import { lampRun, lampsLeft, planNight } from '../src/game/story.js';

if (!MAPS.casino) for (const [id, m] of Object.entries({ ...BANKS, ...FOUR })) MAPS[id] = fillMap(id, m); // 总表还是旧图的时候，只在这个进程里换成新图

/** 普通、熟手、慢手。min 每单几分钟（两单之间回街、配口袋都算在里面）　haul 比普通多搬几成　fail 平时失手　key 大活失手　fin 零号金库失手（每次重来 ×.75）
 *  chain 第四次大活以后接连环劫的机会　look 回街看揭幕几分钟　old 没新规矩那晚去老银行　find 老物件第一、二晚找得到的机会　carry 找到以后带得回来 */
export const CASES = {
  熟手: { min: 4.3, haul: 1.15, fail: .06, key: .15, fin: .3, chain: .03, look: .25, old: .35, find: [.75, .92, 1], carry: .95 },
  普通: { min: 5, haul: 1, fail: .12, key: .35, fin: .55, chain: .06, look: .5, old: .35, find: [.55, .8, 1], carry: .85 },
  慢手: { min: 5.9, haul: .8, fail: .2, key: .5, fin: .7, chain: .1, look: .8, old: .35, find: [.4, .65, 1], carry: .72 },
};
const EAGER = !!process.env.EAGER; // 看看“一有卡就想去”的人会怎样：每晚都有六成去，不等想换口味
const GOAL = { hours: [6, 6.5], full: [8.5, 9.5], dry: 2 }, OLD_RULE = .15, AGAIN = .6, OUTRO = 2.5, MAX = 900; // 有新规矩那晚也去老银行的机会；想换换口味那晚，手里有特殊地点的卡就去它的机会；回家那段几分钟
/** 灯会那晚正好做到（或者差得远）的数 */
const tallyOf = (id, dim, ok) => { const l = LAMPS[id], t = { leave: 30, big3: 0, pcs: 1, side: 0 }; for (const k of l.yes || []) t[k] = 1; t[l.key] = ok ? l.goal[Math.min(dim, 2)] : l.most ? 99 : 0; return t; };

/**
 * 打一整局 → { log:[{ job, t 小时, ch, place, ok, nov:[新玩法], st:[街上的新东西], chain }], end 结局那一刻, t, job, bought, dry 最久连着几单没买东西 }
 * all = 结局以后接着打到 10 盏灯全亮、街修满
 */
export function sim(who, seed = 1, { style = 'even', all = false } = {}) {
  const c = CASES[who], r = makeRng(seed * 7919 + 13), d = fresh(0), log = [], known = new Set(), props = []; d.seed = Math.floor(r() * 2 ** 28) || 1; let t = 0, tries = 0, idle = 0, dry = 0, end = null, bought = 0;
  const once = (id, text) => (known.has(id) ? [] : (known.add(id), [text]));
  /** 打一张卡，记下碰上了什么新的 */
  const play = (card, { chain = false, m = 1, k = 1, f = c.fail, tally = null } = {}) => {
    const s0 = structuredClone({ seen: d.story.seen, home: d.relics.home, sets: d.special.open }), ch = d.story.ch, ok = r() >= f, run = playCard(d, card, { roof: process.argv.includes('--roof'), ok, k: c.haul * k * (.8 + .4 * r()), chain, take: !!card.bounty && r() < .6, tally, relic: r() < c.find[Math.min(2, (d.relics.heard[card.shadow] || 0))] * c.carry }), p = run.plan, nov = [], st = [];
    if (run.kit.loan) nov.push(...once('loan.' + run.kit.loan, '借用 ' + run.kit.loan)); if (chain) nov.push(...once('chain', '连环劫'));
    if (p.beat && p.beat !== 'free' && !s0.seen[p.beat]) nov.push(p.beat); if (p.treat && d.story.seen[p.treat] && !s0.seen[p.treat]) nov.push(p.treat); for (const [x, w] of [[p.big !== 'fakecat' && p.big, '大活 '], [p.mini, '小活 '], [p.act && 'act' + p.act, '零号金库 '], [p.lamp, '灯 ']]) if (x) nov.push(...once(w + x, w + x));
    if (run.place.kind === 'special') { const n = (d.special.done[card.place] || 0); if (n <= 3) nov.push(...once(card.place + n, `${card.place} 第 ${n} 次`)); } if (run.relic) { const id = run.relic.id; nov.push(...once('hear ' + id, '听见 ' + RELICS[id].name)); if (d.relics.home[id] && !s0.home[id]) nov.push('到家 ' + RELICS[id].name); }
    for (const x of run.sum?.show || []) { if (x.k === 'opening') st.push(SHOPS[x.id].name); if (x.k === 'shop') { st.push(`${SHOPS[x.id].name} ${x.to} 级`); if (x.to < 3) nov.push(`${SHOPS[x.id].name} ${x.to} 级给的`); } else if (['plaza', 'set', 'part', 'fake'].includes(x.k)) st.push(x.k === 'set' ? SETS[x.id].name : x.id || x.k); }
    t += c.min * m * (ok ? 1 : .72) + (st.length ? c.look : 0); const n = p.act ? 0 : shopping(d, style); bought += n; t += Math.min(3, n) * c.look * .4; idle = n ? 0 : idle + 1; if (!end) dry = Math.max(dry, idle);
    log.push({ job: log.length + 1, t: t / 60, ch, place: card.place, ok, nov, st, chain, street: sites(d) }); return run;
  };
  while (log.length < MAX && (!d.story.ended || all)) {
    const list = ensure(d), top = list[0], sp = list.find((x) => x.kind === 'special'), old = list.find((x) => x !== top && x.kind === 'bank'), lamps = lampsLeft(d);
    if (d.story.ended) { if (!lamps.length && sites(d) >= 40) break; const card = lamps.length && r() < .75 ? lampRun(d, r.pick(lamps)) : null; if (card) { const id = card.script.lamp, dim = d.story.lampDim[id] || 0; play(card, { tally: tallyOf(id, dim, r() >= c.key * .8), k: .8 }); continue; } }
    if (sp && (!d.special.done[sp.place] || (EAGER && r() < AGAIN))) { play(sp); continue; } // 没去过的，一有卡就去
    if (top.kind === 'big') { play(top, { m: 1.15, f: c.key * (d.story.ch === 1 ? .6 : 1), k: STORY.bigPay }); continue; }
    if (top.kind === 'mini') { play(top, { m: .6 }); continue; }
    if (top.kind === 'zero') { const f = c.fin * .75 ** tries, ok = r() >= f, m = tries ? 1.3 : 1.9; tries++; if (ok) for (let a = top.script.act; a <= 3; a++) play(ensure(d)[0], { m: m / 3, f: 0 }); else play(top, { m, f: 1 }); if (d.story.ended) { t += OUTRO; end = { t: t / 60, job: log.length, street: sites(d) }; } continue; } // 一次失手 = 三幕里倒在一幕
    const beat = planNight(d, top.place, top.seed, { card: top }).beat, go = r() < (beat?.endsWith('.bank') ? 0 : beat && beat !== 'free' ? OLD_RULE : c.old), card = go && sp && r() < AGAIN ? sp : go && old ? old : top; let run = play(card);
    while (canStart(d, run) && r() < (run.chainN ? .7 : c.chain)) { start(d); pick(d, offers(d)[0]); const next = r.pick(chainCards(d)); if (!next) break; run = play(next, { chain: true, m: .8, k: .9 }); } d.chain = null;
  }
  const gaps = (rows) => { let n = 0, best = 0; for (const x of rows) if (!x.chain) { n = x.nov.length ? 0 : n + 1; best = Math.max(best, n); } return best; };
  return { log, end, t: t / 60, job: log.length, bought, dry, save: d, gap: gaps(end ? log.slice(0, end.job) : log), nights: [log.filter((x) => x.nov.length).length, log.filter((x) => !x.nov.length && x.st.length).length, log.filter((x) => !x.nov.length && !x.st.length).length] };
}
/** 给 eco.test：普通玩家按某种买法打到结局 → { ended, jobs, dry 最久连着几单没买东西 } */
export function pace(seed, { style = 'even' } = {}) { const open = [...SOON]; SOON.clear(); try { const s = sim('普通', seed, { style }); return { ended: !!s.end, jobs: s.end?.job ?? s.job, dry: s.dry, hours: s.end?.t ?? s.t }; } finally { open.forEach((x) => SOON.add(x)); } }

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  SOON.clear(); const E = process.env, N = +(process.argv.slice(2).find(a=>/^\d+$/.test(a)) || 200), q = (a, p) => a.slice().sort((x, y) => x - y)[Math.min(a.length - 1, Math.floor(a.length * p))], tri = (a, n = 0) => [.1, .5, .9].map((p) => q(a, p).toFixed(n)).join(' / '), line = (x) => `| ${x.job} | ${x.ch} | ${x.t.toFixed(2)} | ${x.place}${x.ok ? '' : '（失手）'} | ${x.nov.join('；') || '—'} | ${x.st.join('；') || '—'} | ${x.street} |`;
  if (E.MD) for (const x of script()) console.log(`| ${x.no} | ${x.ch} | ${x.place} ${x.tier} | ${[x.beat, x.treat, x.big, x.mini, x.act && 'act' + x.act].filter(Boolean).join('；') || '—'} |`);
  else if (E.LOG) { const s = sim(E.LOG, +(E.SEED || 5)); console.log(s.log.map(line).join('\n')); console.log(s.end, '最长空档', s.gap, '最久没买', s.dry); }
  else {
    let bad = 0; for (const who of Object.keys(CASES)) {
      const R = Array.from({ length: N }, (_, i) => sim(who, i + 1, { all: true })), e = R.filter((s) => s.end), at = (f) => R.map((s) => s.log.find(f)?.t ?? 99); if (e.length < N) { bad++; console.log(`${who}：${N - e.length} 局到不了结局`); if (!e.length) continue; }
      console.log(`== ${who}（一成 / 中间 / 九成）\n  结局 ${tri(e.map((s) => s.end.job))} 单，${tri(e.map((s) => s.end.t), 1)} 小时；全部做完 ${tri(R.map((s) => s.job))} 单，${tri(R.map((s) => s.t), 1)} 小时`);
      console.log(`  最长几单没新玩法 ${tri(e.map((s) => s.gap))}，≥3 单的局 ${(e.filter((s) => s.gap > 2).length / e.length * 100).toFixed(0)}%；最久几单没买东西 ${tri(e.map((s) => s.dry))}`);
      console.log(`  第一次大活 ${tri(at((x) => x.nov.includes('大活 coin')), 2)}，赌场 ${tri(at((x) => x.place === 'casino'), 2)}，第二次大活 ${tri(at((x) => x.nov.includes('大活 bell')), 2)}，豪宅 ${tri(at((x) => x.place === 'mansion'), 2)} 小时`);
      console.log('  各章几单 ' + [1, 2, 3, 4, 5, 6, 7].map((n) => q(e.map((s) => s.log.slice(0, s.end.job).filter((x) => x.ch === n).length), .5)).join(' ') + '；章末街修好几处 ' + [1, 2, 3, 4, 5, 6, 7].map((n) => q(e.map((s) => s.log.slice(0, s.end.job).findLast((x) => x.ch === n)?.street || 0), .5)).join(' '));
      if (who === '普通') { const h = q(e.map((s) => s.end.t), .5), g = q(e.map((s) => s.gap), .5); if (h < GOAL.hours[0] || h > GOAL.hours[1]) { bad++; console.log(`  红：结局 ${h.toFixed(2)} 小时，要在 ${GOAL.hours.join('–')}`); } const full = q(e.map((s) => s.t), .5); if (full < GOAL.full[0] || full > GOAL.full[1]) { bad++; console.log(`  红：全部做完 ${full.toFixed(2)} 小时，要在 ${GOAL.full.join('–')}`); } if (g > GOAL.dry) { bad++; console.log(`  红：最长空档 ${g} 单，不能超过 ${GOAL.dry}`); } }
    } console.log(bad ? `不合格 ${bad} 处` : '合格'); process.exitCode = bad ? 1 : 0;
  }
}
