/** 任务推进：目标判定、主线自动衔接、接取与提交、奖励 */
import type { QuestDef, QuestGoal, QuestState } from '../../../shared/types';
import type { PlayerEnt } from '../../ents';
import { MAX_BEASTS } from '../../../shared/constants';
import { QUESTS, getBuilding, getItem, getNpc, getQuest, getSpecies } from '../../../shared/data';
import { hasTool, toolOf } from '../../../shared/kit';
import { gameOf, svc } from '../../services';
import { bump, mark, marked, near } from './priv';
import { bagDirty, put, sum } from './bag';
import { home } from '../home/common';

/** 目标所需数量（UI 与结算共用） */
export const goalNeed = (g: QuestGoal): number => g.t === 'level' ? g.lv : g.t !== 'equip' && 'n' in g ? g.n ?? 1 : 1;
/** 状态型目标直接读当前值；事件型返回 undefined */
function current(p: PlayerEnt, g: QuestGoal): number | undefined {
  const s = p.save, G = gameOf(p).save;
  switch (g.t) {
    case 'have': return toolOf(g.item) ? +hasTool(s.kit, g.item) : sum(s.bag, g.item);
    /* 工具有了就不能再做：别处得来的也算交差，否则目标卡死 */ case 'craft': return hasTool(s.kit, g.item) ? goalNeed(g) : undefined;
    case 'equip': { const u = s.presets[s.preset]?.[g.slot]; return u && s.beasts.some(b => b.uid === u) ? 1 : 0; }
    case 'wear': { const d = getItem(s.wear?.[g.slot] ?? '')?.wear; return d && d.tier >= (g.tier ?? 0) ? 1 : 0; }
    case 'tech': return G.tech.includes(g.id) ? 1 : 0;
    case 'visit': return s.world === g.world || marked(p, 'visit:' + g.world) ? 1 : 0;
    case 'codex': return Object.values(s.codex).filter(c => c.caught > 0).length;
    case 'level': return s.lv;
    case 'boss': return G.bossKills[g.sp] ? 1 : 0;
    case 'build': return crowded(p, g.bld) ? goalNeed(g) : undefined;
  }
  return undefined;
}
/** 玩家所在的世界；入场、换界的间隙为 undefined（此时离线推进可能已在替他记功） */
const where = (p: PlayerEnt) => [...gameOf(p).worlds.values()].find(w => w.players.has(p.id));
/** 限量建筑（万象碑、集市摊）在此界已建满：同伴先建成的也算共同的成就，否则后来者无处可建、任务卡死 */
function crowded(p: PlayerEnt, id: string): boolean {
  const d = getBuilding(id), w = where(p); if (d?.limit === undefined || p.realm || !w) return false; let n = 0; for (const e of home(w).all) if (e.def.id === id && !e.dead && !e.data.world) n++; return n >= d.limit;
}
/** 撤离次数按「秘境@阶」分别累计 */
const extracts = (p: PlayerEnt, realm: string | undefined, tier: number) => Object.entries(p.save.marks ?? {}).reduce((n, [k, v]) => { const m = /^extract:(\w+)@(\d+)$/.exec(k); return m && (!realm || m[1] === realm) && +m[2] >= tier ? n + v : n; }, 0);
/** 某类目标的累计行为数 */
function total(p: PlayerEnt, g: QuestGoal): number {
  const s = p.save, m = (k: string) => marked(p, k);
  switch (g.t) {
    case 'capture': return g.sp ? m('capture:' + g.sp) : g.element ? Object.entries(s.codex).reduce((n, [sp, c]) => { const d = getSpecies(sp); return n + (d && (d.element === g.element || d.element2 === g.element) ? c.caught : 0); }, 0) : m('capture');
    case 'kill': return m(g.sp ? 'kill:' + g.sp : 'kill'); case 'gather': return m('gather:' + g.item); case 'craft': return m('craft:' + g.item); case 'build': return m('build:' + g.bld);
    case 'cast': return m('cast:' + g.key); case 'reaction': return m(g.id ? 'reaction:' + g.id : 'reaction'); case 'harvest': return m(g.crop ? 'harvest:' + g.crop : 'harvest'); case 'breed': return m('breed'); case 'station': return m('station'); case 'ride': return m('ride');
    case 'resonance': return g.id ? m('resonance:' + g.id) : s.resonances.length; case 'extract': return extracts(p, g.realm, g.tier ?? 1);
    case 'talk': return m('talk:' + g.npc);
  }
  return 0;
}
const same = (g: QuestGoal) => JSON.stringify({ ...g, n: 0 });
/** 主线接取时回溯此前的行为（扣除已完成主线用掉的同类目标），避免「早做过了却不算」，又不会让「再抓一只」白送 */
function history(p: PlayerEnt, g: QuestGoal): number {
  const k = same(g); let used = 0; for (const id of p.save.questsDone) { const q = getQuest(id); if (q?.chapter === 'main') for (const x of q.goals) if (x.g.t === g.t && same(x.g) === k) used += goalNeed(x.g); }
  return Math.max(0, total(p, g) - used);
}
/** 支线与世界任务接取时也认已有的成果：建好的屋舍、打好的工具、结过的契、成过的共鸣、驻守过的柱子不必拆了重来；采集、交战、收获之类的活计仍从接取时算起 */
const standing = (p: PlayerEnt, g: QuestGoal): number => ['build', 'capture', 'resonance', 'station', 'breed', 'ride'].includes(g.t) || (g.t === 'craft' && getItem(g.item)?.cat === 'tool') ? total(p, g) : 0;
const dirty = (p: PlayerEnt) => gameOf(p).dirty(p, 'quests');
/** 刷新状态型目标与完成标记；返回是否已可提交 */
function check(p: PlayerEnt, st: QuestState, q: QuestDef): boolean {
  let ok = true, ch = false;
  q.goals.forEach(({ g }, i) => {
    const need = goalNeed(g), cur = current(p, g); let v = st.prog[i] ?? 0;
    if (cur !== undefined) v = g.t === 'have' ? Math.min(need, cur) : Math.min(need, Math.max(v, cur));   // 提交类随背包增减，其余达成即锁定
    if (v !== st.prog[i]) { st.prog[i] = v; ch = true; } if (v < need) ok = false;
  });
  if (ok !== !!st.done) { st.done = ok || undefined; ch = true; if (ok && !auto(q)) svc.toast(p, `任务「${q.name}」已达成，${q.npc && q.chapter !== 'main' ? `去找${getNpc(q.npc)?.name ?? '委托人'}复命` : '打开任务（J）领取奖励'}`, 'good'); }
  if (ch) dirty(p); return ok;
}
/** 无需上交物品、也没有交付人的主线自动结算 */
const auto = (q: QuestDef) => q.chapter === 'main' && !q.npc && !q.goals.some(x => x.g.t === 'have');
/** 前置是否满足；主线未写前置时默认承接上一环 */
export function open(p: PlayerEnt, q: QuestDef): boolean {
  if (p.save.questsDone.includes(q.id) || p.save.quests.some(s => s.id === q.id)) return false; let req = q.req;
  if (!req && q.chapter === 'main') { const l = QUESTS.filter(x => x.chapter === 'main'), i = l.indexOf(q); req = i > 0 ? [l[i - 1].id] : []; }
  return (req ?? []).every(r => p.save.questsDone.includes(r));
}
export function start(p: PlayerEnt, q: QuestDef) {
  const st: QuestState = { id: q.id, prog: q.goals.map(({ g }) => Math.min(goalNeed(g), q.chapter === 'main' ? history(p, g) : standing(p, g))) };
  p.save.quests.push(st); dirty(p); svc.toast(p, `${q.chapter === 'main' ? '主线' : '接取任务'}：${q.name}`, 'info'); check(p, st, q);
}
/** 定期与事件后调用：刷新进度、自动结算、衔接主线。人还没落地时先不结算（奖励无处可放），落地后自会补上 */
export function refresh(p: PlayerEnt) {
  if (!where(p)) return;
  for (let guard = 0; guard < 6; guard++) {
    let again = false;
    for (const st of [...p.save.quests]) { const q = getQuest(st.id); if (!q) { p.save.quests.splice(p.save.quests.indexOf(st), 1); dirty(p); continue; } if (check(p, st, q) && auto(q)) { finish(p, st, q); again = true; } }
    for (const q of QUESTS) if (q.chapter === 'main' && open(p, q)) { start(p, q); again = true; }
    if (!again) return;
  }
}
/** 事件型推进：inc 返回该目标应增加的数量 */
export function advance(p: PlayerEnt, inc: (g: QuestGoal) => number) {
  let hit = false;
  for (const st of p.save.quests) { const q = getQuest(st.id); if (!q || st.done) continue; q.goals.forEach(({ g }, i) => { const n = inc(g), need = goalNeed(g), v = st.prog[i] ?? 0; if (n > 0 && v < need) { st.prog[i] = Math.min(need, v + n); hit = true; } }); }
  if (hit) { dirty(p); refresh(p); }
}
/** 发放奖励物品：主线可能在秘境里自动结算，奖励直接送回行囊，不随灵囊遗失 */
function award(p: PlayerEnt, id: string, n: number) {
  if (p.realm && !toolOf(id)) { const left = put(p.save.bag, id, n), got = n - left; if (got) { bagDirty(p, p.save.bag); gameOf(p).send(p, { m: 'loot', items: [{ id, n: got }] }); gameOf(p).bus.emit('gather', { p, item: id, n: got }); } n = left; }
  if (n > 0) svc.giveOrDrop(p, id, n);
}
function finish(p: PlayerEnt, st: QuestState, q: QuestDef): boolean {
  if (!check(p, st, q)) return false; const s = p.save, r = q.rewards;
  const pay = new Map<string, number>(); for (const { g } of q.goals) if (g.t === 'have') pay.set(g.item, (pay.get(g.item) ?? 0) + g.n);
  for (const [id, n] of pay) if (sum(s.bag, id) < n) return false; for (const [id, n] of pay) svc.take(p, id, n);
  s.quests.splice(s.quests.indexOf(st), 1); s.questsDone.push(q.id); dirty(p); bump(p, 'quests');
  for (const i of r.items ?? []) if (getItem(i.id)) award(p, i.id, i.n); if (r.jade) svc.addJade(p, r.jade); if (r.insight) svc.addInsight(p, r.insight);
  if (r.beast && getSpecies(r.beast.sp)) svc.giveBeast(p, svc.newInst(r.beast.sp, r.beast.lv), 'reward');
  svc.toast(p, `任务完成：${q.name}${r.insight ? `　悟性 +${r.insight}` : ''}${r.jade ? `　灵玉 +${r.jade}` : ''}`, 'epic'); if (r.xp) svc.addXp(p, r.xp);
  gameOf(p).bus.emit('quest', { p, id: q.id }); return true;
}
/** 附近是否有该 NPC */
const npcNear = (p: PlayerEnt, id: string) => { let ok = false; gameOf(p).worldOf(p).each(p.x, p.z, 9, e => { if (e.kind === 'npc' && e.def === id && near(p, e)) ok = true; }); return ok; };
export function questCmd(p: PlayerEnt, op: string, id: string) {
  const q = getQuest(id); if (!q || p.hp <= 0) return; const far = () => svc.toast(p, `需要当面与${getNpc(q.npc!)?.name ?? '委托人'}交谈`, 'bad'), remote = q.chapter === 'main' || !q.npc;
  if (op === 'accept') { if (!open(p, q)) return; if (!remote && !npcNear(p, q.npc!)) return far(); if (p.save.quests.length >= 30) return svc.toast(p, '手上的任务太多了', 'bad'); start(p, q); }
  else if (op === 'submit') {
    const st = p.save.quests.find(s => s.id === id); if (!st) return; if (p.realm) return svc.toast(p, '离开秘境后再来复命', 'bad'); if (!remote && !npcNear(p, q.npc!)) return far();
    if (q.rewards.beast && p.save.beasts.length >= MAX_BEASTS) return svc.toast(p, `灵兽囊已满，先放归一只再来领走「${getSpecies(q.rewards.beast.sp)?.name ?? '灵兽'}」`, 'bad');
    if (!finish(p, st, q)) return svc.toast(p, '任务目标尚未完成', 'bad'); refresh(p);
  }
}
/** 驻守灵兽代劳所得直接入了箱，也算主人采到、收到的（掉在地上由人捡起的另计，不重复） */
export function credit(p: PlayerEnt | undefined, t: 'gather' | 'harvest', id: string, n: number) {
  if (!p || !(n > 0)) return; if (t === 'gather') return void gameOf(p).bus.emit('gather', { p, item: id, n }); tally(p, t, id, n); advance(p, g => g.t === 'harvest' && (!g.crop || g.crop === id) ? n : 0);
}
/** 记录累计行为（供主线回溯） */
export const tally = (p: PlayerEnt, k: string, id?: string, n = 1) => { mark(p, k, n); if (id) mark(p, `${k}:${id}`, n); };
