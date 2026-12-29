// 假箱子（海湾储蓄二档起）：保管箱里混着几只假的，撬开跳出弹簧拳头，响一声，什么都没有。撬之前就看得出来：
// 真的用了好多年，锁眼旁边三道划痕；假的崭新，锃亮一块面板，走近了还嗡嗡抖。一面墙最多一半是假的，小保险柜不掺假。
// 一面墙的真箱子全开了、假的一只没碰，夸一句。带着听诊器：撬棍一搭上假的就听得出来。伙计撬到假的，挨揍的是他，不算你的。
import * as THREE from 'three';
import { L } from '../../../i18n.js';
import { RULE, TIER } from '../../../data/tune.js';
import { geoOf, into } from '../../../art/gpt/index.js';
import { cachedMesh, box, cyl, sphere } from '../../../art/kit.js';
import { fine, moved, only, tint } from '../../../art/retint.js';
import { haptics } from '../../../core/haptics.js';
import { smooth } from '../../../core/util.js';
import { First, far, hit, point } from './first.js';

const T = TIER.dummy, HUM = RULE.dummy.hum, PI2 = Math.PI / 2, SHOW = 1.7, _v = new THREE.Vector3(), _m = new THREE.Matrix4(); // 拳头在外头晃几秒
const W = 0.8, IN = 0.02; // 柜门多宽；门板厚的中心比铰链那条线缩进多少，和 art/props.js 的 depositWall 一样

/**
 * 挑哪几只是假的。boxes 每只带 wall（哪一面墙），返回一个 Set。
 * 总数 = 几成，至少 min 只；一面墙最多 half 成，免得有一面几乎全是假的
 */
export function pickFakes(boxes, rng, { part = T.part, min = T.min, half = RULE.dummy.halfWall } = {}) {
  const list = boxes.filter((b) => !b.safe), out = new Set(), room = new Map(); for (const b of list) room.set(b.wall, (room.get(b.wall) || 0) + half); const want = Math.min(list.length, Math.max(min, Math.round(list.length * part)));
  for (let i = list.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [list[i], list[j]] = [list[j], list[i]]; }
  for (const b of list) { if (out.size >= want) break; const k = room.get(b.wall); if (k < 1) continue; room.set(b.wall, k - 1); out.add(b); } return out;
}

/** 真箱子锁眼旁边的划痕：三道深的，底下各垫一道亮茬。原点在柜门正中，朝 +Z */
export const scratches = () => cachedMesh('tier_scratch', (k) => {
  for (const [x, y, l, r] of [[0.235, 0.02, 0.3, 1.02], [0.29, -0.04, 0.34, 0.9], [-0.27, -0.07, 0.28, -0.86], [0.03, -0.2, 0.26, 0.2]]) { k.add(box(l, 0.03, 0.006, 0), '#3a2c26', 'matte', { x, y, z: 0.036, rz: r, ao: 0 }); k.add(box(l * 0.8, 0.011, 0.008, 0), '#f4f8f6', 'satin', { x: x + 0.012, y: y - 0.012, z: 0.037, rz: r, ao: 0 }); }
}, { cast: false });
/** 假箱子的崭新面板：整块雪亮的钢板，镶一圈金线，斜着三道反光 */
export const shinyPlate = () => cachedMesh('tier_shiny', (k) => {
  k.add(box(0.7, 0.46, 0.008, 0), '#eaf6f8', [0.28, 0.15, 0.16], { z: 0.034, ao: 0 });
  for (const s of [-1, 1]) { k.add(box(0.7, 0.022, 0.012, 0), '#ffd66a', 'brass', { y: s * 0.225, z: 0.038, ao: 0 }); k.add(box(0.022, 0.45, 0.012, 0), '#ffd66a', 'brass', { x: s * 0.34, z: 0.038, ao: 0 }); }
  for (const [x, w] of [[-0.24, 0.075], [-0.135, 0.032], [0.245, 0.05]]) k.add(box(w, 0.43, 0.004, 0), '#ffffff', [0.12, 0, 0.7], { x, z: 0.0395, rz: -0.36, sy: 0.92, ao: 0 });
}, { cast: false });
/** 弹簧拳头的初稿：原点在箱口，拳头朝 +Z，弹簧单独一件（拉长缩短） */
export const springFist = () => {
  const raw = geoOf('bigjob_smalls', 'fist'), SPR = [['#ac957a', '#dfe8ea', 'chrome']], RED = [['#cc1f08', '#e4391f', 'satin']], isSpring = (c, m, [, , z]) => m[1] > 0.9 && m[0] < 0.2 && z > -0.24, isGlove = (c, m) => m[1] < 0.1; // 定稿：弹簧和拳套拆开，各归各的原点；墙上那块铁底板不要，它是从箱子里弹出来的
  const spring = cachedMesh('tier_spring', (k) => { if (raw) return void into(k, null, { geo: moved(tint(only(raw, isSpring), SPR), (p) => { p.y -= 0.2; p.z = (p.z + 0.235) / 0.215; }) }); for (let i = 0; i < 9; i++) k.add(cyl(0.085, 0.085, 0.035, 12, 0), i & 1 ? '#7d9196' : '#dfe8ea', 'metal', { z: (i + 0.5) / 9, rx: PI2 }); }), glove = cachedMesh('tier_glove', (k) => {
    if (raw) { into(k, null, { geo: fine(moved(tint(only(raw, isGlove), RED), (p) => { p.y -= 0.2; p.z += 0.05; }), 0.003), s: 1.35 }); k.add(cyl(0.14, 0.15, 0.07, 14, 0.02), '#fff3d8', 'satin', { z: 0.0, rx: PI2 }); return; }
    k.add(sphere(0.2, 16, 12), '#e4391f', 'satin', { z: 0.2, sx: 1.08, sy: 0.95 }); k.add(sphere(0.105, 12, 9), '#e4391f', 'satin', { x: -0.16, y: 0.07, z: 0.13 }); k.add(cyl(0.12, 0.13, 0.12, 14, 0.02), '#fff3d8', 'satin', { z: 0.01, rx: PI2 }); for (const x of [-0.075, 0.01, 0.095]) k.add(box(0.012, 0.13, 0.02, 0), '#8c1f12', 'matte', { x, y: 0.02, z: 0.395, ao: 0 });
  }), g = new THREE.Group(); g.add(spring, glove); g.userData = { spring, glove }; return g;
};

export default class Dummy {
  static order = 300;
  constructor(S) { this.S = S; this.marks = []; this.walls = new Map(); this.buzz = 0; this.pop = null; this.at = -9; this.tapped = null; this.n = { fakes: 0, hits: 0, clean: 0 }; this.first = new First(S, 'dummy', { ic: 'box', near: 2.6, sec: 1.6, at: () => this._near() }); this.un = S.bus.on('box', (e) => this._opened(e)); }
  build() {
    const S = this.S, V = S.level, fakes = pickFakes(V.boxes, S.rng); for (const b of V.boxes) {
      if (b.safe) continue; b.fake = fakes.has(b); const m = { b, real: scratches(), shine: shinyPlate(), at: new THREE.Matrix4() }, side = b.door.mesh.position.x > 0 ? 1 : -1; m.at.makeTranslation((-side * W) / 2, 0, IN - 0.02);
      for (const o of [m.real, m.shine]) { o.matrixAutoUpdate = false; S.scene.add(o); } this.marks.push(m); (this.walls.get(b.wall) || this.walls.set(b.wall, []).get(b.wall)).push(b); if (b.fake) V.total -= S.take.unit(b.type);
    }
    this.fist = springFist(); this.fist.visible = false; S.scene.add(this.fist); for (const m of this.marks) this._mark(m); for (const m of this.marks) for (const o of [m.real, m.shine]) { const r = S.areas.under(m.b.x, m.b.z); if (r) { o.userData.room = r; o.visible = false; } }
  }
  /** 放大镜也在 build 里挑真品，它不认识假箱子：挑中了就把假的换到同一面墙别的箱子上，免得“真货”里跳出拳头 */
  start() {
    const V = this.S.level; for (const m of this.marks) if (m.b.fake && m.b.src?.real) { const b = m.b, to = this.marks.find((q) => !q.b.fake && !q.b.src?.real && q.b.wall === b.wall) || this.marks.find((q) => !q.b.fake && !q.b.src?.real); b.fake = false; V.total += this.S.take.unit(b.type); if (to) { to.b.fake = true; V.total -= this.S.take.unit(to.b.type); } }
    for (const m of this.marks) this._mark(m); this.n.fakes = this.marks.filter((m) => m.b.fake).length; this.first.start();
  }
  /** 照门现在的位置贴上记号；shake 假箱子走近了抖 */
  _mark(m, shake = 0) { const { b } = m, o = b.fake ? m.shine : m.real, r = o.userData.room; m.real.visible = !b.fake && !r?.hid; m.shine.visible = !!b.fake && !r?.hid; o.matrix.multiplyMatrices(b.door.mesh.matrixWorld, m.at); if (shake) o.matrix.premultiply(_m.makeTranslation(shake, Math.abs(shake) * 0.5, 0)); o.matrixWorldNeedsUpdate = true; m.open = b.open; }
  _near() { return point(this.S, this.marks.filter((m) => m.b.fake && !m.b.done).map((m) => m.b), (b) => b.y + 0.7); }

  update(dt) {
    const S = this.S; this.first.update(dt); this.buzz -= dt; let near = null;
    for (const m of this.marks) {
      const b = m.b, r = m.real.userData.room; if (b.fake && !b.done && far(S, b) < HUM && !r?.hid) { near = b; this._mark(m, Math.sin(S.t * 78) * 0.009); m.still = false; } else if (m.open !== b.open || !m.still || (r && !r.hid)) { this._mark(m); m.still = true; if (r && !r.hid) m.real.userData.room = m.shine.userData.room = null; }
    }
    const k = S.crack.lock; if (k?.b.fake && this.tapped !== k && S.run.kit.has.steth) { this.tapped = k; S.audio.play('hover', { vol: 0.6, rate: 0.6 }); S.floatP(L('听着是空的', 'Sounds empty'), 'info', 1.15); }
    if (near && this.buzz <= 0 && S.phase === 'play') { this.buzz = 0.46; S.audio.play('tick', { vol: 0.5, rate: 0.55 }); haptics.feel('rumble', 0.6); }
    if (this.pop) this._fist(dt);
  }
  /** 头一晚教他认：把记号写在提示上。以后只写几道锁 */
  prompt(t) { if (this.first.mine && t.kind === 'box' && t.rd === 1 && !t.b.safe) t.sub = t.b.fake ? L('崭新，还嗡嗡响', 'Brand new. It hums') : L('旧的，有划痕', 'Old and scratched'); }

  _opened({ b, by }) {
    const S = this.S; if (!b.fake) { const w = this.walls.get(b.wall), f = w?.filter((q) => q.fake); if (f?.length && !w.praised && w.every((q) => (q.fake ? !q.done : q.done))) { w.praised = true; this.n.clean++; S.floatP(L('一只都没上当！', "Didn't fall for a single one!"), 'good', 1.2); S.audio.play('stepdone'); S.fx.emit('star', _v.set(S.player.pos.x, 1.8, S.player.pos.z), 12, { speed: 2.2, up: 2.4 }); } return; }
    const me = by === 'me', again = S.t - this.at < RULE.gap; if (me && again) return; /* 铁锤一锤砸开两只假的：只算一回 */ if (me) { this.at = S.t; this.n.hits++; } const g = this.fist; g.position.set(b.x - Math.sin(b.yaw) * 0.2, b.y + 0.1, b.z - Math.cos(b.yaw) * 0.2); g.rotation.set(0, b.yaw, 0); g.visible = true; this.pop = { t: 0, b, shook: 0 }; this._fist(0);
    S.audio.play('boing'); S.audio.play('kick', { vol: 0.6 }); S.engine.shake(0.3); S.fx.emit('confetti', _v.set(b.x, b.y + 0.2, b.z), 10, { speed: 2.6, up: 2.6 });
    if (!me) { S.ui.floatAt(_v.set(b.x, b.y + 0.9, b.z), S.camera, L('他撬到假的了', 'They got a dummy'), 'info', 1); return; }
    S.noise(T.sec, L('假箱子！', 'Dummy box!'), b, 'fakebox'); hit(S, this.first, 'dummy', { sec: T.sec, by });
  }
  /** 弹出去，晃两下，缩回去 */
  _fist(dt) {
    const p = this.pop, g = this.fist, { spring, glove } = g.userData; p.t += dt; const out = Math.min(1, p.t / 0.09), back = smooth(Math.max(0, (p.t - SHOW) / 0.3)), k = 0.62 * out * (1 - back) * (1 + 0.32 * Math.exp(-p.t * 4.5) * Math.sin(p.t * 24)), w = Math.sin(p.t * 11) * 0.3 * Math.exp(-p.t * 1.5);
    spring.scale.z = Math.max(0.02, k); glove.position.z = k; g.rotation.x = w * 0.6; g.rotation.z = w; if (p.t > SHOW + 0.3) { this.pop = null; g.visible = false; }
  }
  alarm() { this.first.end(); }
  /** 没碰的假箱子不算“还剩着没搬的” */
  leave() { this.first.end(); for (const m of this.marks) if (m.b.fake) m.b.done = true; }
  dispose() { this.un?.(); }
}
