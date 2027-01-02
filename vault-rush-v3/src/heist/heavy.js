// 重型搬法：地牛推大件（惯性坦克式操控）、绞盘拖黄金巨像（绳索沿走过的路收紧）
// 可推的大件 p = { type, x, z, yaw, vx, vz, r, v, mesh, it, src, c 碰撞圆, loaded, held, free, seat? }，全在 list 里。插件用 add / remove / seat 登记自己的。
import * as THREE from 'three';
import { lower } from './take.js';
import { L } from '../i18n.js';
import { LOOT } from '../data/loot.js';
import { FEEL, KIT } from '../data/tune.js';
import { clamp, damp, dampAngle, lerp, wrapAngle, money } from '../core/util.js';
import { lootMesh } from '../art/loot.js';
import { Kit, box, cyl } from '../art/kit.js';
import { winchHook } from '../art/props.js';

const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _u = new THREE.Vector3(0, 1, 0), _q = new THREE.Quaternion(), _m = new THREE.Matrix4(), _s = new THREE.Vector3();
const PR = 0.82, V0 = 3.6, BACK = 0.4, ROPES = 80; // 默认半径、推行速度；人离大件边缘多远；绳子最多几段
const HI = { pallet: 1.3, statue: 2.2 }; // 大件多高，扔的东西过得去才算过

export class Heavy {
  constructor(S) {
    this.S = S; this.list = []; this.lines = 1; // lines：绞盘能同时拖几条
    this.drag = []; // 正在拖的金像 [{ s, path, len, done, jams, v, boost, spark }]
    for (const b of S.level.bulk) if (b.type === 'statue') this._statue(b); else this.add(b);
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
    this.hook = winchHook(); this.hook.visible = this.has; this._hookHome(); S.scene.add(this.hook);
    const rg = new THREE.CylinderGeometry(0.035, 0.035, 1, 6).translate(0, 0.5, 0);
    this.rope = new THREE.InstancedMesh(rg, new THREE.MeshStandardMaterial({ color: '#f1e3bf', roughness: 0.7 }), ROPES); this.rope.count = 0; this.rope.frustumCulled = false; this.rope.castShadow = true; S.scene.add(this.rope);
  }
  _hookHome() { this.hook.position.set(this.anchor.x, 0.42, this.anchor.z); }

  // ---------------------------------------------------------------- 登记
  /** 登记一件可推的大件。slots、base 写了就盖过货表；v 推行速度；onGrab(p) onDock(p)→真=装车归我 onBump(p, v)→真=撞墙归我 onRam(p, g)→晕几秒 steer(p, dt)→再拐几弧度 */
  add({ type, x, z, yaw = 0, r = PR, h, v = V0, slots, base, mesh, it = null, src, heft, onGrab, onDock, onBump, onRam, steer }) {
    const S = this.S, D = LOOT[type]; mesh ||= lootMesh(type, { skin: S.run.skin, seed: this.list.length }); if (!mesh.parent) S.level.root.add(mesh);
    const c = { x, z, r, h: h ?? HI[type] ?? 1.3, on: true, tag: 'heavy' }, p = { type, x, z, yaw, r, v, mesh, it, c, slots, base, heft: heft ?? D.heft, onGrab, onDock, onBump, onRam, steer, vx: 0, vz: 0, tilt: 0, liftT: 0, loaded: false, held: false, free: !!D.free };
    p.src = { ...(src || S.level._src('heavy', x, z)), ...(slots !== undefined && { slots }), ...(base !== undefined && { v: base }) }; c.owner = p; S.grid.circles.push(c); mesh.position.set(x, 0, z); mesh.rotation.set(0, yaw, 0); S.areas?.own(mesh, x, z);
    this.list.push(p); if (this.jack) S.refreshPaths(); p.t = this._pushTarget(p); return p; // 建关时一起来的不用反复作废寻路
  }
  /** 注销：碰撞、目标、名单都拿掉，模型留给叫的人处理 */
  remove(p) { const S = this.S, i = this.list.indexOf(p); if (i < 0) return; if (p.held) this.letGo(); this.list.splice(i, 1); const g = S.grid.circles, k = g.indexOf(p.c); if (k >= 0) g.splice(k, 1); S.interact.remove(p.t); S.refreshPaths(); }
  /** 把手里那件搁上推车，接着推：松手 = 重新抱起来，抛键 = 放在地上 */
  seat({ item, mesh, v, r = 0.7 }) {
    const S = this.S, P = S.player, yaw = P.yaw, g = new THREE.Group(), s = mesh.scale.x; if (P.held?.item === item) P.held = null; mesh.position.set(0, 0.24, 0); mesh.rotation.set(0, 0, 0); mesh.scale.setScalar(s); g.add(mesh);
    const p = this.add({ type: item.type, x: P.pos.x + Math.sin(yaw) * (r + BACK), z: P.pos.z + Math.cos(yaw) * (r + BACK), yaw, r, v, mesh: g, it: item, heft: LOOT[item.type].heft }); p.seat = mesh; this.grab(p); P.held.kind = 'cart'; P.held.item = item; return p;
  }
  /** 从推车上拿下来：hug 抱回怀里，否则放在脚边 */
  _unseat(p, hug, how = 'put') { const S = this.S, P = S.player, m = p.seat; p.seat = null; this.letGo(); this.remove(p); S.scene.attach(m); p.mesh.removeFromParent(); if (hug) S.carry.hug(p.it, m); else S.carry._drop(p.it, how, P.pos.x + Math.sin(P.yaw) * 0.8, 0.12, P.pos.z + Math.cos(P.yaw) * 0.8, 0, 0, 0, { h: { type: p.it.type, mesh: m }, hold: 0.6, spin: 0, yaw: P.yaw }); }
  _statue({ x, z, yaw, src }) {
    const S = this.S, V = S.level, mesh = lootMesh('statue', { skin: S.run.skin, seed: V.statues.length }); mesh.position.set(x, 0, z); mesh.rotation.y = yaw; V.root.add(mesh); S.areas?.own(mesh, x, z);
    const c = { x, z, r: 0.78, h: HI.statue, on: true, tag: 'statue' }; S.grid.circles.push(c); const s = { x, z, yaw, mesh, c, src, it: null, state: 'idle' }; c.owner = s; V.statues.push(s);
  }

  // ---------------------------------------------------------------- 目标
  /** 提示上写的价钱。拿过一次的按锁住的算 */
  /** 一件大件现在值多少 */
  worth(p) { const T = this.S.take; if (p.free) return 0; if (p.it?.k) return Math.round(T.worth(p.it)); return Math.round(p.base !== undefined ? (p.base * T.price(p.type)) / T.unit(p.type) : T.price(p.type)); }
  _pushTarget(p) {
    const S = this.S, I = S.interact, P = () => S.player, st = S.run.stats, D = LOOT[p.type], n = p.slots ?? D.slots;
    return I.add({
      get x() { return p.x; }, get z() { return p.z; }, y: 2.0, r: p.r + 0.93, kind: 'heavy', mode: 'tap', ic: 'push', touch: L('推车', 'Push'), p,
      ready: (t) => {
        if (p.loaded) { t.gone = true; return 0; } if (p.held || S.t - (P().freeT ?? -9) < FEEL.mash) return 0; /* 连按挣脱保安的最后一下，别顺手把脚边的大件又推上 */ const v = this.worth(p); if (P().held && !P().held.parkFor?.('jack')) return I.busy(t, v); t.busy = false; t.val = v; t.verb = L(`推走${D.name}`, `Push the ${lower(D.name)}`);
        if (!st.hasJack || !st.bigOK) { t.verb = L('太重了', 'Too heavy'); t.sub = L('光靠两只手推不动', "Two paws won't move it"); return 2; }
        t.sub = st.noBig && !p.free ? L('这车放不下这么大的', "It won't fit in this car") : n > 1 ? L(`占 ${n} 格 · 提前刹车`, `Takes ${n} · Brake early`) : L('惯性大，提前刹车', 'It has momentum. Brake early'); return 1;
      },
      down: () => { if (P().held?.parkFor?.('jack')) P().held.release(); this.grab(p); },
    });
  }
  _targets() {
    const S = this.S, I = S.interact, P = () => S.player, st = S.run.stats;
    I.add({
      get x() { return P().pos.x; }, get z() { return P().pos.z; }, y: 2.1, r: 9, pri: 5, kind: 'letgo', mode: 'tap', ic: 'gloves', touch: L('松手', 'Let go'), quiet: true, near: () => 0,
      ready: (t) => { const h = P().held; if (h?.kind !== 'push' && h?.kind !== 'cart') return 0; t.verb = t.touch = h.kind === 'cart' ? L('抱起来', 'Pick it up') : L('松手', 'Let go'); t.sub = ''; t.val = 0; return 1; }, down: () => { const h = P().held; if (h.kind === 'cart') this._unseat(h.p, true); else this.letGo(true); },
    });
    if (!S.level.statues.length) return;
    I.add({
      x: this.anchor.x + 0.5, z: this.anchor.z + 0.5, y: 1.7, r: 1.5, pri: KIT.ground, kind: 'hook', mode: 'tap', ic: 'winch', touch: L('取钩', 'Hook'),
      ready: (t) => { if (!this.has || st.noBig || LOOT.statue.slots>S.van.cap || P().held && !P().held.parkFor?.('twin') || this.drag.length >= this.lines || !S.level.statues.some((s) => s.state === 'idle')) return 0; t.verb = L('拉出钢索钩', 'Pull out the hook'); t.sub = L('挂到金像上', 'Put it on the statue'); t.val = 0; return 1; },
      down: () => { if (P().held?.parkFor?.('twin')) P().held.release(); this.takeHook(); },
    });
    for (const s of S.level.statues) I.add({
      get x() { return s.x; }, get z() { return s.z; }, y: 2.9, r: 1.95, kind: 'statue', ic: 'winch', touch: L('挂上', 'Hook up'), s,
      ready: (t) => {
        const h = P().held; if (s.state === 'loaded') { t.gone = true; return 0; }
        if (s.state === 'jam') { if (h?.drive) return 0; t.mode = 'tap'; t.verb = L('踹一脚！', 'Kick it!'); t.sub = L('钢索卡住了', 'The cable is stuck'); t.touch = L('踹！', 'Kick!'); t.val = 0; t.pri = 1; return 1; }
        t.pri = 0; if (s.state !== 'idle') return 0; t.val = s.it ? Math.round(S.take.worth(s.it)) : S.level.val('statue'); t.mode = 'hold'; t.touch = L('挂上', 'Hook up'); const n = LOOT.statue.slots; if (h && h.kind !== 'hook' && (S.alarm || !st.hasWinch)) return 0; // 手里抱着东西又拖不走它，就别挡着路弹字
        if (!st.hasWinch) { t.verb = L('纹丝不动', "It won't budge"); t.sub = L('等车尾装了绞盘再来', 'Come back with a winch on the van'); return 2; }
        if (st.noBig || n > S.van.cap) { t.verb = L('车厢装不下', "Won't fit in the van"); t.sub = st.noBig ? L('换面包车才能装金像','Use a van for statues') : L(`得有 ${n} 格车位`, `It needs ${n} slots`); return 2; }
        if (h?.kind !== 'hook') { if (this.drag.length >= this.lines) return 0; if (h) return I.busy(t, t.val); t.busy = false; t.verb = L('先去车尾取钩', 'Get the hook first'); t.sub = L('钢索在面包车后面', "It's at the back of the van"); return 2; }
        t.verb = L('挂上钢索钩', 'Hook it up'); t.sub = L(`占 ${n} 格 · 绞盘自动拖回`, `Takes ${n} · The winch does the rest`); return 1;
      },
      down: (t) => { if (s.state === 'jam') this.kick(s); else t.prog = 0; }, up: (t) => { t.prog = 0; },
      hold: (t, dt) => { if (s.state !== 'idle' || P().held?.kind !== 'hook') return; t.sec = FEEL.hook; S.mods.call('lift', t); t.prog = (t.prog || 0) + (dt * S.mult.get('act')) / t.sec; P().act('grab', 0.1); if (t.prog >= 1) { t.prog = 0; this.attach(s); } },
    });
  }

  // ---------------------------------------------------------------- 推车
  grab(p) {
    const S = this.S, P = S.player, y = Math.atan2(p.x - P.pos.x, p.z - P.pos.z);
    const h = (P.held = { kind: 'push', p, yaw: y, off: p.yaw - y, v: Math.hypot(p.vx, p.vz) * 0.5, heft: 0, drive: (dt, mx, mz, run) => this.drive(dt, mx, mz, run), release: (how) => this._release(h, how) });
    p.held = true; this._move(p, true); P.yaw = y; S.audio.play('pickup', { rate: 0.7 }); this.jack.visible = true; p.liftT = 0;
    if (!p.it?.k) { p.it = p.it ? S.take.lock(p.it) : S.take.make(p.type, p.src); S.take.got(p.it); } p.onGrab?.(p); return h;
  }
  /** 手里的推车被放开：put 自己松手，grab 被扑倒，board 跟着人一起上车 */
  _release(h, how) { const p = h.p; if (how === 'board') { const S = this.S; this.letGo(); if (!this._stow(p, { dur: 0.5 })) p.vx = p.vz = 0; else S.audio.play('unload'); return; } if (p.seat) this._unseat(p, false, how); else this.letGo(how === 'put'); }
  letGo(push = false) {
    const P = this.S.player, h = P.held; if (!h?.p) return; const p = h.p; p.held = false; P.held = null; this.jack.visible = false;
    if (push) { p.vx += Math.sin(h.yaw) * 0.6; p.vz += Math.cos(h.yaw) * 0.6; } P.vx = P.vz = 0;
    P.pos.x -= Math.sin(h.yaw) * 0.15; P.pos.z -= Math.cos(h.yaw) * 0.15; this.S.grid.resolve(P.pos, P.r);
  }
  drive(dt, mx, mz, run) {
    const S = this.S, P = S.player, h = P.held, p = h.p, st = S.run.stats, js = st.jackSpeed, grip = S.mult.get('grip'), mag = Math.min(1, Math.hypot(mx, mz));
    if (run && !P.winded && mag > 0.3) { P.stamina -= st.staminaDrain * 1.1 * dt; if (P.stamina <= 0) { P.stamina = 0; P.winded = true; } } else { P.stamina = Math.min(st.stamina, P.stamina + st.regen * 0.8 * dt); if (P.stamina > st.stamina * 0.3) P.winded = false; run = false; }
    const vmax = p.v * js * (run ? 1.32 : 1) * P.slow; if (p.steer) h.yaw += p.steer(p, dt) || 0;
    if (mag > 0.15) {
      const d = wrapAngle(Math.atan2(mx, mz) - h.yaw), ad = Math.abs(d);
      if (ad < 2.25) {
        const tr = lerp(2.7, 1.25, clamp(Math.abs(h.v) / 4, 0, 1)); h.yaw += clamp(d, -tr * dt, tr * dt);
        const thr = mag * Math.max(0.12, Math.cos(d)); if (h.v < vmax * thr) h.v += 2.9 * js * grip * thr * dt; else h.v -= 1.0 * grip * dt;
        h.sw = 0;
      } else { // 反向拉 = 先刹车，停住后边倒边把车头甩过来
        h.v = Math.max(-1.35, h.v - (h.v > 0 ? 4.2 : 1.8) * grip * dt);
        if (h.v < 0.3) { h.sw ||= d < 0 ? -1 : 1; h.yaw += h.sw * 2.5 * dt; }
      }
    } else h.v -= Math.sign(h.v) * Math.min(Math.abs(h.v), 1.05 * grip * dt);
    const s = Math.sin(h.yaw), c = Math.cos(h.yaw), back = p.r + BACK;
    p.vx = damp(p.vx, s * h.v, 4.2 * grip, dt); p.vz = damp(p.vz, c * h.v, 4.2 * grip, dt);
    p.x += p.vx * dt; p.z += p.vz * dt;
    this._hitWall(p, h);
    // 人在车后：被墙顶住时反过来推车
    P.pos.set(p.x - s * back, 0, p.z - c * back); const ox = P.pos.x, oz = P.pos.z;
    if (S.grid.resolve(P.pos, 0.36, { self: p.c })) { const dx = P.pos.x - ox, dz = P.pos.z - oz; p.x += dx; p.z += dz; if (Math.hypot(dx, dz) > 0.02) h.v *= 1 - 6 * dt; _a.set(p.x, 0, p.z); if (S.grid.resolve(_a, p.r, { self: p.c })) { p.x = _a.x; p.z = _a.z; } }
    p.yaw = h.yaw + h.off; P.yaw = h.yaw; P.vx = p.vx; P.vz = p.vz; P.speed = Math.hypot(p.vx, p.vz); P.ax = P.az = 0;
    p.liftT = Math.min(1, p.liftT + dt * 5); this._place(p, dt); this.jack.position.set(p.x, 0, p.z); this.jack.rotation.y = h.yaw;
    P._anim(dt); P.stepT += P.speed * dt; if (P.stepT > 0.95) { P.stepT = 0; S.audio.play('step', { vol: 0.4, rate: 0.8 }); }
    this._hitGuards(p); this._tryLoad(p, h);
  }
  _place(p, dt) {
    const sp = Math.hypot(p.vx, p.vz); p.c.x = p.x; p.c.z = p.z; p.tilt = damp(p.tilt, 0, 8, dt);
    p.mesh.position.set(p.x, p.liftT * 0.07 + (sp > 0.6 ? Math.abs(Math.sin(this.S.t * 24)) * 0.008 * sp : 0), p.z); p.mesh.rotation.set(0, p.yaw, p.tilt);
  }
  _hitWall(p, h) {
    const S = this.S; _a.set(p.x, 0, p.z); if (!S.grid.resolve(_a, p.r, { self: p.c })) return false;
    const nx = S.grid.nx, nz = S.grid.nz, vn = p.vx * nx + p.vz * nz; p.x = _a.x; p.z = _a.z;
    if (vn < 0) {
      const spd = -vn, k = spd > 1.6 ? 1.3 : 1; p.vx -= vn * nx * k; p.vz -= vn * nz * k; if (h) h.v = p.vx * Math.sin(h.yaw) + p.vz * Math.cos(h.yaw);
      if (spd > 1.9 && !(p.bumpT > S.t)) { p.bumpT = S.t + 0.5; if (!p.onBump?.(p, spd)) this._bump(p, spd, nx, nz); }
    }
    return true;
  }
  /** 撞狠了：钞票垛飞出几捆，别的磕掉一点成色 */
  _bump(p, spd, nx, nz) {
    const S = this.S, R = S.rng, k = Math.min(5, Math.round(spd * 0.9)), it = p.it; if (it && !p.free) it.q = Math.max(0.4, it.q - k * 0.012); p.tilt = 0.09 * Math.sign(nx || 1);
    if (p.type === 'pallet' && it) for (let i = 0; i < k; i++) { const a = Math.atan2(nx, nz) + (R() - 0.5) * 2, b = S.take.lay('cash', p.src); b.slots = undefined; b.v = undefined; b.k = it.k; b.m = { ...it.m }; S.items.drop(b, p.x, 1.2, p.z, Math.sin(a) * (1.5 + R() * 2.5), 2 + R() * 2, Math.cos(a) * (1.5 + R() * 2.5), { hold: 0.6 }); } // 飞出来的跟整垛一个价
    S.audio.play('bump'); S.engine.shake(clamp(spd * 0.09, 0.15, 0.45)); if (p.type === 'pallet') S.fx.emit('cash', _b.set(p.x, 1.2, p.z), 10, { speed: 3, up: 3 }); S.fx.emit('dust', _b.set(p.x - nx * p.r, 0.2, p.z - nz * p.r), 8, { speed: 2 }); S.noise(2 + (spd > 3.4 ? 1 : 0), L('撞车了', 'Crash'), _b.set(p.x, 1.6, p.z), 'bump');
  }
  _hitGuards(p) { const S = this.S, sp = Math.hypot(p.vx, p.vz); if (sp > 1.5 && S.guards.ram(p.x, p.z, p.r + 0.33, p.vx, p.vz, 3.2 * S.mult.get('ram'), p.onRam && ((g) => p.onRam(p, g)))) { S.audio.play('bump'); S.engine.shake(0.4); S.hitStop(0.08); } }
  _tryLoad(p, h) {
    const S = this.S; if (p.loaded || p.refT > S.t) return; const at = S.van.mouths.find((q) => Math.abs(p.x - q.x) < 1.55 && p.z < q.rear + p.r + 1.13 && p.z > q.rear - 0.2); if (!at || p.onDock?.(p)) return;
    const r = this._stow(p, { box: at.box || 'van' }); if (!r) { p.refT = S.t + 2; p.vz = 1.4; if (h) h.v = -1; S.refuse(); return; }
    const net = S.carry.square(r.net, at.box || 'van'), up = net > 0 ? '+' + money(net,true) : ''; // 靠背包里的一起算才换得进：背包当场跟着卸
    S.audio.play('unload'); S.audio.play('total'); if (r.value) S.floatV(L(`整件装车！${up}`, `The whole thing! ${up}`), 'gold', 1.35); S.fx.emit('confetti', _a.set(at.x, 1.6, at.rear + 0.4), 20, { speed: 4, up: 4 });
  }
  /** 装上车并从场上注销 */
  _stow(p, opt) {
    const S = this.S, P = S.player, m = p.seat || p.mesh; p.it ||= S.take.make(p.type, p.src); if (p.seat) S.scene.attach(m);
    const r = S.van.load(p.it, { rest: S.carry._rest(p.it), from: p.mesh.position, h: { type: p.type, mesh: m }, dur: 0.75, arc: 0.7, spin: 0, landed: () => { S.engine.shake(0.4); S.audio.play('land'); S.van.dipV += 1.2; }, ...opt });
    if (!r) { if (p.seat) { p.mesh.attach(m); } return null; } if (P.held?.p === p) this.letGo(); p.loaded = true; p.c.on = false; this._move(p, false); if (p.seat) p.mesh.removeFromParent(); return r;
  }

  // ---------------------------------------------------------------- 绞盘
  takeHook() { const S = this.S, P = S.player; P.held = { kind: 'hook', path: [{ x: this.anchor.x, z: this.anchor.z }], release: () => this.dropHook() }; S.audio.play('hook'); }
  dropHook() { const P = this.S.player; if (P.held?.kind === 'hook') P.held = null; this._hookHome(); this.S.audio.play('hook', { vol: 0.5, rate: 0.8 }); }
  _trace(h) { // 拉紧的绳子：看得见倒数第二个拐点就取消最后一个
    const g = this.S.grid, p = this.S.player.pos, K = h.path; let a = K[K.length - 1];
    while (K.length > 1 && g.los(K[K.length - 2].x, K[K.length - 2].z, p.x, p.z, 0.62)) { K.pop(); a = K[K.length - 1]; }
    if (!g.los(a.x, a.z, p.x, p.z, 0.5) && h.last && Math.hypot(h.last.x - a.x, h.last.z - a.z) > 0.5) K.push({ x: h.last.x, z: h.last.z });
    (h.last ||= {}).x = p.x; h.last.z = p.z;
  }
  /** 金像比人胖：沿着人走过的绳路，蹭墙角、撞别的重货的地方改走绕得开的线 */
  _route(s, K) {
    const S = this.S, g = S.grid, R = 0.78, out = []; let a = s; this._move(s, true); // 自己不挡自己
    K = K.slice(); K.splice(K.length - 1, 0, { x: this.anchor.x, z: this.anchor.z + 1 }); // 先正对车尾，再上车
    const n = g.nav(R); for (let i = 0; i < K.length; i++) {
      const q = K[i], last = i === K.length - 1, k = last ? -1 : g.node(n, q.x, q.z), to = k < 0 ? q : { x: g.nodeX(n, k), z: g.nodeZ(n, k) };
      const p = last || g._clear(n, a.x, a.z, to.x, to.z, R - 0.04) ? null : g.path(a.x, a.z, to.x, to.z, R); if (p) out.push(...p.slice(1)); else out.push(to); a = to;
    }
    // 人钻得过、金像钻不过的窄道会绕出很远：那就放弃绳路，直接走它自己的近路
    const len = (q) => { let d = 0, p = s; for (const k of q) { d += Math.hypot(k.x - p.x, k.z - p.z); p = k; } return d; }, e = K[K.length - 1], alt = g.path(s.x, s.z, e.x, e.z + 1, R); if (alt) { const q = alt.slice(1).concat(e); if (len(out) > len(q) * 1.3 + 2) return q; }
    return out;
  }
  /** 重货动起来 / 停下来：寻路网格跟着改，保安和队员才知道该不该绕 */
  _move(o, on) { if (!!o.c.moving === on) return; o.c.moving = on; this.S.refreshPaths(); }
  attach(s) {
    const S = this.S, R = S.rng, P = S.player, K = this._route(s, P.held.path.slice().reverse()); P.held = null; s.state = 'drag'; if (!s.it) { s.it = S.take.make('statue', s.src); S.take.got(s.it); }
    let len = 0, a = s; for (const q of K) { len += Math.hypot(q.x - a.x, q.z - a.z); a = q; }
    const jams = [0.22 + R() * 0.2]; if (R() < 0.6 || S.run.stats.winchSpeed < 1.2) jams.push(0.58 + R() * 0.24);
    this.drag.push({ s, path: K, len, done: 0, jams, v: 0, boost: 0, spark: 0 }); this._hookHome();
    S.audio.play('hook'); S.audio.play('winchjam', { rate: 1.3, vol: 0.5 }); S.engine.shake(0.25); S.floatP(L('绞盘启动！', 'Reel it in!'), 'gold', 1.1);
  }
  kick(s) {
    const S = this.S, P = S.player, d = this.drag.find((q) => q.s === s); if (!d || s.state !== 'jam') return; s.state = 'drag'; d.boost = 1.4; P.act('smash', 0.3); P.faceYaw = undefined;
    S.audio.play('kick'); S.engine.shake(0.35); S.hitStop(0.05); S.fx.emit('spark', _a.set(s.x, 0.4, s.z), 16, { speed: 4, up: 3 }); S.ui.floatAt(_a.set(s.x, 2.6, s.z), S.camera, L('走你！', 'There you go!'), 'gold', 1.1);
  }
  /** 断开一条钢索（装上车、装不下、被保安割断）：金像停在原地，要重新挂 */
  unhook(d) { const i = this.drag.indexOf(d); if (i < 0) return; this.drag.splice(i, 1); d.s.state = 'idle'; d.s.mesh.rotation.x = d.s.mesh.rotation.z = 0; d.s.mesh.position.y = 0; this._move(d.s, false); }
  _pull(d, dt) {
    const S = this.S, s = d.s, c = s.c;
    if (s.state === 'jam') { d.v = 0; s.mesh.rotation.z = Math.sin(S.t * 50) * 0.012; if ((d.spark -= dt) <= 0) { d.spark = 0.16; S.fx.emit('spark', _a.set(s.x, 0.15, s.z), 5, { speed: 3, up: 2.5 }); } return; }
    d.boost = Math.max(0, d.boost - dt); d.v = damp(d.v, 1.15 * S.run.stats.winchSpeed * (d.boost > 0 ? 1.9 : 1) * (1 + 0.3 * Math.sin(S.t * 7)), 4, dt);
    let step = d.v * dt; const q = d.path[0], dx = q.x - s.x, dz = q.z - s.z, l = Math.hypot(dx, dz);
    if (l > 1e-3) { step = Math.min(step, l); s.x += (dx / l) * step; s.z += (dz / l) * step; s.yaw = dampAngle(s.yaw, Math.atan2(dx, dz) + Math.PI, 1.2, dt); } d.done += step;
    c.x = s.x; c.z = s.z; s.mesh.position.set(s.x, Math.abs(Math.sin(S.t * 18)) * 0.02 * d.v, s.z); s.mesh.rotation.set(Math.sin(S.t * 13) * 0.012, s.yaw, Math.sin(S.t * 11) * 0.015);
    if ((d.spark -= dt) <= 0) { d.spark = 0.13; S.fx.emit('dust', _a.set(s.x, 0.1, s.z), 2, { speed: 1.2, up: 0.6 }); }
    S.guards.ram(s.x, s.z, 1.05, (dx / (l || 1)) * 2, (dz / (l || 1)) * 2, 2.5 * S.mult.get('ram'));
    if (d.jams.length && d.done / d.len > d.jams[0]) { d.jams.shift(); s.state = 'jam'; S.audio.play('winchjam'); S.engine.shake(0.2); S.hud?.alert('statue', L('绞盘卡住了，去踹一脚！', 'The winch is stuck. Go kick it!')); return; }
    if (l < 0.06) d.path.shift();
    if (!d.path.length || (d.path.length === 1 && Math.hypot(s.x - this.anchor.x, s.z - this.anchor.z) < 1.3)) this._loadStatue(d);
  }
  _loadStatue(d) {
    const S = this.S, s = d.s; this.unhook(d);
    const r = S.van.load(s.it, { from: s.mesh.position, h: { type: 'statue', mesh: s.mesh }, dur: 1.0, arc: 0.9, spin: 0, landed: () => { S.engine.shake(0.7); S.van.dipV += 2; S.audio.play('land', { rate: 0.7 }); } });
    if (!r) { S.refuse(); return; }
    s.state = 'loaded'; s.c.on = false; S.refreshPaths(); S.audio.play('total'); S.audio.play('rare'); S.floatV(L(`巨像到手！+${money(r.net,true)}`, `Got the statue! +${money(r.net,true)}`), 'gold', 1.5); S.fx.emit('confetti', _a.set(S.van.at.x, 1.8, S.van.at.rear + 0.5), 40, { speed: 5, up: 5 });
  }
  /** 接着往绳子里画一条折线。返回画到第几段 */
  _drawRope(pts, y0, y1, n) {
    const R = this.rope;
    for (let i = 0; i < pts.length - 1 && n < ROPES; i++) {
      const a = pts[i], b = pts[i + 1], ya = i === 0 ? y0 : 0.07, yb = i === pts.length - 2 ? y1 : 0.07; _a.set(a.x, ya, a.z); _b.set(b.x, yb, b.z).sub(_a); const l = _b.length(); if (l < 0.01) continue;
      _q.setFromUnitVectors(_u, _b.divideScalar(l)); R.setMatrixAt(n++, _m.compose(_a, _q, _s.set(1, l, 1)));
    }
    return n;
  }

  // ---------------------------------------------------------------- 每帧
  update(dt) {
    const S = this.S, P = S.player, h = P.held; let roll = h?.p ? Math.abs(h.v) / 4 : 0;
    for (const p of this.list) {
      if (p.loaded || p.held) continue; p.liftT = Math.max(0, p.liftT - dt * 4); const sp = Math.hypot(p.vx, p.vz); if (sp < 0.03 && !p.liftT) { if (sp) { p.vx = p.vz = 0; } this._move(p, false); continue; }
      const f = Math.max(0, 1 - (1.15 * S.mult.get('grip') * dt) / Math.max(sp, 0.01)); p.vx *= f; p.vz *= f; p.x += p.vx * dt; p.z += p.vz * dt; this._hitWall(p, null); this._hitGuards(p); this._place(p, dt); this._tryLoad(p, null); roll = Math.max(roll, sp / 4);
    }
    S.audio.loop('cartroll', clamp(roll, 0, 1), { rate: 0.8 + roll * 0.4 });
    if (!this.has) return; let n = 0, vol = 0, rate = 0.6, spin = 0; const pts = (this._pts ||= []);
    if (h?.kind === 'hook') { this._trace(h); P.hands(_a); this.hook.position.copy(_a); pts.length = 0; pts.push(...h.path, { x: _a.x, z: _a.z }); n = this._drawRope(pts, 0.5, _a.y + 0.1, n); spin += P.speed * 3; }
    for (const d of this.drag.slice()) {
      this._pull(d, dt); if (!this.drag.includes(d)) continue; if (d.s.state === 'jam') vol = Math.max(vol, 0.12); else { vol = 0.75; rate = Math.max(rate, 0.8 + d.v * 0.15); }
      pts.length = 0; pts.push({ x: d.s.x, z: d.s.z }, ...d.path); n = this._drawRope(pts, 0.75, 0.5, n); if (h?.kind !== 'hook') this.hook.position.set(d.s.x, 0.7, d.s.z); spin -= d.v * 4;
    }
    if (!this.drag.length && h?.kind !== 'hook' && this.rope.count) this._hookHome();
    this.rope.count = n; this.rope.instanceMatrix.needsUpdate = true; this.drum.rotation.x += spin * dt; S.audio.loop('winch', vol, { rate });
  }
}
