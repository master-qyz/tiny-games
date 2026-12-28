// 赌场看得见的东西：八只铁皮老虎怎么动、头顶的灯、怀里的牌子、墙头霓虹和门厅那片夜晚的颜色。
// 规则和状态全在 casino.js，这里每帧只看每只虎的 st / t / show / spin() 摆样子。
//   模型全在 art/tiger.js：tigerParts()（零件）、RIG（零件挂在哪）、goldTiger()（镇店货）。
//   零件用 toyMat 的普通网格，由 ToyBatch 收进全场那一次绘制；灯、光晕、牌子、霓虹、光斑另外各画一次。
import * as THREE from 'three';
import { L } from '../../../i18n.js';
import { NIGHT_COLOR, SAY } from '../../../data/special.js';
import { TIGER } from '../../../data/tune.js';
import { Kit, capsule } from '../../../art/kit.js';
import { toyMat, textTex, fitText, canvasTex } from '../../../art/materials.js';
import { hallFloor } from '../../../art/special/casino.js';
import { RIG, goldTiger, jawTurn, lampAt, puffed, tigerParts } from '../../../art/tiger.js';
import { FONT } from '../../../core/fonts.js';
import { clamp, damp, wrapAngle } from '../../../core/util.js';
import { CALM, say, tenths } from './kit.js';
export { RIG, goldTiger, lampAt, tigerParts };

const PI = Math.PI, H = PI / 2;

// ---------------------------------------------------------------- 牌子
const FEED = L('喂我', 'FEED ME'), SPAT = L('中啦', 'YUM!'), GULP = L('没啦', 'GONE'), CHEW = L('嚼嚼', 'CHOMP'), ZZZ = L('睡了', 'ZZZ');
const odds = (n) => say(SAY.casino.odds, tenths(n)), PLATE = { feed: 0, 8: 1, 6: 2, 4: 3, 2: 4, chew: 5, hold: 6, win: 7, sleep: 8, gone: 9 }, COLS = 4, ROWS = 3;
export const WORDS = [FEED, SPAT, GULP, CHEW, ZZZ, say(SAY.casino.hold), say(SAY.casino.again), ...[8, 6, 4, 2].map(odds)];
const plateTex = () => textTex(1024, 384, (g) => {
  const W = 256, HH = 128, cell = (id, bg, draw) => { const i = PLATE[id]; g.save(); g.translate((i % COLS) * W, Math.floor(i / COLS) * HH); g.beginPath(); g.rect(0, 0, W, HH); g.clip(); g.fillStyle = bg; g.fillRect(0, 0, W, HH); draw(); g.restore(); };
  const big = (id, text, bg, color, stroke) => cell(id, bg, () => fitText(g, text, W / 2, HH / 2 + 6, W * 0.86, HH * 0.8, { color, stroke, sw: 10, font: FONT.display }));
  big('feed', FEED, '#fff0cc', '#d8260f', '#fff9ea'); for (const n of [8, 6, 4, 2]) big(n, odds(n), '#2a1220', n > 6 ? '#ffe07a' : n > 4 ? '#ffc23d' : n > 2 ? '#ff9a4a' : '#ff6a4a', '#5a1420');
  big('chew', CHEW, '#2a1220', '#ffd64a', '#7a1a0f'); big('win', SPAT, '#b8160e', '#ffe07a', '#5a0408'); big('sleep', ZZZ, '#8f8f9a', '#3a3444', '#a8a8b4'); big('gone', GULP, '#3a3444', '#cfc8d8', '#231a20');
  cell('hold', '#0f6a58', () => { g.fillStyle = '#b8160e'; g.fillRect(0, HH / 2, W, HH / 2); g.fillStyle = '#ffd87a'; g.fillRect(0, HH / 2 - 2, W, 4); const o = { color: '#fff6de', stroke: '#1a0c10', sw: 6, font: FONT.display }; fitText(g, say(SAY.casino.hold), W / 2, HH * 0.27, W * 0.9, HH * 0.4, o); fitText(g, say(SAY.casino.again), W / 2, HH * 0.78, W * 0.9, HH * 0.4, o); });
});

const _m = new THREE.Matrix4(), _o = new THREE.Matrix4(), _p = new THREE.Vector3(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _e = new THREE.Euler(), _c = new THREE.Color();
const C = { on: new THREE.Color('#ffdf94').multiplyScalar(1.45), run: new THREE.Color('#ffe9b8').multiplyScalar(1.5), low: new THREE.Color('#7a4a24'), off: new THREE.Color('#1c161c'), gold: new THREE.Color('#ffae00').multiplyScalar(1.75), hit: new THREE.Color('#ffffff').multiplyScalar(2.4), dud: new THREE.Color('#7d8cff').multiplyScalar(1.1), red: new THREE.Color('#ff2a14'), dark: new THREE.Color('#5a2424') };
const PITCH = -(52 * PI) / 180; // 镜头俯角固定，光晕片朝着它就行，不用每帧转

export class CasinoView {
  /** list：casino.js 的八只虎；night：gen | nor | tight */
  constructor(S, list, night) {
    this.S = S; this.list = list; this.night = night; this.t = 0; this.color = new THREE.Color(NIGHT_COLOR[night]); const P = tigerParts(), low = S.engine.tier === 0; this.own = [];
    this.rigs = list.map((tg) => this._rig(tg, P, low)); this._lamps(low); this._plates(); this._neon(); this._floor(); this._spot(); this.dimK = 1;
  }
  _rig(tg, P, low) {
    const root = new THREE.Group(), put = (g, parent, at = [0, 0, 0], cast = false) => { const m = new THREE.Mesh(g, toyMat); m.position.set(...at); m.castShadow = cast; m.receiveShadow = true; parent.add(m); return m; };
    root.position.set(tg.x, 0, tg.z); root.rotation.y = tg.a; root.name = 'tiger' + tg.i; const head = new THREE.Group(), jaw = new THREE.Group(); head.position.set(...RIG.head); jaw.position.set(...RIG.jaw); head.rotation.order = 'YXZ'; head.add(jaw); root.add(head);
    const r = { root, head, jaw, body: put(P.body, root, [0, 0, 0], true), eyes: put(P.eyes, head), shut: put(P.shut, head), star: put(P.star, root), tongue: null, cheeks: [], v: { jaw: 0.2, cheek: 0, side: 0, yaw: 0, pitch: 0, roll: 0, sq: 0, tongue: 0 }, plate: '' };
    put(P.stand, root, [0, 0, 0], true); if (P.arch) put(P.arch, root, [0, 0, 0], true); put(P.head, head, [0, 0, 0], true); put(P.jaw, jaw); if (!low) r.tongue = put(P.tongue, jaw, RIG.tongue); for (const [i, q] of [1, -1].entries()) r.cheeks.push(put(P.cheek[i], head, [q * RIG.cheek[0], RIG.cheek[1], RIG.cheek[2]]));
    r.shut.visible = false; r.star.rotation.x = RIG.tilt; lampAt(tg.o.gold, r.star.position); this.S.scene.add(root); root.updateMatrixWorld(true); this._pose(tg, r, 0); return r;
  }
  /** 八十盏灯 + 八颗红钮共用一只实例网格；光晕另一只（低画质不要） */
  _lamps(low) {
    const S = this.S, n = this.list.length, cap = n * 11, col = () => { const a = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3).fill(1), 3); a.setUsage(THREE.DynamicDrawUsage); return a; };
    const M = (this.lamps = new THREE.InstancedMesh(new THREE.SphereGeometry(0.115, 12, 8), new THREE.MeshBasicMaterial(), cap)); M.instanceColor = col(); M.frustumCulled = false; M.name = 'tigerLamps'; this.own.push(M);
    if (!low) { const t = canvasTex(64, 64, (g, w) => { const q = g.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2); g.fillStyle = '#000'; g.fillRect(0, 0, w, w); q.addColorStop(0, '#fff'); q.addColorStop(0.35, '#555'); q.addColorStop(1, '#000'); g.fillStyle = q; g.fillRect(0, 0, w, w); }); this.glow = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: t, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, fog: false }), cap); this.glow.instanceColor = col(); this.glow.frustumCulled = false; this.glow.renderOrder = 4; this.own.push(this.glow); S.rf.hide.push(this.glow); }
    this.list.forEach((tg, i) => { for (let k = 0; k < 11; k++) { const b = k === 10; if (b) _p.set(...RIG.button); else lampAt(k, _p); _p.applyMatrix4(this.rigs[i].root.matrixWorld); const s = b ? 0.95 : k === tg.o.gold ? 1.18 : 1; M.setMatrixAt(i * 11 + k, _m.compose(_p, _q.identity(), _s.setScalar(s))); if (this.glow) { _p.y += 0.06; _p.z += 0.08; this.glow.setMatrixAt(i * 11 + k, _m.compose(_p, _q.setFromEuler(_e.set(PITCH, 0, 0)), _s.setScalar(b ? 0.5 : 0.72))); } } });
    S.scene.add(...this.own);
  }
  _set(i, k, c, glow) { const a = (i * 11 + k) * 3; c.toArray(this.lamps.instanceColor.array, a); if (this.glow) _c.copy(c).multiplyScalar(glow).toArray(this.glow.instanceColor.array, a); }
  /** 八块牌子一只网格，换字只改贴图坐标 */
  _plates() {
    const n = this.list.length, B = RIG.board, g = new THREE.BufferGeometry(), pos = [], nor = [], idx = []; _e.set(B.tilt, 0, 0); _o.compose(_p.set(B.at[0], B.at[1], B.at[2]), _q.setFromEuler(_e), _s.setScalar(1));
    this.rigs.forEach((r, i) => { _m.multiplyMatrices(r.root.matrixWorld, _o); for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { _p.set((x * B.w) / 2, (y * B.h) / 2, 0.004).applyMatrix4(_m); pos.push(_p.x, _p.y, _p.z); _p.set(0, 0, 1).transformDirection(_m); nor.push(_p.x, _p.y, _p.z); } const k = i * 4; idx.push(k, k + 1, k + 2, k, k + 2, k + 3); });
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', (this.uv = new THREE.Float32BufferAttribute(new Float32Array(n * 8), 2))); g.setIndex(idx);
    const map = plateTex(), m = (this.plates = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map, roughness: 0.4, emissive: '#ffffff', emissiveMap: map, emissiveIntensity: 0.35 }))); m.name = 'tigerPlates'; this.S.scene.add(m); this.own.push(m);
  }
  _plate(i, id) { const r = this.rigs[i]; if (r.plate === id) return; r.plate = id; const c = PLATE[id], x = (c % COLS) / COLS, y = 1 - (Math.floor(c / COLS) + 1) / ROWS, e = 0.004, u0 = x + e, u1 = x + 1 / COLS - e, v0 = y + e, v1 = y + 1 / ROWS - e; this.uv.array.set([u0, v0, u1, v0, u1, v1, u0, v1], i * 8); this.uv.needsUpdate = true; }
  /** 大厅墙头一圈霓虹管，隔一根换一组：小气夜只亮一组 */
  _neon() {
    const G = this.S.grid, A = [new Kit({ ao: 0 }), new Kit({ ao: 0 })], hall = (x, z) => G.at(x, z) === '.'; let n = 0;
    for (const w of G.walls) for (let k = w.a; k <= w.b; k++) { const h = w.dir === 'h'; if (![1, -1].some((s) => (h ? hall(k, w.j + s) : hall(w.j + s, k)))) continue; A[n++ % 2].add(capsule(0.05, 1.3, 2, 6), '#ffffff', 'satin', { x: h ? G.X(k) : (w.x0 + w.x1) / 2, y: w.h + 0.09, z: h ? (w.z0 + w.z1) / 2 : G.Z(k), ...(h ? { rz: H } : { rx: H }) }); }
    this.tubes = A.filter((k) => k.tris).map((k, i) => { const m = new THREE.Mesh(k.geometry(), new THREE.MeshBasicMaterial({ color: this.color })); m.name = 'neon' + i; m.frustumCulled = false; this.S.scene.add(m); this.own.push(m); return m; });
  }
  /** 老虎脚下两块深绿爪印地毯，正中圆徽换成虎脸（压在大厅原来那枚星徽上面） */
  _floor() {
    const S = this.S, G = S.grid, e = G.map.emblem, box = (l) => { const b = [1e9, 1e9, -1e9, -1e9]; for (const q of l) { b[0] = Math.min(b[0], q.x); b[1] = Math.min(b[1], q.z); b[2] = Math.max(b[2], q.x); b[3] = Math.max(b[3], q.z); } return b; };
    const side = [-1, 1].map((s) => box(this.list.filter((q) => (q.x - G.X(e[0])) * s > 0))), w = Math.max(...side.map((b) => b[2] - b[0])) + 3.3, d = Math.max(...side.map((b) => b[3] - b[1])) + 3.2; // 每边四只，四周多铺一米半
    const m = hallFloor(side.map((b) => [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2, w, d]), [G.X(e[0]), G.Z(e[1]), e[2] * 0.79], S.engine.tier ? 1 : 0.5); S.scene.add(m); this.own.push(m); S.rf.hide.push(m); this.rug = m;
  }
  /** 门厅地上那一大片夜晚的颜色 */
  _spot() {
    const G = this.S.grid, f = G.front, t = canvasTex(128, 128, (g, w) => { const q = g.createRadialGradient(w / 2, w / 2, w * 0.05, w / 2, w / 2, w / 2); g.fillStyle = '#000'; g.fillRect(0, 0, w, w); q.addColorStop(0, '#bbb'); q.addColorStop(0.6, '#555'); q.addColorStop(1, '#000'); g.fillStyle = q; g.fillRect(0, 0, w, w); });
    const m = (this.spot = new THREE.Mesh(new THREE.PlaneGeometry(10, 9).rotateX(-H), new THREE.MeshBasicMaterial({ map: t, color: this.color, transparent: true, opacity: 0.34, blending: THREE.AdditiveBlending, depthWrite: false }))); m.position.set(f.x, 0.045, f.z + 4.4); m.renderOrder = 1; m.name = 'nightSpot'; this.S.scene.add(m); this.own.push(m); this.S.rf.hide.push(m);
  }

  // ---------------------------------------------------------------- 每帧
  update(dt) {
    this.t += dt; const S = this.S, t = this.t; this.list.forEach((tg, i) => { const r = this.rigs[i]; this._pose(tg, r, dt); this._light(tg, i, r); this._plate(i, this._word(tg)); });
    this.lamps.instanceColor.needsUpdate = true; if (this.glow) this.glow.instanceColor.needsUpdate = true;
    this.dimK = damp(this.dimK, this.list.every((q) => q.st === 'sleep') ? 0.35 : 1, 1.2, dt); const slow = this.night === 'gen' && !CALM ? 0.72 + 0.28 * Math.sin(t * 1.5) : 1; // 整体明暗每秒不到一次
    this.tubes.forEach((m, i) => m.material.color.copy(this.color).multiplyScalar((this.night === 'tight' && i ? 0.12 : 1.9 * slow) * this.dimK)); this.spot.material.opacity = 0.34 * this.dimK * (0.85 + 0.15 * slow);
  }
  _word(tg) { switch (tg.st) { case 'chew': return 'chew'; case 'hold': return 'hold'; case 'spit': return 'win'; case 'burp': return 'gone'; case 'sleep': return 'sleep'; default: return tg.known && tg.o.n ? tg.o.n : 'feed'; } }
  /** 身子、头、嘴、腮帮子各该什么样 → 平滑过去 */
  _pose(tg, r, dt) {
    const t = this.t + tg.i * 1.7, P = this.S.player.pos, v = r.v; let jaw = 0.2 + 0.1 * Math.sin(t * 1.3), cheek = 0, side = 0, yaw = 0.22 * Math.sin(t * 0.7), pitch = 0, roll = 0, sq = 0.012 * Math.sin(t * 2), tongue = 0, shut = tg.shutT > 0, fast = 9; const u = tg.t;
    const look = () => clamp(wrapAngle(Math.atan2(P.x - tg.x, P.z - tg.z) - tg.a), -0.7, 0.7);
    switch (tg.st) {
      case 'open': yaw = look(); jaw = 0.78 + 0.12 * Math.sin(t * 4.5); tongue = 1; pitch = 0.05 * Math.sin(t * 2.2); break;
      case 'bite': yaw = look() * 0.5; jaw = tg.biteT < 0.14 ? 1 : tg.biteT < 0.32 ? 0 : 0.7; sq = tg.biteT < 0.32 ? 0.05 : 0; fast = 26; break;
      case 'chew': { const k = Math.sin((u * PI) / 0.27); jaw = Math.abs(k) * 0.26; cheek = 0.56; side = 0.34 * Math.sin((u * PI) / 0.54); roll = 0.07 * Math.sin((u * PI) / 0.54); yaw = 0.06 * k; sq = 0.03 * k; fast = 22; break; }
      case 'hold': { const w = CALM ? 0.02 : 0.03 + 0.05 * (u / TIGER.hold); jaw = 0; cheek = 1.12 + w * Math.sin(u * 31); yaw = look() * 0.8; pitch = -0.08; roll = w * 0.6 * Math.sin(u * 27); fast = 24; break; } // 越憋越抖，不写数字
      case 'spit': if (u < 0.12) { cheek = 1.3; pitch = -0.25; jaw = 0; } else { jaw = 1.1 - 0.5 * clamp((u - 0.8) / 0.3, 0, 1); cheek = 0.35 * (1 - u); pitch = 0.06 + 0.04 * Math.sin(u * 40); sq = 0.04; } shut = true; fast = 30; break;
      case 'burp': if (u < 0.45) { sq = 0.09 * Math.sin((u / 0.45) * PI); pitch = -0.1; jaw = 0; } else if (u < 0.8) { jaw = 0.55; pitch = -0.16; cheek = 0.4 * (1 - (u - 0.45) / 0.35); } else jaw = 0.1; shut = u > 0.4; fast = 24; break;
      case 'sleep': jaw = 0.08 + 0.07 * Math.sin(t * 1.1); pitch = 0.26 + 0.03 * Math.sin(t * 1.1); roll = tg.i % 2 ? 0.24 : -0.24; yaw = 0; sq = 0.03 * Math.sin(t * 1.1); shut = true; fast = 3; break;
      default:
    }
    if (tg.noT > 0) { yaw += Math.sin(tg.noT * 26) * 0.45; fast = 30; } const k = dt ? 1 - Math.exp(-fast * dt) : 1, go = (n, to) => (v[n] += (to - v[n]) * k); go('jaw', jaw); go('cheek', cheek); go('side', side); go('yaw', yaw); go('pitch', pitch); go('roll', roll); go('sq', sq); go('tongue', tongue);
    r.head.rotation.set(RIG.pitch + v.pitch, v.yaw, v.roll); r.head.position.y = RIG.head[1] * (1 - v.sq); r.jaw.rotation.x = jawTurn(v.jaw); r.body.scale.set(1 + v.sq * 0.6, 1 - v.sq, 1 + v.sq * 0.6);
    for (let i = 0; i < 2; i++) { const c = r.cheeks[i], k = puffed(Math.max(0, v.cheek + (i ? -v.side : v.side))); /* 嚼的时候左右倒着鼓 */ c.visible = k > 0.06; c.scale.setScalar(Math.max(0.01, k)); } if (r.tongue) { r.tongue.visible = v.tongue > 0.05 && v.jaw > 0.25; r.tongue.scale.set(1, 0.35 + 0.65 * v.tongue, 1); }
    r.eyes.visible = !shut; r.shut.visible = shut; r.star.visible = tg.st !== 'far' && !!tg.show[tg.o.gold];
  }
  /** 灯：远处跑马看不出几盏；走近停稳；嚼的时候一格一格跳，停在哪盏就是哪盏 */
  _light(tg, i, r) {
    const t = this.t, st = tg.st, at = tg.spin(), g = tg.o.gold;
    for (let k = 0; k < 10; k++) {
      let c = C.off, glow = 0;
      if (st === 'far') { const on = CALM ? k % 2 === 0 : (k + Math.floor(t * 6) + i) % 3 === 0; c = on ? C.run : C.low; glow = on ? 0.4 : 0.05; } else if (st !== 'sleep' && tg.show[k]) { c = k === g ? C.gold : C.on; glow = k === g ? 0.55 : 0.36; if (st === 'chew' && at >= 0) { c = _c2.copy(c).multiplyScalar(0.55); glow *= 0.6; } }
      if (k === at) { const was = tg.was[k], blink = CALM || !tg.stopped || Math.sin((tg.t + (st === 'chew' ? 0 : 0.2)) * 15) > -0.3; if (blink) { c = was ? C.hit : C.dud; glow = was ? 0.8 : 0.25; } }
      this._set(i, k, c, glow);
    }
    const hot = st === 'hold' ? (CALM || Math.sin(tg.t * 14) > 0 ? 2.2 : 0.7) : st === 'sleep' ? 0 : 1; this._set(i, 10, hot ? _c2.copy(C.red).multiplyScalar(hot) : C.dark, hot > 1 ? 0.4 : 0); r.hot = hot;
  }
  dispose() { for (const m of this.own) { m.geometry.dispose(); m.material.map?.dispose(); m.material.dispose(); m.dispose?.(); } this.own = []; }
}
const _c2 = new THREE.Color();
