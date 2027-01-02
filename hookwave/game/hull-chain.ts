// 松下来的那段线怎么垂、怎么漂：一串有分量的点，总长只认规则里真实放出去的那么多，这里一寸也不许添。
// 多出来一米就真弯出一米：先从竿尖垂到水面，垂不完的搭在水上，跟着水慢慢漂开；一点不剩，它自己就成了直线。
import { clamp, lerp } from '../src/core/math';

export const NC = 27;
/** 往下坠多快、空气与水各拖住多少、每步校几遍、对折的地方有多硬 */
const GRAV = 8.5, AIR = 2.4, WATER = 7, ROUNDS = 12, STIFF = 0.1, PUSH = 0.02;
/** 船壳（船身坐标，船头朝 -z）：一串圆套住整条船，各为离船心多远、多粗。船帮多高；船推开的水把线往外送多快 */
const HULL = [[-2.05, 0.42], [-1.45, 0.66], [-0.75, 0.84], [0, 0.92], [0.8, 0.94], [1.6, 0.9], [2.1, 0.78]] as const, RAIL = 0.66, SHOVE = 3.2;
/** 隔一个点的两点至少离多远（几截长）：真线打不出死弯，对折要占一小圈地方 */
const OPEN = 1.62;
/** 船身坐标里这一点（往外放宽 m 米）是不是还在船壳里 */
export const afoul = (x: number, z: number, m: number) => HULL.some((c) => Math.hypot(x, z - c[0]) < c[1] + m);
export interface Post { x: number; z: number; r: number }
/** 船在哪、朝哪、甲板基准多高；on 为假（翻在天上时）就不挡 */
export interface Hull { on: boolean; x: number; y: number; z: number; c: number; s: number }

export class Chain {
  readonly p = new Float32Array(NC * 3); /** 搭在水上几成 */ readonly wet = new Float32Array(NC);
  private v = new Float32Array(NC * 3); private q = new Float32Array(NC * 3); private was = new Float32Array(NC * 3); private rest = new Float32Array(NC); private sum = new Float32Array(NC); private pa = new Int16Array(NC); private pb = new Int16Array(NC); private d2 = new Float32Array(NC * 3); private pins: Uint8Array = new Uint8Array(NC);
  /** 抖它一下：从竿尖那头甩出去的一道波，v 约等于甩多高（米） */
  kick(v: number, nx: number, nz: number) { for (let i = 1; i < NC - 1; i++) { const g = i / (NC - 1), a = v * Math.sin(Math.PI * Math.sqrt(g)), c = Math.sin(g * 14) * a * 3, o = i * 3; this.v[o]! += nx * c; this.v[o + 2]! += nz * c; this.v[o + 1]! += a * 4.5; } }
  /** 整条往一边鼓出去：中段最狠，两头不动 */
  bow(v: number, nx: number, nz: number) { for (let i = 1; i < NC - 1; i++) { const a = v * 6 * Math.sin((Math.PI * i) / (NC - 1)), o = i * 3; this.v[o]! += nx * a; this.v[o + 2]! += nz * a; this.v[o + 1]! += a * 0.25 * Math.sign(v); } }
  /** 正往下落的这条线比平时沉几成：甩出去的长弧要一口气落下来，不许在天上飘着 */ heavy = 0;
  /** 甩竿时线跟着漂在天上：两头之间鼓起一道高 h 米的弧，出手那一下抖着一道浪。自己不算力，只记着每个点多快，落水以后接着往下掉 */
  loft(dt: number, B: Float32Array, h: number, wave: number, nx: number, nz: number) {
    const { p, v, was, wet } = this, N = NC - 1, g = dt > 1e-5 ? 1 / dt : 0; for (let i = 0; i < NC; i++) { const o = i * 3, u = i / N, a = 4 * u * (1 - u), w = wave * a * Math.sin(u * 15 - wave * 9), x = B[o]! + nx * w, y = B[o + 1]! + h * a * (1.12 - 0.24 * u) + w * 0.6, z = B[o + 2]! + nz * w; v[o] = clamp((x - p[o]!) * g, -9, 9); v[o + 1] = clamp((y - p[o + 1]!) * g, -9, 9); v[o + 2] = clamp((z - p[o + 2]!) * g, -9, 9); p[o] = x; p[o + 1] = y; p[o + 2] = z; was[o] = B[o]!; was[o + 1] = B[o + 1]!; was[o + 2] = B[o + 2]!; wet[i] = 0; }
  }
  /** 船壳挡线。从上头落下来的搭在船帮上；在船帮以下的往外推，两点之间横穿船身的也推开 */
  private board(H: Hull) {
    const { p, q, pins: pin } = this, N = NC - 1, hit = (x: number, y: number, z: number): number => { if (y > RAIL) return -1; let best = -1, m = 0; for (let j = 0; j < HULL.length; j++) { const c = HULL[j]!, d = c[1] - Math.hypot(x, z - c[0]); if (d > m) { m = d; best = j; } } return best; };
    for (let i = 1; i < N; i++) {
      if (pin[i]) continue; const o = i * 3, dx = p[o]! - H.x, dz = p[o + 2]! - H.z, x = H.c * dx - H.s * dz, z = H.s * dx + H.c * dz, y = p[o + 1]! - H.y, j = hit(x, y, z); if (j < 0) continue;
      if (q[o + 1]! - H.y > RAIL - 0.12 && y > RAIL - 0.5) { p[o + 1] = H.y + RAIL; continue; }
      this.out(H, o, x, z, HULL[j]!, 1);
    }
    for (let i = 0; i < N; i++) { // 两点都在外头，中间那截却横穿过去：两头一起推，挨着船头就从船头绕，挨着船尾就从船尾绕
      const o = i * 3, dx = (p[o]! + p[o + 3]!) / 2 - H.x, dz = (p[o + 2]! + p[o + 5]!) / 2 - H.z, x = H.c * dx - H.s * dz, z = H.s * dx + H.c * dz, y = (p[o + 1]! + p[o + 4]!) / 2 - H.y, j = hit(x, y, z); if (j < 0) continue;
      if (i > 0 && !pin[i]) this.out(H, o, x, z, HULL[j]!, 0.6); if (i + 1 < N && !pin[i + 1]) this.out(H, o + 3, x, z, HULL[j]!, 0.6);
    }
  }
  /** 把第 o 个点挪出圆外：(x, z) 是穿进去的那个位置，往离得近的那一头偏一点 */
  private out(H: Hull, o: number, x: number, z: number, c: readonly [number, number], k: number) { const p = this.p; let nx = x, nz = z - c[0] + 0.35 * Math.sign(z) * Math.min(1, Math.abs(z)); const l = Math.hypot(nx, nz) || 1, d = (c[1] - Math.hypot(x, z - c[0])) * k; nx = (nx / l) * d; nz = (nz / l) * d; p[o]! += H.c * nx + H.s * nz; p[o + 2]! += -H.s * nx + H.c * nz; }
  /**
   * B 每个点在「绷直」时该在哪；pin 为 1 的点贴着柱子走，不归这里管；lo 每个点最低能到哪（水面）；
   * k 真实长度 ÷ 绷直长度；posts 附近的石柱；wx wz 风往哪边吹（米每秒方），松着的线在空中就往那边鼓。fresh 从头摆起；
   * taut 0..1 绷着几成：绷着就把每个点压回直线上，横着的速度也一起收掉，两三帧之内笔直；hull 船壳，松线搭在船帮上、不许穿过船身
   */
  step(dt: number, t: number, B: Float32Array, pin: Uint8Array, lo: Float32Array, k: number, posts: readonly Post[], wx: number, wz: number, fresh: boolean, taut: number, hull: Hull) {
    const { p, v, q, was, rest, sum, pa, pb, wet, d2 } = this, N = NC - 1; this.pins = pin; if (fresh) { p.set(B); v.fill(0); was.set(B); wet.fill(0); }
    // 两头一动，整条先跟着挪过去：在空中的全跟，搭在水上的只跟六成，剩下的让水拖住
    for (let i = 0; i < NC; i++) { const o = i * 3, a = pin[i] || i === 0 || i === N ? 1 : 1 - 0.4 * wet[i]! * (1 - taut); for (let c = 0; c < 3; c++) { p[o + c]! += (B[o + c]! - was[o + c]!) * a; was[o + c] = B[o + c]!; } }
    sum[0] = 0; let last = 0; for (let i = 0; i < N; i++) { const o = i * 3, l = Math.hypot(B[o + 3]! - B[o]!, B[o + 4]! - B[o + 1]!, B[o + 5]! - B[o + 2]!); rest[i] = pin[i] && pin[i + 1] ? l : l * k; sum[i + 1] = sum[i]! + rest[i]!; } for (let i = 0; i < NC; i++) { if (pin[i] || i === 0 || i === N) last = i; pa[i] = last; } last = N; for (let i = N; i >= 0; i--) { if (pin[i] || i === N || i === 0) last = i; pb[i] = last; }
    const n = clamp(Math.ceil(dt * 100), 1, 6), h = dt / n; if (h <= 0) return;
    for (let s = 0; s < n; s++) {
      q.set(p); for (let i = 1; i < N; i++) {
        const o = i * 3; if (pin[i]) { for (let c = 0; c < 3; c++) { p[o + c]! += (B[o + c]! - p[o + c]!) * (1 - Math.exp(-40 * h)); q[o + c] = p[o + c]!; v[o + c] = 0; } continue; }
        const w = wet[i]!, x = p[o]!, z = p[o + 2]!, d = Math.exp(-(AIR * (1 - 0.5 * this.heavy) + WATER * w) * h), f = (0.5 + 1.3 * w) * h * (1 - taut), g = (1 - w) * h * (1 - taut); // 水面上有自己的小水流：一片一片各漂各的，线就慢慢漂出大弯，不是一缕死直的
        v[o] = v[o]! * d + g * wx + f * Math.sin(0.95 * z + 0.33 * t + 1.1 * Math.sin(0.4 * x)); v[o + 2] = v[o + 2]! * d + g * wz + f * Math.cos(0.9 * x - 0.27 * t + 1.3 * Math.sin(0.45 * z)); v[o + 1] = v[o + 1]! * d - GRAV * (1 + this.heavy) * (1 - 0.8 * w) * h; if (hull.on && w > 0.05) { const dx = x - hull.x, dz = z - hull.z, l = Math.hypot(dx, dz) || 1, e = clamp((3 - l) / 1.2) * w * (1 - taut) * SHOVE * h, ex = p[N * 3]! - hull.x, ez = p[N * 3 + 2]! - hull.z, q2 = Math.hypot(ex, ez) || 1; v[o]! += ((dx / l) * 0.6 + (ex / q2) * 0.6) * e; v[o + 2]! += ((dz / l) * 0.6 + (ez / q2) * 0.6) * e; } // 船边的水往外涌：多出来的线摊到鱼那一侧去，不堆在船底
        for (let c = 0; c < 3; c++) p[o + c]! += v[o + c]! * h;
      }
      p[0] = B[0]!; p[1] = B[1]!; p[2] = B[2]!; p[N * 3] = B[N * 3]!; p[N * 3 + 1] = B[N * 3 + 1]!; p[N * 3 + 2] = B[N * 3 + 2]!;
      for (let r = 0; r < ROUNDS; r++) {
        for (let j = 0; j < N; j++) { // 段长：抻长了硬拽回来；挤短了几乎不管，线本来就推不动
          const i = r & 1 ? N - 1 - j : j, a = i * 3, b = a + 3, x = p[b]! - p[a]!, y = p[b + 1]! - p[a + 1]!, z = p[b + 2]! - p[a + 2]!, l = Math.hypot(x, y, z) || 1e-6, wa = i === 0 || pin[i] ? 0 : 1, wb = i + 1 === N || pin[i + 1] ? 0 : 1; if (!(wa + wb)) continue; const e = ((l - rest[i]!) / l / (wa + wb)) * (l > rest[i]! ? 1 : PUSH);
          p[a]! += x * e * wa; p[a + 1]! += y * e * wa; p[a + 2]! += z * e * wa; p[b]! -= x * e * wb; p[b + 1]! -= y * e * wb; p[b + 2]! -= z * e * wb;
        }
        for (let i = 1; i < N; i++) { // 离两头各不超过那一截线的长度：一点不多时，这一条就把它拉成直线
          if (pin[i]) continue; const o = i * 3; for (let e = 0; e < 2; e++) { const j = e ? pb[i]! : pa[i]!, a = j * 3, x = p[o]! - p[a]!, y = p[o + 1]! - p[a + 1]!, z = p[o + 2]! - p[a + 2]!, l = Math.hypot(x, y, z), m = Math.abs(sum[i]! - sum[j]!); if (l > m) { const g = m / l; p[o] = p[a]! + x * g; p[o + 1] = p[a + 1]! + y * g; p[o + 2] = p[a + 2]! + z * g; } }
          for (const c of posts) { const x = p[o]! - c.x, z = p[o + 2]! - c.z, l = Math.hypot(x, z); if (l < c.r && l > 1e-3) { p[o] = c.x + (x / l) * c.r; p[o + 2] = c.z + (z / l) * c.r; } }
          if (p[o + 1]! < lo[i]!) p[o + 1] = lo[i]!;
        }
        if (r & 1) for (let i = 1; i < N; i++) { // 折得太狠就把两边撑开；完全对折时没有方向可撑，先往旁边掰一点
          if (pin[i]) continue; const a = i * 3 - 3, o = i * 3, b = o + 3, m = OPEN * (rest[i - 1]! + rest[i]!) * 0.5; let x = p[b]! - p[a]!, y = p[b + 1]! - p[a + 1]!, z = p[b + 2]! - p[a + 2]!, l = Math.hypot(x, y, z); if (l >= m) continue; if (l < 0.15 * m) { x += p[o + 2]! - p[a + 2]!; z -= p[o]! - p[a]!; l = Math.hypot(x, y, z) || 1; } const e = ((m - l) / l) * 0.3;
          if (i > 1 && !pin[i - 1]) { p[a]! -= x * e; p[a + 1]! -= y * e; p[a + 2]! -= z * e; } if (i + 1 < N && !pin[i + 1]) { p[b]! += x * e; p[b + 1]! += y * e; p[b + 2]! += z * e; }
        }
        if (hull.on && r % 3 === 2) this.board(hull);
      }
      for (let i = 1; i < N; i++) { // 不许打折起疙瘩：每一步只抹掉一点点，抹多了线会自己硬挺着不往下垂
        if (pin[i]) continue; const o = i * 3; for (let c = 0; c < 3; c++) d2[o + c] = (p[o - 3 + c]! + p[o + 3 + c]!) / 2 - p[o + c]!; }
      for (let i = 1; i < N; i++) { if (pin[i]) continue; const o = i * 3; for (let c = 0; c < 3; c++) { const e = d2[o + c]! - (d2[o - 3 + c]! + d2[o + 3 + c]!) / 2; p[o + c]! += e * STIFF; } }
      if (taut > 0) { const e = 1 - Math.exp(-90 * taut * h); for (let i = 1; i < N; i++) { if (pin[i]) continue; const o = i * 3; for (let c = 0; c < 3; c++) { const d = (B[o + c]! - p[o + c]!) * e; p[o + c]! += d; q[o + c]! += d; q[o + c] = lerp(q[o + c]!, p[o + c]!, e); } } } // 绷上了：压直，压过去的那一截不算速度
      if (hull.on) this.board(hull);
      const g = 1 / h; for (let i = 1; i < N; i++) { if (pin[i]) continue; const o = i * 3; for (let c = 0; c < 3; c++) v[o + c] = clamp((p[o + c]! - q[o + c]!) * g, -30, 30); const on = p[o + 1]! < lo[i]! + 0.04 ? 1 : 0; wet[i]! += (on - wet[i]!) * (1 - Math.exp(-14 * h)); }
      const m = 1 - Math.exp(-22 * h); for (let i = 1; i < N; i++) { if (pin[i]) continue; const o = i * 3; for (let c = 0; c < 3; c++) v[o + c]! += ((v[o - 3 + c]! + v[o + 3 + c]!) / 2 - v[o + c]!) * m; }
    }
  }
}
