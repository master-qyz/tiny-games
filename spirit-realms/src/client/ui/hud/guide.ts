/**
 * 任务卡里「怎么做」那一行：把追踪中的目标翻译成眼下这一步该做什么。
 * 按当前目标、行囊、快捷栏与周围实体推出一句短话、所缺材料、面板该停在哪一项，以及该往哪儿去（任务卡、小地图、大地图都据此指路）。
 * 只说怎么达成这一个目标，不顺带安排别的事；目标达成便不再出声。键的叫法跟着平台走：触屏说键在哪儿、写着什么，电脑说按哪个键。
 */
import { MORPH } from '../../../shared/constants';
import type { App } from '../../app';
import type { PanelId } from '../../contract';
import type { CEnt } from '../../state';
import type { ActiveSlot, Element, LoadoutSlot, QuestDef, QuestGoal, RealmId, UnlockCond, Wear, WearSlot } from '../../../shared/types';
import { ACTIVE_SLOTS } from '../../../shared/types';
import type { Poi } from '../../../shared/terrain';
import { tillBlock } from '../../../shared/building';
import { BUILDINGS, CROPS, getBuilding, getCrop, getItem, getNode, getNpc, getQuest, getReaction, getResonance, getSpecies, getTech, getWorld, nodesOf, NPCS, RECIPES, TECHS, WORLDS } from '../../../shared/data';
import { ELEMENT_INFO, SLOT_INFO, SLOT_LV } from '../../../shared/data/elements';
import { elemMul, xpToNext } from '../../../shared/formulas';
import { TIER } from '../local';
import { goalNeed, trackedQuest } from './mapdata';
import { owned, type Tool } from '../../../shared/kit';
import { factsOf } from '../panels/spirit/calc';
import { fanOn, quickOn } from './handy';

export interface Guide {
  quest: QuestDef; /** 正在做的目标序号；全部达成时等于目标数 */ i: number; /** 这一步怎么做；没有要做的便为空 */ text: string;
  /** 交战时任务卡缩成一行，只留这几个字 */ war?: string;
  /** 所缺材料 */ need?: { id: string; n: number; have: number }[];
  /** 打开这些面板时直接停在对应条目 */ open?: Partial<Record<PanelId, unknown>>;
  /** 就近标记：符合条件的实体 */ seek?: (e: CEnt) => boolean; mark?: string;
  /** 正要采的原料：近处没有时向服务端打听最近一处 */ item?: string;
  /** 此界没有、得去别界取：指向星门 */ away?: string;
  /** 该拿在手上的种子，触屏的种子键照着摆 */ seed?: string;
  /** 固定的去处：灵师、巢穴、裂门、祭坛 */ go?: { kind: Poi['kind']; id?: string; label: string };
  /** 记得的一处地方，眼下看不见：走远了的田 */ spot?: { x: number; z: number; label: string };
}
type Part = Omit<Guide, 'quest' | 'i'> & { /** 嫌长时的短说法 */ tiny?: string; /** 已是一句完整的「先做某物……」，外层不再加料单 */ chain?: boolean };

// ───── 说法 ─────
/** 「怎么做」最多两行，约合这么多全角字；数字、字母、空格算半个 */
export const SPAN = 34, span = (s: string) => [...s].reduce((n, c) => n + (c.charCodeAt(0) < 0x250 ? 0.5 : 1), 0);
/** 从详到略给几种说法，取头一个放得下的 */
const fit = (...l: string[]) => l.find(s => span(s) <= SPAN) ?? l[l.length - 1];
const tk = (a: App) => a.settings.touch.value, nm = (id: string) => getItem(id)?.name ?? '';
/** 攻击键：一直按着 / 点一下 */
const hit = (a: App) => tk(a) ? '按住右下的攻击键' : '按住左键', tap = (a: App) => tk(a) ? '点攻击键' : '按左键';
/** 走近后的互动键：触屏上写着动作名，电脑上是 F */
export const use = (a: App, label: string, hold = false) => tk(a) ? `${hold ? '按住' : '点'}右下的「${label}」` : `${hold ? '按住' : '按'} F ${label}`;
const PANEL = { bag: ['Tab', '行囊'], craft: ['C', '制作'], build: ['B', '营造'], array: ['K', '灵阵'], tech: ['N', '科技'] } as const;
export const openIt = (a: App, p: keyof typeof PANEL) => { const [k, n] = PANEL[p]; const f = fanOn(a) ? '功能›' : ''; return !tk(a) ? `按 ${k} 打开${n}` : p === 'tech' ? f ? `点「${f}更多›${n}」` : `点「更多」里的「${n}」` : `点「${f}${n}」`; };
/** 幻技键：触屏上画的是那只灵兽化成的物件 */
const LOOKS: Record<ActiveSlot, string> = { weapon: '兵器', wing: '翅膀', relic: '法器', armor: '护甲' };
const castKey = (a: App, k: ActiveSlot) => tk(a) ? `点攻击键旁画着${LOOKS[k]}的圆键` : k === 'weapon' ? '按右键' : `按 ${SLOT_INFO[k].key} `;
const el = (e: Element) => ELEMENT_INFO[e].name;

/** 青岚界出生广场外的资源地，见 sim/systems/progress/nodes.ts 的 GROVES */
const GROUND: Record<string, string> = { clay: '泥塘', crystal: '晶坳', copperore: '矿坡', ironore: '矿坡', coal: '矿坡' };
const bagOf = (a: App) => a.store.realm.value?.bag ?? a.store.bag.value;
const count = (a: App, id: string) => bagOf(a).reduce((n, s) => n + (s?.id === id ? s.n : 0), 0);
const techs = (a: App) => a.store.progress.value.tech, here = (a: App) => a.store.info!.def;
const wild = (e: CEnt) => e.v.k === 'beast' && e.v.owner === undefined && !e.v.boss && e.v.faction !== 'player' && (e.v.data as { mode?: string } | undefined)?.mode === 'wild' && e.hpr > 0;
const near = (a: App, f: (e: CEnt) => boolean, r = 1e9): CEnt | undefined => { let b: CEnt | undefined, d0 = r; const m = a.store.me; for (const e of a.store.ents.values()) if (f(e)) { const d = Math.hypot(e.x - m.x, e.z - m.z); if (d < d0) { d0 = d; b = e; } } return b; };
const func = (e: CEnt) => e.v.k === 'bld' ? getBuilding(e.v.def ?? '')?.func : undefined;
/** 角色身上某类工具里最好的一件的名字；没有则为空。工具随身，对着什么自动用什么，不必叫人去拿 */
const tool = (a: App, t: Tool) => owned(a.store.profile.value?.kit, t)?.name ?? '';
/** 手里正拿着这件东西（快捷栏选中它） */
const holding = (a: App, id: string) => a.store.hotSel.value >= 0 && a.store.hot.value[a.store.hotSel.value] === id;
/** 「把种子拿在手里」：已在手里则为空 */
const take = (a: App, id: string) => { const k = a.store.hot.value.indexOf(id); return holding(a, id) ? '' : k < 0 && !quickOn(a) ? `${openIt(a, 'bag')}，${tk(a) ? `选中${nm(id)}点「播种」` : `双击${nm(id)}拿在手里`}，` : quickOn(a) ? `点「种子」键拿出${nm(id)}，` : tk(a) ? `点快捷栏里的${nm(id)}，` : `按数字键 ${k + 1} 拿出${nm(id)}，`; };

// ───── 去别处 ─────
/** 过星门去某一界；还没开通就说怎么开通 */
function goTo(a: App, id: string): Part {
  const w = getWorld(id)!; if (!a.store.progress.value.worlds.includes(id as never)) return unlock(a, id);
  return { text: `走到星门旁，${use(a, '踏入星门')}，前往${w.name}。`, tiny: `从星门去${w.name}。`, away: w.name };
}
/** 开通一界：条件任一组齐了即可，挑差得最少的那组（同样多则取前一组），说其中第一条 */
function unlock(a: App, id: string): Part {
  const s = a.store, p = s.progress.value, w = getWorld(id)!, caught = Object.values(s.codex.value.species).filter(c => c.caught > 0).length, given = (item: string) => p.offered[`${id}:${item}`] ?? 0;
  const met = (c: UnlockCond) => c.t === 'boss' ? !!p.bossKills[c.sp] : c.t === 'tech' ? p.tech.includes(c.id) : c.t === 'quest' ? s.quests.value.done.includes(c.id) : c.t === 'codex' ? caught >= c.n : c.t === 'offer' ? c.items.every(i => given(i.id) >= i.n) : false;
  const c = w.unlock.map(g => g.filter(x => !met(x))).sort((x, y) => x.length - y.length)[0]?.[0]; if (!c) return { text: `走到星门旁，${use(a, '踏入星门')}，看看${w.name}还差什么。`, go: { kind: 'gate', label: '星门' } };
  switch (c.t) {
    case 'boss': return boss(a, c.sp); case 'tech': return learn(a, c.id, 1); case 'extract': return extract(a, c.realm, c.tier); case 'codex': return codex(a, c.n - caught);
    case 'offer': return lack(a, c.items, 1, 1) ?? { text: `带上${c.items.map(i => `${nm(i.id)} ${i.n}`).join('、')}，去星门选「${w.name}」献上。`, go: { kind: 'gate', label: '星门' } };
    case 'cores': return { text: '每界的界主都守着一枚界核：把还没打过的界主逐个击败。' };
    case 'quest': { let q = getQuest(c.id)!; for (let r = q; r;) { if (!s.quests.value.done.includes(r.id)) q = r; r = getQuest(r.req?.[0] ?? '')!; if (!r || r.chapter === 'main' || s.quests.value.done.includes(r.id)) break; }
      const st = s.quests.value.active.find(x => x.id === q.id), n = getNpc(q.npc ?? ''); if (st) return { text: `${w.name}的门还没开：先做完「${q.name}」，在任务面板里追踪它。` }; return n && n.world !== here(a).id ? { ...goTo(a, n.world), text: `${w.name}的门还没开：从星门去${getWorld(n.world)?.name}找${n.name}，接下「${q.name}」。` } : { ...npcAt(q.npc!), text: `${w.name}的门还没开：找${n?.name}接下「${q.name}」，做完这一串。` }; }
    case 'resonance': { const has = (b?: { sp: string }) => { const d = getSpecies(b?.sp ?? ''); return d?.element === c.element || d?.element2 === c.element; }, own = s.beasts.value.filter(has).length, on = Object.values(s.presets.value[s.profile.value?.preset ?? 0] ?? {}).filter(u => has(s.beasts.value.find(b => b.uid === u))).length;
      if (own < c.count) return { ...capture(a, { t: 'capture', element: c.element, n: 1 }), text: `要 ${c.count} 只${el(c.element)}系灵兽一起上阵，还差 ${c.count - own} 只：先去结契。` };
      return on < c.count ? { text: `${openIt(a, 'array')}，让 ${c.count} 只${el(c.element)}系灵兽同时在阵上。` } : { text: `走到共鸣祭坛旁，${use(a, '共鸣叩界')}。`, go: { kind: 'altar', label: '共鸣祭坛' } }; }
  }
}
const npcAt = (id: string): Part => ({ text: '', seek: e => e.v.k === 'npc' && e.v.def === id, mark: getNpc(id)?.name, go: { kind: 'npc', id, label: getNpc(id)?.name ?? '' } });
/** 去见某人；back=事情办完，回去复命 */
function talk(a: App, id: string, back = false): Part {
  const n = getNpc(id)!; if (n.world !== here(a).id) { const p = goTo(a, n.world); return { ...p, text: p.away ? `${n.name}在${p.away}：走到星门旁，${use(a, '踏入星门')}。` : p.text }; }
  return { ...npcAt(id), text: `走到${n.name}跟前，${use(a, '交谈')}${back ? '，领取奖励' : ''}。` };
}

// ───── 材料 ─────
/** 「先做木板：……」→「先做木板（秘境钥要用）：……」，免得看不懂为什么忽然要做这个 */
const forWhat = (s: string, why: string) => { const t = s.replace(/^(先[做造][^：（]+)：/, `$1（${why}要用）：`); return why && span(t) <= SPAN ? t : s; };
/** 材料不足时的说法；足够则返回 null。times=要做几份；deep>0 表示在替半成品备料；lead=开头的「先做某物：」；why=这些料拿去做什么，只在替半成品备料时补一句 */
function lack(a: App, cost: { id: string; n: number }[], times = 1, deep = 0, lead = '', why = ''): Part | null {
  const miss = cost.map(c => ({ id: c.id, n: c.n * times, have: count(a, c.id) })).filter(c => c.have < c.n); if (!miss.length) return null;
  const m = miss[0], { chain, tiny, ...p } = fetch(a, m.id, m.n - m.have, deep), l = miss.map(c => `${nm(c.id)} ${c.n - c.have}`), one = `缺${l[0]}。`, short = tiny ?? p.text;
  return { ...p, chain: deep > 0, text: chain ? forWhat(p.text, why) : fit(...[l, l.slice(0, 2)].map(x => `${lead}缺${x.join('、')}。${p.text}`), `${lead}${one}${p.text}`, `${lead}${one}${short}`, one + short), need: [...miss, ...(p.need ?? [])].slice(0, 4) };
}
/** 某物此界必掉的资源点（碰运气才掉的不算） */
const surely = (a: App, id: string) => { const l = nodesOf(here(a), id); return l.length && getNode(l[0])!.drops.some(d => d.item === id && d.chance >= 0.9) ? l : []; };
const spot = (a: App, id: string): Pick<Part, 'seek' | 'mark' | 'item'> => { const l = nodesOf(here(a), id); return { item: id, mark: nm(id), seek: e => e.v.k === 'node' && l.includes(e.v.def ?? '') && (e.v.hpp ?? 1) > 0 }; };
/** 对着某种资源点怎么采：有一式真能伐木、采矿的幻技就用它，否则按攻击（自动换上工具，没有便徒手） */
function gather(a: App, item: string): Part {
  const w = here(a), d = getNode((surely(a, item)[0] ?? nodesOf(w, item)[0])!)!, at = spot(a, item), area = w.id === 'verdant' && GROUND[item] ? `广场外${GROUND[item]}的` : '', name = d.kind === 'tree' ? '树' : d.name, what = area + name;
  if (d.kind === 'fish') return { ...at, text: `走到${name}旁的岸边，${use(a, '捕捞', true)}。` };
  if ((d.kind === 'herb' || d.kind === 'bush') && d.hp <= 12) return { ...at, text: `走到${what}旁，${use(a, '采集', true)}。`, tiny: `找${name}，${use(a, '采集', true)}。` };
  const kind = d.kind === 'tree' ? 'chop' : 'mine', sk = a.store.loadout.value?.compiled.skills.weapon, tiny = `走近${name}，${hit(a)}。`;
  if (sk && (factsOf(sk).world[kind] ?? 0) > 1.5) return { ...at, text: `对着${what}${castKey(a, 'weapon')}，一招顶好几下。`, tiny: `对着${name}${castKey(a, 'weapon')}。` };
  return { ...at, tiny, text: `走近${what}，${hit(a)}。` };
}
/** 这一局在哪一界见过哪种设施：身在别界时提醒家里就有，不必非得重造 */
const homes = new Map<string, string>();
const noteHomes = (a: App) => { for (const e of a.store.ents.values()) { const f = func(e); if (f?.t === 'station') homes.set(f.kind, here(a).id); } };
/** 往下追几层为止，防配方与科技互相绕圈 */
const DEEP = 12;
/** 一样东西往哪儿取：此界采得到就去采；采不到看做不做得出（一路找到半成品缺的那样）；再看打不打得到、碰不碰得着、种不种得出、买不买得到；都不行就去别界 */
function fetch(a: App, id: string, n: number, deep = 0): Part {
  const w = here(a), p = a.store.progress.value, open = (x: string) => p.worlds.includes(x as never); if (surely(a, id).length) return gather(a, id);
  const can = RECIPES.some(r => r.out.id === id && (!r.tech || p.tech.includes(r.tech))); if (deep < DEEP && can) return { ...craft(a, id, n, deep + 1), chain: true };
  const odds = (x: string) => getSpecies(x)?.drops.find(d => d.item === id)?.chance ?? 0, drops = (x: typeof w) => x.spawns.map(s => s.sp).filter(x => odds(x) >= 0.25).sort((x, y) => odds(y) - odds(x)), sp = drops(w), sure = sp.length && odds(sp[0]) > .95 ? '就' : '，常';   // 容易掉的排前面
  if (sp.length) return { text: `打倒${sp.slice(0, 2).map(x => getSpecies(x)?.name).join('、')}${sure}会掉。`, tiny: `打${getSpecies(sp[0])?.name}会掉。`, seek: e => wild(e) && sp.includes(e.v.sp ?? ''), mark: nm(id) };
  /* 这里只是碰运气：别界有必得的就提一句 */ if (nodesOf(w, id).length) { const rich = n > 9 && WORLDS.find(x => x !== w && open(x.id) && nodesOf(x, id).some(k => getNode(k)!.drops.some(d => d.item === id && d.chance >= .9))), t = `采${getNode(nodesOf(w, id)[0])?.name}有几率得到`; return { ...gather(a, id), text: `${t}${rich ? `，${rich.name}更好采` : ''}。`, tiny: t + '。' }; }
  const crop = CROPS.find(c => c.out.id === id); if (crop && deep < DEEP) { const f = farm(a, n, crop.id, deep + 1); return { ...f, chain: true, text: fit(`${crop.name}要自己种。${f.text}`, f.text) }; }
  const lord = WORLDS.find(x => x.core === id && x.boss); if (lord) return boss(a, lord.boss!.sp);
  const far = WORLDS.find(x => open(x.id) && x !== w && (nodesOf(x, id).length || drops(x).length)); if (far) return { text: `${far.name}才有：走到星门旁，${use(a, '踏入星门')}。`, tiny: `从星门去${far.name}找。`, away: far.name };
  const shop = NPCS.filter(x => x.shop?.sell.some(s => s.id === id) && open(x.world)).sort((x, y) => +(y.world === w.id) - +(x.world === w.id))[0]; if (shop) return shop.world === w.id ? { ...npcAt(shop.id), text: `找${shop.name}买就行。` } : { text: `${getWorld(shop.world)?.name}的${shop.name}有卖：从星门过去。`, tiny: `找${shop.name}买。`, away: getWorld(shop.world)?.name };
  if (deep < DEEP && RECIPES.some(r => r.out.id === id)) return { ...craft(a, id, n, deep + 1), chain: true };
  const shut = WORLDS.find(x => nodesOf(x, id).length || drops(x).length); if (shut) return deep ? { text: `${shut.name}才有，那一界还没开通。` } : goTo(a, shut.id);
  return /^relic|^dragon|^mirage|^void|insight/.test(id) || getItem(id)?.cat === 'loot' ? { text: '去秘境里翻找容器，活着带出来才算。', go: { kind: 'rift', label: '秘境裂门' } } : { text: '留意宝箱、秘境与各界的商人。' };
}
function craft(a: App, item: string, n = 1, deep = 0): Part {
  const done = techs(a), l = RECIPES.filter(r => r.out.id === item && (!r.tech || done.includes(r.tech))), r = l.find(x => x.station === 'hand') ?? l[0], name = nm(item), lead = deep ? `先做${name}：` : ''; if (!r) { const lock = RECIPES.find(x => x.out.id === item)?.tech; return lock ? learn(a, lock, deep + 1) : { text: '' }; } const times = Math.max(1, Math.ceil(n / r.out.n));
  if (r.station === 'hand') return lack(a, r.in, times, deep, lead, name) ?? { text: `${lead}材料齐了，${openIt(a, 'craft')}，选「${name}」开做。`, open: { craft: { recipe: r.id } } };
  const isAt = (e: CEnt) => { const f = func(e); return f?.t === 'station' && f.kind === r.station; }, at = near(a, isAt), d = at?.v.data as { out?: { id: string }[]; queue?: unknown[]; on?: boolean } | undefined;
  if (!at) { const of = (x: typeof BUILDINGS[number]) => x.func.t === 'station' && x.func.kind === r.station, b = BUILDINGS.filter(x => of(x) && (!x.tech || done.includes(x.tech))).sort((x, y) => x.cost.length - y.cost.length)[0] ?? BUILDINGS.find(of), home = getWorld(homes.get(r.station) ?? ''); if (b && home && home !== here(a)) return { text: `${b.name}在${home.name}：从星门回去做，或在这里再造一座。`, tiny: `回${home.name}用${b.name}。`, chain: deep > 0, away: home.name }; return b ? build(a, b.id, deep + 1) : { text: '' }; }
  const def = getBuilding(at.v.def ?? ''), bn = def?.name ?? '工坊', on = { seek: (e: CEnt) => e.id === at.id, mark: bn };
  if (d?.out?.some(o => o.id === item)) return { ...on, text: `${name}做好了：走近${bn}，${use(a, '领取成品')}。` };
  if (d?.queue?.length) return { ...on, text: `${bn}正在做${name}，等一会儿，做好了走近领取。` };
  const miss = lack(a, r.in, times, deep, lead, name); if (miss) return miss; if (def?.power && def.power > 0 && !d?.on) return { ...on, text: `${bn}没通电，开不了工：在它旁边造一架风轮机。`, open: { build: { focus: 'windmill' } } };
  return { ...on, text: `${lead}走近${bn}，${use(a, '使用')}，选「${name}」开做。`, open: { craft: { recipe: r.id } } };
}
/** 参悟某门科技；前置未通则先指前置。deep>0 时开头点明先研究哪一门 */
function learn(a: App, id: string, deep = 0): Part {
  const t = getTech(id), have = a.store.profile.value?.insight ?? 0; if (!t) return { text: '' }; const pre = t.req.find(x => !techs(a).includes(x)); if (pre && deep < DEEP) return learn(a, pre, deep + 1);
  const open = { tech: { focus: id } }, lead = deep ? `先研究「${t.name}」：` : '', miss = lack(a, t.cost, 1, deep, lead, '研究'); if (miss) return { ...miss, open: { ...miss.open, ...open } };
  return { open, chain: deep > 0, text: have < t.insight ? `${lead}悟性还差 ${t.insight - have} 点，结契新灵兽、完成任务会涨。` : `${lead}${openIt(a, 'tech')}，选「${t.name}」。` };
}
function build(a: App, id: string, deep = 0): Part {
  const b = getBuilding(id)!, lead = deep ? `先造${b.name}：` : ''; if (b.tech && !techs(a).includes(b.tech)) return learn(a, b.tech, deep + 1); if (a.ctl.hud.build.value?.def === id) return { text: `对准平整的空地，虚影变青就${tk(a) ? '点「放置」' : '按左键放下'}。` };
  const open = { build: { focus: id } }, miss = lack(a, b.cost, 1, deep, lead, b.name); if (miss) return { ...miss, open: { ...open, ...miss.open } };
  return { open, chain: deep > 0, text: fit(...['材料齐了，', ''].map(x => `${lead}${x}${openIt(a, 'build')}选「${b.name}」，对准空地${tk(a) ? '点「放置」' : '按左键'}。`)) };
}

// ───── 灵兽 ─────
function capture(a: App, g: QuestGoal & { t: 'capture' }): Part {
  const s = a.store, lv = s.profile.value?.lv ?? 1, t = tk(a); if (!bagOf(a).some(x => x && getItem(x.id)?.talisman)) { const c = craft(a, 'talisman1', 1, 1); return { ...c, text: c.text.replace('先做结契符：', '契符用完了：') }; }
  const fits = (sp: string) => { const d = getSpecies(sp); return !!d && !d.boss && (!g.sp || sp === g.sp) && (!g.element || d.element === g.element || d.element2 === g.element); }, seek = (e: CEnt) => wild(e) && (e.v.lv ?? 1) <= lv + 3 && fits(e.v.sp ?? '');
  const weak = near(a, e => seek(e) && e.hpr < 0.4, 16), hurt = near(a, e => seek(e) && e.hpr < 0.98, 16);
  if (weak) return { text: `就是现在！${t ? '点攻击键旁带百分数的圆键' : '轻点 T '}投出契符，血越少越容易成。`, war: t ? '点带百分数的圆键投契符' : '轻点 T 投契符', seek: e => e.id === weak.id, mark: '投契符' };
  if (hurt) return { text: '接着打，血剩三成左右就能投契符；别打死，死了没法结契。', war: '打到剩三成血，别打死', seek: e => e.id === hurt.id, mark: '' };
  const at = (w: ReturnType<typeof here>) => w.spawns.filter(x => fits(x.sp)), l = at(here(a)), who = g.sp ? getSpecies(g.sp)?.name : g.element ? `${el(g.element)}系野生灵兽` : '野生灵兽';
  if (!l.length) { const far = WORLDS.find(w => s.progress.value.worlds.includes(w.id as never) && at(w).length); if (far) return { ...goTo(a, far.id), text: `${who}这一界没有：从星门去${far.name}找。` }; }
  const night = (g.sp || g.element) && l.length > 0 && l.every(x => x.time === 'night') ? '（夜里才出来）' : '', bold = (e: CEnt) => seek(e) && getSpecies(e.v.sp ?? '')?.temper !== 'timid', first = !s.beasts.value.length && !!near(a, bold, 70);   // 胆小的一打就跑，头一回结契先指一只肯留下来打的
  return { text: fit(`走近${who}${night}，${hit(a)}，打到血剩三成左右。`, `走近${who}${night}，${hit(a)}打到剩三成血。`), war: '打到剩三成血，别打死', seek: first ? bold : seek, mark: g.sp ? who : '灵兽' };
}
const RUNE: Partial<Record<LoadoutSlot, string>> = { r1: '兵遁之间的纹', r2: '遁器之间的纹', r3: '器甲之间的纹', r4: '甲兵之间的纹', core: '坐骑', f1: '随行', f2: '第二个随行' };
const seatOf = (k: LoadoutSlot) => RUNE[k] ?? SLOT_INFO[k].name;
const lineup = (a: App) => a.store.presets.value[a.store.profile.value?.preset ?? 0] ?? {};
const ultKey = (a: App) => tk(a) ? '点右下发光的圆键' : '按 V ', rideKey = (a: App) => tk(a) ? '点骑乘键' : '按 H ';
function level(a: App, lv: number): Part { const p = a.store.profile.value; return { text: `打野兽、结契、采集、制作都涨修为${p && p.lv < lv ? `，本级还差 ${Math.max(0, Math.ceil(xpToNext(p.lv) - p.xp))} 点` : ''}。` }; }
function equip(a: App, slot: LoadoutSlot): Part {
  const s = a.store, used = new Set(Object.values(s.presets.value[s.profile.value?.preset ?? 0] ?? {})), t = tk(a);
  if (s.loadout.value && !s.loadout.value.slots.includes(slot)) { const x = TECHS.find(x => x.unlock?.slot?.includes(slot)); if (x) return learn(a, x.id, 1); const lv = SLOT_LV[slot] ?? 1; return { text: `${lv} 级才有这个位：${level(a, lv).text}` }; }
  if (!s.beasts.value.length) return capture(a, { t: 'capture', n: 1 });
  const free = s.beasts.value.some(b => !used.has(b.uid)), seat = seatOf(slot);
  return { open: { array: { slot } }, text: free ? `${openIt(a, 'array')}，点「${seat}」位，再从${t ? '' : '左边'}名册里挑一只放入。` : `${openIt(a, 'array')}，点「${seat}」位，从别的位挪一只过来。` };
}
function cast(a: App, g: QuestGoal & { t: 'cast' }): Part {
  const s = a.store, lo = s.loadout.value?.compiled, v = s.vit.value, t = tk(a), k = g.key as ActiveSlot;
  if (g.key === 'ult') { const line = lineup(a), seat = ACTIVE_SLOTS.filter(k => line[k]).length < 2 && ACTIVE_SLOTS.filter(k => !line[k] && s.loadout.value?.slots.includes(k)).sort((x, y) => (SLOT_LV[x] ?? 99) - (SLOT_LV[y] ?? 99))[0];   // 兵、甲、遁、器里至少要有两只
    if (seat) return equip(a, seat); const p = Math.min(100, Math.floor(v?.ult ?? 0)); return { text: p < 100 ? `和野兽交手攒满真气（现在 ${p}%），满了${ultKey(a)}变身。` : `真气满了：${ultKey(a)}变身。` }; }
  if (g.key === 'combo') return lo?.combo ? { text: `${t ? '点画着闪电的圆键' : '按 Z '}施放「${lo.combo.name}」；没看到就等灵力恢复。` } : resonance(a);
  if (!ACTIVE_SLOTS.includes(k)) return { text: '' }; const sk = lo?.skills[k]; return sk ? { text: `${castKey(a, k)}施放「${sk.name}」，对着哪儿放都算。` } : equip(a, k);
}
const WEAR: Record<WearSlot, [noun: string, put: string]> = { hand: ['兵器', '拿上'], head: ['帽冠', '戴上'], body: ['衣袍', '穿上'], feet: ['鞋履', '穿上'], wrist: ['护腕', '戴上'] };
/** 自己的装备：行囊里有合用的就换上；没有就打一件，兵器先照手里那种打，免得忽然换了打法 */
function wear(a: App, slot: WearSlot, tier = 0): Part {
  const [noun, put] = WEAR[slot], lv = a.store.profile.value?.lv ?? 1, of = (id: string) => { const w = getItem(id)?.wear; return w && w.slot === slot && w.tier >= tier ? w : undefined; }, own = bagOf(a).find(x => x && (of(x.id)?.lv ?? 999) <= lv);
  if (own) return { text: `${openIt(a, 'bag')}，选中「${nm(own.id)}」${put}。`, open: { bag: { item: own.id } } };
  const now = getItem((a.store.profile.value as { wear?: Wear } | null)?.wear?.[slot] ?? '')?.wear?.weapon, l = RECIPES.flatMap(r => { const w = of(r.out.id); return w ? [{ id: r.out.id, w }] : []; }).sort((x, y) => x.w.tier - y.w.tier || +(y.w.weapon === now) - +(x.w.weapon === now)), d = l[0];
  if (!d) return { text: `找铸师买一件${noun}${put}，秘境和宝箱里也捡得到。` }; return d.w.lv > lv ? { text: `${d.w.lv} 级才用得了：${level(a, d.w.lv).text}` } : craft(a, d.id);
}
const ride = (a: App): Part => lineup(a).core ? { text: `${rideKey(a)}骑上去，往前走一程；想下来再按一次。` } : equip(a, 'core');
/** 变身、骑乘、装备头一次能用时各说一句，由特殊提示（tips.tsx）来亮 */
export const firsts = {
  ult: (a: App) => `真气满了：${ultKey(a)}变身，基础 ${MORPH.sec} 秒，打中敌人还能续时。`,
  ride: (a: App) => `有坐骑了：${rideKey(a)}骑上去赶路，不费体力；一出招就会自己下来。`,
  wear: (a: App) => `得了件更好的装备：${openIt(a, 'bag')}，选中它换上，灵阵不用重摆。`,
};
/** 行囊里有没有穿得上、又比身上那件新的装备 */
export const finer = (a: App) => { const on = (a.store.profile.value as { wear?: Wear } | null)?.wear, lv = a.store.profile.value?.lv ?? 1; return a.store.bag.value.some(x => { const w = getItem(x?.id ?? '')?.wear; return !!w && w.lv <= lv && w.tier > (getItem(on?.[w.slot] ?? '')?.wear?.tier ?? -1); }); };
const foes = (a: App, sp?: string) => (e: CEnt) => wild(e) && (sp ? e.v.sp === sp : (e.v.lv ?? 1) <= (a.store.profile.value?.lv ?? 1) + 3);
const kill = (a: App, sp: string | undefined, left: number): Part => ({ text: `走近${sp ? getSpecies(sp)?.name : '野生灵兽'}，${hit(a)}打倒它；血少了就退开吃点东西。`, war: `再打倒 ${left} 只`, seek: foes(a, sp), mark: '灵兽' });
function boss(a: App, sp: string): Part {
  const w = WORLDS.find(x => x.boss?.sp === sp), d = getSpecies(sp), s = a.store, m = s.me, my = s.profile.value?.lv ?? 1; if (!w || !d) return { text: '' }; if (w.id !== here(a).id) return goTo(a, w.id);
  const fear = (Object.keys(ELEMENT_INFO) as Element[]).filter(e => elemMul(e, d.element, d.element2) > 1.3).slice(0, 3).map(el).join('、'), p = s.info!.terrain.pois.find(p => p.kind === 'boss'), close = !!p && Math.hypot(p.x - m.x, p.z - m.z) < 60, lv = w.boss!.lv, go = { kind: 'boss' as const, label: d.name };
  return { go, war: `红圈亮了就闪开${fear ? `　怕${fear}` : ''}`, text: close ? `地上亮红圈就闪开，等它收招再打。${fear ? `它怕${fear}。` : ''}` : `跟着箭头去它的巢穴。它 ${lv} 级，怕${fear}${my < lv - 2 ? `；你才 ${my} 级，先练练更稳` : ''}。` };
}

// ───── 种田 ─────
type Soil = { g?: number; w?: number };
const soil = (e: CEnt) => (e.v.data ?? {}) as Soil, grown = (e: CEnt) => (soil(e).g ?? 0) >= 1;
/** 手头的种子里该用哪一样：不指定作物时，够种一垄的优先，其次看是否已在快捷栏、长得快不快 */
function seedOf(a: App, only?: string[]) { const hot = a.store.hot.value, sum = new Map<string, number>(); for (const x of bagOf(a)) if (x && getItem(x.id)?.use === 'plant') sum.set(x.id, (sum.get(x.id) ?? 0) + x.n); return [...sum].map(([id, n]) => ({ id, n, crop: CROPS.find(c => c.seed === id) })).filter(x => !only || only.includes(x.crop?.id ?? '')).map(x => ({ ...x, w: Math.min(x.n, 4) * 10 + (hot.includes(x.id) ? 9 : 0) + Math.min(x.n, 9) / 10 - (x.crop?.grow ?? 400) / 60 })).sort((x, y) => y.w - x.w)[0]; }
/** 种下的地块：等它长熟的几分钟里走远了，田就看不见了，仍叫人回去收，不从头教翻地 */
const beds = new Map<string, { x: number; z: number; def: string; key: string; at: string; ripe: number; dry: boolean }>();
function noteBeds(a: App) {
  const s = a.store, m = s.me, key = s.info!.key; for (const [id, b] of beds) if (b.key === key && Math.hypot(b.x - m.x, b.z - m.z) < 60 && !s.ents.get(+id.split('|')[1])?.v.def) beds.delete(id);
  for (const e of s.ents.values()) if (e.v.k === 'plot' && e.v.def) beds.set(key + '|' + e.id, { x: e.x, z: e.z, def: e.v.def, key, at: here(a).name, ripe: performance.now() + (1 - (soil(e).g ?? 0)) * (getCrop(e.v.def)?.grow ?? 300) * 1000, dry: !grown(e) && (soil(e).w ?? 0) < .25 });
}
/** 别处种着的够不够 n 块：够就说回去 */
function recall(a: App, n: number, ok?: string[]): Part | null {
  const m = a.store.me, key = a.store.info!.key, d = (b: { x: number; z: number }) => Math.hypot(b.x - m.x, b.z - m.z), l = [...beds.values()].filter(b => (!ok || ok.includes(b.def)) && (b.key !== key || d(b) >= 60)), near = l.filter(b => b.key === key).sort((x, y) => d(x) - d(y)); if (l.length < n) return null;
  const b = near[0] ?? l[0]; if (b.key !== key) return { text: `地里种下的在${b.at}：等熟了，从星门回去收。`, away: b.at }; const left = Math.ceil((b.ripe - performance.now()) / 60000);
  return { spot: { x: b.x, z: b.z, label: '田地' }, text: b.dry ? '地里种下的还缺水：顺着箭头回去浇一浇。' : left > 0 ? `已经种下了，约 ${left} 分钟后熟：到时顺着箭头回去收。` : '地里种下的该熟了：顺着箭头回去收。' };
}
/** 从开垦到收割，一步一句：翻地 → 播种 → 浇水 → 等 → 收。只数够不够收，不挑种什么；指定作物的任务才点名 */
function farm(a: App, n: number, crop?: string, deep = 0): Part {
  const s = a.store, hoe = tool(a, 'hoe'), can = tool(a, 'can'), kin = crop ? CROPS.filter(c => c.mutate?.some(m => m.into === crop)) : [], ok = crop ? [crop, ...kin.map(c => c.id)] : undefined, seed = seedOf(a, crop ? [crop] : undefined) ?? seedOf(a, ok), called = crop && seed ? nm(seed.id) : '种子';
  const plots = [...s.ents.values()].filter(e => e.v.k === 'plot' && Math.hypot(e.x - s.me.x, e.z - s.me.z) < 60), sown = plots.filter(e => e.v.def && (!ok || ok.includes(e.v.def))), empty = plots.filter(e => !e.v.def).length, dry = sown.some(e => !grown(e) && (soil(e).w ?? 0) < 0.25);
  if (sown.some(grown)) return { text: `熟了，发光的就是：走近${use(a, '收割', true)}，一块块收过去。`, seek: e => sown.includes(e) && grown(e), mark: '收割' };
  const want = Math.min(8, Math.max(1, Math.ceil(n / Math.max(1, getCrop(crop ?? seed?.crop?.id ?? '')?.out.n[0] ?? 2)))), any = crop ? '' : '，哪种种子都行', back = sown.length < want && recall(a, want - sown.length, ok); if (back) return back;
  if (sown.length < want && seed) {
    const get = take(a, seed.id), open = s.hot.value.includes(seed.id) || quickOn(a) ? undefined : { bag: { item: seed.id } }, soft = here(a).id === 'verdant' ? '草地' : '软土';
    if (empty) return { seek: e => e.v.k === 'plot' && !e.v.def, mark: '播种', open, seed: seed.id, text: `${get}对着翻好的地${tap(a)}播下${any}。` };
    if (!hoe) return { ...craft(a, 'hoe1', 1, deep + 1), chain: true };
    /* 选着种子对着空地按攻击：头一下翻地，再一下播种 */ if (tillBlock(s.info!.terrain, s.me.x, s.me.z)) return { text: `脚下的地太硬翻不动：先走到旁边的${soft}上，再选种子翻地。` };
    return { open, seed: seed.id, text: fit(`${get}对着${soft}${tap(a)}翻地，再按就播种，${sown.length ? '再种' : '种'} ${want - sown.length} 块就够。`, `${get}对着${soft}${tap(a)}翻地，再按就播种。`) };
  }
  if (!sown.length) {   // 一粒种子也没有
    if (!crop) return { ...spot(a, 'fiber'), text: `种子用完了：走到草丛旁，${use(a, '采集', true)}，常能翻出种子。`, mark: '草丛' };
    const base = kin[0] ?? getCrop(crop)!, grain = nodesOf(here(a), base.seed)[0]; return grain ? { ...spot(a, base.seed), text: `缺${nm(base.seed)}：采${getNode(grain)?.name}有几率得到。`, mark: getNode(grain)?.name } : { ...fetch(a, base.seed, 1, deep + 1), text: `缺${nm(base.seed)}：留意商人与宝箱。` };
  }
  if (dry) return can ? { text: `对着苗${tap(a)}浇水，浇透了才会长。`, seek: e => sown.includes(e) && !grown(e) && (soil(e).w ?? 0) < 0.25, mark: '浇水' } : { ...craft(a, 'can1', 1, deep + 1), chain: true };
  const m = crop && !sown.some(e => e.v.def === crop) ? kin.flatMap(c => c.mutate!.filter(m => m.into === crop).map(m => ({ m, c })))[0] : undefined; if (m) return { text: `长熟前对着${m.c.name}放几次${el(m.m.element)}系幻技，收获时就可能变成${getCrop(crop!)?.name}。`, seek: e => sown.includes(e), mark: m.c.name };
  const left = Math.min(...sown.map(e => (1 - (soil(e).g ?? 0)) * (getCrop(e.v.def ?? '')?.grow ?? 300))); return { text: `浇好了，等它长熟就行（约 ${left < 50 ? '1 分钟内' : Math.ceil(left / 60) + ' 分钟'}）。熟了会发光，走近就能收。` };
}
function station(a: App): Part {
  const s = a.store, lo = new Set(s.presets.value.flatMap(l => Object.values(l))), free = s.beasts.value.some(b => !lo.has(b.uid) && !b.at.startsWith('bld:')), at = near(a, e => func(e)?.t === 'pillar' && !(e.v.data as { sp?: string } | undefined)?.sp); if (!at) return build(a, 'pillar', 1);
  return free ? { text: `走近灵枢柱，${use(a, '驻入灵兽')}，挑一只没上阵的。`, seek: e => e.id === at.id, mark: '灵枢柱' } : { ...capture(a, { t: 'capture', n: 1 }), text: '灵兽都在阵上，没有空闲的：再去野外结契一只，好让它来驻守。' };
}

// ───── 组合与见识 ─────
/** 眼下阵上能打出哪些元素：按键在前，随行在后 */
function arms(a: App) { const s = a.store, lo = s.loadout.value?.compiled, by = new Map(s.beasts.value.map(b => [b.uid, b])), line = s.presets.value[s.profile.value?.preset ?? 0] ?? {}, out: { e: Element; slot: LoadoutSlot }[] = []; for (const k of ACTIVE_SLOTS) { const e = lo?.skills[k]?.element; if (e) out.push({ e, slot: k }); } for (const k of ['f1', 'f2'] as const) { const d = getSpecies(by.get(line[k] ?? '')?.sp ?? ''); if (d) out.push({ e: d.element, slot: k }); } return out; }
function reaction(a: App, id?: string): Part {
  const r = id ? getReaction(id) : undefined, l = arms(a), has = new Set(l.map(x => x.e));
  if (r) { const miss = r.pair.filter(e => !has.has(e)), own = miss.length && a.store.beasts.value.some(b => { const d = getSpecies(b.sp); return d?.element === miss[0] || d?.element2 === miss[0]; }); if (miss.length) return own ? { text: `「${r.name}」要${el(r.pair[0])}和${el(r.pair[1])}：${openIt(a, 'array')}，换一只${el(miss[0])}系灵兽上阵。` } : { ...capture(a, { t: 'capture', element: miss[0], n: 1 }), text: `「${r.name}」要${el(r.pair[0])}和${el(r.pair[1])}，还没有${el(miss[0])}系灵兽：先去结契一只。` };
    return { text: `先用${el(r.pair[0])}系、再用${el(r.pair[1])}系幻技打中同一个目标，就会触发「${r.name}」。`, seek: foes(a), mark: '灵兽' }; }
  if (has.size < 2) return { text: `要两种元素：${openIt(a, 'array')}，再放一只不同元素的灵兽上阵。`, open: { array: {} } };
  const [x, y] = [l[0], l.find(z => z.e !== l[0].e)!]; return { text: `先用${el(x.e)}系、再用${el(y.e)}系打中同一只野兽，两种元素相撞就算一次。`, seek: foes(a), mark: '灵兽' };
}
function resonance(a: App, id?: string): Part {
  const s = a.store, r = id ? getResonance(id) : undefined, line = new Set(Object.values(s.presets.value[s.profile.value?.preset ?? 0] ?? {})), open = { array: {} };
  if (r?.need.species) { const own = new Set(s.beasts.value.map(b => b.sp)), miss = r.need.species.find(x => !own.has(x)), names = r.need.species.map(x => getSpecies(x)?.name).join('、'); return miss ? { ...capture(a, { t: 'capture', sp: miss, n: 1 }), text: `「${r.name}」要${names}同时上阵，还缺${getSpecies(miss)?.name}。` } : { open, text: `${openIt(a, 'array')}，让${names}同时上阵。` }; }
  const by = new Map<Element, number>(); for (const b of s.beasts.value) { const e = getSpecies(b.sp)?.element; if (e) by.set(e, (by.get(e) ?? 0) + 1); } const got = new Set(s.codex.value.resonances), twin = [...by].filter(([e, n]) => n > 1 && !got.has(`el_${e}_2`)).sort((x, y) => y[1] - x[1])[0]?.[0];
  if (twin) return { open, text: `${openIt(a, 'array')}，让两只${el(twin)}系灵兽同时上阵，共鸣就会激活。` };
  const mine = s.beasts.value.find(b => line.has(b.uid)) ?? s.beasts.value[0], e = [...by.keys()].find(e => !got.has(`el_${e}_2`)) ?? getSpecies(mine?.sp ?? '')?.element; return e ? { ...capture(a, { t: 'capture', element: e, n: 1 }), text: `两只同元素的灵兽一起上阵就会激活：再结契一只${el(e)}系的。` } : capture(a, { t: 'capture', n: 1 });
}
function extract(a: App, realm?: RealmId, tier = 1): Part {
  const have = count(a, 'realmkey'); if (have < tier) return lack(a, [{ id: 'realmkey', n: tier }], 1, 0) ?? { text: '' };
  return { go: { kind: 'rift', label: '秘境裂门' }, text: fit(`走到秘境裂门，${use(a, '窥探秘境')}，选${realm ? `「${getWorld(realm)?.name}」` : ''}${tier > 1 ? ` ${TIER[tier]} 阶以上` : '一处'}，活着撤离。`, `去秘境裂门进「${getWorld(realm ?? 'tomb')?.name}」${TIER[tier]} 阶以上，活着撤离。`) };
}
const codex = (a: App, left: number): Part => ({ ...capture(a, { t: 'capture', n: 1 }), text: `再结契 ${left} 种没收录过的灵兽；换个地方、换个时辰，遇到的就不一样。`, seek: e => wild(e) && !(a.store.codex.value.species[e.v.sp ?? '']?.caught > 0), mark: '没收录过' });
function breed(a: App): Part {
  const at = near(a, e => func(e)?.t === 'nest'), egg = (at?.v.data as { egg?: { left: number } } | undefined)?.egg; if (!at) return build(a, 'nest', 1); const on = { seek: (e: CEnt) => e.id === at.id, mark: '育灵巢' };
  return egg ? { ...on, text: egg.left > 0 ? `灵蛋还要 ${Math.ceil(egg.left / 60)} 分钟孵化，好了走近育灵巢迎接它。` : `灵蛋要破壳了：走近育灵巢，${use(a, '迎接破壳')}。` } : { ...on, text: `走近育灵巢，${use(a, '繁育')}，放入同族或同元素的一雌一雄。` };
}
function part(a: App, g: QuestGoal, v: number): Part {
  switch (g.t) {
    case 'gather': return fetch(a, g.item, g.n - v); case 'have': { const n = g.n - count(a, g.item); return n > 0 ? { ...fetch(a, g.item, n), need: [{ id: g.item, n: g.n, have: count(a, g.item) }] } : { text: '' }; }
    case 'craft': return craft(a, g.item, g.n - v); case 'build': return build(a, g.bld); case 'capture': return capture(a, g); case 'equip': return equip(a, g.slot); case 'station': return station(a); case 'harvest': return farm(a, g.n - v, g.crop);
    case 'cast': return cast(a, g); case 'kill': return kill(a, g.sp, g.n - v); case 'tech': return learn(a, g.id); case 'level': return level(a, g.lv); case 'boss': return boss(a, g.sp); case 'visit': return goTo(a, g.world); case 'talk': return talk(a, g.npc);
    case 'reaction': return reaction(a, g.id); case 'resonance': return resonance(a, g.id); case 'extract': return extract(a, g.realm, g.tier); case 'codex': return codex(a, g.n - v); case 'breed': return breed(a); case 'wear': return wear(a, g.slot, g.tier); case 'ride': return ride(a);
  }
}
/** 除了正要采的那样，这件事还缺哪些原料：没采够的其他目标，与材料单上缺的 */
const rest = (a: App, g: Guide, prog: readonly number[]) => [...g.quest.goals.flatMap((x, k) => x.g.t === 'gather' && (prog[k] ?? 0) < goalNeed(x.g) ? [x.g.item] : []), ...(g.need ?? []).map(n => n.id)].filter(id => id !== g.item);
let memo: { at: number; key?: string; g: Guide | null } = { at: -1, g: null };
/** 当前指引；没有追踪任务或身在秘境时为 null。0.25 秒内复用同一结果，进度一变立刻重算，免得目标打了勾还在说它 */
export function guideOf(a: App): Guide | null {
  if (a.trial) return null;
  const now = performance.now(), st = trackedQuest(a.store), key = st && `${st.id}:${st.prog}:${st.done}`; if (now - memo.at < 250 && key === memo.key) return memo.g; const q = st && getQuest(st.id); let g: Guide | null = null;
  if (q && st && a.store.info && !a.store.realm.value) {
    noteHomes(a); noteBeds(a);
    const k = q.goals.findIndex((x, k) => (st.prog[k] ?? 0) < goalNeed(x.g)), i = st.done || k < 0 ? q.goals.length : k; g = { quest: q, i, text: '' };
    if (i < q.goals.length) Object.assign(g, part(a, q.goals[i].g, st.prog[i] ?? 0)); else if (q.npc) Object.assign(g, talk(a, q.npc, true));
  }
  const ids = g?.item ? nodesOf(a.store.info!.def, g.item) : []; a.store.want = g?.item ? { item: g.item, ids, also: [...new Set(rest(a, g, st!.prog).flatMap(id => surely(a, id)))].filter(id => !ids.includes(id)) } : null; memo = { at: now, key, g }; return g;
}
/** 换存档或离开时作废 */
export const resetGuide = () => { memo = { at: -1, g: null }; stick = 0; asked = { key: '', at: -1e9, x: 0, z: 0 }; told = null; homes.clear(); beds.clear(); };
let stick = 0;
/** 指引标记落在哪个实体上：取最近者，略有粘性以免在两棵树之间跳动 */
export function guideMark(a: App): { e: CEnt; label: string } | null {
  const g = guideOf(a); if (!g?.seek) { stick = 0; return null; } const m = a.store.me, dist = (e: CEnt) => Math.hypot(e.x - m.x, e.z - m.z), old = a.store.ents.get(stick), b = near(a, g.seek, g.item ? 180 : 90); if (!b) { stick = 0; return null; }
  const e = old && g.seek(old) && dist(old) < dist(b) + 5 ? old : b; stick = e.id; return { e, label: g.mark ?? '' };
}
/** 向服务端打听：客户端只看得到百来米内的资源点，更远的、或近处采尽了哪处先长好，由它来答。六秒一问；换了目标、走出五十米则立刻重问 */
let asked = { key: '', at: -1e9, x: 0, z: 0 }, told: { x: number; z: number; until: number } | null = null; const heard = new WeakSet<object>();
function ask(a: App, item: string): typeof told {
  const s = a.store, key = s.info!.key + ':' + item, now = performance.now(); if (!heard.has(s)) { heard.add(s); s.on('seek', m => { if (asked.key === s.info?.key + ':' + m.item) told = m.def ? { x: m.x!, z: m.z!, until: m.wait ? performance.now() + m.wait * 1000 : 0 } : null; }); s.on('world', () => { asked = { key: '', at: -1e9, x: 0, z: 0 }; told = null; }); }
  const m = s.me; if (asked.key !== key) told = null;
  if (now - asked.at > (asked.key === key && Math.hypot(m.x - asked.x, m.z - asked.z) < 50 ? 6000 : 500)) { asked = { key, at: now, x: m.x, z: m.z }; a.send({ c: 'seek', item }); } return told;
}
export interface GuideAim { x: number; z: number; label: string; /** 就在眼前时是哪个实体 */ e?: CEnt; /** 还要几秒才长好 */ wait?: number }
/** 眼下该往哪儿去：近处的实体；近处没有（或要走七十米开外）就听服务端的——也许脚边那处转眼就长好；此界没有则是星门 */
export function guideAim(a: App): GuideAim | null {
  const g = guideOf(a), n = guideMark(a), here = n && { x: n.e.x, z: n.e.z, label: n.label, e: n.e }; if (here && !(g?.item && Math.hypot(here.x - a.store.me.x, here.z - a.store.me.z) > 70)) return here; if (!g) return null; if (g.spot) return g.spot;
  const go = g.away ? { kind: 'gate' as const, id: undefined, label: `去${g.away}` } : g.go; if (go) { const m = a.store.me, p = a.store.info!.terrain.pois.filter(p => p.kind === go.kind && (!go.id || p.id === go.id)).sort((x, y) => Math.hypot(x.x - m.x, x.z - m.z) - Math.hypot(y.x - m.x, y.z - m.z))[0]; return p ? { x: p.x, z: p.z, label: go.label } : null; }
  const t = g.item ? ask(a, g.item) : null; if (!t || (here && Math.hypot(t.x - here.x, t.z - here.z) < 1)) return here; const left = Math.ceil((t.until - performance.now()) / 1000); return { x: t.x, z: t.z, label: g.mark ?? '', ...(left > 0 ? { wait: left } : {}) };
}
/** 指路的说法：「灵晶 东北 63 米」 */
export const aimText = (a: App, t: GuideAim, dir: string) => `${t.label ? t.label + '　' : ''}${dir} ${Math.round(Math.hypot(t.x - a.store.me.x, t.z - a.store.me.z))} 米${t.wait ? `（约 ${t.wait} 秒后长好）` : ''}`;
/** 打开面板时应停在哪一项 */
export const guideOpen = (a: App, id: PanelId): unknown => guideOf(a)?.open?.[id];
