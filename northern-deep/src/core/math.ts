export const TAU = Math.PI * 2;
export const clamp = (x: number, a = 0, b = 1) => (x < a ? a : x > b ? b : x);
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const invlerp = (a: number, b: number, x: number) => clamp((x - a) / (b - a));
export const remap = (x: number, a: number, b: number, c: number, d: number) => lerp(c, d, invlerp(a, b, x));
export const smooth = (a: number, b: number, x: number) => { const t = invlerp(a, b, x); return t * t * (3 - 2 * t); };
/** 与帧率无关的趋近：k 为每秒衰减率 */
export const damp = (a: number, b: number, k: number, dt: number) => b + (a - b) * Math.exp(-k * dt);
export const wrapPi = (a: number) => { a = (a + Math.PI) % TAU; return a < 0 ? a + Math.PI : a - Math.PI; };
export const dampAngle = (a: number, b: number, k: number, dt: number) => a + wrapPi(b - a) * (1 - Math.exp(-k * dt));
export const sign = (x: number) => (x < 0 ? -1 : 1);
export const hypot2 = (x: number, y: number) => Math.sqrt(x * x + y * y);
/** 「相对海面高度」→ 世界 y 的唯一换算。h 为该处海面高度；水面以上完全随浪，水下 10 米以深不随浪。鱼、线端、掠食影、役鱼、特效一律用它 */
export const seaY = (y: number, h: number) => y + h * clamp(1 + y / 10);
