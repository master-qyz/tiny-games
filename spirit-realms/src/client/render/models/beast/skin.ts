/** 每个物种一张 512² 贴图集：花纹(带 alpha 覆盖在顶点色上)、眼睛、翅膜、面部贴花。 */
import * as THREE from 'three';
import { INSET, REG, rng, type Col, type Reg } from './kit';
type G = CanvasRenderingContext2D;
export const SZ = 512;
const css = (c: Col | string, a = 1) => { if (typeof c === 'string') return c; return `rgba(${c.clone().convertLinearToSRGB().toArray().map(v => Math.round(Math.min(1, Math.max(0, v)) * 255)).join(',')},${a})`; };
export { css };
export class Atlas {
  cv = document.createElement('canvas'); g: G; used = false;
  constructor() { this.cv.width = this.cv.height = SZ; this.g = this.cv.getContext('2d')!; }
  /** 在分区内以 (0..1,0..1) 归一坐标绘制 */
  at(r: Reg, f: (g: G) => void) { const q = REG[r], g = this.g; this.used = true; g.save(); g.beginPath(); g.rect(q[0] * SZ + 1, q[1] * SZ + 1, q[2] * SZ - 2, q[3] * SZ - 2); g.clip(); g.translate((q[0] + q[2] * INSET) * SZ, (q[1] + q[3] * INSET) * SZ); g.scale(q[2] * SZ * (1 - 2 * INSET), q[3] * SZ * (1 - 2 * INSET)); g.lineCap = g.lineJoin = 'round'; f(g); g.restore(); }
  tex() { const t = new THREE.CanvasTexture(this.cv); t.flipY = false; t.premultiplyAlpha = true; t.anisotropy = 4; return t; }
}
const T = Math.PI * 2;
export const blob = (g: G, x: number, y: number, rx: number, ry: number, rot = 0) => { g.beginPath(); g.ellipse(x, y, rx, ry, rot, 0, T); g.fill(); };
export const wedge = (g: G, x0: number, y0: number, x1: number, y1: number, w: number, bend = 0) => { const dx = x1 - x0, dy = y1 - y0, l = Math.hypot(dx, dy) || 1, nx = -dy / l * w, ny = dx / l * w, mx = (x0 + x1) / 2 - dy * bend, my = (y0 + y1) / 2 + dx * bend; g.beginPath(); g.moveTo(x0 + nx, y0 + ny); g.quadraticCurveTo(mx + nx * .8, my + ny * .8, x1, y1); g.quadraticCurveTo(mx - nx * .8, my - ny * .8, x0 - nx, y0 - ny); g.closePath(); g.fill(); };
export const star4 = (g: G, x: number, y: number, r: number, k = .2) => { g.beginPath(); for (let i = 0; i < 8; i++) { const a = i / 8 * T, q = i % 2 ? r * k : r; g.lineTo(x + Math.sin(a) * q, y - Math.cos(a) * q); } g.fill(); };
export const curl = (g: G, x: number, y: number, r: number, turn = 1, dir = 1, rot = 0) => { g.beginPath(); for (let i = 0; i <= 26; i++) { const t = i / 26, a = rot + dir * t * T * turn, q = r * (1 - t * .86); g.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q); } g.stroke(); };
/** 回纹：方形螺旋 */
export const leiwen = (g: G, x: number, y: number, s: number, fx = 1, fy = 1) => { const p = [[0, 1], [0, 0], [1, 0], [1, 1], [.28, 1], [.28, .3], [.72, .3], [.72, .7], [.52, .7]]; g.beginPath(); p.forEach(([a, b]) => g.lineTo(x + (a - .5) * s * fx, y + (b - .5) * s * fy)); g.stroke(); };
/** 类篆书符文 */
export const glyph = (g: G, x: number, y: number, s: number, R: () => number) => {
  const k = Math.floor(R() * 5), L = (...p: number[]) => { g.beginPath(); for (let i = 0; i < p.length; i += 2) g.lineTo(x + p[i] * s, y + p[i + 1] * s); g.stroke(); }, A = (a: number, b: number, r: number, s0: number, s1: number) => { g.beginPath(); g.arc(x + a * s, y + b * s, r * s, s0, s1); g.stroke(); };
  if (k === 0) { L(0, -.5, 0, .5); A(0, -.1, .3, 0, Math.PI); L(-.35, .35, .35, .35); } else if (k === 1) { L(-.3, -.45, -.3, .1, .3, .1, .3, -.45); L(0, -.5, 0, .5); L(-.25, .5, .25, .5); } else if (k === 2) { A(0, -.15, .28, 0, T); L(0, .13, 0, .5); L(-.3, .35, .3, .35); } else if (k === 3) { L(-.35, -.4, .35, -.4); L(0, -.4, -.3, .1, .3, .1, 0, .5); } else { A(0, 0, .4, -.6, 3.7); L(-.18, -.05, .18, -.05); L(0, -.5, 0, .15); }
};
export type Mark = 'stripes' | 'spots' | 'stars' | 'rune' | 'circuit' | 'swirl' | 'taotie';
export interface MarkO { c: Col | string; c2?: Col | string; k?: number; seed?: number; n?: number; w?: number }
/** 躯干花纹：x=0 背脊 → 1 腹底（左右镜像），y=0 尾 → 1 头 */
export const bodyMark = (a: Atlas, kind: Mark, o: MarkO) => a.at('body', g => {
  const R = rng(o.seed ?? 7), k = o.k ?? 1; g.fillStyle = g.strokeStyle = css(o.c); g.globalAlpha = k;
  switch (kind) {
    case 'stripes': { const n = o.n ?? 6; for (let i = 0; i < n; i++) { const y = .1 + .82 * (i + .5) / n, l = .42 + .16 * Math.sin(i * 2.3 + 1); wedge(g, -.02, y, l, y - .05, (o.w ?? .032), -.18); if (i % 2) wedge(g, l + .12, y - .02, l - .14, y - .055, .012, .1); } break; }
    case 'spots': { const n = o.n ?? 22; for (let i = 0; i < n; i++) { const x = R() * .55, y = .06 + (i + R() * .8) / n * .88, r = (.018 + R() * .032) * (o.w ?? 1); blob(g, x, y, r * 1.1, r); if (o.c2 && r > .03) { g.fillStyle = css(o.c2); blob(g, x, y, r * .55, r * .5); g.fillStyle = css(o.c); } } break; }
    case 'stars': { const p: [number, number][] = []; for (let i = 0; i < (o.n ?? 26); i++) { const x = .03 + R() * .62, y = .05 + R() * .9, r = .008 + R() ** 3 * .035; p.push([x, y]); star4(g, x, y, r * 1.4, .28); if (r < .014) blob(g, x, y, .005, .005); } g.lineWidth = .004; g.globalAlpha = .55 * k; for (let i = 0; i + 1 < p.length; i += 1) if (Math.hypot(p[i][0] - p[i + 1][0], p[i][1] - p[i + 1][1]) < .34) { g.beginPath(); g.moveTo(...p[i]); g.lineTo(...p[i + 1]); g.stroke(); } break; }
    case 'rune': { // 肩、胯两枚法轮章 + 脊线菱纹 + 腹侧云钩
      const w = o.w ?? .013, med = (y: number, x: number, r: number) => { g.save(); g.translate(x, y); g.scale(1, .68); g.lineWidth = w; g.beginPath(); g.arc(0, 0, r, 0, T); g.stroke(); g.lineWidth = w * .7; g.beginPath(); g.arc(0, 0, r * .72, 0, T); g.stroke(); g.lineWidth = w; for (let i = 0; i < 3; i++) curl(g, Math.cos(i * 2.094) * r * .32, Math.sin(i * 2.094) * r * .32, r * .27, 1.1, 1, i * 2.094 + 2.6); for (let i = 0; i < 8; i++) { const a = i / 8 * T + .39; wedge(g, Math.cos(a) * r * 1.12, Math.sin(a) * r * 1.12, Math.cos(a) * r * (i % 2 ? 1.36 : 1.6), Math.sin(a) * r * (i % 2 ? 1.36 : 1.6), w * .9); } g.restore(); };
      med(.76, .36, .125); med(.22, .34, .115); g.lineWidth = w * .8; g.beginPath(); g.moveTo(.055, .02); g.lineTo(.055, .98); g.stroke(); for (let i = 0; i < 9; i++) { const y = .1 + i * .1; g.beginPath(); g.moveTo(.095, y - .022); g.lineTo(.13, y); g.lineTo(.095, y + .022); g.lineTo(.07, y); g.fill(); } g.lineWidth = w; g.beginPath(); g.moveTo(.33, .6); g.bezierCurveTo(.2, .53, .5, .47, .34, .37); g.stroke(); curl(g, .4, .5, .045, 1.2, 1, 2); break; }
    case 'circuit': { g.lineWidth = o.w ?? .013; for (let i = 0; i < 9; i++) { let x = .08 + R() * .15, y = .06 + i * .1 + R() * .04; g.beginPath(); g.moveTo(x, y); for (let j = 0; j < 3; j++) { x += .06 + R() * .11; g.lineTo(x, y); if (j < 2) { const d = (R() > .5 ? 1 : -1) * .05; x += .03; y += d; g.lineTo(x, y); } } g.stroke(); blob(g, x, y, .02, .02); } g.beginPath(); g.moveTo(.05, 0); g.lineTo(.05, 1); g.stroke(); break; }
    case 'swirl': { g.lineWidth = o.w ?? .02; for (let i = 0; i < 6; i++) { const y = .1 + i * .16, x = .18 + .17 * (i % 2); curl(g, x, y, .085, 1.5, i % 2 ? 1 : -1, i); g.beginPath(); g.moveTo(x + .085 * Math.cos(i), y + .085 * Math.sin(i)); g.quadraticCurveTo(x + .2, y + .1, x + .3, y + .02); g.stroke(); } break; }
    case 'taotie': { g.lineWidth = o.w ?? .014; for (let i = 0; i < 5; i++) for (let j = 0; j < 3; j++) leiwen(g, .12 + j * .19, .14 + i * .18, .13, j % 2 ? 1 : -1, i % 2 ? 1 : -1); g.lineWidth *= .8; for (const x of [.02, .6]) { g.beginPath(); g.moveTo(x, .04); g.lineTo(x, .96); g.stroke(); } break; }
  } g.globalAlpha = 1;
});
/** 头部分区：x=|偏航|/180°(0=正脸) y=俯仰(0=头顶 1=下巴) */
export const hu = (yawDeg: number) => Math.abs(yawDeg) / 180, hv = (pitchDeg: number) => .5 - pitchDeg / 180;
export const headMark = (a: Atlas, kind: Mark, o: MarkO) => a.at('head', g => {
  const R = rng((o.seed ?? 7) + 3), k = o.k ?? 1; g.fillStyle = g.strokeStyle = css(o.c); g.globalAlpha = k; g.lineWidth = .014;
  switch (kind) {
    case 'stripes': for (const [y, l] of [[72, 13], [56, 20], [41, 13]]) wedge(g, -.01, hv(y), hu(l * 1.7), hv(y + 6), .022, .1); for (const y of [4, -10]) wedge(g, hu(118), hv(y), hu(74), hv(y - 4), .016, .1); break;
    case 'spots': for (let i = 0; i < 9; i++) { const r = .012 + R() * .018; blob(g, .03 + R() * .5, hv(36 + R() * 44), r, r); } break;
    case 'stars': star4(g, 0, hv(48), .06, .22); for (let i = 0; i < 12; i++) star4(g, .1 + R() * .8, hv(-10 + R() * 80), .01 + R() * .02, .3); break;
    case 'rune': g.lineWidth = .018; g.beginPath(); g.moveTo(0, hv(66)); g.lineTo(.05, hv(50)); g.lineTo(0, hv(34)); g.stroke(); wedge(g, 0, hv(78), 0, hv(64), .012); wedge(g, .075, hv(50), .16, hv(56), .012); wedge(g, hu(58), hv(-14), hu(82), hv(-22), .014); wedge(g, hu(58), hv(-24), hu(76), hv(-34), .011); break;
    case 'circuit': g.lineWidth = .012; for (const [y, l] of [[62, 50], [48, 30]]) { g.beginPath(); g.moveTo(0, hv(y)); g.lineTo(hu(l), hv(y)); g.lineTo(hu(l + 14), hv(y - 12)); g.stroke(); blob(g, hu(l + 14), hv(y - 12), .016, .016); } break;
    case 'swirl': g.lineWidth = .02; curl(g, .06, hv(56), .055, 1.4, 1, 3.1); curl(g, hu(82), hv(-14), .05, 1.4, -1, 0); break;
    case 'taotie': g.lineWidth = .016; leiwen(g, .07, hv(60), .1); leiwen(g, .2, hv(52), .1, -1); leiwen(g, .33, hv(44), .09); leiwen(g, hu(92), hv(-6), .09, -1); leiwen(g, hu(106), hv(12), .09); g.beginPath(); g.moveTo(0, hv(82)); g.lineTo(0, hv(30)); g.stroke(); break;
  } g.globalAlpha = 1;
});
export const limbMark = (a: Atlas, kind: Mark, o: MarkO) => a.at('limb', g => { g.fillStyle = g.strokeStyle = css(o.c); g.globalAlpha = o.k ?? 1; g.lineWidth = .035; const R = rng(5);
  if (kind === 'stripes') for (let i = 0; i < 4; i++) wedge(g, 1.02, .28 + i * .17, .25, .3 + i * .17, .035); else if (kind === 'rune') { g.lineWidth = .04; for (let i = 0; i < 3; i++) { g.beginPath(); g.moveTo(.14, .4 + i * .13); g.lineTo(.5, .5 + i * .13); g.lineTo(.86, .4 + i * .13); g.stroke(); } blob(g, .5, .36, .05, .035); } else if (kind === 'circuit') { g.beginPath(); g.moveTo(.5, .15); g.lineTo(.5, .5); g.lineTo(.66, .62); g.lineTo(.66, .95); g.stroke(); blob(g, .5, .15, .05, .035); } else if (kind === 'taotie') for (let i = 0; i < 3; i++) leiwen(g, .5, .35 + i * .23, .18, i % 2 ? 1 : -1); else if (kind === 'swirl') curl(g, .5, .4, .16, 1.4); else if (kind === 'stars') for (let i = 0; i < 5; i++) star4(g, R(), .2 + R() * .7, .05, .25); g.globalAlpha = 1; });
export const tailMark = (a: Atlas, kind: Mark, o: MarkO) => a.at('tail', g => { g.fillStyle = g.strokeStyle = css(o.c); g.globalAlpha = o.k ?? 1; if (kind === 'stripes') for (let i = 0; i < (o.n ?? 5); i++) g.fillRect(-.05, .1 + i * .85 / (o.n ?? 5), 1.1, (o.w ?? .5) * .85 / (o.n ?? 5)); else if (kind === 'spots') { const R = rng(9); for (let i = 0; i < 9; i++) blob(g, R() * .7, R(), .04 + R() * .05, .03 + R() * .02); } else if (kind === 'stars') { const R = rng(4); for (let i = 0; i < 9; i++) star4(g, R(), R(), .03 + R() * .05, .25); } g.globalAlpha = 1; });
/** 叶脉（贴 tail 或 wing 分区；x 横跨叶宽 y 叶基→叶尖） */
export const leafVein = (a: Atlas, r: Reg, c: Col | string, k = .8, n = 6) => a.at(r, g => { g.strokeStyle = css(c, k); g.lineWidth = .035; g.beginPath(); g.moveTo(.5, 0); g.lineTo(.5, .97); g.stroke(); g.lineWidth = .02; for (let i = 0; i < n; i++) for (const s of [-1, 1]) { const y = .08 + i * .8 / n; g.beginPath(); g.moveTo(.5, y); g.quadraticCurveTo(.5 + s * .25, y + .06, .5 + s * .46, y + .17); g.stroke(); } });

export type EyeStyle = 'round' | 'slit' | 'bird' | 'glow' | 'sleepy' | 'button' | 'goat' | 'mech' | 'fierce' | 'gem' | 'wise';
/** 大眼 + 高光。画满整个分区圆 */
export const paintEye = (a: Atlas, st: EyeStyle, c: Col, o: { white?: string; pupil?: string; ring?: string; lid?: Col | string; hi?: string } = {}) => a.at('eye', g => {
  const dk = c.clone().multiplyScalar(.16), lt = c.clone().lerp(new THREE.Color(1, 1, 1), .45), lum = c.r * .3 + c.g * .6 + c.b * .1; g.translate(.5, .5); const pu = o.pupil ?? '#120c14';
  const disc = (r: number, f: string | CanvasGradient, x = 0, y = 0, ry = r) => { g.fillStyle = f; blob(g, x, y, r, ry); };
  const hi = (k = 1) => { g.fillStyle = o.hi ?? 'rgba(255,255,255,.97)'; blob(g, -.15, -.19, .125 * k, .145 * k, -.3); g.fillStyle = 'rgba(255,255,255,.85)'; blob(g, .17, .17, .05 * k, .05 * k); };
  const iris = (r: number, y = 0) => { const q = g.createLinearGradient(0, -r, 0, r); q.addColorStop(0, css(c.clone().multiplyScalar(.38))); q.addColorStop(.45, css(c)); q.addColorStop(1, css(lt)); disc(r, css(dk), 0, y); disc(r * .9, q, 0, y); };
  disc(.56, o.ring ?? '#1a1218');
  switch (st) {
    case 'button': { const q = g.createRadialGradient(0, .2, 0, 0, .1, .5); q.addColorStop(0, css(c.clone().lerp(new THREE.Color(1, 1, 1), .2))); q.addColorStop(.6, css(c)); q.addColorStop(1, css(c.clone().multiplyScalar(.35))); disc(.47, q); g.fillStyle = pu; blob(g, 0, -.03, .26, .29); hi(1.15); break; }
    case 'round': disc(.5, o.white ?? '#fffdf8'); iris(.42, .015); disc(.215, pu, 0, .01, .24); hi(); break;
    case 'slit': iris(.49); g.fillStyle = pu; blob(g, 0, 0, .095, .37); hi(.92); break;
    case 'bird': disc(.5, o.white ?? css(c)); iris(.47); disc(.25, pu); hi(1.05); break;
    case 'goat': disc(.5, o.white ?? '#fffdf8'); iris(.46); g.fillStyle = pu; g.beginPath(); g.roundRect(-.27, -.1, .54, .22, .1); g.fill(); hi(.9); break;
    case 'glow': { const q = g.createRadialGradient(0, .05, .02, 0, 0, .5); q.addColorStop(0, '#ffffff'); q.addColorStop(.35, css(lt)); q.addColorStop(.75, css(c)); q.addColorStop(1, css(c.clone().multiplyScalar(.45))); disc(.5, q); if (lum > .1) { g.fillStyle = css(dk, .85); blob(g, 0, .02, .09, .27); } hi(.75); break; }
    case 'fierce': disc(.5, o.white ?? css(c.clone().multiplyScalar(.3))); iris(.46, .02); g.fillStyle = pu; blob(g, 0, .02, .1, .34); hi(.8); g.fillStyle = css(o.lid ?? '#1a1218'); g.beginPath(); g.moveTo(-.6, -.6); g.lineTo(.6, -.6); g.lineTo(.6, -.38); g.lineTo(-.6, -.08); g.fill(); break;
    case 'wise': disc(.5, o.white ?? '#fffdf8'); iris(.44, .02); disc(.2, pu, 0, .02); hi(.95); g.fillStyle = css(o.lid ?? '#1a1218'); g.beginPath(); g.moveTo(-.6, -.6); g.lineTo(.6, -.6); g.lineTo(.6, .02); g.quadraticCurveTo(0, -.52, -.6, .02); g.fill(); break;
    case 'sleepy': disc(.5, o.white ?? '#fffdf8'); iris(.44, .06); disc(.22, pu, 0, .08); g.fillStyle = 'rgba(255,255,255,.95)'; blob(g, -.13, .06, .08, .075); blob(g, .15, .24, .045, .045); g.fillStyle = css(o.lid ?? '#40304a'); g.beginPath(); g.moveTo(-.6, -.6); g.lineTo(.6, -.6); g.lineTo(.6, .2); g.quadraticCurveTo(0, -.36, -.6, .2); g.fill(); g.strokeStyle = '#1a1218'; g.lineWidth = .05; g.beginPath(); g.moveTo(-.6, .2); g.quadraticCurveTo(0, -.36, .6, .2); g.stroke(); break;
    case 'mech': disc(.5, '#20242c'); disc(.42, css(c.clone().multiplyScalar(.35))); g.strokeStyle = css(c); g.lineWidth = .06; g.beginPath(); g.arc(0, 0, .35, 0, T); g.stroke(); { const q = g.createRadialGradient(0, 0, 0, 0, 0, .25); q.addColorStop(0, '#fff'); q.addColorStop(.5, css(lt)); q.addColorStop(1, css(c)); disc(.23, q); } hi(.7); break;
    case 'gem': { const q = g.createLinearGradient(-.4, -.5, .4, .5); q.addColorStop(0, css(lt)); q.addColorStop(.5, css(c)); q.addColorStop(1, css(dk)); disc(.5, q); g.strokeStyle = css(lt, .5); g.lineWidth = .02; for (let i = 0; i < 6; i++) { const t = i / 6 * T; g.beginPath(); g.moveTo(Math.cos(t) * .2, Math.sin(t) * .2); g.lineTo(Math.cos(t) * .5, Math.sin(t) * .5); g.stroke(); } hi(1.1); break; }
  }
});
