/** 撤离点：常开 / 限时 / 供奉三类状态、站定引导、惊动附近敌人 */
import type { MiscEnt, PlayerEnt } from '../../ents';
import type { World } from '../../world';
import { getItem } from '../../../shared/data';
import { onInteract } from '../../registry';
import { askWay } from '../worlds/ways';
import { svc } from '../../services';
import { alive } from '../progress/priv';
import { bagDirty, precious } from '../progress/bag';
import { valueOf } from './loot';
import { stopSearch } from './containers';
import { REALM, rs, type Exit, type RealmState } from './state';
import { pack } from './director';

const NAMES: Record<string, [string, string, string]> = { tomb: ['归墟石门', '星移之隙', '供奉铜门'], mirage: ['渡海长桥', '潮汐月门', '贝阙供台'], maw: ['喉间天光', '吐息之隙', '饲宝血门'] };
const KEEP = new Set(['eat', 'throw', 'heal', 'revive']);
const start = new WeakMap<PlayerEnt, { x: number; z: number }>();
export const mmss = (t: number) => { const s = Math.max(0, Math.ceil(t)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };

export function placeExits(w: World, s: RealmState) {
  for (const p of w.terrain.pois) {
    if (p.kind !== 'extract' || !(p.id === 'open' || p.id === 'timed' || p.id === 'tribute')) continue; const name = (NAMES[s.id] ?? NAMES.tomb)[['open', 'timed', 'tribute'].indexOf(p.id)];
    const ent = w.add<MiscEnt>({ kind: 'extract', def: p.id, x: p.x, y: w.ground(p.x, p.z, w.terrain.height(p.x, p.z) + 1), z: p.z, rot: 0, radius: 1, height: 3, r: REALM.extractR, data: { name, state: 'locked', note: '', prog: 0 } });
    s.exits.push({ ent, id: p.id, name, need: Math.round(100 * (1 + (s.tier - 1) * 0.8)), given: 0, alarmAt: -99 }); if (p.id === 'open') s.end = { x: p.x, z: p.z };
  }
  syncExits(w, s);
}
export const isOpen = (e: Exit) => e.ent.data.state === 'open';
/** 每秒刷新状态与说明；状态变化时广播 */
export function syncExits(w: World, s: RealmState) {
  const t = w.time, [a, b] = [s.dur * REALM.timed[0], s.dur * REALM.timed[1]];
  for (const e of s.exits) {
    const d = e.ent.data; let state: 'open' | 'locked' | 'timed' = 'open', note = '常开', prog = 1;
    if (e.id === 'timed') { state = t < a ? 'timed' : t < b ? 'open' : 'locked'; note = t < a ? `${mmss(a - t)} 后开启` : t < b ? `${mmss(b - t)} 后闭合` : '时隙已闭合'; prog = t < a ? t / a : t < b ? 1 : 0; }
    if (e.id === 'tribute') { const ok = e.given >= e.need; state = ok ? 'open' : 'locked'; note = ok ? '供奉已足' : `供奉 ${Math.floor(e.given)}/${e.need}，或击败守卫`; prog = Math.min(1, e.given / e.need); }
    prog = Math.round(prog * 100) / 100; if (d.state === state && d.note === note && d.prog === prog) continue; const ch = d.state !== state && w.time > 0.5; Object.assign(d, { state, note, prog }); w.touch(e.ent); if (!ch) continue;
    w.fx({ f: 'magic', s: state === 'open' ? 'unlock' : 'portal', x: e.ent.x, y: e.ent.y + 1.5, z: e.ent.z, el: 'light', n: 3 }); for (const p of w.players.values()) if (p.realm) svc.toast(p, state === 'open' ? `撤离点「${e.name}」已开启` : `撤离点「${e.name}」已闭合`, state === 'open' ? 'good' : 'bad');
  }
}
/** 献上灵囊中的战利品：从最便宜的开始，跳过补给、保险格、装备与关键之物 */
export function tribute(w: World, s: RealmState, p: PlayerEnt, e: Exit) {
  const r = p.realm!; if (e.given >= e.need) return; const l = r.bag.map((it, i) => ({ it, i, v: it ? getItem(it.id)?.value ?? 0 : 0 })).filter(q => q.it && q.v > 0 && !r.safe[q.i] && !precious(q.it.id) && !getItem(q.it.id)?.wear && !KEEP.has(getItem(q.it.id)?.use ?? '')).sort((a, b) => a.v - b.v); let sum = 0;
  for (const q of l) { const left = e.need - e.given; if (left <= 0) break; const n = Math.min(q.it!.n, Math.ceil(left / q.v)); q.it!.n -= n; if (q.it!.n <= 0) r.bag[q.i] = null; e.given += n * q.v; sum += n * q.v; }
  if (!sum) return svc.toast(p, '灵囊中没有可供奉的战利品（补给、装备与保险格不计）', 'bad'); bagDirty(p, r.bag); svc.toast(p, `供奉了价值 ${sum} 灵玉的战利品`, 'good'); w.fx({ f: 'magic', s: 'upgrade', x: e.ent.x, y: e.ent.y + 1, z: e.ent.z, el: 'light' }); syncExits(w, s);
}
onInteract('extract', (w, p, m: MiscEnt, act) => {
  if (m.def === 'way') return askWay(w, p, m);
  const s = rs(w), r = p.realm, e = s?.exits.find(x => x.ent === m); if (!s || !r || !e || !alive(p)) return;
  if (act === 'cancel') { r.extracting = undefined; return; } if (act === 'tribute' || (!act && e.id === 'tribute' && !isOpen(e))) return tribute(w, s, p, e); if (act && act !== 'extract') return;
  if (!isOpen(e)) return svc.toast(p, `「${e.name}」尚未开启：${m.data.note}`, 'bad'); if (r.extracting?.id === m.id) return; if (Math.hypot(p.x - m.x, p.z - m.z) > m.r) return svc.toast(p, '站进法阵之中才能撤离', 'bad');
  stopSearch(w, p); r.extracting = { id: m.id, left: REALM.extract }; start.set(p, { x: p.x, z: p.z }); w.game.dirty(p, 'realm'); w.fx({ f: 'magic', s: 'extract', x: m.x, y: m.y, z: m.z, el: 'light', n: REALM.extract }); w.fx({ f: 'sfx', s: 'extract_start', x: m.x, y: m.y, z: m.z }); alarm(w, s, e, p);
});
/** 惊动：四周敌人扑来，并引来一小群异兽 */
function alarm(w: World, s: RealmState, e: Exit, p: PlayerEnt) {
  for (const u of w.unitsIn(e.ent.x, e.ent.z, REALM.alarm)) if ((u.kind === 'beast' && u.mode === 'wild') || u.kind === 'raider') svc.taunt(w, u, p, 6);
  for (const o of w.players.values()) if (o !== p && o.realm && o.team !== p.team && Math.hypot(o.x - e.ent.x, o.z - e.ent.z) < 120) svc.toast(o, `有人正在「${e.name}」撤离！`, 'bad');
  if (w.time - e.alarmAt < REALM.alarmCd) return; e.alarmAt = w.time; svc.toast(p, '法阵的光惊动了附近的敌人！守住八息！', 'bad'); pack(w, s, p, 1 + Math.ceil(s.tier / 2), 16, 26);
}
/** 每 tick 推进撤离；完成返回 true */
export function tickExtract(w: World, s: RealmState, p: PlayerEnt, dt: number): boolean {
  const q = p.realm?.extracting; if (!q) return false; const e = s.exits.find(x => x.ent.id === q.id), at = start.get(p)!; const stop = (t?: string) => { p.realm!.extracting = undefined; if (p.anim === 'work') p.anim = 'idle'; if (t) svc.toast(p, t, 'bad'); w.game.dirty(p, 'realm'); return false; };
  if (!e || !alive(p)) return stop(); if (!isOpen(e)) return stop('撤离点已闭合'); if (Math.hypot(p.x - at.x, p.z - at.z) > REALM.hold || Math.hypot(p.x - e.ent.x, p.z - e.ent.z) > REALM.extractR + 0.5) return stop('撤离中断：引导时须站定');
  if (p.animLock <= 0) p.anim = 'work'; q.left -= dt * (w.time - p.lastHurt > 0.6 ? 1 : REALM.harried); return q.left <= 0;   // 受击时引导变慢但不停滞，被围攻也终能脱身
}
export const bagValue = (p: PlayerEnt) => p.realm ? p.realm.bag.reduce((n, i) => n + valueOf(i), 0) : 0;
