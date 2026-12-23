/** 天气轮换、昼夜消息、天气与地形对玩家的轻度影响 */
import type { Element, StatMods, WeatherId } from '../../../shared/types';
import type { PlayerEnt } from '../../ents';
import type { World } from '../../world';
import { svc } from '../../services';
import { later } from '../../combat/state';
import { isBoss } from '../../combat/status';
import { alive, every } from '../progress/priv';

export const WEATHERS: Record<WeatherId, string> = { clear: '晴', rain: '雨', storm: '雷暴', snow: '雪', blizzard: '暴风雪', sand: '沙暴', ash: '灰烬', fog: '雾', wind: '疾风', aurora: '极光', spiritrain: '灵雨' };
const HINT: Partial<Record<WeatherId, string>> = { storm: '乌云压境，小心落雷', blizzard: '暴风雪来袭，尽快寻找遮蔽', sand: '沙暴席卷而来，举步维艰', ash: '余烬漫天，伤口难以愈合', aurora: '极光垂落，灵兽变得亲近', spiritrain: '灵雨洗尘，灵脉奔涌' };
/** 户外增益/减益 */
const OUT: Partial<Record<WeatherId, { name: string; stats: StatMods }>> = {
  sand: { name: '沙暴', stats: { move: -0.1 } }, blizzard: { name: '暴风雪', stats: { move: -0.12 } }, ash: { name: '灰烬', stats: { healing: -0.15 } }, wind: { name: '顺风', stats: { move: 0.06 } },
  aurora: { name: '极光', stats: { capture: 0.05, luck: 0.1 } }, spiritrain: { name: '灵雨', stats: { spRegen: 0.3, regen: 0.002 } }, storm: { name: '雷暴', stats: { dmg_thunder: 0.1 } },
};
interface WeatherState { until: number; boltAt: number; chillAt: number; fixed?: boolean }
const st = (w: World): WeatherState => (w.state.weather ??= { until: 0, boltAt: 0, chillAt: 0 });
const envMsg = (w: World) => w.broadcast({ m: 'env', time: w.game.save.time, day: w.game.save.day, weather: w.weather });
const pick = (w: World): WeatherId => { const l = w.def.weather.filter(x => x.w > 0 && x.id in WEATHERS); return l.length ? w.rng.weighted(l, x => x.w).id : 'clear'; };

function setWeather(w: World, id: string, dur: number) {
  if (!Object.hasOwn(WEATHERS, id)) return; const s = st(w), ch = w.weather !== id; w.weather = id as WeatherId; s.until = w.time + Math.min(3600, Math.max(1, Number.isFinite(dur) ? dur : 60)); s.boltAt = w.time + w.rng.range(3, 7); if (!ch) return;
  envMsg(w); const h = HINT[w.weather]; if (h) for (const p of w.players.values()) if (every(p, 'wx:' + id, 120)) svc.toast(p, h, id === 'aurora' || id === 'spiritrain' ? 'good' : 'info');
}
export function initWeather(w: World) { const s = st(w); if (w.tier) { w.weather = pick(w); s.until = Infinity; return; } w.weather = w.def.id === 'verdant' ? 'clear' : pick(w); s.until = w.rng.range(120, 240); }
/** 秘境固定天气（词缀） */
export const lockWeather = (w: World, id: WeatherId) => { w.weather = id; st(w).until = Infinity; };
/** 头顶有遮蔽（屋顶、石拱） */
export const sheltered = (w: World, p: { x: number; y: number; z: number }) => w.ground(p.x, p.z) > p.y + 1.9;

/** 预警后爆发的环境伤害：frac=最大生命比例，对范围内所有单位生效（界主大幅减免） */
export function blast(w: World, x: number, z: number, r: number, delay: number, el: Element, frac: number, o: { gauge?: number; tag?: string } = {}) {
  const y = w.ground(x, z, w.terrain.height(x, z) + 3); w.fx({ f: 'tele', src: 0, kind: 'circle', x, y, z, rot: 0, size: r, dur: delay });
  later(w, delay, () => {
    w.fx({ f: 'op', op: 'nova', src: 0, x, y, z, rot: 0, el, p: { radius: r, env: o.tag ?? 'blast' } }); w.fx({ f: 'sfx', s: o.tag ?? 'blast', x, y, z });
    for (const u of w.unitsIn(x, z, r)) { if (Math.abs(u.y - y) > 4 || u.faction === 'neutral') continue; svc.hurt(w, u, u.stats.maxHp * frac * (isBoss(u) ? 0.1 : u.kind === 'player' ? 1 : 0.7), { el }); if (u.hp > 0) svc.applyElement(w, u, el, o.gauge ?? 1, null); }
  });
}
export function tickWeather(w: World) {
  const s = st(w); if (w.game.tickN % 20 !== 3) return;
  if (w.time >= s.until) { if (w.tier) { w.weather = pick(w); s.until = Infinity; envMsg(w); } else setWeather(w, pick(w), w.rng.range(120, 300)); }
  const out: PlayerEnt[] = []; for (const p of w.players.values()) if (alive(p) && !sheltered(w, p)) out.push(p); const b = OUT[w.weather];
  if (b) for (const p of out) svc.addBuff(w, p, { id: 'weather', name: b.name, dur: 2.5, stats: b.stats });
  // 冥沼与泥沼：拖慢脚步（熔岩与胃酸的灼伤由生存系统处理）
  if (w.def.id !== 'maw') for (const p of w.players.values()) if (alive(p) && w.terrain.biome(p.x, p.z) === 'swamp' && p.y < w.terrain.height(p.x, p.z) + 0.5) svc.addBuff(w, p, { id: 'mire', name: '泥沼', dur: 1.6, stats: { move: -0.2 } });
  if (!out.length) return;
  if (w.weather === 'storm' && w.time >= s.boltAt) { s.boltAt = w.time + w.rng.range(7, 13); const p = w.rng.pick(out), a = w.rng.next() * 6.283, d = w.rng.range(2, 16), x = p.x + Math.sin(a) * d, z = p.z + Math.cos(a) * d; if (!w.isVoid(x, z)) blast(w, x, z, 2.6, 1.3, 'thunder', 0.1, { tag: 'thunder' }); }
  if (w.weather === 'blizzard' && w.time >= s.chillAt) { s.chillAt = w.time + 4; for (const p of out) svc.applyElement(w, p, 'ice', 0.25, null); }
}
export const dayTurn = envMsg;
Object.assign(svc, { setWeather });
