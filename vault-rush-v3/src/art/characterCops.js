// 角色建模（下）：保安、特警、路人
import { detail, box, soft, cyl, sphere, capsule, torus, tube, lathe, extrude, rrect, starPts, deform } from './kit.js';
import { Loft, Ball, skin, decal, ellipse, pad, pipe, hoop, stitch, path } from './sculpt.js';
import { B, HY, INK, CREAM, RED, GOLD, PI, H, wTorso, legs, arms, torsoSurf, collar, eyes, blush, brush, mouth, humanHead } from './characterKit.js';
import { clamp } from '../core/util.js';

const hd = { bone: B.head }, T = { bone: wTorso }, T0 = { bone: wTorso, ao: 0 };
/** 两撇胡子 */
const moustache = (k, col, { y = HY - 0.105, w = 0.1, r = 0.034, droop = 0.4 } = {}) => k.both((q, s) => q.add(deform(capsule(r, w, 4, 9, 3), (v) => { const t = (v.y + w / 2 + r) / (w + r * 2); const f = 1.08 - t * 0.62; v.x *= f; v.z *= f; v.x += t * t * 0.018; }), col, 'fur', { x: 0.052 * s, y, z: 0.281, rz: (H + droop) * -s, ry: 0.34 * s, sz: 0.8, ...hd }));

export const COPS = {
  guard(k, C, rng) {
    const navy = C || '#31559a', dk = '#223a6b', deep = '#182a50', skinC = rng.pick(['#f0bd94', '#dc9c6c', '#a96c48']), hair = rng.pick(['#4a2c1e', '#7a4a2a', '#8a807a']), b = 1.1;
    legs(k, { pants: dk, stripes: [[-0.13, 0.13, GOLD]], flare: 0.04, r: 0.09, bulk: b, hem: deep, shoeOpt: { col: '#1d181b', sole: '#3a3034', trim: '#57494d', dress: true } });
    arms(k, { sleeve: navy, glove: '#fffaf0', gloveSurf: 'fabric', darts: '#d8cdbb', gloveCuff: '#fffaf0', bulk: b, r: 0.08, seam: '#5a7cc0' });
    k.both((q, s) => { const L = new Loft([[0.612, 0.04], [0.612, 0.09], [0.652, 0.097], [0.662, 0.09]]); q.at({ x: 0.235 * b * s }, () => { skin(q, L, dk, 'fabric', { na: 14, nv: 3, bone: s > 0 ? B.foreL : B.foreR }); q.add(hoop(L, 0.62, 0.0055, { h: 0.001, n: 14, rad: 4 }), GOLD, 'brass', { bone: s > 0 ? B.foreL : B.foreR, ao: 0 }); }); });
    // 制服：胖肚子把扣子绷紧，肩章、胸袋、领带、警徽
    const S = torsoSurf({ bulk: b, belly: 0.085, d: 0.32, w: 0.43 });
    skin(k, S, navy, 'fabric', { na: 28, nv: 14, ...T, zones: [{ a: [-0.035, 0.035], c: dk }] });
    k.add(decal(S, 0, S.vy(0.845), [[-0.024, 0.13], [0.024, 0.13], [0.034, -0.09], [0, -0.13], [-0.034, -0.09]], { t: 0.008, rings: [0.92] }), '#1b1722', 'satin', T0); k.add(decal(S, 0, S.vy(0.985), [[-0.026, 0.02], [0.026, 0.02], [0.018, -0.022], [-0.018, -0.022]], { t: 0.014 }), '#1b1722', 'satin', T0); k.add(box(0.075, 0.012, 0.01, 0.003), GOLD, 'gold', { y: 0.865, z: S.at(0, S.vy(0.865)).z + 0.012, ...T0 });
    k.both((q, s) => {
      q.add(decal(S, 0.55 * s, S.vy(0.87), pad(0.105, 0.09, 0.014, 2), { t: 0.008 }), navy, 'fabric', { ...T0, k: 0.92 }); q.add(decal(S, 0.55 * s, S.vy(0.905), [[-0.055, 0.016], [0.055, 0.016], [0.055, -0.01], [0, -0.028], [-0.055, -0.01]], { t: 0.013 }), dk, 'fabric', T0); q.add(decal(S, 0.55 * s, S.vy(0.89), ellipse(0.008, 0.008, 8), { t: 0.018 }), GOLD, 'gold', T0);
      q.at({ x: 0.198 * b * s, y: 1.048, z: 0, rz: -0.42 * s }, () => { q.add(soft(0.15, 0.022, 0.095, 0.01, 1), dk, 'fabric', { bone: B.chest }); q.add(torus(0.042, 0.007, 5, 16), GOLD, 'brass', { x: 0.05 * s, y: 0.012, rx: H, bone: B.chest, ao: 0 }); q.add(sphere(0.012, 7, 5), GOLD, 'gold', { x: -0.045 * s, y: 0.014, bone: B.chest, ao: 0 }); }); // 肩章
      q.add(decal(S, 0.27 * s, S.vy(1.0), [[-0.02 * s, 0.05], [0.055 * s, 0.03], [0.03 * s, -0.045], [-0.028 * s, -0.012]], { t: 0.012, rings: [0.9] }), navy, 'fabric', { ...T0, k: 1.05 }); // 衣领尖
    });
    k.add(decal(S, 0.55, S.vy(0.955), starPts(0.046, 0.028, 6), { t: 0.012, dome: 0.006, rings: [0.5, 0.9] }), GOLD, 'gold', T0); collar(k, navy, { r: 0.112, t: 0.038, y: 1.06 });
    k.add(stitch(S, path([PI - 0.75, S.vy(0.97)], [PI + 0.75, S.vy(0.97)]), 16), '#5a7cc0', 'matte', T0); // 后背育克缝线
    { const v = S.vy(0.885), a = PI - 0.001; k.add(decal(S, a, v, pad(0.24, 0.1, 0.02, 2), { t: 0.006, da: 0.3 }), GOLD, 'satin', T0); for (let i = -1; i < 2; i++) k.add(decal(S, a, v, i ? pad(0.07, 0.054, 0.01, 1) : starPts(0.034, 0.016), { t: 0.002, h: 0.008, ox: i * 0.074, da: 0.3, rings: [0.9] }), deep, 'matte', T0); } // 背后的反光字牌
    // 武装带：皮带扣、对讲机、钥匙圈、警棍
    const W = S.vy(0.615); skin(k, S, '#231a1c', 'leather', { na: 26, nv: 2, v0: W - 0.055, v1: W + 0.055, h: 0.014, ...T }); k.add(decal(S, 0, W, pad(0.095, 0.075, 0.014), { t: 0.014, h: 0.013, dome: 0.004 }), GOLD, 'gold', T0);
    const at = (a, fn) => { const p = S.at(a, W, 0.03); k.at({ x: p.x, y: 0.6, z: p.z, ry: a }, fn); };
    at(0.95, () => { k.add(box(0.07, 0.085, 0.045, 0.012), '#3a2a28', 'leather', T); k.add(box(0.074, 0.035, 0.05, 0.01), '#2a1e1d', 'leather', { y: 0.028, ...T }); }); at(-1.0, () => { k.add(box(0.062, 0.12, 0.04, 0.012), '#262a30', 'satin', { y: 0.02, ...T }); k.add(cyl(0.007, 0.007, 0.08, 6, 0.002), '#1a1c20', 'rubber', { x: 0.018, y: 0.11, ...T }); k.add(box(0.034, 0.024, 0.006, 0.002), '#8fe0b4', 'lit', { y: 0.035, z: 0.021, ...T0 }); });
    at(2.0, () => { k.add(torus(0.028, 0.004, 4, 12), '#d8dcdc', 'chrome', { y: -0.02, ...T0 }); k.add(box(0.012, 0.05, 0.005, 0.002), GOLD, 'gold', { x: 0.012, y: -0.065, rz: 0.2, ...T0 }); k.add(box(0.012, 0.045, 0.005, 0.002), '#d8dcdc', 'chrome', { x: -0.008, y: -0.06, rz: -0.2, ...T0 }); }); at(-2.1, () => k.add(capsule(0.017, 0.24, 2, 8), '#2a2022', 'gloss', { y: -0.09, rx: 0.1, ...T }));
    // 脸
    const M = humanHead(k, skinC, { jaw: 0.02, rx: 0.3 }); eyes(k, M, { a: 0.33, el: 0.03, rx: 0.031, ry: 0.04, dome: 0.01 }); brush(k, M, 0.36, 0.23, 0.12, 0.044, 0.16, hair, { surf: 'fur', t: 0.012 }); moustache(k, hair);
    skin(k, M, hair, 'fur', { na: 22, nv: 6, a0: 0.98, a1: 2 * PI - 0.98, v0: 0.37, v1: 0.655, h: detail.lite ? 0.027 : 0.014, ...hd, zones: [{ a: [H - 0.2, H + 0.22], v: [0.37, 0.545], c: null }, { a: [3 * H - 0.22, 3 * H + 0.2], v: [0.37, 0.545], c: null }] });
    // 大檐帽
    k.at({ y: HY + 0.172, rx: -0.13, s: 0.94 }, () => {
      const band = new Loft([[-0.055, 0.29, 0.285], [-0.05, 0.306, 0.3], [0.05, 0.306, 0.3], [0.056, 0.296, 0.29]]); skin(k, band, deep, 'fabric', { na: 28, nv: 3, ...hd, zones: [{ v: [0.38, 0.6], c: GOLD, s: 'brass' }] });
      const crown = new Ball(1, 1, 1); crown.raw = (a, v, out) => { const P = CROWN.raw(a, v, out); P.y += Math.max(0, P.z) * 0.26 * clamp((P.y - 0.05) / 0.06, 0, 1); return P; }; crown.rad = CROWN.rad; crown.rv = 0; skin(k, crown, navy, 'fabric', { na: 30, nv: 10, ...hd }); k.add(hoop(crown, CROWN.vy(0.112), 0.009, { h: 0.001, n: 30, rad: 5 }), dk, 'fabric', { ...hd, ao: 0 });
      k.add(deform(lathe([[0.2, -0.01], [0.43, -0.01], [0.445, 0.0], [0.43, 0.01], [0.2, 0.01]], 18, 0.004, { closed: true, arc: PI }), (v) => { v.y -= Math.max(0, v.z - 0.16) ** 1.25 * 0.5; }), '#15100f', 'paint', { y: -0.05, z: -0.02, ry: -H, ...hd });
      k.add(tube([[-0.3, -0.025, 0.05], [-0.22, -0.045, 0.225], [0, -0.05, 0.318], [0.22, -0.045, 0.225], [0.3, -0.025, 0.05]], 0.0085, 16, 5), GOLD, 'gold', { ...hd, ao: 0 }); k.both((q, s) => q.add(sphere(0.017, 8, 6), GOLD, 'gold', { x: 0.302 * s, y: -0.022, z: 0.055, ...hd, ao: 0 }));
      k.at({ y: 0.092, z: 0.345, rx: -0.22 }, () => { k.add(extrude(starPts(0.074, 0.05, 8), 0.02, 0.008), GOLD, 'gold', { ...hd, ao: 0 }); k.add(cyl(0.034, 0.034, 0.014, 16, 0.004), navy, 'gloss', { rx: H, z: 0.014, ...hd, ao: 0 }); k.add(extrude(starPts(0.022, 0.01), 0.008, 0.002), GOLD, 'gold', { z: 0.023, ...hd, ao: 0 }); });
    });
    // 手电筒
    const f = { bone: B.handR }, X = -0.235 * b, R = { x: X, y: 0.5, rx: H, ...f }; k.add(cyl(0.028, 0.03, 0.2, 12, 0.006), '#2a2c30', 'metal', { ...R, z: 0.07 }); for (let i = 0; i < 3; i++) k.add(torus(0.029, 0.004, 4, 12), '#15171a', 'rubber', { x: X, y: 0.5, z: 0.0 + i * 0.03, ...f }); k.add(cyl(0.032, 0.058, 0.07, 16, 0.008), '#3a3d42', 'metal', { ...R, z: 0.19 }); k.add(torus(0.054, 0.006, 5, 16), '#dfe6e8', 'chrome', { x: X, y: 0.5, z: 0.225, ...f, ao: 0 }); k.add(cyl(0.047, 0.047, 0.012, 14, 0.003), '#fff2c0', 'glow', { ...R, z: 0.226 });
  },
  swat(k, C) {
    const c0 = C || '#5b7283', dk = '#33414f', bk = '#23282f', b = 1.24, strap = '#7d6a4c';
    legs(k, { pants: c0, flare: 0.04, r: 0.1, bulk: b, hem: bk, seam: '#7f97a6', shoeOpt: { col: '#262a31', sole: '#15171b', toe: '#1b1e23', trim: '#15171b', lace: '#4a525c' } });
    k.both((q, s) => { const o = { bone: s > 0 ? B.shinL : B.shinR }, x = 0.129 * s; q.add(deform(soft(0.15, 0.15, 0.06, 0.028, 1), (v) => { v.z -= v.x * v.x * 5; }), dk, 'paint', { x, y: 0.315, z: 0.112, ...o }); q.add(deform(soft(0.09, 0.07, 0.03, 0.014, 1), (v) => { v.z -= v.x * v.x * 5; }), '#4d5e6d', 'satin', { x, y: 0.318, z: 0.14, ...o }); for (const y of [0.35, 0.285]) q.add(torus(0.117, 0.009, 4, 16), bk, 'rubber', { x, y, z: 0.002, rx: H, ...o });
      q.add(soft(0.055, 0.14, 0.14, 0.02, 1), dk, 'cloth', { x: 0.23 * s, y: 0.46, z: 0.01, bone: s > 0 ? B.thighL : B.thighR }); });
    arms(k, { sleeve: c0, glove: bk, darts: '#4a525c', bulk: b, r: 0.09, seam: '#7f97a6', handSize: 1.1 });
    k.both((q, s) => { const o = { bone: s > 0 ? B.armL : B.armR }; q.at({ x: 0.262 * b * s, y: 0.995, rz: -0.28 * s }, () => { const P = new Ball(0.112, 0.095, 0.125, { e: 2.4, ev: 2.3, mod: (p) => { if (p.y < -0.05) p.y = -0.05; } }); skin(q, P, dk, 'paint', { na: 16, nv: 8, ...o }); q.add(hoop(P, 0.36, 0.008, { h: 0.001, n: 14, rad: 4 }), bk, 'rubber', { ...o, ao: 0 }); }); const e = { bone: s > 0 ? B.foreL : B.foreR }; q.add(deform(soft(0.13, 0.13, 0.07, 0.03, 1), (v) => { v.z += v.x * v.x * 5; }), dk, 'satin', { x: 0.235 * b * s, y: 0.77, z: -0.085, ...e }); });
    // 防弹背心：插板、弹匣袋、前后字牌
    const S = torsoSurf({ bulk: b, d: 0.34, w: 0.43, belly: 0.02 }); skin(k, S, c0, 'fabric', { na: 18, nv: 8, ...T });
    skin(k, S, dk, 'cloth', { na: 26, nv: 8, v0: S.vy(0.63), v1: S.vy(1.0), h: 0.032, ...T, zones: [{ a: [H - 0.4, H + 0.4], v: [S.vy(0.88), 1], c: null, both: true }, { a: [H - 0.35, H + 0.35], v: [S.vy(0.68), S.vy(0.8)], c: bk, s: 'rubber', both: true }] }); for (const y of [0.632, 0.998]) k.add(hoop(S, S.vy(y), 0.016, { h: 0.02, n: 20, rad: 5 }), bk, 'cloth', T);
    for (let i = -1; i < 2; i++) { k.add(decal(S, i * 0.5, S.vy(0.735), pad(0.105, 0.15, 0.02, 2), { t: 0.05, h: 0.032, dome: 0.006 }), '#435362', 'cloth', T); k.add(decal(S, i * 0.5, S.vy(0.79), pad(0.112, 0.05, 0.014, 2), { t: 0.058, h: 0.032 }), strap, 'cloth', T0); }
    for (const [a, w] of [[0, 0.26], [PI - 0.001, 0.32]]) { const v = S.vy(0.915); k.add(decal(S, a, v, pad(w, 0.09, 0.014, 2), { t: 0.006, h: 0.034 }), '#ffe9b8', 'satin', T0); for (let i = 0; i < 4; i++) k.add(decal(S, a, v, pad(w * 0.17, 0.05, 0.008, 1), { t: 0.002, h: 0.041, ox: (i - 1.5) * w * 0.225, rings: [0.9] }), bk, 'matte', T0); }
    k.both((q, s) => q.add(tube([[0.13 * s, 0.98, 0.17], [0.15 * s, 1.085, 0.03], [0.14 * s, 1.02, -0.17]], 0.034, 10, 6), dk, 'cloth', T)); const W = S.vy(0.6); skin(k, S, bk, 'leather', { na: 24, nv: 2, v0: W - 0.045, v1: W + 0.05, h: 0.02, ...T }); k.add(decal(S, 0, W, pad(0.07, 0.055, 0.01), { t: 0.012, h: 0.02 }), '#4a525c', 'metal', T0);
    // 头盔：蒙面、护目镜、耳机、后脑尼龙带
    skin(k, new Ball(0.278, 0.28, 0.27, { y: HY - 0.012 }), '#272129', 'knit', { na: 18, nv: 10, ...hd }); k.add(capsule(0.1, 0.1, 2, 12), '#272129', 'knit', { y: 1.08, bone: B.chest, k: 0.8 });
    const He = new Ball(0.33, 0.315, 0.342, { y: HY + 0.05, z: -0.012, e: 2.1, ev: 2.15 }); skin(k, He, c0, 'vinyl', { na: 30, nv: 16, ...hd, zones: [{ a: [-0.98, 0.98], v: [0, 0.535], c: null }, { a: [0.98, 1.95], v: [0, 0.4], c: null, both: true }, { v: [0, 0.27], c: null }, { a: [-0.11, 0.11], v: [0.62, 1], c: '#48596a' }, { a: [PI - 0.11, PI + 0.01], v: [0.3, 1], c: '#48596a', both: true }] });
    k.add(pipe(He, [[-0.98, 0.535], [-0.5, 0.538], [0, 0.54], [0.5, 0.538], [0.98, 0.535]], 0.013, { h: 0.002, seg: 20, rad: 6 }), bk, 'rubber', { ...hd, ao: 0 }); k.both((q, s) => q.add(pipe(He, [[0.98 * s, 0.535], [1.0 * s, 0.42], [1.3 * s, 0.4], [1.95 * s, 0.395], [2.0 * s, 0.28], [2.6 * s, 0.272], [PI * s, 0.27]], 0.011, { h: 0.002, seg: 18, rad: 5 }), bk, 'rubber', { ...hd, ao: 0 }));
    const V = new Ball(0.292, 0.29, 0.31, { y: HY + 0.01, z: 0.004 }); skin(k, V, '#2f9a90', 'glassy', { na: 24, nv: 6, a0: -1.12, a1: 1.12, v0: 0.44, v1: 0.6, h: 0.02, ...hd, zones: [{ v: [0.525, 0.6], c: '#69d0c2' }] }); for (const v of [0.44, 0.6]) k.add(pipe(V, path([-1.12, v], [-0.4, v], [0.4, v], [1.12, v]), 0.014, { h: 0.018, seg: 14, rad: 5 }), bk, 'rubber', { ...hd, ao: 0 }); k.both((q, s) => q.add(pipe(V, [[1.12 * s, 0.43], [1.14 * s, 0.52], [1.12 * s, 0.61]], 0.02, { h: 0.012, seg: 6, rad: 6 }), bk, 'rubber', { ...hd, ao: 0 }));
    k.both((q, s) => { q.add(cyl(0.075, 0.068, 0.055, 16, 0.016), dk, 'satin', { x: 0.305 * s, y: HY - 0.045, rz: -H * s, ...hd }); q.add(cyl(0.04, 0.04, 0.02, 12, 0.006), '#7d929f', 'metal', { x: 0.336 * s, y: HY - 0.045, rz: H, ...hd }); }); k.add(tube([[0.3, HY - 0.08, 0.05], [0.26, HY - 0.17, 0.16], [0.13, HY - 0.185, 0.262]], 0.009, 10, 5), bk, 'rubber', hd); k.add(soft(0.05, 0.03, 0.03, 0.012, 1), bk, 'rubber', { x: 0.1, y: HY - 0.185, z: 0.275, ...hd });
    k.add(decal(He, 0, 0.72, pad(0.085, 0.06, 0.014), { t: 0.02 }), dk, 'satin', { ...hd, ao: 0 });
    // 盾牌（挂在胸骨上，跟随左臂方向）
    const D = { bone: B.chest }, D0 = { ...D, ao: 0 }; k.at({ x: 0.13, y: 0.8, z: 0.555, ry: 0.12 }, () => {
      const NB = { back: false }, bend = (g) => deform(g, (v) => { v.z -= v.x * v.x * 0.5; }, false);
      k.add(bend(extrude(rrect(0.64, 1.0, 0.1, 4), 0.045, 0.014)), '#3b4a58', 'paint', D); k.add(bend(extrude(rrect(0.57, 0.93, 0.075, 4), 0.056, 0.008, NB)), '#4f6172', 'satin', D);
      k.add(bend(extrude(rrect(0.42, 0.19, 0.045, 3), 0.066, 0.008, NB)), bk, 'rubber', { y: 0.27, z: 0.002, ...D0 }); k.add(bend(extrude(rrect(0.37, 0.14, 0.03, 3), 0.066, 0.006, NB)), '#7fdccd', 'glassy', { y: 0.27, z: 0.007, ...D0 });
      k.add(bend(extrude(rrect(0.5, 0.17, 0.03, 3), 0.062, 0.006, NB)), '#ffe9b8', 'satin', { y: -0.02, z: 0.003, ...D0 }); k.add(extrude(starPts(0.085, 0.042), 0.02, 0.006, NB), RED, 'satin', { y: -0.02, z: 0.044, ...D0 }); k.both((q, s) => q.add(box(0.12, 0.05, 0.012, 0.004), '#2f4f86', 'satin', { x: 0.17 * s, y: -0.02, z: 0.024, ry: 0.17 * s, ...D0 }));
      for (let i = 0; i < 3; i++) k.add(bend(extrude([[-0.27, -0.2 - i * 0.09], [0.27, -0.2 - i * 0.09], [0.27, -0.235 - i * 0.09], [-0.27, -0.235 - i * 0.09]], 0.064, 0.005, NB)), '#445464', 'satin', { z: 0.001, ...D0 }); k.both((q, s) => { for (const y of [-0.43, 0.43]) q.add(sphere(0.014, 7, 5), '#aebcc4', 'metal', { x: 0.25 * s, y, z: -0.002, ...D0 }); });
    });
  },
  civ(k, C, rng) {
    const shirt = C || rng.pick(['#e0723c', '#3f8f8a', '#e8b23c', '#b8455a', '#6f9a4c', '#f0dcb0', '#7d5a8a']), pants = rng.pick(['#7a4a34', '#4a5a6a', '#8a7a4c', '#5a3a4a', '#c9a26a']), skinC = rng.pick(['#f3c49e', '#dd9f70', '#ac7048', '#7e4c34']), hair = rng.pick(['#2f1f1a', '#6b3a22', '#a8632c', '#d9a84a', '#8a8580']);
    legs(k, { pants, surf: 'cloth', seam: CREAM, flare: 0.45, belt: { y: 0.625 }, shoeOpt: { col: rng.pick(['#7a4a2a', '#e8dcc0', '#8a2f2a']), sole: INK, trim: INK, dress: rng.chance(0.5) } });
    const S = torsoSurf({ belly: 0.03 }), strip = rng.chance(0.5), bare = rng.chance(0.5), Z = [];
    if (strip) for (let i = 0; i < 3; i++) Z.push({ v: [S.vy(0.7 + i * 0.09), S.vy(0.735 + i * 0.09)], c: i === 1 ? RED : CREAM }); else Z.push({ a: [-0.03, 0.03], c: CREAM });
    skin(k, S, shirt, 'fabric', { na: 24, nv: 13, ...T, zones: Z }); collar(k, strip ? CREAM : shirt, { r: 0.11, t: 0.034, y: 1.058 });
    if (!strip) { k.both((q, s) => q.add(decal(S, 0.3 * s, S.vy(0.985), [[-0.02 * s, 0.055], [0.06 * s, 0.035], [0.04 * s, -0.07], [-0.03 * s, -0.012]], { t: 0.012, rings: [0.9] }), CREAM, 'fabric', T0)); k.add(decal(S, 0.55, S.vy(0.88), pad(0.09, 0.085, 0.014), { t: 0.008 }), shirt, 'fabric', { ...T0, k: 0.92 }); }
    arms(k, { sleeve: bare ? skinC : shirt, surf: bare ? 'vinyl' : 'fabric', glove: skinC, gloveSurf: 'vinyl', shape: bare ? [[0.6, 0.035], [0.602, 0.056], [0.66, 0.06], [0.72, 0.067], [0.78, 0.066], [0.84, 0.072], [0.87, 0.086], [0.94, 0.095, 0.098], [1.0, 0.09, 0.094], [1.045, 0.06, 0.066], [1.062, 0.022, 0.026], [1.064, 0.0005, 0.0005]] : null, short: bare ? shirt : null, cuff: bare ? null : shirt });
    const M = humanHead(k, skinC); eyes(k, M, { a: 0.34, el: 0.03, rx: 0.034, ry: 0.043, dome: 0.01 }); brush(k, M, 0.36, 0.25, 0.09, 0.026, 0.06, hair, { surf: 'fur', t: 0.009 });
    const st = rng.int(0, 4), h = { ...hd };
    if (st === 0) skin(k, new Ball(0.41, 0.375, 0.4, { y: HY + 0.13, z: -0.075, mod: (p) => { p.multiplyScalar(1 + 0.018 * Math.sin(p.x * 38) * Math.sin(p.y * 34) * Math.sin(p.z * 36)); } }), hair, 'fur', { na: 30, nv: 20, ...h }); // 爆炸头
    else {
      const cap = st === 4, len = st === 2 ? 0.1 : 0.32; skin(k, M, hair, 'fur', { na: 26, nv: 14, a0: -PI, a1: PI, v0: len, v1: 1, h: 0.024, ...h, zones: [{ a: [-0.95, 0.95], v: [0, 0.71], c: null }, { a: [0.95, 1.35], v: [0, 0.4], c: null, both: true }] });
      if (cap) { const Cp = new Ball(0.322, 0.3, 0.32, { y: HY + 0.03 }); skin(k, Cp, RED, 'cloth', { na: 26, nv: 9, v0: 0.6, v1: 1, ...h, zones: [{ a: [-0.55, 0.55], v: [0.6, 0.86], c: CREAM }] }); k.add(hoop(Cp, 0.605, 0.009, { n: 24, rad: 5 }), '#b92f17', 'cloth', { ...h, ao: 0 }); k.add(deform(soft(0.33, 0.028, 0.24, 0.013, 3), (v) => { v.y -= v.x * v.x * 0.9; v.x *= 1 - Math.max(0, v.z) * 1.4; }), RED, 'cloth', { y: HY + 0.128, z: 0.372, rx: 0.12, ...h }); k.add(sphere(0.02, 8, 6), RED, 'cloth', { y: HY + 0.332, ...h }); }
      if (st === 1) { k.add(sphere(0.12, 14, 10), hair, 'fur', { y: HY + 0.37, z: -0.06, ...h }); k.add(torus(0.07, 0.02, 6, 14), RED, 'fabric', { y: HY + 0.29, z: -0.045, rx: H - 0.15, ...h }); }
      if (st === 3) k.add(deform(capsule(0.1, 0.3, 4, 12, 4), (v) => { v.z += v.y * v.y * -0.9; }), hair, 'fur', { y: HY + 0.24, z: 0.17, rz: H + 0.2, sy: 0.9, ...h });
      if (st === 2) k.both((q, s) => q.add(capsule(0.055, 0.22, 4, 10, 3), hair, 'fur', { x: 0.27 * s, y: HY - 0.17, z: -0.03, rz: 0.08 * s, ...h }));
    }
    if (rng.chance(0.35)) { const gl = rng() > 0.5 ? '#c7672a' : '#7a3a4a'; k.both((q, s) => q.at({ x: 0.105 * s, y: HY + 0.012, z: 0.292, ry: 0.36 * s }, () => { q.add(cyl(0.078, 0.078, 0.012, 20, 0.004), gl, 'glassy', { rx: H, ...h }); q.add(torus(0.078, 0.008, 5, 22), GOLD, 'gold', { ...h, ao: 0 }); q.add(box(0.012, 0.012, 0.2, 0.003), GOLD, 'gold', { x: 0.078 * s, z: -0.1, ry: 0.25 * s, ...h, ao: 0 }); })); k.add(tube([[-0.035, HY + 0.02, 0.314], [0, HY + 0.032, 0.32], [0.035, HY + 0.02, 0.314]], 0.007, 6, 5), GOLD, 'gold', { ...h, ao: 0 }); }
    if (rng.chance(0.3)) moustache(k, hair, { r: 0.026, w: 0.07, droop: 0.25 }); else mouth(k, M, [[-0.17, -0.42], [-0.08, -0.475], [0, -0.49], [0.08, -0.475], [0.17, -0.42]], '#7a3324', 0.0065, 0.002);
  },
};
/** 大檐帽帽顶 */
const CROWN = new Loft([[0.05, 0.3, 0.296], [0.066, 0.316, 0.31], [0.1, 0.372, 0.362], [0.118, 0.376, 0.366], [0.138, 0.352, 0.344], [0.152, 0.25, 0.245], [0.158, 0.0005, 0.0005]]);
