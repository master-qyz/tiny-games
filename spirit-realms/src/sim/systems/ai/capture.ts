/** 结契：契符投掷（抛物线命中）→ 摇动 1~3 次 → 揭晓；投喂结缘；界主臣服窗口 */
import type { ItemDef } from '../../../shared/types';
import type { Aim } from '../../../shared/protocol';
import { getItem } from '../../../shared/data';
import { MAX_BEASTS } from '../../../shared/constants';
import { bondOdds } from '../../../shared/formulas';
import { clamp } from '../../../shared/math';
import type { BeastEnt, PlayerEnt } from '../../ents';
import { onInteract, onItemUse } from '../../registry';
import { svc } from '../../services';
import type { World } from '../../world';
import { alivePlayer, brain, d2, def, hasSt, setMood, setState } from './common';
import { killXp } from './death';
import { addHate, provoke } from './threat';
import { petBeast, seen } from '../beasts';

interface Throw { pid: string; item: string; mul: number; t0: number; dur: number; sx: number; sy: number; sz: number; ex: number; ey: number; ez: number; target?: number; back: boolean }
interface State { throws: Throw[]; cd: Map<string, number>; /** 冷却里按下的那一次，冷却一到就补掷 */ wait: Map<string, { item: string; aim: Aim }> }
const state = (w: World): State => (w.state.capture ??= { throws: [], cd: new Map(), wait: new Map() });
/** slack=指定了目标时多容的距离：玩家看到的位置总比这边慢一拍，它又正在跑  mercy=挣脱后仍不会被打死的秒数，够再补一张 */
export const THROW = { range: 24, slack: 2.5, base: 0.28, speed: 32, cd: 0.45, assist: 3.2, mercy: 0.8 };
const DOTS = ['burn', 'poison', 'bleed', 'shock'] as const;
/** 契符飞行途中与刚挣脱时，目标最多被打到只剩一口气（伤害结算据此收手） */
const spareFor = (w: World, b: BeastEnt, sec: number) => { b.ai.mercy = Math.max(b.ai.mercy ?? 0, w.time + sec); };

export const capturable = (b: BeastEnt) => !b.dead && b.hp > 0 && !b.ai.cap && b.owner === undefined && (b.mode === 'wild' || (b.mode === 'boss' && !!b.ai.submit));
/** 结契成功率（UI/测试亦可调用） */
export function captureOdds(w: World, p: PlayerEnt, b: BeastEnt, mul: number, extra = 0): number {
  const calm = !['chase', 'flee'].includes(b.ai.st);
  return bondOdds({ base: def(b).capture.base, mul, extra, mods: p.stats.mods.capture, hp: b.hp / b.stats.maxHp, gap: b.lv - p.lv, st: id => hasSt(b, id), rare: !!b.ai.elite || !!b.mut, asleep: b.ai.st === 'sleep', behind: calm && Math.cos(Math.atan2(p.x - b.x, p.z - b.z) - b.rot) < -0.2, hidden: hasSt(p, 'stealth'), tame: b.tame, more: b.stats.mods.capture, submit: !!b.ai.submit, pity: b.ai.pity });
}
export function tryCapture(w: World, p: PlayerEnt, b: BeastEnt, mul: number, extra = 0) {
  if (!capturable(b)) return; if (full(p)) return;
  const c = captureOdds(w, p, b, mul > 0 ? mul : 1, extra), ok = w.rng.chance(c), n = ok ? 3 : 1 + Math.min(2, Math.floor((w.rng.next() * 0.6 + c * 0.6) * 3)), br = brain(b);
  br.cast = undefined; br.path = undefined; br.cap = { pid: p.pid, ok, n, i: 0, next: w.time + 0.55 }; b.vx = b.vz = 0; b.animLock = 0;
  svc.applyStatus(w, b, { id: 'invuln', dur: 0.55 * (n + 1) + 0.3 }, b); setMood(w, b, 'capture'); if (b.ai.submit) b.ai.submit = Math.max(b.ai.submit, w.time + 3);
}
const full = (p: PlayerEnt) => { if (p.save.beasts.length + (p.realm?.beasts.length ?? 0) < MAX_BEASTS) return false; svc.toast(p, `灵兽囊已满（${MAX_BEASTS}），请先放生一些`, 'bad'); return true; };

/** 摇动与揭晓；期间目标静止 */
export function tickCapture(w: World, b: BeastEnt) {
  const br = brain(b), c = br.cap!; b.anim = 'idle'; if (w.time < c.next) return; c.next = w.time + 0.55;
  const p = w.game.players.get(c.pid), here = p && w.players.has(p.id) ? p : undefined;
  if (c.i < c.n && here) { c.i++; w.fx({ f: 'capture', id: b.id, src: here.id, stage: 'shake', x: b.x, y: b.y, z: b.z, n: c.i }); return; }
  br.cap = undefined;
  if (here && c.ok && !full(here)) {
    w.fx({ f: 'capture', id: b.id, src: here.id, stage: 'ok', x: b.x, y: b.y, z: b.z }); const xp = Math.round(killXp(b) * (b.mode === 'boss' ? 0.3 : 1.4));
    svc.giveBeast(here, instOf(b), 'capture'); svc.addXp(here, xp); b.dead = true; return;
  }
  w.fx({ f: 'capture', id: b.id, src: here?.id ?? 0, stage: 'fail', x: b.x, y: b.y, z: b.z }); svc.clearStatus(w, b, 'invuln');
  if (b.ai.submit) { b.ai.pity = (b.ai.pity ?? 0) + 1; setMood(w, b, 'sleep'); svc.applyStatus(w, b, { id: 'invuln', dur: Math.max(1, b.ai.submit - w.time + 2) }, b); if (here) svc.toast(here, `「${b.name}」仍在审视你的诚意`, 'info'); return; }
  setMood(w, b, undefined); if (!here) { setState(w, b, 'idle', 1); return; }
  // 挣脱：清醒并激怒；胆小者夺路而逃。身上的灼烧流血一并抖落，且留一小会儿不会被打死，来得及再补一张
  spareFor(w, b, THROW.mercy); for (const id of ['sleep', 'charm', ...DOTS] as const) svc.clearStatus(w, b, id); b.tame = Math.max(0, b.tame - 15);
  if (def(b).temper === 'timid' && !br.elite && !b.mut) { br.from = here.id; setState(w, b, 'flee', 6); setMood(w, b, 'flee'); }
  else { svc.applyStatus(w, b, { id: 'might', dur: 8, power: 0.15 }, b); addHate(b, here, 20); br.st = 'idle'; provoke(w, b); }
}
/** 野生实体 -> 灵兽个体 */
export function instOf(b: BeastEnt) { const boss = b.mode === 'boss', q = boss ? 65 : b.ai.elite || b.mut ? 55 : 0; return svc.newInst(b.sp, b.lv, { shiny: b.shiny, mut: b.mut, hp: 0.6, bond: Math.round(b.tame / 5), ...(q ? { tal: { hp: w0(b, q), atk: w0(b, q), def: w0(b, q), spi: w0(b, q) } } : {}) }); }
const w0 = (b: BeastEnt, min: number) => Math.round(min + (100 - min) * (((brain(b).seed = (brain(b).seed * 16807 + 11) % 2147483647) % 1000) / 1000));

/** 掷出一张契符；没掷成返回 false（不扣契符）。指定了目标就一路追着它，只认它，落下必中 */
function launch(w: World, p: PlayerEnt, item: ItemDef, aim: Aim, late = false): boolean {
  if (!alivePlayer(p) || !item.talisman) return false; const s = state(w), u = w.unit(aim.target), b = u?.kind === 'beast' ? u : undefined;
  if (aim.target !== undefined && (!u || u.dead || (b && !capturable(b)))) return false;   // 它刚倒下、刚被收走或正在结契：连点、手慢都不白费契符
  if (b && s.throws.some(h => h.target === b.id && h.pid === p.pid)) return false;         // 自己的上一张正飞向它
  if (b && d2(b, p) >= THROW.range + THROW.slack) { svc.toast(p, `「${b.name}」离得太远，契符够不着`, 'info'); return false; }   // 够不着就不掷，也不扣
  if (w.time < (s.cd.get(p.pid) ?? 0)) { if (!late) s.wait.set(p.pid, { item: item.id, aim: { ...aim } }); return false; } if (full(p)) return false;
  s.cd.set(p.pid, w.time + THROW.cd); s.wait.delete(p.pid); let tx = aim.x, ty = aim.y, tz = aim.z, d = Math.hypot(tx - p.x, tz - p.z);
  if (b) { tx = b.x; ty = b.y + b.height * 0.5; tz = b.z; d = d2(b, p); } else if (d > THROW.range) { tx = p.x + (tx - p.x) * THROW.range / d; tz = p.z + (tz - p.z) * THROW.range / d; d = THROW.range; ty = w.ground(tx, tz, p.y + 6); }
  const dur = THROW.base + d / THROW.speed; p.rot = Math.atan2(tx - p.x, tz - p.z); if (b) { spareFor(w, b, dur + 0.2); b.ai.wooed = w.time + 10; }
  s.throws.push({ pid: p.pid, item: item.id, mul: item.talisman.bonus, t0: w.time, dur, sx: p.x, sy: p.y + 1.4, sz: p.z, ex: tx, ey: ty, ez: tz, target: b?.id, back: true });
  w.fx({ f: 'capture', id: b?.id ?? 0, src: p.id, stage: 'throw', x: tx, y: ty, z: tz, n: Math.round(dur * 100) / 100 }); return true;
}
/** 契符：由 items 系统扣除 1 张（返回 true） */
onItemUse('throw', (w: World, p: PlayerEnt, item: ItemDef, _slot: number, aim: Aim) => launch(w, p, item, aim));
/** 冷却里按下的那一次：冷却到了且目标还在，就补掷出去 */
function tickWait(w: World, s: State) {
  for (const [pid, q] of s.wait) {
    if (w.time < (s.cd.get(pid) ?? 0)) continue; s.wait.delete(pid); const p = w.game.players.get(pid), it = getItem(q.item);
    if (p && w.players.has(p.id) && it && svc.count(p, q.item) > 0 && launch(w, p, it, q.aim, true)) svc.take(p, q.item, 1);
  }
}
/** 契符飞行：锁定目标的一路追随、到点即中；没锁定的逐 tick 沿抛物线检测命中，落空会掉在地上可捡回 */
export function tickThrows(w: World) {
  const s = state(w); if (s.wait.size) tickWait(w, s); if (!s.throws.length) return;
  const touch = (p: PlayerEnt, b: BeastEnt, h: Throw) => { w.fx({ f: 'magic', s: 'capture', x: b.x, y: b.y + b.height * 0.5, z: b.z }); svc.tryCapture(w, p, b, h.mul, 0); return false; };
  s.throws = s.throws.filter(h => {
    const p = w.game.players.get(h.pid); if (!p || !w.players.has(p.id)) return false; const k = Math.min(1, (w.time - h.t0) / h.dur), land = k >= 1;
    if (h.target !== undefined) {
      const t = w.unit(h.target); if (t?.kind === 'beast' && capturable(t) && Math.hypot(t.x - h.sx, t.z - h.sz) < THROW.range * 2) { h.ex = t.x; h.ey = t.y + t.height * 0.5; h.ez = t.z; return land ? touch(p, t, h) : true; }
      svc.giveOrDrop(p, h.item, 1, undefined, true); svc.toast(p, '契符没了去处，飞回手中', 'info'); w.fx({ f: 'capture', id: 0, src: p.id, stage: 'fail', x: h.ex, y: h.ey, z: h.ez }); return false;   // 途中被别人收走或消失：退回
    }
    const x = h.sx + (h.ex - h.sx) * k, z = h.sz + (h.ez - h.sz) * k, y = h.sy + (h.ey - h.sy) * k + Math.sin(k * Math.PI) * Math.min(2.5, Math.hypot(h.ex - h.sx, h.ez - h.sz) * 0.14);
    let hit: BeastEnt | undefined, bd = 1e9;
    if (k > 0.25) w.eachUnit(x, z, land ? THROW.assist : 1.6, (e, d) => { if (e.kind !== 'beast' || !capturable(e) || y > e.y + e.height + 1.4 || y < e.y - 1.6) return; const g = d - e.radius; if (g < (land ? 1.8 : 0.55) && g < bd) { bd = g; hit = e; } });
    if (hit) return touch(p, hit, h); if (!land) return true;
    if (h.back && w.rng.chance(0.8)) svc.spawnDrop(w, h.ex, Math.max(h.ey, w.ground(h.ex, h.ez, h.ey + 1)), h.ez, { id: h.item, n: 1 }, h.pid);
    w.fx({ f: 'capture', id: 0, src: p.id, stage: 'fail', x: h.ex, y: h.ey, z: h.ez }); return false;
  });
}

/** 在背包中挑选投喂物：指定 > 最爱 > 口味相符 */
export function pickFeed(p: PlayerEnt, sp: { ranch: { feed: string[]; likes: string[] } }, arg?: string): { item: ItemDef; like: boolean } | undefined {
  const fit = (id: string) => { const it = getItem(id); if (!it) return undefined; const like = sp.ranch.likes.includes(id) || id === 'feed_royal'; return like || (it.feed && sp.ranch.feed.includes(it.feed.tag)) ? { item: it, like } : undefined; };
  if (arg) return svc.count(p, arg) > 0 ? fit(arg) : undefined;
  const bag = p.realm ? p.realm.bag : p.save.bag; let best: { item: ItemDef; like: boolean } | undefined;
  for (const s of bag) { if (!s) continue; const f = fit(s.id); if (f && (!best || (f.like && !best.like) || (f.like === best.like && f.item.value < best.item.value))) best = f; } return best;
}
onInteract('beast', (w: World, p: PlayerEnt, b: BeastEnt, act, arg) => {
  if (!alivePlayer(p) || b.dead || b.hp <= 0) return; const d = def(b);
  if (b.mode === 'follow' || b.mode === 'ranch') {
    const o = b.owner !== undefined ? w.players.get(b.owner) : undefined; if (b.inst) { if (o === p || b.mode === 'ranch') petBeast(p, b.inst, b); else { svc.toast(p, `${b.name} 蹭了蹭你的手`, 'info'); happy(w, b); } } return;
  }
  if (b.mode === 'boss') { svc.toast(p, b.ai.submit ? `「${d.name}」已臣服，投掷契符与它结契` : '它对凡俗食物毫无兴趣', 'info'); return; }
  if (b.mode !== 'wild' || !capturable(b)) return;
  if (act === 'pet') { if (b.tame >= 40) { b.tame = Math.min(100, b.tame + 1); happy(w, b); } else { svc.toast(p, '它还不信任你，先投喂试试', 'info'); addHate(b, p, 1); } return; }
  const br = brain(b); if (br.st === 'chase' && b.tame < 30 && !hasSt(b, 'charm')) { svc.toast(p, '它正处于暴怒之中', 'bad'); return; }
  if (w.time < (br.fedAt ?? 0)) return; const f = pickFeed(p, d, typeof arg === 'string' && arg ? arg : undefined);
  if (!f) { svc.toast(p, `背包里没有「${d.name}」爱吃的东西`, 'bad'); return; } if (full(p) || !svc.take(p, f.item.id, 1)) return;
  br.fedAt = w.time + 1.2; const gain = (f.like ? 3 : 1) * [0, 14, 11, 7, 4, 2][d.rarity] * clamp((f.item.feed?.value ?? 30) / 38, 0.7, 2.2) * (1 + (p.stats.mods.capture ?? 0) * 0.5) * (br.elite || b.mut ? 0.6 : 1) * clamp(1 - (b.lv - p.lv) * 0.04, 0.3, 1.1);
  b.tame = Math.min(100, b.tame + gain); br.hate.clear(); br.tgt = undefined; br.calm = w.time + 25; setState(w, b, 'eat', 3); setMood(w, b, 'happy'); w.touch(b);
  w.fx({ f: 'text', x: b.x, y: b.y + b.height + 0.4, z: b.z, text: f.like ? '最爱！' : '好感 +', color: f.like ? '#ff9ad6' : '#c8ff7a' }); w.fx({ f: 'magic', s: 'feed', x: b.x, y: b.y, z: b.z }); seen(p, w, b.sp);
  if (b.tame >= 100) { w.fx({ f: 'capture', id: b.id, src: p.id, stage: 'ok', x: b.x, y: b.y, z: b.z }); const i = instOf(b); i.bond = Math.max(i.bond, 30); i.mood = 95; b.dead = true; svc.giveBeast(p, i, 'befriend'); svc.addXp(p, Math.round(killXp(b) * 1.8)); }
});
export function happy(w: World, b: BeastEnt) { setMood(w, b, 'happy'); brain(b).happyAt = w.time + 3; w.fx({ f: 'emote', id: b.id, e: 'heart' }, b.x, b.z); }
Object.assign(svc, { tryCapture });
