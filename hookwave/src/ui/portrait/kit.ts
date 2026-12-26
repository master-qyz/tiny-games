// 立绘的画具：平涂 + 两级阴影 + 一道撞色轮廓光，轮廓是垫在底下、朝右下错开的一层墨，所以线有粗细。
// 坐标：原点在两眼正中，头顶约 -52，下巴约 +48，肩约 +74；半身画布 240×280，原点落在 (120,118)。
export type Mood = 'calm' | 'happy' | 'sad' | 'angry' | 'sly' | 'awe';
export const INK = '#0B1730';
const f1 = (v: number) => +v.toFixed(1);
let uid = 0;
export const nid = () => 'pf' + (uid = (uid + 1) % 1e7).toString(36);
const rgb = (c: string) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
const hex = (v: number[]) => '#' + v.map((x) => Math.max(0, Math.min(255, Math.round(x))).toString(16).padStart(2, '0')).join('');
/** 混色；shade 往冷紫里压，不往黑里压，阴影才有颜色 */
export const mix = (a: string, b: string, k: number) => { const p = rgb(a), q = rgb(b); return hex(p.map((v, i) => v + (q[i]! - v) * k)); };
export const shade = (c: string, k = 0.3) => mix(hex(rgb(c).map((v) => v * (1 - k * 0.55))), '#3A1E6E', k * 0.62);
export const lite = (c: string, k = 0.25) => mix(c, '#FFF6E0', k);
/** 过点曲线：'x,y x,y! …'，带 ! 的是尖角；开口曲线传 open */
export function S(src: string | [number, number, boolean?][], open = false): string {
  const P = typeof src === 'string' ? src.trim().split(/\s+/).map((q) => { const [x, y] = q.replace('!', '').split(',').map(Number); return [x!, y!, q.endsWith('!')] as [number, number, boolean]; }) : src, n = P.length, at = (i: number) => (open ? P[Math.max(0, Math.min(n - 1, i))]! : P[(i + n) % n]!);
  let d = `M${f1(P[0]![0])} ${f1(P[0]![1])}`; for (let i = 0; i < (open ? n - 1 : n); i++) { const a = at(i - 1), b = at(i), c = at(i + 1), e = at(i + 2), k = 0.19, l = Math.hypot(c[0] - b[0], c[1] - b[1]), t = (p: [number, number, boolean?], q: [number, number, boolean?], m: boolean | undefined) => { if (m) return [0, 0]; const L = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1, z = Math.min(1, (l * 2) / L); return [(q[0] - p[0]) * k * z, (q[1] - p[1]) * k * z]; }, u = t(a, c, b[2]), v = t(b, e, c[2]); d += `C${f1(b[0] + u[0]!)} ${f1(b[1] + u[1]!)} ${f1(c[0] - v[0]!)} ${f1(c[1] - v[1]!)} ${f1(c[0])} ${f1(c[1])}`; }
  return d + (open ? '' : 'Z');
}
/** 左右对称的形：只给右半边（从上到下），自动补左边 */
export const sym = (src: string) => { const r = src.trim().split(/\s+/), l = r.slice().reverse().filter((q) => !/^0,/.test(q)).map((q) => (q.startsWith('-') ? q.slice(1) : '-' + q)); return S([...r, ...l].join(' ')); };
export const circ = (x: number, y: number, r: number, ry = r) => `M${f1(x - r)} ${f1(y)}a${f1(r)} ${f1(ry)} 0 1 0 ${f1(r * 2)} 0a${f1(r)} ${f1(ry)} 0 1 0 ${f1(-r * 2)} 0Z`;
export const box = (x: number, y: number, w: number, h: number, r = 3) => `M${f1(x + r)} ${f1(y)}h${f1(w - 2 * r)}a${r} ${r} 0 0 1 ${r} ${r}v${f1(h - 2 * r)}a${r} ${r} 0 0 1 ${-r} ${r}h${f1(-(w - 2 * r))}a${r} ${r} 0 0 1 ${-r} ${-r}v${f1(-(h - 2 * r))}a${r} ${r} 0 0 1 ${r} ${-r}Z`;
export const fill = (d: string, c: string, a?: number) => `<path d="${d}" fill="${c}"${a === undefined ? '' : ` opacity="${a}"`}/>`;
export const ln = (d: string, w = 2.4, c = INK, a?: number) => `<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"${a === undefined ? '' : ` opacity="${a}"`}/>`;
/** 两头尖的一笔：眉、睫毛、发丝、嘴 */
export const tp = (x0: number, y0: number, cx: number, cy: number, x1: number, y1: number, w = 3, c = INK) => { const L = Math.hypot(x1 - x0, y1 - y0) || 1, nx = (-(y1 - y0) / L) * w, ny = ((x1 - x0) / L) * w; return `<path d="M${f1(x0)} ${f1(y0)}Q${f1(cx + nx)} ${f1(cy + ny)} ${f1(x1)} ${f1(y1)}Q${f1(cx - nx)} ${f1(cy - ny)} ${f1(x0)} ${f1(y0)}Z" fill="${c}" stroke="${c}" stroke-width="${f1(w * 0.42)}" stroke-linejoin="round"/>`; };
export const g = (t: string, s: string) => `<g transform="${t}">${s}</g>`;
export interface ShO { /** 轮廓粗细，0 不描 */ w?: number; /** 暗面让开多少 */ sx?: number; sy?: number; rim?: string | null; /** 轮廓光宽 */ rw?: number; /** 画在形内的东西（花纹、投影） */ in?: string; sh?: string }
let RIM = '#1FE0D2';
export const setRim = (c: string) => { RIM = c; };
/** 一个面：墨底 → 轮廓光 → 暗面 → 亮面 → 形内花纹 */
export function sh(d: string, c: string, o: ShO = {}): string {
  const id = nid(), w = o.w ?? 2.6, rw = o.rim === null ? 0 : (o.rw ?? 2.8), sx = o.sx ?? 8, sy = o.sy ?? 2.5, dk = o.sh ?? shade(c);
  return (w ? `<path d="${d}" fill="${INK}" stroke="${INK}" stroke-width="${w * 2}" stroke-linejoin="round" transform="translate(.8 1.200)"/>` : '') + `<clipPath id="${id}"><path d="${d}"/></clipPath><g clip-path="url(#${id})">${rw ? fill(d, o.rim ?? RIM) : ''}<path d="${d}" fill="${dk}" stroke="${dk}" stroke-width="1" transform="translate(${-rw} ${rw ? -0.6 : 0})"/><path d="${d}" fill="${c}" stroke="${c}" stroke-width="1" transform="translate(${-rw - sx} ${-sy})"/>${o.in ?? ''}</g>`;
}
/** 只在 clip 之内画 */
export const within = (d: string, s: string) => { const id = nid(); return `<clipPath id="${id}"><path d="${d}"/></clipPath><g clip-path="url(#${id})">${s}</g>`; };

// ───── 头 ─────
export interface HeadO { /** 头顶、额宽、颧宽、腮宽、下巴宽、下巴低 */ t?: number; a?: number; b?: number; c?: number; d?: number; e?: number }
export const headD = (h: HeadO, turn = 0) => { const t = h.t ?? 50, a = h.a ?? 39, b = h.b ?? 40, c = h.c ?? 33, d = h.d ?? 14, e = h.e ?? 48, q = turn * 3; return S([[q * 0.5, -t], [a * 0.72 + q * 0.4, -t * 0.82], [a, -t * 0.32], [b - q, 6], [c - q, e * 0.62], [d + q, e * 0.96], [q, e], [-d + q, e * 0.96], [-c - q, e * 0.62], [-b - q, 6], [-a, -t * 0.32], [-a * 0.72 + q * 0.4, -t * 0.82]]); };
export interface EyeO { /** 半宽、半高、瞳半径 */ w?: number; h?: number; r?: number; iris?: string; /** 天生的眼皮低垂 0..0.6 */ lid?: number; lash?: number; /** 眼距 */ dx?: number; y?: number; /** 眼袋 */ bag?: number; /** 外眼角上挑（负为下垂） */ up?: number; shadow?: string }
export interface BrowO { w?: number; c?: string; len?: number; y?: number; arch?: number; /** 眉心下压 */ in?: number }
export interface MouthO { w?: number; y?: number; lip?: string; calm?: 'smile' | 'flat' | 'smirk' | 'frown' | 'grin'; gap?: boolean; teeth?: boolean; gold?: boolean }
export type NoseT = 'button' | 'long' | 'hook' | 'wide' | 'small' | 'round' | 'bump' | 'sharp';
let clk = 0;
function eye(s: -1 | 1, m: Mood, o: EyeO, turn: number, skin: string): string {
  const far = turn * s > 0 ? 0.9 : 1, w = (o.w ?? 8.8) * far, h0 = o.h ?? 7.2, x = s * (o.dx ?? 17) + turn * 5, y = o.y ?? 0, up = o.up ?? 1.2, id = nid(); clk++;
  if (m === 'happy') return tp(x - w * 1.05, y + 2.5, x, y - h0 * 1.55, x + w * 1.05, y + 2.5, 3.6) + (o.lash ? tp(x + s * w, y + 2, x + s * (w + 3), y + 1, x + s * (w + 5), y - 2.5, 1.4) : '') + (o.bag ? tp(x - w * 0.7, y + h0 + 1, x, y + h0 + 3.5, x + w * 0.7, y + h0 + 1, 0.9, shade(skin, 0.7)) : '');
  const lid = o.lid ?? 0.12, open = m === 'awe' ? 1.25 : m === 'sad' ? 0.8 - lid * 0.3 : m === 'angry' ? 0.86 - lid * 0.3 : m === 'sly' ? 0.58 : 1 - lid, lo = m === 'sly' ? 0.62 : m === 'angry' ? 0.75 : 0.92, tilt = m === 'angry' ? 2.6 : m === 'sad' ? -2 : 0, yi = y + tilt, yo = y - up - tilt * 0.6, xi = x - s * w, xo = x + s * w, topY = y - h0 * open * 1.75, botY = y + h0 * lo * 1.6;
  const d = `M${f1(xi)} ${f1(yi)}Q${f1(x - s * 1)} ${f1(topY + (m === 'angry' ? 1.5 : 0))} ${f1(xo)} ${f1(yo)}Q${f1(x)} ${f1(botY)} ${f1(xi)} ${f1(yi)}Z`, lx = (m === 'sly' ? 3.2 * (turn >= 0 ? 1 : -1) : m === 'sad' ? turn * 1.5 : turn * 2.2), ly = m === 'sad' ? 2 : m === 'awe' ? -0.6 : m === 'sly' ? 0.4 : 0.2, r = (o.r ?? 5) * (m === 'awe' ? 0.86 : 1), iris = o.iris ?? '#5A3520';
  return `<clipPath id="${id}"><path d="${d}"/></clipPath>` + (o.shadow ? fill(`M${f1(xi)} ${f1(yi)}Q${f1(x)} ${f1(topY - 8)} ${f1(xo + s * 2)} ${f1(yo - 2)}Z`, o.shadow, 0.85) : '') + fill(d, '#FFFDF6') + `<g clip-path="url(#${id})">${fill(`M${x - 14} ${y - 20}h28V${f1(y - h0 * open * 0.42)}h-28z`, '#B9C6E6')}${fill(circ(x + lx, y + ly, r), iris)}${fill(circ(x + lx, y + ly, r * 0.56), INK)}${fill(circ(x + lx, y + ly + r * 0.62, r * 0.5, r * 0.26), lite(iris, 0.45), 0.8)}${fill(circ(x + lx - 1.700, y + ly - 1.900, r * 0.32), '#fff')}</g>` + tp(xi, yi, x - s * 1, topY - 0.5, xo + s * 1.5, yo - 0.6, 2.7) + (o.lash ?? 0 ? Array.from({ length: o.lash! }, (_, i) => tp(xo - s * i * 3.4, yo - 0.5 - i * 1.6, xo + s * (3 - i), yo - 3 - i * 2, xo + s * (4.4 - i * 2.4), yo - 5 - i * 1.7, 1.3)).join('') : '') + tp(xi + s * 3, y + h0 * lo * 0.72, x, botY - h0 * lo * 0.55, xo - s * 1, yo + 1.6, 0.7, shade(skin, 0.85)) + (open > 0.5 && (o.h ?? 7) < 9 ? tp(xi + s * 1.5, yi - h0 * 0.75, x, topY - 3.6, xo, yo - h0 * 0.6, 0.6, shade(skin, 0.7)) : '') + (o.bag ? tp(x - w * 0.8, y + h0 + 1.5, x, y + h0 + 5, x + w * 0.8, y + h0 + 1.5, o.bag, shade(skin, 0.55)) : '');
}
function brow(s: -1 | 1, m: Mood, o: BrowO, ey: EyeO, turn: number): string {
  const x = s * (ey.dx ?? 17) + turn * 5, y = (ey.y ?? 0) - (o.y ?? 15), L = o.len ?? 11, c = o.c ?? INK, w = o.w ?? 3, hot = m === 'angry', up = m === 'awe' ? -6 : m === 'happy' ? -2.5 : m === 'sad' ? -1 : hot ? 3 : m === 'sly' ? (s * (turn >= 0 ? 1 : -1) > 0 ? -5 : 1.5) : 0;
  const yi = y + up + (o.in ?? 0) + (hot ? 4.5 : m === 'sad' ? -5 : m === 'sly' && up > 0 ? 2 : 0), yo = y + up + (hot ? -3.5 : m === 'sad' ? 4 : m === 'happy' ? 1.5 : 1.5), arch = (o.arch ?? 4) + (m === 'awe' ? 3 : m === 'happy' ? 2 : hot ? -4 : m === 'sad' ? -1 : 0);
  const xi = x - s * L * 0.95, xo = x + s * L, mx = x + s * 2, my = (yi + yo) / 2 - arch; return `<path d="M${f1(xi)} ${f1(yi - w * 0.7)}Q${f1(mx)} ${f1(my - w * 0.8)} ${f1(xo)} ${f1(yo)}Q${f1(mx)} ${f1(my + w * 1.3)} ${f1(xi)} ${f1(yi + w * 0.8)}Z" fill="${c}" stroke="${c}" stroke-width="1.200" stroke-linejoin="round"/>`;
}
export function nose(t: NoseT, turn: number, skin: string, y = 0, col = shade(skin, 0.42)): string {
  const s = turn >= 0 ? 1 : -1, x = turn * 7, q = (a: string) => g(`translate(${f1(x)} ${y})scale(${s} 1)`, a), dk = shade(skin, 0.95);
  switch (t) {
    case 'button': return q(fill(S('-5,17 0,11 6,14 6,20 0,22 -5,20'), col) + tp(-4, 20.5, 1, 24, 6.5, 19, 1.8, dk));
    case 'small': return q(tp(-3, 19, 1, 22, 5, 18.5, 1.9, dk));
    case 'round': return q(fill(circ(1, 16, 9, 8), col) + fill(circ(-1.5, 13.5, 3.4, 2.6), lite(skin, 0.35)) + tp(-8.5, 18, 0, 28, 10, 17, 1.9, dk));
    case 'wide': return q(fill(S('-4,4 4,4 6,14 11,19 5,23 -5,23 -10,19 -6,14'), col) + tp(-10, 17, -11, 23, -4, 22.5, 1.6, dk) + tp(10.5, 17, 12, 23, 4.5, 22.5, 1.6, dk) + tp(-4, 22.5, 0, 25, 4.5, 22.5, 1.5, dk));
    case 'long': return q(fill(S('0,-4! 9,16 7,24 -4,24 1,12'), col) + tp(3, -2, 8, 10, 11, 21, 1.5, dk) + tp(11, 20.5, 8, 27, -3, 24, 1.9, dk));
    case 'hook': return q(fill(S('0,-6! 8,0 12,14 10,27 0,23 -4,21 2,12'), col) + tp(2, -5, 12, 0, 13, 17, 1.8, dk) + tp(13, 16, 12, 30, 0, 23, 2, dk));
    case 'bump': return q(fill(S('0,-4! 8,4 7,12 11,20 4,24 -5,22 1,12'), col) + tp(3, -3, 11, 4, 8, 12, 1.7, dk) + tp(10.5, 18, 9, 27, -4, 22, 1.9, dk));
    case 'sharp': return q(fill(S('0,-2! 10,19! 0,22! 1,8'), col) + tp(9.5, 18, 6, 23, -2, 22, 1.8, dk));
  }
}
export function mouth(m: Mood, o: MouthO, turn: number): string {
  const w = o.w ?? 12, y = o.y ?? 32, x = turn * 5, s = turn >= 0 ? 1 : -1, lip = o.lip, DK = '#5C1230', TG = '#FF7F8F', teeth = '#FFFDF6', id = nid();
  const openD = (hw: number, up: number, dn: number) => `M${f1(x - hw)} ${f1(y - up)}Q${f1(x)} ${f1(y + up * 0.7)} ${f1(x + hw)} ${f1(y - up)}Q${f1(x + hw * 0.75)} ${f1(y + dn)} ${f1(x)} ${f1(y + dn)}Q${f1(x - hw * 0.75)} ${f1(y + dn)} ${f1(x - hw)} ${f1(y - up)}Z`;
  const open = (d: string, hw: number, dn: number) => `<path d="${d}" fill="${INK}" stroke="${lip ?? INK}" stroke-width="${lip ? 5 : 3}" stroke-linejoin="round"/><clipPath id="${id}"><path d="${d}"/></clipPath><g clip-path="url(#${id})">${fill(d, DK)}${fill(circ(x, y + dn, hw * 0.6, dn * 0.5), TG)}${fill(`M${x - hw - 2} ${y - 9}h${hw * 2 + 4}V${f1(y + 1.500)}Q${x} ${f1(y + 5.500)} ${x - hw - 2} ${f1(y + 1.500)}Z`, teeth)}${o.gap ? fill(`M${x - 3} ${y - 4}h5.500v12h-5.500z`, DK) : ''}${o.gold ? fill(`M${x + hw * 0.35} ${y - 6}h4.500v11h-4.500z`, '#FFC933') : ''}</g>`;
  if (m === 'happy') return open(openD(w * 1.1, 3, 11.5), w * 1.1, 11.5) + tp(x - w * 1.1 - 3, y - 5.5, x - w * 1.1 - 2.5, y - 1.5, x - w * 1.1 + 1, y - 1, 1.2) + tp(x + w * 1.1 + 3, y - 5.5, x + w * 1.1 + 2.5, y - 1.5, x + w * 1.1 - 1, y - 1, 1.2);
  if (m === 'awe') return `<path d="${circ(x, y + 3, w * 0.5, 7.5)}" fill="${DK}" stroke="${lip ?? INK}" stroke-width="${lip ? 4.500 : 2.800}"/>` + fill(circ(x, y + 7.5, w * 0.3, 2.4), TG);
  const L = (a: string) => (lip ? fill(S(m === 'sad' ? `${x - w * 0.8},${y + 3} ${x - 3},${y - 3} ${x},${y - 2} ${x + 3},${y - 3} ${x + w * 0.8},${y + 3} ${x},${y + 5}` : `${x - w * 0.85},${y} ${x - 4},${y - 4} ${x},${y - 2.6} ${x + 4},${y - 4} ${x + w * 0.85},${y} ${x},${y + 6}`), lip) : '') + a;
  if (m === 'sad') return L(tp(x - w * 0.8, y + 4, x, y - 5, x + w * 0.8, y + 4, 2.2)) + tp(x - 4, y + 9, x, y + 7, x + 4, y + 9, 1);
  if (m === 'angry') { const d = S([[x - w * 0.85, y + 4], [x - w * 0.5, y - 3], [x + w * 0.5, y - 3], [x + w * 0.85, y + 4], [x + w * 0.4, y + 6], [x - w * 0.4, y + 6]]); return `<path d="${d}" fill="${teeth}" stroke="${lip ?? INK}" stroke-width="${lip ? 4.500 : 3}" stroke-linejoin="round"/>` + ln(`M${f1(x - w * 0.7)} ${y + 1.8}H${f1(x + w * 0.7)}M${f1(x - w * 0.28)} ${y - 2}V${y + 5}M${f1(x + w * 0.28)} ${y - 2}V${y + 5}`, 1.4); }
  if (m === 'sly') return L(tp(x - s * w * 0.8, y + 1.5, x + s * 2, y + 6, x + s * w * 1.1, y - 5, 2.6)) + tp(x + s * w * 1.05, y - 8, x + s * (w * 1.3 + 1), y - 5, x + s * w * 1.1, y - 1.5, 1.5);
  switch (o.calm ?? 'smile') {
    case 'flat': return L(tp(x - w * 0.8, y, x, y + 1, x + w * 0.8, y, 2.2));
    case 'frown': return L(tp(x - w * 0.8, y + 2, x, y - 3, x + w * 0.8, y + 2, 2.2));
    case 'smirk': return L(tp(x - s * w * 0.8, y + 0.5, x + s * 2, y + 4, x + s * w, y - 3, 2.3));
    case 'grin': return open(openD(w, 2, 7.5), w, 7.5);
    default: return L(tp(x - w * 0.9, y - 1.5, x, y + 5.5, x + w * 0.9, y - 1.5, 2.3));
  }
}
export interface FaceO { skin: string; head?: HeadO; turn?: number; eye?: EyeO; brow?: BrowO | null; nose?: NoseT; noseY?: number; mouth?: MouthO; /** 腮红：颜色或 false */ blush?: string | false; ears?: { y?: number; r?: number } | false; age?: number; freckles?: boolean; /** 脸上的投影形（刘海、帽檐），会往下错一点 */ cast?: string; /** 画在头里的附加（胡茬、油彩） */ paint?: string; shine?: boolean; /** 胡子：压在脸上、嘴下面，可以长出脸外 */ beard?: string; /** 压在五官上面、发帽下面（眼镜） */ over?: string }
/** 头（含耳、五官）。发与帽在外面叠 */
export function face(o: FaceO, m: Mood): string {
  const t = o.turn ?? 0, sk = o.skin, h = o.head ?? {}, d = headD(h, t), dk = shade(sk), b = h.b ?? 40, e = h.e ?? 48, er = o.ears === false ? null : { y: 8, r: 9, ...(o.ears ?? {}) }; let s = '';
  if (er) for (const q of [-1, 1] as const) { if (t * q > 0.75) continue; const x = q * (b + 2 - (t * q > 0 ? 3 : 0)) - t * 3; s += sh(S(`${x - q * 4},${er.y - er.r} ${x + q * 5},${er.y - er.r * 0.8} ${x + q * 6},${er.y} ${x + q * 2},${er.y + er.r} ${x - q * 5},${er.y + er.r * 0.9}`), q > 0 ? dk : sk, { sx: q > 0 ? 3 : 0, sy: 1, rim: q > 0 ? undefined : null, rw: 2 }) + tp(x + q * 3, er.y - er.r * 0.4, x + q * 0.5, er.y - 2, x + q * 1.5, er.y + er.r * 0.45, 1.2, shade(sk, 0.8)); }
  const bl = o.blush === undefined ? mix(sk, '#FF3E5A', 0.38) : o.blush, ey = o.eye ?? {}, ex = ey.dx ?? 17; let i = '';
  if (o.cast) i += `<path d="${o.cast}" fill="${dk}" transform="translate(-1 6.500)"/>`;
  if (bl) i += [-1, 1].map((q) => fill(circ(q * (ex + 7) + t * 5, 17, 8.5, 5), bl, 0.75)).join('') + (o.shine === false ? '' : [-1, 1].map((q) => ln(`M${f1(q * (ex + 5) + t * 5)} 15.500l-2.500 3.500M${f1(q * (ex + 9.500) + t * 5)} 15.500l-2.500 3.500`, 1.300, mix(sk, '#C4203E', 0.55))).join(''));
  if (o.freckles) i += [-1, 1].map((q) => [[0, 13], [6, 11], [11, 15], [4, 17]].map(([u, v]) => fill(circ(q * (ex - 5 + u!) + t * 5, v!, 1.3), shade(sk, 0.75))).join('')).join('');
  const a = o.age ?? 0, wr = shade(sk, 0.72); if (a > 0) i += [-1, 1].map((q) => tp(q * (ex + 11) + t * 5, 1, q * (ex + 15) + t * 5, 2, q * (ex + 17) + t * 5, 0, 0.9, wr) + (a > 1 ? tp(q * (ex + 10) + t * 5, 5, q * (ex + 14) + t * 5, 8, q * (ex + 17) + t * 5, 8, 0.9, wr) : '') + tp(q * 13 + t * 6, 20, q * 20 + t * 5, 24, q * 18.5 + t * 5, 33, a > 1 ? 1.4 : 1, wr)).join('') + (a > 1 ? tp(-13 + t * 4, -27, t * 4, -31, 13 + t * 4, -27, 0.9, wr) + tp(-9 + t * 4, -33, t * 4, -36, 9 + t * 4, -33, 0.8, wr) : '');
  s += sh(d, sk, { in: (o.paint ?? '') + i, sx: 6, sy: 2 }) + tp(-5 + t * 5, e - 5.5, t * 5, e - 3.5, 5 + t * 5, e - 5.5, 0.9, dk);
  s += (o.beard ?? '') + mouth(m, o.mouth ?? {}, t) + nose(o.nose ?? 'button', t, sk, o.noseY ?? 0); for (const q of [-1, 1] as const) s += eye(q, m, ey, t, sk); if (o.brow !== null) for (const q of [-1, 1] as const) s += brow(q, m, o.brow ?? {}, ey, t);
  return s + (o.over ?? '');
}

// ───── 头发部件 ─────
/** 一片卷毛云：沿给定点放圆，合成一条轮廓 */
export const curls = (src: string, r = 11) => src.trim().split(/\s+/).map((q) => { const [x, y, k] = q.split(',').map(Number); return circ(x!, y!, k ?? r); }).join('');
/** 一绺：根 (x,y) 到尖 (u,v)，w 根宽，bend 弯 */
export const lock = (x: number, y: number, u: number, v: number, w: number, bend = 0) => { const L = Math.hypot(u - x, v - y) || 1, nx = -(v - y) / L, ny = (u - x) / L, mx = (x + u) / 2 + nx * bend, my = (y + v) / 2 + ny * bend; return `M${f1(x + nx * w)} ${f1(y + ny * w)}Q${f1(mx + nx * w)} ${f1(my + ny * w)} ${f1(u)} ${f1(v)}Q${f1(mx - nx * w)} ${f1(my - ny * w)} ${f1(x - nx * w)} ${f1(y - ny * w)}Z`; };
/** 等粗的一条（脏辫、编绳、手臂），圆头 */
export const tube = (d: string, w: number, c: string, o: { hi?: string; rim?: boolean } = {}) => ln(d, w + 5.2) + ln(d, w, shade(c)) + g(`translate(${-w * 0.16} ${-w * 0.1})`, ln(d, w * 0.62, c)) + (o.hi ? ln(d, 1.4, o.hi) : '');
/** 辫子：沿折线叠一串水滴 */
export function braid(pts: [number, number][], r: number, c: string, tie?: string): string { let s = ''; for (let i = 0; i < pts.length; i++) { const [x, y] = pts[i]!, k = r * (1 - (i / pts.length) * 0.35), q = i % 2 ? 1 : -1; s += sh(S([[x - k, y - k * 0.7], [x + k, y - k * 0.7], [x + k * 0.8 , y + k * 0.7], [x + q * k * 0.2, y + k * 1.1], [x - k * 0.8, y + k * 0.7]]), c, { sx: k * 0.5, sy: 1, rw: 1.8, w: 2.2 }); } const [x, y] = pts[pts.length - 1]!; if (tie) s += sh(box(x - r * 0.6, y + r * 0.7, r * 1.2, 5, 2), tie, { rim: null, sx: 3, w: 2 }) + sh(S(`${x - r * 0.5},${y + r + 3} ${x + r * 0.5},${y + r + 3} ${x + r * 0.7},${y + r * 2.300} ${x},${y + r * 2.700}! ${x - r * 0.7},${y + r * 2.300}`), c, { sx: 3, rw: 0, w: 2.2 }); return s; }
export const shine = (d: string, c: string, w = 3) => ln(d, w, lite(c, 0.4), 0.8);
