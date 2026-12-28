// 字：尽量少。头两回见到一种闹法时说一句该干嘛，之后只剩海面上的箭头和鱼身上的光圈。大键、摇杆、喊话、结果条、设置与开始页也在这儿。
import { clamp, lerp } from '../src/core/math';
import type { RideEvent, RideState } from './api';
import type { Input } from './input';
import { ink } from './paint';
import { FISH } from './spec';

const el = <T extends HTMLElement>(root: HTMLElement, tag: string, id: string, html = ''): T => { const e = document.createElement(tag) as T; e.id = id; e.innerHTML = html; root.append(e); return e; };
const GOLD = '#ffd23f', AQUA = '#35f0ff', RED = '#ff4d5e', PINK = '#ff3d8b';
const GEAR = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M4 7h9M19 7h1M4 17h1M11 17h9"/><circle cx="16" cy="7" r="2.6"/><circle cx="8" cy="17" r="2.6"/></svg>';
/** 开始页的两幅小动画：左右压船；按住拉、圈合上就松 */
const STEER = '<svg viewBox="0 0 240 132"><g class="w"><path d="M20 -30v60M70 -10v70M190 -20v60M225 10v60M20 60v60M70 90v60M190 70v60M225 110v50"/></g><g class="bt"><path class="fo" d="M-15 40q-12 16 -20 34M15 40q12 16 20 34"/><path class="hu" d="M0 -46C16 -28 19 -4 16 34H-16C-19 -4 -16 -28 0 -46Z"/><path class="in" d="M0 -33C10 -20 12 -2 10 27H-10C-12 -2 -10 -20 0 -33Z"/><g class="ma"><ellipse cx="0" cy="0" rx="13" ry="8"/><circle cx="0" cy="-2" r="7"/></g></g><path class="ar l" d="M14 66l26 -24v13h22v22H40v13z"/><path class="ar r" d="M226 66l-26 -24v13h-22v22h22v13z"/></svg>';
const TUG = '<svg viewBox="0 0 240 132"><path class="se" d="M0 98q15 -8 30 0t30 0 30 0 30 0 30 0 30 0 30 0 30 0V132H0Z"/><g class="bo"><path class="hu" d="M14 92h70l-10 20H28Z"/><path class="ma" d="M44 92l4 -22 10 0 2 22z"/><circle class="ma" cx="54" cy="60" r="8"/><path class="ro" d="M56 76L92 42"/></g><path class="li" d="M92 42L170 92"/><g class="fi"><path d="M-22 0C-12 -13 10 -13 20 0 10 13 -12 13 -22 0Z"/><path d="M16 0l16 -11v22z"/><circle cx="-13" cy="-2" r="2"/></g><circle class="ri" cx="172" cy="92" r="30"/><path class="ra" d="M172 50v-16M202 62l12 -12M142 62l-12 -12M214 92h16M130 92h-16"/></svg>';

type Once = 'aim' | 'pull' | 'whip' | 'dizzy' | 'land' | 'hot' | 'over' | 'cut' | 'run' | 'leap' | 'charge' | 'dive';
export class Hud {
  readonly root: HTMLElement; steady = false; onSteady: ((v: boolean) => void) | null = null; onMute: ((v: boolean) => void) | null = null; onStart: (() => void) | null = null;
  private say: HTMLElement; private pop: HTMLElement; private card: HTMLElement; private score: HTMLElement; private chain: HTMLElement; private hot: HTMLElement; private key: HTMLElement; private ring: HTMLElement; private cap: HTMLElement; private stick: HTMLElement; private pad: HTMLElement; private start: HTMLElement; private tools: HTMLElement;
  private seen: Partial<Record<Once, number>> = {}; private was = ''; private slot = 0; private sayX = 0; private shown = -1; private cardT = 0; private chainN = 1; private chainT = 9; private popT = 9; private popX = 0; private popY = 0; private popW = 0; private popH = 0; private aimX = 0; private aimY = 0; private sky = false; /** 该往哪边压：箭头和落点圈在那边，喊话躲开 */ private dir = 0; private popP = 0; private heat = -1; private cls = new Map<HTMLElement, string>(); private sayT = 0;
  constructor(parent: HTMLElement, private input: Input) {
    const r = (this.root = el(parent, 'div', 'hud')); this.hot = el(r, 'div', 'hot'); this.say = el(r, 'div', 'say'); this.pop = el(r, 'div', 'pop'); this.card = el(r, 'div', 'card'); this.score = el(r, 'div', 'score'); this.chain = el(r, 'div', 'chain'); this.pad = el(r, 'div', 'pad'); this.stick = el(r, 'div', 'stick', '<b></b><i></i><b></b>'); this.key = el(r, 'div', 'key', '<u></u><i></i>'); this.ring = this.key.firstElementChild as HTMLElement; this.cap = this.key.lastElementChild as HTMLElement;
    const t = (this.tools = el(r, 'div', 'tools', `<button type="button" id="gear" aria-label="设置" aria-expanded="false">${GEAR}</button><div id="menu" data-ui></div>`)), menu = t.lastElementChild as HTMLElement, gear = t.firstElementChild as HTMLButtonElement, open = (v: boolean) => { t.classList.toggle('open', v); gear.setAttribute('aria-expanded', String(v)); }; gear.onclick = () => { open(!t.classList.contains('open')); gear.blur(); };
    const sw = (name: string, f: (v: boolean) => void) => { const b = document.createElement('button'); b.type = 'button'; b.innerHTML = `${name}<i></i>`; b.setAttribute('role', 'switch'); b.setAttribute('aria-checked', 'false'); b.onclick = () => { const v = b.getAttribute('aria-checked') !== 'true'; b.setAttribute('aria-checked', String(v)); f(v); b.blur(); }; menu.append(b); };
    sw('稳镜头', (v) => { this.steady = v; this.onSteady?.(v); }); sw('静音', (v) => this.onMute?.(v)); addEventListener('pointerdown', (e) => { if (!t.contains(e.target as Node)) open(false); }, true); window.addEventListener('keydown', (e) => { if (e.code === 'Escape') open(!t.classList.contains('open')); });
    this.start = el(r, 'div', 'start'); r.classList.add('idle'); this.kind(); input.onKind = () => this.kind();
  }
  /** 换了家伙，所有提示跟着换 */
  private kind() {
    const i = this.input, k = i.kind, c = this.root.classList; c.toggle('touch', k === 'touch'); ink.kind = k; ink.mouse = k === 'key' && i.mouse; const L = i.arrows ? '←' : 'A', R = i.arrows ? '→' : 'D', big = k === 'pad' ? '<kbd class="o m">A</kbd>' : ink.mouse ? '<kbd class="ms m"></kbd>' : '<kbd class="sp m"></kbd>';
    const pad = k === 'pad' ? `<kbd class="st"><i></i></kbd>${big}` : `<kbd class="l">${L}</kbd>${big}<kbd class="r">${R}</kbd>`; this.pad.innerHTML = pad; this.cls.clear();
    const steer = k === 'touch' ? '<span class="th"><i></i></span>' : k === 'pad' ? '<kbd class="st"><i></i></kbd>' : `<kbd class="l">${L}</kbd><kbd class="r">${R}</kbd>`, hold = k === 'touch' ? '<span class="bt"></span>' : big, html = `<h1>HOOKWAVE</h1><p class="sub">船拉着鱼，鱼拖着船</p><div class="how"><figure class="a">${STEER}<div>${steer}</div><figcaption>压哪边，船切哪边</figcaption></figure><figure class="b">${TUG}<div>${hold}</div><figcaption>按住拉，圈合上就松手</figcaption></figure></div><p class="go">${k === 'touch' ? '点一下出海' : '按任意键出海'}</p>`; if (!this.start.classList.contains('gone')) this.start.innerHTML = html;
  }
  begin() { if (!this.start.classList.contains('gone')) { this.start.classList.add('gone'); this.root.classList.remove('idle'); this.input.eat(); setTimeout(() => { this.start.innerHTML = ''; }, 500); this.onStart?.(); } }
  /** 重开一局 */
  reset() { this.seen = {}; this.popT = 9; this.cardT = 0; this.shown = -1; }
  /** 只在变了的时候才写类名 */
  private set(e: HTMLElement, c: string) { if (this.cls.get(e) !== c) { this.cls.set(e, c); e.className = c; } }
  private word(t: string, tone = '', high = false) {
    const w = innerWidth, h = innerHeight, tall = h > w, fresh = t !== this.was; if (fresh) { this.was = t; if (t) { this.say.textContent = t; this.sayX = 0; } }
    // 竖屏三个空位：上沿、中间偏上、按键上方，挑离鱼和人都远的；真压上了才换
    if (t && tall) { const at = (k: number) => (k === 0 ? ink.st + 86 : k === 1 ? h * 0.36 : h - 172), free = (k: number) => { const y = at(k); return Math.min(ink.on ? Math.abs(y - ink.y) - ink.r - 22 : 99, Math.max(ink.py - 34 - y, y - ink.py - 100) - 22, 30) - k * 4; }; let k = fresh ? 0 : this.slot; if (fresh || free(k) < -4) { let best = free(k) + (fresh ? 0 : 14); for (let n = 0; n < 3; n++) if (free(n) > best) { best = free(n); k = n; } } if (fresh || k !== this.slot) { this.slot = k; this.say.style.left = ''; this.say.style.top = `${(at(k) - 20).toFixed(0)}px`; } }
    // 横屏总在上沿：鱼在天上时躲到鱼的另一侧，绝不压在船和人身上
    else if (t) { const near = ink.on && ink.y - ink.r < 84, u = ink.x / w; const x = !near ? (high ? this.sayX || (u < 0.5 ? 1 : -1) : this.sayX) : this.sayX > 0 && u < 0.6 ? 1 : this.sayX < 0 && u > 0.4 ? -1 : u < 0.5 ? 1 : -1; if (x !== this.sayX || fresh || !this.say.style.left) { this.sayX = x; this.say.style.top = ''; this.say.style.left = `${50 + x * 21}%`; } }
    this.set(this.say, t ? `on ${tone}` : tone);
  }
  /** 大字喊话：挑一块离鱼和人都远的地方，一个字一个字砸出来。正喊着更要紧的就不插嘴 */
  shout(t: string, col = '#fff', two = PINK, p = 1, /** 鱼正要往天上去：上半边留给它 */ sky = false) {
    if (this.popT < 0.5 && this.popP > p) return; const e = this.pop, w = innerWidth, h = innerHeight; this.popT = 0; this.popP = p; e.innerHTML = [...t].map((c) => `<b>${c}</b>`).join(''); e.style.setProperty('--c', col); e.style.setProperty('--d', two); this.popW = Math.min(w * 0.46, e.offsetWidth / 2 + 10); this.popH = e.offsetHeight * 0.5; this.sky = sky; this.popX = w / 2; this.popY = h * 0.4; this.spot(false); this.popX = this.aimX; this.popY = this.aimY; e.style.left = `${this.popX.toFixed(1)}px`; e.style.top = `${this.popY.toFixed(1)}px`;
  }
  /** 字框离鱼、离人还有多远，负的就是压上了 */
  private gap(x: number, y: number) { const h = innerHeight, r = ink.r * 0.85 + (ink.teach ? 14 : 0), f = ink.on ? Math.max(Math.abs(x - ink.x) - r - this.popW, Math.abs(y - ink.y) - r - this.popH) : 1e3; return Math.min(f, Math.max(Math.abs(x - ink.px) - h * 0.05 - this.popW, Math.abs(y - ink.py - h * 0.04) - h * 0.09 - this.popH), 46); }
  /** 在画面里撒一把格子挑地方；live 是喊到一半镜头转了、字压上了，就近让开 */
  private spot(live: boolean) {
    const w = innerWidth, h = innerHeight, tall = h > w, touch = this.input.kind === 'touch', W = this.popW, H = this.popH, y0 = (tall ? 112 : 58) + H, y1 = h - (touch ? (tall ? 252 : 58) : 84) - H; let best = -1e9;
    for (let a = 0; a < 5; a++) for (let b = 0; b < 6; b++) { const x = clamp(w * (0.14 + a * 0.18), W + 6, w - W - 6), y = lerp(y0, y1, b / 5); if (this.sky && y < h * 0.4) continue; if (touch && !tall && y + H > h - 150 && (x - W < 172 || x + W > w - 150)) continue; const g = this.gap(x, y), v = (g < 0 ? g * 3 : g) - (live ? Math.hypot(x - this.popX, y - this.popY) * 0.25 : (tall ? 0 : 24 - Math.abs(x / w - 0.5) * 60) + Math.abs(y / h - 0.42) * 30) - (this.dir * (x / w - 0.5) > 0.06 ? (tall ? 20 : 60) : 0); if (v > best) { best = v; this.aimX = x; this.aimY = y; } }
  }
  /** 喊话还在，镜头一转鱼或人撞上来了：字往旁边让 */
  private nudge(dt: number) {
    if (this.popT < 0.72 && this.gap(this.popX, this.popY) < 2) this.spot(true); const k = 1 - Math.exp(-dt * 13), dx = (this.aimX - this.popX) * k, dy = (this.aimY - this.popY) * k; if (Math.abs(dx) + Math.abs(dy) < 0.15) return;
    this.popX += dx; this.popY += dy; this.pop.style.left = `${this.popX.toFixed(1)}px`; this.pop.style.top = `${this.popY.toFixed(1)}px`;
  }
  private once(k: Once) { this.seen[k] = (this.seen[k] ?? 0) + 1; }
  event(e: RideEvent, s: RideState) {
    this.dir = s.phase === 'air' ? Math.sign(s.air?.off ?? 0) : s.want.steer ?? 0;
    switch (e.k) {
      case 'act': if (e.id !== 'swim') this.once(e.id); break; case 'throw': this.once('aim'); this.sayT = 0; break; case 'dizzy': this.once('dizzy'); break;
      case 'whip': this.once('whip'); this.shout(e.sweet ? '甩爆！' : '甩！', GOLD, RED, 2, true); break; case 'toss': this.once('land'); if (e.id === 'whaleshark') this.once('over'); this.shout(e.full ? '满甩！' : '上天！', e.full ? GOLD : '#fff', e.full ? PINK : '#1b7bff', 3, true); break;
      case 'steal': this.shout('被抢了！', PINK, '#4b1fff', 4); break; case 'snatch': this.shout('抢赢了！', AQUA, PINK, 5); break; case 'over': this.shout('掀翻了！', RED, '#4b1fff', 3); break; case 'ram': this.shout('撞飞！', RED, '#4b1fff', 3); break; case 'snap': this.shout('线断了', RED, '#4b1fff', 4); break; case 'spit': this.shout('吐钩了', RED, '#4b1fff', 4); break;
      case 'win': if (e.id === 'charge') this.shout('闪过！', AQUA, '#1b7bff'); break; case 'pop': this.shout('嘭！', GOLD, RED, 2); break; case 'boost': this.shout('冲！', AQUA, '#1b7bff', 2); break; case 'bounce': this.shout('没接着', '#fff', RED); break;
      case 'catch': { const c = s.caught!, p = FISH[c.id], len = c.len < 1 ? `${Math.round(c.len * 100)} 厘米` : `${c.len.toFixed(1)} 米`; this.card.innerHTML = `<b>${p.name}${c.n > 1 ? `<small>×${c.n}</small>` : ''}</b><i>${len}</i>${c.chain > 1 ? `<em>${c.chain} 连环</em>` : ''}${c.record ? `<em class="new">${c.record === 'len' ? '最大' : '最高'}</em>` : ''}<u>+${c.score}</u>`; this.cardT = 2.8; if (!s.air?.over) this.shout(e.grade === 'perfect' ? '接得稳！' : '接住！', GOLD, PINK, 2, true); }
    }
  }
  /** 此刻要不要说一句。一种事只说头两回 */
  private line(s: RideState): [string, string] {
    const n = (k: Once) => this.seen[k] ?? 0, f = s.fish, down = this.input.out.hold; if (!this.start.classList.contains('gone')) return ['', ''];
    if (s.phase === 'cruise' && n('aim') < 2) return [s.cast.lock >= 0 ? '松手，甩出去' : s.want.hold ? '按住，瞄准' : s.shades.length ? '开过去' : '', s.cast.lock >= 0 ? 'gold' : ''];
    if (s.phase === 'air' && s.air) { if (s.air.over) return n('over') < 2 ? ['从它底下钻过去', 'gold'] : ['', '']; return n('land') <= 2 && !s.air.steal?.sure && s.air.t > 0.35 ? [s.air.steal ? '抢在它前头接' : '开进圈里接住', s.air.steal ? 'pink' : 'gold'] : ['', '']; }
    if (s.phase !== 'fight' || !f) return ['', '']; if (s.line.heat > 0.72 && n('hot') < 160) { this.once('hot'); return ['线红了，松一下', 'red']; } if (f.phase === 'win' || f.flash > 0.02) return ['', ''];
    if (f.act === 'swim') return !n('cut') && !down && s.pt > 0.2 ? ['按住，拉它', ''] : ['', '']; if (n(f.act) > 2) return ['', ''];
    return [{ cut: `往${f.side < 0 ? '右' : '左'}压！`, run: '钻进它的浪', leap: '到顶就松手', charge: '快闪开！', dive: '按住，别松' }[f.act], f.act === 'charge' ? 'red' : 'gold'];
  }
  frame(s: RideState, rdt: number) {
    const i = this.input, w = s.want, down = i.out.hold, play = this.start.classList.contains('gone'), novice = s.tally.fish < 3; ink.hold = down; ink.teach = (this.seen.whip ?? 0) + (this.seen.dizzy ?? 0) < 7; const [t, tone] = this.line(s); this.sayT = t ? 0.25 : s.phase === 'caught' ? 0 : this.sayT - rdt; if (t || this.sayT <= 0) this.word(this.popT < 0.7 && t !== this.was ? '' : t, t ? tone : '', s.phase === 'air' || s.fish?.act === 'leap');
    if ((this.cardT -= rdt) > 0) this.set(this.card, 'on'); else this.set(this.card, '');
    // 喊话按画面自己的时间走，慢动作里也不拖
    if (this.popT < 1.05) { this.nudge(rdt); this.popT += rdt; const p = this.popT, all = this.pop.children, out = clamp((p - 0.72) / 0.3); this.pop.style.opacity = String(1 - out); for (let k = 0; k < all.length; k++) { const q = clamp((p - k * 0.045) / 0.17), z = 1 - q, b = 1 + 1.9 * z * z - 0.22 * Math.sin(Math.min(1, q) * Math.PI) + 0.05 * Math.sin(p * 40) * (1 - clamp(p / 0.4)); (all[k] as HTMLElement).style.transform = `translateY(${(-out * 0.35).toFixed(3)}em) rotate(${((k & 1 ? 5 : -6) * (1 + z * 3)).toFixed(1)}deg) scale(${b.toFixed(3)})`; (all[k] as HTMLElement).style.opacity = q > 0 ? '1' : '0'; } } else if (this.pop.style.opacity !== '0') this.pop.style.opacity = '0';
    if (this.shown !== s.tally.score) { const d = s.tally.score - this.shown; this.shown = this.shown < 0 ? s.tally.score : this.shown + Math.sign(d) * Math.max(1, Math.ceil(Math.abs(d) * Math.min(1, rdt * 7))); this.score.textContent = String(this.shown); }
    if (s.chain !== this.chainN) { this.chainN = s.chain; this.chainT = 0; if (s.chain > 1) this.chain.innerHTML = `<b>${s.chain}</b>连环`; } this.chainT += rdt; this.set(this.chain, s.chain > 1 ? (this.chainT < 0.4 ? 'on hit' : 'on') : '');
    const heat = s.phase === 'fight' ? clamp((s.line.heat - 0.62) / 0.38) : 0, hv = heat > 0 ? Math.round(heat * (0.72 + 0.28 * Math.sin(s.t * 22)) * 20) / 20 : 0; if (hv !== this.heat) { this.heat = hv; this.hot.style.opacity = String(hv); }
    // 大键与方向：该按的亮起来，按下去的陷下去
    const live = play && s.phase !== 'caught' && s.phase !== 'lost' && s.phase !== 'cast', need = live && w.hold === true && !down, go = live && w.whip, st = live ? w.steer : null; if (i.kind === 'touch') {
      this.set(this.key, `${play ? 'on' : ''} ${down ? 'down' : ''} ${go ? 'go' : need && novice ? 'need' : ''}`); const c = go ? '松' : '拉'; if (this.cap.textContent !== c) this.cap.textContent = c; const rp = live ? ink.ripe : 0, sc = rp > 0.02 ? (1.75 - 0.75 * rp).toFixed(3) : '0'; if (this.ring.style.scale !== sc) this.ring.style.scale = sc;
      const k = i.stick; this.set(this.stick, `${play && (k || novice) ? 'on' : ''} ${k ? 'held' : ''} ${st === -1 && !(k && k.dx < -0.3) ? 'nl' : st === 1 && !(k && k.dx > 0.3) ? 'nr' : ''}`); const x = k ? `${clamp(k.x, 74, innerWidth - 74)}px` : '', y = k ? `${clamp(k.y, 40, innerHeight - 40)}px` : ''; if (this.stick.style.left !== x) this.stick.style.left = x; if (this.stick.style.top !== y) this.stick.style.top = y; const tx = `${((k?.dx ?? 0) * 44).toFixed(0)}px`, kn = this.stick.children[1] as HTMLElement; if (kn.style.translate !== tx) kn.style.translate = tx;
    } else {
      // 接过一条就缩小，少占地方
      this.set(this.pad, live && (novice || s.phase === 'cruise' && s.tally.fish < 4) ? (s.tally.fish ? 'on sm' : 'on') : ''); const c = this.pad.children, sx = i.out.steer; if (i.kind === 'pad') { this.set(c[0] as HTMLElement, `st ${st ? 'need' : ''}`); const v = `${(sx * 9).toFixed(0)}px`, n = c[0]!.firstElementChild as HTMLElement; if (n.style.translate !== v) n.style.translate = v; } else { this.set(c[0] as HTMLElement, `l ${sx < -0.2 ? 'down' : st === -1 ? 'need' : ''}`); this.set(c[2] as HTMLElement, `r ${sx > 0.2 ? 'down' : st === 1 ? 'need' : ''}`); }
      const m = c[1] as HTMLElement, base = i.kind === 'pad' ? 'o m' : ink.mouse ? 'ms m' : 'sp m'; this.set(m, `${base} ${go ? 'go' : down ? 'down' : need ? 'need' : ''}`);
    }
  }
}
