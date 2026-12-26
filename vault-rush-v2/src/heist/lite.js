// 建场景用的基本体：low / mid 档不倒角、少分段，三角形约为高档的三分之一。建关前先 setLite(tier)。
import * as K from '../art/kit.js';

let L = false;
export const setLite = (tier) => { L = tier < 2; };
export const box = (w, h, d, b) => K.box(w, h, d, L ? 0 : b);
export const taper = (w, h, d, tw, td, b, ...a) => K.taper(w, h, d, tw, td, L ? 0 : b, ...a);
export const cyl = (a, b, h, seg = 16, r) => (L ? K.cyl(a, b, h, Math.max(5, seg >> 1), 0) : K.cyl(a, b, h, seg, r));
export const lathe = (pts, seg = 16, r, o) => (L ? K.lathe(pts, Math.max(6, seg >> 1), 0, o) : K.lathe(pts, seg, r, o));
export const sphere = (r, w = 14, h = 10) => K.sphere(r, L ? Math.max(5, w >> 1) : w, L ? Math.max(4, h >> 1) : h);
export const ico = (r, d = 1) => K.ico(r, L ? 0 : d);
export const extrude = (p, d, b, ...a) => K.extrude(p, d, L ? 0 : b, ...a);
