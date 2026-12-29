// 界面：摇杆、收线键、鱼箱、画面边上的小圆标、船长的几句话、收获小卡、设置。没有口令横幅，也不告诉他该往哪推。
import { Vector3, type PerspectiveCamera } from 'three';
import { clamp, damp, dampAngle } from '../src/core/math';
import type { Kind, SeaEvent, SeaInput, SeaState, Trick } from './api';
import { Guide } from './guide';
import type { Input } from './input';
import { NAME } from './spec';

const el = <T extends HTMLElement>(root: HTMLElement, tag: string, id: string, html = ''): T => { const e = document.createElement(tag) as T; if (id) e.id = id; e.innerHTML = html; root.append(e); return e; };
const svg = (box: string, body: string, c = '') => `<svg viewBox="${box}"${c ? ` class="${c}"` : ''} aria-hidden="true">${body}</svg>`;
/** 三种鱼的剪影，头都朝右。沙丁瘦长；鲯鳅前额高、背鳍一条到底；鲨鱼尖吻、三角背鳍、月牙尾 */
const BODY: Record<Kind, string> = {
  sardine: '<path class="o" fill="#4fb0ff" d="M11 20-3 9q4 11 0 22L11 21C22 32 44 32 60 21q1.5-1 0-2C44 8 22 9 11 20Z"/><path fill="#ffb3d6" d="M12 21c12 9 32 9 47 0-14 2-34 2-47 0Z"/><path fill="none" stroke="#dff4ff" stroke-width="2.2" stroke-linecap="round" d="M20 19.500h24"/><circle cx="53" cy="18.5" r="2.3" fill="#071427"/>',
  mahi: '<path class="o" fill="#19c39a" d="M14 20C22 4 42-1 55 7L50 13 20 23Z"/><path class="o" fill="#19c39a" d="M10 21-5 6q6 15 0 32L10 23Z"/><path class="o" fill="#ffd23f" d="M6 22C20 14 36 7 48 7c10 0 15 6 14 15-1 8-9 12-20 11C28 32 16 27 6 22Z"/><path fill="#3fe0a8" d="M12 21C24 14 38 9 48 9c5 0 9 2 11 6-14-2-32 1-47 6Z"/><g fill="#1b7bff"><circle cx="30" cy="22" r="1.5"/><circle cx="37" cy="25" r="1.5"/><circle cx="42" cy="20" r="1.5"/><circle cx="24" cy="24" r="1.2"/></g><circle cx="54" cy="19" r="2.5" fill="#071427"/>',
  mako: '<path class="o" fill="#ff4d5e" d="M7 21-6 3q8 9 9 18-2 7-8 15Z"/><path class="o" fill="#ff4d5e" d="M28 13 32-2q7 6 10 15Z"/><path class="o" fill="#ff4d5e" d="M35 26 25 39q11-3 19-12Z"/><path class="o" fill="#ff5f5a" d="M4 21C16 13 34 9 48 13q8 2 17 8-9 6-19 7C32 30 15 26 4 21Z"/><path fill="#ffe3da" d="M14 23.500c14 3 34 2 48-2.500q-8 5-17 6-16 1-31-3.500Z"/><path fill="none" stroke="#a81c44" stroke-width="1.6" stroke-linecap="round" d="M42 17v6M45.5 17v6"/><circle cx="54" cy="18" r="2" fill="#071427"/>',
};
const FISHBOX = '-9 -5 78 48', fish = (k: Kind) => svg(FISHBOX, BODY[k], k);
/** 边上的小圆标：红烟、小鱼、跃起的黄鱼、鲨鳍 */
type Mark = 'skiff' | Kind;
const ICON: Record<Mark, string> = {
  skiff: svg('0 0 40 40', '<g fill="#ff3d5e"><circle cx="13" cy="24" r="5.5"/><circle cx="19" cy="16.5" r="7"/><circle cx="28" cy="10" r="8"/></g><path d="M5 31h24l-4 6H9Z" fill="#fff"/><path d="M12 31V21" stroke="#fff" stroke-width="2.6" stroke-linecap="round"/>'),
  sardine: svg('0 0 40 40', `<svg x="1" y="3" width="25" height="16" viewBox="${FISHBOX}">${BODY.sardine}</svg><svg x="13" y="13" width="26" height="16" viewBox="${FISHBOX}">${BODY.sardine}</svg><svg x="2" y="22" width="25" height="16" viewBox="${FISHBOX}">${BODY.sardine}</svg>`),
  mahi: svg('0 0 40 40', `<g transform="rotate(-32 20 20)"><svg x="0" y="7" width="39" height="25" viewBox="${FISHBOX}">${BODY.mahi}</svg></g><path d="M5 36q4-4 8 0t8 0 8 0" fill="none" stroke="#fff" stroke-width="2.6" stroke-linecap="round"/>`),
  mako: svg('0 0 40 40', '<path d="M7 29C12 16 20 7 31 4c-3 9-2 17 3 25Z" fill="#ff4d5e"/><path d="M12 27C17 17 22 11 28 8" fill="none" stroke="#ffb0a8" stroke-width="2" stroke-linecap="round"/><path d="M3 33q4.25-4.5 8.5 0t8.5 0 8.5 0 8.5 0" fill="none" stroke="#fff" stroke-width="2.8" stroke-linecap="round"/>'),
};
const SAY: Record<Mark, string> = { skiff: '有人求救', sardine: '沙丁群', mahi: NAME.mahi, mako: '鲨鱼' };
/** 头一回用出某招：名字，和刚才是怎么成的 */
const TRICK: Record<Trick, [string, string]> = { turn: ['擦身翻', '让它冲过去，横着一拽'], pillar: ['绕柱绊倒', '绳子绕着柱子一绷'], wave: ['借浪拔起', '船在天上，把它拎出水'], crash: ['骗它撞柱', '它冲起来拐不了弯'], aircatch: ['凌空接住', '没等落水就进了船'], steal: ['大鱼吃小鱼', '钩上那条成了活饵'], hop: ['飞过浅礁', '浪把船送了过去'] };
const TRICKS = Object.keys(TRICK) as Trick[];
const HAUL: [number, string][] = [[30, '下鱼雨啦！'], [15, '好大一把！'], [8, '满满一兜'], [4, '不赖']];
/** 收线键就是一个卷线轮：外圈是绳子吃了多大劲，中间那盘跟着绳子转，线放出去越多，盘上剩的越薄 */
const WHEEL = svg('0 0 160 160', '<circle class="plate" cx="80" cy="80" r="73"/><circle class="pull" cx="80" cy="80" r="73" pathLength="100"/>') + `<i>${svg('0 0 160 160', '<circle class="line" cx="80" cy="80" r="46"/><g class="holes"><circle cx="80" cy="25" r="6.5"/><circle cx="132.3" cy="63" r="6.5"/><circle cx="112.3" cy="124.5" r="6.5"/><circle cx="47.7" cy="124.5" r="6.5"/><circle cx="27.7" cy="63" r="6.5"/></g><path class="crank" d="M80 80 112 35"/><circle class="knob" cx="112" cy="35" r="12"/>')}</i>` + '<b>收线</b><em></em>';
const GEAR = svg('0 0 24 24', '<path fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round" d="M10.3 2.800h3.400l.6 2.6 1.9 1.1 2.6-.8 1.7 3-2 1.800v2.200l2 1.8-1.7 3-2.6-.8-1.9 1.1-.6 2.600h-3.400l-.6-2.6-1.9-1.1-2.6.8-1.7-3 2-1.800v-2.200l-2-1.8 1.7-3 2.6.8 1.9-1.100Z"/><circle cx="12" cy="11.6" r="3" fill="none" stroke="currentColor" stroke-width="2.2"/>');
/** 开始页上画的两样操作 */
const BOAT = '<g class="boat"><path d="M0-17C8-9 9 4 7 15H-7C-9 4-8-9 0-17Z" fill="#fff" stroke="#071427" stroke-width="3"/><path d="M0-8C4-4 4 4 3 9H-3C-4 4-4-4 0-8Z" fill="#ff3d8b"/></g>';
const HAND = '<path d="M-7 6V-17a7 7 0 0 1 14 0V-4l4-1c6-1 13 1 14 8l1 9c0 12-8 19-19 19h-4c-8 0-12-4-16-11l-9-14c-3-6 4-11 9-7Z" fill="#fff" stroke="#071427" stroke-width="4" stroke-linejoin="round"/>';
const STICK = `<circle cx="64" cy="66" r="44" fill="rgba(7,20,39,.5)" stroke="#fff" stroke-width="4"/><g class="thumb"><circle cx="64" cy="66" r="20" fill="#35f0ff" stroke="#071427" stroke-width="4"/><g transform="translate(66 78) scale(.8)">${HAND}</g></g>`, PRESS = `<g class="btn"><circle cx="196" cy="66" r="30" fill="#35f0ff" stroke="#071427" stroke-width="4"/></g><g class="press"><g transform="translate(198 80) scale(.8)">${HAND}</g></g>`;
/** 键盘版：四个键帽按着船走的次序轮流亮 */
const CAPS = ([['D', 106, 70, 0], ['W', 66, 30, 1.4], ['A', 26, 70, 2.8], ['S', 66, 70, 4.2]] as const).map(([k, x, y, t]) => `<rect class="cap" x="${x - 17}" y="${y - 17}" width="34" height="34" rx="8"/><rect class="lit" style="animation-delay:${t}s" x="${x - 17}" y="${y - 17}" width="34" height="34" rx="8"/><text x="${x}" y="${y + 7}">${k}</text>`).join(''), SPACE = '<g class="btn"><rect x="160" y="46" width="70" height="38" rx="9" fill="#35f0ff" stroke="#071427" stroke-width="4"/><text x="195" y="72">空格</text></g>';
const howto = (k: 'key' | 'touch' | 'pad') => { const [a, b, l, r] = k === 'key' ? [CAPS, SPACE, '<b>WASD</b> 按哪', '<b>空格</b>按住'] : k === 'pad' ? [STICK, PRESS, '<b>左摇杆</b>推哪', '<b>A 键</b>按住'] : [STICK, PRESS, '<b>左手</b>推哪', '<b>右手</b>按住']; return `<div class="how"><figure>${svg('0 0 240 130', `${a}<g transform="translate(182 66)"><g class="ride">${BOAT}</g></g>`)}<figcaption>${l}，船就往哪开</figcaption></figure><figure>${svg('0 0 240 130', `<g transform="translate(40 60) rotate(90)">${BOAT}</g><g class="rope"><path d="M58 60H132" stroke="#ffd23f" stroke-width="4" stroke-linecap="round"/></g><g class="lure"><svg x="118" y="44" width="50" height="32" viewBox="${FISHBOX}"><g transform="matrix(-1 0 0 1 60 0)">${BODY.sardine}</g></svg></g>${b}`)}<figcaption>${r}收线，松开放线</figcaption></figure></div>`; };
/** 滑过去：先快后慢，但一秒最多挪这么远，换边时也不跳 */
const slide = (a: number, b: number, k: number, dt: number) => a + clamp((b - a) * (1 - Math.exp(-k * dt)), -750 * dt, 750 * dt);
const V = new Vector3(), Z = { x0: 0, y0: 0, x1: 0, y1: 0 };

interface Tag { e: HTMLElement; dot: HTMLElement; word: HTMLElement; /** 盯着哪一个，换了就先淡出再挪 */ id: number; next: number; x: number; y: number; a: number; tx: number; ty: number; ta: number; op: number; on: boolean; seen: number; /** 认得了：在画面里的远处就不再标，只标画面外的 */ hov: number; at: string; wx: number; wz: number }
export class Hud {
  onStart: (() => void) | null = null; onSteady: ((v: boolean) => void) | null = null; onMute: ((v: boolean) => void) | null = null; onReset: (() => void) | null = null;
  readonly guide: Guide; private on = false; private r: HTMLElement; private start: HTMLElement; private box: HTMLElement; private num: Record<Kind, HTMLElement>; private base: HTMLElement; private stick: HTMLElement; private knob: HTMLElement; private keys: HTMLElement; private key: HTMLElement; private wheel: HTMLElement; private pull: SVGElement; private line: SVGElement; private cap: HTMLElement; private say: HTMLElement; private words: HTMLElement; private card: HTMLElement; private tag: HTMLElement; private pop: HTMLElement; private fly: HTMLElement[] = []; private menu!: HTMLElement; private skill!: HTMLElement; private sw: Record<string, HTMLElement> = {}; private ver!: HTMLElement; private sure!: HTMLElement;
  private W = 1; private H = 1; private safe = { t: 0, r: 0, b: 0, l: 0 }; private zones: (typeof Z)[] = []; private cls = new Map<Element, string>(); private sty = new Map<Element, string>(); private px = 0; private py = 0; private cam!: PerspectiveCamera; private bx = 0; private by = 0;
  private marks = {} as Record<Mark, Tag>; private pick = 9; private alive: number[] = []; private shown: Record<Kind, number> = { sardine: -1, mahi: -1, mako: -1 }; private stepT = 0; private boxT = 0; private time = 0; private spin = 0; private turnTo = 0; private len = 0; private taut = -1; private roll = -1; private fray = -1; private steerT = 0; private flyN = 0; private known = -1;
  private cardT = 0; private queue: { small: string; b: string; i: string; c: string }[] = []; private tagT = 0; private popT = 9; private popS = 1; private sayX = 0; private sayY = -1; private sayTo = 0; private sayFor: unknown = null; private sayW = 0; private sayH = 0; private obs: { x: number; y: number; r: number }[] = []; private popN = 0;
  constructor(root: HTMLElement, private input: Input) {
    const r = (this.r = el(root, 'div', 'hud')); this.guide = new Guide(input);
    for (const k of ['sardine', 'mahi', 'mako', 'skiff'] as Mark[]) { const e = el(r, 'div', '', `<s></s><i>${ICON[k]}</i><b>${SAY[k]}</b>`); e.className = `mark ${k}`; this.marks[k] = { e, dot: e.firstElementChild as HTMLElement, word: e.lastElementChild as HTMLElement, id: -1, next: -1, x: 0, y: 0, a: 0, tx: 0, ty: 0, ta: 0, op: 0, on: false, seen: 0, hov: 0, at: '', wx: 0, wz: 0 }; }
    this.pop = el(r, 'div', 'pop', '<b></b><i></i>'); this.box = el(r, 'div', 'box', (['sardine', 'mahi', 'mako'] as Kind[]).map((k) => `<div class="${k}">${fish(k)}<b>0</b><small>${k === 'sardine' ? '活饵' : k === 'mako' ? '鲨鱼' : NAME[k]}</small></div>`).join('')); const nb = this.box.querySelectorAll('b'); this.num = { sardine: nb[0]!, mahi: nb[1]!, mako: nb[2]! };
    this.base = el(r, 'div', 'base', '<u></u><b>开船</b>'); this.stick = el(r, 'div', 'stick', '<u></u><i></i>'); this.knob = this.stick.lastElementChild as HTMLElement; this.keys = el(r, 'div', 'keys', '<kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd><b>开船</b>');
    this.key = el(r, 'div', 'key', WHEEL); this.wheel = this.key.querySelector('i')!; this.pull = this.key.querySelector('.pull')!; this.line = this.key.querySelector('.line')!; this.cap = this.key.querySelector('em')!;
    this.card = el(r, 'div', 'card'); this.tag = el(r, 'div', 'tag'); this.say = el(r, 'div', 'say', '<b></b><i></i>'); this.words = this.say.firstElementChild as HTMLElement; for (let i = 0; i < 10; i++) { const e = el(r, 'div', '', fish('sardine')); e.className = 'fly'; this.fly.push(e); }
    this.tools(); this.start = el(r, 'div', 'start'); r.classList.add('idle'); this.kind(); input.onKind = () => this.kind(); const size = () => this.size(); size(); addEventListener('resize', size); new ResizeObserver(size).observe(r);
  }
  /** 右上角的设置 */
  private tools() {
    const t = el(this.r, 'div', 'tools', `<button type="button" id="gear" aria-label="设置" aria-expanded="false">${GEAR}</button><div id="menu"></div>`), m = (this.menu = t.lastElementChild as HTMLElement), gear = t.firstElementChild as HTMLButtonElement; t.dataset.ui = '';
    const open = (v: boolean) => { t.classList.toggle('open', v); gear.setAttribute('aria-expanded', String(v)); this.ask(false); }; gear.onclick = () => { open(!t.classList.contains('open')); gear.blur(); };
    const sw = (k: string, name: string, f: (v: boolean) => void) => { const b = el<HTMLButtonElement>(m, 'button', '', `${name}<i></i>`); b.type = 'button'; b.setAttribute('role', 'switch'); b.setAttribute('aria-checked', 'false'); b.onclick = () => { const v = b.getAttribute('aria-checked') !== 'true'; b.setAttribute('aria-checked', String(v)); f(v); b.blur(); }; this.sw[k] = b; }; sw('steady', '稳镜头', (v) => this.onSteady?.(v)); sw('mute', '静音', (v) => this.onMute?.(v));
    this.sure = el(m, 'div', 'again', '<button type="button">重新开始</button><p>收获全清掉，从头来？</p><button type="button">清掉</button><button type="button">算了</button>'); const [a, yes, no] = [...this.sure.querySelectorAll('button')] as [HTMLButtonElement, HTMLButtonElement, HTMLButtonElement]; a.onclick = () => this.ask(true); no.onclick = () => this.ask(false); yes.onclick = () => { open(false); this.onReset?.(); };
    this.skill = el(m, 'div', 'skill'); this.ver = el(m, 'small', ''); t.addEventListener('pointerup', (e) => { if (e.pointerType !== 'mouse' && !e.isPrimary) (e.target as HTMLElement).closest('button')?.click(); }); /* 另一只手还按着屏幕时，浏览器不替第二根指头补点击 */ window.addEventListener('pointerdown', (e) => { if (!t.contains(e.target as Node)) open(false); }, true); window.addEventListener('keydown', (e) => { if (e.code === 'Escape') open(!t.classList.contains('open')); });
  }
  private ask(v: boolean) { this.sure.classList.toggle('sure', v); }
  settings(o: { steady: boolean; mute: boolean; version: string }) { this.sw.steady!.setAttribute('aria-checked', String(o.steady)); this.sw.mute!.setAttribute('aria-checked', String(o.mute)); this.ver.textContent = `版本 ${o.version}`; }
  /** 换了家伙，提示跟着换 */
  private kind() {
    const k = this.input.kind, c = this.r.classList; for (const q of ['touch', 'key', 'pad']) c.toggle(q, q === k); this.cap.textContent = k === 'pad' ? 'A' : '空格';
    if (!this.on) this.start.innerHTML = `<h1>拖条活饵，去惹大鱼</h1>${howto(k)}<p class="go">出海</p>`; this.size();
  }
  private size() { const r = this.r, c = getComputedStyle(r), n = (k: string) => parseFloat(c.getPropertyValue(k)) || 0; this.W = r.clientWidth || innerWidth; this.H = r.clientHeight || innerHeight; this.safe = { t: n('padding-top'), r: n('padding-right'), b: n('padding-bottom'), l: n('padding-left') }; this.zones = [this.box, this.menu.previousElementSibling as HTMLElement, this.input.kind === 'key' ? this.keys : this.base, this.key].map((e) => { const q = e.getBoundingClientRect(); return { x0: q.left - 31, y0: q.top - 31, x1: q.right + 31, y1: q.bottom + 31 }; }); }
  begin() { if (this.on) return; this.on = true; this.start.classList.add('gone'); this.r.classList.remove('idle'); this.time = 0; setTimeout(() => { this.start.remove(); this.size(); }, 500); this.onStart?.(); }
  reset() { this.guide.reset(); this.cardT = this.tagT = 0; this.popT = 9; this.queue.length = 0; this.shown = { sardine: -1, mahi: -1, mako: -1 }; this.time = this.steerT = 0; this.pick = 9; for (const k in this.marks) { const m = this.marks[k as Mark]; m.id = m.next = -1; m.op = m.seen = m.hov = 0; } }

  // ───── 出了事 ─────
  event(e: SeaEvent, s: SeaState) {
    this.guide.event(e, s);
    switch (e.k) {
      case 'catch': {
        const first = s.tally[e.kind as 'mahi'] === 1, m = e.len.toFixed(1), n = first ? '头一条' : e.best ? '新纪录' : ''; this.card.innerHTML = `<div style="width:${(clamp(e.len / 3.6, 0.3, 1) * 100).toFixed(0)}%">${fish(e.kind)}</div><b>${NAME[e.kind]}</b><i>${m}<small> 米</small></i>${n ? `<em>${n}</em>` : ''}`; this.card.dataset.k = e.kind; this.cardT = 3.4; this.boxT = 3; this.anim(this.num[e.kind].parentElement!, 'hit'); break;
      }
      case 'scoop': { this.popN = e.total; this.popT = 0; this.popS = 1; const b = this.pop.firstElementChild as HTMLElement; b.textContent = `×${e.total}`; (this.pop.lastElementChild as HTMLElement).textContent = ''; this.set(this.pop, `on ${e.total >= 30 ? 'c' : e.total >= 15 ? 'b' : e.total >= 8 ? 'a' : ''}`); b.animate([{ transform: 'scale(1.45) rotate(-7deg)' }, { transform: 'scale(1) rotate(-4deg)' }], { duration: 170, easing: 'cubic-bezier(.2,1.6,.4,1)' }); for (let i = 0; i < Math.min(e.n, 3); i++) this.launch(i); break; }
      case 'haul': { this.popS = e.n >= 15 ? 1.5 : 0.8; const w = HAUL.find((q) => e.n >= q[0]); this.popT = 0; if (w) { const i = this.pop.lastElementChild as HTMLElement; i.textContent = w[1]; i.animate([{ transform: 'translateX(-16px) scale(.5)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 240, easing: 'cubic-bezier(.2,1.5,.4,1)' }); } if (e.n >= 30) for (let i = 0; i < 10; i++) this.launch(i, true); break; }
      case 'trick': this.queue.push({ small: '新招', b: TRICK[e.id][0], i: TRICK[e.id][1], c: '' }); break;
      case 'freed': this.queue.push({ small: '救人', b: '拖出来了！', i: '水道跟着就通了', c: 'help' }); break;
      case 'nobait': this.boxT = 4; break;
    }
  }
  /** 捞上来的沙丁飞进左上角的鱼箱；rain 时从天上一齐掉下来 */
  private launch(i: number, rain = false) {
    const e = this.fly[this.flyN++ % this.fly.length]!, q = this.num.sardine.getBoundingClientRect(), W = this.W, x = this.bx + (i - 1) * 16, y = this.by - 10, tx = q.left - 22, ty = q.top + 8; if (rain) { const a = W * (0.06 + 0.095 * i), t = 620 + ((i * 7) % 5) * 90; e.animate([{ transform: `translate(${a}px,-60px) rotate(80deg)`, opacity: 1 }, { transform: `translate(${a + 20}px,${this.H * 0.5}px) rotate(110deg)`, opacity: 1, offset: 0.8 }, { transform: `translate(${a + 26}px,${this.H * 0.62}px) rotate(120deg)`, opacity: 0 }], { duration: t, delay: ((i * 3) % 7) * 60, easing: 'cubic-bezier(.4,0,.9,.6)' }); return; }
    const mx = x * 0.65 + tx * 0.35, my = Math.min(y, ty) * 0.6 + y * 0.4 - 110; e.animate([{ transform: `translate(${x}px,${y}px) rotate(-70deg) scale(.7)`, opacity: 0 }, { transform: `translate(${mx}px,${my}px) rotate(-150deg) scale(1.1)`, opacity: 1, offset: 0.45 }, { transform: `translate(${tx}px,${ty}px) rotate(-190deg) scale(.55)`, opacity: 0.9 }], { duration: 460, delay: i * 50, easing: 'ease-in-out' });
  }
  private anim(e: Element, c: string) { e.classList.remove(c); void (e as HTMLElement).offsetWidth; e.classList.add(c); }
  /** 变了才写 */
  private set(e: Element, c: string) { if (this.cls.get(e) !== c) { this.cls.set(e, c); (e as HTMLElement).className = c; } }
  private css(e: HTMLElement | SVGElement, k: 'transform' | 'opacity' | 'translate' | 'rotate', v: string) { const id = `${k}:${v}`, m = k === 'opacity' ? this.ops : this.sty; if (m.get(e) !== id) { m.set(e, id); e.style[k] = v; } }
  private ops = new Map<Element, string>();

  // ───── 每帧 ─────
  /** 世界里的一点落在屏幕哪儿；在镜头背后返回假 */
  private to(x: number, y: number, z: number) { V.set(x, y, z).applyMatrix4(this.cam.matrixWorldInverse); if (V.z > -0.5) return false; V.applyMatrix4(this.cam.projectionMatrix); this.px = (V.x * 0.5 + 0.5) * this.W; this.py = (0.5 - V.y * 0.5) * this.H; return true; }
  frame(s: SeaState, rdt: number, i: SeaInput, cam: PerspectiveCamera, sea: (x: number, z: number) => number) {
    this.cam = cam; this.time += rdt; const b = s.boat, on = this.on; this.to(b.x, Math.max(b.y, sea(b.x, b.z)) + 0.8, b.z); this.bx = this.px; this.by = this.py; this.guide.frame(s, rdt, on); if (!on) return;
    this.controls(s, rdt, i); this.boxes(s, rdt); this.marking(s, rdt, sea); this.bubble(s, rdt, sea);
    if (this.popT < 9) { this.popT += rdt; const k = clamp((this.popT - this.popS) / 0.25), x = clamp(this.bx + 74, 20, this.W - (this.popN >= 8 ? 250 : 150)), y = clamp(this.by - 66, 70 + this.safe.t, this.H - 60); this.css(this.pop, 'transform', `translate(${x.toFixed(0)}px,${(y - k * 26).toFixed(0)}px)`); this.css(this.pop, 'opacity', (1 - k).toFixed(2)); if (k >= 1) { this.popT = 9; this.set(this.pop, ''); } }
    if (this.cardT > 0) this.cardT -= rdt; this.set(this.card, this.cardT > 0 ? 'on' : ''); if (this.tagT > 0) this.tagT -= rdt; if (this.tagT <= (this.queue.length ? 0.45 : 0) && this.queue.length) { const q = this.queue.shift()!; this.tag.innerHTML = `<small>${q.small}</small><b>${q.b}</b><i>${q.i}</i>`; this.cls.delete(this.tag); this.tag.className = ''; void this.tag.offsetWidth; this.tagT = 2; this.tag.dataset.c = q.c; } this.set(this.tag, this.tagT > 0.18 ? 'on' : '');
  }
  private controls(s: SeaState, rdt: number, i: SeaInput) {
    const k = this.input.stick, kind = this.input.kind, r = s.rope, push = Math.hypot(i.x, i.y); if (push > 0.3) this.steerT += rdt; const known = this.steerT > 5 && this.time > 8 ? ' known' : '';
    // 摇杆：手指按哪儿就在哪儿出现；手柄推着时在底座上动
    if (kind === 'key') { const c = this.keys.children; this.set(c[0]!, i.y > 0.2 ? 'down' : ''); this.set(c[1]!, i.x < -0.2 ? 'down' : ''); this.set(c[2]!, i.y < -0.2 ? 'down' : ''); this.set(c[3]!, i.x > 0.2 ? 'down' : ''); this.set(this.keys, known.trim()); }
    else { this.set(this.base, (k ? 'off' : '') + known); this.set(this.stick, k ? 'on' : ''); if (k) { const R = this.input.reach, d = Math.hypot(k.dx, k.dy), m = d > R ? R / d : 1; this.css(this.stick, 'transform', `translate(${k.x.toFixed(0)}px,${k.y.toFixed(0)}px)`); this.css(this.knob, 'transform', `translate(${(k.dx * m).toFixed(0)}px,${(k.dy * m).toFixed(0)}px)`); this.css(this.stick.firstElementChild as HTMLElement, 'rotate', d > 8 ? `${((Math.atan2(k.dy, k.dx) * 180) / Math.PI).toFixed(0)}deg` : '0deg'); this.stick.firstElementChild!.classList.toggle('go', d > 8); } }
    // 收线键：盘子跟着绳子的长短转，绳子收不动它就不转
    const d = r.len - this.len; this.len = r.len; if (Math.abs(d) < 1.2) this.turnTo -= d * 0.62; this.spin = damp(this.spin, this.turnTo, 22, rdt); this.css(this.wheel, 'rotate', `${((this.spin * 180) / Math.PI).toFixed(0)}deg`);
    const load = r.tail === 'fish' || r.tail === 'skiff' ? Math.round(clamp(r.tension) * 50) * 2 : 0; if (load !== this.taut) { this.taut = load; this.pull.style.strokeDasharray = `${load} 100`; } const w = Math.round(clamp(1 - r.len / 26) * 12); if (w !== this.roll) { this.roll = w; this.line.style.strokeWidth = String(5 + w); }
    const f = r.fray > 0.04 ? Math.round(r.fray * 20) / 20 : 0; if (f !== this.fray) { this.fray = f; this.key.style.setProperty('--f', String(f)); } const q = f * 7; this.css(this.key, 'translate', f ? `${(q * Math.sin(this.time * 61)).toFixed(1)}px ${(q * 0.7 * Math.sin(this.time * 47 + 1)).toFixed(1)}px` : '0px 0px'); this.set(this.key, `${i.reel ? 'down' : ''} ${r.tension > 0.95 ? 'hot' : r.tension > 0.55 ? 'warm' : ''}${f ? ' fray' : ''}`);
  }
  /** 鱼箱：数字一个一个跳上去；刚开始、刚变过时带着名字 */
  private boxes(s: SeaState, rdt: number) {
    const w = this.shown; if ((this.stepT -= rdt) <= 0) for (const k of ['sardine', 'mahi', 'mako'] as Kind[]) { const v = k === 'sardine' ? s.baits : s.tally[k]; if (w[k] === v) continue; if (w[k] < 0 || v < w[k]) w[k] = v; else { w[k] += Math.max(1, Math.ceil((v - w[k]) / 8)); this.anim(this.num[k].parentElement!, 'up'); if (k !== 'sardine') this.boxT = 3; } this.num[k].textContent = String(w[k]); this.stepT = 0.07; this.num[k].parentElement!.classList.toggle('none', w[k] === 0 && k !== 'sardine'); }
    this.boxT -= rdt; const empty = s.baits <= 0 && s.rope.tail !== 'bait'; this.set(this.box, `${(this.time < 14 || this.boxT > 0 || empty) && this.tagT <= 0 ? 'named' : ''}${empty ? ' empty' : ''}`); let n = 0; for (const k of TRICKS) if (s.tally.tricks[k]) n++; if (this.known !== n) { this.known = n; this.skill.innerHTML = `<b>用过的招 ${n}/${TRICKS.length}</b>` + TRICKS.map((k) => (s.tally.tricks[k] ? `<span>${TRICK[k][0]}</span>` : '<span class="no">？？？</span>')).join(''); }
  }
  /** 小圆标不压着四角的鱼箱、齿轮、摇杆、收线键：哪边近就从哪边让开，挪过去时也绕着走 */
  private dodge(x: number, y: number) { const W = this.W, H = this.H; for (const z of this.zones) if (x > z.x0 && x < z.x1 && y > z.y0 && y < z.y1) { const l = z.x0 < W - z.x1, t = z.y0 < H - z.y1, a = l ? z.x1 - x : x - z.x0, b = t ? z.y1 - y : y - z.y0; if (a < b) x += l ? a : -a; else y += t ? b : -b; } this.px = x; this.py = y; }
  /** 从船往那边走，在哪儿出的画面，小圆标就贴在哪儿；离得近又在画面里就淡掉 */
  private marking(s: SeaState, rdt: number, sea: (x: number, z: number) => number) {
    const b = s.boat, M = this.marks, hot = s.hooked?.kind === 'mako', far = (x: number, z: number) => Math.hypot(x - b.x, z - b.z);
    if ((this.pick += rdt) > 0.25) { // 挑最近的一个：新的要近出一截才换，免得来回跳
      this.pick = 0; s.schools.forEach((c, i) => { let n = 0; for (let j = 0; j < c.n; j++) n += c.on[j]!; this.alive[i] = n; }); const open = s.tally.freed, best = (k: Kind, list: { id: number; d: number }[]) => { const m = M[k]; let id = -1, d = 1e9; for (const q of list) { const e = q.d - (q.id === m.next ? 9 : 0); if (e < d) { d = e; id = q.id; } } m.next = id; };
      best('sardine', s.hooked ? [] : s.schools.filter((c, i) => this.alive[i]! > 5 && (!c.bay || open || far(c.cx, c.cz) < 30)).map((c) => ({ id: c.id, d: far(c.cx, c.cz) }))); for (const k of ['mahi', 'mako'] as const) best(k, hot || (k === 'mahi' && s.hooked) ? [] : s.fish.filter((f) => f.kind === k && f.mood !== 'gone' && f.show > 0.3 && f !== s.hooked && (!f.big || open || far(f.x, f.z) < 30)).map((f) => ({ id: f.id, d: far(f.x, f.z) }))); M.skiff.next = s.skiff.mood === 'stuck' && s.rope.tail !== 'skiff' && !s.hooked ? 0 : -1;
    }
    const W = this.W, H = this.H, S = this.safe, small = Math.min(W, H) < 500 ? 31 : 37, L = S.l + small, R = W - S.r - small, T = S.t + small, B = H - S.b - small, inside = () => this.px > L && this.px < R && this.py > T && this.py < B;
    for (const k in M) {
      const m = M[k as Mark]; if (m.id !== m.next && m.op < 0.03) { m.id = m.next; m.at = ''; } let want = 0;
      if (m.id === m.next && m.id >= 0) {
        const c = k === 'sardine' ? s.schools.find((q) => q.id === m.id) : null, f = k === 'mahi' || k === 'mako' ? s.fish.find((q) => q.id === m.id) : null; if (c) { m.wx = c.cx; m.wz = c.cz; } else if (f) { m.wx = f.x; m.wz = f.z; } else { m.wx = s.skiff.x; m.wz = s.skiff.z; }
        const d = far(m.wx, m.wz), y = sea(m.wx, m.wz) + (k === 'skiff' ? 3 : 0.8), front = this.to(m.wx, y, m.wz), off = front ? Math.max(-this.px, this.px - W, this.py - H) : 1e9, see = off < (k === 'sardine' ? 110 : k === 'skiff' ? 70 : 25); // 鱼群有一半露在画面里也算看得见
         if (see) { m.tx = clamp(this.px, L, R); m.ty = clamp(this.py - small - 6, T, B); m.ta = Math.PI / 2; want = m.hov < 9 ? clamp((d - 52) / 8) : 0; if (want > 0) m.hov += rdt; if (this.px < L || this.px > R) m.ta = this.px < L ? 2.4 : 0.74; }
        else { let lo = 0, hi = 1; for (let q = 0; q < 9; q++) { const t = (lo + hi) / 2; if (this.to(b.x + (m.wx - b.x) * t, y, b.z + (m.wz - b.z) * t) && inside()) lo = t; else hi = t; } this.to(b.x + (m.wx - b.x) * lo, y, b.z + (m.wz - b.z) * lo); m.tx = clamp(this.px, L, R); m.ty = clamp(this.py, T, B); m.ta = Math.atan2(m.ty - this.by, m.tx - this.bx); want = clamp((d - 14) / 6); }
        this.dodge(m.tx, m.ty); m.tx = this.px; m.ty = this.py;
      }
      m.on = want > 0.02;
    }
    for (const a in M) for (const c in M) { const p = M[a as Mark], q = M[c as Mark]; if (a >= c || !p.on || !q.on) continue; const dx = q.tx - p.tx, dy = q.ty - p.ty, d = Math.hypot(dx, dy), g = small * 1.6; if (d < g) { const h = Math.abs(dx) >= Math.abs(dy) || p.ty < H * 0.2 || p.ty > B - 30, e = (g - (h ? Math.abs(dx) : Math.abs(dy))) / 2, n = (h ? dx : dy) < 0 ? -1 : 1; if (h) { p.tx = clamp(p.tx - e * n, L, R); q.tx = clamp(q.tx + e * n, L, R); } else { p.ty -= e * n; q.ty += e * n; } } }
    for (const k in M) {
      const m = M[k as Mark], to = m.on && m.id === m.next ? 0.95 : 0; if (m.op < 0.03 && to) { m.x = m.tx; m.y = m.ty; m.a = m.ta; } m.op = damp(m.op, to, to ? 5 : 7, rdt); if (m.op < 0.02) { m.op = 0; this.css(m.e, 'opacity', '0'); continue; } if (m.on) m.seen += rdt;
      m.x = slide(m.x, m.tx, 9, rdt); m.y = slide(m.y, m.ty, 9, rdt); this.dodge(m.x, m.y); m.x = this.px; m.y = this.py; m.a = dampAngle(m.a, m.ta, 10, rdt); this.css(m.e, 'opacity', m.op.toFixed(2)); this.css(m.e, 'transform', `translate(${m.x.toFixed(1)}px,${m.y.toFixed(1)}px)`); this.css(m.dot, 'rotate', `${((m.a * 180) / Math.PI).toFixed(0)}deg`); const at = m.seen < 7 ? (m.x > W * 0.6 ? 'l' : 'r') : ''; if (at !== m.at) { m.at = at; m.e.className = `mark ${k} ${at}`; } if (k === 'sardine') m.e.classList.toggle('want', s.baits <= 0 && s.rope.tail !== 'bait');
    }
  }
  /** 气泡跟着说话那人的头。上头、左边、右边挑一处，不压着鱼和饵 */
  private bubble(s: SeaState, rdt: number, sea: (x: number, z: number) => number) {
    const n = this.guide.now, e = this.say; if (!n) { if (this.sayFor) { this.sayFor = null; this.set(e, ''); } return; }
    const b = s.boat, k = s.skiff, sk = n.skiff; if (sk) { if (!this.to(k.x, sea(k.x, k.z) + 2.6, k.z)) { this.px = this.W / 2; this.py = this.H; } const m = this.marks.skiff; if (this.px < 0 || this.px > this.W || this.py < 0 || this.py > this.H) { this.px = m.op > 0.3 ? m.x : clamp(this.px, 30, this.W - 30); this.py = m.op > 0.3 ? m.y - 18 : clamp(this.py, 80, this.H - 30); } } /* 人在画面外，就从边上那个圆标里喊 */ else this.to(b.x, Math.max(b.y, sea(b.x, b.z)) + 2.6, b.z); const hx = this.px, hy = this.py; const fresh = this.sayFor !== n; if (fresh) { this.sayFor = n; this.words.textContent = n.text; this.cls.delete(e); e.className = ''; this.sayW = e.offsetWidth; this.sayH = e.offsetHeight; }
    const w = this.sayW / 2, h = this.sayH / 2, W = this.W, H = this.H, S = this.safe, up = s.held && !sk ? 74 : 20, room = w + 46; let best = 1e9, bx = 0, by = 0, pick = 0; const obs = this.obs; obs.length = 0; const add = (x: number, y: number, z: number, r: number) => { if (this.to(x, sea(x, z) + y, z)) obs.push({ x: this.px, y: this.py, r }); }; for (const f of s.fish) if (f === s.hooked || f.mood === 'keen' || f.mood === 'strike') add(f.x, Math.max(0, f.y), f.z, 60); if (s.rope.tail === 'bait') add(s.bait.x, 0, s.bait.z, 24); if (this.cardT > 0) obs.push({ x: W, y: this.H * 0.26, r: 200 });
    const at: [number, number][] = [[0, -h - up], [-room, -h * 0.4 - 6], [room, -h * 0.4 - 6], [-room * 0.8, -h - up - 24], [room * 0.8, -h - up - 24]]; at.forEach(([ox, oy], i) => { const x = clamp(hx + ox, S.l + w + 10, W - S.r - w - 10), y = clamp(hy + oy, S.t + h + 62, H - S.b - h - 10); let c = i * 9 + (i === this.sayTo && !fresh ? -40 : 0) + Math.hypot(x - hx - ox, y - hy - oy) * 1.2 + (Math.abs(x - hx) < w + 14 && y + h > hy - 8 ? 160 : 0); for (const o of obs) { const g = Math.hypot(Math.max(0, Math.abs(x - o.x) - w), Math.max(0, Math.abs(y - o.y) - h)) - o.r; if (g < 0) c -= g * 2.4; } if (c < best) { best = c; bx = x; by = y; pick = i; } }); this.sayTo = pick;
    if (fresh) { this.sayX = bx - hx; this.sayY = by - hy; } this.sayX = slide(this.sayX, bx - hx, 7, rdt); this.sayY = slide(this.sayY, by - hy, 7, rdt); this.css(e, 'transform', `translate(${(hx + this.sayX - w).toFixed(1)}px,${(hy + this.sayY - h).toFixed(1)}px)`);
    // 小尾巴指着他的头
    const tail = e.lastElementChild as HTMLElement, a = Math.atan2(-this.sayY, -this.sayX), kx = Math.abs(this.sayX) / w, ky = Math.abs(this.sayY) / h, side = kx > ky, tx = side ? -Math.sign(this.sayX) * w : clamp(-this.sayX, -w + 20, w - 20), ty = side ? clamp(-this.sayY, -h + 14, h - 14) : -Math.sign(this.sayY) * h; this.css(tail, 'transform', `translate(${tx.toFixed(0)}px,${ty.toFixed(0)}px) rotate(${((a * 180) / Math.PI).toFixed(0)}deg)`); this.set(e, `on${sk ? ' skiff' : ''}${n.p === 3 ? ' now' : ''}${n.t > n.life - 0.18 ? ' out' : ''}`);
  }
}
