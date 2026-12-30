// 搏鱼手感试玩的界面：摇杆、收线键、还剩多少米线、再来一条、设置。没有任何「该收 / 该松」的提示，劲多大看竿和线。
import { Vector3, type PerspectiveCamera } from 'three';
import { clamp, damp } from '../src/core/math';
import { dress, img, logo } from './art';
import type { SeaEvent, SeaInput, SeaState } from './api';
import { H } from './haul';
import { btn, el } from './dom';
import { howto } from './hud';
import type { Input } from './input';
import type { Look } from './look';
import type { Stat } from './pace';
import { Panel, type Set0 } from './panel';
import { Reel } from './reel';
import './haul.css';

const V = new Vector3(), FAR = '<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M20 4 33 31Q20 24 7 31Z"/></svg>';
export class HaulHud {
  onStart: (() => void) | null = null; onSteady: ((v: boolean) => void) | null = null; onMute: ((v: boolean) => void) | null = null; onReset: (() => void) | null = null; /** 按了「再来一条」 */ onAgain: (() => void) | null = null;
  onLook: ((v: Look) => void) | null = null; onVolume: ((music: number, fx: number) => void) | null = null; stat: (() => Stat) | null = null; /** 竿在画面哪儿：这里用不着 */ rod: unknown = null; on = false;
  private r: HTMLElement; private start: HTMLElement; private base: HTMLElement; private stick: HTMLElement; private knob: HTMLElement; private keys: HTMLElement; private key: HTMLElement; private reel: Reel; private panel: Panel; private left: HTMLElement; private num: HTMLElement; private end: HTMLElement; private way: HTMLElement;
  private len = 0; private turnTo = 0; private spin = 0; private steerT = 0; private endT = 0; private t0 = 0; private was: Record<string, string> = {}; private low = 0;
  constructor(root: HTMLElement, private input: Input) {
    const r = (this.r = el(root, 'div', 'hud')); dress(r); r.classList.add('haul', 'idle'); this.base = el(r, 'div', 'base', '<b>开船</b><i></i>'); this.base.className = 'demo'; this.stick = el(r, 'div', 'stick', '<u></u><i></i>'); this.knob = this.stick.lastElementChild as HTMLElement; this.keys = el(r, 'div', 'keys', '<kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd><b>开船</b>');
    this.reel = new Reel(r); this.key = this.reel.e; this.key.className = 'demo'; this.left = el(r, 'div', 'left', '线还剩 <b>0</b> 米'); this.num = this.left.querySelector('b')!; this.way = el(r, 'div', 'way', FAR);
    const again = (id: string) => { const p = id === 'more' ? r : this.end; p.insertAdjacentHTML('beforeend', btn('再来一条', id === 'more' ? '' : 'y', img('i-again'))); const b = p.lastElementChild as HTMLButtonElement; b.id = id; b.dataset.ui = ''; b.addEventListener('pointerup', (e) => { if (e.pointerType !== 'mouse' && !e.isPrimary) b.click(); }); b.onclick = () => { b.blur(); this.endT = 0; this.set(this.end, 'end', ''); this.onAgain?.(); }; return b; }; this.end = el(r, 'div', 'end', '<p></p><small></small>'); again('more'); again('next');
    this.panel = new Panel(r, this, false); this.start = el(r, 'div', 'start'); this.kind(); input.onKind = () => this.kind(); window.addEventListener('keydown', (e) => { if (this.on && e.code === 'KeyR' && !e.repeat && !e.metaKey && !e.ctrlKey) this.onAgain?.(); });
  }
  get paused() { return this.on && this.panel.open; }
  settings(o: Set0) { this.panel.settings(o); }
  private kind() { const k = this.input.kind, c = this.r.classList; for (const q of ['touch', 'key', 'pad']) c.toggle(q, q === k); this.reel.hint(k === 'pad' ? 'A' : '空格'); if (this.on) return; this.start.innerHTML = `${logo()}${howto(k)}<ol><li>从正后方硬拽没用。把船开到它<b>侧面</b>再收，鱼头就转过来</li><li>转不动了、线往外跑了，就<b>松一口气</b>，换个位置再来</li><li>只有线拖光了还硬拽，才会断</li></ol><p class="go"><b>出海</b></p>`; }
  begin() { if (this.on) return; this.on = true; this.set(this.base, 'base', ''); this.set(this.key, 'key', ''); this.start.classList.add('gone'); this.r.classList.remove('idle'); setTimeout(() => this.start.remove(), 500); this.onStart?.(); }
  reset() { this.endT = 0; this.set(this.end, 'end', ''); }
  private set(e: HTMLElement, k: string, c: string) { if (this.was[k] !== c) { this.was[k] = c; e.className = c; } }
  private css(e: HTMLElement, k: string, v: string) { const id = `${e.id || e.tagName}.${k}`; if (this.was[id] !== v) { this.was[id] = v; e.style.setProperty(k, v); } }
  event(e: SeaEvent, s: SeaState) {
    if (e.k === 'bite') this.t0 = s.t; const say = (big: string, small: string, c: string, wait: number) => { this.end.children[0]!.textContent = big; this.end.children[1]!.textContent = small; this.endT = wait; this.set(this.end, 'end', `wait ${c}`); };
    if (e.k === 'catch') say('上船了！', `鲭鲨 ${e.len.toFixed(2)} 米，用了 ${Math.round(s.t - this.t0)} 秒`, 'won', 0.7); else if (e.k === 'snap') say('线拖光，断了', '下回别从正后方硬拽，松一口气换到它侧面', 'lost', 0.5); else if (e.k === 'strike') { this.endT = 0; this.set(this.end, 'end', ''); }
  }
  frame(s: SeaState, rdt: number, i: SeaInput, cam: PerspectiveCamera, sea: (x: number, z: number) => number) {
    this.panel.tick(rdt); if (!this.on) return;
    const k = this.input.stick, kind = this.input.kind, r = s.rope, fish = r.tail === 'fish'; if (Math.hypot(i.x, i.y) > 0.3) this.steerT += rdt; const known = this.steerT > 5 ? 'known' : '';
    if (kind === 'key') { const c = this.keys.children, dn = [i.y > 0.2, i.x < -0.2, i.y < -0.2, i.x > 0.2]; for (let n = 0; n < 4; n++) c[n]!.classList.toggle('down', dn[n]); this.set(this.keys, 'keys', known); }
    else { this.set(this.base, 'base', `${k ? 'off' : ''}${known}`); this.set(this.stick, 'stick', k ? 'on' : ''); if (k) { const R = this.input.reach, d = Math.hypot(k.dx, k.dy), m = d > R ? R / d : 1; this.css(this.stick, 'transform', `translate(${k.x.toFixed(0)}px,${k.y.toFixed(0)}px)`); this.knob.style.transform = `translate(${(k.dx * m).toFixed(0)}px,${(k.dy * m).toFixed(0)}px)`; const u = this.stick.firstElementChild as HTMLElement; u.style.rotate = d > 8 ? `${((Math.atan2(k.dy, k.dx) * 180) / Math.PI).toFixed(0)}deg` : '0deg'; u.classList.toggle('go', d > 8); } }
    // 线轮：盘子跟着线的长短转，盘上剩多厚就是还剩多少线；外圈是线上真吃着多大劲
    const d = r.len - this.len; this.len = r.len; if (Math.abs(d) < 1.2) this.turnTo -= d * 0.62; this.spin = damp(this.spin, this.turnTo, 22, rdt); this.reel.turn(this.spin - 0.78); const left = fish ? Math.max(0, H.spool - r.len) : H.spool; this.reel.load(fish ? r.tension / 0.7 : 0); this.reel.left(left / H.spool);
    const n = String(Math.round(left)); if (this.num.textContent !== n) this.num.textContent = n; this.low = fish && left < (this.low ? 8 : 6.5) ? 1 : 0; this.set(this.left, 'left', `${fish ? 'on' : ''}${this.low ? ' low' : ''}`); this.set(this.key, 'key', `${i.reel ? 'down' : ''}${this.low ? ' low' : ''}`);
    if (this.endT > 0 && (this.endT -= rdt) <= 0) this.set(this.end, 'end', this.was.end!.replace('wait', 'on'));
    // 鱼跑出画面了：边上一个箭头指着它
    const f = s.hooked ?? s.fish.find((q) => q.mood === 'strike'); let out = false; if (f && this.on) { const W = this.r.clientWidth || innerWidth, Hh = this.r.clientHeight || innerHeight; V.set(f.x, sea(f.x, f.z) + 0.4, f.z).project(cam); const back = V.z > 1; let x = (V.x * (back ? -1 : 1) * 0.5 + 0.5) * W, y = (0.5 - V.y * (back ? -1 : 1) * 0.5) * Hh; out = back || x < 0 || x > W || y < 0 || y > Hh; if (out) { const a = Math.atan2(y - Hh / 2, x - W / 2), kx = (W / 2 - 46) / Math.max(1e-3, Math.abs(Math.cos(a))), ky = (Hh / 2 - 60) / Math.max(1e-3, Math.abs(Math.sin(a))), q = Math.min(kx, ky); x = W / 2 + Math.cos(a) * q; y = Hh / 2 + Math.sin(a) * q; this.css(this.way, 'transform', `translate(${x.toFixed(0)}px,${y.toFixed(0)}px) rotate(${((a * 180) / Math.PI + 90).toFixed(0)}deg)`); } } this.set(this.way, 'way', out ? 'on' : '');
  }
}
