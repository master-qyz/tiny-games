import { ATTACH as A, ATTACH_BEASTS, attachable, type AttachView, type PartView, type Rider } from '../../shared/data/attach';
import { ACTIVE_SLOTS, type ActiveSlot, type BeastInst, type Loadout } from '../../shared/types';
import { compileLoadout } from '../../shared/morph/compile';
import type { Aim } from '../../shared/protocol';
import { later } from '../combat/state';
import type { PlayerEnt, RaiderEnt } from '../ents';
import type { System, World } from '../world';
import { svc } from '../services';
import { alivePlayer, brain, playerOf } from './ai/common';
import { carry, getHost, hosts, knock, putDown, setHosts, tickHome, type Host } from './attach-home';

type Place = ActiveSlot | number;
export interface AttachState extends AttachView {
  autoCast?: { at: number; key: ActiveSlot; aim: Aim; uid: string };
  carrying?: number; builds: number[]; dirty?: boolean;
}
export interface Guard { parts: PartView[]; lit?: string; until: number; beat?: number; previous?: string }
export const fighting = (w: World, p: PlayerEnt) => w.time - Math.max(p.lastCombat, p.lastHurt) < 5;
export const attachView = ({ tour, point, need, site, inRing, earned, autoCast, palm, primed, hand, on, home, aim }: AttachState, hot = false): AttachView =>
  ({ tour, point, need, site, inRing, earned, flying: primed ? autoCast?.key : undefined, fighting: hot || undefined, palm, primed, hand: [...hand], on: { ...on }, home: { ...home }, aim });

const close = (p: PlayerEnt, e: Pick<Host, 'x' | 'y' | 'z'>) => Math.hypot(p.x - e.x, p.z - e.z, p.y - e.y) <= A.reach;
const where = (a: AttachState, uid: string) => Object.hasOwn(a.home, uid) ? a.home[uid] : ACTIVE_SLOTS.find(k => a.on[k]?.some(r => r.uid === uid));
function change(w: World, p: PlayerEnt, to: Place, r: Rider, back = false) {
  const a = p.attach!, e = typeof to === 'number' ? getHost(w, to) : undefined;
  if (typeof to === 'number' && !e) { delete a.home[r.uid]; return; }
  const list = (typeof to === 'number' ? hosts(e!) : a.on[to]) ?? [];
  const next = back ? list.filter(x => x.uid !== r.uid) : [...list, r];
  if (typeof to === 'number') {
    if (back) delete a.home[r.uid]; else a.home[r.uid] = to;
    setHosts(w, e!, next);
  } else {
    if (next.length) a.on[to] = next; else delete a.on[to];
    a.dirty = true;
  }
  const { x, y, z } = e ?? p;
  w.fx({ f: 'attach', src: p.id, sp: r.sp, slot: typeof to === 'string' ? to : undefined, id: e?.id, back, x, y, z });
}
function place(w: World, p: PlayerEnt, to: Place, r: Rider) {
  const a = p.attach!, old = where(a, r.uid);
  if (old === to) return;
  if (old !== undefined) { change(w, p, old, r, true); svc.toast(p, '已从原处叫回'); }
  const l = typeof to === 'number' ? hosts(getHost(w, to)!) : a.on[to];
  if (l && l.length >= A.host) {
    const last = l[l.length - 1]; change(w, p, to, last, true); a.palm = last.uid;
  }
  change(w, p, to, r);
  if (a.palm === r.uid) a.palm = a.hand.find(x => where(a, x.uid) === undefined)?.uid;
}
function refresh(w: World, p: PlayerEnt) {
  const a = p.attach!;
  a.builds = a.builds.filter(t => w.time - t < 1 - 1e-6);
  if (!a.dirty || a.builds.length >= 2) return;
  svc.recompile(p); a.dirty = false; a.builds.push(w.time);
}
// 冷却、灵力和预输入检查之后才消耗预备。超频时沿用出招队列，不能放出旧招。
export function beforeSkill(w: World, p: PlayerEnt, key: ActiveSlot) {
  const a = p.attach!;
  if (a.primed) {
    const r = a.hand.find(x => x.uid === a.palm);
    if (r && where(a, r.uid) !== key && a.builds.length >= 2 && w.time - a.builds[0] < 1 - 1e-6) return false;
    a.primed = false; a.autoCast = undefined; if (r) place(w, p, key, r);
  }
  refresh(w, p); return !a.dirty;
}
function snatch(w: World, p: PlayerEnt, u: RaiderEnt, q: PartView) {
  const a = p.attach!, { uid, sp, slot } = q, loose = a.hand.filter(x => x.loose);
  if (loose.length >= A.loose) {
    const last = loose[loose.length - 1], old = where(a, last.uid);
    if (old !== undefined) change(w, p, old, last, true);
    a.hand = a.hand.filter(x => x !== last);
  }
  a.hand.unshift({ uid, sp, loose: true });
  // 多段招可能在选好附身和按下一招之间又打落一只，不能偷换已经选好的灵兽。
  if (!a.primed || !a.hand.some(b => b.uid === a.palm)) a.palm = uid;
  w.fx({ f: 'snatch', id: u.id, uid, sp, slot, to: p.id, x: u.x, y: u.y, z: u.z }); refresh(w, p);
}
export function settle(w: World, p: PlayerEnt) {
  const a = p.attach!;
  a.primed = false; a.aim = undefined;
  // 只有附在招上的随锣声回家。其余保留临时身份，第五只挤掉最早的一只。
  const pets: Rider[] = [];
  for (const k of ACTIVE_SLOTS) for (const r of a.on[k] ?? []) {
    change(w, p, k, r, true);
    const pet = { uid: r.uid, sp: r.sp };
    pets.push(pet);
    if (p.save.beasts.some(b => b.uid === pet.uid)) continue;
    p.save.beasts.push({ ...trialInst(r.sp, p.lv), ...pet });
    const c = p.save.codex[r.sp] ??= { seen: true, caught: 0, forms: [] }; c.seen = true; c.caught++;
  }
  if (pets.length) {
    a.hand = [...a.hand.filter(r => !pets.some(x => x.uid === r.uid)), ...pets];
    w.game.dirty(p, 'beasts', 'codex');
  }
  a.palm ??= a.hand.find(r => where(a, r.uid) === undefined)?.uid;
  refresh(w, p);
}

export const trialInst = (sp: string, lv: number) => svc.newInst(sp, lv, { traits: [], shiny: false, tal: { hp: 60, atk: 60, def: 60, spi: 60 } });
function kitOf(parts: PartView[], insts: BeastInst[]) {
  const lo: Loadout = {}, gear: RaiderEnt['gear'] = {};
  for (const { slot, uid, sp } of parts) { lo[slot] = uid; gear[slot] = sp; }
  if (parts.length === 1) for (const k of ACTIVE_SLOTS) if (!lo[k]) {
    const copy = { ...insts[0], uid: insts[0].uid + '-' + k };
    insts.push(copy); lo[k] = copy.uid; gear[k] = copy.sp;
  }
  return { insts, lo, gear };
}
export function guardKit(w: World, lv: number) {
  const first = !w.state.lastTrio, pool = w.rng.shuffle(Object.keys(ATTACH_BEASTS)), picks = w.state.lastTrio ? pool.slice(0, 3) : ['cindercub', 'magnetoad', 'pebblehog'];
  if (picks.every(sp => w.state.lastTrio?.includes(sp))) picks[2] = pool[3];
  w.state.lastTrio = picks;
  const slots = w.rng.shuffle([...ACTIVE_SLOTS]), insts = picks.map(sp => trialInst(sp, lv));
  const parts = insts.map(({ uid, sp }, i) => ({ uid, sp, slot: slots[i], crack: 0 }));
  return { ...kitOf(parts, insts), parts, first };
}
function auto(p: PlayerEnt, u: RaiderEnt) {
  const g = u.guard!, a = p.attach!, q = g.parts.find(x => x.uid === g.lit) ?? g.parts[0];
  a.aim = q && { id: u.id, uid: q.uid, auto: true };
}
export function lightPart(w: World, u: RaiderEnt, uid: string) {
  const g = u.guard!; if (!g.parts.some(q => q.uid === uid)) return;
  g.lit = uid; g.until = w.time + A.lit; w.touch(u);
  for (const p of w.players.values()) if (p.attach && (!p.attach.aim || p.attach.aim.auto)) auto(p, u);
  w.fx({ f: 'lit', id: u.id, uid, dur: A.lit });
}
function dropPart(w: World, p: PlayerEnt, u: RaiderEnt, q: PartView) {
  const g = u.guard!, b = brain(u), left = g.parts = g.parts.filter(x => x !== q);
  if (g.lit === q.uid) g.lit = undefined;
  const next = w.rng.pick(left); next.slot = q.slot;
  if (left.length === 1) {
    next.last = true;
    const [out, taken] = A.finish[next.sp];
    u.base.mods = { dmgDealt: out - 1, dmgTaken: taken - 1 }; svc.refreshStats(u);
  }
  const insts = (b.kit.insts as BeastInst[]).filter(i => i.uid !== q.uid);
  const kit = kitOf(left, insts); b.kit = kit; u.gear = kit.gear;
  u.compiled = compileLoadout(kit.insts, kit.lo, { playerLv: u.lv }); b.reach = undefined; b.cd = {};
  if (p.attach!.aim?.uid === q.uid) auto(p, u);
  w.touch(u); snatch(w, p, u, q);
  if (p.attach!.tour === 'robHit') p.attach!.tour = 'robUse';
}
export function aimGuard(p: PlayerEnt, u: RaiderEnt) {
  const a = p.attach!;
  if (a.aim?.id !== u.id) auto(p, u);
}
/** 换到手上；已经住下的从原处飞回来 */
export function hold(w: World, p: PlayerEnt, uid: string) {
  const a = p.attach!, r = a.hand.find(r => r.uid === uid); if (!r) return;
  const old = where(a, uid);
  if (old !== undefined) { change(w, p, old, r, true); refresh(w, p); }
  a.palm = uid; a.primed = false;
}
export const attachSystem: System = {
  id: 'attach',
  register(game) {
    game.bus.on('join', ({ p }) => {
      const hand = p.save.beasts.filter(b => attachable(b.sp)).map(({ uid, sp }) => ({ uid, sp }));
      p.attach = { hand, palm: hand[0]?.uid, on: {}, home: {}, builds: [] };
    });
    game.on('palm', (p, c, w) => {
      hold(w, p, c.uid);
    });
    game.on('attach', (p, c, w) => {
      const a = p.attach!; if (!alivePlayer(p)) return;
      if (a.primed) { a.primed = false; a.autoCast = undefined; if (c.to == null) return; }
      const r = a.hand.find(x => x.uid === a.palm); if (!r) return;
      if (c.to != null) {
        const e = getHost(w, c.to); if (!e || !close(p, w.get(c.to)!)) return;
        place(w, p, e.id, r); refresh(w, p);
        const move = e.data?._move;
        later(w, .35 - 1e-6, () => {
          if (!e.dead && e.data?._move === move && hosts(e).includes(r)) { e.data!._ready = w.time; knock(w, e); }
        });
        return;
      }
      a.primed = true;
      const key = ACTIVE_SLOTS.find(k => p.compiled.skills[k] && !(p.cds[k]! > 0));
      if (key) a.autoCast = { at: w.time + .25, key, uid: r.uid, aim: c.aim ?? p.aim };
    });
    game.on('detach', (p, { from, uid }, w) => {
      const a = p.attach!, e = typeof from === 'number' ? getHost(w, from) : undefined;
      const l = typeof from === 'number' ? e && close(p, w.get(from)!) && hosts(e) : ACTIVE_SLOTS.includes(from) && a.on[from];
      if (!l) return;
      const r = uid ? l.find(x => x.uid === uid) : l.at(-1);
      if (!r || where(a, r.uid) !== (e?.id ?? from)) return;
      change(w, p, e?.id ?? from, r, true); a.primed = false; a.palm = r.uid; refresh(w, p);
    });
    game.on('carry', (p, { id }, w) => {
      const e = w.get(id);
      if (alivePlayer(p) && e?.kind === 'bld' && close(p, e)) carry(w, p, e);
    });
    game.on('place', (p, { x, z }, w) => putDown(w, p, x, z));
    game.bus.on('leaveWorld', ({ w, p }) => putDown(w, p));
    game.on('knock', (p, c, w) => {
      const e = getHost(w, c.id); if (e && alivePlayer(p) && close(p, w.get(c.id)!)) knock(w, e);
    });
    game.on('part', (p, { id, uid }, w) => {
      const u = w.get(id), a = p.attach!;
      if (u?.kind !== 'raider' || !u.guard || u.dead) return;
      if (uid === null || a.aim?.uid === uid && !a.aim.auto) auto(p, u);
      else if (u.guard.parts.some(q => q.uid === uid)) a.aim = { id, uid, auto: false };
    });
    game.bus.on('damage', ({ w, tgt, src, n, ctx }) => {
      if (tgt.kind !== 'raider' || !tgt.guard) return;
      const p = playerOf(w, src); if (!p?.attach) return;
      aimGuard(p, tgt);
      if (p.attach.tour === 'robUse') return;
      const g = tgt.guard, q = g.parts.find(x => x.uid === p.attach!.aim?.uid);
      if (!q || q.last) return;
      const lit = q.uid === g.lit && w.time < g.until;
      const round = ctx && (ctx.round ??= { crack: 0, seen: new Set() });
      const add = Math.min(A.castCap - (round?.crack ?? 0), n / (tgt.stats.maxHp * A.crack) * (lit ? A.litMul : 1));
      if (add <= 0) return;
      if (round) round.crack += add;
      q.crack += add; w.touch(tgt);
      if (q.crack >= 1 - 1e-8) dropPart(w, p, tgt, q);
    });
    game.bus.on('kill', ({ w, victim: u, players }) => {
      if (u.kind !== 'raider' || !u.guard) return;
      const p = players[0]; if (!p?.attach) return;
      for (const q of u.guard.parts) snatch(w, p, u, q);
      u.guard.parts = []; w.touch(u);
      p.attach.aim = undefined; p.attach.primed = false; p.attach.autoCast = undefined;
    });
  },
  tick(w) {
    for (const p of w.players.values()) {
      const a = p.attach!, cast = a.autoCast;
      if (a.dirty) refresh(w, p);
      if (cast) {
        if (!a.primed || a.palm !== cast.uid || !alivePlayer(p)) a.autoCast = undefined;
        else if (w.time >= cast.at - 1e-6 && !(p.cds[cast.key]! > 0)) {
          p.sp = Math.max(p.sp, p.compiled.skills[cast.key]!.cost);
          svc.castSkill(w, p, cast.key, cast.aim);
        }
      }
      if (p.attach?.carrying && !alivePlayer(p)) putDown(w, p);
    }
    tickHome(w);
  },
};
