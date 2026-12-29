// 路上的好东西一眼认得出来：头顶飘着一块发光的大牌子（远了也不缩），一根细光柱连到地上的光圈，路面上一串亮箭头指过去；撞上去砰地炸开。
//   规矩：只有好东西才离地、才发光、才用冷色（青蓝 氮气　绿 修车　紫 坡道），牌子外形也各是各的，色弱的人看外形。
//   坏东西（路障、油桶、钉刺带、落石、警车）一律红黄、贴着地、没有牌子。加新路障别用这三种颜色，goods.test 会查。
// 牌子、光柱、光圈、箭头全在一个网格里，一次绘制。多大、多远看得见，数在 tune/escape.js 的 GOOD。
import * as THREE from 'three';
import { clamp, damp, smooth } from '../core/util.js';
import { L } from '../i18n.js';
import { ESCAPE, GOOD as K } from '../data/tune.js';
import { SIGN } from '../ui/icons/goods.js';

/** 每一样：叫什么、牌子的外形（ui/icons/goods.js 的 SIGN 同名）、亮色、暗色、头一回见到时说的一句。ramp 是开上去用的，不是捡的 */
export const GOODS = {
  nitro: { name: L('氮气瓶', 'Nitro bottle'), shape: 'bottle', color: '#0cc8ff', deep: '#0a5cc0', tell: () => L('蓝瓶子是氮气，撞上去就有', 'Blue bottle: nitro. Drive into it') },
  repair: { name: L('修车包', 'Repair kit'), shape: 'cross', color: '#2fe45c', deep: '#0b7a3c', tell: () => L('绿十字能修车，撞上去就修', 'Green cross: repairs. Drive into it') },
  ramp: { name: L('坡道', 'Ramp'), shape: 'chevron', color: '#b566ff', deep: '#5b22b4', tell: (g) => (g.bare ? L('紫箭头是坡道，冲上去能飞', 'Purple arrows: a ramp. Hit it and fly') : L('紫箭头是坡道，飞起来有奖金', 'Purple arrows: a ramp. Air time pays')) },
};
const IDS = Object.keys(GOODS), M = { sign: 0, stem: 1, ring: 2, arrow: 3, beam: 4 }; // 着色器里的几种画法
const MAX = 96, GREY = Object.fromEntries(IDS.map((k) => [k, new THREE.Color(GOODS[k].color)])), _p = new THREE.Vector3(), _q = new THREE.Vector3();

export class Goods {
  constructor(g) {
    this.g = g; this.list = []; this.pops = []; this.t = 0; this.dt = 1 / 60; this.hud = []; this.look = 0; this.n = 0;
    const geo = new THREE.InstancedBufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); geo.setIndex([0, 1, 2, 0, 2, 3]);
    this.buf = ['iA', 'iB', 'iC', 'iD'].map((k) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4); a.setUsage(THREE.DynamicDrawUsage); geo.setAttribute(k, a); return a; }); geo.instanceCount = 0; this.arr = this.buf.map((b) => b.array); this.cols = Array.from({ length: 16 }, () => ({ x: 0, w: 0, lv: 0 }));
    const m = (this.mesh = new THREE.Mesh(geo, material())); m.name = 'goods'; m.frustumCulled = false; m.renderOrder = 13; m.visible = false; g.scene.add(m); // 比雨丝、灯晕晚画：雨夜里牌子照样干净
  }
  /** 登记一样。o：{ kind, s, x, hl }，坡道的牌子立在坡脚 */
  add(o) {
    const b = { o, kind: o.kind, s: o.s, x: o.x, back: o.kind === 'ramp' ? o.hl + 1.5 : 2, up: 0, a: 0, low: 0, ph: (o.s * 0.37) % 6.28, n: 0, gone: false };
    const P = this.g.plan?.items || []; while (b.n < K.arrows) { const s = b.s - b.back - (b.n + 1) * K.step; if (P.some((i) => !GOODS[i.kind] && i.kind !== 'warn' && Math.abs(i.s - s) < 3 && Math.abs(i.x - b.x) < 2.2)) break; b.n++; } // 箭头不往路障身上引：碰到就到此为止
    this.list.push(b); return b;
  }
  /** 撞到了：给东西、飘字、出声、炸一下 */
  take(o) {
    const g = this.g, v = g.van, G = GOODS[o.kind], A = g.audio, b = this.list.find((x) => x.o === o); if (b) b.gone = true; this.known(o.kind); A.play('pickup');
    if (o.kind === 'nitro') {
      const n = Math.round(((Math.min(v.nitroMax, v.nitro + ESCAPE.nitro) - v.nitro) / v.nitroMax) * 100); v.nitro = Math.min(v.nitroMax, v.nitro + ESCAPE.nitro); this._say('nitro', n, n ? L(`氮气 +${n}%`, `Nitro +${n}%`) : L('氮气满了', 'Nitro full'), (k) => L(`氮气 +${k}%`, `Nitro +${k}%`));
      A.play('rare', { vol: 0.6, rate: 1.3 }); A.play('whoosh', { vol: 0.5, rate: 1.5 });
    } else {
      const flat = v.flat > 0, n = Math.round((Math.min(v.maxHp - v.hp, v.maxHp * ESCAPE.repair) / v.maxHp) * 100); v.hp = Math.min(v.maxHp, v.hp + v.maxHp * ESCAPE.repair); v.flat = 0;
      this._say('repair', n, flat ? (n ? L(`补好胎，修好 ${n}%`, `Tire fixed, +${n}%`) : L('补好胎了', 'Tire fixed')) : n ? L(`修好 ${n}%`, `Fixed ${n}%`) : L('车好好的，不用修', 'Good as new'), (k) => L(`修好 ${k}%`, `Fixed ${k}%`)); A.play('lockopen', { rate: 1.25 });
    }
    this.pops.push({ kind: o.kind, t: 0, x: o.x }); g.hud?.gain(o.kind); g.engine.shake(0.05);
    g.fx.emit('star', v.s + 1.5, v.x, 1.4 + v.h, 18, { drag: 0.95, speed: 6, up: 5, size: 0.34, color: G.color }); g.fx.emit('spark', v.s + 1.5, v.x, 1 + v.h, 14, { drag: 0.95, speed: 8, up: 5, color: G.color });
  }
  _say(kind, n, text, fmt) { this.g.pops.say(text, 'good.' + kind, 1.25, { key: 'good:' + kind + (n ? '' : '0'), n, fmt: n ? fmt : () => text }); }
  /** 见过了：以后不再说 */
  known(kind) { const S = this.g.state.d.seen, k = 'road.' + kind; if (S[k]) return true; S[k] = this.g.run.no || 1; return false; }

  update(dt) {
    const g = this.g, v = g.van, f = g.fin; this.t += dt; this.dt = dt; if (!v) return;
    if (f?.late === true && f.rx && !this.fly) this.fly = this.add({ kind: 'ramp', s: f.r0, x: f.rx, hl: 0 }); // 火车道口“来不及了，冲上土坡”：那个坡也挂上牌子
    let n = 0; for (const b of this.list) if (!b.gone && b.s > v.s - 14) this.list[n++] = b; this.list.length = n;
    n = 0; for (const p of this.pops) if ((p.t += dt) < K.pop) this.pops[n++] = p; this.pops.length = n;
    if (!g.over && !g.tipEnd && !g.say.busy && g.say.clear && g.t > g.introT) for (const b of this.list) { const eta = (b.s - v.s) / Math.max(12, v.v); if (eta > K.tell[0] && eta < K.tell[1] && !g.state.d.seen['road.' + b.kind]) { this.known(b.kind); g.say.note(GOODS[b.kind].tell(g), K.tell[2], 'good_' + b.kind); break; } } // 头一回见到才说，手上有别的提示就等下一个
  }
  /** 照镜头摆好这一帧。同一条线上前后排着几样时，远的叠到近的头顶上；从远到近画，近的盖住远的 */
  draw() {
    const dt = this.dt, g = this.g, v = g.van, T = g.track, cam = g.camera, E = cam.matrixWorldInverse.elements, H = Math.max(1, g.engine.h), tall = g.engine.w < H, ref = tall ? Math.min(H, g.engine.w * K.tall[0]) : H, up = tall ? K.tall[1] : K.lift; // 竖屏：路窄、头顶又挤着提示条，牌子小一号、低一点
    const wpp0 = 2 / (cam.projectionMatrix.elements[5] * H), px0 = Math.max(K.px[2], ref * K.px[0]), px1 = Math.max(K.px[2] * 0.8, ref * K.px[1]); this.n = 0;
    if ((this.look -= dt) < 0 && this.list.length) { this.look = 0.2; this.hud = g.hud?.strips?.() || []; } // 提示条亮在哪儿，五分之一秒量一次
    const show = !g.over && g.cam?.mode !== 'side', R = this.cols, P = cam.projectionMatrix.elements, W2 = g.engine.w / 2; this.list.sort((a, b) => a.s - b.s); let k = 0;
    for (const b of this.list) { // 由近到远：定大小、叠到第几层
      const ds = b.s - v.s; if (ds > K.see[0] || k >= R.length) { b.a = 0; continue; } const want = show ? clamp((K.see[0] - ds) / (K.see[0] - K.see[1]), 0, 1) * smooth(clamp((ds + 2) / 4, 0, 1)) : 0; b.a = damp(b.a, want, 12, dt); if (b.a < 0.01) continue;
      T.pos(b.s - (b.kind === 'ramp' ? b.back - 1.5 : 0), b.x, 0, _p); const d = Math.max(2, -(E[2] * _p.x + E[6] * _p.y + E[10] * _p.z + E[14])), vx = (E[0] * _p.x + E[4] * _p.y + E[8] * _p.z + E[12]) / d / wpp0, r = R[k]; // 离镜头多远、在屏幕上左右第几个像素
      const wpp = d * wpp0, px = px0 + (px1 - px0) * smooth(clamp((ds - 12) / (K.see[1] - 12), 0, 1)); r.b = b; r.wpp = wpp; r.S = clamp(px * wpp, K.size[0], K.size[1]) * (1 - 0.2 * Math.min(1, b.up)); r.x = vx; r.w = r.S / wpp; r.lv = 0;
      let top = 0; for (const [x0, x1, y] of this.hud) if (W2 + vx + r.w / 2 > x0 && W2 + vx - r.w / 2 < x1) top = Math.max(top, y); // 头顶正亮着提示条，它的底边在哪儿
      const yb = ((1 - (P[5] * (E[1] * _p.x + E[5] * _p.y + E[9] * _p.z + E[13])) / d + P[9]) * H) / 2, near = (q) => { let lv = 0; for (let i = 0; i < k; i++) if (Math.abs(R[i].x - vx) < (R[i].w + r.w) * q) lv = Math.max(lv, R[i].lv + 1); return lv; };
      r.lv = near(0.4); if (r.lv && top && yb - (up + r.S * (1 + 1.24 * r.lv)) / wpp < top) r.lv = near(0.25); // 叠上去会钻到提示条后面：错得开就并排，压着一点边也认得
      const need = top && !r.lv ? clamp((top + 4 - yb) * wpp + r.S + up, 0, up + r.S * 0.5) : 0; b.low = damp(b.low, need / r.S, 10, dt); b.up = damp(b.up, Math.min(r.lv, 2), 9, dt); k++; // 往下让到它底下来，最多压低到半块牌子贴地
    }
    while (k--) {
      const { b, S, wpp } = R[k], c = GREY[b.kind], lift = up + (b.up * 1.24 - b.low) * S + Math.sin(this.t * 2.6 + b.ph) * 0.06 * S;
      for (let i = b.n; i > 0; i--) { const s = b.s - b.back - i * K.step; if (s < v.s + 1.5) continue; const q = T.at(s); this._put(M.arrow, T.pos(s, b.x, 0.06, _q), c, b.a * (1 - (i - 1) * 0.14), q.h, Math.atan(q.slope), 1.15, 1.35, (this.t * 1.7 + i * 0.25) % 1); }
      if (b.kind !== 'ramp') this._put(M.ring, T.pos(b.s, b.x, 0.07, _q), c, b.a, T.at(b.s).h, Math.atan(T.at(b.s).slope), K.ring, K.ring, this.t * 0.9 + b.ph);
      T.pos(b.s - (b.kind === 'ramp' ? b.back - 1.5 : 0), b.x, 0, _p); this._put(M.stem, _p, c, b.a * clamp((b.s - v.s) / 6, 0, 1), 0, 0, Math.max(0.5, wpp * 5), Math.max(0.1, lift + S * 0.06), this.t + b.ph); this._put(M.sign, _p, c, b.a, lift + S * 0.5, Math.sin(this.t * 1.9 + b.ph) * 0.07, S * 0.8, S * 0.8, IDS.indexOf(b.kind));
    }
    if (v) for (const p of this.pops) { // 炸开：地上一圈光冲出去、一道光柱、牌子弹大了散掉。跟着车走，不留在身后
      const u = p.t / K.pop, e = 1 - (1 - u) ** 3, c = GREY[p.kind], o = T.at(v.s); T.pos(v.s + 1.2, v.x, 0.09 + v.h, _q); this._put(M.ring, _q, c, (1 - u) * 1.2, o.h, Math.atan(o.slope), 1.4 + 3.2 * e, 1.4 + 3.2 * e, 0.5);
      if (u < 0.6) this._put(M.beam, _q, c, (1 - u / 0.6) * 0.8, 0, 0, 1.5 + 1.2 * e, 5.5, 0); if (g.cam?.mode !== 'side') this._put(M.sign, _q, c, smooth(clamp((1 - u) * 2.2, 0, 1)), 3 + 0.6 * e, 0, 1.15 * (1 + 0.55 * Math.sin(Math.min(1, u * 2.4) * 2.2)), 1.15 * (1 + 0.55 * Math.sin(Math.min(1, u * 2.4) * 2.2)), IDS.indexOf(p.kind));
    }
    const m = this.mesh; m.geometry.instanceCount = this.n; if ((m.visible = this.n > 0)) for (const a of this.buf) { a.clearUpdateRanges(); a.addUpdateRange(0, this.n * 4); a.needsUpdate = true; }
  }
  /** iA 位置+画法　iB 颜色+浓淡　iC [朝向 | 抬高, 坡度 | 歪几度, 半宽, 半长或高]　iD.x 动画走到哪 / 第几格 */
  _put(mode, p, c, a, h, sl, w, l, u) {
    if (this.n >= MAX) return; const i = this.n++ * 4, [A, B, C, D] = this.arr;
    A[i] = p.x; A[i + 1] = p.y; A[i + 2] = p.z; A[i + 3] = mode; B[i] = c.r; B[i + 1] = c.g; B[i + 2] = c.b; B[i + 3] = a; C[i] = h; C[i + 1] = sl; C[i + 2] = w; C[i + 3] = l; D[i] = u;
  }
}

let _mat = null;
function material() {
  if (_mat) return _mat;
  _mat = new THREE.ShaderMaterial({
    uniforms: { map: { value: atlas() } }, transparent: true, depthWrite: false, fog: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    vertexShader: /* glsl */`attribute vec4 iA, iB, iC, iD; varying vec2 q; varying vec4 vC; varying vec3 vD;
      void main(){
        q = position.xy; vC = iB; vD = vec3(iA.w, iD.x, iC.w); float k = iA.w;
        if (k > 1.5 && k < 3.5) { // 贴在路面上：顺着路的方向和坡度
          vec3 f = vec3(sin(iC.x) * cos(iC.y), sin(iC.y), cos(iC.x) * cos(iC.y)), r = vec3(-cos(iC.x), 0., sin(iC.x)); gl_Position = projectionMatrix * modelViewMatrix * vec4(iA.xyz + r * q.x * iC.z + f * q.y * iC.w, 1.); gl_Position.z -= .0006 * gl_Position.w;
        } else if (k < .5) { // 牌子：正对镜头，挡在前头的车、隧道顶、坡都不遮它
          float c = cos(iC.y), s = sin(iC.y); vec4 m = modelViewMatrix * vec4(iA.xyz + vec3(0., iC.x, 0.), 1.); m.xy += vec2(c * q.x - s * q.y, s * q.x + c * q.y) * iC.z; gl_Position = projectionMatrix * m; gl_Position.z = -.96 * gl_Position.w;
        } else { vec4 m = modelViewMatrix * vec4(iA.xyz + vec3(0., (q.y * .5 + .5) * iC.w, 0.), 1.); m.x += q.x * iC.z; gl_Position = projectionMatrix * m; }
      }`,
    fragmentShader: /* glsl */`uniform sampler2D map; varying vec2 q; varying vec4 vC; varying vec3 vD;
      void main(){
        float k = vD.x, a = 0., g = 1.; vec3 c = vC.rgb;
        if (k < .5) { vec4 t = texture2D(map, vec2((q.x * .5 + .5 + vD.y) / ${IDS.length}., q.y * .5 + .5), -.6); gl_FragColor = vec4(t.rgb * t.a, t.a) * min(1., vC.a); return; }
        if (k < 1.5) { float x = abs(q.x), y = q.y * .5 + .5; a = max(smoothstep(.34, .2, x), .34 * (1. - x) * (1. - x)) * smoothstep(0., .04, y); c = mix(c, vec3(1.), .55 * smoothstep(.26, .05, x)); g = 1.1; }
        else if (k < 2.5) { float r = length(q), w = fwidth(r), t = atan(q.x, q.y) + vD.y, d = .55 + .45 * smoothstep(-.1, .1, sin(t * 4.)); a = smoothstep(1. + w, 1. - w, r) * smoothstep(.76 - w, .76 + w, r) * d + .2 * smoothstep(1., .2, r); c = mix(c, vec3(1.), .35 * smoothstep(.8, .92, r)); g = 1.25; }
        else if (k < 3.5) { float y = q.y + abs(q.x) * .8 - .1, w = fwidth(y); a = smoothstep(-.62 - w, -.62 + w, y) * smoothstep(.1 + w, .1 - w, y) * smoothstep(1., .94, abs(q.x)); float p = fract(vD.y); a *= .5 + .5 * smoothstep(.55, 1., abs(p * 2. - 1.)); c = mix(c, vec3(1.), .3); g = 1.15; }
        else { float x = 1. - abs(q.x), y = q.y * .5 + .5; a = x * x * (1. - y) * (1. - y) * smoothstep(0., .05, y); g = 1.6; c = mix(c, vec3(1.), .4 * x); }
        a = clamp(a * vC.a, 0., 1.); gl_FragColor = vec4(c * g * a, a);
      }`,
  }); _mat.userData.shared = true; return _mat;
}
/** 三块牌子排成一张贴图：外头一圈柔光、深色描边、白边、亮色底、白记号 */
function atlas() {
  const N = 256, c = document.createElement('canvas'); c.width = N * IDS.length; c.height = N; const x = c.getContext('2d');
  IDS.forEach((id, i) => {
    const G = GOODS[id], out = new Path2D(SIGN[id].out), u = 5; x.save(); x.beginPath(); x.rect(i * N, 0, N, N); x.clip(); x.translate(i * N + N / 2 - 16 * u, N / 2 - 16 * u); x.scale(u, u); x.lineJoin = 'round';
    x.shadowColor = G.color; x.shadowBlur = 20; x.strokeStyle = G.color; x.lineWidth = 10; x.stroke(out); x.stroke(out); x.shadowBlur = 0; x.shadowColor = 'transparent';
    x.strokeStyle = '#0b1220'; x.lineWidth = 11.4; x.stroke(out); x.strokeStyle = '#ffffff'; x.lineWidth = 5.2; x.stroke(out);
    const f = x.createLinearGradient(0, 0, 0, 32); f.addColorStop(0, G.color); f.addColorStop(0.6, G.color); f.addColorStop(1, '#' + new THREE.Color(G.color).lerp(new THREE.Color(G.deep), 0.6).getHexString()); x.fillStyle = f; x.fill(out);
    if (SIGN[id].mark) { const k = new Path2D(SIGN[id].mark); x.strokeStyle = G.deep; x.lineWidth = 3; x.stroke(k); x.fillStyle = '#ffffff'; x.fill(k); } x.restore();
  });
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; t.userData.shared = true; return t;
}
