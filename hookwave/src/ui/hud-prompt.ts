// 招式提示：跟在鱼旁边的一枚纸片。先只有「来势」（空心箭头 + 收缩圈），reveal 之后纸片翻出毛笔手法字和图形化指示。
// 语言统一：空心 = 鱼要做的；实心 = 你要做的；金圈合拢 = 该顿了；圈上小点 = 你此刻的竿。做对时指示变海青。
import type { Tech } from '../core/types';
import type { ActiveMove, FightState } from '../sim/fight/api';
import { TECH_INFO } from '../core/types';
import { clamp, damp, hypot2, lerp, wrapPi } from '../core/math';
import { BRUSH, C, KAI, fit, inkText } from './theme';
import { iconPath } from './icons';
import type { Layout } from './touch';
import type { Pt } from './api';

const TAU = Math.PI * 2, INK = 'rgba(9,16,19,', UP = -Math.PI / 2;
type V2 = [number, number];
/** 每种手法的步骤小签；当前该做的一步由 step() 给出 */
const STEPS: Record<Tech, string[]> = {
  oppose: ['压住反侧'], give: ['放线', '侧倾加顿'], bow: ['压竿松手', '落水顿'], hoist: ['抬竿', '收线'], pluck: ['绷紧', '按拍顿'], pump: ['抬竿 不收', '落竿 收线'], unwind: ['反向画圈'], still: ['松开一切'],
  rhythm: ['跟拍顿'], tune: ['收', '放'], track: ['指向在震的'], chase: ['拼命收', '松手侧倾'], breath: ['放', '收'], arc: ['依次扫竿'], steer: ['打舵对正'], doubt: ['别信字'],
};
/** 键鼠玩家每一步该按哪儿，与 STEPS 一一对应；逆压的左右要看鱼往哪边切，见 step() */
const KEYS: Record<Tech, string[]> = {
  oppose: [''], give: ['右键', '空格'], bow: ['S', '空格'], hoist: ['W', '左键'], pluck: ['左键', '空格'], pump: ['W', 'S 加左键'], unwind: ['W A S D'], still: [''],
  rhythm: ['空格'], tune: ['左键', '右键'], track: ['W A S D'], chase: ['左键', 'A D'], breath: ['右键', '左键'], arc: ['W A S D'], steer: ['A D'], doubt: [''],
};
/** 教学条后面跟的一行键位 */
export const HANDS: Record<Tech, string> = {
  oppose: 'A D 倾竿', give: '右键放线　空格顿', bow: 'S 压竿　空格顿', hoist: 'W 抬竿　左键收线', pluck: '左键收线　空格顿', pump: 'W S 抬落　左键收线', unwind: 'W A S D 依次按', still: '键鼠都松开',
  rhythm: '空格顿', tune: '左键收线　右键放线', track: 'W A S D 指过去', chase: '左键收线　A D 侧倾', breath: '右键放线　左键收线', arc: 'W A S D 依次扫', steer: 'A D 打舵', doubt: '',
};
export interface PromptOpt { steps: boolean; touch: boolean; calm: boolean; shapes: boolean; hintBait: string }
export class PromptView {
  readonly canvas = document.createElement('canvas'); private g!: CanvasRenderingContext2D; private k = 1; private S = 150; private L!: Layout; private t = 0;
  /** 纸片中心的屏幕坐标与可见度，判定印章就盖在这里 */
  x = 0; y = 0; a = 0; R = 40; /** 下方有字幕或教学条时，整体让高这么多像素 */ lift = 0;
  private side = 1; private id: unknown = null; private pop = 0; private wasRev = false; private exh = false; private exhT = 0; private bye = 0; private byeKind: 'ok' | 'miss' | '' = ''; private discs = new Map<string, HTMLCanvasElement>(); private dpr = 1; private spin = 0; private last: ActiveMove | null = null;
  constructor() { this.canvas.className = 'prompt'; }
  place(L: Layout, dpr: number) { this.L = L; this.k = Math.max(0.86, L.k); this.dpr = dpr; this.R = (L.touch && L.k < 1.05 ? 38 : 42) * this.k; this.S = 156 * this.k; this.g = fit(this.canvas, this.S * 2, this.S * 2, dpr); this.discs.clear(); }
  reset() { this.a = 0; this.id = null; this.bye = 0; }
  /** 判定出来：纸片让位给印章 */
  done(ok: boolean) { if (this.a < 0.05) return; this.bye = 1; this.byeKind = ok ? 'ok' : 'miss'; }
  // ───── 位置：在鱼的外侧，跟得稳，不压鱼 ─────
  private follow(p: Pt, key: unknown, dt: number, out = 128, want = 0) {
    const s = this.L.safe, cx = (s.l + s.r) / 2, vis = p[2] > 0, fx = vis ? clamp(p[0], s.l - 90, s.r + 90) : cx, fy = vis ? p[1] : (s.t + s.b) / 2, fresh = key !== this.id;
    if (fresh) { this.id = key; const ok = (d: number) => (d > 0 ? s.r - fx : fx - s.l) > out * this.k * 0.92; /* 纸片站在该用力的那一侧，箭头就朝外，不从鱼身上扫过；其余沿用上一次的边，免得眼睛来回跳 */ this.side = want && ok(want) ? want : ok(this.side) ? this.side : s.r - fx >= fx - s.l ? 1 : -1; }
    let tx = fx + this.side * out * this.k; if (tx < s.l || tx > s.r) tx = clamp(tx, s.l, s.r); const ty = clamp(fy - 26 * this.k, s.t, Math.max(s.t, s.b - this.lift));
    if (fresh && this.a < 0.1) { this.x = tx; this.y = ty; } else { this.x = damp(this.x, tx, 7, dt); this.y = damp(this.y, ty, 7, dt); }
  }
  // ───── 笔 ─────
  private arc(r: number, a: number, b: number, w: number, c: string, al = 1, ink = 0.55) { const g = this.g; g.beginPath(); g.arc(0, 0, r, a, b); g.globalAlpha = al; g.lineWidth = w + 3.4 * this.k; g.strokeStyle = INK + ink + ')'; g.stroke(); g.lineWidth = w; g.strokeStyle = c; g.stroke(); g.globalAlpha = 1; }
  private path(p: V2[], w: number, c: string, al = 1, dash?: number[]) { const g = this.g; g.beginPath(); p.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.globalAlpha = al; if (dash) g.setLineDash(dash); g.lineWidth = w + 3.4 * this.k; g.strokeStyle = INK + '.55)'; g.stroke(); g.lineWidth = w; g.strokeStyle = c; g.stroke(); g.setLineDash([]); g.globalAlpha = 1; }
  private dot(x: number, y: number, r: number, c: string, al = 1) { const g = this.g; g.globalAlpha = al; g.beginPath(); g.arc(x, y, r, 0, TAU); g.lineWidth = 3.200 * this.k; g.strokeStyle = INK + '.6)'; g.stroke(); g.fillStyle = c; g.fill(); g.globalAlpha = 1; }
  /** 人字箭头：实心三连，流向 dir。lit 为已做对 */
  private chev(dx: number, dy: number, lit: boolean, r0 = this.R + 22 * this.k, n = 3) { const k = this.k, a = Math.atan2(-dy, dx), ph = (this.t * (lit ? 3 : 2)) % 1, g = this.g; g.save(); g.rotate(a); for (let i = 0; i < n; i++) { const x = r0 + (i + ph) * 13 * k, f = Math.sin(clamp((i + ph) / n) * Math.PI), s = 15 * k; this.path([[x, -s], [x + 11 * k, 0], [x, s]], (lit ? 7.500 : 6) * k, lit ? C.wave : C.paper, 0.25 + 0.75 * f); } g.restore(); }
  /** 空心大箭头：鱼的来势 */
  private omenArrow(dx: number, dy: number, curve = 0) { const k = this.k, g = this.g, q = (Math.sin(this.t * 7) * 0.5 + 0.5) * 5 * k; g.save(); g.rotate(Math.atan2(-dy, dx)); g.translate(q - 3 * k, 0); g.beginPath(); const b = 11 * k, h = 24 * k, L0 = -28 * k, L1 = 5 * k, e = 31 * k, c = curve * 16 * k; g.moveTo(L0, -b + c); g.quadraticCurveTo(-10 * k, -b, L1, -b); g.lineTo(L1, -h); g.lineTo(e, 0); g.lineTo(L1, h); g.lineTo(L1, b); g.quadraticCurveTo(-10 * k, b, L0, b + c); g.lineWidth = 7 * k; g.strokeStyle = INK + '.6)'; g.stroke(); g.fillStyle = INK + '.35)'; g.fill(); g.lineWidth = 3 * k; g.strokeStyle = C.paper; g.stroke(); g.restore(); }
  /** 收缩圈：q=0 贴上纸片边 */
  private close(q: number, c: string, w = 3, dash = false) { const k = this.k, r = this.R + 9 * k + clamp(q, 0, 1) * 78 * k; if (dash) this.g.setLineDash([9 * k, 7 * k]); this.arc(r, 0, TAU, w * k, c, 0.35 + 0.65 * (1 - clamp(q)), 0.4); this.g.setLineDash([]); }
  /** 顿的时刻：还剩 left 秒，窗口半宽 win */
  private hit(left: number, win: number) { if (left < -win || left > 1.1) return; const now = Math.abs(left) <= win * 0.8; this.close(Math.max(0, left) / 0.9, C.gold, now ? 8 : 4); if (now) { const k = this.k; this.arc(this.R + 9 * k, 0, TAU, 9 * k, C.gold); } }
  private word(s: string, y: number, c = C.paper, sz = 30) { const g = this.g; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `${sz * this.k}px ${BRUSH}`; inkText(g, s, 0, y, c, 5 * this.k, 0.75); }
  private disc(kind: 'paper' | 'fake' | 'hot'): HTMLCanvasElement {
    let c = this.discs.get(kind); if (c) return c; c = document.createElement('canvas'); const R = this.R, s = R + 12 * this.k, g = fit(c, s * 2, s * 2, this.dpr); g.translate(s, s); g.beginPath(); for (let i = 0; i <= 60; i++) { const a = (i / 60) * TAU, r = R * (1 + 0.018 * Math.sin(a * 3 + 1) + 0.014 * Math.sin(a * 7 + 2) + 0.009 * Math.sin(a * 17)); if (i) g.lineTo(Math.cos(a) * r, Math.sin(a) * r); else g.moveTo(r, 0); } g.closePath();
    g.shadowColor = 'rgba(8,14,17,.6)'; g.shadowBlur = 12 * this.k * this.dpr; g.shadowOffsetY = 2 * this.k * this.dpr; g.fillStyle = kind === 'hot' ? C.cin : C.paper; g.fill(); g.shadowColor = 'transparent'; g.lineWidth = (kind === 'fake' ? 5 : 2) * this.k; g.strokeStyle = kind === 'fake' ? C.mackerel : INK + '.75)'; g.stroke(); this.discs.set(kind, c); return c;
  }
  /** 纸片加大字。sc 为弹出缩放 */
  private paper(ch: string, sc: number, kind: 'paper' | 'fake' | 'hot' = 'paper') {
    const g = this.g, c = this.disc(kind), s = this.R + 12 * this.k, fake = kind === 'fake', j = fake && !this.o.calm ? 1.500 * this.k : 0; g.save(); g.scale(sc, sc); if (j) g.translate(Math.sin(this.t * 41) * j, Math.cos(this.t * 53) * j); g.drawImage(c, -s, -s, s * 2, s * 2); g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `${this.R * 1.500}px ${BRUSH}`; if (fake) { g.fillStyle = 'rgba(39,182,176,.75)'; g.fillText(ch, 2.200 * this.k, 2 * this.k); } g.fillStyle = kind === 'hot' ? '#fff8f0' : C.ink; g.fillText(ch, 0, this.R * 0.05); g.restore();
  }
  private chips(list: string[], cur: number, y: number) {
    const g = this.g, k = this.k, fs = Math.round(14.500 * Math.max(k, 0.95)), pad = 10 * k, gap = 5 * k, ht = 25 * k; g.font = `${fs}px ${KAI}`; const ws = list.map((s) => g.measureText(s).width + pad * 2); let x = -(ws.reduce((a, b) => a + b, 0) + gap * (list.length - 1)) / 2; g.textBaseline = 'middle'; g.textAlign = 'center';
    list.forEach((s, i) => { const on = i === cur, w = ws[i]!; g.beginPath(); g.roundRect(x, y - ht / 2, w, ht, ht / 2); g.fillStyle = on ? C.paper : INK + '.66)'; g.fill(); g.lineWidth = 1.500; g.strokeStyle = on ? INK + '.6)' : 'rgba(241,241,234,.3)'; g.stroke(); g.fillStyle = on ? C.ink : 'rgba(241,241,234,.78)'; g.fillText(s, x + w / 2, y + 0.5); x += w + gap; });
  }
  /** 拍点横道：点从右往左流到判定线 */
  private lane(m: ActiveMove, at: number, y: number) {
    const g = this.g, k = this.k, W = 104 * k, ht = 27 * k, hx = -66 * k, v = 128 * k; g.beginPath(); g.roundRect(-W, y - ht / 2, W * 2, ht, ht / 2); g.fillStyle = INK + '.66)'; g.fill(); g.save(); g.clip(); this.path([[hx, y - ht], [hx, y + ht]], 2.500 * k, C.gold); for (const b of m.beats ?? []) { const x = hx + (b.at - at) * v; if (x < -W - 12 || x > W + 12) continue; const r = 7.500 * k; if (b.hit === 'miss') { this.path([[x - 5 * k, y - 5 * k], [x + 5 * k, y + 5 * k]], 3 * k, C.hot); this.path([[x + 5 * k, y - 5 * k], [x - 5 * k, y + 5 * k]], 3 * k, C.hot); } else if (b.hit) this.dot(x, y, r, b.hit === 'perfect' ? C.gold : C.wave); else { const near = Math.abs(b.at - at) < 0.1; this.dot(x, y, r * (near ? 1.350 : 1), C.paper); } } g.restore(); g.beginPath(); g.arc(hx, y, 11.500 * k, 0, TAU); g.lineWidth = 2.200 * k; g.strokeStyle = C.gold; g.stroke();
  }
  // ───── 每帧 ─────
  private o: PromptOpt = { steps: true, touch: false, calm: false, shapes: false, hintBait: '' };
  draw(s: FightState, fish: Pt, dt: number, o: PromptOpt) {
    const g = this.g; if (!g) return; this.o = o; this.t += dt; this.spin += dt; const m = s.move, k = this.k, live = !!m && m.phase !== 'end' && s.phase === 'fight'; let show = true;
    if (live) { const nx = m!.need?.[0] ?? 0; this.follow(fish, m, dt, 128, Math.abs(nx) > 0.3 ? Math.sign(nx) : 0); this.last = m!; } else if (this.bye > 0) this.follow(fish, this.id, dt); else if (s.phase === 'bite' && s.bite && s.bite.state !== 'wait') this.follow(fish, 'bite', dt, 96); else if (s.phase === 'broken' && s.broken) this.follow(fish, 'broken', dt); else if (s.phase === 'landing' && s.landing) this.follow(fish, 'landing', dt); else show = false;
    this.a = damp(this.a, show ? 1 : 0, show ? 26 : 16, dt); if (this.a < 0.02) { if (this.canvas.style.visibility !== 'hidden') this.canvas.style.visibility = 'hidden'; if (!show) this.id = null; return; }
    this.canvas.style.visibility = 'visible'; this.canvas.style.transform = `translate3d(${(this.x - this.S).toFixed(1)}px,${(this.y - this.S).toFixed(1)}px,0)`; g.save(); g.clearRect(0, 0, this.S * 2, this.S * 2); g.translate(this.S, this.S); g.globalAlpha = 1; this.canvas.style.opacity = this.a.toFixed(2);
    if (this.bye > 0) { this.bye = Math.max(0, this.bye - dt * 7); const f = 1 - this.bye; g.globalAlpha = 1 - f; if (this.last && this.byeKind === 'miss') { g.translate(0, f * 20 * k); g.rotate(f * 0.3); } this.paper(TECH_INFO[this.last?.shown ?? 'oppose'].ch, this.byeKind === 'ok' ? 1 + f * 0.25 : 1 - f * 0.2); if (this.bye <= 0) this.a = live ? this.a : 0; }
    else if (live) this.move(s, m!, dt); else if (s.phase === 'bite') this.bite(s); else if (s.phase === 'broken') this.broken(s, o); else if (s.phase === 'landing') this.landing(s); g.restore();
  }
  private move(s: FightState, m: ActiveMove, dt: number) {
    const { g, k, R } = this, tell = m.phase === 'tell', rev = !tell || m.t >= m.reveal, info = TECH_INFO[m.shown], u = clamp(m.t / m.tell); if (rev && !this.wasRev) this.pop = 0; this.wasRev = rev; this.pop = Math.min(1, this.pop + dt * 7);
    // 收缩圈：前兆走完的一刻贴上纸片 = 发动
    if (tell) this.close(1 - u, u > 0.7 ? C.gold : C.paper, 2.600 + u * 2.400, !rev);
    if (!rev) { g.beginPath(); g.arc(0, 0, R * 0.98, 0, TAU); g.fillStyle = INK + '.42)'; g.fill(); this.omen(m); if (m.early) this.word('先机', R + 26 * k, C.gold, 26); return; }
    const tech = m.shown; this.act(s, m, tech, tell); const e = 1 - Math.pow(1 - this.pop, 3); this.paper(info.ch, this.o.calm ? 1 : lerp(0.4, 1, e) + Math.sin(e * Math.PI) * 0.16, m.fake ? 'fake' : 'paper');
    if (m.string && m.string.n > 1) for (let i = 0; i < m.string.n; i++) this.dot((i - (m.string.n - 1) / 2) * 13 * k, -R - 15 * k, 4 * k, i <= m.string.i ? C.hot : 'rgba(241,241,234,.45)');
    const lane = tech === 'pluck' || tech === 'rhythm'; if (this.o.steps && tech !== 'tune') { const [l, c] = this.step(s, m, tech), nx = m.need?.[0] ?? 0, key = (i: number) => (this.o.touch ? '' : tech === 'oppose' ? (nx > 0 ? 'D' : 'A') : KEYS[tech][i] ?? ''); this.chips(l.map((x, i) => (key(i) ? `${x}　${key(i)}` : x)), c, R + (lane ? 66 : 34) * k); }
  }
  private step(s: FightState, m: ActiveMove, tech: Tech): [string[], number] {
    const l = STEPS[tech], act = m.phase === 'act', close = act && m.hitAt !== undefined && m.hitAt - m.t < 0.5; if (tech === 'tune') return [l, m.target !== undefined && s.line.tension > m.target ? 1 : 0]; if (tech === 'breath') return [l, m.exhale ? 1 : 0]; if (tech === 'pump') return [l, (m.need?.[1] ?? 1) > 0 ? 0 : 1]; if (tech === 'hoist') return [l, s.rod.lean[1] >= 0.5 ? 1 : 0]; if (tech === 'pluck') return [l, s.line.tension >= 0.6 ? 1 : 0]; if (tech === 'still' && m.hitAt !== undefined) return [[l[0]!, '顿'], close ? 1 : 0]; return [l, l.length > 1 && close ? 1 : 0];
  }
  /** 鱼的来势，按它的身体动作画 */
  private omen(m: ActiveMove) {
    const { g, k, t } = this, a = m.def.anim, sp = -(m.spin ?? 1), nx = m.need?.[0] ?? 0, P = C.paper;
    switch (a) {
      case 'turn': this.omenArrow(-(Math.sign(nx) || 1), 0, 1); break; case 'dash': this.omenArrow(0.5 * -(Math.sign(nx) || -1), 0.86); break; case 'leap': case 'rise': this.omenArrow(0, 1); break; case 'dive': this.omenArrow(0, -1); break;
      case 'shake': this.path([[-26 * k, 0], [-16 * k, -11 * k], [-6 * k, 11 * k], [6 * k, -11 * k], [16 * k, 11 * k], [26 * k, 0]].map(([x, y]) => [x! + Math.sin(t * 22) * 4 * k, y!] as V2), 4 * k, P); break;
      case 'charge': case 'slam': for (let i = 0; i < 3; i++) { const q = (t * 1.300 + i / 3) % 1; this.arc((4 + q * 30) * k, 0, TAU, 3 * k * q + 1, P, 1 - q); } this.dot(0, 0, 4 * k, C.hot); break;
      case 'cling': case 'coil': this.path([[-24 * k, 20 * k], [-24 * k, -18 * k], [24 * k, -18 * k], [24 * k, 20 * k]], 4 * k, P); this.dot(0, 2 * k + Math.sin(t * 9) * 2 * k, 7 * k, P); break;
      case 'roll': case 'spin': { g.save(); g.rotate(t * 3 * sp); for (const o of [0, Math.PI]) { this.arc(21 * k, o, o + 2.200, 4 * k, P); const e = o + (sp > 0 ? 2.200 : 0), x = Math.cos(e) * 21 * k, y = Math.sin(e) * 21 * k, d = e + sp * Math.PI / 2; this.path([[x + Math.cos(d + 2.500) * 11 * k, y + Math.sin(d + 2.500) * 11 * k], [x, y], [x + Math.cos(d - 2.500) * 11 * k, y + Math.sin(d - 2.500) * 11 * k]], 4 * k, P); } g.restore(); break; }
      case 'glow': case 'open': for (let i = 0; i < 8; i++) { const b = (i / 8) * TAU + t, r0 = 11 * k, r1 = (20 + 6 * Math.sin(t * 12 + i * 2)) * k; this.path([[Math.cos(b) * r0, Math.sin(b) * r0], [Math.cos(b) * r1, Math.sin(b) * r1]], 3.400 * k, P); } this.dot(0, 0, 5 * k, C.gold); break;
      case 'sing': for (let i = 0; i < 3; i++) { const q = (t * 1.500 + i / 3) % 1; for (const o of [0, Math.PI]) this.arc((8 + q * 22) * k, o - 0.8, o + 0.8, 3.400 * k, P, 1 - q); } this.dot(0, 0, 4 * k, P); break;
      case 'vanish': for (const [i, x] of [-18, 0, 18].entries()) { g.setLineDash([4 * k, 5 * k]); g.save(); g.translate(x * k, Math.sin(t * 5 + i * 2) * 4 * k); this.arc(9 * k, 0, TAU, 2.600 * k, P, 0.5 + 0.5 * Math.sin(t * 6 + i * 2.100)); g.restore(); g.setLineDash([]); } break;
      case 'breathe': case 'puff': this.arc((16 + 9 * Math.sin(t * 5)) * k, 0, TAU, 4 * k, P); break;
      case 'limp': this.path(Array.from({ length: 13 }, (_, i) => [(i - 6) * 4.500 * k, Math.sin(i * 0.9 + t * 2) * 4 * k] as V2), 3.600 * k, P); break; default: this.dot(0, 0, 6 * k, P); this.arc((14 + ((t * 16) % 14)) * k, 0, TAU, 2.400 * k, P, 1 - ((t * 16) % 14) / 14);
    }
  }
  /** 手法的图形指示 */
  private act(s: FightState, m: ActiveMove, tech: Tech, tell: boolean) {
    const { g, k, R } = this, rr = R + 9 * k, [lx, ly] = s.rod.lean, mag = hypot2(lx, ly), at = tell ? m.t - m.tell : m.t, left = m.hitAt === undefined ? 9 : m.hitAt - at, w = Math.max(0.05, m.window), toward = (n?: V2) => (n ? (lx * n[0] + ly * n[1]) / Math.max(0.001, hypot2(n[0], n[1])) : 0);
    // 底圈：剩余时间；其上叠完成度
    if (!tell) { this.arc(rr, UP, UP + TAU * clamp(1 - m.t / m.dur), 2.600 * k, 'rgba(241,241,234,.62)'); if (m.progress > 0.01 && tech !== 'arc') this.arc(rr, UP, UP + TAU * clamp(m.progress), 6 * k, C.wave); }
    // 朝下的箭头让开步骤小签
    const need = m.need, lit = toward(need) >= 0.55, dn = this.o.steps ? R + 54 * k : undefined; let pip = true;
    switch (tech) {
      case 'oppose': this.chev(need?.[0] || 1, need?.[1] ?? 0, lit); break;
      case 'give': if (left < 0.5 && left > -w) { if (need) this.chev(need[0], need[1], lit, undefined, 2); } else this.flow(-1, s.line.reelSpeed < -0.1); this.hit(left, w); break;
      case 'bow': this.chev(0, -1, ly <= -0.5, dn); if (!tell) this.hit(left, w); break;
      case 'hoist': this.chev(0, 1, ly >= 0.5); this.flow(1, s.line.reelSpeed > 0.1, true); break;
      case 'pump': { const up = (need?.[1] ?? (ly < 0.3 ? 1 : -1)) > 0; this.chev(0, up ? 1 : -1, up ? ly > 0.4 : ly < -0.1, up ? undefined : dn); break; }
      case 'unwind': { const sp = m.spin ?? 1; g.save(); g.rotate(this.spin * sp * 5.200); for (const o of [0, Math.PI]) { const r = R + 25 * k; this.arc(r, o, o + 1.900, 6 * k, C.paper); const e = o + (sp > 0 ? 1.900 : 0), x = Math.cos(e) * r, y = Math.sin(e) * r, d = e + sp * Math.PI / 2; this.path([[x + Math.cos(d + 2.450) * 15 * k, y + Math.sin(d + 2.450) * 15 * k], [x, y], [x + Math.cos(d - 2.450) * 15 * k, y + Math.sin(d - 2.450) * 15 * k]], 6 * k, C.paper); } g.restore(); break; }
      case 'still': { const mv = Math.abs(s.line.reelSpeed) > 0.1, r = R + 26 * k; this.path([[-r - 16 * k, 0], [-rr - 4 * k, 0]], 4 * k, mv ? C.hot : C.wave); this.path([[rr + 4 * k, 0], [r + 16 * k, 0]], 4 * k, mv ? C.hot : C.wave); if (mv) this.word('松手', -R - 24 * k, C.hot, 26); if (m.hitAt !== undefined && !tell) this.hit(left, w); pip = false; break; }
      case 'pluck': case 'rhythm': { if (m.beats?.length) this.lane(m, at, R + 32 * k); const b = m.beats?.find((x) => x.hit === undefined); if (b && !tell) this.hit(b.at - m.t, w); pip = false; break; }
      case 'tune': { const d = (m.target ?? 0.5) - s.line.tension, ok = Math.abs(d) <= (m.tol ?? 0.09); if (ok) this.arc(R + 20 * k, 0, TAU, 4 * k, C.gold, 0.6 + 0.4 * Math.sin(this.t * 10)); else this.chev(Math.sign(d), 0, false); this.word(ok ? /*brush*/ '稳住' : d > 0 ? /*brush*/ '收' : /*brush*/ '放', -R - 24 * k, ok ? C.gold : C.paper, 27); pip = false; break; }
      case 'track': this.fan(s, m, lx, ly, mag); break;
      case 'chase': if (left < 0.45 && need) this.chev(need[0], need[1], lit); else this.flow(1, s.line.reelSpeed > 0.1); this.hit(left, w); break;
      case 'breath': { if (m.exhale !== this.exh) { this.exh = !!m.exhale; this.exhT = this.t; } const d = m.def.p?.[m.exhale ? 'outT' : 'inT'] ?? 1, q = clamp((this.t - this.exhT) / d), e = m.exhale ? 1 - q : q, good = m.exhale ? s.line.reelSpeed > 0.1 : s.line.reelSpeed < -0.1; this.arc(R + (14 + e * 34) * k, 0, TAU, 5 * k, tell ? C.paper : good ? C.wave : C.gold); this.arc(R + 48 * k, UP, UP + TAU * (1 - q), 2.400 * k, C.paper, 0.6); this.word(m.exhale ? '收' : '放', -R - 68 * k, good ? C.wave : C.paper, 34); pip = false; break; }
      case 'arc': this.sweep(m, lx, ly, mag); break;
      case 'steer': this.helm(s, m); pip = false; break;
      default: this.arc(R + 22 * k, 0, TAU, 3 * k, C.mackerel, 0.5 + 0.5 * Math.sin(this.t * 8));
    }
    if (pip && mag > 0.15) { const a = Math.atan2(-ly, lx); this.dot(Math.cos(a) * rr, Math.sin(a) * rr, 6 * k, lit ? C.wave : C.gold); }
  }
  /** 线的流向：dir=1 往里收、-1 往外放。贴在纸片两侧，像轮子在转 */
  private flow(dir: 1 | -1, lit: boolean, low = false) { const { k, R } = this, ph = ((this.t * 1.700) % 1), c = lit ? C.wave : C.paper; for (const sx of low ? [-1, 1] : [-1, 1]) for (let i = 0; i < 3; i++) { const q = (i + (dir > 0 ? ph : 1 - ph)) / 3, y = (q - 0.5) * 2 * 30 * k, x = sx * (R + 27 * k), f = Math.sin(q * Math.PI), d = dir * 6 * k; this.path([[x - 9 * k, y - d], [x, y + d], [x + 9 * k, y - d]], 5 * k, c, f); } }
  /** 辨真：五格扇面，指到谁谁就现出弦的波形；停够半秒确认 */
  private fan(s: FightState, m: ActiveMove, lx: number, ly: number, mag: number) {
    const { k, R, t } = this, r = R + 34 * k; for (const d of m.decoys ?? []) { const a = Math.atan2(-d.dir[1], d.dir[0]), x = Math.cos(a) * r, y = Math.sin(a) * r, on = mag > 0.4 && lx * d.dir[0] + ly * d.dir[1] > 0.86 * mag; if (!on) { this.dot(x, y, 8 * k, INK + '.6)'); this.g.beginPath(); this.g.arc(x, y, 8 * k, 0, TAU); this.g.lineWidth = 2.600 * k; this.g.strokeStyle = C.paper; this.g.stroke(); continue; } const am = (d.real ? 13 : 3) * k * (0.6 + 0.4 * clamp(s.line.vib + 0.4)), g = this.g; g.save(); g.translate(x * 1.180, y * 1.180); g.beginPath(); g.roundRect(-27 * k, -17 * k, 54 * k, 34 * k, 17 * k); g.fillStyle = INK + '.72)'; g.fill(); this.path(Array.from({ length: 21 }, (_, i) => [(i - 10) * 2.200 * k, Math.sin(i * 1.150 + t * 26) * am * Math.sin((i / 20) * Math.PI)] as V2), 2.800 * k, d.real ? C.gold : C.pale); g.restore(); }
  }
  private sweep(m: ActiveMove, lx: number, ly: number, mag: number) {
    const { k, R, g, t } = this, r = R + 30 * k, p = m.path ?? [], at = m.pathAt ?? 0, xy = (d: V2): V2 => { const n = Math.max(0.001, hypot2(d[0], d[1])); return [(d[0] / n) * r, (-d[1] / n) * r]; }; for (let i = 1; i < p.length; i++) { const a = Math.atan2(-p[i - 1]![1], p[i - 1]![0]), b = a + wrapPi(Math.atan2(-p[i]![1], p[i]![0]) - a); g.beginPath(); g.arc(0, 0, r, a, b, b < a); g.lineWidth = 7 * k; g.strokeStyle = INK + '.5)'; g.stroke(); g.lineWidth = 3 * k; g.strokeStyle = i <= at ? C.wave : 'rgba(241,241,234,.5)'; g.stroke(); }
    p.forEach((d, i) => { const [x, y] = xy(d); if (i < at) this.dot(x, y, 7 * k, C.wave); else if (i === at) { const on = mag > 0.5 && lx * d[0] + ly * d[1] > 0.76 * mag; this.dot(x, y, (11 + 2 * Math.sin(t * 12)) * k, on ? C.wave : C.gold); this.chev(d[0], d[1], on, R + 46 * k, 2); } else this.dot(x, y, 5.500 * k, C.paper, 0.75); });
  }
  /** 驭舟：上方弧尺，正中是船头，鱼标落进海青段就是对正 */
  private helm(s: FightState, m: ActiveMove) {
    const { k, R, g } = this, r = R + 34 * k, off = clamp(-wrapPi(s.fish.yaw - s.boat.yaw), -1.200, 1.200), al = m.def.p?.align ?? 0.31, ok = Math.abs(off) <= al, nd = m.need?.[0]; this.arc(r, UP - 1.250, UP + 1.250, 5 * k, 'rgba(241,241,234,.55)'); this.arc(r, UP - al, UP + al, 9 * k, ok ? C.wave : C.sea); this.path([[0, -r + 17 * k], [0, -r + 4 * k]], 3 * k, C.paper);
    g.save(); g.rotate(off); this.path([[-9 * k, -r - 20 * k], [0, -r - 7 * k], [9 * k, -r - 20 * k]], 5 * k, ok ? C.wave : C.gold); g.restore(); const d = nd !== undefined && Math.abs(nd) > 0.1 ? Math.sign(nd) : ok ? 0 : Math.sign(off); if (d) this.chev(d, 0, Math.sign(s.boat.steer) === d && Math.abs(s.boat.steer) > 0.2); else this.word('收', R + 34 * k, C.wave, 30);
  }
  private bite(s: FightState) {
    const b = s.bite!, { k, R } = this; if (b.state === 'nibble') { this.g.beginPath(); this.g.arc(0, 0, R * 0.8, 0, TAU); this.g.fillStyle = INK + '.42)'; this.g.fill(); for (let i = 0; i < 2; i++) { const q = (this.t * 0.8 + i * 0.5) % 1; this.arc(R * (0.8 + q * 0.7), 0, TAU, 2.500 * k, C.paper, 1 - q); } const g = this.g; g.save(); g.translate(0, Math.sin(this.t * 22) * 2.500 * k); g.scale(2 * k, 2 * k); g.translate(-12, -12); g.lineWidth = 1.700; g.strokeStyle = C.paper; g.stroke(iconPath('hook')); g.restore(); this.word(/*brush*/ '在试探', R + 22 * k, C.paper, 25); this.chips(['先别动'], -1, R + 48 * k); }
    else if (b.state === 'take') { const d = this.t * 8; this.arc(R + (10 + 5 * Math.sin(d)) * k, 0, TAU, 8 * k, C.gold); this.paper(/*brush*/ '顿', 1.120 + 0.05 * Math.sin(d), 'hot'); if (!this.o.touch) this.chips(['空格'], 0, R + 40 * k); }
  }
  private broken(s: FightState, o: PromptOpt) {
    const b = s.broken!, { k, R } = this, q = b.spent ? 1 : clamp(1 - b.t / b.dur), hold = s.chain.hold, lit = s.line.reelSpeed > 0.1; this.arc(R + 9 * k, UP, UP + TAU * q, 7 * k, !b.spent && q < 0.3 ? C.hot : C.gold); if (hold > 0) this.arc(R + 21 * k, UP, UP + TAU * clamp(hold), 7 * k, C.hot); else this.flow(1, lit); this.paper(hold > 0 ? /*brush*/ '留' : /*brush*/ '收', 1, 'hot'); const L = o.touch ? '' : '左键　'; if (b.spent) this.chips([L + '精力已尽 收到船边'], 0, R + 34 * k); else this.chips(s.chain.ready && o.hintBait ? [L + '收线三倍', o.hintBait] : [L + '收线三倍'], hold > 0 ? 1 : 0, R + 34 * k);
  }
  /** 起鱼的最后一搏：一圈一顿，need 下 */
  private landing(s: FightState) {
    const l = s.landing!, { k, R } = this, done = l.hits >= l.need, left = l.dur - l.t; for (let i = 0; i < l.need; i++) { const gap = 0.14, a = UP + (i / l.need) * TAU + gap / 2, b = UP + ((i + 1) / l.need) * TAU - gap / 2; this.arc(R + 11 * k, a, b, 8 * k, i < l.hits ? C.gold : 'rgba(241,241,234,.4)'); } if (!done) { const q = clamp(left / 0.9), now = Math.abs(left) < (l.window ?? 0.2) * 0.8; if (left < 1.200) this.arc(R + 20 * k + q * 66 * k, 0, TAU, (now ? 8 : 4) * k, C.gold, 1 - q * 0.6); } this.paper(done ? /*brush*/ '起' : /*brush*/ '顿', done ? 1.250 : 1, 'hot'); if (!done) this.chips([this.o.touch ? '圈合上的一刻顿' : '圈合上的一刻　空格'], 0, R + 50 * k);
  }
}
