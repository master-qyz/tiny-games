/** 日常设施：门、床、告示、储物箱、医馆、集市、温馨度 */
import type { BuildFunc, ItemStack, Rarity } from '../../../shared/types';
import type { BldEnt, PlayerEnt } from '../../ents';
import type { World } from '../../world';
import { ITEMS } from '../../../shared/data';
import { Rng, hashStr } from '../../../shared/math';
import { svc } from '../../services';
import { onInteract } from '../../registry';
import { bldHooks, magic, ofType, openUi, pulse, reach, slotsOf, spill } from './common';

// ───── 门 ─────
onInteract('bld:door', (w, p, e: BldEnt) => {
  if (!reach(p, e)) return; const open = !e.data.open;
  if (!open) { let stuck = false; w.each(e.x, e.z, 0.75, u => { if ((u.kind === 'player' || u.kind === 'beast') && u.y < e.y + e.height && u.y + u.height > e.y) stuck = true; }); if (stuck) return svc.toast(p, '门口有人，关不上'); }
  e.data.open = open; w.touch(e); w.fx({ f: 'sfx', s: open ? 'door_open' : 'door_close', x: e.x, y: e.y, z: e.z });
});
bldHooks.set('door', { init(_w, e) { e.data.open ??= false; } });

// ───── 床：设置重生点；夜间可就寝 ─────
export const isNight = (w: World) => { const t = w.game.save.time; return t < 0.25 || t >= 0.75; };
onInteract('bld:bed', (w, p, e: BldEnt, act) => {
  if (!reach(p, e)) return; const s = p.save, had = s.bedWorld === w.key && s.bed && Math.hypot(s.bed[0] - e.x, s.bed[2] - e.z) < 0.5;
  if (!had) { s.bed = [e.x, e.y + e.height, e.z]; s.bedWorld = w.key; if (!e.data._pid) { e.data._pid = p.pid; e.data.owner = p.name; w.touch(e); } svc.toast(p, '已将此处设为归处', 'good'); magic(w, 'upgrade', e); }
  // 夜里按键写的是「就寝」，头一回用的床也一按就睡
  if (act === 'sleep' || act === undefined) { if (isNight(w)) svc.sleep(w, p); else if (had) svc.toast(p, '天还亮着，入夜后再来歇息'); }
});
bldHooks.set('bed', {
  gone(w, e) { for (const s of Object.values(w.game.save.players)) if (s.bedWorld === w.key && s.bed && Math.hypot(s.bed[0] - e.x, s.bed[2] - e.z) < 0.5) { delete s.bed; delete s.bedWorld; const p = w.game.players.get(s.pid); if (p?.conn) svc.toast(p, '你的床不见了，归处已重置', 'bad'); } },
});

// ───── 告示 ─────
onInteract('bld:sign', (w, p, e: BldEnt, act, arg) => {
  if (!reach(p, e)) return; if (act !== 'text') return openUi(w, p, e, 'sign', { text: e.data.text ?? '', by: e.data.by });
  e.data.text = String(arg ?? '').replace(/[\u0000-\u001f<>]/g, ' ').trim().slice(0, 60); e.data.by = p.name; w.touch(e);
});
bldHooks.set('sign', { init(_w, e) { e.data.text ??= ''; } });

// ───── 储物箱 ─────
onInteract('bld:chest', (w, p, e: BldEnt) => { if (reach(p, e)) svc.openStore(w, p, e); });
bldHooks.set('chest', {
  init(_w, e) { const n = slotsOf(e.def), l: (ItemStack | null)[] = e.data._items ??= []; while (l.length < n) l.push(null); e.data.n = l.filter(Boolean).length; },
  gone(w, e) { spill(w, e, e.data._items ?? []); e.data._items = []; },
});

// ───── 医馆：回满生命、清除减益；灵伤按只收灵玉 ─────
const WOUND_COST = 30;
const healerInfo = (p: PlayerEnt) => ({ hp: Math.ceil(p.hp), maxHp: Math.ceil(p.stats.maxHp), cost: WOUND_COST, wounded: p.save.beasts.filter(b => (b.wound ?? 0) > 0 || b.hp < 1).map(b => ({ uid: b.uid, sp: b.sp, wound: Math.ceil(b.wound ?? 0), hp: b.hp })) });
onInteract('bld:healer', (w, p, e: BldEnt, act, arg) => {
  if (!reach(p, e)) return;
  if (act === 'heal') {
    svc.heal(w, null, p, p.stats.maxHp); p.hp = p.stats.maxHp; for (const id of ['burn', 'poison', 'bleed', 'slow', 'weaken', 'armorBreak'] as const) if (p.statuses.some(s => s.id === id)) svc.clearStatus(w, p, id);
    for (const b of p.save.beasts) if (!((b.wound ?? 0) > 0)) b.hp = 1; w.game.dirty(p, 'beasts'); magic(w, 'heal', p, 1); svc.toast(p, '伤势尽愈，灵兽也恢复了精神', 'good');
  } else if (act === 'wound') {
    const l = p.save.beasts.filter(b => (b.wound ?? 0) > 0 && (arg === undefined || arg === 'all' || b.uid === arg)), n = Math.min(l.length, Math.floor(p.save.jade / WOUND_COST));
    if (!l.length) return; if (!n) return svc.toast(p, `疗治灵伤每只需 ${WOUND_COST} 灵玉`, 'bad');
    svc.addJade(p, -n * WOUND_COST); for (const b of l.slice(0, n)) { delete b.wound; b.hp = 1; } w.game.dirty(p, 'beasts'); svc.toast(p, `治愈了 ${n} 只灵兽的灵伤`, 'good'); magic(w, 'heal', e, 1.5);
  }
  openUi(w, p, e, 'healer', healerInfo(p));
});

// ───── 集市：每日轮换货架 ─────
const goods = () => ITEMS.filter(i => i.value > 0 && i.rarity <= 3 && ['seed', 'talisman', 'potion', 'feed', 'fert', 'mat', 'food'].includes(i.cat) && !i.id.startsWith('core_'));
function restock(w: World, e: BldEnt) {
  const day = w.game.save.day; if (e.data._day === day && e.data._sell) return; e.data._day = day;
  const r = new Rng(hashStr(`${e.data.uid}:${day}`)), pool = r.shuffle(goods().slice()), lv = Math.max(1, ...[...w.game.players.values()].map(p => p.save.lv)), max = (lv >= 25 ? 3 : lv >= 10 ? 2 : 1) as Rarity;
  const fixed = ['talisman1', 'potion_hp1', 'feed_grass'].flatMap(id => pool.find(i => i.id === id) ?? []);
  e.data._sell = [...new Set([...fixed, ...pool.filter(i => i.rarity <= max)])].slice(0, 12).map(i => ({ id: i.id, price: Math.max(2, Math.round(i.value * (2.6 + r.next() * 0.8))) }));
}
onInteract('bld:market', (w, p, e: BldEnt) => { if (!reach(p, e)) return; restock(w, e); openUi(w, p, e, 'market', { sell: e.data._sell, day: w.game.save.day }); });

// ───── 周期效果 ─────
const COMFORT = [{ at: 4, name: '小憩', regen: 0.002, sp: 0.1, xp: 0.03 }, { at: 10, name: '安居', regen: 0.004, sp: 0.2, xp: 0.06 }, { at: 20, name: '福地', regen: 0.006, sp: 0.3, xp: 0.1 }];
export function tickAmenities(w: World, dt: number) {
  if (!pulse(w, 'amenity', dt, 2)) return;
  for (const p of w.players.values()) {
    if (p.hp <= 0 || p.downed !== undefined) continue; let c = 0; const kinds = new Set<string>();
    for (const e of ofType(w, 'decor')) if (!kinds.has(e.def.id) && Math.hypot(e.x - p.x, e.z - p.z) <= 9) { kinds.add(e.def.id); c += (e.def.func as Extract<BuildFunc, { t: 'decor' }>).comfort; }   // 同款装饰只算一次
    const t = COMFORT.findLast(k => c >= k.at); if (t) svc.addBuff(w, p, { id: 'comfort', name: t.name, dur: 6, stats: { regen: t.regen, spRegen: t.sp, xp: t.xp } });
    if (w.time - p.lastCombat > 5 && p.hp < p.stats.maxHp) for (const e of ofType(w, 'healer')) if (Math.hypot(e.x - p.x, e.z - p.z) <= 6 + e.radius) { svc.heal(w, null, p, p.stats.maxHp * 0.04); break; }
  }
}
