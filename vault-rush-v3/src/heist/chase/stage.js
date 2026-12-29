import { PACE } from '../../data/tune/quality.js';
// 断路追逐的画面与声音总管：规则（index.js）在正确的时刻叫一声，这里负责让人看懂、让人心跳。
// 只读规则的状态，不改。布景在 stageArt.js，脚印在 paws.js，镇店货怎么摆在 prize.js，界面在 stageHud.js，声音在 stageSound.js。
import * as THREE from 'three';
import { clamp } from '../../core/util.js';
import { Shutter, SideWindow, LeapPad, Plates } from './stageArt.js';
import { Prize } from './prize.js';
import { Paws } from './paws.js';
import { StageSound } from './stageSound.js';
import { StageHud } from './stageHud.js';
export { WORDS } from './stageArt.js';

/** 镜头：铃响那一下拉多高、稳下来多高；铃响后几秒开始往回收、几秒收完。没响之前是 1 */
const CAM = { hush: 0.95, peak: 1.3, hold: 0.42, rest: 1.08, back: 2, leap: 0.84 };
/** 扑车的样子：落在车中线左右各多少以内、脚进车厢多深、腾空多高、趴下去多少（弧度）、落地后门关上前还看得见几秒 */
const DIVE = { side: 0.2, deep: 0.5, arc: 0.5, tip: 1.28, stay: 0.3 };
const RELAY = 26; // 路太长、脚印只铺了前一截的时候，走到还剩几米就接着往下铺

export class ChaseStage {
  constructor(S, C) {
    /** mode：null 还没拿 · hush 静半秒 · wait 铃被拖住了 · run 铃响了。exit 每个口在哪儿；way 脚印从哪个口出去，绿标要钉在那儿 */
    this.S = S; this.C = C; this.mode = null; this.t = 0; this.since = 0; this.clock = 0; this.cut = null; this.exit = C.exits; this.way = null; this.hitT = -9; this.landed = false; this.hud = null;
    this.v = new THREE.Vector3(); this.fr = new THREE.Frustum(); this.pm = new THREE.Matrix4(); this.o = { speed: 1, up: 1, size: 0.3, life: 1, spread: 0.2, vel: [0, 0, 0], alpha: 1 };
    const G = S.grid, W = C.ways, paint = S.run.place.pal.wall, van = S.van.at;
    /** 卷闸：只给今晚可能断的那两处建。侧窗：一格一扇，地图上写了几扇就几扇 */
    this.gate = {}; for (const id of C.order) { const e = this.exit[id], h = e.dir === 'h', edge = G.at(G.CX(e.x + (h ? e.w / 2 + 0.5 : 0)), G.CZ(e.z + (h ? 0 : e.w / 2 + 0.5))); this.gate[id] = new Shutter(e, { steel: edge === '%', frame: G.at(G.CX(e.x + (h ? 0.1 : 0)), G.CZ(e.z + (h ? 0 : 0.1))) === 'O', paint }); }
    this.win = {}; for (const id of W.wins) { const e = this.exit[id], n = Math.max(1, Math.round(e.w / 2)); this.win[id] = Array.from({ length: n }, (_, i) => { const u = (i - (n - 1) / 2) * 2; return new SideWindow(e.x + e.tx * u, e.z + e.tz * u, e.nx, e.nz, paint, i === n >> 1); }); }
    this.gates = Object.values(this.gate); this.wins = Object.values(this.win).flat();
    this.paws = new Paws(G.front.z, van.x); this.plates = new Plates(S); this.prize = new Prize(S); this.pad = new LeapPad(van.x, van.rear, C.T.leap.r); this.sound = new StageSound(S, this);
    for (const p of [...this.gates, ...this.wins, this.paws, this.pad, this.plates, this.prize]) { S.scene.add(p.root); S.warm.push(...p.late); }
    const hide = S.rf.hide; for (const id in this.gate) { const g = this.gate[id]; if (this.exit[id].out) hide.push(g.sweep, g.halo, g.dome, g.sign, g.bar); else hide.push(g.root); } // 地板倒影里只留出口那道闸的帘子：贴地的光照两遍会重影，侧窗前面的地被夕阳盖着看不出倒影，金库那边是铁地板，镇店货抱在怀里倒影只是脚边一小团——省下近三十次绘制（追到大厅中间时最多，离上限最近）
    for (const p of [...this.wins, this.paws, this.pad, this.plates, this.prize]) hide.push(p.root); if (S.level.trophy) hide.push(S.level.trophy.mesh);
  }
  dress(root) { this.hud = new StageHud(this.S.hud, root, this.C); }
  _cam(k) { this.S.mult.set('cam', 'chase', k); }
  /** 离玩家多近：贴脸 1，十八米外 0 */
  _close(p) { const q = this.S.player.pos; return clamp(1 - Math.hypot(p.x - q.x, p.z - q.z) / 18, 0, 1); }

  // ---------------------------------------------------------------- 规则叫的几声
  /** 刚抱起镇店货：什么都停半拍，镜头往里收一点——有这一收，后面那一拉才有劲 */
  hush() { this.mode = 'hush'; this.t = 0; this._cam(CAM.hush); this.sound.play('ck_hush'); this.sound.music(0.05, 0.04); }
  /** 铃被垫子之类的拖住了：别一直静着，画面、音乐先放回来 */
  still() { if (this.mode !== 'hush') return; this.mode = 'wait'; this._cam(1); this.sound.music(1, 0.3); }
  /** 铃大作 */
  bell() {
    const E = this.S.engine, hushed = this.mode === 'hush'; this.mode = 'run'; this.t = 0; this._cam(CAM.peak); this.sound.music(1, 0.05); this.sound.play('ck_bell'); E.pulse('flash', hushed ? 0.42 : 0.2); E.pulse('chroma', 0.7); E.shake(0.35);
    for (const g of this.gates) g.lamps();
  }
  /** 卷闸砸下来 */
  slam(cut) { const g = this.gate[cut], p = this.exit[cut]; this.cut = cut; if (!g) return; g.slam(); this.sound.at('ck_fall', p.x, p.z, { far: 0.3 }); this.sound.at('ck_slam', p.x, p.z, { far: 0.62, delay: 0.33 }); }
  /** 侧窗弹开。ids：哪几扇 */
  burst(ids) {
    for (const id of ids) {
      const p = this.exit[id], k = this._close(p); if (!this.win[id]) continue; this.sound.at('ck_glass', p.x, p.z, { far: 0.5 }); this.S.engine.shake(0.12 + k * 0.3);
      for (const w of this.win[id]) { w.burst(); if (!this._sees(w.sph)) continue; const fx = -w.nx, fz = -w.nz; this._puff('glass', w.x + fx * 0.3, 1.2, w.z + fz * 0.3, 26, 2.2, 2.4, 0.2, 1.1, 1.3, fx * 3.4, fz * 3.4); this._puff('dust', w.x + fx * 0.5, 0.3, w.z + fz * 0.5, 6, 1.1, 0.5, 0.34, 0.9, 1.4, fx * 1.8, fz * 1.8); }
    }
  }
  /** 铺脚印。重铺的时候也走这里。顺便记下这条路从哪个口出去 */
  lay(points) {
    this.way = null; const first = !this.paws.on && !this.laid; if (points) out: for (let i = 1; i < points.length; i++) {
      const a = points[i - 1], b = points[i];
      for (const id of this.C.ways.outs) { // 从墙里那面跨到外面那面，又正好落在门洞里
        const e = this.exit[id], u = (a.x - e.x) * e.nx + (a.z - e.z) * e.nz, w = (b.x - e.x) * e.nx + (b.z - e.z) * e.nz; if (u >= 0 || w < 0) continue; const k = u / (u - w), x = a.x + (b.x - a.x) * k - e.x, z = a.z + (b.z - a.z) * k - e.z; if (Math.abs(x * e.tx + z * e.tz) < e.w / 2 + 0.2) { this.way = id; break out; }
      }
    }
    this.paws.lay(points, this.exit[this.way]); if (first && points) { this.laid = true; if (!this.cut && this.way) this.hud?.cue(null, this.way); }
  }
  /** 货替玩家挡了一下 */
  shield() { const S = this.S, p = S.player.pos; this.hitT = this.clock; if (S.player.held?.mesh === this.prize.mesh) this.prize.hit(); this.hud?.lift(); this._puff('glass', p.x, 1.5, p.z + 0.3, 3, 2.4, 3.4, 0.34, 1, 0.2, 0, 0.6); this.sound.play('ck_block'); S.engine.shake(0.45); S.engine.pulse('chroma', 0.6); this._puff('star', p.x, 1.35, p.z + 0.2, 12, 2.6, 2.4, 0.26, 0.7, 0.4, 0, 0); this._puff('dust', p.x, 0.9, p.z, 5, 1.4, 0.4, 0.3, 0.6, 0.4, 0, 0); }
  /** 扑进车尾 */
  leap(near) {
    const S = this.S, E = S.engine, a = S.van.at, got = S.run.cargo.some((c) => c.trophy); this._cam(CAM.leap); this.paws.clear(); this.sound.play('ck_leap'); this.hud?.leap(near, near && got);
    if (!near) return; this.sound.play('ck_close', { delay: 0.05 }); E.pulse('flash', 0.3); E.pulse('speed', 1); E.pulse('chroma', 0.8); for (const s of [-1, 1]) this._puff('confetti', a.x + s * 1.3, 1.4, a.rear + 0.6, 8, 1.8, 3.4, 0.17, 1.6, 0.3, s * 1.6, 0.8); // 往两边撒，别糊住车厢口：人正往里飞
  }
  /** 卷闸砸开了一个洞：at 洞心，w 多宽 */
  hole(cut, at, w) {
    const g = this.gate[cut], e = this.exit[cut]; if (!g) return; g.hole((at.x - e.x) * Math.cos(g.root.rotation.y) - (at.z - e.z) * Math.sin(g.root.rotation.y), w); this.sound.at('ck_slam', at.x, at.z, { far: 0.5, rate: 1.25 });
    this._puff('spark', at.x, 1, at.z, 20, 3.2, 3, 0.2, 0.6, 0.6, 0, 0); this._puff('dust', at.x, 0.4, at.z, 10, 1.6, 0.8, 0.34, 1, 0.7, 0, 0); this.S.engine.shake(0.4 + this._close(at) * 0.4);
  }
  /** 这一单收场：开走或被抓 */
  end() { this.paws.clear(); this.mode ||= 'run'; }

  // ---------------------------------------------------------------- 每帧
  _puff(kind, x, y, z, n, speed, up, size, life, spread, vx, vz) { const o = this.o; o.speed = speed; o.up = up; o.size = size; o.life = life; o.spread = spread; o.vel[0] = vx; o.vel[2] = vz; this.S.fx.emit(kind, this.v.set(x, y, z), n, o); }
  _sees(sphere) { return this.fr.intersectsSphere(sphere); }
  /** 落地那一下：灰往两边和屋里翻，导轨根上冒火星，越近震得越狠 */
  _impact(id) {
    const e = this.exit[id], G = this.gate[id], g = G.o, k = this._close(e), E = this.S.engine, hw = g.w / 2, c = Math.cos(G.root.rotation.y), s0 = Math.sin(G.root.rotation.y), P = this.S.player.pos; E.shake(0.42 + k * 0.6); E.pulse('chroma', 0.25 + k * 0.5); E.pulse('flash', k * 0.16);
    const puff = (kind, u, y, v, n, sp, up, size, life, spread, vu, vv) => this._puff(kind, g.x + u * c + v * s0, y, g.z - u * s0 + v * c, n, sp, up, size, life, spread, vu * c + vv * s0, vv * c - vu * s0); // 按门洞自己的左右、里外来摆
    for (let i = 0; i < 13; i++) { const u = i / 12 - 0.5, f = Math.abs(u) * 2; puff('dust', u * g.w, 0.1, 0.3, 2 + Math.round(f * 2), 0.9, 0.2 + f * 0.6, 0.3 + f * 0.18, 1.3, 0.2, u * 2.4, 1.7); if (i % 3 === 0) puff('dust', u * g.w, 0.1, -0.4, 2, 0.8, 0.3, 0.3, 1.2, 0.2, u * 2, -1.5); }
    for (const s of [-1, 1]) puff('spark', s * (hw - 0.25), 0.22, 0.3, 14, 3, 3.2, 0.2, 0.55, 0.1, -s * 1.4, 1.2); if (!this.C.ways.outside(P.x, P.z)) this.hud?.cue(id, this.way || this.C.plan?.open[0] || null); // 人已经在院子里就不用指路了
  }
  /**
   * 扑进车厢的那条弧线。规则只管人几时到，这里管好看：先往车中线靠，再一头扎进去，脚也要进车厢才关门。
   * 只挪角色身上那层架子，不碰规则记的位置；无敌时的闪烁也压掉，慢动作里闪一下就是整个人没了
   */
  _dive() {
    const S = this.S, C = this.C, P = S.player, ch = P.ch.root, V = S.van.at, fly = C.phase === 'leap'; if (!fly && !(C.leaped && S.phase === 'leaving' && S.leaveT < DIVE.stay)) return;
    const u = fly ? Math.min(1, C.flyT / C.T.leap.fly) : 1, ux = 1 - (1 - u) ** 3.4, uz = u ** 1.8, end = V.x + clamp(C.fx - V.x, -DIVE.side, DIVE.side), b = ch.children[0], tip = DIVE.tip * (1 - (1 - Math.min(1, u * 1.35)) ** 2), c = Math.cos(P.yaw), s = Math.sin(P.yaw);
    const dx = C.fx + (end - C.fx) * ux - P.pos.x, dz = C.fz + (V.rear - DIVE.deep - C.fz) * uz - P.pos.z, slide = fly ? 0 : Math.min(0.25, S.leaveT * 1.6); // 落地顺势往里滑一点
    b.position.set(dx * c - (dz - slide) * s, u * 1.02 + Math.sin(u * Math.PI) * DIVE.arc - P.pos.y, dx * s + (dz - slide) * c); b.rotation.x = tip; ch.visible = true; P.silMat.visible = false; // 透墙的剪影会印在车顶上，像块污渍
    if (!fly && !this.landed) { this.landed = true; for (const s of [-1, 1]) this._puff('star', V.x + s * 1.1, 1.2, V.rear + 0.4, 5, 1.6, 3, 0.28, 0.9, 0.3, s * 2, 1); this._puff('dust', V.x, 0.9, V.rear + 0.2, 6, 1.4, 0.4, 0.3, 0.6, 0.6, 0, 1.6); }
  }
  /** 比所有人都晚：等货物、展台都摆完了，再定镇店货的大小和朝向（stageHud.js 每帧最后叫） */
  lateTick() { this.prize.update(); }
  update(dt) {
    const S = this.S, C = this.C, live = C.phase === 'run' && S.phase === 'play'; this.clock += dt; this._dive(); if (this.clock - this.hitT < 0.35 && !S.player.hidden) S.player.ch.root.visible = true; /* 挨那一下也先不闪，撞击要看得清 */ this.since = C.since; const c = S.camera; this.fr.setFromProjectionMatrix(this.pm.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse));
    const flutter = !S.engine.coarse || this.clock >= (this.nextCloth || 0); if (flutter) this.nextCloth = this.clock + PACE.cloth;
    for (const w of this.wins) w.update(dt, (w.t >= 0 || flutter) && this._sees(w.sph)); for (const g of this.gates) if (!g.lamp) g.idle(this.clock); this.plates.update(dt, this.mode === 'run' && (C.carrying || C.leaped)); if (!this.mode || this.mode === 'wait') return; this.t += dt; const t = this.t, P = S.player.pos;
    if (this.mode === 'hush') { S.engine.pulse('gray', 0.42); S.engine.pulse('vignette', 0.5); return; }
    if (live) { const u = clamp((t - CAM.hold) / (CAM.back - CAM.hold), 0, 1); this._cam(CAM.peak + (CAM.rest - CAM.peak) * (1 - (1 - u) ** 2.2)); }
    for (const id in this.gate) { const g = this.gate[id], o = g.o; if (g.update(dt, this.clock)) this._impact(id); else if (g.t > 0 && !g.hit && this._close(o) > 0.2) for (const s of [-1, 1]) this._puff('spark', o.x + s * (o.w / 2 - 0.05) * Math.cos(g.root.rotation.y), g.bar.position.y + 0.3, o.z - s * (o.w / 2 - 0.05) * Math.sin(g.root.rotation.y), 1, 1.2, 0.8, 0.15, 0.35, 0.1, -s * 0.8, 0.8); }
    this.paws.update(dt, this.clock, P.x, P.z); if (live && this.paws.on && this.paws.cut && this.paws.u.me.value < RELAY) C.reroute(); this.pad.update(dt, this.clock, live, C.canLeap);
  }
  dispose() { this.sound.dispose(); this.plates.dispose(); }
}
