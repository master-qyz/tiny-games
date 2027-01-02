// 装鱼的、称鱼的、烤鱼的、收钱的。沙丁成堆出现，用笔画的低面小鱼堆起来，一堆一次画完；单条的大鱼在 live.ts。
import * as THREE from 'three';
import { TAU, clamp } from '../../src/core/math';
import { Rng } from '../../src/core/rng';
import { Pen, hex, mixc, paint, type V3 } from '../set-pen';
import { glb } from '../who/glb';
import { group, lamp, mesh, type Item } from './bits';
import { gloss } from './gear';

const BACK = hex('#2c6fae'), SIDE = hex('#cfe4f0'), BELLY = hex('#ffffff');
/** 一条沙丁：蓝背、银肚、黑眼，头朝 -z，长 L */
function sardine(p: Pen, L: number) {
  p.push(); p.scale(L); p.jit = 0; const R = [[-0.5, 0.01], [-0.42, 0.058], [-0.26, 0.098], [0, 0.108], [0.2, 0.07], [0.34, 0.03]] as const; p.grid(6, 5, (u, v) => { const t = v * 5, i = Math.min(4, Math.floor(t)), f = t - i, z = R[i]![0] + (R[i + 1]![0] - R[i]![0]) * f, r = R[i]![1] + (R[i + 1]![1] - R[i]![1]) * f, a = u * TAU; return [Math.sin(a) * r * 0.55, Math.cos(a) * r, z]; }, { m: (u) => { const y = Math.cos(u * TAU); p.c = y > 0.45 ? BACK : y > -0.4 ? SIDE : BELLY; } });
  p.ink('#5d9ac4'); p.poly([[0, 0, 0.32], [0, 0.11, 0.5], [0, 0.02, 0.43], [0, -0.1, 0.5]], { two: true }); p.ink('#18202c'); for (const e of [1, -1]) { const x = e * 0.034, q: V3[] = [[x, 0.005, -0.43], [x, 0.045, -0.425], [x, 0.043, -0.385], [x, 0.003, -0.39]]; p.poly(e > 0 ? q.reverse() : q); } p.pop();
}
/** 一堆沙丁：从底下往上码，画前 k 成就是满了几成。inside(r) 回一个落点 */
function heap(seed: number, n: number, L: number, drop: (r: Rng, i: number) => V3, lean = 0.35): { o: THREE.Mesh; fill(k: number): void } {
  const p = new Pen(seed), r = new Rng(seed); let per = 0; for (let i = 0; i < n; i++) { const a = drop(r, i); p.push(); p.move(a[0], a[1], a[2]); p.rotY(r.next() * TAU); p.rotX((r.next() - 0.5) * lean * 2); p.rotZ(Math.PI / 2 + (r.next() - 0.5) * 1.1); sardine(p, L * (0.88 + r.next() * 0.24)); p.pop(); if (!i) per = p.idx.length; }
  const o = mesh(p, gloss()); return { o, fill(k) { const c = Math.round(clamp(k) * n); o.visible = c > 0; o.geometry.setDrawRange(0, c * per); } };
}

/** 一筐沙丁：藤编圆筐，鱼冒出沿。四筐各转开一点，摆一块儿不像盖章 */
export const crate = (i: number) => (): Item => { const g = glb('props1', 'BasketFull'); g.root.rotation.y = i * 1.9; return { o: group(g.root), len: 0.6, beam: 0.6 }; };

/** 大冰桶：蓝身白里，盖子往船头那边掀（跟船的镜头在后头，掀反了正好把鱼挡住），碎冰上码着沙丁。k 是满几成。正好罩得住船上现成那只 */
export function icebox(): Item {
  const p = new Pen(41), W = 0.58, H = 0.37, D = 0.42, t = 0.045; p.jit = 0; p.ink('#1f8fd0'); p.rbox(0, 0, 0, W, H - 0.05, D, 0.06, { seg: 2, b: 0.003, bottom: true, open: true }); p.ink('#f4f8fb'); p.rbox(0, H - 0.05, 0, W + 0.02, 0.05, D + 0.02, 0.06, { seg: 2, b: 0.004, open: true });
  const a = W / 2 - t, b = D / 2 - t, y = H; p.ink('#f4f8fb'); for (const s of [1, -1]) { p.box(0, y - 0.006, s * (b + t / 2 + 0.005), W + 0.01, 0.01, t, 63); p.box(s * (a + t / 2 + 0.005), y - 0.006, 0, t, 0.01, D, 63); } p.ink('#dbe8ef'); const q = (P: V3[]) => p.poly(P, { two: true }); q([[-a, 0.06, -b], [a, 0.06, -b], [a, y, -b], [-a, y, -b]]); q([[-a, 0.06, b], [a, 0.06, b], [a, y, b], [-a, y, b]]); q([[-a, 0.06, -b], [-a, 0.06, b], [-a, y, b], [-a, y, -b]]); q([[a, 0.06, -b], [a, 0.06, b], [a, y, b], [a, y, -b]]);
  p.ink('#e9f8ff'); { const r = new Rng(5); for (let i = 0; i < 22; i++) p.push().move((r.next() - 0.5) * a * 1.7, 0.1 + r.next() * 0.035, (r.next() - 0.5) * b * 1.7).rotY(r.next() * 3).rotX(r.next()).box(0, 0, 0, 0.09, 0.07, 0.08, 63).pop(); }
  // 掀开的盖子、提手、两只搭扣
  p.push(); p.move(0, H, D / 2 + 0.005); p.rotX(-0.35); p.ink('#f4f8fb'); p.rbox(0, 0, 0.03, W + 0.02, D * 0.96, 0.055, 0.025, { seg: 1, bottom: true }); p.ink('#1f8fd0'); p.rbox(0, 0.05, 0.06, W * 0.7, D * 0.7, 0.012, 0.01, { seg: 1, bottom: true }); p.pop(); p.ink('#f4f8fb'); for (const e of [1, -1]) { p.box(e * 0.17, H - 0.12, -D / 2 - 0.006, 0.05, 0.07, 0.014, 63); const P: V3[] = [[e * (W / 2), H - 0.1, -0.1], [e * (W / 2 + 0.05), H - 0.12, -0.08], [e * (W / 2 + 0.05), H - 0.12, 0.08], [e * (W / 2), H - 0.1, 0.1]]; p.tube(P, P.map(() => 0.013), 5); }
  const N = 40, h = heap(43, N, 0.26, (r, i) => { const t = i / N, k = 1 - 0.35 * Math.max(0, t - 0.5) * 2, x = (r.next() - 0.5) * 2, z = (r.next() - 0.5) * 2; return [x * (a - 0.1) * k, 0.16 + t ** 0.75 * 0.26 * (1 - 0.14 * (x * x + z * z)), z * (b - 0.1) * k]; }, 0.25), turn = group(mesh(p), h.o); turn.rotation.y = Math.PI; return { o: group(turn), len: 0.6, beam: 0.6, set: (q) => h.fill(q.k) };
}

/** 秤盘这会儿往下坠了几成。收鱼船的秤杆照着它弯 */
export const sag = { k: 0 };
/** 秤：三根绳吊一只大木盘，k 压下去几成。搁在收鱼船上，原点是秤杆头上那个挂钩；单摆在地上（on 是 world），原点是木柱脚边的地面，秤盘面离地 0.95 米 */
export function scale(): Item {
  const g = glb('fishboat', 'Pan'), hang = group(g.root), p = new Pen(44), H = 0.95 - PAN.y, X = 0.78; hang.rotation.y = Math.PI;
  p.ink('#a8683a', 0, 0.06); p.tube([[X, 0, 0], [X, H + 0.28, 0]], [0.1, 0.088], 9, { cap: true }); p.ink('#86502c'); p.rbox(X, 0, 0, 0.42, 0.09, 0.42, 0.06, { seg: 1, b: 0.02 }); p.ink('#f0b23c'); p.ball(X, H + 0.3, 0, 0.1, 0.07, 0.1); p.ink('#5d6874'); p.tube([[X, H - 0.02, 0], [X, H + 0.12, 0]], [0.104, 0.103], 9, { cap: true }); p.ink('#b9783f', 0, 0.05); p.tube([[X, H + 0.06, 0], [X * 0.55, H + 0.13, 0], [X * 0.2, H + 0.12, 0], [-0.07, H + 0.07, 0]], [0.055, 0.052, 0.046, 0.038], 7, { cap: true }); p.ink('#e9cf9a'); p.tube([[-0.02, H + 0.11, 0], [0.02, H + 0.03, 0]], [0.058, 0.058], 8, { cap: true });
  const post = mesh(p), o = group(post, hang); let k = 0, v = 0; return { o, len: 0.8, beam: 0.8, off() { k = v = sag.k = 0; }, set(q, f) { const dt = Math.min(f.dt, 0.05); v += ((q.k - k) * 120 - v * 9) * dt; k += v * dt; const shore = q.on === 'world'; sag.k = shore ? 0 : k; post.visible = shore; hang.position.set(0, (shore ? H : 0) - PAN.drop * k, shore ? -0.02 : 0); hang.rotation.z = Math.sin(f.t * 1.3) * 0.02; } };
}
/** 秤盘面离挂钩多远；压到底再往下坠多少 */
export const PAN = { y: -1.06, drop: 0.16 } as const;

/** 小炭炉：铁皮的，三只短脚，上头一张铁丝网。k 是炭有多红 */
export function stove(): Item { const g = glb('gear', 'Brazier'), l = lamp(); void g.ready.then(() => l.wear(g)); return { o: group(g.root), len: 0.5, beam: 0.5, set(q, f) { l.fire.value = clamp(q.k) * (0.92 + 0.08 * Math.sin(f.t * 5.1) * Math.sin(f.t * 3.3)); } }; }

/** 生鱼烤成熟鱼的颜料：6 号部件是肉，越靠边（m[2] 越大）越先焦黄；7 号是烤痕，先看不见，跟着显出来 */
const roast = (k: { value: number }) => paint({ react: 0.3, rough: 0.38, uniforms: { uK: k }, fragPars: 'uniform float uK;', frag: /* glsl */ `int p_ = int(vPt.x + 0.5); if (p_ == 7) { diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.085, 0.03, 0.012), smoothstep(0.3, 0.75, uK)); } if (p_ == 6) { float e_ = vPt.z / 255.0; diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(0.82, 0.42, 0.11), vec3(0.42, 0.14, 0.03), e_), smoothstep(0.0, 0.3 + 0.55 * (1.0 - e_), uK)); }` });

/** 炉上那一大块鱼：生的白里透粉，越烤越焦黄。k 熟几成 */
export function slab(): Item {
  const k = { value: 0 }, m = roast(k), p = new Pen(48); p.jit = 0;
  const L = 0.17, W = 0.1, f = (u: number, v: number): V3 => { const a = u * TAU, t = Math.sin(v * Math.PI * 0.5), c = Math.cos(v * Math.PI * 0.5), q = Math.cos(a) > 0 ? 1 : 0.82; return [Math.sin(a) * W * q * c ** 0.35, 0.012 + 0.052 * t + 0.012 * Math.cos(a * 2) * c, Math.cos(a) * L * c ** 0.35]; }; p.grid(26, 6, (u, v) => f(u, v), { m: (u, v) => { p.m[0] = 6; p.m[2] = (1 - v) * 200 + 30 * Math.sin(u * 19); p.c = mixc(hex('#ffe0d2'), hex('#fff6ee'), v); } }); p.ink('#8c98a2', 6); p.m[2] = 255; p.poly(Array.from({ length: 20 }, (_, i) => { const o = f(1 - i / 20, 0); return [o[0], 0.008, o[2]] as V3; }), { two: true });
  for (let i = 0; i < 4; i++) { const z = -0.095 + i * 0.062; p.ink('#fff1e6', 7); p.m[2] = 0; const P: V3[] = Array.from({ length: 7 }, (_, j) => { const x = (j / 6 - 0.5) * 2 * 0.066, zz = z + x * 0.35, c = Math.min(1, Math.hypot(x / (W * (zz < 0 ? 0.82 : 1)), zz / L)) ** (1 / 0.35); return [x, 0.0125 + 0.052 * Math.sqrt(1 - c * c), zz]; }); p.tube(P, P.map(() => 0.0055), 4, { cap: true }); }
  return { o: group(mesh(p, m)), len: 0.4, beam: 0.3, set(q) { k.value = clamp(q.k); } };
}

/** 烤串：竹签尖朝上，手捏在原点。n 几串（最多六串，捏成一把扇子，卖一串少一串；0 也当一串），k 熟几成 */
export function skewer(): Item {
  const N = 6, k = { value: 0 }, p = new Pen(49); let per = 0; for (let j = 0; j < N; j++) {
    /* 中间一串最后走，扇子一边少一串，一直是匀的 */ const a = Math.ceil(j / 2) * (j % 2 ? -1 : 1); p.push(); p.rotZ(a * 0.27); p.move(0, Math.abs(a) * 0.015, a * 0.012); p.ink('#e8c98a', 0, 0); p.tube([[0, -0.06, 0], [0, 0.4, 0]], [0.006, 0.0045], 5, { cap: true });
    for (let i = 0; i < 4; i++) { const y = 0.14 + i * 0.066; p.ink(i % 2 ? '#ffe0d2' : '#fff0e6', 6); p.m[2] = i % 2 ? 60 : 130; p.push(); p.move(0, y, 0); p.rotY(i * 0.5); p.rotZ(0.08 * (i % 2 ? 1 : -1)); p.rbox(0, -0.027, 0, 0.078, 0.055, 0.05, 0.018, { seg: 2, b: 0.016, bottom: true }); p.ink('#fff1e6', 7); p.m[2] = 0; for (const s of [1, -1]) for (const x of [-0.018, 0.018]) p.beam([x - 0.012, -0.016, s * 0.0255], [x + 0.012, 0.018, s * 0.0255], 0.007, 0.003); p.pop(); }
    p.ink('#8fd05a', 0); p.ball(0.008, 0.11, 0, 0.03, 0.012, 0.026); p.pop(); if (!j) per = p.idx.length;
  }
  const o = mesh(p, roast(k)); return { o: group(o), len: 0.4, beam: 0.3, set(q) { k.value = clamp(q.k); o.geometry.setDrawRange(0, per * clamp(Math.round(q.n), 1, N)); } };
}

/** 贝币：一把小扇贝壳，粉的、米的、杏的。n 是几枚，最多四十；k 是撒得多开（0 摞成一小堆，1 散开） */
export function coins(): Item {
  const N = 40, mk = (wide: number) => { const p = new Pen(50), r = new Rng(3); let per = 0; for (let i = 0; i < N; i++) { const a = r.next() * TAU, d = Math.sqrt(r.next()) * (wide ? 0.34 : 0.1 + 0.05 * (1 - i / N)); p.push(); p.move(Math.cos(a) * d, wide ? 0.012 : 0.012 + (i / N) * 0.085 * (1 - d * 5), Math.sin(a) * d); p.rotY(r.next() * TAU); p.rotX((r.next() - 0.5) * (wide ? 0.3 : 0.9)); shell(p, 0.034 + r.next() * 0.008, ['#ffb9a0', '#ffe3c2', '#f7967f', '#ffd0a6'][i % 4]!); p.pop(); if (!i) per = p.idx.length; } return { o: mesh(p, gloss()), per }; };
  const A = mk(0), B = mk(1); return { o: group(A.o, B.o), len: 0.4, beam: 0.4, set(q) { const w = q.k > 0.5, n = clamp(Math.round(q.n), 0, N); A.o.visible = !w && n > 0; B.o.visible = w && n > 0; (w ? B : A).o.geometry.setDrawRange(0, n * (w ? B : A).per); } };
}
/** 一枚扇贝：七道棱，鼓着背，根上一对小耳朵 */
function shell(p: Pen, r: number, c: string) { const a = hex(c), b = mixc(a, hex('#8a3f34'), 0.45), M = 10; p.grid(M, 2, (u, v) => { const t = (u - 0.5) * 2.5, q = r * (0.12 + 0.88 * v) * (1 - 0.05 * (Math.round(u * M) % 2) * v); return [Math.sin(t) * q, r * 0.34 * Math.sin(Math.min(1, v * 1.02) * 2.6) * (1 - 0.25 * Math.abs(t)) + (Math.round(u * M) % 2 ? 0 : r * 0.05 * v), -Math.cos(t) * q + r * 0.5]; }, { two: true, m: (u) => { p.c = Math.round(u * M) % 2 ? b : a; } }); p.ink(b); p.box(0, 0, r * 0.46, r * 0.62, r * 0.12, r * 0.2, 63); }

/** 手抄网：长木把，铁圈，绿网兜。手握在原点，网口朝 -z */
export function handnet(): Item {
  const p = new Pen(51), z0 = -0.95, R = 0.25; p.ink('#c08a4c', 0, 0.04); p.tube([[0, 0, 0.35], [0, 0, -0.3], [0, 0, z0 + R]], [0.021, 0.02, 0.018], 7, { cap: true }); p.ink('#2b3140'); p.tube([[0, 0, 0.36], [0, 0, 0.1]], [0.025, 0.025], 7, { cap: true }); p.ink('#aab6c0'); p.push(); p.move(0, 0, z0); p.rotX(Math.PI / 2); p.torus(0, 0, 0, R, 0.013, 22, 5); p.pop();
  const M = 14, K = 5, at = (j: number, i: number): V3 => { const t = j / (K + 0.3), a = ((i + (j % 2) * 0.5) / M) * TAU, q = R * Math.sqrt(1 - t * t * 0.96); return [Math.cos(a) * q, -0.34 * t, z0 + Math.sin(a) * q]; }; p.ink('#2fb37c'); for (let j = 0; j < K; j++) for (let i = 0; i < M; i++) { const a = at(j, i); p.tube([a, at(j + 1, i)], [0.005, 0.005], 3); p.tube([a, at(j + 1, i + (j % 2 ? 1 : -1))], [0.005, 0.005], 3); }
  return { o: group(mesh(p)), len: 1, beam: 0.5 };
}
