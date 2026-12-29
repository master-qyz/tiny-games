/** 召唤物（图腾/灵体/灵兽/幻象）、召唤墙、可站立平台 */
import type { ActiveSlot, Element, PlatformOp, SkillOp, StatMods, SummonOp, WallOp, WorldFx } from '../../shared/types';
import { ELEMENT_WORLD } from '../../shared/data/elements';
import { getSpecies } from '../../shared/data';
import { clamp, TAU } from '../../shared/math';
import { pushOut } from '../../shared/physics';
import type { CastCtx, Ent, MiscEnt, PlayerEnt, SummonEnt, Unit } from '../ents';
import { svc } from '../services';
import type { World } from '../world';
import { wornView } from '../views';
import { cs, GRAV, here, hyp, MAX_PLATFORM, MAX_SUMMON, playerSide } from './state';
import { disabled, locked } from './status';
import { around, baseY, elOf, floorAt, helps, isFoe, nearestFoe, segUnit, type Pt } from './geom';
import { castOps, emit, pointOf, r2, self, strike } from './ops';
import { calmFx, nearestDrop, nearestLife } from './life';
import { hitWall } from './proj';

/** ops 的用途分析：always=无需目标也有意义（治疗/增益/领域/召唤），life=可用于采集的作用量 */
interface Use { always: boolean; life: WorldFx }
const uses = new WeakMap<SkillOp[], Use>();
export function useOf(ops: SkillOp[], el: Element): Use {
  let u = uses.get(ops); if (u) return u; u = { always: false, life: {} };
  const eat = (l: SkillOp[] | undefined) => { for (const o of l ?? []) {
    const p = 'payload' in o ? o.payload : undefined;
    if (p) { if (helps(p)) u!.always = true; for (const [k, v] of Object.entries(p.world ?? ((p.gauge ?? 1) > 0 ? ELEMENT_WORLD[p.element ?? o.element ?? el] : {}))) u!.life[k as keyof WorldFx] = (u!.life[k as keyof WorldFx] ?? 0) + v; }
    if (o.op === 'buff' || o.op === 'launch' || o.op === 'platform' || o.op === 'summon' || (o.op === 'special' && !['devour', 'bubble', 'swap', 'capture', 'dream', 'timestop', 'taunt', 'coinrain'].includes(o.id))) u!.always = true;
    for (const k of ['onHit', 'onEnd', 'onTick', 'release', 'ops'] as const) if (k in o) eat((o as unknown as Record<string, SkillOp[]>)[k]);
  } };
  eat(ops); uses.set(ops, u); return u;
}

const COPY: (keyof StatMods)[] = ['crit', 'critDmg', 'dmgDealt', 'reaction', 'healing'];
const inherit = (c: Unit | null): StatMods => { const m: StatMods = {}; if (c) for (const k in c.stats.mods) if (COPY.includes(k as keyof StatMods) || k.startsWith('dmg_')) m[k as keyof StatMods] = c.stats.mods[k as keyof StatMods]; return m; };
const NAMES = { totem: '灵枢图腾', spirit: '召灵', beast: '幻兽', clone: '分身', decoy: '蜃影' };
/** 创建召唤单位。hp：≤10 视为施法者生命上限的倍率，否则为绝对值 */
export function makeSummon(w: World, c: Unit | null, ctx: CastCtx, o: { form: SummonEnt['form']; at: Pt; dur: number; hp: number; shape: string; ops: SkillOp[]; interval: number; reach: number; species?: string; scale?: number; taunt?: boolean; el: Element; extra?: Partial<SummonEnt> }): SummonEnt {
  const st = cs(w), sp = o.species ? getSpecies(o.species) : undefined, scale = o.scale ?? 1, size = sp ? Math.min(3, sp.body.size) : o.form === 'totem' ? 1.8 : o.form === 'spirit' ? 0.7 : 1.5, maxHp = Math.max(5, o.hp <= 10 ? o.hp * (c?.stats.maxHp ?? 200) : o.hp);
  const stats = { maxHp, atk: ctx.atk, def: c?.stats.def ?? 10, spi: ctx.spi, mods: inherit(c) };
  const s = w.add<SummonEnt>({ kind: 'summon', form: o.form, shape: o.shape, x: o.at.x, y: o.at.y, z: o.at.z, rot: ctx.rot, radius: clamp(size * scale * 0.35, 0.25, 1.4), height: size * scale, name: sp?.name ?? NAMES[o.form], lv: c?.lv ?? 1, faction: c?.faction ?? 'player', team: c?.team ?? 'P', hp: maxHp, base: { ...stats, mods: { ...stats.mods } }, stats, shield: 0, element: o.el, gauges: {}, statuses: [], buffs: [], anim: 'idle', animLock: 0, vx: 0, vy: 0, vz: 0, cds: {}, lastHurt: -99, lastCombat: -99, dmgBy: {}, owner: c?.id ?? 0, interval: Math.max(0.15, o.interval), next: w.time + Math.min(0.5, o.interval), reach: o.reach, ops: o.ops, ctx: { ...ctx, nested: false, hitSet: undefined }, taunt: o.taunt, sp: o.species, scale, expire: w.time + clamp(o.dur, 0.3, 180), ...o.extra });
  st.summons.push(s.id); const mine = st.summons.filter(i => { const u = w.unit(i); return u?.kind === 'summon' && u.owner === s.owner; });
  if (st.summons.length > MAX_SUMMON || mine.length > 16) { const id = st.summons.length > MAX_SUMMON ? st.summons[0] : mine[0], old = w.unit(id); st.summons = st.summons.filter(i => i !== id); if (old) old.dead = true; }
  return s;
}
export function spawnSummons(w: World, c: Unit | null, op: SummonOp, ctx: CastCtx) {
  const n = clamp(Math.round(op.count), 1, 12), el = op.element ?? ctx.prism ?? ctx.element, near = op.kind === 'spirit' && (!op.at || op.clone) && here(w, c), p = near ? { x: c.x, y: c.y, z: c.z } : pointOf(w, c, op, ctx, 'aim'), hp = op.hp ?? (op.kind === 'totem' || op.clone ? 0.35 : op.kind === 'beast' ? 0.45 : 0.2), form = op.clone ? 'clone' : op.kind;
  for (let i = 0; i < n; i++) {
    const a = ctx.rot + i / n * TAU, q = n === 1 && !near ? 0 : near ? 1.6 : 1.1 + n * 0.15, x = p.x + Math.sin(a) * q, z = p.z + Math.cos(a) * q;
    const s = makeSummon(w, c, ctx, { form, at: { x, y: baseY(w, x, z, p.y + 0.5), z }, dur: op.dur, hp, shape: op.shape ?? (op.kind === 'totem' ? 'totem' : op.kind === 'beast' ? 'wolf' : 'orb'), ops: op.ops, interval: op.interval, reach: op.reach, species: op.species, scale: op.scale, taunt: op.taunt, el });
    if (op.clone) dress(w, s, c); s.next += i * 0.12; emit(w, c, op, el, s, ctx.rot, { kind: form, dur: op.dur, ent: s.id, reach: op.reach, species: op.species }, s.id); if (op.taunt) tauntFrom(w, s, Math.max(8, op.reach));
  }
}
const gearOf = (p: PlayerEnt) => { const lo = p.save.presets[p.save.preset] ?? {}, sp = (k: ActiveSlot) => p.save.beasts.find(b => b.uid === lo[k])?.sp; return { weapon: sp('weapon'), armor: sp('armor'), wing: sp('wing'), relic: sp('relic'), wear: wornView(p.save.wear) }; };
/** 分身/幻象换上施法者的外形 */
export function dress(w: World, s: SummonEnt, c: Unit | null) {
  if (c?.kind === 'player') { s.look = c.save.look; s.gear = gearOf(c); s.name = c.name; } else if (c?.kind === 'raider') { s.look = c.look; s.gear = c.gear; s.name = c.name; }
  else if (c?.kind === 'beast') { s.sp = c.sp; s.name = c.name; s.height = c.height; s.radius = Math.min(1.4, c.radius); s.scale = c.scale; } w.touch(s);
}
export const tauntFrom = (w: World, s: Unit, r: number, dur = 2.5) => { let n = 0; for (const u of around(w, s.x, s.y, s.z, r, u => svc.hostile(s, u))) { svc.taunt(w, u, s, dur); n++; } return n; };
/** 召唤物被击破或到期 */
export function summonDied(w: World, s: SummonEnt) { if (s.dead) return; s.dead = true; w.fx({ f: 'die', id: s.id, x: s.x, y: s.y, z: s.z }); s.onExpire?.(); }

export function tickSummons(w: World, dt: number) {
  const st = cs(w); if (!st.summons.length) return; let i = 0;
  st.summons = st.summons.filter(id => {
    const s = w.unit(id); if (!s || s.dead || s.kind !== 'summon') return false; const o = s.owner ? w.unit(s.owner) : undefined; if (s.owner && !o && s.ctx.key !== 'facility') { s.dead = true; w.fx({ f: 'die', id: s.id, x: s.x, y: s.y, z: s.z }); return false; }
    act(w, s, o, dt, i++); return true;
  });
}
function act(w: World, s: SummonEnt, o: Unit | undefined, dt: number, idx: number) {
  if (s.animLock > 0) s.animLock -= dt; const stun = disabled(s), use = useOf(s.ops, s.ctx.element), job = calmFx(use.life, s.ctx), pl = playerSide(s, s.ctx), mob = s.form === 'beast' || s.form === 'clone';
  if (s.taunt && Math.floor((w.time + idx * 0.13) / 2) !== Math.floor((w.time + idx * 0.13 - dt) / 2)) tauntFrom(w, s, Math.max(8, s.reach));
  let foe: Unit | undefined, life: Ent | undefined;
  if (s.ops.length && (mob || w.time >= s.next)) {
    const c = mob && o ? o : s, r = mob ? 16 : s.reach; foe = o?.kind === 'player' ? w.unit(o.aim.target) : undefined; if (foe && (!isFoe(s, s.ctx, foe) || hyp(foe.x - c.x, foe.z - c.z) > r + foe.radius)) foe = undefined;
    foe ??= nearestFoe(w, s, s.ctx, c.x, c.y, c.z, r); if (!foe && pl) life = nearestLife(w, c.x, c.z, mob ? 11 : s.reach, job) ?? (mob && o && job.gust ? nearestDrop(w, c.x, c.z, 11, 2.6) : undefined);      // 没活可干时去叼散落的掉落物
  }
  const tgt = foe ?? life;
  if (s.form === 'spirit' && o) { const a = w.time * 1.1 + idx * 2.1, x = o.x + Math.sin(a) * 1.7, z = o.z + Math.cos(a) * 1.7, k = Math.min(1, dt * 6); if (!stun) { s.x += (x - s.x) * k; s.z += (z - s.z) * k; s.y += (o.y + 0.9 - s.y) * k; s.rot = tgt ? Math.atan2(tgt.x - s.x, tgt.z - s.z) : a + Math.PI / 2; if (s.animLock <= 0) s.anim = 'fly'; } }
  else if (mob && !stun && !locked(s)) {
    let gx: number | undefined, gz = 0, stop = 0; if (tgt) { gx = tgt.x; gz = tgt.z; stop = Math.max(0.6, s.reach * 0.75) + tgt.radius; } else if (o) { const a = idx * 1.9 + o.rot + Math.PI * 0.75; gx = o.x + Math.sin(a) * 2.4; gz = o.z + Math.cos(a) * 2.4; stop = 0.8; if (hyp(o.x - s.x, o.z - s.z) > 30) { s.x = gx; s.z = gz; s.y = baseY(w, gx, gz, o.y); } }
    if (gx !== undefined) { const dx = gx - s.x, dz = gz - s.z, d = hyp(dx, dz); if (d > stop) walk(w, s, dx / d, dz / d, Math.min(d - stop, 7.5 * (1 + Math.max(-0.9, s.stats.mods.move ?? 0)) * dt)); else if (s.animLock <= 0) s.anim = 'idle'; if (d > 0.3) s.rot = Math.atan2(dx, dz); }
  } else if (s.form === 'totem' || s.form === 'decoy') { const g = floorAt(w, s.x, s.z, s.y + 0.5); if (Number.isFinite(g) && s.y > g + 0.05) s.y = Math.max(g, s.y - GRAV * 0.3 * dt); if (tgt && !stun) s.rot = Math.atan2(tgt.x - s.x, tgt.z - s.z); }
  if (stun || !s.ops.length || w.time < s.next) return;
  if (tgt ? hyp(tgt.x - s.x, tgt.z - s.z) > s.reach + tgt.radius + 0.3 && !use.always : !use.always) { s.next = w.time + 0.2; return; }
  s.next = w.time + s.interval; s.anim = 'attack'; s.animLock = 0.3; const a: Pt = tgt ?? o ?? { x: s.x + Math.sin(s.rot) * 3, y: s.y, z: s.z + Math.cos(s.rot) * 3 };
  castOps(w, s, s.ops, { ...s.ctx, ax: a.x, ay: a.y, az: a.z, target: tgt?.id, rot: tgt ? Math.atan2(tgt.x - s.x, tgt.z - s.z) : s.rot, ox: s.x, oy: s.y, oz: s.z });
}
function walk(w: World, s: SummonEnt, dx: number, dz: number, l: number) {
  const f = floorAt(w, s.x + dx * l, s.z + dz * l, s.y + 0.8); if (!Number.isFinite(f)) return; const p = pushOut(w.cols, s.x + dx * l, s.z + dz * l, s.y, 0.4, 1.2);
  if (p.hit && hyp(p.x - s.x, p.z - s.z) < l * 0.3) { const a = pushOut(w.cols, s.x + dz * l, s.z - dx * l, s.y, 0.4, 1.2); s.x = a.x; s.z = a.z; } else { s.x = p.x; s.z = p.z; }
  s.y = floorAt(w, s.x, s.z, s.y + 0.8); if (!Number.isFinite(s.y)) s.y = f; if (s.animLock <= 0) s.anim = 'run';
}

// ───────── 召唤墙 ─────────
export function spawnWall(w: World, c: Unit | null, op: WallOp, ctx: CastCtx) {
  let p = pointOf(w, c, { ...op, range: op.range ?? 10 }, ctx, 'aim'); const s = self(w, c, ctx); if (op.at === 'self' || hyp(p.x - s.x, p.z - s.z) < 1.6) { const x = s.x + Math.sin(ctx.rot) * 2, z = s.z + Math.cos(ctx.rot) * 2; p = { x, y: baseY(w, x, z, s.y), z }; }
  const el = elOf(op.payload, ctx, op.element), dur = clamp(op.dur, 0.5, 120), hp = Math.max(60, ctx.spi * 12 * ctx.mul), l = cs(w).walls;
  const e = w.add<MiscEnt>({ kind: 'wall', x: p.x, y: p.y, z: p.z, rot: ctx.rot, radius: op.length / 2, height: op.height, r: op.length, h: op.height, el, owner: c?.id, team: c?.team ?? 'P', def: op.shape ?? 'wall', data: { _hp: hp }, expire: w.time + dur });
  e.onExpire = () => { w.fx({ f: 'end', id: e.id }, e.x, e.z); w.fx({ f: 'magic', s: 'shatter', x: e.x, y: e.y + 1, z: e.z, el, n: Math.round(op.length) }); };
  l.push({ id: e.id, caster: c, ctx, op, next: w.time }); if (l.length > 24) { const o = w.get(l.shift()!.id); if (o) o.dead = true; }
  emit(w, c, op, el, e, ctx.rot, { length: op.length, height: op.height, dur, ent: e.id }, e.id);
}
export function tickWalls(w: World) {
  const st = cs(w); if (!st.walls.length) return;
  st.walls = st.walls.filter(x => {
    const e = w.get<MiscEnt>(x.id); if (!e || e.dead) return false; if (w.time < x.next) return true; const first = !e.data._t; x.next = w.time + 0.8; e.data._t = 1;
    const px = Math.cos(e.rot) * e.r / 2, pz = -Math.sin(e.rot) * e.r / 2, a: Pt = { x: e.x - px, y: e.y + 0.8, z: e.z - pz }, b: Pt = { x: e.x + px, y: e.y + 0.8, z: e.z + pz };
    for (const u of around(w, e.x, e.y, e.z, e.r / 2 + 1, u => isFoe(x.caster, x.ctx, u) && segUnit(a.x, a.y, a.z, b.x, b.y, b.z, u, 0.9) >= 0)) {
      if (x.op.payload) strike(w, x.caster, u, x.op.payload, { ...x.ctx, ox: e.x, oy: e.y, oz: e.z, element: x.op.element ?? x.ctx.element }); else if (first) svc.hit(w, x.caster, u, { power: 0, gauge: 0, knock: 1.2 }, { ...x.ctx, ox: e.x, oy: e.y, oz: e.z });
    }
    return true;
  });
}
/** 范围攻击敲打敌方召唤墙 */
export function batterWalls(w: World, c: Unit | null, x: number, z: number, r: number, dmg: number) {
  const l = cs(w).walls; if (l.length) for (const k of [...l]) { const e = w.get<MiscEnt>(k.id); if (e && !e.dead && c && e.team !== c.team && hyp(e.x - x, e.z - z) < r + e.r / 2) hitWall(w, e, dmg); }
}

// ───────── 平台 ─────────
const PLAT_EL: Record<PlatformOp['kind'], Element> = { ice: 'ice', cloud: 'wind', vine: 'wood', light: 'light', rock: 'rock' };
export function spawnPlatforms(w: World, c: Unit | null, op: PlatformOp, ctx: CastCtx) {
  const n = clamp(Math.round(op.count ?? 1), 1, 30), s = self(w, c, ctx), p = pointOf(w, c, op, ctx, 'aim'), el = PLAT_EL[op.kind], up = op.up ?? 0, dur = clamp(op.dur, 0.5, 300);
  // 桥面高度：两端取站立点与落点高度，中段线性过渡且不埋入地形/水面
  const step = op.radius * 1.65, end = floorAt(w, p.x + 0.01, p.z, Math.max(s.y, p.y) + 1.5), y1 = Number.isFinite(end) && Math.abs(end - s.y) < 8 ? end : s.y;
  for (let i = 0; i < n; i++) {
    const nested = ctx.nested && !op.at, bx = n > 1 && !nested ? s.x : p.x, bz = n > 1 && !nested ? s.z : p.z, d = n > 1 ? (nested ? i : i + 0.9) * step : 0, x = bx + Math.sin(ctx.rot) * d, z = bz + Math.cos(ctx.rot) * d, f = floorAt(w, x, z, s.y + 1.5);
    if (ctx.key === 'reaction' && Number.isFinite(f) && Math.abs(f - s.y) < 1.2 && !w.isWater(x, z)) continue;      // 反应生成的桥只补在断崖与水面上
    if (n === 1 && c && op.at === 'self' && !ctx.nested && Number.isFinite(f) && c.y - f > 1) { platform(w, c, op, el, x, c.y - 0.15 + up, z, dur, ctx); continue; }      // 腾空时垫在脚下
    const y = Math.max(n > 1 ? s.y + (y1 - s.y) * Math.min(1, i / Math.max(1, n - 1)) : Number.isFinite(f) ? f : s.y, Number.isFinite(f) && !coveredBy(w, x, z) ? f + 0.06 : -1e9) + up; platform(w, c, op, el, x, y, z, dur, ctx);
  }
}
const coveredBy = (w: World, x: number, z: number) => { let k = false; w.each(x, z, 0.1, e => { if (e.kind === 'platform') k = true; }); return k; };
export function platform(w: World, c: Unit | null, op: PlatformOp, el: Element, x: number, y: number, z: number, dur: number, ctx: CastCtx) {
  const l = cs(w), old = l.platforms.map(i => w.get<MiscEnt>(i)).find(e => e && !e.dead && e.def === op.kind && hyp(e.x - x, e.z - z) < op.radius * 0.45 && Math.abs(e.y - y) < 0.7); if (old) { old.expire = Math.max(old.expire ?? 0, w.time + dur); return; }
  const e = w.add<MiscEnt>({ kind: 'platform', x, y, z, rot: ctx.rot, radius: op.radius, height: 0.4, r: op.radius, h: 0.4, el, owner: c?.id, team: c?.team ?? 'P', def: op.kind, data: {}, expire: w.time + dur });
  l.platforms.push(e.id); if (l.platforms.length > MAX_PLATFORM) { const o = w.get(l.platforms.shift()!); if (o) o.dead = true; }
  emit(w, c, op, el, e, ctx.rot, { kind: op.kind, radius: r2(op.radius), dur, ent: e.id }, e.id);
}
export const prunePlatforms = (w: World) => { const st = cs(w); if (st.platforms.length) st.platforms = st.platforms.filter(i => { const e = w.get(i); return !!e && !e.dead; }); };
