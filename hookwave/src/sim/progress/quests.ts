// 任务引擎。内容作者只写 QuestDef；这里负责接取、计数、换步、对白、奖励。一竿对目标加几由 data/quests/goals.ts 判。
// 对白 id：`<任务>:intro`、`<任务>:<步号>`、`<任务>:outro`，Progress.dialog(id) 取回台词；步骤对白在该步完成时放。
// 交付：self、末步是 talk、或没有 giver 的任务，做完即结；否则进入「可交」，找 giver 说话（或 turnin）了结。
// need.flags 里以 ! 开头表示「不得有此旗标」。计数类目标从接取那刻算起，状态类目标（等级、图鉴、建筑……）看当下。
import { countCatch, goalNeed as need, inHours } from '../../data/quests/goals';
import type { RodAt } from '../../data/quests/goals';
import { awayText, defNow, sameHarbor } from '../../data/quests/text';
import { NPCS } from '../../data/npcs';
import { isleUp } from '../../data/regions';
import { T, t } from '../../i18n';
import type { Goal, Line, QuestDef } from '../../data/quests/types';
import type { EnvState, MatId, RegionId, SpeciesId } from '../../core/types';
import type { FightResult } from '../fight/api';
import type { QuestState, QuestView } from './api';
import type { Core } from './core';

/** 已投谱点：同一方案里各节点等级之和，变招 4 与 3 同价 */
export const pointsUsed = (nodes: Record<string, number>) => Object.values(nodes).reduce((a, v) => a + Math.min(3, v), 0);
/** 状态类目标的当前值；计数类返回 null */
function live(c: Core, g: Goal): number | null {
  const s = c.s;
  switch (g.g) {
    case 'have': return g.mat ? (g.mat === 'pearl' ? s.pearl : s.mats[g.mat] ?? 0) : g.item ? c.have(g.item) : 0;
    case 'coin': return s.coin; case 'level': return s.lv; case 'build': return s.home[g.id] ?? 0; case 'ship': return (s.ships as string[]).includes(g.id) ? 1 : 0;
    case 'learn': return Math.max(...s.presets.map((p) => pointsUsed(p.nodes)));
    case 'soul': return Math.max(...s.presets.map((p) => p.souls.filter(Boolean).length)); // 得了不算，装上竿才算
    case 'dex': return Object.entries(s.dex).filter(([k, d]) => d.n > 0 && (!g.region || c.sp(k).regions.includes(g.region))).length;
    case 'giant': return s.flags['giant_' + g.sp] || (s.dex[g.sp]?.n ?? 0) > 0 ? 1 : 0;
    case 'expedition': return s.expedition.best; case 'flag': return g.id === 'helped' ? Math.max(s.flags.helped ?? 0, s.count?.sideDone ?? 0) : s.flags[g.id] ?? 0; // helped：前后办成几件支线
    case 'pond': return s.pond.filter((f) => (!g.sp || g.sp === f.sp) && (!g.clan || c.sp(f.sp).clan === g.clan)).length;
    case 'temper': return Math.max(0, ...Object.values(s.gear).map((x) => x.plus));
    default: return null;
  }
}
const cur = (c: Core, q: QuestState, g: Goal) => live(c, g) ?? q.prog[0] ?? 0;
const stepOf = (d: QuestDef, q: QuestState) => d.steps[q.step];

export function available(c: Core, d: QuestDef): boolean {
  const s = c.s; if (s.done.includes(d.id) || s.quests.some((q) => q.id === d.id)) return false; const n = d.need;
  if (n?.level && s.lv < n.level) return false; if (n?.done?.some((x) => !s.done.includes(x))) return false;
  if (n?.flags?.some((f) => (f[0] === '!' ? !!s.flags[f.slice(1)] : !s.flags[f]))) return false;
  return d.auto || s.unlocked.includes(d.region);
}
const isReady = (d: QuestDef, q: QuestState) => q.step >= d.steps.length;
const say = (c: Core, id: string, l?: Line[]) => { if (l?.length) c.emit({ k: 'dialog', id }); };
function enter(c: Core, d: QuestDef, q: QuestState) { const st = stepOf(d, q); q.prog = st ? [0] : []; delete q.seen; if (st) here(c, q, st.goal); }
/** 「去某处」：接到时可能人已经在那儿，也可能到了却时辰不对，所以每秒复查 */
function here(c: Core, q: QuestState, g: Goal, env?: EnvState) {
  if (g.g !== 'go' || c.s.region !== g.region || !inHours(env?.clock ?? env?.time ?? c.s.time, g.hours) || (env && g.weather && !g.weather.includes(env.weather))) return;
  if (g.zone ? c.zone === g.zone : !g.harbor || sameHarbor(c.s.docked, g.harbor)) q.prog[0] = 1;
}
export function whereabouts(c: Core, env?: EnvState) { for (const q of c.s.quests) { const d = c.def(q.id), st = d && stepOf(d, q); if (st) here(c, q, st.goal, env); } }
export function begin(c: Core, d: QuestDef) {
  const q: QuestState = { id: d.id, step: 0, prog: [0], at: c.s.playtime }; c.s.quests.push(q); c.emit({ k: 'quest', id: d.id, state: 'new' }); say(c, d.id + ':intro', d.intro);
  if (d.kind === 'main') c.s.track = d.id; else c.s.track ??= d.id; enter(c, d, q);
}
export function finish(c: Core, d: QuestDef) {
  const s = c.s, r = d.reward; s.quests = s.quests.filter((q) => q.id !== d.id); s.done.push(d.id); c.count(d.kind === 'main' ? 'mainDone' : 'sideDone');
  if (s.track === d.id) s.track = null; c.emit({ k: 'quest', id: d.id, state: 'done' }); say(c, d.id + ':outro', d.outro);
  if (r.coin) c.coin(r.coin); if (r.pearl) c.pearl(r.pearl); c.mats(r.mats); for (const [k, n] of Object.entries(r.items ?? {})) c.item(k, n);
  if (r.ship) c.item(r.ship); if (r.soul) giftSoul(c, r.soul); for (const f of r.flags ?? []) c.flag(f); if (r.unlock) c.unlock(r.unlock); if (r.xp) c.xp(r.xp);
}
export function giftSoul(c: Core, sp: SpeciesId) { if (c.soulRank(sp) > 0) return; c.s.soulGift[sp] = 1; c.emit({ k: 'soul', sp, rank: 1 }); }
/** 反复推进，直到没有任务能动：换步、可交、自动接取会互相触发 */
export function settle(c: Core) {
  for (let guard = 0; guard < 200; guard++) {
    let moved = false;
    for (const q of [...c.s.quests]) {
      const d = c.def(q.id); if (!d || isReady(d, q)) continue; const st = stepOf(d, q)!, g = st.goal; if (cur(c, q, g) < need(g)) continue;
      if (g.g === 'coin' && g.take) c.coin(-g.n);
      if (g.g === 'have' && g.take) { if (g.mat) c.mats({ [g.mat]: g.n } as Partial<Record<MatId, number>>, -1); else if (g.item) c.item(g.item, -g.n); }
      say(c, `${d.id}:${q.step}`, st.lines);
      q.step++; moved = true;
      if (!isReady(d, q)) { c.emit({ k: 'quest', id: d.id, state: 'step' }); enter(c, d, q); } else if (d.self || !d.giver || g.g === 'talk') finish(c, d); else { q.prog = []; c.emit({ k: 'quest', id: d.id, state: 'ready' }); }
    }
    for (const d of c.quests) if (d.auto && available(c, d)) { begin(c, d); moved = true; }
    if (!moved) return;
  }
}
/** 计数类目标：f 返回该目标这次加多少 */
export function bump(c: Core, f: (g: Goal, q: QuestState) => number) {
  for (const q of c.s.quests) { const d = c.def(q.id), st = d && stepOf(d, q); if (!st) continue; const v = f(st.goal, q); if (v) q.prog = [Math.min(need(st.goal), (q.prog[0] ?? 0) + v)]; }
}
export function onCatch(c: Core, r: FightResult, at: RodAt) {
  bump(c, (g, q) => { const seen = g.g === 'catch' && g.kinds ? new Set(q.seen) : undefined, v = countCatch(g, r, at, seen); if (seen) q.seen = [...seen]; return v; });
}
export const onTalk = (c: Core, npc: string) => bump(c, (g) => (g.g === 'talk' && g.npc === npc ? 1 : 0));
/** 目标写 bottle 时，bottle:xxx 也算 */
export const onFind = (c: Core, id: string, n = 1) => bump(c, (g) => (g.g === 'find' ? (g.id === id || id.startsWith(g.id + ':') ? n : 0) : g.g === 'watch' && id === 'watch:' + g.zone && inHours(c.s.time, g.hours) ? n : 0));
export const onSell = (c: Core, n: number) => bump(c, (g) => (g.g === 'sell' ? n : 0));
export const onRest = (c: Core) => bump(c, (g) => (g.g === 'rest' ? 1 : 0));
/** 舱里放生 */
export const onFree = (c: Core, sp: SpeciesId, tier: number, mood?: string) => bump(c, (g) => (g.g === 'free' && g.how !== 'left' && !hasRod(g) && (!g.sp || g.sp === sp) && (!g.clan || g.clan === c.sp(sp).clan) && tier >= (g.tierMin ?? 0) && (!g.mood || g.mood === mood) && (!g.region || g.region === c.s.region) ? 1 : 0));
const ROD = ['zone', 'slot', 'hours', 'weather', 'rings', 'ringsMin', 'noMiss', 'noSkill', 'hpMin', 'within', 'atLeast', 'tech', 'early', 'songs', 'strings'];
const hasRod = (g: object) => ROD.some((k) => k in g);

export function lines(c: Core, id: string): Line[] {
  const k = id.lastIndexOf(':'), d = c.def(id.slice(0, k)), part = id.slice(k + 1); if (!d) return [];
  return (part === 'intro' ? d.intro : part === 'outro' ? d.outro : d.steps[+part]?.lines) ?? [];
}
/** 选项：把一段对白里所有选项按行次序铺平，choice 是铺平后的下标。quest 可传对白 id 或任务 id（后者按当前步、开场、收尾的次序找第一段有选项的） */
export function choiceOf(c: Core, quest: string, choice: number) {
  const q = c.s.quests.find((x) => x.id === quest), ids = c.qmap.has(quest) ? [...(q ? [`${quest}:${q.step}`] : []), `${quest}:intro`, `${quest}:outro`, ...c.def(quest)!.steps.map((_, i) => `${quest}:${i}`)] : [quest];
  for (const id of ids) { const all = lines(c, id).flatMap((l) => l.choices ?? []); if (all.length) return all[choice] ?? null; } return null;
}
export const canTurnin = (c: Core, id: string) => { const q = c.s.quests.find((x) => x.id === id), d = c.def(id); return !!q && !!d && isReady(d, q); };
export function talkable(c: Core, npc: string) {
  const open = c.quests.filter((d) => !d.auto && defNow(d, c.s.flags).giver === npc && available(c, d)).map((d) => d.id);
  const ready = c.s.quests.filter((q) => { const d = c.def(q.id); if (!d) return false; if (isReady(d, q)) return d.giver === npc; const g = stepOf(d, q)!.goal; return g.g === 'talk' && g.npc === npc; }).map((q) => q.id);
  return { open, ready };
}
/** 要找的人此刻哪座港口都没有、也没约好在哪儿等：返回他的去向。约好的那座岛自己走了，也算见不着 */
function away(c: Core, npc: string | undefined, at?: { region: RegionId; harbor?: string }): string | null {
  const n = npc && NPCS[npc], t = n ? awayText(n, c.s.flags) : null; return t && !(at?.harbor && (sameHarbor(at.harbor, 'home') || isleUp(at.region, at.harbor, c.s.flags))) ? t : null;
}
export function views(c: Core): QuestView[] {
  const o: QuestView[] = [];
  for (const q of c.s.quests) {
    const d = c.def(q.id); if (!d) continue;
    if (isReady(d, q)) { const w = away(c, d.giver); o.push({ def: d, state: 'ready', step: q.step, text: w ?? (d.giver ? T`Go back to ${NPCS[d.giver]!.name}` : t('All done. Go turn it in.')), prog: [], at: d.giver && !w ? { region: d.region } : undefined, ...(w ? { away: w } : {}) }); continue; }
    const st = stepOf(d, q)!, g = st.goal, n = need(g); const at = st.at ?? (g.g === 'go' || g.g === 'watch' ? { region: g.region, zone: g.zone, harbor: g.g === 'go' ? g.harbor : undefined } : undefined);
    const w = g.g === 'talk' ? away(c, g.npc, at) : null; o.push({ def: d, state: 'active', step: q.step, text: w ?? st.text, prog: [[Math.min(n, Math.floor(cur(c, q, g))), n]], at: w ? undefined : at, ...(w ? { away: w } : {}) });
  }
  for (const x of c.quests) if (!x.auto && available(c, x)) { const d = defNow(x, c.s.flags), w = away(c, d.giver); o.push({ def: d, state: 'open', step: 0, text: w ?? d.steps[0]?.text ?? '', prog: [], at: w ? undefined : { region: d.region }, ...(w ? { away: w } : {}) }); }
  for (const id of c.s.done) { const d = c.def(id); if (d) o.push({ def: d, state: 'done', step: d.steps.length, text: t('Done|~quest'), prog: [] }); }
  return o;
}
