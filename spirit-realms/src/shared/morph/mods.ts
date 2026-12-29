/** 灵纹修饰词：叠加归并、折算、中文说明（纯函数，供 compile / facility / UI 使用） */
import type { Element, Proc, SkillMod, SkillOpKind, StatKey, StatMods, StatusApply, StatusId, WorldFx } from '../types';
import { ELEMENT_INFO, STAT_NAME } from '../data/elements';
import { clamp } from '../math';

export const STATUS_NAME: Record<StatusId, string> = {
  burn: '灼烧', poison: '中毒', bleed: '流血', slow: '迟缓', root: '缠缚', stun: '眩晕', frozen: '冻结', sleep: '沉睡', shock: '感电', blind: '致盲', fear: '惊惧', charm: '迷惘', float: '浮空',
  ultmark: '雷印', mark: '破绽', armorBreak: '破甲', weaken: '虚弱', silence: '封灵', haste: '疾行', regen: '回春', might: '神力', fortify: '坚守', focus: '凝神', stealth: '隐匿', lucky: '鸿运', warm: '暖身', cool: '清凉',
  feather: '轻身', invuln: '无敌', reflect: '反震', rebirth: '涅槃', overclock: '超频', farsight: '远目', timestop: '时停', wounded: '灵伤',
};
/** 增益类状态：作为「命中附加」时改为施放者自得 */
export const BOONS = new Set<StatusId>(['haste', 'regen', 'might', 'fortify', 'focus', 'stealth', 'lucky', 'warm', 'cool', 'feather', 'invuln', 'reflect', 'rebirth', 'overclock', 'farsight']);
export const WORLD_NAME: Record<keyof WorldFx, string> = { chop: '伐木', mine: '采矿', reap: '收割', till: '开垦', water: '灌溉', grow: '催熟', heat: '加热', charge: '充能', chill: '冷却', light: '光照', gust: '气流', mend: '修缮', lure: '安抚', reveal: '显隐' };
/** 倍率向 1 收敛：s=0.5 即效果减半 */
export const ease = (k: number, s = 0.5) => 1 + (k - 1) * s;
export const either = (a: number, b: number) => 1 - (1 - a) * (1 - b);

/** 追踪力统一为弧度/秒：不大于 1.5 的写法视为档位（×6），与引擎一致 */
export const turnRate = (v: number) => (v <= 1.5 ? v * 6 : v);

/** 把一条修饰按强度 k 折算（0.5=减半，1.25=增幅）。数量类至少保留 1 */
export function scaleMod(m: SkillMod, k: number): SkillMod {
  const n = (v: number) => Math.max(1, Math.round(v * k));
  switch (m.k) {
    case 'power': case 'area': case 'dur': case 'range': case 'cdr': case 'cost': return { ...m, mul: Math.max(0.1, ease(m.mul, k)) };
    case 'multi': case 'pierce': case 'bounce': return { ...m, add: n(m.add) };
    case 'homing': return { ...m, v: Math.max(1.6, turnRate(m.v) * k) };
    case 'grow': case 'knock': case 'leech': case 'execute': return { ...m, v: m.v * k };
    case 'haste': return { ...m, v: m.v * k };
    case 'echo': case 'mirror': case 'trail': case 'chain': case 'split': case 'blast': case 'orbit': case 'totem': case 'mine': case 'skyfall': case 'clone': return { ...m, power: m.power * k } as SkillMod;
    case 'infuse': return { ...m, gauge: m.gauge * k };
    case 'status': return { ...m, s: { ...m.s, chance: Math.min(1, (m.s.chance ?? 1) * k), dur: k > 1 ? m.s.dur * k : m.s.dur } };
    case 'crit': return { ...m, rate: m.rate * k, dmg: m.dmg * k };
    case 'guard': return { ...m, shield: m.shield * k };
    case 'world': { const add: WorldFx = {}; for (const f in m.add) add[f as 'chop'] = m.add[f as 'chop']! * k; return { ...m, mul: ease(m.mul, k), add }; }
    case 'gravity': return { ...m, force: m.force * k };
    case 'overcharge': return { ...m, mul: ease(m.mul, k), hpCost: m.hpCost * Math.min(1, k) };
    case 'ramp': return { ...m, per: m.per * k };
    case 'refund': return { ...m, chance: m.chance * k };
    case 'proc': return { ...m, proc: { ...m.proc, chance: Math.min(1, (m.proc.chance ?? 1) * k) } };
    case 'boomerang': case 'prism': return m;
  }
}

/** 同类归并后的修饰总表。倍率取积并封顶；数量相加并封顶；概率按独立事件合并 */
export interface Agg {
  power: number; area: number; dur: number; range: number; cdr: number; cost: number;
  multi: number; pierce: number; bounce: number; homing: number; boom: number; grow: number; prism: number;
  echo?: { times: number; delay: number; power: number }; mirror: number;
  infuse: { element: Element; gauge: number }[]; status: StatusApply[]; boons: StatusApply[];
  knock: number; leech: number; crit: number; critDmg: number; execute: number;
  guard: number; haste?: { dur: number; v: number }; trail: { element: Element; dur: number; power: number }[];
  world: number; worldAdd?: WorldFx;
  chain?: { jumps: number; power: number }; split?: { count: number; power: number }; blast?: { radius: number; power: number }; gravity?: { radius: number; force: number };
  orbit?: { count: number; dur: number; power: number }; totem?: { dur: number; interval: number; power: number }; mine?: { count: number; power: number }; skyfall?: { count: number; power: number }; clone?: { power: number; dur: number };
  hpCost: number; ramp?: { per: number; max: number }; refund: number; procs: Proc[];
}
/** ramp.max 统一成「最大层数」：小于等于 1.5 的写法视为总加成上限 */
const rampStacks = (per: number, max: number) => clamp(max <= 1.5 ? Math.round(max / Math.max(0.01, per)) : Math.round(max), 1, 20);
/** 次强者折半计入：a、b 中较大者全额，较小者 45% */
const top = (a: number, b: number, s = 0.45) => Math.max(a, b) + Math.min(a, b) * s;
export function gather(mods: readonly SkillMod[]): Agg {
  const a: Agg = { power: 1, area: 1, dur: 1, range: 1, cdr: 1, cost: 1, multi: 0, pierce: 0, bounce: 0, homing: 0, boom: 0, grow: 0, prism: 0, mirror: 0, infuse: [], status: [], boons: [], knock: 0, leech: 0, crit: 0, critDmg: 0, execute: 0, guard: 0, trail: [], world: 1, hpCost: 0, refund: 0, procs: [] };
  for (const m of mods) switch (m.k) {
    case 'power': a.power *= m.mul; break;
    case 'area': a.area *= m.mul; break;
    case 'dur': a.dur *= m.mul; break;
    case 'range': a.range *= m.mul; break;
    case 'cdr': a.cdr *= m.mul; break;
    case 'cost': a.cost *= m.mul; break;
    case 'multi': a.multi += m.add; break;
    case 'pierce': a.pierce += m.add; break;
    case 'bounce': a.bounce += m.add; break;
    case 'homing': a.homing = top(a.homing, turnRate(m.v)); break;
    case 'boomerang': a.boom++; break;
    case 'grow': a.grow += m.v; break;
    case 'prism': a.prism++; break;
    case 'echo': { const e = a.echo, t = (e?.times ?? 0) + m.times; a.echo = { times: t, delay: Math.min(e?.delay ?? 9, m.delay), power: ((e ? e.times * e.power : 0) + m.times * m.power) / t }; break; }
    case 'mirror': a.mirror = either(a.mirror, m.power); break;
    case 'infuse': { const e = a.infuse.find(x => x.element === m.element); if (e) e.gauge += m.gauge * 0.7; else a.infuse.push({ element: m.element, gauge: m.gauge }); break; }
    case 'status': {
      if (BOONS.has(m.s.id)) { const e = a.boons.find(x => x.id === m.s.id); if (e) e.dur = top(e.dur, m.s.dur); else a.boons.push({ ...m.s }); break; }
      const e = a.status.find(x => x.id === m.s.id);
      if (!e) a.status.push({ ...m.s }); else { e.chance = either(e.chance ?? 1, m.s.chance ?? 1); e.dur = top(e.dur, m.s.dur, 0.3); e.stack = Math.min(6, (e.stack ?? 1) + (m.s.stack ?? 1)); if (m.s.power) e.power = top(e.power ?? 0, m.s.power, 0.3); }
      break;
    }
    case 'knock': a.knock += m.v; break;
    case 'leech': a.leech += m.v; break;
    case 'crit': a.crit += m.rate; a.critDmg += m.dmg; break;
    case 'execute': a.execute = top(a.execute, m.v); break;
    case 'guard': a.guard += m.shield; break;
    case 'haste': a.haste = { dur: Math.max(a.haste?.dur ?? 0, m.dur), v: top(a.haste?.v ?? 0, m.v, 0.6) }; break;
    case 'trail': { const e = a.trail.find(x => x.element === m.element); if (e) { e.dur = top(e.dur, m.dur, 0.3); e.power = top(e.power, m.power, 0.6); } else a.trail.push({ element: m.element, dur: m.dur, power: m.power }); break; }
    case 'world': a.world *= m.mul; if (m.add) { a.worldAdd ??= {}; for (const f in m.add) a.worldAdd[f as 'chop'] = (a.worldAdd[f as 'chop'] ?? 0) + m.add[f as 'chop']!; } break;
    case 'chain': a.chain = { jumps: (a.chain?.jumps ?? 0) + m.jumps, power: top(a.chain?.power ?? 0, m.power, 0.15) }; break;
    case 'split': a.split = { count: (a.split?.count ?? 0) + m.count, power: top(a.split?.power ?? 0, m.power, 0.15) }; break;
    case 'blast': a.blast = { radius: top(a.blast?.radius ?? 0, m.radius, 0.25), power: top(a.blast?.power ?? 0, m.power, 0.6) }; break;
    case 'gravity': a.gravity = { radius: top(a.gravity?.radius ?? 0, m.radius, 0.25), force: top(a.gravity?.force ?? 0, m.force, 0.5) }; break;
    case 'orbit': a.orbit = { count: (a.orbit?.count ?? 0) + m.count, dur: top(a.orbit?.dur ?? 0, m.dur, 0.25), power: top(a.orbit?.power ?? 0, m.power, 0.15) }; break;
    case 'totem': a.totem = { dur: top(a.totem?.dur ?? 0, m.dur, 0.35), interval: Math.min(a.totem?.interval ?? 99, m.interval), power: top(a.totem?.power ?? 0, m.power, 0.35) }; break;
    case 'mine': a.mine = { count: (a.mine?.count ?? 0) + m.count, power: top(a.mine?.power ?? 0, m.power, 0.15) }; break;
    case 'skyfall': a.skyfall = { count: (a.skyfall?.count ?? 0) + m.count, power: top(a.skyfall?.power ?? 0, m.power, 0.15) }; break;
    case 'clone': a.clone = { power: top(a.clone?.power ?? 0, m.power, 0.5), dur: top(a.clone?.dur ?? 0, m.dur, 0.3) }; break;
    case 'overcharge': a.power *= m.mul; a.hpCost += m.hpCost; break;
    case 'ramp': { const s = rampStacks(m.per, m.max); a.ramp = { per: (a.ramp?.per ?? 0) + m.per, max: Math.max(a.ramp?.max ?? 0, s) }; break; }
    case 'refund': a.refund = either(a.refund, m.chance); break;
    case 'proc': a.procs.push(m.proc); break;
  }
  if (a.prism > 1) a.power *= 1 + 0.12 * (a.prism - 1);
  a.power = clamp(a.power, 0.2, 4.5); a.area = clamp(a.area, 0.4, 2.4); a.dur = clamp(a.dur, 0.4, 2.8); a.range = clamp(a.range, 0.4, 2.2); a.cdr = clamp(a.cdr, 0.4, 2); a.cost = clamp(a.cost, 0.25, 2.5); a.world = clamp(a.world, 0.2, 5);
  a.multi = Math.min(6, Math.round(a.multi)); a.pierce = Math.min(12, Math.round(a.pierce)); a.bounce = Math.min(8, Math.round(a.bounce)); a.homing = Math.min(14, a.homing); a.grow = Math.min(0.3, a.grow);
  if (a.echo) { a.echo.times = clamp(Math.round(a.echo.times), 1, 3); a.echo.delay = clamp(a.echo.delay, 0.15, 3); }
  a.mirror = Math.min(0.85, a.mirror); a.infuse = a.infuse.slice(0, 3); for (const i of a.infuse) i.gauge = Math.min(2, i.gauge);
  a.knock = clamp(a.knock, -8, 9); a.leech = Math.min(0.4, a.leech); a.crit = Math.min(0.7, a.crit); a.critDmg = Math.min(1.8, a.critDmg); a.execute = Math.min(0.3, a.execute); a.guard = Math.min(4, a.guard); if (a.haste) a.haste.v = Math.min(0.7, a.haste.v);
  a.trail = a.trail.slice(0, 2);
  if (a.chain) a.chain.jumps = clamp(Math.round(a.chain.jumps), 1, 9);
  if (a.split) a.split.count = clamp(Math.round(a.split.count), 1, 8);
  if (a.orbit) a.orbit.count = clamp(Math.round(a.orbit.count), 1, 8);
  if (a.mine) a.mine.count = clamp(Math.round(a.mine.count), 1, 6);
  if (a.skyfall) a.skyfall.count = clamp(Math.round(a.skyfall.count), 1, 8);
  if (a.totem) { a.totem.interval = Math.max(0.8, a.totem.interval); a.totem.dur = Math.min(24, a.totem.dur); }
  if (a.ramp) { a.ramp.per = Math.min(0.2, a.ramp.per); a.ramp.max = Math.max(1, Math.min(a.ramp.max, Math.round(1.6 / a.ramp.per))); }
  a.hpCost = Math.min(0.3, a.hpCost); a.refund = Math.min(0.55, a.refund); a.procs = a.procs.slice(0, 8);
  return a;
}

// ───────────────────────── 中文说明 ─────────────────────────
const num = (v: number) => String(Math.round(v * 10) / 10);
const pct = (v: number) => `${Math.round(v * 1000) / 10}%`.replace('.0%', '%');
const signed = (mul: number) => (mul >= 1 ? '+' : '-') + pct(Math.abs(mul - 1));
const el = (e: Element) => ELEMENT_INFO[e].name;
export const describeStatus = (s: StatusApply) => `${s.chance !== undefined && s.chance < 1 ? pct(s.chance) + ' 概率' : ''}${STATUS_NAME[s.id]}${s.stack && s.stack > 1 ? ' ×' + s.stack : ''} ${num(s.dur)} 秒`;
export const describeWorld = (w: WorldFx) => (Object.keys(w) as (keyof WorldFx)[]).filter(k => w[k]).map(k => `${WORLD_NAME[k]} ${w[k]! > 0 ? '+' : ''}${num(w[k]!)}`).join('、');
const RAW: StatKey[] = ['heatRes', 'coldRes'];
export const describeStats = (s: StatMods) => (Object.keys(s) as StatKey[]).filter(k => s[k]).map(k => `${STAT_NAME[k] ?? k} ${s[k]! > 0 ? '+' : '-'}${k === 'ultDur' ? num(Math.abs(s[k]!)) + ' 秒' : RAW.includes(k) ? num(Math.abs(s[k]!)) + ' 度' : pct(Math.abs(s[k]!))}`).join('、');
const EVENT: Record<Proc['on'], string> = { cast: '施放时', hit: '命中时', crit: '暴击时', kill: '击杀时', hurt: '受击时', dash: '位移时', harvest: '采集时', reaction: '触发元素反应时', basic: '普攻时' };
const OPNAME: Record<SkillOpKind, string> = { melee: '追加一记斩击', proj: '射出灵弹', beam: '放出光束', nova: '迸发一圈灵爆', zone: '留下一片领域', wall: '升起屏障', dash: '疾冲', blink: '瞬移', launch: '腾空', buff: '获得增益', summon: '召来灵体', orbit: '获得环绕物', chain: '放出连锁灵击', trap: '布下灵符', platform: '生成落脚平台', special: '触发异术' };
export const describeProc = (p: Proc) => p.desc ?? `${EVENT[p.on]}${p.chance !== undefined && p.chance < 1 ? `有 ${pct(p.chance)} 概率` : ''}${[...new Set(p.ops.map(o => OPNAME[o.op]))].join('并')}`;
/** 一条修饰的中文一句话说明 */
export function describeMod(m: SkillMod): string {
  switch (m.k) {
    case 'power': return `威力 ${signed(m.mul)}`;
    case 'area': return `作用范围 ${signed(m.mul)}`;
    case 'dur': return `持续时间 ${signed(m.mul)}`;
    case 'range': return `射程与距离 ${signed(m.mul)}`;
    case 'cdr': return `冷却 ${signed(m.mul)}`;
    case 'cost': return `灵力消耗 ${signed(m.mul)}`;
    case 'multi': return `数量／段数 +${m.add}`;
    case 'pierce': return `穿透 +${m.add}`;
    case 'bounce': return `弹射 +${m.add}`;
    case 'homing': return `自行追踪目标（追踪力 ${num(turnRate(m.v))}）`;
    case 'boomerang': return '去而复返，回程再度生效';
    case 'grow': return `越滚越大，每米 +${pct(m.v)}`;
    case 'echo': return `${num(m.delay)} 秒后回响${m.times > 1 ? ` ${m.times} 次` : ''}（${pct(m.power)} 威力）`;
    case 'mirror': return `同时向反方向施放镜像（${pct(m.power)} 威力）`;
    case 'infuse': return `灌注${el(m.element)}元素，与本命元素交织引发反应`;
    case 'prism': return '每次施放轮换一种元素';
    case 'status': return BOONS.has(m.s.id) ? `施放时自身获得${describeStatus(m.s)}` : `命中附加${describeStatus(m.s)}`;
    case 'knock': return m.v >= 0 ? `击退 +${num(m.v)} 米` : `命中将目标拉近 ${num(-m.v)} 米`;
    case 'leech': return `将伤害的 ${pct(m.v)} 化为生命`;
    case 'crit': return [m.rate && `暴击率 ${m.rate > 0 ? '+' : '-'}${pct(Math.abs(m.rate))}`, m.dmg && `暴击伤害 ${m.dmg > 0 ? '+' : '-'}${pct(Math.abs(m.dmg))}`].filter(Boolean).join('、') || '暴击不变';
    case 'execute': return `处决生命低于 ${pct(m.v)} 的目标`;
    case 'guard': return `施放时获得护盾（灵力 ×${num(m.shield)}）`;
    case 'haste': return `施放后 ${num(m.dur)} 秒内移动速度 +${pct(m.v)}`;
    case 'trail': return `沿途留下${el(m.element)}痕 ${num(m.dur)} 秒`;
    case 'world': return [m.mul !== 1 && `生活作用 ${signed(m.mul)}`, m.add && describeWorld(m.add) && `追加${describeWorld(m.add)}`].filter(Boolean).join('，') || '生活作用不变';
    case 'chain': return `命中后弹向附近 ${m.jumps} 个目标（${pct(m.power)} 威力）`;
    case 'split': return `命中后分裂为 ${m.count} 份（各 ${pct(m.power)} 威力）`;
    case 'blast': return `命中后引发 ${num(m.radius)} 米爆裂（${pct(m.power)} 威力）`;
    case 'gravity': return `命中点生出 ${num(m.radius)} 米引力漩涡`;
    case 'orbit': return `施放后 ${m.count} 枚灵珠环绕 ${num(m.dur)} 秒`;
    case 'totem': return `留下图腾 ${num(m.dur)} 秒，每 ${num(m.interval)} 秒代为施放（${pct(m.power)} 威力）`;
    case 'mine': return `施放时撒下 ${m.count} 枚灵符，踩中即触发此技（${pct(m.power)} 威力）`;
    case 'skyfall': return `命中时引落 ${m.count} 记天降打击（${pct(m.power)} 威力）`;
    case 'clone': return `分身同步施放（${pct(m.power)} 威力），停留 ${num(m.dur)} 秒`;
    case 'overcharge': return `威力 ${signed(m.mul)}，但每次施放消耗 ${pct(m.hpCost)} 生命`;
    case 'ramp': { const n = rampStacks(m.per, m.max); return `连续施放每层威力 +${pct(m.per)}，至多 ${n} 层`; }
    case 'refund': return `${pct(m.chance)} 概率返还冷却与灵力`;
    case 'proc': return describeProc(m.proc);
  }
}
export const describeMods = (l: readonly SkillMod[]) => l.map(describeMod).join('，');
/** 修饰词遇到不适用的技能时如何转化（没有转化则返回空串） */
export function adaptNote(m: SkillMod, kinds: ReadonlySet<SkillOpKind>): string {
  const has = (...k: SkillOpKind[]) => k.some(x => kinds.has(x));
  const util = !has('melee', 'proj', 'beam', 'nova', 'zone', 'orbit', 'chain', 'trap', 'summon', 'special', 'wall');
  switch (m.k) {
    case 'multi': return has('proj') ? '' : has('summon', 'orbit', 'trap', 'chain', 'platform') ? '' : has('zone') ? '化为并列的副领域' : has('beam') ? '化为扇形副光束' : has('melee', 'nova', 'dash', 'blink') ? '化为追加段数' : has('buff') ? '化为增益强度' : has('launch') ? '化为空中再跃' : has('wall') ? '化为并列屏障' : '';
    case 'pierce': return has('proj') ? '' : '化为破甲与更深的贯穿';
    case 'bounce': return has('proj', 'chain') ? '' : '化为命中后的连锁弹跳';
    case 'homing': return has('proj') ? '' : has('melee', 'nova') ? '化为牵引吸附' : has('beam') ? '光束随身转动并增宽' : has('orbit') ? '灵珠散去时扑向敌人' : '自动落向最近目标';
    case 'boomerang': return has('proj') ? '' : has('dash', 'blink') ? '化为原路折返的残影' : '结束时于原地再次触发四成威力';
    case 'grow': return has('proj') ? '' : '化为更大的体量，连续命中会留下破绽';
    case 'trail': return has('proj', 'dash') ? '' : '化为落点处的元素痕';
    case 'dur': return has('zone', 'beam', 'wall', 'buff', 'summon', 'orbit', 'trap', 'platform', 'special') ? '' : m.mul > 1 ? '化为残留的余韵' : '';
    case 'status': case 'infuse': case 'knock': case 'leech': case 'crit': case 'execute': case 'chain': case 'split': case 'blast': case 'gravity': case 'skyfall': return util && has('buff', 'launch', 'platform', 'dash', 'blink') ? '经由施放时的灵潮生效' : '';
    default: return '';
  }
}
