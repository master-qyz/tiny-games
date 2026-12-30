/** 倒地、救援、坠海、复活、就寝 */
import type { PlayerEnt, Unit } from '../../ents';
import type { World } from '../../world';
import { clearArt } from '../../combat/ultimate';
import { uc } from '../../combat/state';
import { DAY_LEN } from '../../../shared/constants';
import { playerBase } from '../../../shared/formulas';
import { gameOf, svc } from '../../services';
import { alive, bump, clock, priv } from './priv';
import { place, support, unhook } from './move';

export const REVIVE_R = 3.5, REVIVE_SEC = 3, DOWN_TEAM = 20, DOWN_SOLO = 3;
const say = (p: PlayerEnt, text: string) => gameOf(p).all({ m: 'chat', from: '系统', text, sys: true });
const mates = (w: World, p: PlayerEnt) => [...w.players.values()].filter(o => o !== p && o.conn && alive(o) && (!p.realm || o.realm?.squad === p.realm.squad));

function downPlayer(w: World, p: PlayerEnt, killer: Unit | null) {
  if (p.downed !== undefined) return;
  clearArt(w, p);
  const s = uc(p); s.flowers = s.petals = undefined; s.shields.length = 0; s.revealedUntil = undefined;
  const v = priv(p); v.warp = undefined; p.hp = 0; p.shield = 0; p.ultOn = undefined;
  if (v.god) { p.hp = p.stats.maxHp; return; }
  const t = w.terrain; p.fell = t.void !== null && support(w, p.x, p.z, p.y) <= t.void || undefined;   // 在岛外倒下的，谁也够不着
  p.downed = !p.fell && mates(w, p).length ? DOWN_TEAM : DOWN_SOLO; v.downAt = clock(p); v.killer = killer?.id; v.revive = undefined; v.sleeping = undefined;
  p.statuses.length = 0; p.gauges = {}; p.anim = 'dead'; p.animLock = 0; p.ramp = {}; bump(p, 'deaths'); w.touch(p); gameOf(p).dirty(p, 'profile');
  if (gameOf(p).online > 1) say(p, p.fell ? `${p.name} 坠入云海` : `${p.name} 倒下了${killer ? `（${killer.name}）` : ''}`);
}
/** 坠入云海：当场死去，涅槃救不回，也不等队友；三秒后（或在死亡面板上点一下）照常醒来 */
export function plunge(w: World, p: PlayerEnt) { if (!alive(p)) return; if (priv(p).god) return unhook(w, p); downPlayer(w, p, null); }
/** 倒地计时归零或主动放弃 */
function perish(w: World, p: PlayerEnt) {
  const v = priv(p); p.downed = p.fell = undefined;
  if (p.realm) { svc.realmPlayerDied(w, p, w.unit(v.killer) ?? null); if (p.hp <= 0 && !p.realm) svc.respawn(p); return; }
  const lost = p.attach ? 0 : Math.floor(p.save.jade * 0.1); if (lost > 0) { svc.addJade(p, -lost); svc.toast(p, `遗落了 ${lost} 灵玉`, 'bad'); }
  svc.respawn(p);
}
function raise(p: PlayerEnt, hp: number) {
  if (p.fell) return;
  const w = gameOf(p).worldOf(p); p.downed = undefined; p.hp = Math.max(1, p.stats.maxHp * Math.min(1, Math.max(0.05, hp))); p.anim = 'idle'; p.animLock = 0; p.lastHurt = w.time; priv(p).revive = undefined;
  svc.refreshStats(p); svc.applyStatus(w, p, { id: 'invuln', dur: 2.5 }); w.touch(p); w.fx({ f: 'magic', s: 'revive', x: p.x, y: p.y + 1, z: p.z, el: 'light' });
}
/** 床（仍存在）或所在世界的出生点；都没有则青岚界出生点 */
export function homeOf(p: PlayerEnt): { key: string; x: number; z: number; y?: number } {
  const g = gameOf(p), s = p.save, open = (k?: string) => !!k && (g.save.worlds as string[]).includes(k);
  // 试玩的原星门就在敌人脚边，倒地后从院内重新出发。
  const yard = g.opts.attach && g.worldOf(p).state.yard;
  if (yard) return { key: 'verdant', x: yard.x - 4, z: yard.z - 3.5 };
  const w = s.bed && open(s.bedWorld) ? g.world(s.bedWorld!) : undefined;   // 头一回载入这一界时可能连床带屋一起退了料，所以先载入再看床还在不在
  if (w && s.bed) {
    const [x, y, z] = s.bed; let ok = false; w.each(x, z, 2.5, e => { if (e.kind === 'bld' && e.def.func.t === 'bed' && Math.abs(e.y - y) < 2) ok = true; });
    if (ok) return { key: s.bedWorld!, x, y, z }; s.bed = undefined; s.bedWorld = undefined;
  }
  let key = 'verdant'; try { const k = g.worldOf(p).key; if (open(k)) key = k; } catch { /* 不在世界中：回初始界 */ }
  const sp = g.world(key).terrain.pois.find(q => q.kind === 'spawn'); return { key, x: sp?.x ?? 0, z: sp?.z ?? 0 };
}
/** 送回家（归乡符与复活共用） */
export function goHome(p: PlayerEnt) {
  const g = gameOf(p), h = homeOf(p); let w = g.worldOf(p);
  if (w.key !== h.key) { svc.travel(p, h.key, h.x, h.z); w = g.worldOf(p); if (w.key !== h.key) { w = g.world(h.key); g.enter(p, w, h.x, h.z, h.y); return; } }
  place(w, p, h.x, h.z, h.y === undefined ? undefined : Math.max(h.y, w.ground(h.x, h.z, h.y + 0.8)));
}
function respawn(p: PlayerEnt) {
  p.downed = p.fell = undefined; p.statuses.length = 0; p.gauges = {}; p.shield = 0; p.ultOn = undefined; p.animLock = 0; p.anim = 'idle'; p.cds = {};
  p.buffs = []; svc.refreshStats(p); p.hp = p.stats.maxHp * 0.7; p.sp = playerBase(p.save.lv).sp; p.stamina = 100; p.save.hunger = Math.max(p.save.hunger, 50);
  goHome(p); const w = gameOf(p).worldOf(p); svc.applyStatus(w, p, { id: 'invuln', dur: 3 }); w.touch(p); w.fx({ f: 'magic', s: 'portal', x: p.x, y: p.y + 1, z: p.z, el: 'light' }); svc.refreshCompanions(p); gameOf(p).dirty(p, 'loadout');
}
/** 开始引导救援 */
export function startRevive(w: World, p: PlayerEnt, id: number) {
  const t = w.get(id); if (!alive(p) || t?.kind !== 'player' || t === p || t.downed === undefined || t.fell) return; if (Math.hypot(t.x - p.x, t.z - p.z) > REVIVE_R) return svc.toast(p, '靠近些才能施救', 'bad');
  const v = priv(p); if (v.revive?.id === id) return; v.revive = { id, left: REVIVE_SEC }; svc.toast(t, `${p.name} 正在救你`, 'info');
}
export function tickDeath(w: World, p: PlayerEnt, dt: number) {
  const v = priv(p);
  if (p.downed !== undefined) {
    if (p.fell) { p.hp = 0; p.anim = 'fall'; p.y -= 28 * dt; if ((p.downed -= dt) <= 0) perish(w, p); return; }
    if (p.hp > 0) { p.downed = undefined; w.touch(p); return; }           // 被技能直接治疗救起
    const helped = [...w.players.values()].some(o => priv(o).revive?.id === p.id && alive(o)); if (!helped) p.downed -= dt;
    p.anim = 'dead'; if (p.downed <= 0) perish(w, p); return;
  }
  if (p.hp <= 0) { downPlayer(w, p, null); return; }                       // 兜底：引擎外部直接扣到 0
  if (v.revive) {
    const t = w.get(v.revive.id);
    if (t?.kind !== 'player' || t.downed === undefined || Math.hypot(t.x - p.x, t.z - p.z) > REVIVE_R + 0.5) { v.revive = undefined; return; }
    p.anim = 'work'; if ((v.revive.left -= dt) <= 0) { v.revive = undefined; svc.raise(t, 0.35); bump(p, 'rescues'); svc.addXp(p, 20 + p.save.lv * 2); svc.toast(t, `${p.name} 把你拉了起来`, 'good'); }
  }
}
/** 主动放弃等待，立即重生（倒地 1 秒后可用，防误触） */
export function giveUp(w: World, p: PlayerEnt) { if (p.downed !== undefined && clock(p) - priv(p).downAt >= 1) perish(w, p); }
/** 断线时若仍倒地：按放弃救援处理，杜绝掉线免罚。秘境由秘境系统处理 */
export function leaveDowned(p: PlayerEnt) {
  if (p.downed === undefined || p.realm) return; const g = gameOf(p); p.downed = p.fell = undefined; svc.addJade(p, -Math.floor(p.save.jade * 0.1));
  const h = homeOf(p), w = g.world(h.key); p.hp = p.stats.maxHp * 0.7; p.save.world = h.key; p.x = h.x; p.z = h.z; p.y = h.y ?? w.ground(h.x, h.z);
}
// ───── 就寝 ─────
const NIGHT = (t: number) => t >= 0.75 || t < 0.25;
export const MORNING = 0.26;
function sleep(w: World, p: PlayerEnt) {
  const v = priv(p), g = gameOf(p); if (!alive(p)) return; if (v.sleeping) { v.sleeping = undefined; p.anim = 'idle'; return; }
  if (p.realm) return; if (w.time - Math.max(p.lastCombat, p.lastHurt) < 5) return svc.toast(p, '战意未平，无法入睡', 'bad');
  if (!NIGHT(g.save.time)) return svc.toast(p, '天色尚早，夜里再来就寝', 'info');
  v.sleeping = { x: p.x, z: p.z, t: clock(p) }; const all = sleepers(g), n = all.filter(o => priv(o).sleeping).length;
  if (all.length > 1) g.all({ m: 'chat', from: '系统', text: `${p.name} 就寝了（${n}/${all.length}）`, sys: true });
}
const sleepers = (g: ReturnType<typeof gameOf>) => [...g.players.values()].filter(o => o.conn && !o.realm);
/** 全员（秘境中的除外）就寝 2 秒后跳到清晨；生产类系统按跳过的时间推进 */
export function tickSleep(w: World) {
  const g = w.game; for (const p of w.players.values()) { const s = priv(p).sleeping; if (!s) continue; if (!alive(p) || Math.hypot(p.x - s.x, p.z - s.z) > 1.2 || w.time - p.lastHurt < 1 || !NIGHT(g.save.time)) { priv(p).sleeping = undefined; if (p.anim === 'sleep') p.anim = 'idle'; } else if (p.animLock <= 0) p.anim = 'sleep'; }
  if (g.tickN % 10) return; const all = sleepers(g); if (!all.length || !all.every(p => { const s = priv(p).sleeping; return s && clock(p) - s.t >= 2; })) return;
  const t = g.save.time, skip = ((MORNING - t + 1) % 1) * DAY_LEN; if (t > MORNING) { g.save.day++; g.bus.emit('day', { day: g.save.day }); } g.save.time = MORNING;
  for (const o of g.worlds.values()) if (!o.tier && o.players.size) for (const s of g.systems) if (['gather', 'farm', 'facility', 'ranch', 'build'].includes(s.id)) try { s.catchUp?.(o, skip); } catch (e) { console.error(`[sleep ${s.id}]`, e); }
  for (const p of all) { priv(p).sleeping = undefined; p.anim = 'idle'; p.hp = p.stats.maxHp; p.save.hunger = Math.max(10, p.save.hunger - 12); g.dirty(p, 'profile'); svc.toast(p, `第 ${g.save.day} 日清晨，神清气爽`, 'good'); }
  for (const o of g.worlds.values()) o.broadcast({ m: 'env', time: g.save.time, day: g.save.day, weather: o.weather });
}
Object.assign(svc, { downPlayer, respawn, raise, sleep });
