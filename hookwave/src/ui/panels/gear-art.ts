// 竿、轮、弦、钩的正面画。颜色与琴身轮廓跟 render/boat/axe.ts 的 3D 竿同一套，手里拿的与墙上挂的认得出是同一件。
// 整竿画在 1200×330 的画布上：琴身 → 琴颈 → 竿身 → 竿尖 → 垂下来的钩，各件都在真实的先后次序上。
import type { GearSlot } from '../../core/types';
import type { GearDef } from '../../sim/build/api';
import { svg } from '../dom';

type Shape = 'tele' | 'offset' | 'hollow' | 'vee' | 'rex' | 'bolt' | 'star' | 'moon' | 'brick' | 'fluke' | 'lap';
interface RodPaint { sh: Shape; body: string; edge: string; guard: string; neck: string; blank: string; tip: string; grad?: string; gold?: boolean }
const rp = (sh: Shape, body: string, edge: string, guard: string, neck: string, blank: string, tip: string, grad?: string, gold?: boolean): RodPaint => ({ sh, body, edge, guard, neck, blank, tip, grad, gold });
const RODS: Record<string, RodPaint> = {
  bamboo: rp('tele', '#E8B25A', '#FFF1D6', '#FF4D5E', '#E9B778', '#FFB930', '#FF4D5E'), oldwood: rp('offset', '#C8641E', '#3A1C12', '#F2E2C0', '#A8713C', '#8A3E1C', '#F2E2C0', '#F0B040'), iron: rp('hollow', '#9FB0C2', '#12264A', '#FFC933', '#E9B778', '#5E7086', '#FFC933'),
  ebony: rp('hollow', '#FF6FB5', '#FFF1D6', '#FF3DA5', '#3A2030', '#FF6FB5', '#FFD84A', undefined, true), coral: rp('vee', '#FF4A1F', '#FFC21F', '#FFF1D6', '#3A1C12', '#FF4A1F', '#FFC21F', '#FFB01F'), bone: rp('rex', '#F4F0E4', '#12264A', '#12D6C8', '#2A2238', '#F4F0E4', '#12D6C8'),
  thunder: rp('bolt', '#D4FF3A', '#12264A', '#12264A', '#1B2550', '#2A4480', '#D4FF3A'), moon: rp('moon', '#CFC4FF', '#7C5CFF', '#F5FBFF', '#2A2150', '#8C78FF', '#F5FBFF'), ice: rp('brick', '#7FE9FF', '#F5FBFF', '#1C9BFF', '#0E2A48', '#57D8FF', '#F5FBFF'),
  qin: rp('lap', '#12B8AE', '#FFC933', '#0E2240', '#0E2240', '#12B8AE', '#FFC933', undefined, true), jade: rp('offset', '#6FE8B0', '#F5FBFF', '#F5FBFF', '#E9B778', '#3CCB90', '#F5FBFF'), atlas: rp('fluke', '#1D4C96', '#3FE0FF', '#1C9BFF', '#0A1830', '#1D56A8', '#3FE0FF'), star: rp('star', '#6B49FF', '#FF3DA5', '#FFC933', '#1C1440', '#6B49FF', '#FF3DA5'),
};
const REELS: Record<string, [body: string, rim: string, knob: string, holes: number, metal?: boolean]> = {
  bamboo: ['#FFB930', '#FFF1D6', '#FF4D5E', 6], wood: ['#1E3E78', '#FF4D5E', '#FFC933', 5], copper: ['#C8743A', '#FFC98A', '#12D6C8', 6, true], iron: ['#8FA0B4', '#C8D4E0', '#FF7A1F', 5, true], bone: ['#F4F0E4', '#12D6C8', '#FF3DA5', 4], ebony: ['#35264C', '#FF3DA5', '#FFC933', 5],
  ice: ['#57D8FF', '#F5FBFF', '#1C9BFF', 6], thunder: ['#1E3E78', '#D4FF3A', '#D4FF3A', 3], moon: ['#8C78FF', '#E6DEFF', '#F5FBFF', 4], atlas: ['#1D4C96', '#3FE0FF', '#FFC933', 8], star: ['#6B49FF', '#FF3DA5', '#FFC933', 5],
};
const LINES: Record<string, string> = { silk: '#F5FBFF', cotton: '#FFE3B0', old: '#FFE3B0', hemp: '#FFB930', copper: '#FF8A4A', dragon: '#3CF0A0', fire: '#FF7A1F', ice: '#8CF0FF', moon: '#D8CCFF', thunder: '#D4FF3A' };
/** 钩的形：[形, 颜色, 高光, 附件] */
const HOOKS: Record<string, [kind: 'j' | 'pin' | 'triple' | 'anchor' | 'zig' | 'moon' | 'curl' | 'titan', col: string, hi: string, extra?: 'barbs' | 'bell' | 'hot' | 'wrap']> = {
  plainhook: ['j', '#A9BCD0', '#F5FBFF'], bonebarb: ['j', '#EADFC2', '#FFFDF4', 'wrap'], doublebarb: ['j', '#8FA6C0', '#F5FBFF', 'barbs'], straightpin: ['pin', '#FFD24A', '#FFF6D0'], eagleclaw: ['j', '#FF8AC4', '#FFE3F1', 'wrap'], triplehook: ['triple', '#9DB4CC', '#F5FBFF'], redhot: ['j', '#FF5A2A', '#FFD84A', 'hot'],
  anchorhook: ['anchor', '#4E86C8', '#CFE6FF'], vampirefang: ['j', '#D9A63A', '#FFF1B8', 'bell'], zapper: ['zig', '#D4FF3A', '#FBFFE0'], crescent: ['moon', '#CFC4FF', '#FFFFFF'], earworm: ['curl', '#7FE9FF', '#FFFFFF'], darkmatter: ['curl', '#5B3FD6', '#D8CCFF'], titanhook: ['titan', '#1FBFE0', '#D9FBFF', 'barbs'],
};
export const lineCol = (d?: GearDef) => LINES[d?.look ?? ''] ?? LINES.silk!;
/** 一件装备最有代表性的颜色，列表里当底色用 */
export const gearCol = (d: GearDef) => (d.slot === 'rod' ? (RODS[d.look ?? ''] ?? RODS.bamboo!).body : d.slot === 'reel' ? (REELS[d.look ?? ''] ?? REELS.wood!)[0] : d.slot === 'line' ? lineCol(d) : (HOOKS[d.id] ?? HOOKS.plainhook!)[1]);

const mir = (p: [number, number][]) => [...p, ...p.slice(1, -1).reverse().map(([x, y]): [number, number] => [x, -y])];
const OUT: Record<Shape, { p: [number, number][]; sharp?: boolean }> = {
  tele: { p: [[-0.03, 0], [-0.02, 0.085], [0.05, 0.118], [0.12, 0.088], [0.18, 0.09], [0.24, 0.095], [0.262, 0.06], [0.215, 0.03], [0.225, 0], [0.24, -0.04], [0.225, -0.085], [0.17, -0.085], [0.11, -0.08], [0.05, -0.115], [-0.015, -0.085]] },
  offset: { p: [[-0.045, 0.02], [-0.035, 0.09], [0.03, 0.122], [0.1, 0.092], [0.16, 0.09], [0.22, 0.112], [0.272, 0.095], [0.25, 0.055], [0.21, 0.03], [0.22, 0], [0.245, -0.035], [0.3, -0.075], [0.275, -0.105], [0.21, -0.098], [0.15, -0.076], [0.09, -0.09], [0.03, -0.12], [-0.02, -0.085]] },
  hollow: { p: mir([[-0.05, 0], [-0.03, 0.095], [0.045, 0.138], [0.115, 0.1], [0.165, 0.098], [0.225, 0.105], [0.262, 0.07], [0.235, 0.03], [0.235, 0]]) },
  vee: { p: [[-0.085, 0.15], [0, 0.142], [0.2, 0.05], [0.27, 0.032], [0.27, -0.032], [0.2, -0.05], [0, -0.142], [-0.085, -0.15], [-0.07, -0.105], [0.04, -0.026], [0.055, 0], [0.04, 0.026], [-0.07, 0.105]], sharp: true },
  rex: { p: [[-0.07, 0.155], [0.02, 0.135], [0.07, 0.07], [0.15, 0.068], [0.27, 0.1], [0.3, 0.07], [0.24, 0.03], [0.24, -0.03], [0.2, -0.066], [0.1, -0.082], [0.02, -0.15], [-0.03, -0.135], [-0.055, -0.03], [-0.035, 0.03]], sharp: true },
  bolt: { p: [[-0.1, 0.04], [-0.01, 0.15], [0.05, 0.075], [0.09, 0.115], [0.27, 0.03], [0.27, -0.03], [0.16, -0.1], [0.12, -0.05], [0.055, -0.14], [0.01, -0.04], [-0.02, -0.07]], sharp: true },
  star: { p: Array.from({ length: 10 }, (_, i): [number, number] => { const a = (i / 10) * 6.2832, r = i % 2 ? 0.082 : 0.172; return [0.1 + Math.cos(a) * r, Math.sin(a) * r]; }), sharp: true },
  moon: { p: [[-0.07, 0.1], [-0.01, 0.135], [0.07, 0.145], [0.15, 0.12], [0.215, 0.065], [0.25, 0.03], [0.25, -0.03], [0.215, -0.065], [0.15, -0.12], [0.07, -0.145], [-0.01, -0.135], [-0.07, -0.1], [-0.01, -0.082], [0.035, -0.045], [0.05, 0], [0.035, 0.045], [-0.01, 0.082]] },
  brick: { p: [[-0.03, 0.062], [-0.018, 0.074], [0.2, 0.074], [0.24, 0.05], [0.24, -0.05], [0.2, -0.074], [-0.018, -0.074], [-0.03, -0.062]], sharp: true },
  fluke: { p: [[-0.11, 0.165], [-0.03, 0.15], [0.05, 0.085], [0.13, 0.05], [0.25, 0.036], [0.25, -0.036], [0.13, -0.05], [0.05, -0.085], [-0.03, -0.15], [-0.11, -0.165], [-0.06, -0.075], [-0.015, -0.012], [-0.015, 0.012], [-0.06, 0.075]] },
  lap: { p: mir([[-0.05, 0], [-0.05, 0.05], [0, 0.078], [0.1, 0.066], [0.2, 0.074], [0.3, 0.05], [0.32, 0.03], [0.32, 0]]) },
};
const f1 = (x: number) => x.toFixed(1);
const mix = (a: string, b: string, k: number) => '#' + [1, 3, 5].map((i) => Math.round(parseInt(a.slice(i, i + 2), 16) * (1 - k) + parseInt(b.slice(i, i + 2), 16) * k).toString(16).padStart(2, '0')).join('');
const lite = (c: string, k: number) => mix(c, '#FFFFFF', k), dark = (c: string, k: number) => mix(c, '#071427', k);
/** 闭合轮廓：圆的过样条，尖的只把角磨圆一点 */
function outline(p: [number, number][], sharp?: boolean) {
  const n = p.length, at = (i: number) => p[(i + n) % n]!;
  if (sharp) return p.map((q, i) => { const a = at(i - 1), b = at(i + 1), k = (r: [number, number]) => { const d = Math.hypot(r[0] - q[0], r[1] - q[1]), u = Math.min(0.35, 9 / d); return `${f1(q[0] + (r[0] - q[0]) * u)} ${f1(q[1] + (r[1] - q[1]) * u)}`; }; return `${i ? 'L' : 'M'}${k(a)}Q${f1(q[0])} ${f1(q[1])} ${k(b)}`; }).join('') + 'Z';
  return `M${f1(p[0]![0])} ${f1(p[0]![1])}` + p.map((q, i) => { const a = at(i - 1), b = at(i + 1), c = at(i + 2), t = 1 / 6; return `C${f1(q[0] + (b[0] - a[0]) * t)} ${f1(q[1] + (b[1] - a[1]) * t)} ${f1(b[0] - (c[0] - q[0]) * t)} ${f1(b[1] - (c[1] - q[1]) * t)} ${f1(b[0])} ${f1(b[1])}`; }).join('') + 'Z';
}
let uid = 0;
const lin = (id: string, st: [number, string, number?][], v = true) => `<linearGradient id="${id}" x1="0" y1="0" x2="${v ? 0 : 1}" y2="${v ? 1 : 0}">${st.map(([o, c, a]) => `<stop offset="${o}" stop-color="${c}"${a === undefined ? '' : ` stop-opacity="${a}"`}/>`).join('')}</linearGradient>`;
const chrome = (id: string, gold?: boolean) => lin(id, gold ? [[0, '#FFF0B8'], [0.42, '#D99A2B'], [0.5, '#7A4A10'], [0.62, '#FFD977'], [1, '#A86C18']] : [[0, '#FFFFFF'], [0.42, '#A8BACB'], [0.5, '#4C6178'], [0.62, '#E8F1F8'], [1, '#7F93A8']]);

const CY = 130, X = (s: number) => (s <= 1.02 ? 64 + (s + 0.1) * 440 : 556.8 + ((s - 1.02) / 2.38) * 560), S = 440, SY = 500;
/** 竿身下垂的弧度：u 从琴颈末端 0 到竿尖 1 */
const sag = (u: number, b: number) => CY + b * Math.pow(u, 2.1);

function reelG(k: string, d: GearDef | undefined, cx: number, cy: number, r: number, line: string) {
  const [body, rim, knob, n, metal] = REELS[d?.look ?? ''] ?? REELS.wood!, hole = (i: number) => { const a = (i / n) * 6.2832 - 0.6; return `<ellipse cx="${f1(cx + Math.cos(a) * r * 0.5)}" cy="${f1(cy + Math.sin(a) * r * 0.5)}" rx="${f1(r * 0.17)}" ry="${f1(r * (n > 6 ? 0.1 : 0.14))}" transform="rotate(${f1((a * 180) / Math.PI)} ${f1(cx + Math.cos(a) * r * 0.5)} ${f1(cy + Math.sin(a) * r * 0.5)})" fill="${dark(body, 0.72)}"/>`; };
  return `<defs><radialGradient id="${k}b" cx=".36" cy=".26" r=".95"><stop offset="0" stop-color="${lite(body, 0.5)}"/><stop offset=".45" stop-color="${body}"/><stop offset="1" stop-color="${dark(body, 0.5)}"/></radialGradient>${lin(k + 'r', [[0, lite(rim, 0.55)], [0.5, rim], [1, dark(rim, 0.35)]])}${chrome(k + 'm')}</defs>`
    + `<ellipse cx="${cx + 4}" cy="${cy + 9}" rx="${r * 1.02}" ry="${r}" fill="#071427" opacity=".4"/><circle cx="${cx}" cy="${cy}" r="${r}" fill="url(#${k}r)"/><circle cx="${cx}" cy="${cy}" r="${r * 0.88}" fill="${dark(line, 0.35)}"/>${[0.86, 0.82, 0.78].map((q) => `<circle cx="${cx}" cy="${cy}" r="${f1(r * q)}" fill="none" stroke="${line}" stroke-width="${f1(r * 0.025)}"/>`).join('')}`
    + `<g class="ga-spin" style="transform-origin:${cx}px ${cy}px"><circle cx="${cx}" cy="${cy}" r="${r * 0.74}" fill="url(#${k}b)"/>${Array.from({ length: n }, (_, i) => hole(i)).join('')}<circle cx="${cx}" cy="${cy}" r="${r * 0.23}" fill="url(#${k}m)"/><circle cx="${cx}" cy="${cy}" r="${r * 0.09}" fill="#24384F"/><path d="M${cx} ${cy}L${f1(cx + r * 0.62)} ${f1(cy + r * 0.62)}" stroke="url(#${k}m)" stroke-width="${f1(r * 0.13)}" stroke-linecap="round"/><circle cx="${f1(cx + r * 0.64)}" cy="${f1(cy + r * 0.66)}" r="${f1(r * 0.24)}" fill="${dark(knob, 0.4)}"/><circle cx="${f1(cx + r * 0.62)}" cy="${f1(cy + r * 0.6)}" r="${f1(r * 0.23)}" fill="${knob}"/><ellipse cx="${f1(cx + r * 0.56)}" cy="${f1(cy + r * 0.52)}" rx="${f1(r * 0.09)}" ry="${f1(r * 0.05)}" fill="#fff" opacity=".7"/></g>`
    + `<path d="M${f1(cx - r * 0.66)} ${f1(cy - r * 0.34)}A${f1(r * 0.74)} ${f1(r * 0.74)} 0 0 1 ${f1(cx - r * 0.1)} ${f1(cy - r * 0.73)}" fill="none" stroke="#fff" stroke-width="${f1(r * 0.05)}" stroke-linecap="round" opacity="${metal ? 0.85 : 0.6}"/>`;
}
/** 钩：眼在 (x, y)，往下长 h */
function hookG(k: string, d: GearDef | undefined, x: number, y: number, h: number) {
  const [kind, col, hi, extra] = HOOKS[d?.id ?? ''] ?? HOOKS.plainhook!, u = h / 100, w = 9 * u, p = (q: string, sw = w, c = `url(#${k})`) => `<path d="${q}" fill="none" stroke="${c}" stroke-width="${f1(sw)}" stroke-linecap="round" stroke-linejoin="round"/>`, at = (a: number, b: number) => `${f1(x + a * u)} ${f1(y + b * u)}`;
  const two = (q: string, sw = w) => p(q, sw + 5 * u, '#071427') + p(q, sw) + p(q, sw * 0.28, hi), J = `M${at(0, 10)}L${at(0, 62)}C${at(0, 100)} ${at(-46, 100)} ${at(-46, 62)}L${at(-46, 48)}`, tip = (a: number, b: number, m = 1) => `<path d="M${at(a, b - 14)}L${at(a - 8, b + 4)}L${at(a + 3, b + 2)}L${at(a + 16 * m, b + 12)}Z" fill="${col}" stroke="#071427" stroke-width="${f1(2.5 * u)}" stroke-linejoin="round"/>`;
  const ring = `<circle cx="${f1(x)}" cy="${f1(y + 4 * u)}" r="${f1(6.5 * u)}" fill="none" stroke="#071427" stroke-width="${f1(9 * u)}"/><circle cx="${f1(x)}" cy="${f1(y + 4 * u)}" r="${f1(6.5 * u)}" fill="none" stroke="${col}" stroke-width="${f1(4.5 * u)}"/>`;
  const defs = `<defs>${lin(k, extra === 'hot' ? [[0, '#5A6B80'], [0.45, '#FF5A2A'], [1, '#FFD84A']] : [[0, lite(col, 0.25)], [0.6, col], [1, dark(col, 0.3)]])}</defs>`;
  const G = kind === 'pin' ? two(`M${at(-22, 12)}L${at(-22, 78)}C${at(-22, 98)} ${at(16, 98)} ${at(16, 78)}L${at(16, 22)}`, w * 0.6) + `<path d="M${at(-32, 6)}h${f1(58 * u)}l${f1(-6 * u)} ${f1(18 * u)}h${f1(-46 * u)}z" fill="#F5FBFF" stroke="#071427" stroke-width="${f1(2.5 * u)}" stroke-linejoin="round"/>` : kind === 'triple' ? two(`M${at(0, 10)}L${at(0, 60)}C${at(0, 92)} ${at(36, 92)} ${at(36, 60)}`) + tip(36, 58, -0.9) + two(J) + tip(-46, 50) + two(`M${at(0, 10)}L${at(0, 96)}`, w * 0.9)
    : kind === 'anchor' ? two(`M${at(0, 10)}L${at(0, 92)}M${at(-42, 58)}C${at(-36, 98)} ${at(36, 98)} ${at(42, 58)}M${at(-18, 26)}L${at(18, 26)}`) + tip(-42, 58) + tip(42, 58, -1) : kind === 'zig' ? two(`M${at(0, 10)}L${at(14, 34)}L${at(-6, 42)}L${at(8, 66)}C${at(4, 100)} ${at(-40, 98)} ${at(-42, 62)}`) + tip(-42, 60) : kind === 'moon' ? `<path d="M${at(4, 10)}C${at(34, 44)} ${at(14, 100)} ${at(-34, 92)}C${at(-52, 88)} ${at(-56, 68)} ${at(-50, 50)}C${at(-44, 76)} ${at(-14, 76)} ${at(-8, 48)}C${at(-5, 32)} ${at(-6, 20)} ${at(4, 10)}Z" fill="url(#${k})" stroke="#071427" stroke-width="${f1(3 * u)}"/>`
      : kind === 'curl' ? two(`M${at(0, 10)}L${at(0, 34)}C${at(22, 36)} ${at(22, 56)} ${at(4, 56)}C${at(-14, 56)} ${at(-10, 38)} ${at(4, 42)}M${at(4, 56)}C${at(8, 100)} ${at(-44, 102)} ${at(-46, 62)}`, w * 0.85) + tip(-46, 60) : two(J, kind === 'titan' ? w * 1.5 : w) + tip(-46, 50);
  const ex = extra === 'barbs' ? p(`M${at(2, 36)}L${at(14, 26)}M${at(2, 50)}L${at(14, 40)}`, 5 * u, '#071427') + p(`M${at(2, 36)}L${at(13, 27)}M${at(2, 50)}L${at(13, 41)}`, 3 * u, hi) : extra === 'wrap' ? [18, 24, 30].map((q) => p(`M${at(-6, q)}L${at(6, q + 2)}`, 4 * u, '#FF4D5E')).join('') : extra === 'bell' ? `<circle cx="${f1(x + 14 * u)}" cy="${f1(y + 34 * u)}" r="${f1(11 * u)}" fill="#FFC933" stroke="#071427" stroke-width="${f1(2.5 * u)}"/><path d="M${at(6, 36)}h${f1(16 * u)}M${at(14, 37)}v${f1(6 * u)}" stroke="#071427" stroke-width="${f1(2.2 * u)}"/>` : '';
  return defs + ring + G + ex;
}
function bodyG(k: string, p: RodPaint, crop = false) {
  const o = OUT[p.sh], pt = o.p.map(([a, b]): [number, number] => [X(a), CY - b * SY]), d = outline(pt, o.sharp), gx = X(0.1), px = (s: number, w: number, ht: number) => `<rect x="${f1(X(s) - w / 2)}" y="${CY - ht / 2}" width="${w}" height="${ht}" rx="4" fill="#0A1526"/><rect x="${f1(X(s) - w / 2)}" y="${CY - ht / 2}" width="${w}" height="3" rx="1.5" fill="#fff" opacity=".35"/>${[-15, -5, 5, 15].map((y) => `<circle cx="${f1(X(s))}" cy="${CY + y}" r="2.4" fill="url(#${k}m)"/>`).join('')}`;
  const nk = X(0.16), ne = X(1.02), frets = Array.from({ length: 15 }, (_, i) => X(0.24) + (ne - X(0.24)) * (1 - Math.pow(0.905, i * 1.05)) * 1.24).filter((x) => x < ne - 8);
  return `<defs>${lin(k + 'b', p.grad ? [[0, lite(p.grad, 0.25)], [0.5, mix(p.grad, p.body, 0.45)], [1, dark(p.body, 0.25)]] : [[0, lite(p.body, 0.38)], [0.45, p.body], [1, dark(p.body, 0.3)]])}${chrome(k + 'm', p.gold)}${lin(k + 'n', [[0, lite(p.neck, 0.28)], [0.35, p.neck], [1, dark(p.neck, 0.45)]])}<clipPath id="${k}c"><path d="${d}"/></clipPath></defs>`
    + (crop ? '' : `<g class="ga-cable">${cable(-40, X(-0.02) - 4)}</g>`)
    + `<path d="${d}" transform="translate(3 12)" fill="#071427" opacity=".4"/><path d="${d}" transform="translate(0 6)" fill="${dark(p.edge, 0.45)}" stroke="${dark(p.edge, 0.45)}" stroke-width="5"/><path d="${d}" fill="url(#${k}b)" stroke="${p.edge}" stroke-width="5" stroke-linejoin="round"/>`
    + `<g clip-path="url(#${k}c)"><path d="M${f1(gx - 30)} ${CY + 14}C${f1(gx - 20)} ${CY + 62} ${f1(gx + 50)} ${CY + 40} ${f1(gx + 78)} ${CY + 56}L${f1(gx + 96)} ${CY - 30}L${f1(gx + 20)} ${CY - 34}Z" fill="${p.guard}"/><path d="M${f1(X(-0.12))} ${CY - 92}H${f1(X(0.34))}V${CY - 40}C${f1(X(0.2))} ${CY - 14} ${f1(X(0.05))} ${CY - 52} ${f1(X(-0.12))} ${CY - 22}Z" fill="#fff" opacity=".2"/></g>`
    // 琴颈盖在琴身上，一直伸到竿身
    + `<path d="M${f1(nk)} ${CY - 17}L${f1(ne)} ${CY - 13}V${CY + 13}L${f1(nk)} ${CY + 17}Z" transform="translate(0 7)" fill="#071427" opacity=".35"/><path d="M${f1(nk)} ${CY - 17}L${f1(ne)} ${CY - 13}V${CY + 13}L${f1(nk)} ${CY + 17}Z" fill="url(#${k}n)"/>${frets.map((x) => `<path d="M${f1(x)} ${CY - 15}V${CY + 15}" stroke="#E8F1F8" stroke-width="1.6" opacity=".75"/>`).join('')}${[1, 3, 5, 7, 10].map((i) => (frets[i + 1] ? `<circle cx="${f1((frets[i]! + frets[i + 1]!) / 2)}" cy="${CY}" r="3.6" fill="${p.neck < '#8' ? '#F5FBFF' : '#071427'}" opacity=".85"/>` : '')).join('')}`
    + px(0.075, 16, 44) + px(0.145, 14, 42) + `<rect x="${f1(X(0.012))}" y="${CY - 21}" width="9" height="42" rx="3" fill="url(#${k}m)"/>${[-9, -3, 3, 9].map((y) => `<path d="M${f1(X(0.02))} ${CY + y}L${f1(ne - 4)} ${CY + y * 0.8}" stroke="#F5FBFF" stroke-width="1.1" opacity=".8"/>`).join('')}`
    + [[0.045, 34], [0.095, 40]].map(([s, y]) => `<circle cx="${f1(X(s!))}" cy="${CY + y! + 2}" r="8.5" fill="#071427" opacity=".5"/><circle cx="${f1(X(s!))}" cy="${CY + y!}" r="8" fill="url(#${k}m)"/><path d="M${f1(X(s!))} ${CY + y! - 1}v-6" stroke="#071427" stroke-width="2"/>`).join('');
}
/** 螺旋电缆：从画面左边进来，插进琴身 */
function cable(x0: number, x1: number) {
  const n = 8, y = CY + 6, w = (x1 - x0) / n; let a = `M${x0 - 30} ${y + 4}`; for (let i = 0; i < n; i++) { const x = x0 + i * w; a += `C${f1(x + w * 0.9)} ${y - 26} ${f1(x + w * 1.25)} ${y + 30} ${f1(x + w * 0.5)} ${y + 22}S${f1(x + w * 0.5)} ${y - 14} ${f1(x + w)} ${y}`; }
  return `<path d="${a}" fill="none" stroke="#7E1D33" stroke-width="10"/><path d="${a}" fill="none" stroke="var(--coral)" stroke-width="7"/><path d="${a}" fill="none" stroke="#fff" stroke-width="1.6" opacity=".45" transform="translate(-1 -2)"/><rect x="${x1 - 6}" y="${y - 9}" width="20" height="17" rx="3" fill="#C9D6E2"/>`;
}
export interface Rig { rod?: GearDef; reel?: GearDef; line?: GearDef; hook?: GearDef; bait?: string }
/** 部件在画布上的位置（占宽、占高的比例），标签与镜头推近都照它 */
export const RIG_W = 1200, RIG_H = 330;
export const SPOT: Record<GearSlot | 'bait', [x: number, y: number]> = { rod: [0.13, CY / RIG_H], reel: [X(0.62) / RIG_W, 0.62], line: [0.69, 0.4], hook: [1128 / RIG_W, 0.82], bait: [1106 / RIG_W, 0.95] };
/** 整根竿。每件装备一个 <g data-part>，换件时只要重画整张 */
export function rigSvg(g: Rig, cls = ''): SVGSVGElement {
  const k = `rg${++uid}`, p = RODS[g.rod?.look ?? ''] ?? RODS.bamboo!, L = lineCol(g.line), bend = 58, x0 = X(1.02), x1 = 1117, U = (u: number) => x0 + (x1 - x0) * u, top: string[] = [], bot: string[] = [], N = 24;
  for (let i = 0; i <= N; i++) { const u = i / N, w = 10.5 * Math.pow(1 - u, 1.1) + 2; top.push(`${f1(U(u))} ${f1(sag(u, bend) - w)}`); bot.unshift(`${f1(U(u))} ${f1(sag(u, bend) + w)}`); }
  const gs = [0.05, 0.2, 0.37, 0.53, 0.68, 0.81, 0.92, 1], rx = X(0.62), ry = CY + 74, ring = (u: number, i: number) => { const r = [15, 12, 9.5, 7.6, 6, 5, 4.4, 4.6][i]!, y = sag(u, bend) + 10.5 * Math.pow(1 - u, 1.1) + r + 1; return { x: U(u), y, r }; }, R = gs.map(ring);
  const path = `M${rx + 30} ${ry - 44}Q${f1((rx + R[0]!.x) / 2 + 24)} ${f1(R[0]!.y + 4)} ${f1(R[0]!.x)} ${f1(R[0]!.y)}` + R.slice(1).map((q, i) => { const a = R[i]!; return `Q${f1((a.x + q.x) / 2)} ${f1((a.y + q.y) / 2 + 4)} ${f1(q.x)} ${f1(q.y)}`; }).join('') + `L1128 ${CY + 118}`;
  return svg(`<svg viewBox="0 0 ${RIG_W} ${RIG_H}" aria-hidden="true">
  <g data-part="rod"><defs>${lin(k + 'k', [[0, p.blank], [0.7, p.blank], [1, p.tip]], false)}${lin(k + 'h', [[0, '#fff', 0.55], [0.35, '#fff', 0], [0.6, '#071427', 0], [1, '#071427', 0.5]])}</defs>
  <path d="M${top.join('L')}L${bot.join('L')}Z" transform="translate(2 9)" fill="#071427" opacity=".35"/><path d="M${top.join('L')}L${bot.join('L')}Z" fill="url(#${k}k)"/><path d="M${top.join('L')}L${bot.join('L')}Z" fill="url(#${k}h)"/>
  ${R.map((q, i) => { const u = gs[i]!, w = 10.5 * Math.pow(1 - u, 1.1) + 3, y = sag(u, bend), a = Math.atan2(bend * 2.1 * Math.pow(u, 1.1), x1 - x0) * 57.3; return `<g transform="rotate(${f1(a)} ${f1(q.x)} ${f1(y)})"><rect x="${f1(q.x - 9)}" y="${f1(y - w)}" width="18" height="${f1(w * 2)}" rx="2" fill="${p.tip}"/><rect x="${f1(q.x - 9)}" y="${f1(y - w)}" width="18" height="${f1(w * 0.7)}" rx="2" fill="#fff" opacity=".35"/></g>`; }).join('')}
  ${bodyG(k + 'a', p)}<rect x="${f1(X(1.0) - 8)}" y="${CY - 17}" width="30" height="34" rx="4" fill="url(#${k}am)"/>
  <path d="M${rx - 34} ${CY + 12}h68l-10 16h-48z" fill="url(#${k}am)"/><path d="M${rx - 5} ${CY + 22}h10v14h-10z" fill="#7F93A8"/></g>
  <g data-part="line"><path d="${path}" fill="none" stroke="#071427" stroke-width="7" opacity=".55"/><path d="${path}" fill="none" stroke="${L}" stroke-width="3.2" stroke-linejoin="round"/></g>
  <g data-part="rod">${R.map((q) => `<circle cx="${f1(q.x)}" cy="${f1(q.y)}" r="${f1(q.r)}" fill="none" stroke="#4C6178" stroke-width="4.4"/><circle cx="${f1(q.x)}" cy="${f1(q.y)}" r="${f1(q.r)}" fill="none" stroke="#E8F1F8" stroke-width="2.2"/>`).join('')}</g>
  <g data-part="reel">${reelG(k + 'e', g.reel, rx, ry, 56, L)}</g><g data-part="hook">${hookG(k + 'f', g.hook, 1128, CY + 116, 78)}</g></svg>`, cls);
}
/** 单件的小图。竿只取琴身一段，轮是正面，弦是一卷，钩是钩 */
export function partSvg(d: GearDef, cls = ''): SVGSVGElement {
  const k = `pt${++uid}`; let v = '0 0 140 140', b = '';
  if (d.slot === 'rod') { const p = RODS[d.look ?? ''] ?? RODS.bamboo!; v = '4 34 330 200'; b = bodyG(k, p, true); } else if (d.slot === 'reel') b = reelG(k, d, 66, 64, 58, '#F5FBFF'); else if (d.slot === 'hook') b = hookG(k, d, 88, 8, 118);
  else { const c = lineCol(d), n = 9; b = `<defs>${lin(k + 's', [[0, lite(c, 0.45)], [0.4, c], [1, dark(c, 0.5)]], false)}${lin(k + 'f', [[0, '#F5FBFF'], [0.5, '#A9BCD0'], [1, '#5E7086']], false)}</defs><ellipse cx="72" cy="128" rx="50" ry="7" fill="#071427" opacity=".35"/><rect x="36" y="24" width="68" height="92" fill="url(#${k}s)"/>${Array.from({ length: n }, (_, i) => `<path d="M36 ${30 + i * 10}Q70 ${40 + i * 10} 104 ${29 + i * 10}" fill="none" stroke="${dark(c, 0.55)}" stroke-width="1.6" opacity=".55"/><path d="M36 ${34 + i * 10}Q70 ${44 + i * 10} 104 ${33 + i * 10}" fill="none" stroke="#fff" stroke-width="1.4" opacity=".4"/>`).join('')}${[14, 110].map((y) => `<rect x="22" y="${y}" width="96" height="14" rx="5" fill="url(#${k}f)" stroke="#071427" stroke-width="2"/>`).join('')}<path d="M104 60C132 66 112 96 128 118" fill="none" stroke="#071427" stroke-width="6"/><path d="M104 60C132 66 112 96 128 118" fill="none" stroke="${c}" stroke-width="3.4" stroke-linecap="round"/>`; }
  return svg(`<svg viewBox="${v}" aria-hidden="true">${b}</svg>`, 'ga-pt ' + cls);
}
