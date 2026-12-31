/** 种田：开垦、播种、浇灌、催熟、元素变异、收割、反应特例、野兽偷食、存档 */
import type { CropDef, Element } from '../../shared/types';
import type { Aim } from '../../shared/protocol';
import type { BldEnt, CastCtx, DropEnt, PlayerEnt } from '../ents';
import type { System, World } from '../world';
import { getCrop, getItem, getReaction, getSpecies } from '../../shared/data';
import { clamp } from '../../shared/math';
import { svc } from '../services';
import { onGroundFx, onInteract, onItemUse, onWorldHit } from '../registry';
import { alive, every, playerOf } from './progress/priv';
import { bagOf } from './progress/bag';
import { bldHooks, byUid, home, litAt, magic, pulse, SLICES, type Plot } from './home/common';
import { isNight } from './home/amenities';
import { addBoost, addPlot, bedSpots, MAX_PLOTS, boostGrow, growPlot, harvest, removePlot, ripe, show, sow, till, wither, type GrowEnv } from './home/plots';

const RAIN = new Set(['rain', 'storm', 'spiritrain']), PLANT_REACH = 7, COLD_MAX = 120;
/** 工具/徒手（不带元素意义，战斗中也可用） */
const byHand = (ctx?: CastCtx) => !ctx || ctx.key === 'basic' && (ctx.skillId === 'hand' || !!ctx.skillId?.startsWith('tool:'));
const plotsIn = (w: World, x: number, z: number, r: number): Plot[] => { const o: Plot[] = []; w.each(x, z, r, e => { if (e.kind === 'plot') o.push(e as Plot); }); return o; };
const nearestPlot = (w: World, x: number, z: number, r: number, f: (e: Plot) => boolean) => { let b: Plot | undefined, bd = r; w.each(x, z, r, (e, d) => { if (e.kind === 'plot' && d <= bd && f(e as Plot)) { b = e as Plot; bd = d; } }); return b; };
/** 优先瞄准点，其次身前/脚边 */
const aimPlot = (w: World, p: PlayerEnt, a: Aim, f: (e: Plot) => boolean) => { const e = nearestPlot(w, a.x, a.z, 1.4, f); return e && Math.hypot(e.x - p.x, e.z - p.z) <= PLANT_REACH ? e : nearestPlot(w, p.x + Math.sin(p.rot) * 0.8, p.z + Math.cos(p.rot) * 0.8, 1.6, f); };

// ───── 开垦 ─────
onGroundFx((w, src, x, z, r, fx, ctx) => {
  if (!(fx.till! > 0) || w.tier > 0 || ctx?.idle) return; const p = playerOf(w, src), owner = ctx?.array?.owner ?? p?.pid; if (!owner) return;
  // 岩系幻技在战斗中不翻地，免得野外遍地田垄；用锄头或脱战施放才开垦。随行灵兽只在田边顺手翻土
  if (p && !byHand(ctx) && w.time - Math.max(p.lastCombat, p.lastHurt, src?.lastCombat ?? -99, src?.lastHurt ?? -99) < 4) return;
  if (src?.kind === 'beast' && !plotsIn(w, x, z, r + 2).length) return;
  // 砸在树木矿石上的力道被它们承受，不翻动周围土地
  if (!byHand(ctx)) { let node = false; w.each(x, z, r + 1.2, e => { if (e.kind === 'node' && e.hp > 0 && e.def.kind !== 'bush' && e.def.kind !== 'herb' && e.def.kind !== 'fish') node = true; }); if (node) return; }
  const why: { s?: string } = {}, n = till(w, x, z, r, Math.max(1, Math.round(fx.till! * 3)), owner, why);
  if (p && !n && why.s && byHand(ctx) && every(p, 'till', 2)) svc.toast(p, why.s, 'bad');
});
// ───── 播种 / 施肥 ─────
onItemUse('plant', (w, p, item, _slot, aim) => {
  const c = item.seed && getCrop(item.seed.crop); if (!c || !alive(p)) return false;
  const e = aimPlot(w, p, aim, q => !q.crop); if (!e) { if (every(p, 'sow', 1.5)) svc.toast(p, '附近没有空地：选着种子对平地按攻击就会翻地，或搭一座种植床', 'bad'); return false; }
  if (!sow(w, e, c.id, p.pid)) return false; svc.addXp(p, 1); return true;
});
onItemUse('fert', (w, p, item, _slot, aim) => {
  const f = item.fert; if (!f || !alive(p)) return false; const e = aimPlot(w, p, aim, q => !q.fert && !ripe(q));
  if (!e) { if (every(p, 'fert', 1.5)) svc.toast(p, '附近没有可施肥的地块（每茬只能施一次）', 'bad'); return false; }
  e.fert = true; e.quality += f.quality; boostGrow(e, f.grow); show(w, e, true); magic(w, 'plant', e, 0.2); return true;
});
/** 在圆内空地播下背包里的种子（手持种子优先），返回播种数 */
function sowArea(w: World, p: PlayerEnt, x: number, z: number, r: number): number {
  const l = plotsIn(w, x, z, r).filter(e => !e.crop); if (!l.length) return 0; l.sort((a, b) => Math.hypot(a.x - x, a.z - z) - Math.hypot(b.x - x, b.z - z));
  const seeds = [...new Set([p.hold, ...bagOf(p).map(s => s?.id)].filter((s): s is string => !!s && !!getItem(s)?.seed && !!getCrop(getItem(s)!.seed!.crop)))]; let n = 0;
  for (const e of l) { while (seeds.length && svc.count(p, seeds[0]) < 1) seeds.shift(); if (!seeds.length) break; if (svc.take(p, seeds[0], 1) && sow(w, e, getItem(seeds[0])!.seed!.crop, p.pid)) n++; }
  if (n) svc.addXp(p, n); return n;
}
Object.assign(svc, { sowArea });

// ───── 幻技与工具对作物的作用 ─────
/** 火气：喜火作物加速，其余轻微受损并被烤干；同一道火若带着光照、催生之力或水汽（蒸腾、融水），便是暖阳温雨，不伤苗也不夺水。元素反应的余热（火旋的热风、燎原的炭火……）是生活侧的奖赏，同样不伤苗：四象轮值这类自带火与风木的幻技才不会一边催苗一边烧苗 */
const scorch = (e: Plot, c: CropDef, n: number, sunny: boolean) => { if (c.likes === 'fire') boostGrow(e, 12 * n); else if (!sunny) { wither(e, 0.012 * Math.min(3, n)); e.water = Math.max(0, e.water - 0.08 * n); } };
/** 寒气保鲜：喜冰作物加速；所有作物在一段时间内不再蒸发水分、野兽不来啃，此间收割品质更好 */
const chillHit = (e: Plot, c: CropDef, n: number) => { if (c.likes === 'ice' && e.growth < 1) boostGrow(e, 12 * n); e.cold = Math.min(COLD_MAX, (e.cold ?? 0) + 15 * n); };
onWorldHit('plot', (w, src, e: Plot, fx, ctx?: CastCtx) => {
  const p = playerOf(w, src); let ok = false;
  if (fx.water! > 0 && e.water < 1) { e.water = Math.min(1, e.water + fx.water!); ok = true; }
  const c = e.crop ? getCrop(e.crop) : undefined;
  if (c) {
    if (fx.light! > 0) { e.lit = Math.min(600, (e.lit ?? 0) + 60 * fx.light!); ok = true; }
    if (e.growth < 1) {
      if (fx.grow! > 0 && boostGrow(e, fx.grow!)) ok = true;
      if (fx.heat! > 0) { scorch(e, c, fx.heat!, ctx?.key === 'reaction' || fx.light! > 0 || fx.grow! > 0 || fx.water! > 0); ok = true; }
    }
    if (fx.chill! > 0 && ctx?.element !== 'water') { chillHit(e, c, fx.chill!); ok = true; }
    if (ctx && !byHand(ctx)) { addBoost(w, e, ctx.prism ?? ctx.element, clamp(ctx.world ?? 1, 0.5, 2)); ok = true; }
    if (fx.reap! >= 0.3 && !ctx?.idle && ripe(e) && harvest(w, e, { p, sink: ctx?.sink, array: ctx?.array, quiet: !!ctx?.array })) return true;
  }
  if (ok) show(w, e); return ok;
});
// ───── 元素反应特例（按元素对识别，不依赖反应 id） ─────
function replant(w: World, p: PlayerEnt | null, e: Plot, crop: string) {
  const c = getCrop(crop); if (!c || e.crop) return;
  if (p && svc.take(p, c.seed, 1)) { sow(w, e, crop, p.pid); return; }
  let d: DropEnt | undefined; w.each(e.x, e.z, 8, k => { if (!d && k.kind === 'drop' && getItem(k.stack.id)?.seed) d = k; });
  if (d) { if (sow(w, e, getItem(d.stack.id)!.seed!.crop, p?.pid)) { if (--d.stack.n <= 0) w.remove(d); else w.touch(d); } } else if (p) sowArea(w, p, e.x, e.z, 0.6);
}
function onReaction(w: World, id: string, x: number, z: number, p: PlayerEnt | null, ctx?: CastCtx) {
  const k = ctx?.array ? ctx.mul : 1;
  const d = getReaction(id); if (!d || w.tier > 0) return; const pair = d.pair.slice().sort().join('+'), r = d.worldRadius ?? 5;
  if (pair === 'wind+wood') for (const e of plotsIn(w, x, z, r)) { const crop = e.crop; if (ripe(e) && harvest(w, e, { p, array: ctx?.array })) replant(w, p, e, crop!); else if (!crop && p) sowArea(w, p, e.x, e.z, 0.6); }                 // 飞花：收割并补种
  else if (pair === 'light+water') for (const e of plotsIn(w, x, z, r)) { if (e.crop && !e.rainbow) { e.rainbow = true; e.quality += 1; show(w, e, true); magic(w, 'upgrade', e, 0.5); } }                                      // 虹霓：品质 +1（每茬一次）
  else if (pair === 'light+wood') for (const e of plotsIn(w, x, z, r)) { if (e.crop) { e.lit = Math.min(900, (e.lit ?? 0) + 300); boostGrow(e, 15); show(w, e); } }                                                            // 光合：夜间照长
  else if (pair === 'water+wood') for (const e of plotsIn(w, x, z, r)) { const c = e.crop && getCrop(e.crop); if (c) { e.water = Math.min(1, e.water + 0.3 * k); boostGrow(e, c.grow * 0.12 * k); show(w, e); } }                          // 繁生：大幅催熟
}

// ───── 徒手交互 ─────
onInteract('plot', (w, p, e: Plot, act) => {
  if (!alive(p) || Math.hypot(e.x - p.x, e.z - p.z) > PLANT_REACH) return; const c = e.crop ? getCrop(e.crop) : undefined;
  if (act === 'clear') { if (c) { e.crop = undefined; e.growth = 0; e.boost = {}; e.quality = 1; e.fert = false; e.dry = 0; show(w, e, true); } else if (e.bld === undefined) removePlot(w, e); return; }
  if (ripe(e)) { harvest(w, e, { p }); return; }
  if (!c) return svc.toast(p, '空地：手持种子即可播种');
  svc.toast(p, `${c.name} · 长势 ${Math.floor(e.growth * 100)}% · ${e.water <= 0 ? '已经干透，快浇水' : e.water < 0.3 ? '有些缺水' : '水分充足'}${e.cold ? ' · 寒气保鲜中' : ''}`, e.water <= 0 ? 'bad' : 'info');
});
// ───── 种植床 ─────
const bedPlots = (w: World, e: BldEnt) => [...home(w).plots].filter(q => q.bld === e.id);
bldHooks.set('plot', {
  init(w, e, fresh) { if (fresh) bedSpots(e).forEach((s, i) => addPlot(w, s.x, s.y, s.z, e.owner, e, i)); },
  gone(w, e, by) { for (const q of bedPlots(w, e)) { if (ripe(q)) harvest(w, q, { p: by, quiet: true }); removePlot(w, q); } },
});

// ───── 周期 ─────
const envNow = (w: World, night?: number): GrowEnv => ({ night: night ?? (isNight(w) ? 1 : 0), rain: RAIN.has(w.weather), spirit: w.weather === 'spiritrain', world: w.def.id });
/** 推进农田；night 给出夜晚占比（离线推进取平均 0.5，且不计天气）；turn 指定时只推进轮到的那一批 */
export function advanceFarm(w: World, dt: number, night?: number, turn = -1) {
  const env = envNow(w, night); if (night !== undefined) { env.rain = env.spirit = false; refreshLamps(w); }
  for (const e of [...home(w).plots]) { if (e.dead || (turn >= 0 && e.id % SLICES !== turn) || w.game.opts.attach && e.data?._lesson) continue; if (!growPlot(e, dt, env)) removePlot(w, e); else if (night === undefined) show(w, e); }
}
const refreshLamps = (w: World) => { for (const e of home(w).plots) e.lamp = !!e.crop && litAt(w, e.x, e.z); };
/** 食草/食果野兽会偷啃将熟的作物；稻草人 14m 内、玩家 9m 内不敢造次 */
function nibble(w: World) {
  const h = home(w); if (!h.plots.size) return; const guards = [...h.all].filter(e => e.def.id.includes('scarecrow'));
  for (const u of w.units.values()) {
    if (u.kind !== 'beast' || u.mode !== 'wild' || u.hp <= 0 || w.time - u.lastCombat < 10) continue; const d = getSpecies(u.sp); if (!d || d.temper === 'aggressive' || !d.ranch.feed.some(f => f === 'grass' || f === 'fruit')) continue;
    const e = nearestPlot(w, u.x, u.z, 5, q => q.growth > 0.6 && !!q.crop && !q.cold); if (!e || guards.some(g => Math.hypot(g.x - e.x, g.z - e.z) <= 14) || w.nearest(e.x, e.z, 9, q => q.kind === 'player') || !w.rng.chance(0.4)) continue;
    e.growth = Math.max(0.2, e.growth - 0.35); e.care = false; u.tame = Math.min(100, u.tame + 8); u.mood = 'happy'; w.touch(u); show(w, e, true); magic(w, 'eat', e, 0.3);
  }
}
type Saved = [x: number, y: number, z: number, owner: string, crop: string | 0, growth: number, water: number, quality: number, boost: Partial<Record<Element, number>>, dry: number, flags: number, liked: number, lit: number, bed?: string, slot?: number];
const r3 = (v: number) => Math.round(v * 1000) / 1000;
export const farmSystem: System = {
  id: 'farm',
  register(g) { g.bus.on('reaction', ev => onReaction(ev.w, ev.id, ev.x, ev.z, playerOf(ev.w, ev.src), ev.ctx)); },
  tick(w, dt) { if (w.tier > 0 || !home(w).plots.size) return; if (pulse(w, 'lamp', dt, 3)) refreshLamps(w); advanceFarm(w, dt * SLICES, undefined, home(w).turn); if (pulse(w, 'nibble', dt, 15)) nibble(w); },
  save(w) {
    const uid = new Map([...home(w).all].map(e => [e.id, e.data.uid as string]));
    return [...home(w).plots].filter(e => !e.dead).map(e => [e.x, r3(e.y), e.z, e.owner, e.crop ?? 0, e.growth >= 1 ? 1 : Math.min(0.999, r3(e.growth)), r3(e.water), r3(e.quality), { ...e.boost }, Math.round(e.dry), (e.fert ? 1 : 0) | (e.care ? 2 : 0) | (e.rainbow ? 4 : 0), r3(e.liked ?? 0), Math.round(e.lit ?? 0), ...(e.bld !== undefined ? [uid.get(e.bld), e.slot] : [])] as Saved);
  },
  load(w, l: Saved[]) {
    const beds = new Map<string, Set<number>>();
    for (const s of l.slice(0, MAX_PLOTS * 4)) {
      const bed = s[13] ? byUid(w, s[13]) : undefined; if (s[13] && !bed) continue; const e = addPlot(w, s[0], s[1], s[2], s[3], bed, s[14]);
      if (bed) { let k = beds.get(s[13]!); if (!k) beds.set(s[13]!, k = new Set()); k.add(s[14]!); }
      if (s[4] && getCrop(s[4])) { e.crop = s[4]; e.growth = s[5]; } e.water = s[6]; e.quality = s[7]; e.boost = { ...s[8] }; e.dry = s[9]; e.fert = !!(s[10] & 1); e.care = !!(s[10] & 2); e.rainbow = !!(s[10] & 4); e.liked = s[11]; e.lit = s[12]; show(w, e, true);
    }
    for (const e of home(w).all) if (e.def.func.t === 'plot') bedSpots(e).forEach((s, i) => { if (!beds.get(e.data.uid)?.has(i)) addPlot(w, s.x, s.y, s.z, e.owner, e, i); });
  },
};
