// 吞金港看得见的：六只箱子和箱门、箱顶号码和轻重牌、龙门吊（大梁、小车、吊钩、绳子）、舱单大牌子、操作台的电和操纵杆、怪货、雨、水花、探照灯、闪电。
// 规则和状态全在 port.js / portCrane.js，这里每帧只看它们摆样子。箱子、吊车、牌子上的杠都是 toyMat 的普通网格，由 ToyBatch 收进全场那一次绘制；另占绘制的只有牌子上的字、雨、水花、两束探照灯。没有默认导出，不会被当成插件。
import * as THREE from 'three';
import { CARGO } from '../../../data/special.js';
import { CRANE } from '../../../data/tune.js';
import { BOX, CRANE_RIG, DESK, arrowGeo, badgeGeo, balloonGeo, beamGeo, boxGeo, cellGeo, digitGeo, gagGeo, hookGeo, huhGeo, padGeo, railGeo, ringGeo, ropeGeo, slingGeo, stickGeo, trolleyGeo, wigGeo } from '../../../art/special/port.js';
import { canvasTex, toyMat } from '../../../art/materials.js';
import { clamp, damp, makeRng, smooth } from '../../../core/util.js';
import { CALM } from './kit.js';
import { HD, HW, TALL } from './portCrane.js';
import { drawBoard } from './portSheet.js';

const PI = Math.PI, H = PI / 2, PITCH = -(52 * PI) / 180, _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _p = new THREE.Vector3(), _e = new THREE.Euler();
const RAISE = 4.6, SPAN = 3, WALL_N = 1.95, WALL_S = 1.25, SWING = 1.95; // 大梁抬多高、几节吊臂、前后两道墙多高、箱门开多大
const FALL = 0.42, TOP = 9, AREA = [30, 22], DROPS = { low: 200, mid: 420 }, SPLASH = 60, SPLIFE = 0.32; // 雨丝落多久、从多高、罩多大一片、几根、几朵水花、一朵多久
const mesh = (g, cast = true) => { const m = new THREE.Mesh(g, toyMat); m.castShadow = cast; m.receiveShadow = true; return m; };
/** 怪货从箱口蹦到哪：[几何序号或颜色, x, z, 朝向, 大小]，x 从箱门往外量 */
const SPOT = { tub: [[0, 1.25, 0.1, 0.35, 1]], lion: [[0, 1.1, 0.72, 0.9, 1], [1, 1.25, -0.5, 0.5, 1]], anvil: [[0, 0.9, 0.1, 0.4, 0.8], [0, 1.6, 0.55, 1.3, 0.8], [0, 1.55, -0.4, -0.3, 0.8], [0, 0.95, 0.8, 0.9, 0.8], [0, 2.2, 0.15, 0.2, 0.8], [0, 1.0, -0.65, 1.6, 0.8]], cat: [[0, 1, 0.5, 0.3, 1.25], [0, 1.6, -0.3, -0.5, 1.25]], paper: [[0, 1.05, 0.5, 0.4, 1.2], [0, 1.7, -0.25, -0.6, 1.2]], pickle: [[0, 1.05, 0.5, 0.2, 1.1], [0, 1.75, -0.3, -0.7, 1.1]], wig: [[0, 1, 0.62, 0.4, 1], [0, 1.5, -0.3, 0.7, 1], [0, 1.9, 0.5, 0.1, 1]], pillow: [[0, 1.1, 0.5, 0.3, 1.2], [0, 1.8, -0.3, -0.4, 1.2]], balloon: Array.from({ length: 14 }, (_, i) => [i % 6, 0.3 + (i % 4) * 0.42, -0.8 + ((i * 5) % 9) * 0.2, i, 1]) };

export class PortView {
  constructor(M) {
    this.M = M; this.S = M.S; this.t = 0; this.own = []; this.fl = 9; this.rng = makeRng((M.S.run.seed ^ 0x51ea) >>> 0); this.gag = null; this.wigT = 0; this.found = new Set(); this._boxes(); this._feet(); this._crane(); this._board(); this._marks(); this._gags(); this._rain(); this._beams();
  }
  _put(o, x, z, y = 0) { o.position.set(x, y, z); this.S.scene.add(o); return o; }

  // ---------------------------------------------------------------- 箱子
  _boxes() {
    this.box = this.M.list.map((c) => {
      const g = new THREE.Group(), body = mesh(boxGeo(c.no)), doors = BOX.hinge.map((at, i) => { const d = mesh(boxGeo(c.no, i ? 'doorR' : 'doorL')); d.position.set(...at); return d; }), no = mesh(digitGeo(c.no), false), tag = new THREE.Group(); no.position.set(BOX.num[0], BOX.num[1], 0.28);
      const by = [1, 2, 3].map((w) => { const m = mesh(badgeGeo(w), false); m.visible = false; tag.add(m); return m; }), huh = mesh(huhGeo(), false); huh.visible = false; tag.add(huh); tag.position.set(0, TALL + 0.05, -0.72); tag.rotation.x = PITCH * 0.55; g.add(body, ...doors, no, tag); g.name = 'cbox' + c.no; this._put(g, c.x, c.z); return { c, g, doors, no, tag, by, huh, k: 0, pop: 0, bump: 0 };
    });
  }
  /** 箱子脚下那圈软影子：六只合一次绘制，离地就收掉 */
  _feet() {
    const map = canvasTex(128, 80, (g, w, h) => { g.shadowColor = 'rgba(24,14,22,.9)'; g.shadowBlur = 14; g.shadowOffsetX = 400; g.fillStyle = '#000'; for (let i = 0; i < 2; i++) g.fillRect(17 - 400, 17, w - 34, h - 34); }), m = (this.feet = new THREE.InstancedMesh(new THREE.PlaneGeometry(HW * 2 + 1.5, HD * 2 + 1.5).rotateX(-H), new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false, opacity: 0.62 }), this.M.list.length)); m.name = 'feet'; m.frustumCulled = false; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.S.scene.add(m); this.S.rf.hide.push(m); this.own.push(m);
  }
  _shade() { _q.identity(); this.M.list.forEach((c, i) => { const k = clamp(1 - c.y / 0.9, 0.001, 1); this.feet.setMatrixAt(i, _m.compose(_p.set(c.x, 0.015, c.z), _q, _s.set(k, 1, k))); }); this.feet.instanceMatrix.needsUpdate = true; }
  /** 敲了一下：箱子轻轻一颤 */
  thump(c) { this.box[c.i].bump = 1; }
  _box(q, dt) {
    const c = q.c; q.bump = Math.max(0, q.bump - dt * 6); q.g.position.set(c.x, c.y + (CALM ? 0 : Math.sin(q.bump * PI) * 0.03), c.z); q.g.rotation.z = c.tilt || 0; q.g.rotation.x = CALM ? 0 : Math.sin(q.bump * PI * 2) * 0.006;
    const open = c.st === 'open' ? (c === this.M.crane.done.at(-1) && !this.M.crane.sl ? 1 : 0.12) : 0; if (q.k !== open) { q.k = Math.abs(q.k - open) < 0.003 ? open : damp(q.k, open, open > 0.5 ? 7 : 5, dt); const a = q.k * SWING * (1 + 0.12 * Math.sin(Math.min(1, q.k) * PI)); q.doors[0].rotation.y = -a; q.doors[1].rotation.y = a; }
    const show = c.known && c.st !== 'open' ? c.known : 0, huh = c.q > 0; q.pop = show || huh ? Math.min(1, q.pop + dt * 3.4) : 0; q.by.forEach((m, i) => { m.visible = show === i + 1 && !huh; }); q.huh.visible = huh; const e = q.pop; q.tag.scale.setScalar(e <= 0 ? 0.001 : (CALM ? 1 : 1 + 0.5 * Math.sin(e * PI) * (1 - e)) * Math.min(1, e * 2.4)); if (huh && !CALM) q.tag.rotation.z = Math.sin(this.t * 24) * 0.12; else q.tag.rotation.z = 0;
  }

  // ---------------------------------------------------------------- 吊车
  _crane() {
    const S = this.S, G = S.grid, zN = G.Z(4), zS = G.Z(13), mid = (zN + zS) / 2, ty = CRANE_RIG.trolley[1]; this.mid = mid; this.top = RAISE + ty; this.bridge = this._put(mesh(beamGeo(SPAN, WALL_N + 0.18 - RAISE, WALL_S + 0.18 - RAISE)), 0, mid, RAISE); this.bridge.name = 'crane'; for (const [z, y] of [[zN, WALL_N], [zS, WALL_S]]) this._put(mesh(railGeo(G.X(20) - G.X(0)), false), 0, z, y);
    this.trolley = this._put(mesh(trolleyGeo()), 0, mid, this.top); this.rope = this._put(mesh(ropeGeo()), 0, mid, this.top); this.hook = this._put(mesh(hookGeo()), 0, mid); this.sling = this._put(mesh(slingGeo()), 0, mid); this.sling.visible = false;
    const at = this.S.level.map.props.find((p) => p[0] === 'cab'), x = G.X(at[1]), z = G.Z(at[2]); this.stick = this._put(mesh(stickGeo()), x + DESK.stick[0], z + DESK.stick[2], DESK.stick[1]); this.cells = DESK.cell.map(([cx, cy, cz]) => { const on = this._put(mesh(cellGeo(1), false), x + cx, z + cz, cy), off = this._put(mesh(cellGeo(0), false), x + cx, z + cz, cy); return { on, off }; });
    this.cue = this._put(mesh(arrowGeo(), false), x, z, 2.1); this.cue.scale.setScalar(0.55); // 操作台头上的小箭头：头一回来、已经敲过了还没吊，才冒出来
  }
  _lift(dt) {
    const K = this.M.crane, S = this.S, y = K.y, c = K.cur, up = this.top - 0.1, hy = y - 0.04 + CRANE_RIG.reach; this.bridge.position.x = K.x; this.trolley.position.set(K.x, this.top, K.z); this.hook.position.set(K.x, hy, K.z); this.rope.position.set(K.x, up, K.z); this.rope.scale.y = Math.max(0.05, up - hy - 0.3);
    const hung = !!c && (K.st === 'carry' || K.st === 'land'); this.sling.visible = hung; if (hung) this.sling.position.set(c.x, c.y + TALL, c.z); const m = K.on ? S.input.move : null; this.stick.rotation.x = damp(this.stick.rotation.x, m ? -m.y * 0.45 : 0, 14, dt); this.stick.rotation.z = damp(this.stick.rotation.z, m ? -m.x * 0.45 : 0, 14, dt);
    this.cells.forEach((q, i) => { q.on.visible = i < K.left; q.off.visible = i >= K.left; }); const cue = this.M.first && this.M.knocks > 1 && K.left === CRANE.lifts && !K.on && !K.busy; this.cue.visible = cue; if (cue) this.cue.position.y = 2 + (CALM ? 0 : Math.abs(Math.sin(this.t * 3.2)) * 0.3);
  }

  // ---------------------------------------------------------------- 大牌子
  _board() {
    const M = this.M, [x, y, z, w, h] = DESK.text, at = this.S.level.map.props.find((p) => p[0] === 'board'), G = this.S.grid; this.tex = canvasTex(1024, 512, (g, W, h2) => drawBoard(g, W, h2, { goods: M.goods, clues: M.clues, found: this.found }));
    const m = (this.panel = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: this.tex, toneMapped: false, color: '#d8d8d0' }))); m.name = 'manifest'; this._put(m, G.X(at[1]) + x, G.Z(at[2]) + z + 0.012, y); this.own.push(m);
  }

  // ---------------------------------------------------------------- 圈和箭头
  _marks() {
    const D = this.M.crane.drop; this.pick = this._put(mesh(ringGeo('#ffd35a', HW * 2 + 0.7, HD * 2 + 0.7), false), 0, 0); this.arrow = this._put(mesh(arrowGeo(), false), 0, 0); this.pad = this._put(mesh(padGeo(HW * 2 + 0.4, HD * 2 + 0.4), false), D.x, D.z); this.warn = this._put(mesh(ringGeo('#ffe04a', HW * 2 + 1.0, HD * 2 + 1.0, 0.24), false), D.x, D.z); this.pick.visible = this.arrow.visible = this.warn.visible = false; for (const m of [this.pick, this.arrow, this.warn, this.cue]) this.S.rf.hide.push(m);
  }
  _mark() {
    const K = this.M.crane, on = K.on, c = this.M.list[K.sel], t = CALM ? 0 : this.t; this.pick.visible = this.arrow.visible = on; if (on) { this.pick.position.set(c.x, 0, c.z); this.pick.scale.setScalar(1 + Math.sin(t * 7) * 0.02); this.arrow.position.set(c.x, TALL + (c.known ? 2.0 : 1.05) + Math.abs(Math.sin(t * 4)) * 0.4, c.z - 0.3); this.arrow.rotation.y = t * 1.5; } this.warn.visible = K.warn && (CALM || Math.sin(this.t * 14) > -0.2);
  }

  // ---------------------------------------------------------------- 怪货
  _gags() {
    this.gags = {}; for (const id of this.M.goods) {
      const S = SPOT[id]; if (CARGO[id].v > 1 || !S) continue; const list = S.map(([a, x, z, ry, s]) => { const m = mesh(id === 'balloon' ? balloonGeo(a) : id === 'lion' && a ? bare() : gagGeo(id)); m.visible = false; m.rotation.y = ry; this.S.scene.add(m); return { m, x, z, s, ry }; }); this.gags[id] = { id, list, c: null, t: 0, back: 0 };
    }
    this.wig = mesh(wigGeo()); this.wig.visible = false; this.S.scene.add(this.wig);
  }
  opened(c) { this.found.add(c.id); this.tex.redraw(); const g = this.gags[c.id]; if (!g) return; g.c = c; g.t = 0; g.back = 0; for (const q of g.list) q.m.visible = true; if (c.id === 'wig') this.wigT = 3; }
  _gag(dt) {
    const K = this.M.crane; for (const id in this.gags) {
      const g = this.gags[id], c = g.c; if (!c) continue; g.t += dt; if (K.sl && c === K.done.at(-1)) g.back = Math.min(1, g.back + dt * 1.6); // 箱子要让位了：没人要的自己蹦回箱里去
      let live = false; g.list.forEach((q, i) => {
        const t = g.t - 0.35 - i * 0.05, m = q.m; if (id === 'balloon') { const u = Math.max(0, t), y = 0.6 + u * u * 0.9 + u * 0.5; m.visible = t > -0.3 && y < 15; if (!m.visible) return; live = true; m.position.set(c.x + HW + q.x * Math.min(1, u * 3) + Math.sin(u * 1.7 + i) * 0.4, y, c.z + q.z + Math.cos(u * 1.3 + i) * 0.25); m.rotation.set(Math.sin(u * 2 + i) * 0.14, q.ry, Math.cos(u * 1.8 + i) * 0.14); m.scale.setScalar(Math.min(1, 0.3 + u * 2)); return; }
        const e = smooth(clamp(t / 0.55, 0, 1)) * (1 - smooth(g.back)), hop = (g.back > 0 ? Math.sin(g.back * PI) : Math.sin(clamp(t / 0.55, 0, 1) * PI)) * 0.9, land = clamp((t - 0.55) / 0.3, 0, 1); m.visible = e > 0.02; if (!m.visible) return; live = true; m.position.set(c.x + HW - 0.9 + (q.x + 0.9) * e, c.y + 0.15 * (1 - e) + hop, c.z + q.z * e); m.rotation.y = q.ry + (1 - e) * 2; const sq = CALM ? 1 : 1 - 0.2 * Math.sin(land * PI) * (1 - land); m.scale.set(q.s * (2 - sq), q.s * sq, q.s * (2 - sq));
      });
      if (!live && g.t > 1) g.c = null;
    }
    this.wigT = Math.max(0, this.wigT - dt); const w = this.wig, P = this.S.player; w.visible = this.wigT > 0 && !P.hidden; if (w.visible) { P.ch.anchors.head.getWorldPosition(w.position); P.ch.anchors.head.getWorldQuaternion(w.quaternion); const k = Math.min(1, this.wigT * 4, (3 - this.wigT) * 5); w.position.y += 0.02 + (1 - k) * 0.8; w.scale.setScalar(Math.max(0.01, k) * 1.25); }
  }

  // ---------------------------------------------------------------- 雨
  _rain() {
    const S = this.S, n = DROPS[S.engine.quality] || 600, a = new THREE.PlaneGeometry(0.022, 0.95), P = []; for (const r of [0, H]) { const g = a.clone().rotateY(r), p = g.attributes.position; for (const i of g.index.array) P.push(p.getX(i), p.getY(i), p.getZ(i)); g.dispose(); } a.dispose(); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
    const inst = (geo, count, o, name) => { const m = new THREE.InstancedMesh(geo, new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, fog: false, ...o }), count); m.name = name; m.frustumCulled = false; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.count = 0; S.scene.add(m); S.rf.hide.push(m); this.own.push(m); return m; };
    this.rain = inst(g, n, { color: '#cfe3f4', opacity: 0.34 }, 'rain'); this.drops = Array.from({ length: n }, (_, i) => ({ x: 0, z: 0, t: -i / n, on: false })); const r = new THREE.RingGeometry(0.62, 1, 12, 1).rotateX(-H); this.splash = inst(r, SPLASH, { color: '#dff0fa', opacity: 0.3 }, 'splash'); this.spl = Array.from({ length: SPLASH }, (_, i) => ({ x: 0, z: 0, t: i / SPLASH, on: false }));
  }
  /** 会不会淋着：舱盖掀开以后，舱里不下雨 */
  _open(x, z) { const f = this.S.grid.floorAt(x, z); return !((f === ';' || f === ':') && !this.S.areas?.under(x, z)); }
  _drop(dt) {
    const c = this.S.cam.t, R = this.rng, [w, d] = AREA; let n = 0; const m = this.rain; _q.setFromEuler(_e.set(0.02, 0, -0.1)); _s.set(1, 1, 1);
    for (const q of this.drops) { q.t += dt / FALL; if (q.t >= 1) { q.t -= Math.floor(q.t); q.x = c.x + (R() - 0.5) * w; q.z = c.z + (R() - 0.5) * d; q.on = this._open(q.x, q.z); } if (!q.on || q.t < 0) continue; const y = TOP * (1 - q.t); m.setMatrixAt(n++, _m.compose(_p.set(q.x - y * 0.1, y + 0.4, q.z), _q, _s)); } m.count = n; m.instanceMatrix.needsUpdate = true;
    n = 0; _q.identity(); const S = this.splash; for (const q of this.spl) { q.t += dt / SPLIFE; if (q.t >= 1) { q.t -= Math.floor(q.t); q.x = c.x + (R() - 0.5) * w * 0.8; q.z = c.z + (R() - 0.5) * d * 0.8; q.on = this._open(q.x, q.z); } if (!q.on) continue; const k = 0.03 + q.t * 0.17; S.setMatrixAt(n++, _m.compose(_p.set(q.x, 0.035, q.z), _q, _s.set(k, 1, k))); } S.count = n; S.instanceMatrix.needsUpdate = true;
  }

  // ---------------------------------------------------------------- 探照灯和闪电
  _beams() {
    const S = this.S, map = canvasTex(128, 128, (g, w) => { g.fillStyle = '#000'; g.fillRect(0, 0, w, w); const q = g.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2); q.addColorStop(0, '#fff'); q.addColorStop(0.62, '#aaa'); q.addColorStop(0.8, '#333'); q.addColorStop(1, '#000'); g.fillStyle = q; g.fillRect(0, 0, w, w); });
    const mat = new THREE.MeshBasicMaterial({ map, color: '#7d95a8', transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, opacity: 0.5 }), geo = new THREE.PlaneGeometry(1, 1).rotateX(-H); this.beam = [0, 1].map((i) => { const m = new THREE.Mesh(geo, mat); m.name = 'search'; m.renderOrder = 1; m.scale.set(7.4, 1, 5.6); this._put(m, i ? 9 : -9, 2, 0.045); S.rf.hide.push(m); return m; }); this.own.push(this.beam[0]);
  }
  _sweep() { const G = this.S.grid, z = G.Z(9), t = this.t; this.beam[0].position.set(-7 + Math.sin(t * 0.31) * 9, 0.045, z + Math.sin(t * 0.47) * 5); this.beam[1].position.set(7 + Math.sin(t * 0.27 + 2) * 9, 0.045, z + Math.cos(t * 0.39) * 5.5); }
  flash() { this.fl = 0; this.S.engine.pulse('flash', CALM ? 0.05 : 0.16); }
  /** 天上一亮：两下快闪，再慢慢暗回去。只动灯的强弱，不加灯 */
  _sky(dt) {
    this.fl += dt; const t = this.fl, k = t > 1.2 ? 0 : CALM ? Math.max(0, 0.4 - t * 0.4) : t < 0.07 ? 1 : t < 0.15 ? 0.25 : t < 0.24 ? 0.95 : Math.max(0, 0.8 - (t - 0.24) * 1.25), L = this.S.light.L, B = this.M.L0; if (k === this.sk) return; this.sk = k; L.hemi[2] = B.hemi[2] * (1 + k * 1.7); L.sun.k = B.sun.k * (1 + k * 0.9); this.S.light.env0 = this.M.env0 * (1 + k * 1.4);
  }

  // ---------------------------------------------------------------- 每帧
  update(dt) { this.t += dt; for (const q of this.box) this._box(q, dt); this._shade(); this._lift(dt); this._mark(); this._gag(dt); this._drop(dt); this._sweep(); this._sky(dt); }
  dispose() { for (const m of this.own) { m.geometry.dispose(); m.material.map?.dispose(); m.material.dispose(); m.dispose?.(); } }
}

/** 第二只石狮子：把墨镜摘了 */
let _bare = null;
function bare() {
  if (_bare) return _bare; const g = gagGeo('lion'), C = g.attributes.color, I = g.index.array, keep = []; for (let i = 0; i < I.length; i += 3) { const a = I[i]; if (C.getX(a) + C.getY(a) + C.getZ(a) > 0.075) keep.push(I[i], I[i + 1], I[i + 2]); }
  _bare = new THREE.BufferGeometry(); for (const n of ['position', 'normal', 'color', 'pbr']) _bare.setAttribute(n, g.attributes[n]); _bare.setIndex(keep); _bare.computeBoundingSphere(); _bare.userData.shared = true; return _bare;
}
