// 地上发光的猫爪印：从玩家脚下一路亮到车尾。
// 缓冲只建一次，重铺时改里面的数；逐个亮起、走过变暗、往前流动的光全靠几个数字驱动，每帧不碰顶点。
import * as THREE from 'three';
import { sheet } from './stageArt.js';

const MAX = 84, STEP = 0.74, PTS = 220, GAP = 0.36, REACH = 60; // 最多几个爪印、隔多远一个（米）；折线最多几个点、点距（米）；一次最多铺多长，再长的先铺眼前这一截
const OUT = 1.6; // 院子里的爪印离外墙中线多远（米）
const SPEED = 27; // 亮起来往前跑得多快（米/秒）：四十米的路一秒半亮完
const FRAG = `varying float e; uniform float len, head, me, t, k; float el(vec2 p, vec2 c, vec2 r){ return length((p - c) / r) - 1.; }
  void main(){ vec2 p = v * 2. - 1.; float d = el(p, vec2(0., -.20), vec2(.34, .27)); d = min(d, el(p, vec2(-.40, .10), vec2(.125, .17))); d = min(d, el(p, vec2(.40, .10), vec2(.125, .17))); d = min(d, el(p, vec2(-.155, .37), vec2(.13, .18))); d = min(d, el(p, vec2(.155, .37), vec2(.13, .18)));
    float s = 1. - smoothstep(-.06, .10, d), g = exp(-max(d, 0.) * 1.5) * (1. - smoothstep(.55, 1., length(p)));
    float x = len - e, lit = dn(head - .5, head, x), pop = exp(-max(0., head - x) * .55) * 1.1, left = dn(me - .5, me + .5, e), flow = pow(max(0., cos((x - t * 8.) * .9)), 10.);
    float w = lit * mix(.13, .70 + .30 * dn(0., 9., e) + flow * .75 + pop, left) * k; float A = min(1., max(s, g * .55) * w);
    vec3 c = mix(vec3(.02, .75, .50), vec3(.75, 2.1, 1.55), s) * (1. + max(0., w - 1.) * .6); gl_FragColor = vec4(c * A, A * mix(.45, .95, s)); }`;
const VERT = 'attribute float ak; varying vec2 v; varying float e; void main(){ v = uv; e = ak; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }';

export class Paws {
  /** @param z 正门那道外墙的中线 @param vx 车尾：院子里那一段往外挪，别贴着墙根 */
  constructor(z = null, vx = 0) {
    this.z = z; this.vx = vx; this.cut = false; // cut：路太长，只铺了前一截
    const g = (this.geo = new THREE.BufferGeometry()), uv = new Float32Array(MAX * 8), ix = new Uint16Array(MAX * 6); this.pos = new Float32Array(MAX * 12); this.ak = new Float32Array(MAX * 4);
    for (let i = 0; i < MAX; i++) { uv.set([0, 0, 1, 0, 1, 1, 0, 1], i * 8); const o = i * 4; ix.set([o, o + 1, o + 2, o, o + 2, o + 3], i * 6); }
    this.aPos = new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage); this.aK = new THREE.BufferAttribute(this.ak, 1).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('position', this.aPos); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setAttribute('ak', this.aK); g.setIndex(new THREE.BufferAttribute(ix, 1)); g.setDrawRange(0, 6);
    this.u = { len: { value: 1 }, head: { value: 0 }, me: { value: 0 }, t: { value: 0 }, k: { value: 0 } };
    this.root = new THREE.Mesh(g, sheet(FRAG, this.u, VERT)); this.root.name = 'paws'; this.root.frustumCulled = false; this.root.renderOrder = 3; this.root.visible = false; this.late = [this.root];
    this.px = new Float32Array(PTS); this.pz = new Float32Array(PTS); this.qx = new Float32Array(PTS); this.qz = new Float32Array(PTS); this.m = 0; this.len = 0; this.n = 0; this.on = false; this.off = 0; // m：折线点数；off：离路线多远
  }
  /** 铺一条新路。points 从玩家到车尾，可疏可密：先按固定间距重取点，再抹圆拐角。exit 从哪个口出楼 */
  lay(points, exit = null) {
    if (!points || points.length < 2) { this.clear(); return; } const top = Math.round(REACH / GAP), was = this.cut;
    const ox = this.m ? this.px[this.m - 1] : 1e9, oz = this.m ? this.pz[this.m - 1] : 1e9, near = this.on ? this._near(points[0].x, points[0].z) : 99; // 和旧路线是不是同一条（只是起点往前挪了）
    let m = 0, x = points[0].x, z = points[0].z, left = GAP; const P = this.px, Q = this.pz; P[0] = x; Q[0] = z; m = 1;
    for (let i = 1; i < points.length && m < top; i++) { let dx = points[i].x - x, dz = points[i].z - z, l = Math.hypot(dx, dz); while (l >= left && m < top) { x += (dx / l) * left; z += (dz / l) * left; P[m] = x; Q[m++] = z; left = GAP; dx = points[i].x - x; dz = points[i].z - z; l = Math.hypot(dx, dz); } left -= l; x = points[i].x; z = points[i].z; }
    const L = points[points.length - 1]; this.cut = m >= top; if (!this.cut && Math.hypot(L.x - P[m - 1], L.z - Q[m - 1]) > 0.05) { P[m] = L.x; Q[m++] = L.z; }
    if (this.z !== null && exit?.out && exit.dir === 'h' && Math.abs(exit.z - this.z) < 0.1) this._off(m, exit);
    for (let k = 0; k < 3; k++) { for (let i = 1; i < m - 1; i++) { this.qx[i] = (P[i - 1] + P[i] * 2 + P[i + 1]) / 4; this.qz[i] = (Q[i - 1] + Q[i] * 2 + Q[i + 1]) / 4; } for (let i = 1; i < m - 1; i++) { P[i] = this.qx[i]; Q[i] = this.qz[i]; } }
    this.m = m; this._place(); const same = near < 1.6 && (was || Math.hypot(P[m - 1] - ox, Q[m - 1] - oz) < 1); this.u.len.value = this.len; this.u.head.value = same ? this.len + 9 : 0; this.u.me.value = this.len; this.on = true; this.root.visible = true;
  }
  /** 寻路贴着墙根走最近，可外墙正好挡在镜头和墙根之间，爪印和人的下半身都看不见。画的时候往院子里挪，两头慢慢接回去 */
  _off(m, e) {
    const z = this.z, P = this.px, Q = this.pz, s = Math.sign(this.vx - e.x) || 1, far = z - OUT;
    for (let i = 0; i < m; i++) { if (Q[i] > z - 0.35 || Q[i] < far) continue; const u = e.win ? Math.min(1, Math.max(0, ((P[i] - e.x) * s) / 1.3)) : 1; Q[i] += (far - Q[i]) * u; }
  }
  /** 爪印从终点往回数着摆：起点跟着玩家变的时候，前面的爪印不会跟着滑动 */
  _place() {
    const P = this.px, Q = this.pz, A = this.pos, K = this.ak, h = 0.52; let e = 0, next = 0.45, n = 0;
    for (let i = this.m - 1; i > 0 && n < MAX; i--) {
      const dx = P[i - 1] - P[i], dz = Q[i - 1] - Q[i], l = Math.hypot(dx, dz) || 1e-6;
      while (next <= e + l && n < MAX) {
        const u = (next - e) / l, tx = -dx / l, tz = -dz / l, s = n & 1 ? 1 : -1, x = P[i] + dx * u - tz * s * 0.21, z = Q[i] + dz * u + tx * s * 0.21, o = n * 12;
        A[o] = x + tz * h - tx * h; A[o + 1] = 0.052; A[o + 2] = z - tx * h - tz * h; A[o + 3] = x - tz * h - tx * h; A[o + 4] = 0.052; A[o + 5] = z + tx * h - tz * h; A[o + 6] = x - tz * h + tx * h; A[o + 7] = 0.052; A[o + 8] = z + tx * h + tz * h; A[o + 9] = x + tz * h + tx * h; A[o + 10] = 0.052; A[o + 11] = z - tx * h + tz * h;
        K[n * 4] = K[n * 4 + 1] = K[n * 4 + 2] = K[n * 4 + 3] = next; n++; next += STEP;
      }
      e += l;
    }
    this.n = n; this.len = e; this.geo.setDrawRange(0, n * 6); this.aPos.needsUpdate = this.aK.needsUpdate = true;
  }
  /** 离 (x,z) 最近的那个点有多远，顺手记下它离终点几米 */
  _near(x, z) {
    let b = 1e9, bi = 0; for (let i = 0; i < this.m; i++) { const d = (this.px[i] - x) ** 2 + (this.pz[i] - z) ** 2; if (d < b) { b = d; bi = i; } }
    this.at = (this.m - 1 - bi) * GAP; return Math.sqrt(b);
  }
  /** 沿路线往前 d 米的那个点，写进 out */
  ahead(d, out) { const i = Math.max(0, Math.min(this.m - 1, this.m - 1 - Math.round((this.u.me.value - d) / GAP))); out.x = this.px[i]; out.z = this.pz[i]; return out; }
  clear() { this.on = false; }
  update(dt, t, x, z) {
    const u = this.u; u.t.value = t; u.k.value = Math.max(0, Math.min(1, u.k.value + (this.on ? dt * 9 : -dt * 3))); if (!this.on) { if (u.k.value <= 0) this.root.visible = false; return; }
    if (u.head.value < this.len + 9) u.head.value += SPEED * dt; this.off = this._near(x, z); if (this.off < 3.4) u.me.value += (Math.min(this.len, this.at) - u.me.value) * Math.min(1, dt * 10);
  }
}
