// 门口的提示：站在盖着的房间门外就看得见、听得见。不照亮屋里，也不说是什么，只给一个去不去的理由。
//   gold 门缝漏金光   tick 小闹钟一秒摆一下   snore 飘 Z   red 红光来回扫   relic 一圈圈声波（声音归老物件自己出）
// 锁着的门也有提示，这样才选得出钻哪扇。空房什么都没有，这本身也是线索。一扇门最多同时两种，铃一响全撤。
// 全部门共用两次绘制：漏光一个网格，符号一个网格（贴图借盖板那张）。每扇门多亮、扫到哪儿、是第几秒，全在 uniform 里。
import * as THREE from 'three';
import { ROOM } from '../../data/tune/rooms.js';
import { clamp } from '../../core/util.js';

const H = ROOM.hint, MAX = 14, LEN = 6.2, WIDE = 5, SHOW = 2, ORDER = ['relic', 'gold', 'snore', 'red', 'tick'], SOUND = { tick: ['tick', H.tick, 0.5, 1], snore: ['snore', H.snore, 0.8, 1], red: ['laserhum', H.wave, 0.7, 1] }; // MAX 一家最多几扇有门板的门；SHOW 一扇门最多几种；SOUND 声音名、几秒一次、多响、音高
const BLEND = { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendEquation: THREE.AddEquation }; // 预乘：又能盖住地面又能发亮

export class Hints {
  constructor(S, doors, lids) {
    this.S = S; this.t = 0; this.list = []; this.say = { tick: 0, snore: 0, red: 0 }; this.near = { tick: 99, snore: 99, red: 99 };
    for (const D of doors.list) { if (D.kind === 'arch' || this.list.length >= MAX) continue; const r = D.rooms.find((q) => q.lid && q.hints.length); if (r) this.list.push({ D, r, a: Object.fromEntries(ORDER.map((k) => [k, 0])) }); }
    this.uA = Array.from({ length: MAX }, () => new THREE.Vector4()); this.uB = Array.from({ length: MAX }, () => new THREE.Vector4()); this.meshes = []; if (!this.list.length) return; this._leak(); this._signs(lids);
  }
  _add(geo, mat, name, order) { const m = new THREE.Mesh(geo, mat), S = this.S; m.name = name; m.frustumCulled = false; m.renderOrder = order; m.visible = false; S.scene.add(m); S.warm.push(m); this.meshes.push(m); return m; }
  /** 从 (x, z) 往一个方向走多远碰到墙 */
  _free(x, z, dx, dz, max) { const G = this.S.grid; let l = 0.3; while (l < max && G.los(x, z, x + dx * (l + 0.2), z + dz * (l + 0.2), 0.02)) l += 0.2; return Math.min(l, max); }

  // ---------------------------------------------------------------- 漏光：每扇门一片贴地的、一片竖着朝镜头的
  _leak() {
    const P = [], U = [], K = [], C = [], B = [], I = [], quad = (vs, uvs, k, i, hw, c, box) => { const b = P.length / 3; vs.forEach((v, j) => { P.push(...v); U.push(...uvs[j]); K.push(k, i, hw); C.push(...c); B.push(...box); }); I.push(b, b + 1, b + 2, b, b + 2, b + 3); };
    this.list.forEach(({ D, r }, i) => { // 贴地那片只铺到对面的墙：不会穿墙亮到别人屋里
      const d = D.ds[D.rooms.indexOf(r)], ox = -d.nx, oz = -d.nz, px = Math.abs(oz), pz = Math.abs(ox), x0 = D.x + ox * 0.36, z0 = D.z + oz * 0.36, L = this._free(D.x + ox * 0.6, D.z + oz * 0.6, ox, oz, LEN) + 0.2, mx = D.x + ox * 0.9, mz = D.z + oz * 0.9, a = this._free(mx, mz, -px, -pz, WIDE), b = this._free(mx, mz, px, pz, WIDE), hw = D.w / 2, at = (u, v) => [x0 + px * u + ox * v, 0.05, z0 + pz * u + oz * v];
      quad([at(-a, 0), at(-a, L), at(b, L), at(b, 0)], [[-a, 0], [-a, L], [b, L], [b, 0]], 0, i, hw, [0, 0, 0], [0, 0]);
      const hx = D.h ? hw : 0.3, hy = D.h ? 0.5 : 0.35 + hw * 0.7, wx = hx + 1.5, wy = hy + 1.5; quad([[-wx, -wy, 0], [wx, -wy, 0], [wx, wy, 0], [-wx, wy, 0]], [[-wx, -wy], [wx, -wy], [wx, wy], [-wx, wy]], 1, i, hw, [D.x + ox * 0.3, D.h ? 0.62 : 0.5, D.z + oz * 0.3], [hx, hy]);
    });
    this.leak = this._add(this._geo({ position: [P, 3], uv: [U, 2], aK: [K, 3], aC: [C, 3], aB: [B, 2] }, I), new THREE.ShaderMaterial({ ...BLEND, name: 'hintLeak', side: THREE.DoubleSide, uniforms: { uA: { value: this.uA }, uT: { value: 0 } },
      vertexShader: `attribute vec3 aK, aC; attribute vec2 aB; uniform vec4 uA[${MAX}]; varying vec2 v, vB; varying float vHw, vK; varying vec4 vA; void main(){ v = uv; vB = aB; vHw = aK.z; vK = aK.x; vA = uA[int(aK.y + .5)]; if (vA.x + vA.y < .004) { gl_Position = vec4(2., 2., 2., 1.); return; }
        if (aK.x < .5) { gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); return; } vec4 p = modelViewMatrix * vec4(aC, 1.); p.xy += position.xy; gl_Position = projectionMatrix * p; p.z += 2.2; vec4 q = projectionMatrix * p; gl_Position.z = q.z / q.w * gl_Position.w; }`, // 竖着的那片算深浅时往镜头挪近两米：不被门板和墙头切掉半截
      fragmentShader: `uniform float uT; varying vec2 v, vB; varying float vHw, vK; varying vec4 vA; float h1(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); }
        void main(){ vec3 c = vec3(0.); float A = 0., x = v.x, z = v.y;
          if (vK > .5) { float l = length(max(abs(v) - vB, 0.)), g = exp(-l * 2.7) * smoothstep(1.5, .7, l) * (l > 0. ? 1. : .35), a = atan(z, x); // 门缝四周一圈
            vec3 q = vec3(1., .56, .05) * vA.x * (.8 + .2 * sin(a * 24.) * sin(a * 11. + 1.)) + vec3(1., .05, .03) * vA.y * .7; c = q * g * .8; A = g * .4 * max(vA.x, vA.y); }
          else {
            if (vA.x > .003) { float hw = vHw - .1 + z * .34, e = 1. - smoothstep(hw * .62, hw, abs(x)), a = atan(x, z + 2.6), ray = smoothstep(.25, .7, (.5 + .5 * sin(a * 23. + .6)) * .7 + (.5 + .5 * sin(a * 41. + 2. + uT * .35)) * .3), s = clamp(e * mix(.6, 1.1, ray) * pow(max(0., 1. - z / 5.6), 1.25), 0., 1.), k = clamp(s * 1.5, 0., .92) * vA.x;
              c += mix(vec3(.70, .30, .006), vec3(1., .58, .04), clamp(s * 1.15, 0., 1.)) * k + vec3(.9, .60, .12) * exp(-z * 1.25) * e * .7 * vA.x; A = k; // 地上的光丝
              vec2 q = vec2(x, z) * 1.7, id = floor(q); float r = h1(id), l = length(q - id - .5) * 5.; c += vec3(1.8, 1.3, .55) * step(.72, r) * e * smoothstep(1., 0., l) * sin(fract(uT * .45 + r) * 3.1416) * vA.x * max(0., 1. - z / 6.); } // 闪点
            if (vA.y > .003) { float a = atan(x, z + .55), r = length(vec2(x, z + .55)), d = a - vA.z, dd = d * vA.w, tail = dd < 0. ? exp(dd * 2.1) : 1. - smoothstep(0., .035, dd), f = 1. - smoothstep(3., 6., r), line = exp(-abs(d) * r * 13.), w = smoothstep(0., .05, z), k = clamp((tail * .85 + line * .6) * f, 0., .94) * w * vA.y;
              c = c * (1. - k) + vec3(.80, .012, .008) * k + vec3(1.6, .10, .05) * line * f * w * vA.y; A = max(A, k); } // 扫光：前沿一条亮线，后面拖一片渐暗的红
          } if (A < .003) discard; gl_FragColor = vec4(c, A); }` }), 'hintLeak', 2);
  }
  _geo(attr, index) { const g = new THREE.BufferGeometry(); for (const k in attr) g.setAttribute(k, new THREE.Float32BufferAttribute(...attr[k])); g.setIndex(index); return g; }

  // ---------------------------------------------------------------- 符号：闹钟、三个 Z、声波圈，都正对镜头，飘在门上方
  _signs(lids) {
    const P = [], U = [], K = [], C = [], I = [], n = lids.sheet.n, cell = (name) => { const [x, y, w, h] = lids.sheet.at(name); return [x / n, 1 - (y + h) / n, (x + w) / n, 1 - y / n]; }, ck = cell('clock'), zz = cell('zzz');
    const add = (i, kind, ph, size, c, uv) => { const b = P.length / 3, s = size / 2; for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { P.push(x * s, y * s, 0); U.push(kind === 2 ? x : x < 0 ? uv[0] : uv[2], kind === 2 ? y : y < 0 ? uv[1] : uv[3]); K.push(i, kind, ph); C.push(...c); } I.push(b, b + 1, b + 2, b, b + 2, b + 3); };
    this.list.forEach(({ D, r }, i) => { const d = D.ds[D.rooms.indexOf(r)], x = D.x - d.nx * 0.5, z = D.z - d.nz * 0.5; if (r.hints.includes('relic')) add(i, 2, 0, 3.4, [x, 0.9, z]); if (r.hints.includes('tick')) add(i, 0, 0, 0.95, [x, 1.95, z], ck); if (r.hints.includes('snore')) for (let k = 0; k < 3; k++) add(i, 1, k / 3, 0.8, [x, 1.6, z], zz); }); if (!I.length) return;
    this.signs = this._add(this._geo({ position: [P, 3], uv: [U, 2], aK: [K, 3], aC: [C, 3] }, I), new THREE.ShaderMaterial({ ...BLEND, uniforms: { map: { value: lids.tex }, uB: { value: this.uB }, uT: { value: 0 } },
      vertexShader: `attribute vec3 aK, aC; uniform vec4 uB[${MAX}]; uniform float uT; varying vec2 v; varying float vA, vK, vW; void main(){ v = uv; vK = aK.y; vec4 a = uB[int(aK.x + .5)]; vA = aK.y < .5 ? a.x : aK.y < 1.5 ? a.y : a.z; vW = uT / ${H.wave.toFixed(2)}; if (vA < .004) { gl_Position = vec4(2., 2., 2., 1.); return; }
        vec2 q = position.xy, o = vec2(0.); if (aK.y < .5) { float s = fract(uT) < .5 ? 1. : -1., u = fract(uT * 2.), w = s * .24 * (1. - exp(-u * 9.) * cos(u * 20.)); q = mat2(cos(w), sin(w), -sin(w), cos(w)) * q * (1. + .14 * exp(-u * 10.)); } // 一秒摆一下，两头各顿一下
        else if (aK.y < 1.5) { float u = fract(uT / ${H.snore.toFixed(2)} + aK.z); q *= .45 + u * .75; o = vec2(sin(u * 6.3 + aK.z * 4.) * .18 + u * .55, u * 1.25); vA *= smoothstep(0., .12, u) * smoothstep(1., .7, u); }
        vec4 p = modelViewMatrix * vec4(aC, 1.); p.xy += q + o; gl_Position = projectionMatrix * p; p.z += 2.2; vec4 c = projectionMatrix * p; gl_Position.z = c.z / c.w * gl_Position.w; }`,
      fragmentShader: `uniform sampler2D map; varying vec2 v; varying float vA, vK, vW; void main(){ if (vK < 1.5) { vec4 c = texture2D(map, v); if (c.a < .01) discard; gl_FragColor = vec4(c.rgb * 1.15, 1.) * c.a * vA; return; }
        float r = length(v), g = 0.; for (int i = 0; i < 3; i++) { float u = fract(vW / 3. + float(i) / 3.); g += (1. - smoothstep(.022, .05, abs(r - u))) * smoothstep(1., .55, u) * smoothstep(.12, .3, u); } g = min(1., g) * vA; if (g < .01) discard; gl_FragColor = vec4(vec3(1., .90, .56) * 1.2 * g, g * .75); }` }), 'hintSign', 6);
  }

  // ---------------------------------------------------------------- 每帧
  /** 铃一响全撤 */
  bell() { this.off = true; }
  update(dt) {
    if (!this.list.length || this.gone) return; const S = this.S, P = S.player.pos, me = S.areas.at(P.x, P.z), T = S.api.relic; this.t += dt; let lit = 0, sign = 0; const near = this.near, on = S.phase === 'play' && !this.off; near.tick = near.snore = near.red = 99;
    this.list.forEach((q, i) => {
      const { D, r, a } = q, d = on && r.hid && !r.go && me !== r ? this.gap(D, P) : 99; let n = 0; for (const k of ORDER) {
        const has = r.hints.includes(k) && n < SHOW && !(k === 'relic' && T && !S.areas.under(T.x, T.z)); if (has) n++; const want = !has ? 0 : d < (k === 'relic' ? H.relicR : H.r) ? 1 : k === 'relic' && d < 90 && T?.night > 1 ? H.far : 0; a[k] += clamp(want - a[k], -dt / H.fade, dt / H.fade); if (want === 1 && k in near) near[k] = Math.min(near[k], d); if (k === 'gold' || k === 'red') lit = Math.max(lit, a[k]); else sign = Math.max(sign, a[k]);
      }
      const w = this.t * 1.9 + i; this.uA[i].set(a.gold * (0.9 + 0.1 * Math.sin(this.t * 2.6 + i)), a.red, Math.sin(w) * 0.85, Math.cos(w) < 0 ? -1 : 1); this.uB[i].set(a.tick, a.snore, a.relic, 0);
    });
    if (this.leak) { this.leak.visible = lit > 0.004; this.leak.material.uniforms.uT.value = this.t; } if (this.signs) { this.signs.visible = sign > 0.004; this.signs.material.uniforms.uT.value = this.t; }
    if (this.off && !lit && !sign) this.gone = true;
    for (const k in near) { this.say[k] -= dt; if (near[k] > 90 || this.say[k] > 0) continue; const [name, every, vol, rate] = SOUND[k]; this.say[k] = every; S.audio.play(name, { vol: vol * (1 - (near[k] / H.r) * 0.75), rate }); }
  }
  gap(D, p) { return Math.hypot(p.x - clamp(p.x, D.x0, D.x1), p.z - clamp(p.z, D.z0, D.z1)); }
}
