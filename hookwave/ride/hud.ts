// 字：尽量少，同一时刻最多一句提示加一个喊话。每件事做对两回就算学会，不再说，剩下全靠海面上的箭头和鱼身上的光圈。大键、摇杆、喊话、结果条、设置与开始页也在这儿。
import { clamp, lerp } from '../src/core/math';
import type { ActId, RideEvent, RideState } from './api';
import type { Input } from './input';
import { ink, room } from './paint';
import type { Coach, Step } from './coach';
import { FISH } from './spec';

const el = <T extends HTMLElement>(root: HTMLElement, tag: string, id: string, html = ''): T => { const e = document.createElement(tag) as T; e.id = id; e.innerHTML = html; root.append(e); return e; };
const GOLD = '#ffd23f', AQUA = '#35f0ff', RED = '#ff4d5e', PINK = '#ff3d8b';
const GEAR = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M4 7h9M19 7h1M4 17h1M11 17h9"/><circle cx="16" cy="7" r="2.6"/><circle cx="8" cy="17" r="2.6"/></svg>';
/** 指头：指尖在 (24,4) */
const HAND = '<svg viewBox="0 0 64 76"><path d="M18 40V10a7 7 0 0 1 14 0v20l3-1a6 6 0 0 1 8 3 6 6 0 0 1 9 3 6 6 0 0 1 8 6v14c0 12-8 19-20 19h-4c-8 0-12-4-16-11L8 47c-3-6 5-11 10-7Z" fill="#fff" stroke="#071427" stroke-width="5" stroke-linejoin="round"/></svg>';

type Once = 'press' | 'aim' | 'pull' | 'whip' | 'dizzy' | 'land' | 'hot' | 'over' | 'wake' | 'cut' | 'run' | 'leap' | 'charge' | 'dive';
/** 屏幕上一块字：心与半宽半高 */
interface Spot { x: number; y: number; w: number; h: number }
/** 真做反了、松早松晚了，喊一句为什么 */
const WHY: Partial<Record<ActId, string>> = { cut: '压反了！', run: '跟丢了！', leap: '松晚了！', dive: '松早了！' };
const hit = (a: Spot, b: Spot) => Math.max(Math.abs(a.x - b.x) - a.w - b.w, Math.abs(a.y - b.y) - a.h - b.h);
export class Hud {
  readonly root: HTMLElement; steady = false; onSteady: ((v: boolean) => void) | null = null; onMute: ((v: boolean) => void) | null = null; onStart: (() => void) | null = null;
  private say: HTMLElement; private pop: HTMLElement; private card: HTMLElement; private score: HTMLElement; private chain: HTMLElement; private hot: HTMLElement; private key: HTMLElement; private ring: HTMLElement; private cap: HTMLElement; private stick: HTMLElement; private pad: HTMLElement; private start: HTMLElement; private tools: HTMLElement; private guide: HTMLElement; private hand: HTMLElement; private lead: HTMLElement; private dark: HTMLElement; /** 第一条鱼手把手教 */ coach: Coach | null = null;
  /** 每件事说过几回、做对过几回 */ private told: Partial<Record<Once, number>> = {}; private done: Partial<Record<Once, number>> = {};
  /** 这一跃已经松过手，或者闪光已经过去：再说「松手」就是骗人 */ private late = false; private flash = 0; /** 线红了要松一松，凉下来才算完 */ private cool = false; private inWake = false; private idle = 0; private held = 0;
  /** 那句提示：正说着什么、摆在哪儿 */ private was = ''; private sayT = 0; private sayAt: Spot = { x: 0, y: 0, w: 0, h: 0 }; private tone = ''; private bad = 0; private dim = false; /** 上一句说完了几秒：同一句很快又冒出来，还摆在老地方 */ private old = { t: '', x: 0, y: 0, ago: 9 }; /** 两次闹之间催人反着压：正催着哪边、这一回照做了没有 */ private nud = 0; private nudT = 0; private nudA = 0;
  /** 喊话：喊了多久、摆在哪儿、多要紧；next 是等一拍再喊的那句 */ private popT = 9; private popAt: Spot = { x: 0, y: 0, w: 0, h: 0 }; private popP = 0; private popL = 1; private next: { t: number; go: () => void } | null = null;
  private shown = -1; private cardT = 0; private chainN = 1; private chainT = 9; /** 该往哪边压：箭头和落点圈在那边，喊话躲开 */ private dir = 0; private heat = -1; private cls = new Map<HTMLElement, string>();
  constructor(parent: HTMLElement, private input: Input) {
    const r = (this.root = el(parent, 'div', 'hud')); this.hot = el(r, 'div', 'hot'); this.say = el(r, 'div', 'say'); this.pop = el(r, 'div', 'pop'); this.card = el(r, 'div', 'card'); this.score = el(r, 'div', 'score'); this.chain = el(r, 'div', 'chain'); this.pad = el(r, 'div', 'pad'); this.stick = el(r, 'div', 'stick', '<b></b><i></i><b></b>'); this.key = el(r, 'div', 'key', '<u></u><i></i>'); this.ring = this.key.firstElementChild as HTMLElement; this.cap = this.key.lastElementChild as HTMLElement;
    const t = (this.tools = el(r, 'div', 'tools', `<button type="button" id="gear" aria-label="设置" aria-expanded="false">${GEAR}</button><div id="menu" data-ui></div>`)), menu = t.lastElementChild as HTMLElement, gear = t.firstElementChild as HTMLButtonElement, open = (v: boolean) => { t.classList.toggle('open', v); gear.setAttribute('aria-expanded', String(v)); }; gear.onclick = () => { open(!t.classList.contains('open')); gear.blur(); };
    const sw = (name: string, f: (v: boolean) => void) => { const b = document.createElement('button'); b.type = 'button'; b.innerHTML = `${name}<i></i>`; b.setAttribute('role', 'switch'); b.setAttribute('aria-checked', 'false'); b.onclick = () => { const v = b.getAttribute('aria-checked') !== 'true'; b.setAttribute('aria-checked', String(v)); f(v); b.blur(); }; menu.append(b); };
    sw('稳镜头', (v) => { this.steady = v; this.onSteady?.(v); }); sw('静音', (v) => this.onMute?.(v)); addEventListener('pointerdown', (e) => { if (!t.contains(e.target as Node)) open(false); }, true); window.addEventListener('keydown', (e) => { if (e.code === 'Escape') open(!t.classList.contains('open')); });
    this.guide = el(r, 'div', 'guide', `<s></s><div>${HAND}</div><p></p>`); [this.dark, this.hand, this.lead] = [...this.guide.children] as [HTMLElement, HTMLElement, HTMLElement]; this.start = el(r, 'div', 'start'); r.classList.add('idle'); this.kind(); input.onKind = () => this.kind();
  }
  /** 换了家伙，所有提示跟着换 */
  private kind() {
    const i = this.input, k = i.kind, c = this.root.classList; c.toggle('touch', k === 'touch'); ink.kind = k; ink.mouse = k === 'key' && i.mouse; const L = i.arrows ? '←' : 'A', R = i.arrows ? '→' : 'D', big = k === 'pad' ? '<kbd class="o m">A<em></em></kbd>' : ink.mouse ? '<kbd class="ms m"><em></em></kbd>' : '<kbd class="sp m">空格<em></em></kbd>';
    const pad = k === 'pad' ? `<kbd class="st"><i></i></kbd>${big}` : `<kbd class="l">${L}</kbd>${big}<kbd class="r">${R}</kbd>`; this.pad.innerHTML = pad; this.cls.clear();
    if (!this.start.classList.contains('gone')) this.start.innerHTML = `<h1>HOOKWAVE</h1><p class="sub">船拉着鱼，鱼拖着船</p><p class="go">${k === 'touch' || self !== top ? '点一下出海' : '按任意键出海'}</p>`;
  }
  begin() { if (!this.start.classList.contains('gone')) { this.start.classList.add('gone'); this.root.classList.remove('idle'); this.input.eat(); setTimeout(() => { this.start.innerHTML = ''; }, 500); this.onStart?.(); } }
  /** 重开一局 */
  reset() { this.coach?.reset(); this.told = {}; this.done = {}; this.popT = this.chainT = 9; this.cardT = this.sayT = this.flash = this.idle = this.held = this.bad = this.nud = this.nudT = this.nudA = 0; this.old.t = ''; this.shown = -1; this.chainN = 1; this.next = null; this.late = this.cool = this.inWake = false; ink.cool = false; this.word(''); }
  /** 只在变了的时候才写类名 */
  private set(e: HTMLElement, c: string) { if (this.cls.get(e) !== c) { this.cls.set(e, c); e.className = c; } }
  /** 屏幕上哪些地方不能摆字：画面边、分数与连环、触屏的大键与摇杆（或电脑上那排键帽）。返回离它们还有多远，负的就是压上了 */
  private edge(q: Spot, keys = true): number {
    const w = innerWidth, h = innerHeight, touch = this.input.kind === 'touch', tall = h > w, st = ink.st; let r = Math.min(q.x - q.w, w - q.x - q.w, q.y - q.h - st, h - (touch && tall && keys ? 150 : 0) - q.y - q.h) - 6; if (this.cardT > 0) r = Math.min(r, hit(q, { x: w / 2, y: h - (touch && tall ? 172 : 40), w: 165, h: 24 }));
    r = Math.min(r, hit(q, { x: w - 80, y: 32 + st, w: 80, h: 26 }), hit(q, { x: 70, y: 32 + st, w: 70, h: 26 })); if (!keys) return r;
    return Math.min(r, touch ? Math.min(hit(q, { x: w - 78, y: h - 78, w: 78, h: 78 }), hit(q, { x: 92, y: h - 60, w: 88, h: 60 })) : hit(q, { x: w / 2, y: h - (tall ? 44 : 40), w: 122, h: 36 }));
  }
  /** 提示：横屏三个空位在上沿、一个在按键上方，竖屏三个上下排开。出来那一刻照鱼接下来要去的地方挑好，之后不再挪，免得眼睛追着字跑；真压上鱼或人了就淡下去。low 是头顶上正演着大戏，只许摆在下面 */
  private word(t: string, tone = '', low = false, dt = 0) {
    const w = innerWidth, h = innerHeight, tall = h > w, touch = this.input.kind === 'touch', st = ink.st, fresh = t !== this.was, q = this.sayAt, o = this.old; if (fresh) { if (this.was) { o.t = this.was; o.x = q.x; o.y = q.y; o.ago = 0; } this.was = t; if (t) { this.say.textContent = t; q.w = this.say.offsetWidth / 2; q.h = this.say.offsetHeight / 2; } }
    if (t) {
      if (fresh) {
        const at: [number, number][] = tall ? [[w / 2, st + 86], [w / 2, h * 0.36], [w / 2, h - 192]] : [[w / 2, st + 32], [w * 0.29, st + 32], [w * 0.71, st + 32], [w / 2, h - (touch ? 40 : 118)]], free = (k: number) => { const [x, y] = at[k]!, p = { x, y, w: q.w, h: q.h }; let v = Math.min(24, room(x, y, q.w, q.h), Math.max(-10, room(x, y, q.w, q.h, true, 0.4) + 8), this.edge(p, !tall) >= 0 ? 99 : -20, this.popT < this.popL + 0.15 ? hit(p, this.popAt) : 99); for (const e of ink.soon) if (e.w) v = Math.min(v, hit(p, e) + 6); return v - 26 * this.lap(p, ink.hull); }; // 照此刻的快慢往后估不太准，最多扣到 -10；压在船上也扣一点
        this.bad = 0; this.dim = false; let k = at.length - 1; if (o.t === t && o.ago < 4) { q.x = o.x; q.y = o.y; } else { if (!low) { let best = -1e9; at.forEach((_, n) => { const v = free(n) - n * 3; if (v > best) { best = v; k = n; } }); } [q.x, q.y] = at[k]!; } this.say.style.left = `${q.x.toFixed(0)}px`; this.say.style.top = `${q.y.toFixed(0)}px`;
      } else { const v = room(q.x, q.y, q.w, q.h); this.bad = v < -4 ? Math.min(0.12, this.bad + dt) : v >= 0 ? Math.max(0, this.bad - dt) : this.bad; if (this.bad >= 0.06) this.dim = true; else if (this.bad <= 0) this.dim = false; }
    } else o.ago += dt;
    this.tone = tone; this.set(this.say, t ? `on ${tone}${this.dim ? ' dim' : ''}` : tone);
  }
  /** 大字喊话：挑一块接下来大半秒里离鱼、人、竿、按键、提示都远的地方（看得越远越拿不准，多留一点余地），一个字一个字砸出来，砸下去就不再挪。正喊着更要紧的就不插嘴。sky：人正抡竿、鱼正往天上去，上半边留给它，人荡过去、竿抡过去会扫到的地方也不许占；swing 是往哪边抡：镜头追着鱼转过去，人和船在画面里就往另一边、往下滑出三成屏宽，起头还可能朝反方向让一小步，都空出来；life 秒后开始淡出 */
  shout(t: string, col = '#fff', two = PINK, p = 1, sky = false, wait = 0, life = 0.74, swing = 0) {
    if (wait) { this.next = { t: wait, go: () => this.shout(t, col, two, p, sky, 0, life, swing) }; return; } if (this.popT < 0.5 && this.popP > p) return; this.next = null; const e = this.pop, w = innerWidth, h = innerHeight, q = this.popAt; this.popP = p; this.popL = life; e.innerHTML = [...t].map((c) => `<b>${c}</b>`).join(''); e.style.setProperty('--c', col); e.style.setProperty('--d', two); q.w = e.offsetWidth / 2 + 8; q.h = e.offsetHeight * 0.52; this.popT = 9;
    const m = ink.man, far = (h > w ? 0.23 : 0.17) * w, man: Spot = swing ? { x: m.x - swing * far, y: m.y + 0.15 * h, w: m.w + far, h: m.h + 0.16 * h } : ink.sweep, near: Spot = { x: m.x, y: m.y + 0.08 * h, w: m.w + (swing ? 0.1 : 0.15) * w, h: m.h + 0.08 * h }; let best = -1e9, bx = w / 2, by = h * 0.4; for (let a = 0; a <= 8; a++) for (let b = 0; b <= 8; b++) {
      const x = lerp(q.w + 4, w - q.w - 4, a / 8), y = lerp(q.h + ink.st + 4, h - q.h - 4, b / 8), c = { x, y, w: q.w, h: q.h }; let g = 34; for (const k of [0, 0.2, 0.45, 0.75]) g = Math.min(g, room(x, y, q.w, q.h, true, k) - k * 0.12 * Math.min(w, h)); g = Math.min(g, this.edge(c) + 4, hit(c, { x: w - 80, y: 32 + ink.st, w: 80, h: 26 }) - 10, this.was && this.sayT > 0 ? hit(c, this.sayAt) : 99);
      const over = this.lap(c, ink.hull);
      const v = (g < 0 ? g * 4 : g) - (this.edge(c) < -4 ? 90 : 0) - over * 20 - Math.abs(x / w - 0.5) * 22 - Math.abs(y / h - 0.4) * 26 - (!swing && this.dir * (x / w - 0.5) > 0.06 ? 14 : 0) - (sky && y < h * 0.42 ? 42 : 0) - this.lap(c, man) * (swing ? 240 : sky ? 320 : 120) - this.lap(c, near) * (swing ? 420 : 160) - (sky && !swing ? this.lap(c, ink.whirl) * 90 : 0) - this.lap(c, ink.man) * 200; if (v > best) { best = v; bx = x; by = y; } }
    q.x = bx; q.y = by; this.popT = 0; e.style.left = `${bx.toFixed(1)}px`; e.style.top = `${by.toFixed(1)}px`;
  }
  /** 这块字有几成压在 b 上 */
  private lap(a: Spot, b: Spot) { return b.w ? (Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x - a.w, b.x - b.w)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y - a.h, b.y - b.h))) / (4 * a.w * a.h) : 0; }
  private tell(k: Once) { this.told[k] = (this.told[k] ?? 0) + 1; } private ok(k: Once) { this.done[k] = (this.done[k] ?? 0) + 1; }
  /** 还要不要教：做对两回就算会了；老做不对也最多说五回，免得烦 */
  private need(k: Once, max = 5) { return (this.done[k] ?? 0) < 2 && (this.told[k] ?? 0) <= max; }
  event(e: RideEvent, s: RideState) {
    this.dir = s.phase === 'air' ? Math.sign(s.air?.off ?? 0) : s.want.steer ?? 0; const f = s.fish, HOT = '#4b1fff';
    switch (e.k) {
      case 'act': if (e.id !== 'swim') { this.tell(e.id); this.late = false; this.flash = 0; } break; case 'throw': this.tell('aim'); this.sayT = 0; break;
      case 'bite': if (s.chain === 1) this.ok('aim'); break;
      case 'win': this.sayT = 0; if (e.id !== 'leap' && e.id !== 'swim') this.ok(e.id); if (e.id === 'charge') this.shout('闪过！', AQUA, '#1b7bff'); break;
      // 只有真做反了、做晚了才说为什么；差一点没够着的，箭头自己会碎
      case 'miss': this.sayT = 0; this.word(''); if (e.wrong && WHY[e.id]) this.shout(WHY[e.id]!, RED, HOT, 3); break;
      case 'whip': this.sayT = 0; /* 拍下来之前收掉 */ /* 往哪边抡：压着哪边就往哪边，没压就抡到鱼的对面，与规则那边一样 */ this.dir = Math.abs(s.boat.lean) > 0.35 ? Math.sign(s.boat.lean) : f && (f.x - s.boat.x) * Math.cos(s.ref) - (f.z - s.boat.z) * Math.sin(s.ref) > 0 ? -1 : 1; this.ok('whip'); if (f?.act === 'leap') this.ok('leap'); this.late = true; this.shout(e.sweet ? '甩爆！' : '甩！', GOLD, RED, 2, true, 0, 0.4, this.dir); break;
      case 'dizzy': this.tell('dizzy'); break; case 'toss': this.ok('dizzy'); this.tell(e.id === 'whaleshark' ? 'over' : 'land'); this.shout(e.full ? '满甩！' : '上天！', e.full ? GOLD : '#fff', e.full ? PINK : '#1b7bff', 3, true, 0, 0.55); break;
      // 先让人看清那一口，再喊
      case 'steal': this.shout('被抢了！', PINK, HOT, 4, false, 0.3); break; case 'snatch': this.shout('抢赢了！', AQUA, PINK, 5); break; case 'over': this.shout('掀翻了！', RED, HOT, 3); break; case 'ram': this.shout('撞飞！', RED, HOT, 3); break; case 'snap': this.shout('线断了', RED, HOT, 4); break; case 'spit': this.shout('吐钩了', RED, HOT, 4); break;
      case 'pop': this.shout('嘭！', GOLD, RED, 2); break; case 'boost': this.shout('冲！', AQUA, '#1b7bff', 2); break; case 'bounce': this.shout('没接着', '#fff', RED); break;
      case 'catch': { const c = s.caught!, p = FISH[c.id], len = c.len < 1 ? `${Math.round(c.len * 100)} 厘米` : `${c.len.toFixed(1)} 米`; this.card.innerHTML = `<b>${p.name}${c.n > 1 ? `<small>×${c.n}</small>` : ''}</b><i>${len}</i>${c.chain > 1 ? `<em>${c.chain} 连环</em>` : ''}${c.record ? `<em class="new">${c.record === 'len' ? '最大' : '最高'}</em>` : ''}<u>+${c.score}</u>`; this.cardT = 2.8; if (!s.air?.bounce && !s.air?.over) this.ok('land'); /* 镜头马上推近举鱼的人，字早点让开 */ if (!s.air?.over) this.shout(e.grade === 'perfect' ? '接得稳！' : '接住！', GOLD, PINK, 2, false, 0, 0.45); }
    }
  }
  /** 此刻要不要说一句：话、颜色 */
  private line(s: RideState, pull: boolean): [string, string] {
    const f = s.fish, b = s.boat, a = s.air; if (!this.start.classList.contains('gone')) return ['', ''];
    if (this.coach?.step) return ['', '']; if (s.phase === 'cruise') return s.cast.lock >= 0 && s.pt > 0.4 && (this.done.aim ?? 0) < 3 ? ['有鱼！甩竿', 'gold'] : ['', ''];
    if (s.phase === 'air' && a) { if (a.over) return (this.told.over ?? 0) <= 2 ? ['从它底下钻过去', 'gold'] : ['', '']; if (!this.need('land') || a.steal?.sure || a.steal?.go || a.t < 0.35 || Math.abs(a.off) < a.r * 0.8) return ['', '']; return a.steal ? ['抢在它前头接', 'pink'] : ['开进圈里接住', 'gold']; }
    if (s.phase !== 'fight' || !f) return ['', '']; if (f.act === 'charge') return f.phase !== 'win' && this.need('charge') ? ['快闪开！', 'red'] : ['', '']; if (this.cool) return pull && this.need('hot') ? ['线红了，松一下', 'red'] : ['', '']; if (f.phase === 'win' || f.flash > 0.02) return ['', ''];
    if (f.act === 'swim') return this.idle > 0.45 && (this.done.pull ?? 0) < 2 ? ['按住，拉它', ''] : this.nud && this.need('press', 3) ? ['反着压，它累得快', 'aqua'] : ['', ''];
    if (f.act === 'run' && s.wake?.on) return (this.told.wake ?? 0) <= 2 ? ['借上它的浪了', 'aqua'] : ['', '']; const act = f.act; if (!this.need(act) || (act === 'leap' && this.late)) return ['', ''];
    const back = act === 'cut' && b.lean * f.side > 0.35; return [{ cut: `往${f.side < 0 ? '右' : '左'}压！`, run: '钻进它的浪', leap: '到顶就松手', dive: '按住，别松' }[act], back ? 'red' : 'gold'];
  }
  /** 哪些事算做对了、哪些话已经过时 */
  private learn(s: RideState, pull: boolean, rdt: number) {
    const f = s.fish, w = s.want, fight = s.phase === 'fight' && !!f;
    // 闪光涨过又落下去，这一跃的机会就过了
    const fl = fight && f.act === 'leap' ? f.flash : 0; if (this.flash > 0.02 && fl <= 0.02) this.late = true; if (fl > 0.02) this.sayT = 0; this.flash = fl; // 该松手了，鱼旁边会喊「松！」，上面那句让位
    // 规则说该松一松时变红，凉透了才算完：不会刚松手就又催人按住。正闹着的时候松一小口就够，不然那一招就丢了；跃起时规则要人一直拉着，不催松手
    const was = this.cool; if (fight && w.hold === false && !w.whip && s.line.heat > 0.5) this.cool = true; else if (!fight || s.line.heat < (f.act === 'cut' || f.act === 'dive' ? 0.78 : 0.45) || (f.act === 'leap' && w.hold)) this.cool = false; if (this.cool && !was) this.tell('hot'); else if (was && !this.cool && fight && s.boat.stun <= 0) this.ok('hot'); ink.cool = this.cool;
    const on = !!s.wake?.on; if (on && !this.inWake) this.tell('wake'); this.inWake = on;
    if (fight && f.act === 'swim' && !this.cool && f.daze <= 0) { if (pull) { this.idle = 0; if ((this.held += rdt) > 1.5) { this.held = 0; this.ok('pull'); } } else this.idle += rdt; } else this.idle = 0;
    // 催人反着压：每催一回算说过一次，照着压住了就算会了一回
    { const n = fight && !this.cool ? w.nudge : 0; if (n !== this.nud) { if (this.nudA > 0.25) { this.tell('press'); if (this.nudT > 0.2) this.ok('press'); } this.nud = n; this.nudT = this.nudA = 0; } else if (n) { this.nudA += rdt; if (s.boat.lean * n > 0.35) this.nudT += rdt; } }
    ink.teach = s.phase === 'dizzy' ? (this.done.dizzy ?? 0) < 3 : (this.done.whip ?? 0) < 4;
  }
  /** 手把手教的那一层：四周压暗，只亮着该按的地方，一根指头在那儿比划，上头一句大字 */
  private teach(s: RideState, verb: string) {
    const c = this.coach, k = c?.step ?? null, i = this.input, touch = i.kind === 'touch'; if (!c || !k) { this.set(this.guide, ''); return; }
    const side = k === 'steer' || k === 'ring', let_go = k === 'whip' || k === 'toss', L = c.dir < 0, key = touch ? '【' + verb + '】' : i.kind === 'pad' ? 'A 键' : ink.mouse ? '鼠标' : '空格';
    const say: Record<Step, string> = { cast: touch ? `点一下${key}` : `按一下${key}，甩竿`, pull: `按住${key}别放，拉它`, steer: `它往${L ? '右' : '左'}跑，往${L ? '左' : '右'}压住`, whip: '松手！把它甩起来', charge: `没劲了！按住${key}攒劲`, toss: '满了，松手！', ring: `往${L ? '左' : '右'}开，进圈里接住` };
    if (this.lead.textContent !== say[k]) this.lead.textContent = say[k];
    const e = (touch ? (side ? this.stick : this.key) : this.pad.children[side ? (i.kind === 'pad' ? 0 : L ? 0 : 2) : 1] ?? this.pad) as HTMLElement, q = e.getBoundingClientRect(), x = q.x + q.width / 2, y = q.y + q.height / 2, z = Math.max(q.width, q.height) * 0.62 + 10;
    this.dark.style.background = `radial-gradient(circle at ${x.toFixed(0)}px ${y.toFixed(0)}px,transparent ${z.toFixed(0)}px,rgba(4,14,32,.5) ${(z + 26).toFixed(0)}px)`; this.hand.style.left = `${x.toFixed(0)}px`; this.hand.style.top = `${(y + (touch ? 6 : 10)).toFixed(0)}px`;
    { const tall = innerHeight > innerWidth, h = this.lead.offsetHeight / 2, at = `${(touch && !tall ? innerHeight * 0.8 : Math.min(q.y - h - (touch ? 26 : 58), innerHeight * 0.76)).toFixed(0)}px`; if (this.lead.style.top !== at) this.lead.style.top = at; } // 摆在按键上头、船身那一带：不挡鱼，眼睛也不用来回跑
    this.set(this.hand, side && touch ? (L ? 'sl' : 'sr') : let_go ? 'up' : k === 'cast' || side ? 'tap' : 'hold'); this.set(this.guide, c.doing ? 'on ok' : c.waiting ? 'on' : 'on lit');
  }
  frame(s: RideState, rdt: number) {
    // 有没有在拉：看线绷没绷着，机器人玩的时候也认得出来
    const i = this.input, w = s.want, down = i.out.hold, play = this.start.classList.contains('gone'), novice = s.tally.fish < 3, pull = down || (s.phase === 'fight' ? s.line.tension > 0.32 : s.phase === 'dizzy' && s.charge > 0.02); ink.hold = pull; this.learn(s, pull, rdt); if (this.next && (this.next.t -= rdt) <= 0) this.next.go();
    // 换一句之前，上一句至少留四分之一秒；喊话刚砸下来时先不换
    const [t, tone] = this.line(s, pull); this.sayT = t ? (s.want.nudge && tone === 'aqua' ? 0.6 : 0.25) : s.phase === 'caught' ? 0 : this.sayT - rdt; /* 催反压只亮半秒多，那句话多留一会儿好读完 */ if (t || this.sayT <= 0) this.word(this.popT < 0.45 && t !== this.was ? '' : t, t ? tone : '', !!s.air?.over, rdt); else this.word(this.was, this.tone, !!s.air?.over, rdt);
    { const a = ink.words[0]!, b = ink.words[1]!; Object.assign(a, this.sayAt); if (!this.was) a.w = 0; Object.assign(b, this.popAt); if (this.popT > this.popL + 0.1) b.w = 0; } if ((this.cardT -= rdt) > 0) this.set(this.card, 'on'); else this.set(this.card, '');
    // 喊话按画面自己的时间走，慢动作里也不拖
    /* 镜头一转，人还是滑到字底下来了：字提前收掉 */ if (this.popT > 0.2 && this.lap(this.popAt, ink.man) > 0.02) this.popL = Math.min(this.popL, this.popT); if (this.popT < this.popL + 0.28) { this.popT += rdt; const p = this.popT, all = this.pop.children, out = clamp((p - this.popL) / 0.24); this.pop.style.opacity = String(1 - out); for (let k = 0; k < all.length; k++) { const q = clamp((p - k * 0.045) / 0.17), z = 1 - q, b = 1 + 0.85 * z * z - 0.22 * Math.sin(Math.min(1, q) * Math.PI) + 0.05 * Math.sin(p * 40) * (1 - clamp(p / 0.4)); (all[k] as HTMLElement).style.transform = `translateY(${(-out * 0.35).toFixed(3)}em) rotate(${((k & 1 ? 5 : -6) * (1 + z * 3)).toFixed(1)}deg) scale(${b.toFixed(3)})`; (all[k] as HTMLElement).style.opacity = q > 0 ? '1' : '0'; } } else if (this.pop.style.opacity !== '0') this.pop.style.opacity = '0';
    if (this.shown !== s.tally.score) { const d = s.tally.score - this.shown; this.shown = this.shown < 0 ? s.tally.score : this.shown + Math.sign(d) * Math.max(1, Math.ceil(Math.abs(d) * Math.min(1, rdt * 7))); this.score.textContent = String(this.shown); }
    if (s.chain !== this.chainN) { this.chainN = s.chain; this.chainT = 0; if (s.chain > 1) this.chain.innerHTML = `<b>${s.chain}</b>连环`; } this.chainT += rdt; this.set(this.chain, s.chain > 1 ? (this.chainT < 0.4 ? 'on hit' : 'on') : '');
    const heat = s.phase === 'fight' ? clamp((s.line.heat - 0.62) / 0.38) : 0, hv = heat > 0 ? Math.round(heat * (0.72 + 0.28 * Math.sin(s.t * 22)) * 20) / 20 : 0; if (hv !== this.heat) { this.heat = hv; this.hot.style.opacity = String(hv); }
    // 大键与方向：该按的亮起来，按下去的陷下去
    const live = play && s.phase !== 'caught' && s.phase !== 'lost' && s.phase !== 'cast', need = live && w.hold === true && !down && !this.cool, ease = live && this.cool && down, go = live && w.whip, st = live ? w.steer : null, nu = live ? this.nud : 0, verb = s.phase === 'cruise' || s.phase === 'cast' ? '甩竿' : s.phase === 'air' ? '接' : s.phase === 'caught' || s.phase === 'lost' ? '再来' : go || ease ? '松手' : s.phase === 'dizzy' ? '攒劲' : '拉'; this.teach(s, verb); if (i.kind === 'touch') {
      this.set(this.key, `${play ? 'on' : ''} ${down ? 'down' : ''} ${go ? 'go' : ease ? 'ease' : need && novice ? 'need' : ''}`); if (this.cap.textContent !== verb) { this.cap.textContent = verb; this.cap.classList.toggle('two', verb.length > 1); } const rp = live ? ink.ripe : 0, sc = rp > 0.02 ? (1.75 - 0.75 * rp).toFixed(3) : '0'; if (this.ring.style.scale !== sc) this.ring.style.scale = sc;
      const k = i.stick; this.set(this.stick, `${play && (k || novice) ? 'on' : ''} ${k ? 'held' : ''} ${st === -1 && !(k && k.dx < -0.3) ? 'nl' : st === 1 && !(k && k.dx > 0.3) ? 'nr' : nu < 0 ? 'hl' : nu > 0 ? 'hr' : ''} ${!k && s.air?.over && innerWidth > innerHeight ? 'faint' : ''}`); const x = k ? `${clamp(k.x, 74, innerWidth - 74)}px` : '', y = k ? `${clamp(k.y, 40, innerHeight - 40)}px` : ''; if (this.stick.style.left !== x) this.stick.style.left = x; if (this.stick.style.top !== y) this.stick.style.top = y; const tx = `${((k?.dx ?? 0) * 44).toFixed(0)}px`, kn = this.stick.children[1] as HTMLElement; if (kn.style.translate !== tx) kn.style.translate = tx;
    } else {
      // 接过一条就缩小，少占地方
      /* 鱼卡收了再升起来，别压在一起 */ this.set(this.pad, live && (this.cardT <= 0 || s.phase === 'cruise') && s.tally.fish < 6 ? (s.tally.fish > 2 ? 'on sm' : 'on') : ''); const c = this.pad.children, sx = i.out.steer; if (i.kind === 'pad') { this.set(c[0] as HTMLElement, `st ${st ? 'need' : nu ? 'hint' : ''}`); const v = `${(sx * 9).toFixed(0)}px`, n = c[0]!.firstElementChild as HTMLElement; if (n.style.translate !== v) n.style.translate = v; } else { this.set(c[0] as HTMLElement, `l ${sx < -0.2 ? 'down' : st === -1 ? 'need' : nu < 0 ? 'hint' : ''}`); this.set(c[2] as HTMLElement, `r ${sx > 0.2 ? 'down' : st === 1 ? 'need' : nu > 0 ? 'hint' : ''}`); }
      const m = c[1] as HTMLElement, tag = m.lastElementChild as HTMLElement; if (tag.textContent !== verb) tag.textContent = verb; const base = i.kind === 'pad' ? 'o m' : ink.mouse ? 'ms m' : 'sp m'; this.set(m, `${base} ${go ? 'go' : ease ? 'ease' : down ? 'down' : need ? 'need' : ''}`);
    }
  }
}
