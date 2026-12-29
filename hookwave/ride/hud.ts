// 上头一条指令（出了什么事、该做什么），两侧的大箭头，右下的大键：三样都照 cue 来，说的永远是同一件事。喊话只报喜报忧，不下命令。
import { clamp, lerp } from '../src/core/math';
import type { ActId, RideEvent, RideState } from './api';
import type { Input } from './input';
import { ink, room } from './paint';
import type { Coach } from './coach';
import { cue, cue0, type Cue } from './cue';
import { FISH } from './spec';

/** 打包的时刻，写在设置最底下：对得上他手里是哪一版 */
declare const __V__: string;
const el = <T extends HTMLElement>(root: HTMLElement, tag: string, id: string, html = ''): T => { const e = document.createElement(tag) as T; e.id = id; e.innerHTML = html; root.append(e); return e; };
const GOLD = '#ffd23f', AQUA = '#35f0ff', RED = '#ff4d5e', PINK = '#ff3d8b';
const GEAR = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M4 7h9M19 7h1M4 17h1M11 17h9"/><circle cx="16" cy="7" r="2.6"/><circle cx="8" cy="17" r="2.6"/></svg>';
/** 指头：指尖在 (24,4) */
const HAND = '<svg viewBox="0 0 64 76"><path d="M18 40V10a7 7 0 0 1 14 0v20l3-1a6 6 0 0 1 8 3 6 6 0 0 1 9 3 6 6 0 0 1 8 6v14c0 12-8 19-20 19h-4c-8 0-12-4-16-11L8 47c-3-6 5-11 10-7Z" fill="#fff" stroke="#071427" stroke-width="5" stroke-linejoin="round"/></svg>';

/** 屏幕上一块字：心与半宽半高 */
interface Spot { x: number; y: number; w: number; h: number }
/** 真做反了、松早松晚了，喊一句为什么 */
const WHY: Partial<Record<ActId, string>> = { cut: '推反了！', run: '推反了！', leap: '松晚了！', dive: '松早了！' };
/** 一枚往右的大箭头 */
const WAY = '<svg viewBox="0 0 60 100"><path d="M8 6h22l26 44-26 44H8l26-44Z"/></svg>'.repeat(3);
const hit = (a: Spot, b: Spot) => Math.max(Math.abs(a.x - b.x) - a.w - b.w, Math.abs(a.y - b.y) - a.h - b.h);
export class Hud {
  readonly root: HTMLElement; steady = false; onSteady: ((v: boolean) => void) | null = null; onMute: ((v: boolean) => void) | null = null; onStart: (() => void) | null = null;
  private box: HTMLElement; private why: HTMLElement; private act: HTMLElement; private bar: HTMLElement; private way: HTMLElement; private pop: HTMLElement; private card: HTMLElement; private score: HTMLElement; private chain: HTMLElement; private hot: HTMLElement; private key: HTMLElement; private ring: HTMLElement; private cap: HTMLElement; private stick: HTMLElement; private pad: HTMLElement; private start: HTMLElement; private tools: HTMLElement; private guide: HTMLElement; private hand: HTMLElement; private dark: HTMLElement; /** 头几回手把手教 */ coach: Coach | null = null;
  /** 此刻该干什么，主循环也看它 */ readonly now: Cue = cue0(); /** 指令那一条占着的地方 */ private boxAt: Spot = { x: 0, y: 0, w: 0, h: 0 }; private wayAt: Spot = { x: 0, y: 0, w: 0, h: 0 }; private fill = ''; private said = ''; private saidT = 0; private barK = -1;
  /** 喊话：喊了多久、摆在哪儿、多要紧；next 是等一拍再喊的那句 */ private popT = 9; private popAt: Spot = { x: 0, y: 0, w: 0, h: 0 }; private popP = 0; private popL = 1; private next: { t: number; go: () => void } | null = null;
  private shown = -1; private cardT = 0; private chainN = 1; private chainT = 9; /** 该往哪边压：箭头和落点圈在那边，喊话躲开 */ private dir = 0; private heat = -1; private cls = new Map<HTMLElement, string>();
  constructor(parent: HTMLElement, private input: Input) {
    const r = (this.root = el(parent, 'div', 'hud')); this.hot = el(r, 'div', 'hot'); this.pop = el(r, 'div', 'pop'); this.card = el(r, 'div', 'card'); this.score = el(r, 'div', 'score'); this.chain = el(r, 'div', 'chain'); this.pad = el(r, 'div', 'pad'); this.guide = el(r, 'div', 'guide', `<s></s><div>${HAND}</div>`); [this.dark, this.hand] = [...this.guide.children] as [HTMLElement, HTMLElement]; /* 压暗的那层垫在指令和大箭头底下 */ this.way = el(r, 'div', 'way', WAY); this.box = el(r, 'div', 'cue', '<small></small><b></b><u><i></i></u>'); [this.why, this.act] = [...this.box.children] as [HTMLElement, HTMLElement]; this.bar = this.box.querySelector('i')!; this.stick = el(r, 'div', 'stick', '<b></b><i></i><b></b>'); this.key = el(r, 'div', 'key', '<u></u><i></i>'); this.ring = this.key.firstElementChild as HTMLElement; this.cap = this.key.lastElementChild as HTMLElement;
    const t = (this.tools = el(r, 'div', 'tools', `<button type="button" id="gear" aria-label="设置" aria-expanded="false">${GEAR}</button><div id="menu" data-ui></div>`)), menu = t.lastElementChild as HTMLElement, gear = t.firstElementChild as HTMLButtonElement, open = (v: boolean) => { t.classList.toggle('open', v); gear.setAttribute('aria-expanded', String(v)); }; gear.onclick = () => { open(!t.classList.contains('open')); gear.blur(); };
    const sw = (name: string, f: (v: boolean) => void) => { const b = document.createElement('button'); b.type = 'button'; b.innerHTML = `${name}<i></i>`; b.setAttribute('role', 'switch'); b.setAttribute('aria-checked', 'false'); b.onclick = () => { const v = b.getAttribute('aria-checked') !== 'true'; b.setAttribute('aria-checked', String(v)); f(v); b.blur(); }; menu.append(b); };
    sw('稳镜头', (v) => { this.steady = v; this.onSteady?.(v); }); sw('静音', (v) => this.onMute?.(v)); { const v = document.createElement('small'); v.textContent = `版本 ${__V__}`; menu.append(v); } t.addEventListener('pointerup', (e) => { if (e.pointerType !== 'mouse' && !e.isPrimary) (e.target as HTMLElement).closest('button')?.click(); }); /* 另一只手还按着屏幕时，浏览器不替第二根指头补点击 */ addEventListener('pointerdown', (e) => { if (!t.contains(e.target as Node)) open(false); }, true); window.addEventListener('keydown', (e) => { if (e.code === 'Escape') open(!t.classList.contains('open')); });
    this.start = el(r, 'div', 'start'); r.classList.add('idle'); this.kind(); input.onKind = () => this.kind();
  }
  /** 换了家伙，所有提示跟着换 */
  private kind() {
    const i = this.input, k = i.kind, c = this.root.classList; c.toggle('touch', k === 'touch'); ink.kind = k; ink.mouse = k === 'key' && i.mouse; const L = i.arrows ? '←' : 'A', R = i.arrows ? '→' : 'D', big = k === 'pad' ? '<kbd class="o m">A<em></em></kbd>' : ink.mouse ? '<kbd class="ms m"><em></em></kbd>' : '<kbd class="sp m">空格<em></em></kbd>';
    const pad = k === 'pad' ? `<kbd class="st"><i></i></kbd>${big}` : `<kbd class="l">${L}</kbd>${big}<kbd class="r">${R}</kbd>`; this.pad.innerHTML = pad; this.cls.clear();
    if (!this.start.classList.contains('gone')) this.start.innerHTML = `<h1>HOOKWAVE</h1><p class="sub">船拉着鱼，鱼拖着船</p><p class="go">${k === 'touch' || self !== top ? '点一下出海' : '按任意键出海'}</p>`;
  }
  begin() { if (!this.start.classList.contains('gone')) { this.start.classList.add('gone'); this.root.classList.remove('idle'); this.input.eat(); setTimeout(() => { this.start.innerHTML = ''; }, 500); this.onStart?.(); } }
  /** 重开一局 */
  reset() { this.coach?.reset(); this.popT = this.chainT = 9; this.cardT = this.saidT = 0; this.said = ''; this.shown = -1; this.chainN = 1; this.next = null; }
  /** 只在变了的时候才写类名 */
  private set(e: HTMLElement, c: string) { if (this.cls.get(e) !== c) { this.cls.set(e, c); e.className = c; } }
  /** 屏幕上哪些地方不能摆字：画面边、分数与连环、触屏的大键与摇杆（或电脑上那排键帽）。返回离它们还有多远，负的就是压上了 */
  private edge(q: Spot, keys = true): number {
    const w = innerWidth, h = innerHeight, touch = this.input.kind === 'touch', tall = h > w, st = ink.st; let r = Math.min(q.x - q.w, w - q.x - q.w, q.y - q.h - st, h - (touch && tall && keys ? 150 : 0) - q.y - q.h) - 6; if (this.boxAt.w) r = Math.min(r, hit(q, this.boxAt)); if (this.wayAt.w) r = Math.min(r, hit(q, this.wayAt)); if (this.cardT > 0) r = Math.min(r, hit(q, { x: w / 2, y: h - (touch && tall ? 172 : 40), w: 165, h: 24 }));
    r = Math.min(r, hit(q, { x: w - 80, y: 32 + st, w: 80, h: 26 }), hit(q, { x: 70, y: 32 + st, w: 70, h: 26 })); if (!keys) return r;
    return Math.min(r, touch ? Math.min(hit(q, { x: w - 78, y: h - 78, w: 78, h: 78 }), hit(q, { x: 92, y: h - 60, w: 88, h: 60 })) : hit(q, { x: w / 2, y: h - (tall ? 44 : 40), w: 122, h: 36 }));
  }
  /** 大字喊话：挑一块接下来大半秒里离鱼、人、竿、按键、提示都远的地方（看得越远越拿不准，多留一点余地），一个字一个字砸出来，砸下去就不再挪。正喊着更要紧的就不插嘴。sky：人正抡竿、鱼正往天上去，上半边留给它，人荡过去、竿抡过去会扫到的地方也不许占；swing 是往哪边抡：镜头追着鱼转过去，人和船在画面里就往另一边、往下滑出三成屏宽，起头还可能朝反方向让一小步，都空出来；life 秒后开始淡出 */
  shout(t: string, col = '#fff', two = PINK, p = 1, sky = false, wait = 0, life = 0.74, swing = 0) {
    if (wait) { this.next = { t: wait, go: () => this.shout(t, col, two, p, sky, 0, life, swing) }; return; } if (this.popT < 0.5 && this.popP > p) return; this.next = null; const e = this.pop, w = innerWidth, h = innerHeight, q = this.popAt; this.popP = p; this.popL = life; e.innerHTML = [...t].map((c) => `<b>${c}</b>`).join(''); e.style.setProperty('--c', col); e.style.setProperty('--d', two); q.w = e.offsetWidth / 2 + 8; q.h = e.offsetHeight * 0.52; this.popT = 9;
    const m = ink.man, far = (h > w ? 0.23 : 0.17) * w, man: Spot = swing ? { x: m.x - swing * far, y: m.y + 0.15 * h, w: m.w + far, h: m.h + 0.16 * h } : ink.sweep, near: Spot = { x: m.x, y: m.y + 0.08 * h, w: m.w + (swing ? 0.1 : 0.15) * w, h: m.h + 0.08 * h }; let best = -1e9, bx = w / 2, by = h * 0.4; for (let a = 0; a <= 8; a++) for (let b = 0; b <= 8; b++) {
      const x = lerp(q.w + 4, w - q.w - 4, a / 8), y = lerp(q.h + ink.st + 4, h - q.h - 4, b / 8), c = { x, y, w: q.w, h: q.h }; let g = 34; for (const k of [0, 0.2, 0.45, 0.75]) g = Math.min(g, room(x, y, q.w, q.h, true, k) - k * 0.12 * Math.min(w, h)); g = Math.min(g, this.edge(c) + 4, hit(c, { x: w - 80, y: 32 + ink.st, w: 80, h: 26 }) - 10);
      const over = this.lap(c, ink.hull);
      const v = (g < 0 ? g * 4 : g) - (this.edge(c) < -4 ? 90 : 0) - over * 20 - Math.abs(x / w - 0.5) * 22 - Math.abs(y / h - 0.4) * 26 - (!swing && this.dir * (x / w - 0.5) > 0.06 ? 14 : 0) - (sky && y < h * 0.42 ? 42 : 0) - this.lap(c, man) * (swing ? 240 : sky ? 320 : 120) - this.lap(c, near) * (swing ? 420 : 160) - (sky && !swing ? this.lap(c, ink.whirl) * 90 : 0) - this.lap(c, ink.man) * 200; if (v > best) { best = v; bx = x; by = y; } }
    q.x = bx; q.y = by; this.popT = 0; e.style.left = `${bx.toFixed(1)}px`; e.style.top = `${by.toFixed(1)}px`;
  }
  /** 这块字有几成压在 b 上 */
  private lap(a: Spot, b: Spot) { return b.w ? (Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x - a.w, b.x - b.w)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y - a.h, b.y - b.h))) / (4 * a.w * a.h) : 0; }
  event(e: RideEvent, s: RideState) {
    this.dir = s.phase === 'air' ? Math.sign(s.air?.off ?? 0) : s.want.steer ?? 0; const f = s.fish, HOT = '#4b1fff';
    switch (e.k) {
      case 'win': if (e.id === 'charge' && !f?.more) this.shout('闪过！', AQUA, '#1b7bff'); break;
      // 只有真做反了、做晚了才说为什么；差一点没够着的不念叨
      case 'miss': if (e.wrong && WHY[e.id]) this.shout(WHY[e.id]!, RED, HOT, 3); break;
      case 'whip': /* 往哪边抡：压着哪边就往哪边，没压就抡到鱼的对面，与规则那边一样 */ this.dir = Math.abs(s.boat.lean) > 0.35 ? Math.sign(s.boat.lean) : f && (f.x - s.boat.x) * Math.cos(s.ref) - (f.z - s.boat.z) * Math.sin(s.ref) > 0 ? -1 : 1; this.shout(e.sweet ? '完美！' : '漂亮！', GOLD, RED, 2, true, 0, 0.4, this.dir); break;
      case 'toss': this.shout(e.full ? '满甩！' : '上天！', e.full ? GOLD : '#fff', e.full ? PINK : '#1b7bff', 3, true, 0.07, 0.55); break; // 晚一拍：等接鱼的箭头亮了再找空地方，免得叠在一起
      // 先让人看清那一口，再喊
      case 'steal': this.shout('被抢了！', PINK, HOT, 4, false, 0.3); break; case 'snatch': this.shout('抢赢了！', AQUA, PINK, 5); break; case 'over': this.shout('掀翻了！', RED, HOT, 3); break; case 'ram': this.shout('撞飞！', RED, HOT, 3); break; case 'snap': this.shout('线断了', RED, HOT, 4); break; case 'spit': this.shout('吐钩了', RED, HOT, 4); break;
      case 'pop': this.shout('嘭！', GOLD, RED, 2); break; case 'boost': this.shout('追上了！', AQUA, '#1b7bff', 2); break; case 'soar': if (e.peak) this.shout('飞起来！', AQUA, '#1b7bff', 1, true, 0, 0.5); break; case 'bounce': this.shout('没接着', '#fff', RED); break;
      case 'catch': { const c = s.caught!, p = FISH[c.id], len = c.len < 1 ? `${Math.round(c.len * 100)} 厘米` : `${c.len.toFixed(1)} 米`; this.card.innerHTML = `<b>${p.name}${c.n > 1 ? `<small>×${c.n}</small>` : ''}</b><i>${len}</i>${c.chain > 1 ? `<em>${c.chain} 连环</em>` : ''}${c.record ? `<em class="new">${c.record === 'len' ? '最大' : '最高'}</em>` : ''}<u>+${c.score}</u>`; this.cardT = 2.8; /* 镜头马上推近举鱼的人，字早点让开 */ if (!s.air?.over) this.shout(e.grade === 'perfect' ? '接得稳！' : '接住！', GOLD, PINK, 2, false, 0, 0.45); }
    }
  }
  /** 手把手教的那一层：四周压暗，只亮着该按的地方，一根指头在那儿比划。字还是上头那一条 */
  private teach(c: Cue) {
    const on = !!this.coach?.waiting, i = this.input, touch = i.kind === 'touch'; if (!on) { this.set(this.guide, ''); return; }
    const L = c.dir < 0, e = (touch ? (c.dir ? this.stick : this.key) : this.pad.children[c.dir ? (i.kind === 'pad' ? 0 : L ? 0 : 2) : 1] ?? this.pad) as HTMLElement, q = e.getBoundingClientRect(), x = q.x + q.width / 2, y = q.y + q.height / 2, z = Math.max(q.width, q.height) * 0.62 + 10;
    this.dark.style.background = `radial-gradient(circle at ${x.toFixed(0)}px ${y.toFixed(0)}px,transparent ${z.toFixed(0)}px,rgba(4,14,32,.42) ${(z + 30).toFixed(0)}px)`; const kx = touch && !c.dir ? q.width * 0.3 : 0, ky = touch ? (c.dir ? q.height * 0.32 : q.height * 0.34) : -10; this.hand.style.left = `${(x - kx).toFixed(0)}px`; this.hand.style.top = `${(y - ky).toFixed(0)}px`;
    this.set(this.hand, `${c.dir ? (touch ? (L ? 'sl' : 'sr') : 'hold') : c.verb === 'release' && i.out.hold ? 'up' : c.verb === 'hold' ? 'hold' : 'tap'}${touch ? (c.dir ? ' over' : ' from') : ''}`); this.set(this.guide, 'on');
  }
  /** 上头那一条：金的是现在就做，青的是做对了、保持住，红的是松手，深蓝的是不用动。话变了就换；同一个动作换说法，上一句至少留三分之一秒，免得闪 */
  private order(c: Cue, play: boolean, rdt: number) {
    const on = play && !!c.say, key = c.why + c.say; this.saidT += rdt;
    if (on && key !== this.said && (c.verb === 'release' || this.box.dataset.v !== c.verb || this.saidT > 0.34)) { this.said = key; this.saidT = 0; this.why.textContent = c.why; this.act.textContent = c.say; this.box.dataset.v = c.verb; this.box.style.setProperty('--n', String(c.say.length)); const w = innerWidth / 2, q = this.boxAt; q.w = this.box.offsetWidth / 2; q.h = this.box.offsetHeight / 2; q.x = w; q.y = this.box.offsetTop + q.h; }
    if (!on) { this.boxAt.w = 0; if (!play || this.saidT > 0.2) this.said = ''; } const tone = c.verb === 'release' ? 'go' : c.verb === 'keep' && c.id !== 'still' ? 'rest' : c.ok ? 'ok' : 'do'; this.set(this.box, on ? `on ${tone}${this.coach?.waiting ? ' big' : c.id === 'catch' || c.id === 'still' ? ' sky' : ''}${c.dir < 0 ? ' l' : c.dir > 0 ? ' r' : ''}` : '');
    const k = on && c.k > 0.01 ? Math.round(clamp(c.k) * 60) / 60 : 0; if (k !== this.barK) { this.barK = k; this.bar.style.transform = `scaleX(${k})`; }
    // 两侧的大箭头：推对了三枚全变青，做到几成看上头那一条
    this.set(this.way, on && c.dir ? `on ${c.dir < 0 ? 'l' : 'r'} ${c.ok ? (this.lap(this.wayAt, ink.hull) > 0.04 || this.lap(this.wayAt, ink.man) > 0.02 ? 'ok dim' : 'ok') : ''}` : (this.cls.get(this.way) ?? 'r').replace('on ', '')); /* 淡出时留在原来那边，别在另一边闪一下反的 */ const q = this.wayAt; if (on && c.dir) { const e = this.way.getBoundingClientRect(); q.w = e.width / 2; q.h = e.height / 2; q.x = e.x + q.w; q.y = e.y + q.h; } else q.w = 0; this.input.way = q.w ? { ...q, dir: c.dir } : null;
  }
  frame(s: RideState, rdt: number) {
    const i = this.input, down = i.out.hold, play = this.start.classList.contains('gone'), novice = s.tally.fish < 3, c = cue(s, i.out, this.now); this.dir = c.dir; ink.hold = down; ink.go = c.verb === 'release'; if (this.next && (this.next.t -= rdt) <= 0) this.next.go(); this.order(c, play, rdt);
    if ((this.cardT -= rdt) > 0) this.set(this.card, 'on'); else this.set(this.card, '');
    // 喊话按画面自己的时间走，慢动作里也不拖
    /* 镜头一转，人还是滑到字底下来了：字提前收掉 */ if (this.popT > 0.2 && this.lap(this.popAt, ink.man) > 0.02) this.popL = Math.min(this.popL, this.popT); if (this.popT < this.popL + 0.28) { this.popT += rdt; const p = this.popT, all = this.pop.children, out = clamp((p - this.popL) / 0.24); this.pop.style.opacity = String(1 - out); for (let k = 0; k < all.length; k++) { const q = clamp((p - k * 0.045) / 0.17), z = 1 - q, b = 1 + 0.85 * z * z - 0.22 * Math.sin(Math.min(1, q) * Math.PI) + 0.05 * Math.sin(p * 40) * (1 - clamp(p / 0.4)); (all[k] as HTMLElement).style.transform = `translateY(${(-out * 0.35).toFixed(3)}em) rotate(${((k & 1 ? 5 : -6) * (1 + z * 3)).toFixed(1)}deg) scale(${b.toFixed(3)})`; (all[k] as HTMLElement).style.opacity = q > 0 ? '1' : '0'; } } else if (this.pop.style.opacity !== '0') this.pop.style.opacity = '0';
    if (this.shown !== s.tally.score) { const d = s.tally.score - this.shown; this.shown = this.shown < 0 ? s.tally.score : this.shown + Math.sign(d) * Math.max(1, Math.ceil(Math.abs(d) * Math.min(1, rdt * 7))); this.score.textContent = String(this.shown); }
    if (s.chain !== this.chainN) { this.chainN = s.chain; this.chainT = 0; if (s.chain > 1) this.chain.innerHTML = `<b>${s.chain}</b>连环`; } this.chainT += rdt; this.set(this.chain, s.chain > 1 ? (this.chainT < 0.4 ? 'on hit' : 'on') : '');
    const heat = s.phase === 'fight' ? clamp((s.line.heat - 0.62) / 0.38) : 0, hv = heat > 0 ? Math.round(heat * (0.72 + 0.28 * Math.sin(s.t * 22)) * 20) / 20 : 0; if (hv !== this.heat) { this.heat = hv; this.hot.style.opacity = String(hv); }
    // 大键上的字就是此刻该怎么对它：按住、松手。该按没按是金的，按对了是青的，该松是红的，没它的事就暗下去
    const st = c.dir, tone = !play || c.hold === null ? 'idle' : c.verb === 'release' ? 'go' : down ? 'down' : 'need', verb = c.verb === 'tap' ? '甩竿' : c.verb === 'release' ? (down ? '松手' : '按') : c.hold ? '按住' : s.calm > 0 ? (down ? '歇着' : '甩竿') : ''; this.teach(c);
    if (i.kind === 'touch') {
      this.set(this.key, `${play ? 'on' : ''} ${tone}`); if (this.cap.textContent !== verb) this.cap.textContent = verb; const rp = c.id === 'charge' || c.id === 'toss' ? c.k : 0, sc = rp > 0.02 ? `${(rp * 360).toFixed(0)}deg` : '0deg'; if (this.fill !== sc) { this.fill = sc; this.ring.style.setProperty('--k', sc); }
      const k = i.stick; this.set(this.stick, `${play && (k || st || novice || s.calm > 0) ? 'on' : ''} ${k ? 'held' : ''} ${st < 0 ? 'nl' : st > 0 ? 'nr' : ''} ${st && c.ok ? 'ok' : ''}`); const x = k && !k.fixed ? `${clamp(k.x, 92, innerWidth - 92)}px` : '', y = k && !k.fixed ? `${clamp(k.y, 48, innerHeight - 48)}px` : ''; if (this.stick.style.left !== x) this.stick.style.left = x; if (this.stick.style.top !== y) this.stick.style.top = y; const tx = `${((k?.dx ?? 0) * 50).toFixed(0)}px`, kn = this.stick.children[1] as HTMLElement; if (kn.style.translate !== tx) kn.style.translate = tx;
    } else {
      this.set(this.pad, play && (this.cardT <= 0 || s.phase === 'cruise') ? (s.tally.fish > 2 ? 'on sm' : 'on') : ''); const q = this.pad.children, sx = i.out.steer; if (i.kind === 'pad') { this.set(q[0] as HTMLElement, `st ${st ? (c.ok ? 'down' : 'need') : ''}`); const v = `${(sx * 9).toFixed(0)}px`, n = q[0]!.firstElementChild as HTMLElement; if (n.style.translate !== v) n.style.translate = v; } else { this.set(q[0] as HTMLElement, `l ${sx < -0.2 ? 'down' : st < 0 ? 'need' : ''}`); this.set(q[2] as HTMLElement, `r ${sx > 0.2 ? 'down' : st > 0 ? 'need' : ''}`); }
      const m = q[1] as HTMLElement, tag = m.lastElementChild as HTMLElement; if (tag.textContent !== verb) tag.textContent = verb; const base = i.kind === 'pad' ? 'o m' : ink.mouse ? 'ms m' : 'sp m'; this.set(m, `${base} ${tone}`);
    }
  }
}
