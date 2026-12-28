// 角色建模（团队里只在车库露面的两位）：黑客、车神。造型对着 ui/portraits.js 的头像来
import { detail, box, cyl, sphere, capsule, torus, tube, deform, soft, fine, starPts } from './kit.js';
import { Loft, Ball, skin, decal, ellipse, almond, pad, pipe, stitch, path } from './sculpt.js';
import { B, HY, INK, CREAM, RED, GOLD, PI, H, wTorso, legs, arms, torsoSurf, collar, eyes, brush, mouth, humanHead } from './characterKit.js';

const hd = { bone: B.head }, hd0 = { ...hd, ao: 0 }, T = { bone: wTorso }, T0 = { bone: wTorso, ao: 0 };

export const CREW = {
  // 黑客：丸子头、圆墨镜、绿卫衣、脖子上挂着耳机
  hacker(k, C) {
    const g = C || '#5fae6b', dk = '#2f7444', skinC = '#b0734a', hair = '#5b3320';
    legs(k, { pants: '#2b2f3a', hem: '#1c1f28', flare: 0.06, r: 0.09, seam: '#5a6274', shoeOpt: { col: CREAM, sole: '#fffaf0', toe: g, trim: dk } });
    arms(k, { sleeve: g, cuff: dk, glove: skinC, gloveSurf: 'vinyl', r: 0.08, seam: '#a8dcae' });
    const S = torsoSurf({ belly: 0.04, w: 0.45 }); skin(k, S, g, 'fabric', { na: 24, nv: 12, ...T, zones: [{ v: [S.vy(0.95), 1], c: dk }] });
    skin(k, new Loft([[0.555, 0.19, 0.152, 0, 0, 2.3], [0.56, 0.216, 0.178, 0, 0.004, 2.3], [0.6, 0.226, 0.187, 0, 0.006, 2.3], [0.612, 0.214, 0.178, 0, 0.006, 2.3]]), dk, 'knit', { na: 24, nv: 3, ...T });
    // 袋鼠兜、胸口的终端提示符、抽绳
    k.add(decal(S, 0, S.vy(0.69), [[-0.125, -0.055], [0.125, -0.055], [0.125, -0.01], [0.085, 0.055], [-0.085, 0.055], [-0.125, -0.01]], { t: 0.014, dome: 0.01 }), g, 'fabric', { ...T0, k: 0.9 }); k.add(stitch(S, path([-0.42, S.vy(0.752)], [0.42, S.vy(0.752)]), 10, { h: 0.014 }), '#c9efcd', 'matte', T0);
    k.add(decal(S, 0, S.vy(0.845), pad(0.15, 0.1, 0.018, 2), { t: 0.006 }), '#17231c', 'satin', T0); for (const [x, y, w, h, r] of [[-0.04, 0.011, 0.036, 0.009, -0.6], [-0.04, -0.011, 0.036, 0.009, 0.6], [0.022, -0.022, 0.05, 0.009, 0]]) k.add(decal(S, 0, S.vy(0.845), [[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]], { t: 0.001, h: 0.007, ox: x, oy: y, rot: r }), '#8dff9e', 'lit', T0);
    k.both((q, s) => { q.add(tube([[0.05 * s, 1.0, 0.146], [0.056 * s, 0.95, 0.176], [0.052 * s, 0.9, 0.19]], 0.007, 6, 5), CREAM, 'fabric', T0); q.add(capsule(0.0095, 0.022, 2, 6), GOLD, 'brass', { x: 0.052 * s, y: 0.893, z: 0.191, ...T0 }); });
    // 兜帽堆在后颈
    collar(k, dk, { r: 0.13, t: 0.052, y: 1.062 }); skin(k, new Ball(0.17, 0.1, 0.11, { y: 1.03, z: -0.16, e: 2.2 }), g, 'fabric', { na: 18, nv: 8, bone: B.chest });
    // 头戴耳机挂脖子上
    k.add(torus(0.158, 0.015, 6, 20, PI), '#23262e', 'satin', { y: 1.098, z: -0.02, rx: H + 0.18, rz: PI, bone: B.chest }); k.both((q, s) => q.at({ x: 0.148 * s, y: 1.07, z: 0.07, ry: 0.5 * s }, () => { q.add(cyl(0.05, 0.054, 0.04, 14, 0.012), '#23262e', 'paint', { rz: H, bone: B.chest }); q.add(cyl(0.032, 0.032, 0.046, 12, 0.004), g, 'lit', { rz: H, bone: B.chest, ao: 0 }); }));
    const M = humanHead(k, skinC, { rosy: '#c9674a' });
    // 头发：偏分刘海 + 丸子
    skin(k, M, hair, 'fur', { na: 28, nv: 14, v0: 0.36, v1: 1, h: 0.024, ...hd, zones: [{ a: [-0.95, 0.95], v: [0, 0.665], c: null }, { a: [0.95, 1.3], v: [0, 0.42], c: null, both: true }] });
    for (const [a, el, w, h, r] of [[-0.42, 0.6, 0.17, 0.062, 0.42], [0.5, 0.58, 0.15, 0.06, -0.5], [0.12, 0.72, 0.15, 0.06, -0.3]]) k.add(decal(M, a, Ball.el(el), almond(w, h, 0.35, 0.75, 16), { t: 0.022, dome: 0.016, rot: r }), hair, 'fur', hd0);
    skin(k, new Ball(0.112, 0.105, 0.112, { y: HY + 0.375, z: -0.03, mod: (p) => { p.multiplyScalar(1 + 0.035 * Math.sin(Math.atan2(p.x, p.z) * 3 + p.y * 34)); } }), hair, 'fur', { na: 18, nv: 10, ...hd }); k.add(torus(0.066, 0.02, 6, 14), g, 'fabric', { y: HY + 0.292, z: -0.025, rx: H, ...hd });
    eyes(k, M, { a: 0.36, el: 0.03, rx: 0.032, ry: 0.04, dome: 0.008 }); brush(k, M, 0.38, 0.33, 0.1, 0.024, 0.1, hair, { surf: 'fur', t: 0.008 });
    // 圆墨镜：酒红镜片里映着两行代码
    k.both((q, s) => q.at({ x: 0.112 * s, y: HY + 0.008, z: 0.291, ry: 0.36 * s }, () => fine(() => { q.add(cyl(0.079, 0.079, 0.014, 20, 0.005), '#6d1f2c', 'glassy', { rx: H, ...hd }); q.add(torus(0.08, 0.0095, 6, 22), INK, 'gloss', hd0); for (const [x, y, w] of [[-0.012, 0.028, 0.05], [-0.022, 0.008, 0.03], [-0.008, -0.012, 0.04]]) q.add(box(w, 0.009, 0.003, 0), '#8dff9e', 'lit', { x, y, z: 0.009, ...hd0 }); q.add(box(0.013, 0.014, 0.2, 0.004), INK, 'gloss', { x: 0.08 * s, z: -0.1, ry: 0.25 * s, ...hd0 }); })));
    k.add(tube([[-0.036, HY + 0.016, 0.314], [0, HY + 0.03, 0.322], [0.036, HY + 0.016, 0.314]], 0.0085, 6, 5), INK, 'gloss', hd0); mouth(k, M, [[-0.1, -0.44], [0.02, -0.49], [0.13, -0.46], [0.2, -0.38]], '#6a2c1c', 0.0065, 0.002);
  },
  // 车神：鸭舌帽、八字胡、皮夹克、白围巾
  driver(k, C) {
    const lea = '#8a4a26', dk = '#5a2d18', skinC = '#efbb8e', hair = '#4a2a1c', cap = C || '#c98b4a';
    legs(k, { pants: '#3f4c5e', seam: '#8c9ab0', hem: '#2f3947', flare: 0.12, r: 0.092, belt: { y: 0.625 }, shoeOpt: { col: '#4a2a1c', sole: INK, trim: INK, dress: true } });
    arms(k, { sleeve: lea, surf: 'leather', cuff: dk, glove: '#c79a62', darts: '#8a6030', r: 0.084, seam: '#d69a62' });
    const S = torsoSurf({ belly: 0.035, w: 0.46 }); skin(k, S, lea, 'leather', { na: 26, nv: 12, ...T, zones: [{ a: [-0.03, 0.03], c: dk }] });
    skin(k, new Loft([[0.565, 0.19, 0.155, 0, 0, 2.3], [0.57, 0.218, 0.182, 0, 0.004, 2.3], [0.615, 0.228, 0.19, 0, 0.006, 2.3], [0.627, 0.216, 0.18, 0, 0.006, 2.3]]), dk, 'knit', { na: 24, nv: 3, ...T });
    k.add(pipe(S, path([0, 0.12], [0, S.vy(0.78)]), 0.0065, { h: 0.001, seg: 8, rad: 5 }), GOLD, 'brass', T0);
    k.both((q, s) => { q.add(decal(S, 0.36 * s, S.vy(0.93), [[-0.07 * s, 0.1], [0.05 * s, 0.09], [0.07 * s, 0.02], [0.03 * s, 0.0], [-0.055 * s, -0.12]], { t: 0.016, rings: [0.9] }), lea, 'leather', { ...T0, k: 1.12 }); q.add(decal(S, 0.62 * s, S.vy(0.74), pad(0.1, 0.095, 0.014, 2), { t: 0.01 }), lea, 'leather', { ...T0, k: 0.9 }); q.add(decal(S, 0.62 * s, S.vy(0.775), pad(0.108, 0.036, 0.01, 2), { t: 0.016 }), dk, 'leather', T0); q.add(decal(S, 0.62 * s, S.vy(0.768), ellipse(0.009, 0.009, 8), { t: 0.021 }), GOLD, 'gold', T0); });
    k.add(decal(S, 0.6, S.vy(0.875), ellipse(0.036, 0.036, 16), { t: 0.006 }), CREAM, 'fabric', T0); k.add(decal(S, 0.6, S.vy(0.875), [[-0.022, -0.014], [0.022, -0.014], [0.013, 0.016], [-0.013, 0.016]], { t: 0.003, h: 0.007 }), RED, 'fabric', T0);
    const BK = S.vy(0.86); k.add(decal(S, PI - 0.001, BK, ellipse(0.105, 0.105, 22), { t: 0.006, da: 0.3 }), CREAM, 'fabric', T0); k.add(decal(S, PI - 0.001, BK, ellipse(0.085, 0.085, 20), { t: 0.004, h: 0.005, da: 0.3 }), dk, 'leather', T0); k.add(decal(S, PI - 0.001, BK, starPts(0.068, 0.031), { t: 0.005, h: 0.009, da: 0.3, rings: [0.9] }), RED, 'fabric', T0); // 背后车队徽章
    collar(k, CREAM, { r: 0.118, t: 0.042, y: 1.064 }); k.add(deform(soft(0.09, 0.2, 0.035, 0.014, 1), (v) => { v.z += Math.sin(v.y * 16) * 0.008; }), CREAM, 'fabric', { x: 0.035, y: 0.955, z: 0.168, rx: -0.16, rz: 0.1, ...T0 });
    const M = humanHead(k, skinC, { rx: 0.296 }); eyes(k, M, { a: 0.35, el: 0.02, rx: 0.033, ry: 0.041, dome: 0.01 }); brush(k, M, 0.37, 0.24, 0.11, 0.036, 0.02, hair, { surf: 'fur', t: 0.011 });
    k.both((q, s) => q.add(tube([[0.004 * s, HY - 0.108, 0.302], [0.05 * s, HY - 0.122, 0.297], [0.105 * s, HY - 0.118, 0.272], [0.148 * s, HY - 0.084, 0.242], [0.15 * s, HY - 0.052, 0.236]], 0.0235, 12, 7), hair, 'fur', { ...hd, sy: 1 })); // 翘胡子
    skin(k, M, hair, 'fur', { na: 24, nv: 9, a0: 1.0, a1: 2 * PI - 1.0, v0: 0.33, v1: 0.74, h: detail.lite ? 0.028 : 0.018, ...hd, zones: [{ a: [H - 0.2, H + 0.22], v: [0.33, 0.545], c: null }, { a: [3 * H - 0.22, 3 * H + 0.2], v: [0.33, 0.545], c: null }] });
    // 八片帽 + 风镜
    const Cp = new Ball(0.348, 0.215, 0.36, { y: HY + 0.165, z: -0.006, e: 2.15, mod: (p) => { p.y -= Math.max(0, p.z) * 0.1; p.multiplyScalar(1 + 0.012 * Math.abs(Math.cos(Math.atan2(p.x, p.z) * 4))); } }); skin(k, Cp, cap, 'cloth', { na: 32, nv: 10, v0: 0.34, ...hd }); for (let i = 0; i < 8; i++) k.add(pipe(Cp, path([i * PI / 4, 0.5], [i * PI / 4, 0.96]), 0.004, { h: 0, seg: 7, rad: 3 }), '#8f5c2a', 'cloth', hd0); k.add(sphere(0.026, 8, 6), '#8f5c2a', 'cloth', { y: HY + 0.382, z: -0.006, sy: 0.6, ...hd });
    k.add(deform(soft(0.36, 0.03, 0.2, 0.014, 2), (v) => { v.y -= v.x * v.x * 0.9; v.x *= 1 - Math.max(0, v.z) * 1.6; }), cap, 'cloth', { y: HY + 0.128, z: 0.352, rx: 0.06, ...hd, k: 0.86 });
    // 飞行员墨镜：镜片上斜着一道落日
    k.both((q, s) => q.at({ x: 0.108 * s, y: HY + 0.004, z: 0.293, ry: 0.34 * s }, () => fine(() => { const L = (v) => { const t = Math.max(0, -v.y / 0.08); v.x = v.x * (1.08 - t * 0.28) + t * 0.012 * s; v.y *= 0.96; }; q.add(deform(cyl(0.08, 0.08, 0.014, 20, 0.005).rotateX(H), L), '#2b1a20', 'glassy', hd); q.add(deform(torus(0.081, 0.0075, 5, 22), L), GOLD, 'gold', hd0); for (const [o, w] of [[-0.018, 0.016], [0.006, 0.007]]) q.add(box(w, 0.1, 0.002, 0), '#ff9a4a', 'lit', { x: o, y: 0.008, z: 0.0085, rz: -0.6, ...hd0 }); q.add(box(0.01, 0.01, 0.2, 0.003), GOLD, 'gold', { x: 0.085 * s, y: 0.02, z: -0.1, ry: 0.25 * s, ...hd0 }); })));
    for (const y of [0.03, 0.05]) k.add(tube([[-0.036, HY + y - 0.008, 0.316], [0, HY + y, 0.322], [0.036, HY + y - 0.008, 0.316]], 0.0055, 5, 5), GOLD, 'gold', hd0);
    mouth(k, M, [[-0.09, -0.53], [0, -0.55], [0.09, -0.53]], '#7a3324', 0.006, 0.002);
  },
};
