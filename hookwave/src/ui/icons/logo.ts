// 字标：K 的下臂是鱼钩，W 是一段波形。全部是路径，不依赖字体；单色也成立。整体右倾 8°，与主按钮同角。
import { toNode as svg } from './pen';
const W = 25;
/** 每个字：[占宽, 骨架路径]。字高 100，笔宽 25，基线 y=100；钩子越过基线 */
const L = {
  H: [86, 'M12.500 0V100M73.500 0V100M12.500 50H73.500'],
  O: [98, 'M49 12.500C74 12.500 85.500 24 85.500 50S74 87.500 49 87.500 12.500 76 12.500 50 24 12.500 49 12.500Z'],
  K: [96, 'M12.500 0V100M24 57L69 0'],
  W: [140, 'M12.500 0C12.500 56 18 87.500 34 87.500C52 87.500 52 26 70 26C88 26 88 87.500 106 87.500C122 87.500 127.500 56 127.500 0'],
  A: [102, 'M12.500 100C16 40 28 12.500 51 12.500S86 40 89.500 100M24 68H78'],
  V: [96, 'M12.500 0C17 58 28 87.500 48 87.500S79 58 83.500 0'],
  E: [78, 'M78 12.500H12.500V87.500H78M12.500 50H70'],
} as const;
/** 钩：从 K 的腰上斜下去，越过基线再绕回来，尖朝上，刚好托在竖笔底下 */
const HOOK = 'M36 45L66 88C80 110 69 139 45 139C31 139 21 131 18 121', BARB = 'M2.500 130L13 107L34 123Z';
/** 字距微调：前一个字后面收多少 */
const KERN: Partial<Record<keyof typeof L, number>> = { K: 14, W: 5, A: 7, V: 3 };
/** 笔画端点（朝外的方向），垫底时各伸出一截，免得圆头鼓包 */
const CAPS: Record<keyof typeof L, [number, number, number, number][]> = { H: [[12.5, 0, 0, -1], [12.5, 100, 0, 1], [73.5, 0, 0, -1], [73.5, 100, 0, 1]], O: [], K: [[12.5, 0, 0, -1], [12.5, 100, 0, 1], [69, 0, 0.62, -0.78]], W: [[12.5, 0, 0, -1], [127.5, 0, 0, -1]], A: [[12.5, 100, -0.06, 1], [89.5, 100, 0.06, 1]], V: [[12.5, 0, -0.07, -1], [83.5, 0, 0.07, -1]], E: [[78, 12.5, 1, 0], [78, 87.5, 1, 0], [70, 50, 1, 0]] };
const GAP = 9;
export interface LogoOpt { /** 一种颜色 */ mono?: boolean; /** 单色时的颜色，缺省 currentColor */ color?: string; /** 垫一圈 ink，叠在 3D 画面上用 */ plate?: boolean }
function word(o: LogoOpt): { w: number; s: string } {
  const c = o.color ?? 'currentColor', main = o.mono ? c : '#F5FBFF', hk = o.mono ? c : '#FF4D5E', wv = o.mono ? c : '#1FE0D2'; let x = 0, under = '', over = '';
  for (const k of 'HOOKWAVE' as unknown as (keyof typeof L)[]) {
    const [w, d] = L[k], T = `transform="translate(${x} 0)"`, col = k === 'W' ? wv : main; under += `<path ${T} d="${d}" stroke-width="${W + 18}"/>` + CAPS[k].map(([a, b, u, v]) => `<path ${T} d="M${a} ${b}l${u * 9} ${v * 9}" stroke-width="${W + 18}"/>`).join(''); over += `<path ${T} d="${d}" stroke="${col}" stroke-width="${W}"/>`;
    if (k === 'K') { under += `<path ${T} d="${HOOK}" stroke-width="${W + 14}"/><path ${T} d="${BARB}" stroke-width="22" fill="#071427"/>`; over += `<path ${T} d="${HOOK}" stroke="${hk}" stroke-width="21"/><path ${T} d="${BARB}" fill="${hk}" stroke="${hk}" stroke-width="5"/>`; }
    x += w + GAP - (KERN[k] ?? 0);
  }
  return { w: x - GAP, s: (o.plate ? `<g stroke="#071427" stroke-linejoin="round">${under}</g>` : '') + `<g stroke-linejoin="round">${over}</g>` };
}
const mark = (o: LogoOpt) => {
  const HK = 'M66 -6V57C66 76 55 86 42 86C29.500 86 20.500 77 20 65', BB = 'M9 69L20 47L34.500 65Z';
  if (o.mono) { const c = o.color ?? 'currentColor'; return `<g transform="translate(-6 4)"><path d="M58 4V57C58 75 48 85 35.500 85C23.500 85 15 77 14 66" stroke="${c}" stroke-width="14"/><path d="M4 69L14.500 47L28.500 65Z" fill="${c}" stroke="${c}" stroke-width="4" stroke-linejoin="round"/><path d="M96 5C96 22 76 23 76 40S96 58 96 76" stroke="${c}" stroke-width="13"/></g>`; }
  return `<path d="M0 0H100V100H0Z" fill="#FF4D5E"/><circle cx="35" cy="37" r="22" fill="#FFC933"/><path d="M0 61C8 61 12 53 24 53S40 63 53 63 71 52 83 52 95 58 100 58V100H0Z" fill="#1FE0D2"/><path d="M0 80C10 80 14 73 26 73S42 82 54 82 71 72 83 72 95 78 100 78V100H0Z" fill="#0E2240"/><path d="${HK}" stroke="#071427" stroke-width="26"/><path d="${BB}" fill="#071427" stroke="#071427" stroke-width="15" stroke-linejoin="round"/><path d="${HK}" stroke="#F5FBFF" stroke-width="15"/><path d="${BB}" fill="#F5FBFF" stroke="#F5FBFF" stroke-width="4" stroke-linejoin="round"/>`;
};
/** 字符串：favicon、分享图、标题。square 为 100×100 徽记（自带底色，圆角交给使用处），share 为 1200×630 */
export function logoSvg(kind: 'wide' | 'square' | 'share' = 'wide', o: LogoOpt = {}): string {
  const NS = 'xmlns="http://www.w3.org/2000/svg" fill="none"';
  if (kind === 'square') return `<svg ${NS} viewBox="0 0 100 100">${mark(o)}</svg>`;
  const { w, s } = word(kind === 'share' ? { plate: true } : o), t = Math.tan((8 * Math.PI) / 180), ww = `<g transform="matrix(1 0 ${(-t).toFixed(4)} 1 ${(100 * t).toFixed(1)} 0)">${s}</g>`;
  if (kind === 'wide') return `<svg ${NS} viewBox="${-8} -11 ${Math.round(w + 100 * t + 16)} 172" role="img" aria-label="HOOKWAVE">${ww}</svg>`;
  const wv = (y: number, a: number, k: number, ph: number) => { let d = `M-10 640V${y}`; for (let x = -10; x <= 1210; x += 10) d += `L${x} ${(y + a * Math.sin(x / k + ph)).toFixed(1)}`; return d + 'V640Z'; }, z = 1010 / w;
  return `<svg ${NS} viewBox="0 0 1200 630"><path d="M0 0H1200V630H0Z" fill="#FF4D5E"/><circle cx="905" cy="190" r="150" fill="#FFC933"/><path d="${wv(392, 26, 92, 0.4)}" fill="#1FE0D2"/><path d="${wv(470, 22, 78, 2.200)}" fill="#0E8FB8"/><path d="${wv(548, 18, 66, 4)}" fill="#0E2240"/><g transform="translate(${(1200 - 1010) / 2 - 8} 232) scale(${z.toFixed(3)})">${ww}</g></svg>`;
}
/** 标题用的节点；高度交给样式，宽随比例 */
export function logo(kind: 'wide' | 'square' = 'wide', o: LogoOpt = {}): SVGSVGElement { return svg(logoSvg(kind, o), 'logo logo-' + kind); }
