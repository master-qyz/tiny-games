/**
 * 开局指引：把主线目标翻译成「此刻该做什么」。
 * 按当前目标、行囊、快捷栏与周围实体推出一句话、所缺材料、面板该停在哪一项，以及该往哪儿去（HUD、小地图、大地图都据此指路）。
 * 逐句的说法只覆盖主线前段，之后的任务用任务自带的提示；所缺材料与指路则对追踪中的任何任务、任何一界都有效。
 */
import type { App } from '../../app';
import type { PanelId } from '../../contract';
import type { CEnt } from '../../state';
import type { BuildingDef, LoadoutSlot, QuestDef, QuestGoal } from '../../../shared/types';
import { BUILDINGS, CROPS, getBuilding, getItem, getNode, getQuest, getSpecies, getTech, nodesOf, QUESTS, RECIPES, WORLDS } from '../../../shared/data';
import { SLOT_INFO } from '../../../shared/data/elements';
import { xpToNext } from '../../../shared/formulas';
import { isNight } from '../../input/focus';
import { goalNeed, trackedQuest } from './mapdata';
import { factsOf } from '../panels/spirit/calc';

export interface Guide {
  quest: QuestDef; /** 正在做的目标序号 */ i: number; text: string;
  /** 所缺材料 */ need?: { id: string; n: number; have: number }[];
  /** 打开这些面板时直接停在对应条目 */ open?: Partial<Record<PanelId, unknown>>;
  /** 就近标记：符合条件的实体 */ seek?: (e: CEnt) => boolean; mark?: string;
  /** 正要采的原料：近处没有时向服务端打听最近一处 */ item?: string;
  /** 此界没有、得去别界取：指向星门 */ away?: string;
}
/** 逐步指引覆盖的主线（m01–m12） */
const STEPS = QUESTS.filter(q => q.chapter === 'main').slice(0, 12).map(q => q.id);
const CAT: Record<BuildingDef['cat'], string> = { struct: '屋舍', station: '工坊', farm: '农事', ranch: '牧养', spirit: '灵枢', portal: '界域', decor: '器用' };
const TOOL = { chop: 'axe', mine: 'pick', till: 'hoe', water: 'can', reap: 'sickle' } as const;
/** 材料的来处，接在「还缺……」之后 */
/** 青岚界出生广场外的资源地，见 sim/systems/progress/nodes.ts 的 GROVES */
const HOME: Record<string, string> = { clay: '广场外的泥塘就有。', crystal: '广场外有一片晶坳。', copperore: '广场外的矿坡上就有。', ironore: '广场外的矿坡上就有。', coal: '广场外的矿坡上就有。' };
const FROM: Record<string, string> = {
  wood: '木材：对着树按住左键。', stone: '石料：对着岚石堆按住左键。', fiber: '草纤维：对着草丛按住左键。', clay: '黏土：敲开土黄色的黏土丘。', crystal: '灵晶：敲开青白发光的灵晶簇。',
  meat: '兽肉：击败走兽掉落。', herb: '灵草：采地上发光的小草。', copperore: '赤铜矿：敲带橙色纹路的矿脉。', ironore: '精铁矿：敲银灰色纹路的矿脉。', coal: '木炭：敲黑炭矿脉，或在熔炉里用木材烧。',
};
const bagOf = (a: App) => a.store.realm.value?.bag ?? a.store.bag.value;
const count = (a: App, id: string) => bagOf(a).reduce((n, s) => n + (s?.id === id ? s.n : 0), 0);
const wild = (e: CEnt) => e.v.k === 'beast' && e.v.owner === undefined && !e.v.boss && e.v.faction !== 'player' && (e.v.data as { mode?: string } | undefined)?.mode === 'wild' && e.hpr > 0;
const near = (a: App, f: (e: CEnt) => boolean, r = 1e9): CEnt | undefined => { let b: CEnt | undefined, d0 = r; const m = a.store.me; for (const e of a.store.ents.values()) if (f(e)) { const d = Math.hypot(e.x - m.x, e.z - m.z); if (d < d0) { d0 = d; b = e; } } return b; };
/** 某类工具（取最好的一把）及其快捷栏格号 */
function tool(a: App, kind: keyof typeof TOOL): { id: string; key: number; held: boolean } | undefined {
  const l = bagOf(a).filter(s => s && s.id.startsWith(TOOL[kind]) && getItem(s.id)?.tool).map(s => s!.id).sort().reverse(), hot = a.store.hot.value, id = l.find(x => hot.includes(x)) ?? l[0]; if (!id) return undefined;
  const key = hot.indexOf(id); return { id, key, held: key >= 0 && a.store.hotSel.value === key };
}
/** 「把石斧拿在手里」 */
const take = (t: { id: string; key: number }, touch: boolean) => t.key < 0 ? `按 Tab 打开行囊，把${getItem(t.id)?.name}放进快捷栏` : touch ? `点快捷栏里的${getItem(t.id)?.name}` : `按数字键 ${t.key + 1} 拿起${getItem(t.id)?.name}`;

type Part = Omit<Guide, 'quest' | 'i'>;
/** 材料不足时的说法；足够则返回 null。times=要做几份；deep>0 表示在替半成品备料 */
function lack(a: App, what: string, cost: { id: string; n: number }[], times = 1, deep = 0): Part | null {
  const miss = cost.map(c => ({ id: c.id, n: c.n * times, have: count(a, c.id) })).filter(c => c.have < c.n); if (!miss.length) return null;
  const m = miss[0], p = fetch(a, m.id, m.n - m.have, deep); return { ...p, text: `${deep ? '' : `${what}还缺材料。`}${p.text}`, need: [...miss, ...(p.need ?? [])].slice(0, 4) };
}
/** 某物此界必掉的资源点（碰运气才掉的不算） */
const surely = (a: App, id: string) => { const l = nodesOf(a.store.info!.def, id); return l.length && getNode(l[0])!.drops.some(d => d.item === id && d.chance >= 0.9) ? l : []; };
const spot = (a: App, id: string): Pick<Part, 'seek' | 'mark' | 'item'> => { const l = nodesOf(a.store.info!.def, id); return { item: id, mark: getItem(id)?.name, seek: e => e.v.k === 'node' && l.includes(e.v.def ?? '') && (e.v.hpp ?? 1) > 0 }; };
/** 往下追几层为止，防配方与科技互相绕圈 */
const DEEP = 12;
/** 一样东西往哪儿取：此界采得到就去采；采不到看做不做得出（一路找到半成品缺的那样）；再看打不打得到、碰不碰得着；都不行就去别界 */
function fetch(a: App, id: string, n: number, deep = 0): Part {
  const w = a.store.info!.def, p = a.store.progress.value, name = getItem(id)?.name ?? ''; if (surely(a, id).length) return id === 'wood' || id === 'stone' || id === 'fiber' ? { ...gather(a, id), text: `缺${name}：${gather(a, id).text}` } : { text: (FROM[id] ?? `缺${name}：去采${getNode(surely(a, id)[0])?.name}。`) + (w.id === 'verdant' ? HOME[id] ?? '' : ''), ...spot(a, id) };   // 有了斧镐、幻技，就按手头最顺手的办法说
  if (deep < DEEP && RECIPES.some(r => r.out.id === id && (!r.tech || p.tech.includes(r.tech)))) { const c = craft(a, id, n, deep + 1); return { ...c, text: `先做${name}。${c.text}` }; }
  const sp = w.spawns.map(s => s.sp).filter(x => getSpecies(x)?.drops.some(d => d.item === id && d.chance >= 0.25)); if (sp.length) return { text: FROM[id] ?? `${name}：击败${sp.slice(0, 2).map(x => getSpecies(x)?.name).join('、')}可得。`, seek: e => wild(e) && sp.includes(e.v.sp ?? ''), mark: name };
  if (nodesOf(w, id).length) return { text: `${name}：采${getNode(nodesOf(w, id)[0])?.name}有几率得到。`, ...spot(a, id) };
  const far = WORLDS.find(x => p.worlds.includes(x.id as never) && nodesOf(x, id).length); return far ? { text: `${name}要到${far.name}去采。`, away: far.name } : { text: FROM[id] ?? '' };
}
function gather(a: App, item: string): Part {
  const s = a.store, at = spot(a, item), kind = item === 'wood' ? 'chop' : item === 'fiber' ? 'reap' : 'mine', t = tool(a, kind), sk = s.loadout.value?.compiled.skills.weapon, touch = a.settings.touch.value, name = getItem(item)?.name ?? '';
  if (sk && item !== 'fiber' && (factsOf(sk).world[kind] ?? 0) > 1.5) return { text: `对着${item === 'wood' ? '树' : '岩石'}按右键施放「${sk.name}」，一招顶好几下。${t ? `灵力不够时${take(t, touch)}接着采。` : ''}`, ...at };   // 只有这一式真能伐木、采矿才这么说
  const what = item === 'wood' ? '树' : item === 'stone' ? '岚石堆' : item === 'fiber' ? '草丛' : `产出${name}的地方`;
  return { text: t ? t.held ? `走近${what}，按住左键挥动${getItem(t.id)?.name}。` : `${take(t, touch)}，再对着${what}按住左键。` : `走到标记处的${what}旁边，按住左键徒手采。掉落物走近就会自己收进行囊。`, ...at };
}
function craft(a: App, item: string, n = 1, deep = 0): Part {
  const done = a.store.progress.value.tech, l = RECIPES.filter(r => r.out.id === item && (!r.tech || done.includes(r.tech))), r = l.find(x => x.station === 'hand') ?? l[0], name = getItem(item)?.name ?? ''; if (!r) { const lock = RECIPES.find(x => x.out.id === item)?.tech; return lock ? learn(a, lock, deep) : { text: '' }; } const times = Math.max(1, Math.ceil(n / r.out.n));
  if (r.station === 'hand') return lack(a, `做${name}`, r.in, times, deep) ?? { text: `材料齐了：按 C 打开制作，选「${name}」，点右下的「制作」。`, open: { craft: { recipe: r.id } } };
  const isAt = (e: CEnt) => { const f = e.v.k === 'bld' ? getBuilding(e.v.def ?? '')?.func : undefined; return f?.t === 'station' && f.kind === r.station; }, at = near(a, isAt), d = at?.v.data as { out?: { id: string }[]; queue?: unknown[] } | undefined;
  if (!at) { const b = BUILDINGS.filter(x => x.func.t === 'station' && x.func.kind === r.station && (!x.tech || done.includes(x.tech))).sort((x, y) => x.cost.length - y.cost.length)[0] ?? BUILDINGS.find(x => x.func.t === 'station' && x.func.kind === r.station); return b ? build(a, b.id, deep) : { text: '' }; }
  const bn = getBuilding(at.v.def ?? '')?.name ?? '工坊', seek = (e: CEnt) => e.id === at.id;
  if (d?.out?.some(o => o.id === item)) return { text: `${name}好了：走近${bn}按 F 领取。`, seek, mark: bn };
  if (d?.queue?.length) return { text: `${bn}正在做，稍等片刻，好了走近按 F 领取。`, seek, mark: bn };
  return lack(a, `做${name}`, r.in, times, deep) ?? { text: `走近${bn}按 F，选「${name}」开工。`, seek, mark: bn, open: { craft: { recipe: r.id } } };
}
/** 参悟某门科技；前置未通则先指前置 */
function learn(a: App, id: string, deep = 0): Part {
  const t = getTech(id), have = a.store.profile.value?.insight ?? 0; if (!t) return { text: '' }; const pre = t.req.find(x => !a.store.progress.value.tech.includes(x)); if (pre && deep < DEEP) return learn(a, pre, deep + 1);
  const open = { tech: { focus: id } }, miss = lack(a, `参悟「${t.name}」`, t.cost, 1, deep); if (miss) return { ...miss, text: `${deep ? `要先参悟「${t.name}」。` : ''}${miss.text}`, open };
  return { text: have < t.insight ? `参悟「${t.name}」要 ${t.insight} 点悟性，现有 ${have}。结契没见过的灵兽、完成任务都会涨。` : `按 N 打开科技，选「${t.name}」参悟。`, open };
}
function build(a: App, id: string, deep = 0): Part {
  const b = getBuilding(id)!; if (b.tech && !a.store.progress.value.tech.includes(b.tech)) return learn(a, b.tech, deep + 1); if (a.ctl.hud.build.value?.def === id) return { text: '看着平整的空地，虚影变青就按左键落成。滚轮可以转向，右键收手。' };
  return lack(a, `建${b.name}`, b.cost) ?? { text: `材料齐了：按 B 打开营造，在「${CAT[b.cat]}」里选「${b.name}」，对准空地按左键放下。`, open: { build: { focus: id } } };
}
function capture(a: App, g: QuestGoal & { t: 'capture' }): Part {
  const s = a.store, has = bagOf(a).some(x => x && getItem(x.id)?.talisman), lv = s.profile.value?.lv ?? 1; if (!has) { const r = RECIPES.find(x => x.id === 'talisman1' || (x.out.id === 'talisman1' && x.station === 'hand')); return r ? lack(a, '契符用完了，再做一张', r.in) ?? { text: '契符用完了：按 C 打开制作，选「结契符」再做几张。', open: { craft: { recipe: r.id } } } : { text: '' }; }
  const el = g.element, seek = (e: CEnt) => wild(e) && (e.v.lv ?? 1) <= lv + 3 && (!g.sp || e.v.sp === g.sp) && (!el || getSpecies(e.v.sp ?? '')?.element === el), weak = near(a, e => seek(e) && e.hpr < 0.4, 16), hurt = near(a, e => seek(e) && e.hpr < 0.98, 16);
  if (weak) return { text: '它快撑不住了！轻点 T，契符就自己飞过去；百分数是成功率，血越少越高。', seek: e => e.id === weak.id, mark: '投契符' };
  if (hurt) return { text: '继续用左键打，血过了小半会出现「收服」；剩三成左右把握最大，打死就没法结契了。', seek: e => e.id === hurt.id, mark: '' };
  // 胆小的一打就跑，头一回结契先指一只肯留下来打的
  const bold = (e: CEnt) => seek(e) && getSpecies(e.v.sp ?? '')?.temper !== 'timid', first = !s.beasts.value.length && !!near(a, bold, 70);
  return { text: first ? '去找一只野生灵兽，走近后按左键攻击，把它打到只剩一点血。胆小的苔团兔一挨打就跑，先从别的下手。' : '去找一只野生灵兽，走近后按左键攻击，把它打到只剩一点血。', seek: first ? bold : seek, mark: '灵兽' };
}
function equip(a: App, slot: LoadoutSlot): Part {
  const s = a.store, lo = s.presets.value[s.profile.value?.preset ?? 0] ?? {}, used = new Set(Object.values(lo)), info = SLOT_INFO[slot], seat = slot[0] === 'r' && slot !== 'relic' ? '兵与翼之间的纹' : info.full.split(' · ')[0];
  if (s.loadout.value && !s.loadout.value.slots.includes(slot)) return { text: '' };
  if (!s.beasts.value.length) return { ...capture(a, { t: 'capture', n: 1 }) };
  const free = s.beasts.value.some(b => !used.has(b.uid));
  return { text: `按 K 打开灵阵，点「${seat}」位，再点${a.settings.touch.value ? '名册' : '左边名册'}里的灵兽。${free ? '' : '灵兽都在阵上时会直接挪过来，空出原来的位置。'}`, open: { array: { slot } } };
}
/** 该种哪一样：够种一垄的优先，其次看是否已在快捷栏、长得快不快 */
const bestSeed = (a: App) => { const hot = a.store.hot.value, sum = new Map<string, number>(); for (const x of bagOf(a)) if (x && getItem(x.id)?.use === 'plant') sum.set(x.id, (sum.get(x.id) ?? 0) + x.n); return [...sum].map(([id, n]) => ({ id, n, w: Math.min(n, 4) * 10 + (hot.includes(id) ? 9 : 0) + Math.min(n, 9) / 10 - (CROPS.find(c => c.seed === id)?.grow ?? 400) / 60 })).sort((x, y) => y.w - x.w)[0]; };
/** 从开垦到收割 */
function farm(a: App): Part {
  const s = a.store, touch = a.settings.touch.value, hoe = tool(a, 'till'), can = tool(a, 'water'), plots = [...s.ents.values()].filter(e => e.v.k === 'plot' && Math.hypot(e.x - s.me.x, e.z - s.me.z) < 60), st = (e: CEnt) => e.v.data as { g?: number; w?: number } | undefined;
  const ripe = plots.find(e => e.v.def && (st(e)?.g ?? 0) >= 1), dry = plots.find(e => e.v.def && (st(e)?.g ?? 0) < 1 && (st(e)?.w ?? 0) < 0.25), empty = plots.filter(e => !e.v.def), sown = plots.filter(e => e.v.def), seed = bestSeed(a)!;
  if (ripe) return { text: '作物熟了：走近按 F 收割，按住可以一路收过去。', seek: e => e.v.k === 'plot' && !!e.v.def && (st(e)?.g ?? 0) >= 1, mark: '收割' };
  const plant = (): Part => { const k = s.hot.value.indexOf(seed.id), n = getItem(seed.id)?.name; return { open: k < 0 ? { bag: { item: seed.id } } : undefined, text: k < 0 ? (touch ? `点行囊，选中${n}，再点「播种」。` : `按 Tab 打开行囊，双击${n}拿在手里。`) : `${touch ? `点快捷栏里的${n}` : `按数字键 ${k + 1} 选中${n}`}，对着翻好的地按左键播下。`, seek: e => e.v.k === 'plot' && !e.v.def, mark: '播种' }; };
  if (seed && empty.length && sown.length < 4) return plant();
  if (sown.length < 4 && hoe && seed) return { text: hoe.held ? '对着平坦的草地按左键，翻出几块地。先翻四块就够。' : `${take(hoe, touch)}，对着平坦的草地按左键翻地。` };
  if (!seed && !sown.length) return { ...spot(a, 'fiber'), text: '种子用完了：割草丛常能翻出稻种、麦种和萝卜种。', mark: '草丛' };
  if (dry && can) return { text: can.held ? '对着干裂的地按左键浇水，颜色变深就是浇透了。' : `${take(can, touch)}，对着刚种下的地按左键浇水。`, seek: e => e.v.k === 'plot' && !!e.v.def && (st(e)?.w ?? 0) < 0.25, mark: '浇水' };
  if (seed && empty.length) return plant();
  return { text: '地是湿的就会一直长，等一会儿便能收。趁这工夫去采些灵晶、多结一只灵兽，下一步用得上。' };
}
function station(a: App): Part {
  const s = a.store, lo = new Set(s.presets.value.flatMap(l => Object.values(l))), free = s.beasts.value.some(b => !lo.has(b.uid)), at = near(a, e => e.v.k === 'bld' && getBuilding(e.v.def ?? '')?.func.t === 'pillar'); if (!at) return build(a, 'pillar');
  return { text: free ? '走近灵枢柱按 F，选一只没上阵的灵兽驻入。它会按自己的所长开始干活。' : '驻守需要一只没上阵的灵兽：再去结契一只，或按 K 从灵阵里卸下一只。', seek: free ? e => e.id === at.id : undefined, mark: '灵枢柱' };
}
function part(a: App, q: QuestDef, g: QuestGoal, v: number): Part {
  const s = a.store, lo = s.loadout.value;
  switch (g.t) {
    case 'gather': return surely(a, g.item).length ? gather(a, g.item) : fetch(a, g.item, g.n - v); case 'have': return count(a, g.item) < g.n ? { ...fetch(a, g.item, g.n - count(a, g.item)), need: [{ id: g.item, n: g.n, have: count(a, g.item) }] } : { text: '' };
    case 'craft': return craft(a, g.item, g.n - v); case 'build': return build(a, g.bld); case 'capture': return capture(a, g); case 'equip': return equip(a, g.slot); case 'station': return station(a); case 'harvest': return farm(a);
    case 'cast': { const k = g.key as LoadoutSlot, sk = lo?.compiled.skills[g.key as 'weapon']; return sk ? { text: `按${g.key === 'weapon' ? '右键' : ` ${SLOT_INFO[k].key} `}施放「${sk.name}」。对着树、石头或野兽都行${g.n && g.n > 1 ? `，再放 ${g.n - v} 次` : ''}。` } : equip(a, k); }
    case 'kill': return { text: '找野生灵兽练练手：左键连着打，右键放幻技，绕到侧后更安全。血少时吃灵莓。', seek: e => wild(e) && (g.sp ? e.v.sp === g.sp : (e.v.lv ?? 1) <= (s.profile.value?.lv ?? 1) + 3), mark: '灵兽' };
    case 'tech': return learn(a, g.id);
    case 'level': { const p = s.profile.value; return p ? { text: `修为到 ${g.lv} 级才能继续，本级还差 ${Math.max(0, Math.ceil(xpToNext(p.lv) - p.xp))} 点历练。打野兽、结契、采集、制作都会涨${isNight(s.time.value) ? '；夜里先别走太远。' : '。'}` } : { text: '' }; }
    default: return { text: q.tip ?? '' };
  }
}
/** 除了正要采的那样，这件事还缺哪些原料：没采够的其他目标，与材料单上缺的 */
const rest = (a: App, g: Guide, prog: readonly number[]) => [...g.quest.goals.flatMap((x, k) => x.g.t === 'gather' && (prog[k] ?? 0) < goalNeed(x.g) ? [x.g.item] : []), ...(g.need ?? []).map(n => n.id)].filter(id => id !== g.item);
let memo: { at: number; g: Guide | null } = { at: -1, g: null };
/** 当前指引；没有追踪任务或身在秘境时为 null。0.25 秒内复用同一结果 */
export function guideOf(a: App): Guide | null {
  const now = performance.now(); if (now - memo.at < 250) return memo.g; const st = trackedQuest(a.store), q = st && getQuest(st.id); let g: Guide | null = null;
  if (q && st && a.store.info && !a.store.realm.value) {
    const i = Math.max(0, q.goals.findIndex((x, k) => (st.prog[k] ?? 0) < goalNeed(x.g))), x = q.goals[i];
    g = { quest: q, i, text: '' }; if (!st.done) Object.assign(g, part(a, q, x.g, st.prog[i] ?? 0)); if (!STEPS.includes(q.id) || a.store.info.def.id !== 'verdant') g.text = g.away ? g.text : (g.need ? g.text.slice(0, g.text.indexOf('。') + 1) : '') + (q.tip ?? ''); if (!g.text) g.text = q.tip ?? '';
  }
  const ids = g?.item ? nodesOf(a.store.info!.def, g.item) : []; a.store.want = g?.item ? { item: g.item, ids, also: [...new Set(rest(a, g, st!.prog).flatMap(id => surely(a, id)))].filter(id => !ids.includes(id)) } : null; memo = { at: now, g }; return g;
}
/** 换存档或离开时作废 */
export const resetGuide = () => { memo = { at: -1, g: null }; stick = 0; asked = { key: '', at: -1e9, x: 0, z: 0 }; told = null; };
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
  const g = guideOf(a), n = guideMark(a), here = n && { x: n.e.x, z: n.e.z, label: n.label, e: n.e }; if (here && !(g?.item && Math.hypot(here.x - a.store.me.x, here.z - a.store.me.z) > 70)) return here; if (!g) return null;
  if (g.away) { const m = a.store.me, p = a.store.info!.terrain.pois.filter(p => p.kind === 'gate').sort((x, y) => Math.hypot(x.x - m.x, x.z - m.z) - Math.hypot(y.x - m.x, y.z - m.z))[0]; return p ? { x: p.x, z: p.z, label: `去${g.away}` } : null; }
  const t = g.item ? ask(a, g.item) : null; if (!t || (here && Math.hypot(t.x - here.x, t.z - here.z) < 1)) return here; const left = Math.ceil((t.until - performance.now()) / 1000); return { x: t.x, z: t.z, label: g.mark ?? '', ...(left > 0 ? { wait: left } : {}) };
}
/** 指路的说法：「灵晶 东北 63 米」 */
export const aimText = (a: App, t: GuideAim, dir: string) => `${t.label ? t.label + '　' : ''}${dir} ${Math.round(Math.hypot(t.x - a.store.me.x, t.z - a.store.me.z))} 米${t.wait ? `（约 ${t.wait} 秒后长好）` : ''}`;
/** 打开面板时应停在哪一项 */
export const guideOpen = (a: App, id: PanelId): unknown => guideOf(a)?.open?.[id];
