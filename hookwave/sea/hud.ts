// 界面：摇杆、收线键、鱼箱、画面边上的小圆标、船长的几句话、收获小卡、设置。没有口令横幅，也不告诉他该往哪推。
import { Vector3, type PerspectiveCamera } from 'three';
import { clamp, damp, dampAngle } from '../src/core/math';
import { dress, img, logo } from './art';
import type { FishState, Kind, SeaEvent, SeaInput, SeaState, Tally, Temper, Trick } from './api';
import { el } from './dom';
import { Guide } from './guide';
import type { Input } from './input';
import { uv } from './map';
import type { Look } from './look';
import type { Stat } from './pace';
import { Panel, type Set0 } from './panel';
import { Reel } from './reel';
import { G, NAME, NICK } from './spec';

/** 鱼的插画，头都朝右，颜色跟海里那条对得上。s- 开头的是计数用的小图 */
const fish = (k: Kind, t?: Temper, big = false) => img(k === 'sardine' ? 'f-sardine' : big ? 'f-big' : `f-${t ?? (k === 'mahi' ? 'high' : 'plain')}`, k), mini = (k: Kind) => img(k === 'sardine' ? 's-sardine' : k === 'mahi' ? 's-high' : 's-plain', k);
/** 图鉴：四种鲨鱼、两种鲯鳅、内湾那条大金的 */
const DEX: { k: 'mahi' | 'mako'; t: Temper; big: boolean; n: string }[] = [...(['plain', 'double', 'feint', 'dive'] as const).map((t) => ({ k: 'mako' as const, t, big: false, n: NICK[t] })), ...(['high', 'skip'] as const).map((t) => ({ k: 'mahi' as const, t, big: false, n: NICK[t] })), { k: 'mahi', t: 'high', big: true, n: '大金' }];
const met = (T: Tally, q: (typeof DEX)[number]) => (q.big ? T.bestMahi > 1.9 : !!T.tempers[q.t]);
/** 边上的小圆标：红烟、小鱼、跃起的黄鱼、鲨鳍。hook 是钩上那条专用的，大一号 */
type Mark = 'skiff' | Kind | 'hook';
const MARKS: Mark[] = ['sardine', 'mahi', 'mako', 'skiff', 'hook'];
const ICON: Record<Mark, string> = { hook: '', skiff: img('i-skiff'), sardine: img('i-school'), mahi: img('i-leap'), mako: img('i-fin') };
const SAY: Record<Mark, string> = { hook: '', skiff: '有人求救', sardine: '沙丁群', mahi: NAME.mahi, mako: '鲨鱼' };
/** 钩上那条在画面外时，圆标上写什么：落点、快收、冲过来了、要顶出来的地方 */
type Cue = 'far' | 'land' | 'belly' | 'charge' | 'rise';
const CUE: Record<Cue, string> = { far: '', land: '落点', belly: '快收', charge: '来了！', rise: '顶上来了' };
/** 头一回用出某招：名字，和刚才是怎么成的 */
const TRICK: Record<Trick, [string, string]> = { turn: ['擦身翻', '它冲得正直，从侧面一拽'], yank: ['硬拽上来', '趁它歇着，按住不放'], reel: ['一收一放', '把它遛得没了力气'], breach: ['引它跳空', '它顶上来，船早拐开了'], pillar: ['绕柱绊倒', '线绕着柱子一绷'], wave: ['借浪拔起', '船在天上，把它拎出水'], crash: ['骗它撞柱', '冲你冲过了头，撞石头上'], aircatch: ['凌空接住', '没等落水就进了船'], steal: ['大鱼吃小鱼', '钩上那条成了活饵'], hop: ['飞过浅礁', '浪把船送了过去'] };
const TRICKS = Object.keys(TRICK) as Trick[];
const HAUL: [number, string][] = [[30, '下鱼雨啦！'], [15, '好大一把！'], [8, '满满一兜'], [4, '不赖']];
/** 开始页：操作说明就写在真的摇杆和收线键旁边，只说两只手各管什么 */
export const howto = (k: 'key' | 'touch' | 'pad') => { const [l, r] = k === 'key' ? ['<b>WASD</b>开船', '<b>空格</b>按住收线'] : k === 'pad' ? ['<b>左摇杆</b>开船', '<b>A 键</b>按住收线'] : ['<b>左手</b>开船', '<b>右手</b>按住收线']; return `<p class="tip l">${l}</p><p class="tip r">${r}<small>松开放线</small></p>`; };
/** 量鱼的尺子：一格一分米，m 是整条尺多少米 */
const ruler = (m: number) => { let d = '', t = ''; const n = Math.floor(m * 10); for (let i = 1; i <= n; i++) { const x = ((i / 10 / m) * 340).toFixed(1); d += `M${x} 2v${i % 10 ? (i % 5 ? 8 : 12) : 19}`; if (i % 10 === 0) t += `<text x="${(+x - 5).toFixed(1)}" y="26">${i / 10}</text>`; } return `<svg viewBox="0 0 340 30" preserveAspectRatio="none" aria-hidden="true"><path d="${d}"/>${t}</svg>`; };
/** 滑过去：先快后慢，但一秒最多挪这么远，换边时也不跳 */
const slide = (a: number, b: number, k: number, dt: number, most = 750) => a + clamp((b - a) * (1 - Math.exp(-k * dt)), -most * dt, most * dt);
const V = new Vector3();
interface Box { x0: number; y0: number; x1: number; y1: number }
/** 从 a 直着到 b，穿不穿过这个框 */
const cross = (ax: number, ay: number, bx: number, by: number, x0: number, y0: number, x1: number, y1: number) => { let a = 0, b = 1; const dx = bx - ax || 1e-6, dy = by - ay || 1e-6, p = (x0 - ax) / dx, q = (x1 - ax) / dx, u = (y0 - ay) / dy, v = (y1 - ay) / dy; a = Math.max(a, Math.min(p, q), Math.min(u, v)); b = Math.min(b, Math.max(p, q), Math.max(u, v)); return a < b; };

interface Tag { e: HTMLElement; dot: HTMLElement; word: HTMLElement; /** 盯着哪一个，换了就先淡出再挪 */ id: number; next: number; x: number; y: number; a: number; tx: number; ty: number; ta: number; op: number; on: boolean; seen: number; /** 认得了：在画面里的远处就不再标，只标画面外的 */ hov: number; at: string; wx: number; wz: number; /** 占多大一圈 */ r: number; /** 从每个键的哪一边让开的 */ out: number[]; /** 要去的地方太远：先淡掉，到那边再出来 */ hop: boolean }
export class Hud {
  onStart: (() => void) | null = null; onSteady: ((v: boolean) => void) | null = null; onMute: ((v: boolean) => void) | null = null; onReset: (() => void) | null = null;
  /** 这三样由主程序接上：换画质、调音量、现在跑成什么样 */ onLook: ((v: Look) => void) | null = null; onVolume: ((music: number, fx: number) => void) | null = null; stat: (() => Stat) | null = null; private vim: HTMLElement; private vigor: HTMLElement; private thumb: HTMLElement; private vx = 0; private vy = -1; private vk = -1; private panel: Panel; private reel: Reel; private tick: HTMLElement; private far = -1;
  /** 画出来的那条主角：鼻尖、尾梢（世界坐标） */ lead: { of: unknown; nose: { x: number; y: number; z: number }; tail: { x: number; y: number; z: number } } | null = null; /** 竿上几个点（世界坐标） */ rod: readonly { x: number; y: number; z: number }[] = []; readonly guide: Guide; private on = false; private r: HTMLElement; private start: HTMLElement; private box: HTMLElement; private num: Record<Kind, HTMLElement>; private base: HTMLElement; private stick: HTMLElement; private knob: HTMLElement; private keys: HTMLElement; private key: HTMLElement; private say: HTMLElement; private words: HTMLElement; private card: HTMLElement; private tag: HTMLElement; private pop: HTMLElement; private fly: HTMLElement[] = [];
  private W = 1; private H = 1; private safe = { t: 0, r: 0, b: 0, l: 0 }; private zones: Box[] = []; private pad = 76; private rest: Box = { x0: 0, y0: 0, x1: 0, y1: 0 }; private rank = new Map<number, number>(); private cls = new Map<Element, string>(); private sty = new Map<Element, string>(); private px = 0; private py = 0; private cam!: PerspectiveCamera; private sea: (x: number, z: number) => number = () => 0; private bx = 0; private by = 0;
  private marks = {} as Record<Mark, Tag>; private pick = 9; private alive: number[] = []; private shown: Record<Kind, number> = { sardine: -1, mahi: -1, mako: -1 }; private stepT = 0; private boxT = 0; private time = 0; private spin = 0; private turnTo = 0; private len = 0; private fray = -1; private steerT = 0; private flyN = 0; private known = -1;
  private cardT = 0; private queue: { small: string; b: string; i: string; c: string }[] = []; private tagT = 0; private popT = 9; private popS = 1; private sayX = 0; private sayY = -1; private sayTo = 0; private sayFor: unknown = null; private sayW = 0; private sayH = 0; private obs: { x: number; y: number; r: number }[] = []; private popN = 0; private hx = 0; private hy = 0; private band: HTMLElement; private bandT = 0; private ring: HTMLElement; private disc: HTMLElement; private cue: Cue | '' = ''; private landMax = 1; private drawn = ''; private glow = false;
  constructor(root: HTMLElement, private input: Input) {
    const r = (this.r = el(root, 'div', 'hud')); dress(r); this.guide = new Guide(input);
    this.guide.see = (x, z) => this.to(x, this.sea(x, z) + 0.5, z) && this.px > 0 && this.px < this.W && this.py > 0 && this.py < this.H; this.band = el(r, 'div', 'band');
    for (const k of MARKS) { const e = el(r, 'div', '', `<s></s>${k === 'hook' ? '<u></u>' : ''}<i>${ICON[k]}</i><b>${SAY[k]}</b>`); e.className = `mark ${k}`; this.marks[k] = { e, dot: e.firstElementChild as HTMLElement, word: e.lastElementChild as HTMLElement, id: -1, next: -1, x: 0, y: 0, a: 0, tx: 0, ty: 0, ta: 0, op: 0, on: false, seen: 0, hov: 0, at: '', wx: 0, wz: 0, r: 37, out: [], hop: false }; } this.ring = this.marks.hook.e.querySelector('u')!; this.disc = this.marks.hook.e.querySelector('i')!;
    this.pop = el(r, 'div', 'pop', '<b></b><i></i>'); this.box = el(r, 'div', 'box', (['sardine', 'mahi', 'mako'] as Kind[]).map((k) => `<div class="${k}">${mini(k)}<b>0</b><small>${k === 'sardine' ? '活饵' : k === 'mako' ? '鲨鱼' : NAME[k]}</small></div>`).join('')); const nb = this.box.querySelectorAll('b'); this.num = { sardine: nb[0]!, mahi: nb[1]!, mako: nb[2]! };
    this.base = el(r, 'div', 'base', '<b>开船</b><i></i>'); this.base.className = 'demo'; this.stick = el(r, 'div', 'stick', '<u></u><i></i>'); this.knob = this.stick.lastElementChild as HTMLElement; this.keys = el(r, 'div', 'keys', '<kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd><b>开船</b>');
    this.reel = new Reel(r); this.key = this.reel.e; this.key.className = 'demo'; this.tick = el(r, 'div', 'left', '<b>0</b> 米'); this.vim = el(r, 'div', 'vim', '<i></i>'); this.vigor = this.vim.firstElementChild as HTMLElement; this.thumb = el(r, 'div', 'thumb', img('i-thumb'));
    this.card = el(r, 'div', 'card'); this.tag = el(r, 'div', 'tag'); this.say = el(r, 'div', 'say', '<b></b><i></i>'); this.words = this.say.firstElementChild as HTMLElement; for (let i = 0; i < 10; i++) { const e = el(r, 'div', '', mini('sardine')); e.className = 'fly'; this.fly.push(e); }
    this.panel = new Panel(r, this, true); this.start = el(r, 'div', 'start'); r.classList.add('idle'); this.kind(); input.onKind = () => this.kind(); const size = () => this.size(); size(); addEventListener('resize', size); new ResizeObserver(size).observe(r);
  }
  /** 设置开着：主程序让海面停住 */
  get paused() { return this.on && this.panel.open; }
  settings(o: Set0) { this.panel.settings(o); }
  /** 换了家伙，提示跟着换 */
  private kind() {
    const k = this.input.kind, c = this.r.classList; for (const q of ['touch', 'key', 'pad']) c.toggle(q, q === k); this.reel.hint(k === 'pad' ? 'A' : '空格');
    if (!this.on) this.start.innerHTML = `${logo()}${howto(k)}<p class="go"><b>出海</b></p>`; this.size();
  }
  private size() { const r = this.r, c = getComputedStyle(r), n = (k: string) => parseFloat(c.getPropertyValue(k)) || 0; this.W = r.clientWidth || innerWidth; this.H = r.clientHeight || innerHeight; this.safe = { t: n('padding-top'), r: n('padding-right'), b: n('padding-bottom'), l: n('padding-left') }; this.zones = [this.box, this.panel.gear, this.input.kind === 'key' ? this.keys : this.base, this.key].map((e) => { const q = e.getBoundingClientRect(); return { x0: q.left, y0: q.top, x1: q.right, y1: q.bottom }; }); this.rest = this.zones[2]!; this.pad = Math.max(60, (this.rest.x1 - this.rest.x0) / 2); let w = 0; for (const e of this.box.querySelectorAll('small')) w += Math.max(0, e.scrollWidth - e.offsetWidth); this.zones[0]!.x1 += w; /* 鱼箱带上名字时更宽，按宽的让 */ }
  begin() { if (this.on) return; this.on = true; this.set(this.base, ''); this.set(this.key, ''); this.start.classList.add('gone'); this.r.classList.remove('idle'); this.time = 0; setTimeout(() => { this.start.remove(); this.size(); }, 500); this.onStart?.(); }
  reset() { this.waved = -1; this.guide.reset(); this.cardT = this.tagT = this.bandT = 0; this.glow = false; this.popT = 9; this.set(this.pop, ''); this.css(this.pop, 'opacity', '0'); this.set(this.band, ''); this.sayFor = null; this.set(this.say, ''); this.queue.length = 0; this.rank.clear(); this.known = -1; this.shown = { sardine: -1, mahi: -1, mako: -1 }; this.time = this.steerT = 0; this.pick = 9; for (const k in this.marks) { const m = this.marks[k as Mark]; m.id = m.next = -1; m.op = m.seen = m.hov = 0; m.hop = false; } }

  // ───── 出了事 ─────
  event(e: SeaEvent, s: SeaState) {
    this.guide.event(e, s);
    switch (e.k) {
      case 'catch': {
        const T = s.tally, q = DEX.find((d) => (e.big ? d.big : d.t === e.temper && !d.big))!, first = T[e.kind as 'mahi'] === 1, fresh = !first && (e.big ? e.best : T.tempers[e.temper] === 1), n = first ? '头一条' : e.big ? '大家伙！' : fresh ? '新面孔' : e.best ? '新纪录' : '', got = DEX.filter((d) => met(T, d)).length; // 头一回见着的脾气：背后放光，报一声图鉴凑了几种
        const m = Math.max(2.1, e.len * 1.1), at = (e.len / m) * 92.8, pct = (v: number) => `${v.toFixed(1)}%`;
        this.card.innerHTML = `<u></u><u></u><div class="board"><div class="ruler">${ruler(m)}</div>${fish(e.kind, e.temper, e.big).replace('<img', `<img style="width:${pct(Math.max(38, at * 1.09))}"`)}<s style="left:${pct(3.6 + at)}"></s><b>${q.n}<small>${NAME[e.kind]}</small></b><i>${e.len.toFixed(2)}<small>米</small></i><q>${first || fresh ? `图鉴 ${got}/${DEX.length}` : `第 ${T[e.kind as 'mahi']} 条`}</q>${n ? `<em>${n}</em>` : ''}</div>`; this.card.dataset.k = e.big ? 'big' : e.temper; this.glow = first || fresh; this.cardT = this.glow ? 4.4 : 3.2; this.boxT = 3; this.anim(this.num[e.kind].parentElement!, 'hit'); break;
      }
      case 'scoop': { this.popN = e.total; this.popT = 0; this.popS = 1; const b = this.pop.firstElementChild as HTMLElement; b.textContent = `×${e.total}`; (this.pop.lastElementChild as HTMLElement).textContent = ''; this.set(this.pop, `on ${e.total >= 30 ? 'c' : e.total >= 15 ? 'b' : e.total >= 8 ? 'a' : ''}`); b.animate([{ transform: 'scale(1.45) rotate(-7deg)' }, { transform: 'scale(1) rotate(-4deg)' }], { duration: 170, easing: 'cubic-bezier(.2,1.6,.4,1)' }); for (let i = 0; i < Math.min(e.n, 3); i++) this.launch(i); break; }
      case 'haul': { this.popS = e.n >= 15 ? 1.5 : 0.8; const w = HAUL.find((q) => e.n >= q[0]); this.popT = 0; if (w) { const i = this.pop.lastElementChild as HTMLElement; i.textContent = w[1]; i.animate([{ transform: 'translateX(-16px) scale(.5)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 240, easing: 'cubic-bezier(.2,1.5,.4,1)' }); } if (e.n >= 30) for (let i = 0; i < 10; i++) this.launch(i, true); break; }
      case 'trick': this.queue.push({ small: '新招', b: TRICK[e.id][0], i: TRICK[e.id][1], c: '' }); break;
      case 'freed': this.queue.push({ small: '救人', b: '拖出来了！', i: '水道跟着就通了', c: 'help' }); break;
      case 'nobait': this.boxT = 4; break;
      case 'frenzy': this.sweep('food'); break;
    }
  }
  /** 大浪、抢食：一条横签从顶上刷过去，底边跟着反着刷一道。一秒半就走，不挡海面 */
  private sweep(c: 'wave' | 'food') {
    this.band.innerHTML = `<div><u></u>${c === 'food' ? `<i>${fish('sardine')}${fish('sardine')}${fish('sardine')}${fish('mahi')}${fish('mako')}${fish('mako', 'double')}</i>` : ''}<b>${c === 'wave' ? '大浪来了' : '抢食！'}</b></div>`; this.cls.delete(this.band); this.band.className = ''; void this.band.offsetWidth; this.bandT = 1.75; this.set(this.band, `on ${c}`);
  }
  /** 捞上来的沙丁飞进左上角的鱼箱；rain 时从天上一齐掉下来 */
  private launch(i: number, rain = false) {
    const e = this.fly[this.flyN++ % this.fly.length]!, q = this.num.sardine.getBoundingClientRect(), W = this.W, x = this.bx + (i - 1) * 16, y = this.by - 10, tx = q.left - 22, ty = q.top + 8; if (rain) { const a = W * (0.06 + 0.095 * i), t = 620 + ((i * 7) % 5) * 90; e.animate([{ transform: `translate(${a}px,-60px) rotate(80deg)`, opacity: 1 }, { transform: `translate(${a + 20}px,${this.H * 0.5}px) rotate(110deg)`, opacity: 1, offset: 0.8 }, { transform: `translate(${a + 26}px,${this.H * 0.62}px) rotate(120deg)`, opacity: 0 }], { duration: t, delay: ((i * 3) % 7) * 60, easing: 'cubic-bezier(.4,0,.9,.6)' }); return; }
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
    this.rolling(s);
    this.cam = cam; this.sea = sea; this.time += rdt; const b = s.boat, on = this.on; this.to(b.x, Math.max(b.y, sea(b.x, b.z)) + 0.8, b.z); this.bx = this.px; this.by = this.py; this.guide.frame(s, rdt, on); if (!on) return;
    this.controls(s, rdt, i); this.breath(s, rdt, sea); this.boxes(s, rdt); this.marking(s, rdt, sea); this.bubble(s, rdt, sea);
    if (this.popT < 9) { this.popT += rdt; const k = clamp((this.popT - this.popS) / 0.25), x = clamp(this.bx + 74, 20, this.W - (this.popN >= 8 ? 250 : 150)), y = clamp(this.by - 66, 70 + this.safe.t, this.H - 60); this.css(this.pop, 'transform', `translate(${x.toFixed(0)}px,${(y - k * 26).toFixed(0)}px)`); this.css(this.pop, 'opacity', (1 - k).toFixed(2)); if (k >= 1) { this.popT = 9; this.set(this.pop, ''); } }
    if (this.bandT > 0 && (this.bandT -= rdt) <= 0) this.set(this.band, ''); if (this.cardT > 0) this.cardT -= rdt; this.set(this.card, `${this.cardT > 0 ? 'on' : ''}${this.glow ? ' new' : ''}`); if (this.tagT > 0) this.tagT -= rdt; if (this.tagT <= (this.queue.length ? 0.45 : 0) && this.queue.length) { const q = this.queue.shift()!; this.tag.innerHTML = `<small>${q.small}</small><b>${q.b}</b><i>${q.i}</i>`; this.cls.delete(this.tag); this.tag.className = ''; void this.tag.offsetWidth; this.tagT = 2; this.tag.dataset.c = q.c; } this.set(this.tag, this.tagT > 0.18 ? 'on' : '');
  }
  private controls(s: SeaState, rdt: number, i: SeaInput) {
    this.panel.tick(rdt);
    const k = this.input.stick, kind = this.input.kind, r = s.rope, push = Math.hypot(i.x, i.y); if (push > 0.3) this.steerT += rdt; const known = this.steerT > 5 && this.time > 8 ? ' known' : this.guide.lazy ? ' demo' : '', hint = this.guide.now?.id;
    // 摇杆：手指按哪儿就在哪儿出现；手柄推着时在底座上动
    if (kind === 'key') { const c = this.keys.children; this.set(c[0]!, i.y > 0.2 ? 'down' : ''); this.set(c[1]!, i.x < -0.2 ? 'down' : ''); this.set(c[2]!, i.y < -0.2 ? 'down' : ''); this.set(c[3]!, i.x > 0.2 ? 'down' : ''); this.set(this.keys, known.trim()); }
    else { this.set(this.base, (k ? 'off' : '') + known); this.set(this.stick, k ? 'on' : ''); if (k) { const R = this.input.reach, d = Math.hypot(k.dx, k.dy), m = d > R ? R / d : 1; this.css(this.stick, 'transform', `translate(${k.x.toFixed(0)}px,${k.y.toFixed(0)}px)`); this.css(this.knob, 'transform', `translate(${(k.dx * m).toFixed(0)}px,${(k.dy * m).toFixed(0)}px)`); this.css(this.stick.firstElementChild as HTMLElement, 'rotate', d > 8 ? `${((Math.atan2(k.dy, k.dx) * 180) / Math.PI).toFixed(0)}deg` : '0deg'); this.stick.firstElementChild!.classList.toggle('go', d > 8); } }
    // 收线键：盘子跟着绳子的长短转，绳子收不动它就不转
    const d = r.len - this.len; this.len = r.len; if (Math.abs(d) < 1.2) this.turnTo -= d * 0.62; this.spin = damp(this.spin, this.turnTo, 22, rdt); this.reel.turn(this.spin - 0.78);
    this.reel.load(r.tail === 'fish' ? s.tug.heat : r.tail === 'skiff' ? r.tension : 0); this.reel.left(1 - r.len / G.line.max); const out = r.tail === 'fish' ? Math.round(r.len) : -1; if (out !== this.far) { if (out >= 0) this.tick.firstElementChild!.textContent = String(out); if (out < 0 !== this.far < 0) this.set(this.tick, out < 0 ? '' : 'on'); this.far = out; }
    // 键上只有「收线」两个字，不告诉他该按还是该松。线太紧，键跟着线一起发抖；线太松，盘上的线松松地晃
    const g = s.tug, fight = r.tail === 'fish', f = fight && g.red ? Math.max(0.05, Math.round(r.fray * 20) / 20) : 0; if (f !== this.fray) { this.fray = f; this.key.style.setProperty('--f', String(f)); } const q = 1.2 * +(f > 0) + f * 6; this.css(this.key, 'translate', f ? `${(q * Math.sin(this.time * 61)).toFixed(1)}px ${(q * 0.7 * Math.sin(this.time * 47 + 1)).toFixed(1)}px` : '0px 0px');
    this.set(this.key, `${i.reel ? 'down' : ''}${fight && g.red ? ' snap' : fight && i.reel && g.heat > 0.68 ? ' fray' : ''}${fight && g.lax ? ' lax' : ''}${hint === 'mahi2' || hint === 'reel' ? ' nudge' : ''}`); this.set(this.thumb, this.guide.thumb ? `on ${this.guide.thumb}` : '');
  }
  /** 鱼身上头那道细细的体力条：耗光了它就翻肚皮。喘着的时候发亮 */
  private breath(s: SeaState, rdt: number, sea: (x: number, z: number) => number) {
    const f = s.hooked, live = !!f && f.mood === 'hooked' && f.deed !== 'lurk' && f.deed !== 'rise' && f.show > 0.5; let on = false;
    const d = this.lead; let x = 0, y = -1; if (live && d && d.of === f && this.to(d.nose.x, Math.max(d.nose.y, sea(d.nose.x, d.nose.z)), d.nose.z)) { x = this.px; y = this.py; if (this.to(d.tail.x, Math.max(d.tail.y, sea(d.tail.x, d.tail.z)), d.tail.z)) { x = (x + this.px) / 2; y = Math.min(y, this.py); } if (this.to((d.nose.x + d.tail.x) / 2, Math.max(sea(f.x, f.z), (d.nose.y + d.tail.y) / 2) + 0.3 * f.draw, (d.nose.z + d.tail.z) / 2)) y = Math.min(y, this.py); y -= 13; } // 悬在画出来的身子上头：它直起身来瞪你时也不压着脸
    if (f && y > 14 && y < this.H - 20 && x > 20 && x < this.W - 20) { on = true; if (this.vy < 0) { this.vx = x; this.vy = y; } this.vx = damp(this.vx, x, 14, rdt); this.vy = damp(this.vy, y, y < this.vy ? 40 : 12, rdt); /* 它一抬身，马上让开 */ this.css(this.vim, 'transform', `translate(${this.vx.toFixed(1)}px,${this.vy.toFixed(1)}px)`); const k = Math.round((1 - f.tired) * 50) / 50; if (k !== this.vk) { this.vk = k; this.vigor.style.transform = `scaleX(${k})`; } }
    if (!on) this.vy = -1; this.set(this.vim, on ? `on${!f!.surge ? ' rest' : ''}${f!.tired > 0.7 ? ' low' : ''}` : '');
  }
  /** 鱼箱：数字一个一个跳上去；刚开始、刚变过时带着名字 */
  private boxes(s: SeaState, rdt: number) {
    const w = this.shown; if ((this.stepT -= rdt) <= 0) for (const k of ['sardine', 'mahi', 'mako'] as Kind[]) { const v = k === 'sardine' ? s.baits : s.tally[k]; if (w[k] === v) continue; if (w[k] < 0 || v < w[k]) w[k] = v; else { w[k] += Math.max(1, Math.ceil((v - w[k]) / 8)); this.anim(this.num[k].parentElement!, 'up'); if (k !== 'sardine') this.boxT = 3; } this.num[k].textContent = String(w[k]); this.stepT = 0.07; this.num[k].parentElement!.classList.toggle('none', w[k] === 0 && k !== 'sardine'); }
    this.boxT -= rdt; const empty = s.baits <= 0 && s.rope.tail !== 'bait'; this.set(this.box, `${(this.time < 14 || this.boxT > 0 || empty) && this.tagT <= 0 ? 'named' : ''}${empty ? ' empty' : ''}`); let n = 0, g = 0; for (const k of TRICKS) if (s.tally.tricks[k]) n++; for (const q of DEX) if (met(s.tally, q)) g++;
    if (this.known !== n * 100 + g) { this.known = n * 100 + g; this.panel.skill.innerHTML = `<h3>${img('i-trick')}用过的招<b>${n}/${TRICKS.length}</b></h3>` + TRICKS.map((k) => (s.tally.tricks[k] ? `<span>${TRICK[k][0]}</span>` : '<span class="no">？？？</span>')).join(''); this.panel.dex.innerHTML = `<h3>${img('i-dex')}图鉴<b>${g}/${DEX.length}</b></h3>` + DEX.map((q) => { const v = met(s.tally, q); return `<figure class="${v ? '' : 'no'}"><div>${fish(q.k, q.t, q.big)}</div><figcaption>${v ? q.n : '？？？'}</figcaption></figure>`; }).join(''); }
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
  /** 钩上那条：它、它的落点、它要顶出来的地方，只要不在画面里就贴边指着，比别的都大。冲过来时变红，越近越大；翻了肚皮就闪金光 */
  private hooking(f: FishState, m: Tag, s: SeaState, small: number, sea: (x: number, z: number) => number): number {
    const b = s.boat, S = this.safe, air = f.mood === 'leap' || f.mood === 'flip', rise = f.mood === 'hooked' && f.deed === 'rise', spot = air || rise, cue: Cue = rise ? 'rise' : air ? 'land' : f.mood === 'belly' ? 'belly' : f.deed === 'charge' ? 'charge' : 'far'; m.wx = spot ? f.landX : f.x; m.wz = spot ? f.landZ : f.z; const d = Math.hypot(m.wx - b.x, m.wz - b.z);
    if (cue !== this.cue || (spot && f.landT > this.landMax)) { this.cue = cue; this.landMax = Math.max(0.3, f.landT); } const near = cue === 'charge' ? clamp(1 - (d - 5) / 16) : 0; m.r = small * (1.42 + 0.5 * near + (spot ? 0.35 : 0));
    const y = sea(m.wx, m.wz) + 0.4, front = this.to(m.wx, y, m.wz), x0 = this.px, y0 = this.py, off = front ? Math.max(-x0, x0 - this.W, -y0, y0 - this.H) : 1e9, was = m.on; if (off < (spot ? -26 : 12) - (was ? 18 : 0)) return 0;
    const e = m.r + 9, L = S.l + e, T = S.t + e, R = this.W - S.r - e, B = this.H - S.b - e; this.edge(m, b, y, L, T, R, B); this.dodge(m, L, T, R, B); m.ta = front ? Math.atan2(y0 - m.ty, x0 - m.tx) : Math.atan2(m.ty - this.by, m.tx - this.bx);
    const k = spot ? clamp(f.landT / this.landMax) : 0, id = `${f.kind}${f.temper}${f.big}`; if (this.drawn !== id) { this.drawn = id; this.disc.innerHTML = fish(f.kind, f.temper, f.big); } this.css(this.ring, 'scale', (1 + 0.75 * k).toFixed(3)); this.css(this.disc, 'scale', (1 + 0.36 * near).toFixed(2)); const w = CUE[cue]; if (m.word.textContent !== w) m.word.textContent = w; return 1;
  }
  /** 离得近又在画面里的就淡掉，出了画面的贴边指着 */
  private marking(s: SeaState, rdt: number, sea: (x: number, z: number) => number) {
    const b = s.boat, M = this.marks, hot = s.hooked?.kind === 'mako', far = (x: number, z: number) => Math.hypot(x - b.x, z - b.z);
    if ((this.pick += rdt) > 0.25) { // 挑最近的一个：新的要近出一截才换，免得来回跳
      this.pick = 0; s.schools.forEach((c, i) => { let n = 0; for (let j = 0; j < c.n; j++) n += c.on[j]!; this.alive[i] = n; }); const open = s.tally.freed, best = (k: Kind, list: { id: number; d: number }[]) => { const m = M[k]; let id = -1, d = 1e9; for (const q of list) { const e = q.d - (q.id === m.next ? 9 : 0); if (e < d) { d = e; id = q.id; } } m.next = id; };
      best('sardine', s.hooked ? [] : s.schools.filter((c, i) => this.alive[i]! > 5 && (!c.bay || open || far(c.cx, c.cz) < 30)).map((c) => ({ id: c.id, d: far(c.cx, c.cz) }))); for (const k of ['mahi', 'mako'] as const) best(k, hot || (k === 'mahi' && s.hooked) ? [] : s.fish.filter((f) => f.kind === k && f.mood !== 'gone' && f.show > 0.3 && f !== s.hooked && (!f.big || open || far(f.x, f.z) < 30)).map((f) => ({ id: f.id, d: far(f.x, f.z) }))); M.skiff.next = s.skiff.mood === 'stuck' && s.rope.tail !== 'skiff' && !s.hooked ? 0 : -1;
    }
    M.hook.next = s.hooked ? s.hooked.id : -1; const W = this.W, H = this.H, S = this.safe, small = Math.min(W, H) < 500 ? 31 : 37, L = S.l + small, R = W - S.r - small, T = S.t + small, B = H - S.b - small, k0 = this.input.kind === 'key' ? null : this.input.stick; const card = this.zones[4]; if (this.cardT > 0 !== !!card) { if (card) this.zones.pop(); else { const c = this.card; this.zones.push({ x0: c.offsetLeft - 16, y0: c.offsetTop, x1: c.offsetLeft + c.offsetWidth, y1: c.offsetTop + c.offsetHeight }); } } this.zones[2] = k0 ? { x0: k0.x - this.pad, y0: k0.y - this.pad, x1: k0.x + this.pad, y1: k0.y + this.pad } : this.rest;
    for (const k of MARKS) {
      const m = M[k]; if (k !== 'hook') m.r = small; if (m.id !== m.next && m.op < 0.03) { m.id = m.next; m.at = ''; } let want = 0;
      if (k === 'hook') want = s.hooked && m.id === m.next ? this.hooking(s.hooked, m, s, small, sea) : 0;
      else if (m.id === m.next && m.id >= 0) {
        const c = k === 'sardine' ? s.schools.find((q) => q.id === m.id) : null, f = k === 'mahi' || k === 'mako' ? s.fish.find((q) => q.id === m.id) : null; if (c) { m.wx = c.cx; m.wz = c.cz; } else if (f) { m.wx = f.x; m.wz = f.z; } else { m.wx = s.skiff.x; m.wz = s.skiff.z; }
        const d = far(m.wx, m.wz), y = sea(m.wx, m.wz) + (k === 'skiff' ? 3 : 0.8), front = this.to(m.wx, y, m.wz), off = front ? Math.max(-this.px, this.px - W, this.py - H) : 1e9, see = off < (k === 'sardine' ? 110 : k === 'skiff' ? 70 : 25); // 鱼群有一半露在画面里也算看得见
        if (see) { m.tx = clamp(this.px, L, R); m.ty = clamp(this.py - small - 6, T, B); m.ta = Math.PI / 2; want = m.hov < 9 ? clamp((d - 52) / 8) : 0; if (want > 0) m.hov += rdt; if (this.px < L || this.px > R) m.ta = this.px < L ? 2.4 : 0.74; }
        else { this.edge(m, b, y, L, T, R, B); m.ta = Math.atan2(m.ty - this.by, m.tx - this.bx); want = clamp((d - 14) / 6); }
        this.dodge(m, L, T, R, B);
      }
      m.on = want > 0.02;
    }
    // 两个挨得太近就各让一步。谁在前谁在后记住了，差出大半个标才换；换的时候一个先淡掉再出来，不从对方身上穿过去
    for (let it = 0; it < 2; it++) for (let i = 0; i < MARKS.length; i++) for (let j = i + 1; j < MARKS.length; j++) {
      const p = M[MARKS[i]!], q = M[MARKS[j]!], key = i * 8 + j; if (!p.on || !q.on) { this.rank.delete(key); continue; } const dx = q.tx - p.tx, dy = q.ty - p.ty, a = dx > 0 ? p : q, c = dx > 0 ? q : p, side = (m: Tag) => m.tx < L + 4 || m.tx > R - 4, v = side(p) && side(q) && p.ty > H * 0.2, wide = !v && Math.abs(dy) < small && (/^r n/.test(a.at) || /^l n/.test(c.at)), g = (p.r + q.r) * 1.05 + (wide ? small * 2 : 0); /* 带着名字的，连名字一起让开 */ if (Math.hypot(dx, dy) >= g) { if (!it) this.rank.delete(key); continue; }
      const raw = v ? dy : dx, base = v ? 2 : 1; let o = this.rank.get(key) ?? 0; if (Math.abs(o) !== base) o = raw < 0 ? -base : base; else if (!it && raw * o < 0 && Math.abs(raw) > small * 0.75) { o = -o; p.hop = true; } this.rank.set(key, o); const n = Math.sign(o), hook = MARKS[j] === 'hook', lo = v ? T : L, hi = v ? B : R; let e = g - raw * n; if (e <= 0) continue;
      const put = (m: Tag, by: number) => { const c = v ? m.ty : m.tx, z = clamp(c + by, lo, hi); if (v) m.ty = z; else m.tx = z; return Math.abs(z - c); }; e -= put(p, -n * (hook ? e : e / 2)); if (!hook) e -= put(q, n * e); if (e > 1) put(p, -n * e); this.dodge(p, L, T, R, B); if (!hook) this.dodge(q, L, T, R, B);
    }
    for (const k of MARKS) {
      const m = M[k], big = k === 'hook', same = m.on && m.id === m.next; if (m.op < 0.03 && same) { m.x = m.tx; m.y = m.ty; m.a = m.ta; m.hop = false; } else if (m.op > 0.3 && Math.hypot(m.tx - m.x, m.ty - m.y) > (big ? 420 : 300)) m.hop = true; /* 要横穿整个屏幕：先淡掉，到那边再出来 */
      const to = same && !m.hop && (big || this.cardT <= 0) /* 收获牌挂着：别的圆标先让开，不挤成一堆 */ ? (big ? 1 : 0.95) : 0; m.op = damp(m.op, to, big ? 16 : m.hop ? 12 : to ? 5 : 7, rdt); if (m.op < 0.02) { m.op = 0; this.css(m.e, 'opacity', '0'); continue; } if (m.on) m.seen += rdt;
      this.way(m, L, T, R, B); const fast = big ? 1500 : 750; m.x = slide(m.x, this.px, big ? 14 : 9, rdt, fast); m.y = slide(m.y, this.py, big ? 14 : 9, rdt, fast); m.a = dampAngle(m.a, m.ta, 10, rdt); this.css(m.e, 'opacity', m.op.toFixed(2)); this.css(m.e, 'transform', `translate(${m.x.toFixed(1)}px,${m.y.toFixed(1)}px)`); this.css(m.dot, 'rotate', `${((m.a * 180) / Math.PI).toFixed(0)}deg`);
      const said = this.guide.now?.id ?? '', at = (m.x > W * 0.6 ? 'l' : 'r') + (big ? ` n ${this.cue}` : m.seen < 7 ? ' n' : '') + ((k === 'sardine' && s.baits <= 0 && s.rope.tail !== 'bait') || (k === 'mahi' && said.startsWith('mahi')) || (k === 'mako' && said.startsWith('mako')) ? ' want' : ''); if (at !== m.at) { m.at = at; m.e.className = `mark ${k} ${at}`; }
    }
  }
  /** 气泡跟着说话那人的头。上头、左边、右边挑一处，不压着鱼和饵 */
  private bubble(s: SeaState, rdt: number, sea: (x: number, z: number) => number) {
    const n = this.guide.now, e = this.say; if (!n) { if (this.sayFor) { this.sayFor = null; this.set(e, ''); } return; }
    const b = s.boat, k = s.skiff, sk = n.skiff; if (sk) { if (!this.to(k.x, sea(k.x, k.z) + 2.6, k.z)) { this.px = this.W / 2; this.py = this.H; } const m = this.marks.skiff; if (this.px < 0 || this.px > this.W || this.py < 0 || this.py > this.H) { this.px = m.op > 0.3 ? m.x : clamp(this.px, 30, this.W - 30); this.py = m.op > 0.3 ? m.y - 18 : clamp(this.py, 80, this.H - 30); } } /* 人在画面外，就从边上那个圆标里喊 */ else this.to(b.x, Math.max(b.y, sea(b.x, b.z)) + 2.6, b.z); const hx = this.px, hy = this.py; const fresh = this.sayFor !== n; if (!fresh && Math.hypot(hx - this.hx, hy - this.hy) > 24) { this.sayX += this.hx - hx; this.sayY += this.hy - hy; } /* 换了个地方喊话：气泡留在原处慢慢挪过去 */ this.hx = hx; this.hy = hy; if (fresh) { this.sayFor = n; this.words.textContent = n.text; this.cls.delete(e); e.className = ''; this.sayW = e.offsetWidth; this.sayH = e.offsetHeight; }
    const w = this.sayW / 2, h = this.sayH / 2, W = this.W, H = this.H, S = this.safe, up = s.held && !sk ? 74 : 20, rain = !sk && (this.popT < 1.5 || s.schools.some((c) => c.spread > 0 && c.ball > 0.3 && Math.hypot(c.cx - b.x, c.cz - b.z) < 8)), room = w + (rain ? 120 : 46); let best = 1e9, bx = 0, by = 0, pick = 0; const obs = this.obs; obs.length = 0; const add = (x: number, y: number, z: number, r: number) => { if (this.to(x, sea(x, z) + y, z)) obs.push({ x: this.px, y: this.py, r }); }; for (const f of s.fish) if (f === s.hooked || f.mood === 'keen' || f.mood === 'strike') add(f.x, Math.max(0, f.y), f.z, 60); if (s.rope.tail === 'bait') add(s.bait.x, 0, s.bait.z, 24); for (const q of this.rod) if (this.to(q.x, q.y, q.z)) obs.push({ x: this.px, y: this.py, r: 34 }); /* 竿弯了几成是最要紧的，气泡让开它 */ if (this.cardT > 0) { const c = this.card; obs.push({ x: c.offsetLeft + c.offsetWidth / 2, y: c.offsetTop + c.offsetHeight * 0.6, r: c.offsetWidth * 0.62 }); } /* 沙丁正往船里蹦、手指按着摇杆、落点圈，都别盖住 */ if (rain) obs.push({ x: hx, y: hy + 10, r: 105 }); const kk = this.input.stick, hf = s.hooked; if (kk) obs.push({ x: kk.x, y: kk.y, r: 70 }); if (hf && (hf.mood === 'leap' || hf.mood === 'flip' || hf.deed === 'rise')) add(hf.landX, 0, hf.landZ, 60); if (this.marks.hook.op > 0.2) obs.push({ x: this.marks.hook.x, y: this.marks.hook.y, r: 50 });
    const fishX = hf && this.to(hf.x, 0, hf.z) ? this.px : hx;
    const at: [number, number][] = [[0, -h - up], [-room, -h * 0.4 - 6], [room, -h * 0.4 - 6], [-room * 0.8, -h - up - 24], [room * 0.8, -h - up - 24]]; at.forEach(([ox, oy], i) => { const x = clamp(hx + ox, S.l + w + 10, W - S.r - w - 10), y = clamp(hy + oy, S.t + h + 62, H - S.b - h - 10); let c = i * 9 + (i === this.sayTo && !fresh ? -40 : 0) + (hf && !sk && ox * (fishX - hx) > 0 ? 60 : 0) /* 竿总指着鱼：气泡站到另一边去 */ + Math.hypot(x - hx - ox, y - hy - oy) * 1.2 + (Math.abs(x - hx) < w + 14 && y + h > hy - 8 ? 160 : 0); for (const o of obs) { const g = Math.hypot(Math.max(0, Math.abs(x - o.x) - w), Math.max(0, Math.abs(y - o.y) - h)) - o.r; if (g < 0) c -= g * 2.4; } if (c < best) { best = c; bx = x; by = y; pick = i; } }); this.sayTo = pick;
    if (fresh) { this.sayX = bx - hx; this.sayY = by - hy; } const block = this.rod.some((q) => this.to(q.x, q.y, q.z) && Math.abs(this.px - hx - this.sayX) < w + 8 && Math.abs(this.py - hy - this.sayY) < h + 8), go = block ? 18 : 7; /* 竿扫进气泡里了：立刻变淡、快快让开 */ this.sayX = slide(this.sayX, bx - hx, go, rdt); this.sayY = slide(this.sayY, by - hy, go, rdt); this.css(e, 'transform', `translate(${(hx + this.sayX - w).toFixed(1)}px,${(hy + this.sayY - h).toFixed(1)}px)`);
    // 小尾巴指着他的头
    const tail = e.lastElementChild as HTMLElement, a = Math.atan2(-this.sayY, -this.sayX), kx = Math.abs(this.sayX) / w, ky = Math.abs(this.sayY) / h, side = kx > ky, tx = side ? -Math.sign(this.sayX) * w : clamp(-this.sayX, -w + 20, w - 20), ty = side ? clamp(-this.sayY, -h + 14, h - 14) : -Math.sign(this.sayY) * h; this.css(tail, 'transform', `translate(${tx.toFixed(0)}px,${ty.toFixed(0)}px) rotate(${((a * 180) / Math.PI).toFixed(0)}deg)`); this.set(e, `on${block ? ' dim' : ''}${sk ? ' skiff' : ''}${n.p >= 3 ? ' now' : ''}${n.t > n.life - 0.18 ? ' out' : ''}`);
  }
}
