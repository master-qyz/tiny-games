// 定向炸药：一趟两发。1.6 米内有裂缝墙就贴上去，两秒半后整格墙没了（洞宽 2 米，走得过、推得过、扔得过，那间房算探开，断路不影响它）；
// 没有裂缝就搁在脚边：4 米内的保安躺 3 秒，展柜全碎（按砸的算）。九秒巨响。离得太近连自己带伙计一起掀翻。锁着的门、卷闸炸不开。
// 墙是整条合批的，所以带了炸药的那一趟，进场时把有裂缝的那一格单独砌一块，炸的时候把它收掉。
import * as THREE from 'three';
import { L } from '../../../i18n.js';
import { KIT } from '../../../data/tune.js';
import { BTN } from '../../../data/kit.js';
import { withDetail } from '../../../art/kit.js';
import { buildWalls } from '../../walls.js';
import { crackGlow, dynamite, holeRim, rubble } from '../../../art/kitWorld.js';
import { dynaBelt, wear } from '../../../art/kitHero.js';

const K = KIT.dyna, _a = new THREE.Vector3(), clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export default class Dyna {
  static order = 430;
  constructor(S) { this.S = S; this.left = K.n; this.live = []; this.pool = []; this.cracks = []; this.fallT = 0; this.n = { walls: 0, floors: 0, stunned: 0 }; }
  build() {
    const S = this.S, ch = S.player.ch, me = this, put = (o) => { o.visible = false; S.scene.add(o); S.warm.push(o); return o; }; for (let i = 0; i < K.n; i++) this.pool.push(put(dynamite())); this.belt = wear(ch, 'hips', dynaBelt(), { x: 0.2, y: -0.06, z: -0.12, ry: -0.5 });
    const base = ch.animate; ch.animate = function (dt, o) { return base.call(this, dt, me.fallT > 0 && o ? { ...o, speed: 0, stun: true } : o); };
    for (const c of Object.values(S.level.cracks || {})) if (c.wall) this.cracks.push(this._ready(c)); if (this.cracks.length) this._recut();
  }
  /** 一处裂缝：两面的暖光、炸开以后的断口和碎砖，都先造好藏着 */
  _ready(c) {
    const S = this.S, w = c.wall, H = c.dir === 'h', t = H ? w.z1 - w.z0 : w.x1 - w.x0, yaw = H ? 0 : Math.PI / 2, set = (o, x, y, z, ry) => { o.position.set(x, y, z); o.rotation.y = ry; S.scene.add(o); return o; }, q = { ...c, w, H, t, open: false, armed: false, glow: [] };
    for (const s of [1, -1]) { const g = set(crackGlow(), c.x + (H ? 0 : s * (t / 2 + 0.05)), Math.min(w.h * 0.5, 0.68), c.z + (H ? s * (t / 2 + 0.05) : 0), yaw + (s > 0 ? 0 : Math.PI)); q.glow.push(g); }
    q.rim = set(holeRim({ h: w.h, t: t + 0.04 }), c.x, 0, c.z, yaw); q.rubble = set(rubble(), c.x, 0, c.z, yaw); q.rim.visible = q.rubble.visible = false; S.warm.push(q.rim, q.rubble); return q;
  }
  /** 把裂缝那几格从整条墙里单独切出来重砌：原来那组墙换成“没有这几格”的，切出来的每格一组，收得掉 */
  _recut(panels) {
    const S = this.S, V = S.level, G = S.grid; let host = null; V.root.traverse((o) => { if (!host && o.name === 'walls') host = o.parent; }); if (!host) return;
    const cut = new Map(); for (const q of this.cracks) { const l = cut.get(q.w) || cut.set(q.w, []).get(q.w); l.push(q); }
    const rest = [], one = []; for (const w of G.walls) { const l = cut.get(w); if (!l) { rest.push(w); continue; } const H = w.dir === 'h', k0 = H ? 'x0' : 'z0', k1 = H ? 'x1' : 'z1'; let at = w[k0], a = w.a; for (const q of l.sort((p, r) => p[k0] - r[k0])) { const i = H ? q.at[0] : q.at[1], n = q.n || 1; if (q[k0] - at > 0.05) rest.push({ ...w, [k0]: at, [k1]: q[k0], a, b: i - 1 }); one.push([q, { ...w, [k0]: q[k0], [k1]: q[k1], a: i, b: i + n - 1 }]); at = q[k1]; a = i + n; } if (w[k1] - at > 0.05) rest.push({ ...w, [k0]: at, a }); }
    const lay = (walls) => { const g = Object.create(G); g.walls = walls; return buildWalls(g, V.pal, S.light.L, S.run.skin, S.engine.tier).group; }, whole = S.engine.tier === 2 ? withDetail({ e: 0.005, k: 1, lite: 0 }, () => lay(rest)) : lay(rest); for (const m of [...host.children]) if (m.name === 'walls') { m.removeFromParent(); m.geometry.dispose(); } host.add(...whole.children);
    if (panels) return panels(host, one); // 铁锤把能拆的墙板按材质做成实例
    for (const [q, w] of one) { q.block = lay([w]); host.add(q.block); }
  }

  // ---------------------------------------------------------------- 放
  /** 1.6 米内还没炸的裂缝 */
  _near(x, z) { let b = null, bd = K.r; for (const q of this.cracks) { if (q.open || q.armed) continue; const d = Math.hypot(x - clamp(x, q.x0 - (q.H ? 0 : q.t / 2), q.x1 + (q.H ? 0 : q.t / 2)), z - clamp(z, q.z0 - (q.H ? q.t / 2 : 0), q.z1 + (q.H ? q.t / 2 : 0))); if (d < bd) { bd = d; b = q; } } return b; }
  tool() {
    const S = this.S, P = S.player; if (this.left <= 0 || P.held?.drive || P.grab || P.busy) { S.audio.play('deny'); return false; } this.left--; const c = this._near(P.pos.x, P.pos.z), o = this.pool.pop(); P.act('grab', 0.3); S.audio.play('pickup', { rate: 0.7 });
    if (c) { const s = c.H ? Math.sign(P.pos.z - c.z) || 1 : Math.sign(P.pos.x - c.x) || 1; c.armed = true; o.position.set(c.x + (c.H ? 0 : s * (c.t / 2 + 0.12)), 0.42, c.z + (c.H ? s * (c.t / 2 + 0.12) : 0)); o.rotation.y = c.H ? (s > 0 ? 0 : Math.PI) : s * (Math.PI / 2); P.faceYaw = undefined; } else { _a.set(P.pos.x + Math.sin(P.yaw) * 0.5, 0, P.pos.z + Math.cos(P.yaw) * 0.5); S.grid.resolve(_a, 0.2); o.position.copy(_a); o.rotation.y = P.yaw; }
    o.visible = true; this.live.push({ o, c, t: K.fuse, x: o.position.x, z: o.position.z, sp: 0 }); if (!this.left) this.belt.visible = false; S.floatP(c ? L('贴好了，快走开', 'Set. Back away!') : L('点着了，快走开', 'Lit. Back away!'), 'info', 0.95); return true;
  }

  // ---------------------------------------------------------------- 响
  _boom(b) {
    const S = this.S, P = S.player, { x, z, c } = b; b.o.visible = false; S.audio.play('explode', { vol: 0.8 }); S.engine.shake(0.9); S.hitStop(0.08); S.light.burst(x, z, 1, 4.5, 6, 1, '#ffb060'); _a.set(x, 0.7, z);
    S.fx.emit('smoke', _a, 16, { size: 0.9, speed: 3.4, up: 1.6 }); S.fx.emit('spark', _a, 40, { speed: 8, up: 5 }); S.fx.emit('dust', _a, 24, { speed: 5, up: 2.5 }); S.ui.floatAt(_a.setY(2.2), S.camera, L('轰！', 'Boom!'), 'gold', 1.6);
    const n = S.guards.stunArea(x, z, K.stunR, K.stun, 'blast'); this.n.stunned += n; if (c) this._breach(c); else { this.n.floors++; S.crack.smashNear(x, z, K.stunR); }
    S.noise(K.sec, L('爆炸', 'Explosion'), { x, y: 1.4, z }, 'blast'); S.api.crew?.knock(x, z, K.hurtR, K.fall);
    if (Math.hypot(P.pos.x - x, P.pos.z - z) < K.hurtR && !P.grab && S.phase === 'play') this._fall(x, z);
  }
  /** 墙没了：碰撞盒换成洞两边各一段，寻路重铺 */
  _breach(c, defer = false) {
    const S = this.S, G = S.grid, w = c.w, o = { tag: 'wall', h: w.h }; c.open = true; c.armed = false; this.n.walls++; w.solid.on = false; for (const p of this.cracks) if (p.w === w) for (const s of p.stubs || []) s.on = false;
    const H = c.H, k0 = H ? 'x0' : 'z0', k1 = H ? 'x1' : 'z1', holes = this.cracks.filter((p) => p.w === w && p.open).sort((p, q) => p[k0] - q[k0]); let at = w[k0]; c.stubs = []; const seg = (a, b) => { if (b - a > 0.05) c.stubs.push(H ? G.solidBox(a, w.z0, b, w.z1, o) : G.solidBox(w.x0, a, w.x1, b, o)); }; for (const h of holes) { seg(at, h[k0]); at = h[k1]; } seg(at, w[k1]);
    if (c.mesh) c.mesh.visible = false; if (c.block) c.block.visible = false; if (c.panel) c.panel.release(c.slot);
    if (c.glow) { for (const g of c.glow) g.visible = false; c.rim.visible = c.rubble.visible = true; } if (!defer) S.refreshPaths(); _a.set(c.x, 0.8, c.z); S.fx.emit('dust', _a, 30, { speed: 4, up: 3 }); S.audio.play('doorbang', { vol: 0.7 });
    const M = S.api.rooms; if (c.rooms) { for (const id of c.rooms) if (id) M?.reveal(id, 'blast'); } else if (M?.crack) M.crack(c.id); else if (c.room && M && !M.isOpen(c.room)) M.reveal(c.room, 'blast'); S.bus.emit('door:open', { id: c.id, room: c.room ?? null, how: 'blast' });
  }
  /** 离得太近：人仰马翻，塔也倒了 */
  _fall(x, z) {
    const S = this.S, P = S.player, h = P.held, dx = P.pos.x - x, dz = P.pos.z - z, d = Math.hypot(dx, dz) || 1; this.fallT = K.fall; if (h?.drive) S.carry.release('bump'); /* 推着的先脱手，不然人躺着还推得动 */ S.cancelBusy(); P.busy = { lock: true, stay: true }; P.vx = (dx / d) * 5; P.vz = (dz / d) * 5;
    if (h?.kind === 'stack' && h.bars.length) { h.tx = dx / d; h.tz = dz / d; S.carry._topple(h, 1); } S.hud.flash(); S.floatP(L('离太近了！', 'Too close!'), 'bad', 1.1);
  }

  update(dt) {
    const S = this.S, P = S.player; if (this.fallT > 0 && ((this.fallT -= dt) <= 0 || P.grab)) { this.fallT = 0; if (P.busy?.stay && !P.busy.cancel) P.busy = null; }
    for (let i = this.live.length - 1; i >= 0; i--) { const b = this.live[i]; b.t -= dt; const k = 1 - b.t / K.fuse; b.o.userData.lamp.scale.setScalar(Math.sin((b.t * b.t + b.t) * -9) > 0 ? 1.7 : 0.6); if ((b.sp -= dt) <= 0) { b.sp = 0.06; const [fx, fy, fz] = b.o.userData.fuse; S.fx.emit('spark', b.o.localToWorld(_a.set(fx, fy * (1 - k * 0.3), fz)), 2, { speed: 1.4, up: 1.6 }); } if (b.t <= 0) { this.live.splice(i, 1); this._boom(b); } }
    S.audio.loop('fuse', this.live.length ? 0.8 : 0, { rate: 1 + (this.live[0] ? 1 - this.live[0].t / K.fuse : 0) * 0.5 });
    if (this.left > 0) { const near = this._near(P.pos.x, P.pos.z); for (const q of this.cracks) if (!q.open) { const s = q === near ? 1.06 + Math.sin(S.t * 9) * 0.05 : 1 + Math.sin(S.t * 3) * 0.015; for (const g of q.glow) g.scale.set(s, s, 1); } }
  }
  /** 炸出来的货按砸的算 */
  took(it, by, src) { if (src?.how === 'smash') it.m.smash = true; }
  label(k) { return k === 'tool' ? { text: BTN.dyna, ic: 'dyna', n: this.left, busy: this.left <= 0 || !!this.S.player.held?.drive } : null; }
  leave() { this.S.audio.loop('fuse', 0); }
  dispose() { this.S.audio.loop('fuse', 0); }
}
