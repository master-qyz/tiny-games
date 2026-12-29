import { fit } from './fitting.js';
import { F as FIT, radius } from '../art/wheelFit.js';
// 车库里货车的改装演出：整车停在转盘上慢慢转。买下改装件时转盘把那一面转到镜头前，零件飞上去、砸稳、拧紧、发亮，再试一试；
// 换样子时动静更大，换称号时整车重新喷一遍漆。连着点就合并，绝不挡着继续买。由 garage.js 调用。
import * as THREE from 'three';
import './gearShow.css';
import { stageUp, vanRank, vanNote, VAN_IDS } from '../data/stages.js';
import { GEAR } from '../data/gear.js';
import { L as T } from '../i18n.js';
import { gotLine, nextLine, rankBanner } from './showKit.js';
import { ROOM } from './garageRoom.js';
import { cachedMesh, cyl, ring, torus, extrude, starPts } from '../art/kit.js';
import { toyMat } from '../art/materials.js';
import { makeRng, h, clamp, damp, smooth, wrapAngle } from '../core/util.js';

const PI = Math.PI, LIFT = FIT.disc, CAM = -0.2, HOME = 0.42, R = 2.72; // HOME：镜头和车头的夹角，平时停车的样子；CAM：镜头朝向
/** 每件改装看哪儿：转过去的角度（0 正对车头，π 正对车尾）、车身坐标里的中心、取景宽高、俯角。Z 为车尾面 */
const LOOK = {
  cargo:  (l, Z) => (l === 1 ? [0.95, 0, 2.1, -0.9, 5, 2.4, 0.3] : l < 4 ? [0.8, 0.1, 2.4, -0.15, 3.5, 2, 0.34] : l === 10 ? [1.2, 0.5, 1.0, Z + 1.1, 4.6, 2.7, 0.08] : l < 7 ? [1.2, 0.5, 1.6, -0.8, 5, 2.7, 0.14] : l < 14 ? [1.0, 0, 2.5, -0.9, 5, 2.7, 0.24] : [1.0, 0, 1.6, -0.6, 7, 3.8, 0.14]),
  engine: (l, Z) => (l < 3 ? [2.6, 0, 0.6, Z, 3, 1.9, 0.14] : l === 3 ? [0.42, 0, 2.2, 1.3, 3.6, 2.3, 0.24] : l === 4 ? [0.5, 0.15, 2.3, 1.4, 2.9, 1.8, 0.24] : l < 8 ? [0.9, 0.3, 2.2, 0.7, 4.2, 2.8, 0.1] : l < 10 ? [0.42, 0, 1.45, 2.4, 3.4, 2.3, 0.2] : [0.95, 0.5, 2.0, 0.8, 4.6, 3.2, 0.08]),
  armor:  (l, Z) => (l === 7 ? [2.6, 0, 0.8, Z, 3.6, 2.2, 0.14] : l === 3 ? [1.15, 0.6, 0.9, -0.2, 4.8, 2.5, 0.08] : l === 4 ? [1.05, 0.8, 0.7, -0.2, 3.9, 2, 0.12] : l === 10 ? [0.8, 0, 1.3, 0.3, 6.6, 3.6, 0.14] : l === 5 ? [0.5, 0, 1.6, 1.9, 4, 2.5, 0.1] : l === 1 || l === 8 ? [0.55, 0.1, 1.0, 2.2, 4.4, 2.7, 0.13] : [0.45, 0, 0.95, 2.6, 3.2, 1.9, 0.1]),
  tires:  (l) => (l === 1 || l === 3 || l === 6 ? [1.0, 0.4, 0.95, 0, 6, 2.9, 0.06] : [0.95, 0.9, 0.75, 1.1, 3.3, 1.9, 0.06]),
  nitro:  (l, Z) => (l < 3 ? [1.95, 0.6, 1.5, Z + 0.2, 3.4, 2.4, 0.12] : l === 3 ? [2.6, 0, 0.9, Z, 3.6, 2.3, 0.12] : l === 4 ? [2.75, 0, 0.5, Z - 0.2, 2.5, 1.6, 0.1] : l === 6 || l === 7 ? [2.3, 0, 2.45, Z + 0.3, 3.4, 2.1, l > 6 ? 0.4 : 0.16] : [2.45, 0, 1.75, Z + 0.2, 4.6, 3.3, 0.17]),
};
/** 从哪儿飞来：[x, y, z]，车身坐标 */
const FROM = { cargo: [0, 2.6, 0], engine: [0, 1.9, 1.5], armor: [0, 0.5, 2.8], tires: [0, 0, 0], nitro: [0, 0.9, -2.8] };
const CLANG = { cargo: 'land', engine: 'winchjam', armor: 'doorbang', tires: 'landcar', nitro: 'hook' };
const _v = new THREE.Vector3(), _b = new THREE.Box3(), _c = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0);

/** 转盘：花纹钢板，黄黑一圈边，正中一颗星 */
const turntable = () => cachedMesh('van_turntable', (k) => {
  k.add(cyl(R, R, LIFT, 72, 0.012), '#3a302d', [0.62, 0.35, 0], { y: LIFT / 2, ao: 0 }); k.add(ring(R + 0.05, R - 0.02, LIFT * 0.8, 72, 0.01), '#d9a03c', 'brass', { y: LIFT * 0.4, ao: 0 });
  for (let i = 0, n = 48; i < n; i++) { const a = (i / n) * PI * 2, b = ((i + 0.5) / n) * PI * 2, q = 0.05, r0 = R - 0.3, r1 = R - 0.07; k.add(extrude([[Math.cos(a) * r0, Math.sin(a) * r0], [Math.cos(a + q) * r1, Math.sin(a + q) * r1], [Math.cos(b + q) * r1, Math.sin(b + q) * r1], [Math.cos(b) * r0, Math.sin(b) * r0]], 0.006, 0), '#ffc23a', 'satin', { y: LIFT + 0.002, rx: -HALF, ao: 0 }); }
  k.add(torus(R - 0.37, 0.012, 4, 64), '#d9a03c', 'brass', { y: LIFT + 0.002, rx: HALF, ao: 0 }); k.add(extrude(starPts(0.62, 0.27), 0.008, 0), '#ef4a2a', 'satin', { y: LIFT + 0.002, rx: -HALF, ao: 0 }); k.add(torus(0.8, 0.014, 4, 40), '#fff1c2', 'satin', { y: LIFT + 0.002, rx: HALF, ao: 0 });
  for (let i = 0; i < 72; i++) { const a = i * 2.39996, r = 0.95 + (i / 72) * 1.3; k.add(extrude([[-0.07, 0], [0, -0.018], [0.07, 0], [0, 0.018]], 0.008, 0), '#5a4d48', 'metal', { x: Math.cos(a) * r, y: LIFT + 0.002, z: Math.sin(a) * r, rx: -HALF, rz: (i & 1 ? 0.785 : -0.785), order: 'YXZ', ao: 0 }); } // 防滑花纹
}, { material: toyMat, cast: false });
const HALF = PI / 2;

export class VanShow {
  constructor(garage) {
    this.g = garage; this.key = ''; this.tab = ''; this.rank = -1; this.runs = []; this.buys = []; this.theta = HOME; this.want = HOME; this.hold = 0; this.shot = null; this.box = ''; this.burn = 0; this.rev = 0; this.sweep = null; this.prime = false;
    this.spark = makeRng(37); this.at = garage.van.root.position.clone(); this.disc = turntable(); this.disc.position.set(this.at.x, 0, this.at.z); garage.scene.add(this.disc); this.pose();
    this.el = h('div.gear-plate.van-plate', { 'aria-live': 'polite' }, (this.b = h('b')), (this.s = h('small')), h('i')); this.still = garage.rig.still;
  }
  get van() { return this.g.van; }

  /** 存档 → 外形。now：不演，直接到位 */
  sync(levels, now = false) {
    const k = JSON.stringify(levels); if (k === this.key) return; this.key = k; const rk = vanRank(levels), up = this.rank >= 0 && rk.rank > this.rank, buys = this.buys.splice(0);
    this.van.setLevel(0, levels); this.van.setShift((this.van.length - 5) / 2); this.rank = rk.rank; this.rk = rk; for (const r of this.runs) r.fresh = true;
    if (this.prime || this.sweep) { this.hide(this.prime || this.sweep.t < 0.65); if (this.prime) this.coat(9); } // 底漆还没干就又买了：新网格接着喷
    if (now || this.tab !== 'van' || !buys.length) { this.calm(); if (!this.newsT) this.title(); return; }
    const last = buys.at(-1); for (const b of buys) if (b === last || b.big) this.start(b);
    if (up) { if (this.sweep) this.clean(); this.sweep = null; this.prime = true; this.hide(true); this.coat(9); } // 换称号：先整车刷一层灰底漆，新零件砸稳了再上色
    this.act(last);
  }
  /** 刚买下 id 的第 lv 级（外形稍后由 sync 换上） */
  react(id, lv, n) { this.buys.push({ id, lv, n, big: stageUp(id, lv) }); }
  /** 在单子上走到这一行：转盘转到那一面。lv 看第几级会装在哪儿 */
  peek(id, lv) { if (this.runs.length || this.prime || this.sweep || !LOOK[id]) return; this.shot = LOOK[id](Math.max(1, lv), this.van.rear); this.want = this.shot[0]; this.hold = 4; this.aim(false, 4); }
  start({ id, lv, big }) {
    const old = this.runs.find((r) => r.id === id), r = old || { id }; if (!old) this.runs.push(r);
    const far = Math.abs(wrapAngle(LOOK[id](lv, this.van.rear)[0] - this.theta)) > 0.7; Object.assign(r, { lv, big: !!big, t: 0, hitAt: big ? (far ? 0.62 : 0.5) : far ? 0.4 : 0.26, hit: false, ticks: 0, fresh: true, tried: false });
  }

  /** 一次购买的整套动作：转过去、推近、铭牌 */
  act({ id, lv, n, big }) {
    const g = this.g, up = this.prime, name = GEAR[id].name; this.shot = LOOK[id](lv, this.van.rear); this.want = this.shot[0]; this.hold = up ? 3.6 : big ? 2.5 : 1.5; this.main = id; this.aim(false, 6.5);
    this.news(vanNote(id, lv), up ? T(`${name} ${n} 级`, `${name} Lv.${n}`) : gotLine(id, n), big, up ? 3.4 : big ? 2.5 : 1.8); g.audio.play('whoosh', { vol: big ? 0.6 : 0.35 });
  }
  /** 砸稳的那一下 */
  land(r) {
    const g = this.g, fx = g.fx, c = this.center(r), n = r.big ? 26 : 12; g.vanKick = r.big ? 1 : 0.5; if (r.id === this.main) g.rig.kick(r.big ? 0.085 : 0.035);
    fx.emit('spark', c, n, { speed: r.big ? 4.4 : 2.8, up: 2.4, spread: 0.7 }); fx.emit('smoke', _v.set(this.van.root.position.x, 0.25, this.van.root.position.z), r.big ? 8 : 3, { speed: 2.2, up: 0.5, size: 0.5 });
    g.audio.play('clank', { vol: r.big ? 0.9 : 0.6 }); g.audio.play(CLANG[r.id], { vol: r.big ? 0.8 : 0.45 }); if (this.prime && r.id === this.main) this.repaint(); if (r.id === 'engine' && !r.big) { fit(g,'smog'); if (g.fit) g.audio.play('engineStart'); } if (!r.big) return;
    fx.emit('star', this.center(r), 16, { speed: 3, up: 2.6, size: 0.2, spread: 0.6 }); g.audio.play('unlock', { vol: 0.75, delay: 0.12 });
  }
  /** 换样以后试一下新家伙 */
  tryOut(r) {
    const a = this.g.audio;
    if (r.id === 'engine') { fit(this.g,'smog'); this.rev = r.lv >= 10 ? 1.5 : r.lv >= 5 ? 0.9 : 0; this.g.vanKick = 0.7; a.play('engineStart', { vol: 0.7 }); if (r.lv < 5) this.puff(6); }
    else if (r.id === 'nitro') { this.burn = r.lv >= 3 ? 0.75 : 0; a.play('nitro', { vol: r.lv >= 3 ? 0.65 : 0.3 }); this.puff(5); }
    else if (r.id === 'cargo') a.play('horn', { vol: 0.55 }); else if (r.id === 'armor') { a.play('hit', { vol: 0.5 }); this.g.vanKick = 0.6; } else { a.play('screech', { vol: 0.3 }); this.puff(8); }
  }
  /** 车尾冒一股烟 */
  puff(n) { const p = this.world(_c.set(0, 0.35, this.van.rear - 0.3)); this.g.fx.emit('smoke', p, n, { speed: 1.6, up: 0.8, spread: 1 }); }
  /** 换称号：一道亮光从车头扫到车尾，扫过的地方就是新漆 */
  repaint() {
    const g = this.g; this.sweep = { t: 0 }; this.prime = false; this.shot = null; this.want = HOME + 0.45; this.aim(false, 4); g.audio.play('levelup'); rankBanner(g, this.rk.name, T('整车重新涂装', 'New paint, new title'), 2400); this.news(this.rk.name, T('整车重新涂装', 'New paint, new title'), true, 3);
  }

  // ---------- 逐帧 ----------
  /** 零件的中心：车身坐标 → 世界 */
  center(r) {
    if (r.id === 'tires') return this.world(_c.set((this.spark() < 0.5 ? -1 : 1) * 1.05, 0.45, this.spark() < 0.5 ? 1.5 : -1.6)); const b = r.box; if (!b) return this.world(_c.set(0, 1.4, 0));
    const L = LOOK[r.id](r.lv, this.van.rear); return this.world(_c.set(clamp(L[1] + 0.35, b.min.x, b.max.x), clamp(L[2], b.min.y, b.max.y), clamp(L[3], b.min.z, b.max.z)));
  }
  world(p) { return p.setZ(p.z + (this.van.length - 5) / 2).applyAxisAngle(Y, this.van.root.rotation.y).add(this.van.root.position); }
  bind(r) { r.fresh = false; const G = this.van.parts[r.id]; r.box = null; if (!G || !G.children.length) return; _b.makeEmpty(); for (const m of G.children) if (m.visible && m.geometry.attributes.position?.count) { m.geometry.computeBoundingBox(); _b.union(m.geometry.boundingBox.clone().translate(m.position)); } r.box = _b.isEmpty() ? null : _b.clone(); }
  step(r, dt) {
    if (r.fresh) this.bind(r); r.t += dt; const k = clamp(r.t / r.hitAt, 0, 1), e = 1 - k * k, F = FROM[r.id], d = r.big ? 1 : 0.24, q = r.t - r.hitAt, sq = q > 0 ? Math.exp(-q * 9) * Math.cos(q * 30) * (r.big ? 0.15 : 0.07) : 0, sx = 1 + sq * 0.6, sy = 1 - sq, G = this.van.parts[r.id];
    if (G) { const c = r.box ? r.box.getCenter(_c) : _c.set(0, 0, 0), pop = r.big ? 0.35 + 0.65 * smooth(Math.min(1, k * 1.6)) : 1; G.scale.set(sx * pop, sy * pop, sx * pop); G.position.set(F[0] * e * d + c.x * (1 - sx * pop), F[1] * e * d + c.y * (1 - sy * pop), F[2] * e * d + c.z * (1 - sx * pop)); this.flash(G, r, q); }
    if (r.id === 'tires') { let up = 0; this.van.wheels.forEach((w, i) => { const Q = this.van.plan, kk = clamp((r.t - (i >> 1) * 0.07 * d) / r.hitAt, 0, 1), o = 1 - kk * kk; up = Math.max(up, o); w.position.x = (i & 1 ? -1 : 1) * (Q.wx + o * (r.big ? .23 : .15)); if (kk < 1) w.rotation.x += dt * 16; if (w.visible) w.position.y = radius(w); }); this.van.hop = Math.max(0, up) ** 0.5 * (r.big ? 0.34 : 0.1); }
    if (!r.hit && k >= 1) { r.hit = true; this.land(r); }
    const N = r.big ? 5 : 3; if (r.hit && r.ticks < N && q > 0.1 + r.ticks * 0.085) { r.ticks++; const c = this.center(r); this.g.audio.play('lockhit', { vol: 0.32, rate: 1.25 + r.ticks * 0.07 }); this.g.fx.emit('spark', c, 5, { speed: 2.2, up: 1.4, spread: 1.1 }); }
    if (r.big && !r.tried && q > 0.62) { r.tried = true; if (r.id === this.main) this.tryOut(r); }
    return q < (r.big ? 0.95 : 0.55);
  }
  /** 新零件亮一下再凉下来：直接乘顶点色 */
  flash(G, r, q) {
    const f = q < 0 ? (r.big ? 1.5 : 1.15) : 1 + (r.big ? 2.4 : 1.1) * (1 - smooth(clamp(q / (r.big ? 0.55 : 0.35), 0, 1))); if (this.sweep || this.prime || Math.abs(f - (r.f || 0)) < 0.01) return; r.f = f;
    for (const m of G.children) { const A = m.geometry.attributes.color; if (!A || m.material !== toyMat) continue; const B = (m.geometry.userData.base ||= A.array.slice()), C = A.array; for (let i = 0; i < C.length; i++) C[i] = B[i] * f; A.needsUpdate = true; }
  }
  settle(r) { const G = this.van.parts[r.id]; if (G) { G.position.set(0, 0, 0); G.scale.setScalar(1); if (r.f && r.f !== 1 && !this.prime) for (const m of G.children) { const B = m.geometry.userData.base; if (B) { m.geometry.attributes.color.array.set(B); m.geometry.attributes.color.needsUpdate = true; } } } if (r.id === 'tires') { const Q = this.van.plan; this.van.wheels.forEach((w, i) => { w.position.x = (i & 1 ? -1 : 1) * Q.wx; w.scale.setScalar(1); }); this.van.hop = 0; } }
  hide(v) { for (const m of this.van.decals) m.visible = !v; }
  spray(dt) {
    const S = this.sweep, was = S.t; S.t += dt; const T = 1.05, k = clamp(S.t / T, 0, 1), z1 = 3.2, z0 = this.van.rear - 0.7, zf = z1 + (z0 - z1) * k; if (was < T * 0.62 && S.t >= T * 0.62) this.hide(false);
    this.coat(zf);
    if (this.spark() < dt * 50) this.g.fx.emit('spark', this.world(_c.set((this.spark() - 0.5) * 2.3, 0.6 + this.spark() * 2, zf - (this.van.length - 5) / 2)), 3, { speed: 1.6, up: 1.6 });
    if (k >= 1) { this.clean(); this.sweep = null; const g = this.g, p = _v.copy(this.van.root.position).setY(3); g.fx.emit('confetti', p, 70, { speed: 4, up: 3.4, spread: 2 }); g.audio.play('achieve'); g.rig.kick(0.08); g.vanKick = 1; this.rev = 0.8; }
  }
  /** 上色进行到 zf：前面是新漆（刚扫过的一截发亮），后面还是灰底漆 */
  coat(zf) {
    this.van.body.traverse((m) => {
      const A = m.isMesh && m.material === toyMat && m.geometry.attributes.color; if (!A || m.geometry.userData.shared) return; const B = (m.geometry.userData.base ||= A.array.slice()), P = m.geometry.attributes.position.array, C = A.array, oz = m.position.z;
      for (let i = 0; i < C.length; i += 3) { const d = P[i + 2] + oz - zf; if (d < 0) { C[i] = 0.62 + B[i] * 0.2; C[i + 1] = 0.58 + B[i + 1] * 0.2; C[i + 2] = 0.5 + B[i + 2] * 0.2; } else { const g = d < 0.42 ? (1 - d / 0.42) ** 2 * 3 : 0; C[i] = B[i] + g; C[i + 1] = B[i + 1] + g * 0.62; C[i + 2] = B[i + 2] + g * 0.2; } } A.needsUpdate = true;
    });
  }
  /** 把喷漆改过的顶点色还回去 */
  clean() { this.hide(false); this.van.body.traverse((m) => { const B = m.isMesh && m.geometry.userData.base; if (B && !m.geometry.userData.shared) { m.geometry.attributes.color.array.set(B); m.geometry.attributes.color.needsUpdate = true; } }); }
  calm() { for (const r of this.runs) this.settle(r); this.runs.length = 0; this.buys.length = 0; if (this.sweep) { this.clean(); this.sweep = null; } if (this.prime) { this.prime = false; this.clean(); } this.hold = this.burn = this.rev = 0; this.shot = null; }

  // ---------- 铭牌 ----------
  title() { if (!this.rk) return; this.newsT = 0; this.el.classList.remove('news', 'stage'); this.b.textContent = this.rk.name; this.s.textContent = nextLine(this.g.d, VAN_IDS); this.el.style.setProperty('--p', this.rk.k); }
  news(b, s, big, secs) { const c = this.el.classList; c.remove('news', 'stage'); void this.el.offsetWidth; this.b.textContent = b; this.s.textContent = s; c.add('news'); c.toggle('stage', !!big); this.newsT = secs; }

  // ---------- 镜头与转盘 ----------
  focus(tab) {
    const now = this.g.rig.rate > 50, on = tab === 'van'; this.tab = tab; this.el.classList.toggle('on', on); if (!on) { this.calm(); if (now) { this.theta = HOME; this.pose(); } return; }
    this.shot = null; this.hold = 1.6; this.want = HOME; if (now) this.theta = HOME; this.title(); this.aim(now);
  }
  /** 转盘角度 → 车的位置。车尾或车头扫向钱堆那边时，整车往左让一点 */
  pose() { const r = this.van?.root; if (!r) return; const y = CAM - this.theta; r.rotation.y = y; r.position.set(this.at.x - 0.5 * Math.abs(Math.sin(y)) ** 2 + 0.17, LIFT, this.at.z); this.disc.position.x = r.position.x; this.disc.rotation.y = y; }
  /** 要看的东西装进空白区；下面给铭牌留一条。俯着看的时候不能一路退到天花板上面去（手机竖屏那条窄画面会），退到头就换广一点的镜头 */
  aim(now = false, rate = 0) {
    const g = this.g, r = g.rig.rect; if (!r) return; const wide = r.w > r.h * 1.35, ph = r.h < 330 ? 50 : 74, f = wide ? clamp(38 / r.h, 0.05, 0.2) : clamp(ph / r.h, 0, 0.3), S = this.shot, tall = this.van.tall || 0, [th, x, y, z, w, H, pitch] = S || [0, 0, 1.55 + tall * 0.25, 0, 6.5, 3.8 + tall * 0.7, 0.12], hh = H / (1 - f);
    if (S) this.world2(x, z, th); else _v.set(this.at.x + 0.1, 0, this.at.z);
    g.rig.aim({ look: [_v.x, y + LIFT - hh * f * 0.5, _v.z], yaw: CAM, pitch, w, h: hh, near: Math.min(14, (ROOM.h - .9 - y) / Math.max(.05, Math.sin(pitch))), min: 3.4 }, now); if (rate) g.rig.rate = rate;
    this.el.classList.toggle('tight', r.h < 330 || r.w < 330); const cx = wide ? r.x + 14 : r.x + r.w / 2, by = r.y + r.h - (r.h < 330 ? 9 : 18); this.el.style.translate = `calc(${cx}px - ${wide ? 0 : 50}%) calc(${by}px - 100%)`;
  }
  world2(x, z, th) { const y = CAM - th; _v.set(x, 0, z + (this.van.length - 5) / 2).applyAxisAngle(Y, y); _v.x += this.at.x - 0.5 * Math.sin(y) ** 2 + 0.17; _v.z += this.at.z; }

  update(dt) {
    const g = this.g, on = this.tab === 'van', r = g.rig.rect;
    if (this.runs.length) { let k = 0; for (const p of this.runs) if (this.step(p, dt)) this.runs[k++] = p; else this.settle(p); this.runs.length = k; }
    if (this.sweep) this.spray(dt); this.burn = Math.max(0, this.burn - dt); this.rev = damp(this.rev, 0, 2.6, dt); this.van.rev = this.rev > 0.05 ? this.rev : 0;
    // 转盘：平时慢慢转一整圈，车头车尾多停一会儿；买了东西就转到那一面停住；离开车库页转回原位
    if (g.vanGo) return;
    if (!on) { const d = wrapAngle(HOME - this.theta); if (Math.abs(d) > 1e-3) { this.theta += d * (1 - Math.exp(-5 * dt)); this.pose(); } return; }
    if (this.hold > 0) { this.hold -= dt; this.theta += wrapAngle(this.want - this.theta) * (1 - Math.exp(-7.5 * dt)); if (this.hold <= 0 && this.shot) { this.shot = null; this.aim(false, 3); } }
    else if (!this.still) this.theta += dt * 0.36 * (1 - 0.55 * Math.cos((this.theta - HOME) * 2)); this.pose();
    const host = g.host; if (host && this.el.parentNode !== host) host.append(this.el);
    if (r) { const b = `${r.x | 0},${r.y | 0},${r.w | 0},${r.h | 0}`; if (b !== this.box) { this.box = b; this.aim(g.rig.rate > 50); } }
    if (this.newsT && (this.newsT -= dt) <= 0) this.title();
  }
}
