// Go Live：把钩上的鱼留在水里当活饵，等更大的来。一只俯视的声呐盘：正中是活饵，影子带着方向靠过来，尖头朝哪它就往哪游。
// 哪条张口了，盘就整个变成顿键的样子收环；世界里的影子头上各挂一张签：胜算五档 + 名字。
import type { FightState, PredatorShadow } from '../sim/fight/api';
import type { Pt } from './api';
import type { Cue, Layout } from './touch';
import { clamp, damp } from '../core/math';
import { t } from '../i18n';
import { chainMul } from '../sim/progress/economy';
import { SPECIES_MAP } from '../data/species';
import { cls, empty, h, sty, svg, txt } from './dom';
import { icon, keycap, padkey } from './icons';
import { Pen, n2 } from './icons/pen';
import { keyName } from './keymap';
import { ACTS } from './theme';
import { fishSvg } from './portrait-fish';
/** 胜算五档：图标格数、词、颜色一起变 */
export const ODDS = [t('EASY|~odds'), t('EVEN|~odds'), t('TOUGH|~odds'), t('BRUTAL|~odds'), t('NO WAY|~odds')] as const;
const TINT = ['var(--aqua)', 'var(--foam)', 'var(--foam)', 'var(--coral)', 'var(--coral)'], BODY = 'M-12 0C-8.500 -7.600 3 -7.600 8 -1.800L15 -7.400Q12.200 0 15 7.400L8 1.800C3 7.600 -8.500 7.600 -12 0Z';
export class LiveHud {
  private sv = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); private pen = new Pen(); private word = h('b.pr-w.tt.over'); private keys = h('div.pr-k');
  readonly disc = h('div.pr.lv-d', null, this.sv, h('div.pr-t', null, this.word, this.keys)); readonly tags = h('div.lv-tags'); readonly chain = h('div.lv-chain');
  /** 每张签的宽，只量一次 */ private wid: number[] = []; private key = ''; private ck = '-'; private t = 0; private a = 0; private x = 0; private y = 0; private U = 1; private L!: Layout; cue: Cue | null = null; /** 倍率加成，来自构筑 */ bonus = 0;
  constructor() { this.sv.setAttribute('viewBox', '-150 -150 300 300'); this.sv.setAttribute('class', 'pr-b'); this.sv.setAttribute('aria-hidden', 'true'); }
  place(L: Layout) { this.L = L; this.wid = []; this.U = (L.touch && L.k < 1.02 ? 0.95 : 1.07) * L.k; sty(this.disc, '--u', `${this.U.toFixed(3)}px`); sty(this.disc, '--pk', L.k.toFixed(3)); this.keys.replaceChildren(keycap(keyName('strike'), 'k'), padkey('a', 'p')); }
  update(s: FightState, pts: { fish: Pt; predators: Pt[] }, dt: number, w: number) {
    this.links(s); this.t += dt; this.cue = null; const on = s.phase === 'baiting', P = on ? s.chain.predators : [], key = P.map((p) => p.inst.uid).join(); if (key !== this.key) { this.key = key; empty(this.tags); this.wid = []; for (const p of P) this.tags.append(this.tag(p)); }
    this.a = damp(this.a, on ? 1 : 0, 14, dt); sty(this.disc, 'visibility', this.a < 0.02 ? 'hidden' : 'visible'); if (this.a < 0.02) return; sty(this.disc, 'opacity', this.a.toFixed(2));
    const L = this.L, k = L.k, S = L.safe, side = pts.fish[0] < (S.l + S.r) / 2 ? 1 : -1, tx = clamp(pts.fish[0] + side * 150 * k, S.l, S.r), ty = clamp(pts.fish[1], S.t, S.b); if (this.a < 0.2) { this.x = tx; this.y = ty; } this.x = damp(this.x, tx, 5, dt); this.y = damp(this.y, ty, 5, dt); sty(this.disc, 'transform', `translate(${this.x.toFixed(1)}px,${this.y.toFixed(1)}px)`);
    this.sonar(s, P); this.place_(P, pts.predators, w);
  }
  private sonar(s: FightState, P: PredatorShadow[]) {
    const g = this.pen, R = 64, bite = P.reduce<PredatorShadow | null>((a, p) => (p.gape > 0 && p.gape > (a?.gape ?? 0) ? p : a), null), now = !!bite && bite.gape >= 0.5, col = bite ? 'var(--sun)' : 'var(--foam)'; const c = (r: number) => `M${-r} 0a${r} ${r} 0 1 0 ${r * 2} 0a${r} ${r} 0 1 0 ${-r * 2} 0Z`;
    if (bite) g.path(c(R + 4 + 46 * clamp(1 - bite.gape / 0.5)), { s: 'var(--sun)', w: 5, u: 2.6 }); g.path(c(R), { f: 'var(--ink)', a: 0.9, u: 0 }); g.path(c(R), { s: col, w: now ? 8 : 4.6, u: 3 });
    const sw = this.t * 1.9; g.path(`M0 0L${n2(R * 0.94 * Math.cos(sw))} ${n2(R * 0.94 * Math.sin(sw))}A${n2(R * 0.94)} ${n2(R * 0.94)} 0 0 0 ${n2(R * 0.94 * Math.cos(sw - 0.7))} ${n2(R * 0.94 * Math.sin(sw - 0.7))}Z`, { f: 'var(--live)', a: 0.26, u: 0 }); for (const r of [21, 42]) g.path(c(r), { s: 'var(--mute)', w: 1.6, u: 0, a: 0.5 }); const pulse = (this.t * 0.9) % 1; g.path(c(n2(7 + pulse * 16)), { s: 'var(--volt)', w: 2.4, u: 0, a: 1 - pulse });
    g.path(BODY, { f: 'var(--volt)', u: 0 }); for (const p of P) { const dx = p.x - s.fish.x, dz = p.z - s.fish.z, d = Math.hypot(dx, dz), cy = Math.cos(s.viewYaw), sy = Math.sin(s.viewYaw), rx = dx * cy - dz * sy, ry = dx * sy + dz * cy, r = 16 + clamp(d / 26) * 38, a = Math.atan2(ry, rx), k = clamp(0.62 + p.inst.tier * 0.07, 0.6, 1.25); g.push(`translate(${n2(r * Math.cos(a))} ${n2(r * Math.sin(a))})rotate(${n2((a * 180) / Math.PI)})scale(${n2(k)})`); g.path(BODY, { f: p === bite ? 'var(--sun)' : TINT[p.odds]!, u: 3 }); g.pop(); }
    g.commit(this.sv); txt(this.word, bite ? ACTS[3].name : t('Go Live')); cls(this.disc, 'wait', !bite); if (bite) this.cue = { act: 'strike', ang: 0, close: clamp(1 - bite.gape / 0.5), now, ok: false, spin: 1 };
  }
  private tag(p: PredatorShadow) { return h('div.lv-t', { class: `o${p.odds}` }, icon(`odds${p.odds + 1}`), h('span', null, h('b.tt', null, p.pest ? t('BAIT THIEF') : ODDS[p.odds]), h('i', null, p.sp.name))); }
  /** 签子挤在一起时往上摞，只在触屏控件之间活动 */
  private place_(P: PredatorShadow[], at: Pt[], w: number) {
    const L = this.L, k = L.k, lo = L.safe.l - 40 * k, hi = Math.min(w, L.safe.r + 40 * k), gap = (L.touch && k < 1.02 ? 36 : 48) * k, put: { x: number; y: number; w: number }[] = (L.touch && k < 1.02 ? [-76, -30, 16, 62, 104, 146] : [-112, -76, -30, 16, 62, 112, 146]).map((d) => ({ x: this.x, y: this.y + d * k, w: (L.touch && k < 1.02 ? 168 : 232) * k })); P.forEach((p, i) => { const e = this.tags.children[i] as HTMLElement | undefined, q = at[i]; if (!e || !q) return; cls(e, 'off', !q[2]); if (!q[2]) return; const W = (this.wid[i] ||= e.offsetWidth); const x = clamp(q[0], lo, hi); let y = clamp(q[1] - 30 * k, 60 * k, L.str.y - 90 * k); for (let n = 0; n < 9; n++) { const c = put.find((o) => Math.abs(o.x - x) < (o.w + W) / 2 + 6 && Math.abs(o.y - y) < gap); if (!c) break; y = c.y - gap - 1; } put.push({ x, y, w: W }); sty(e, 'transform', `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`); });
  }
  /** 一条咬一条的鱼串，倍率在末尾 */
  private links(s: FightState) {
    const key = s.chain.n > 0 ? s.chain.links.map((l) => l.inst.sp).join() + s.fish.inst.uid : ''; if (key === this.ck) return; this.ck = key; empty(this.chain); cls(this.chain, 'on', !!key); if (!key) return; const L = [...s.chain.links.map((l) => l.inst.sp), s.fish.inst.sp].slice(-5);
    L.forEach((id, i) => { const sp = SPECIES_MAP.get(id); if (sp) this.chain.append(h('span', { style: { '--s': (0.62 + (i / Math.max(1, L.length - 1)) * 0.5).toFixed(2) } }, svg(fishSvg(sp.look)))); }); this.chain.append(h('b.tt.n.over', null, `×${chainMul(s.chain.n, this.bonus).toFixed(1)}`));
  }
}
