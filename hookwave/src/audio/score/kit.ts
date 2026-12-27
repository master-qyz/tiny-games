// 谱面共用的零件：常用鼓点、常用声部。
import type { Chan } from './build';
export const FOUR = '#X...X...X...X...', OFF = '#..x...x...x...x.', BACK = '#....X.......X...', HALF = '#........X.......', E8 = '#x.o.x.o.x.o.x.o.', S16 = '#x-o-x-o-x-o-x-o-', CR = '#X...............|................|................|................';
/** 段首一声镲：每 n 小节 */
export const crashAt = (n: number) => '#X...............' + '................'.repeat(n - 1);
type O = Partial<Chan>;
/** 鼓组。前三个是骨架，后面随战况加 */
export const kit = (k: string, s: string, o: { k?: number; s?: number; h?: number; hat?: string; perc?: string; p?: number; perc2?: string; p2?: number } = {}): Record<string, Chan> => ({
  kick: { s: k, g: (o.k ?? -6) - 2.5, l: 'dr0' }, snr: { s, g: (o.s ?? -7) - 1, l: 'dr1', w: 0.12 }, hat: { s: o.hat ?? 'hc', g: o.h ?? -9, l: 'dr0', pan: 0.12 }, oh: { s: 'ho', g: (o.h ?? -9) - 3, l: 'dr2', pan: -0.12 }, shk: { s: 'shk', g: -8, l: 'dr2', pan: 0.3 }, ride: { s: 'ride', g: -13, l: 'dr3', pan: 0.25 }, prc: { s: o.perc ?? 'conH', g: o.p ?? -14, l: 'dr2', pan: -0.35, w: 0.15 }, pr2: { s: o.perc2 ?? 'conL', g: o.p2 ?? -14, l: 'dr3', pan: 0.4, w: 0.15 }, cr: { s: 'crash', g: -13, l: 'fx', w: 0.2 },
});
export const PAD = (g = -14, o: O = {}): Chan => ({ i: 'pad', g, l: 'pad', w: 0.3, ...o });
