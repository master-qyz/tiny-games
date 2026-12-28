// 断路追逐的画面与声音总管：规则（chase.js）在正确的时刻叫一声，这里负责让人看懂、让人心跳。
// 只读规则的状态，不改。布景在 stageArt.js，脚印在 paws.js，界面在 stageHud.js，声音在 stageSound.js。
import * as THREE from 'three';
import { clamp } from '../core/util.js';
import { CUTS, WINDOW } from './map.js';
import { Shutter, SideWindow, LeapPad, Plates, Prime } from './stageArt.js';
import { Relic } from './relic.js';
import { Paws } from './paws.js';
import { StageSound } from './stageSound.js';

/** 镜头：铃响那一下拉多高、稳下来多高；铃响后几秒开始往回收、几秒收完。没响之前是 1 */
const CAM = { hush: 0.95, peak: 1.3, hold: 0.42, rest: 1.08, back: 2, leap: 0.84 };
/** 扑车的样子：落在车中线左右各多少以内、脚进车厢多深、腾空多高、趴下去多少（弧度）、落地后门关上前还看得见几秒 */
const DIVE = { side: 0.2, deep: 0.5, arc: 0.5, tip: 1.28, stay: 0.3 };

export class ChaseStage {
  constructor(S, C) {
    this.S = S; this.C = C; this.cam = { d: 1 }; this.mode = null; this.t = 0; this.since = 0; this.clock = 0; this.cut = null; this.cueT = 0;
    this.v = new THREE.Vector3(); this.fr = new THREE.Frustum(); this.pm = new THREE.Matrix4(); this.o = { speed: 1, up: 1, size: 0.3, life: 1, spread: 0.2, vel: [0, 0, 0], alpha: 1 };
    const G = S.grid, f = G.front, cx = (c) => (G.X(c.cx0) + G.X(c.cx1)) / 2, v = CUTS.vault, wx = G.X(WINDOW.cx), wz = G.Z(WINDOW.cz);
    /** 出口在哪儿，给界面上的标记用 */
    this.exit = { front: { x: f.x, z: f.z }, vault: { x: cx(v), z: G.Z(v.cz) }, window: { x: wx, z: wz } };
    this.gate = {
      front: new Shutter({ x: f.x, z: f.z + 0.16, w: f.w - 0.3, h: 1.84, rail: true, sign: 3.7, box: 0.5 }), // 只到墙头那么高：再高就把门外那条路挡住了，人从侧窗绕回来正好走在那儿
      vault: new Shutter({ x: this.exit.vault.x, z: this.exit.vault.z, w: 3.72, h: 1.78, rail: false, sign: 3.2, box: 0.95 }), // 圆门洞两边是钢门框：帘子卡在两根门框中间，箱子架在门框顶上；敞着的圆门扇在墙的另一面，碰不到
    };
    this.win = new SideWindow(wx, wz); this.paws = new Paws({ z: f.z, wx, vx: S.van.at.x }); this.plates = new Plates(S); this.relic = new Relic(S); this.way = null; this.hitT = -9; this.pad = new LeapPad(S.van.at.x, S.van.at.rear, 2.45); this.sound = new StageSound(S, this);
    this.prime = new Prime(); this.late = [this.gate.front, this.gate.vault, this.win, this.paws, this.pad, this.plates, this.relic]; for (const p of this.late) { S.scene.add(p.root); for (const m of p.late) this.prime.add(m); }
    const gf = this.gate.front; S.rf?.hide.push(gf.sweep, gf.halo, gf.dome, gf.sign, gf.bar, S.level.trophy.mesh, this.gate.vault.root, this.win.root, this.paws.root, this.pad.root, this.plates.root, this.relic.root); // 地板倒影里只留正门那道闸：贴地的光照两遍会重影，侧窗前面的地被夕阳盖着看不出倒影，金库那边是铁地板，怀表抱在怀里倒影只是脚边一小团——省下近三十次绘制（追到大厅中间时最多，离上限最近）
    this._hide = () => { for (const p of this.late) p.hide(); };
  }
  get hud() { return this.S.hud?.tc; }
  /** 离玩家多近：贴脸 1，十八米外 0 */
  _close(p) { const q = this.S.player.pos; return clamp(1 - Math.hypot(p.x - q.x, p.z - q.z) / 18, 0, 1); }

  // ---------------------------------------------------------------- 规则叫的几声
  /** 刚抱起镇店货：什么都停半拍，镜头往里收一点——有这一收，后面那一拉才有劲 */
  hush() { this.mode = 'hush'; this.t = 0; this.cam.d = CAM.hush; this.sound.play('ck_hush'); this.sound.music(0.05, 0.04); }
  /** 铃大作 */
  bell() {
    const E = this.S.engine, hushed = this.mode === 'hush'; this.prime.tick(this._hide, true); this.mode = 'run'; this.t = 0; this.cam.d = CAM.peak; this.sound.music(1, 0.05); this.sound.play('ck_bell'); E.pulse('flash', hushed ? 0.42 : 0.2); E.pulse('chroma', 0.7); E.shake(0.35);
    this.gate.front.lamps(); this.gate.vault.lamps();
  }
  /** 卷闸砸下来 */
  slam(cut) { const g = this.gate[cut], p = this.exit[cut]; if (!g) return; this.prime.tick(this._hide, true); this.cut = cut; g.slam(); this.sound.at('ck_fall', p.x, p.z, { far: 0.3 }); this.sound.at('ck_slam', p.x, p.z, { far: 0.62, delay: 0.33 }); }
  /** 侧窗弹开 */
  burst() {
    this.prime.tick(this._hide, true); this.win.burst(); const p = this.exit.window, k = this._close(p); this.sound.at('ck_glass', p.x, p.z, { far: 0.5 }); this.S.engine.shake(0.12 + k * 0.3);
    if (this._sees(this.win.sph)) { this._puff('glass', p.x, 1.2, p.z + 0.3, 26, 2.2, 2.4, 0.2, 1.1, 1.3, 0, 3.4); this._puff('dust', p.x, 0.3, p.z + 0.5, 6, 1.1, 0.5, 0.34, 0.9, 1.4, 0, 1.8); }
    if (!this.cut) this.hud?.cue('open');
  }
  /** 铺脚印。重铺的时候也走这里。顺便记下这条路从哪个口子出去，绿标要钉在那儿 */
  route(points) {
    this.paws.lay(points); const z = this.exit.front.z; this.way = null; if (!points) return;
    for (let i = 1; i < points.length; i++) { const a = points[i - 1], b = points[i]; if (a.z < z || b.z >= z) continue; const x = a.x + ((b.x - a.x) * (a.z - z)) / (a.z - b.z || 1); this.way = Math.abs(x - this.exit.window.x) < Math.abs(x - this.exit.front.x) ? 'window' : 'front'; break; }
  }
  /** 货替玩家挡了一下 */
  shield() { const S = this.S, p = S.player.pos; this.hitT = this.clock; this.relic.hit(); this.hud?.lift(); this._puff('glass', p.x, 1.5, p.z + 0.3, 3, 2.4, 3.4, 0.34, 1, 0.2, 0, 0.6); this.sound.play('ck_block'); S.engine.shake(0.45); S.engine.pulse('chroma', 0.6); this._puff('star', p.x, 1.35, p.z + 0.2, 12, 2.6, 2.4, 0.26, 0.7, 0.4, 0, 0); this._puff('dust', p.x, 0.9, p.z, 5, 1.4, 0.4, 0.3, 0.6, 0.4, 0, 0); }
  /** 扑进车尾 */
  leap(near) {
    const S = this.S, E = S.engine, a = S.van.at, got = S.run.cargo.some((c) => c.trophy); this.cam.d = CAM.leap; this.paws.clear(); this.sound.play('ck_leap'); if (this.hud) this.hud.leap(near, near && got);
    if (!near) return; this.sound.play('ck_close', { delay: 0.05 }); E.pulse('flash', 0.3); E.pulse('speed', 1); E.pulse('chroma', 0.8); for (const s of [-1, 1]) this._puff('confetti', a.x + s * 1.3, 1.4, a.rear + 0.6, 8, 1.8, 3.4, 0.17, 1.6, 0.3, s * 1.6, 0.8); // 往两边撒，别糊住车厢口：人正往里飞
  }

  // ---------------------------------------------------------------- 每帧
  _puff(kind, x, y, z, n, speed, up, size, life, spread, vx, vz) { const o = this.o; o.speed = speed; o.up = up; o.size = size; o.life = life; o.spread = spread; o.vel[0] = vx; o.vel[2] = vz; this.S.fx.emit(kind, this.v.set(x, y, z), n, o); }
  _sees(sphere) { return this.fr.intersectsSphere(sphere); }
  /** 落地那一下：灰往两边和屋里翻，导轨根上冒火星，越近震得越狠 */
  _impact(cut) {
    const p = this.exit[cut], g = this.gate[cut].o, k = this._close(p), E = this.S.engine, hw = g.w / 2, z = g.z + 0.3; E.shake(0.42 + k * 0.6); E.pulse('chroma', 0.25 + k * 0.5); E.pulse('flash', k * 0.16);
    for (let i = 0; i < 13; i++) { const u = i / 12 - 0.5, e = Math.abs(u) * 2; this._puff('dust', p.x + u * g.w, 0.1, z, 2 + Math.round(e * 2), 0.9, 0.2 + e * 0.6, 0.3 + e * 0.18, 1.3, 0.2, u * 2.4, 1.7); if (i % 3 === 0) this._puff('dust', p.x + u * g.w, 0.1, g.z - 0.4, 2, 0.8, 0.3, 0.3, 1.2, 0.2, u * 2, -1.5); }
    for (const s of [-1, 1]) this._puff('spark', p.x + s * (hw - 0.25), 0.22, z, 14, 3, 3.2, 0.2, 0.55, 0.1, -s * 1.4, 1.2); if (this.S.player.pos.z > this.exit.front.z) this.hud?.cue(cut); // 人已经在院子里就不用指路了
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
  lateTick() { this.relic.update(); }
  update(dt) {
    const S = this.S; this.clock += dt; this._dive(); if (this.clock - this.hitT < 0.35 && !S.player.hidden) S.player.ch.root.visible = true; /* 挨那一下也先不闪，撞击要看得清 */ this.prime.tick(this._hide); this.since = this.C.since; const c = S.camera; this.fr.setFromProjectionMatrix(this.pm.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse));
    this.win.update(dt, this._sees(this.win.sph)); if (!this.gate.front.lamp) for (const k in this.gate) this.gate[k].idle(this.clock); this.plates.update(dt, this.mode === 'run' && (this.C.carrying || this.C.leaped)); if (!this.mode) return; this.t += dt; const t = this.t, P = S.player.pos;
    if (this.mode === 'hush') { S.engine.pulse('gray', 0.42); S.engine.pulse('vignette', 0.5); return; }
    if (this.C.phase === 'run' && S.phase === 'play') { const u = clamp((t - CAM.hold) / (CAM.back - CAM.hold), 0, 1); this.cam.d = CAM.peak + (CAM.rest - CAM.peak) * (1 - (1 - u) ** 2.2); }
    for (const k in this.gate) { const g = this.gate[k]; if (g.update(dt, this.clock)) this._impact(k); else if (g.t > 0 && !g.hit && this._close(g.o) > 0.2) for (const s of [-1, 1]) this._puff('spark', g.o.x + s * (g.o.w / 2 - 0.05), g.bar.position.y + 0.3, g.o.z + 0.15, 1, 1.2, 0.8, 0.15, 0.35, 0.1, -s * 0.8, 0.8); }
    this.paws.update(dt, this.clock, P.x, P.z); this.pad.update(dt, this.clock, this.C.phase === 'run' && S.phase === 'play', this.C.canLeap);
  }
  dispose() { this.sound.dispose(); this.plates.dispose(); }
}
