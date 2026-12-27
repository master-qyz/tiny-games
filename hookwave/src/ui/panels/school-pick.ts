// 三选一：三条通高的色带，各循环演两秒这一派怎么打。选中的那条变宽，按下就学会第一手。
import type { SchoolId } from '../../core/types';
import { registry } from '../../sim/build';
import { t } from '../../i18n';
import { cls, h, svg } from '../dom';
import { btn, rich } from '../dom-kit';
import type { PanelCtx } from '../api';
import { real, schoolInk, schoolName } from './shared';

const FISH = 'M0 0C-14-26-52-34-82-12L-112-34-104 0-112 34-82 12C-52 34-14 26 0 0Z';
/** 每段两秒：u 是 0~1 的进度。竿尖固定在左下，线连到鱼嘴；返回这一帧的线、鱼位与点缀 */
interface Beat { line: string; fish: [x: number, y: number, rot: number]; w: number; extra: string }
const TIP: [number, number] = [96, 150], ease = (x: number) => { const k = Math.max(0, Math.min(1, x)); return k * k * (3 - 2 * k); }, bump = (x: number, a: number, b: number) => (x < a || x > b ? 0 : Math.sin(((x - a) / (b - a)) * Math.PI));
const wavy = (x: number, y: number, amp: number, n: number, ph: number, zig = false) => { let d = `M${TIP[0]} ${TIP[1]}`; const N = 36; for (let i = 1; i <= N; i++) { const u = i / N, e = Math.sin(u * Math.PI), s = zig ? ((i + Math.round(ph)) % 2 ? 1 : -1) : Math.sin(u * n * 6.28 + ph); d += `L${(TIP[0] + (x - TIP[0]) * u).toFixed(1)} ${(TIP[1] + (y - TIP[1]) * u + s * amp * e).toFixed(1)}`; } return d; };
const star = (x: number, y: number, r: number, k = 9, inner = 0.55) => `M${Array.from({ length: k * 2 }, (_, i) => { const a = (i / (k * 2)) * 6.283, q = i % 2 ? r * inner : r; return `${(x + Math.cos(a) * q).toFixed(1)} ${(y + Math.sin(a) * q).toFixed(1)}`; }).join('L')}Z`;
const PLAY: Partial<Record<SchoolId, (u: number, tm: number) => Beat>> = {
  // 顶住：线绷成锯齿，鱼拽不动，最后一下被拉回来
  heavy: (u, tm) => { const pull = ease(u / 0.6), hit = ease((u - 0.66) / 0.08) * (1 - ease((u - 0.8) / 0.2)), x = 300 + pull * 34 - hit * 96, y = 268; return { line: wavy(x, y, 2 + pull * 9 * (1 - hit), 1, tm * 26, true), fish: [x + Math.sin(tm * 60) * 2.5 * pull * (1 - hit), y, 176 + hit * 24], w: 7 + pull * 5, extra: hit > 0.02 ? `<path d="${star(x + 14, y, 30 + hit * 66)}"/>` : `<path d="M${x + 128} ${y - 30}l20-14M${x + 134} ${y}h26M${x + 128} ${y + 30}l20 14" stroke-width="7" stroke-linecap="round" stroke="var(--ink)" opacity="${pull}"/>` }; },
  // 放开：鱼跑出去，浪跟着卷回来，把它推近
  flow: (u) => { const out = ease(u / 0.5), back = ease((u - 0.56) / 0.34), x = 212 + out * 150 - back * 150, y = 262 + Math.sin(u * 12.56) * 8, w = -60 + back * 330; return { line: wavy(x, y, 30 * out * (1 - back) + 4, 1.6, u * 12), fish: [x, y, u < 0.54 ? 180 : 180 - Math.sin(back * 3.14) * 26], w: 6, extra: u > 0.54 ? `<path transform="translate(${430 - w} 0)" d="M0 330C-10 236 40 196 98 214 60 214 46 250 74 262 100 272 118 250 108 232 150 262 142 330 142 330Z" opacity="${1 - ease((back - 0.8) / 0.2)}"/>` : `<path d="M${x + 126} ${y - 22}h34M${x + 132} ${y}h52M${x + 126} ${y + 22}h34" stroke-width="7" stroke-linecap="round" stroke="var(--ink)" opacity="${bump(u, 0.05, 0.5)}"/>` }; },
  // 抢先顿：环收拢的一瞬劈下去，连劈两下
  volt: (u) => { const v = (u * 2) % 1, r = 118 - ease(v / 0.62) * 66, z = bump(v, 0.62, 0.86), x = 300 - z * 22, y = 262; return { line: wavy(x, y, z * 26, 3, v * 30, true), fish: [x, y, 180 + z * 34], w: 7 + z * 5, extra: v < 0.64 ? `<circle cx="${x + 48}" cy="${y}" r="${r}" fill="none" stroke="var(--ink)" stroke-width="${6 + ease(v / 0.62) * 9}"/>` : `<path d="M${x + 40} ${y - 176}l-52 92h36l-22 84 74-112h-40l30-64z" opacity="${Math.min(1, z * 2)}"/>` }; },
};
const SAY: Partial<Record<SchoolId, [string, string]>> = { heavy: [t('Hold on tight'), t('Stay in the {line} Red and hit like a truck.')], flow: [t('Let it run'), t('{give} first. Then the wave comes back for it.')], volt: [t('Be early'), t('{strike} on the ring. Everything goes off at once.')] };
export function pickView(c: PanelCtx, done: (s: SchoolId | null) => void): (dt: number) => void {
  const L: SchoolId[] = ['heavy', 'flow', 'volt']; let sel: SchoolId = 'heavy', tm = 0; const V = L.map((s) => {
    const line = document.createElementNS('http://www.w3.org/2000/svg', 'path'), g = svg('<svg viewBox="0 0 480 400" preserveAspectRatio="xMidYMid meet" aria-hidden="true"><path d="M-40 420Q40 300 96 150" fill="none" stroke="var(--ink)" stroke-width="15" stroke-linecap="round"/><circle cx="2" cy="330" r="30" fill="var(--ink)"/><g class="x"></g><g class="f"><path fill="var(--ink)"/><circle cx="-22" cy="-7" r="5.500"/></g></svg>'), f = g.querySelector<SVGGElement>('.f')!, x = g.querySelector<SVGGElement>('.x')!; f.querySelector('path')!.setAttribute('d', FISH); line.setAttribute('fill', 'none'); line.setAttribute('stroke', 'var(--ink)'); line.setAttribute('stroke-linejoin', 'round'); g.insertBefore(line, x);
    const el = h('button.scp', { 'data-f': 'p-' + s, 'data-first': s === sel, style: { '--sc': schoolInk(s) }, onclick: () => { if (sel === s) go(); else { sel = s; c.string.pluck((L.indexOf(s) + 0.5) / 3, 1.2); paint(); } } }, g, h('span.scp-t', null, h('b.tt', { style: { '--nl': String(Math.max(4, schoolName(s).length)) } }, schoolName(s)), h('span', null, h('strong', null, SAY[s]![0]), h('span', null, rich(SAY[s]![1])))));
    return { s, el, step(u: number) { const q = PLAY[s]!(u, tm); line.setAttribute('d', q.line); line.setAttribute('stroke-width', String(q.w)); f.setAttribute('transform', `translate(${q.fish[0].toFixed(1)} ${q.fish[1].toFixed(1)}) rotate(${q.fish[2].toFixed(1)}) scale(1 ${Math.abs(q.fish[2]) > 90 ? -1 : 1})`); x.innerHTML = q.extra; } };
  });
  const go = () => done(sel), paint = () => { for (const v of V) { cls(v.el, 'on', v.s === sel); v.el.setAttribute('aria-pressed', String(v.s === sel)); } };
  c.body.replaceChildren(h('div.scp-w', null, V.map((v) => v.el))); c.foot.replaceChildren(...real(h('p.scp-n.foot-l', null, t('Change anytime')), btn(t('See all 8'), () => done(null), { id: 'all' }), btn(t('This one'), go, { kind: 'main', id: 'go', first: true, key: ['Space', 'A'], off: registry.schools.get(sel) ? null : '' }))); paint();
  const step = (dt: number) => { tm += dt; const u = (tm / 2) % 1; for (const v of V) v.step(u); }; step(0.5); return step;
}
