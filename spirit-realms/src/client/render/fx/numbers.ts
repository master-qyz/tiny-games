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
import type { TextOpt } from './text';
import type { Kit } from './kit';
const { min, max, sin, cos, PI, hypot } = Math, TAU = PI * 2, R = Math.random;
export const WHITE = new THREE.Color('#ffffff');
/** 元素对应的字色：略提亮，暗影多提一些 */
export const hue = Object.fromEntries(ELEMENTS.map(e => [e, new THREE.Color(ELEMENT_INFO[e].color).lerp(WHITE, e === 'shadow' ? 0.35 : 0.12)])) as Record<Element, THREE.Color>;
const CRIT = new THREE.Color('#ffdc20'), HURT = new THREE.Color('#ff5a48'), GREEN = new THREE.Color('#6df08a'), DIM = new THREE.Color('#c8d0d8');
interface Acc { id: number; n: number; t: number; hits: number; crit: boolean; ult: boolean; heal: boolean; own: boolean; mine: boolean; el?: Element; top: number; x: number; y: number; z: number }
interface Label { key: string; own: boolean; end: number; x: number; y: number; w: number; h: number }
const CAP = { low: 10, mid: 12, high: 14 };
const priority = (a: Acc) => +a.ult * 8 + +a.crit * 4 + +a.mine * 2 + +a.own;
const pos = new THREE.Vector3();
export class Numbers {
  private m = new Map<string, Acc>(); private live: Label[] = [];
  private last = new Map<string, number>(); private sp = new Map<number, number>(); private avg = 0;
  constructor(private k: Kit) {}
  hit(e: Extract<FxEvent, { f: 'dmg' }>) {
    const k = this.k, s = k.ctx.store, you = s.you, mine = e.id === you, u = k.ent(e.id), D = k.dist(e.x, e.y, e.z); if (D > 70) return; const h = k.height(e.id), v = u?.v, own = mine || e.src === you || v?.owner === you || k.ent(e.src ?? 0)?.v.owner === you;
    // 命中火星：自己的完整，他人的只留一点
    if (e.n > 0 && !e.heal && e.src && k.time - (this.sp.get(e.id) ?? -9) > (own ? 0.12 : 0.3)) { this.sp.set(e.id, k.time); if (this.sp.size > 200) this.sp.clear(); const y = (u?.y ?? e.y) + h * 0.55, r = max(0.6, h * 0.35), a = R() * TAU, al = own ? 1 : 0.5, col = e.el ? EC[e.el] : STEEL; k.p.fire(SPARK, e.x + sin(a) * 0.2, y, e.z + cos(a) * 0.2, col, r * (e.crit ? 1.4 : 0.9), (e.crit ? 1 : 0.55) * al, al); if (e.crit && own) { k.p.fire(STARF, e.x, y, e.z, GOLD, 0.9, 1); k.p.fire(RINGP, e.x, y, e.z, GOLD, 0.8, 1, 0.7); } }
    if (!k.ctx.settings.dmgNum.value || (!own && D > 24)) return;
    if (e.n <= 0) { if (own && this.once('miss' + e.id, 0.8)) k.text(mine || e.src !== you ? '闪避' : '免疫', e.x, (u?.y ?? e.y) + h * 0.95, e.z, { size: 0.044, color: DIM, life: 0.7, rise: 0.08, pop: 1.3 }); return; }
    // 伤害包没有招式编号，取命中当时的施法者状态，不能等合并后再查。
    const ult = !e.heal && !!(e.src === you ? s.vit.peek()?.ultOn : k.ent(e.src ?? 0)?.v.ultOn);
    const key = e.id + (e.heal ? 'h' : '') + (own ? 'o' : ''), o = this.m.get(key);
    if (!o) this.m.set(key, { id: e.id, n: e.n, t: k.time, hits: 1, ult, crit: !!e.crit, heal: !!e.heal, own, mine, el: e.el, top: e.n, x: e.x, y: e.y, z: e.z }); else { o.n += e.n; o.hits++; o.ult ||= ult; o.crit ||= !!e.crit; o.x = e.x; o.y = e.y; o.z = e.z; if (e.n > o.top) { o.top = e.n; o.el = e.el; } }
  }
  /** 同一 key 在 gap 秒内只放行一次 */
  once(key: string, gap: number) { const t = this.k.time, l = this.last.get(key) ?? -99; if (t - l < gap && t >= l) return false; if (this.last.size > 200) for (const [q, w] of this.last) if (t - w > 5) this.last.delete(q); this.last.set(key, t); return true; }
  private show(key: string, a: Acc) {
    const k = this.k, u = k.ent(a.id), n = Math.round(a.n); if (n < 1) return;
    const text = (a.heal ? '+' : a.mine ? '-' : '') + n, one = a.n / a.hits;
    const small = a.own && !a.mine && !a.heal && !a.crit && !a.ult && one < this.avg * .35;
    if (a.own && !a.mine && !a.heal) this.avg += (one - this.avg) * .12;
    const big = min(.024, Math.log10(n) * .0065), burst = a.crit && a.own && !a.mine && !a.heal;
    const size = burst ? (a.ult ? .085 : .105) : a.mine ? .05 + big : (small || !a.own ? .034 : .046) + big * (small ? .4 : .85);
    const color = a.heal ? GREEN : a.mine ? HURT : burst || a.ult ? CRIT : a.el ? hue[a.el] : WHITE;
    const life = burst ? .86 : small ? .64 : .78, rise = burst ? .105 : .078, pop = a.hits > 1 ? 1.52 : small ? 1.1 : 1.29;
    const opt: TextOpt = { size, burst, life, rise, pop, color, damage: !a.mine && !a.heal, a: a.own ? (small ? .85 : 1) : .5 };
    const cam = k.ctx.engine.camera, aspect = cam.aspect, me = k.t.me, cursor = k.ctx.ctl?.hud?.cursor.peek();
    const ax = cursor ? (cursor[0] * 2 - innerWidth) / innerHeight : 0, ay = cursor ? 1 - cursor[1] * 2 / innerHeight : 0;
    pos.set(u?.x ?? a.x, (u?.y ?? a.y) + k.height(a.id) + .1, u?.z ?? a.z).applyMatrix4(cam.matrixWorldInverse);
    if (pos.z > -.3) return;
    const at = min(1.05, max(.42, -13 / pos.z)), s = size * at * pop;
    pos.applyMatrix4(cam.projectionMatrix);
    if (Math.abs(pos.x) > 1.15 || Math.abs(pos.y) > 1.4) return;
    // 横纵均用半屏高，预留爆击贴纸、弹出和上升的空间。挤不下时舍去低优先级字。
    const w = max(text.length * .27, burst ? 1.11 : 0) * s + .012, h = (burst ? .85 : .51) * s + rise * at * .5;
    const lift = rise * at * .5 + (burst ? size * .54 : 0), side = pos.x * aspect < me.x * aspect ? -1 : 1;
    for (let i = 0; i < 24; i++) {
      const col = i % 5, dx = (col % 2 ? 1 : -1) * Math.ceil(col / 2) * (2 * w + .04);
      const x = pos.x * aspect + dx * side, y = min(.96 - h, pos.y + lift + Math.floor(i / 5) * (h * 1.6 + .02));
      if (Math.abs(x) + w > aspect || Math.abs(y) + h > .99) continue;
      if (Math.abs(x - ax) < w + .095 && Math.abs(y - ay) < h + .095) continue;
      if (Math.abs(x - me.x * aspect) < w + me.w * aspect * 1.52 && Math.abs(y - me.y) < h + me.h * 1.14) continue;
      if (this.live.some(q => Math.abs(x - q.x) < w + q.w && Math.abs(y - q.y) < (h + q.h) * .78)) continue;
      pos.set(x / aspect, y - lift, pos.z).unproject(cam);
      k.text(text, pos.x, pos.y, pos.z, opt);
      this.live.push({ key, own: a.own, end: k.time + life, x, y, w, h });
      return;
    }
  }
  update() {
    const t = this.k.time, l = this.live;
    if (l.length) this.live = l.filter(x => x.end > t);
    if (!this.m.size) return;
    const cap = CAP[this.k.ctx.settings.quality.value] ?? CAP.mid;
    for (const [key, a] of [...this.m].sort(([, a], [, b]) => priority(b) - priority(a) || a.t - b.t)) {
      const age = t - a.t, major = a.crit || a.ult;
      if (age < (major ? .09 : .18)) continue;
      if (age > 1) { this.m.delete(key); continue; }
      if (this.live.length >= cap - (major || a.mine ? 0 : 2)) continue;
      if (!a.own && this.live.filter(x => !x.own).length >= 3) continue;
      if (this.live.some(x => x.key === key && (!major || x.end - t > .52))) continue;
      this.m.delete(key); this.show(key, a);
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
