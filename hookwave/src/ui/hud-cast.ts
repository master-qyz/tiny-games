// 抛竿 HUD。右边一根真的水深：鱼线垂下去，钩停在哪就钓哪层，这层有谁直接画在水里；蓄力时屏下那根弦被拉弯，松手弹直。
import type { CastHudInfo, UiSettings } from './api';
import type { Progress } from '../sim/progress/api';
import { clamp, damp } from '../core/math';
import { BAIT_MAP } from '../data/baits';
import { SPECIES_MAP } from '../data/species';
import { T, t } from '../i18n';
import { cls, depthText, empty, h, num, sty, svg, txt } from './dom';
import { cap, rich } from './dom-kit';
import { icon } from './icons';
import { fishSvg } from './portrait-fish';
import { keyName } from './keymap';
import { strings } from './string';
import type { StringView } from './hud-string';
import type { View } from './theme';
import type { Layout, Touch } from './touch';
import './hud-cast.css';

export class CastHud {
  readonly el = h('div.hud.hud-cast'); private L!: Layout; private v!: View; private t = 0; private calm = false;
  // 水深
  private water = h('div.c-water', null, h('i.c-wl')); private lineE = h('div.c-line', null, svg('<svg viewBox="0 0 24 30" aria-hidden="true"><path d="M13 0v15a5.500 5.500 0 1 1-10.500-2.300M2.500 12.700L1 17M2.500 12.700L6.500 15"/></svg>')); private read = h('div.c-read.tt.n'); private folk = h('div.c-folk'); private col = h('div.c-col', null, this.folk, this.water, this.lineE, this.read); private lk = ''; private lay: { e: HTMLElement; lo: number; hi: number }[] = [];
  private maxD = 1; private depth = 1; /** 手指要去的深度；动作只有「深一格、浅一格」，所以每帧追过去 */ private want: number | null = null;
  // 弦
  private bow = svg('<svg class="c-bow" aria-hidden="true"><path class="bed"/><path class="on"/></svg>'); /** 弦的左右两头、能拉多深（像素） */ private bx: [number, number, number] = [0, 0, 90]; private pull = 0; private kick = 0; private kickV = 0; private dist = h('div.c-dist.tt.n.over'); private far = h('b'); private lastNib = false; private lastSt = '';
  private tip = h('div.c-tip.over'); private tipK = ''; private back = h('button.c-back', { onclick: () => this.act('reelin') }, h('span.rbtn', null, icon('back')), h('b.tt.over'), cap(keyName('s3'), 'B')); private nm = h('div.c-named', null, icon('crown'), h('b.tt'), h('span'));
  private bait = h('button.c-bait', { 'aria-label': t('Change bait'), onclick: () => this.toggleBox() }, h('span.disc', null, icon('bait')), h('b.over')); private box = h('div.c-box'); private boxOn = false;
  /** 第一个参数是旧弦的画布，现在的弦自己画，留着签名只为不动 index.ts */
  constructor(readonly string: StringView, private touch: Touch, private progress: Progress, private act: (a: string) => void) {
    this.dist.append(this.far); this.el.append(h('div.floor'), h('div.c-mid', null, this.bow, this.dist), this.tip, this.back, this.nm, h('div.c-bw', null, this.box, this.bait), this.col);
    const drag = (e: PointerEvent) => { const r = this.water.getBoundingClientRect(); this.want = clamp((e.clientY - r.top) / r.height) * this.maxD; }; this.col.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); try { this.col.setPointerCapture(e.pointerId); } catch { /* 指针已失效 */ } drag(e); }); this.col.addEventListener('pointermove', (e) => { if (this.col.hasPointerCapture(e.pointerId)) drag(e); });
  }
  place(L: Layout, v: View, set: UiSettings) { this.L = L; this.v = v; this.calm = set.calm; cls(this.el, 'touching', L.touch); this.lk = ''; this.tipK = ''; const s = this.el.style;
    // 弦横贯整屏，和搏鱼时是同一根。比搏鱼时高一些，底下要留出往下拉的地方；手机上只够拉浅一点
    const up = v.short ? 106 * L.k : L.touch ? Math.max(138 * L.k, 132) : 122 * v.k; this.bx = [-20, v.w + 20, v.short ? 62 * L.k : L.touch ? 92 * L.k : 86 * v.k]; s.setProperty('--sy', `${Math.round(v.h - v.safe.b - up)}px`);
    if (L.touch) { s.setProperty('--ax', `${set.lefty ? L.act.x + L.act.r : v.w - L.act.x + L.act.r}px`); s.setProperty('--ay', `${v.h - L.act.y - L.act.r}px`); } this.back.lastElementChild!.replaceWith(cap(keyName('s3'), 'B')); }
  /** 点开横排换饵：手里有的，外加「空钩」 */
  private toggleBox(on = !this.boxOn) {
    this.boxOn = on; cls(this.box, 'on', on); empty(this.box); if (!on) return; const s = this.progress.s, own = Object.entries(s.baits).filter(([id, n]) => n > 0 && BAIT_MAP.has(id)).slice(0, this.v.short ? 5 : 7), cur = this.progress.loadout().bait?.id ?? null;
    const one = (id: string | null, name: string, n: string) => h('button.c-b', { class: id === cur ? 'on' : '', onclick: () => { const c = { c: 'bait', id } as const; if (!this.progress.can(c)) { this.progress.run(c); } this.toggleBox(false); } }, h('span', null, name), n && h('b.n', null, n));
    this.box.append(one(null, t('Bare hook'), ''), ...own.map(([id, n]) => { const b = BAIT_MAP.get(id)!; return one(id, b.name, b.reusable ? '∞' : num(n)); }));
  }
  update(i: CastHudInfo, dt: number) {
    this.t += dt; const wait = i.state === 'wait', aim = i.state === 'aim', pow = i.state === 'power', Tc = this.L.touch; if (this.lastSt !== i.state) { for (const s of ['aim', 'power', 'fly', 'wait']) cls(this.el, 'st-' + s, i.state === s); if (this.boxOn && !aim) this.toggleBox(false); if (i.state === 'fly') { this.kick = this.pull; this.kickV = 0; } this.lastSt = i.state; } cls(this.el, 'bare', !!i.bare);
    this.string_(i, dt); this.water_(i, dt);
    const b = i.bait ?? t('Bare hook'); txt(this.bait.lastElementChild!, b);
    const N = i.named, all = !!N && !N.miss.length; cls(this.nm, 'on', !!N && !i.bare && (aim || (all && pow))); if (N) { txt(this.nm.children[1]!, N.name); txt(this.nm.lastElementChild!, all ? t('Everything is right. Cast now.') : T`Still needs: ${N.miss.join(', ')}`); cls(this.nm, 'ok', all); }
    const k = wait ? (i.nibble ? 'nib' : 'wait') : aim ? 'aim' : '', key = k + Tc; if (key !== this.tipK) { this.tipK = key; this.tip.replaceChildren(...(k === 'aim' ? (Tc ? [h('span', null, rich(t('Hold {strike} to wind up. Let go to cast.')))] : [cap(keyName('strike'), 'A'), h('span', null, t('Hold to wind up. Let go to cast.'))]) : k === 'wait' ? [h('span', null, t('Feel the line'))] : k === 'nib' ? [h('span', null, t('Just a nibble. Wait.'))] : [])); }
    this.touch.actId = aim || pow ? 'cast' : null; this.touch.actLabel = t('CAST|~button'); this.touch.aiming = aim || pow; txt(this.back.children[1]!, aim ? t('Back to the boat') : t('Reel in'));
  }
  /** 屏下那根弦：蓄力越满拉得越弯，数目坐在弯出来的窝里；满格时弦变白加粗；松手后带阻尼弹回 */
  private string_(i: CastHudInfo, dt: number) {
    const pow = i.state === 'power'; this.pull = damp(this.pull, pow ? i.power : 0, pow ? 24 : 40, dt); if (i.nibble && !this.lastNib) this.kickV += 9; this.lastNib = !!i.nibble;
    if (!pow) { for (let n = 0, q = dt / 4; n < 4; n++) { this.kickV += (-this.kick * 900 - this.kickV * 5) * q; this.kick += this.kickV * q; } } else this.kick = this.kickV = 0;
    const B = strings.bands, vib = ((i.vib ?? 0) * 60 + 4) * 0.6, tm = this.t, [x0, x1, deep] = this.bx, w = x1 - x0, A = pow ? this.pull * deep : this.kick * deep * 0.7, N = 84; let d = '';
    for (let n = 0; n <= N; n++) {
      const u = n / N, e = Math.min(1, Math.sin(Math.PI * u) * 2.2), r0 = Math.abs(u * 2 - 1), tri = clamp(1 - (Math.sqrt(r0 * r0 + 0.0016) - 0.04) / 0.961), x = u * w;
      const q = pow ? 1.5 * this.pull * Math.sin(tm * 46 + u * 30) : this.calm ? 0 : vib * (B[0] * 2.4 * Math.sin(x / 90 + tm * 4) + B[1] * 2 * Math.sin(x / 42 - tm * 6) + B[3] * 1.2 * Math.sin(x / 19 + tm * 9)) * 0.7;
      d += `${n ? 'L' : 'M'}${(x0 + x).toFixed(0)} ${((pow ? Math.pow(tri, 1.6) : Math.sin(Math.PI * u)) * A + e * q).toFixed(1)}`;
    }
    for (const p of this.bow.children) p.setAttribute('d', d); const max = pow && i.power > 0.94; cls(this.bow, 'max', max); txt(this.far, pow ? depthText(i.dist) : ''); cls(this.dist, 'max', max); sty(this.dist, '--y', `${(this.pull * deep).toFixed(1)}px`);
  }
  private water_(i: CastHudInfo, dt: number) {
    this.maxD = Math.max(1, i.maxDepth); this.depth = i.depth; if (this.want !== null) { const st = Math.max(0.5, this.maxD * 0.08); for (let n = 0; n < 2 && this.want !== null; n++) { const d = this.want - this.depth; if (Math.abs(d) <= st * 0.55 || i.state !== 'aim') this.want = null; else { this.act(d > 0 ? 'depth+' : 'depth-'); this.depth += Math.sign(d) * st; } } }
    const f = clamp(i.depth / this.maxD); sty(this.col, '--d', f.toFixed(3)); txt(this.read, i.depth < 10 && depthText(1).includes('m') ? T`${+i.depth.toFixed(1)} m` : depthText(i.depth)); void dt;
    const key = i.table.slice(0, 5).map((x) => x.sp + x.known + Math.round(x.p * 12)).join() + Math.round(this.maxD); if (key !== this.lk) this.fishes(i, key);
    for (const x of this.lay) cls(x.e, 'here', i.depth >= x.lo - 0.4 && i.depth <= x.hi + 0.4);
  }
  /** 谁在哪层。名字挤在一起时上下推开，鱼影仍留在自己那层 */
  private fishes(i: CastHudInfo, key: string) {
    this.lk = key; empty(this.folk); this.lay = []; for (const e of [...this.water.querySelectorAll('.c-sil')]) e.remove(); const H = this.water.clientHeight || 300, gap = (this.v.short ? 34 : 44) * (this.v.short ? 1 : this.v.k) / H, top = Math.max(0.01, ...i.table.map((x) => x.p));
    const l = i.table.slice(0, this.v.short ? 4 : 5).flatMap((x) => { const sp = SPECIES_MAP.get(x.sp); if (!sp) return []; const lo = Math.min(sp.depth[0], this.maxD), hi = Math.min(sp.depth[1], this.maxD); return [{ x, sp, lo, hi, at: clamp((lo + hi) / 2 / this.maxD, 0.08, 0.92), y: 0 }]; }).sort((a, b) => a.at - b.at);
    l.forEach((q, n) => { q.y = Math.max(q.at, n ? l[n - 1]!.y + gap : gap / 2); }); let over = (l[l.length - 1]?.y ?? 0) - (1 - gap / 2); if (over > 0) for (let n = l.length - 1; n >= 0; n--) { l[n]!.y = Math.min(l[n]!.y, n === l.length - 1 ? 1 - gap / 2 : l[n + 1]!.y - gap); } void over;
    l.forEach(({ x, sp, lo, hi, y }, n) => {
      const sil = h('div.c-sil', { style: { top: `${y * 100}%`, '--w': `${4.4 + 3 * Math.sqrt(x.p / top)}rem`, animationDelay: `${-n * 1.3}s` } }, svg(fishSvg(sp.look, { sil: true }))); this.water.append(sil);
      const e = h('div.c-f', { class: x.known ? '' : 'unk', style: { top: `${y * 100}%` } }, h('b.over', null, x.known ? sp.name : t('???|~unknown fish')), h('i', null, h('u', { style: { width: `${Math.max(8, (x.p / top) * 100)}%` } }))); this.folk.append(e); this.lay.push({ e, lo, hi });
    });
    if (!l.length && !i.bare) this.folk.append(h('div.c-f', { style: { top: '50%' } }, h('b.over', null, t('Nothing down here'))));
  }
}
