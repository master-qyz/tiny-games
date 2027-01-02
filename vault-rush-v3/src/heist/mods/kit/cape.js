// 斗牛红布：按道具键，举布 0.35 秒，8 米内看得见你的保安全朝身边那块布直冲过来，冲过头摔 3 秒（算放倒）。
// 空手随便抖（隔 10 秒），抱着货一晚只能抖一次；推着大件腾不出手。巡逻的也冲、也摔，爬起来接着巡逻，但算“被看见”，一声大声。
// 守出口的和狗一样吃这套。冲刺归这里开（drive 钩子，状态名 cape），摔倒走 guards.down，所以喝彩、放倒次数都照算。
import * as THREE from 'three';
import { L } from '../../../i18n.js';
import { HAZARD, KIT } from '../../../data/tune.js';
import { BTN } from '../../../data/kit.js';
import { moveAgent } from '../../guards.js';
import { capeCloth } from '../../../art/kitWorld.js';
import { capeCorner, wear } from '../../../art/kitHero.js';

const K = KIT.cape, _v = new THREE.Vector3(), OUT = new Set(['gone', 'sleep', 'nap', 'enter']), POSE = { action: 'grab', lean: 0.55 }, WAVE = 0.6;

export default class Cape {
  static order = 430;
  constructor(S) { this.S = S; this.cd = 0; this.t = 0; this.st = ''; this.used = 0; this.run = new Map(); this.x = this.z = 0; this.side = 1; this.fell = 0; this.wave = 0; this.n = { flicks: 0, downs: 0 }; }
  build() { const S = this.S; this.o = capeCloth(); this.o.visible = false; S.scene.add(this.o); S.warm.push(this.o); this.base = this.o.geometry.attributes.position.array.slice(); this.corner = wear(S.player.ch, 'hips', capeCorner(), { x: -0.17, y: -0.02, z: -0.13, ry: 0.5 }); }

  // ---------------------------------------------------------------- 抖一下
  get spent() { return !!this.S.player.held && this.used >= K.carry; }
  _sees(g) { const S = this.S, P = S.player.pos; return !(g.stun > 0) && !(g.pin > 0) && !OUT.has(g.state) && Math.hypot(g.x - P.x, g.z - P.z) < K.r && S.grid.los(g.x, g.z, P.x, P.z, 0.02, { h: 1.2 }); }
  tool() {
    const S = this.S, P = S.player, no = (t) => { S.audio.play('deny'); if (t) S.floatP(t, 'info', 0.85); return false; }; if (P.held?.drive) return no(L('先松开推车，才能抖布','Let go of the cart first'));
    if (P.grab || P.busy?.lock || this.st) return no(L('先忙完手上的事','Finish that first'));
    if (this.cd>0) return no(L(`红布再等 ${Math.ceil(this.cd)} 秒`,`Cape ready in ${Math.ceil(this.cd)}s`));
    if (this.spent) return no(L('抱货那次用过了，先放下货','Used your loaded flick. Put the loot down.'));
    let b = null, bd = 1e9; for (const g of S.guards.list) if (this._sees(g)) { const d = Math.hypot(g.x - P.pos.x, g.z - P.pos.z); if (d < bd) { bd = d; b = g; } } if (!b) return no(L('走近保安再抖', 'Get closer to a guard'));
    const yaw = Math.atan2(b.x - P.pos.x, b.z - P.pos.z), G = S.grid, room = (s) => { let d = K.side; while (d > 0.3 && !G.los(P.pos.x, P.pos.z, P.pos.x + Math.cos(yaw) * s * (d + 0.4), P.pos.z - Math.sin(yaw) * s * (d + 0.4), 0.2)) d -= 0.1; return d; }, l = room(1), r = room(-1);
    this.side = l >= r ? 1 : -1; const d = Math.max(l, r); this.yaw = yaw; this.x = P.pos.x + Math.cos(yaw) * this.side * d; this.z = P.pos.z - Math.sin(yaw) * this.side * d; this.loaded=!!P.held; if (this.loaded) this.used++;
    const kit = S.api.kit;
    this.target = kit.wok?.lure(P.pos) || kit.tramp?.lure(P.pos);
    if (this.target) { this.x = this.target.x; this.z = this.target.z; }
    this.st = 'wind'; this.t = 0; this.fell = 0; this.n.flicks++; P.busy = this.busy = { lock: true, stay: true, yaw, action: 'throw' }; P.vx = P.vz = 0; S.audio.play('capeflap'); this.corner.visible = false; return true;
  }
  _off() { const P = this.S.player; if (P.busy === this.busy) P.busy = null; this.busy = null; this.st = ''; this.cd = K.cd; }
  /** 举好了：看得见的全冲过来 */
  _call() {
    const S = this.S; let seen = 0; for (const g of S.guards.list) if (this._sees(g)) { const way = !!g.way && !S.alarm; if (way) seen++; S.guards.attract(g, this.x, this.z, K.rush); g.state = 'cape'; g.t = 0; if (g.fan) g.fan.mesh.visible = false; this.run.set(g, { t: 0, way, ux: 0, uz: 0, over: 0 }); }
    // 抬手到抖开之间，保安可能已经转过墙角，别白扣抱货那一次。
    if (!this.run.size) { if (this.loaded) this.used--; this._off(); this.cd=0; S.floatP(L('没引到，走近再抖','No takers. Move closer.'),'info'); return; }
    S.audio.play('guardshout'); if (seen) S.noise(HAZARD.spotted, L('巡逻看见你了', 'A patrol saw that'), S.player.pos, 'spotted');
  }
  /** 冲过来的那几步。冲过布就收不住脚 */
  drive(g, dt) {
    const q = this.run.get(g); if (!q) return null; if (g.state !== 'cape') { this.run.delete(g); return null; } const S = this.S; q.t += dt; const dx = this.x - g.x, dz = this.z - g.z, d = Math.hypot(dx, dz);
    if (!q.over) { q.ux = dx / (d || 1); q.uz = dz / (d || 1); } if (d < K.near) q.over ||= q.t; g.yaw = Math.atan2(q.ux, q.uz); moveAgent(S, g, g.x + q.ux * 2, g.z + q.uz * 2, K.dash, dt);
    if ((q.over && q.t - q.over > 0.1) || q.t > K.rush || (q.t > 0.25 && g.moved < 1.2)) this._trip(g, q); return POSE;
  }
  _trip(g, q) {
    const S = this.S; this.run.delete(g); g.lure = null; g.calm = q.way; /* 巡逻的爬起来接着巡逻 */ if (S.guards.down(g, K.stun, 'cape', q.ux * 6, q.uz * 6, 3)) { this.fell++; this.n.downs++; } S.audio.play('land'); S.fx.emit('star', _v.set(g.x, 1.4, g.z), 8, { speed: 3, up: 3 }); S.fx.emit('dust', _v.set(g.x, 0.2, g.z), 6, { speed: 2 });
    if (!this.run.size) { S.floatP(this.fell > 1 ? L(`Olé! 倒了 ${this.fell} 个`, `Olé! ${this.fell} down`) : 'Olé!', 'gold', 1.1 + Math.min(0.4, this.fell * 0.08)); S.audio.play('oleho'); S.engine.shake(0.25); }
  }

  update(dt) {
    const S = this.S, P = S.player; this.cd = Math.max(0, this.cd - dt);
    if (this.st) { this.t += dt; if (P.grab || S.phase !== 'play') this._off(); else if (this.st === 'wind' && this.t >= K.wind) { this.st = 'lock'; this.t = 0; this._call(); } else if (this.st === 'lock' && this.t >= K.lock) this._off(); }
    for (const [g, q] of this.run) if (g.state !== 'cape' || g.pin > 0) this.run.delete(g); else if (q.t > K.rush + 0.5) this._trip(g, q); // 被别的事打断的
    this._cloth(dt);
  }
  // ---------------------------------------------------------------- 布
  _cloth(dt) {
    const o = this.o, S = this.S, P = S.player.pos, up = this.st === 'wind' ? Math.min(1, this.t / 0.2) : this.st ? 1 : 0; this.wave = up ? 1 : Math.max(0, this.wave - dt / WAVE); const k = up || this.wave; if (k <= 0) { if (o.visible) { o.visible = false; this.corner.visible = true; } return; }
    o.visible = true; const a = this.yaw || 0, s = this.side * 0.95; o.position.set(P.x + Math.cos(a) * s, 0.5 + 0.95 * k, P.z - Math.sin(a) * s); o.rotation.set(0, a, 0); const A = o.geometry.attributes.position, p = A.array, b = this.base, T = S.t * 13;
    for (let i = 0; i < p.length; i += 3) { const u = b[i] * this.side + 0.5, v = -b[i + 1] / 0.85, w = Math.sin(T - u * 5 - v * 2.2); p[i] = b[i] * k; p[i + 1] = b[i + 1] * k + Math.sin(T * 0.7 - u * 4) * 0.05 * u; p[i + 2] = b[i + 2] + w * 0.16 * (0.15 + v) * (0.3 + u) + (1 - k) * v * 0.5; } A.needsUpdate = true;
  }
  label(k) { if (k !== 'tool') return null; const n = Math.ceil(this.cd); return this.spent ? { text: L('手里有货', 'Paws full'), ic: 'cape', busy: true } : { text: BTN.cape, ic: 'cape', ...(n > 0 && { n }), busy: n > 0 || !!this.st || !!this.S.player.held?.drive }; }
}
