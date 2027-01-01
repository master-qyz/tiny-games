// 第七关 双开关：走廊东西两头各一个大拉杆，隔着三十七米，得一齐压下去，推拉门才开。单按一个，一眨眼就弹回来。
//   带哨子：吹一声，两个伙计一头一个。只带了一个伙计，他去远的那头按住，你按近的。
//   阿龙：龙头往东、龙尾往西，一路抻过去，两头一起磕。
//   笨办法：走廊里有把折叠椅，搬去顶住一个，再跑去按另一个。
import * as THREE from 'three';
import { FINALE } from '../../data/tune/story.js';
import { toolKey, TOOL_KEYS } from '../../data/kit.js';
import { L } from '../../i18n.js';
import { keyed } from '../../core/keys.js';
import { clamp, damp, easeOutBack, smooth } from '../../core/util.js';
import { toyInst, toyMat } from '../../art/materials.js';
import { foldChair, twinSwitch } from '../../art/zeroSet.js';
import { PART_AT_C, relicPartC, TAIL_LEN } from '../../art/relicsC.js';
import { Gate, gate } from './base.js';
import { hands, haulOf } from './friends.js';

const HOLD = FINALE.slow.twin, RUSH = 2.6, SEGS = 58, HEAD = 1.7, FAT = 1.75, _v = new THREE.Vector3(), _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _s = new THREE.Vector3(); // 单按撑几秒；吹哨以后伙计几秒跑到；龙身最多几节、龙头龙身放大几倍

export class Twin extends Gate {
  build() {
    const { S, cfg } = this, up = S.level.root; this.sw = [cfg.a, cfg.b].map(([cx, cz, face], i) => {
      const p = this.pt([cx, cz]), s = face === 'E' ? 1 : -1, o = twinSwitch(), x = p.x + s * 0.55; o.root.position.set(p.x - s * 0.24, 0, p.z); o.root.rotation.y = (s * Math.PI) / 2; up.add(o.root); o.root.traverse((m) => { m.userData.solo = true; });
      const q = { i, s, x, z: p.z, wx: p.x, o, t: 0, u: 0, jam: null, by: null }; q.tgt = S.interact.add({ x: p.x, z: p.z, y: 2.1, r: 1.7, pri: 0.3, kind: 'zswitch', ic: 'power', mode: 'tap', ready: (t) => this._ready(t, q), down: () => (this.mine ? this._prop(q) : this._press(q)) }); return q;
    });
    const c = this.pt(cfg.chair); this.chair = foldChair(); this.chair.position.set(c.x, 0, c.z); this.chair.rotation.y = -0.4; S.scene.add(this.chair); this.ch = { x: c.x, z: c.z, on: true };
    this.seat = S.interact.add({ x: c.x, z: c.z, y: 1.4, r: 1.5, kind: 'zchair', ic: 'gloves', mode: 'tap', ready: (t) => { if (!this.on || !this.ch.on || this.mine) return 0; t.x = this.ch.x; t.z = this.ch.z; t.verb = L('搬椅子', 'Take the chair'); t.touch = L('搬', 'Take'); t.sub = L('拿去顶住开关', 'To prop a switch'); t.val = 0; return hands(S) ? 1 : 2; }, down: () => this._take() });
    this._dragonBuild(); this.job = null;
  }
  hint() { const m = this.mine, j = this.sw.some((q) => q.jam); return this.sw.some((q) => q.crew) ? L('伙计按着一头，去按另一头', 'Your mate has one end. Press the other') : j ? L('一头顶住了，去按另一头', 'One is propped. Go press the other') : m ? L('搬到墙边的开关那儿，按动作顶住', 'Carry it to a switch and press Use') : this.way === 'kit' ? keyed(L('按 {tool} 吹哨，伙计一头一个', 'Press {tool} to whistle. One switch each').replace('{tool}','{'+toolKey(this.S.run.kit,'whistle')+'}')) : this.way === 'slow' ? L('两个开关要一起按，搬椅子顶住一个', 'Both at once. Prop one with the chair') : this.way === 'friend' ? L('走到阿龙跟前，他带人两头按', 'Get to Long. His team has both ends') : null; }
  get inside() { const z = this.S.grid; return this.S.player.pos.z < z.Z(15) && this.S.player.pos.z > z.Z(11); }
  goal() {
    const j = haulOf(this.A).lead(2); if (j) return j; const P = this.S.player.pos, jam = this.sw.find((q) => q.jam || q.crew), at = (q) => ({ x: q.x, z: q.z, y: 2.3, ic: 'power' }), near = this.sw[0].x - P.x > P.x - this.sw[1].x ? this.sw[0] : this.sw[1]; if (jam) return at(this.sw[1 - jam.i]);
    if (this.mine) return at(Math.abs(this.sw[0].x - P.x) < Math.abs(this.sw[1].x - P.x) ? this.sw[0] : this.sw[1]); if (this.way === 'friend') { const p = this.pt(this.cfg.friend); return { x: p.x, z: p.z, y: 2.6 }; } if (this.way === 'kit') return at(near); return { x: this.ch.x, z: this.ch.z, y: 1.5 };
  }

  // ---------------------------------------------------------------- 开关
  _ready(t, q) { if (!this.on || q.jam || q.crew) return 0; t.val = 0; t.sub = ''; if (this.mine) { t.verb = L('拿椅子顶住', 'Prop it with the chair'); t.touch = L('顶住', 'Prop'); return 1; } t.verb = L('按下开关', 'Pull the switch'); t.touch = L('按下', 'Pull'); t.sub = this.sw[1 - q.i].jam || this.sw[1 - q.i].crew ? '' : L('两头要一齐按', 'Both ends at once'); return hands(this.S) ? 1 : 2; }
  _press(q, by = 'you') { const S = this.S; q.t = HOLD; q.by = by; S.audio.play('zlever'); if (by === 'you') S.player.act('smash', 0.25); S.engine.shake(0.12); this._check(); if (this.done || by !== 'you') return; if (!this.told) { this.told = true; this.say(q.x, 2.7, q.z, L('一松手就弹回来', 'It springs right back'), 'info', 1.2); } }
  _prop(q) { const S = this.S, m = this.chair; S.carry.release('prop'); this.ch.on = false; q.jam = m; m.visible = true; m.position.set(q.wx + q.s * 0.72, 0.1, q.z); m.rotation.set(-0.42, (-q.s * Math.PI) / 2, 0); S.player.act('grab', 0.3); S.audio.play('zchair'); S.audio.play('zlever', { delay: 0.12 }); S.fx.emit('dust', _v.set(q.x, 0.4, q.z), 8); this.say(q.x, 2.6, q.z, L('顶住了！', 'Stuck fast!'), 'gold', 1.4); this._check(); if (!this.done) this.A.card(); }
  /** 两头都压着就开门 */
  _check() { const held = (q) => q.jam || q.crew || q.t > 0; if (this.done || !this.sw.every(held)) return; const how = this.sw.some((q) => q.by === 'dragon') ? 'friend' : this.sw.some((q) => q.crew || q.by === 'crew') ? 'kit' : 'slow'; this._open(how); }
  _open(how) { const S = this.S; for (const q of this.sw) { q.lock = true; q.o.lamp(true); } S.audio.play('zslide'); S.engine.shake(0.4); const d = this.A.door('twin'); this.A.open('twin', 0.9); S.fx.emit('star', _v.set(d.x, 1.8, d.z + 0.6), 18, { speed: 4, up: 3 }); this.say(d.x, 3.2, d.z, L('开了！', 'Open!'), 'gold', 1.8); this.pass(how); }

  // ---------------------------------------------------------------- 椅子
  _take() { const S = this.S; this.ch.on = false; S.player.act('grab', 0.25); this.carry({ kind: 'zchair', name: L('折叠椅', 'Folding chair'), icon: 'gloves', pose: 'two', heft: 6, onDrop: (how) => { if (how !== 'prop') this._down(); } }); this.A.card(); }
  _down() { const S = this.S, P = S.player.pos; this.ch.on = !this.done; this.ch.x = this.seat.x = P.x; this.ch.z = this.seat.z = P.z; /* 按键点跟着椅子走：挑目标是先看远近再问 ready 的 */ this.chair.position.set(P.x, 0, P.z); this.chair.rotation.set(0, S.player.yaw, 0); S.audio.play('zchair', { vol: 0.7 }); if (this.on) this.A.card(); }

  // ---------------------------------------------------------------- 吹哨
  /** 在走廊里按道具键，就是叫他们去按开关。平时那四种意思不管用 */
  tool(key = 'tool') {
    const S = this.S; if (!this.on || !this.inside || S.run.kit[key] !== 'whistle' || S.player.grab || this.job) return false; const C = S.crew, list = C.list.filter((w) => !w.guest && !w.in); if (!list.length) return false; const w = S.mods.list.find((m) => m.id === 'kit/whistle')?.m, P = S.player.pos;
    const far = this.sw[0].x - P.x < -(this.sw[1].x - P.x) ? this.sw[0] : this.sw[1], go = list.length > 1 ? this.sw : [far], left = list.slice(); this.job = { t: 0, list: go.map((q) => { left.sort((a, b) => Math.hypot(a.x - q.x, a.z - q.z) - Math.hypot(b.x - q.x, b.z - q.z)); const m = left.shift(); C._drop(m); m.zjob = q; m.zv = m.speed; m.fall = m.scare = 0; m.focus = { x: q.x, z: q.z, end: S.t + 60 }; if (!C._go(m, q.x, q.z, 'post')) { m.x = P.x; m.z = P.z; C._go(m, q.x, q.z, 'post'); } m.speed = Math.max(m.speed, (Math.hypot(m.x - q.x, m.z - q.z) / RUSH) * 1.1); C.hop?.(m); return m; }) };
    if (w?._blow) { w._blow('whistle1', 9); w.cd = 3; } else S.audio.play('whistle1'); S.floatP(go.length > 1 ? L('一人按一个！', 'One each!') : L('你去那头！我按这头', 'You take that end!'), 'gold', 1.3); return true;
  }
  label(n) { return TOOL_KEYS.includes(n) && this.on && this.inside && !this.job && this.S.run.kit[n] === 'whistle' && this.S.crew.list.length ? { text: L('一人一个', 'One each'), ic: 'whistle' } : null; }
  _crew(dt) {
    const S = this.S, C = S.crew, J = this.job; J.t += dt; let n = 0; for (const m of J.list) { const q = m.zjob; m.calm = 1; if (m.state !== 'post' && !(m.fall > 0) && !this.done) { m.focus = { x: q.x, z: q.z, end: S.t + 60 }; C._go(m, q.x, q.z, 'post'); } const at = Math.hypot(m.x - q.x, m.z - q.z) < 0.9; if (at) { n++; m.yaw = Math.atan2(q.wx - m.x, 0.001); } if (!at && S.rng() < dt * 14) S.puff(_v.set(m.x, 0, m.z), 1); if (at && J.list.length === 1 && !q.crew) { q.crew = m; S.audio.play('zlever'); this.say(q.x, 2.7, q.z, L('按住了！快去那头', 'Got it! Your turn'), 'gold', 1.4); this.A.card(); } }
    if (J.list.length > 1 && n === J.list.length) for (const m of J.list) { m.zjob.crew = m; this._press(m.zjob, 'crew'); } if (this.done || J.t > 30) this._free();
  }
  _free() { for (const m of this.job.list) { m.speed = m.zv; m.focus = null; m.zjob = null; m.state = 'idle'; m.t = 0.5; } this.job = null; if (this.done) return; for (const q of this.sw) if (q.crew) { q.crew = null; this.S.audio.play('zleverup'); this.say(q.x, 2.7, q.z, L('手麻了，再吹一声', 'Arms gone numb. Whistle again'), 'info', 1.4); } this.A.card(); }

  // ---------------------------------------------------------------- 舞龙
  _dragonBuild() {
    if (!this.A.friends.twin && this.A.way(this.id) !== 'friend') return; const S = this.S, g = (this.dr = new THREE.Group()), mk = (n) => { const m = new THREE.Mesh(relicPartC('dragon', n), toyMat), p = PART_AT_C.dragon[n]; if (p) m.position.set(...p); m.castShadow = true; return m; }; this.head = new THREE.Group(); this.jaw = mk('jaw'); this.head.add(mk('body'), this.jaw, mk('whiskerL'), mk('whiskerR')); this.head.scale.setScalar(HEAD); g.add(this.head);
    this.segs = new THREE.InstancedMesh(relicPartC('dragon', 'tail'), toyInst, SEGS); this.segs.frustumCulled = false; this.segs.castShadow = true; this.segs.count = 0; g.add(this.segs); g.visible = false; S.scene.add(g); S.warm.push(g); this.du = 0; this.dw = 0;
  }
  /** 龙身从 x0（尾）铺到 x1（头）：一节一节排过去，上下起伏 */
  _dragon(x0, x1, z) { const S = this.S, step = TAIL_LEN * FAT * 0.96, n = Math.min(SEGS, Math.max(1, Math.ceil((x1 - x0) / step))), st = (x1 - x0) / n, y = (x) => 2.05 + Math.sin(x * 0.72 + S.t * 9) * 0.34; for (let i = 0; i < n; i++) { const x = x1 - (i + 0.2) * st, dy = (y(x + 0.2) - y(x - 0.2)) / 0.4, k = FAT * (i > n - 5 ? 0.5 + (n - i) * 0.1 : 1); _e.set(-Math.atan(dy), Math.PI / 2, 0, 'YXZ'); _m.compose(_v.set(x, y(x), z + Math.sin(x * 0.5 + S.t * 6) * 0.16), _q.setFromEuler(_e), _s.set(k, k, Math.max(0.2, (st / TAIL_LEN) * 1.06))); this.segs.setMatrixAt(i, _m); } this.segs.count = n; this.segs.instanceMatrix.needsUpdate = true; this.head.position.set(x1 + 0.2, y(x1) - 0.5, z); this.head.rotation.set(0, Math.PI / 2, Math.sin(S.t * 9) * 0.12); this.jaw.rotation.x = Math.abs(Math.sin(S.t * 11)) * 0.3; }
  help(u, dt, H) {
    const S = this.S, [a, b] = this.sw, z = H.z0; if (!this.dr) this._dragonBuild(); this.dr.visible = true; if (!this.beat) { this.beat = true; S.audio.play('zdragon'); } const k = smooth(clamp((u - 0.14) / 0.62, 0, 1)), x0 = H.x0 - 1.4 + (a.x + 0.3 - H.x0 + 1.4) * k, x1 = H.x0 + 0.6 + (b.x - 1.3 - H.x0 - 0.6) * k; if (u > 0.45 && !this.beat2) { this.beat2 = true; S.audio.play('zdragon', { rate: 1.12 }); }
    H.speed = k > 0 && k < 1 ? 6 : 0; H.x = x1 - 0.5; H.z = z; H.yaw = Math.PI / 2; H.act = k < 1 ? null : 'smash'; this.dx = [x0, x1, z]; this._dragon(x0, x1, z + (a.z - z) * k * 0.6);
    if (u > 0.82 && !this.done) { S.fx.emit('confetti', _v.set(b.x - 0.6, 2.2, b.z), 24, { speed: 4, up: 4 }); S.fx.emit('confetti', _v.set(a.x + 0.6, 2.2, a.z), 24, { speed: 4, up: 4 }); this._press(a, 'dragon'); this._press(b, 'dragon'); }
  }
  /** 收龙：身子缩回龙头那儿，一阵烟不见了 */
  _pack(dt) { this.dw += dt / 0.9; const [x0, x1, z] = this.dx, k = smooth(clamp(this.dw, 0, 1)); this._dragon(x0 + (x1 - 1 - x0) * k, x1, z + 0.3); if (this.dw >= 1) { this.dr.visible = false; this.S.puff(_v.set(x1, 0, z), 12); } }

  update(dt) {
    const S = this.S, P = S.player, h = this.mine; if (h) { P.hug(this.chair.position, 0.5); this.chair.rotation.set(0, P.yaw, 0); } if (this.job) this._crew(dt); if (this.dr?.visible && this.done) this._pack(dt);
    for (const q of this.sw) { const was = q.t; if (!q.lock && !q.jam && !q.crew && q.t > 0 && (q.t -= dt) <= 0) { q.by = null; S.audio.play('zleverup'); q.o.lamp(false); if (!this.hinted) { this.hinted = true; this.say(q.x, 2.7, q.z, this.way === 'kit' ? L('叫伙计来！', 'Get the crew!') : L('得有东西顶住它', 'Needs something to hold it'), 'info', 1.3); } } const on = q.lock || q.jam || q.crew || q.t > 0; if (on && !(was > 0 && q.lit)) { q.lit = true; q.o.lamp(true); } if (!on) q.lit = false; q.u = damp(q.u, on ? 1 : 0, on ? 26 : 14, dt); q.o.lever(easeOutBack(clamp(q.u, 0, 1)) * (q.t > 0 && !q.lock && !q.jam && !q.crew && q.t < 0.5 ? 1 + Math.sin(S.t * 60) * 0.03 : 1)); }
  }
  dispose() { this.segs?.dispose(); }
}
gate('twin', Twin);
