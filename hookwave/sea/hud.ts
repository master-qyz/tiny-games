// 界面：摇杆、收线键、鱼箱、画面边上的小圆标、船长的几句话、收获小卡、设置。没有口令横幅，也不告诉他该往哪推。
import { Vector3, type PerspectiveCamera } from 'three';
import { clamp, damp, dampAngle } from '../src/core/math';
import type { FishState, Kind, SeaEvent, SeaInput, SeaState, Tally, Temper, Trick } from './api';
import { Guide } from './guide';
import type { Input } from './input';
import { uv } from './map';
import { LOOKS, LOOK_NAME, type Look } from './look';
import { line as readout, type Stat } from './pace';
import { NAME, NICK } from './spec';

export const el = <T extends HTMLElement>(root: HTMLElement, tag: string, id: string, html = ''): T => { const e = document.createElement(tag) as T; if (id) e.id = id; e.innerHTML = html; root.append(e); return e; };
export const svg = (box: string, body: string, c = '') => `<svg viewBox="${box}"${c ? ` class="${c}"` : ''} aria-hidden="true">${body}</svg>`;
/** 三种鱼的剪影，头都朝右。沙丁瘦长；鲯鳅前额高、背鳍一条到底；鲨鱼尖吻、三角背鳍、月牙尾 */
const BODY: Record<Kind, string> = {
  sardine: '<path class="o" fill="#4fb0ff" d="M11 20-3 9q4 11 0 22L11 21C22 32 44 32 60 21q1.5-1 0-2C44 8 22 9 11 20Z"/><path fill="#ffb3d6" d="M12 21c12 9 32 9 47 0-14 2-34 2-47 0Z"/><path fill="none" stroke="#dff4ff" stroke-width="2.2" stroke-linecap="round" d="M20 19.500h24"/><circle cx="53" cy="18.5" r="2.3" fill="#071427"/>',
  mahi: '<path class="o" fill="#3d63ff" d="M14 20C22 4 42-1 55 7L50 13 20 23Z"/><path class="o" fill="#3d63ff" d="M10 21-5 6q6 15 0 32L10 23Z"/><path class="o" fill="#ffd23f" d="M6 22C20 14 36 7 48 7c10 0 15 6 14 15-1 8-9 12-20 11C28 32 16 27 6 22Z"/><path fill="#3fe0a8" d="M12 21C24 14 38 9 48 9c5 0 9 2 11 6-14-2-32 1-47 6Z"/><g fill="#1b7bff"><circle cx="30" cy="22" r="1.5"/><circle cx="37" cy="25" r="1.5"/><circle cx="42" cy="20" r="1.5"/><circle cx="24" cy="24" r="1.2"/></g><circle cx="54" cy="19" r="2.5" fill="#071427"/>',
  mako: '<path class="o" fill="#ff4d5e" d="M7 21-6 3q8 9 9 18-2 7-8 15Z"/><path class="o" fill="#ff4d5e" d="M28 13 32-2q7 6 10 15Z"/><path class="o" fill="#ff4d5e" d="M35 26 25 39q11-3 19-12Z"/><path class="o" fill="#ff5f5a" d="M4 21C16 13 34 9 48 13q8 2 17 8-9 6-19 7C32 30 15 26 4 21Z"/><path fill="#ffe3da" d="M14 23.500c14 3 34 2 48-2.500q-8 5-17 6-16 1-31-3.500Z"/><path fill="none" stroke="#a81c44" stroke-width="1.6" stroke-linecap="round" d="M42 17v6M45.5 17v6"/><circle cx="54" cy="18" r="2" fill="#071427"/>',
};
/** 各种脾气的颜色和花纹，跟海里那条对得上：[鳍, 身子, 肚皮（鲯鳅是脊背）, 身上的花纹] */
const line = (c: string, w: number, d: string) => `<path fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" d="${d}"/>`, dots = (c: string, p: [number, number, number][]) => `<g fill="${c}">${p.map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}"/>`).join('')}</g>`;
const DYE: Partial<Record<Temper | 'big', [string, string, string, string]>> = {
  double: ['#9a2bff', '#ff2fa6', '#ffc4ea', line('#35f4ff', 2, 'M13 19.500C24 14.500 38 13 49 16M16 23C28 19.500 40 19 57 21')], feint: ['#2a1420', '#ffdc2e', '#fffbdc', line('#20101a', 2.7, 'M15 17.500l3 5.500M22 15l3.500 7.500M29.500 13.500l3.500 8M37 13l3 7.500')], dive: ['#3a2ac0', '#4a36b8', '#5fc9cf', dots('#49ffb8', [[14, 20, 1.5], [20, 18, 1.9], [26, 21, 1.6], [27, 15.5, 1.5], [33, 18.5, 2], [39, 15, 1.6], [40, 21, 1.6]])],
  skip: ['#c02bf0', '#b4ff2a', '#9a2bff', line('#a21ff0', 4.4, 'M21 17q3 5 .5 10M31 12.500q4 8.500 1 17.500M41 9.500q5 11 1 22')], big: ['#ff8a1f', '#ffc21f', '#fff0a0', dots('#ff7a1f', [[30, 22, 1.8], [37, 25, 1.8], [43, 20, 1.8], [23, 23, 1.5]])],
};
const dye = (k: Kind, t?: Temper, big = false) => { let b = BODY[k]; const c = big ? DYE.big : t && DYE[t]; if (!c) return b; const eye = b.lastIndexOf('<circle'); b = b.slice(0, eye) + (k === 'mahi' ? '' : c[3]) + b.slice(eye); if (k === 'mako') return b.replaceAll('#ff4d5e', c[0]).replaceAll('#ff5f5a', c[1]).replaceAll('#ffe3da', c[2]).replaceAll('#a81c44', '#071427'); return b.replace(/<g fill="#1b7bff">.*?<\/g>/, c[3]).replaceAll('#3d63ff', c[0]).replaceAll('#ffd23f', c[1]).replaceAll('#3fe0a8', c[2]); };
const FISHBOX = '-9 -5 78 48', fish = (k: Kind, t?: Temper, big = false) => svg(FISHBOX, dye(k, t, big), k);
/** 图鉴：四种鲨鱼、两种鲯鳅、内湾那条大金的 */
const DEX: { k: 'mahi' | 'mako'; t: Temper; big: boolean; n: string }[] = [...(['plain', 'double', 'feint', 'dive'] as const).map((t) => ({ k: 'mako' as const, t, big: false, n: NICK[t] })), ...(['high', 'skip'] as const).map((t) => ({ k: 'mahi' as const, t, big: false, n: NICK[t] })), { k: 'mahi', t: 'high', big: true, n: '大金' }];
const met = (T: Tally, q: (typeof DEX)[number]) => (q.big ? T.bestMahi > 1.9 : !!T.tempers[q.t]);
/** 边上的小圆标：红烟、小鱼、跃起的黄鱼、鲨鳍。hook 是钩上那条专用的，大一号 */
type Mark = 'skiff' | Kind | 'hook';
const MARKS: Mark[] = ['sardine', 'mahi', 'mako', 'skiff', 'hook'];
const ICON: Record<Mark, string> = {
  hook: '', skiff: svg('0 0 40 40', '<g fill="#ff3d5e"><circle cx="13" cy="24" r="5.5"/><circle cx="19" cy="16.5" r="7"/><circle cx="28" cy="10" r="8"/></g><path d="M5 31h24l-4 6H9Z" fill="#fff"/><path d="M12 31V21" stroke="#fff" stroke-width="2.6" stroke-linecap="round"/>'),
  sardine: svg('0 0 40 40', `<svg x="1" y="3" width="25" height="16" viewBox="${FISHBOX}">${BODY.sardine}</svg><svg x="13" y="13" width="26" height="16" viewBox="${FISHBOX}">${BODY.sardine}</svg><svg x="2" y="22" width="25" height="16" viewBox="${FISHBOX}">${BODY.sardine}</svg>`),
  mahi: svg('0 0 40 40', `<g transform="rotate(-32 20 20)"><svg x="0" y="7" width="39" height="25" viewBox="${FISHBOX}">${BODY.mahi}</svg></g><path d="M5 36q4-4 8 0t8 0 8 0" fill="none" stroke="#fff" stroke-width="2.6" stroke-linecap="round"/>`),
  mako: svg('0 0 40 40', '<path d="M7 29C12 16 20 7 31 4c-3 9-2 17 3 25Z" fill="#ff4d5e"/><path d="M12 27C17 17 22 11 28 8" fill="none" stroke="#ffb0a8" stroke-width="2" stroke-linecap="round"/><path d="M3 33q4.25-4.5 8.5 0t8.5 0 8.5 0 8.5 0" fill="none" stroke="#fff" stroke-width="2.8" stroke-linecap="round"/>'),
};
const SAY: Record<Mark, string> = { hook: '', skiff: '有人求救', sardine: '沙丁群', mahi: NAME.mahi, mako: '鲨鱼' };
/** 钩上那条在画面外时，圆标上写什么：落点、快收、冲过来了、要顶出来的地方 */
type Cue = 'far' | 'land' | 'belly' | 'charge' | 'rise';
const CUE: Record<Cue, string> = { far: '', land: '落点', belly: '快收', charge: '来了！', rise: '顶上来了' };
/** 头一回用出某招：名字，和刚才是怎么成的 */
const TRICK: Record<Trick, [string, string]> = { turn: ['擦身翻', '它冲得正直，从侧面一拽'], yank: ['硬拽上来', '趁它歇着，按住不放'], reel: ['一收一放', '把它遛到了船边'], breach: ['引它跳空', '它顶上来，船早拐开了'], pillar: ['绕柱绊倒', '绳子绕着柱子一绷'], wave: ['借浪拔起', '船在天上，把它拎出水'], crash: ['骗它撞柱', '冲你冲过了头，撞石头上'], aircatch: ['凌空接住', '没等落水就进了船'], steal: ['大鱼吃小鱼', '钩上那条成了活饵'], hop: ['飞过浅礁', '浪把船送了过去'] };
const TRICKS = Object.keys(TRICK) as Trick[];
const HAUL: [number, string][] = [[30, '下鱼雨啦！'], [15, '好大一把！'], [8, '满满一兜'], [4, '不赖']];
/** 收线键就是一个卷线轮：外圈是绳子吃了多大劲，中间那盘跟着绳子转，线放出去越多，盘上剩的越薄 */
export const WHEEL = svg('0 0 160 160', '<circle class="plate" cx="80" cy="80" r="73"/><circle class="pull" cx="80" cy="80" r="73" pathLength="100"/>') + `<i>${svg('0 0 160 160', '<circle class="line" cx="80" cy="80" r="46"/><g class="holes"><circle cx="80" cy="25" r="6.5"/><circle cx="132.3" cy="63" r="6.5"/><circle cx="112.3" cy="124.5" r="6.5"/><circle cx="47.7" cy="124.5" r="6.5"/><circle cx="27.7" cy="63" r="6.5"/></g><path class="crank" d="M80 80 112 35"/><circle class="knob" cx="112" cy="35" r="12"/>')}</i>` + `<div class="cue in">${svg('0 0 260 260', '<path d="M254.0 130.0A124 124 0 0 1 219.5 193.9L187.4 196.7A104 104 0 0 0 237.5 140.8ZM192.0 237.4A124 124 0 0 1 119.4 239.5L101.0 213.1A104 104 0 0 0 174.4 228.5ZM68.0 237.4A124 124 0 0 1 29.9 175.6L43.5 146.4A104 104 0 0 0 66.9 217.7ZM6.0 130.0A124 124 0 0 1 40.5 66.1L72.6 63.3A104 104 0 0 0 22.5 119.2ZM68.0 22.6A124 124 0 0 1 140.6 20.5L159.0 46.9A104 104 0 0 0 85.6 31.5ZM192.0 22.6A124 124 0 0 1 230.1 84.4L216.5 113.6A104 104 0 0 0 193.1 42.3Z"/>')}</div><div class="cue out">${svg('0 0 260 260', '<path fill-rule="evenodd" d="M219.0 130.0L239.8 151.9L212.2 164.1L234.8 200.0L192.9 192.9L192.2 223.1L164.1 212.2L154.6 253.6L130.0 219.0L108.1 239.8L95.9 212.2L60.0 234.8L67.1 192.9L36.9 192.2L47.8 164.1L6.4 154.6L41.0 130.0L20.2 108.1L47.8 95.9L25.2 60.0L67.1 67.1L67.8 36.9L95.9 47.8L105.4 6.4L130.0 41.0L151.9 20.2L164.1 47.8L200.0 25.2L192.9 67.1L223.1 67.8L212.2 95.9L253.6 105.4ZM216 130A86 86 0 1 0 44 130A86 86 0 1 0 216 130Z"/>')}</div>` + '<b>收线</b><em></em>'; // 该收：六片金浪往里卷；该松：一圈红刺往外炸
export const GEAR = svg('0 0 24 24', '<path fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round" d="M10.3 2.800h3.400l.6 2.6 1.9 1.1 2.6-.8 1.7 3-2 1.800v2.200l2 1.8-1.7 3-2.6-.8-1.9 1.1-.6 2.600h-3.400l-.6-2.6-1.9-1.1-2.6.8-1.7-3 2-1.800v-2.200l-2-1.8 1.7-3 2.6.8 1.9-1.100Z"/><circle cx="12" cy="11.6" r="3" fill="none" stroke="currentColor" stroke-width="2.2"/>');
/** 开始页上画的两样操作 */
const BOAT = '<g class="boat"><path d="M0-17C8-9 9 4 7 15H-7C-9 4-8-9 0-17Z" fill="#fff" stroke="#071427" stroke-width="3"/><path d="M0-8C4-4 4 4 3 9H-3C-4 4-4-4 0-8Z" fill="#ff3d8b"/></g>';
const HAND = '<path d="M-7 6V-17a7 7 0 0 1 14 0V-4l4-1c6-1 13 1 14 8l1 9c0 12-8 19-19 19h-4c-8 0-12-4-16-11l-9-14c-3-6 4-11 9-7Z" fill="#fff" stroke="#071427" stroke-width="4" stroke-linejoin="round"/>';
const STICK = `<circle cx="64" cy="66" r="44" fill="rgba(7,20,39,.5)" stroke="#fff" stroke-width="4"/><g class="thumb"><circle cx="64" cy="66" r="20" fill="#35f0ff" stroke="#071427" stroke-width="4"/><g transform="translate(66 78) scale(.8)">${HAND}</g></g>`, PRESS = `<g class="btn"><circle cx="196" cy="66" r="30" fill="#35f0ff" stroke="#071427" stroke-width="4"/></g><g class="press"><g transform="translate(198 80) scale(.8)">${HAND}</g></g>`;
/** 键盘版：四个键帽按着船走的次序轮流亮 */
const CAPS = ([['D', 106, 70, 0], ['W', 66, 30, 1.4], ['A', 26, 70, 2.8], ['S', 66, 70, 4.2]] as const).map(([k, x, y, t]) => `<rect class="cap" x="${x - 17}" y="${y - 17}" width="34" height="34" rx="8"/><rect class="lit" style="animation-delay:${t}s" x="${x - 17}" y="${y - 17}" width="34" height="34" rx="8"/><text x="${x}" y="${y + 7}">${k}</text>`).join(''), SPACE = '<g class="btn"><rect x="160" y="46" width="70" height="38" rx="9" fill="#35f0ff" stroke="#071427" stroke-width="4"/><text x="195" y="72">空格</text></g>';
export const howto = (k: 'key' | 'touch' | 'pad') => { const [a, b, l, r] = k === 'key' ? [CAPS, SPACE, '<b>WASD</b> 按哪', '<b>空格</b>按住'] : k === 'pad' ? [STICK, PRESS, '<b>左摇杆</b>推哪', '<b>A 键</b>按住'] : [STICK, PRESS, '<b>左手</b>推哪', '<b>右手</b>按住']; return `<div class="how"><figure>${svg('0 0 240 130', `${a}<g transform="translate(182 66)"><g class="ride">${BOAT}</g></g>`)}<figcaption>${l}，船就往哪开</figcaption></figure><figure>${svg('0 0 240 130', `<g transform="translate(40 60) rotate(90)">${BOAT}</g><g class="rope"><path d="M58 60H132" stroke="#ffd23f" stroke-width="4" stroke-linecap="round"/></g><g class="lure"><svg x="118" y="44" width="50" height="32" viewBox="${FISHBOX}"><g transform="matrix(-1 0 0 1 60 0)">${BODY.sardine}</g></svg></g>${b}`)}<figcaption>${r}收线，松开放线</figcaption></figure></div>`; };
/** 滑过去：先快后慢，但一秒最多挪这么远，换边时也不跳 */
const slide = (a: number, b: number, k: number, dt: number, most = 750) => a + clamp((b - a) * (1 - Math.exp(-k * dt)), -most * dt, most * dt);
const V = new Vector3();
interface Box { x0: number; y0: number; x1: number; y1: number }
/** 从 a 直着到 b，穿不穿过这个框 */
const cross = (ax: number, ay: number, bx: number, by: number, x0: number, y0: number, x1: number, y1: number) => { let a = 0, b = 1; const dx = bx - ax || 1e-6, dy = by - ay || 1e-6, p = (x0 - ax) / dx, q = (x1 - ax) / dx, u = (y0 - ay) / dy, v = (y1 - ay) / dy; a = Math.max(a, Math.min(p, q), Math.min(u, v)); b = Math.min(b, Math.max(p, q), Math.max(u, v)); return a < b; };

interface Tag { e: HTMLElement; dot: HTMLElement; word: HTMLElement; /** 盯着哪一个，换了就先淡出再挪 */ id: number; next: number; x: number; y: number; a: number; tx: number; ty: number; ta: number; op: number; on: boolean; seen: number; /** 认得了：在画面里的远处就不再标，只标画面外的 */ hov: number; at: string; wx: number; wz: number; /** 占多大一圈 */ r: number; /** 从每个键的哪一边让开的 */ out: number[]; /** 要去的地方太远：先淡掉，到那边再出来 */ hop: boolean }
export class Hud {
  onStart: (() => void) | null = null; onSteady: ((v: boolean) => void) | null = null; onMute: ((v: boolean) => void) | null = null; onReset: (() => void) | null = null;
  /** 这三样由主程序接上：换画质、调音量、现在跑成什么样 */ onLook: ((v: Look) => void) | null = null; onVolume: ((music: number, fx: number) => void) | null = null; stat: (() => Stat) | null = null; private looks: HTMLButtonElement[] = []; private vol: HTMLInputElement[] = []; private read!: HTMLElement; private readT = 0; private tugAs = 'none'; private tugT = 0; private face = '';
  /** 竿上几个点（世界坐标） */ rod: readonly { x: number; y: number; z: number }[] = []; readonly guide: Guide; private on = false; private r: HTMLElement; private start: HTMLElement; private box: HTMLElement; private num: Record<Kind, HTMLElement>; private base: HTMLElement; private stick: HTMLElement; private knob: HTMLElement; private keys: HTMLElement; private key: HTMLElement; private wheel: HTMLElement; private pull: SVGElement; private line: SVGElement; private cap: HTMLElement; private say: HTMLElement; private words: HTMLElement; private card: HTMLElement; private tag: HTMLElement; private pop: HTMLElement; private fly: HTMLElement[] = []; private menu!: HTMLElement; private skill!: HTMLElement; private sw: Record<string, HTMLElement> = {}; private ver!: HTMLElement; private sure!: HTMLElement;
  private W = 1; private H = 1; private safe = { t: 0, r: 0, b: 0, l: 0 }; private zones: Box[] = []; private rest: Box = { x0: 0, y0: 0, x1: 0, y1: 0 }; private rank = new Map<number, number>(); private cls = new Map<Element, string>(); private sty = new Map<Element, string>(); private px = 0; private py = 0; private cam!: PerspectiveCamera; private sea: (x: number, z: number) => number = () => 0; private bx = 0; private by = 0;
  private marks = {} as Record<Mark, Tag>; private pick = 9; private alive: number[] = []; private shown: Record<Kind, number> = { sardine: -1, mahi: -1, mako: -1 }; private stepT = 0; private boxT = 0; private time = 0; private spin = 0; private turnTo = 0; private len = 0; private taut = -1; private roll = -1; private fray = -1; private steerT = 0; private flyN = 0; private known = -1;
  private cardT = 0; private queue: { small: string; b: string; i: string; c: string }[] = []; private tagT = 0; private popT = 9; private popS = 1; private sayX = 0; private sayY = -1; private sayTo = 0; private sayFor: unknown = null; private sayW = 0; private sayH = 0; private obs: { x: number; y: number; r: number }[] = []; private popN = 0; private hx = 0; private hy = 0; private band: HTMLElement; private bandT = 0; private ring: HTMLElement; private disc: HTMLElement; private cue: Cue | '' = ''; private landMax = 1; private drawn = ''; private dex!: HTMLElement; private glow = false;
  constructor(root: HTMLElement, private input: Input) {
    const r = (this.r = el(root, 'div', 'hud')); this.guide = new Guide(input);
    this.guide.see = (x, z) => this.to(x, this.sea(x, z) + 0.5, z) && this.px > 0 && this.px < this.W && this.py > 0 && this.py < this.H; this.band = el(r, 'div', 'band');
    for (const k of MARKS) { const e = el(r, 'div', '', `<s></s>${k === 'hook' ? '<u></u>' : ''}<i>${ICON[k]}</i><b>${SAY[k]}</b>`); e.className = `mark ${k}`; this.marks[k] = { e, dot: e.firstElementChild as HTMLElement, word: e.lastElementChild as HTMLElement, id: -1, next: -1, x: 0, y: 0, a: 0, tx: 0, ty: 0, ta: 0, op: 0, on: false, seen: 0, hov: 0, at: '', wx: 0, wz: 0, r: 37, out: [], hop: false }; } this.ring = this.marks.hook.e.querySelector('u')!; this.disc = this.marks.hook.e.querySelector('i')!;
    this.pop = el(r, 'div', 'pop', '<b></b><i></i>'); this.box = el(r, 'div', 'box', (['sardine', 'mahi', 'mako'] as Kind[]).map((k) => `<div class="${k}">${fish(k)}<b>0</b><small>${k === 'sardine' ? '活饵' : k === 'mako' ? '鲨鱼' : NAME[k]}</small></div>`).join('')); const nb = this.box.querySelectorAll('b'); this.num = { sardine: nb[0]!, mahi: nb[1]!, mako: nb[2]! };
    this.base = el(r, 'div', 'base', '<u></u><b>开船</b><i></i>'); this.stick = el(r, 'div', 'stick', '<u></u><i></i>'); this.knob = this.stick.lastElementChild as HTMLElement; this.keys = el(r, 'div', 'keys', '<kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd><b>开船</b>');
    this.key = el(r, 'div', 'key', WHEEL); this.wheel = this.key.querySelector('i')!; this.pull = this.key.querySelector('.pull')!; this.line = this.key.querySelector('.line')!; this.cap = this.key.querySelector('em')!;
    this.card = el(r, 'div', 'card'); this.tag = el(r, 'div', 'tag'); this.say = el(r, 'div', 'say', '<b></b><i></i>'); this.words = this.say.firstElementChild as HTMLElement; for (let i = 0; i < 10; i++) { const e = el(r, 'div', '', fish('sardine')); e.className = 'fly'; this.fly.push(e); }
    this.tools(); this.start = el(r, 'div', 'start'); r.classList.add('idle'); this.kind(); input.onKind = () => this.kind(); const size = () => this.size(); size(); addEventListener('resize', size); new ResizeObserver(size).observe(r);
  }
  /** 右上角的设置 */
  private tools() {
    const t = el(this.r, 'div', 'tools', `<button type="button" id="gear" aria-label="设置" aria-expanded="false">${GEAR}</button><div id="menu"></div>`), m = (this.menu = t.lastElementChild as HTMLElement), gear = t.firstElementChild as HTMLButtonElement; t.dataset.ui = '';
    const open = (v: boolean) => { t.classList.toggle('open', v); gear.setAttribute('aria-expanded', String(v)); this.ask(false); }; gear.onclick = () => { open(!t.classList.contains('open')); gear.blur(); };
    const sw = (k: string, name: string, f: (v: boolean) => void) => { const b = el<HTMLButtonElement>(m, 'button', '', `${name}<i></i>`); b.type = 'button'; b.setAttribute('role', 'switch'); b.setAttribute('aria-checked', 'false'); b.onclick = () => { const v = b.getAttribute('aria-checked') !== 'true'; b.setAttribute('aria-checked', String(v)); f(v); b.blur(); }; this.sw[k] = b; }; sw('steady', '稳镜头', (v) => this.onSteady?.(v)); sw('mute', '静音', (v) => this.onMute?.(v));
    const row = el(m, 'div', '', '<p>画质</p>'); row.className = 'look'; for (const k of LOOKS) { const b = el<HTMLButtonElement>(row, 'button', '', LOOK_NAME[k]); b.type = 'button'; b.dataset.k = k; b.onclick = () => { this.pickLook(k); this.onLook?.(k); this.readT = 0; b.blur(); }; this.looks.push(b); } this.read = el(row, 'small', '');
    for (const k of ['音乐', '音效']) { const e = el<HTMLLabelElement>(m, 'label', '', `${k}<input type="range" min="0" max="100" step="1" value="100">`); e.className = 'vol'; const q = e.lastElementChild as HTMLInputElement; q.oninput = () => { q.style.setProperty('--v', q.value + '%'); this.onVolume?.(+this.vol[0]!.value / 100, +this.vol[1]!.value / 100); }; this.vol.push(q); }
    this.sure = el(m, 'div', 'again', '<button type="button">重新开始</button><p>收获全清掉，从头来？</p><button type="button">清掉</button><button type="button">算了</button>'); const [a, yes, no] = [...this.sure.querySelectorAll('button')] as [HTMLButtonElement, HTMLButtonElement, HTMLButtonElement]; a.onclick = () => this.ask(true); no.onclick = () => this.ask(false); yes.onclick = () => { open(false); this.onReset?.(); };
    this.skill = el(m, 'div', 'skill'); this.dex = el(m, 'div', 'dex'); this.ver = el(m, 'small', ''); t.addEventListener('pointerup', (e) => { if (e.pointerType !== 'mouse' && !e.isPrimary) (e.target as HTMLElement).closest('button')?.click(); }); /* 另一只手还按着屏幕时，浏览器不替第二根指头补点击 */ window.addEventListener('pointerdown', (e) => { if (!t.contains(e.target as Node)) open(false); }, true); window.addEventListener('keydown', (e) => { if (e.code === 'Escape') open(!t.classList.contains('open')); });
  }
  private ask(v: boolean) { this.sure.classList.toggle('sure', v); }
  private pickLook(k: Look) { for (const b of this.looks) b.setAttribute('aria-pressed', String(b.dataset.k === k)); }
  settings(o: { steady: boolean; mute: boolean; version: string; look?: Look; music?: number; fx?: number }) { this.pickLook(o.look ?? 'auto'); [o.music ?? 1, o.fx ?? 1].forEach((v, i) => { const q = this.vol[i]!; q.value = String(Math.round(v * 100)); q.style.setProperty('--v', q.value + '%'); }); this.sw.steady!.setAttribute('aria-checked', String(o.steady)); this.sw.mute!.setAttribute('aria-checked', String(o.mute)); this.ver.textContent = `版本 ${o.version}`; }
  /** 换了家伙，提示跟着换 */
  private kind() {
    const k = this.input.kind, c = this.r.classList; for (const q of ['touch', 'key', 'pad']) c.toggle(q, q === k); this.cap.textContent = k === 'pad' ? 'A' : '空格';
    if (!this.on) this.start.innerHTML = `<h1>拖条活饵，去惹大鱼</h1>${howto(k)}<p class="go">出海</p>`; this.size();
  }
  private size() { const r = this.r, c = getComputedStyle(r), n = (k: string) => parseFloat(c.getPropertyValue(k)) || 0; this.W = r.clientWidth || innerWidth; this.H = r.clientHeight || innerHeight; this.safe = { t: n('padding-top'), r: n('padding-right'), b: n('padding-bottom'), l: n('padding-left') }; this.zones = [this.box, this.menu.previousElementSibling as HTMLElement, this.input.kind === 'key' ? this.keys : this.base, this.key].map((e) => { const q = e.getBoundingClientRect(); return { x0: q.left, y0: q.top, x1: q.right, y1: q.bottom }; }); this.rest = this.zones[2]!; let w = 0; for (const e of this.box.querySelectorAll('small')) w += Math.max(0, e.scrollWidth - e.offsetWidth); this.zones[0]!.x1 += w; /* 鱼箱带上名字时更宽，按宽的让 */ }
  begin() { if (this.on) return; this.on = true; this.start.classList.add('gone'); this.r.classList.remove('idle'); this.time = 0; setTimeout(() => { this.start.remove(); this.size(); }, 500); this.onStart?.(); }
  reset() { this.waved = -1; this.guide.reset(); this.cardT = this.tagT = this.bandT = 0; this.glow = false; this.popT = 9; this.set(this.pop, ''); this.css(this.pop, 'opacity', '0'); this.set(this.band, ''); this.sayFor = null; this.set(this.say, ''); this.queue.length = 0; this.rank.clear(); this.known = -1; this.shown = { sardine: -1, mahi: -1, mako: -1 }; this.time = this.steerT = 0; this.pick = 9; for (const k in this.marks) { const m = this.marks[k as Mark]; m.id = m.next = -1; m.op = m.seen = m.hov = 0; m.hop = false; } }

  // ───── 出了事 ─────
  event(e: SeaEvent, s: SeaState) {
    this.guide.event(e, s);
    switch (e.k) {
      case 'catch': {
        const T = s.tally, q = DEX.find((d) => (e.big ? d.big : d.t === e.temper && !d.big))!, first = T[e.kind as 'mahi'] === 1, fresh = !first && (e.big ? e.best : T.tempers[e.temper] === 1), n = first ? '头一条' : e.big ? '大家伙！' : fresh ? '新面孔' : e.best ? '新纪录' : '', got = DEX.filter((d) => met(T, d)).length; // 头一回见着的脾气：背后放光，报一声图鉴凑了几种
        this.card.innerHTML = `<div style="width:${(clamp(e.len / 3.6, 0.42, 1) * 100).toFixed(0)}%">${fish(e.kind, e.temper, e.big)}</div><b>${NAME[e.kind]}<q>${q.n}</q></b><s>${first || fresh ? `图鉴 ${got}/${DEX.length}` : `第 ${T[e.kind as 'mahi']} 条`}</s><i>${e.len.toFixed(1)}<small> 米</small></i>${n ? `<em>${n}</em>` : ''}`; this.card.dataset.k = e.big ? 'big' : e.temper; this.glow = first || fresh; this.cardT = this.glow ? 4.4 : 3.2; this.boxT = 3; this.anim(this.num[e.kind].parentElement!, 'hit'); break;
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
    const run = c === 'wave' ? svg('0 0 1200 40', `<path d="${Array.from({ length: 12 }, (_, i) => `M${i * 100} 40C${i * 100 + 20} 40 ${i * 100 + 34} 4 ${i * 100 + 70} 4c14 0 18 14 6 17 14 8 12 19 24 19Z`).join('')}"/>`) : `${fish('sardine')}${fish('sardine')}${fish('sardine')}${fish('mahi')}${fish('mako')}${fish('mako', 'double')}`;
    this.band.innerHTML = `<div><u></u><i>${run}</i><b>${c === 'wave' ? '大浪来了' : '抢食！'}</b></div><s></s>`; this.cls.delete(this.band); this.band.className = ''; void this.band.offsetWidth; this.bandT = 1.75; this.set(this.band, `on ${c}`);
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
    this.controls(s, rdt, i); this.boxes(s, rdt); this.marking(s, rdt, sea); this.bubble(s, rdt, sea);
    if (this.popT < 9) { this.popT += rdt; const k = clamp((this.popT - this.popS) / 0.25), x = clamp(this.bx + 74, 20, this.W - (this.popN >= 8 ? 250 : 150)), y = clamp(this.by - 66, 70 + this.safe.t, this.H - 60); this.css(this.pop, 'transform', `translate(${x.toFixed(0)}px,${(y - k * 26).toFixed(0)}px)`); this.css(this.pop, 'opacity', (1 - k).toFixed(2)); if (k >= 1) { this.popT = 9; this.set(this.pop, ''); } }
    if (this.bandT > 0 && (this.bandT -= rdt) <= 0) this.set(this.band, ''); if (this.cardT > 0) this.cardT -= rdt; this.set(this.card, `${this.cardT > 0 ? 'on' : ''}${this.glow ? ' new' : ''}`); if (this.tagT > 0) this.tagT -= rdt; if (this.tagT <= (this.queue.length ? 0.45 : 0) && this.queue.length) { const q = this.queue.shift()!; this.tag.innerHTML = `<small>${q.small}</small><b>${q.b}</b><i>${q.i}</i>`; this.cls.delete(this.tag); this.tag.className = ''; void this.tag.offsetWidth; this.tagT = 2; this.tag.dataset.c = q.c; } this.set(this.tag, this.tagT > 0.18 ? 'on' : '');
  }
  private controls(s: SeaState, rdt: number, i: SeaInput) {
    if ((this.readT -= rdt) <= 0 && this.stat) { this.readT = 0.5; if (this.menu.parentElement!.classList.contains('open')) this.read.textContent = readout(this.stat()); }
    const k = this.input.stick, kind = this.input.kind, r = s.rope, push = Math.hypot(i.x, i.y); if (push > 0.3) this.steerT += rdt; const known = this.steerT > 5 && this.time > 8 ? ' known' : this.guide.lazy ? ' demo' : '', hint = this.guide.now?.id;
    // 摇杆：手指按哪儿就在哪儿出现；手柄推着时在底座上动
    if (kind === 'key') { const c = this.keys.children; this.set(c[0]!, i.y > 0.2 ? 'down' : ''); this.set(c[1]!, i.x < -0.2 ? 'down' : ''); this.set(c[2]!, i.y < -0.2 ? 'down' : ''); this.set(c[3]!, i.x > 0.2 ? 'down' : ''); this.set(this.keys, known.trim()); }
    else { this.set(this.base, (k ? 'off' : '') + known); this.set(this.stick, k ? 'on' : ''); if (k) { const R = this.input.reach, d = Math.hypot(k.dx, k.dy), m = d > R ? R / d : 1; this.css(this.stick, 'transform', `translate(${k.x.toFixed(0)}px,${k.y.toFixed(0)}px)`); this.css(this.knob, 'transform', `translate(${(k.dx * m).toFixed(0)}px,${(k.dy * m).toFixed(0)}px)`); this.css(this.stick.firstElementChild as HTMLElement, 'rotate', d > 8 ? `${((Math.atan2(k.dy, k.dx) * 180) / Math.PI).toFixed(0)}deg` : '0deg'); this.stick.firstElementChild!.classList.toggle('go', d > 8); } }
    // 收线键：盘子跟着绳子的长短转，绳子收不动它就不转
    const d = r.len - this.len; this.len = r.len; if (Math.abs(d) < 1.2) this.turnTo -= d * 0.62; this.spin = damp(this.spin, this.turnTo, 22, rdt); this.css(this.wheel, 'rotate', `${((this.spin * 180) / Math.PI).toFixed(0)}deg`);
    const load = r.tail === 'fish' || r.tail === 'skiff' ? Math.round(clamp(r.tension) * 50) * 2 : 0; if (load !== this.taut) { this.taut = load; this.pull.style.strokeDasharray = `${load} 100`; } const w = Math.round(clamp(1 - r.len / 26) * 12); if (w !== this.roll) { this.roll = w; this.line.style.strokeWidth = String(5 + w); }
    const won = s.hooked?.mood === 'flip' || s.hooked?.mood === 'belly', f = r.fray > (s.tug.mode === 'take' ? 0.85 : i.reel ? 0.12 : 0.35) && !won /* 该收的时候不许红着脸抖：绳子正在缓 */ ? Math.max(0.05, Math.round(r.fray * 20) / 20) : 0; if (f !== this.fray) { this.fray = f; this.key.style.setProperty('--f', String(f)); } const q = f * 7; this.css(this.key, 'translate', f ? `${(q * Math.sin(this.time * 61)).toFixed(1)}px ${(q * 0.7 * Math.sin(this.time * 47 + 1)).toFixed(1)}px` : '0px 0px'); // 该收还是该松，键自己变样：金的往里卷，红的往外炸。换得太快就先稳一下，别闪
    const mode = r.tail === 'fish' ? s.tug.mode : 'none'; this.tugT += rdt; if (mode !== this.tugAs && this.tugT > 0.1) { this.tugAs = mode; this.tugT = 0; } const c = this.tugAs, face = c === 'take' ? '收' : c === 'give' ? '松' : '收线'; if (face !== this.face) { this.face = face; this.key.querySelector('b')!.textContent = face; }
    const brew = c === 'take' && (s.hooked?.brew ?? 0) > 0.15; this.set(this.key, `${i.reel ? 'down' : ''} ${c === 'none' ? '' : c}${c === 'take' && s.tug.k < 0.6 ? ' soft' : ''}${brew ? ' brew' : ''}${f ? (f > 0.25 ? ' fray snap' : ' fray') : ''}${hint === 'mahi2' || hint === 'reel' ? ' nudge' : ''}`);
  }
  /** 鱼箱：数字一个一个跳上去；刚开始、刚变过时带着名字 */
  private boxes(s: SeaState, rdt: number) {
    const w = this.shown; if ((this.stepT -= rdt) <= 0) for (const k of ['sardine', 'mahi', 'mako'] as Kind[]) { const v = k === 'sardine' ? s.baits : s.tally[k]; if (w[k] === v) continue; if (w[k] < 0 || v < w[k]) w[k] = v; else { w[k] += Math.max(1, Math.ceil((v - w[k]) / 8)); this.anim(this.num[k].parentElement!, 'up'); if (k !== 'sardine') this.boxT = 3; } this.num[k].textContent = String(w[k]); this.stepT = 0.07; this.num[k].parentElement!.classList.toggle('none', w[k] === 0 && k !== 'sardine'); }
    this.boxT -= rdt; const empty = s.baits <= 0 && s.rope.tail !== 'bait'; this.set(this.box, `${(this.time < 14 || this.boxT > 0 || empty) && this.tagT <= 0 ? 'named' : ''}${empty ? ' empty' : ''}`); let n = 0, g = 0; for (const k of TRICKS) if (s.tally.tricks[k]) n++; for (const q of DEX) if (met(s.tally, q)) g++;
    if (this.known !== n * 100 + g) { this.known = n * 100 + g; this.skill.innerHTML = `<b>用过的招 ${n}/${TRICKS.length}</b>` + TRICKS.map((k) => (s.tally.tricks[k] ? `<span>${TRICK[k][0]}</span>` : '<span class="no">？？？</span>')).join(''); this.dex.innerHTML = `<b>图鉴 ${g}/${DEX.length}</b>` + DEX.map((q) => { const v = met(s.tally, q); return `<figure class="${v ? '' : 'no'}">${fish(q.k, q.t, q.big)}<figcaption>${v ? q.n : '？？？'}</figcaption></figure>`; }).join(''); }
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
    M.hook.next = s.hooked ? s.hooked.id : -1; const W = this.W, H = this.H, S = this.safe, small = Math.min(W, H) < 500 ? 31 : 37, L = S.l + small, R = W - S.r - small, T = S.t + small, B = H - S.b - small, k0 = this.input.kind === 'key' ? null : this.input.stick; const card = this.zones[4]; if (this.cardT > 0 !== !!card) { if (card) this.zones.pop(); else { const c = this.card; this.zones.push({ x0: c.offsetLeft, y0: c.offsetTop, x1: c.offsetLeft + c.offsetWidth, y1: c.offsetTop + c.offsetHeight }); } } this.zones[2] = k0 ? { x0: k0.x - 76, y0: k0.y - 76, x1: k0.x + 76, y1: k0.y + 76 } : this.rest;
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
      const to = same && !m.hop ? (big ? 1 : 0.95) : 0; m.op = damp(m.op, to, big ? 16 : m.hop ? 12 : to ? 5 : 7, rdt); if (m.op < 0.02) { m.op = 0; this.css(m.e, 'opacity', '0'); continue; } if (m.on) m.seen += rdt;
      this.way(m, L, T, R, B); const fast = big ? 1500 : 750; m.x = slide(m.x, this.px, big ? 14 : 9, rdt, fast); m.y = slide(m.y, this.py, big ? 14 : 9, rdt, fast); m.a = dampAngle(m.a, m.ta, 10, rdt); this.css(m.e, 'opacity', m.op.toFixed(2)); this.css(m.e, 'transform', `translate(${m.x.toFixed(1)}px,${m.y.toFixed(1)}px)`); this.css(m.dot, 'rotate', `${((m.a * 180) / Math.PI).toFixed(0)}deg`);
      const said = this.guide.now?.id ?? '', at = (m.x > W * 0.6 ? 'l' : 'r') + (big ? ` n ${this.cue}` : m.seen < 7 ? ' n' : '') + ((k === 'sardine' && s.baits <= 0 && s.rope.tail !== 'bait') || (k === 'mahi' && said.startsWith('mahi')) || (k === 'mako' && said.startsWith('mako')) ? ' want' : ''); if (at !== m.at) { m.at = at; m.e.className = `mark ${k} ${at}`; }
    }
  }
  /** 气泡跟着说话那人的头。上头、左边、右边挑一处，不压着鱼和饵 */
  private bubble(s: SeaState, rdt: number, sea: (x: number, z: number) => number) {
    const n = this.guide.now, e = this.say; if (!n) { if (this.sayFor) { this.sayFor = null; this.set(e, ''); } return; }
    const b = s.boat, k = s.skiff, sk = n.skiff; if (sk) { if (!this.to(k.x, sea(k.x, k.z) + 2.6, k.z)) { this.px = this.W / 2; this.py = this.H; } const m = this.marks.skiff; if (this.px < 0 || this.px > this.W || this.py < 0 || this.py > this.H) { this.px = m.op > 0.3 ? m.x : clamp(this.px, 30, this.W - 30); this.py = m.op > 0.3 ? m.y - 18 : clamp(this.py, 80, this.H - 30); } } /* 人在画面外，就从边上那个圆标里喊 */ else this.to(b.x, Math.max(b.y, sea(b.x, b.z)) + 2.6, b.z); const hx = this.px, hy = this.py; const fresh = this.sayFor !== n; if (!fresh && Math.hypot(hx - this.hx, hy - this.hy) > 24) { this.sayX += this.hx - hx; this.sayY += this.hy - hy; } /* 换了个地方喊话：气泡留在原处慢慢挪过去 */ this.hx = hx; this.hy = hy; if (fresh) { this.sayFor = n; this.words.textContent = n.text; this.cls.delete(e); e.className = ''; this.sayW = e.offsetWidth; this.sayH = e.offsetHeight; }
    const w = this.sayW / 2, h = this.sayH / 2, W = this.W, H = this.H, S = this.safe, up = s.held && !sk ? 74 : 20, rain = !sk && (this.popT < 1.5 || s.schools.some((c) => c.spread > 0 && c.ball > 0.3 && Math.hypot(c.cx - b.x, c.cz - b.z) < 8)), room = w + (rain ? 120 : 46); let best = 1e9, bx = 0, by = 0, pick = 0; const obs = this.obs; obs.length = 0; const add = (x: number, y: number, z: number, r: number) => { if (this.to(x, sea(x, z) + y, z)) obs.push({ x: this.px, y: this.py, r }); }; for (const f of s.fish) if (f === s.hooked || f.mood === 'keen' || f.mood === 'strike') add(f.x, Math.max(0, f.y), f.z, 60); if (s.rope.tail === 'bait') add(s.bait.x, 0, s.bait.z, 24); for (const q of this.rod) if (this.to(q.x, q.y, q.z)) obs.push({ x: this.px, y: this.py, r: 34 }); /* 竿弯了几成是最要紧的，气泡让开它 */ if (this.cardT > 0) obs.push({ x: W, y: this.H * 0.26, r: 200 }); /* 沙丁正往船里蹦、手指按着摇杆、落点圈，都别盖住 */ if (rain) obs.push({ x: hx, y: hy + 10, r: 105 }); const kk = this.input.stick, hf = s.hooked; if (kk) obs.push({ x: kk.x, y: kk.y, r: 70 }); if (hf && (hf.mood === 'leap' || hf.mood === 'flip' || hf.deed === 'rise')) add(hf.landX, 0, hf.landZ, 60); if (this.marks.hook.op > 0.2) obs.push({ x: this.marks.hook.x, y: this.marks.hook.y, r: 50 });
    const at: [number, number][] = [[0, -h - up], [-room, -h * 0.4 - 6], [room, -h * 0.4 - 6], [-room * 0.8, -h - up - 24], [room * 0.8, -h - up - 24]]; at.forEach(([ox, oy], i) => { const x = clamp(hx + ox, S.l + w + 10, W - S.r - w - 10), y = clamp(hy + oy, S.t + h + 62, H - S.b - h - 10); let c = i * 9 + (i === this.sayTo && !fresh ? -40 : 0) + Math.hypot(x - hx - ox, y - hy - oy) * 1.2 + (Math.abs(x - hx) < w + 14 && y + h > hy - 8 ? 160 : 0); for (const o of obs) { const g = Math.hypot(Math.max(0, Math.abs(x - o.x) - w), Math.max(0, Math.abs(y - o.y) - h)) - o.r; if (g < 0) c -= g * 2.4; } if (c < best) { best = c; bx = x; by = y; pick = i; } }); this.sayTo = pick;
    if (fresh) { this.sayX = bx - hx; this.sayY = by - hy; } const block = this.rod.some((q) => this.to(q.x, q.y, q.z) && Math.abs(this.px - hx - this.sayX) < w + 8 && Math.abs(this.py - hy - this.sayY) < h + 8), go = block ? 18 : 7; /* 竿扫进气泡里了：立刻变淡、快快让开 */ this.sayX = slide(this.sayX, bx - hx, go, rdt); this.sayY = slide(this.sayY, by - hy, go, rdt); this.css(e, 'transform', `translate(${(hx + this.sayX - w).toFixed(1)}px,${(hy + this.sayY - h).toFixed(1)}px)`);
    // 小尾巴指着他的头
    const tail = e.lastElementChild as HTMLElement, a = Math.atan2(-this.sayY, -this.sayX), kx = Math.abs(this.sayX) / w, ky = Math.abs(this.sayY) / h, side = kx > ky, tx = side ? -Math.sign(this.sayX) * w : clamp(-this.sayX, -w + 20, w - 20), ty = side ? clamp(-this.sayY, -h + 14, h - 14) : -Math.sign(this.sayY) * h; this.css(tail, 'transform', `translate(${tx.toFixed(0)}px,${ty.toFixed(0)}px) rotate(${((a * 180) / Math.PI).toFixed(0)}deg)`); this.set(e, `on${block ? ' dim' : ''}${sk ? ' skiff' : ''}${n.p >= 3 ? ' now' : ''}${n.t > n.life - 0.18 ? ' out' : ''}`);
  }
}
