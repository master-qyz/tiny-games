// 重型搬法：地牛推钞票垛（惯性坦克式操控）、绞盘拖黄金巨像（绳索沿走过的路收紧）
import * as THREE from 'three';
import { LOOT } from '../data/config.js';
import { clamp, damp, dampAngle, lerp, wrapAngle, money } from '../core/util.js';
import { Kit, box, cyl } from '../art/kit.js';
import { winchHook } from '../art/props.js';

const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _u = new THREE.Vector3(0, 1, 0), _q = new THREE.Quaternion(), _m = new THREE.Matrix4(), _s = new THREE.Vector3();
const PR = 0.82, BACK = 1.22;

export class Heavy {
  constructor(S) {
    this.S = S; this.drag = null;
    this._jack(); this._winch(); this._targets();
  }

  // ---------------------------------------------------------------- 模型
  _jack() {
    const k = new Kit(); // 液压地牛：双叉、泵体、拉杆、轮子
    k.both((q, s) => { q.add(box(0.2, 0.09, 1.3, 0.03), '#ef4a2a', 'satin', { x: 0.27 * s, y: 0.1, z: 0.05 }); q.add(cyl(0.09, 0.09, 0.12, 10), '#2a1d1a', 'rubber', { x: 0.27 * s, y: 0.09, z: 0.62, rz: Math.PI / 2 }); });
    k.add(box(0.72, 0.3, 0.24, 0.05), '#ef4a2a', 'satin', { y: 0.2, z: -0.68 }); k.add(cyl(0.1, 0.1, 0.42, 12), '#f8edd2', 'satin', { y: 0.42, z: -0.7 });
    k.add(box(0.07, 0.95, 0.07, 0.02), '#2a1d1a', 'satin', { y: 0.72, z: -0.88, rx: -0.38 }); k.add(box(0.5, 0.08, 0.1, 0.03), '#ffc23d', 'satin', { y: 1.12, z: -1.05 });
    k.both((q, s) => q.add(cyl(0.12, 0.12, 0.1, 12), '#2a1d1a', 'rubber', { x: 0.2 * s, y: 0.12, z: -0.78, rz: Math.PI / 2 }));
    this.jack = k.mesh(); this.jack.visible = false; this.S.scene.add(this.jack);
  }
  _winch() {
    const S = this.S, v = S.grid.van; this.anchor = { x: v.x + 0.55, z: v.rear + 0.35 };
    this.has = S.run.stats.hasWinch && S.level.statues.length > 0;
    const k = new Kit(); k.add(cyl(0.16, 0.16, 0.5, 14), '#6b7478', 'metal', { rz: Math.PI / 2 }); k.both((q, s) => q.add(cyl(0.24, 0.24, 0.07, 14), '#ffc23d', 'satin', { x: 0.27 * s, rz: Math.PI / 2 }));
    this.drum = k.mesh(); this.drum.position.set(this.anchor.x, 0.5, v.rear + 0.12); this.drum.visible = this.has; S.scene.add(this.drum);
    this.hook = winchHook(); this.hook.visible = this.has; this.hook.position.set(this.anchor.x, 0.42, this.anchor.z); S.scene.add(this.hook);
    const rg = new THREE.CylinderGeometry(0.035, 0.035, 1, 6).translate(0, 0.5, 0);
    this.rope = new THREE.InstancedMesh(rg, new THREE.MeshStandardMaterial({ color: '#f1e3bf', roughness: 0.7 }), 40); this.rope.count = 0; this.rope.frustumCulled = false; this.rope.castShadow = true; S.scene.add(this.rope);
  }

  // ---------------------------------------------------------------- 目标
  _targets() {
    const S = this.S, I = S.interact, P = () => S.player, st = S.run.stats;
    for (const p of S.level.pallets) I.add({
      get x() { return p.x; }, get z() { return p.z; }, y: 2.0, r: 1.75, kind: 'pallet', mode: 'tap', touch: '推车', p,
      ready: (t) => { if (p.loaded) { t.gone = true; return 0; } const h = P().held; if (p.busy) return 0; if (h) return I.busy(t, S.level.val('pallet', 1 - p.loss)); t.busy = false; t.val = S.level.val('pallet', 1 - p.loss); if (!st.hasJack) { t.verb = '太重了'; t.sub = '需要装备【液压地牛】'; return 2; } t.verb = '推走钞票垛'; t.sub = '惯性大，提前刹车'; return 1; },
      denied: (t) => { if (!t.busy) S.ui.toast('回基地买【液压地牛】才能推动整垛现金', 'info'); },
      down: () => this.grab(p),
    });
    I.add({
      get x() { return P().pos.x; }, get z() { return P().pos.z; }, y: 2.1, r: 9, pri: 5, kind: 'letgo', mode: 'tap', touch: '松手', quiet: true, near: () => 0,
      ready: (t) => { if (P().held?.kind !== 'pallet') return 0; t.verb = '松手'; t.sub = ''; t.val = 0; return 1; }, down: () => this.letGo(true),
    });
    if (!S.level.statues.length) return;
    I.add({
      x: this.anchor.x + 0.5, z: this.anchor.z + 0.5, y: 1.7, r: 1.5, pri: 0.4, kind: 'hook', mode: 'tap', touch: '取钩',
      ready: (t) => { if (!this.has || P().held || this.drag || !S.level.statues.some((s) => s.state === 'idle')) return 0; t.verb = '拉出钢索钩'; t.sub = '挂到金像上'; t.val = 0; return 1; },
      down: () => this.takeHook(),
    });
    for (const s of S.level.statues) I.add({
      get x() { return s.x; }, get z() { return s.z; }, y: 2.9, r: 1.95, kind: 'statue', touch: '挂钩', s,
      ready: (t) => {
        if (s.state === 'loaded') { t.gone = true; return 0; }
        if (s.state === 'jam') { t.mode = 'tap'; t.verb = '踹一脚！'; t.sub = '钢索卡住了'; t.touch = '踹！'; t.val = 0; t.pri = 1; return P().held && P().held.kind !== 'sack' ? (P().held.kind === 'pallet' ? 0 : 1) : 1; }
        if (s.state !== 'idle') return 0; t.val = S.level.val('statue'); t.mode = 'hold'; t.touch = '挂钩';
        if (!st.hasWinch) { t.verb = '纹丝不动'; t.sub = '需要装备【车载绞盘】'; return 2; }
        if (LOOT.statue.weight > S.van.cap) { t.verb = '车厢装不下'; t.sub = `载重至少 ${LOOT.statue.weight}kg`; return 2; }
        if (P().held?.kind !== 'hook') { if (this.drag) return 0; if (P().held) return I.busy(t, t.val); t.busy = false; t.verb = '先去车尾取钩'; t.sub = '钢索在面包车后面'; return 2; }
        t.verb = '挂上钢索钩'; t.sub = '绞盘会自动拖回'; return 1;
      },
      down: (t) => { if (s.state === 'jam') this.kick(s); else t.prog = 0; }, up: (t) => { t.prog = 0; },
      hold: (t, dt) => { if (s.state !== 'idle' || P().held?.kind !== 'hook') return; t.prog += dt / 0.5; P().act('grab', 0.1); if (t.prog >= 1) { t.prog = 0; this.attach(s); } },
    });
  }

  // ---------------------------------------------------------------- 推车
  grab(p) {
    const S = this.S, P = S.player, y = Math.atan2(p.x - P.pos.x, p.z - P.pos.z);
    P.held = { kind: 'pallet', p, yaw: y, off: p.yaw - y, v: Math.hypot(p.vx, p.vz) * 0.5 }; p.held = true; this._move(p, true); P.yaw = y;
    S.audio.play('pickup', { rate: 0.7 }); S.onTake?.('pallet'); this.jack.visible = true; p.liftT = 0;
  }
  letGo(push = false) {
    const P = this.S.player, h = P.held; if (h?.kind !== 'pallet') return; const p = h.p; p.held = false; P.held = null; this.jack.visible = false; P.inv = Math.max(P.inv, 0);
    if (push) { p.vx += Math.sin(h.yaw) * 0.6; p.vz += Math.cos(h.yaw) * 0.6; } P.vx = P.vz = 0;
    P.pos.x -= Math.sin(h.yaw) * 0.15; P.pos.z -= Math.cos(h.yaw) * 0.15; this.S.grid.resolve(P.pos, P.r);
  }
  drive(dt, mx, mz, run) {
    const S = this.S, P = S.player, h = P.held, p = h.p, st = S.run.stats, js = st.jackSpeed, mag = Math.min(1, Math.hypot(mx, mz));
    if (run && !P.winded && mag > 0.3) { P.stamina -= st.staminaDrain * 1.1 * dt; if (P.stamina <= 0) { P.stamina = 0; P.winded = true; } } else { P.stamina = Math.min(st.stamina, P.stamina + st.staminaRegen * 0.8 * dt); if (P.stamina > st.stamina * 0.3) P.winded = false; run = false; }
    const vmax = 3.6 * js * (run ? 1.32 : 1) * P.slow;
    if (mag > 0.15) {
      const d = wrapAngle(Math.atan2(mx, mz) - h.yaw), ad = Math.abs(d);
      if (ad < 2.25) {
        const tr = lerp(2.7, 1.25, clamp(Math.abs(h.v) / 4, 0, 1)); h.yaw += clamp(d, -tr * dt, tr * dt);
        const thr = mag * Math.max(0.12, Math.cos(d)); if (h.v < vmax * thr) h.v += 2.9 * js * thr * dt; else h.v -= 1.0 * dt;
        h.sw = 0;
      } else { // 反向拉 = 先刹车，停住后边倒边把车头甩过来
        h.v = Math.max(-1.35, h.v - (h.v > 0 ? 4.2 : 1.8) * dt);
        if (h.v < 0.3) { h.sw ||= d < 0 ? -1 : 1; h.yaw += h.sw * 2.5 * dt; }
      }
    } else h.v -= Math.sign(h.v) * Math.min(Math.abs(h.v), 1.05 * dt);
    const s = Math.sin(h.yaw), c = Math.cos(h.yaw);
    p.vx = damp(p.vx, s * h.v, 4.2, dt); p.vz = damp(p.vz, c * h.v, 4.2, dt);
    p.x += p.vx * dt; p.z += p.vz * dt;
    this._hitWall(p, h, dt);
    // 人在车后：被墙顶住时反过来推车
    P.pos.set(p.x - s * BACK, 0, p.z - c * BACK); const ox = P.pos.x, oz = P.pos.z;
    if (S.grid.resolve(P.pos, 0.36, { self: p.c })) { const dx = P.pos.x - ox, dz = P.pos.z - oz; p.x += dx; p.z += dz; if (Math.hypot(dx, dz) > 0.02) h.v *= 1 - 6 * dt; _a.set(p.x, 0, p.z); if (S.grid.resolve(_a, PR, { self: p.c })) { p.x = _a.x; p.z = _a.z; } }
    p.yaw = h.yaw + h.off; P.yaw = h.yaw; P.vx = p.vx; P.vz = p.vz; P.speed = Math.hypot(p.vx, p.vz); P.ax = P.az = 0;
    p.liftT = Math.min(1, (p.liftT || 0) + dt * 5); this._placePallet(p, dt); this.jack.position.set(p.x, 0, p.z); this.jack.rotation.y = h.yaw;
    P._anim(dt); P.stepT += P.speed * dt; if (P.stepT > 0.95) { P.stepT = 0; S.audio.play('step', { vol: 0.4, rate: 0.8 }); }
    this._hitGuards(p); this._tryLoad(p, h);
  }
  _placePallet(p, dt) {
    const sp = Math.hypot(p.vx, p.vz); p.c.x = p.x; p.c.z = p.z;
    p.mesh.position.set(p.x, (p.liftT || 0) * 0.07 + (sp > 0.6 ? Math.abs(Math.sin(this.S.t * 24)) * 0.008 * sp : 0), p.z); p.mesh.rotation.set(0, p.yaw, 0);
    const a = this._acc || 0; p.mesh.rotation.z = clamp((p.tilt = damp(p.tilt || 0, a, 8, dt)), -0.1, 0.1);
  }
  _hitWall(p, h) {
    const S = this.S; _a.set(p.x, 0, p.z); if (!S.grid.resolve(_a, PR, { self: p.c })) return false;
    const nx = S.grid.nx, nz = S.grid.nz, vn = p.vx * nx + p.vz * nz; p.x = _a.x; p.z = _a.z;
    if (vn < 0) {
      const spd = -vn; p.vx -= vn * nx * (spd > 1.6 ? 1.3 : 1); p.vz -= vn * nz * (spd > 1.6 ? 1.3 : 1); if (h) h.v = p.vx * Math.sin(h.yaw) + p.vz * Math.cos(h.yaw);
      if (spd > 1.9 && !(p.bumpT > S.t)) { // 撞飞几捆
        p.bumpT = S.t + 0.5; const k = Math.min(5, Math.round(spd * 0.9)); p.loss = Math.min(0.6, p.loss + k * 0.012);
        for (let i = 0; i < k; i++) { const a = Math.atan2(nx, nz) + (Math.random() - 0.5) * 2; S.items.drop({ type: 'cash', q: 1 }, p.x, 1.2, p.z, Math.sin(a) * (1.5 + Math.random() * 2.5), 2 + Math.random() * 2, Math.cos(a) * (1.5 + Math.random() * 2.5), { hold: 0.6 }); }
        S.audio.play('bump'); S.engine.shake(clamp(spd * 0.09, 0.15, 0.45)); S.fx.emit('cash', _b.set(p.x, 1.2, p.z), 10, { speed: 3, up: 3 }); S.fx.emit('dust', _b.set(p.x - nx * PR, 0.2, p.z - nz * PR), 8, { speed: 2 }); S.noise(2 + (spd > 3.4 ? 1 : 0), '撞车了', _b.set(p.x, 1.6, p.z));
      }
    }
    return true;
  }
  _hitGuards(p) { const sp = Math.hypot(p.vx, p.vz); if (sp > 1.5) { const S = this.S; if (S.guards.ram(p.x, p.z, 1.15, p.vx, p.vz, 3.2)) { S.audio.play('bump'); S.engine.shake(0.4); S.hitStop(0.08); } } }
  _tryLoad(p, h) {
    const S = this.S, v = S.van.at; if (p.loaded || Math.abs(p.x - v.x) > 1.55 || p.z > v.rear + 1.95 || p.z < v.rear - 0.2 || p.refT > S.t) return;
    const r = S.van.load('pallet', { mult: 1 - p.loss, from: p.mesh.position, h: { type: 'pallet', mesh: p.mesh }, dur: 0.75, arc: 0.7, spin: 0, landed: () => { S.engine.shake(0.4); S.audio.play('land'); S.van.dipV += 1.2; } });
    if (!r) { p.refT = S.t + 2; p.vz = 1.4; if (h) h.v = -1; S.refuse(); return; }
    p.loaded = true; p.c.on = false; this._move(p, false); if (h) this.letGo();
    S.audio.play('unload'); S.audio.play('total'); S.floatV(`整垛装车！+${money(r.net)}`, 'gold', 1.35); S.fx.emit('confetti', _a.set(v.x, 1.6, v.rear + 0.4), 20, { speed: 4, up: 4 });
  }

  // ---------------------------------------------------------------- 绞盘
  takeHook() { const S = this.S, P = S.player; P.held = { kind: 'hook', path: [{ x: this.anchor.x, z: this.anchor.z }] }; S.audio.play('hook'); S.onTake?.('hook'); }
  dropHook() { const P = this.S.player; if (P.held?.kind === 'hook') P.held = null; this.hook.position.set(this.anchor.x, 0.42, this.anchor.z); this.rope.count = 0; this.S.audio.play('hook', { vol: 0.5, rate: 0.8 }); }
  _trace(h) { // 拉紧的绳子：看得见倒数第二个拐点就取消最后一个
    const g = this.S.grid, p = this.S.player.pos, L = h.path; let a = L[L.length - 1];
    while (L.length > 1 && g.los(L[L.length - 2].x, L[L.length - 2].z, p.x, p.z, 0.62)) { L.pop(); a = L[L.length - 1]; }
    if (!g.los(a.x, a.z, p.x, p.z, 0.5) && h.last && Math.hypot(h.last.x - a.x, h.last.z - a.z) > 0.5) L.push({ x: h.last.x, z: h.last.z });
    (h.last ||= {}).x = p.x; h.last.z = p.z;
  }
  /** 金像比人胖：沿着人走过的绳路，蹭墙角、撞别的重货的地方改走绕得开的线 */
  _route(s, L) {
    const S = this.S, g = S.grid, R = 0.78, out = []; let a = s; this._move(s, true); // 自己不挡自己
    L = L.slice(); L.splice(L.length - 1, 0, { x: this.anchor.x, z: this.anchor.z + 1 }); // 先正对车尾，再上车
    const n = g.nav(R); for (let i = 0; i < L.length; i++) {
      const q = L[i], last = i === L.length - 1, k = last ? -1 : g.node(n, q.x, q.z), to = k < 0 ? q : { x: g.nodeX(n, k), z: g.nodeZ(n, k) };
      const p = last || g._clear(n, a.x, a.z, to.x, to.z, R - 0.04) ? null : g.path(a.x, a.z, to.x, to.z, R); if (p) out.push(...p.slice(1)); else out.push(to); a = to;
    }
    // 人钻得过、金像钻不过的窄道会绕出很远：那就放弃绳路，直接走它自己的近路
    const len = (q) => { let d = 0, p = s; for (const k of q) { d += Math.hypot(k.x - p.x, k.z - p.z); p = k; } return d; }, e = L[L.length - 1], alt = g.path(s.x, s.z, e.x, e.z + 1, R); if (alt) { const q = alt.slice(1).concat(e); if (len(out) > len(q) * 1.3 + 2) return q; }
    return out;
  }
  /** 重货动起来 / 停下来：寻路网格跟着改，保安和队员才知道该不该绕 */
  _move(o, on) { if (!!o.c.moving === on) return; o.c.moving = on; this.S.grid.invalidate(); this.S.vanField = null; }
  attach(s) {
    const S = this.S, P = S.player, L = this._route(s, P.held.path.slice().reverse()); P.held = null; s.state = 'drag';
    let len = 0, a = s; for (const q of L) { len += Math.hypot(q.x - a.x, q.z - a.z); a = q; }
    const jams = [0.22 + Math.random() * 0.2]; if (Math.random() < 0.6 || S.run.stats.winchSpeed < 1.2) jams.push(0.58 + Math.random() * 0.24);
    this.drag = { s, path: L, len, done: 0, jams, v: 0, boost: 0, spark: 0 };
    S.audio.play('hook'); S.audio.play('winchjam', { rate: 1.3, vol: 0.5 }); S.engine.shake(0.25); S.floatP('绞盘启动！', 'gold', 1.1); S.onTake?.('statue');
  }
  kick(s) {
    const S = this.S, P = S.player, d = this.drag; if (!d || s.state !== 'jam') return; s.state = 'drag'; d.boost = 1.4; P.act('smash', 0.3); P.faceYaw = undefined;
    S.audio.play('kick'); S.engine.shake(0.35); S.hitStop(0.05); S.fx.emit('spark', _a.set(s.x, 0.4, s.z), 16, { speed: 4, up: 3 }); S.ui.floatAt(_a.set(s.x, 2.6, s.z), S.camera, '走你！', 'gold', 1.1);
  }
  _pull(dt) {
    const S = this.S, d = this.drag, s = d.s, c = s.c;
    if (s.state === 'jam') { d.v = 0; s.mesh.rotation.z = Math.sin(S.t * 50) * 0.012; if ((d.spark -= dt) <= 0) { d.spark = 0.16; S.fx.emit('spark', _a.set(s.x, 0.15, s.z), 5, { speed: 3, up: 2.5 }); } S.audio.loop('winch', 0.12, { rate: 0.6 }); return; }
    d.boost = Math.max(0, d.boost - dt); d.v = damp(d.v, 1.15 * S.run.stats.winchSpeed * (d.boost > 0 ? 1.9 : 1) * (1 + 0.3 * Math.sin(S.t * 7)), 4, dt); S.audio.loop('winch', 0.75, { rate: 0.8 + d.v * 0.15 });
    let step = d.v * dt; const q = d.path[0], dx = q.x - s.x, dz = q.z - s.z, l = Math.hypot(dx, dz);
    if (l > 1e-3) { step = Math.min(step, l); s.x += (dx / l) * step; s.z += (dz / l) * step; s.yaw = dampAngle(s.yaw, Math.atan2(dx, dz) + Math.PI, 1.2, dt); } d.done += step;
    c.x = s.x; c.z = s.z; s.mesh.position.set(s.x, Math.abs(Math.sin(S.t * 18)) * 0.02 * d.v, s.z); s.mesh.rotation.set(Math.sin(S.t * 13) * 0.012, s.yaw, Math.sin(S.t * 11) * 0.015);
    if ((d.spark -= dt) <= 0) { d.spark = 0.13; S.fx.emit('dust', _a.set(s.x, 0.1, s.z), 2, { speed: 1.2, up: 0.6 }); }
    S.guards.ram(s.x, s.z, 1.05, (dx / (l || 1)) * 2, (dz / (l || 1)) * 2, 2.5);
    if (d.jams.length && d.done / d.len > d.jams[0]) { d.jams.shift(); s.state = 'jam'; S.audio.play('winchjam'); S.engine.shake(0.2); S.hud?.alert('statue', '绞盘卡住了，去踹一脚！'); return; }
    if (l < 0.06) d.path.shift();
    if (!d.path.length || (d.path.length === 1 && Math.hypot(s.x - this.anchor.x, s.z - this.anchor.z) < 1.3)) this._loadStatue(d);
  }
  _loadStatue(d) {
    const S = this.S, s = d.s; this.drag = null; this.rope.count = 0; this.hook.position.set(this.anchor.x, 0.42, this.anchor.z);
    const r = S.van.load('statue', { from: s.mesh.position, h: { type: 'statue', mesh: s.mesh }, dur: 1.0, arc: 0.9, spin: 0, landed: () => { S.engine.shake(0.7); S.van.dipV += 2; S.audio.play('land', { rate: 0.7 }); } });
    if (!r) { s.state = 'idle'; this._move(s, false); S.refuse(); return; }
    s.state = 'loaded'; s.c.on = false; this._move(s, false); S.audio.play('total'); S.audio.play('rare'); S.floatV(`巨像到手！+${money(r.net)}`, 'gold', 1.5); S.fx.emit('confetti', _a.set(S.van.at.x, 1.8, S.van.at.rear + 0.5), 40, { speed: 5, up: 5 });
  }
  _drawRope(pts, y0, y1) {
    let n = 0; const R = this.rope;
    for (let i = 0; i < pts.length - 1 && n < 40; i++) {
      const a = pts[i], b = pts[i + 1], ya = i === 0 ? y0 : 0.07, yb = i === pts.length - 2 ? y1 : 0.07; _a.set(a.x, ya, a.z); _b.set(b.x, yb, b.z).sub(_a); const l = _b.length(); if (l < 0.01) continue;
      _q.setFromUnitVectors(_u, _b.divideScalar(l)); R.setMatrixAt(n++, _m.compose(_a, _q, _s.set(1, l, 1)));
    }
    R.count = n; R.instanceMatrix.needsUpdate = true;
  }

  // ---------------------------------------------------------------- 每帧
  update(dt) {
    const S = this.S, P = S.player, h = P.held; let roll = h?.kind === 'pallet' ? Math.abs(h.v) / 4 : 0;
    for (const p of S.level.pallets) {
      if (p.loaded || p.held) continue; p.liftT = Math.max(0, (p.liftT || 0) - dt * 4); const sp = Math.hypot(p.vx, p.vz); if (sp < 0.03 && !p.liftT) { if (sp) { p.vx = p.vz = 0; } this._move(p, false); continue; }
      const f = Math.max(0, 1 - (1.15 * dt) / Math.max(sp, 0.01)); p.vx *= f; p.vz *= f; p.x += p.vx * dt; p.z += p.vz * dt; this._hitWall(p, null); this._hitGuards(p); this._placePallet(p, dt); this._tryLoad(p, null); roll = Math.max(roll, sp / 4);
    }
    S.audio.loop('cartroll', clamp(roll, 0, 1), { rate: 0.8 + roll * 0.4 });
    if (!this.has) return;
    if (h?.kind === 'hook') { this._trace(h); P.hands(_a); this.hook.position.copy(_a); (this._pts ||= []).length = 0; this._pts.push(...h.path, { x: _a.x, z: _a.z }); this._drawRope(this._pts, 0.5, _a.y + 0.1); this.drum.rotation.x += P.speed * dt * 3; }
    else if (this.drag) { this._pull(dt); const d = this.drag; if (d) { (this._pts ||= []).length = 0; this._pts.push({ x: d.s.x, z: d.s.z }, ...d.path); this._drawRope(this._pts, 0.75, 0.5); this.hook.position.set(d.s.x, 0.7, d.s.z); this.drum.rotation.x -= d.v * dt * 4; } }
    if (!this.drag) S.audio.loop('winch', 0);
  }
}
