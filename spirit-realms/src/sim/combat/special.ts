/** SpecialOp：27 种专门效果。每种都保证「没有合适对象时仍有可感知的退化效果」 */
import type { ActiveSlot, Element, SkillOp, SpecialId, SpecialOp } from '../../shared/types';
import { clamp, TAU } from '../../shared/math';
import type { BeastEnt, CastCtx, Ent, MiscEnt, PlayerEnt, RaiderEnt, Unit } from '../ents';
import { isUnit } from '../ents';
import { svc } from '../services';
import type { World } from '../world';
import { cs, here, hyp, later, MAX_DEPTH, playerSide, uc } from './state';
import { addBuff, applyStatus, cleanse, disabled, getStatus, isBoss, removeBuff } from './status';
import { around, baseY, floorAt, friendly, isAlly, isFoe, nearestFoe, type Pt } from './geom';
import { deal, heal, hit } from './damage';
import { area, castOps, emit, nest, pointOf, r2, short } from './ops';
import { lifeHit } from './life';
import { eatProjs, freezeProjs } from './proj';
import { dress, makeSummon, tauntFrom } from './summon';
import { dash, firm, place, push } from './motion';

interface A { w: World; c: Unit | null; op: SpecialOp; ctx: CastCtx; p: Pt; r: number; dur: number; pow: number; el: Element; foes: (r?: number) => Unit[]; allies: (r?: number) => Unit[] }
type Fn = (a: A) => void | boolean;          // 返回 true 表示 ops 已由自身处理
const NEIGHBOR: Record<ActiveSlot, [ActiveSlot, ActiveSlot]> = { weapon: ['armor', 'wing'], wing: ['weapon', 'relic'], relic: ['wing', 'armor'], armor: ['relic', 'weapon'] };
/** 效果参数默认值 [radius, dur, power] */
const DEF: Partial<Record<SpecialId, [number, number, number]>> = {
  rewind: [6, 4, 1], mimic: [0, 0, 0.6], devour: [6, 0, 0.25], rebirth: [0, 12, 0.4], parry: [0, 1.2, 1], decoy: [8, 6, 1], timestop: [8, 2.5, 1], bubble: [3, 3, 0.2], magnet: [12, 0, 1], soulreap: [14, 12, 0.15], overclock: [8, 8, 0.6], dream: [7, 4, 0.15],
  portal: [1.2, 15, 1], cleanse: [8, 0, 1], reset: [0, 0, 0.35], taunt: [10, 4, 1], scan: [40, 15, 1], sow: [6, 0, 1], revive: [6, 0, 0.4], sprout: [2, 60, 1], weather: [0, 90, 1], capture: [7, 0, 0.1], coinrain: [4, 0, 1], burrow: [0, 2, 1], swap: [2, 0, 1], absorb: [8, 0, 0.1], link: [15, 10, 1],
};

export function special(w: World, c: Unit | null, op: SpecialOp, ctx: CastCtx) {
  const d = DEF[op.id] ?? [5, 5, 1], r = clamp(op.radius ?? d[0], 0, 80), dur = clamp(op.dur ?? d[1], 0, 600), pow = op.power ?? d[2], p = pointOf(w, c, op, ctx, 'aim'), el = op.element ?? ctx.prism ?? ctx.element, fn = FN[op.id]; if (!fn) return;
  if (!ctx.array) emit(w, c, op, el, p, ctx.rot, { id: op.id, radius: r2(r), dur: r2(dur), power: pow, count: op.count, arg: op.arg });
  const a: A = { w, c, op, ctx, p, r, dur, pow, el, foes: (q = r) => around(w, p.x, p.y, p.z, q, u => isFoe(c, ctx, u)), allies: (q = r) => around(w, p.x, p.y, p.z, q, u => isAlly(c, ctx, u)) };
  if (!fn(a) && op.ops) castOps(w, c, op.ops, nest(ctx, p));
}
const player = (c: Unit | null): PlayerEnt | undefined => c?.kind === 'player' ? c : undefined;
const live = (a: A): a is A & { c: Unit } => here(a.w, a.c) && a.c.hp > 0;
const scaled = (ctx: CastCtx, k: number): CastCtx => ({ ...ctx, mul: ctx.mul * k });
/** 半径内的资源点等生活实体（按距离排序） */
const lifes = (a: A, r: number, f: (e: Ent) => boolean) => { const l: [Ent, number][] = []; a.w.each(a.p.x, a.p.z, r + 1, (e, d) => { if (!isUnit(e) && f(e)) l.push([e, d]); }); return l.sort((x, y) => x[1] - y[1]).map(x => x[0]); };
const removeOps = (l: SkillOp[], id: SpecialId): SkillOp[] => l.filter(o => !(o.op === 'special' && o.id === id));

const FN: Record<SpecialId, Fn> = {
  rewind(a) {
    const { w } = a; if (!live(a)) return; const c = a.c, t = w.time - Math.max(0.5, a.dur || 4), l = c.trail ?? []; let s = l[0]; for (const q of l) if (q.t <= t + 0.01) s = q;
    if (s) { const hp = Math.min(s.hp, c.stats.maxHp); place(w, c, s.x, Math.max(s.y, baseY(w, s.x, s.z, s.y) - 0.5), s.z); if (hp > c.hp) heal(w, c, c, hp - c.hp, true); cleanse(w, c); }
    if (playerSide(c, a.ctx)) svc.regrowNodes(w, a.p.x, a.p.z, a.r, Math.round(a.op.count ?? 2));
    if (a.op.ops) castOps(w, c, a.op.ops, nest(a.ctx, { x: c.x, y: c.y, z: c.z })); return true;
  },
  mimic(a) {
    const { w, c, ctx } = a; if (ctx.depth >= MAX_DEPTH - 1) return true; const comp = (c as PlayerEnt | RaiderEnt | null)?.compiled, key = (ctx.key in NEIGHBOR ? ctx.key : ctx.skillId?.split('.')[1]) as ActiveSlot; let done = 0;
    if (comp) for (const k of NEIGHBOR[key] ?? (['weapon', 'relic'] as ActiveSlot[])) { const s = comp.skills[k], ops = s && removeOps(s.ops, 'mimic'); if (!s || !ops?.length) continue; done++; const x: CastCtx = { ...ctx, nested: false, atk: s.atk, spi: s.spi, element: s.element, procs: s.procs, mul: ctx.mul * a.pow, depth: ctx.depth + 1, prism: undefined }; later(w, done * 0.18, () => castOps(w, c, ops, x), c); }
    if (!done) { if (a.op.ops) return; area(w, c, a.p, 3.5, { power: 1.6 * a.pow, element: w.rng.pick(['shadow', 'light'] as Element[]) }, ctx); } return !!done || !a.op.ops;
  },
  devour(a) {
    const { w, c, ctx } = a, eat = (at: Pt, k: number) => {
      if (!live(a)) return; heal(w, a.c, a.c, a.c.stats.maxHp * 0.2 * k); const old = a.c.buffs.find(b => b.id === 'devour'), n = Math.min(8, ((old?.data?.n as number) ?? 0) + 1); addBuff(w, a.c, { id: 'devour', name: `饱腹 ×${n}`, dur: 25, stats: { atk: 0.07 * n, def: 0.04 * n }, data: { n } }); w.fx({ f: 'magic', s: 'devour', ...at, el: a.el, n });
    };
    const l = a.foes().filter(u => u.hp / u.stats.maxHp <= a.pow).sort((x, y) => x.hp - y.hp);
    if (l[0]) { const u = l[0], big = isBoss(u) || u.kind === 'player'; if (big) hit(w, c, u, { power: 3, element: a.el, crit: 1 }, ctx); else deal(w, u, u.hp + u.shield + 1, { src: c, el: a.el, crit: true, ctx }); eat(u, big ? 0.6 : 1); return; }
    if (playerSide(c, ctx)) { const e = lifes(a, a.r, e => e.kind === 'node' && e.hp > 0 && e.def.kind !== 'lock')[0]; if (e) { lifeHit(w, c, e, { mine: 12, chop: 12, reap: 12 }, scaled(ctx, 1), a.el); eat(e, 0.5); return; } }
    const u = a.foes()[0] ?? nearestFoe(w, c, ctx, a.p.x, a.p.y, a.p.z, a.r + 4); if (u) hit(w, c, u, { power: 1.8, element: a.el, leech: 0.3 }, ctx);
  },
  rebirth(a) { if (!live(a)) return true; applyStatus(a.w, a.c, { id: 'rebirth', dur: a.dur, power: a.pow }, a.c); uc(a.c).rebirth = { ops: a.op.ops ?? [], ctx: a.ctx }; return true; },
  parry(a) { if (!live(a)) return true; uc(a.c).parry = { until: a.w.time + a.dur, n: Math.max(1, Math.round(a.op.count ?? 1)), ops: a.op.ops ?? [], ctx: scaled(a.ctx, a.pow) }; addBuff(a.w, a.c, { id: 'parry', name: '弹反架势', dur: a.dur, stats: { dmgTaken: -0.2 } }); return true; },
  decoy(a) {
    const { w, c, ctx } = a, n = clamp(Math.round(a.op.count ?? 1), 1, 6), s = c ?? a.p;
    for (let i = 0; i < n; i++) {
      const an = ctx.rot + (i + 0.5) / n * TAU, q = n > 1 || hyp(a.p.x - s.x, a.p.z - s.z) < 1 ? 1.6 : 0, x = a.p.x + Math.sin(an) * q, z = a.p.z + Math.cos(an) * q;
      const d = makeSummon(w, c, ctx, { form: 'decoy', at: { x, y: baseY(w, x, z, a.p.y), z }, dur: a.dur, hp: 0.35, shape: a.op.shape ?? 'mirror', ops: [], interval: 1, reach: Math.max(8, a.r), taunt: true, el: a.el });
      dress(w, d, c);
      d.onExpire = () => { w.fx({ f: 'magic', s: 'decoyBurst', x: d.x, y: d.y, z: d.z, el: a.el }); if (a.op.ops) castOps(w, c, a.op.ops, nest(ctx, { x: d.x, y: d.y, z: d.z })); }; tauntFrom(w, d, Math.max(8, a.r), a.dur);
    }
    return true;
  },
  timestop(a) { for (const u of a.foes()) applyStatus(a.w, u, { id: 'timestop', dur: a.dur }, a.c, a.ctx.atk); freezeProjs(a.w, a.p.x, a.p.z, a.r, p => !!p.caster && !!a.c && p.caster.team !== a.c.team, a.dur); },
  bubble(a) {
    const { w, c, ctx } = a, n = Math.max(1, Math.round(a.op.count ?? 1)), l = a.foes(Math.max(2.5, a.r)).sort((x, y) => hyp(x.x - a.p.x, x.z - a.p.z) - hyp(y.x - a.p.x, y.z - a.p.z)).slice(0, n);
    for (const u of l) { applyStatus(w, u, { id: 'float', dur: a.dur }, c, ctx.atk); if (u.hp > 0) addBuff(w, u, { id: 'bubble', name: '泡牢', dur: a.dur, stats: { capture: a.pow } }); if (u.kind === 'player') push(w, u, 0, 0, 1.6); }
    if (playerSide(c, ctx)) for (const e of lifes(a, Math.max(4, a.r), e => e.kind === 'drop').slice(0, 20)) lifeHit(w, c, e, { gust: 6 }, ctx, 'wind');
  },
  magnet(a) {
    const { w, c, ctx } = a, r = a.r; if (!ctx.array) for (const u of a.foes()) { const dx = a.p.x - u.x, dz = a.p.z - u.z, d = hyp(dx, dz), k = Math.min(Math.max(0, d - 1.2), 7 * Math.max(0.4, a.pow)); if (d > 1.2) push(w, u, dx / d * k, dz / d * k); }
    if (playerSide(c, ctx)) {
      for (const e of lifes(a, r, e => e.kind === 'drop').slice(0, 60)) lifeHit(w, c, e, { gust: 10 }, ctx, 'wind');
      const mine = ctx.array ? { ...ctx, array: { ...ctx.array, pull: ctx.mul } } : ctx;
      for (const e of lifes(a, r, e => e.kind === 'node' && e.hp > 0 && (e.def.kind === 'ore' || e.def.kind === 'rock' || e.def.kind === 'crystal')).slice(0, 8))
        lifeHit(w, c, e, { mine: 2.5 * a.pow * (ctx.array ? ctx.mul : 1) }, mine, a.el);
    }
  },
  soulreap(a) {
    const { w, c, ctx } = a, id = c?.id ?? 0, l = cs(w).deaths.filter(d => w.time - d.t <= a.dur && !d.by.has(id) && hyp(d.x - a.p.x, d.z - a.p.z) <= a.r).slice(-10); for (const d of l) d.by.add(id);
    w.fx({ f: 'magic', s: 'souls', ...a.p, el: 'shadow', n: l.length }); if (live(a) && l.length) heal(w, a.c, a.c, ctx.spi * 0.4 * l.length); if (a.op.ops) castOps(w, c, a.op.ops, nest(scaled(ctx, 1 + a.pow * l.length), a.p)); return true;
  },
  overclock(a) { if (live(a)) applyStatus(a.w, a.c, { id: 'overclock', dur: a.dur, power: a.pow }, a.c); if (a.c) for (const u of a.allies()) if (u !== a.c) applyStatus(a.w, u, { id: 'overclock', dur: a.dur, power: a.pow * 0.5 }, a.c); if (playerSide(a.c, a.ctx)) svc.facilityBoost(a.w, a.p.x, a.p.z, a.r, 1 + a.pow, a.dur); },
  dream(a) {
    const { w, c, ctx } = a; for (const u of a.foes()) {
      applyStatus(w, u, { id: 'sleep', dur: a.dur }, c, ctx.atk); const s = getStatus(u, 'sleep'), acc = (u.buffs.find(b => b.id === 'dream')?.data?.acc as number) ?? 0; if (!s) continue; addBuff(w, u, { id: 'dream', name: '南柯', dur: s.left + 1, stats: { capture: a.pow }, data: { acc } });
      // 梦醒：累积伤害一次性爆发
      const b = u.buffs.find(b => b.id === 'dream'); later(w, s.left, () => { if (!here(w, u) || !u.buffs.includes(b!)) return; removeBuff(u, 'dream'); const n = (b!.data?.acc as number) ?? 0; if (n > 0 && u.hp > 0) { w.fx({ f: 'magic', s: 'dreamBurst', x: u.x, y: u.y, z: u.z, el: 'shadow' }); deal(w, u, n * 1.25, { src: c, el: 'shadow', crit: true, ctx: { ...ctx, depth: MAX_DEPTH } }); } });
    }
  },
  portal(a) {
    const { w, c, ctx } = a; if (!c) return; const near = hyp(a.p.x - c.x, a.p.z - c.z) < 3, b: Pt = near ? { x: c.x + Math.sin(ctx.rot) * 12, y: c.y, z: c.z + Math.cos(ctx.rot) * 12 } : a.p, f = floorAt(w, b.x, b.z, c.y + 8); if (!Number.isFinite(f)) { place(w, c, c.x, c.y, c.z); return; }
    const mk = (p: Pt, o: Pt) => w.add<MiscEnt>({ kind: 'portal', def: 'rift', x: p.x, y: p.y, z: p.z, rot: ctx.rot, radius: 1.1, height: 2.4, r: Math.max(1, a.r), h: 2.4, el: a.el, owner: c.id, team: c.team, data: { rift: true, tx: r2(o.x), ty: r2(o.y), tz: r2(o.z) }, expire: w.time + Math.max(1, a.dur) });
    const s: Pt = { x: c.x - Math.sin(ctx.rot) * 0.2, y: c.y, z: c.z - Math.cos(ctx.rot) * 0.2 }, e: Pt = { x: b.x, y: f, z: b.z }, x = mk(s, e), y = mk(e, s); uc(c).riftAt = w.time + 1; cs(w).rifts.push({ a: x.id, b: y.id, team: c.team, until: w.time + a.dur });
  },
  cleanse(a) { const { w, c } = a; for (const u of a.allies()) { const n = cleanse(w, u); if (n) w.fx({ f: 'magic', s: 'cleanse', x: u.x, y: u.y, z: u.z, el: 'light', n }); if (a.pow > 0 && c) heal(w, c, u, a.ctx.spi * 0.25 * a.pow); } if (playerSide(c, a.ctx)) for (const e of lifes(a, a.r, e => (e.kind === 'node' && e.def.kind === 'lock' && e.hp > 0) || e.kind === 'chest').slice(0, 6)) lifeHit(w, c, e, { light: 3, reveal: 2 }, a.ctx, 'light'); },
  reset(a) { const c = a.c; if (!c) return; let n = 0; for (const k in c.cds) if (k !== a.ctx.key && k !== 'basic' && k !== 'dodge' && c.cds[k] > 0) { if (a.w.rng.chance(a.pow)) { c.cds[k] = 0; n++; } else c.cds[k] *= 1 - a.pow * 0.3; } if (n) a.w.fx({ f: 'magic', s: 'reset', x: c.x, y: c.y, z: c.z, el: a.el, n }); },
  taunt(a) { if (!live(a)) return; for (const u of a.foes()) { svc.taunt(a.w, u, a.c, a.dur); if (u.kind === 'player') applyStatus(a.w, u, { id: 'weaken', dur: a.dur }, a.c); } },
  scan(a) { const p = player(a.c) ?? player(a.w.unit((a.c as BeastEnt | null)?.owner) ?? null); if (p && !a.w.game.opts.attach) svc.reveal(a.w, p, a.r, a.dur); for (const u of a.foes(Math.min(a.r, 30))) { const s = getStatus(u, 'stealth'); if (s) s.left = 0; applyStatus(a.w, u, { id: 'mark', dur: a.dur }, a.c); } if (p) for (const e of lifes(a, Math.min(a.r, 20), e => e.kind === 'node' && e.def.kind === 'lock' && e.def.need.includes('reveal')).slice(0, 4)) lifeHit(a.w, a.c, e, { reveal: 4 }, a.ctx, 'light'); },
  sow(a) { const p = player(a.c) ?? player(a.w.unit((a.c as BeastEnt | null)?.owner) ?? null); if (p) svc.sowArea(a.w, p, a.p.x, a.p.z, a.r); },
  revive(a) {
    const { w, c } = a; let n = 0; w.each(a.p.x, a.p.z, a.r, e => { if (e.kind !== 'player' || e.hp > 0 || e.downed === undefined || e.fell || (c && !friendly(c, e))) return; svc.raise(e, clamp(a.pow, 0.05, 1)); n++; });
    if (!n && c) for (const u of a.allies()) heal(w, c, u, a.ctx.spi * 1.5 * a.pow);
  },
  sprout(a) { if (a.w.game.opts.attach && a.op.arg === 'meteor_star') return; if (!a.op.arg || !playerSide(a.c, a.ctx)) return; let n = clamp(Math.round(a.op.count ?? 1), 1, 12); if (a.op.regrow) n -= svc.regrowNodes(a.w, a.p.x, a.p.z, a.r, n, ['tree', 'bush', 'herb']); const a0 = a.w.rng.next() * TAU; for (let i = 0; i < n; i++) { const an = a0 + i / n * TAU, q = n === 1 ? 0 : Math.max(1.2, a.r) * (0.6 + 0.4 * (i % 2)), x = a.p.x + Math.sin(an) * q, z = a.p.z + Math.cos(an) * q; if (!a.w.isVoid(x, z)) svc.spawnNode(a.w, a.op.arg, x, z, { temp: Math.max(5, a.dur), scale: 0.7 }); } },
  weather(a) { if (a.op.arg && playerSide(a.c, a.ctx)) svc.setWeather(a.w, a.op.arg, Math.max(5, a.dur)); },
  capture(a) {
    const { w } = a, p = player(a.c) ?? player(w.unit((a.c as BeastEnt | null)?.owner) ?? null); if (!p) return; let b: BeastEnt | undefined, bs = 1e9;
    w.each(a.p.x, a.p.z, a.r, (e, d) => { if (e.kind !== 'beast' || (e.mode !== 'wild' && !(e.mode === 'boss' && e.ai.submit)) || e.dead || e.hp <= 0 || e.mood === 'capture') return; const k = e.hp / e.stats.maxHp; if (k > 0.5 && !disabled(e)) return; const s = k * 10 + d * 0.1; if (s < bs) { bs = s; b = e; } });
    if (b) svc.tryCapture(w, p, b, 1, a.pow); else for (const u of a.foes()) if (u.kind === 'beast') addBuff(w, u, { id: 'lure', name: '结缘印', dur: 8, stats: { capture: a.pow } });
  },
  coinrain(a) {
    const { w, c, ctx } = a, p = player(c); if (a.op.arg === 'refund') { if (p) { svc.addJade(p, Math.round((a.op.count ?? 4) * w.rng.range(1.5, 3))); w.fx({ f: 'magic', s: 'coins', ...a.p, n: a.op.count }); } return true; }
    const n = clamp(Math.round(a.op.count ?? 8), 1, 24), pay = p ? Math.min(p.save.jade, n) : n; if (p && pay > 0) svc.addJade(p, -pay); const k = p ? (pay >= n ? 1 : 0.5) : 1;       // 灵玉不足时威力减半
    const back = { on: 'kill' as const, icd: 0, ops: [{ op: 'special' as const, id: 'coinrain' as const, arg: 'refund', count: Math.ceil(n / 3) }] };
    castOps(w, c, [{ op: 'proj', pattern: 'rain', count: n, area: Math.max(1.5, a.r), interval: 0.07, speed: 26, radius: 0.5, dist: 12, shape: 'coin', at: a.op.at, range: a.op.range, payload: { power: 0.5 * a.pow, element: a.el, gauge: 0.5 } }], { ...scaled(ctx, k), procs: [...ctx.procs, back] });
  },
  burrow(a) {
    if (!live(a)) return true; const { w, c, ctx } = a, s = uc(c), dur = Math.max(0.3, a.dur); s.burrow = { until: w.time + dur, ops: a.op.ops ?? [], ctx }; applyStatus(w, c, { id: 'invuln', dur }, c); applyStatus(w, c, { id: 'stealth', dur }, c); addBuff(w, c, { id: 'burrow', name: '遁地', dur, stats: { move: 0.45 } });
    if (c.kind !== 'player') { const t = w.unit(ctx.target); if (t && t.hp > 0 && isFoe(c, ctx, t)) { const l = Math.min(14, short(c, t)); if (l > 0.5) dash(w, c, Math.atan2(t.x - c.x, t.z - c.z), l, dur * 0.9); } }   // 野兽在地下潜行到目标身前再破土
    const b = s.burrow; later(w, dur, () => { if (s.burrow === b) endBurrow(w, c); }, c); return true;
  },
  swap(a) {
    const { w, c, ctx } = a; if (!live(a)) return; let t = w.unit(ctx.target); const max = a.op.range ?? 16; if (!t || t.hp <= 0 || t === c || hyp(t.x - a.c.x, t.z - a.c.z) > max + 2) t = around(w, a.p.x, a.p.y, a.p.z, Math.max(3, a.r), u => u !== c && (isFoe(c, ctx, u) || isAlly(c, ctx, u)))[0];
    const me: Pt = { x: a.c.x, y: a.c.y, z: a.c.z }; if (t && !isBoss(t) && !(t.kind === 'summon' && t.form === 'totem')) { const o = firm(w, me, { x: t.x, y: t.y, z: t.z }); place(w, t, me.x, me.y, me.z); place(w, a.c, o.x, o.y, o.z); if (isFoe(c, ctx, t)) applyStatus(w, t, { id: 'stun', dur: 0.6 }, c); }
    else { const f = floorAt(w, a.p.x, a.p.z, a.c.y + 6); if (Number.isFinite(f)) place(w, a.c, a.p.x, f, a.p.z); } if (a.op.ops) castOps(w, c, a.op.ops, nest(ctx, me)); return true;
  },
  absorb(a) {
    const { w, c } = a, n = eatProjs(w, a.p.x, a.p.z, a.r, p => !!p.caster && !!c && p.caster.team !== c.team); if (!live(a)) return; if (a.c.kind === 'player') a.c.sp += Math.min(40, 4 * n); const s = uc(a.c), old = s.absorb && s.absorb.until > w.time ? s.absorb.n : 0, k = Math.max(1, Math.min(6, old + n)); s.absorb = { n: k, mul: 1 + a.pow * k, until: w.time + 10 };
    addBuff(w, a.c, { id: 'absorb', name: `蓄纳 ×${k}`, dur: 10, data: { n: k } }); w.fx({ f: 'magic', s: 'absorb', ...a.p, el: a.el, n });
  },
  link(a) {
    const { w, c } = a; if (!live(a)) return; const g = around(w, a.c.x, a.c.y, a.c.z, a.r, u => friendly(a.c, u) && (u.kind === 'player' || (u.kind === 'beast' && u.mode === 'follow') || (u.kind === 'summon' && u.form === 'beast'))).slice(0, 8); if (!g.includes(a.c)) g.push(a.c);
    for (const u of g) { uc(u).link = { group: g, until: w.time + a.dur }; addBuff(w, u, { id: 'link', name: '灵链', dur: a.dur, stats: g.length > 1 ? undefined : { dmgTaken: -0.15 } }); } if (c && g.length > 1) w.fx({ f: 'magic', s: 'link', ...a.p, el: a.el, n: g.length });
  },
};
/** 破土：结束遁地并施放 ops */
export function endBurrow(w: World, c: Unit) { const s = uc(c), b = s.burrow; if (!b) return; s.burrow = undefined; removeBuff(c, 'burrow'); for (const id of ['invuln', 'stealth'] as const) { const i = c.statuses.find(x => x.id === id); if (i) i.left = Math.min(i.left, 0.15); } w.fx({ f: 'magic', s: 'burrowEnd', x: c.x, y: c.y, z: c.z, el: b.ctx.element }); castOps(w, c, b.ops, { ...nest(b.ctx, { x: c.x, y: c.y, z: c.z }, c.rot) }); }
/** 裂隙：友方踏入一端即传到另一端 */
export function tickRifts(w: World) {
  const st = cs(w); if (!st.rifts.length) return; st.rifts = st.rifts.filter(r => {
    const a = w.get<MiscEnt>(r.a), b = w.get<MiscEnt>(r.b); if (!a || !b || a.dead || b.dead) return false;
    for (const [s, e] of [[a, b], [b, a]]) for (const u of around(w, s.x, s.y, s.z, s.r, u => u.team === r.team && !(u.kind === 'summon' && u.form === 'totem') && uc(u).riftAt <= w.time)) { if (hyp(u.x - s.x, u.z - s.z) > s.r || !Number.isFinite(floorAt(w, e.x, e.z, e.y + 1))) continue; uc(u).riftAt = w.time + 1.5; place(w, u, e.x, e.y, e.z); w.fx({ f: 'magic', s: 'portal', x: e.x, y: e.y, z: e.z, el: e.el }); }
    return true;
  });
}
