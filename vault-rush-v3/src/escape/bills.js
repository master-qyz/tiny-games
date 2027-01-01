// 漫天的钞票：一整池合成一次绘制。一张票子从车里喷出来到落地躺平，整条路线在撒出去那一刻就定了，之后全由显卡自己算，CPU 每帧零开销。
// 两种票子：fly 喷上天、慢慢飘、落在路面上躺一会儿；home 飞去一个定点挂住（路灯、阳台上的伞、帽子里）。
// 着色器里管着两件硬规矩：一张也不许飘到车头前面去；挡着前路那一块视线的缩小，让人看得见路。
import * as THREE from 'three';
import { billMat } from '../art/materials.js';
import { clamp, makeRng, smooth } from '../core/util.js';

const DRAG = 1.5; // 刚喷出来那股劲多快散掉（每秒）
/** 票子的样子：平躺在 XZ 面上，长边 1，带一点卷 */
export function billGeo(nx = 3, curl = 0.1) {
  const g = new THREE.PlaneGeometry(1, 0.46, nx, 1), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i); p.setZ(i, curl * Math.sin(x * 5.2 + 0.5) + curl * 0.7 * Math.max(0, x + y - 0.3)); }
  g.rotateX(-Math.PI / 2); g.computeVertexNormals(); return g;
}

export class Bills {
  constructor(g, cap) {
    // end 先给 0.2 秒：进场头几帧就画（一张都看不见），贴图和四份数据趁黑幕先传上去
    this.g = g; this.cap = cap; this.i = this.n = this.lo = this.used = 0; this.t = 0; this.end = 0.2; this.show = 0; this.rng = makeRng((g.run.seed ^ 0xca54) >>> 0); // 只管好看，自己一串随机数
    const T = g.pal.T, b = billGeo(), geo = new THREE.InstancedBufferGeometry(); geo.index = b.index; for (const k of ['position', 'normal', 'uv']) geo.setAttribute(k, b.attributes[k]);
    this.A = ['iP', 'iV', 'iB', 'iC'].map((n) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4); a.setUsage(THREE.DynamicDrawUsage); geo.setAttribute(n, a); return a; }); this.A[0].array.fill(-1e4); this.sent = 0; this.A[3].onUpload(() => { this.n = this.sent = 0; }); // 四份里最后一份传完，才算真送到显卡
    geo.instanceCount = cap;
    const lit = new THREE.Color(T.key[0]).multiplyScalar(T.night ? 0.95 : 1.05), amb = new THREE.Color(T.hemi[0]).multiplyScalar(T.night ? 1.15 : 0.7);
    this.u = { uT: { value: 0 }, uVan: { value: new THREE.Vector3() }, uDir: { value: new THREE.Vector3(0, 0, 1) }, uHole: { value: new THREE.Vector4(0, 0, 0, 1) }, uSelf: { value: new THREE.Vector4(0, 0, 0, 0.2) }, map: { value: billMat.map }, lit: { value: lit }, amb: { value: amb } };
    const m = (this.mesh = new THREE.Mesh(geo, new THREE.ShaderMaterial({
      side: THREE.DoubleSide, fog: false, uniforms: this.u,
      vertexShader: `attribute vec4 iP, iV, iB, iC; uniform float uT; uniform vec3 uVan, uDir; uniform vec4 uHole, uSelf; varying vec2 vU; varying vec3 vN; varying float vK;
        mat3 rx(float a){ float s = sin(a), c = cos(a); return mat3(1., 0., 0., 0., c, s, 0., -s, c); } mat3 ry(float a){ float s = sin(a), c = cos(a); return mat3(c, 0., -s, 0., 1., 0., s, 0., c); } mat3 rz(float a){ float s = sin(a), c = cos(a); return mat3(c, s, 0., -s, c, 0., 0., 0., 1.); }
        void main(){ vU = uv; float age = uT - iP.w, sd = iB.z, tl = iV.w, t = clamp(age, 0., tl), size = iC.x, life = iC.y; if (age < 0. || age >= life) { gl_Position = vec4(2., 2., 2., 1.); return; } vec3 w; mat3 M;
          if (iC.z < .5) { // 喷出去：一股劲很快散掉，剩下的随车尾的风带一段，再慢慢飘下来
            float e = (1. - exp(-${DRAG.toFixed(2)} * t)) / ${DRAG.toFixed(2)}, b = (1. - exp(-iC.w * t)) / iC.w, vt = 1.15 + sd * .75, air = smoothstep(.35, 1.2, t) * smoothstep(0., .6, tl - t);
            w = iP.xyz + vec3(iV.x * e + iB.x * b, (iV.y + vt) * e - vt * t, iV.z * e + iB.y * b); w += vec3(sin(t * (2.1 + sd) + sd * 41.), .3 * sin(t * 4.3 + sd * 17.), cos(t * (1.7 + sd) + sd * 23.)) * .55 * air;
            float F = 2.8 + 9. * fract(sd * 5.3) * smoothstep(.1, .75, age), d = dot(w - uVan, uDir) + F + 3.2; if (age < tl && d > 0.) { // 面包车一刹车，跟着飘的票子不许超到前头去：每张认一个跟车的距离（3 到 12 米），从车尾一直铺到镜头跟前；挤着的往两边、往天上炸开
              float g = d - 3.2 + 3.2 * exp(-d / 3.2), k = smoothstep(0., .6, tl - t); w += uDir * -g; w += vec3(uDir.z, 0., -uDir.x) * (fract(sd * 13.7) - .5) * min(g * 1.1, 8.) * k; w.y += fract(sd * 7.9) * min(g * .45, 3.6) * k; }
            float a = t - tl, r = age > tl ? .05 * sin(age * 3. + sd * 30.) : 0.; M = ry(sd * 40. + a * 1.1) * rx(a * (4.5 + sd * 5.) + r) * rz(a * (1.5 + sd * 3.)); // 落地那一刻正好翻平
          } else { // 飞去定点挂住：到了以后在风里一扇一扇
            float u = t / tl, h = 1. - u; w = mix(iP.xyz, iV.xyz, u * u * (3. - 2. * u)); w.y += 4. * u * h * iB.x; float k = age > tl ? 1. : 0.; M = ry(sd * 6.28 + h * 5.) * rz(1.15 * iB.y + h * 9. + k * .35 * sin(age * (7. + sd * 4.) + sd * 20.)) * rx(h * 7.); }
          float s = size * min(1., .25 + age * 9.) * step(0., age) * clamp((life - age) * 3., 0., 1.); if (s < 1e-3) { gl_Position = vec4(2., 2., 2., 1.); return; }
          s *= smoothstep(1., -1.2, dot(w - uVan, uDir)) * smoothstep(1.4, 4.6, distance(w, cameraPosition)); // 车头前面一张都没有；快贴上镜头的收小
          vec4 c = projectionMatrix * viewMatrix * vec4(w, 1.); vec2 q = (c.xy / max(.1, c.w) - uHole.xy) * vec2(uHole.w, 1.); s *= 1. - uHole.z * smoothstep(.34, .1, length(q * vec2(.8, 1.5))); // 前路那一块视线
          q = (c.xy / max(.1, c.w) - uSelf.xy) * vec2(uHole.w, 1.); s *= 1. - uSelf.z * smoothstep(uSelf.w * 1.12, uSelf.w * .55, length(q)); // 自己的车：头一下让它糊满，之后得看得见在哪儿
          vec3 p = M * (position * s); vN = M * normal; vK = .86 + .28 * fract(sd * 7.31); gl_Position = projectionMatrix * viewMatrix * vec4(w + p, 1.); }`,
      fragmentShader: `uniform sampler2D map; uniform vec3 lit, amb; varying vec2 vU; varying vec3 vN; varying float vK;
        void main(){ vec3 n = normalize(vN), c = texture2D(map, vU).rgb; float d = abs(dot(n, normalize(vec3(.35, .8, .45)))); gl_FragColor = vec4(c * vK * (amb + lit * (.35 + .75 * d)), 1.);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    }))); m.frustumCulled = false; m.visible = false; m.name = 'bills'; g.scene.add(m);
    m.onBeforeRender = (r, s, cam) => { this.u.uHole.value.z = cam === g.camera ? 0.72 : 0; this.u.uSelf.value.z = cam === g.camera ? this.show : 0; m.material.uniformsNeedUpdate = true; }; // 后视镜里不用让路
  }
  _put(px, py, pz, vx, vy, vz, tl, bx, bz, size, life, kind, dec, sd, delay = 0) {
    // 上一阵钱已经落完，下一阵从头写。绕回池头时仍画全段，由显卡按寿命收票。
    if (this.t >= this.end) this.i = this.used = this.sent = this.n = 0;
    this.used = Math.max(this.used, this.i + 1);
    const i = this.i, o = i * 4, [P, V, B, C] = this.A; this.i = (i + 1) % this.cap; const t0 = this.t + delay; let a = P.array; a[o] = px; a[o + 1] = py; a[o + 2] = pz; a[o + 3] = t0; a = V.array; a[o] = vx; a[o + 1] = vy; a[o + 2] = vz; a[o + 3] = tl; a = B.array; a[o] = bx; a[o + 1] = bz; a[o + 2] = sd; a[o + 3] = 0; a = C.array; a[o] = size; a[o + 1] = life; a[o + 2] = kind; a[o + 3] = dec;
    if (this.n === 0) this.lo = i; this.n++; this.end = Math.max(this.end, t0 + life);
  }
  /**
   * 喷一张。都是路面坐标：vs 沿路、vx 向右、vy 向上（自己那股劲）；ride 跟着车尾的风走多快（米/秒），dec 那股风每秒散掉几成
   * @param rest 落地以后躺几秒
   */
  fly(s, x, y, vs, vx, vy, ride, dec, size, rest) {
    const T = this.g.track, o = T.at(s), h = o.h, sn = Math.sin(h), cs = Math.cos(h), e0 = o.y, w = o.w, px = o.x - cs * x, pz = o.z + sn * x, lim = w + (this.g.R.edge === 'street' ? 4 : 1.3); // 别飘进楼里、飘出护栏
    const xe = Math.max(-lim, Math.min(lim, x + vx / DRAG)); vx = (xe - x) * DRAG;
    // 哪一刻落地：路有坡，先按大概的落点取地面高度，再二分
    const sd = this.rng(), vt = 1.15 + sd * 0.75; let fl = T.elev(s + vs / DRAG + (ride / dec) * 0.7) + (Math.abs(xe) > w ? 0.2 : 0.045) - e0, a = 0.05, b = 9; const Y = (t) => y + ((vy + vt) * (1 - Math.exp(-DRAG * t))) / DRAG - vt * t;
    for (let i = 0; i < 12; i++) { const m = (a + b) / 2; if (Y(m) > fl) a = m; else b = m; }
    this._put(px, e0 + y, pz, sn * vs - cs * vx, vy, cs * vs + sn * vx, a, sn * ride, cs * ride, size, a + rest, 0, dec, sd);
  }
  /** 从 (s,x,y) 飞去 (s1,x1,y1) 挂住 stay 秒。arc 抛多高，hang 1 = 竖着耷拉 0 = 平放 */
  home(s, x, y, s1, x1, y1, secs, stay, arc, hang, size, delay = 0) {
    const T = this.g.track, a = T.at(s), ax = a.x - Math.cos(a.h) * x, ay = a.y + y, az = a.z + Math.sin(a.h) * x, b = T.at(s1);
    this._put(ax, ay, az, b.x - Math.cos(b.h) * x1, b.y + y1, b.z + Math.sin(b.h) * x1, secs, arc, hang, size, secs + stay, 1, 1, this.rng(), delay);
  }
  update(dt) {
    this.t += dt; const m = this.mesh;
    if (this.n > this.sent) { // 只传新写的那几张。掉帧时一次画面要走好几步逻辑，没传上去的得攒着一起传，见 onUpload
      const k = Math.min(this.n, this.cap), e = this.lo + k; this.sent = this.n; for (const A of this.A) { A.clearUpdateRanges(); A.addUpdateRange(this.lo * 4, Math.min(k, this.cap - this.lo) * 4); if (e > this.cap) A.addUpdateRange(0, (e - this.cap) * 4); A.needsUpdate = true; }
    }
    m.geometry.instanceCount = Math.max(1, this.used);
    if (!(m.visible = this.t < this.end || this.g.storm?.warm > 0)) return;
    const g = this.g, v = g.van, o = g.track.at(v.s), u = this.u; u.uT.value = this.t; u.uVan.value.set(o.x - Math.cos(o.h) * v.x, o.y + v.h + 1, o.z + Math.sin(o.h) * v.x); u.uDir.value.set(Math.sin(o.h), 0, Math.cos(o.h));
  }
  /** 镜头摆好以后：前方 26 米的路面、自己的车投在屏幕哪儿。since 撒完几秒了 */
  aim(cam, p, since) {
    const S = this.u.uSelf.value, v = this.g.van; this.show = 0.8 * smooth(clamp((since - 0.3) / 0.4, 0, 1)); this.g.track.pos(v.s - 1.5, v.x, v.h + 3.2, p).project(cam); const top = p.y; this.g.track.pos(v.s - 1.5, v.x, v.h, p).project(cam); S.set(p.x, (p.y + top) / 2, S.z, clamp((top - p.y) * 0.62, 0.05, 0.5));
    const H = this.u.uHole.value; this.g.track.pos(this.g.van.s + 26, this.g.van.x * 0.6, 1.2, p).project(cam); H.x = p.x; H.y = p.y; H.w = Math.min(1.6, cam.aspect * 0.9); }
}
