import { ULT_STYLES as A, type UltGauge } from '../../shared/data/ult-styles';
import type { UltVariant } from '../../shared/data/ult-beasts';
import type { PlayerEnt, Unit } from '../ents';
import type { World } from '../world';
import { heal, makeCtx } from './damage';
import { around, friendly, isFoe, los, mid, type Pt } from './geom';
import { addShield, applyStatus, clearStatus, hasStatus, syncShield } from './status';
import { hyp, uc } from './state';

const distance = (a: Pt, b: Pt) => hyp(a.x - b.x, a.z - b.z);
const chest = (u: Unit) => ({ x: u.x, y: mid(u), z: u.z });
export function party(w: World, p: PlayerEnt, radius: number) {
  return [...w.players.values()].filter(u => u.conn && u.hp > 0 && !u.dead && u.downed === undefined && friendly(p, u)
    && (!p.realm || p.realm.squad === u.realm?.squad) && distance(u, p) <= radius && Math.abs(u.y - p.y) <= radius
    && (u === p || los(w, chest(p), chest(u), p.team)));
}
export function circle(w: World, p: PlayerEnt, center: Pt, radius: number) {
  const ctx = makeCtx(p, 'wood'), from = 'height' in center ? chest(center as Unit) : { ...center, y: center.y + 1 };
  return around(w, center.x, center.y, center.z, radius, u => isFoe(p, ctx, u) && !hasStatus(u, 'invuln')
    && distance(center, u) <= radius && (center === u || los(w, from, chest(u), p.team)));
}
export function orders(w: World, p: PlayerEnt, command?: { id: number; split: boolean }) {
  const foes = circle(w, p, p, A.pack.range).filter(u => !hasStatus(u, 'stealth'));
  foes.sort((a, b) => +(b.id === command?.id) - +(a.id === command?.id) || distance(p, a) - distance(p, b) || a.id - b.id);
  const order: UltGauge['order'] = !foes.length ? undefined : command?.split && foes.length > 1 ? 'split' : 'focus';
  return { foes, order };
}

// 用实际回上的比例占额度。定额治疗不再经过治疗加成和灵链分摊，否则能绕过受益者的上限。
export function flower(w: World, p: PlayerEnt, u: Unit, ratio: number) {
  const s = uc(u), hp = u.hp, max = u.stats.maxHp;
  const list = s.flowers = (s.flowers ?? []).filter(h => h.until > w.time + 1e-6);
  const room = A.bloom.healCap - list.reduce((n, h) => n + h.ratio, 0);
  if (room <= 1e-8 || hp >= max) return;
  heal(w, p, u, max * Math.min(room, ratio), true);
  if (u.hp > hp) list.push({ until: w.time + A.bloom.healWindow, ratio: (u.hp - hp) / max, src: p.id });
}
export function tickFlowers(w: World, p: PlayerEnt) {
  const s = uc(p), r = s.petals;
  if (s.flowers && !s.flowers.some(h => h.until > w.time + 1e-6)) s.flowers = undefined;
  if (!r || r.next > w.time + 1e-6) return;
  const source = w.players.get(r.src);
  if (source && friendly(source, p)) flower(w, source, p, r.ratio);
  r.next++;
  if (!source || r.next > r.until + 1e-6) s.petals = undefined;
}

// 换阵只撤自己给自己的效果。已吃到的回春额度仍留在受益者身上，不能换甲绕过。
export function clearOwnEffects(w: World, p: PlayerEnt) {
  const s = uc(p);
  if (s.petals?.src === p.id) s.petals = undefined;
  if (s.shields.some(h => h.art && h.src === p.id)) {
    s.shields = s.shields.filter(h => !h.art || h.src !== p.id);
    syncShield(w, p);
  }
  for (const a of p.statuses.slice()) if (a.art && a.src === p.id) clearStatus(w, p, a.id, p.id);
}

type Effect = Exclude<UltVariant, { set: unknown }>;
interface Check {
  seg: number; charged?: boolean; order?: UltGauge['order']; low?: boolean; layers?: number; targets?: number; cuts?: number; beat?: number; embers?: number;
}
function meets(key: Effect['condition'], c: Check) {
  switch (key) {
    case 'any': return true;
    case 'beat3': return c.beat === 3;
    case 'onBeat': return !!c.beat;
    case 'embers9': return (c.embers ?? 0) >= 9;
    case 'low': case 'hpBelow40': return c.low;
    case 'focusLow': return c.order === 'focus' && c.low;
    case 'focus': case 'split': return key === c.order;
    case 'early': return c.seg < 9;
    case 'full': return c.seg === 9;
    case 'charged': return c.charged;
    case 'layers2': case 'layers3': case 'layers5': return (c.layers ?? 0) >= +key.slice(-1);
    case 'targets2': case 'targets3': return (c.targets ?? 0) >= +key.slice(-1);
    case 'cuts2': case 'cuts3': return (c.cuts ?? 0) >= +key.slice(-1);
    default: return false;
  }
}
export function bonus(v: UltVariant | undefined, c: Check) {
  return v && 'trigger' in v && v.trigger === 'hit' && v.effect === 'damageBonus' && meets(v.condition, c) ? 1 + v.value : 1;
}
export function extra(w: World, p: PlayerEnt, v: UltVariant | undefined, used: Set<number>, event: Effect['trigger'], u: Unit, c: Check) {
  if (!v || !('trigger' in v) || event !== v.trigger || v.effect === 'damageBonus' || !meets(v.condition, c)) return;
  const { value, seconds = 0, effect } = v;
  for (const t of v.target === 'party' ? party(w, p, 6) : [v.target === 'self' ? p : u]) {
    if (used.has(t.id) || !t.hp || t.dead) continue;
    used.add(t.id);
    switch (effect) {
      case 'heal':
        if (event === 'healed') flower(w, p, t, value);
        else heal(w, p, t, t.stats.maxHp * value, true);
        break;
      case 'regen': {
        const s = uc(t), old = s.petals;
        s.petals = { src: p.id, ratio: Math.max(value, old?.ratio ?? 0), next: old?.next ?? w.time + 1, until: w.time + seconds };
        break;
      }
      case 'haste': case 'slow': applyStatus(w, t, { id: effect, dur: event === 'inside' ? .2 : seconds, power: value, art: true, field: event === 'inside' || undefined }, p); break;
      case 'shield': addShield(w, t, value * t.stats.maxHp, seconds, 'variant', p.id); break;
      case 'reveal': clearStatus(w, t, 'stealth'); uc(t).revealedUntil = w.time + seconds; break;
    }
  }
}
