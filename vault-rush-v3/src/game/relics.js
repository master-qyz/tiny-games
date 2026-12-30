// 老物件：今晚哪一件、第几晚、打完算不算到家。三晚保底：第一晚只听见声，第二晚有人指方向，第三晚店主自己开门送出来，一定到家。
import { RELICS, RELIC_IDS } from '../data/street.js';
import { placeOf } from '../data/places.js';
import { ECO } from '../data/tune.js';
import { ready } from '../data/ready.js';
import { delivery } from './progress.js';
import { heardOf } from './deal.js';

/** 今晚有没有老物件 → { id, night:1|2|3 } | null。特殊地点、大活、小活、灯会、零号金库、连环劫、还没教到的时候都没有 */
export function tonight(d, place, plan, { chain = false } = {}) {
  const p = typeof place === 'object' ? place : placeOf(place); if (p.kind !== 'bank' || delivery(d) || chain || plan.big || plan.act || plan.mini || plan.lamp || !plan.on.includes('relic')) return null;
  if (plan.hint) return { id:plan.hint, night:1, hint:true };
  if ('find' in plan && !plan.find && p.chapter >= d.story.ch) return null;
  if ('find' in plan && !plan.find && (plan.treat || plan.beat || d.street.loan)) return null;
  // 锅已经多找了一晚，茶馆的店主就跟着线索来接，两个铺子合计最多顺延一晚。
  if (plan.find === 'parrot' && d.relics.home.pot > ECO.start.length) return { id:plan.find, night:3 };
  const id = plan.find || RELIC_IDS.find((k) => RELICS[k].from === p.id && !d.relics.home[k] && ready('relic', k)); return id ? { id, night: Math.min(3, (d.relics.heard[id] || (plan.find ? 1 : 0)) + 1) } : null;
}
/** 打完这一单怎么算 → 'home' 到家 | 'heard' 又听见一晚 | null 不算。ok = 装着货逃回来了；empty = 空车走的。中途退出什么都不算 */
export function closeNight(d, run, { ok, empty = false }) {
  const r = run.relic; if (!r || run.quit || d.relics.home[r.id]) return null;
  if (r.hint) { if (empty) return null; d.relics.heard[r.id] = 1; return 'heard'; }
  if (r.night >= 3 || (ok && r.state === 'van')) { d.relics.home[r.id] = run.no; delete d.relics.heard[r.id]; return 'home'; }
  if (r.state !== 'van' && (empty || !(run.alarmAt != null || heardOf(run.place.id, run.rooms.opened)))) return null; // 铃响过、或者翻开三间，才算“听见一次”；装上车又在路上丢了，也算一晚
  d.relics.heard[r.id] = r.night; return 'heard';
}
