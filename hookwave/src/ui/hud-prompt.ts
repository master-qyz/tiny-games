// 提示盘：跟在鱼外侧的一只盘。来势段空心，只画鱼要做什么；解法段实心，框的形状就是该动的控件，盘下只写当前这一步的动作词。
// 图来自 icons/tech.ts；框由这里自己画，因为它要在步骤之间变形，还要跟着倾的方向转尖角。盘上亮什么，cue 就交给触屏控件亮什么。
import type { Tech } from '../core/types';
import type { ActiveMove, FightState } from '../sim/fight/api';
import type { Pt } from './api';
import type { Cue, Layout } from './touch';
import { clamp, damp, hypot2, wrapPi } from '../core/math';
import { T, t } from '../i18n';
import { cls, h, replay, sty, txt } from './dom';
import { icon, keycap, omenIcon, padkey, techIcon, type Act, type OmenNode, type TechNode } from './icons';
import { Pen, n2 } from './icons/pen';
import { KEYS, keyName, type KeyId } from './keymap';
import { ACTS } from './theme';

const TAU = Math.PI * 2, UP = -Math.PI / 2, DOWN = Math.PI / 2, N = 72, FR = 42, OUT = 58;
const FOAM = 'var(--foam)', VOLT = 'var(--volt)', SUN = 'var(--sun)', CORAL = 'var(--coral)', INK = 'var(--ink)';
type V2 = [number, number];
const WORD: Record<'lean' | 'reel' | 'give' | 'strike' | 'off', string> = { reel: ACTS[0].name, give: ACTS[1].name, lean: ACTS[2].name, strike: ACTS[3].name, off: ACTS[4].name };
type Word = keyof typeof WORD;
/** 教学条后面跟的一行键位（键鼠）。玩家会改键，所以每次读都现取 */
const K = keyName, wasd = () => `${K('up')} ${K('left')} ${K('down')} ${K('right')}`, sides = () => `${K('left')} ${K('right')}`, then = (a: string, b: string) => T`${a}, then ${b}`, both = (a: string, b: string) => T`${a} and ${b}`, or = (a: string, b: string) => T`${a} or ${b}`;
const HAND: Record<Tech, () => string> = {
  oppose: sides, give: () => then('RMB', K('strike')), bow: () => then(K('down'), K('strike')), hoist: () => both(K('up'), 'LMB'), pluck: () => then('LMB', K('strike')), pump: () => then(K('up'), both(K('down'), 'LMB')), unwind: wasd, still: () => '',
  rhythm: () => K('strike'), tune: () => or('LMB', 'RMB'), track: wasd, chase: () => then('LMB', or(K('left'), K('right'))), breath: () => then('RMB', 'LMB'), arc: wasd, steer: sides, doubt: () => '',
};
export const HANDS = Object.defineProperties({}, Object.fromEntries(Object.entries(HAND).map(([k, get]) => [k, { get, enumerable: true }]))) as Record<Tech, string>;

// ───── 框：72 个方向上的半径。形状之间直接插值，框就会在 120 毫秒里长成下一个 ─────
type Shape = Float32Array; const CO = Float32Array.from({ length: N }, (_, i) => Math.cos((i / N) * TAU)), SI = Float32Array.from({ length: N }, (_, i) => Math.sin((i / N) * TAU));
function shape(act: Act, ang: number, o: Shape) {
  for (let i = 0; i < N; i++) {
    const a = (i / N) * TAU; let r = FR * 0.97;
    if (act === 'lean') { const d = Math.abs(wrapPi(a - ang)), c = Math.abs(Math.cos(d)), s = Math.abs(Math.sin(d)); r = (FR * 1.13) / Math.pow(Math.pow(c, 1.26) + Math.pow(s, 1.26), 1 / 1.26) + FR * 0.19 * Math.exp(-((d / 0.2) ** 2)); }
    else if (act === 'reel' || act === 'give') { const w = FR * 0.82, st = FR * 0.3, c = Math.abs(CO[i]!), s = Math.abs(SI[i]!); r = c > 1e-3 && (w / c) * s <= st ? w / c : st * s + Math.sqrt(Math.max(0, w * w - st * st * c * c)); }
    else if (act === 'off') { const q = TAU / 8, m = ((a % q) + q) % q; r = (FR * 0.98 * Math.cos(q / 2)) / Math.cos(m - q / 2) + 0.5; }
    o[i] = r;
  } return o;
}
/** 沿框走一段（下标可越界，自动绕回），整体外扩 add、缩放 k */
function trace(f: Shape, a = 0, b = N, k = 1, add = 0): string { let d = ''; const full = b - a >= N; for (let j = Math.floor(a); j <= (full ? Math.floor(a) + N - 1 : Math.ceil(b)); j++) { const u = full ? j : clamp(j, a, b), i0 = Math.floor(u), q = u - i0, i = ((i0 % N) + N) % N, i1 = (i + 1) % N, r = (f[i]! + (f[i1]! - f[i]!) * q) * k + add, x = CO[i]! + (CO[i1]! - CO[i]!) * q, y = SI[i]! + (SI[i1]! - SI[i]!) * q; d += `${d ? 'L' : 'M'}${n2(x * r)} ${n2(y * r)}`; } return full ? d + 'Z' : d; }
const idx = (ang: number) => (ang / TAU) * N;

interface Plan { act: Act; also?: Act; step: number; ang: number; ok: boolean; word: Word | null; /** 距判定点还有几秒 */ left?: number; win: number; v?: number; i?: number; spin: 1 | -1; prog: number }
export interface PromptOpt { touch: boolean; calm: boolean; shapes: boolean; /** 低频能量 0..1：该按的那个轻轻跟拍 */ beat?: number }
export class PromptView {
  private bk = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); private art = h('div.pr-a'); private big = h('b.pr-n.hero'); private wd = h('b.pr-w.tt.over'); private keys = h('div.pr-k'); private sub = h('div.pr-x');
  readonly el = h('div.pr', null, this.bk, this.art, this.big, h('div.pr-t', null, this.wd, this.keys, this.sub));
  /** 盘心的屏幕坐标、可见度、半径（像素）；判定字就盖在这里 */ x = 0; y = 0; a = 0; R = 48; /** 下方有字幕或教学条时整体让高这么多像素 */ lift = 0; /** 手机上教学条横在屏幕顶边：盘心不许高过这条线（像素） */ roof = 0;
  /** 这一帧要亮的控件，交给 Touch.cue() */ cue: Cue | null = null;
  private U = 1; private k = 1; private L!: Layout; private t = 0; /** 盘在鱼的右侧（1）还是左侧（-1） */ side = 1; private id: unknown = null; private f: Shape = new Float32Array(N).fill(FR); private g: Shape = new Float32Array(N); private pen = new Pen(); private hot = 0; private flash = 0; private bye = 0; private byeOk = true; private ang = 0;
  private techs = new Map<string, TechNode>(); private omens = new Map<string, OmenNode>(); private ghostOmen: OmenNode | null = null; private shown: Element | null = null; private wk = ''; private kk = ''; private exh = false; private exhT = 0; private off = 0; private offA = 0; private wasRev = false; private lean2 = false;
  constructor() { this.bk.setAttribute('class', 'pr-b'); this.bk.setAttribute('viewBox', '-150 -150 300 300'); this.bk.setAttribute('aria-hidden', 'true'); }
  place(L: Layout, _dpr?: number) { this.L = L; this.kk = '-'; this.k = L.k; this.U = (L.touch && L.k < 1.02 ? 0.95 : 1.07) * L.k; this.R = 45 * this.U; sty(this.el, '--u', `${this.U.toFixed(3)}px`); sty(this.el, '--pk', this.k.toFixed(3)); }
  reset() { this.a = 0; this.id = null; this.bye = 0; this.cue = null; }
  /** 判定出来：盘子让位给判定字 */
  done(ok: boolean) { if (this.a < 0.05) return; this.bye = 1; this.byeOk = ok; }

  // ───── 位置：在鱼的外侧，一招之内不换边，跟得稳，不压鱼 ─────
  private follow(p: Pt, key: unknown, dt: number, out = 146, want = 0) {
    const s = this.L.safe, cx = (s.l + s.r) / 2, vis = p[2] > 0, px = vis ? p[0] : cx, py = vis ? p[1] : (s.t + s.b) / 2, fx = clamp(px, s.l - 90, s.r + 90), fresh = key !== this.id;
    if (fresh) { this.id = key; this.lean2 = false; const ok = (d: number) => (d > 0 ? s.r - fx : fx - s.l) > out * this.k * 0.92; this.side = want && ok(want) ? want : ok(this.side) ? this.side : s.r - fx >= fx - s.l ? 1 : -1; }
    const tx = clamp(fx + this.side * out * this.k, s.l, s.r), /* 有字幕时，盘下的词、拍点横道与键帽都要落在字幕上方 */ room = this.lift ? this.lift + (this.L.touch ? 0 : 36 + (this.el.classList.contains('lane') ? 30 : 0)) * this.k : 0, top = Math.max(this.roof, s.t * (room ? 0.86 : 1)), ty = clamp(py - 8 * this.k, top, Math.max(top, s.b - room)); if (fresh && this.a < 0.1) { this.x = tx; this.y = ty; } else { this.x = damp(this.x, tx, 7, dt); this.y = damp(this.y, ty, 7, dt); }
    // 鱼出画：盘停在屏边，长出一条指向它的尾巴
    const W = innerWidth, H = innerHeight, gone = !vis || p[0] < 8 || p[0] > W - 8 || p[1] < 8 || p[1] > H - 8; this.off = damp(this.off, gone ? 1 : 0, 12, dt); this.offA = Math.atan2(p[1] - this.y, p[0] - this.x);
  }

  // ───── 这一刻该做什么 ─────
  private plan(s: FightState, m: ActiveMove): Plan {
    const [lx, ly] = s.rod.lean, mag = hypot2(lx, ly), tell = m.phase === 'tell', at = tell ? m.t - m.tell : m.t, rs = s.line.reelSpeed, left = m.hitAt === undefined ? undefined : m.hitAt - at, L = left ?? 9, need = m.need, to = (n?: V2) => (n ? (lx * n[0] + ly * n[1]) / Math.max(0.001, hypot2(n[0], n[1])) : 0), dir = (n?: V2) => (n && hypot2(n[0], n[1]) > 0.05 ? Math.atan2(-n[1], n[0]) : 0);
    const p: Plan = { act: 'lean', step: 0, ang: dir(need), ok: false, word: 'lean', left, win: Math.max(0.05, m.window), spin: m.spin ?? 1, prog: tell ? 0 : clamp(m.progress) }, tech = m.shown;
    switch (tech) {
      case 'oppose': p.ok = to(need) >= 0.55; break;
      case 'give': if (L < 0.5) { p.act = 'strike'; p.also = 'lean'; p.step = 1; p.word = 'strike'; p.ok = to(need) >= 0.55; } else { p.act = p.word = 'give'; p.ok = rs < -0.1; } break;
      case 'bow': if (L < 0.42) { p.act = p.word = 'strike'; p.step = 1; } else { p.ang = DOWN; p.ok = ly <= -0.5; } break;
      case 'hoist': p.ang = UP; this.both(p, ly, 0.5); p.ok = ly >= 0.5 && rs > 0.1; break;
      case 'pluck': case 'rhythm': { if (tech === 'pluck' && s.line.tension < 0.58) { p.act = p.word = 'reel'; p.ok = rs > 0.1; p.left = undefined; break; } p.act = p.word = 'strike'; const b = m.beats?.find((x) => x.hit === undefined); p.left = b ? b.at - at : undefined; p.i = m.beats?.filter((x) => x.hit).length; break; }
      case 'pump': { const up = (need?.[1] ?? 1) > 0; p.ang = up ? UP : DOWN; p.step = up ? 0 : 1; if (!up) this.both(p, -ly, 0.12); p.ok = up ? ly > 0.4 : ly < -0.1 && rs > 0.1; break; }
      case 'unwind': p.act = 'ring'; p.ok = mag > 0.5; break;
      case 'still': p.act = p.word = 'off'; p.ok = Math.abs(rs) < 0.1; if (left !== undefined && L < 0.5) { p.act = p.word = 'strike'; } break;
      case 'tune': { const d = (m.target ?? 0.5) - s.line.tension; p.ok = Math.abs(d) <= (m.tol ?? 0.09); p.act = d > 0 ? 'reel' : 'give'; p.step = d > 0 ? 0 : 1; p.word = p.ok ? null : p.act; p.v = clamp(-d / 0.4, -1, 1); break; }
      case 'track': { p.ang = mag > 0.35 ? Math.atan2(-ly, lx) : UP; const D = m.decoys ?? []; const j = mag > 0.4 ? D.findIndex((d) => lx * d.dir[0] + ly * d.dir[1] > 0.86 * mag) : -1; p.ok = j >= 0 && !!D[j]!.real; p.i = mag > 0.35 ? (lx < -0.35 ? 0 : lx > 0.35 ? 2 : 1) : 1; break; }
      case 'chase': if (L < 0.45) { p.step = 1; p.ok = to(need) >= 0.55; } else { p.act = p.word = 'reel'; p.ok = rs > 0.1; } break;
      case 'breath': { if (m.exhale !== this.exh) { this.exh = !!m.exhale; this.exhT = m.t; } const d = m.def.p?.[m.exhale ? 'outT' : 'inT'] ?? 1, q = clamp((m.t - this.exhT) / d); p.act = p.word = m.exhale ? 'reel' : 'give'; p.step = m.exhale ? 1 : 0; p.v = m.exhale ? 1 - q : q; p.ok = m.exhale ? rs > 0.1 : rs < -0.1; break; }
      case 'arc': { const P = m.path ?? [], i = Math.min(P.length - 1, m.pathAt ?? 0), d = P[i]; p.ang = dir(d); p.ok = to(d) > 0.7; p.i = Math.round((i / Math.max(1, P.length - 1)) * 4); break; }
      case 'steer': { const o = -wrapPi((m.heading ?? s.fish.yaw) - s.boat.yaw), al = m.def.p?.align ?? 0.31, nx = need?.[0] ?? 0, on = Math.abs(o) <= al, side = Math.abs(nx) > 0.1 ? Math.sign(nx) : on ? 0 : Math.sign(o); p.ang = side ? (side > 0 ? 0 : Math.PI) : UP; p.v = clamp(-o / 0.8, -1, 1); p.ok = on; if (on) { p.act = p.word = 'reel'; p.also = side ? 'lean' : undefined; } break; }
      default: p.act = p.word = 'off';
    } return p;
  }

  /** 两只手一起做的步骤：先倾，倾到位就换成轮柄形的框，竿的方向留一枚箭头，提醒这只手别松。退回一大截才换回来，免得框来回跳 */
  private both(p: Plan, v: number, on: number) { this.lean2 = v >= (this.lean2 ? on * 0.6 : on); if (this.lean2) { p.act = p.word = 'reel'; p.also = 'lean'; } else p.also = 'reel'; }

  // ───── 每帧 ─────
  draw(s: FightState, fish: Pt, dt: number, o: PromptOpt) {
    if (!this.L) return; this.t += dt; const m = s.move, live = !!m && m.phase !== 'end' && s.phase === 'fight', bite = s.phase === 'bite' && !!s.bite && (s.bite.state === 'nibble' || s.bite.state === 'take'); let show = true; this.cue = null;
    if (live) { const nx = m!.need?.[0] ?? 0; this.follow(fish, m, dt, /* 辨与引在盘外还排着一圈点，站远些才不压鱼头顶的条 */ m!.shown === 'track' || m!.shown === 'arc' ? 184 : 146, Math.abs(nx) > 0.3 ? Math.sign(nx) : 0); if (this.bye) this.bye = 0; } else if (this.bye > 0) this.follow(fish, this.id, dt); else if (bite) this.follow(fish, 'bite', dt, 118); else if (s.phase === 'broken' && s.broken) this.follow(fish, 'broken', dt, 150); else if (s.phase === 'landing' && s.landing) this.follow(fish, 'landing', dt); else show = false;
    this.a = damp(this.a, show ? 1 : 0, show ? 26 : 18, dt); if (this.a < 0.02) { sty(this.el, 'visibility', 'hidden'); if (!show) this.id = null; return; } this.flash = Math.max(0, this.flash - dt * 6); this.hot = Math.max(0, this.hot - dt * 7);
    let z = 1 + 0.03 * (o.calm ? 0 : clamp(o.beat ?? 0)), a = this.a; if (this.bye > 0) { this.bye = Math.max(0, this.bye - dt * 9); a *= this.bye; z *= this.byeOk ? 1.12 - 0.12 * this.bye : 0.86 + 0.14 * this.bye; if (!this.bye) { this.a = 0; a = 0; } }
    sty(this.el, 'visibility', 'visible'); sty(this.el, 'opacity', a.toFixed(2)); sty(this.el, 'transform', `translate(${this.x.toFixed(1)}px,${this.y.toFixed(1)}px) scale(${(z * (1 + this.hot * 0.13)).toFixed(3)})`);
    if (this.bye > 0) return; if (live) this.move(s, m!, dt, o); else if (bite) this.bite(s, dt); else if (s.phase === 'broken') this.broken(s, dt); else if (s.phase === 'landing') this.landing(s, dt);
    this.pen.commit(this.bk);
  }
  /** 换图：同一时刻盘里只有一张 */
  private put(e: Element | null, wide = false) { if (this.shown !== e) { this.shown = e; this.art.replaceChildren(...(e ? [e] : [])); } cls(this.art, 'wide', wide); }
  private say(w: string, keys = '', sub = '', fake = false) {
    if (w !== this.wk) { this.wk = w; txt(this.wd, w); if (w) replay(this.wd, 'in'); } cls(this.wd, 'fake', fake); const kk = keys + sub; if (kk !== this.kk) { this.kk = kk; const key = (x: string) => x.split(' ').filter(Boolean).map((c) => { const [a, b] = c.split('/'); return [a ? keycap(a in KEYS ? keyName(a as KeyId) : a, 'k') : null, b ? padkey(b, 'p') : null]; }).flat().filter((e): e is SVGSVGElement => !!e); this.keys.replaceChildren(...key(keys)); this.sub.replaceChildren(...(sub ? [...key(sub), h('span.lb', null, t('Go Live'))] : [])); }
  }
  /** 键鼠与手柄的键：'键/手柄键'，同一枚手柄键不重复 */
  private capsOf(p: Plan): string {
    const lean = (a: number) => { const x = Math.cos(a), y = Math.sin(a), l: string[] = []; if (y < -0.4) l.push('up'); if (y > 0.4) l.push('down'); if (x < -0.4) l.push('left'); if (x > 0.4) l.push('right'); return l.map((c, i) => c + (i ? '' : '/ls')).join(' '); }, one = (a: Act | undefined) => (a === 'lean' ? lean(p.ang) : a === 'reel' ? 'LMB/rt' : a === 'give' ? 'RMB/lt' : a === 'strike' ? 'strike/a' : a === 'ring' ? (p.spin > 0 ? 'up/ls right down left' : 'up/ls left down right') : ''); return p.word === null ? '' : `${one(p.act)} ${one(p.also)}`.trim();
  }
  /** 盘身：底、外描边、框线，再把该动的那一段换成 volt */
  private frame(act: Act, ang: number, dt: number, o: { hollow?: boolean; also?: Act; now?: boolean; ok?: boolean; k?: number; snap?: boolean } = {}) {
    const g = this.pen, f = this.f, T0 = shape(act, ang, this.g), q = o.snap || this.a < 0.15 ? 1 : 1 - Math.exp(-dt * 24), k = o.k ?? 1; for (let i = 0; i < N; i++) f[i] = f[i]! + (T0[i]! - f[i]!) * q; const d = trace(f, 0, N, k);
    if (o.hollow) { g.path(d, { f: INK, a: 0.5, u: 0 }); g.path(d, { s: FOAM, w: 3.4, u: 2.8, dash: '9.500 7.500', off: -this.t * 14 }); return; }
    if (this.off > 0.05) { const a = this.offA, c = Math.cos(a), s = Math.sin(a), r0 = 30 * k, r1 = (50 + 22 * this.off) * k, w = 15; g.path(`M${n2(r0 * c - w * s)} ${n2(r0 * s + w * c)}L${n2(r1 * c)} ${n2(r1 * s)}L${n2(r0 * c + w * s)} ${n2(r0 * s - w * c)}Z`, { f: FOAM, s: FOAM, w: 3, u: 3.4 }); }
    const col = act === 'strike' ? SUN : act === 'off' ? CORAL : FOAM; g.path(d, { f: o.now ? SUN : INK, a: o.now ? 1 : 0.92, u: 0 }); g.path(d, { s: col, w: o.now ? 7 : 4.6, u: 3 }); const lit = { s: VOLT, w: o.ok ? 10 : 7.5, u: 3 };
    if (act === 'lean') { const c = idx(ang), b = o.ok ? 9 : 6.5; g.path(trace(f, c - b, c + b, k, 0.5), lit); }
    if (act === 'reel') g.path(trace(f, 1.2, N / 2 - 1.2, k), lit); if (act === 'give') g.path(trace(f, N / 2 + 1.2, N - 1.2, k), lit);
    if (o.also && act === 'lean' && o.also !== 'lean') { const side = Math.abs(Math.cos(ang)) < 0.5, x = side ? 37 : 0, y = side ? 27 : 45, z = o.also === 'reel' ? 1 : -1; g.path(`M${x - 8} ${y - 6}A8 8 0 0 1 ${x + 8} ${y - 6}V${y + 6}A8 8 0 0 1 ${x - 8} ${y + 6}Z`, { f: INK, s: FOAM, w: 2.8, u: 2.2 }); g.path(`M${x - 4.6} ${y + 1.4 * z}H${x + 4.6}V${y + 5.6 * z}A4.6 4.6 0 0 ${z > 0 ? 1 : 0} ${x - 4.6} ${y + 5.6 * z}Z`, { f: VOLT, u: 0 }); }
    if (o.also === 'lean') { const c = Math.cos(ang), s = Math.sin(ang), r = 55; g.path(`M${n2(r * c - 9 * s)} ${n2(r * s + 9 * c)}L${n2((r + 12) * c)} ${n2((r + 12) * s)}L${n2(r * c + 9 * s)} ${n2(r * s - 9 * c)}`, { s: VOLT, w: 7, u: 3 }); }
  }
  /** 收缩环：q=1 远、0 贴上框。sun 只用在「现在顿」 */
  private ring(q: number, col: string, w: number, dash = false) { const z = clamp(q); this.pen.path(trace(this.f, 0, N, 1.1 + z * 0.72), { s: col, w: w * (1.5 - z * 0.5), u: 2.4, a: 0.35 + 0.65 * (1 - z), ...(dash ? { dash: '10 9' } : {}) }); }
  /** 盘外一圈进度，从底下往两边长到顶 */
  private prog(p: number, col = VOLT, from = DOWN) { if (p <= 0.01) return; const c = idx(from), b = (p * N) / 2; this.pen.path(trace(this.f, c - b, c + b, 1, 9), { s: col, w: 5, u: 2.6 }); }
  private dot(x: number, y: number, r: number, f: string, a = 1) { this.pen.dot(x, y, r, { f, u: 2.6, a }); }

  private move(s: FightState, m: ActiveMove, dt: number, o: PromptOpt) {
    const tell = m.phase === 'tell', rev = !tell || m.t >= m.reveal, u = clamp(m.t / Math.max(0.01, m.tell)), nx = m.need?.[0] ?? 0, tm = o.calm ? null : this.t; if (rev !== this.wasRev) { this.wasRev = rev; if (rev && !o.calm) this.hot = 1; }
    txt(this.big, ''); if (m.string && m.string.n > 1) for (let i = 0; i < m.string.n; i++) this.dot((i - (m.string.n - 1) / 2) * 12, -FR - 27, 3.6, i <= m.string.i ? FOAM : INK, i <= m.string.i ? 1 : 0.7);
    // 来势段：鱼要做什么。外面一圈虚线走完前兆就贴上来
    if (!rev) { this.frame('strike', 0, dt, { hollow: true }); this.ring(1 - u, FOAM, 2.6, true); this.put(this.omen(m, tm)); this.say(m.early ? t('CALLED IT!') : ''); return; }
    const p = this.plan(s, m), left = p.left, now = left !== undefined && !tell && Math.abs(left) <= p.win * 0.85 && p.act === 'strike', close = left !== undefined && left > -p.win && left < 0.95 && p.act !== 'off' ? clamp(left / 0.95) : -1; this.ang = this.ang + wrapPi(p.ang - this.ang) * (1 - Math.exp(-dt * 26));
    if (m.fake) { this.torn(s, m, p, tm); return; }
    if (tell) this.ring(1 - u, FOAM, 2.6); else if (close >= 0) this.ring(close, SUN, 4.4); this.frame(p.act, this.ang, dt, { also: p.also, now, ok: p.ok }); if (!tell && m.shown !== 'arc' && m.shown !== 'pluck' && m.shown !== 'rhythm') this.prog(p.prog);
    const lane = !!m.beats?.length && p.act === 'strike' && (m.shown === 'pluck' || m.shown === 'rhythm'); if (lane) this.lane(m, tell ? m.t - m.tell : m.t); cls(this.el, 'lane', lane); if (m.shown === 'track') this.fan(s, m); if (m.shown === 'arc') this.stops(m, p); this.needle(s, p);
    const e = this.tech(m.shown); e.set({ t: tm, step: p.step, x: nx || 1, y: m.need?.[1] ?? 0, spin: p.spin, v: p.v, i: p.i, n: m.path?.length, ok: p.ok, prog: p.prog }); this.put(e); cls(this.art, 'inv', now); this.say(p.word ? WORD[p.word] : '', this.capsOf(p)); this.cue = { act: p.act, also: p.also, ang: p.ang, close, now, ok: p.ok, spin: p.spin };
  }
  private tech(id: Tech) { let e = this.techs.get(id); if (!e) this.techs.set(id, (e = techIcon(id, { bare: id !== 'doubt' }))); return e; }
  private omen(m: ActiveMove, tm: number | null) { const id = m.def.anim; let e = this.omens.get(id); if (!e) this.omens.set(id, (e = omenIcon(id, { bare: true }))); e.set({ t: tm, x: m.need?.[0] || 1, y: m.need?.[1] ?? 0, spin: (m.spin ? -m.spin : 1) as 1 | -1 }); return e; }
  /** 假动作：盘子撕成两半，真正的来势照旧画在盘外。控件不亮，信鱼别信盘 */
  private torn(s: FightState, m: ActiveMove, p: Plan, tm: number | null) {
    const e = this.tech('doubt'); e.set({ t: tm, fake: m.shown, x: m.need?.[0] || 1, step: 0 }); this.put(e, true); this.say(T`${p.word ? WORD[p.word] : WORD.off}?`, '', '', true); const q = this.side * 14, y = -95; this.pen.dot(q, y, 27, { f: INK, a: 0.6, u: 0 }); this.pen.dot(q, y, 27, { s: FOAM, w: 2.6, u: 2, dash: '7 5.700' }); void s;
    const g = (this.ghostOmen ??= omenIcon('turn', { bare: true })), id = m.def.anim; if (g.dataset.a !== id) { const n = omenIcon(id, { bare: true }); n.dataset.a = id; n.setAttribute('class', 'tech omen pr-o'); this.ghostOmen = n; } const G = this.ghostOmen!; if (G.parentNode !== this.art) this.art.append(G); G.set({ t: tm, x: m.need?.[0] || 1, spin: (m.spin ? -m.spin : 1) as 1 | -1 }); sty(G, '--x', q); sty(G, '--y', y); this.shown = null; if (this.art.firstChild !== e) this.art.replaceChildren(e, G); this.shown = e;
  }
  /** 你此刻的竿：盘边一颗小点。对了就变 volt */
  private needle(s: FightState, p: Plan) { const [x, y] = s.rod.lean, m = hypot2(x, y); if (m < 0.15 || !(p.act === 'lean' || p.also === 'lean' || p.act === 'ring')) return; const a = Math.atan2(-y, x), r = OUT; this.dot(Math.cos(a) * r, Math.sin(a) * r, 5.6, p.ok ? VOLT : FOAM); }
  /** 拍点横道：点从右往左流进判定圈 */
  private lane(m: ActiveMove, at: number) {
    const g = this.pen, y = FR + 27, W = 84, hx = -58, v = 118; g.path(`M${-W + 13} ${y - 13}H${W - 13}A13 13 0 0 1 ${W - 13} ${y + 13}H${-W + 13}A13 13 0 0 1 ${-W + 13} ${y - 13}Z`, { f: INK, a: 0.9, u: 0 }); g.dot(hx, y, 9, { s: SUN, w: 3.4, u: 0 });
    for (const b of m.beats ?? []) { const x = hx + (b.at - at) * v; if (x < -W + 4 || x > W - 6) continue; if (b.hit === 'miss') g.path(`M${n2(x - 4)} ${y - 4}l8 8m0 -8l-8 8`, { s: CORAL, w: 3.4, u: 0 }); else g.dot(b.hit ? Math.max(hx, x) : x, y, b.hit === 'perfect' ? 7 : 5.4, { f: b.hit === 'perfect' ? SUN : FOAM, u: 0, a: b.hit ? clamp(1 - (at - b.at) * 2.5, 0, 1) : 1 }); }
  }
  /** 辨：盘外排出能指的几格。指着谁，谁就把弦的振动亮出来：真的大、假的几乎是平的 */
  private fan(s: FightState, m: ActiveMove) {
    const [lx, ly] = s.rod.lean, mag = hypot2(lx, ly), r = 74; for (const d of m.decoys ?? []) { const a = Math.atan2(-d.dir[1], d.dir[0]), x = Math.cos(a) * r, y = Math.sin(a) * r, on = mag > 0.4 && lx * d.dir[0] + ly * d.dir[1] > 0.86 * mag; if (!on) { this.pen.dot(x, y, 7.5, { f: INK, s: FOAM, w: 2.6, u: 2 }); continue; } const am = d.real ? 8.5 : 1.4; let w = ''; for (let i = -17; i <= 17; i += 1.7) w += `${w ? 'L' : 'M'}${n2(x + i)} ${n2(y + am * Math.sin(i * 0.62 + this.t * 22) * (1 - (i / 19) ** 2))}`; this.pen.path(`M${n2(x - 14)} ${n2(y - 14)}h28a14 14 0 0 1 0 28h-28a14 14 0 0 1 0 -28Z`, { f: INK, s: FOAM, w: 2.4, u: 2 }); this.pen.path(w, { s: d.real ? VOLT : FOAM, w: 3, u: 0 }); }
  }
  /** 引：真实方向上的点，走过的实心，下一个放大 */
  private stops(m: ActiveMove, p: Plan) { const at = m.pathAt ?? 0; (m.path ?? []).forEach((d, i) => { const a = Math.atan2(-d[1], d[0]), r = 74, x = Math.cos(a) * r, y = Math.sin(a) * r; if (i === at) this.pen.dot(x, y, 10 + (p.ok ? 2 : 0), { f: VOLT, u: 3 }); else if (i < at) this.pen.dot(x, y, 5, { f: VOLT, u: 2.4 }); else this.pen.dot(x, y, 5.5, { f: INK, s: FOAM, w: 2.6, u: 2 }); }); }

  private icons = new Map<string, SVGSVGElement>(); private ic(id: string) { let e = this.icons.get(id); if (!e) this.icons.set(id, (e = icon(id, 'pr-i'))); return e; }
  private bite(s: FightState, dt: number) {
    txt(this.big, ''); cls(this.art, 'inv', s.bite!.state === 'take'); cls(this.el, 'lane', false); if (s.bite!.state === 'nibble') { this.frame('off', 0, dt); this.put(this.ic('hook')); this.say(WORD.off); this.cue = { act: 'off', ang: 0, close: -1, now: false, ok: true, spin: 1 }; }
    else { const q = 0.5 + 0.5 * Math.sin(this.t * 16); this.ring(q * 0.22, SUN, 6); this.frame('strike', 0, dt, { now: true }); this.put(this.ic('strike')); this.say(WORD.strike, 'strike/a'); this.cue = { act: 'strike', ang: 0, close: q * 0.22, now: true, ok: false, spin: 1 }; }
  }
  /** 破防：大一号的 REEL×3 胶囊，外圈是还剩多久；能留饵时下面多一行 */
  private broken(s: FightState, dt: number) {
    const b = s.broken!, q = b.spent ? 1 : clamp(1 - b.t / b.dur), hold = clamp(s.chain.hold), ok = s.line.reelSpeed > 0.1, k = 1.16; cls(this.el, 'lane', false); cls(this.art, 'inv', false); this.pen.path(trace(this.f, 0, N, k, 9), { s: INK, w: 9, u: 0, a: 0.85 }); this.frame('reel', 0, dt, { ok, k }); const c = idx(UP), w = (q * N) / 2; this.pen.path(trace(this.f, c - w, c + w, k, 9), { s: hold > 0 ? 'var(--aqua)' : FOAM, w: 5, u: 0 }); if (hold > 0) { const j = (hold * N) / 2; this.pen.path(trace(this.f, idx(DOWN) - j, idx(DOWN) + j, k, 9), { s: 'var(--aqua)', w: 9, u: 2 }); }
    for (let i = 0; i < 2; i++) { const y = 17 + i * 11 + ((this.t * 14) % 11) * (ok ? 1 : 0.4); this.pen.path(`M-9 ${n2(y - 5)}L0 ${n2(y + 3)}L9 ${n2(y - 5)}`, { s: VOLT, w: 5, u: 0, a: i ? 0.55 : 1 }); } this.put(null); txt(this.big, b.spent ? '' : '×3'); this.say(WORD.reel, 'LMB/rt', s.chain.ready ? 'live/dpad' : ''); this.cue = { act: 'reel', ang: 0, close: -1, now: false, ok, spin: 1 };
  }
  /** 起鱼的最后一搏：一圈一顿，need 下 */
  private landing(s: FightState, dt: number) {
    const l = s.landing!, done = l.hits >= l.need, left = l.dur - l.t, now = !done && Math.abs(left) < (l.window ?? 0.2) * 0.85, close = !done && left < 0.95 ? clamp(left / 0.95) : -1; cls(this.el, 'lane', false); if (close >= 0) this.ring(close, SUN, 4.6); this.frame('strike', 0, dt, { now: now || done }); cls(this.art, 'inv', now || done); this.put(this.ic(done ? 'check' : 'strike')); txt(this.big, '');
    for (let i = 0; i < l.need; i++) { const x = (i - (l.need - 1) / 2) * 17, y = -FR - 17; this.pen.dot(x, y, 5.6, { f: i < l.hits ? SUN : INK, s: i < l.hits ? SUN : FOAM, w: 2.6, u: 2.4 }); } this.say(done ? '' : WORD.strike, done ? '' : 'strike/a'); this.cue = done ? null : { act: 'strike', ang: 0, close, now, ok: false, spin: 1 };
  }
}
