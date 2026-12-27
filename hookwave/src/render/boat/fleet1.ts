// 船队一：Skiff（Nana 的旧艇，补丁撞色，一只音箱）与 Sunrunner（遮阳顶日光快艇）。坐标：x 右舷，y 自吃水线向上，-z 船头。
import { K, Mesher, bands, hex, mixc, mulc, paint, rect, xf, type V3 } from './geo';
import { C, FB, FM, GL, Kit, MT, PL, PT, RB, type Halo, type Lamp } from './kit';
import { Shell, prof } from './shell';
import { AQUA, CORAL, CREAM, SUN, type Livery, type LiveryBox } from './art';
import { GM } from './geo';

export interface Mover { kind: 'motor' | 'wheel' | 'spin'; k: Mesher; p: V3; /** 手握处（部件坐标） */ grip?: V3; gripL?: V3 }
/** 改装等级 0..5：fan 动力 shen 船体 cang 货舱 tai 甲板；sail 为帆色号，0 不带帆 */
export interface Lv { fan: number; shen: number; cang: number; tai: number }
export interface ShipModel {
  kit: Kit; shell: Shell | null; box: LiveryBox; paint: Livery; movers: Mover[]; helm: { kind: 'tiller' | 'wheel' | 'none'; p: V3 };
  /** 音箱插孔：钓位旁、竿架旁 */ amp: V3; ampRack: V3; rack: { p: V3; d: V3 };
  fix: { gun: V3; tie: V3; lamp: V3 }; /** 贴水行为：foil 高速抬翼、hover 悬浮 */ ride?: 'foil' | 'hover'; /** 风筝帆的系点 */ tow: V3;
}
export type Build = (det: number, lv: Lv) => ShipModel;
export const LIVERY: Record<string, Livery> = {
  skiff: { hull: CORAL, trim: CREAM, a: AQUA, b: SUN, bottom: '#0F6E9C' }, sunrunner: { hull: '#FFF4E2', trim: '#0B6B86', a: CORAL, b: SUN, bottom: '#0E8FB0' },
  roadie: { hull: '#6A3DF2', trim: CREAM, a: '#FF3D6E', b: SUN, bottom: '#141C3E' }, skimmer: { hull: '#13294F', trim: '#D4FF3A', a: '#FF3DA5', b: AQUA, bottom: '#0A1830' },
  mainstage: { hull: '#1A3C8F', trim: CREAM, a: '#FF3D5E', b: SUN, bottom: '#C4243F' }, weightless: { hull: '#EDE6FF', trim: '#7CF0E4', a: '#FF8AD8', b: '#8A7BFF', bottom: '#5A4BD6' },
};
const sway = (m: Mesher, y0: number, k: number) => { m.soft = (_x, y) => [Math.max(0, y - y0) * k, 0, 0]; };

export const skiff: Build = (det, lv) => {
  const k = new Kit('skiff', det), m = k.m, S = new Shell({
    len: 5, rake: 0.42, th: 0.045, nt: k.n(24, 14), beam: prof([[0, 0.05], [0.1, 0.34], [0.26, 0.59], [0.5, 0.74], [0.75, 0.75], [1, 0.68]]), chine: prof([[0, 0.02], [0.1, 0.19], [0.26, 0.4], [0.5, 0.56], [0.75, 0.58], [1, 0.55]]),
    cy: prof([[0, 0.26], [0.12, 0.12], [0.35, 0.01], [1, -0.02]]), sheer: prof([[0, 0.74], [0.2, 0.61], [0.5, 0.52], [1, 0.54]]), keel: prof([[0, 0.12], [0.1, -0.05], [0.3, -0.15], [1, -0.13]]), flare: (t) => 0.05 * Math.pow(1 - t, 2),
  }), B = S.box(), AQ = hex('#22CFC6', 0.8), IN = hex('#BFF3EA', 0.78);
  S.build(m, B, PT(IN, 0.35), { rough: 0.24, floor: 0.08 }); S.deck(m, () => 0.1, 0.3, 0.995, FM(hex('#E9D3A4', 0.8), 0.11), { nt: k.n(8), nx: 2 });
  // 前甲板 = 钓位
  S.deck(m, () => 0.35, 0.02, 0.43, FM(C.cream, 0.095), { nt: k.n(10), nx: 3 }); m.use(PT(AQ, 0.3)); k.go(0, 0.22, S.z(0.43), () => m.rbox(S.xAt(0.43, 0.12, 0.05) * 2, 0.25, 0.035, 0.012)); k.go(0, 0.21, S.z(0.43) + 0.02, () => { m.use(PL(C.ink, 0.6)); m.rbox(0.62, 0.15, 0.012, 0.005); m.use(MT(C.chrome)); k.go(0, 0.02, 0.02, () => m.pill([-0.06, 0, 0], [0.06, 0, 0], 0.009, 6, 2)); });
  S.rail(m, 0.075, 0.05, PT(C.cream, 0.3), { out: -0.008, dy: 0.012 }); S.rail(m, 0.034, 0.05, RB(C.navy, 0.6), { v: 0.9, out: 0.012, stern: false }); // 舷缘压条与胶边
  // 两道座板
  for (const [z, c, st] of [[0.42, C.sun, 'nine'], [1.86, C.pink, 'smile']] as const) { const w = S.xAt(S.tz(z), 0.4, 0.05) * 2; m.use(PT(c, 0.3)); k.go(0, 0.395, z, () => { m.rbox(w, 0.045, 0.34, 0.015); k.go(z > 1 ? -0.3 : 0.44, 0.0245, 0, () => k.sticker(st, 0.1, c), 0.4, -Math.PI / 2); }); for (const s of [-1, 1]) k.go(s * w * 0.33, 0.24, z, () => m.rbox(0.04, 0.28, 0.26, 0.012)); }
  // 音箱：用棘轮带捆在前座板上，朝后对着掌舵的人
  k.go(-0.02, 0.735, 0.44, () => { k.amp(0.58, 0.6, 0.32, { body: hex('#FF7A1F', 0.8), face: hex('#2A2140', 0.9), cone: C.cream, cap: C.coral, sticker: ['cat', 'vinyl'], r: 0.205 }); m.use(FB(C.volt, 0.6)); m.sweep([[-0.302, -0.32, -0.03], [-0.302, 0.306, -0.03], [0.302, 0.306, -0.03], [0.302, -0.32, -0.03]], rect(0.05, 0.007), { up: [0, 0, 1] }); m.use(MT()); k.go(0.16, 0.318, -0.03, () => m.rbox(0.09, 0.022, 0.065, 0.006)); }, 0.1);
  // 灯杆、旗、灯串
  const pole: V3 = [-0.58, 0.5, 2.18]; sway(m, 1.2, 0.02); m.use(PL(C.volt, 0.35, 1)); m.spar([pole, [-0.6, 1.3, 2.22], [-0.61, 2.32, 2.26]], (t) => 0.021 - 0.007 * t, 7); m.soft = null; k.go(-0.61, 2.14, 2.26, () => k.flag(0.66, 0.36, 'tour', C.coral)); k.bulbs([-0.605, 1.86, 2.24], [-0.1, 0.8, -2.36], { n: 12, sag: 0.24, r: 0.04 });
  m.use(MT(C.chrome)); m.tube([[-0.02, 0.66, -2.42], [-0.02, 0.86, -2.44]], 0.014, 6); k.go(0.0, 0.79, -2.46, () => k.par(0.062, [1, 0.94, 0.78], 0.85), Math.PI); // 船头灯，朝前
  // 零碎：冰桶、水桶、救生圈、绳圈、靠球、胶带
  k.go(0.4, 0.1, 1.2, () => k.cooler(0.4, 0.36, 0.3, hex('#1C9BFF', 0.8), C.foam, 'sardine'), 1.35); k.go(0.1, 0.36, -1.8, () => k.coil(0.1, 0.013, 3, C.coral)); k.go(-0.12, 0.35, -1.72, () => k.cleat(0.06), 0.3);
  k.go(-0.36, 0.1, 1.02, () => { const c = C.sun; for (let i = 0; i <= Math.min(4, lv.cang); i++) k.go(Math.sin(i * 2) * 0.012, i * 0.105, Math.cos(i * 3) * 0.012, () => { m.use(PL(i % 2 ? C.pink : c, 0.4, 0.3)); m.lathe([[0.0, 0.006], [0.096, 0.006], [0.128, 0.24], [0.136, 0.24], [0.136, 0.225], [0.102, 0], [0, 0]], k.n(14, 9)); }); });
  k.go(S.xAt(0.72, 0.4) + 0.07, 0.24, 1.1, () => k.fender(0.16, 0.075, C.sun)); k.go(-S.xAt(0.62, 0.4) - 0.07, 0.24, 0.6, () => k.fender(0.16, 0.075, C.aqua));
  k.go(0.58, 0.5, 2.3, () => k.whip(1.25, C.sun, { lean: 0.2 }));
  // 竿架
  const rack: ShipModel['rack'] = { p: [0.55, 0.32, 1.5], d: [0.12, 0.93, 0.36] }; m.use(PL(C.navy, 0.4)); k.go(0.55, 0.5, 1.56, () => { m.with(xf(0, 0, 0, 0.36, 0, -0.12), () => m.lathe([[0.034, -0.17], [0.03, 0.12], [0.044, 0.17], [0.036, 0.17], [0.024, 0.1]], 10)); });
  // 改装
  if (lv.shen) { m.use(MT(C.steel, 0.3)); for (let i = 0; i < Math.min(5, lv.shen + 1); i++) for (const s of [1, -1] as const) { const t = 0.16 + i * 0.17, p = S.side(t, 0.42), q = S.side(t + 0.03, 0.42); k.go(s * (p[0] + 0.008), p[1], p[2], () => m.rbox(0.014, 0.17, 0.26, 0.005), s * Math.atan2(q[0] - p[0], q[2] - p[2])); } if (lv.shen >= 3) S.rail(m, 0.07, 0.09, RB(C.volt, 0.55), { v: 0.72, out: 0.035 }); }
  if (lv.tai) { k.go(0.33, 0.35, -0.42, () => { m.use(MT(C.chrome)); for (const s of [-1, 1]) { m.tube([[s * 0.2, 0, -0.16], [s * 0.2, 0.42, 0.14]], 0.011, 6); m.tube([[s * 0.2, 0, 0.16], [s * 0.2, 0.26, -0.18]], 0.011, 6); m.tube([[s * 0.2, 0.26, 0.05], [s * 0.2, 0.62, 0.24]], 0.011, 6); } m.use(FB(lv.tai >= 4 ? C.pink : C.aqua, 0.7)); m.sweep([[0, 0.27, -0.18], [0, 0.23, 0.03], [0, 0.4, 0.14], [0, 0.62, 0.24]], rect(0.4, 0.014), { up: [0, 1, 0.4] }); }, 0.3); }
  if (lv.tai >= 3) k.go(0.52, 0.5, -0.1, () => { sway(m, 1.2, 0.01); m.use(MT(C.chrome)); m.tube([[0, 0, 0], [0, 1.9, 0]], 0.016, 6); const cs = [C.coral, C.cream]; for (const f of [false, true]) { m.use(paint(K.CLOTH, C.coral, 0.7, 0, 0.8)); let i = 0; m.grid(15, 2, (u, v) => { const a = u * Math.PI * 2, r = v * 0.74; return [Math.cos(a) * r, 1.95 - 0.3 * v * v, Math.sin(a) * r]; }, { us: bands(8), flip: !f, col: () => cs[(Math.floor(i++ / 3) >> 1) % 2] }); } m.soft = null; });
  k.lamp([-0.3, 1.45, 0.9], C.bulb, 6, 1.5, { prio: 1 }); k.lamp([0, 0.85, -2.9], [1, 0.9, 0.7], 7, 1.2);
  // 舷外机：能转，伸缩舵柄正好够到站着的人
  const mk = new Kit('skiffm', det), twin = lv.fan >= 4, cc = lv.fan >= 2 ? C.pink : C.sun; mk.go(0, 0, 0, () => { mk.outboard(lv.fan ? 0.92 + lv.fan * 0.03 : 0.86, cc, { c2: lv.fan ? C.ink : C.foam, tiller: true, sticker: 'cross', leg: 0.6 }); if (lv.fan >= 3) for (const s of [-1, 1]) { mk.m.use(MT(C.chrome, 0.18)); mk.m.tube([[s * 0.13, 0.3, 0.32], [s * 0.2, 0.42, 0.42], [s * 0.21, 0.62, 0.5]], 0.024, 8); } }); mk.m.use(MT(C.steel)); mk.m.tube([[0.0, 0.2, -0.52], [0.12, 0.34, -0.68], [0.2, 0.47, -0.84]], 0.011, 6); mk.m.use(RB(C.coral)); mk.m.pill([0.175, 0.43, -0.79], [0.215, 0.495, -0.87], 0.022, 8);
  const motors: Mover[] = [{ kind: 'motor', k: mk.m, p: [twin ? 0.2 : 0, 0.56, S.z(1) + 0.02], grip: [0.2, 0.47, -0.84] }]; if (twin) { const b = new Kit('skiffm2', det); b.outboard(1.02, C.aqua, { c2: C.ink, sticker: 'aid', leg: 0.6 }); motors.push({ kind: 'motor', k: b.m, p: [-0.26, 0.56, S.z(1) + 0.02] }); }
  return { kit: k, shell: S, box: B, paint: LIVERY.skiff, movers: motors, helm: { kind: 'tiller', p: [-0.04, 0.1, 1.42] }, amp: [0.26, 0.62, 0.24], ampRack: [0.26, 0.62, 0.62], rack, fix: { gun: [0, 0.6, -2.1], tie: [0.74, 0.5, 0.4], lamp: [-0.3, 1.35, 0.5] }, tow: [0, 0.62, -2.2] };
};

export const sunrunner: Build = (det, lv) => {
  const k = new Kit('sun', det), m = k.m, S = new Shell({
    len: 8, rake: 0.85, th: 0.07, nt: k.n(28, 16), beam: prof([[0, 0.06], [0.08, 0.42], [0.22, 0.84], [0.45, 1.08], [0.75, 1.1], [1, 1.0]]), chine: prof([[0, 0.02], [0.08, 0.18], [0.22, 0.5], [0.45, 0.8], [0.75, 0.87], [1, 0.84]]),
    cy: prof([[0, 0.5], [0.12, 0.26], [0.35, 0.06], [1, -0.02]]), sheer: prof([[0, 1.3], [0.2, 1.14], [0.5, 1.0], [0.8, 0.92], [1, 0.92]]), keel: prof([[0, 0.2], [0.1, -0.06], [0.3, -0.24], [1, -0.22]]), flare: (t) => 0.14 * Math.pow(1 - t, 1.6), stern: 0.1,
  }), B = S.box(), W = C.foam, TL = hex('#0B7F9C', 0.8);
  S.build(m, B, PT(W, 0.25), { rough: 0.1, floor: 0.4 }); S.deck(m, () => 0.4, 0.46, 0.995, FM(hex('#DDB98A', 0.8), 0.075), { nt: k.n(8), nx: 3 }); S.deck(m, () => 0.55, 0.05, 0.47, FM(hex('#DDB98A', 0.8), 0.075), { nt: k.n(12), nx: 3 });
  m.use(PT(W, 0.2)); k.go(0, 0.47, S.z(0.47), () => m.rbox(1.94, 0.17, 0.03, 0.01)); S.rail(m, 0.15, 0.055, PT(W, 0.12), { out: -0.05, dy: 0.012 }); S.rail(m, 0.05, 0.075, RB(TL, 0.5), { v: 0.955, out: 0.02 }); S.deck(m, (t) => S.s.sheer(t) - 0.005, 0.0, 0.1, PT(W, 0.15), { nt: 6, nx: 4, inset: 0.03 });
  // 船头 U 形软座
  for (const s of [-1, 1]) for (let i = 0; i < 4; i++) { const t = 0.17 + i * 0.07, t1 = t + 0.066, a = S.xAt(t, 0.56, 0.1), b = S.xAt(t1, 0.56, 0.1); k.go((s * (a + b)) / 2 - s * 0.17, 0.72, (S.z(t) + S.z(t1)) / 2, () => k.pad(0.36, 0.12, 0.5, i % 2 ? C.coral : hex('#FF8A6B', 0.85)), s * Math.atan2(b - a, S.z(t1) - S.z(t))); m.use(PT(W, 0.25)); k.go((s * (a + b)) / 2 - s * 0.17, 0.6, (S.z(t) + S.z(t1)) / 2, () => m.rbox(0.3, 0.13, 0.55, 0.02), s * Math.atan2(b - a, S.z(t1) - S.z(t))); }
  k.railing(S.line(1, -0.05, 0.03, 0.015, 0.32, 8), 0.24, { posts: 4 }); m.both(() => { m.use(MT(C.chrome, 0.2)); }); k.go(0, 0, 0, () => k.railing(S.line(1, -0.05, 0.03, 0.015, 0.32, 8).map((p): V3 => [-p[0], p[1], p[2]]), 0.24, { posts: 4 }));
  // 中控台：前脸就是一只音箱
  k.go(0, 0, 0.42, () => {
    m.use(PT(TL, 0.14)); k.go(0, 0.86, 0, () => m.rbox(0.86, 0.94, 0.62, 0.07)); m.use(PT(W, 0.15)); k.go(0, 1.36, -0.02, () => m.rbox(0.92, 0.1, 0.7, 0.04)); k.go(0, 1.4, -0.22, () => k.screen(0.46, 0.42, 0.3, 0.14, { frame: C.foam }));
    k.go(0, 0.83, -0.315, () => { m.use(PL(C.navy, 0.5)); m.rbox(0.68, 0.7, 0.02, 0.01); for (const s of [-1, 1]) k.go(s * 0.165, -0.12, 0.014, () => k.cone(0.145, C.coral, C.sun)); k.go(0, 0.2, 0.012, () => k.sticker('sun', 0.13, C.navy)); m.use(GL(C.aqua, 0.4, GM.KICK)); m.sweep([[-0.32, -0.33, 0.012], [0.32, -0.33, 0.012], [0.32, 0.33, 0.012], [-0.32, 0.33, 0.012], [-0.32, -0.33, 0.012]], rect(0.012, 0.008), { closed: true, up: [0, 0, 1] }); }, Math.PI);
    k.go(0, 1.2, 0.33, () => { m.use(PL(C.ink, 0.35, 1)); m.rbox(0.74, 0.3, 0.03, 0.02); m.use(paint(K.SCREEN, [0.02, 0.02, 0.02], 0.2, 0, 0.55)); k.go(-0.18, 0.02, 0.018, () => m.grid(1, 1, (u, v) => [(u - 0.5) * 0.3, (v - 0.5) * 0.2, 0], { uv: (u, v) => [u, v] })); m.use(MT(C.chrome, 0.2)); for (let i = 0; i < 3; i++) k.go(0.08 + i * 0.1, 0.07, 0.02, () => m.with(xf(0, 0, 0, Math.PI / 2), () => m.lathe([[0.036, 0], [0.036, 0.01], [0.03, 0.012]], 10))); }, 0, -0.35);
  });
  k.go(0, 0.4, 2.0, () => { m.use(PT(W, 0.2)); k.go(0, 0.27, 0, () => m.rbox(0.9, 0.5, 0.42, 0.06)); k.go(0, 0.6, 0, () => k.pad(0.94, 0.14, 0.5, C.sun)); k.go(0, 0.88, 0.2, () => k.pad(0.94, 0.42, 0.12, C.sun), 0, 0.15); }); // 倚靠座
  // 遮阳顶：四柱、弧顶、日光板、灯带、背后两只塔式音箱、冲浪板
  const Y = 2.68, z0 = -0.42, z1 = 2.75, hw = 0.98; m.use(MT(C.chrome, 0.2)); for (const s of [-1, 1]) { m.tube([[s * 0.62, 0.4, 0.2], [s * 0.72, 1.5, 0.1], [s * 0.86, Y - 0.05, 0.02]], 0.028, 8); m.tube([[s * 0.72, 0.4, 2.2], [s * 0.78, 1.5, 2.25], [s * 0.86, Y - 0.05, 2.4]], 0.028, 8); m.tube([[s * 0.72, 1.5, 0.1], [s * 0.78, 1.5, 2.25]], 0.02, 7); }
  const roof = (dy: number, g: number) => (u: number, v: number): V3 => { const q = v * 2 - 1, e = u * 2 - 1, r = 1 - 0.1 * Math.pow(Math.abs(e), 5); return [q * (hw + g) * r, Y + dy + 0.13 * (1 - q * q) + 0.05 * (1 - e * e), z0 - g + (z1 - z0 + 2 * g) * u - 0.05 * q * q * e]; };
  m.use(PT(C.coral, 0.15)); { const cs = [C.coral, C.cream, C.orange, C.sun, C.orange, C.cream, C.coral]; m.grid(k.n(10), 13, roof(0.045, 0), { vs: bands(7), col: (() => { let i = -1; return () => cs[((++i) % 14) >> 1]; })() }); } m.use(PT(C.cream, 0.4)); m.grid(k.n(8), k.n(6), roof(0, 0), { flip: true }); m.use(PT(W, 0.12)); { const e: V3[] = [], f = roof(0.022, 0); for (let i = 0; i < 8; i++) e.push(f(i / 8, 1)); for (let i = 8; i > 0; i--) e.push(f(1, i / 8)); for (let i = 8; i > 0; i--) e.push(f(i / 8, 0)); for (let i = 0; i < 8; i++) e.push(f(0, i / 8)); e.push(e[0]); m.sweep(e, rect(0.05, 0.075), { closed: true, up: [0, 1, 0] }); }
  { const e: V3[] = [], f = roof(-0.028, -0.03); for (let i = 0; i <= 6; i++) e.push(f(i / 6, 1)); for (let i = 6; i >= 0; i--) e.push(f(i / 6, 0)); e.push(e[0]); m.use(GL([1, 0.62, 0.3], 0.55)); m.sweep(e, rect(0.014, 0.014), { closed: true, up: [0, 1, 0] }); }
  const np = Math.min(3, 1 + Math.floor((lv.fan + 1) / 2)); for (let i = 0; i < np; i++) k.go(0, Y + 0.225 + 0.02 * Math.sin(i), 0.35 + i * 0.86, () => k.solar(1.1, 0.78, 6, 4)); k.go(-0.74, Y + 0.32, 1.1, () => k.surf(2.5, 0.54, C.aqua, C.cream), 0, Math.PI / 2, 0.42); m.use(RB(C.ink)); for (const z of [0.6, 1.7]) k.go(-0.72, Y + 0.24, z, () => m.rbox(0.44, 0.06, 0.06, 0.02), 0, 0, 0.4);
  for (const s of [-1, 1]) k.go(s * 0.56, Y - 0.17, z1 - 0.12, () => { m.use(PT(C.navy, 0.15)); m.with(xf(0, 0, 0, Math.PI / 2), () => m.lathe([[0.03, -0.34], [0.12, -0.31], [0.175, -0.12], [0.18, 0.0], [0.165, 0.02]], k.n(18, 12))); k.go(0, 0, 0.012, () => k.cone(0.145, C.aqua, C.sun)); });
  k.bulbs([hw - 0.02, Y - 0.05, z1], [hw - 0.02, Y - 0.05, z0], { n: 8, sag: 0.14 }); k.bulbs([-hw + 0.02, Y - 0.05, z1], [-hw + 0.02, Y - 0.05, z0], { n: 8, sag: 0.14 }); k.bulbs([-hw, Y - 0.05, z1], [hw, Y - 0.05, z1], { n: 5, sag: 0.1 }); k.bunting([0.3, Y - 0.02, z0], [0.02, 1.62, -4.4], { n: 13, sag: 0.3, h: 0.22 }); m.use(MT(C.chrome)); m.tube([[0, 1.3, -4.38], [0, 1.64, -4.42]], 0.016, 6);
  // 船尾长座、跳水台、旗
  k.go(0, 0.4, 3.45, () => { m.use(PT(W, 0.2)); k.go(0, 0.2, 0, () => m.rbox(1.72, 0.38, 0.5, 0.05)); for (const x of [-0.56, 0, 0.56]) { k.go(x, 0.45, 0, () => k.pad(0.54, 0.13, 0.5, C.coral)); k.go(x, 0.68, 0.24, () => k.pad(0.54, 0.34, 0.1, hex('#FF8A6B', 0.85)), 0, 0.12); } }); k.go(0.84, 0.95, 3.86, () => { m.use(MT(C.chrome)); m.tube([[0, 0, 0], [0, 1.0, 0.16]], 0.016, 6); k.go(0, 0.82, 0.13, () => k.flag(0.72, 0.36, 'hookwave', hex('#1C9BFF', 0.8))); });
  k.go(-0.62, 0.55, -0.55, () => k.cooler(0.5, 0.42, 0.36, C.mint, C.foam, 'pine')); k.go(0.62, 0.55, -0.6, () => k.go(0, 0.04, 0, () => k.coil(0.17, 0.016, 3, C.aqua))); k.go(-1.12, 0.62, 1.3, () => k.fender(0.34, 0.1, C.sun)); k.go(1.12, 0.62, 1.3, () => k.fender(0.34, 0.1, C.sun)); k.go(0.86, 1.35, 1.2, () => k.ring(0.25), Math.PI / 2); for (const s of [-1, 1]) k.go(...S.rim(0.86, s), () => k.cleat());
  if (lv.shen) { S.rail(m, 0.05 + lv.shen * 0.008, 0.1, PT(C.sun, 0.3), { v: 0.6, out: 0.03 }); if (lv.shen >= 3) S.rail(m, 0.05, 0.08, PT(C.coral, 0.3), { v: 0.36, out: 0.028 }); } if (lv.cang) for (let i = 0; i < Math.min(3, lv.cang); i++) k.go(0.62, 0.4 + i * 0.3, 2.86, () => k.cooler(0.4, 0.3, 0.34, [C.sky, C.pink, C.volt][i], C.foam, ['lemon', 'heart', 'eq'][i]), 0.1 * i);
  if (lv.tai) { k.go(0, 0.6, -3.05, () => k.pad(0.62, 0.09, 0.42, C.volt, C.ink)); if (lv.tai >= 3) for (const s of [-1, 1]) k.go(s * 0.78, 1.18, -1.2, () => { m.use(PL(C.navy)); m.lathe([[0.03, -0.14], [0.03, 0.14], [0.045, 0.18]], 10); m.use(PL([C.pink, C.volt][s < 0 ? 0 : 1], 0.3, 1)); m.spar([[0, 0.1, 0], [0, 1.6, 0.24]], (t) => 0.014 - 0.01 * t, 5); }); }
  k.lamp([0, 2.35, 1.2], [1, 0.72, 0.42], 8, 2.6, { prio: 1 }); k.lamp([0, 1.4, -3.4], [1, 0.85, 0.6], 7, 1.0);
  const mv: Mover[] = [], n = lv.fan >= 4 ? 3 : 2; for (let i = 0; i < n; i++) { const e = new Kit('sunm' + i, det); e.outboard(1.12, W, { c2: i % 2 ? C.sun : C.coral, sticker: 'sun', leg: 0.75 }); mv.push({ kind: 'motor', k: e.m, p: [(i - (n - 1) / 2) * 0.46, 0.8, S.z(1) + 0.14] }); } const wh = new Kit('sunw', det); wh.wheel(0.2, C.coral); mv.push({ kind: 'wheel', k: wh.m, p: [0.16, 1.2, 0.84], grip: [0.18, 0.06, 0.02], gripL: [-0.18, 0.06, 0.02] });
  return { kit: k, shell: S, box: B, paint: LIVERY.sunrunner, movers: mv, helm: { kind: 'wheel', p: [0.16, 0.4, 1.34] }, amp: [0.3, 1.0, 0.06], ampRack: [0.4, 1.0, 0.76], rack: { p: [0.8, 0.75, 2.1], d: [0.12, 0.95, 0.28] }, fix: { gun: [0, 1.15, -3.6], tie: [1.12, 0.9, 1.0], lamp: [0, 2.3, 0.6] }, tow: [0, 1.62, -4.4] };
};
void mixc; void mulc;
