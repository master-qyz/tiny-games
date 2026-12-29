/**
 * 飘字：伤害数字、反应名、技能提示。
 * 原则：同一目标的伤害先合并再出字，屏上总数有上限，彼此错开、不压住主角；反应名同名短时间只出一次。
 */
import * as THREE from 'three';
import { ELEMENTS, type Element } from '../../../shared/types';
import { ELEMENT_INFO } from '../../../shared/data/elements';
import type { FxEvent } from '../../../shared/protocol';
import { EC, GOLD, STEEL } from './gl';
import { RINGP, SPARK, STARF } from './elems';
import type { Kit } from './kit';
const { min, max, sin, cos, PI, hypot } = Math, TAU = PI * 2, R = Math.random;
export const WHITE = new THREE.Color('#ffffff');
/** 元素对应的字色：略提亮，暗影多提一些 */
export const hue = Object.fromEntries(ELEMENTS.map(e => [e, new THREE.Color(ELEMENT_INFO[e].color).lerp(WHITE, e === 'shadow' ? 0.35 : 0.12)])) as Record<Element, THREE.Color>;
const CRIT = new THREE.Color('#ffdc20'), HURT = new THREE.Color('#ff5a48'), GREEN = new THREE.Color('#6df08a'), DIM = new THREE.Color('#c8d0d8');
/** own：2 自己或随行造成/承受 1 队友 */
interface Acc { id: number; n: number; t: number; hits: number; crit: boolean; heal: boolean; own: boolean; mine: boolean; el?: Element; top: number; x: number; y: number; z: number }
/** 同时在屏的数字上限 [自己, 他人] */
const CAP = { low: [8, 3], mid: [12, 5], high: [14, 6] } as const;
export class Numbers {
  private m = new Map<string, Acc>(); private side = 1; /** 在屏数字：目标、归属、消失时刻 */ private live: { id: number; own: boolean; end: number }[] = []; private last = new Map<string, number>(); private sp = new Map<number, number>(); /** 自己单次伤害的近期均值，用来判断持续伤害小字 */ private avg = 0;
  constructor(private k: Kit) {}
  hit(e: Extract<FxEvent, { f: 'dmg' }>) {
    const k = this.k, s = k.ctx.store, you = s.you, mine = e.id === you, u = k.ent(e.id), D = k.dist(e.x, e.y, e.z); if (D > 70) return; const h = k.height(e.id), v = u?.v, own = mine || e.src === you || v?.owner === you || k.ent(e.src ?? 0)?.v.owner === you;
    // 命中火星：自己的完整，他人的只留一点
    if (e.n > 0 && !e.heal && e.src && k.time - (this.sp.get(e.id) ?? -9) > (own ? 0.12 : 0.3)) { this.sp.set(e.id, k.time); if (this.sp.size > 200) this.sp.clear(); const y = (u?.y ?? e.y) + h * 0.55, r = max(0.6, h * 0.35), a = R() * TAU, al = own ? 1 : 0.5, col = e.el ? EC[e.el] : STEEL; k.p.fire(SPARK, e.x + sin(a) * 0.2, y, e.z + cos(a) * 0.2, col, r * (e.crit ? 1.4 : 0.9), (e.crit ? 1 : 0.55) * al, al); if (e.crit && own) { k.p.fire(STARF, e.x, y, e.z, GOLD, 0.9, 1); k.p.fire(RINGP, e.x, y, e.z, GOLD, 0.8, 1, 0.7); } }
    if (!k.ctx.settings.dmgNum.value || (!own && D > 24)) return;
    if (e.n <= 0) { if (own && this.once('miss' + e.id, 0.8)) k.text(mine || e.src !== you ? '闪避' : '免疫', e.x, (u?.y ?? e.y) + h * 0.95, e.z, { size: 0.044, color: DIM, life: 0.7, rise: 0.08, pop: 1.3 }); return; }
    const key = e.id + (e.heal ? 'h' : '') + (own ? 'o' : ''), o = this.m.get(key);
    if (!o) this.m.set(key, { id: e.id, n: e.n, t: k.time, hits: 1, crit: !!e.crit, heal: !!e.heal, own, mine, el: e.el, top: e.n, x: e.x, y: e.y, z: e.z }); else { o.n += e.n; o.hits++; o.crit ||= !!e.crit; o.x = e.x; o.y = e.y; o.z = e.z; if (e.n > o.top) { o.top = e.n; o.el = e.el; } }
  }
  /** 同一 key 在 gap 秒内只放行一次 */
  once(key: string, gap: number) { const t = this.k.time, l = this.last.get(key) ?? -99; if (t - l < gap && t >= l) return false; if (this.last.size > 200) for (const [q, w] of this.last) if (t - w > 5) this.last.delete(q); this.last.set(key, t); return true; }
  private show(a: Acc) {
    const k = this.k, u = k.ent(a.id), h = k.height(a.id), n = Math.round(a.n); if (n < 1) return; const big = min(0.024, Math.log10(max(1, n)) * 0.0065), x = u?.x ?? a.x, y = (u?.y ?? a.y) + h * 0.98 + 0.1, z = u?.z ?? a.z, s = String(n); this.side = -this.side; const one = a.n / a.hits; let small = false; if (a.own && !a.mine && !a.heal) { small = !a.crit && one < this.avg * 0.35; this.avg += (one - this.avg) * 0.12; }
    const o = a.heal ? { size: (a.own ? 0.046 : 0.036) + big * 0.5, color: GREEN, life: 0.95, rise: 0.12, pop: 1.25 } : a.mine ? { size: 0.05 + big, color: HURT, life: 0.9, rise: 0.07, pop: a.crit ? 1.8 : 1.4 } : a.crit && a.own ? { burst: true, size: k.ctx.settings.touch.value ? 70 / innerHeight : .14, color: CRIT, life: 1, rise: .18, pop: 1.4 } : { size: (a.own ? (small ? 0.034 : 0.046) : 0.034) + big * (small ? 0.4 : 0.9), color: a.el ? hue[a.el] : WHITE, life: small ? 0.7 : 0.85, rise: 0.1, pop: small ? 1.1 : 1.35 };
    if (o.burst && k.ctx.store.vit.peek()?.ultOn) { o.size *= .68; o.life = .76; }
    k.text((a.heal ? '+' : a.mine ? '-' : '') + s, x, y, z, { ...o, damage: !a.mine && !a.heal, a: a.own ? (small ? 0.85 : 1) : 0.5, dx: this.side * (a.crit && a.own ? .15 : .03), clear: true }); this.live.push({ id: a.id, own: a.own, end: k.time + o.life * 0.7 });
  }
  update() {
    const t = this.k.time, l = this.live; let w = 0, mineN = 0, other = 0; for (const x of l) if (x.end > t) { l[w++] = x; if (x.own) mineN++; else other++; } l.length = w; if (!this.m.size) return; const [A, B] = CAP[this.k.ctx.settings.quality.value] ?? CAP.mid;
    for (const [q, a] of this.m) { // 首击尽快出字；连续受击时每 0.45 秒结算一次；满员则继续累加
      const near = l.filter(x => x.id === a.id && x.own === a.own).length, age = t - a.t, gap = near ? (a.own ? 0.45 : 0.8) : 0.1; if (age < gap) continue; if (!a.own && (other >= B || near)) { if (age > 1.5) this.m.delete(q); continue; } if (a.own && !a.mine && (mineN >= A || near >= 2) && age < 1.2) continue; this.m.delete(q); this.show(a); if (a.own) mineN++; else other++;
    }
  }
  /** 反应名：同名 1.8 秒内 14 米范围只出一次，且同时最多两个 */
  private names: { r: string; x: number; z: number; t: number }[] = [];
  reaction(r: string, name: string, color: THREE.Color, x: number, y: number, z: number) {
    const t = this.k.time, l = this.names.filter(n => t >= n.t && t - n.t < 1.8); this.names = l; if (l.some(n => n.r === r && hypot(n.x - x, n.z - z) < 14) || l.filter(n => t - n.t < 0.7).length >= 2) return; l.push({ r, x, z, t });
    this.k.text(name, x, y + 2.1, z, { size: 0.062, color, life: 1, rise: 0.1, pop: 1.6, clear: true });
  }
  clear() { this.m.clear(); this.sp.clear(); this.live.length = 0; this.last.clear(); this.names.length = 0; this.avg = 0; }
}
