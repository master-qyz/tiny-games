/** 灵枢柱与纹柱：把灵阵搬进家园。参数由 shared/morph/facility 换算，这里负责按工种作用于真实世界 */
import type { BeastInst, CompiledSkill, ItemStack, NodeDef, SkillOp, WorkKind, WorldFx } from '../../../shared/types';
import type { BeastEnt, BldEnt, CastCtx, NodeEnt, PlayerEnt } from '../../ents';
import type { World } from '../../world';
import { getNode, getSpecies } from '../../../shared/data';
import { ELEMENT_INFO, WORK_INFO } from '../../../shared/data/elements';
import { compileFacility, pillarWorks, workLevel, type FacilitySpec } from '../../../shared/morph/facility';
import { compileSkillPreview, runeModsOf } from '../../../shared/morph/compile';
import { rayCol } from '../../combat/geom';
import { svc } from '../../services';
import { onInteract } from '../../registry';
import { bldHooks, home, instOf, magic, ofType, openUi, ownerOf, reach, stash, stashOrDrop, type Plot } from './common';
import { addBoost, boostGrow, harvest, ripe, show } from './plots';
import { boostOf, type Gen } from './stations';
import { feedFrom } from '../ranch';
import { credit } from '../progress/goals';

export const RUNE_R = 8, EXTRA = 0.6;
const PASSIVE = new Set<WorkKind>(['heat', 'cool', 'light', 'craft', 'ranch', 'power']);
/** 运行时缓存（不存档） */
interface Rt { key: string; spec: FacilitySpec; t: number; idle: number; xp: number; mastery: number; fxAt: number; guardAt: number; skill?: CompiledSkill }
const RT = new WeakMap<BldEnt, Rt>();
const pillarsOn = (w: World) => [...ofType(w, 'pillar')].filter(e => e.core && !e.dead);
const runesNear = (w: World, e: BldEnt): BeastInst[] => [...ofType(w, 'runepillar')].filter(k => k.core && !k.dead && Math.hypot(k.x - e.x, k.z - e.z) <= RUNE_R).sort((a, b) => a.id - b.id).map(k => k.core!.inst);

/** 重新换算（灵兽成长、心情、纹柱变化时自动失效）并发布到 data */
export function specOf(w: World, e: BldEnt): Rt {
  const b = e.core!.inst, runes = runesNear(w, e), key = [b.uid, b.lv, b.sp, e.data.work, Math.round(b.mood / 5), Math.round(b.bond / 10), b.traits.join(), b.rune2 ?? '', ...runes.map(r => `${r.uid}:${r.sp}:${r.rune2 ?? ''}:${r.traits.join()}`)].join('|');
  let rt = RT.get(e); if (rt?.key === key) return rt;
  const mods = runes.map(runeModsOf), spec = compileFacility({ ...b, mood: Math.round(b.mood / 5) * 5 }, e.data.work, mods), sp = getSpecies(b.sp);
  rt = { t: 0, idle: 0, xp: 0, mastery: 0, fxAt: 0, guardAt: 0, ...rt, key, spec, skill: undefined }; RT.set(e, rt);
  Object.assign(e.data, { sp: b.sp, name: b.nick || sp?.name, lv: b.lv, opts: pillarWorks(b), r: spec.radius, eff: spec.eff, runes: runes.map(r => getSpecies(r.sp)?.rune.name ?? r.sp), interval: spec.interval, parallel: spec.parallel, dbl: spec.dbl, mood: Math.round(b.mood / 5) * 5, extra: spec.extraWork, shield: spec.shield || undefined });
  w.touch(e); return rt;
}
const note = (w: World, e: BldEnt, t?: string) => { if (e.data.note !== t) { if (t) e.data.note = t; else delete e.data.note; w.touch(e); } };

// ───── 驻入与召回 ─────
/** 让驻守灵兽离开，回到主人的灵兽囊（主人离线也有效） */
export function eject(w: World, e: BldEnt) {
  const c = e.core; if (!c) return; if (c.inst.at === 'bld:' + e.data.uid) c.inst.at = 'box'; e.core = undefined; RT.delete(e); delete e.data._core;
  for (const k of ['sp', 'name', 'lv', 'opts', 'r', 'eff', 'interval', 'parallel', 'dbl', 'mood', 'extra', 'shield', 'work', 'note']) delete e.data[k]; e.data.runes = []; if (e.def.func.t === 'runepillar') e.data.r = RUNE_R;
  const p = ownerOf(w.game, c.owner); if (p) { w.game.dirty(p, 'beasts'); w.game.bus.emit('station', { p, bld: e, inst: null }); } w.touch(e);
}
export function settle(w: World, e: BldEnt, owner: string, b: BeastInst, work?: WorkKind) {
  e.core = { inst: b, owner }; e.data._core = { uid: b.uid, pid: owner }; b.at = 'bld:' + e.data.uid; const sp = getSpecies(b.sp);
  if (e.def.func.t === 'runepillar') Object.assign(e.data, { sp: b.sp, name: b.nick || sp?.name, lv: b.lv, runes: [b.sp, b.rune2].flatMap(s => s ? getSpecies(s)?.rune.name ?? [] : []), r: RUNE_R });
  else { const o = pillarWorks(b); e.data.work = work && o.includes(work) ? work : o[0]; specOf(w, e); }
  w.touch(e);
}
for (const t of ['pillar', 'runepillar'] as const) bldHooks.set(t, {
  init(w, e) { e.data.runes ??= []; if (t === 'runepillar') e.data.r = RUNE_R; const c = e.data._core as { uid: string; pid: string } | undefined, b = c && instOf(w.game, c.pid, c.uid); if (c && b && getSpecies(b.sp)) settle(w, e, c.pid, b, e.data.work); else delete e.data._core; },
  gone(w, e) { eject(w, e); },
});
const detail = (w: World, e: BldEnt) => { if (!e.core) return undefined; const b = e.core.inst; return { owner: e.core.owner, uid: b.uid, lines: e.def.func.t === 'pillar' ? specOf(w, e).spec.lines : undefined, levels: e.def.func.t === 'pillar' ? Object.fromEntries(pillarWorks(b).map(k => [k, workLevel(b, k)])) : undefined, hunger: Math.round(b.hunger), mood: Math.round(b.mood) }; };
onInteract('bld:pillar', (w, p, e: BldEnt, act, arg) => {
  if (!reach(p, e)) return;
  if (act === 'work') { if (!e.core || !(e.data.opts as WorkKind[]).includes(arg as WorkKind) || e.data.work === arg) return; e.data.work = arg; delete e.data.note; specOf(w, e); w.touch(e); svc.toast(p, `${e.data.name} 转为「${WORK_INFO[arg as WorkKind].name}」`, 'good'); }
  openUi(w, p, e, 'pillar', detail(w, e));
});
onInteract('bld:runepillar', (w, p, e: BldEnt) => { if (reach(p, e)) openUi(w, p, e, 'runepillar', detail(w, e)); });

// ───── 作业 ─────
interface Job { w: World; e: BldEnt; b: BeastInst; rt: Rt; spec: FacilitySpec; eff: number; n: number; /** 等效作业轮数（离线推进时 >1） */ times: number; off: boolean }
const each = <T,>(w: World, e: BldEnt, r: number, f: (x: never, d: number) => T | undefined): T[] => { const o: T[] = []; w.each(e.x, e.z, r, (x, d) => { const v = f(x as never, d); if (v !== undefined) o.push(v); }); return o; };
const plots = (j: Job, f: (q: Plot) => boolean) => each(j.w, j.e, j.spec.radius, (q: Plot) => q.kind === 'plot' && f(q) ? q : undefined);
const master = (j: Job) => ownerOf(j.w.game, j.e.core!.owner);
/** 所得入箱：离线推进时放不下的作废，在线则落在 at 处；入箱的份额记作主人采得 */
const store = (j: Job, s: ItemStack, at: { x: number; y: number; z: number }) => credit(master(j), 'gather', s.id, j.off ? s.n - stash(j.w, j.e.x, j.e.z, s) : stashOrDrop(j.w, at.x, at.y, at.z, s));
const sinkOf = (j: Job) => (s: ItemStack) => { const n = s.n * (j.spec.dbl > 0 && j.w.rng.chance(j.spec.dbl) ? 2 : 1); store(j, { ...s, n }, { x: j.e.x + 1, y: j.e.y + 0.6, z: j.e.z + 0.6 }); };
const element = (b: BeastInst) => getSpecies(b.sp)?.element ?? 'wood';
const ctxOf = (j: Job, sink?: CastCtx['sink']): CastCtx => svc.makeCtx(null, element(j.b), { key: 'facility', species: j.b.sp, ox: j.e.x, oy: j.e.y + 2, oz: j.e.z, sink }) ?? ({ key: 'facility', element: element(j.b), sink } as CastCtx);

const WILD: Record<'chop' | 'mine', NodeDef['kind'][]> = { chop: ['tree'], mine: ['rock', 'ore', 'crystal'] };
/** 采伐/采掘：先取半径内真实资源点；都采尽时灵兽会走远些，零星带回本界的基础产物 */
function gather(j: Job, kind: 'chop' | 'mine'): number {
  const { w, e, spec } = j, tier = 1 + Math.floor(j.b.lv / 12), sink = sinkOf(j), ctx = ctxOf(j, sink), fx: WorldFx = { [kind]: 1.2 * j.eff }; let left = j.n * j.times, done = 0;
  const l = each(w, e, spec.radius, (q: NodeEnt, d) => q.kind === 'node' && q.hp > 0 && !q.temp && q.def.kind !== 'lock' && q.def.need.includes(kind) && q.def.tier <= tier ? { q, d } : undefined).sort((a, b) => a.d - b.d).map(v => v.q);
  for (let i = 0; i < l.length && left > 0; i++) { const q = l[i]; let guard = 0; while (left > 0 && q.hp > 0 && guard++ < 60) { left--; done++; if (!svc.worldHit(w, null, q, fx, ctx)) break; if (!j.off) break; } }
  if (done && left <= 0) return done; if (l.length && !j.off) return done;
  j.rt.idle += j.eff * j.spec.interval * (left / Math.max(1, j.n)) * (j.off ? 0.35 : 1); const got = Math.floor(j.rt.idle / 45); if (got < 1) return done; j.rt.idle -= got * 45;
  const pool = w.def.nodes.flatMap(k => { const d = getNode(k.id); return d && WILD[kind].includes(d.kind) && d.need.includes(kind) && d.tier <= tier && d.drops[0] ? [d.drops[0].item] : []; });
  sink({ id: pool.length ? w.rng.pick(pool) : kind === 'chop' ? 'wood' : 'stone', n: got }); return done + 1;
}
/** 搬运：散落物、工坊成品、牧场产物送入箱子 */
function haul(j: Job): number {
  const { w, e, spec } = j; let left = j.n * 2 * j.times, done = 0;
  const l = each(w, e, spec.radius, (d: any) => d.kind === 'drop' && !d.dead && !d.magnet && !(d.owner && (d.ownUntil ?? 0) > w.time) ? d : undefined);
  for (const d of l) { if (left <= 0) break; const n = stash(w, e.x, e.z, d.stack); if (n === d.stack.n) continue; if (!d.from) credit(master(j), 'gather', d.stack.id, d.stack.n - n); left--; done++; if (n <= 0) d.dead = true; else { d.stack.n = n; w.touch(d); } if (!j.off) magic(w, 'gather', d, 0.3); }
  for (const t of ['station', 'ranch'] as const) for (const k of ofType(w, t)) { const o = k.data.out as ItemStack[]; if (!o?.length || Math.hypot(k.x - e.x, k.z - e.z) > spec.radius + k.radius) continue; for (let i = o.length - 1; i >= 0 && left > 0; i--) { const n = stash(w, e.x, e.z, o[i]); if (n === o[i].n) continue; credit(master(j), 'gather', o[i].id, o[i].n - n); left--; done++; if (n <= 0) o.splice(i, 1); else o[i].n = n; } w.touch(k); }
  return done;
}
/** 技能中最大的弹体半径 */
const shotR = (ops: SkillOp[]): number => ops.reduce((m, o) => Math.max(m, o.op === 'proj' ? o.radius : 0), 0.3);
/** 立柱没有身体：位移与环绕招式改为原地横扫，后续效果(落点/齐射)按原节奏接上 */
const rooted = (ops: SkillOp[]): SkillOp[] => ops.flatMap((o): SkillOp[] => {
  if (o.op === 'launch') return []; if (o.op !== 'dash' && o.op !== 'blink' && o.op !== 'orbit') return [o];
  const t0 = o.delay ?? 0, orb = o.op === 'orbit', t1 = t0 + (o.op === 'dash' ? o.time : orb ? Math.min(1, o.dur) : 0), sweep = { delay: t0, element: o.element, shape: o.shape };
  const hit: SkillOp[] = !o.payload ? [] : orb ? [{ op: 'melee', reach: o.radius + 1.2, angle: 6.28, hits: Math.max(1, Math.min(4, Math.round(o.dur))), interval: 0.25, payload: o.payload, onHit: o.onHit, ...sweep }] : [{ op: 'melee', reach: 4, angle: 2.4, payload: o.payload, ...(o.op === 'dash' && { onHit: o.onHit }), ...sweep }];
  return [...hit, ...rooted((orb ? o.release : o.onEnd) ?? []).map(k => ({ ...k, delay: (k.delay ?? 0) + t1 }))];
});
/** 起手式的有效射程：直射弹体/光束可从柱顶远射，其余(近战、环绕、区域、天降)返回 0，由幻影贴近施展 */
const gunRange = (ops: SkillOp[]): number => { const o = ops.find(k => 'payload' in k && k.payload); return o?.op === 'proj' && o.pattern !== 'rain' && o.pattern !== 'ring' ? o.dist : o?.op === 'beam' ? o.length : 0; };
const stand = (s: CompiledSkill): CompiledSkill => ({ ...s, ops: rooted(s.ops) });
/** 镇守：以该灵兽的兵位幻技（含纹柱灵纹）为炮台；近身招式以幻影在敌人身前施展 */
export function guard(j: Job): number {
  const { w, e, spec, rt } = j; if (j.off || w.time < rt.guardAt) return 0; const R = spec.radius + 6;
  const foe = w.nearest(e.x, e.z, R, u => { if (u.kind === 'raider') return true; if (u.kind !== 'beast' || (u.mode !== 'wild' && u.mode !== 'boss') || u.mood === 'sleep' || u.mood === 'capture' || (u as BeastEnt).ai?.submit) return false; return u.mood === 'angry' || (u.mode === 'wild' && getSpecies((u as BeastEnt).sp)?.temper === 'aggressive'); }); if (!foe) return 0;
  const s = rt.skill ??= stand(compileSkillPreview(j.b, 'weapon', runesNear(w, e).map(runeModsOf), w.game.save.players[e.core!.owner]?.lv ?? j.b.lv));
  // 无施法者的弹体与光束沿水平方向射出：炮口取敌人身体中心的高度，且须越过柱体自身的判定；高差过大、被墙挡住或已贴身时，改由幻影就地施展
  const d = Math.hypot(foe.x - e.x, foe.z - e.z), out = Math.atan2(foe.x - e.x, foe.z - e.z), sn = Math.sin(out), cs = Math.cos(out), mid = foe.y + foe.height * 0.5, clear = e.radius + shotR(s.ops) + 0.6, range = gunRange(s.ops), shoots = range > 0;
  const roomy = d > clear + 1, far = roomy && range >= d - clear && mid > e.y - 0.5 && mid < e.y + e.height + 1.5 && !rayCol(w, e.x + sn * clear, mid, e.z + cs * clear, foe.x, mid, foe.z, 'P', 0.2);
  const rot = shoots && !roomy ? out + Math.PI : out, gap = shoots ? 0 : 1.6, ox = far ? e.x + sn * clear : foe.x - sn * gap, oz = far ? e.z + cs * clear : foe.z - cs * gap;
  rt.guardAt = w.time + Math.max(spec.interval, s.cd * 0.7) / Math.max(1, boostOf(e));
  svc.castOps(w, null, s.ops, svc.makeCtx(null, s.element, { key: 'facility', skillId: `${j.b.sp}.weapon`, species: j.b.sp, atk: s.atk, spi: s.spi, procs: s.procs, mul: Math.min(2.5, 0.5 + 0.2 * j.eff), ox, oy: shoots ? mid - 0.85 : foe.y + 0.8, oz, ax: foe.x, ay: foe.y + foe.height * 0.5, az: foe.z, rot, target: foe.id }));
  w.fx({ f: 'text', x: e.x, y: e.y + e.height + 0.6, z: e.z, text: s.name, color: ELEMENT_INFO[s.element].color }); return 1;
}
const IDLE: Partial<Record<WorkKind, string>> = { water: '附近的作物都不缺水', grow: '附近没有正在生长的作物', reap: '附近没有成熟的作物', haul: '附近没有可搬运之物', guard: '四下太平' };
/** 执行一轮作业，返回有效作用数 */
function doWork(j: Job, kind: WorkKind): number {
  const { w, spec, eff } = j, total = j.n * j.times;
  switch (kind) {
    case 'water': { const l = plots(j, q => q.water < 0.65 && (!!q.crop || j.off)).sort((a, b) => a.water - b.water).slice(0, total); for (const q of l) { q.water = Math.min(1, q.water + 0.35 * eff * spec.dur); show(w, q); if (!j.off) magic(w, 'water', q, 0.3); } return l.length; }
    case 'grow': {
      const l = plots(j, q => !!q.crop && q.growth < 1); if (!l.length) return 0; w.rng.shuffle(l); const el = element(j.b), k = total / l.length;
      if (k > 1) { for (const q of l) { boostGrow(q, 6 * eff * k * (w.rng.chance(spec.dbl) ? 2 : 1)); addBoost(w, q, el, 0.1 * Math.min(10, k)); show(w, q); } return l.length; }
      for (const q of l.slice(0, total)) { boostGrow(q, 6 * eff * (w.rng.chance(spec.dbl) ? 2 : 1)); addBoost(w, q, el, 0.1); if (q.quality < 3) q.quality = Math.min(3, q.quality + 0.012 * eff); show(w, q); magic(w, 'plant', q, 0.3); } return Math.min(l.length, total);
    }
    case 'reap': { const l = plots(j, ripe).slice(0, total); for (const q of l) { const r = harvest(w, q, { sink: s => store(j, s, { x: q.x, y: q.y + 0.4, z: q.z }), replant: true, dbl: spec.dbl, quiet: j.off }); if (r) credit(master(j), 'harvest', r.crop, r.n); } return l.length; }
    case 'chop': case 'mine': return gather(j, kind);
    case 'haul': return haul(j);
    case 'guard': return guard(j);
    default: return 0;
  }
}
/** 持续性工种 -> 环境场与供电 */
export function refreshFields(w: World): Gen[] {
  const h = home(w), gens: Gen[] = []; h.fields = [];
  for (const e of pillarsOn(w)) {
    const { spec } = specOf(w, e), k = boostOf(e) * (e.core!.inst.hunger <= 0 ? 0.5 : 1);
    const put = (kind: WorkKind, eff: number) => { if (kind === 'power') gens.push({ x: e.x, z: e.z, r: spec.radius, cap: 2 * eff }); else if (kind === 'heat' || kind === 'cool' || kind === 'light' || kind === 'craft' || kind === 'ranch') h.fields.push({ kind, x: e.x, z: e.z, r: spec.radius * (kind === 'light' ? Math.min(1.5, spec.dur) : 1), eff: Math.min(8, eff) }); };
    put(e.data.work, spec.eff * k); if (spec.extraWork) put(spec.extraWork, Math.max(0.6, spec.eff * EXTRA) * k);
    if (spec.shield > 0) h.fields.push({ kind: 'ward', x: e.x, z: e.z, r: spec.radius, eff: spec.shield });
  }
  return gens;
}
/** 推进单座灵枢柱。offline=离线推进（多轮合并、无特效、镇守无效） */
export function tickPillar(w: World, e: BldEnt, dt: number, offline = false) {
  const b = e.core!.inst, rt = specOf(w, e), spec = rt.spec, own = ownerOf(w.game, e.core!.owner), k = boostOf(e) * (b.hunger <= 0 ? 0.5 : 1);
  b.hunger = Math.max(0, b.hunger - dt / 36); if (b.hunger < 65) feedFrom(w, e.x, e.z, 4, b);
  const goal = b.hunger < 20 ? 20 : 62; if (b.mood > goal ? b.hunger < 20 : true) b.mood += Math.sign(goal - b.mood) * Math.min(Math.abs(goal - b.mood), dt * 0.02);
  rt.t += dt * k; if (rt.t < spec.interval) return; const rounds = Math.max(1, Math.floor(rt.t / spec.interval)); rt.t -= rounds * spec.interval;
  const job: Job = { w, e, b, rt, spec, eff: spec.eff, n: spec.parallel, times: offline ? rounds : Math.min(3, rounds), off: offline }; const kind = e.data.work as WorkKind;
  let did = PASSIVE.has(kind) ? 0.4 : doWork(job, kind);
  if (spec.extraWork && !PASSIVE.has(spec.extraWork)) did += doWork({ ...job, eff: Math.max(0.6, spec.eff * EXTRA), n: Math.max(1, Math.round(spec.parallel * EXTRA)) }, spec.extraWork);
  if (!offline) note(w, e, did ? undefined : IDLE[kind]);
  if (spec.shield > 0) for (const q of home(w).all) if (q.hp < q.def.hp && !q.data.world && Math.hypot(q.x - e.x, q.z - e.z) <= spec.radius) { q.hp = Math.min(q.def.hp, q.hp + q.def.hp * 0.01 * spec.shield * job.times); w.touch(q); }
  if (!did) return;
  if (spec.mood) b.mood = Math.max(0, Math.min(100, b.mood + spec.mood * job.times));
  rt.xp += Math.min(4, 1.5 * did) * job.times; rt.mastery += 0.1 * job.times; if (b.bond < 100) b.bond = Math.min(100, b.bond + 0.01 * job.times); if (rt.xp >= 12) { reward(own, b, rt); }
  if (!offline && w.time >= rt.fxAt) { rt.fxAt = w.time + 3; w.fx({ f: 'op', op: 'nova', src: e.id, x: e.x, y: e.y + 0.1, z: e.z, rot: 0, el: element(b), p: { radius: spec.radius, facility: true, work: kind } }); w.fx({ f: 'magic', s: 'work', x: e.x, y: e.y + e.height, z: e.z, el: element(b) }); }
}
/** 驻守成长：主人在线走正常升级流程；离线先记入经验，上线后随下一次成长结算 */
function reward(own: PlayerEnt | undefined, b: BeastInst, rt: Rt) {
  const xp = Math.floor(rt.xp), m = Math.floor(rt.mastery); rt.xp -= xp; rt.mastery -= m;
  if (own) { svc.addBeastXp(own, b, xp); if (m) svc.addMastery(own, b, m); } else { b.xp += xp; b.mastery = Math.min(9999, b.mastery + m); }
}
