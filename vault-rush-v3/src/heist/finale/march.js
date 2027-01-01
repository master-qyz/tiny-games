// 第八关 最后一队巡逻：大堂里四个人排成一列绕圈，领头的打着手电。
//   带红布：一抖，四个全追着它冲出侧门，再也没回来。
//   阿强：抖开理发围布，四个乖乖坐成一排等剪头。
//   笨办法：等队尾走过去，跟在后头把猫拖过去，有七秒空当。被手电照到、挨得太近，四个一起来扒车，就是平时的追。
import * as THREE from 'three';
import { FINALE } from '../../data/tune/story.js';
import { L } from '../../i18n.js';
import { keyed } from '../../core/keys.js';
import { clamp, dampAngle } from '../../core/util.js';
import { toolKey } from '../../data/kit.js';
import { capeCloth } from '../../art/kitWorld.js';
import { Fan } from '../hazards.js';
import { moveAgent } from '../guards.js';
import { Gate, gate } from './base.js';
import { haulOf, staffDoor } from './friends.js';

const GAP = 1.35, SEE = 0.5, BUMP = 1.5, DASH = 6.4, SIDE = [19.5, 9.3], WALK = { action: 'light', lean: 0 }, RUN = { action: 'grab', lean: 0.5 }, SITQ = { action: 'none', lean: 0 }, _v = new THREE.Vector3(), _p = { x: 0, z: 0, yaw: 0 }; // 前后隔几米；照见几秒算发现；几米内撞见；追红布跑多快；侧门

export class March extends Gate {
  build() {
    const { S, cfg } = this, G = S.grid; this.loop = cfg.loop.map((c) => this.pt(c)); this.seg = this.loop.map((a, i) => { const b = this.loop[(i + 1) % this.loop.length]; return Math.hypot(b.x - a.x, b.z - a.z); }); this.len = this.seg.reduce((a, b) => a + b, 0); this.v = this.len / FINALE.slow.lap; this.s = S.rng() * this.len; this.see = 0; this.mad = false; this.mode = 'march';
    this.men = Array.from({ length: cfg.n }, (_, i) => { this._at(this.s - i * GAP, _p); const g = S.guards.spawn('guard', _p.x, _p.z, { state: 'march', inCap: false, yaw: _p.yaw }); g.marcher = i; g.hug = i > 0; return g; }); this.fan = new Fan(S.scene, { range: 6.5, half: 0.42, rays: 14 }); this.fan.mesh.visible = false;
    this.cloth = capeCloth(); this.cloth.visible = false; this.cloth.scale.setScalar(1.3); S.scene.add(this.cloth); S.warm.push(this.cloth); const d = (this.dr = staffDoor()), x = G.X(SIDE[0]) + 1, z = G.Z(SIDE[1]); d.root.position.set(x - 0.1, 0, z); d.root.rotation.y = -Math.PI / 2; S.scene.add(d.root); this.exit = { x: x - 0.7, z }; this.open = 0; this.front = { x: G.X(10), z: G.Z(5) }; this.top = G.Z(6.1); this.gapT = 0;
    const a = this.loop, w = 0.16, dash = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.62, w).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#ffd76a', transparent: true, opacity: 0.55, depthWrite: false }), 40), m = new THREE.Object3D(); for (let i = 0; i < 40; i++) { this._at((i / 40) * this.len, _p); m.position.set(_p.x, 0.025, _p.z); m.rotation.y = _p.yaw - Math.PI / 2; m.updateMatrix(); dash.setMatrixAt(i, m.matrix); } this.dash = dash; dash.visible = a.length > 0; dash.frustumCulled = false; S.scene.add(dash); S.rf.hide.push(dash); // 地上一圈虚线：他们就照着它走
  }
  /** 圈上走了 s 米的那一点 */
  _at(s, o) { s = ((s % this.len) + this.len) % this.len; let i = 0; while (s > this.seg[i]) s -= this.seg[i++]; const a = this.loop[i], b = this.loop[(i + 1) % this.loop.length], k = s / this.seg[i]; o.x = a.x + (b.x - a.x) * k; o.z = a.z + (b.z - a.z) * k; o.yaw = Math.atan2(b.x - a.x, b.z - a.z); return o; }
  hint() { return this.mad ? L('推开他们，拖出大门！', 'Shove them off and get out the door!') : this.way === 'kit' ? keyed(L('走近点，按 {tool} 抖红布', 'Get closer and press {tool}').replace('{tool}','{'+toolKey(this.S.run.kit,'cape')+'}')) : this.way === 'slow' ? L('等队尾拐过柱子，拖着猫快走', 'Let the last man turn, then pull') : this.mode === 'march' && this.way === 'friend' ? L('走到阿强跟前，他拦住那队人', 'Get to Ah Qiang. He can stop them') : L('拖出大门，绞上拖车', 'Out the front door, onto the flatbed'); }
  goal() {
    const j = haulOf(this.A).lead(3); if (j) return j; if (this.mode === 'march' && this.way === 'kit') { const g = this.men[1]; return { x: g.x, z: g.z, y: 2.9, ic: 'cape' }; } if (this.mode !== 'flee' && this.mode !== 'line' && this.way === 'friend') { const p = this.pt(this.cfg.friend); return { x: p.x, z: p.z, y: 2.4 }; } const T = haulOf(this.A).tow; return T.on ? { x: this.front.x, z: this.front.z, y: 1.9, ic: 'winch' } : { x: T.x, z: T.z, y: 3.6, ic: 'winch' };
  }

  // ---------------------------------------------------------------- 红布
  /** 按道具键：手里拉着绳子就先松开，剩下的归红布自己 */
  tool(key = 'tool') { const H = haulOf(this.A); if (this.on && this.S.run.kit[key] === 'cape' && H.tow?.on && this.men.some((g) => Math.hypot(g.x - this.S.player.pos.x, g.z - this.S.player.pos.z) < 11)) H.let(true); return false; }
  /** 有一个上钩就全上钩：红布自己飞起来，领着他们冲出侧门 */
  _flee() {
    const S = this.S, a = this.men.find((g) => g.state === 'cape') || this.men[0]; this.mode = 'flee'; this.ft = 0; this.fan.mesh.visible = false; this.cloth.visible = true; this.cloth.position.set(a.x, 1.5, a.z); this.fly = { x: a.x, z: a.z, f: S.grid.distField(this.exit.x, this.exit.z, 0.42, null, true) }; for (const g of this.men) if (!(g.stun > 0) && g.state !== 'gone') { g.state = 'flee'; g.t = 0; g.lure = null; } S.audio.play('oleho'); S.audio.play('guardshout'); this.say(a.x, 2.8, a.z, L('追！', 'After it!'), 'bad', 1.6); this.open = 1; if (this.on) this.pass('kit');
  }
  _run(g, q, v, dt) { const S = this.S, G = S.grid; if ((g.think -= dt) <= 0) { g.think = 0.15; const o = G.los(g.x, g.z, q.x, q.z, 0.38) ? q : G.steer(this.fly.f, g.x, g.z, 0.38, _p, null) ? _p : q; g.tx = o.x; g.tz = o.z; } moveAgent(S, g, g.tx, g.tz, v, dt); if (Math.hypot(g.x - g.tx, g.z - g.tz) < 0.3) g.think = 0; }

  // ---------------------------------------------------------------- 四个人各自这一帧怎么走
  drive(g, dt) {
    if (g.marcher === undefined) return null; const S = this.S;
    if (g.state === 'march') { this._at(this.s - g.marcher * GAP, _p); const d = Math.hypot(_p.x - g.x, _p.z - g.z); if (d > 0.02) { g.vx = (_p.x - g.x) / Math.max(dt, 1e-3); g.vz = (_p.z - g.z) / Math.max(dt, 1e-3); const m = Math.min(1, (this.v * 2.4) / Math.hypot(g.vx, g.vz)); g.x += (_p.x - g.x) * m; g.z += (_p.z - g.z) * m; g.vx *= m; g.vz *= m; } g.yaw = dampAngle(g.yaw, _p.yaw, 9, dt); return WALK; }
    if (g.state === 'flee') { this._run(g, this.exit, DASH * (1 - g.marcher * 0.03), dt); if (Math.hypot(g.x - this.exit.x, g.z - this.exit.z) < 0.9 || g.t > 7) { g.state = 'gone'; haulOf(this.A).quits.push(g); } return RUN; }
    if (g.state === 'line') { const p = this.pt(this.cfg.friend), x = p.x + 1.5 + g.marcher * 1.05, z = p.z + 0.15, dx = x - g.x, dz = z - g.z, d = Math.hypot(dx, dz), v = Math.min(5.4, d / Math.max(dt, 1e-3)); if (d > 0.05) { g.x += (dx / d) * v * dt; g.z += (dz / d) * v * dt; g.vx = (dx / d) * v; g.vz = (dz / d) * v; g.yaw = dampAngle(g.yaw, Math.atan2(dx, dz), 12, dt); } else { g.vx = g.vz = 0; g.yaw = dampAngle(g.yaw, -Math.PI / 2, 8, dt); } SITQ.lean = d > 0.05 ? 0.2 : Math.sin(S.t * 2 + g.marcher) * 0.04; return SITQ; }
    return null;
  }
  /** 谁醒了（让猫拍了、被闪了、看见你了），四个一起不巡了 */
  _wake(loud = true) { const S = this.S; if (this.mad || this.mode !== 'march') return; this.mad = true; this.mode = 'mad'; this.fan.mesh.visible = false; for (const g of S.guards.list) if (g.marcher === undefined && g.inCap) g.falls = 9; /* 先来的那几个再摔一跤就下班，免得八个人挤在大堂里 */ for (const g of this.men) { g.inCap = true; if (g.state === 'march') { g.state = 'alert'; g.t = -g.marcher * 0.14; } } if (loud) { S.audio.play('guardshout'); S.ui.toast(L('那队巡逻看见你了', 'The patrol spotted you'), 'red', 2600); } this.A.card(); }
  update(dt) {
    const S = this.S, P = S.player.pos, T = haulOf(this.A).tow, lead = this.men[0], live = S.phase === 'play', here = P.z < S.grid.Z(12); this.open = Math.max(0, this.open - dt / 3.4); this.dr.leaf.rotation.y += ((this.open > 0.12 ? -1.8 : 0) - this.dr.leaf.rotation.y) * Math.min(1, dt * 12);
    if (this.mode === 'march') {
      this.s += this.v * dt; const F = this.fan, r = S.vis ? S.vis(lead) : 6.5; F.range = Math.min(6.5, r || 0); F.mesh.visible = here && F.range > 0.3; if (F.mesh.visible) F.update(S.grid, lead.x, lead.z, lead.yaw); S.audio.loop('zmarch', here && live ? clamp(1.3 - Math.hypot(lead.x - P.x, lead.z - P.z) / 15, 0, 1) : 0);
      if (this.men.some((g) => g.state === 'cape')) { this._flee(); return; } if (this.men.some((g) => g.state !== 'march')) { this._wake(); return; }
      if (this.on && live && !S.player.grab) { let near = false; for (const g of this.men) if (Math.hypot(g.x - P.x, g.z - P.z) < BUMP || Math.hypot(g.x - T.x, g.z - T.z) < T.r + 0.55) near = true; const seen = F.range > 0.3 && F.sees(S.grid, lead.x, lead.z, lead.yaw, P.x, P.z); this.see = clamp(this.see + (seen || near ? dt / SEE : -dt * 0.8), 0, 1); if (this.see > 0 && !this.q) { this.q = true; S.ui.floatAt(_v.set(lead.x, 2.5, lead.z), S.camera, '？', 'info', 1.5); } if (!this.see) this.q = false; if (this.see >= 1) this._wake(); this._gap(dt); }
    } else S.audio.loop('zmarch', 0);
    if (this.mode === 'mad' && this.men.some((g) => g.state === 'cape')) this._flee(); if (this.mode === 'flee') this._cloth(dt); this.dash.visible = here && this.mode === 'march' && this.on;
    if (this.on && T.z < this.top) this.pass('slow');
  }
  /** 队尾刚走过门口：告诉你就是现在 */
  _gap(dt) { const tail = this.men[this.men.length - 1], D = this.A.door('twin'), past = D.x - tail.x, near = Math.abs(tail.z - this.loop[2].z) < 0.6 && past > 1.2 && past < 3.4; this.gapT = Math.max(0, this.gapT - dt); if (near && this.gapT <= 0 && this.way === 'slow') { this.gapT = 6; this.say(D.x, 3, D.z - 1.6, L('就是现在！', 'Now!'), 'good', 1.7); this.S.audio.play('rl_psst'); } }
  /** 红布在前头飘 */
  _cloth(dt) { this.ft += dt; const c = this.cloth; if (!c.visible) return; const S = this.S, q = this.exit, dx = q.x + 1.2 - c.position.x, dz = q.z - c.position.z, d = Math.hypot(dx, dz) || 1, v = Math.min(d, 7.2 * dt); c.position.x += (dx / d) * v; c.position.z += (dz / d) * v; c.position.y = 1.5 + Math.sin(this.ft * 9) * 0.22; c.rotation.set(Math.sin(this.ft * 13) * 0.3, Math.atan2(dx, dz) + Math.sin(this.ft * 7) * 0.5, Math.sin(this.ft * 11) * 0.35); if (d < 0.5) c.visible = false; else if (S.rng() < dt * 8) S.fx.emit('dust', c.position, 1, { speed: 0.6 }); }
  /** 阿强：围布一抖，“下一位” */
  help(u, dt, H) { const S = this.S; H.act = u < 0.45 ? 'throw' : 'wave'; H.face({ x: H.x + 3, z: H.z }, dt); if (!this.snap && u > 0.12) { this.snap = true; S.audio.play('capeflap'); } if (u > 0.25 && this.mode !== 'line') { this.mode = 'line'; this.fan.mesh.visible = false; this.A.card(); for (const g of this.men) { if (g.state === 'gone') continue; g.stun = 0; g.y = g.vy = 0; g.state = 'line'; g.t = 0; g.lure = null; g.inCap = false; g.hug = false; } S.audio.play('rl_psst'); } }
  leave() { this.S.audio.loop('zmarch', 0); }
  dispose() { const F = this.fan; this.leave(); if (F) { F.mesh.removeFromParent(); F.geo.dispose(); F.mat.dispose(); } this.dash?.geometry.dispose(); this.dash?.material.dispose(); this.dash?.dispose(); }
}
gate('march', March);
