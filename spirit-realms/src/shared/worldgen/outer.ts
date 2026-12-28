/** 八界外圈的样貌：岸线、山群与地貌名胜、构件。山都坐在岛的中段，彼此隔开，留出几条宽阔的通道，从出生点望出去看得见天 */
import { TAU, clamp, hash2, hyp, lerp, smooth } from '../math';
import { arch, scatter } from './decor';
import { VOID_Y, type Pad, type RoadOpts, type Steps } from './field';
import type { Isle } from './isle';
import { fbm, ridge, vnoise } from './noise';
import { nearby } from './styles';

export interface Outer {
  /** 定岸线（先于地基）；群岛两界在此添岛 */ shore(I: Isle): void;
  /** 塑山、挖湖、切崖 */ shape(I: Isle): Steps;
  /** 渡海的桥（先于落点与道路） */ cross?(I: Isle): Steps;
  /** 构件 */ dress(I: Isle): void;
  /** 外圈地基另有算法（缺省沿用旧图的噪声往外延伸） */ raw?(I: Isle): (x: number, z: number) => number;
  road?: RoadOpts; /** 旧图深水处允许堆堤修路（沧溟、太初） */ wade?: boolean; /** 边沿已由地基处理，不再起唇 */ bare?: boolean; chests: number;
}
const inward = (x: number, z: number) => Math.atan2(-x, -z);

// ───────── 岸线 ─────────
/** 岬角三四处（首个留给断崖）、海湾两三处、细缺口几道；ring=离旧图边多远，mean=理想半径（k 越大越圆），keep=旧图外至少留多宽 */
function coastline(I: Isle, ring = 158, mean = 398, k = 0.5, keep = 66) {
  const r = I.rng, t = r.next() * TAU, n = r.int(3, 4), bumps: [number, number, number][] = []; for (let i = 0; i < n; i++) { const a = t + i * TAU / n + r.range(-0.3, 0.3); I.capes.push(a); bumps.push([a, r.range(24, 42), r.range(0.11, 0.18)]); }
  for (let i = 0, m = r.int(2, 3); i < m; i++) bumps.push([t + (i + 0.5) * TAU / n + r.range(-0.16, 0.16), -r.range(48, 80), r.range(0.09, 0.15)]);
  for (let i = 0; i < 5; i++) { const a = r.next() * TAU; if (I.capes.every(c => Math.cos(a - c) < 0.94)) bumps.push([a, -r.range(18, 36), r.range(0.018, 0.034)]); }
  I.polar(a => lerp(I.lockAt(a) + ring, mean, k), a => I.lockAt(a) + keep, bumps);
}

// ───────── 地貌 ─────────
/** 山：主峰带两座侧峰，朝岛心的一面坡缓好登，峰顶削成平台 */
function* mountain(I: Isle, id: string, name: string, R: number, H: number, a?: number): Steps {
  const [x, z] = I.spot(R, R + 34, R + 62, 26, a, 0.6, 0.62), r = I.rng, u = inward(x, z) + r.range(-0.9, 0.9), b = u + Math.PI / 2 + r.range(-0.5, 0.5), sx = Math.sin(u), sz = Math.cos(u), bx = Math.sin(b), bz = Math.cos(b), s = I.seed + I.places.length * 37;
  const pk = [[x, z, R, H], [x + bx * R * 0.62, z + bz * R * 0.62, R * 0.62, H * r.range(0.5, 0.68)], [x - bx * R * 0.6, z - bz * R * 0.6, R * 0.55, H * r.range(0.34, 0.56)]];
  I.place({ id, name, x, z, r: R, kind: 'peak', top: [x, z], foot: R * 0.92 });
  yield* I.raise(x, z, R * 1.7, (h, px, pz) => {
    let v = 0, rg = -1; for (let i = 0; i < 3; i++) { const p = pk[i], dx = px - p[0], dz = pz - p[1], d = hyp(dx, dz), c = (dx * sx + dz * sz) / (d || 1), k = 1 - d / (p[2] * (1 + 0.7 * (c > 0 ? c * c : 0))); if (k <= 0) continue; if (rg < 0) rg = ridge(px / 42, pz / 42, s, 3); let m = p[3] * smooth(0, 1, k) * (0.68 + 0.56 * rg); if (!i && d < 18) m = lerp(m, p[3] * 0.96, smooth(18, 10, d)); if (m > v) v = m; }
    return h + v;
  }, { lead: 34 });
}
/** 台地：陡壁平顶，tiers=[半径,高度] 由外到内，一条直坡道通顶 */
function* mesa(I: Isle, id: string, name: string, tiers: [number, number][], o: { square?: boolean; a?: number; at?: [number, number]; kind?: string } = {}): Steps {
  const R = tiers[0][0], [Rt, H] = tiers[tiers.length - 1], L = H / 0.34, [x, z] = o.at ?? I.spot(R + 8, R + 16, R + 56, 20, o.a, 0.7), s = I.seed + I.places.length * 41, b0 = I.g.mean(x, z, R); let a = inward(x, z); if (o.square) a = Math.round(a / (Math.PI / 2)) * Math.PI / 2; const sx = Math.sin(a), sz = Math.cos(a);
  I.place({ id, name, x, z, r: R, kind: o.kind ?? 'mesa', top: [x, z], foot: R + 4 });
  yield* I.raise(x, z, Math.max(R * 1.4 + 8, Rt + L + 8), (h, px, pz) => {
    const dx = px - x, dz = pz - z, e = o.square ? Math.max(Math.abs(dx), Math.abs(dz)) : hyp(dx, dz) + (fbm(px / 15, pz / 15, s, 2) - 0.5) * 13, u = dx * sx + dz * sz, v = Math.abs(dx * sz - dz * sx); let y = lerp(h, b0, smooth(R + 5, R - 5, e) * 0.85), q = 0;
    for (const [r, t] of tiers) q = lerp(q, t, smooth(r + 1.5, r - 1.5, e)); y += q; if (u > Rt - 6 && v < 9) y = lerp(y, lerp(b0 + H, h, clamp((u - Rt) / L, 0, 1)), smooth(8.5, 4.6, v) * smooth(Rt - 6, Rt, u)); return y;
  });
}
/** 断崖：从岛内缓缓抬起、直抵岛缘的长岬，尽头垂直落入云海 */
function* bluff(I: Isle, id: string, name: string, a: number, w: number, H: number, L: number): Steps {
  const dx = Math.sin(a), dz = Math.cos(a); let R = I.reach(a); while (R > 260 && (I.sea.at(dx * (R - 20), dz * (R - 20)) < 14 || I.coast(dx * (R - 32), dz * (R - 32)) < 12)) R--; const m = R - L * 0.46, s = I.seed + 53, t0 = R - 20; I.place({ id, name, x: Math.round(dx * m), z: Math.round(dz * m), r: L * 0.4, kind: 'cliff', top: [Math.round(dx * t0), Math.round(dz * t0)], foot: L * 0.4 });
  yield* I.raise(dx * m, dz * m, L * 0.62 + w, (h, px, pz) => { const t = px * dx + pz * dz, v = Math.abs(px * dz - pz * dx) + (fbm(px / 14, pz / 14, s, 2) - 0.5) * 13; return h + H * smooth(R - L, R - L * 0.3, t) * smooth(w + 2.6, w - 2.6, v); }, { shore: false });
}
/** 外湖：一道短河往外流，从岛缘坠下 */
function* lake(I: Isle, id: string, name: string, R: number, floor = -3.4): Steps {
  const W = I.W!, [x, z] = I.spot(R * 1.35, R + 30, R + 62, 16), a = Math.atan2(x, z), dx = Math.sin(a), dz = Math.cos(a), s = I.seed + 61, rc = hyp(x, z), end = I.reach(a) + 8, len = end - rc;
  I.place({ id, name, x, z, r: R, kind: 'lake', top: [Math.round(x - dx * R * 1.5), Math.round(z - dz * R * 1.5)], foot: R * 1.5 });
  yield* I.raise(x, z, R * 2.3, (h, px, pz, d) => { const e = d / (R * (0.8 + 0.44 * fbm(px / 26, pz / 26, s, 2))); return lerp(W + floor, lerp(W + 1.5, h, smooth(1, 2.1, e)), smooth(0.6, 1.06, e)); });
  yield* I.raise(x + dx * len / 2, z + dz * len / 2, len / 2 + 26, (h, px, pz) => { const t = px * dx + pz * dz - rc; if (t < 0) return h; const v = Math.abs(px * dz - pz * dx + 6 * Math.sin(t / 15) * smooth(0, 20, t)); return lerp(W - 1.7, lerp(W + 1.3, h, smooth(7, 26, v)), smooth(3.4, 7.6, v)); }, { shore: false });
}
/** 石林：成片的陡立石柱，中间留一块空场 */
function* stones(I: Isle, id: string, name: string, R: number, h0 = 8, cell = 6.8): Steps {
  const [x, z] = I.spot(R, R + 8, R + 50, 14), s = I.seed + 67; I.place({ id, name, x, z, r: R, kind: 'stones', top: [x, z], foot: R });
  yield* I.raise(x, z, R, (h, px, pz, d) => h + (h0 + 9 * vnoise(px / 29, pz / 29, s + 1)) * smooth(0.6, 0.67, vnoise(px / cell, pz / cell, s)) * smooth(R, R * 0.84, d) * smooth(11, 15, d)); I.tint(x, z, R, (_x, _z, _h, sl) => sl > 0.6 ? 'rock' : undefined);
}
/** 林子或原野：不改地形，只定群系；中央留空地 */
function field(I: Isle, id: string, name: string, R: number, biome: 'forest' | 'crystal' | 'sand' | 'snow' | 'rock', open: 'grass' | 'snow' | 'sand' | 'rock', kind = 'grove') {
  const [x, z] = I.spot(R, R + 6, R + 60, 10), s = I.seed + 71; I.place({ id, name, x, z, r: R, kind, top: [x, z], foot: R * 0.6 }); I.tint(x, z, R, (px, pz, _h, sl, d) => sl > 0.7 ? 'rock' : d < 9 ? open : d < R * (0.78 + 0.4 * (fbm(px / 18, pz / 18, s, 2) - 0.3)) ? biome : undefined);
}
/** 常用散件：只落在外圈、离岸够远处 */
const strew = (I: Isle, n: number, r: number, put: (x: number, z: number) => unknown, where?: (x: number, z: number) => boolean) => scatter(I.g, n, r, put, (x, z) => I.out.at(x, z) > r + 5 && I.sea.at(x, z) > r + 4 && (where ? where(x, z) : !I.wet(x, z)));
const inPlace = (I: Isle, id: string, k = 1) => { const p = I.places.find(p => p.id === id)!; return (x: number, z: number) => hyp(x - p.x, z - p.z) < p.r * k; };
/** 岛外漂着的碎石 */
function debris(I: Isle, n = 26) { const r = I.rng; for (let i = 0; i < n; i++) { const a = r.next() * TAU, q = r.range(2.2, 7), d = I.reach(a) + q + r.range(5, 34), y = r.range(-22, 4); I.g.solid('float_rock', Math.sin(a) * d, Math.cos(a) * d, q, q * r.range(0.7, 1.1), y, y + q * 0.9, { decor: true }); } }

export const OUTER: Record<string, Outer> = {
  // 青岚：草原连着三座青山，外湖成瀑，断崖观景
  hills: {
    chests: 6, shore: I => coastline(I),
    *shape(I) {
      yield* bluff(I, 'bluff', '望云崖', I.capes[0], 21, 21, 104); yield* mountain(I, 'peak1', '青鸾岭', 78, 52, I.capes[0] + 2.2); yield* mountain(I, 'peak2', '卧云峰', 68, 42, I.capes[0] - 2); yield* lake(I, 'lake', '落霞湖', 34); yield* mountain(I, 'peak3', '苍屏山', 56, 33);
      yield* stones(I, 'stones', '石笋林', 38); field(I, 'grove', '古木林', 46, 'forest', 'grass');
    },
    dress(I) { const g = I.g, r = I.rng; strew(I, 30, 3, (x, z) => g.stand('boulder', x, z, r.range(1, 2.4), r.range(1, 2.4), r.range(1.2, 3.2))); strew(I, 5, 5, (x, z) => arch(g, x, z, 'pillar_broken')); strew(I, 10, 2, (x, z) => g.stand('spire_rock', x, z, r.range(0.8, 1.5), r.range(0.8, 1.5), r.range(4, 9), { walk: false }), inPlace(I, 'stones')); debris(I); },
  },
  // 熔砂：熄火山口、方山群，熔岩河一路流到岛缘坠下
  dunes: {
    chests: 6, shore: I => coastline(I),
    *shape(I) {
      yield* bluff(I, 'bluff', '孤烟崖', I.capes[0], 18, 18, 92);
      { const R = 72, H = 38, [x, z] = I.spot(R, R + 30, R + 56, 26, I.capes[0] + 2.3, 0.7, 0.66), u = inward(x, z), sx = Math.sin(u), sz = Math.cos(u), s = I.seed + 43, rc = 25, fl = 16; I.place({ id: 'crater', name: '熄焰口', x, z, r: R, kind: 'crater', top: [x, z], foot: R * 0.95 });
        yield* I.raise(x, z, R * 1.6, (h, px, pz) => { const dx = px - x, dz = pz - z, d = hyp(dx, dz) + (vnoise(px / 11, pz / 11, s) - 0.5) * 6, c = (dx * sx + dz * sz) / (d || 1), v = Math.abs(dx * sz - dz * sx), k = 1 - (d - rc) / ((R - rc) * (1 + 0.8 * (c > 0 ? c * c : 0))); let y = d > rc ? H * smooth(0, 1, k) * (0.74 + 0.4 * ridge(px / 34, pz / 34, s, 3)) : lerp(fl, H, smooth(rc - 9, rc, d)); if (c > 0 && d > 8) y = Math.min(y, lerp(y, fl * smooth(0, 0.8, clamp(k, 0, 1)), smooth(12, 6, v))); return h + Math.max(0, y); }); }
      yield* mountain(I, 'peak1', '赤脊山', 72, 45, I.capes[0] - 2.1); const [x, z] = I.spot(52, 58, 96, 14), r = I.rng, s = I.seed + 47, bs = Array.from({ length: 7 }, (_, i) => { const a = i * 2.4 + r.range(-0.3, 0.3), d = 15 + 34 * Math.sqrt(i / 7); return [x + Math.sin(a) * d, z + Math.cos(a) * d, r.range(6, 11), r.range(9, 23)]; });
      I.place({ id: 'buttes', name: '方山群', x, z, r: 52, kind: 'buttes', top: [x, z], foot: 50 }); yield* I.raise(x, z, 66, (h, px, pz, d) => { if (d < 7) return h; let y = 0; const n = (vnoise(px / 6, pz / 6, s) - 0.5) * 4; for (const [bx, bz, br, bh] of bs) { const e = hyp(px - bx, pz - bz) + n; if (e < br + 3) y = Math.max(y, bh * (0.7 * smooth(br + 2.2, br - 0.6, e) + 0.3 * smooth(br * 0.62 + 1.2, br * 0.62 - 1.2, e))); } return h + y; });
      yield* mesa(I, 'mesa', '烽火台地', [[34, 7], [22, 14]]);
    },
    dress(I) { const g = I.g, r = I.rng; strew(I, 30, 3, (x, z) => g.stand('spire_rock', x, z, r.range(0.8, 2), r.range(0.8, 2), r.range(3, 9))); strew(I, 7, 7, (x, z) => arch(g, x, z, 'arch_leg', r.range(5, 8))); strew(I, 3, 8, (x, z) => { for (let i = 0; i < 5; i++) for (const q of [-2.4, 2.4]) g.stand('rib', x - 6 + i * 3, z + q, 0.3, 0.3, 3.6 - Math.abs(i - 2) * 0.5); g.stand('skull', x + 9, z, 1.6, 1.4, 2, { decor: true }); }); debris(I); },
  },
  // 霜穹：两座雪峰、伸出岛外的冰川舌、冰棱林、悬在岛缘的冻湖
  glacier: {
    chests: 6, shore: I => coastline(I),
    *shape(I) {
      const a = I.capes[0], R = I.reach(a), dx = Math.sin(a), dz = Math.cos(a); yield* bluff(I, 'bluff', '断冰崖', a, 24, 19, 112); I.tint(dx * (R - 45), dz * (R - 45), 78, (_x, _z, h, sl) => sl > 0.62 && h > 6 ? 'crystal' : undefined);
      yield* mountain(I, 'peak1', '玉龙雪峰', 80, 58, a + 2.2); yield* mountain(I, 'peak2', '寒鸦岭', 66, 42, a - 2); yield* lake(I, 'lake', '悬镜湖', 32, 0.28); { const p = I.places[I.places.length - 1]; I.tint(p.x, p.z, p.r * 1.5, (_x, _z, h) => h < 0.75 ? 'crystal' : undefined); }
      yield* stones(I, 'spires', '冰棱林', 38, 6, 7.6); field(I, 'pines', '雪松原', 44, 'forest', 'snow');
    },
    dress(I) { const g = I.g, r = I.rng, ice = (x: number, z: number) => { const h = r.range(4, 11); g.stand('spire_ice', x, z, h * 0.16, h * 0.16, h, { walk: false }); }; strew(I, 24, 2, ice, inPlace(I, 'spires')); strew(I, 26, 3, ice); strew(I, 16, 3, (x, z) => g.stand('boulder', x, z, r.range(1, 2.4), r.range(1, 2.4), r.range(1.2, 2.8))); strew(I, 4, 6, (x, z) => arch(g, x, z, 'arch_leg', 5)); debris(I); },
  },
  // 沧溟：外海更多的岛、环礁、海柱；整片海在岛缘坠成一圈瀑布
  archipelago: {
    chests: 6, wade: true,
    shore(I) {
      coastline(I, 74, 392, 0.7, 22); const r = I.rng, isl = I.st.isl!, B = I.c.half, names = ['望潮屿', '归帆屿', '鲸背岛', '听涛屿', '珊瑚屿', '白沙屿', '雁回屿', '星螺屿', '沉钟屿', '晚渡屿', '碧螺屿', '鸥栖屿']; let k = 0;
      for (let t = 0; t < 1600 && k < 12; t++) { const q = k < 4 ? r.range(40, 47) : r.range(24, 36), a = r.next() * TAU, R = I.reach(a) - q - r.range(10, 34), x = Math.sin(a) * R, z = Math.cos(a) * R; if (Math.max(Math.abs(x), Math.abs(z)) < B + q * 0.72 + 14 || isl.some(o => hyp(o.x - x, o.z - z) < o.r + q + 12)) continue; isl.push({ x, z, r: q, h: r.range(0.7, 1.5) }); I.place({ id: 'isle' + k, name: names[k], x: Math.round(x), z: Math.round(z), r: q, kind: 'isle', top: k < 6 ? [Math.round(x), Math.round(z)] : undefined, foot: 5 }); k++; }
      (I.g.isles ??= []).push(...I.places.map(p => ({ x: p.x, z: p.z, r: p.r, y: 2 })));
    },
    *shape(I) {
      const r = I.rng, W = I.W!, big = I.places.slice(0, 3);
      // 三座大岛起山：一座火山口、两座青峰
      for (const [i, p] of big.entries()) { const s = I.seed + 81 + i, H = [22, 18, 15][i], u = inward(p.x, p.z), sx = Math.sin(u), sz = Math.cos(u); p.kind = 'peak'; yield* I.raise(p.x, p.z, p.r, (h, px, pz, d) => { if (h < W + 0.8) return h; const c = ((px - p.x) * sx + (pz - p.z) * sz) / (d || 1), k = 1 - d / (p.r * (0.74 + 0.24 * (c > 0 ? c * c : 0))); if (k <= 0) return h; const v = H * smooth(0, 1, k) * (0.7 + 0.5 * ridge(px / 30, pz / 30, s, 3)); return h + (d < 13 ? lerp(v, H * 0.95, smooth(13, 8, d)) : v); }, { shore: false }); }
      // 环礁：一圈白沙围着泻湖，两处缺口
      { const [x, z] = I.spot(38, 46, 64, 6), g0 = r.next() * TAU, rim = [1, 1.3, 1.6, 3.6, 4.1, 4.6, 5.1].map((q): [number, number] => [Math.round(x + Math.sin(g0 + q) * 27), Math.round(z + Math.cos(g0 + q) * 27)]).sort((p, q) => I.sea.at(...q) - I.sea.at(...p)); I.place({ id: 'atoll', name: '月环礁', x, z, r: 38, kind: 'atoll', top: rim[0], foot: 26 }); yield* I.raise(x, z, 44, (h, px, pz, d) => { const a = Math.atan2(px - x, pz - z), gap = Math.max(smooth(0.94, 0.99, Math.cos(a - g0)), smooth(0.95, 0.99, Math.cos(a - g0 - 2.6))), e = Math.abs(d - 28 - (fbm(px / 16, pz / 16, I.seed + 83, 2) - 0.5) * 9), land = W + 1.9 - 0.022 * e * e * (1 + gap * 0.6); return Math.max(d < 28 ? Math.min(h, W - 2.4) : h, land - gap * 2.4); }); }
      // 礁盘：外海成片的浅滩
      for (let i = 0; i < 5; i++) { const [x, z] = I.spot(26, 34, 70, 4); yield* I.raise(x, z, 34, (h, px, pz, d) => Math.max(h, lerp(-4, W - 0.35 - 0.5 * vnoise(px / 5, pz / 5, I.seed + 85 + i), smooth(34, 20, d + (fbm(px / 13, pz / 13, I.seed + 87, 2) - 0.5) * 18)))); }
    },
    dress(I) {
      const g = I.g, r = I.rng; strew(I, 50, 2, (x, z) => g.stand('coral_big', x, z, r.range(0.7, 1.9), r.range(0.7, 1.9), r.range(1, 3.6)), (x, z) => { const h = g.height(x, z); return h < -0.7 && h > -5; }); strew(I, 20, 3, (x, z) => { const q = r.range(1.6, 3.6); g.stand('spire_rock', x, z, q, q * r.range(0.8, 1.1), r.range(7, 17), { walk: false }); }, (x, z) => { const h = g.height(x, z); return h < -0.6 && h > -4; });
      strew(I, 3, 9, (x, z) => { const y = g.height(x, z); g.solid('shipwreck', x, z, 6, 2, y - 0.5, y + 2.6); g.solid('pillar_broken', x - 2, z, 0.25, 0.25, y + 2.6, y + 8, { decor: true }); }, (x, z) => { const h = g.height(x, z); return h > -1.7 && h < 0.6; }); strew(I, 5, 6, (x, z) => arch(g, x, z, 'pillar', 5)); debris(I);
    },
  },
  // 天浮：旧岛群之外再浮起一圈更大的岛，新桥都从旧岛接出去
  skyisles: {
    chests: 6, bare: true,
    shore(I) {
      const r = I.rng, H = I.H, b = I.c.pois.find(p => p.kind === 'boss')!, old = I.st.isl! as SkyIsle[], isl = I.sky = [] as SkyIsle[], names = ['扶摇岛', '长风屿', '星坠屿', '雷泽屿', '云台', '浮玉屿', '鹤归屿', '流霞屿', '听风屿', '悬圃', '摘星台', '云笈屿', '青冥屿', '飞廉屿', '玄鸟屿', '霓裳屿', '栖霞屿'];
      const lair = old.find(o => hyp(o.x - b.x, o.z - b.z) < o.r);   // 界主的场子不当渡口
      for (let k = 0; k < 17; k++) {
        // 每座岛试上几百处，取离中心远、方位空的一处：岛群往四面八方铺开，而不是挤在一团
        const all = [...old, ...isl]; let best: [number, number, number, SkyIsle] | null = null, top = -1e9; for (let t = 0; t < 420; t++) {
          const q = k < 5 ? 49 - k * 1.5 - (t > 250 ? 7 : 0) : r.range(26, 37), P = r.pick(all), a = r.next() * TAU, d = P.r + q + r.range(17, 32), x = P.x + Math.sin(a) * d, z = P.z + Math.cos(a) * d; if (Math.max(Math.abs(x), Math.abs(z)) + q * 1.24 > H - 7 || I.out.at(x, z) < q * 1.24 + 4) continue; let s = Math.min(hyp(x, z), 300) * 0.5, L2 = d * d, hit = false;
          for (const o of all) { if (o === P) continue; const e = hyp(o.x - x, o.z - z), u = clamp(((o.x - P.x) * (x - P.x) + (o.z - P.z) * (z - P.z)) / L2, 0, 1); if (e < o.r + q + 11 || hyp(P.x + (x - P.x) * u - o.x, P.z + (z - P.z) * u - o.z) < o.r * 1.2 + 4) { hit = true; break; } if (e < 170) s -= (170 - e) * 0.32; } if (hit) continue; s += q - 34 * (P.dep ?? 0) - (P === lair ? 120 : 0); if (s > top) { top = s; best = [x, z, q, P]; }
        }
        if (!best) continue; const [x, z, q, P] = best, n = isl.length, gap = hyp(x - P.x, z - P.z) - P.r - q; isl.push({ x, z, r: q, y: clamp(P.y + r.range(-0.26, 0.3) * gap, -14, 38), par: P, dep: (P.dep ?? 0) + 1 }); I.place({ id: 'isle' + n, name: names[n], x: Math.round(x), z: Math.round(z), r: q, kind: 'isle', top: n < 6 ? [Math.round(x), Math.round(z)] : undefined, foot: 6 });
      }
      (I.g.isles ??= []).push(...isl.map(({ x, z, r, y }) => ({ x, z, r, y }))); I.reach = () => H * 0.94;
    },
    raw(I) {
      const s = I.seed + 903, amp = I.def.terrain.amp, by = nearby(I.sky, 1.32, I.H); return (x, z) => { for (const i of by(x, z)) { const dx = x - i.x, dz = z - i.z; if (Math.abs(dx) > i.r * 1.32 || Math.abs(dz) > i.r * 1.32) continue; const d = hyp(dx, dz), m = i.r * (1 + (fbm(x / 21, z / 21, s, 3) - 0.5) * 0.62) - d; if (m <= 0) continue; return i.y + amp * (fbm(x / 34, z / 34, s + i.r, 3) - 0.45) * smooth(0, 14, m) - 0.8 * (1 - smooth(0, 5, m)); } return VOID_Y; };
    },
    *shape(I) {
      const isl = I.sky, big = isl.slice(0, 5);
      // 大岛各有地貌：孤峰、台地、双丘……
      for (const [k, p] of big.entries()) { const H = [27, 16, 21, 13, 18][k], u = Math.atan2((p.par?.x ?? 0) - p.x, (p.par?.z ?? 0) - p.z), sx = Math.sin(u), sz = Math.cos(u), s = I.seed + 91 + k, mesa = k % 2 === 1; I.places[k].kind = 'peak'; yield* I.raise(p.x, p.z, p.r, (h, px, pz, d) => { const c = ((px - p.x) * sx + (pz - p.z) * sz) / (d || 1), q = 1 - d / (p.r * (0.7 + 0.26 * (c > 0 ? c * c : 0))); if (q <= 0) return h; const v = H * (mesa ? smooth(0.12, 0.5, q) : smooth(0, 1, q)) * (0.76 + 0.4 * ridge(px / 28, pz / 28, s, 3)); return h + (d < 13 ? lerp(v, H * 0.95, smooth(13, 8, d)) : v); }, { shore: false }); }
      for (const p of isl) if (p.par) yield* span(I, p.par, p); let extra = 0;   // 另加几座连桥，成环路
      for (let i = 0; i < isl.length && extra < 7; i++) for (let j = i + 1; j < isl.length && extra < 7; j++) { const a = isl[i], b = isl[j], q = hyp(a.x - b.x, a.z - b.z) - a.r - b.r; if (a.par !== b && b.par !== a && q < 58 && Math.abs(a.y - b.y) < q * 0.3 && ![...isl, ...I.st.isl!].some(o => o !== a && o !== b && hyp((a.x + b.x) / 2 - o.x, (a.z + b.z) / 2 - o.z) < o.r + 8)) { yield* span(I, a, b); extra++; } }
    },
    dress(I) {
      const g = I.g, r = I.rng; strew(I, 22, 2.5, (x, z) => g.stand('pillar_broken', x, z, 0.6, 0.6, r.range(2, 5))); strew(I, 9, 6, (x, z) => arch(g, x, z, 'pillar', 5)); strew(I, 10, 3, (x, z) => g.stand('boulder', x, z, r.range(1, 2), r.range(1, 2), r.range(1.2, 2.6)));
      for (let i = 0; i < 44; i++) { const a = r.next() * TAU, d = r.range(I.c.half, I.H * 1.1), x = Math.sin(a) * d, z = Math.cos(a) * d, q = r.range(1.5, 6); if (I.out.at(x, z) < 8 || I.isleAt(x, z, q + 6)) continue; const y = r.range(-18, 32); g.solid('float_rock', x, z, q, q, y, y + q * 0.9, { decor: true }); }
    },
  },
  // 幽冥：两道裂谷一直裂到岛缘，冥河在四处坠下；万冢台、望乡崖、无明山
  chasm: {
    chests: 6, shore: I => coastline(I),
    *shape(I) {
      yield* bluff(I, 'bluff', '望乡崖', I.capes[0], 17, 20, 96); yield* mountain(I, 'peak1', '无明山', 74, 50, I.capes[0] + 2.1); yield* mesa(I, 'tombs', '万冢台', [[36, 4.5], [26, 9], [16, 13.5]], { square: true, a: I.capes[0] - 1.8, kind: 'tombs' }); yield* mountain(I, 'peak2', '鬼脊岭', 60, 38); yield* stones(I, 'stones', '枯骨石林', 34, 7); field(I, 'grove', '引魂林', 42, 'forest', 'grass');
    },
    dress(I) {
      const g = I.g, r = I.rng, t = I.places.find(p => p.id === 'tombs')!; for (let i = 0; i < 26; i++) { const e = i % 2 ? 31 : 21, a = i / 26 * TAU, k = e / Math.max(Math.abs(Math.sin(a)), Math.abs(Math.cos(a))), x = Math.round(t.x + Math.sin(a) * k), z = Math.round(t.z + Math.cos(a) * k); if (I.out.at(x, z) > 6 && g.free(x, z, 1.2, 0) && g.rough(x, z, 1.4) < 1) g.stand(i % 5 === 0 ? 'statue' : 'coffin_slab', x, z, i % 5 === 0 ? 0.7 : 1.1, i % 5 === 0 ? 0.7 : 0.6, i % 5 === 0 ? 3.4 : 0.8, { walk: i % 5 !== 0 }); }
      strew(I, 30, 2.5, (x, z) => { const h = r.range(3, 8); g.stand('spire_rock', x, z, h * 0.16, h * 0.16, h, { walk: false }); }); strew(I, 9, 6, (x, z) => { for (let i = 0; i < 4; i++) g.stand(r.chance(0.5) ? 'pillar_broken' : 'ruin_block', x + r.range(-4, 4), z + r.range(-4, 4), 0.5, 0.5, r.range(0.8, 3.4)); }); strew(I, 6, 6, (x, z) => arch(g, x, z, 'arch_leg', 6)); debris(I);
    },
  },
  // 机巧：街区一直铺到岛缘，外沿的街区断裂错落、缺了好些块；两座阶梯高塔基、一口巨轮坑
  terraces: {
    chests: 6,
    shore(I) {
      coastline(I, 150, 396); const B = 24, N = 36, o = N / 2, R = I.reach, on = new Uint8Array(N * N), s = I.seed + 911, q: number[] = [];
      for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const x = (i - o + 0.5) * B, z = (j - o + 0.5) * B, m = R(Math.atan2(x, z)) - hyp(x, z), u = Math.max(Math.abs(x), Math.abs(z)); if (u < I.H - 14 && (I.out.at(x, z) < 40 || m > 34 || (m > 0 && hash2(i, j, s) > 0.24))) on[j * N + i] = 1; }
      const c = o * N + o; on[c] = 2; q.push(c); for (let k = 0; k < q.length; k++) for (const d of [1, -1, N, -N]) { const n = q[k] + d; if (on[n] === 1) { on[n] = 2; q.push(n); } }   // 只留与主岛相连的
      const has = (i: number, j: number) => i >= 0 && j >= 0 && i < N && j < N && on[j * N + i] === 2;
      I.coast = (x, z) => { const u = x / B + o, v = z / B + o, i = Math.floor(u), j = Math.floor(v), w = (vnoise(x / 4, z / 4, s) - 0.5) * 2.4; if (!has(i, j)) return -1; const l = (u - i) * B, t = (v - j) * B, r = B - l, b = B - t; let d = 99; if (!has(i - 1, j)) d = Math.min(d, l); if (!has(i + 1, j)) d = Math.min(d, r); if (!has(i, j - 1)) d = Math.min(d, t); if (!has(i, j + 1)) d = Math.min(d, b); if (!has(i - 1, j - 1)) d = Math.min(d, hyp(l, t)); if (!has(i + 1, j - 1)) d = Math.min(d, hyp(r, t)); if (!has(i - 1, j + 1)) d = Math.min(d, hyp(l, b)); if (!has(i + 1, j + 1)) d = Math.min(d, hyp(r, b)); return d - 1.6 - w; };
    },
    *shape(I) {
      // 外沿街区断裂：每块各自抬升或沉降，街道斜接
      const P = I.def.terrain.scale, s = I.seed + 913, H = I.H, tab = new Map<number, number>(), off = (i: number, j: number) => { const q = i * 64 + j; let v = tab.get(q); if (v === undefined) tab.set(q, v = lift(i, j)); return v; }, lift = (i: number, j: number) => { const x = i * P, z = j * P, m = I.reach(Math.atan2(x, z)) - hyp(x, z); return I.out.at(x, z) < 46 ? 0 : (hash2(i, j, s) - 0.42) * 11 * smooth(110, 40, m); }, ax = (u: number): [number, number] => { const q = u / P, i = Math.floor(q), f = q - i; return [i, smooth(0.36, 0.64, f)]; };
      yield* I.raise(0, 0, H * 1.42, (h, x, z) => { if (I.out.at(x, z) < 12) return h; const [i, a] = ax(x), [j, b] = ax(z); return h + lerp(lerp(off(i, j), off(i + 1, j), a), lerp(off(i, j + 1), off(i + 1, j + 1), a), b); }, { shore: false });
      const snap = (a: number, r: number): [number, number] => { const [x, z] = I.spot(r, r + 12, r + 60, 20, a, 0.8); let b: [number, number] = [x, z], d = 1e9; for (let i = -9; i <= 9; i++) for (let j = -9; j <= 9; j++) { const u = i * P, v = j * P, e = hyp(u - x, v - z) - Math.min(0, I.out.at(u, v) - r - 6) * 4 - Math.min(0, I.sea.at(u, v) - r - 4) * 4 - Math.min(0, I.clr.at(u, v) - r * 0.8) * 2; if (e < d) { d = e; b = [u, v]; } } return b; }, a = I.capes[0];
      yield* mesa(I, 'tower1', '千机塔基', [[40, 5], [30, 10.5], [20, 16], [11, 21]], { square: true, at: snap(a + 1.9, 42), kind: 'tower' }); yield* mesa(I, 'tower2', '铸铜台', [[36, 5.5], [24, 11], [13, 16.5]], { square: true, at: snap(a - 1.9, 38), kind: 'tower' });
      { const [x, z] = snap(a + 0.2, 34), b0 = I.g.mean(x, z, 20); I.place({ id: 'pit', name: '巨轮坑', x, z, r: 36, kind: 'pit', foot: 36 }); yield* I.raise(x, z, 40, (h, px, pz, d) => { const c = Math.abs(px - x) < Math.abs(pz - z) ? Math.abs(px - x) : Math.abs(pz - z), fl = b0 - 9; return lerp(lerp(fl, h, d < 29 ? 0 : smooth(29, 32, d)), lerp(fl, h, smooth(8, 36, d)), smooth(6.5, 4, c)); }); }
      yield* bluff(I, 'bluff', '悬轨台', I.capes[1], 13, 15, 80);
    },
    dress(I) {
      const g = I.g, r = I.rng, P = I.def.terrain.scale, R = P / 2 - 7, pit = I.places.find(p => p.id === 'pit')!, y0 = g.height(pit.x, pit.z); g.solid('gear_big', pit.x, pit.z, 15, 15, y0 + 0.1, y0 + 1.8, { decor: true }); for (const [dx, dz, q] of [[-19, 7, 6], [17, 12, 7], [6, -20, 5.5]]) g.solid('gear_big', pit.x + dx, pit.z + dz, q, q, g.height(pit.x + dx, pit.z + dz) + 0.1, g.height(pit.x + dx, pit.z + dz) + 1.2, { decor: true });
      const N = Math.floor(I.H / P); for (let i = -N; i <= N; i++) for (let j = -N; j <= N; j++) { const cx = i * P, cz = j * P; if (I.out.at(cx, cz) < 18 || I.places.some(p => p.id !== 'bluff' && hyp(p.x - cx, p.z - cz) < p.r + 26)) continue;
        for (const [su, sv] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) { const hx = r.range(2.4, 4.4), hz = r.range(2.4, 4.4), x = cx + su * (R - hx - 1.6), z = cz + sv * (R - hz - 1.6), tall = r.chance(0.3), q = Math.max(hx, hz); if (r.chance(0.3) || I.sea.at(x, z) < q + 5 || I.out.at(x, z) < q + 4 || !g.free(x, z, q + 0.6) || g.rough(x, z, q) > 3.4) continue; g.stand(tall ? 'tower_metal' : 'block_metal', x, z, tall ? hx * 0.6 : hx, tall ? hz * 0.6 : hz, tall ? r.range(11, 21) : r.range(3, 7), { walk: !tall }); } }
      strew(I, 14, 4, (x, z) => { const ax = r.chance(0.5); g.stand('pipe_big', x, z, ax ? 4 : 0.6, ax ? 0.6 : 4, 1.1); }); strew(I, 26, 1.5, (x, z) => g.stand('lantern_post', x, z, 0.16, 0.16, 3.4, { walk: false })); debris(I, 20);
    },
  },
  // 太初：混沌海外三道旋升的环臂，越往臂梢越高，尽头是断崖；海水从臂间的缺口坠下
  primal: {
    chests: 6, wade: true,
    shore(I) { coastline(I, 150, 396); I.turn = [I.rng.chance(0.5) ? 1 : -1, I.rng.next()]; },
    raw(I) {
      const W = I.W!, s = I.seed, [dir, ph] = I.turn; return (x, z) => {
        const u = I.out.at(x, z), v = dir * Math.atan2(x, z) / TAU * 3 + ph + u * 0.0036 + (fbm(x / 70, z / 70, s + 921, 2) - 0.5) * 0.34, p = v - Math.floor(v), k = smooth(0.02, 0.07, p) * (1 - smooth(0.9, 0.945, p)) * smooth(12, 27, u + (fbm(x / 30, z / 30, s + 922, 2) - 0.5) * 16); if (k <= 0) return W - 11;
        return lerp(W - 11, 1.6 + 21 * p ** 1.5 + 6 * fbm(x / 44, z / 44, s + 923, 3) - 2.4, k);
      };
    },
    *shape(I) {
      yield* mountain(I, 'peak1', '天柱峰', 60, 48); yield* bluff(I, 'bluff', '开天崖', I.capes[0], 18, 15, 84); yield* stones(I, 'crystals', '龙脉晶林', 34, 7, 7); { const p = I.places[I.places.length - 1]; I.tint(p.x, p.z, p.r + 8, (_x, _z, _h, sl) => sl > 0.55 ? 'rock' : 'crystal'); }
      field(I, 'grove', '初生林', 40, 'forest', 'grass'); yield* mountain(I, 'peak2', '归墟岭', 52, 34);
    },
    // 旧岸是动不得的绝壁：沿坐标轴架五座石桥，从旧岸的崖顶直通环臂
    *cross(I) {
      const { g, c } = I, W = I.W!, all: { s: number; x: number; z: number; put(): void }[] = [], hw = 2.2;
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { yield; for (let o = -168; o <= 168; o += 6) {
        const P = (t: number, v = 0): [number, number] => dx ? [dx * t, o + v] : [o + v, dz * t], hc = (t: number, v = 0) => c.height(...P(t, v)), hg = (t: number) => g.height(...P(t)); let t0 = Math.round(Math.sqrt(150 * 150 - Math.min(o * o, 148 * 148))); while (t0 < c.half - 8 && hc(t0) > W - 0.8) t0++; if (t0 >= c.half - 8) continue;
        let a = t0; while (a > t0 - 40 && !(hc(a) > W + 1 && Math.abs(hc(a - 3) - hc(a)) < 0.45 && Math.abs(hc(a - 1) - hc(a)) < 0.2)) a--; if (a <= t0 - 40) continue; a -= 1; const ya = hc(a), e = Math.max(...[-2, -1, 1, 2].map(v => Math.abs(hc(a, v) - ya))); if (e > 0.6) continue;
        let b = t0; while (b < t0 + 100 && !(I.out.at(...P(b)) > 7 && hg(b) > W + 0.9 && hg(b + 7) > W + 0.9)) b++; if (b >= t0 + 100 || I.sea.at(...P(b + 5)) < 24) continue; const L = b + 1 - a, mid = P(a + L / 2), yb = Math.max(W + 1.2, clamp(g.mean(...P(b + 5), 4), ya - L * 0.12, ya + L * 0.12));
        let low = true; for (let t = a + 3; t < b - 4 && low; t += 2) low = Math.max(hg(t), g.height(...P(t, 3)), g.height(...P(t, -3))) < lerp(ya, yb, (t - a) / L) - 0.5; if (!low) continue;   // 桥身底下得是空的
        const [x0, z0] = P(a - 3, -hw - 1), [x1, z1] = P(b + 3, hw + 1), lx = Math.min(x0, x1), hx = Math.max(x0, x1), lz = Math.min(z0, z1), hz = Math.max(z0, z1), hit = (x: number, z: number, u: number, v: number) => x + u > lx && x - u < hx && z + v > lz && z - v < hz;
        if (g.pois.some(p => hit(p.x, p.z, p.r + 3, p.r + 3)) || g.solids.some(s => !s.decor && hit(s.x, s.z, s.hx, s.hz))) continue;
        all.push({ s: L + 3 * Math.abs(yb - ya) + 12 * e + I.rng.next() * 8, x: mid[0], z: mid[1], put: () => {
          const n = Math.ceil(L / 2.4), rise = clamp((0.17 * L - Math.abs(yb - ya)) / 4, 0, 2.6), Y = (f: number) => lerp(ya, yb, f) + rise * 4 * f * (1 - f), box = (m: string, t: number, v: number, l: number, w: number, y0: number, y1: number, walk = true) => { const [x, z] = P(t, v); g.solid(m, x, z, dx ? l : w, dx ? w : l, y0, y1, walk ? {} : { walk: false }); };
          for (let i = 0; i < n; i++) { const f = (i + 0.5) / n; box('bridge', a + f * L, 0, L / n / 2, hw, Y(f) - 0.7, Y(f) + 0.04); } const k = Math.ceil(n / 4); for (let i = 0; i < k; i++) { const f0 = i / k, f1 = (i + 1) / k; for (const v of [-1, 1]) box('rail', a + (f0 + f1) / 2 * L, v * (hw - 0.15), L / k / 2, 0.15, Math.min(Y(f0), Y(f1)) - 0.3, Math.max(Y(f0), Y(f1), Y((f0 + f1) / 2)) + 0.85, false); }
          for (const f of [0.18, 0.4, 0.6, 0.82]) { const gy = hg(a + f * L); if (Y(f) - gy > 3) box('pillar', a + f * L, 0, 0.9, 0.9, gy - 1, Y(f) - 0.7, false); } for (const [t, y] of [[a - 1.5, ya], [b + 2.5, yb]]) for (const v of [-1, 1]) box('lantern_post', t, v * (hw + 0.7), 0.16, 0.16, y - 0.6, y + 3.4, false);
          const [ax, az] = P(a - 2), [bx, bz] = P(b + 5), h: Pad = { x: bx, z: bz, r: 5.5, blend: 10, y: yb }; g.links.push({ ax, az, bx, bz, y: ya, by: yb }); I.heads.push(h);
        } });
      } }
      all.sort((p, q) => p.s - q.s); const got: typeof all = []; for (const gap of [150, 105]) for (const p of all) if (got.length < 5 && got.every(q => hyp(p.x - q.x, p.z - q.z) > gap)) { got.push(p); p.put(); } g.applyPads(I.heads, k => I.out.at(k % g.n - I.H, ((k / g.n) | 0) - I.H) > 0); yield;
    },
    dress(I) {
      const g = I.g, r = I.rng, W = I.W!; strew(I, 18, 2.4, (x, z) => { const h = r.range(4, 12); g.stand('spire_crystal', x, z, h * 0.15, h * 0.15, h, { walk: false }); }, inPlace(I, 'crystals')); strew(I, 26, 3, (x, z) => { const h = r.range(3, 10); g.stand('spire_crystal', x, z, h * 0.15, h * 0.15, h, { walk: false }); });
      for (let i = 0; i < 36; i++) { const a = r.next() * TAU, d = r.range(I.c.half, I.reach(a) + 20), x = Math.sin(a) * d, z = Math.cos(a) * d, q = r.range(1.8, 6.5), y = Math.max(W, g.height(x, z)) + r.range(10, 28); if (I.out.at(x, z) < 6 || g.pois.some(p => hyp(p.x - x, p.z - z) < p.r + q + 6)) continue; g.solid('float_rock', x, z, q, q, y, y + q * 1.1, { decor: true }); }
      strew(I, 6, 6, (x, z) => arch(g, x, z, 'pillar', 6)); debris(I);
    },
  },
};
export interface SkyIsle { x: number; z: number; r: number; y: number; par?: SkyIsle; /** 离旧岛群隔几座岛 */ dep?: number }
/** 浮桥：只填虚空，不碰两头的岛面（旧岛一格不动） */
function* span(I: Isle, a: SkyIsle, b: SkyIsle): Steps {
  const g = I.g, L = hyp(b.x - a.x, b.z - a.z), dx = (b.x - a.x) / L, dz = (b.z - a.z) / L, land = (t: number) => g.h[g.idx(a.x + dx * t, a.z + dz * t)] > VOID_Y + 1; let t0 = a.r * 0.5, t1 = L - b.r * 0.5; while (t0 < t1 && land(t0)) t0 += 0.5; while (t1 > t0 && land(t1)) t1 -= 0.5; if (t1 - t0 < 1) return;
  const y0 = g.mean(a.x + dx * (t0 - 2.5), a.z + dz * (t0 - 2.5), 2), y1 = g.mean(b.x - dx * (L - t1 - 2.5), b.z - dz * (L - t1 - 2.5), 2), m = (t0 + t1) / 2; const cells: number[] = [];
  g.around(a.x + dx * m, a.z + dz * m, (t1 - t0) / 2 + 9, (k, _d, px, pz) => { if (g.h[k] > VOID_Y + 1) return; const t = (px - a.x) * dx + (pz - a.z) * dz, f = clamp((t - t0) / (t1 - t0), 0, 1), v = Math.abs((px - a.x) * dz - (pz - a.z) * dx + Math.sin(f * Math.PI) * Math.sin(t / 9) * 1.2); if (t < t0 - 5 || t > t1 + 5 || v > 2.7 + 0.6 * vnoise(t / 4, 5, I.seed)) return; g.h[k] = lerp(y0, y1, f) + Math.sin(f * Math.PI) * 0.9; cells.push(k); }); for (const k of cells) I.deck.add(k); yield;
}
