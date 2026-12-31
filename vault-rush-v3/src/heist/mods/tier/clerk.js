// 押钞员（街角信用社二档起）：抱着钱箱在柜台外头来回走，慢，只看得见身前四米多。走到头会背过身歇两秒，那两秒从他身后过去。
// 被他看见：扣 2 秒、2 级响声，追你 6 秒就喘，喘完接着走。砸倒他，钱箱摔开掉两袋钱，一晚只有这一回。铃响以后他和保安一样追。
import * as THREE from 'three';
import { L } from '../../../i18n.js';
import { RULE, TIER } from '../../../data/tune.js';
import { TIERS } from '../../../data/spots.js';
import { geoOf, into } from '../../../art/gpt/index.js';
import { cachedMesh, box, cyl, torus } from '../../../art/kit.js';
import { tint } from '../../../art/retint.js';
import { dampAngle } from '../../../core/util.js';
import { First, hit } from './first.js';

const T = TIER.clerk, R = RULE.clerk, _v = new THREE.Vector3(), POSE = { action: 'none', lean: 0 };

/** 他抱着的钱箱：定稿是 bigjob_smalls 的箱身加箱盖；初稿是绿漆铁箱，黄铜包边，正面一枚大铜钱，顶上一只提手 */
export const cashBox = () => cachedMesh('tier_cashbox', (k) => {
  const a = geoOf('bigjob_smalls', 'cashbox'), b = geoOf('bigjob_smalls', 'cashlid'), T = [['#365c1e', '#2f7d5b', 'paint'], ['#de8e35', '#f0b044', 'brass']]; if (a && b) { into(k, null, { geo: tint(a, T), s: 1.18 }); into(k, null, { geo: tint(b, T), s: 1.18, y: 0.22 * 1.18, z: -0.15 * 1.18 }); return; }
  k.add(box(0.52, 0.32, 0.34, 0.03), '#2f7d5b', 'paint', { y: 0.16 }); k.add(box(0.55, 0.05, 0.37, 0.015), '#e0a63a', 'brass', { y: 0.235 }); for (const s of [-1, 1]) for (const z of [-1, 1]) k.add(box(0.07, 0.09, 0.07, 0.01), '#e0a63a', 'brass', { x: s * 0.24, y: 0.05, z: z * 0.15 });
  k.add(cyl(0.085, 0.085, 0.03, 18, 0.008), '#ffc23a', 'gold', { y: 0.13, z: 0.175, rx: Math.PI / 2 }); k.add(torus(0.07, 0.018, 6, 14, Math.PI), '#e0a63a', 'brass', { y: 0.32 });
}, { cast: false }); // 影子被他自己的盖住，不另画一遍

export default class Clerk {
  static order = 300;
  constructor(S) { this.S = S; this.g = null; this.seen = false; this.ran = 0; this.n = { seen: 0, puff: 0, burst: 0 }; this.first = new First(S, 'clerk', { ic: 'rm_guard', near: 6.5, sec: 1.4, at: () => this.g && { x: this.g.x, z: this.g.z, y: 2.75 } }); }
  build() {
    const S = this.S, G = S.grid, way = (S.level.map.tiers || TIERS[S.run.map]).clerk.ways[0].map(([x, z]) => ({ x: G.X(x), z: G.Z(z) })), [a, b] = way; S.guards.plan.patrol = T.v; // 这家没有别的巡逻
    const g = (this.g = S.guards.spawn('clerk', a.x, a.z, { state: 'patrol', way, range: T.range, half: T.half, yaw: Math.atan2(b.x - a.x, b.z - a.z) })), ch = g.ch, st = {}, raw = ch.animate.bind(ch);
    this.box = cashBox(); this.box.position.set(0, 0.05, -0.14); ch.anchors.hands.add(this.box); ch.animate = (dt, s) => { Object.assign(st, s); if (this.box.visible && s.action === 'none' && !s.stun) st.carry = 'two'; return raw(dt, st); }; // 箱子还在就抱着走
  }
  start() { this.first.start(); }
  drive(g, dt) {
    if (g !== this.g) return null; const S = this.S;
    if (g.state === 'puff') { // 弯着腰喘
      g.vx = g.vz = 0; POSE.lean = 0.42 + Math.sin(g.t * 9) * 0.07; if (S.alarm) { g.state = 'chase'; g.left = 1e9; } else if (g.t > R.puff) { g.state = 'patrol'; g.see = -0.8; g.think = 0; g.wait = 0; S.mods.call('guard', g, 'lost'); } return POSE;
    }
    if (g.state === 'chase' && !S.alarm) { if ((this.ran += dt) > R.chase) { g.state = 'puff'; g.t = 0; this.ran = 0; g.lure = null; this.n.puff++; S.audio.play('gasp', { rate: 0.7 }); S.ui.floatAt(_v.set(g.x, 2.3, g.z), S.camera, L('呼……跑不动了', 'Phew… I give up'), 'info', 1.15); return POSE; } return null; }
    if (g.state !== 'patrol') return null; this.ran = 0; if (g.lure || !(g.wait > 0)) { this.rest = false; return null; }
    if (!this.rest) { this.rest = true; g.wait = T.pause; this.back = Math.atan2(g.vx, g.vz); } // 到头了：接着面朝墙，歇两秒。这两秒什么都看不见
    g.wait -= dt; g.vx = g.vz = 0; g.see = Math.max(0, g.see - dt); g.yaw = dampAngle(g.yaw, this.back, 8, dt); g.fan.mesh.visible = false; POSE.lean = 0.06 + Math.sin(g.t * 3) * 0.03; return POSE;
  }
  /** 被巡逻看见是引擎里统一喊的，这里换成他的话、他的秒数 */
  noise(n) { if (!this.seen || n.kind !== 'spotted') return; this.seen = false; n.raw = R.sec; n.sec = R.sec * this.S.run.stats.noise; n.text = L('押钞员看见了！', 'The cash guard saw you!'); }
  guard(g, what) {
    if (g !== this.g) return; const S = this.S; if (what === 'seen') { this.seen = true; this.ran = 0; this.n.seen++; hit(S, this.first, 'clerk', { sec: R.sec }); return; }
    if (what !== 'down' || !this.box.visible) return; this.box.visible = false; this.n.burst++; S.audio.play('smash', { vol: 0.5 }); S.audio.play('cash', { rate: 0.8 }); S.audio.play('sack'); S.fx.emit('coin', _v.set(g.x, 1.1, g.z), 26, { speed: 3.4, up: 4 });
    for (let i = 0; i < R.sacks; i++) { const a = g.yaw + (i ? -1.1 : 1.1), q = { x: g.x, z: g.z }; S.items.drop(S.take.lay('coin', S.level._src('sack', q.x, q.z)), g.x, 0.9, g.z, Math.sin(a) * 2.2, 3, Math.cos(a) * 2.2, { hold: 0.5 }); }
    S.ui.floatAt(_v.set(g.x, 2.9, g.z), S.camera, L(`钱箱摔开了！+${R.sacks} 袋`, `Box burst! +${R.sacks} sacks`), 'gold', 1.4); hit(S, this.first, 'clerk', { win: true });
  }
  update(dt) { this.first.update(dt); }
  alarm() { this.first.end(); }
  leave() { this.first.end(); }
}
