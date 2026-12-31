// 盖板：没进过的房间上面铺一层蓝图翻板，从门口往里一排排翻开。全场的盖板是一个网格、一次绘制，翻的动作全在顶点着色器里算，每间只改三个数。
// 盖板上还躺着一层贴纸（图签、门口的箭头或挂锁、听诊器画的记号），和翻板同一个网格、同一张贴图，跟着一起翻没；换一张贴纸只改那四个角的贴图坐标。
// 图案在 paint.js；什么时候翻开由 index.js 说了算，这里只管样子。
import * as THREE from 'three';
import { ROOM } from '../../data/tune/rooms.js';
import { clamp } from '../../core/util.js';
import { BG, LABEL, sheet } from './paint.js';

const T = ROOM.lid, MAX = 6, MARKS = 4, UP = 0.022, F = ROOM.steps, _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3(1, 1, 1), Y = new THREE.Vector3(0, 1, 0); // MAX 一家最多几间房；MARKS 一间最多几个记号；UP 贴纸比盖板高多少

/** 一间屋里的家具哪儿高过盖板：按一米一格记最高的顶点 → [[x, z, 高], …]。盖板边框外头的（挂在墙上的）不算 */
export function heights(r) {
  const by = new Map(), v = new THREE.Vector3(), note = () => { if (v.y <= T.top || v.x < r.x0 || v.x > r.x1 || v.z < r.z0 || v.z > r.z1) return; const k = Math.floor(v.x) + ',' + Math.floor(v.z), q = by.get(k); if (!q) by.set(k, [v.x, v.z, v.y]); else if (v.y > q[2]) q[2] = v.y; };
  for (const root of [r.grp, ...r.objs, ...r.traps]) { root.updateMatrixWorld(true); root.traverse((m) => { const p = m.geometry?.attributes.position; if (p && !m.isInstancedMesh) for (let i = 0; i < p.count; i += 2) { v.fromBufferAttribute(p, i).applyMatrix4(m.matrixWorld); note(); } }); }
  return [...by.values()];
}
/** 从 r.from 往里翻，家具每一刻最多长到几成才不会顶穿还没翻的盖板 → [[到几秒, 上限], …]，时间从早到晚 */
export function waits(r) { let k = 1.2; return r.tall.map(([x, z, h]) => [Math.hypot(x - r.from.x, z - r.from.z) / T.speed + T.flip * 0.35, T.top / h]).sort((a, b) => b[0] - a[0]).map(([t, q]) => [t, (k = Math.min(k, q))]).reverse(); }

export class Lids {
  /** rooms：要盖的那几间（S.areas.rooms 里 lid 的） */
  constructor(S, rooms) {
    this.S = S; this.rooms = rooms; this.sheet = sheet(rooms, T.n); const t = (this.tex = new THREE.CanvasTexture(this.sheet.cv)); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = S.engine.tier > 1 ? 8 : 4; this.slot = new Map(rooms.map((r) => [r, { doors: new Map(), marks: [] }]));
    this.at = Array.from({ length: MAX }, () => new THREE.Vector3(0, 0, -1)); // x z 从哪儿翻起，z 分量 = 翻了几秒，-1 = 盖着
    const m = new THREE.ShaderMaterial({
      uniforms: { map: { value: t }, uA: { value: this.at }, uK: { value: new THREE.Color(1, 1, 1) }, uB: { value: new THREE.Color(T.back) }, uG: { value: new THREE.Color(BG) } },
      vertexShader: `attribute vec3 aC; attribute vec2 aK; uniform vec3 uA[${MAX}]; varying vec2 vUv; varying float vS, vG;
        void main(){ vUv = uv; vec3 p = position, n = normal, A = uA[int(aK.y + .5)]; vec2 d = aC.xz - A.xy; float l = length(d), k = A.z < 0. ? 0. : clamp((A.z - l / ${T.speed.toFixed(1)}) / ${T.flip.toFixed(2)}, 0., 1.);
          if (aK.x > 1.5) { p *= 1. - smoothstep(0., .5, k); p.y += k * .4; vS = 1.; vG = 0.; } // 贴纸
          else if (aK.x > .5) { p.y *= 1. - k; vS = 1.; vG = 0.; } // 帘子
          else if (aK.x > .1 && A.z < 0.) { p = vec3(0.); vS = 1.; vG = 0.; } // 两块翻板挨着的侧面：没开始翻就不画
          else { d = l > .01 ? d / l : vec2(0., 1.); float a = k * k * (3. - 2. * k) * 2.7, c = cos(a), s = sin(a); vec3 ax = vec3(d.y, 0., -d.x); // 绕着和波前平行的轴翻
            p = p * c + cross(ax, p) * s + ax * dot(ax, p) * (1. - c); n = n * c + cross(ax, n) * s + ax * dot(ax, n) * (1. - c); p *= 1. - smoothstep(.62, 1., k); p.y += sin(k * 3.1416) * .55; p.xz += d * k * .35;
            vS = mix(1., .74 + .26 * n.y + .1 * n.z, smoothstep(0., .04, k)); vG = normal.y > .5 ? 0. : normal.y < -.5 ? smoothstep(0., .04, k) : -1.; } // 侧面用底色，反面用背面的颜色
          gl_Position = projectionMatrix * modelViewMatrix * vec4(aC + p, 1.); }`,
      fragmentShader: 'uniform sampler2D map; uniform vec3 uK, uB, uG; varying vec2 vUv; varying float vS, vG; void main(){ vec4 c = texture2D(map, vUv); if (vG == 0. && c.a < .5) discard; gl_FragColor = vec4((vG < 0. ? uG : mix(c.rgb, uB, vG)) * vS * uK, 1.); }',
    });
    this.mesh = new THREE.Mesh(this._geo(), m); this.mesh.name = 'lids'; this.mesh.frustumCulled = false; S.scene.add(this.mesh); S.rf.hide.push(this.mesh); this._feet();
  }
  /** 图集里一格的四个角 [左上 左下 右下 右上]，null = 空贴纸 */
  _uv(name) { const n = this.sheet.n, c = name ? this.sheet.at(name) : null; if (!c) return Array(4).fill([1, 1]); const [x, y, w, h] = c; return [[x, y], [x, y + h], [x + w, y + h], [x + w, y]].map(([a, b]) => [clamp(a, 0, n), b]); }
  _geo() {
    const P = [], N = [], U = [], C = [], K = [], I = [], top = T.top, n = this.sheet.n, z4 = Array(4).fill([1, 1]);
    const quad = (i, c, vs, nn, uvs, k) => { const b = P.length / 3; vs.forEach((v, j) => { P.push(...v); N.push(...nn); U.push(uvs[j][0] / n, 1 - uvs[j][1] / n); C.push(...c); K.push(k, i); }); I.push(b, b + 1, b + 2, b, b + 2, b + 3); return b; };
    /** 躺着的贴纸：w×d 米，a 转多少（0 = 上边朝北） */
    const lay = (i, x, z, w, d, name, a = 0) => { const c = Math.cos(a), s = Math.sin(a), q = (u, v) => [u * c + v * s, 0, -u * s + v * c]; return quad(i, [x, top + UP, z], [q(-w / 2, -d / 2), q(-w / 2, d / 2), q(w / 2, d / 2), q(w / 2, -d / 2)], [0, 1, 0], this._uv(name), 2); };
    /** 两块翻板挨着的侧面几乎正对镜头，又和板面共一条边，盖着的时候会顺着接缝透出一截截深色细线：标上记号，开始翻了才画 */
    const HID = 0.25, fit = (v) => Math.round(v * 1024) / 1024; // fit：板的位置落在 1/1024 米上，中心加半宽没有舍入误差，相邻两块的边严丝合缝，不漏针眼
    this.rooms.forEach((r, ri) => {
      const W = r.x1 - r.x0, D = r.z1 - r.z0, nx = Math.max(1, Math.round(W / T.tile)), nz = Math.max(1, Math.round(D / T.tile)), a = fit(W / nx / 2), b = fit(D / nz / 2), x0 = fit(r.x0), z0 = fit(r.z0), th = fit(T.thick), [ux, uy, uw, uh] = this.sheet.at(r), at = this.slot.get(r);
      for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
        const c = [x0 + (2 * i + 1) * a, top - th, z0 + (2 * j + 1) * b], hid = (e) => (e ? 0 : HID), u0 = ux + (i / nx) * uw, u1 = ux + ((i + 1) / nx) * uw, v0 = uy + (j / nz) * uh, v1 = uy + ((j + 1) / nz) * uh;
        quad(ri, c, [[-a, th, -b], [-a, th, b], [a, th, b], [a, th, -b]], [0, 1, 0], [[u0, v0], [u0, v1], [u1, v1], [u1, v0]], 0); quad(ri, c, [[-a, -th, b], [-a, -th, -b], [a, -th, -b], [a, -th, b]], [0, -1, 0], z4, 0);
        quad(ri, c, [[-a, -th, b], [a, -th, b], [a, th, b], [-a, th, b]], [0, 0, 1], z4, hid(j === nz - 1)); quad(ri, c, [[a, -th, -b], [-a, -th, -b], [-a, th, -b], [a, th, -b]], [0, 0, -1], z4, hid(j === 0));
        quad(ri, c, [[a, -th, b], [a, -th, -b], [a, th, -b], [a, th, b]], [1, 0, 0], z4, hid(i === nx - 1)); quad(ri, c, [[-a, -th, -b], [-a, -th, b], [-a, th, b], [-a, th, -b]], [-1, 0, 0], z4, hid(i === 0));
      }
      // 图签写在门边，不写在正中：人在走廊里只看得见房间靠门的三四米
      const G = this.S.grid, m = r.map.at || [(r.map.r[0] + r.map.r[2]) / 2, (r.map.r[1] + r.map.r[3]) / 2], lw = Math.min(LABEL.m, W - 0.3), lh = (lw * LABEL.h) / LABEL.w, lx = clamp(G.X(m[0]), r.x0 + lw / 2 + 0.15, r.x1 - lw / 2 - 0.15), lz = clamp(G.Z(m[1]), r.z0 + lh / 2 + 0.2, r.z1 - lh / 2 - 0.2);
      lay(ri, lx, lz, lw, lh, 'label:' + r.id); const under = lz + lh / 2 + 0.95 < r.z1 ? 1 : -1; for (let i = 0; i < MARKS; i++) at.marks.push({ b: lay(ri, lx + (i - (MARKS - 1) / 2) * 0.82, lz + under * (lh / 2 + 0.48), 0.74, 0.74, null), name: null });
      for (const d of r.doors) { // 门口一个朝里的白箭头；锁着的画挂锁，开了再换
        const x = clamp(d.nx ? (d.nx > 0 ? r.x0 : r.x1) + d.nx * 0.62 : d.x, r.x0 + 0.5, r.x1 - 0.5), z = clamp(d.nz ? (d.nz > 0 ? r.z0 : r.z1) + d.nz * 0.62 : d.z, r.z0 + 0.5, r.z1 - 0.5), locked = d.state === 'locked', far = Math.abs(x - lx) > lw / 2 + 0.35 || Math.abs(z - lz) > lh / 2 + 0.4; if (!far) continue;
        at.doors.set(d, [lay(ri, x, z, 0.72, 0.72, locked ? 'lock' : null), lay(ri, x, z, 0.72, 0.72, locked ? null : 'arrow', d.nx ? (d.nx > 0 ? 0 : Math.PI) : d.nz > 0 ? -Math.PI / 2 : Math.PI / 2)]);
      }
      for (const d of r.doors) { if (d.side === 'N') continue; const S = d.side === 'S', l = (S ? d.x1 - d.x0 : d.z1 - d.z0) / 2, s = d.side === 'E' ? 1 : -1, c = [S ? d.x : d.side === 'W' ? r.x0 : r.x1, 0, S ? r.z1 : d.z], [X, V, dw, dh] = this.sheet.at('veil'); // 朝北的门洞镜头看不见正面，不做
        quad(ri, c, S ? [[-l, 0, 0], [l, 0, 0], [l, top, 0], [-l, top, 0]] : [[0, 0, l * s], [0, 0, -l * s], [0, top, -l * s], [0, top, l * s]], S ? [0, 0, 1] : [s, 0, 0], [[X + 1, V + dh - 1], [X + dw - 1, V + dh - 1], [X + dw - 1, V + 1], [X + 1, V + 1]], 1); }
    });
    const g = new THREE.BufferGeometry(); for (const [k, a, s] of [['position', P, 3], ['normal', N, 3], ['uv', U, 2], ['aC', C, 3], ['aK', K, 2]]) g.setAttribute(k, new THREE.Float32BufferAttribute(a, s)); g.setIndex(I); return g;
  }
  _stick(b, name) { const a = this.mesh.geometry.attributes.uv, n = this.sheet.n; this._uv(name).forEach(([u, v], j) => a.setXY(b + j, u / n, 1 - v / n)); a.addUpdateRange(b * a.itemSize, 4 * a.itemSize); a.needsUpdate = true; // 只换这一张贴纸的四个角
  }
  /** 图签旁边的记号：听诊器听出来的、黑客翻出来的、放大镜认的。同一样只画一次，最多四个 */
  mark(r, names) { const q = this.slot.get(r)?.marks; if (!q) return; for (const k of names) { if (!this.sheet.at(k) || q.some((m) => m.name === k)) continue; const m = q.find((o) => !o.name); if (!m) return; m.name = k; this._stick(m.b, k); } }
  /** 这间的锁开了：门口的挂锁换成箭头。隔壁还锁着的内门照旧 */
  lockOff(r) { for (const [q, at] of this.slot) for (const [d, [lock, arrow]] of at.doors) if ((q === r || d.kind === 'arch') && d.state !== 'locked') { this._stick(lock, null); this._stick(arrow, 'arrow'); } }

  // ---------------------------------------------------------------- 保安的脚印
  _feet() {
    const [x, y, w, h] = this.sheet.at('foot'), n = this.sheet.n, g = new THREE.PlaneGeometry(0.3, 0.44).rotateX(-Math.PI / 2), uv = g.attributes.uv; for (let i = 0; i < 4; i++) uv.setXY(i, (x + uv.getX(i) * w) / n, 1 - (y + (1 - uv.getY(i)) * h) / n);
    this.born = new THREE.InstancedBufferAttribute(new Float32Array(F.n).fill(-99), 1); g.setAttribute('aT', this.born);
    const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { map: { value: this.tex }, uT: { value: 0 } }, vertexShader: 'attribute float aT; uniform float uT; varying vec2 vUv; varying float vA; void main(){ vUv = uv; float u = uT - aT; vA = u < 0. ? 0. : 1. - smoothstep(' + (F.life * 0.45).toFixed(2) + ', ' + F.life.toFixed(2) + ', u); vec3 p = position * (vA > 0. ? 1. + .6 * exp(-u * 14.) : 0.); gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(p, 1.); }', fragmentShader: 'uniform sampler2D map; varying vec2 vUv; varying float vA; void main(){ vec4 c = texture2D(map, vUv); gl_FragColor = vec4(c.rgb * 1.25, c.a * vA); }' });
    const M = (this.feet = new THREE.InstancedMesh(g, m, F.n)); M.name = 'steps'; M.frustumCulled = false; M.visible = false; M.renderOrder = 2; this.S.scene.add(M); this.S.warm.push(M); this.S.rf.hide.push(M); this.fi = 0; this.last = -99; for (let i = 0; i < F.n; i++) M.setMatrixAt(i, _m.makeScale(0, 0, 0));
  }
  /** 盖板上印一只红脚印。foot 0 左 1 右 */
  steps(x, z, yaw, foot) {
    const M = this.feet, i = (this.fi = (this.fi + 1) % F.n), s = foot ? 0.15 : -0.15; _q.setFromAxisAngle(Y, yaw + Math.PI); _p.set(x + Math.cos(yaw) * s, T.top + UP * 2, z - Math.sin(yaw) * s); M.setMatrixAt(i, _m.compose(_p, _q, _s)); M.instanceMatrix.needsUpdate = true; this.born.setX(i, this.S.t); this.born.needsUpdate = true; this.last = this.S.t;
  }

  // ---------------------------------------------------------------- 每帧
  /** 这间从 (x, z) 开始翻，t 是翻了几秒 */
  flip(r, x, z, t) { const i = this.rooms.indexOf(r); if (i >= 0) this.at[i].set(x, z, t); if (t === 0) this.born.array.fill(-99); }
  /** 一间全翻完要几秒 */
  span(r) { return Math.hypot(r.x1 - r.x0, r.z1 - r.z0) / T.speed + T.flip; }
  /** 警报、天色压下来的时候跟着变暗。done = 全翻完了，整个网格不再画 */
  update(al, k = 1, done = false) { const M = this.feet; if (M.visible !== this.S.t - this.last < F.life) M.visible = !M.visible; M.material.uniforms.uT.value = this.S.t; this.mesh.visible = !done; this.mesh.material.uniforms.uK.value.setRGB((1 - al * 0.42) * k, (1 - al * 0.66) * k, (1 - al * 0.62) * k); }
  dispose() { this.tex.dispose(); }
}
