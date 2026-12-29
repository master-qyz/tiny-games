// 街坊的模型（初稿，等 GPT 照图定稿）：按 looks.js 那张表把一个人拼出来。定稿时只换这个文件，表里的字段、骨头、站姿都不动。
// 约定：静止姿势站直、双臂下垂，脚底 y = 0，脸朝 +Z，左手在 +X；头球心高 HY；每个零件都要写 bone（骨头表在 art/characterKit.js）；尾骨 = 脚下的地，包顶骨 = 嘴
import { box, soft, cyl, sphere, capsule, torus, tube, deform, extrude, starPts, taper } from '../../art/kit.js';
import { Loft, Ball, skin, decal, ellipse, pad } from '../../art/sculpt.js';
import { B, HY, INK, CREAM, RED, GOLD, PI, H, wTorso, legs, arms, torsoSurf, collar, eyes, brush, mouth, humanHead } from '../../art/characterKit.js';
import { MOUTH } from './bones.js';
import { hatted, sewn } from './sewn.js';

const hd = { bone: B.head }, h0 = { bone: B.head, ao: 0 }, T = { bone: wTorso }, T0 = { bone: wTorso, ao: 0 }, chest0 = { bone: B.chest, ao: 0 };
const SHORT = [[.6, .035], [.602, .056], [.66, .06], [.72, .067], [.78, .066], [.84, .072], [.87, .086], [.94, .095, .098], [1, .09, .094], [1.045, .06, .066], [1.062, .022, .026], [1.064, .0005, .0005]];

// ---------------------------------------------------------------- 头发（贴着头 M 长）
const HAIR = {
  short: (k, M, c) => cap(k, M, c), bald: () => {},
  bun(k, M, c) { cap(k, M, c, .3); k.add(sphere(.12, 12, 9), c, 'fur', { y: HY + .3, z: -.12, sy: .9, ...hd }); },
  curl(k, M, c) { cap(k, M, c, .3, .74); for (let i = 0; i < 9; i++) { const a = -1.5 + i * .375; k.add(sphere(.088, 9, 7), c, 'fur', { x: Math.sin(a) * .26, y: HY + .2 - Math.abs(a) * .05, z: Math.cos(a) * .2 - .02, ...hd }); } for (let i = 0; i < 5; i++) k.add(sphere(.1, 9, 7), c, 'fur', { x: -.2 + i * .1, y: HY + .26, z: -.1, ...hd }); },
  waves(k, M, c) { cap(k, M, c, .28, .74); k.both((q, s) => { q.add(deform(capsule(.085, .24, 3, 9, 4), (p) => { p.x += Math.sin(p.y * 18) * .022 * s; }), c, 'fur', { x: .245 * s, y: HY - .1, z: -.03, ...hd }); }); k.add(soft(.44, .34, .12, .05, 2), c, 'fur', { y: HY - .1, z: -.2, ...hd }); k.add(deform(capsule(.07, .26, 3, 9, 3), (p) => { p.z -= p.y * p.y * .8; }), c, 'fur', { x: -.06, y: HY + .22, z: .16, rz: H - .35, ...hd }); },
  quiff(k, M, c, o) { const h = .2 + (o.up ? .05 : 0); cap(k, M, c, .34, .72); k.add(deform(capsule(.12, .16, 4, 12, 4), (p) => { p.z += Math.max(0, p.y) * .35; }), c, 'polished', { y: HY + .2 + h * .5, z: .14, sx: 1.15, sy: h / .2, ...hd }); k.both((q, s) => q.add(capsule(.05, .22, 3, 8), c, 'polished', { x: .24 * s, y: HY + .12, z: -.03, rx: H - .3, ...hd })); },
  tail(k, M, c) { cap(k, M, c, .3); k.add(sphere(.045, 7, 5), RED, 'fabric', { y: HY + .16, z: -.3, ...hd }); k.add(deform(capsule(.07, .26, 3, 8, 4), (p) => { p.z -= (p.y - .15) ** 2 * .7; }), c, 'fur', { y: HY - .06, z: -.33, bone: B.ear }); },
  part(k, M, c) { cap(k, M, c, .36, .7); k.add(deform(capsule(.08, .24, 3, 9, 3), (p) => { p.z -= p.y * p.y * .9; }), c, 'polished', { x: -.05, y: HY + .22, z: .15, rz: H - .22, ...hd }); },
  ring(k, M, c) { const v = (a, q) => .43 + (q - .43) * (.42 + .58 * Math.min(1, Math.max(0, (Math.abs(a) - 1.25) / .75)) ** .5); skin(k, Object.assign(Object.create(M), { raw: (a, q, o) => M.raw(a, v(a, q), o), normal: (a, q, o) => M.normal(a, v(a, q), o) }), c, 'fur', { na: 20, nv: 5, v0: .3, v1: .62, h: .026, ...hd, zones: [{ a: [-1.25, 1.25], v: [0, 1], c: null }, { a: [1.25, 1.45], v: [0, 1], c, both: true }] }); }, // 地中海；鬓角往前收窄成圆头，不然侧面看是一块方补丁
  mop(k, M, c) { cap(k, M, c, .34, .66); for (let i = 0; i < 6; i++) { const a = i * 1.05; k.add(sphere(.1, 8, 6), c, 'fur', { x: Math.sin(a) * .14, y: HY + .24, z: Math.cos(a) * .13, ...hd }); } },
};
const cap = (k, M, c, len = .32, front = .71) => skin(k, M, c, 'fur', { na: 20, nv: 10, v0: len, v1: 1, h: .026, ...hd, zones: [{ a: [-.95, .95], v: [0, front], c: null }, { a: [.95, 1.35], v: [0, .4], c: null, both: true }] });

// ---------------------------------------------------------------- 帽子、头上的东西
const brim = (k, c, band, { r = .47, top = .2, surf = 'knit', y = .15, tilt = -.1 } = {}) => k.at({ y: HY + y, rx: tilt }, () => { k.add(cyl(.295, .24, top, 18, .02), c, surf, { y: top / 2, ...hd }); k.add(cyl(.299, .29, .05, 18, 0), band, 'fabric', { y: .03, ...h0 }); k.add(cyl(r, r, .024, 22, .008), c, surf, { y: .004, ...hd }); });
const HAT = {
  straw: (k, c) => brim(k, c || '#e8c878', RED), fedora: (k, c) => brim(k, c || '#6a4a34', '#2a1d1a', { r: .42, surf: 'cloth', top: .22 }),
  cap(k, c, o) { const C = new Ball(.322, .3, .318, { y: HY + .035 }); skin(k, C, c, 'cloth', { na: 18, nv: 7, v0: .6, v1: 1, ...hd }); k.add(deform(soft(.33, .03, .24, .013, 3), (p) => { p.y -= p.x * p.x * .9; }), o.visor || c, 'cloth', { y: HY + .13, z: .37, rx: .1, ...hd }); },
  chef(k, c) { k.add(cyl(.29, .27, .14, 16, .02), c || CREAM, 'fabric', { y: HY + .24, ...hd }); for (let i = 0; i < 6; i++) k.add(sphere(.13, 8, 6), c || CREAM, 'fabric', { x: Math.sin(i * 1.05) * .17, y: HY + .36, z: Math.cos(i * 1.05) * .17, ...hd }); k.add(sphere(.17, 9, 7), c || CREAM, 'fabric', { y: HY + .42, ...hd }); },
  scarf(k, c, o) { const C = new Ball(.322, .305, .316, { y: HY + .012 }); skin(k, C, c, 'fabric', { na: 20, nv: 8, v0: .3, v1: 1, ...hd, zones: [{ a: [-1.0, 1.0], v: [0, .68], c: null }, { a: [1.0, 1.4], v: [0, .5], c: null, both: true }, ...(o.dots ? [{ v: [.68, .74], c: o.dots }] : [])] }); k.add(sphere(.05, 7, 5), c, 'fabric', { y: HY - .1, z: -.33, ...hd }); k.both((q, s) => q.add(taper(.05, .14, .03, .09, .03, .01), c, 'fabric', { x: .05 * s, y: HY - .19, z: -.34, rz: .35 * s, bone: B.ear })); },
  visor(k, c) { k.add(torus(.31, .024, 6, 20), c || '#2f7a4d', 'cloth', { y: HY + .13, rx: H, ...hd }); k.add(deform(cyl(.33, .33, .016, 20, .004), (p) => { if (p.z < 0) p.z *= .1; p.y -= p.x * p.x * .8 + Math.max(0, p.z) * .1; }), '#4fbf72', 'glassy', { y: HY + .16, z: .22, ...h0 }); },
  peaked(k, c, o) { const C = new Ball(.325, .27, .322, { y: HY + .07 }); skin(k, C, c, 'cloth', { na: 18, nv: 6, v0: .55, v1: 1, ...hd }); k.add(cyl(.33, .4, .09, 20, .02), c, 'cloth', { y: HY + .27, rx: -.08, ...hd }); k.add(deform(soft(.36, .03, .17, .012, 2), (p) => { p.y -= p.x * p.x * .7; }), '#1f1a20', 'gloss', { y: HY + .17, z: .36, rx: .32, ...hd }); k.add(extrude(starPts(.05, .024), .02, .005), o.badge || GOLD, 'gold', { y: HY + .28, z: .39, ...h0 }); },
  boxears(k, c, o) { k.add(torus(.3, .014, 5, 18, PI), c, 'matte', { y: HY + .06, ...hd }); k.both((q, s) => q.at({ x: .19 * s, y: HY + .32, rz: -.28 * s }, () => { q.add(taper(.2, .24, .035, .02, .035, .004), c, o.gold ? 'gold' : 'matte', { ...hd, ao: .1 }); q.add(taper(.11, .13, .01, .012, .01, 0), '#e88a72', 'matte', { y: -.02, z: .021, ...h0 }); })); },
  lion(k) { k.add(torus(.31, .035, 6, 20), RED, 'satin', { y: HY + .12, rx: H, ...hd }); k.add(sphere(.05, 8, 6), GOLD, 'gold', { y: HY + .16, z: .32, ...hd }); k.add(tube([[.04, HY + .1, -.31], [.1, HY - .08, -.4], [.06, HY - .24, -.36]], .025, 8, 5), RED, 'satin', { bone: B.ear }); },
  flower(k, c, o) { k.add(extrude(starPts(.09, .05, 6), .03, .01), c || '#e8508a', 'satin', { x: .22 * (o.out || 1), y: HY + .2 * (o.out || 1), z: .16 * (o.out || 1), ry: .9, ...hd }); },
};

// ---------------------------------------------------------------- 脸上的东西
const lens = (k, rim, r, y, z, tint) => { k.both((q, s) => q.at({ x: .108 * s, y: HY + y, z, ry: .36 * s }, () => { if (tint) q.add(cyl(r, r, .012, 14, .003), tint, 'glassy', { rx: H, ...h0 }); q.add(torus(r, .011, 5, 18), rim, 'satin', h0); })); k.add(capsule(.008, .05, 1, 5), rim, 'satin', { y: HY + y + .015, z: z + .025, rz: H, ...h0 }); };
const FACE = {
  specs: (k, M, c) => lens(k, c, .08, .012, .3), shades: (k, M, c) => lens(k, c, .085, .012, .3, '#1c1a22'), shadesup: (k, M, c) => lens(k, c, .078, .15, .262, '#1c1a22'), // 墨镜推到额头上
  goatee: (k, M, c) => k.add(deform(capsule(.035, .13, 3, 8, 3), (p) => { p.x *= 1 - Math.max(0, -p.y) * 6; p.z += Math.max(0, -p.y) * .3; }), c, 'fur', { y: HY - .3, z: .24, rx: -.12, ...hd }),
  stache: (k, M, c) => k.both((q, s) => q.add(deform(capsule(.028, .08, 3, 8, 3), (p) => { p.x += p.y * p.y * 2.2 * -s; }), c, 'fur', { x: .056 * s, y: HY - .1, z: .3, rz: s * 1.25, ...hd })),
  lips: (k, M, c) => k.add(decal(M, 0, Ball.el(-.44), ellipse(.034, .016, 10), { t: .004 }), c, 'satin', h0),
  lorgnette(k, M, c) { k.at({ x: -.11, y: HY + .01, z: .32, ry: -.3 }, () => { k.add(torus(.07, .01, 5, 18), c, 'gold', h0); k.add(cyl(.007, .007, .2, 5, 0), c, 'gold', { x: -.09, y: -.12, rz: -.6, ...h0 }); }); },
  loupe: (k, M, c) => { k.add(cyl(.05, .062, .07, 12, .006), '#2a2628', 'satin', { x: -.108, y: HY + .012, z: .32, rx: H, ry: -.3, ...h0 }); k.add(cyl(.044, .044, .01, 12, 0), c, 'glassy', { x: -.119, y: HY + .012, z: .357, rx: H, ry: -.3, ...h0 }); },
  pencil: (k, M, c) => { k.add(cyl(.011, .011, .2, 6, 0), c, 'satin', { x: -.31, y: HY + .05, z: .03, rx: H - .2, ...h0 }); k.add(cyl(.011, .002, .03, 6, 0), INK, 'matte', { x: -.31, y: HY + .07, z: .142, rx: H - .2, ...h0 }); },
  needles: (k) => { for (const s of [1, -1]) k.add(cyl(.007, .004, .3, 5, 0), '#e8e8f0', 'metal', { x: .03 * s, y: HY + .32, z: -.12, rz: .9 * s, ...h0 }); },
};

// ---------------------------------------------------------------- 身上的东西
const WEAR = {
  apron(k, S, p, o) { const c = o.c; skin(k, S, c, 'cloth', { na: 20, nv: 8, v0: S.vy(.58), v1: S.vy(.97), h: .016, ...T, zones: [{ a: [1.05, PI], v: [0, 1], c: null, both: true }, { a: [.5, 1.05], v: [S.vy(.82), 1], c: null, both: true }] }); k.add(deform(soft(.4 * (p.bulk || 1), .26, .03, .012, 3), (v) => { v.z -= v.x * v.x * .5; }), c, 'cloth', { y: .47, z: .2 + (p.belly || 0) * .6, rx: .06, bone: B.hips }); if (o.mark) k.add(decal(S, 0, S.vy(.84), o.mark === 'cat' ? starPts(.07, .05, 8) : ellipse(.06, .05, 12), { t: .006, h: .018 }), o.mark === 'cat' ? '#ff9a3c' : CREAM, 'fabric', T0); k.both((q, s) => q.add(tube([[.1 * s, .97, .17], [.12 * s, 1.07, .03], [.05 * s, 1.03, -.13]], .014, 8, 4), c, 'cloth', T)); },
  shawl(k, S, p, o) { const W = new Loft([[.8, .29, .22, 0, .005, 2.3], [.81, .305, .235, 0, .005, 2.3], [.92, .29, .21, 0, 0, 2.3], [1.01, .215, .165], [1.06, .13, .115]]); skin(k, W, o.c, 'knit', { na: 26, nv: 5, ...T, zones: [{ v: [0, .14], c: o.hem || CREAM }] }); },
  combs(k, S, p, o) { k.add(decal(S, .5, S.vy(.88), pad(.11, .08, .01), { t: .012, h: .004 }), '#e8e2d4', 'fabric', T0); [RED, '#2a9a8a', '#2a1d1a'].forEach((c, i) => k.add(box(.02, .1, .012, .003), c, 'satin', { x: .065 + i * .03, y: .945, z: .16 - i * .012, rz: -.08 * i, ...chest0 })); void o; },
  tape(k, S, p, o) { k.both((q, s) => q.add(tube([[.02 * s, 1.07, -.12], [.13 * s, 1.05, .02], [.11 * s, .92, .17], [.1 * s, .76, .19]], .013, 10, 4), o.c || '#ffe08a', 'satin', T0)); },
  belt(k, S, p, o) { const W = S.vy(.62); skin(k, S, o.c, 'satin', { na: 20, nv: 2, v0: W - .06, v1: W + .06, h: .012, ...T }); k.add(taper(.09, .3, .02, .06, .02, .005), o.c, 'satin', { x: .1, y: .44, z: .2, rz: .1, bone: B.hips }); },
  stripes(k, S, p, o) { for (const y of [.7, .8, .9]) skin(k, S, o.c, 'satin', { na: 20, nv: 1, v0: S.vy(y) - .022, v1: S.vy(y) + .022, h: .006, ...T0 }); },
  star(k, S, p, o) { k.add(decal(S, o.back ? PI - .001 : 0, S.vy(.86), starPts(.1, .048), { t: .008, h: .004, da: .3 }), o.c || GOLD, 'satin', T0); },
  tie(k, S, p, o) { k.add(decal(S, 0, S.vy(.98), pad(.055, .05, .014), { t: .02, h: .008 }), o.c, 'cloth', T0); k.add(decal(S, o.loose ? .12 : 0, S.vy(.87), [[-.022, .08], [.022, .08], [.04, -.05], [0, -.1], [-.04, -.05]], { t: .012, h: .008, rot: o.loose ? .2 : 0 }), o.c, 'cloth', T0); },
  bow(k, S, p, o) { k.both((q, s) => q.add(taper(.09, .075, .035, .09, .035, .01), o.c, 'velvet', { x: .05 * s, y: 1.01, z: .16, rz: .1 * s, ...chest0 })); k.add(sphere(.022, 7, 5), o.c, 'velvet', { y: 1.01, z: .175, ...chest0 }); },
  vest(k, S, p, o) { skin(k, S, o.c, o.s || 'cloth', { na: 22, nv: 8, v0: S.vy(.58), v1: S.vy(1.0), h: .014, ...T, zones: [{ a: [-.13, .13], v: [S.vy(.8), 1], c: null }, { a: [.13, .3], v: [S.vy(.9), 1], c: null, both: true }] }); for (const y of [.65, .74]) k.add(decal(S, 0, S.vy(y), ellipse(.017, .017, 8), { t: .008, h: .014 }), GOLD, 'gold', T0); },
  badge(k, S, p, o) { k.add(decal(S, .5, S.vy(.9), pad(.1, .05, .012), { t: .01, h: .016 }), o.c || GOLD, 'gold', T0); },
  armband(k, S, p, o) { k.add(torus(.095, .035, 6, 14), o.c, 'fabric', { x: .235 * (p.bulk || 1), y: .9, rx: H, bone: B.armL, ao: 0 }); },
  chops(k) { for (const s of [0, 1]) k.add(cyl(.009, .006, .26, 5, 0), '#c98a4a', 'wood', { x: .1 + s * .025, y: .93, z: .19, rz: -.12 * s, ...chest0 }); },
  weights(k) { k.at({ x: -.22, y: .5, z: .06 }, () => { k.add(cyl(.05, .06, .1, 10, .01), '#4a4a52', 'metal', { bone: B.hips }); k.add(torus(.025, .008, 5, 10), '#c8a04a', 'metal', { y: .07, bone: B.hips }); }); },
  mega(k) { k.add(cyl(.03, .085, .15, 12, .006), '#e8e2d4', 'satin', { y: .8, z: .25, rx: H - .2, ...T0 }); k.add(torus(.12, .012, 5, 16), INK, 'fabric', { y: 1.02, z: .02, rx: H, ...T0 }); },
  tapes(k, S) { for (const [a, y, r] of [[.3, .84, .5], [-.5, .7, -.4], [2.6, .8, .2]]) k.add(decal(S, a, S.vy(y), pad(.12, .035, .004), { t: .004, rot: r }), '#e0b878', 'satin', T0); },
  fingers(k, S, p) { k.both((q, s) => { for (let i = 0; i < 3; i++) q.add(cyl(.02, .02, .03, 7, 0), '#fff6e2', 'fabric', { x: (.235 * (p.bulk || 1) + .02 - i * .022) * s, y: .5, z: .05, bone: s > 0 ? B.handL : B.handR, ao: 0 }); }); },
  abacus(k, S, p) { k.at({ x: .3 * (p.bulk || 1), y: .78, z: 0, rz: .1 }, () => { k.add(box(.05, .16, .34, .006), '#7a4a2c', 'wood', chest0); for (let i = 0; i < 5; i++) for (const y of [-.035, .02, .045]) k.add(sphere(.017, 5, 4), RED, 'gloss', { x: .028, y, z: -.12 + i * .06, ...chest0 }); }); },
  bag(k, S, p, o) { k.at({ y: .8, z: -.27 }, () => { k.add(soft(.32, .36, .16, .05, 2), o.c, 'fabric', { bone: B.bag }); k.add(soft(.24, .15, .06, .025, 2), o.c, 'fabric', { y: -.07, z: -.09, k: .86, bone: B.bag }); }); k.both((q, s) => q.add(tube([[.12 * s, .98, -.17], [.14 * s, 1.07, 0], [.15 * s, .92, .17], [.17 * s, .72, .1]], .02, 9, 4), o.c, 'fabric', { ...T, k: .8 })); },
  baby(k) { k.at({ x: .02, y: .86, z: .26 }, () => { k.add(capsule(.11, .16, 3, 10), '#fff1c8', 'fabric', { rz: .9, ...T }); k.add(sphere(.1, 10, 8), '#f6caa4', 'vinyl', { x: .13, y: .1, ...T }); k.add(sphere(.045, 7, 5), '#5a3220', 'fur', { x: .16, y: .18, ...T0 }); }); },
  pearls(k) { for (let i = 0; i < 7; i++) { const a = -1.05 + i * .35; k.add(sphere(.018, 6, 5), '#fffaf0', 'gloss', { x: Math.sin(a) * .13, y: 1.05 - Math.cos(a) * .022, z: Math.cos(a) * .14, ...chest0 }); } },
};

/** 裙子、长衫下摆：从腰上罩下来，跟着胯骨动 */
const skirt = (k, p, o) => { const { y0 = .2, r = .25, waist = .205, folds = .04 } = o, b = p.bulk || 1, L = new Loft([[y0, r * .93 * b, r * .86], [y0 + .012, r * b, r * .93], [y0 + .12, r * .97 * b, r * .9], [.45, r * .9 * b, r * .8], [.56, waist * b, waist * .82], [.64, waist * .95 * b, waist * .78]], (a, v) => 1 + folds * (1 - v) * Math.sin(a * 9)); skin(k, L, o.c, o.s || 'cloth', { na: 28, nv: 5, bone: B.hips, zones: o.hem ? [{ v: [0, L.vy(y0 + .05)], c: o.hem }] : [] }); };

/** 拼一个人：p 是 looks.js 里的一行（已经把“三级换的小东西”并进来） */
export function person(k, p) {
  const G = sewn(p); if (G) p = G.row; // 有定稿的：头和衣服用模型，身子胳膊腿照旧
  const sk = p.skin, bulk = p.bulk || 1, top = p.top || {}, S = torsoSurf({ bulk, w: top.w || .44, belly: p.belly ?? .04 }), L = p.legs || {};
  legs(k, { pants: L.c || '#3b4a58', surf: 'cloth', flare: L.flare ?? .12, r: L.r || .085, bulk, shorts: L.shorts ? L.c : null, ...(L.shorts ? { pants: L.shorts === 'bare' ? sk : L.shorts } : {}), skinCol: sk, shoeOpt: L.boots ? { col: L.shoe, sole: L.shoe, trim: L.shoe, toe: L.shoe } : { col: L.shoe || '#4a3028', sole: INK, trim: INK, dress: L.dress ?? true } });
  if (L.boots) k.both((q, s) => q.add(cyl(.098, .108, .2, 12, .01), L.shoe, 'gloss', { x: .115 * s, y: .2, bone: s > 0 ? B.shinL : B.shinR }));
  if (p.skirt) skirt(k, p, p.skirt);
  if (!G?.bare) skin(k, S, top.c || CREAM, top.s || 'fabric', { na: 22, nv: 10, ...T, zones: top.hem ? [{ v: [0, S.vy(.62)], c: top.hem }] : [] });
  const sleeve = top.sleeve === undefined ? top.c : top.sleeve, bare = sleeve === null || top.short; arms(k, G?.arm ? G.arm : bare ? { sleeve: sk, surf: 'vinyl', glove: p.glove || sk, gloveSurf: 'vinyl', bulk, short: sleeve === null ? null : sleeve || top.c, shape: SHORT, handSize: p.hands || 1 } : { sleeve: sleeve || top.c, surf: top.s || 'fabric', glove: p.glove || sk, gloveSurf: p.glove ? 'fabric' : 'vinyl', cuff: top.cuff || null, bulk, handSize: p.hands || 1, r: .076 });
  if (G && !G.only) return G.put(k, S);
  if (top.collar !== null) collar(k, top.collar || top.c, { r: .112, t: .034, y: 1.056 });
  for (const [id, o] of p.wear || []) { if (!WEAR[id]) throw new Error('没有这件：' + id); WEAR[id](k, S, p, o || {}); }
  if (G) { G.put(k, S); k.at({ y: HY * -.12, s: 1.12 }, () => { for (const [id, c, o] of p.hat || []) HAT[id](k, c, o || {}); }); return; } // 只有头是定稿的（穿制服的老秦）：定稿的头大一圈，帽子跟着放大
  const F = p.face || {}, M = humanHead(k, sk, { jaw: p.jaw ?? .12, rosy: F.rosy || null }), hc = p.hair?.c || '#2f1f1a';
  eyes(k, M, { a: .34, el: .04, rx: F.eye || .043, ry: (F.eye || .043) * 1.24, white: '#fffdf6', iris: F.iris || '#4a2f22', dome: .012, pupil: .7, lid: F.lid || null }); brush(k, M, .36, .33, .1, F.brow || .024, F.tilt ?? .06, F.bc || hc, { surf: 'fur', t: .009 });
  mouth(k, M, [[-.16, -.42], [0, -.49], [.16, -.42]], '#7a3324', .0068, .002); // 平时一道笑；说话时嘴贴在 MOUTH 骨上一张一合
  k.add(decal(M, 0, Ball.el(-.45), ellipse(.05, .042, 12), { t: .004, h: .004 }), '#5a1a18', 'satin', { bone: MOUTH, ao: 0 }); k.add(decal(M, 0, Ball.el(-.52), ellipse(.028, .014, 8), { t: .003, h: .009 }), '#e8705a', 'satin', { bone: MOUTH, ao: 0 });
  const big = p.hair?.k === 'curl' && hatted(k, 'curl', hc, p.hat?.some(([x]) => x !== 'flower')); if (big) cap(k, M, hc, .24, .74); else HAIR[p.hair?.k || 'short'](k, M, hc, p.hair || {}); for (const [id, c] of F.on || []) FACE[id](k, M, c || hc); for (const [id, c, o] of p.hat || []) if (!hatted(k, id, c)) HAT[id](k, c, big ? { ...o, out: 1.32 } : o || {});
}
