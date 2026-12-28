// 字：尽量少。头两回见到一种闹法时说一句该干嘛，之后只剩海面上的箭头。
import type { ActId, RideEvent, RideState } from './api';
import { FISH } from './spec';
import type { Input } from './input';

const el = <T extends HTMLElement>(root: HTMLElement, tag: string, id: string, html = ''): T => { const e = document.createElement(tag) as T; e.id = id; e.innerHTML = html; root.append(e); return e; };
export class Hud {
  readonly root: HTMLElement; steady = false; onSteady: ((v: boolean) => void) | null = null; onMute: ((v: boolean) => void) | null = null; onStart: (() => void) | null = null;
  private say: HTMLElement; private pop: HTMLElement; private card: HTMLElement; private score: HTMLElement; private chain: HTMLElement; private key: HTMLElement; private stick: HTMLElement; private start: HTMLElement; private seen: Partial<Record<ActId | 'whip' | 'charge2' | 'catch' | 'cast' | 'pull', number>> = {}; private was = ''; private shown = 0; private cardT = 0; private lastAct = '';
  constructor(parent: HTMLElement, private input: Input) {
    const r = (this.root = el(parent, 'div', 'hud')); this.say = el(r, 'div', 'say'); this.say.className = 'out'; this.pop = el(r, 'div', 'pop'); this.pop.className = 'out'; this.card = el(r, 'div', 'card'); this.score = el(r, 'div', 'score', '0'); this.score.className = 'out'; this.chain = el(r, 'div', 'chain'); this.chain.className = 'out'; this.key = el(r, 'div', 'key', '拉'); this.stick = el(r, 'div', 'stick', '<i></i>');
    const tools = el(r, 'div', 'tools'), btn = (t: string, f: (v: boolean) => void) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = t; b.setAttribute('aria-pressed', 'false'); b.onclick = () => { const v = b.getAttribute('aria-pressed') !== 'true'; b.setAttribute('aria-pressed', String(v)); f(v); b.blur(); }; tools.append(b); };
    btn('稳镜头', (v) => { this.steady = v; this.onSteady?.(v); }); btn('静音', (v) => this.onMute?.(v)); this.start = el(r, 'div', 'start'); this.start.className = 'out'; this.kind(); input.onKind = () => this.kind();
  }
  private kind() { const k = this.input.kind; this.root.classList.toggle('touch', k === 'touch'); const dir = k === 'touch' ? '左手拖动' : k === 'pad' ? '<kbd>左摇杆</kbd>' : '<kbd>A</kbd><kbd>D</kbd> 或 <kbd>←</kbd><kbd>→</kbd>', key = k === 'touch' ? '右手按住' : k === 'pad' ? '<kbd>A 键</kbd>' : '<kbd>空格</kbd> 或 <kbd>鼠标左键</kbd>'; this.start.innerHTML = `<h1>船拉着鱼，鱼拖着船</h1><dl><dt>${dir}</dt><dd>往哪边压，船就往哪边切</dd><dt>${key}</dt><dd>按住是拉，松开是放</dd><dt>鱼身闪光</dt><dd>这时松手，就是甩</dd></dl><p>${k === 'touch' ? '点一下出海' : '按一下出海'}</p>`; this.was = ''; }
  begin() { if (!this.start.classList.contains('gone')) { this.start.classList.add('gone'); this.onStart?.(); } }
  private word(html: string, tone = '') { if (html === this.was) return; this.was = html; if (html) this.say.innerHTML = html; this.say.className = `out ${html ? 'on' : ''} ${tone}`; }
  shout(t: string, col = '#fff') { const p = this.pop; p.textContent = t; p.style.color = col; p.classList.remove('on'); void p.offsetWidth; p.classList.add('on'); }
  event(e: RideEvent, s: RideState) {
    const G = '#ffd23f', R = '#ff4d5e';
    if (e.k === 'act') { this.seen[e.id] = (this.seen[e.id] ?? 0) + 1; this.lastAct = e.id; } else if (e.k === 'whip') { this.seen.whip = (this.seen.whip ?? 0) + 1; this.shout('甩！', G); } else if (e.k === 'toss') { this.seen.charge2 = (this.seen.charge2 ?? 0) + 1; this.shout(e.full ? '满甩！' : '甩上天！', G); } else if (e.k === 'steal') this.shout('被抢了！', R); else if (e.k === 'over') this.shout('翻了个圈！', R); else if (e.k === 'ram') this.shout('撞飞！', R); else if (e.k === 'snap') this.shout('线断了', R); else if (e.k === 'win' && e.id === 'charge') this.shout('闪开了！', G); else if (e.k === 'pop') this.shout('嘭！', G); else if (e.k === 'boost') this.shout('超过去了！', G);
    else if (e.k === 'throw') this.seen.cast = (this.seen.cast ?? 0) + 1; else if (e.k === 'catch') { this.seen.catch = (this.seen.catch ?? 0) + 1; const c = s.caught!, p = FISH[c.id]; this.card.innerHTML = `<b>${p.name}${c.n > 1 ? ` ×${c.n}` : ''}</b><i>${c.len.toFixed(c.len < 1 ? 2 : 1)} 米${c.chain > 1 ? `　${c.chain} 连环` : ''}</i><u>+${c.score}</u>`; this.card.classList.add('on'); this.cardT = 2.6; if (!s.air?.over) this.shout(e.grade === 'perfect' ? '接得漂亮！' : '接住！', G); }
  }
  frame(s: RideState, rdt: number) {
    const i = this.input, k = i.kind, seen = this.seen, pull = k === 'touch' ? '<kbd>右手按住</kbd>' : k === 'pad' ? '<kbd>A 键</kbd>' : '<kbd>空格</kbd>', f = s.fish; let w = '', tone = ''; this.cardT -= rdt; if (this.cardT < 0) this.card.classList.remove('on');
    if (this.start.classList.contains('gone')) {
      if (s.phase === 'cruise' && (seen.cast ?? 0) < 2) w = s.cast.lock >= 0 ? '松手，甩出去！' : s.shades.length ? `开过去，${pull}瞄准` : '';
      else if (s.phase === 'dizzy' && (seen.charge2 ?? 0) < 3) { w = s.charge >= 1 ? '松手！' : `它没劲了！按住${pull}`; tone = 'gold'; } else if (s.phase === 'air' && !s.air!.over && (seen.catch ?? 0) < 2) { w = s.air!.steal?.sure ? '' : '开到圈里，接住它'; tone = 'gold'; }
      else if (s.phase === 'fight' && f) { const n = seen[f.act] ?? 0; if (f.flash > 0.1) { if ((seen.whip ?? 0) < 4) { w = '松手，甩！'; tone = 'gold'; } } else if (f.act !== 'swim' && n <= 2 && (f.phase === 'tell' || f.phase === 'go')) w = { cut: `往${f.side < 0 ? '右' : '左'}压！`, run: '摆正，钻进尾流', leap: '等它跳起来……', charge: '左右都行，快闪开！', dive: `${pull}别松，跟它拔河！`, swim: '' }[f.act]; else if (s.line.heat > 0.7) { w = '线要断了，松一松'; tone = 'red'; } else if (f.act === 'swim' && !seen.cut) w = `${pull}拉住它`; }
    }
    this.word(w, tone); if (this.shown !== s.tally.score) { this.shown += Math.max(1, Math.ceil((s.tally.score - this.shown) * Math.min(1, rdt * 6))); if (this.shown > s.tally.score) this.shown = s.tally.score; this.score.innerHTML = `${this.shown}<small>${s.tally.fish} 条</small>`; }
    this.chain.classList.toggle('on', s.chain > 1); if (s.chain > 1) this.chain.textContent = `${s.chain} 连环`; const down = i.out.hold, whip = s.want.whip; this.key.className = `out ${down ? 'down' : ''} ${whip ? 'whip' : ''}`; const label = whip ? '松！' : '拉'; if (this.key.textContent !== label) this.key.textContent = label; const st = i.stick; this.stick.style.display = st ? 'block' : 'none'; if (st) { this.stick.style.left = st.x + 'px'; this.stick.style.top = st.y + 'px'; (this.stick.firstElementChild as HTMLElement).style.transform = `translateX(${st.dx * 38}px)`; }
  }
}
