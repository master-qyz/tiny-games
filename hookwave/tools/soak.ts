// 长跑稳定性：随机流派（含乱点的混搭）× 随机鱼（普通、Legends、Headliner、Titan）× 随机海域、天气、时辰，连跑几百场，查有没有坏掉的场次。
//   npx tsx tools/soak.ts [--n 400] [--from 0] [--jobs 3]      查：抛错、非数、负血与越界、卡住不结束、单步太慢；每场结果真入账，存档往返必须一字不差
//   npx tsx tools/soak.ts --one 123                            单独重放第 123 场（同一个号永远是同一场），打印事件流水
// 出手的人有五种：三档机器人、乱按的（每零点几秒换一套输入，什么键都按）、发呆的（一个键都不碰）。发呆那种专门用来找「永远不结束」。
import { fork } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { isDeepStrictEqual } from 'node:util';
import { Rng } from '../src/core/rng';
import { REGION_ORDER, SCHOOLS, type RegionId } from '../src/core/types';
import { BAITS } from '../src/data/baits';
import { BONDS } from '../src/data/bonds';
import { pointsAt } from '../src/data/ids';
import { AGAIN, NAMED, namedFish } from '../src/data/named';
import { REGIONS } from '../src/data/regions';
import { SPECIES, SPECIES_MAP } from '../src/data/species';
import { NODES, bondRank, compileLoadout, learnReason, levelFor, lordsAt, sampleBuild, schoolPoints, validatePreset } from '../src/sim/build';
import { TTK, type FightEvent, type FightInput, type FightResult, type FightSetup } from '../src/sim/fight/api';
import { bot, createFight, makeFish } from '../src/sim/fight';
import { giantModule } from '../src/sim/giants';
import { namedModule } from '../src/sim/named';
import { createProgress, newSave } from '../src/sim/progress';
import { packText, unpackText } from '../src/sim/progress/codec';
import { createEnv } from '../src/world/env';

const A = process.argv.slice(2), num = (k: string, d: number) => { const i = A.indexOf('--' + k); return i >= 0 ? Number(A[i + 1]) : d; }, has = (k: string) => A.includes('--' + k);
const HANDS = ['新手', '中手', '高手', '乱按', '发呆'] as const; type HandId = (typeof HANDS)[number];
interface Row { i: number; what: string; hand: HandId; outcome: string; t: number; ms: number; slowest: number; bad: string[] }

/** 逐层查非数。Titan 与规矩会在状态里挂自己的东西，所以不列清单，整棵树走一遍；Infinity 只放过明写的冷却 */
function scan(x: unknown, path: string, out: string[], seen: Set<unknown>, deep = 0) {
  if (out.length > 5) return; if (typeof x === 'number') { if (Number.isNaN(x)) out.push(`${path} 非数`); return; }
  if (!x || typeof x !== 'object' || seen.has(x) || deep > 7) return; seen.add(x); if (ArrayBuffer.isView(x)) { for (const v of x as unknown as number[]) if (Number.isNaN(v)) { out.push(`${path} 非数`); return; } return; }
  for (const [k, v] of Object.entries(x)) if (k !== 'sp' && k !== 'def' && k !== 'inst') scan(v, path + '.' + k, out, seen, deep + 1);
}
/** 乱点一套：两派随便投，凑得起 Mashup 就随机装一个 */
function wild(r: Rng, lv: number) {
  const a = r.pick([...SCHOOLS]), b = r.pick(SCHOOLS.filter((s) => s !== a)), inp = sampleBuild(a, lv), total = pointsAt(lv, lordsAt(lv)), nodes: Record<string, number> = {}, pool = [...NODES.values()].filter((n) => n.school === a || n.school === b).map((n) => n.id); let left = total, dry = 0;
  while (left > 0 && dry < 300) { const id = r.pick(pool); if (learnReason(nodes, id, total)) { dry++; continue; } nodes[id] = (nodes[id] ?? 0) + 1; left--; dry = 0; }
  const of = (k: string) => Object.keys(nodes).filter((id) => NODES.get(id)!.kind === k), p = inp.preset; p.nodes = nodes; p.actives = [0, 1, 2, 3].map((i) => r.shuffle(of('active'))[i] ?? null); p.actives = p.actives.filter((x, i) => p.actives.indexOf(x) === i); while (p.actives.length < 4) p.actives.push(null);
  p.hearts = [of('heart')[0] ?? null, of('heart')[1] ?? null]; p.ult = of('ult')[0] ?? null; const q = BONDS.filter((x) => bondRank(x.id, schoolPoints(nodes))); p.bond = q.length ? r.pick(q).id : null; inp.preset = validatePreset(p, lv, { lords: lordsAt(lv) }).preset; return { inp, name: `${a}+${b}` };
}
function setupOf(i: number) {
  const r = new Rng(0x50a4 + i * 7919), roll = r.next(), lvl = r.int(1, 60), region: RegionId = r.pick(REGION_ORDER), env = createEnv(region, i); env.tick(r.range(0, 4000)); // 往前拨一阵，天气与时辰就都是随机的
  const hand: HandId = HANDS[r.weighted([0, 1, 2, 3, 4], (k) => [2, 4, 2, 2, 1][k]!)!]!, mix = r.chance(0.5), pick = r.pick([...SCHOOLS]); let lv = lvl, mods: FightSetup['modules'], fish: FightSetup['fish'], kind = '';
  if (roll < 0.14) { const n = r.pick([...NAMED, ...AGAIN]); lv = r.int(50, 60); fish = namedFish(n.id, compileLoadout(sampleBuild(pick, lv)).gear, r); const m = namedModule(n.id); mods = m ? [m] : []; kind = 'Legend ' + n.name; }
  else if (roll < 0.24) { const g = r.pick(SPECIES.filter((s) => s.tier === 10 && giantModule(s.id))); lv = r.int(40, 60); fish = makeFish(g, r, { region: g.regions[0]!, big: false, gold: false, mood: null }); mods = [giantModule(g.id)!]; kind = 'Titan ' + g.name; }
  else { const s = r.pick(SPECIES.filter((x) => x.tier <= 9)); lv = Math.max(1, Math.min(60, levelFor(Math.min(10, s.tier)) + r.int(-6, 10))); fish = makeFish(s, r, { region: s.regions[0]!, big: r.chance(0.15), gold: r.chance(0.05) }); kind = `${s.tier} 阶 ${s.name}`; }
  const w = mix && lv >= 10 ? wild(r, lv) : { inp: sampleBuild(pick, lv), name: pick }; if (r.chance(0.7)) w.inp.preset.bait = r.pick(BAITS).id; const loadout = compileLoadout(w.inp), chain = !mods && r.chance(0.5) ? r.int(1, 4) : 0;
  const prey = SPECIES.filter((s) => s.tier < 9), setup: FightSetup = { fish, loadout, env: env.s, region: mods ? (SPECIES_MAP.get(fish.sp)!.regions[0] ?? region) : region, seed: r.int(1, 2 ** 30), boat: { x: 0, z: 0, yaw: r.range(-3, 3) }, hook: { x: r.range(-3, 3), z: -r.range(8, 24), depth: r.range(1, 20) }, floor: r.range(4, 120), hints: r.pick(['full', 'half', 'none'] as const), known: r.int(0, 20), assist: r.pick([1, 1, 1.2, 1.4]), latency: r.pick([0, 0.08]), taught: new Set(), skipBite: !!mods || r.chance(0.3), ...(mods ? { modules: mods } : { predators: (c, g) => Array.from({ length: g.int(0, 3) }, () => makeFish(g.pick(prey.filter((s) => Math.abs(s.tier - Math.min(8, c[c.length - 1]!.inst.tier + 1)) <= 1)), g, { region })) }), ...(r.chance(0.1) ? { carry: { hp: r.range(5, 60), hpMax: 80, jin: r.range(0, 60) } } : {}) };
  return { setup, hand, chain, env, region, what: `${kind}（${SPECIES_MAP.get(fish.sp)!.tier === fish.tier ? '' : fish.tier + ' 阶 '}pow ${fish.pow.toFixed(1)}） × ${w.name}${mix ? ' 乱点' : ''} Lv${lv} 装备 ${loadout.gear.toFixed(1)}，${region} ${env.s.weather} ${env.s.time.toFixed(0)} 时，留饵 ${chain}`, rng: r };
}
/** 乱按：每隔一小会儿换一套，偶尔连着敲 */
function mash(r: Rng): () => FightInput { let left = 0, i: FightInput = { lean: [0, 0], reel: false, give: false, strike: false, skill: 0, bait: false }, burst = 0; return () => { if (--left <= 0) { left = r.int(4, 70); burst = r.chance(0.2) ? 1 : 0; i = { lean: [r.range(-1.2, 1.2), r.range(-1.2, 1.2)], reel: r.chance(0.45), give: r.chance(0.3), strike: false, skill: 0, bait: r.chance(0.25) }; } return { ...i, strike: burst ? r.chance(0.3) : r.chance(0.02), skill: (r.chance(0.03) ? r.int(1, 5) : 0) as FightInput['skill'] }; }; }

const P = createProgress(newSave(7));
export function run(i: number, log?: (t: number, e: FightEvent) => void): Row {
  const q = setupOf(i), bad: string[] = [], say = (x: string) => { if (bad.length < 6 && !bad.includes(x)) bad.push(x); }, t0 = performance.now(); let slowest = 0, r: FightResult | null = null;
  try {
    const sim = createFight(q.setup), lv = HANDS.indexOf(q.hand), rnd = mash(q.rng.fork('mash')), b = lv < 3 ? bot(lv, i, { chain: q.chain }) : null, s = sim.state, idle: FightInput = { lean: [0, 0], reel: false, give: false, strike: false, skill: 0, bait: false };
    // 发呆的人连口都不会咬实；照样要在有限时间里自己散场。会打的，超过标准时长十倍就算卡住
    const cap = 60 * Math.max(900, (TTK[Math.max(q.setup.fish.tier, 9)] ?? 600) * (q.chain ? 4 : 3)); let k = 0, still = 0, lx = 0, was = 0, limp = 0; const tow: FightInput = { ...idle, reel: true }; // 鱼累垮了会一直漂着等你收，这不算卡住；晾它半分钟再收，看收得上来不
    while (s.phase !== 'done' && k < cap) {
      const c0 = process.cpuUsage(), a = performance.now(); sim.step(b ? b(s, sim.ctx) : lv === 3 ? rnd() : (s.broken?.spent ? ++limp : 0) > 1800 ? tow : idle); let ms = performance.now() - a; if (ms > 20) { const c = process.cpuUsage(c0); ms = Math.min(ms, (c.user + c.system) / 1000); } /* 机器忙时一步会被别人挤掉上百毫秒，那不是它慢，按真用掉的处理器时间算 */ if (ms > slowest) slowest = ms; k++; const ev = sim.drain(); if (log) for (const e of ev) log(s.t, e); if (ev.length > 400) say(`一步吐了 ${ev.length} 个事件`);
      for (const [n, v] of [['x', s.fish.x], ['y', s.fish.y], ['z', s.fish.z], ['张力', s.line.tension], ['Line', s.line.hp], ['Stamina', s.fish.stamina], ['Guard', s.fish.posture], ['Hype', s.jin], ['Slip', s.line.hook], ['船 x', s.boat.x], ['船 z', s.boat.z]] as const) if (!Number.isFinite(v)) say(`${n} 非数（第 ${k} 步）`);
      if (s.line.hp < -1e-6 || s.line.hp > s.line.hpMax + 1e-6) say(`Line 越界 ${s.line.hp.toFixed(2)} / ${s.line.hpMax.toFixed(1)}（${s.phase}）`); if (s.fish.stamina < -1e-6 || s.fish.stamina > s.fish.staminaMax * 1.0001 + 1e-6) say(`Stamina 越界 ${s.fish.stamina.toFixed(1)} / ${s.fish.staminaMax.toFixed(1)}`); if (s.fish.posture < -1e-6) say(`Guard 为负 ${s.fish.posture.toFixed(2)}`);
      if (s.jin < -1e-6 || s.jin > s.jinMax + 1e-6) say(`Hype 越界 ${s.jin.toFixed(1)} / ${s.jinMax}`); if (s.line.hp <= 0 && s.phase === 'fight') { if (++was > 30) say('Line 到零半秒了还在打'); } else was = 0;
      if (Math.abs(s.fish.x) > 6000 || Math.abs(s.fish.z) > 6000 || Math.abs(s.fish.y) > 3000) say(`鱼跑出天边 ${s.fish.x.toFixed(0)}, ${s.fish.y.toFixed(0)}, ${s.fish.z.toFixed(0)}`);
      if (k % 45 === 0) { scan(s, 's', bad, new Set()); if (s.props.length > 60 || s.buffs.length > 60 || s.fish.statuses.length > 40 || s.obstacles.length > 400) say(`越积越多：props ${s.props.length} buffs ${s.buffs.length} 状态 ${s.fish.statuses.length} 礁 ${s.obstacles.length}`); }
      const m = s.fish.stamina + s.line.hp * 7 + s.fish.posture * 3 + s.line.hook; if (Math.abs(m - lx) < 1e-9) still++; else { still = 0; lx = m; } if (still === 60 * 240 && lv < 3) say(`四分钟里什么数都没动过（${s.phase}，${s.move?.def.id ?? '无招'}，t=${s.t.toFixed(0)}）`);
    }
    if (s.phase !== 'done') say(`没散场：${(k / 60).toFixed(0)} 秒后还在 ${s.phase}，Stamina ${((s.fish.stamina / s.fish.staminaMax) * 100).toFixed(0)}%、Line ${((s.line.hp / s.line.hpMax) * 100).toFixed(0)}%、Slip ${s.line.hook.toFixed(0)}`);
    if (s.phase !== 'done') sim.end('fled'); r = sim.result(); scan(r, 'result', bad, new Set()); if (!(r.time >= 0) || !(r.quality >= 0 && r.quality <= 100)) say(`结算不对：时长 ${r.time} 品相 ${r.quality}`);
    // 入账，再把存档写出去读回来：文字码与明文两条路都要一字不差
    if (q.setup.fish.tier < 10 && !q.setup.fish.sp.includes('_')) P.addCatch(r, { region: q.region, env: q.env.s, fish: q.setup.fish }); P.tick(20); if (P.holdUsed() >= P.holdMax()) P.run({ c: 'sell', uids: 'all' });
    const json = P.serialize(), nan = (/:(null)\b/.exec(json) && /(NaN|Infinity)/.exec(json)) ?? null; if (nan) say('存档里有非数'); scan(P.s, 'save', bad, new Set()); if (unpackText(packText(json)) !== json) say('存档文字码往返不一致'); const back = createProgress(JSON.parse(json)); { const x = JSON.parse(json), y = JSON.parse(back.serialize()); /* 键的先后不算 */ if (!isDeepStrictEqual(x, y)) say('存档读回再写不一致：' + Object.keys({ ...x, ...y }).filter((z) => !isDeepStrictEqual(x[z], y[z])).join('、')); }
    for (const [n, v] of [['clams', P.s.coin], ['pearls', P.s.pearl], ['xp', P.s.xp]] as const) if (!(v >= 0)) say(`${n} 不对：${v}`);
  } catch (e) { say('抛错：' + String((e as Error).stack).split('\n').slice(0, 3).join(' ').replace(/\s+/g, ' ').slice(0, 260)); }
  if (slowest > 120) say(`有一步花了 ${slowest.toFixed(0)} 毫秒`); return { i, what: q.what, hand: q.hand, outcome: r?.outcome ?? '抛错', t: r?.time ?? 0, ms: performance.now() - t0, slowest, bad };
}
async function main() {
  const N = num('n', 400), from = num('from', 0), J = Math.min(num('jobs', 3), N), out: Row[] = []; let at = from;
  await Promise.all(Array.from({ length: J }, () => new Promise<void>((ok, no) => { const p = fork(fileURLToPath(import.meta.url), ['--worker'], { execArgv: process.execArgv }), next = () => { if (at < from + N) p.send(at++); else { p.disconnect(); ok(); } }; p.on('message', (m: Row | 'up') => { if (m !== 'up') { out.push(m); if (m.bad.length) console.log(`✗ #${m.i} ${m.hand} ${m.what} → ${m.outcome} ${m.t.toFixed(0)}s\n    ${m.bad.join('\n    ')}`); } next(); }); p.on('error', no); p.on('exit', (x) => (x ? no(new Error('子进程退出 ' + x)) : 0)); })));
  for (const h of HANDS) { const q = out.filter((x) => x.hand === h); if (!q.length) continue; const c: Record<string, number> = {}; for (const x of q) c[x.outcome] = (c[x.outcome] ?? 0) + 1; const t = q.map((x) => x.t).sort((a, b) => a - b); console.log(`${h} ${String(q.length).padStart(3)} 场　中位 ${t[t.length >> 1]!.toFixed(0)}s　最长 ${t[t.length - 1]!.toFixed(0)}s　${Object.entries(c).map(([k, v]) => k + ' ' + v).join('、')}`); }
  const bad = out.filter((x) => x.bad.length); console.log(`${N} 场，${bad.length} 场有毛病；最慢的一步 ${Math.max(...out.map((x) => x.slowest)).toFixed(1)} 毫秒，跑了 ${(out.reduce((a, x) => a + x.t, 0) / 3600).toFixed(1)} 小时的游戏时间`); process.exitCode = bad.length ? 1 : 0;
}
if (has('worker')) { process.on('message', (i: number) => process.send!(run(i))); process.send!('up'); }
else if (has('one')) { const r = run(num('one', 0), (t, e) => { if (!['dmg', 'posture', 'note', 'heal', 'beat', 'zone'].includes(e.k)) console.log(t.toFixed(1).padStart(7), e.k, Object.entries(e).filter(([k]) => k !== 'k').map(([k, v]) => `${k}=${typeof v === 'number' ? +v.toFixed(2) : typeof v === 'object' ? '…' : v}`).join(' ')); }); console.log(r); }
else if (process.argv[1]?.includes('soak.ts')) void main();
