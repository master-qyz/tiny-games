// 印钞厂那条传送带：钞砖从机器背后的滑道拐上来，一路送到正门口码好。人踩上去，顺着快、逆着慢；停在上面的车不跟着走。
//   铃响六秒后工头从东门进来，走到扳道杆前面一扳，带子就倒着转：门口的砖一块一块跳回带子上，全堆到机器跟前。钱不会没了，只是又远了。
//   你按住杆子半秒扳回来；八秒后他再去。把他放倒，歇六秒。
// 砖就是 S.items.loose 里停稳的货：走近自动进包、伙计能搬、能扔，这里只管带着它们走。带上的东西记在 ride，两头的砖堆记在 piles。
import * as THREE from 'three';
import { L } from '../../../i18n.js';
import { LOOT } from '../../../data/loot.js';
import { SAY } from '../../../data/special.js';
import { KIT, PRESS } from '../../../data/tune.js';
import { toyMat } from '../../../art/materials.js';
import { ARM_Y, BELT, FORE, armGeo, beltRails, brickGeo, junkGeo, makeForeman, slidePts } from '../../../art/special/mint.js';
import { clamp, damp, dampAngle, lerp } from '../../../core/util.js';
import { FRONT, POOLED } from '../../items.js';
import { InstPool } from '../../pool.js';
import { lean, moveAgent } from '../../guards.js';
import { hum, say, sound } from './kit.js';

const B = PRESS.belt, F = PRESS.foreman, PITCH = 1.1, STEP = 0.4, GAP = 0.5, NEAR = 11, WALK = 2.5; // 箭头隔几米一个、隔几秒跳回一块、两块最近隔多远、几米内听得见、工头走多快
const _v = new THREE.Vector3(), _o = { x: 0, z: 0 }, POSE = { action: 'none', lean: 0 }, clip = clamp;
const VERT = 'attribute vec3 aB; varying vec3 v; void main(){ v = aB; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }';
/** v.x 从出钞口算起几米，v.y 横着 -1～1，v.z 0 滑道 1 直带子。箭头朝着走的方向：往门口绿的，倒回去红的；滑道永远往前 */
const FRAG = `uniform float uS, uA, uOn, uDir, uK; varying vec3 v; void main(){ float up = v.z < .5 ? 1. : uDir, q = v.z < .5 ? uA : uS, f = fract((v.x + up * abs(v.y) * .42 - q) / ${PITCH.toFixed(2)}), w = .025, m = v.z < .5 ? .5 : .74, a = smoothstep(0., w, f) * smoothstep(.36, .36 - w, f) * smoothstep(m, m - .05, abs(v.y)); float rib = smoothstep(.4, .5, abs(fract((v.x - q) / .22) - .5));
  vec3 base = vec3(.05, .052, .056) + .05 * rib, c = up > 0. ? vec3(.2, .92, .36) : vec3(1.2, .2, .08); gl_FragColor = vec4(mix(base, c * (.3 + .7 * uOn), a * (.35 + .65 * uOn)) * uK, 1.); }`;

/** 砖堆里第 i 块码在哪：中间先码，一层十二块。→ [x, y, z]，离堆的正中 */
const SLOT = [0, 1, 2].flatMap((r) => [0, 1, 2, 3].map((c) => [(c - 1.5) * 0.51, (r - 1) * 0.35])).sort((a, b) => Math.hypot(...a) - Math.hypot(...b));
export const slotAt = (i, o = [0, 0, 0]) => { const s = SLOT[i % SLOT.length], n = Math.floor(i / SLOT.length); o[0] = s[0] + (n % 2 ? 0.04 : 0); o[1] = n * 0.182; o[2] = s[1]; return o; };
const _s = [0, 0, 0];

export class Belt {
  /** tray 出钞盘外沿 { x, y, z } */
  constructor(S, tray) {
    const G = S.grid, m = S.level.map.belt, [[ax, az], [, bz]] = m.path; this.S = S; this.x = G.X(ax); this.z0 = G.Z(az); this.z1 = G.Z(bz); this.len = Math.abs(this.z0 - this.z1); this.dir = 1; this.v = 1; this.on = 0; this.roll = 0; this.slid = 0; this.ride = []; this.feed = 0; this.n = 0; this.flips = 0;
    this.curve = new THREE.CatmullRomCurve3(slidePts([tray.x - this.x, tray.y, tray.z - this.z0]).map((p) => new THREE.Vector3(...p)), false, 'catmullrom', 0.5); this.slide = this.curve.getLength(); this.drop = this.z0 + this.curve.getPoint(1).z; this.end = this.slide + (this.drop - this.z1) - 0.35; // drop 滑道落在带子上的地方；end 带子走完一共多少米
    this.path = Array.from({ length: 41 }, (_, i) => this.curve.getPointAt(i / 40)); this.piles = { door: { x: G.X(m.end[0]), z: G.Z(m.end[1]) - 0.1, y: BELT.top * 0.5, list: [] }, back: { x: this.x, z: this.drop - 1.1, y: BELT.top, list: [] } }; this.lever = { x: G.X(m.lever[0]), z: G.Z(m.lever[1]) };
  }
  build() {
    const S = this.S, sc = S.scene; for (const [t, g] of [['brick', brickGeo], ['junk', junkGeo]]) S.items.pools[t] ||= POOLED.includes(t) ? S.items.pool(t) : new InstPool(new THREE.Mesh(g(), toyMat), 64, S.items.root, { order: FRONT, cull: true });
    for (const t of ['brick', 'junk']) for (const p of S.items.pools[t].parts) p.im.castShadow = true;
    this.u = { uS: { value: 0 }, uA: { value: 0 }, uOn: { value: 0 }, uDir: { value: 1 }, uK: { value: 1 } }; const m = (this.mesh = new THREE.Mesh(this._ribbon(), new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms: this.u, side: THREE.DoubleSide }))); m.position.set(this.x, 0, this.z0); m.name = 'mint:belt'; m.frustumCulled = false; m.userData.solo = true; sc.add(m);
    const r = (this.rails = new THREE.Mesh(beltRails(this.len, this.curve), toyMat)); r.position.copy(m.position); r.castShadow = r.receiveShadow = true; r.name = 'mint:rails'; sc.add(r);
    const a = (this.arm = new THREE.Mesh(armGeo(), toyMat)); a.position.set(this.lever.x, ARM_Y, this.lever.z); a.rotation.order = 'YXZ'; a.castShadow = true; a.name = 'mint:arm'; sc.add(a); this._arm(1);
    const p = this.path, x0 = Math.min(...p.map((q) => q.x)), x1 = Math.max(...p.map((q) => q.x)), z0 = Math.min(...p.map((q) => q.z)), z1 = Math.max(...p.map((q) => q.z)); S.grid.solidBox(this.x + Math.max(x0, BELT.rail) + 0.1, this.z0 + z0 + 0.25, this.x + x1 + BELT.slide, this.z0 + z1, { tag: 'prop', h: 0.7 }); S.refreshPaths(); // 滑道占的地方不能走
  }
  _ribbon() {
    const P = [], A = [], I = [], W = BELT.slide, N = this.path.length - 1, t = new THREE.Vector3(), put = (x, y, z, u, v, k) => { P.push(x, y, z); A.push(u, v, k); };
    for (let i = 0; i <= N; i++) { const p = this.path[i]; this.curve.getTangentAt(i / N, t); const l = Math.hypot(t.x, t.z) || 1, sx = -t.z / l, sz = t.x / l; for (const s of [-1, 1]) put(p.x + sx * s * W, p.y, p.z + sz * s * W, (i / N) * this.slide, s, 0); if (i < N) { const a = i * 2; I.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } }
    const k = P.length / 3; for (const [z, s] of [[0, -1], [0, 1], [-this.len, -1], [-this.len, 1]]) put(s * BELT.half, BELT.top, z, -z, s, 1); I.push(k, k + 1, k + 2, k + 1, k + 3, k + 2);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('aB', new THREE.Float32BufferAttribute(A, 3)); g.setIndex(I); return g;
  }
  _arm(k) { this.arm.rotation.x = -0.5 * k; }
  /** 出一块：在出钞口，跟着滑道下来 */
  add(type) { const S = this.S, src = S.level._src('press', this.x, this.z0), it = S.take.lay(type, src), p = S.items.pools[type], l = S.items.drop(it, this.x + this.path[0].x, this.path[0].y, this.z0 + this.path[0].z, 0, 0, 0, { h: { type, pool: p, i: p.alloc() }, hold: 0, rest: true, yaw: 0 }); this.n++; this._get(l, 0); return l; }
  /** 别处的东西放上来：item 是 S.take 造的那个对象，放在带子哪一段（0 机器那头 → 1 门口） */
  put(item, k = 0.1) { const l = this.S.items.drop(item, this.x, BELT.top, this.drop - (this.drop - this.z1) * clip(k, 0, 0.95), 0, 0, 0, { hold: 0, rest: true, yaw: 0 }); this._adopt(l); return l; }
  _get(l, s, pose = true) { l.belt = 'ride'; l.s = s; l.lane = (this.S.rng() - 0.5) * 0.5; l.dx = 0; l.turn = pose ? (this.S.rng() - 0.5) * 0.3 : l.yaw; this.ride.push(l); }
  /** 落在带子上的（扔上来的、掉下来的、伙计放下的）：从落的地方接着走 */
  _adopt(l) { this._get(l, this.slide + clip(this.drop - l.z, 0, this.drop - this.z1), false); l.lane = clip(l.x - this.x, -0.45, 0.45); l.dx = 0; }
  over(o, r = 0) { return Math.abs(o.x - this.x) < BELT.rail + r && o.z < this.z0 + r && o.z > this.z1 - r; }
  /** 门口码了几块；一共还有几块没人拿 */
  pile() { return this.piles.door.list.length; }
  left() { const own = (l) => l.type === 'brick' || l.type === 'junk'; let n = 0; for (const l of this.S.items.loose) if (own(l)) n++; return n; }

  /** 换个方向。by：me 你扳的　foreman 工头扳的 */
  flip(by = 'me', dir = -this.dir) {
    if (dir === this.dir) return false; const S = this.S, q = this.lever; this.dir = dir; this.flips++; this.feed = 0.5; sound(S, 'mt_lever', { vol: clip(1.2 - Math.hypot(q.x - S.player.pos.x, q.z - S.player.pos.z) / 26, 0.35, 1) }); S.fx.emit('spark', _v.set(q.x, 0.8, q.z), 8, { speed: 2.2, up: 2 }); S.bus.emit('belt:flip', { dir, by }); return true;
  }

  // ---------------------------------------------------------------- 每帧
  update(dt, live) {
    const S = this.S, u = this.u, P = S.player; this.v = damp(this.v, this.dir, 6, dt); this.on = damp(this.on, 1, 4, dt); this._arm(this.v); const step = (this.v > 0 ? B.v : B.back) * this.v * dt; this.roll = (this.roll + step) % (PITCH * 22); this.slid = (this.slid + B.v * dt) % (PITCH * 22); // 22 个箭头正好也是 110 根棱
    u.uS.value = this.roll; u.uA.value = this.slid; u.uDir.value = this.v > 0 ? 1 : -1; u.uOn.value = this.on; u.uK.value = 0.45 + 0.55 * S.light.dimK;
    const p = P.pos, d = Math.hypot(Math.max(Math.abs(p.x - this.x) - BELT.rail, 0), Math.max(p.z - this.z0, this.z1 - p.z, 0)); hum(S, 'mt_belt', live ? 0.5 * clip(1 - d / NEAR, 0, 1) * Math.abs(this.v) : 0);
    if (live) { this._walk(dt); this._vac(dt); } this._goods(dt, step); this._feed(dt); this._stack(dt);
  }
  /** 人和伙计踩在上面：顺着快、逆着慢。推着的大件也跟着人走，停着的不动 */
  _walk(dt) {
    const S = this.S, P = S.player, k = -this.v * B.me * dt; if (!P.grab && this.over(P.pos)) { const h = P.held?.kind === 'push' ? P.held.p : null; P.pos.z += k; if (h) h.z += k; S.grid.resolve(P.pos, P.r); }
    for (const w of S.crew?.list || []) if (!w.in && this.over(w)) { _v.set(w.x, 0, w.z + k); S.grid.resolve(_v, 0.34, { skip: 'door', circles: false }); w.x = _v.x; w.z = _v.z; }
  }
  /** 带着吸尘器：再远半米的砖也自己飞进包，两手得空着。砖本来就压实了，不再压一遍 */
  _vac(dt) {
    const S = this.S, P = S.player, I = S.items; if ((this.suck = (this.suck || 0) - dt) > 0 || P.held || P.grab || P.busy || P.inv > 1.2 || !S.run.kit.items.includes('vacuum')) return;
    const l = I.loose.find((o) => (o.type === 'brick' || o.type === 'junk') && o.hold <= 0 && Math.hypot(o.x - P.pos.x, o.z - P.pos.z) < KIT.vacuum.r && P.canStow(S.take.lock(o.item) || o.item)); if (!l) return; this.suck = 0.08;
    I.remove(l, true); P.stow(l.item); S.take.got(l.item); I.launch(l.h, _v.set(l.x, l.y, l.z), (o) => P.back(o), { dur: 0.24, arc: 0.3, s1: 0.5, done: (q) => { I.kill(q); P.bagPop = 1; } }); sound(S, 'mt_brick', { vol: 0.5, rate: 1.2 });
  }
  _goods(dt, step) {
    const S = this.S, I = S.items, R = this.ride; for (const l of I.loose) if (!l.belt && l.rest && l.y < 0.3 && l.hold <= 0 && Math.abs(l.x - this.x) < BELT.half && l.z < this.drop && l.z > this.z1 + 0.3) this._adopt(l);
    for (let i = R.length - 1; i >= 0; i--) {
      const l = R[i]; if (l.gone) { R.splice(i, 1); continue; } const chute = l.s < this.slide; l.s += chute ? B.v * 0.62 * dt : step; // 滑道上慢一点，拐弯看得清
      if (l.s >= this.end || (!chute && l.s <= this.slide + 0.7 && this.dir < 0)) { R.splice(i, 1); this._land(l, l.s >= this.end ? 'door' : 'back'); continue; }
      if (chute && l.s < this.slide) { const f = (l.s / this.slide) * 40, a = Math.min(39, Math.floor(f)), p = this.path[a], q = this.path[a + 1], k = f - a; l.x = this.x + lerp(p.x, q.x, k); l.y = lerp(p.y, q.y, k) + 0.01; l.z = this.z0 + lerp(p.z, q.z, k); l.yaw = Math.atan2(q.x - p.x, q.z - p.z) + Math.PI / 2; l.dx = l.x - this.x - l.lane; }
      else { l.dx = damp(l.dx, 0, 3.5, dt); l.x = this.x + l.lane + l.dx; l.y = BELT.top; l.z = this.drop - (l.s - this.slide); l.yaw = dampAngle(l.yaw, l.turn, 6, dt); }
      I.place(l.h, l.x, l.y, l.z, l.yaw);
    }
  }
  /** 到头了：砖码进那一头的堆里；别的东西滚到边上等你拿 */
  _land(l, to) {
    const S = this.S, q = this.piles[to]; if (l.type === 'brick' || l.type === 'junk') { l.belt = to; l.fall = 0; q.list.push(l); if (to === 'door' && Math.hypot(S.player.pos.x - q.x, S.player.pos.z - q.z) < 14) sound(S, 'land', { vol: 0.35, rate: 1.1 }); return; }
    l.belt = 'done'; const side = l.lane < 0 ? -1 : 1; l.x = q.x + side * 1.35; l.z = q.z; l.y = 0; _v.set(l.x, 0, l.z); S.grid.resolve(_v, l.r, {}); l.x = _v.x; l.z = _v.z; S.items.place(l.h, l.x, 0, l.z, l.yaw);
  }
  /** 两头的堆往带子上跳：正着转，机器跟前那堆往外送；倒着转，门口那堆往回走。一次一块，前面空出来才放 */
  _feed(dt) {
    if ((this.feed -= dt) > 0) return; this.feed = STEP; const out = this.dir > 0, q = this.piles[out ? 'back' : 'door'], l = q.list.at(-1); if (!l) return; const s = out ? this.slide + 0.75 : this.end - 0.05; if (this.ride.some((o) => Math.abs(o.s - s) < GAP)) return;
    q.list.pop(); l.belt = 'ride'; l.s = s; l.lane = clip(l.x - this.x, -0.4, 0.4); l.dx = l.x - this.x - l.lane; l.turn = l.yaw; this.ride.push(l); if (!out) { sound(this.S, 'mt_brick', { vol: 0.4, rate: 0.8 }); if (!this.cried || this.S.t - this.cried > 3) { this.cried = this.S.t; this.S.ui.floatAt(_v.set(q.x, 1.4, q.z), this.S.camera, say(SAY.mint.back), 'bad', 1.2); } }
  }
  /** 码着的砖各就各位：拿走一块，后面的补上来 */
  _stack(dt) {
    for (const k in this.piles) {
      const q = this.piles[k], A = q.list; let n = 0; for (let i = 0; i < A.length; i++) if (!A[i].gone) A[n++] = A[i]; A.length = n;
      for (let i = 0; i < n; i++) { const l = A[i]; slotAt(i, _s); const x = q.x + _s[0], y = q.y + _s[1], z = q.z + _s[2]; if (l.fall < 0.35) l.fall += dt; else if (Math.abs(l.x - x) + Math.abs(l.z - z) + Math.abs(l.y - y) < 0.004) continue; l.x = damp(l.x, x, 9, dt); l.z = damp(l.z, z, 9, dt); l.y = damp(l.y, y, 12, dt); l.yaw = dampAngle(l.yaw, 0, 8, dt); const h = l.fall < 0.35 ? Math.sin((l.fall / 0.35) * Math.PI) * 0.22 : 0; this.S.items.place(l.h, l.x, l.y + h, l.z, l.yaw); }
    }
  }
  dispose() { this.S.audio?.loop('mt_belt', 0); for (const m of [this.mesh, this.rails]) { m?.geometry.dispose(); } } // 带子的着色器材质留给 disposeTree 收：自己先放掉，three 会给同一段源码发新编号，每进一次就多编一份
}

/** 工头：不追人、不抓人、不占保安名额。come 去扳　pull 正在扳　stand 站一边看着　down 刚爬起来歇着 */
export class Foreman {
  constructor(S, belt) { this.S = S; this.belt = belt; this.t = F.at; this.st = 'away'; this.g = null; this.pull = 0; const q = belt.lever; this.at = { x: q.x + 0.85, z: q.z + 0.1 }; this.post = { x: q.x + 2.6, z: q.z + 0.4 }; }
  /** 趁黑幕先建好模，铃响那下不卡 */
  build() { this.ch = lean(this.S, () => makeForeman(this.S.engine.mobile)); this.ch.root.visible = false; this.ch.root.position.set(this.at.x, 0, this.at.z); this.ch.root.rotation.y = -Math.PI / 2; this.S.scene.add(this.ch.root); this.S.warm.push(this.ch.root); }
  _go(st, t = 0) { this.st = st; this.t = t; this.ch.pose = st === 'pull' ? FORE.pull : null; this.f = null; }
  /** 从东门进来 */
  enter() {
    const S = this.S, e = S.level.entries.slice().sort((a, b) => b.x - a.x)[0], x = e ? e.x - e.s * 0.4 : this.post.x, z = e ? e.z : this.post.z; if (e && e.want < 1) { e.want = 1; S.audio.play('doorbang', { vol: 0.7 }); }
    this.ch.root.visible = true; this.g = S.guards.spawn('foreman', x, z, { state: 'sleep', ch: this.ch, inCap: false, yaw: -Math.PI / 2 }); this._go('come'); S.audio.play('guardshout', { rate: 0.8 }); this._cry(L('谁开的机器？！', 'Who turned this on?!')); // state 写 sleep：别的插件都当他不存在，动作归 drive 管
  }
  _cry(text, kind = 'info') { this.S.ui.floatAt(_v.set(this.g.x, 2.5, this.g.z), this.S.camera, text, kind, 1.2); }
  /** 你把杆子扳回来了：过一阵他再去 */
  again() { if (this.g && this.st !== 'down') this._go('stand', F.again); }
  update(dt, live) {
    if (!live || !this.S.alarm) return; if (!this.g) { if ((this.t -= dt) <= 0) this.enter(); return; } if (this.g.stun > 0) return;
    if (this.st === 'down' || this.st === 'stand') { if (this.t > 0) this.t -= dt; if (this.t <= 0 && this.belt.dir > 0) this._go('come'); }
  }
  /** 保安那边问他怎么动 */
  drive(g, dt) {
    if (g !== this.g) return null; const S = this.S, P = S.player.pos; POSE.lean = 0; POSE.action = 'none'; if (this.st === 'pull') {
      g.vx = g.vz = 0; g.x = damp(g.x, this.at.x, 8, dt); g.z = damp(g.z, this.at.z, 8, dt); g.yaw = dampAngle(g.yaw, -Math.PI / 2, 12, dt); this.pull += dt; this.ch.tug = clip(this.pull / F.pull, 0, 1); this.belt.arm.rotation.x = -0.5 + this.ch.tug * 0.35; if (this.pull >= F.pull) { this.belt.flip('foreman', -1); this._cry(L('钱都给我回来！', 'Back it goes!')); this._go('stand', 0); } return POSE;
    }
    const to = this.st === 'come' ? this.at : this.post, d = this._step(g, to, dt); if (this.st === 'come' && d < 0.35) { if (this.belt.dir < 0) this._go('stand', 0); else { this._go('pull'); this.ch.tug = this.pull = 0; } }
    if (this.st !== 'come' && d < 0.5) { g.vx = g.vz = 0; g.yaw = dampAngle(g.yaw, Math.atan2(P.x - g.x, P.z - g.z), 5, dt); if (this.st !== 'pull') this.ch.pose = Math.hypot(P.x - g.x, P.z - g.z) < 6 ? FORE.shake : null; } else if (this.st !== 'pull') this.ch.pose = null; return POSE;
  }
  _step(g, to, dt) {
    const S = this.S, d = Math.hypot(to.x - g.x, to.z - g.z); if (d < 0.25) { g.vx = g.vz = 0; return d; } if (!this.f || this.ver !== S.grid.ver || this.to !== to) { this.ver = S.grid.ver; this.to = to; this.f = S.grid.distField(to.x, to.z, 0.38, this.f); this.wait = 0; }
    if ((this.wait -= dt) <= 0) { this.wait = 0.2; S.grid.steer(this.f, g.x, g.z, 0.36, _o, to); this.tx = _o.x; this.tz = _o.z; } g.ghost = true; moveAgent(S, g, this.tx, this.tz, this.st === 'come' ? WALK : WALK * 0.7, dt); return d;
  }
  /** 被放倒、又爬起来 */
  guard(g, what) { if (g !== this.g || what === 'spawn') return; if (what === 'down') { this._go('down', F.down); } else if (g.stun <= 0) { g.state = 'sleep'; g.think = 0; } }
}
