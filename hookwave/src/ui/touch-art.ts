// 触屏控件的画：摇杆、轮柄、顿键、油门、主行动键，以及示范用的「幽灵拇指」。只有静态的 SVG 与几何，逻辑在 touch.ts。
// 每条线都是两笔：先一笔 ink 垫底，再一笔本色，白天的浅水与夜海上都读得清。.ln 是会在 HANDS OFF 时变虚线的那几笔。
import { burst } from './icons/tech';

const J = 'stroke-linejoin="round" stroke-linecap="round"';
export const two = (d: string, w: number, cls = '', under = 7) => `<path d="${d}" class="bk" stroke-width="${w + under}" ${J}/><path d="${d}" class="fg ${cls}" stroke-width="${w}" ${J}/>`;
const circ = (r: number, x = 0, y = 0) => `M${x - r} ${y}a${r} ${r} 0 1 1 ${r * 2} 0a${r} ${r} 0 1 1 ${-r * 2} 0Z`;
const rad = (d: number) => (d * Math.PI) / 180, P = (r: number, d: number) => `${(r * Math.cos(rad(d))).toFixed(1)} ${(r * Math.sin(rad(d))).toFixed(1)}`;
export const arc = (r: number, a: number, b: number) => `M${P(r, a)}A${r} ${r} 0 ${b - a > 180 ? 1 : 0} 1 ${P(r, b)}`;
const svg = (vb: string, cls: string, body: string) => `<svg viewBox="${vb}" class="${cls}" aria-hidden="true">${body}</svg>`;

/** 摇杆底座，半径 62；.cue 绕心转到该倾的方向，.spin 是绕圈时的箭头环 */
export const STICK = svg('-62 -62 124 124', 'c-base',
  `<path d="${circ(59)}" class="pan"/>${two(circ(59), 3.2, 'ln')}` + [0, 90, 180, 270].map((a) => `<path d="M43 -6l7 6l-7 6" class="tk" transform="rotate(${a})" ${J}/>`).join('')
  + `<g class="cue">${two(arc(73, -34, 34), 9, 'you')}<path d="M85 -14L103 0L85 14Z" class="tip" ${J}/></g>`
  + `<g class="spin"><g class="sp-r">${two(arc(74, 20, 160), 8, 'you')}${two(arc(74, 200, 340), 8, 'you')}<path d="M-80 12L-66 10L-72 27Z" class="tip" ${J} transform="rotate(160) translate(146 0)"/><path d="M61 9L88 9L75 -13Z" class="tip" ${J}/><path d="M-61 -9L-88 -9L-75 13Z" class="tip" ${J}/></g></g>`);
export const KNOB = svg('-30 -30 60 60', 'c-knob', `<path d="${circ(26)}" class="kn"/><path d="${circ(11)}" class="kd"/>`);

/** 轮柄：132×200 的竖胶囊。中间几道横棱跟着线走，上半放、下半收 */
const PILL = 'M66 2.500A63.500 63.500 0 0 1 129.500 66V134A63.500 63.500 0 0 1 2.500 134V66A63.500 63.500 0 0 1 66 2.500Z';
const UP = 'M2.500 96V66A63.500 63.500 0 0 1 129.500 66V96', DN = 'M2.500 104V134A63.500 63.500 0 0 0 129.500 134V104';
export const WHEEL = svg('0 0 132 200', 'c-wheel',
  `<defs><clipPath id="hw-pill"><path d="${PILL}"/></clipPath></defs><path d="${PILL}" class="pan"/><g clip-path="url(#hw-pill)"><rect class="fill gv" x="0" y="0" width="132" height="100"/><rect class="fill rl" x="0" y="100" width="132" height="100"/>`
  + `<g class="ribs">${Array.from({ length: 16 }, (_, i) => `<path d="M${i % 2 ? 50 : 42} ${i * 16 - 20}H${i % 2 ? 82 : 90}"/>`).join('')}</g></g>${two(PILL, 3.2, 'ln')}<path d="M3 100H129" class="mid"/>`
  + `<g class="hf gv">${two(UP, 8, 'you')}</g><g class="hf rl">${two(DN, 8, 'you')}</g>`
  + `<g class="ic gv"><path d="M48 44L66 27L84 44" ${J}/><path d="M48 60L66 43L84 60" ${J}/></g><g class="ic rl"><path d="M48 156L66 173L84 156" ${J}/><path d="M48 140L66 157L84 140" ${J}/></g>`);
/** 顿键：与提示盘上的圆框同形；.co 是同步收缩的外套 */
export const STRIKE = svg('-52 -52 104 104', 'c-strike', `<g class="co">${two(circ(50), 6, 'now', 6)}</g><path d="${circ(48)}" class="pan"/>${two(circ(48), 5, 'now ln')}<path d="${burst(0, -6, 23)}" class="bs"/>`);
/** 油门滑轨与主行动键 */
export const THROTTLE = svg('0 0 76 236', 'c-thr', `<rect x="2" y="2" width="72" height="232" rx="36" class="pan"/>${two('M38 2A36 36 0 0 1 74 38V198A36 36 0 0 1 2 198V38A36 36 0 0 1 38 2Z', 3, 'ln')}<path d="M20 178H56" class="mid"/>`);

/** 拇指：指尖在 (0,0)，手从右下伸进来（左手镜像） */
export const THUMB = svg('-34 -34 150 190', 'c-thumb', `<path d="M-22 -4C-26 -24 -8 -34 8 -26C22 -19 30 -2 40 18C52 42 74 62 100 78L70 150C38 134 12 104 -4 66C-14 42 -20 18 -22 -4Z" class="th" ${J}/><path d="M-12 -6C-14 -18 -3 -23 6 -17C13 -12 17 -3 19 5C10 11 -4 12 -10 6Z" class="nl" ${J}/>`);

export type GhostCtl = 'stick' | 'reel' | 'give' | 'strike' | 'skill1' | 'skill2' | 'skill3' | 'skill4' | 'skill5' | 'bait' | 'act' | 'throttle';
/** 关键帧：[秒, x, y, 按下]；x y 为控件内的相对位置 -1..1，y 向上 */
export type GhostKey = [t: number, x: number, y: number, down: 0 | 1];
export type GhostPath = 'tap' | 'hold' | 'left' | 'right' | 'up' | 'down' | 'cw' | 'ccw' | 'swap' | GhostKey[];
export const push = (x: number, y: number): GhostKey[] => [[0, 0, 0, 0], [0.25, 0, 0, 1], [0.5, x, y, 1], [1.25, x, y, 1], [1.4, x, y, 0], [1.8, 0, 0, 0]];
const round = (s: 1 | -1): GhostKey[] => [[0, 0, 0.8, 0], [0.2, 0, 0.8, 1], ...Array.from({ length: 24 }, (_, i): GhostKey => { const a = ((i + 1) / 12) * Math.PI * s; return [0.2 + (i + 1) * 0.075, Math.sin(a) * 0.8, Math.cos(a) * 0.8, 1]; }), [2.15, 0, 0.8, 0], [2.5, 0, 0.8, 0]];
const PATHS: Record<Exclude<GhostPath, GhostKey[]>, GhostKey[]> = {
  tap: [[0, 0.3, -0.3, 0], [0.35, 0, 0, 0], [0.45, 0, 0, 1], [0.6, 0, 0, 0], [1.2, 0.3, -0.3, 0]], hold: [[0, 0.2, -0.2, 0], [0.3, 0, 0, 0], [0.4, 0, 0, 1], [1.7, 0, 0, 1], [1.8, 0, 0, 0], [2.2, 0.2, -0.2, 0]],
  left: push(-0.9, 0), right: push(0.9, 0), up: push(0, 0.9), down: push(0, -0.9), cw: round(1), ccw: round(-1),
  // 轮柄上收放互换：下半按住，滑到上半，再滑回来
  swap: [[0, 0, -0.6, 0], [0.2, 0, -0.6, 1], [1, 0, -0.6, 1], [1.25, 0, 0.6, 1], [2.05, 0, 0.6, 1], [2.3, 0, -0.6, 1], [2.7, 0, -0.6, 1], [2.8, 0, -0.6, 0], [3.1, 0, -0.6, 0]],
};
/** 顿：指头先悬在键上等，到点才按下去。跟着提示盘的「现在」走，不自己打拍子，免得教错时机 */
export const HOVER: GhostKey[] = [[0, 0.4, -0.4, 0], [0.25, 0.14, -0.14, 0], [6, 0.14, -0.14, 0], [6.3, 0.14, -0.14, 0]], PRESS: GhostKey[] = [[0, 0, 0, 1], [0.35, 0, 0, 1], [6, 0, 0, 1]];
export const ghostKeys = (p: GhostPath) => (typeof p === 'string' ? PATHS[p] : p);
/** 取某一刻的位置；拐弯处平滑起止 */
export function ghostAt(k: GhostKey[], t: number): { x: number; y: number; down: boolean; a: number } {
  const end = k[k.length - 1]![0]; let i = 0; while (i < k.length - 2 && k[i + 1]![0] <= t) i++; const a = k[i]!, b = k[i + 1] ?? a, u = Math.min(1, Math.max(0, (t - a[0]) / Math.max(0.001, b[0] - a[0]))), e = k.length > 12 ? u : u * u * (3 - 2 * u);
  return { x: a[1] + (b[1] - a[1]) * e, y: a[2] + (b[2] - a[2]) * e, down: a[3] === 1, a: Math.min(1, t / 0.18, Math.max(0, (end - t) / 0.18)) };
}
