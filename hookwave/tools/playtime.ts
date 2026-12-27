// 时长验证：一名中等玩家从开局钓到终章，用真实模块（生态、环境、航路、构筑、成长、任务、搏鱼机器人）逐竿推演。
// 用法：npx tsx tools/playtime.ts [--seed 1] [--bot 1] [--school heavy] [--mode main|all|exp] [--side 1] [--table] [--stub] [--log]
//   --bot   机器人水平 0 生手 1 中等 2 高手（见 sim/fight/bot.ts）
//   --side  主线期间顺路做多少闲事：0 只追主线，1 每办完一件主线做一两件Gig或支线（缺省）
//   --table 先跑「级 × 强度差」胜率时长表再查表抽样，快但拿不到构筑差异；缺省逐竿真打
//   --dump 目录 / --load 存档.json 在每个主线任务开始时存一份 / 从某份接着跑，查问题用
//   --stub  强制用替身搏鱼、Titan与Freestyle（快，只看流程通不通；数字别引用）
//   --mode exp 不推主线，只跑Freestyle（每个 Encore --exp 局，缺省 32，约一分钟）
//   --open  打印前 65 分钟逐条流水；--exp N 每个Encore 用中等机器人跑 N 局Freestyle估时长（缺省 0 不跑）
// 时间假设都写在 T 里，报告原样打印；想让数字好看请改数值，不要改这里。
import { readFileSync, writeFileSync } from 'node:fs';
import { Rng, hash } from '../src/core/rng';
import { clamp } from '../src/core/math';
import { MOVE_MAP } from '../src/data/moves';
import { NPCS } from '../src/data/npcs';
import { REGION_ORDER, SCHOOLS } from '../src/core/types';
import { REGIONS } from '../src/data/regions';
import { SPECIES, SPECIES_MAP, speciesIn } from '../src/data/species';
import { CHAINS, feasibleChain } from '../src/data/chains';
import { HOME } from '../src/data/home';
import { SHIPS, type ShipId } from '../src/data/ids';
import { flagOk, npcAt, sameHarbor } from '../src/data/quests/text';
import { goalNeed } from '../src/data/quests/goals';
import type { Goal, QuestDef, RodCond } from '../src/data/quests/types';
import type { GearSlot, RegionDef, RegionId, SchoolId, Species, Tech } from '../src/core/types';
import { TTK } from '../src/sim/fight/api';
import type { ChainLink, FightResult, FishInstance, Loadout } from '../src/sim/fight/api';
import { samplePreset } from '../src/sim/build';
import { registry } from '../src/sim/build/registry';
import { contractNeed, createProgress, newSave } from '../src/sim/progress';
import type { Contract, Cost, PEvent, Save } from '../src/sim/progress/api';
import { perHour, regionOfTier } from '../src/sim/progress/economy';
import { biteQuery, createEcology, eaters } from '../src/world/ecology';
import { makeFish, oddsOf } from '../src/sim/fight/fish';
import { giantModule } from '../src/sim/giants';
import { NAMED_MAP, namedFish } from '../src/data/named';
import { namedModule } from '../src/sim/named';
import { autoRun, botStart } from '../src/sim/expedition';
import { createEnv } from '../src/world/env';
import { buildField } from '../src/world/terrain';
import { buildNav, findRoute, type NavGrid } from '../src/world/route';
import { blocked, createSeaPacer, openFind, pickEncounter, resolve as encResolve } from '../src/world/encounter';
import type { EnvSimPlus, HeightField } from '../src/world/api';
import type { Encounter } from '../src/data/encounters';

// ───── 时间假设（秒）─────
const T = {
  cast: 6, // 看水、选钓位、抛竿、线沉下去
  result: 7, // 起鱼后的展示、看Quality与新图鉴
  fail: 9, // 断线后的懊恼、看原因、重新挂饵
  let: 4, // 听出不是想要的，由它去
  dock: 22, // 靠泊、收帆、离泊
  sailK: 0.86, // 平均航速占满帆航速（顺逆风、转弯、进出港）
  sailPad: 9, // 起步与停稳
  cross: 70, // 开海图、选海域、离港与入海的演出
  read: 6.5, line: 0.7, choice: 3, // 读字每秒、每句停顿、每个选择
  npc: 6, // 在港里找到人、点开
  buy: 5, temper: 5, learn: 9, build: 14, sell: 8, board: 24, bait: 5, equip: 6, // 每次操作（含看说明）
  find: 14, rest: 14, pose: 2.5, // 拾物、过夜演出、每件「新东西」多看一眼
  regionIntro: 45, // 第一次进一片海：看风景
  giantIn: 55, giantOut: 70, // Titan开场运镜与收尾的话；搏斗本身真打
  retry: 12, // 败给Headliner或Titan：看原因、点「再战」
  opening: [14, 26, 34, 72], // 开场脚本：看海与头一口、Go Live、鬼头刀那一跑、吞舟浮起到断弦
  home: 8, // Backbeat收菜
  idle: 0.06, // 发呆、看风景、开菜单占总时间
};
const arg = (k: string, d: string) => { const i = process.argv.indexOf('--' + k); return i < 0 ? d : process.argv[i + 1]?.startsWith('--') || process.argv[i + 1] === undefined ? '1' : process.argv[i + 1]!; };
const has = (k: string) => process.argv.includes('--' + k);
const SEED = +arg('seed', '1'), BOT = +arg('bot', '1'), SCHOOL = arg('school', 'heavy') as SchoolId, MODE = arg('mode', 'main'), SIDE = +arg('side', '1'), LOG = has('log'), CAP = +arg('cap', '90');
const rng = new Rng(hash('playtime' + SEED)), stand: string[] = [];

// ───── 真模块，缺了用替身 ─────
type Bot = (s: unknown, ctx: unknown) => Record<string, unknown>;
interface FightMod { createFight(s: unknown): { step(i: unknown): void; drain(): { k: string }[]; state: { t: number; move?: unknown; line: { tension: number }; phase: string; bite?: { state: string; t: number; takeAt: number }; quality: number; fish: { inst: FishInstance }; chain: { links: ChainLink[]; ready: boolean }; named?: { coach?: { at?: number } }; broken?: unknown }; ctx: unknown; result(): FightResult; end(o: string): void }; bot(level: number, seed: number, opt: { chain: number; maxOdds: number }): Bot }
const load = async <X>(p: string, what: string): Promise<X | null> => { try { return (await import(p)) as X; } catch (e) { stand.push(`${what}（${String((e as Error).message).split('\n')[0]!.slice(0, 90)}）`); return null; } };
const QM = await load<{ QUESTS: QuestDef[] }>('../src/data/quests/index.ts', '任务总表：改为直接拼 ch1~9 与 side1~9');
let QUESTS = QM?.QUESTS ?? [];
if (!QUESTS.length) for (const f of [...Array.from({ length: 9 }, (_, i) => 'ch' + (i + 1)), ...Array.from({ length: 9 }, (_, i) => 'side' + (i + 1))]) { try { const m = (await import(`../src/data/quests/${f}.ts`)) as Record<string, unknown>; for (const v of Object.values(m)) if (Array.isArray(v) && (v[0] as QuestDef | undefined)?.steps) QUESTS = QUESTS.concat(v as QuestDef[]); } catch { /* 这一册还没写 */ } }
let FM = has('stub') ? null : await load<FightMod>('../src/sim/fight/index.ts', '搏鱼：替身按 TTK 与强度差抽样'); if (FM && (!FM.createFight || !FM.bot)) { FM = null; stand.push('搏鱼：缺 createFight 或 bot，用替身'); } if (has('stub')) stand.push('搏鱼：--stub 强制替身');
if (!FM) stand.push('Titan战：按 10 分钟一场、赢面一半估');

// ───── 搏鱼 ─────
interface Bout { fish: FishInstance; lo: Loadout; region: RegionId; floor: number; depth: number; env: EnvSimPlus['s']; seed: number; bait: (links: ChainLink[]) => boolean; preds: (c: ChainLink[], r: Rng) => FishInstance[]; known: number; slow: boolean; maxOdds: number; fam: Partial<Record<Tech, number>>; taught: Set<Tech>; resume?: number; giant?: boolean; /** Legend */ called?: boolean; /** 不主动 Strike，只在它点名要的时候敲 */ hush?: boolean; /** 发活的人说了一个技能也别放 */ noSkill?: boolean; /** 要陪满几秒：没到点就不收也不放技能，线别绷紧，招照拆 */ hold?: number }
const odds = (pow: number, gear: number) => pow - gear;
/** 替身：时长取 TTK，胜率随强度差与机器人水平走 */
function stubFight(b: Bout): FightResult {
  const g = new Rng(b.seed), links: ChainLink[] = []; let f = b.fish, time = 0; const techs: FightResult['techs'] = {}; let miss = 0, early = 0;
  for (;;) {
    const sp = SPECIES_MAP.get(f.sp)!, d = odds(f.pow, b.lo.gear), t = TTK[f.tier]! * clamp(1 + 0.22 * d, 0.45, 2.4) * g.range(0.75, 1.35), p = clamp(0.9 + 0.08 * (BOT / 2 - 0.5) - 0.17 * Math.max(0, d - 0.2) - 0.016 * f.tier, 0.03, 0.98); const win = g.chance(p); time += win ? t : t * g.range(0.3, 0.9);
    const n = Math.max(1, Math.round(t / 6)); for (let i = 0; i < n; i++) { const m = g.pick(sp.moves), tc = MOVE_MAP.get(m.id)!.tech, r = (techs[tc] ??= { perfect: 0, good: 0, miss: 0 }), u = g.next(); if (u < 0.12 + 0.1 * BOT) { r.perfect++; early++; } else if (u < 0.75) r.good++; else { r.miss++; miss++; } }
    const q = clamp(45 + 15 * BOT + 14 * g.gauss(), 5, 100), done = (outcome: FightResult['outcome'], lost?: FishInstance): FightResult => ({ outcome, time, links, quality: q, perfects: early, goods: n, misses: miss, maxCombo: g.int(2, 8), techs, minLineHp: 30, damageBySrc: {}, postureBySrc: {}, healBySrc: {}, procs: {}, casts: { x: 2 }, songs: 0, crashes: 0, breaks: 1, earlies: early, strings: 0, stageTimes: [], phase: Math.min(3, 1 + g.int(0, 2)), lost, end: { hp: 40, hpMax: 100, jin: 0, res: {}, store: {} } });
    if (!win) return done('snapped', f); links.push({ inst: f, quality: q }); if (!b.bait(links)) return done('landed'); const ps = b.preds(links, g); if (!ps.length) return done('landed'); time += 14; f = ps.reduce((a, x) => (score(x) > score(a) ? x : a));
  }
  function score(x: FishInstance) { return (x.tier >= 9 ? 50 : 0) + (wantSp.has(x.sp) ? 30 : 0) + (oddsOf(x.pow, b.lo.gear) <= 2 ? 10 : 0) + x.tier * 0.1; }
}
const wantSp = new Set<string>(); // 眼下想要的鱼，Go Live时优先挑它
let steps = 0, fightMs = 0;
function realFight(b: Bout): FightResult {
  const t0 = performance.now(), M = FM!, sim = M.createFight({ fish: b.fish, loadout: b.lo, env: b.env, region: b.region, seed: b.seed, boat: { x: 0, z: 0, yaw: 0 }, hook: { x: 0, z: -14, depth: b.depth }, floor: b.floor, predators: b.preds, hints: 'half', fam: b.fam, known: b.known, taught: b.taught, ...(b.resume ? { skipBite: true, resume: { phase: b.resume, hp: p.fx('resume') || 0.85 } } : {}), ...(b.giant ? { skipBite: true, predators: undefined, modules: [giantModule(b.fish.sp)!] } : {}), ...(b.called ? { predators: undefined, modules: [namedModule(b.fish.sp)!] } : {}) });
  const opt = { chain: 0, maxOdds: b.maxOdds, ...(b.noSkill ? { skills: false } : {}) }, bot = M.bot(BOT, b.seed, opt); let n = 0, keep: boolean | undefined; const max = 60 * 60 * 25;
  while (sim.state.phase !== 'done' && n++ < max) { const s = sim.state; if (s.phase === 'broken' && s.chain.ready) { keep ??= b.bait([...s.chain.links, { inst: s.fish.inst, quality: s.quality }]); opt.chain = keep ? 9 : 0; } else if (s.phase === 'fight') keep = undefined; // 要不要Go Live由玩家的目的定
    const i = bot(s, sim.ctx); if (b.slow && s.phase === 'bite' && s.bite) (i as { strike: boolean }).strike = s.bite.state === 'take' && s.bite.t - s.bite.takeAt >= 0.42; // 想Go Live时故意慢半拍，免得「一竿起」直接飞上船
    if (b.hold && s.t < b.hold + 6 && s.phase === 'fight' && !s.move) { const h = i as { reel: number | boolean; give: number | boolean; skill: number }; h.reel = false; h.give = s.line.tension > 0.36; h.skill = 0; }
    if (b.hush && i.strike && s.phase === 'fight' && s.named?.coach?.at === undefined && !s.broken) (i as { strike: boolean }).strike = false; sim.step(i); sim.drain(); }
  steps += n; fightMs += performance.now() - t0; if (sim.state.phase !== 'done') sim.end('fled'); return sim.result();
}
const crashes: string[] = [];
/** Titan脚本若抛错：记一笔、换个种子重打，免得整局推演作废。报告里会写明 */
function giantTry(b: Bout): FightResult { for (let k = 0; ; k++) try { return realFight({ ...b, seed: b.seed + k * 7919 }); } catch (e) { crashes.push(`${SPECIES_MAP.get(b.fish.sp)!.name}：${String((e as Error).stack).split('\n').slice(0, 2).join(' ').replace(/\s+/g, ' ').slice(0, 180)}`); if (k > 4) throw e; } }
const table = new Map<string, FightResult[]>();
/** 查表：同级、同强度差（半阶一档）的真打结果里抽一条，鱼换成眼前这条 */
function tableFight(b: Bout): FightResult {
  const d = clamp(Math.round((b.fish.pow - b.lo.gear) * 2) / 2, -3, 3), k = `${b.fish.tier}|${d}`, g = new Rng(b.seed); let a = table.get(k); if (!a) table.set(k, (a = [])); if (a.length < 14 || !FM) { const r = (FM ? realFight : stubFight)(b); a.push(r); return r; }
  const r = structuredClone(g.pick(a)); const last = r.links[r.links.length - 1]; if (r.links.length > 1) return (FM ? realFight : stubFight)(b); if (last) last.inst = b.fish; else r.lost = b.fish; return r;
}
const fight = has('table') ? tableFight : FM ? realFight : stubFight;

// ───── 玩家 ─────
interface Fresh { t: number; kind: string; text: string }
type Cat = '航行' | '等口' | '搏斗' | '失败' | '港里' | '对白' | '奇遇' | 'Titan' | '看东西';
const LOADF = arg('load', ''), DUMP = arg('dump', ''), p = createProgress(LOADF ? (JSON.parse(readFileSync(LOADF, 'utf8')) as Save) : newSave(SEED), { quests: QUESTS }), S = p.s as Save, eco = createEcology({ make: makeFish }), pacer = createSeaPacer(SEED);
let clock = 0, chapter = 1; const cat: Record<string, number> = {}, chSec: Record<number, number> = {}, chCat: Record<number, Record<string, number>> = {}, fresh: Fresh[] = [], log = (s: string) => { if (LOG) console.log(`${(clock / 3600).toFixed(2)}h ${s}`); }; if (LOADF && arg('mode', '') === 'all') clock = S.playtime; // 从通关存档接着跑全收集：钟也接着走
const envs = new Map<RegionId, EnvSimPlus>(), fields = new Map<RegionId, { f: HeightField; nav: NavGrid; d: Map<string, number> }>();
const env = () => { let e = envs.get(S.region); if (!e) envs.set(S.region, (e = createEnv(S.region, SEED))); return e; };
let pos = { x: REGIONS[S.region].islands[0]!.x, z: REGIONS[S.region].islands[0]!.z - 260, id: 'start' };
/** 手头在忙哪一摊：时间按它再分一次账 */
/** 各章为等级或装备不够而停下来攒本事的秒数：就是「主线卡人」 */ const chGrind: Record<number, number> = {};
let doing = '主线'; const doSec: Record<string, number> = {}, within2 = <X>(k: string, f: () => X): X => { const o = doing; doing = k; try { return f(); } finally { doing = o; } };
const flow: { t: number; text: string }[] = [], note = (text: string) => { if (clock < 65 * 60) flow.push({ t: clock, text }); };
function pass(sec: number, c: Cat) {
  clock += sec; doSec[doing] = (doSec[doing] ?? 0) + sec; cat[c] = (cat[c] ?? 0) + sec; chSec[chapter] = (chSec[chapter] ?? 0) + sec; const m = (chCat[chapter] ??= {}); m[c] = (m[c] ?? 0) + sec; if (doing === '攒本事') chGrind[chapter] = (chGrind[chapter] ?? 0) + sec;
  for (let left = sec; left > 0; left -= 20) { const d = Math.min(20, left); p.tick(d); env().tick(d); } see(p.drain());
}
const seen = new Set<string>(); const news = (kind: string, id: string, text: string, strong = true) => { if (seen.has(kind + id)) return; seen.add(kind + id); fresh.push({ t: clock, kind: strong ? kind : '·' + kind, text }); note(`${kind}：${text}`); if (strong) pass(T.pose, '看东西'); };
let talkSec = 0; const coinLog: { h: number; lv: number; coin: number; gear: number; ch: number }[] = [], failLog: Record<string, number> = {}, needCatch: Record<string, number> = {}, mainCatch: Record<string, number> = {}, landedBy: Record<string, number> = {};
let src = '钓'; const xpBy: Record<string, number> = {}, coinBy: Record<string, number> = {}, lvAt: number[] = [0, 0], as = <X>(k: string, f: () => X): X => { const o = src; src = k; try { return f(); } finally { src = o; } };
function see(ev: PEvent[]) {
  for (const e of ev) switch (e.k) {
    case 'xp': xpBy[src] = (xpBy[src] ?? 0) + e.v; break; case 'coin': if (e.v > 0) coinBy[src] = (coinBy[src] ?? 0) + e.v; break;
    case 'level': lvAt[e.lv] = clock / 3600; note(`升到 ${e.lv} 级`); for (const u of e.unlocks) news('等级解锁', e.lv + u, `${e.lv} 级：${u}`); break;
    case 'dex': if (e.first) news('新鱼', e.sp, SPECIES_MAP.get(e.sp)!.name); break;
    case 'soul': if (e.rank === 1) news('新 Sample', e.sp, SPECIES_MAP.get(e.sp)!.name + ' Sample'); break;
    case 'region': news('新海域', e.id, REGIONS[e.id].name); break;
    case 'chain': if (e.first) news('链名', e.name, e.name); break;
    case 'ach': news('成就', e.id, e.name, false); break;
    case 'home': news('Backbeat', e.id + e.lv, `${HOME.find((h) => h.id === e.id)!.name} ${e.lv} 级`); break;
    case 'rival': news('Grudge', 'x', '头一条记仇的'); break;
    case 'quest': if (e.state === 'new') { const q = QUESTS.find((x) => x.id === e.id)!; news(q.kind === 'main' ? '主线' : '支线', e.id, q.name); if (q.kind === 'main') { chapter = q.chapter; if (DUMP) writeFileSync(`${DUMP}/${q.id}.json`, p.serialize()); } log(`接：${q.name}`); } if (e.state === 'step') { const q = QUESTS.find((x) => x.id === e.id)!, st = S.quests.find((x) => x.id === e.id); note(`下一步：${q.steps[st?.step ?? 0]?.text ?? ''}`); } if (e.state === 'done') note(`交差：${QUESTS.find((x) => x.id === e.id)!.name}`); if (e.state === 'done') log(`成：${QUESTS.find((x) => x.id === e.id)!.name} lv${S.lv} ${S.coin} Clams 阶${p.loadout().gear.toFixed(1)}`); break;
    case 'dialog': say(e.id); break;
  }
}
function say(id: string) {
  const a = p.dialog(id); let i = 0, sec = 0, guard = 0; const f: Record<string, number> = { ...S.flags };
  while (i >= 0 && i < a.length && guard++ < 200) { const l = a[i]!; if (!flagOk(l.if, f)) { i++; continue; } sec += l.text.length / T.read + T.line; if (l.choices) { const k = rng.int(0, l.choices.length - 1), c = l.choices[k]!; sec += T.choice + l.choices.reduce((n, x) => n + x.text.length, 0) / T.read; const [fid, v] = (c.flag ?? '').split('='); if (fid) { f[fid] = v ? +v : 1; p.run({ c: 'flag', id: fid, v: f[fid]! }); } i = c.to ?? l.next ?? i + 1; } else i = l.next ?? i + 1; if (l.who && l.who !== 'you') news('人物', l.who, NPCS[l.who]?.name ?? l.who); }
  talkSec += sec; pass(sec, '对白');
}

// ───── 地理 ─────
const geo = (r: RegionId) => { let g = fields.get(r); if (!g) { const f = buildField(REGIONS[r], S.flags); fields.set(r, (g = { f, nav: buildNav(f, { radius: REGIONS[r].radius, draft: 0.8 }), d: new Map() })); } return g; };
const harborPos = (r: RegionDef, id: string) => { const i = r.islands.find((x) => x.id === id) ?? r.islands.find((x) => x.harbor)!, a = i.harbor?.angle ?? 0; return { x: i.x + Math.cos(a) * (i.r + 12), z: i.z + Math.sin(a) * (i.r + 12), id: i.id }; };
const placeOf = (id: string) => REGIONS[S.region].zones.find((q) => q.id === id)?.name ?? REGIONS[S.region].islands.find((q) => q.id === id)?.name ?? id;
function sail(x: number, z: number, id: string) {
  if (pos.id === id) return; const g = geo(S.region), k = `${pos.id}>${id}`; let d = g.d.get(k); if (d === undefined) { const r = findRoute(g.nav, pos.x, pos.z, x, z); d = r ? r.len : Math.hypot(x - pos.x, z - pos.z) * 1.25; g.d.set(k, d); }
  const sec = d / (p.shipNow().speed * T.sailK) + T.sailPad; if (S.docked) { see(p.arrive({ kind: 'sea', id: S.region, env: env().s })); pass(T.dock / 2, '港里'); }
  if (sec > 45) note(`  航行 ${Math.round(sec)} 秒 → ${placeOf(id)}`); for (let left = sec; left > 0; left -= 15) { const s = Math.min(15, left); pass(s, '航行'); if (pacer.tick(s, true)) encounter(); } pos = { x, z, id };
}
const encCtx = () => ({ region: REGIONS[S.region], env: env().s, flags: S.flags, lv: S.lv, day: S.day });
function encounter() {
  const kind = rng.weighted(['sea', 'bottle', 'crate', 'birds', 'whale', 'dolphins', 'ghostship', 'mirage'] as const, (x) => (x === 'sea' ? 4 : x === 'bottle' || x === 'crate' ? 1.4 : 0.6))!; let e: Encounter | null = null;
  if (kind === 'bottle' || kind === 'crate') { const o = openFind(kind, encCtx(), rng); if ('enc' in o) e = o.enc; else { gain(o.out); pass(T.find + o.out.text.length / T.read, '奇遇'); return; } } else e = pickEncounter(kind, encCtx(), rng);
  for (let g = 0; e && g < 5; g++) { news('奇遇', e.id, e.title); const ok = e.choices.map((c, i) => (blocked(c, S) ? -1 : i)).filter((i) => i >= 0), i = ok.length ? rng.pick(ok) : 0; pass((e.text.join('').length + (e.choices[i]?.text.length ?? 0)) / T.read + T.choice + 4, '奇遇'); const r = encResolve(e, i, encCtx(), rng, makeFish); gain(r); pass(r.text.length / T.read, '奇遇'); if (r.hours) env().skipTo((env().s.time + r.hours) % 24); if (r.fight) bout(r.fight, 8, null); e = r.next; }
}
const gain = (r: Gain) => as('奇遇', () => gain0(r));
type Gain = { coin: number; xp: number; pearl: number; mats: Save['mats']; flags: Record<string, number>; hours?: number };
function gain0(r: { coin: number; xp: number; pearl: number; mats: Save['mats']; flags: Record<string, number>; hours?: number }) { see(p.run({ c: 'gain', coin: Math.max(r.coin, -S.coin), xp: r.xp, pearl: r.pearl, mats: r.mats, flags: r.flags, hours: r.hours })); }
function gotoRegion(r: RegionId) {
  if (S.region === r) return; if (S.docked) pass(T.dock / 2, '港里'); pass(T.cross, '航行'); see(p.arrive({ kind: 'sea', id: r, env: env().s })); if (S.region !== r) throw new Error(`去不了 ${r}`);
  env().setTime(S.time); pos = { ...harborPos(REGIONS[r], ''), id: 'gate:' + r }; if (!seen.has('海' + r)) { news('海', r, '初到' + REGIONS[r].name); pass(T.regionIntro, '看东西'); }
}
function gotoHarbor(r: RegionId, id: string) { gotoRegion(r); const h = harborPos(REGIONS[r], id); if (S.docked === h.id) return; sail(h.x, h.z, h.id); pass(T.dock / 2, '港里'); see(p.arrive({ kind: 'dock', id: h.id, env: env().s })); news('港口', h.id, REGIONS[r].islands.find((x) => x.id === h.id)?.harbor?.name ?? h.id); port(); }
function gotoZone(r: RegionId, z: string) { gotoRegion(r); const q = REGIONS[r].zones.find((x) => x.id === z); if (!q) throw new Error('没有钓点 ' + z); sail(q.x, q.z, q.id); see(p.arrive({ kind: 'zone', id: z, env: env().s })); news('钓点', z, `${REGIONS[r].name}·${q.name}`); }
/** 本海最近的港；没有Backbeat的海用当地的 */
const nearHarbor = (r: RegionId) => { const hs = REGIONS[r].islands.filter((i) => i.harbor && !(i.hiddenIf && S.flags[i.hiddenIf]) && !(i.shownIf && !S.flags[i.shownIf])); return hs.sort((a, b) => Math.hypot(a.x - pos.x, a.z - pos.z) - Math.hypot(b.x - pos.x, b.z - pos.z))[0]?.id ?? 'home'; };
const homeRegion = (): [RegionId, string] => { for (const r of [...REGION_ORDER].reverse()) if (S.unlocked.includes(r)) { const i = REGIONS[r].islands.find((x) => sameHarbor(x.id, 'home') && !(x.hiddenIf && S.flags[x.hiddenIf]) && !(x.shownIf && !S.flags[x.shownIf])); if (i) return [r, i.id]; } return ['sunny', 'home']; };

// ───── 港里 ─────
let lastPort = -1e9, lastHome = 0, saving = 0; const spent: Record<string, number> = {}, VERB: Record<string, string> = { buy: '买', craft: '打造', temper: 'Tune up', forge: 'Rebuild', build: '盖', mod: '改装', learn: '学', keep: '养鱼' }, run = (c: Parameters<typeof p.run>[0], sec: number, k: Cat = '港里') => { if (p.can(c)) return false; const c0 = S.coin; see(p.run(c)); if (S.coin < c0) spent[c.c] = (spent[c.c] ?? 0) + c0 - S.coin; if (VERB[c.c] && 'id' in c && c.id) note(`${VERB[c.c]}　${registry.gear.get(c.id)?.name ?? registry.baits.get(c.id)?.name ?? HOME.find((h) => h.id === c.id)?.name ?? c.id}${c0 > S.coin ? `（花 ${c0 - S.coin} Clams，剩 ${S.coin}）` : ''}`); if (c.c === 'sell' && S.coin > c0) note(`卖鱼得 ${S.coin - c0} Clams，手里 ${S.coin}`); pass(sec, k); return true; };
function relearn() {
  if (S.lv < 2) return; const b = samplePreset(SCHOOL, S.lv), used = p.points(); if (used.used >= used.total) return; const was = { ...S.presets[S.preset]!.nodes }; if (Object.keys(was).length && !p.can({ c: 'respec' })) see(p.run({ c: 'respec' }));
  let did = true; while (did) { did = false; for (const [id, to] of Object.entries(b.nodes)) { const now = S.presets[S.preset]!.nodes[id] ?? 0; if (Math.min(3, now) >= Math.min(3, to)) continue; const v = now === 2 && to >= 3 ? (to as 3 | 4) : undefined; if (!p.can({ c: 'learn', node: id, variant: v })) { see(p.run({ c: 'learn', node: id, variant: v })); did = true; if (!was[id]) { pass(T.learn, '港里'); news('新招', id, registry.actives.get(id)?.name ?? registry.passives.get(id)?.name ?? id); } } } }
  b.actives.forEach((x, i) => { if (x) see(p.run({ c: 'slot', kind: 'active', i, id: x })); }); b.hearts.forEach((x, i) => { if (x) see(p.run({ c: 'slot', kind: 'heart', i, id: x })); }); if (b.ult) see(p.run({ c: 'slot', kind: 'ult', i: 0, id: b.ult })); if (b.bond) see(p.run({ c: 'slot', kind: 'bond', i: 0, id: b.bond }));
}
function souls() {
  const own = [...registry.souls.keys()].filter((k) => p.soulRank(k) > 0).sort((a, b) => p.soulRank(b) * 2 + SPECIES_MAP.get(b)!.tier - p.soulRank(a) * 2 - SPECIES_MAP.get(a)!.tier), cur = S.presets[S.preset]!.souls;
  own.slice(0, 6).forEach((id, i) => { if (cur[i] !== id && !p.can({ c: 'slot', kind: 'soul', i, id })) { see(p.run({ c: 'slot', kind: 'soul', i, id })); pass(T.equip, '港里'); } });
  const best = S.hold.filter((f) => f.tier >= 2 && f.tier <= 7).sort((a, b) => b.tier - a.tier)[0]; if (best && S.pond.length < 4 && S.lv >= 5) run({ c: 'keep', uid: best.uid }, T.buy); S.pond.slice().sort((a, b) => b.tier - a.tier).slice(0, 3).forEach((f, i) => { if (S.presets[S.preset]!.companions[i] !== f.uid) p.run({ c: 'slot', kind: 'companion', i, id: f.uid }); });
}
const W: Record<GearSlot, number> = { rod: 0.5, reel: 0.2, line: 0.2, hook: 0.1 }, eff = (id: string) => Math.max(registry.gear.get(id)?.tier ?? 0, S.gear[id]?.forge ?? 0);
/** 缺的料拿钱补：货架上有就算得出价，没有返回 null */
function matCoin(c: Cost | null): number | null { let n = 0; for (const [id, need] of Object.entries(c?.mats ?? {}) as [string, number][]) { const lack = need - (S.mats[id as never] ?? 0); if (lack <= 0) continue; const it = p.shop().find((x) => x.id === id && x.kind === 'mat'); if (!it || (it.left ?? 99) < lack) return null; n += lack * (it.cost.coin ?? 0); } return n; }
function stock(c: Cost | null) { for (const [id, need] of Object.entries(c?.mats ?? {}) as [string, number][]) { const lack = need - (S.mats[id as never] ?? 0); if (lack > 0 && !run({ c: 'buy', id, n: lack }, T.buy)) return false; } return true; }
type Cmd = Parameters<typeof p.can>[0];
/** 钱、料都管够时还做不做得成。理由是写给玩家看的一句话，会改会译，不能靠认字分清「差钱」和「等级不到」 */
const barred = (cmd: Cmd, c: Cost) => { const { coin, pearl, token, mats } = S; Object.assign(S, { coin: 1e12, pearl: 1e9, token: 1e9, mats: { ...mats, ...Object.fromEntries(Object.keys(c.mats ?? {}).map((k) => [k, 1e9])) } }); try { return p.can(cmd) !== null; } finally { Object.assign(S, { coin, pearl, token, mats }); } };
/** 连料带工要多少钱；做不成（等级、上限、买不到的料）返回 null */
const total = (c: Cost | null, cmd: Cmd | null) => { if (!c) return null; const m = matCoin(c); return m === null || (cmd && barred(cmd, c)) || (c.pearl ?? 0) > S.pearl ? null : (c.coin ?? 0) + m; };
/** 买、打、淬、Rebuild：每次挑「每个 Clam涨阶最多」的那件，直到钱不够 */
function gearUp(keep: number) {
  let quench = S.coin * 0.25; // Tune up一趟只舍得花四分之一，剩下的要盖房
  for (let guard = 0, bad = new Set<string>(); guard < 40; guard++) {
    const g = S.presets[S.preset]!.gear, opt: { k: string; v: number; go: () => boolean }[] = [], add = (k: string, gain: number, coin: number | null, go: () => boolean) => { if (coin !== null && gain > 0.01 && S.coin - coin >= keep && !bad.has(k)) opt.push({ k, v: gain / Math.max(1, coin), go }); };
    for (const it of p.shop()) if (it.kind === 'gear' && !it.owned) { const d = registry.gear.get(it.id)!; add(it.id, (d.tier - eff(g[d.slot]!)) * W[d.slot], it.cost.coin ?? 0, () => run({ c: 'buy', id: it.id }, T.buy) && wear(d.slot, it.id)); }
    for (const d of registry.gear.values()) if (d.craft && !S.gear[d.id] && d.tier >= eff(g[d.slot]) + (d.rarity >= 4 ? 0 : 0.5)) { const c = p.price('craft:' + d.id) ?? p.price(d.id), w = p.can({ c: 'craft', id: d.id }); add('craft:' + d.id, 1, w ? total(c, { c: 'craft', id: d.id }) : 0, () => (!w || stock(c)) && run({ c: 'craft', id: d.id }, T.buy * 2) && wear(d.slot, d.id)); }
    for (const s of Object.keys(g) as GearSlot[]) { const id = g[s], a = p.price('temper:' + id), b = p.price('forge:' + id); const ta = total(a, { c: 'temper', id }); if (a && ta !== null && ta <= quench) add('temper:' + id, 0.0125 + W[s] * 0.02, ta, () => { quench -= ta; return stock(a) && run({ c: 'temper', id }, T.temper); }); if (b) add('forge:' + id, W[s], total(b, { c: 'forge', id }), () => stock(b) && run({ c: 'forge', id }, T.temper * 2)); }
    opt.sort((a, b) => b.v - a.v); if (!opt.length) return; if (!opt[0]!.go()) bad.add(opt[0]!.k);
  }
}
/** 攒着想买的：两小时内攒得到、买了有用的东西。每次离港时数一遍 */
function wants(): string[] {
  const out: string[] = [], cap = S.coin + perHour(S.lv).coin * 2, g = S.presets[S.preset]!.gear, slots = new Set<string>();
  for (const d of registry.gear.values()) if (d.price && !S.gear[d.id] && d.price <= cap && (d.tier > eff(g[d.slot]) || (d.rarity >= 3 && d.tier >= eff(g[d.slot]) - 1)) && d.tier <= p.loadout().gear + 2.5 && !slots.has(d.slot)) { slots.add(d.slot); out.push(d.name); }
  for (const s of Object.keys(g) as GearSlot[]) { const b = p.price('forge:' + g[s]); if (b && (b.coin ?? 0) <= cap && !barred({ c: 'forge', id: g[s] }, b)) { out.push('Rebuild' + registry.gear.get(g[s])!.name); break; } }
  if ((Object.keys(g) as GearSlot[]).some((s) => { const a = p.price('temper:' + g[s]); return a && (a.coin ?? 0) <= cap && !barred({ c: 'temper', id: g[s] }, a); })) out.push('Tune up');
  for (const h of HOME) { const n = S.home[h.id] ?? 0, l = h.levels[n]; if (l && l.lv <= S.lv && l.cost.coin <= cap) out.push(`${h.name}${n + 1}级`); }
  for (const x of Object.values(SHIPS)) if (x.price && !S.ships.includes(x.id) && x.price <= cap) out.push(x.name);
  return out;
}
const wantLog: { h: number; n: number; what: string[]; coin: number }[] = [];
const wear = (slot: GearSlot, id: string) => { const d = registry.gear.get(id)!; if (d.trait) news('新词条', id, `${d.name}·${d.trait.name}`); return run({ c: 'equip', slot, id }, T.equip); };
function goHome(every = 50 * 60) { if (clock - lastHome < every) return; const [r, h] = homeRegion(), back = S.region; lastPort = -1e9; if (S.docked === h) port(); else gotoHarbor(r, h); gotoRegion(back); }
/** 正替人攒木铁丝：这几样先别拿去盖房打造 */ let thrift = false;
/** 要带回家养的那种，靠港时别顺手卖了 */ let spare: ((sp: string) => boolean) | null = null;
function port() {
  if (clock - lastPort < 20) return; lastPort = clock; if (sameHarbor(S.docked, 'home')) lastHome = clock; if (S.hold.length) { const keep = S.pond.length < 4 && S.lv >= 5; if (keep) souls(); const uids = S.hold.filter((f) => !spare?.(f.sp)).map((f) => f.uid); if (uids.length) run({ c: 'sell', uids }, T.sell); }
  for (const b of [...S.board]) if (b.taken && !p.can({ c: 'turnin', id: b.id })) as('Gig', () => run({ c: 'turnin', id: b.id }, T.buy + 3));
  as('Backbeat', () => run({ c: 'collect' }, T.home)); relearn(); souls(); const goalShip = shipWanted(); const gb = goalOf(); saving = goalShip && !S.ships.includes(goalShip) ? (p.price(goalShip)?.coin ?? 0) : gb?.g === 'build' ? (total(p.price('build:' + gb.id) as Cost | null, null) ?? p.price('build:' + gb.id)?.coin ?? 0) : 0; if (goalShip) buyShip(goalShip); if (!thrift) gearUp(saving && (!goalShip || p.loadout().gear >= SHIPS[goalShip].gearReq) ? saving : perHour(S.lv).coin * 0.05);
  for (const id of ['sunrunner', 'roadie', 'skimmer', 'mainstage'] as ShipId[]) if (!S.ships.includes(id) && S.coin > (p.price(id)?.coin ?? 1e12) * 1.6) buyShip(id);
  const forging = p.loadout().gear < 9.95; if (!saving && !thrift) { for (let k = 0; k < 8; k++) { const b = HOME.map((h) => { const c = p.price('build:' + h.id) as Cost | null, t = total(c, { c: 'build', id: h.id }); return { id: h.id, c, t, v: (t ?? 1e12) * (h.id === 'workshop' && forging ? 0.4 : h.id === 'market' || h.id === 'juicebar' ? 0.7 : 1) }; }).filter((x) => x.t !== null && x.v < S.coin * 0.45).sort((a, b) => a.v - b.v)[0]; if (!b || !stock(b.c) || !run({ c: 'build', id: b.id }, T.build)) break; } gearUp(perHour(S.lv).coin * 0.05);
    // 眼下盖不起的那座，先把当日货架上的木铁丝囤一点
    const t = HOME.map((h) => ({ h, l: h.levels[S.home[h.id] ?? 0] })).filter((x) => x.l && x.l.lv <= S.lv && x.l.cost.coin < S.coin * 1.5).sort((a, b) => a.l!.cost.coin - b.l!.cost.coin)[0]; if (t) for (const id of ['wood', 'iron', 'silk'] as const) { const lack = (t.l!.cost.mats?.[id] ?? 0) - (S.mats[id] ?? 0), it = p.shop().find((x) => x.id === id && x.kind === 'mat'), n = Math.min(lack, it?.left ?? 0); if (n > 0 && n * (it!.cost.coin ?? 0) < S.coin * 0.2) run({ c: 'buy', id, n }, T.buy); } hoard(); for (const k of ['fan', 'tai', 'cang'] as const) { const id = `${S.ship}:${k}`; const c = p.price('mod:' + id) as Cost | null, t = total(c, { c: 'mod', id }); if (t !== null && t < S.coin * 0.2 && stock(c)) run({ c: 'mod', id }, T.buy); } }
  const w = wants(); wantLog.push({ h: clock / 3600, n: w.length, what: w, coin: S.coin });
}
/** 手头宽裕就把当日货架的木铁丝也带走：好竿好线一件要二三十份，铺子一天只上八九份，不攒永远打不成 */
function hoard() { const need = { wood: 40, iron: 40, silk: 40 }; for (const id of ['wood', 'iron', 'silk'] as const) { const it = p.shop().find((x) => x.id === id && x.kind === 'mat'), n = Math.min(need[id] - (S.mats[id] ?? 0), it?.left ?? 0); if (S.lv >= 20 && n > 0 && n * (it!.cost.coin ?? 0) < S.coin * 0.04) run({ c: 'buy', id, n }, T.buy); } }
function buyShip(id: ShipId) { if (run({ c: 'buyShip', id }, T.build)) { news('新船', id, SHIPS[id].name); log('买船 ' + SHIPS[id].name); } }
/** 五连败后：装备长了四分之一阶，或又玩了两小时，就再去试一次。只认装备的话，买不到更好的竿就永远不去了 */ const rematch: Record<string, number> = {}; const beaten: Record<string, number> = {}; const mainQ = () => p.quests().find((q) => q.def.kind === 'main' && (q.state === 'active' || q.state === 'ready')), goalOf = () => { const q = mainQ(); return q ? q.def.steps[q.step]?.goal : undefined; };
/** 主线眼下或同章稍后要的船，早点攒 */
function shipWanted(): ShipId | null { const q = mainQ(); if (!q) return null; for (const st of q.def.steps.slice(q.step)) if (st.goal.g === 'ship' && !S.ships.includes(st.goal.id as ShipId)) return st.goal.id as ShipId; return null; }

// ───── 钓 ─────
type Want = (s: Species) => number; // 想要的程度，0 为不相干
interface Hunt { want: Want; zone?: string; /** 任务标记指着的钓点：多半人先去那儿 */ near?: string; region: RegionId; done: () => boolean; chain?: { n: number; end?: string; exact?: boolean }; cond?: RodCond; free?: 'released' | 'left'; /** 任务点了名的鱼 */ named?: boolean; maxMin: number; why: string; main?: boolean }
/** 买得起八枚才算备选：没钱就空钩，不为一把饵来回跑码头 */
function baitsFor(r: RegionId) { const have = [...registry.baits.values()].filter((b) => (S.baits[b.id] ?? 0) > 0 || (!!b.price && b.price * (b.reusable ? 1 : 8) <= S.coin * 0.3 && (b.reusable || b.price <= Math.max(6, perHour(S.lv).coin * 0.012)))); void r; return have; }
/** 在本海域挑「钓点 × 饵 × 水层」，使想要的鱼占比最高 */
function plan(h: Hunt) {
  const R = REGIONS[h.region], e = env().s, f = geo(h.region).f, st = p.loadout().stats, sf = p.seaFlags(); let best = { v: -1, zone: '', bait: null as string | null, depth: 5, floor: 20 };
  for (const z of R.zones) {
    if (h.zone && z.id !== h.zone) continue; if (z.secret && !h.zone && !S.flags['zone:' + z.id]) continue; const floor = Math.max(3, f.depthAt(z.x, z.z) || z.depth), d0 = Math.hypot(z.x - pos.x, z.z - pos.z) / (p.shipNow().speed * T.sailK);
    for (const b of [null, ...baitsFor(h.region)]) for (const dp of [0.25, 0.6, 0.92]) {
      const q = biteQuery({ region: R, x: z.x, z: z.z, floor, depth: floor * dp, bait: b ? { id: b.id, tags: b.tags, size: b.size } : null, env: e, stats: st, flags: sf, rng, seen: (k) => S.dex[k]?.n ?? 0, want: asked() }), t = eco.table(q), sum = t.reduce((a, x) => a + x.w, 0); if (!sum) continue;
      let v = 0; for (const x of t) { const s = SPECIES_MAP.get(x.sp)!; const w = Math.max(h.chain || s.chainOnly || s.tier >= 9 ? 0 : h.want(s), preyFor(h, s)); v += (x.w / sum) * w; } v = (v * Math.min(1, 0.3 + sum)) / (1 + d0 / 240); if (z.id === pos.id) v *= 1.3; if (z.id === h.near) v *= 1.8; if (b && !S.docked && !S.baits[b.id]) v *= 0.6; if (v > best.v) best = { v, zone: z.id, bait: b?.id ?? null, depth: floor * dp, floor };
    }
  }
  return best;
}
/** 从想要的鱼倒推：哪些鱼能当饵、一环一环引到它。环越远折得越多。不必连钓的目标返回空表 */
const ladders = new Map<string, Map<string, number>>();
function ladder(h: Hunt): Map<string, number> {
  const all = speciesIn(h.region), sf = p.seaFlags(), plain = !h.chain && all.some((s) => h.want(s) > 0 && !s.chainOnly && s.tier < 9 && s.tier <= p.loadout().gear + 1.5), goal = plain ? [] : all.filter((s) => h.want(s) > 0 && (s.chainOnly || s.tier >= 9 || h.chain)); // 直接钓得到的就直接钓，没人为了三条硬菜去冒七环的险
  const k = h.region + (plain ? '-' : '') + (h.chain && !h.chain.end ? '*' : '') + goal.map((s) => s.id).join(); let m = ladders.get(k); if (m) return m; m = new Map();
  if (h.chain && !h.chain.end) { for (const s of all) if (s.tier < 9 && eaters(s, h.region, sf).length) m.set(s.id, 1); ladders.set(k, m); return m; }
  let cur = new Map(goal.map((s) => [s.id, h.want(s)])); for (let d = 0; d < 4 && cur.size; d++) { const nx = new Map<string, number>(); for (const s of all) { if (s.tier >= 9 || m.has(s.id)) continue; let v = 0; for (const e of eaters(s, h.region, sf)) v = Math.max(v, (cur.get(e.id) ?? 0) * (d ? 0.4 : 0.9)); if (v > 0) nx.set(s.id, v); } for (const [a, v] of nx) m.set(a, v); cur = nx; }
  ladders.set(k, m); return m;
}
/** 玩家会记住哪种鱼留得成饵：装备压制时小鱼没到BREAK就上船了，试过几次就不再指望它 */
const baitTry: Record<string, [n: number, ok: number]> = {}; let baitGear = 1;
const preyFor = (h: Hunt, s: Species) => (ladder(h).get(s.id) ?? 0) * (baitTry[s.id] ? (baitTry[s.id]![1] + 1) / (baitTry[s.id]![0] + 1) : 1);
let streak = 0, bouts = 0, wins = 0; const stat: Record<string, { n: number; w: number; t: number }> = {};
function bout(fish: FishInstance, depth: number, h: Hunt | null, floor = 25, again = 0): FightResult {
  const cd = h?.cond as { qualityMin?: number; atLeast?: number; techN?: number } | undefined, picky = !!(cd?.qualityMin || cd?.atLeast || cd?.techN) && h!.want(SPECIES_MAP.get(fish.sp)!) > 0; // 要Quality、要陪够时辰、要拆招的，故意慢半拍，不让它「一竿起」
  const lo = p.loadout(), bk = biteAt(h), sp = SPECIES_MAP.get(fish.sp)!, taught = new Set<Tech>(S.taught), w0 = h ? preyFor(h, sp) : 0, limit = w0 > 0 ? 9 : S.lv >= 3 ? rng.weighted([1, 2, 3, 4], (n) => [0, 0.62, 0.24, 0.1, 0.04][n]!)! : 1; // 没有目的的时候：四成的竿顺手赌一两环
  const r = fight({ fish, lo, region: S.region, floor, depth, env: env().s, seed: rng.int(1, 2 ** 30), known: S.dex[fish.sp]?.n ?? 0, slow: limit > 1 || picky, noSkill: !!h?.cond?.noSkill && (!h.want || h.want(sp) > 0), ...(picky && cd!.atLeast ? { hold: cd!.atLeast } : {}), maxOdds: h && preyChain(h) ? 3 : 2, fam: S.fam, taught, ...(again ? { resume: S.checkpoint!.phase } : {}), preds: (c, g) => eco.predators(c, { ...bk, rng: g }, lo.gear), bait: (links) => {
    const last = links[links.length - 1]!, s = SPECIES_MAP.get(last.inst.sp)!; if (links.length >= 7 || !eco.baitable(last, bk)) return false; if (h && h.want(s) > 0 && (h.free || h.named)) return false; if (!h || w0 === 0) return links.length < limit; // 点名要的那条到手就收，不拿它去赌
    if (h.chain) return links.length < h.chain.n && (!h.chain.end || preyFor(h, s) > 0); return h.want(s) > 0 && s.tier < 9 && !s.chainOnly && preyFor(h, s) === 0 ? false : preyFor(h, s) > 0; } });
  if (w0 > 0) { if (lo.gear > baitGear + 0.8) { baitGear = lo.gear; for (const q in baitTry) delete baitTry[q]; } const b = (baitTry[fish.sp] ??= [0, 0]); b[0]++; if (r.links.length > 1 || (r.links.length === 1 && r.lost)) b[1]++; }
  const tried = Math.max(1, r.links.length + (r.lost && r.links.length ? 1 : 0)); const nameOf = (f: FishInstance) => SPECIES_MAP.get(f.sp)!.name; note(`  竿：${r.links.map((l) => nameOf(l.inst)).join('→')}${r.lost ? `${r.links.length ? '→' : ''}${nameOf(r.lost)}跑了` : ''} ${Math.round(r.time)} 秒${r.links.length ? '，Quality ' + Math.round(r.links[r.links.length - 1]!.quality) : ''}`);
  bouts++; const k = `${fish.tier}`, x = (stat[k] ??= { n: 0, w: 0, t: 0 }), won = r.outcome === 'landed' || r.outcome === 'released'; x.n++; if (won) { x.w++; wins++; } x.t += r.time; streak = won ? 0 : streak + 1; pass(r.time, won ? '搏斗' : '失败'); if (LOG && ((h && preyChain(h)) || fish.tier >= 9 || [...r.links.map((l) => l.inst), ...(r.lost ? [r.lost] : [])].some((f) => f.tier >= 9))) log(`  · 引大鱼 ${r.outcome} ${r.links.map((l) => SPECIES_MAP.get(l.inst.sp)!.name).join('→')}${r.lost ? ' ✗' + SPECIES_MAP.get(r.lost.sp)!.name : ''} ${Math.round(r.time)}s 阶段${r.phase ?? '-'} 阶${lo.gear.toFixed(1)}`);
  if (h?.free === 'released' && won) r.outcome = 'released'; if (h?.main && won) for (const l of r.links) if (h.want(SPECIES_MAP.get(l.inst.sp)!) > 0) { mainCatch[l.inst.sp] = (mainCatch[l.inst.sp] ?? 0) + 1; if (speciesIn(h.region).filter((x) => h.want(x) > 0).length <= 2) needCatch[l.inst.sp] = (needCatch[l.inst.sp] ?? 0) + 1; } if (won) for (const l of r.links) landedBy[l.inst.sp] = (landedBy[l.inst.sp] ?? 0) + 1; else failLog[fish.sp] = (failLog[fish.sp] ?? 0) + 1;
  for (const t of Object.keys(r.techs) as Tech[]) if (!S.taught.includes(t)) news('新手法', t, t); const X0 = xpBy['钓'] ?? 0, nm = S.chains.length; const V0 = holdWorth(); see(p.addCatch(r, { region: S.region, zone: h?.zone ?? pos.id, env: env().s, fish })); if (fish.tier < 9 && !r.links.some((l) => l.inst.tier >= 9)) { const key = `${S.lv < 20 ? '20 级前' : S.lv < 45 ? '20~44 级' : '45 级后'}|${Math.min(4, tried)}`, y = (rodPay[key] ??= { n: 0, w: 0, v: 0, t: 0 }); y.n++; y.w += +won; y.v += won ? Math.max(0, holdWorth() - V0) : 0; y.t += r.time + T.cast + 12 + (won ? T.result : T.fail); } const X1 = (xpBy['钓'] ?? 0) - X0; xpTop[r.links.length > 1 ? (S.chains.length > nm ? '新链名' : '连钓') : fish.tier >= 9 ? 'Headliner' : won ? '单钓' : '失手'] = (xpTop[r.links.length > 1 ? (S.chains.length > nm ? '新链名' : '连钓') : fish.tier >= 9 ? 'Headliner' : won ? '单钓' : '失手'] ?? 0) + X1; if (LOG && X1 > perHour(S.lv).xp * 0.25) log(`  + 一竿 ${Math.round(X1)} 经（${(X1 / perHour(S.lv).xp * 60).toFixed(0)} 分钟的量）${r.links.map((l) => SPECIES_MAP.get(l.inst.sp)!.name + l.inst.tier + '@' + l.inst.pow.toFixed(1)).join('→')} lv${S.lv}`); pass(won ? T.result + r.links.length : T.fail, won ? '看东西' : '失败');
  if (won && r.links.some((l) => l.inst.tier >= 9)) news('Headliner', fish.sp + r.links[r.links.length - 1]!.inst.sp, SPECIES_MAP.get(r.links[r.links.length - 1]!.inst.sp)!.name);
  // 输给Headliner：结算页有「再战」，从倒下的那一段接着打，不必重新引。连输四回就收竿去攒本事
  if (!won && r.lost && r.lost.tier >= 9) beaten[r.lost.sp] = lo.gear;
  if (!won && r.lost && r.lost.tier >= 9 && S.checkpoint?.sp === r.lost.sp && again < 4) { pass(T.retry, '失败'); streak = 0; retries++; return bout(r.lost, depth, h, floor, again + 1); } return r;
}
/** 每一竿值多少：按打算赌到第几环分（断了的也算在它想赌的那一档里） */
const rodPay: Record<string, { n: number; w: number; v: number; t: number }> = {}; const holdWorth = () => S.hold.reduce((a, f) => a + p.sellValue(f), 0);
let retries = 0; const xpTop: Record<string, number> = {}; const giantLog: string[] = [];
/** Titan：真打，输了从检查点再来；连输五回去攒本事 */
function giant(sp: string): boolean {
  const def = SPECIES_MAP.get(sp)!; pass(T.giantIn, 'Titan'); let sec = 0;
  for (let k = 0; k < 5; k++) {
    const fish = makeFish(def, rng, { region: S.region, mood: null }), at = { region: S.region, zone: pos.id, env: env().s, fish }; let r: FightResult;
    if (!FM || has('stub')) { const win = rng.chance(0.5); r = { ...EMPTY, outcome: win ? 'released' : 'snapped', time: 600 * (win ? 1 : 0.6), links: win ? [{ inst: fish, quality: 60 }] : [], phase: 2, ...(win ? {} : { lost: fish }) }; }
    else r = giantTry({ fish, lo: p.loadout(), region: S.region, floor: 400, depth: 12, env: env().s, seed: rng.int(1, 2 ** 30), known: 0, slow: false, maxOdds: 9, fam: S.fam, taught: new Set(S.taught), preds: () => [], bait: () => false, giant: true, resume: S.checkpoint?.sp === sp ? S.checkpoint.phase : undefined });
    const won = r.outcome === 'landed' || r.outcome === 'released'; sec += r.time; pass(r.time, 'Titan'); see(p.addCatch(r, at)); if (won) { giantLog.push(`${def.name} ${k + 1} 战 ${f1(sec / 60)} 分`); pass(T.giantOut, 'Titan'); return true; } pass(T.retry, '失败');
  }
  giantLog.push(`${def.name} 五战不胜`); beaten[sp] = p.loadout().gear; return false; // 连输五回，长了四分之一阶再来
}
const preyChain = (h: Hunt) => ladder(h).size > 0 && speciesIn(h.region).some((x) => h.want(x) > 0 && (x.chainOnly || x.tier >= 9)), lastQ = { v: null as ReturnType<typeof biteQuery> | null };
/** 任务点名的鱼，条件对了保底露面，与 src/game/angling.ts 同口径 */
const asked = () => p.quests().flatMap((v) => { const t = v.state === 'active' ? v.def.steps[v.step]?.goal : null; return t && (t.g === 'catch' || t.g === 'free') && t.sp ? [t.sp] : []; });
const biteAt = (h: Hunt | null) => { void h; const z = REGIONS[S.region].zones.find((x) => x.id === pos.id) ?? REGIONS[S.region].zones[0]!; return lastQ.v ?? biteQuery({ region: REGIONS[S.region], x: z.x, z: z.z, floor: z.depth, depth: z.depth * 0.5, env: env().s, rng, flags: p.seaFlags() }); };
/** 去钓，直到目的达成或时间用完。返回是否达成 */
function hunt(h: Hunt): boolean {
  gotoRegion(h.region); const t0 = clock; let dry = 0, pl = plan(h); wantSp.clear(); for (const s of speciesIn(h.region)) if (h.want(s) > 0) wantSp.add(s.id);
  while (!h.done()) {
    if (clock - t0 > h.maxMin * 60) return false; if (p.holdUsed() >= p.holdMax() - 1) { gotoHarbor(h.region, nearHarbor(h.region)); }
    if (dry % 5 === 0 || !pl.zone) pl = plan(h); if (pl.v <= 0) { if (!h.zone && !S.docked) { wait(1.5); dry = 0; pl = plan(h); if (pl.v <= 0) { wait(4); return false; } } else { wait(3); if (++dry > 6) return false; continue; } }
    if (h.cond?.hours && !within(env().s.clock ?? env().s.time, h.cond.hours)) waitTo(h.cond.hours[0]); if (h.cond?.slot && env().s.slot !== h.cond.slot) waitTo({ dawn: 5.2, day: 9, dusk: 17.3, night: 20.5 }[h.cond.slot]); if (h.cond?.weather && !h.cond.weather.includes(env().s.weather)) { wait(1); if (++dry > 60) return false; continue; }
    useBait(pl.bait); if (pos.id !== pl.zone) gotoZone(h.region, pl.zone); // 先在港里把饵备好再出海
    const z = REGIONS[h.region].zones.find((x) => x.id === pl.zone)!, b = S.presets[S.preset]!.bait ? registry.baits.get(S.presets[S.preset]!.bait!) : undefined, q = biteQuery({ region: REGIONS[h.region], x: z.x, z: z.z, floor: pl.floor, depth: pl.depth, bait: b ? { id: b.id, tags: b.tags, size: b.size } : null, env: env().s, stats: p.loadout().stats, flags: p.seaFlags(), rng, rivals: p.rivalsIn(h.region), seen: (k) => S.dex[k]?.n ?? 0, want: asked() }); lastQ.v = q;
    const o = eco.roll(q); if (!o) { pass(T.cast + 10, '等口'); dry++; continue; } pass(T.cast + o.wait, '等口'); const s = SPECIES_MAP.get(o.fish.sp)!, w = Math.max(h.chain?.end ? 0 : h.want(s), preyFor(h, s)), od = oddsOf(o.fish.pow, p.loadout().gear);
    if (h.free === 'left' && w > 0) { see(p.addCatch({ ...EMPTY, outcome: 'left' }, { region: h.region, zone: pl.zone, env: env().s, fish: o.fish })); pass(T.let, '等口'); continue; }
    // 听得出体型与族类：打不过的不碰；不相干的小鱼六成放走，没见过的总要会一会
    const novel = !(S.dex[s.id]?.n); if ((od >= 4 && w === 0) || (od >= 3 && w === 0 && !rng.chance(0.25)) || (w === 0 && !novel && rng.chance(0.6))) { see(p.addCatch({ ...EMPTY, outcome: 'left' }, { region: h.region, zone: pl.zone, env: env().s, fish: o.fish })); pass(T.let, '等口'); dry++; continue; }
    const r = bout(o.fish, pl.depth, h, pl.floor); dry++; if (streak >= 3) { streak = 0; log(`连败三场，去攒本事（${SPECIES_MAP.get((r.lost ?? o.fish).sp)!.name}）`); return false; }
  }
  return true;
}
const EMPTY: FightResult = { outcome: 'left', time: 0, links: [], quality: 0, perfects: 0, goods: 0, misses: 0, maxCombo: 0, techs: {}, minLineHp: 100, damageBySrc: {}, postureBySrc: {}, healBySrc: {}, procs: {}, casts: {}, songs: 0, crashes: 0, breaks: 0, earlies: 0, strings: 0, stageTimes: [], end: { hp: 0, hpMax: 0, jin: 0, res: {}, store: {} } };
const within = (t: number, h: [number, number]) => (h[0] <= h[1] ? t >= h[0] && t < h[1] : t >= h[0] || t < h[1]);
function wait(hours: number) { pass(hours * 60, '等口'); }
/** 等到某个钟点：两小时以内就在水上钓着玩，再久就靠港睡一觉 */
function waitTo(h: number) { const d = (((h - (env().s.clock ?? env().s.time)) % 24) + 24) % 24; if (d < 2) return wait(d + 0.05); gotoHarbor(S.region, nearHarbor(S.region)); sleep(h); }
/** 挑钟点的地方：睡到前一个半钟点出海，到了等它开 */
function early(r: RegionId, z: string, h?: [number, number]) { const now = () => env().s.clock ?? env().s.time; if (h && !within(now(), h)) { gotoRegion(r); gotoHarbor(r, nearHarbor(r)); sleep((h[0] + 22.5) % 24); } gotoZone(r, z); if (h) { const d = (h[0] - now() + 24) % 24; if (d < 12) wait(d + 0.03); } }
function sleep(h: number) { if (p.can({ c: 'rest', until: h })) return; see(p.run({ c: 'rest', until: h })); env().skipTo(h); pass(T.rest, '港里'); }
/** Legend：按图录上的条件一样样办齐（等天气、等时辰、备饵备活饵、停船守着），再真打；输了接着来 */
function called(id: string): void {
  const n = NAMED_MAP.get(id)!, c = n.call, now = () => env().s.clock ?? env().s.time, near = () => gotoHarbor(n.region, nearHarbor(n.region)), SLOT = { dawn: 5.2, day: 9, dusk: 17.6, night: 21 } as const;
  if (c.freed) { const sp = c.freed; if (!S.hold.some((f) => f.sp === sp)) hunt({ want: (s) => +(s.id === sp), region: SPECIES_MAP.get(sp)!.regions.includes(n.region) ? n.region : SPECIES_MAP.get(sp)!.regions[0]!, done: () => S.hold.some((f) => f.sp === sp), named: true, maxMin: 20, why: n.name }); const f = S.hold.find((x) => x.sp === sp); if (!f) return; if (n.when) { gotoRegion(n.region); } run({ c: 'free', uid: f.uid }, 3); }
  if (c.prey && !S.hold.some((f) => f.sp === c.prey)) { const sp = c.prey; hunt({ want: (s) => +(s.id === sp), region: SPECIES_MAP.get(sp)!.regions.includes(n.region) ? n.region : SPECIES_MAP.get(sp)!.regions[0]!, done: () => S.hold.some((f) => f.sp === sp), named: true, maxMin: 20, why: n.name }); if (!S.hold.some((f) => f.sp === sp)) return; }
  gotoRegion(n.region); if (n.when?.weather) { for (let k = 0; k < 14 && !n.when.weather.includes(env().s.weather); k++) { near(); sleep(Math.floor((now() + 6) % 24)); } if (!n.when.weather.includes(env().s.weather)) return; }
  if (n.when?.slot && !n.when.slot.includes(env().s.slot)) { const h = Math.min(...n.when.slot.map((x) => (SLOT[x] - now() + 24) % 24)); if (h < 1.5) wait(h + 0.05); else { near(); sleep((now() + h + 0.1) % 24); } } early(n.region, n.spot, n.when?.hours);
  if (c.bait) useBait(registry.baits.has(c.bait) ? c.bait : baitsFor(n.region).find((b) => b.tags.includes(c.bait as never))?.id ?? null); pass((c.still ?? 0) + n.meet.length * 2.6, '看东西');
  for (let k = 0; k < 6; k++) {
    const lo = p.loadout(), fish = namedFish(id, lo.gear, rng), r = realFight({ fish, lo, region: n.region, floor: Math.max(6, REGIONS[n.region].zones.find((z) => z.id === n.spot)!.depth), depth: c.depth ? (c.depth[0] + c.depth[1]) / 2 : 5, env: env().s, seed: rng.int(1, 2 ** 30), known: 5, slow: false, maxOdds: 9, fam: S.fam, taught: new Set(S.taught), preds: () => [], bait: () => false, called: true, hush: k % 2 === 1 /* 机器人不读规矩。有几条明说别敲，输一次就换个打法，人也是这么学会的 */ }), won = r.outcome === 'landed' || r.outcome === 'released';
    pass(T.cast + 6, '等口'); pass(r.time, won ? '搏斗' : '失败'); see(p.arrive({ kind: 'named', id, ok: won, v: r.time, q: r.quality })); if (won) { pass(T.result + n.after.length * 2.9, '看东西'); news(id.startsWith('yx_') ? 'Headliner再来' : 'Legend', id, n.name); return; } pass(T.fail, '失败'); if (k === 2) stuck.add(id);
  }
}
function useBait(id: string | null) {
  const cur = S.presets[S.preset]!.bait ?? null; if (id === cur && (id === null || S.baits[id])) return; if (id && !S.baits[id]) { if (!S.docked && (S.count?.casts ?? 0) > 3) gotoHarbor(S.region, nearHarbor(S.region)); const n = registry.baits.get(id)!.reusable ? 1 : Math.max(6, Math.min(20, Math.floor((S.coin * 0.12) / Math.max(1, registry.baits.get(id)!.price ?? 1)))); run({ c: 'buy', id, n }, T.bait); }
  if (id && S.baits[id]) see(p.run({ c: 'bait', id })); else see(p.run({ c: 'bait', id: null }));
}

// ───── 挣钱与练级 ─────
function contractHunt(b: Contract, maxMin: number): boolean {
  const w = b.want, ok: Want = (s) => (w.sp && w.sp !== s.id) || (w.clan && w.clan !== s.clan) || (w.tierMin && s.tier < w.tierMin) || (w.n === 0 && w.tech && !s.moves.some((m) => MOVE_MAP.get(m.id)!.tech === w.tech)) ? 0 : s.chainOnly || s.tier >= 9 ? 0.4 : 1;
  return hunt({ want: ok, region: b.region, chain: w.chainMin ? { n: w.chainMin } : undefined, cond: w, done: () => !S.board.some((x) => x.id === b.id) || S.board.find((x) => x.id === b.id)!.prog >= contractNeed(w), maxMin, why: 'Gig' });
}
/** 做一阵Gig：揽下力所能及的，做完交差 */
function work(minutes: number): void {
  goHome(); const t0 = clock, r = S.region; while (clock - t0 < minutes * 60) {
    gotoHarbor(r, nearHarbor(r)); pass(T.board, '港里'); const g = p.loadout().gear, able = (b: Contract) => !b.taken && b.region === r && (!b.want.sp || SPECIES_MAP.get(b.want.sp)!.tier <= g + 1.5) && (b.want.tierMin ?? 0) <= g + 1.2 && !b.want.weather && (b.want.sizeMin ? BOT > 0 : true);
    for (const b of S.board.filter(able).sort((a, c) => (c.reward.coin ?? 0) - (a.reward.coin ?? 0)).slice(0, 3)) run({ c: 'accept', id: b.id }, 4);
    const mine = S.board.filter((b) => b.taken && b.prog < contractNeed(b.want) && b.region === r); if (!mine.length) { if (S.lv >= 3 && rng.chance(0.5)) run({ c: 'refreshBoard' }, 6); any(Math.min(12, minutes)); continue; }
    for (const b of mine.slice(0, 2)) contractHunt(b, 14); lastPort = -1e9;
  }
  gotoHarbor(r, nearHarbor(r)); lastPort = -1e9; port();
}
/** 随便钓：专挑没见过的、值钱的 */
function any(minutes: number) { const t0 = clock, g = p.loadout().gear; hunt({ want: (s) => (s.tier > g + 1.6 ? 0 : (S.dex[s.id]?.n ? 0.4 : 1.4) * s.value * Math.pow(1.4, s.tier)), region: S.region, done: () => clock - t0 > minutes * 60, maxMin: minutes + 2, why: '闲钓' }); }
const sideQuest = (maxTry = 1): boolean => within2('支线', () => sideQuest0(maxTry));
function sideQuest0(maxTry: number): boolean {
  let did = false; for (const q of p.quests().filter((x) => x.def.kind === 'side' && (x.state === 'open' || x.state === 'active') && S.unlocked.includes(x.def.region) && !stuck.has(x.def.id)).sort((a, b) => +(b.state === 'active') - +(a.state === 'active') || +(b.def.region === S.region) - +(a.def.region === S.region)).slice(0, maxTry)) { // 接着的先办完，再挑眼前这片海的
    if (q.state === 'open') { if (q.def.giver && !NPCS[q.def.giver]?.voice) meet(q.def.giver); if (!run({ c: 'accept', id: q.def.id }, 3)) continue; }
    for (let k = 0; k < 14; k++) { const v = p.quests().find((x) => x.def.id === q.def.id); if (!v || v.state === 'done') break; if (v.state === 'ready') { finish(v.def); break; } const g = v.def.steps[v.step]!; if (!pursue(g.goal, g.at, v.def, 16)) { stuck.add(q.def.id); break; } did = true; }
  } return did;
}
const stuck = new Set<string>();
const meet = (npc: string) => { const a = NPCS[npc] ? npcAt(NPCS[npc]!, S.flags) : null; if (!a) return; if (!S.unlocked.includes(a.region)) return; const h = sameHarbor(a.harbor, 'home') ? homeAt(a.region) : a.harbor; gotoHarbor(a.region, h); pass(T.npc, '港里'); };
const homeAt = (r: RegionId) => REGIONS[r].islands.find((x) => sameHarbor(x.id, 'home'))?.id ?? homeRegion()[1];
const finish = (d: QuestDef) => { if (d.giver) meet(d.giver); as('任务', () => see(p.run({ c: 'turnin', id: d.id }))); };

// ───── 按目标行动 ─────
const has2 = (g: Goal, k: string) => (g as unknown as Record<string, unknown>)[k];
function want(g: Extract<Goal, { g: 'catch' | 'free' }>): Want { return (s) => (g.sp && g.sp !== s.id) || (g.clan && g.clan !== s.clan) || (g.tierMin && s.tier < g.tierMin) || ((has2(g, 'tierMax') as number) && s.tier > (has2(g, 'tierMax') as number)) || (g.g === 'catch' && g.kinds && S.quests.some((q) => q.seen?.includes(s.id))) ? 0 : s.tier >= 9 && g.sp !== s.id ? 0 : 1; }
function progress(q: QuestDef) { const v = S.quests.find((x) => x.id === q.id); return v ? `${v.step}:${v.prog.join(',')}` : 'done'; }
/** 办一步。返回有没有进展 */
function pursue(g: Goal, at: QuestDef['steps'][number]['at'], q: QuestDef, maxMin = 22): boolean {
  const before = progress(q), step = S.quests.find((x) => x.id === q.id)?.step ?? -1, over = () => { const v = S.quests.find((x) => x.id === q.id); return !v || v.step !== step; }, r = at?.region ?? (has2(g, 'region') as RegionId | undefined) ?? q.region, main = q.kind === 'main';
  switch (g.g) {
    case 'catch': case 'free': hunt({ want: want(g), region: g.region ?? (g.g === 'catch' && g.atLeast ? bestSea() : r), near: at?.zone, zone: g.zone, done: over, cond: g, maxMin, why: q.name, main, named: !!g.sp, free: g.g === 'free' ? (g.how ?? 'left') : undefined, chain: g.ringsMin || g.rings ? { n: g.ringsMin ?? g.rings! } : g.g === 'catch' && g.atLeast ? { n: 5 } : undefined }); break; // 要溜满多久的：本事大了一条撑不到，就一环环陪下去
    case 'chain': hunt({ want: (s) => (g.end ? (s.id === g.end ? 1 : 0) : s.tier < 9 ? 1 : 0), region: r, near: at?.zone, zone: g.zone, done: over, chain: { n: g.n, end: g.end, exact: g.exact }, maxMin, why: q.name, main: main && !!g.end }); break;
    case 'tech': hunt({ want: (s) => (s.tier >= 9 ? 0 : s.moves.filter((m) => MOVE_MAP.get(m.id)!.tech === g.tech).length / Math.max(1, s.moves.length)), region: g.region ?? r, near: at?.zone, done: over, maxMin, why: q.name }); break;
    case 'talk': meet(g.npc); as('任务', () => see(p.run({ c: 'talk', npc: g.npc }))); break;
    case 'go': if (g.harbor) gotoHarbor(g.region, g.harbor); else { early(g.region, g.zone!, g.hours); pass(3, '看东西'); } break;
    case 'find': if (at?.zone) gotoZone(at.region, at.zone); else if (at?.harbor) gotoHarbor(at.region, at.harbor); for (let i = 0; i < (g.n ?? 1); i++) { pass(T.find + (i ? 14 : 0), '航行'); see(p.arrive({ kind: 'find', id: g.id, env: env().s })); } break;
    case 'watch': early(g.region, g.zone, g.hours); for (let i = 0; i < g.sec + 5 && !over(); i++) { pass(1, '看东西'); see(p.arrive({ kind: 'find', id: 'watch:' + g.zone, v: 1, env: env().s })); } break;
    case 'rest': gotoHarbor(r, at?.harbor ?? nearHarbor(r)); for (let i = 0; i < g.n; i++) sleep(6); break;
    case 'ship': case 'build': case 'temper': case 'learn': case 'soul': case 'pond': case 'have': case 'coin': case 'level': case 'sell': prepare(g, r); break;
    case 'dex': hunt({ want: (s) => (S.dex[s.id]?.n || s.tier >= 9 ? 0 : 1), region: g.region ?? r, near: at?.zone, done: over, maxMin, why: q.name }); break;
    case 'giant': if (at?.zone) gotoZone(at.region, at.zone); else if (at) gotoHarbor(at.region, at.harbor ?? 'home'); if (p.loadout().gear < Math.max((SPECIES_MAP.get(g.sp)?.pow ?? 10) - 2.2, clock > (rematch[g.sp] ?? 0) ? -9 : (beaten[g.sp] ?? -9) + 0.25)) { prepare({ g: 'level', n: S.lv + 1 }, S.region); break; } if (!giant(g.sp)) break; see(p.arrive({ kind: 'giant', id: g.sp, env: env().s })); news('Titan', g.sp, SPECIES_MAP.get(g.sp)!.name); break;
    case 'flag': if (g.id === 'opening_done') { opening(); break; } if (g.id === 'helped') { let no = 0; /* 一件办不成就换一件，三件都不成才去干活 */ for (let k = 0; k < 14 && !over(); k++) if (!sideQuest(1) && ++no % 3 === 0) { within2('攒本事', () => { gotoRegion(bestSea()); work(12); }); stuck.clear(); } break; } if (NAMED_MAP.has(g.id)) { called(g.id); break; } if (at?.zone) gotoZone(at.region, at.zone); pass(40, '对白'); see(p.run({ c: 'flag', id: g.id, v: g.v ?? 1 })); break;
    case 'expedition': pass(38 * 60, '搏斗'); S.expedition.best = Math.max(S.expedition.best, g.tier); p.tick(1.1); see(p.drain()); break;
  }
  return progress(q) !== before;
}
/** 开场四分多钟是脚本（game.ts opening）：头一条沙丁之后Go Live、鬼头刀、吞舟、断弦、飘回Backbeat */
function opening() { T.opening.forEach((t, i) => pass(t, i === 3 ? '看东西' : '搏斗')); news('大场面', 'tunzhou0', '吞舟从船底浮起，断线'); news('新手法', 'Go Live', 'BREAK不收，留作 Go Live 的活饵'); see(p.run({ c: 'flag', id: 'opening_done', v: 1 })); env().skipTo(19.6); const h = harborPos(REGIONS.sunny, 'home'); pos = { ...h, id: 'home' }; see(p.arrive({ kind: 'dock', id: 'home', env: env().s })); news('港口', 'home', 'Backbeat'); port(); }
/** 港里的事：缺钱去挣，缺料去攒 */
const prepare = (g: Goal, r: RegionId) => within2(doing === '主线' ? '主线备料' : doing, () => { thrift = g.g === 'build' || (g.g === 'have' && /^(wood|iron|silk)$/.test(g.mat ?? '')); try { prepare0(g, r); } finally { thrift = false; } });
/** 缺哪片海的 Core 就去哪片海：柜台有卖就买（每日三枚），不够就在那儿钓到够 */
function cores(c: Cost | null, maxMin = 25) {
  for (const [id, need] of Object.entries(c?.mats ?? {}) as [string, number][]) { if (!id.startsWith('core:')) continue; const lack = () => need - (S.mats[id as never] ?? 0), rg = id.slice(5) as RegionId; if (lack() <= 0 || !S.unlocked.includes(rg)) continue; gotoRegion(rg); gotoHarbor(rg, nearHarbor(rg)); const it = p.shop().find((x) => x.id === id && x.kind === 'mat'); if (it) run({ c: 'buy', id, n: Math.min(lack(), it.left ?? 3) }, T.buy); if (lack() > 0) hunt({ want: (s) => (s.tier < 9 && s.tier <= p.loadout().gear + 1.5 ? Math.pow(1.3, s.tier) : 0), region: rg, done: () => lack() <= 0, maxMin, why: '攒 Core' }); }
}
function prepare0(g: Goal, r: RegionId) {
  const [hr, hh] = homeRegion(), t0 = clock; let guard = 0;
  while (guard++ < 14 && clock - t0 < 50 * 60) {
    gotoHarbor(hr, hh); lastPort = -1e9; port(); const before = clock; if (LOG) console.log(`${(clock / 3600).toFixed(2)}h   备料 ${JSON.stringify(g)} ${S.region} ${S.docked} 木${S.mats.wood ?? 0} 铁${S.mats.iron ?? 0} 丝${S.mats.silk ?? 0} ${S.coin}　${g.g === 'build' ? p.can({ c: 'build', id: g.id }) : ''}　店里 ${p.shop().filter((x) => x.kind === 'mat').map((x) => x.id + x.left).join()}`);
    if (g.g === 'ship') { if (S.ships.includes(g.id as ShipId)) return; const no = p.can({ c: 'buyShip', id: g.id as ShipId }); if (!no) { buyShip(g.id as ShipId); return; } }
    if (g.g === 'build') { while ((S.home[g.id] ?? 0) < g.lv && stock(p.price('build:' + g.id) as Cost | null) && run({ c: 'build', id: g.id }, T.build)); if ((S.home[g.id] ?? 0) >= g.lv) return; cores(p.price('build:' + g.id) as Cost | null); }
    if (g.g === 'temper') { const id0 = S.presets[S.preset]!.gear.rod; if ((S.gear[id0]?.plus ?? 0) < g.lv) cores(p.price('temper:' + id0) as Cost | null); if (S.region !== hr) gotoHarbor(hr, hh); for (const id of Object.values(S.presets[S.preset]!.gear)) while ((S.gear[id]?.plus ?? 0) < g.lv && stock(p.price('temper:' + id) as Cost | null) && run({ c: 'temper', id }, T.temper)); if (Object.values(S.gear).some((x) => x.plus >= g.lv)) return; }
    if (g.g === 'learn') { relearn(); p.tick(1.1); see(p.drain()); if (Object.keys(S.presets[S.preset]!.nodes).length >= g.n) return; }
    if (g.g === 'soul') { souls(); p.tick(1.1); see(p.drain()); if (S.presets[S.preset]!.souls.some((x) => x)) return; }
    if (g.g === 'pond') { hunt({ want: (s) => (g.sp ? +(s.id === g.sp) : g.clan ? +(s.clan === g.clan) : 1), region: g.sp ? SPECIES_MAP.get(g.sp)!.regions[0]! : S.region, done: () => S.hold.some((f) => (!g.sp || f.sp === g.sp) && (!g.clan || SPECIES_MAP.get(f.sp)!.clan === g.clan)), maxMin: 14, why: '养鱼' }); spare = (sp) => (!g.sp || sp === g.sp) && (!g.clan || SPECIES_MAP.get(sp)!.clan === g.clan); gotoHarbor(hr, hh); spare = null; if (S.hold[0] && p.can({ c: 'keep', uid: S.hold[0].uid }) && S.pond.length) run({ c: 'free', uid: [...S.pond].sort((a, b) => a.tier - b.tier)[0]!.uid }, 3); /* 鱼缸满了，先放走一条 */ for (const f of [...S.hold]) if ((!g.sp || f.sp === g.sp) && (!g.clan || SPECIES_MAP.get(f.sp)!.clan === g.clan)) run({ c: 'keep', uid: f.uid }, T.buy); return; }
    if (g.g === 'have' && g.mat) { const have = S.mats[g.mat] ?? 0; if (have >= g.n) { p.tick(1.1); see(p.drain()); return; } if (/^(wood|iron|silk)$/.test(g.mat)) { const n = g.n - have; if (run({ c: 'buy', id: g.mat, n: Math.min(n, p.shop().find((x) => x.id === g.mat)?.left ?? n) }, T.buy)) continue; } else if (g.mat.startsWith('scale:')) { const n0 = have; hunt({ want: (s) => +(s.clan === g.mat!.slice(6)), region: r, done: () => (S.mats[g.mat!] ?? 0) > n0 + 2, maxMin: 12, why: '攒料' }); continue; } }
    if (g.g === 'have' && g.item) { return; } if (g.g === 'coin' && S.coin >= g.n) { p.tick(1.1); see(p.drain()); return; } if (g.g === 'level' && S.lv >= g.n) return; if (g.g === 'sell') { any(6); gotoHarbor(hr, hh); lastPort = -1e9; port(); return; }
    // 还差钱、差阶、差级：去当前等级合适的海里干活
    gotoRegion(bestSea()); if (SIDE && rng.chance(0.5) && sideQuest()) continue; work(14); if (clock - before < 60) pass(120, '港里');
  }
}
/** 等级带对得上的最远那片海 */
const bestSea = (): RegionId => { const g = p.loadout().gear; let r: RegionId = 'sunny'; for (const x of S.unlocked) if (x !== 'skysea' && REGIONS[x].level[0] <= S.lv + 2 && [2.5, 4, 5, 6, 7, 8, 9, 10][REGION_ORDER.indexOf(x)]! <= g + 1.4) r = x; return r; };

/** 该不该去攒本事：等级没到这片海的下限，或家伙比这片海的常见鱼矮一阶半。港里有更好的货但眼下够用，不算 */
function poor(): boolean { const q = mainQ(); if (!q) return false; const r = q.def.region; return S.lv < REGIONS[r].level[0] || p.loadout().gear < (r === 'skysea' ? 9 : REGION_ORDER.indexOf(r) + (r === 'sunny' ? 1 : 3)) - 1.5; }
// ───── 主循环 ─────
function snapshot() { coinLog.push({ h: clock / 3600, lv: S.lv, coin: S.coin, gear: p.loadout().gear, ch: chapter }); }
const qSec: Record<string, number> = {}; const marks: { ch: number; h: number; lv: number; gear: number; earned: number; coin: number }[] = [];
function mainStory() {
  see(p.drain()); let last = '', same = 0, ch = 1, sideAt = 0;
  let tail = () => {}; for (let guard = 0; guard < 4000; guard++) { tail(); tail = () => {};
    if (clock > CAP * 3600) { console.log(`！超过 ${CAP} 小时仍未通关，停在 ${mainQ()?.def.id} ${mainQ()?.text}`); return false; }
    if (coinLog.length <= clock / 1800) snapshot(); const q = mainQ(); if (!q) { const left = QUESTS.filter((x) => x.kind === 'main' && !S.done.includes(x.id)); if (!left.length) break; console.log('！主线断了，接不上：' + left[0]!.id + ' 要求 ' + JSON.stringify(left[0]!.need)); return false; }
    if (q.def.chapter !== ch) { marks.push({ ch, h: clock / 3600, lv: S.lv, gear: p.loadout().gear, earned: S.count!.earned ?? 0, coin: S.coin }); ch = q.def.chapter; }
    const c0 = clock; tail = () => { qSec[q.def.id] = (qSec[q.def.id] ?? 0) + clock - c0; }; if (q.state === 'ready') { finish(q.def); continue; }
    const st = q.def.steps[q.step]!, key = q.def.id + ':' + progress(q.def); same = key === last ? same + 1 : 0; last = key;
    // Headliner与指定鱼打不过时先攒装备；平时也会顺路做点别的
    const sp = st.goal.g === 'catch' && st.goal.sp ? SPECIES_MAP.get(st.goal.sp) : undefined, need = sp?.pow ?? (sp ? sp.tier : 0), g0 = p.loadout().gear, short = need > 0 && (need - g0 > 2.4 || (need - g0 > 1.2 && g0 < (beaten[sp!.id] ?? -9) + 0.25)); // 先去碰一碰；碰输了，长了四分之一阶再来
    if (short || same >= 2) { if (same % 3 === 2) log(`卡在「${st.text}」第 ${same} 次，lv${S.lv} 阶${p.loadout().gear.toFixed(1)}`); gotoRegion(bestSea()); if (!(SIDE && sideQuest(1))) within2('攒本事', () => work(short ? 18 : 12)); lastPort = -1e9; if (short && same < 5 && p.loadout().gear < g0 + 0.25) continue; }
    pursue(st.goal, st.at, q.def); if (S.done.length > sideAt) { if (SIDE && S.lv >= 3) for (let k = 0; k < SIDE; k++) if (rng.chance(0.75)) sideQuest(1); for (let k = 0; k < 4 && poor(); k++) within2('攒本事', () => { gotoRegion(bestSea()); work(10); }); sideAt = S.done.length; }
  }
  marks.push({ ch, h: clock / 3600, lv: S.lv, gear: p.loadout().gear, earned: S.count!.earned ?? 0, coin: S.coin }); return true;
}
/** 图鉴会说它几点出来、挑什么天、认哪个地方：照着去等。睡到对的天气为止，睡十觉还不来就先去找别的 */
function seek(s: Species, n: number, maxMin: number, also: (x: Species) => number) {
  const r = s.regions[0] as RegionId, R = REGIONS[r], z = s.spots?.map((id) => R.zones.find((k) => k.id === id)).find(Boolean), lock = R.sky.lockTime !== undefined, wx = s.chainOnly ? undefined : z?.secret?.weather ?? s.weathers, hours = z?.secret?.time as [number, number] | undefined, now = () => env().s.clock ?? env().s.time; gotoRegion(r);
  const go = (cond: Hunt['cond'], min: number) => hunt({ want: (x) => (x.id === s.id ? 1 : also(x)), region: r, zone: z?.id, named: true, done: () => (S.dex[s.id]?.n ?? 0) >= n, cond, maxMin: min, why: '图鉴' });
  if (hours) { // 秘境一天只开两个钟点：在港里睡到前一个半钟点，划过去守着，开了就抛，关了收工，隔天再来
    for (let k = 0; k < 6 && (S.dex[s.id]?.n ?? 0) < n; k++) { gotoHarbor(r, nearHarbor(r)); sleep((hours[0] + 22.5) % 24); gotoZone(r, z!.id); const d = (hours[0] - now() + 24) % 24; if (d < 12) wait(d + 0.03); if (wx && !wx.includes(env().s.weather)) continue; go(undefined, ((hours[1] - hours[0] + 24) % 24) + 0.2); } return;
  }
  if (wx) { for (let k = 0; k < 10 && !wx.includes(env().s.weather); k++) { gotoHarbor(r, nearHarbor(r)); sleep(Math.floor((now() + 6) % 24)); } if (!wx.includes(env().s.weather)) return; }
  const slot = lock || s.chainOnly || !s.times?.length || s.times.length > 3 ? undefined : s.times.includes(env().s.slot) ? env().s.slot : s.times[0]; go(slot ? { slot } : undefined, maxMin);
}
/** 全收集分两层。一层：支线清空、图鉴见全（Headliner八位、Titan八位、满级与六十七个Style Point主线里就齐了）；二层是愿意接着玩的：每种得 Sample、链名录、Backbeat满级 */
function collectAll() {
  const mark: [string, number][] = [], t = (k: string, f: () => void) => { const a = clock; f(); mark.push([k, ((clock - a) / 3600) * idle]); }; chapter = 10; stuck.clear(); fresh.length = 0; const from = clock, side = () => QUESTS.filter((q) => q.kind === 'side' && S.done.includes(q.id)).length, sides = QUESTS.filter((q) => q.kind === 'side').length;
  t('清支线', () => { for (let round = 0; round < 6 && side() < sides && clock < CAP * 3600; round++) { stuck.clear(); for (let k = 0; k < 400 && sideQuest(90); k++); if (stuck.size) work(12); } }); // 一件办不成就换下一件，整轮都没进展才去攒本事
  const all = SPECIES.filter((s) => s.tier <= 9), target = (n: (s: Species) => number, cap: number) => { for (let k = 0; k < cap; k++) { const left = () => all.filter((s) => (S.dex[s.id]?.n ?? 0) < n(s)); if (!left().length || clock > CAP * 3600) break; for (const r of REGION_ORDER) for (const s of left().filter((x) => x.regions[0] === r)) if ((S.dex[s.id]?.n ?? 0) < n(s)) seek(s, n(s), 14, (x) => (x.tier < 9 && (S.dex[x.id]?.n ?? 0) < n(x) ? 0.5 : 0)); } return all.filter((s) => (S.dex[s.id]?.n ?? 0) < n(s)); };
  const had = Object.values(S.dex).filter((d) => d.n > 0).length; let miss: Species[] = []; t('补图鉴', () => { miss = target(() => 1, 8); });
  const pt = p.points(), big = SPECIES.filter((s) => s.tier >= 9), core = clock, seenN = Object.values(S.dex).filter((d) => d.n > 0).length;
  console.log(`\n【全收集】通关之后又花了：${mark.map(([k, v]) => `${k} ${v.toFixed(1)}h`).join('，')}；支线 ${side()}/${sides}${stuck.size ? `（没办成：${[...stuck].join('、')}）` : ''}，图鉴 ${had} → ${seenN}/${SPECIES.length}${miss.length ? `（没钓到：${miss.map((s) => s.name).join('、')}）` : ''}，Headliner与Titan ${big.filter((s) => (S.dex[s.id]?.n ?? 0) > 0).length}/${big.length}，${S.lv} 级、Style Point ${pt.total}/67`);
  console.log(`【全收集合计】${f1((core / 3600) * idle)} 小时（含发呆；不含得 Sample、链名、Backbeat满级、Freestyle）`); const m1 = mark.length;
  if (has('more')) {
    t('每种得 Sample', () => { target((s) => (s.tier >= 9 ? 1 : s.tier >= 7 ? 2 : 6), 8); });
    t('链名录', () => { for (const c of CHAINS) { if (S.chains.includes(c.id) || !feasibleChain(c, SPECIES, (s) => makeFish(s, rng, { region: s.regions[0]! }))) continue; const t0 = clock; for (let k = 0; k < 8 && !S.chains.includes(c.id) && clock - t0 < 40 * 60; k++) { gotoRegion(S.unlocked[rng.int(2, Math.min(7, S.unlocked.length - 1))]!); hunt({ want: (s) => +(s.tier < 9), region: S.region, done: () => S.chains.includes(c.id), chain: { n: rng.int(2, 5) }, maxMin: 5, why: c.name }); } } });
    t('Backbeat满级', () => { for (let k = 0; k < 200 && clock < CAP * 3600; k++) { const left = HOME.filter((h) => (S.home[h.id] ?? 0) < 5); if (!left.length) break; const [r, h] = homeRegion(); gotoHarbor(r, h); lastPort = -1e9; port(); for (const x of left) { const c = p.price('build:' + x.id) as Cost | null; if (Object.keys(c?.mats ?? {}).some((m) => m.startsWith('core:') && (S.mats[m as never] ?? 0) < (c!.mats as Record<string, number>)[m]!)) cores(c); if (S.region !== r) gotoHarbor(r, h); if (stock(c)) run({ c: 'build', id: x.id }, T.build); } if (HOME.every((x) => (S.home[x.id] ?? 0) >= 5)) break; gotoRegion('hush'); work(20); } });
    console.log(`【再往后】${mark.slice(m1).map(([k, v]) => `${k} ${v.toFixed(1)}h`).join('，')}；得 Sample ${all.filter((s) => p.soulRank(s.id) > 0).length}/${all.length}，链名 ${S.chains.length}/${CHAINS.length}，Backbeat ${HOME.reduce((a, h) => a + (S.home[h.id] ?? 0), 0)}/50，成就 ${S.ach!.length}；至此合计 ${f1((clock / 3600) * idle)} 小时`);
  }
  const S2 = fresh.filter((x) => !x.kind.startsWith('·')), end = has('more') ? clock : core, H = Math.floor((end - from) / 3600), n = Array.from({ length: H }, (_, i) => S2.filter((x) => x.t >= from + i * 3600 && x.t < from + (i + 1) * 3600)); console.log(`  通关之后每小时的新东西：${n.map((b, i) => `${i + 1}h ${b.length}`).join('  ')}`);
}

function voyage(EXP_N: number) {
  let sum = 0; const rows: string[] = [], S4 = SCHOOLS, pts = [1, 5, 10, 15, 20].map((t) => { let m = 0, w = 0, wm = 0; for (let i = 0; i < EXP_N; i++) { const a = autoRun(botStart(S4[i % S4.length]!, SEED * 1000 + t * 50 + i, t), (t >= 10 ? 2 : 1) as 1 | 2); m += a.minutes; if (a.run.s.over?.win) { w++; wm += a.minutes; } } rows.push(`Encore ${t} 通关率 ${Math.round((w / EXP_N) * 100)}% 均 ${f1(m / EXP_N)} 分（通关局 ${w ? f1(wm / w) : '-'}）`); return { t, h: m / EXP_N / Math.max(w / EXP_N, 0.5 / EXP_N) / 60 }; });
  for (let t = 1; t <= 20; t++) { let i = 1; while (pts[i]!.t < t) i++; const a = pts[i - 1]!, b = pts[i]!; sum += a.h + ((b.h - a.h) * (t - a.t)) / (b.t - a.t); } console.log(`\n【Freestyle】每档 ${EXP_N} 局，Encore 10 以下用中等机器人、以上用高手机器人（那时玩家已经练出来了）：${rows.join('；')}\n  一到二十阶各通一次约 ${f1(sum)} 小时，另计`);
}
// ───── 报告 ─────
const f1 = (x: number) => x.toFixed(1); if (MODE === 'exp') { voyage(+arg('exp', '32')); process.exit(0); }
const wall = performance.now(), ok = mainStory(), mainSec = clock, idle = 1 + T.idle;
console.log(`══ HOOKWAVE 时长推演 seed ${SEED} · 机器人 ${BOT} · ${SCHOOL} · 闲事 ${SIDE} ══`);
console.log(`真模块：生态 环境 航路 奇遇 构筑 成长 任务 ${QUESTS.length} 个${FM ? ' 搏鱼+机器人' : ''}`); console.log('替身或估计：' + stand.join('；')); console.log('时间假设（秒）：' + JSON.stringify(T));
console.log(`\n【主线】${ok ? '通关' : '未通关'}，${f1((mainSec / 3600) * idle)} 小时（含发呆 ${T.idle * 100}%），等级 ${S.lv}，装备 ${f1(p.loadout().gear)} 阶，完成主线 ${S.done.filter((x) => QUESTS.find((q) => q.id === x)?.kind === 'main').length} 支线 ${S.done.filter((x) => QUESTS.find((q) => q.id === x)?.kind === 'side').length}`);
let prev = 0, er = 0, had = 0; for (const m of marks) { const c = chCat[m.ch] ?? {}, inn = m.earned - er, out = inn - (m.coin - had); er = m.earned; had = m.coin; console.log(`  第${m.ch}章 ${f1((m.h - prev) * idle)}h 到 lv${m.lv} 装备${f1(m.gear)} 进账${inn} 花掉${out}（${Math.round((out / Math.max(1, inn)) * 100)}%） 手里${m.coin} 攒本事${Math.round((chGrind[m.ch] ?? 0) / 60)}分  ` + Object.entries(c).map(([k, v]) => `${k}${Math.round(v / 60)}`).join(' ')); prev = m.h; }
const tot = Object.values(cat).reduce((a, b) => a + b, 0); console.log('  时间去向：' + Object.entries(cat).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${Math.round((v / tot) * 100)}%`).join('  ') + `；对白合计 ${f1(talkSec / 60)} 分钟`);
console.log('  忙哪一摊：' + Object.entries(doSec).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${f1(v / 3600)}h`).join('  ')); { const g: Record<string, string[]> = {}; for (const k of Object.keys(rodPay).sort()) { const [b, n] = k.split('|') as [string, string], y = rodPay[k]!, one = rodPay[b + '|1'], ph = (q: { v: number; t: number }) => (q.v / q.t) * 3600; (g[b] ??= []).push(`${n}${n === '4' ? '+' : ''}环 ${y.n}竿 成${Math.round((100 * y.w) / y.n)}% 每小时${Math.round(ph(y))} Clams（×${one ? (ph(y) / ph(one)).toFixed(2) : '-'}）`); } for (const [b, l] of Object.entries(g)) console.log(`  收成 ${b}：${l.join('  ')}`); }
  console.log('  钓鱼经验按竿分：' + pct(xpTop)); console.log(`  Titan：${giantLog.join('；') || '未遇'}；Headliner再战 ${retries} 次${crashes.length ? `；脚本抛错 ${crashes.length} 次（${crashes[0]}）` : ''}`); console.log('  主线每件用时（分）：' + Object.entries(qSec).map(([k, v]) => `${k.slice(1)} ${Math.round(v / 60)}`).join('  ')); console.log('  搏斗：' + Object.entries(stat).sort((a, b) => +a[0] - +b[0]).map(([k, x]) => `${k}级 ${x.n}场 胜${Math.round((x.w / x.n) * 100)}% 均${Math.round(x.t / x.n)}s`).join('；')); console.log(`  共 ${bouts} 场，胜 ${Math.round((wins / Math.max(1, bouts)) * 100)}%`);
console.log('  金钱曲线：' + coinLog.filter((_, i) => i % 4 === 0).map((c) => `${f1(c.h)}h lv${c.lv} ${c.coin} Clams ${f1(c.gear)}阶`).join(' | '));
function pct(o: Record<string, number>) { const a = Object.values(o).reduce((x, y) => x + y, 0) || 1; return Object.entries(o).sort((x, y) => y[1] - x[1]).map(([k, v]) => `${k}${Math.round((v / a) * 100)}%`).join(' '); } console.log(`  经验来源：${pct(xpBy)}；钱来源：${pct(coinBy)}`); console.log('  升级时刻（小时）：' + [3, 5, 8, 12, 16, 20, 25, 30, 35, 40, 45, 50, 55, 60].filter((l) => lvAt[l]).map((l) => `lv${l} ${lvAt[l]!.toFixed(2)}`).join(' | '));
const top = Object.entries(needCatch).sort((a, b) => b[1] - a[1]).slice(0, 8); console.log('  主线步子里（不点名，钓什么都行）实际上来最多的：' + Object.entries(mainCatch).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([k, v]) => `${SPECIES_MAP.get(k)!.name}${v}`).join(' ')); console.log('  为推进主线非它不可的鱼（条）：' + (top.map(([k, v]) => `${SPECIES_MAP.get(k)!.name}${v}`).join(' ') || '无') + `；最多 ${top[0]?.[1] ?? 0}`); console.log('  全程钓得最多：' + Object.entries(landedBy).sort((a, b) => b[1] - a[1]).slice(0, 6).map(([k, v]) => `${SPECIES_MAP.get(k)!.name}${v}`).join(' '));
const goalMax: Record<string, number> = {}; for (const q of QUESTS) if (q.kind === 'main') for (const s of q.steps) if (s.goal.g === 'catch' && s.goal.sp) goalMax[s.goal.sp] = (goalMax[s.goal.sp] ?? 0) + s.goal.n; console.log('  主线写明的同种要求合计最多：' + (Object.entries(goalMax).sort((a, b) => b[1] - a[1]).slice(0, 4).map(([k, v]) => `${SPECIES_MAP.get(k)!.name}${v}`).join(' ') || '无'));
const strong = fresh.filter((x) => !x.kind.startsWith('·') && x.t <= mainSec), hrs = Math.ceil(mainSec / 3600), bins = Array.from({ length: hrs }, (_, i) => strong.filter((x) => x.t >= i * 3600 && x.t < (i + 1) * 3600)); let gap = 0, gapAt = 0, lt = 0; for (const x of strong) { if (x.t - lt > gap) { gap = x.t - lt; gapAt = lt; } lt = x.t; }
console.log(`\n【每 60 分钟的新东西】最少的一小时 ${Math.min(...bins.slice(0, -1).map((b) => b.length))} 件；相邻两件最长隔 ${f1(gap / 60)} 分钟（第 ${f1(gapAt / 3600)} 小时）`);
const plain = (b: Fresh[]) => { const g: Record<string, string[]> = {}; for (const x of b) (g[x.kind] ??= []).push(x.text); return Object.entries(g).map(([k, v]) => `${k}×${v.length}（${v.slice(0, 3).join('、')}${v.length > 3 ? '…' : ''}）`).join(' '); }; bins.forEach((b, i) => console.log(`  ${i}~${i + 1}h：${b.length} 件 ${plain(b)}`));
const noFish = bins.slice(0, -1).map((b) => b.filter((x) => x.kind !== '新鱼').length); console.log(`  若不算新鱼，最少的一小时 ${Math.min(...noFish)} 件`);
{ // 任何时点都有两件想买的东西
  const L = wantLog.filter((x) => x.h > 0.2 && x.h * 3600 <= mainSec), low = L.filter((x) => x.n < 2), sp = Object.values(spent).reduce((x, y) => x + y, 0) || 1; console.log(`\n【想买的东西】离港 ${L.length} 次，两小时内攒得到的「值得买」最少 ${Math.min(...L.map((x) => x.n))} 件、中位 ${[...L].sort((a, b) => a.n - b.n)[L.length >> 1]?.n ?? 0} 件；不足两件的有 ${low.length} 次${low.length ? '，如 ' + low.slice(0, 4).map((x) => `${f1(x.h)}h（${x.what.join('、') || '无'}，手里 ${x.coin}）`).join('；') : ''}；手里最少 ${Math.min(...L.map((x) => x.coin))} 文`); console.log('  钱花在：' + Object.entries(spent).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${VERB[k] ?? k} ${Math.round((v / sp) * 100)}%`).join('  ')); }
if (has('open')) { console.log('\n【前 65 分钟流水】'); for (const x of flow) console.log(`  ${String(Math.floor(x.t / 60)).padStart(2, '0')}:${String(Math.floor(x.t % 60)).padStart(2, '0')} ${x.text}`); }
if (DUMP && ok) writeFileSync(`${DUMP}/end.json`, p.serialize());
if (MODE === 'all' && ok) collectAll();
/** Freestyle：每个Encore 真跑 N 局，含失败的局；Encore 逐级打通所需时长 = 一局均时 ÷ 通关率 */
if (+arg('exp', '0') && MODE !== 'exp') voyage(+arg('exp', '0'));
void goalNeed; void regionOfTier; console.log(`\n推演用时 ${f1((performance.now() - wall) / 1000)}s${FM ? `，真打 ${steps} 步 ${f1(fightMs / 1000)}s` : ''}`);
