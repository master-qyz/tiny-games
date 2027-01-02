// 界面：摇杆、那一个大键、画面边上的小圆标、船长的几句话、揭晓与收获牌、图鉴与设置。没有口令横幅，也不告诉他该往哪推。鱼还剩多少劲，看鱼自己；磨着它的时候头上才淡淡浮一道细线。金色在搏斗里两处：线发金是「正在磨掉它」，轮子整个变金是「再按一下，一定提得上来」；攒猛拽的劲用紫的，绝不跟它俩混。
import { Vector3, type PerspectiveCamera } from 'three';
import { clamp, damp, dampAngle, smooth } from '../src/core/math';
import { dress, fishArt, img, logo } from './art';
import type { Coat, FishState, Kind, RevealHow, SeaEvent, SeaInput, SeaState, Temper } from './api';
import { el } from './dom';
import { Guide } from './guide';
import type { Input } from './input';
import { uv } from './map';
import type { Look } from './look';
import type { Stat } from './pace';
import { CELLS, COAT, Panel, TITAN, TRICK, caught, filled, type Set0 } from './panel';
import { Reel } from './reel';
import { Vim } from './vim';
import { G, GIANT, HUGE, NAME, NICK } from './spec';

/** 鱼的插画：没说花色就是平时那种 */
const fish = (k: Kind, t?: Temper, coat: Coat = 0, big = false) => img(k === 'sardine' ? 'f-sardine' : big && k in TITAN ? TITAN[k as 'mahi'][1] : fishArt(t ?? (k === 'mahi' ? 'high' : 'plain'), coat), k);
/** 边上的小圆标：沙丁群、画面外的鱼影、红烟求救。hook 是钩上那条专用的，大一号 */
type Mark = 'sardine' | 'shade' | 'skiff' | 'giant' | 'hook';
const MARKS: Mark[] = ['sardine', 'shade', 'skiff', 'giant', 'hook'];
const ICON: Record<Mark, string> = { hook: '', skiff: img('i-skiff'), sardine: img('i-school'), shade: img('f-plain'), giant: img('f-huge') }, SAY: Record<Mark, string> = { hook: '', skiff: '有人求救', sardine: '沙丁群', shade: '鱼影', giant: '海霸王' };
/** 钩上那条在画面外时，圆标长什么样：平常、落点圈、冲过来了、要从底下顶上来、能提了。只变颜色，不写字 */
type Cue = 'far' | 'ring' | 'charge' | 'rise' | 'gold';
const HAUL: [number, string][] = [[30, '下鱼雨啦！'], [15, '好大一把！'], [8, '满满一兜'], [4, '不赖']];
/** 开始页：操作说明就写在真的摇杆和大键旁边，只说两只手各管什么、怎么使快劲 */
const HANDS: Record<'key' | 'touch' | 'pad', [string, string, string, string]> = { touch: ['左手', '往外拉长就冲刺', '右手', '往外拉更快'], key: ['WASD', '加 Shift 冲刺', '空格', '加 Shift 更快'], pad: ['左摇杆', '加左肩键冲刺', 'A 键', '右扳机按得深更快'] };
export const howto = (k: 'key' | 'touch' | 'pad') => { const [l, a, r, b] = HANDS[k]; return `<p class="tip l"><b>${l}</b>开船<small>${a}</small></p><p class="tip r"><b>${r}</b>按住甩竿收线<small>${b}</small></p>`; };
/** 设置里那几行，跟开始页说的是同一回事，再加一句怎么转着看 */
const guideline = (k: 'key' | 'touch' | 'pad') => { const [l, a, r, b] = HANDS[k], q = (x: string, y: string, z: string) => `<li><b>${x}</b>${y}<small>${z}</small></li>`; return q(l, '开船', a) + q(r, '甩竿收线', b) + q('轮子亮满', '猛拽', '松开马上再按') + (k === 'touch' ? q('划海面', '转着看', '点两下转回来') : k === 'key' ? q('Q、E', '转着看', 'R 转回来') : q('右摇杆', '转着看', '按一下转回来')); };
/** 星辰那张牌：沿着鱼的外形连一圈星座。鲨鱼、鲯鳅各一圈，大的那几颗是四角星 */
const NODES: Record<'mako' | 'mahi', readonly (readonly [number, number])[]> = { mako: [[4, 113], [58, 86], [112, 71], [146, 36], [180, 74], [236, 91], [294, 55], [271, 110], [290, 168], [232, 137], [176, 152], [124, 183], [94, 150], [46, 142]], mahi: [[4, 112], [14, 68], [64, 42], [150, 48], [214, 78], [248, 95], [295, 47], [275, 108], [293, 168], [240, 130], [172, 152], [116, 180], [62, 156], [14, 142]] };
const sky = (k: 'mako' | 'mahi') => `<svg class="sky" viewBox="0 0 300 220" aria-hidden="true"><path pathLength="100" d="M${NODES[k].map((n) => n.join(' ')).join('L')}Z"/>${NODES[k].map(([x, y], i) => `<g transform="translate(${x} ${y})"><path class="st" d="M0-9 1.6-1.6 9 0 1.6 1.6 0 9-1.6 1.6-9 0-1.6-1.6Z" style="scale:${i % 3 ? 0.55 : 1};animation-delay:${(0.2 + i * 0.08).toFixed(2)}s"/></g>`).join('')}</svg>`;
/** 量鱼的尺子：一格一分米，m 是整条尺多少米 */
const ruler = (m: number) => { let d = '', t = ''; const n = Math.floor(m * 10); for (let i = 1; i <= n; i++) { const x = ((i / 10 / m) * 340).toFixed(1); d += `M${x} 2v${i % 10 ? (i % 5 ? 8 : 12) : 19}`; if (i % 10 === 0) t += `<text x="${(+x - 5).toFixed(1)}" y="26">${i / 10}</text>`; } return `<svg viewBox="0 0 340 30" preserveAspectRatio="none" aria-hidden="true"><path d="${d}"/>${t}</svg>`; };
/** 滑过去：先快后慢，但一秒最多挪这么远，换边时也不跳 */
const slide = (a: number, b: number, k: number, dt: number, most = 750) => a + clamp((b - a) * (1 - Math.exp(-k * dt)), -most * dt, most * dt);
/** 从报揭晓到花色亮全要几秒，跟海里那条走同一张表 */
const dawn = (c: Coat, how: RevealHow) => G.show.open[c] + (how === 'trick' && c ? G.show.fool : 0);
/** 眼看要丢鱼的话，字是红的 */
const HOT = new Set<string>(['tight', 'loose', 'shake', 'rise']), V = new Vector3();
interface Box { x0: number; y0: number; x1: number; y1: number }
/** 从 a 直着到 b，穿不穿过这个框 */
const cross = (ax: number, ay: number, bx: number, by: number, x0: number, y0: number, x1: number, y1: number) => { let a = 0, b = 1; const dx = bx - ax || 1e-6, dy = by - ay || 1e-6, p = (x0 - ax) / dx, q = (x1 - ax) / dx, u = (y0 - ay) / dy, v = (y1 - ay) / dy; a = Math.max(a, Math.min(p, q), Math.min(u, v)); b = Math.min(b, Math.max(p, q), Math.max(u, v)); return a < b; };

interface Tag { e: HTMLElement; dot: HTMLElement; word: HTMLElement; /** 名字几个字 */ say: number; /** 盯着哪一个，换了就先淡出再挪 */ id: number; next: number; x: number; y: number; a: number; tx: number; ty: number; ta: number; op: number; on: boolean; seen: number; /** 认得了：在画面里的远处就不再标，只标画面外的 */ hov: number; at: string; wx: number; wz: number; /** 占多大一圈 */ r: number; /** 从每个键的哪一边让开的 */ out: number[]; /** 要去的地方太远：先淡掉，到那边再出来 */ hop: boolean }
export class Hud {
  onStart: (() => void) | null = null; onSteady: ((v: boolean) => void) | null = null; onMute: ((v: boolean) => void) | null = null; onReset: (() => void) | null = null;
  /** 这三样由主程序接上：换画质、调音量、现在跑成什么样 */ onLook: ((v: Look) => void) | null = null; onVolume: ((music: number, fx: number) => void) | null = null; stat: (() => Stat) | null = null; /** 磨着它时头上那道细线：多长；在哪；磨了多久、停手多久了 */ private vim: HTMLElement; private vigor: HTMLElement; /** 刚掉的那截：先亮着，再慢慢缩过来 */ private ghost: HTMLElement; private gs = -1; private bar = new Vim(); private vx = 0; private vy = -1; private vk = -1; private rubT = 0; private offT = 9; private lean = false; /** 够得着还亮几秒；正被挑在半空 */ private nearT = 0; private aloft = false; private thumb: HTMLElement; private panel: Panel; private reel: Reel; /** 空着竿、还不认键的那一小会儿；正蓄着力 */ private dull = true; private charging = false; private leanX = 0; private leanY = 0;
  /** 画出来的那条主角：鼻尖、尾梢（世界坐标） */ lead: { of: unknown; nose: { x: number; y: number; z: number }; tail: { x: number; y: number; z: number } } | null = null; /** 竿上几个点（世界坐标） */ rod: readonly { x: number; y: number; z: number }[] = []; readonly guide: Guide; private on = false; private r: HTMLElement; private start: HTMLElement; private box: HTMLElement; private num: HTMLElement; private got: HTMLElement; private base: HTMLElement; private stick: HTMLElement; private knob: HTMLElement; /** 手指底下那个圈；朝着推的方向转的一层；圈和浮漂之间那两股绳 */ private buoy: HTMLElement; private nose: HTMLElement; private cord: SVGElement; private keys: HTMLElement; private key: HTMLElement; /** 冲刺的力气：圈外沿一道细弧；露出来几成、上回贴在哪、弧长几格 */ private gust: HTMLElement; private gustA!: SVGElement; private gustF!: SVGElement; private gustK = 0; private gustOn = false; private gustN = -1; private gustT = 0; private say: HTMLElement; private words: HTMLElement; private card: HTMLElement; private tag: HTMLElement; private pop: HTMLElement; private fly: HTMLElement[] = [];
  private W = 1; private H = 1; private safe = { t: 0, r: 0, b: 0, l: 0 }; private zones: Box[] = []; private pad = 76; private rest: Box = { x0: 0, y0: 0, x1: 0, y1: 0 }; private rank = new Map<number, number>(); private cls = new Map<Element, string>(); private sty = new Map<Element, string>(); private px = 0; private py = 0; private cam!: PerspectiveCamera; private sea: (x: number, z: number) => number = () => 0; private bx = 0; private by = 0;
  private marks = {} as Record<Mark, Tag>; private pick = 9; private alive: number[] = []; private shown = -1; /** 图鉴集了几格；收获变过，要重算 */ private cells = -1; private stale = true; private U = 1; /** 完美、刺中那一下；揭晓的名牌 */ private hit: HTMLElement; /** 迎着浪冲的箭头；线轮外头往里收的那一圈 */ private arrow: HTMLElement; private tide: HTMLElement; /** 招式名；四边的速度线 */ private move: HTMLElement; private zoom: HTMLElement; /** 断线时四边那一圈红 */ private gash: HTMLElement; /** 收竿、放走的那个小钮 */ private off: HTMLButtonElement; private hitT = 0; private who: HTMLElement; private whoT = 0; private whoW = 0; private whoK = ''; private wx = 0; private wy = -1; private stepT = 0; private boxT = 0; private time = 0; private len = 0; private tail0 = ''; private fray = -1; private steerT = 0; private flyN = 0;
  /** 收获牌：先等一小会儿再出来，还挂多久，是哪一档，占哪一块 */ private cardIn = 0; private cardT = 0; private cardC = 0; private cardR: Box = { x0: 0, y0: 0, x1: 0, y1: 0 }; /** 横签等着露面，等了多久 */ private late = 0; private queue: { small: string; b: string; i: string; c: string }[] = []; private tagT = 0; private popT = 9; private popS = 1; private sayX = 0; private sayY = -1; private sayTo = 0; private sayFor: unknown = null; private sayW = 0; private sayH = 0; private obs = Array.from({ length: 48 }, () => ({ x: 0, y: 0, r: 0 })); private obN = 0; private popN = 0; private hx = 0; private hy = 0; private band: HTMLElement; private bandT = 0; private ring: HTMLElement; private disc: HTMLElement; private cue: Cue | '' = ''; private landMax = 1; private drawn = '';
  constructor(root: HTMLElement, private input: Input) {
    const r = (this.r = el(root, 'div', 'hud')); dress(r); this.guide = new Guide(input);
    this.guide.see = (x, z) => this.to(x, this.sea(x, z) + 0.5, z) && this.px > 0 && this.px < this.W && this.py > 0 && this.py < this.H; this.band = el(r, 'div', 'band');
    for (const k of MARKS) { const e = el(r, 'div', '', `<s></s>${k === 'hook' ? '<u></u>' : ''}<i>${ICON[k]}</i><b>${SAY[k]}</b>`); e.className = `mark ${k}`; this.marks[k] = { e, dot: e.firstElementChild as HTMLElement, word: e.lastElementChild as HTMLElement, say: SAY[k].length, id: -1, next: -1, x: 0, y: 0, a: 0, tx: 0, ty: 0, ta: 0, op: 0, on: false, seen: 0, hov: 0, at: '', wx: 0, wz: 0, r: 37, out: [], hop: false }; } this.ring = this.marks.hook.e.querySelector('u')!; this.disc = this.marks.hook.e.querySelector('i')!;
    this.pop = el(r, 'div', 'pop', '<b></b><i></i>'); this.box = el(r, 'div', 'box', `<div>${img('s-sardine')}<b>0</b><small>${NAME.sardine}</small></div><button type="button" data-ui aria-label="图鉴">${img('i-dex')}<b>0</b><q>/${CELLS}</q><small>图鉴</small></button>`); const nb = this.box.querySelectorAll('b'); this.num = nb[0]!; this.got = nb[1]!; { const b = this.box.querySelector('button')!; b.onclick = () => { this.panel.book(); b.blur(); }; b.onpointerup = (e) => { if (!e.isPrimary) this.panel.book(); }; /* 另一只手还按着时浏览器不补点击 */ }
    this.gust = el(r, 'div', 'gust', `<svg viewBox="0 0 240 240" aria-hidden="true">${['t', 'a', 'f'].map((c) => `<path class="${c}" pathLength="100" d="M36.7 180.5A103 103 0 1 1 203.3 180.5"/>`).join('')}</svg>`); [this.gustA, this.gustF] = [...this.gust.querySelectorAll<SVGElement>('.a,.f')] as [SVGElement, SVGElement]; /* 垫在救生圈底下：浮漂顶出圈外时盖着它 */
    this.base = el(r, 'div', 'base', '<b>开船</b><i></i>'); this.base.className = 'demo'; this.stick = el(r, 'div', 'stick', `<s class="buoy"></s><u><svg class="cord" viewBox="0 0 100 160" preserveAspectRatio="none" aria-hidden="true">${['e', 'w', 'n'].map((c) => `<path class="${c}" d="M0 7 100 46M0 153 100 114"/>`).join('')}</svg></u><s class="snap"></s><em>抬起再按</em><i></i>`); this.knob = this.stick.lastElementChild as HTMLElement; this.buoy = this.stick.firstElementChild as HTMLElement; this.nose = this.stick.querySelector('u')!; this.cord = this.stick.querySelector('.cord')!; this.keys = el(r, 'div', 'keys', '<kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd><b>开船</b>');
    this.reel = new Reel(r); this.key = this.reel.e; this.key.className = 'demo'; this.vim = el(r, 'div', 'vim', '<u></u><s></s><i></i>'); this.vigor = this.vim.lastElementChild as HTMLElement; this.ghost = this.vim.children[1] as HTMLElement; this.off = el<HTMLButtonElement>(r, 'button', 'bail', '<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M12 12 28 28M28 12 12 28"/></svg><kbd></kbd>'); this.off.type = 'button'; this.off.dataset.ui = ''; this.press(); this.gash = el(r, 'div', 'gash'); this.zoom = el(r, 'div', 'zoom'); this.arrow = el(r, 'div', 'arrow', '<i></i><i></i><i></i>'); this.tide = el(r, 'div', 'tide'); this.move = el(r, 'div', 'move', '<i></i><s></s><b></b>'); this.hit = el(r, 'div', 'hit', '<s></s><u></u><b></b>'); this.who = el(r, 'div', 'who'); this.thumb = el(r, 'div', 'thumb', img('i-thumb'));
    this.card = el(r, 'div', 'card'); this.card.dataset.ui = ''; this.card.onpointerdown = () => { if (this.cardT > 0) this.cardT = 0; }; this.tag = el(r, 'div', 'tag'); this.say = el(r, 'div', 'say', '<b></b><i></i>'); this.words = this.say.firstElementChild as HTMLElement; for (let i = 0; i < 10; i++) { const e = el(r, 'div', '', img('s-sardine')); e.className = 'fly'; this.fly.push(e); }
    this.panel = new Panel(r, this); this.start = el(r, 'div', 'start'); r.classList.add('idle'); this.kind(); input.onKind = () => this.kind(); const size = () => this.size(); size(); addEventListener('resize', size); new ResizeObserver(size).observe(r);
  }
  /** 设置开着：主程序让海面停住 */
  get paused() { return this.on && this.panel.open; }
  /** 正蓄着力：这时 Esc 是反悔 */ get busy() { return this.charging; }
  settings(o: Set0) { this.panel.settings(o); }
  /** 摇杆断过几回、怎么断的 */ trace(full = false) { return this.input.trace(full); }
  /** 换了家伙，提示跟着换 */
  private kind() {
    const k = this.input.kind, c = this.r.classList; for (const q of ['touch', 'key', 'pad']) c.toggle(q, q === k); this.reel.hint(k === 'pad' ? 'A' : '空格'); this.panel.hands(guideline(k));
    if (!this.on) this.start.innerHTML = `${logo()}${howto(k)}<p class="go"><b>出海</b></p>`; this.size();
  }
  private size() { const r = this.r, c = getComputedStyle(r), n = (k: string) => parseFloat(c.getPropertyValue(k)) || 0; this.W = r.clientWidth || innerWidth; this.H = r.clientHeight || innerHeight; this.U = clamp(Math.min(this.W, this.H) * 0.00122, 0.62, 1.25); this.safe = { t: n('padding-top'), r: n('padding-right'), b: n('padding-bottom'), l: n('padding-left') }; this.zones = [this.box, this.panel.gear, this.input.kind === 'key' ? this.keys : this.base, this.key].map((e) => { const q = e.getBoundingClientRect(); return { x0: q.left, y0: q.top, x1: q.right, y1: q.bottom }; }); if (this.input.kind !== 'key') this.zones[2]!.y0 -= 34 * this.U; /* 连「开船」两个字一起让 */ { const q = this.off.getBoundingClientRect(), o = this.offR; o.x0 = q.left; o.x1 = q.right; o.y0 = q.top; o.y1 = q.bottom; } this.zones.push(this.hull); this.rest = this.zones[2]!; this.pad = Math.max(60, (this.rest.x1 - this.rest.x0) / 2); let w = 0; for (const e of this.box.querySelectorAll('small')) w += Math.max(0, e.scrollWidth - e.offsetWidth); this.zones[0]!.x1 += w; /* 鱼箱带上名字时更宽，按宽的让 */ }
  begin() { if (this.on) return; this.on = true; this.set(this.base, ''); this.set(this.key, ''); this.start.classList.add('gone'); this.r.classList.remove('idle'); this.time = this.litAt = 0; setTimeout(() => { this.start.style.display = 'none'; /* 只藏不删：点「出海」那根指头多半一直按着，它的落点一删，抬手的触摸事件就到不了我们这儿 */ this.size(); }, 500); this.onStart?.(); }
  reset() { this.bar.clear(); this.waved = -1; this.guide.reset(); this.cardIn = this.cardT = this.tagT = this.bandT = this.whoT = 0; this.due = null; this.dull = true; this.charging = this.aloft = this.lean = false; this.nearT = 0; this.offT = 9; this.popT = 9; this.set(this.pop, ''); this.css(this.pop, 'opacity', '0'); this.set(this.band, ''); this.set(this.who, ''); this.set(this.hit, ''); this.sayFor = null; this.set(this.say, ''); this.queue.length = 0; this.rank.clear(); this.shown = this.cells = -1; this.stale = true; this.time = this.steerT = this.litAt = 0; this.pick = 9; for (const k in this.marks) { const m = this.marks[k as Mark]; m.id = m.next = -1; m.op = m.seen = m.hov = 0; m.hop = false; } }

  // ───── 出了事 ─────
  event(e: SeaEvent, s: SeaState) {
    this.guide.event(e, s);
    switch (e.k) {
      case 'ready': this.dull = false; break;
      case 'hoist': this.aloft = true; break;
      case 'soar': this.chip(s, true); this.cry('飞天一拽！', 'w', s); this.hop(3.5); this.vim.animate([{ scale: '1.6' }, { scale: '1.6', offset: 0.3 }, { scale: '1' }], { duration: 520, easing: 'ease-out' }); break;
      case 'drain': this.hop(e.half ? 0.4 : 1); if (this.chip(s)) this.jar(e.half ? 0.5 : 1); break; // 挨了一下：轮子跟着一跳，血条跟特效同一刻掉一截
      case 'gold': this.chip(s, true, 1); break; // 没劲了：剩下那点一下掉完
      case 'ripe': this.hop(1.6); break; case 'wrench': this.chip(s, true); this.cry('猛拽！', `y${e.broke ? ' k' : ''}`, s); this.nearT = 0; this.hop(e.broke ? 3.5 : 2); this.vim.animate([{ scale: e.broke ? '1.5' : '1.25' }, { scale: e.broke ? '1.5' : '1.25', offset: 0.3 }, { scale: '1' }], { duration: 460, easing: 'ease-out' }); break; // 掉了一大块：细线跟着鼓一下
      case 'slip': this.aloft = false; break; // 挣脱了：不弹大字，船长会说一句
      case 'snap': this.rip(s); this.dull = true; this.whoT = 0; break;
      case 'reeled': case 'free': case 'spit': case 'thanks': case 'letgo': this.dull = true; this.whoT = Math.min(this.whoT, 0.2); break;
      case 'set': this.queue.length = 0; this.strike(e.grade, s); if (s.hooked?.big) this.title(TITAN[s.hooked.kind as 'mahi'][0]); break;
      case 'stage': this.bar.empty(); this.rubT = -0.5; /* 这一段磨空了：掉到底、缩完再收，下一段真磨着了再从满格浮出来，别让人看着像它补满了血 */ this.title(TITAN[s.hooked?.kind === 'mako' ? 'mako' : 'mahi'][0]); break; // 跃出水面亮相：名字再打一回
      case 'reveal': this.litAt = this.time + dawn(e.coat, e.how); if (e.how !== 'hoist' && e.how !== 'trick') this.due = [e.temper, e.coat, !caught(s.tally, e.temper, e.coat)]; break; // 名字等花色亮全了才弹，别先把谜底说破。提到半空才亮的，等收获牌一起说
      case 'cast': if (this.cardT > 0) this.cardT = Math.min(this.cardT, this.cardC > 1 ? Math.max(1.4, 2.5 - this.life + this.cardT) : 0.6); break; // 又甩出去了：牌子让开。好货的牌怎么也得挂够两秒半：急着连点时多半是误甩的
      case 'catch': this.dull = true; this.whoT = 0; this.deal(e, s); break;
      case 'scoop': { this.popN = e.total; this.popT = 0; this.popS = 1; const b = this.pop.firstElementChild as HTMLElement; b.textContent = `×${e.total}`; (this.pop.lastElementChild as HTMLElement).textContent = ''; this.set(this.pop, `on ${s.hooked ? 'a' /* 正斗着鱼顺手捞到的：不用金色，金色只留给「一定提得上来」 */ : e.total >= 30 ? 'c' : e.total >= 15 ? 'b' : e.total >= 8 ? 'a' : ''}`); b.animate([{ transform: 'scale(1.45) rotate(-7deg)' }, { transform: 'scale(1) rotate(-4deg)' }], { duration: 170, easing: 'cubic-bezier(.2,1.6,.4,1)' }); for (let i = 0; i < Math.min(e.n, 3); i++) this.launch(i); break; }
      case 'haul': { this.popS = e.n >= 15 ? 1.5 : 0.8; const w = HAUL.find((q) => e.n >= q[0]); this.popT = 0; if (w) { const i = this.pop.lastElementChild as HTMLElement; i.textContent = w[1]; i.animate([{ transform: 'translateX(-16px) scale(.5)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 240, easing: 'cubic-bezier(.2,1.5,.4,1)' }); } if (e.n >= 30) for (let i = 0; i < 10; i++) this.launch(i, true); break; }
      case 'steal': this.sweep('rob'); break; // 钩上那条被大鱼一口叼走了：回回都说，顺带告诉他现在钩着的是谁
      case 'trick': this.stale = true; if (e.id === 'steal') break; /* 有专门的横签 */ this.late = 0; this.queue.push({ small: '新招', b: TRICK[e.id][0], i: TRICK[e.id][1], c: '' }); break;
      case 'freed': this.queue.push({ small: '救人', b: '拖出来了！', i: '水道跟着就通了', c: 'help' }); break;
      case 'frenzy': this.sweep('food'); break;
    }
  }
  /** 轮子一跳：k 多大一下 */
  private hop(k: number) { this.key.animate([{ scale: (1 + 0.035 * k).toFixed(3) }, { scale: '1' }], { duration: 120 + 50 * k, easing: 'cubic-bezier(.2,.8,.3,1)' }); }
  /** 体力线挨一下、抖一抖 */
  /** 血条掉一截：这一刻真累到几成就掉到几成。to 是直接掉到几成 */ private chip(s: SeaState, move = false, to?: number) { const f = s.hooked; if (!f) return false; this.bar.watch(f.id); return this.bar.cut(to ?? (f.big ? this.lap(f) : f.tired / G.haul.tame), move); }
  private jar(k: number) { const a = 4 * k; this.vim.animate([{ rotate: '0deg', scale: `1 ${1 + 0.7 * k}` }, { rotate: `${-a}deg`, offset: 0.2 }, { rotate: `${a * 0.7}deg`, offset: 0.45 }, { rotate: `${-a * 0.3}deg`, offset: 0.7 }, { rotate: '0deg', scale: '1 1' }], { duration: 190 + 60 * k, easing: 'ease-out' }); }
  /** 出招：招式名从船这边斜着砸出来，四边刷一圈速度线。站在鱼的另一边，不挡鱼、不挡竿，也不压大键。c 是哪一招（颜色），k 是最狠的那种 */
  private cry(t: string, c: string, s: SeaState) {
    if (!this.cam) return; const B = this.move.lastElementChild as HTMLElement; B.textContent = t; this.set(this.move, ''); this.set(this.move, `on ${c}`); /* 字数、字号各招不同：量真的有多宽，再定离屏幕边多远 */ const b = s.boat, f = s.hooked, U = this.U, m = (this.moveW = 0.53 * (B.offsetWidth || 360 * U) + 0.2 * (B.offsetHeight || 90 * U)), key = this.zones[3]!, rest = this.zones[2]!; this.to(b.x, b.y + 1, b.z); const bx = this.px, by = this.py, fx = f && this.to(f.x, this.sea(f.x, f.z), f.z) ? this.px : bx - 1, fy = this.py; let x = clamp(bx + (fx <= bx ? 1 : -1) * (m + 55 * U), this.safe.l + m, Math.max(this.safe.l + m, this.W - this.safe.r - m)), y = clamp(by + (fy < by - 90 * U ? 40 : -90) * U, this.safe.t + 130 * U, this.H - this.safe.b - 70 * U); if (x + m > key.x0 && y > key.y0 - 120 * U) y = key.y0 - 120 * U; if (x - m < rest.x1 && y > rest.y0 - 60 * U) y = rest.y0 - 60 * U; y = Math.max(y, this.safe.t + 130 * U);
    this.mx = x; this.my = y; this.moveT = 1; this.css(this.move, 'transform', `translate(${x.toFixed(0)}px,${y.toFixed(0)}px)`); this.set(this.move, ''); void this.move.offsetWidth; this.set(this.move, `on ${c}`); this.zoom.style.setProperty('--x', `${fx.toFixed(0)}px`); this.zoom.style.setProperty('--y', `${fy.toFixed(0)}px`); this.set(this.zoom, ''); void this.zoom.offsetWidth; this.set(this.zoom, `on ${c}`);
  }
  private mx = 0; private my = 0; private moveT = 0; private moveW = 0;
  /** 刺得准：漂那儿冒一下就没，像赛车完美起步。完美的一大下，刺中的小一号，自己挂上的什么都不冒 */
  private strike(g: 0 | 1 | 2, s: SeaState) {
    const q = s.bait; if (!g || !this.cam || !this.to(q.x, this.sea(q.x, q.z) + 0.3, q.z)) return; const m = 150 * this.U; this.css(this.hit, 'transform', `translate(${clamp(this.px, m, this.W - m).toFixed(0)}px,${clamp(this.py, 190 * this.U, this.H - 60 * this.U).toFixed(0)}px)`); this.hit.lastElementChild!.textContent = g > 1 ? '完美！' : '刺中'; this.set(this.hit, ''); void this.hit.offsetWidth; this.set(this.hit, g > 1 ? 'on p' : 'on'); this.hitT = 0.8;
  }
  /** 收竿、放走那个叉：按下再在钮上松开才算；滑出去松手就是反悔 */
  private press() {
    const b = this.off, I = this.input, over = (e: PointerEvent) => { const r = b.getBoundingClientRect(), m = 14; return e.clientX > r.left - m && e.clientX < r.right + m && e.clientY > r.top - m && e.clientY < r.bottom + m; };
    b.addEventListener('pointerdown', (e) => { e.preventDefault(); if ((e.pointerType === 'mouse' && e.button) || I.stray(e)) return; I.bailDown(); try { b.setPointerCapture(e.pointerId); } catch { /* 抓不住也行 */ } }); b.addEventListener('pointerup', (e) => I.bailUp(over(e))); for (const k of ['pointercancel', 'lostpointercapture'] as const) b.addEventListener(k, () => I.bailUp(false)); for (const k of ['touchstart', 'contextmenu', 'click']) b.addEventListener(k, (e) => e.preventDefault(), { passive: false });
  }
  private bails() {
    const I = this.input, on = !!I.canBail && this.on && !this.panel.open; this.set(this.off, on ? (I.bailing ? 'on down' : 'on') : ''); if (!on) return;
    const t = I.canBail === 'fish' ? '放走这条' : '收竿'; if (this.off.title !== t) { this.off.title = t; this.off.setAttribute('aria-label', t); } const c = this.off.children[1]!, h = I.kind === 'pad' ? 'B' : 'X'; if (c.textContent !== h) c.textContent = h;
  }
  /** 线断了：断口那儿「断线！」一声炸开，两截线头往两边崩；画面四边红一下 */
  private rip(s: SeaState) {
    const b = s.boat, q = this.lead?.nose, x = q ? (b.x + q.x) / 2 : b.x, z = q ? (b.z + q.z) / 2 : b.z, m = 210 * this.U; if (!this.cam || !this.to(x, this.sea(x, z) + 2, z)) { this.px = this.W / 2; this.py = this.H * 0.4; } this.css(this.hit, 'transform', `translate(${clamp(this.px, m, this.W - m).toFixed(0)}px,${clamp(this.py - 105 * this.U, 150 * this.U, this.H - 190 * this.U).toFixed(0)}px)`); this.hit.lastElementChild!.textContent = '断线！'; this.set(this.hit, ''); this.set(this.gash, ''); void this.hit.offsetWidth; this.set(this.hit, 'on x'); this.set(this.gash, 'on'); this.hitT = 1.15;
  }
  /** 半路上就看清是谁了：名字在鱼上头弹出来，一秒多就走 */
  private name(t: Temper, c: Coat, fresh: boolean) { this.who.innerHTML = `<b>${NICK[t]}</b>${c ? `<i class="c${c}">${COAT[c]}</i>` : ''}${fresh ? '<em>新</em>' : ''}`; this.set(this.who, ''); this.whoW = this.who.offsetWidth; this.whoT = 1.35; this.wy = -1; this.whoK = `on c${c}`; this.set(this.who, this.whoK); }
  /** 大家伙的名字：上钩、进下一段时打在它头上，比平常的大一号 */
  private title(t: string) { this.due = null; this.who.innerHTML = `<b>${t}</b>`; this.set(this.who, ''); this.whoW = this.who.offsetWidth; this.whoT = 1.9; this.wy = -1; this.whoK = 'on big'; this.set(this.who, this.whoK); }
  /** 收获牌。钓过的常见货只是一张小条；头一回见的、少见的挂一整块；稀有的一道光扫过去；星辰的是一片夜空，鱼外头连着一圈星座 */
  private deal(e: Extract<SeaEvent, { k: 'catch' }>, s: SeaState) {
    const T = s.tally, t = e.big ? (e.kind === 'mako' ? 'huge' : 'big') : e.temper, c = e.coat, n = caught(T, t, c), got = filled(T), fresh = got > this.cells && this.cells >= 0, who = e.big && e.kind !== 'sardine' ? TITAN[e.kind][0] : NICK[e.temper], len = e.len.toFixed(2), pic = fish(e.kind, e.temper, c, e.big), star = c === 3 && !e.big, small = !fresh && !e.best && !c && !e.big;
    const note = fresh ? `图鉴 ${got}/${CELLS}` : e.best ? '最大的一条' : `第 ${n} 条`, neu = fresh ? '<sup>新</sup>' : ''; this.stale = true;
    if (small) this.card.innerHTML = `<div class="slip">${pic}<b>${who}</b><i>${len}<small>米</small></i></div>`;
    else if (star) this.card.innerHTML = `<u></u><u></u><div class="board"><div class="foil"></div><div class="night"></div>${pic}${sky(e.kind as 'mako')}<h5>星辰</h5><b>${who}</b><i>${len}<small>米</small></i><q>${note}</q><cite>乘舟钓浪</cite>${neu}</div>`;
    else { const m = Math.max(2.1, e.len * 1.1), at = (e.len / m) * 92.8, pct = (v: number) => `${v.toFixed(1)}%`, flag = e.big ? '大家伙' : c ? COAT[c] : ''; this.card.innerHTML = `<u></u><u></u><div class="board"><div class="ruler">${ruler(m)}</div>${pic.replace('<img', `<img style="width:${pct(Math.max(38, at * 1.09))}"`)}<s style="left:${pct(3.6 + at)}"></s><b>${who}</b><i>${len}<small>米</small></i><q>${note}</q>${flag ? `<em>${flag}</em>` : ''}${neu}${c && !e.big ? '<div class="foil"></div>' : ''}</div>`; }
    this.card.dataset.c = small ? 'slip' : e.big ? 'big' : String(c); this.cardC = e.big ? 2 : c; this.cardIn = Math.max(0.35, Math.min(1.8, this.litAt - this.time + 0.12)); /* 手里那条还没亮全，牌先别把谜底贴出来 */ this.cardT = 0; this.life = small ? 1.6 : star ? 8 : e.big ? 4 : c === 2 ? 3.6 : c ? 2.8 : 2.6; if (fresh) this.panel.tally(T, [t, e.big ? 3 : c]);
  }
  private life = 0; /** 花色几时亮全 */ private litAt = 0; /** 等着弹的名牌 */ private due: [Temper, Coat, boolean] | null = null;
  /** 大浪、抢食：一条横签从顶上刷过去，底边跟着反着刷一道。一秒半就走，不挡海面 */
  private sweep(c: 'wave' | 'food' | 'rob') {
    this.band.innerHTML = `<div><u></u>${c === 'food' ? `<i>${fish('sardine')}${fish('sardine')}${fish('sardine')}${fish('mahi')}${fish('mako')}${fish('mako', 'double')}</i>` : c === 'rob' ? `<i>${fish('mahi')}${fish('mako')}</i>` : ''}<b>${c === 'wave' ? '大浪来了' : c === 'rob' ? '被抢食了！' : '抢食！'}</b>${c === 'rob' ? '<small>钩上换成了鲨鱼</small>' : ''}</div>`; this.cls.delete(this.band); this.band.className = ''; void this.band.offsetWidth; this.bandT = c === 'rob' ? 2.3 : 1.75; this.set(this.band, `on ${c}`);
  }
  /** 捞上来的沙丁飞进左上角的鱼箱；rain 时从天上一齐掉下来 */
  private launch(i: number, rain = false) {
    const e = this.fly[this.flyN++ % this.fly.length]!, q = this.num.getBoundingClientRect(), W = this.W, x = this.bx + (i - 1) * 16, y = this.by - 10, tx = q.left - 22, ty = q.top + 8; if (rain) { const a = W * (0.06 + 0.095 * i), t = 620 + ((i * 7) % 5) * 90; e.animate([{ transform: `translate(${a}px,-60px) rotate(80deg)`, opacity: 1 }, { transform: `translate(${a + 20}px,${this.H * 0.5}px) rotate(110deg)`, opacity: 1, offset: 0.8 }, { transform: `translate(${a + 26}px,${this.H * 0.62}px) rotate(120deg)`, opacity: 0 }], { duration: t, delay: ((i * 3) % 7) * 60, easing: 'cubic-bezier(.4,0,.9,.6)' }); return; }
    const mx = x * 0.65 + tx * 0.35, my = Math.min(y, ty) * 0.6 + y * 0.4 - 110; e.animate([{ transform: `translate(${x}px,${y}px) rotate(-70deg) scale(.7)`, opacity: 0 }, { transform: `translate(${mx}px,${my}px) rotate(-150deg) scale(1.1)`, opacity: 1, offset: 0.45 }, { transform: `translate(${tx}px,${ty}px) rotate(-190deg) scale(.55)`, opacity: 0.9 }], { duration: 460, delay: i * 50, easing: 'ease-in-out' });
  }
  private anim(e: Element, c: string) { e.classList.remove(c); void (e as HTMLElement).offsetWidth; e.classList.add(c); }
  /** 变了才写 */
  private set(e: Element, c: string) { if (this.cls.get(e) !== c) { this.cls.set(e, c); (e as HTMLElement).className = c; } }
  private css(e: HTMLElement | SVGElement, k: 'transform' | 'opacity' | 'translate' | 'rotate' | 'scale', v: string) { const id = `${k}:${v}`, m = k === 'opacity' ? this.ops : this.sty; if (m.get(e) !== id) { m.set(e, id); e.style[k] = v; } }
  private ops = new Map<Element, string>();

  // ───── 每帧 ─────
  /** 世界里的一点落在屏幕哪儿；在镜头背后返回假 */
  private to(x: number, y: number, z: number) { V.set(x, y, z).applyMatrix4(this.cam.matrixWorldInverse); if (V.z > -0.5) return false; V.applyMatrix4(this.cam.projectionMatrix); this.px = (V.x * 0.5 + 0.5) * this.W; this.py = (0.5 - V.y * 0.5) * this.H; return true; }
  /** 大浪还有五六秒推到船这儿、到了还够高，才喊一声；够不着船的不喊 */
  private rolling(s: SeaState) { for (const q of s.swells) { if (!q.big || q.id <= this.waved) continue; const b = uv(s.boat.x, s.boat.z), w = uv(q.x, q.z), d = b.v - w.v; if (d > 4 && d < q.speed * 6 && b.v < q.v1 - 16 && Math.abs(b.u - w.u) < q.half - 8) { this.waved = q.id; this.sweep('wave'); } } }
  private waved = -1;
  frame(s: SeaState, rdt: number, i: SeaInput, cam: PerspectiveCamera, sea: (x: number, z: number) => number) {
    this.bails();
    this.rolling(s);
    this.cam = cam; this.sea = sea; this.time += rdt; const b = s.boat, on = this.on; this.to(b.x, Math.max(b.y, sea(b.x, b.z)) + 0.8, b.z); this.bx = this.px; this.by = this.py; this.guide.frame(s, rdt, on, i); if (!on) return;
    this.surf(s); this.controls(s, rdt, i); this.breath(s, rdt, sea); this.naming(s, rdt, sea); this.boxes(s, rdt); this.marking(s, rdt, sea); this.bubble(s, rdt, sea);
    if (this.popT < 9) { this.popT += rdt; const k = clamp((this.popT - this.popS) / 0.25), x = clamp(this.bx + 74, 20, this.W - (this.popN >= 8 ? 250 : 150)), y = clamp(this.by - 66, 70 + this.safe.t, this.H - 60); this.css(this.pop, 'transform', `translate(${x.toFixed(0)}px,${(y - k * 26).toFixed(0)}px)`); this.css(this.pop, 'opacity', (1 - k).toFixed(2)); if (k >= 1) { this.popT = 9; this.set(this.pop, ''); } }
    if (this.moveT > 0 && (this.moveT -= rdt) <= 0) { this.set(this.move, ''); this.set(this.zoom, ''); } if (this.hitT > 0 && (this.hitT -= rdt) <= 0) { this.set(this.hit, ''); this.set(this.gash, ''); } if (this.bandT > 0 && (this.bandT -= rdt) <= 0) this.set(this.band, ''); if (this.cardIn > 0 && (this.cardIn -= rdt) <= 0) { const c = this.card; this.cardT = this.life; const x = c.offsetLeft, y = c.offsetTop, q = this.cardR; q.x0 = x - 16; q.y0 = y; q.x1 = x + c.offsetWidth; q.y1 = y + c.offsetHeight; this.boxT = 3; if (this.stale) this.anim(this.got.parentElement!, 'hit'); } if (this.cardT > 0) this.cardT -= rdt; this.set(this.card, this.cardT > 0 ? 'on' : ''); if (this.tagT > 0) this.tagT -= rdt; const calm = !s.hooked && !s.held && this.cardIn <= 0 && this.cardT <= 0; if (this.queue.length && !s.hooked && (this.late += rdt) > 14) this.queue.length = 0; /* 斗着、举着鱼、挂着牌的时候别来插话；等太久就算了，设置里查得到 */ if (this.tagT <= (this.queue.length ? 0.45 : 0) && this.queue.length && calm) { const q = this.queue.shift()!; this.tag.innerHTML = `<small>${q.small}</small><b>${q.b}</b><i>${q.i}</i>`; this.cls.delete(this.tag); this.tag.className = ''; void this.tag.offsetWidth; this.tagT = 2; this.tag.dataset.c = q.c; } this.set(this.tag, this.tagT > 0.18 ? 'on' : '');
  }
  /** 前头来了能飞的浪：船头前三道箭头指着它，线轮外头一圈从大往里收，收到轮沿正好离水；飞起来了，轮沿一圈青白一胀一胀：按住 */
  private surf(s: SeaState) {
    const c = s.crest, w = s.soar?.phase === 'wait', b = s.boat, A = this.arrow, R = this.tide; if (c && this.to(b.x, this.sea(b.x, b.z) + 0.6, b.z)) { const x = this.px, y = this.py, a = Math.atan2(b.x - c.x, b.z - c.z) /* 从船往浪那边 */, d = 7; this.to(b.x - Math.sin(a) * d, this.sea(b.x, b.z) + 0.6, b.z - Math.cos(a) * d); const dx = this.px - x, dy = this.py - y, k = clamp((G.soar.see - c.t) / 0.3); this.css(A, 'transform', `translate(${this.px.toFixed(0)}px,${this.py.toFixed(0)}px) rotate(${((Math.atan2(dy, dx) * 180) / Math.PI + 90).toFixed(0)}deg)`); this.css(A, 'opacity', k.toFixed(2)); this.set(A, 'on'); } else { this.css(A, 'opacity', '0'); this.set(A, ''); }
    const near = c ? clamp(1 - c.t / 1.2) : 0; this.set(R, w ? 'hold' : near > 0 ? 'on' : ''); if (!w && near > 0) { this.css(R, 'scale', (1.75 - 0.75 * near).toFixed(3)); this.css(R, 'opacity', (0.25 + 0.75 * near).toFixed(2)); } else if (w) { this.css(R, 'scale', '1'); this.css(R, 'opacity', '1'); } else this.css(R, 'opacity', '0');
  }
  private controls(s: SeaState, rdt: number, i: SeaInput) {
    this.panel.tick(rdt);
    const k = this.input.stick, kind = this.input.kind, r = s.rope, push = Math.hypot(i.x, i.y); if (push > 0.3) this.steerT += rdt; const known = (this.steerT > 5 && this.time > 8) || this.gustK > 0.05 /* 圈外那道力气弧一露面，「开船」两个字就让开，不叠在一起 */ ? ' known' : this.guide.lazy ? ' demo' : '';
    // 摇杆：手指按哪儿就在哪儿出现；手柄推着时在底座上动。推出圈外是冲刺：浮漂顶出圈去，圈跟着一紧；力气用光了整个圈暗下来喘
    const b = s.boat, tired = b.spent ? ' tired' : '', dash = i.dash && !b.spent && push > 0.3 ? ' dash' : '';
    if (kind === 'key') { const c = this.keys.children; this.set(c[0]!, i.y > 0.2 ? 'down' : ''); this.set(c[1]!, i.x < -0.2 ? 'down' : ''); this.set(c[2]!, i.y < -0.2 ? 'down' : ''); this.set(c[3]!, i.x > 0.2 ? 'down' : ''); this.set(this.keys, (known + dash + tired).trim()); }
    else { this.set(this.base, ((k ? 'off' : tired) + known).trim()); const pull = k && !dash ? this.input.stretch : 0; this.set(this.stick, k ? `on${dash}${tired}${pull > 0.02 ? ' pull' : ''}${this.input.adrift ? ' lost' : ''}` : ''); if (k) {
      // 推到圈边是全速。再往外：两股绳拽着浮漂，越扯越长、越绷越抖，圈也被扯成长的；到界限「啪」地脱开，绳弹回去、圈弹圆了，浮漂往前一蹿
      const U = this.U, R = this.input.reach, d = Math.hypot(k.dx, k.dy) || 1, x = k.dx / d, y = k.dy / d, most = Math.max(this.pad * 1.58, R * 1.95) /* 绷到头时浮漂离圈心多远：得露到圈外头，看得见绳 */, far = d <= R ? d : dash ? most + (18 + 12 * clamp(d / R - 1.4)) * U : R + (most - R) * pull, q = tired ? 0 : 2.2 * U * clamp((pull - 0.4) / 0.6) ** 2 * Math.sin(this.time * 83), deg = d > 8 ? Math.round((Math.atan2(y, x) * 180) / Math.PI) : 0; this.css(this.stick, 'translate', `${k.x.toFixed(0)}px ${k.y.toFixed(0)}px`); const m = 26 * U /* 贴着屏幕边也别推出去看不见 */; this.css(this.knob, 'transform', `translate(${clamp(x * far - y * q, m - k.x, this.W - m - k.x).toFixed(1)}px,${clamp(y * far + x * q, m - k.y, this.H - m - k.y).toFixed(1)}px)`); this.css(this.nose, 'rotate', `${deg}deg`); this.nose.classList.toggle('go', d > 8);
      const p = Math.round(pull * 50) / 50; this.css(this.buoy, 'transform', p ? `translate(${(x * p * 9 * U).toFixed(1)}px,${(y * p * 9 * U).toFixed(1)}px) rotate(${deg}deg) scale(${(1 + 0.13 * p).toFixed(3)},${(1 - 0.09 * p).toFixed(3)}) rotate(${-deg}deg)` : 'none'); this.css(this.cord, 'opacity', clamp(p * 5).toFixed(1)); this.css(this.cord, 'transform', `translateY(${(q * 0.4).toFixed(1)}px) scaleX(${(p ? (far / U - 12) / 100 : 0.12).toFixed(2)})`); } }
    this.lungs(s, rdt, k);
    // 大键。空着竿是甩竿：蓄力时轮沿走满一圈，摇把领着它走；有饵有鱼是收线：摇把照手摇得多快转，拇指拉得越远转得越疯、还跟着往外伸，快了外沿亮起一圈光；线盘照真的线速转，被拖出去、甩出去就倒着飞；够得着就是提：它还有劲，外沿套一圈冰白、轻轻一缩一放；它没劲了，套一圈金
    const g = s.tug, c = s.cast, fight = r.tail === 'fish', none = r.tail === 'none', gold = fight && g.gold, was = this.charging; if (s.hooked?.mood !== 'flip') this.aloft = false; this.nearT = fight && g.grab ? 0.15 : this.nearT - rdt; /* 够得着、够不着就差一点的时候，字别跟着一闪一闪 */ const brim = fight && !gold && !this.aloft && g.pow >= 1, ripe = brim && g.ready, near = fight && !gold && !ripe && this.nearT > 0, heat = fight && !this.aloft ? g.heat : 0; /* 挑在半空的，键上不绷 */ this.charging = c.phase === 'charge'; if (!none || this.charging) this.dull = false; const same = r.tail === this.tail0, d = r.len - this.len; this.len = r.len; this.tail0 = r.tail;
    if (this.charging) this.reel.aim(c.k, !was, rdt); else { let v = same && !none && Math.abs(d) < 4 ? -d / Math.max(rdt, 0.008) : 0; if (v > 0 && fight && !r.reeling && !this.aloft) v = 0; /* 它自己朝你窜过来，线是垂下来的：手没摇，线盘不转 */ const hand = r.tail === 'skiff' ? (i.reel ? 0.12 + 0.88 * clamp(i.pull ?? 0.45) : 0) : none ? 0 : g.crank; this.reel.run(v, hand, fight && !this.aloft ? g.slip : 0, gold || this.aloft ? 0.14 : near ? 0.6 : 1, rdt); } const out = i.reel && !none && !this.charging ? clamp(i.pull ?? 0.27) : 0; this.reel.reach(out, rdt); this.reel.wind(this.charging ? c.k : 0, this.input.slide); this.reel.brew(fight && !gold && !this.aloft ? g.pow : 0);
    this.reel.face(s.soar?.phase === 'wait' ? '飞拽' : ripe ? '猛拽' : gold || near || (fight && this.aloft) ? '提' : none ? '甩竿' : '收线'); this.reel.load(gold || this.aloft ? 0 : fight ? heat : r.tail === 'skiff' ? r.tension : 0); this.reel.left(none ? 1 : 1 - Math.pow(clamp(r.len / (G.cast.far + 2)), 0.7));
    // 不告诉他该按还是该松。线越来越紧，键跟着线一起发抖，红了抖得最凶；线太松，盘上的线松松地晃；蓄满了也微微抖着
    const f = fight && g.red ? Math.max(0.05, Math.round(r.fray * 20) / 20) : 0; if (f !== this.fray) { this.fray = f; this.key.style.setProperty('--f', String(f)); } const full = this.charging && c.k > 0.99, q = full ? 1.1 : f > 0 ? 1.2 + f * 6 : i.reel ? smooth(0.6, 0.86, heat) : 0; /* 还没红，先细细地抖起来 */ { const h = this.input.lever, l = h ? Math.hypot(h.dx, h.dy) || 1 : 1, e = h && out > 0.05 ? (out * 10 * this.U) / l : 0; this.leanX = damp(this.leanX, h ? h.dx * e : 0, 16, rdt); this.leanY = damp(this.leanY, h ? h.dy * e : 0, 16, rdt); } /* 拇指往哪拽，整个轮子跟着往哪斜一点 */ this.css(this.key, 'translate', `${(this.leanX + q * Math.sin(this.time * 61)).toFixed(1)}px ${(this.leanY + q * 0.7 * Math.sin(this.time * 47 + 1)).toFixed(1)}px`);
    this.set(this.key, `${i.reel ? 'down' : ''}${gold ? ' gold' : this.charging ? ` wind${full ? ' full' : ''}` : none && this.dull ? ' off' : fight && g.red ? ' snap' : heat > 0.68 ? ' fray' : heat > 0.45 ? ' warm' : ''}${near ? ' grab' : ''}${ripe ? ' ripe' : brim ? ' held' : ''}${fight && !gold && g.lax ? ' lax' : ''}${this.guide.nudge && !i.reel && !near ? ' nudge' : ''}`); this.set(this.thumb, this.guide.thumb ? `on ${this.guide.thumb}` : '');
  }
  /** 冲刺的力气：贴着救生圈外沿一道细弧，用了才浮出来，回满就隐去；手指按到哪儿它跟到哪儿。骑上浪不费力气，弧上有水光流过 */
  private lungs(s: SeaState, rdt: number, k: { x: number; y: number } | null) {
    const b = s.boat, surf = b.surf > 0.5, on = !!k; this.gustT = b.wind < 0.995 || b.dash > 0.3 || surf ? 0.35 : this.gustT - rdt; if (on !== this.gustOn) { this.gustOn = on; this.gustK = 0; } /* 从角上换到手指底下：重新浮出来，不横着飞过去 */ this.gustK = damp(this.gustK, this.gustT > 0 ? 1 : 0, this.gustT > 0 ? 11 : 6, rdt); if (this.gustK < 0.02 && this.gustT <= 0) { this.gustK = 0; this.css(this.gust, 'opacity', '0'); this.set(this.gust, ''); return; }
    const q = this.rest, x = k ? k.x : (q.x0 + q.x1) / 2, y = k ? k.y : this.input.kind === 'key' ? (q.y0 + q.y1) / 2 : q.y1 - (q.x1 - q.x0) / 2, n = Math.round(b.wind * 100); this.css(this.gust, 'opacity', this.gustK.toFixed(2)); this.css(this.gust, 'transform', `translate(${x.toFixed(0)}px,${y.toFixed(0)}px)`); this.set(this.gust, surf ? 'surf' : b.spent ? 'tired' : ''); if (n !== this.gustN) { this.gustN = n; this.gustA.style.strokeDasharray = `${n} 200`; this.gustA.style.visibility = n ? '' : 'hidden'; }
  }
  /** 鱼身子在屏上占哪儿：中间在哪、最高最低到哪。潜下去的按它真在的深处算；太深了只剩水面底下一团影子，就只算到四米 */
  private body(f: FishState, sea: (x: number, z: number) => number) {
    const d = this.lead, on = !!d && d.of === f, h = f.draw * 0.45, sx = Math.sin(f.yaw) * h, cz = Math.cos(f.yaw) * h; let n = 0, x = 0; this.top = 1e9; this.low = -1e9;
    for (let i = 0; i < 3; i++) { const ax = on ? d.nose.x : f.x - sx, ay = on ? d.nose.y : f.y, az = on ? d.nose.z : f.z - cz, bx = on ? d.tail.x : f.x + sx, by = on ? d.tail.y : f.y, bz = on ? d.tail.z : f.z + cz, k = i / 2, px = ax + (bx - ax) * k, pz = az + (bz - az) * k; if (!this.to(px, Math.max(ay + (by - ay) * k, sea(px, pz) - 4) + (i === 1 ? 0.3 * f.draw : 0), pz)) continue; n++; x += this.px; this.top = Math.min(this.top, this.py); this.low = Math.max(this.low, this.py); }
    this.px = n ? x / n : 0; return n > 0;
  }
  private top = 0; private low = 0;
  /** 还剩多少劲，看鱼自己的样子。只要你真在磨掉它的体力，头上就浮出一道细线，磨掉多少短多少，刚掉的那截先亮着金再缩进去；磨到提得稳了只剩一小点；一停手，不到一秒就淡没了 */
  private breath(s: SeaState, rdt: number, sea: (x: number, z: number) => number) {
    const f = s.hooked, U = this.U, B = this.bar, rub = !!f && f.show > 0.3 && !s.tug.gold && s.tug.eat > 0.04; if (f) B.watch(f.id); else B.clear(); B.step(rdt); this.rubT = rub ? this.rubT + rdt : 0; this.offT = rub || B.stay > 0 ? 0 : this.offT + rdt; let on = !!f && (B.stay > 0 || (this.lean ? this.offT < 0.5 : this.rubT > 0.08));
    if (f && (on || (this.vy >= 0 && this.offT < 1)) && this.body(f, sea)) { let x = this.px, y = this.top - 15 * U; if (y < 14 || this.top > this.H - 10 || x < 10 || x > this.W - 10) on = false; else { // 淡出的时候也还跟着它走
      const wide = 55 * U; x = clamp(x, wide, this.W - wide); for (const z of [this.zones[2]!, this.zones[3]!]) if (x > z.x0 - wide && x < z.x1 + wide && y > z.y0 - 10 * U) y = z.y0 - 10 * U; if (this.vy < 0) { this.vx = x; this.vy = y; } this.vx = damp(this.vx, x, 14, rdt); this.vy = damp(this.vy, y, y < this.vy ? 40 : 12, rdt); this.css(this.vim, 'translate', `${this.vx.toFixed(1)}px ${this.vy.toFixed(1)}px`);
      const k = Math.round(B.k * 400) / 400, g = Math.round(B.ghost * 400) / 400; if (k !== this.vk) { this.vk = k; this.vigor.style.transform = `scaleX(${k})`; } if (g !== this.gs) { this.gs = g; this.ghost.style.transform = `scaleX(${g})`; }
    } } else { on = false; this.vy = -1; }
    this.lean = on; this.set(this.vim, on ? 'on' : '');
  }
  /** 大家伙那道细线只量这一段：磨过一段，下一段又从头长起 */
  private lap(f: FishState) { const S = GIANT[f.kind as 'mahi'].stages, a = f.stage ? S[f.stage - 1]!.to : 0, b = f.stage < f.stages - 1 ? S[f.stage]!.to : HUGE.tame; return (f.tired - a) / (b - a); }
  /** 半路揭晓的名牌跟着鱼，停在它上头；顶上没地方就到底下去，不压着大键 */
  private naming(s: SeaState, rdt: number, sea: (x: number, z: number) => number) {
    if (this.due && !s.hooked) this.due = null; if (this.due && this.time > this.litAt - 0.12) { this.name(...this.due); this.due = null; } if (this.whoT <= 0) { this.set(this.who, ''); return; } this.whoT -= rdt; const f = s.hooked, U = this.U, w = this.whoW / 2 + 8, S = this.safe, key = this.zones[3]!; if (!f || !this.body(f, sea)) { if (this.wy < 0) this.whoT = 0; return; }
    let x = clamp(this.px, S.l + w, this.W - S.r - w), y = this.top - 66 * U; if (y < S.t + 104 * U) y = this.low + 70 * U; y = clamp(y, S.t + 104 * U, this.H - S.b - 40 * U); if (y > key.y0 - 30 * U) x = Math.min(x, key.x0 - w); if (this.wy < 0) { this.wx = x; this.wy = y; } this.wx = damp(this.wx, x, 9, rdt); this.wy = damp(this.wy, y, 9, rdt); this.css(this.who, 'translate', `${this.wx.toFixed(1)}px ${this.wy.toFixed(1)}px`); if (this.whoT < 0.16) this.set(this.who, `${this.whoK} out`);
  }
  /** 左上角两样：捞了多少沙丁、图鉴集了几格（点它就翻开）。刚开始、刚变过时带着名字 */
  private boxes(s: SeaState, rdt: number) {
    const v = s.tally.sardine; if ((this.stepT -= rdt) <= 0 && this.shown !== v) { if (this.shown < 0 || v < this.shown) this.shown = v; else { this.shown += Math.max(1, Math.ceil((v - this.shown) / 8)); this.anim(this.num.parentElement!, 'up'); } this.num.textContent = String(this.shown); this.stepT = 0.07; }
    if (this.stale && this.cardIn <= 0) { this.stale = false; const g = filled(s.tally); if (g !== this.cells) { if (this.cells >= 0) { this.boxT = 3; this.anim(this.got.parentElement!, 'up'); } this.cells = g; this.got.textContent = String(g); } this.panel.tally(s.tally); }
    this.boxT -= rdt; this.set(this.box, (this.time < 14 || this.boxT > 0) && this.tagT <= 0 ? 'named' : '');
  }
  /** 不压着鱼箱、齿轮、摇杆（按着时跟着手指）、收线键：从近的那边让开。认定了一边就不轻易换，另一边近出一截才换 */
  private dodge(m: Tag, L: number, T: number, R: number, B: number) {
    this.zones.forEach((z, i) => {
      const p = m.r - 6, x0 = z.x0 - p, x1 = z.x1 + p, y0 = z.y0 - p, y1 = z.y1 + p; if (m.tx <= x0 || m.tx >= x1 || m.ty <= y0 || m.ty >= y1) return; let q = -1, e = 1e9;
      for (let j = 0; j < 4; j++) { if (j === 0 ? x0 < L : j === 1 ? x1 > R : j === 2 ? y0 < T : y1 > B) continue; const d = (j === 0 ? m.tx - x0 : j === 1 ? x1 - m.tx : j === 2 ? m.ty - y0 : y1 - m.ty) - (m.out[i] === j ? 24 : 0); if (d < e) { e = d; q = j; } }
      if (q < 0) return; m.out[i] = q; if (q < 2) m.tx = q ? x1 : x0; else m.ty = q === 2 ? y0 : y1;
    });
  }
  /** 直着过去会从哪个键上头穿过，就先到它的角上拐一下 */
  private way(m: Tag, L: number, T: number, R: number, B: number) {
    this.px = m.tx; this.py = m.ty; const { x, y } = m;
    for (const z of this.zones) {
      const p = m.r - 6, x0 = z.x0 - p, x1 = z.x1 + p, y0 = z.y0 - p, y1 = z.y1 + p, g = 14; if ((x > x0 + 2 && x < x1 - 2 && y > y0 + 2 && y < y1 - 2) || !cross(x, y, m.tx, m.ty, x0 + g, y0 + g, x1 - g, y1 - g)) continue; let best = 1e9;
      for (let j = 0; j < 4; j++) { const cx = j & 1 ? x1 : x0, cy = j & 2 ? y1 : y0; if (cx < L || cx > R || cy < T || cy > B || cross(x, y, cx, cy, x0 + g, y0 + g, x1 - g, y1 - g)) continue; const d = Math.hypot(cx - x, cy - y) + Math.hypot(m.tx - cx, m.ty - cy); if (d < best) { best = d; this.px = cx; this.py = cy; } } return;
    }
  }
  /** 从船往那边走，在哪儿出的画面，圆标就贴在哪儿；箭头指着它真正的方向 */
  private edge(m: Tag, b: { x: number; z: number }, y: number, L: number, T: number, R: number, B: number) {
    let lo = 0, hi = 1; for (let q = 0; q < 9; q++) { const t = (lo + hi) / 2; if (this.to(b.x + (m.wx - b.x) * t, y, b.z + (m.wz - b.z) * t) && this.px > L && this.px < R && this.py > T && this.py < B) lo = t; else hi = t; }
    this.to(b.x + (m.wx - b.x) * lo, y, b.z + (m.wz - b.z) * lo); m.tx = clamp(this.px, L, R); m.ty = clamp(this.py, T, B);
  }
  /** 钩上那条：它、它的落点圈、它要顶出来的地方，只要不在画面里就贴边指着，比别的都大。冲过来时变红，越近越大；能提了就是金的。还没揭晓的只画个黑影 */
  private hooking(f: FishState, m: Tag, s: SeaState, small: number, sea: (x: number, z: number) => number): number {
    const b = s.boat, S = this.safe, rise = f.mood === 'hooked' && f.deed === 'rise', ring = s.ring, spot = !!ring || rise, cue: Cue = s.tug.gold ? 'gold' : rise ? 'rise' : ring ? 'ring' : f.deed === 'charge' && f.mood === 'hooked' ? 'charge' : 'far'; m.wx = ring ? ring.x : rise ? f.landX : f.x; m.wz = ring ? ring.z : rise ? f.landZ : f.z; const d = Math.hypot(m.wx - b.x, m.wz - b.z);
    if (cue !== this.cue || (spot && f.landT > this.landMax)) { this.cue = cue; this.landMax = Math.max(0.3, f.landT); } const near = cue === 'charge' ? clamp(1 - (d - 5) / 16) : 0; m.r = small * (1.42 + 0.5 * near + (spot ? 0.35 : 0));
    const y = sea(m.wx, m.wz) + 0.4, front = this.to(m.wx, y, m.wz), x0 = this.px, y0 = this.py, off = front ? Math.max(-x0, x0 - this.W, -y0, y0 - this.H) : 1e9, was = m.on; if (off < (spot ? -26 : 12) - (was ? 18 : 0)) return 0;
    const e = m.r + 9, L = S.l + e, T = S.t + e, R = this.W - S.r - e, B = this.H - S.b - e; this.edge(m, b, y, L, T, R, B); this.dodge(m, L, T, R, B); m.ta = front ? Math.atan2(y0 - m.ty, x0 - m.tx) : Math.atan2(m.ty - this.by, m.tx - this.bx);
    const k = spot ? clamp(f.landT / this.landMax) : 0, id = f.bared || f.big ? `${f.temper}${f.coat}${f.big}` : `${f.temper}？`; if (this.drawn !== id) { this.drawn = id; this.disc.innerHTML = fish(f.kind, f.temper, f.bared ? f.coat : 0, f.big); this.disc.classList.toggle('dark', id.endsWith('？')); } this.css(this.ring, 'scale', (1 + 0.75 * k).toFixed(3)); this.css(this.disc, 'scale', (1 + 0.36 * near).toFixed(2)); return 1;
  }
  /** 收竿、放走那个钮在哪 */ private offR: Box = { x0: 0, y0: 0, x1: 0, y1: 0 };
  /** 船在屏上占的那一块：圆标让开它 */ private hull: Box = { x0: 0, y0: 0, x1: 0, y1: 0 };
  /** 离得近又在画面里的就淡掉，出了画面的贴边指着 */
  private marking(s: SeaState, rdt: number, sea: (x: number, z: number) => number) {
    const b = s.boat, M = this.marks, far = (x: number, z: number) => Math.hypot(x - b.x, z - b.z), aim = s.cast.phase !== 'idle' || (s.rope.tail === 'bait' && b.gas < 0.15) /* 甩竿、静静等着的时候看的是漂，边上什么都不要 */, y0 = Math.max(b.y, sea(b.x, b.z)); { const q = this.hull; if (this.to(b.x, y0 + 3.4, b.z)) { const t = this.py; this.to(b.x, y0 - 0.6, b.z); const h = this.py - t; q.x0 = this.px - h * 0.55; q.x1 = this.px + h * 0.55; q.y0 = t; q.y1 = this.py; } }
    if ((this.pick += rdt) > 0.25) { // 挑最近的一个：新的要近出一截才换，免得来回跳
      this.pick = 0; s.schools.forEach((c, i) => { let n = 0; for (let j = 0; j < c.n; j++) n += c.on[j]!; this.alive[i] = n; }); const open = s.tally.freed, best = (k: Mark, list: { id: number; d: number }[]) => { const m = M[k]; let id = -1, d = 1e9; for (const q of list) { const e = q.d - (q.id === m.next ? 9 : 0); if (e < d) { d = e; id = q.id; } } m.next = id; };
      best('sardine', s.hooked ? [] : s.schools.filter((c, i) => this.alive[i]! > 5 && far(c.cx, c.cz) < (c.bay && !open ? 30 : 48)).map((c) => ({ id: c.id, d: far(c.cx, c.cz) }))); /* 画面里一个影子都没有，才在边上指一个最近的 */ let any = !!s.hooked; for (const f of s.fish) if (!any && !f.big && f.mood !== 'gone' && f.show > 0.3 && this.to(f.x, 0, f.z) && this.px > 0 && this.px < this.W && this.py > 0 && this.py < this.H) any = true; best('shade', any ? [] : s.fish.filter((f) => f.mood === 'roam' && f.show > 0.3 && !f.big).map((f) => ({ id: f.id, d: far(f.x, f.z) }))); M.skiff.next = s.skiff.mood === 'stuck' && s.rope.tail !== 'skiff' && !s.hooked ? 0 : -1; const g = s.hooked ? undefined : s.fish.find((f) => f.big && f.kind === 'mako' && f.mood === 'roam' && f.show > 0.3); M.giant.next = g ? g.id : -1;
    }
    M.hook.next = s.hooked ? s.hooked.id : -1; const W = this.W, H = this.H, S = this.safe, small = Math.min(W, H) < 500 ? 31 : 37, L = S.l + small, R = W - S.r - small, T = S.t + small, B = H - S.b - small, k0 = this.input.kind === 'key' ? null : this.input.stick; const card = this.zones[5]; if (this.cardT > 0 !== !!card) { if (card) this.zones.pop(); else this.zones.push(this.cardR); } { const p = this.pad + (this.gustK > 0 ? 14 * this.U : 0); this.zones[2] = k0 ? { x0: k0.x - p, y0: k0.y - p, x1: k0.x + p, y1: k0.y + p } : this.rest; }
    for (const k of MARKS) {
      const m = M[k]; if (k !== 'hook') m.r = small; if (m.id !== m.next && m.op < 0.03) { m.id = m.next; m.at = ''; } let want = 0;
      if (k === 'hook') want = s.hooked && m.id === m.next ? this.hooking(s.hooked, m, s, small, sea) : 0;
      else if (m.id === m.next && m.id >= 0) {
        const c = k === 'sardine' ? s.schools.find((q) => q.id === m.id) : null, f = k === 'shade' || k === 'giant' ? s.fish.find((q) => q.id === m.id) : null; if (c) { m.wx = c.cx; m.wz = c.cz; } else if (f) { m.wx = f.x; m.wz = f.z; } else { m.wx = s.skiff.x; m.wz = s.skiff.z; }
        const d = far(m.wx, m.wz), y = sea(m.wx, m.wz) + (k === 'skiff' ? 3 : 0.8), front = this.to(m.wx, y, m.wz), off = front ? Math.max(-this.px, this.px - W, this.py - H) : 1e9, see = off < (k === 'sardine' ? 110 : k === 'skiff' ? 70 : 25); // 鱼群有一半露在画面里也算看得见
        if (see) { m.tx = clamp(this.px, L, R); m.ty = clamp(this.py - small - 6, T, B); m.ta = Math.PI / 2; want = m.hov < 9 ? clamp((d - 52) / 8) : 0; if (want > 0) m.hov += rdt; if (this.px < L || this.px > R) m.ta = this.px < L ? 2.4 : 0.74; }
        else { this.edge(m, b, y, L, T, R, B); m.ta = Math.atan2(m.ty - this.by, m.tx - this.bx); want = clamp((d - 14) / 6); }
        this.dodge(m, L, T, R, B);
      }
      m.on = want > 0.02;
    }
    // 两个挨得太近就各让一步（一个被摇杆、大键顶住了让不动，另一个就多让，所以多来几遍）。谁在前谁在后记住了，差出大半个标才换；换的时候一个先淡掉再出来，不从对方身上穿过去
    for (let it = 0; it < 6; it++) for (let i = 0; i < MARKS.length; i++) for (let j = i + 1; j < MARKS.length; j++) {
      const p = M[MARKS[i]!], q = M[MARKS[j]!], key = i * 8 + j; if (!p.on || !q.on) { this.rank.delete(key); continue; } const dx = q.tx - p.tx, dy = q.ty - p.ty, a = dx > 0 ? p : q, c = dx > 0 ? q : p, side = (m: Tag) => m.tx < L + 4 || m.tx > R - 4, v = side(p) && side(q) && p.ty > H * 0.2, row = !v && Math.abs(dy) < small, g = Math.max((p.r + q.r) * 1.05, row ? this.wing(a, 'r n') + this.wing(c, 'l n') + 12 : 0); /* 带着名字的，连名字一起让开；两个的名字都朝里写，就让出两个名字 */ if (Math.hypot(dx, dy) >= g) { if (!it) this.rank.delete(key); continue; }
      const raw = v ? dy : dx, base = v ? 2 : 1; let o = this.rank.get(key) ?? 0; if (Math.abs(o) !== base) o = raw < 0 ? -base : base; else if (!it && raw * o < 0 && Math.abs(raw) > small * 0.75) { o = -o; p.hop = true; } this.rank.set(key, o); const n = Math.sign(o), hook = MARKS[j] === 'hook', lo = v ? T : L, hi = v ? B : R; let e = g - raw * n; if (e <= 0) continue;
      const put = (m: Tag, by: number) => { const c = v ? m.ty : m.tx, z = clamp(c + by, lo, hi); if (v) m.ty = z; else m.tx = z; return Math.abs(z - c); }; e -= put(p, -n * (hook ? e : e / 2)); if (!hook) e -= put(q, n * e); if (e > 1) put(p, -n * e); this.dodge(p, L, T, R, B); if (!hook) this.dodge(q, L, T, R, B);
    }
    for (const k of MARKS) {
      const m = M[k], big = k === 'hook', same = m.on && m.id === m.next; if (m.op < 0.03 && same) { m.x = m.tx; m.y = m.ty; m.a = m.ta; m.hop = false; } else if (m.op > 0.3 && Math.hypot(m.tx - m.x, m.ty - m.y) > (big ? 420 : 300)) m.hop = true; /* 要横穿整个屏幕：先淡掉，到那边再出来 */
      const to = same && !m.hop && (big || (this.cardT <= 0 && this.cardIn <= 0 && this.tagT <= 0 && !aim)) /* 收获牌、横签挂着：别的圆标先让开，不挤成一堆 */ ? (big ? 1 : 0.95) : 0; m.op = damp(m.op, to, big ? 16 : m.hop ? 12 : to ? 5 : 7, rdt); if (m.op < 0.02) { m.op = 0; this.css(m.e, 'opacity', '0'); if (m.at) { m.at = ''; m.e.className = `mark ${k}`; } /* 藏着的时候动画也停 */ continue; } if (m.on) m.seen += rdt;
      this.way(m, L, T, R, B); const fast = big ? 1500 : 750; m.x = slide(m.x, this.px, big ? 14 : 9, rdt, fast); m.y = slide(m.y, this.py, big ? 14 : 9, rdt, fast); m.a = dampAngle(m.a, m.ta, 10, rdt); this.css(m.e, 'opacity', m.op.toFixed(2)); this.css(m.e, 'transform', `translate(${m.x.toFixed(1)}px,${m.y.toFixed(1)}px)`); this.css(m.dot, 'rotate', `${((m.a * 180) / Math.PI).toFixed(0)}deg`);
      const at = (m.x > W * 0.6 ? 'l' : 'r') + (big ? ` ${this.cue}` : m.seen < 7 ? ' n' : ''); if (at !== m.at) { m.at = at; m.e.className = `mark ${k} ${at}`; }
    }
  }
  /** 圆标从中心往那一边伸出去多远：名字正写在那边的，连名字算上 */
  private wing(m: Tag, at: string) { return m.at === at ? 45 * this.U + 4 + m.say * Math.max(16, 21 * this.U) : m.r; }
  /** 气泡要让开的地方：屏上一点，或者世界里一点 */
  private shy(x: number, y: number, r: number) { const o = this.obs[this.obN]; if (o) { this.obN++; o.x = x; o.y = y; o.r = r; } }
  private shun(x: number, y: number, z: number, r: number) { if (this.to(x, y, z)) this.shy(this.px, this.py, r); }
  /** 气泡跟着说话那人的头。上头、左边、右边挑一处，不压着鱼和饵 */
  private bubble(s: SeaState, rdt: number, sea: (x: number, z: number) => number) {
    const n = this.guide.now, e = this.say; if (!n) { if (this.sayFor) { this.sayFor = null; this.set(e, ''); } return; }
    const b = s.boat, k = s.skiff, sk = n.skiff; if (sk) { if (!this.to(k.x, sea(k.x, k.z) + 2.6, k.z)) { this.px = this.W / 2; this.py = this.H; } const m = this.marks.skiff; if (this.px < 0 || this.px > this.W || this.py < 0 || this.py > this.H) { this.px = m.op > 0.3 ? m.x : clamp(this.px, 30, this.W - 30); this.py = m.op > 0.3 ? m.y - 18 : clamp(this.py, 80, this.H - 30); } } /* 人在画面外，就从边上那个圆标里喊 */ else this.to(b.x, Math.max(b.y, sea(b.x, b.z)) + 2.6, b.z); const hx = this.px, hy = this.py; const fresh = this.sayFor !== n; if (!fresh && Math.hypot(hx - this.hx, hy - this.hy) > 24) { this.sayX += this.hx - hx; this.sayY += this.hy - hy; } /* 换了个地方喊话：气泡留在原处慢慢挪过去 */ this.hx = hx; this.hy = hy; if (fresh) { this.sayFor = n; this.words.textContent = n.text; this.cls.delete(e); e.className = ''; this.sayW = e.offsetWidth; this.sayH = e.offsetHeight; }
    const w = this.sayW / 2, h = this.sayH / 2, W = this.W, H = this.H, S = this.safe, up = s.held && !sk ? 74 : 20, rain = !sk && (this.popT < 1.5 || s.schools.some((c) => c.spread > 0 && c.ball > 0.3 && Math.hypot(c.cx - b.x, c.cz - b.z) < 8)), room = w + (rain ? 120 : 46); let best = 1e9, bx = 0, by = 0, pick = 0; this.obN = 0; for (const f of s.fish) if (f === s.hooked || f.mood === 'keen' || f.mood === 'strike') this.shun(f.x, sea(f.x, f.z) + Math.max(0, f.y), f.z, 60); if (s.rope.tail === 'bait') this.shun(s.bait.x, sea(s.bait.x, s.bait.z), s.bait.z, 24); if (s.cast.phase !== 'idle') for (let j = 1; j < 5; j++) { const k = j / 4, x = b.x + (s.cast.x - b.x) * k, z = b.z + (s.cast.z - b.z) * k; this.shun(x, sea(x, z), z, 44); } /* 甩出去的那条路整条让开 */ for (const q of this.rod) this.shun(q.x, q.y, q.z, 34); /* 竿弯了几成是最要紧的，气泡让开它 */ if (this.cardT > 0) { const c = this.cardR; this.shy((c.x0 + c.x1) / 2, c.y0 + (c.y1 - c.y0) * 0.6, (c.x1 - c.x0) * 0.62); } /* 沙丁正往船里蹦、手指按着摇杆、落点圈，都别盖住 */ if (rain) this.shy(hx, hy + 10, 105); const kk = this.input.stick, hf = s.hooked; for (let j = 2; j < 4; j++) { const z = this.zones[j]!; this.shy((z.x0 + z.x1) / 2, (z.y0 + z.y1) / 2, (z.x1 - z.x0) / 2 + 8); } /* 两只手底下也别去 */ if (this.input.canBail) { const q = this.offR; for (const k of [0.2, 0.8]) this.shy(q.x0 + (q.x1 - q.x0) * k, (q.y0 + q.y1) / 2, (q.y1 - q.y0) / 2 + 10); } /* 收竿、放走那个钮也别压着 */ if (kk) this.shy(kk.x, kk.y, 70); if (hf && (s.ring || hf.deed === 'rise')) { const y = sea(hf.landX, hf.landZ), q = this.to(hf.landX, y + 1, hf.landZ) ? this.py : 0; this.shun(hf.landX, y, hf.landZ, Math.max(60, s.ring ? (this.to(hf.landX, y, hf.landZ) ? this.py - q : 20) * s.ring.r * 1.15 : 0)); } /* 圈画多大就让多大 */ if (hf && hf.mood !== 'hooked' && this.lead?.of === hf) for (const q of [this.lead.nose, this.lead.tail]) this.shun(q.x, q.y, q.z, 40); /* 在天上、翻着肚皮的，头尾都露着 */ if (this.whoT > 0) this.shy(this.wx, this.wy, 90); if (this.moveT > 0) this.shy(this.mx, this.my, Math.max(130 * this.U, 0.8 * this.moveW)); if (this.vy > 0) this.shy(this.vx, this.vy, 50); if (this.marks.hook.op > 0.2) this.shy(this.marks.hook.x, this.marks.hook.y, 50);
    const fishX = hf && this.to(hf.x, 0, hf.z) ? this.px : hx;
    for (let i = 0; i < 6; i++) { const ox = (i === 5 ? 0 : i & 1 ? -1 : i ? 1 : 0) * room * (i > 2 ? 0.8 : 1), oy = i === 5 ? h + Math.max(56, sk ? 0 : this.hull.y1 - hy + 10) /* 上头两边都有要看的，就站到船底下去 */ : i === 0 ? -h - up : i < 3 ? -h * 0.4 - 6 : -h - up - 24, x = clamp(hx + ox, S.l + w + 10, W - S.r - w - 10), y = clamp(hy + oy, S.t + h + 62, H - S.b - h - 10); let c = i * 9 + (i === this.sayTo && !fresh ? -40 : 0) + (hf && !sk && ox * (fishX - hx) > 0 ? 60 : 0) /* 竿总指着鱼：气泡站到另一边去 */ + Math.hypot(x - hx - ox, y - hy - oy) * 1.2 + (Math.abs(x - hx) < w + 14 && y + h > hy - 8 && y - h < hy + 40 ? 160 : 0); for (let j = 0; j < this.obN; j++) { const o = this.obs[j]!, g = Math.hypot(Math.max(0, Math.abs(x - o.x) - w), Math.max(0, Math.abs(y - o.y) - h)) - o.r; if (g < 0) c -= g * 2.4; } if (c < best) { best = c; bx = x; by = y; pick = i; } } this.sayTo = pick;
    if (fresh) { this.sayX = bx - hx; this.sayY = by - hy; } const block = this.rod.some((q) => this.to(q.x, q.y, q.z) && Math.abs(this.px - hx - this.sayX) < w + 8 && Math.abs(this.py - hy - this.sayY) < h + 8), go = block ? 18 : 7; /* 竿扫进气泡里了：立刻变淡、快快让开 */ this.sayX = slide(this.sayX, bx - hx, go, rdt); this.sayY = slide(this.sayY, by - hy, go, rdt); this.css(e, 'transform', `translate(${(hx + this.sayX - w).toFixed(1)}px,${(hy + this.sayY - h).toFixed(1)}px)`);
    // 小尾巴指着他的头
    const tail = e.lastElementChild as HTMLElement, a = Math.atan2(-this.sayY, -this.sayX), kx = Math.abs(this.sayX) / w, ky = Math.abs(this.sayY) / h, side = kx > ky, tx = side ? -Math.sign(this.sayX) * w : clamp(-this.sayX, -w + 20, w - 20), ty = side ? clamp(-this.sayY, -h + 14, h - 14) : -Math.sign(this.sayY) * h; this.css(tail, 'transform', `translate(${tx.toFixed(0)}px,${ty.toFixed(0)}px) rotate(${((a * 180) / Math.PI).toFixed(0)}deg)`); this.set(e, `on${block ? ' dim' : ''}${sk ? ' skiff' : ''}${n.id === 'gold' || n.id === 'gold2' ? ' now' : HOT.has(n.id) ? ' hot' : ''}${n.t > n.life - 0.18 ? ' out' : ''}`);
  }
}
