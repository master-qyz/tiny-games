// 开锁转盘（保管箱）与破柜（玻璃展柜：按住切 / 点按砸）。插件要直接开：force 开一个箱子，smashNear 砸一圈柜子
import * as THREE from 'three';
import { L } from '../i18n.js';
import { LOOT } from '../data/loot.js';
import { HAZARD, LOCK } from '../data/tune.js';
import { clamp, wrapAngle, money } from '../core/util.js';
import { TIER } from './level.js';

const _a = new THREE.Vector3(), _b = new THREE.Vector3();
const RARE = { bond: ['info', 6, 0.95], watch: ['good', 10, 1.05], ledger: ['gold', 16, 1.2], diamond: ['gold', 30, 1.45] }, PLAIN = ['good', 12, 1.05]; // 亮相：[飘字颜色, 几颗星, 字多大]
export const TAP = 0.25;

export class Crack {
  constructor(S) {
    this.S = S; this.lock = null; this.cutting = false; this.pending = []; this.hovers = []; this.boxes = S.level.boxes;
    const I = S.interact, P = () => S.player, st = S.run.stats;
    for (const b of this.boxes) I.add({
      x: b.x, z: b.z, y: b.safe ? 1.7 : 2.45, r: 1.35, kind: 'box', mode: 'tap', ic: 'pick', touch: L('开锁', 'Pick'), wall: b.wall, b,
      ready: (t) => { if (b.done) { t.gone = true; return 0; } if (b.claim) return 0; if (P().held) return I.busy(t, 0); t.busy = false; t.verb = b.safe ? L('撬小保险柜', 'Pick the safe') : L('撬保管箱', 'Pick the box'); t.sub = L(`${this._pins()} 道锁`, `${this._pins()} pin${this._pins() > 1 ? 's' : ''}`); t.val = 0; t.q = L('？', '?'); return 1; },
      down: () => this.start(b),
    });
    for (const c of S.level.cases) I.add({
      x: c.x, z: c.z, y: 1.95, r: 1.5, kind: 'case', mode: 'dual', ic: 'cutter', touch: L('切/砸', 'Cut/Smash'), c,
      ready: (t) => {
        if (c.done) { t.gone = true; return 0; } if (P().held) { t.mode = 'hold'; return I.busy(t, S.level.val('jewel')); } t.busy = false; t.val = S.level.val('jewel');
        if (!P().canStow('jewel')) { t.verb = L('背包满了', 'Bag full'); t.sub = L('送回车上', 'Take it to the van'); t.mode = 'hold'; return 2; }
        const sec = Math.max(1, Math.round(HAZARD.smash * st.noise)); t.mode = 'dual'; t.verb = L(`切割 ${st.cutTime.toFixed(1)} 秒`, `Cut it, ${st.cutTime.toFixed(1)}s`); t.tap = S.alarm ? L('直接砸！', 'Just smash it!') : L(`砸碎 -${sec} 秒`, `Smash it -${sec}s`); t.sub = ''; t.prog = c.prog; return 1;
      },
      hold: (t, dt, held) => { if (held >= TAP) this._cut(c, t, dt); },
      up: (t, held) => { if (held < TAP && !c.done) this._smash(c); },
    });
  }
  _pins() { return Math.max(1, this.S.run.stats.lockPins); }

  // ---------------------------------------------------------------- 开锁
  start(b) {
    const S = this.S, P = S.player, R = S.rng, pins = this._pins();
    this.lock = { b, pins, pin: 0, ang: R() * 6.28, dir: R() < 0.5 ? 1 : -1, perfect: 0, pause: 0.15, t: 0, neutral: false, shake: 0, flash: 0, hit: 0 };
    this._zone(); P.busy = { lock: true, stay: true, yaw: b.yaw + Math.PI, action: 'pick', cancel: () => { this.lock = null; S.hud?.lock(null); } }; // stay：被巡逻看见时不打断，自己决定撬完还是跑
    P.vx = P.vz = 0; S.audio.play('lockspin', { vol: 0.6 });
  }
  _zone() {
    const k = this.lock, S = this.S, hard = S.run.rank;
    k.speed = (LOCK.speed + k.pin * LOCK.pin + hard * LOCK.rank) * (k.perfect ? 1.03 : 1);
    k.w = clamp((LOCK.zone - k.pin * LOCK.zonePin - hard * LOCK.zoneRank) * S.run.stats.lockZone * S.mult.get('act') * S.mult.get('lock'), 0.4, 2.4); k.core = k.w * 0.3; // 手快 = 亮区更宽
    k.c = wrapAngle(k.ang + k.dir * (1.7 + S.rng() * 2.6));
  }
  _updateLock(dt) {
    const S = this.S, k = this.lock, inp = S.input, P = S.player; k.t += dt; k.shake = Math.max(0, k.shake - dt * 4); k.flash = Math.max(0, k.flash - dt * 3.5); k.hit = Math.max(0, k.hit - dt * 4);
    const m = Math.hypot(inp.move.x, inp.move.y); if (m < 0.2) k.neutral = true;
    if ((m > 0.5 && (k.neutral || k.t > 0.5)) || inp.btn('throw').pressed) { S.cancelBusy(); return; }
    if (k.pause > 0) { k.pause -= dt; S.hud?.lock(k); return; }
    const a0 = k.ang; k.ang = wrapAngle(k.ang + k.dir * k.speed * dt);
    if (Math.floor((a0 + Math.PI) / 0.52) !== Math.floor((k.ang + Math.PI) / 0.52)) S.audio.play('lockspin', { vol: 0.22, rate: 0.9 + k.pin * 0.15 });
    if (inp.btn('action').pressed) {
      const d = Math.abs(wrapAngle(k.ang - k.c));
      if (d <= k.w / 2 + 0.03) {
        const core = d <= k.core / 2 + 0.02; if (core) k.perfect++; k.pin++; k.hit = 1; k.core0 = core;
        S.audio.play('lockhit', { rate: 1 + k.pin * 0.16 }); if (core) S.audio.play('hover', { rate: 1.6 });
        if (k.pin >= k.pins) return this._open(k);
        k.dir *= -1; k.pause = 0.16; this._zone();
      } else {
        k.shake = 1; k.flash = 1; k.perfect = -9; k.pause = 0.28; S.audio.play('lockfail'); S.engine.shake(0.12);
        S.noise(LOCK.slip, L('撬滑了', 'Slipped'), _a.set(k.b.x, 2.2, k.b.z), 'slip'); k.dir *= -1; this._zone();
      }
    }
    P.scared = S.guards.near(P.pos.x, P.pos.z, 5) ? 0.3 : 0; S.hud?.lock(k);
  }
  _open(k) {
    const S = this.S, b = k.b; this.lock = null; S.player.busy = null; S.hud?.lock(null, true);
    const perfect = k.perfect >= k.pins, t = TIER.indexOf(b.type); if (perfect && t >= 0 && t < TIER.length - 1) b.type = TIER[t + 1];
    this.reveal(b, (it, h, from) => this._mine(b, it, h, from), { perfect });
  }
  /** 开出来的归我：进背包，装不下掉在跟前 */
  _mine(b, it, h, from) {
    const S = this.S, P = S.player;
    if (P.held?.receive?.(it, h, from)) return;
    if (P.canStow(it)) { P.stow(it); S.items.launch(h, from, (o) => P.back(o), { dur: 0.4, arc: 0.5, s0: 1.7, s1: 0.8, done: (q) => { S.items.kill(q); P.bagPop = 1; S.audio.play('pickup', { vol: 0.6 }); } }); }
    else { S.items.drop(it, from.x, from.y, from.z, Math.sin(b.yaw) * 2, 2, Math.cos(b.yaw) * 2, { h, hold: 0.8 }); S.floatP(L('背包满了，掉在地上', 'Bag full. It fell on the floor'), 'info', 0.8); }
    S.take.got(it);
  }
  /** 不用撬，直接开一个箱子。how：'hand' 完好的 | 'smash' 砸出来的 */
  force(b, { how = 'hand' } = {}) { if (b.done) return false; if (this.lock?.b === b) this.S.cancelBusy(); this.reveal(b, (it, h, from) => this._mine(b, it, h, from), { how, quiet: true }); return true; }
  /**
   * 门弹开、战利品跃出并亮相，然后交给 give(货, 模型, 位置)。门开的那一刻就算离开原位、锁价。
   * o：{ perfect, quiet 不抢镜, by, how }
   */
  reveal(b, give, { perfect = false, quiet = false, by = 'me', how = 'hand', pop = false } = {}) {
    const S = this.S; if (b.fake) { S.level.openBox(b); S.run.boxes++; S.audio.play('lockopen', { vol: 0.6 }); S.bus.emit('box', { b, by, perfect }); return; } // 假箱子：不出货，弹什么出来由插件管
    const t = b.type, [kind, n, size] = RARE[t] || PLAIN, it = S.take.make(t, { ...b.src, how }, by), h = S.items.make(t, pop ? { lite: true } : undefined), gem = t === 'diamond'; S.level.openBox(b); S.run.boxes++;
    S.light.pop(b.x - Math.sin(b.yaw) * 0.12, b.y + 0.1, b.z - Math.cos(b.yaw) * 0.12, b.yaw, quiet ? 0.5 : 1.7, gem ? '#8fd8ff' : '#ffb84a', quiet ? 0.7 : 1.2); // 箱门一弹开，里面的光泼到地上
    _a.set(b.x, b.y, b.z); _b.set(b.x + Math.sin(b.yaw) * 0.35, 2.1, b.z + Math.cos(b.yaw) * 0.35);
    if (pop) { give(it, h, _a); S.bus.emit('box', { b, by, perfect }); return; } // 锤击的飞行由锤子接手，走过才算拿到
    const top = _b.clone();
    S.items.launch(h, _a, top, { dur: 0.26, arc: 0.35, s1: 1.7, done: (q) => this.hovers.push({ h: q, it, p: top, t: 0, dur: quiet ? 0.15 : 0.28 + Math.max(0, TIER.indexOf(t)) * 0.13, give }) });
    S.audio.play('lockopen', { vol: quiet ? 0.4 : 1 }); if (t === 'ledger' || gem) S.audio.play('rare', { rate: gem ? 1.12 : 0.95, vol: quiet ? 0.4 : 1 });
    if (!quiet) { S.fx.emit('star', top, n, { speed: 2 + n * 0.08, up: 2 + n * 0.05, color: gem ? '#bfefff' : undefined }); if (gem) { S.engine.shake(0.2); S.hitStop(0.08); } }
    S.ui.floatAt(_b.setY(2.9), S.camera, `${perfect ? L('完美！', 'Perfect! ') : ''}${LOOT[t].name} ${money(S.take.worth(it),true)}`, kind, quiet ? 0.8 : size); S.bus.emit('box', { b, by, perfect });
  }

  // ---------------------------------------------------------------- 破柜
  _cut(c, t, dt) {
    const S = this.S, P = S.player; this.cutting = true; P.slow = 0; P.act('cut', 0.12); P.faceYaw = Math.atan2(c.x - P.pos.x, c.z - P.pos.z);
    c.prog = Math.min(1, c.prog + (dt * S.mult.get('act')) / S.run.stats.cutTime); t.prog = c.prog; c.obj.userData.cut?.(c.prog);
    if ((this.sp = (this.sp || 0) - dt) <= 0) { this.sp = 0.09; const a = c.prog * 6.28; S.fx.emit('spark', _a.set(c.x + Math.cos(a) * 0.3, c.top.y + 0.55, c.z + Math.sin(a) * 0.3), 2, { speed: 1.2, up: 1.2 }); }
    if (c.prog >= 1) { const g = c.obj.userData.glass; if (g) g.visible = false; S.audio.play('cut'); S.floatP(L('悄无声息', 'Not a sound'), 'good', 0.9); this._grab(c, 0.05, 'hand'); }
  }
  _smash(c) {
    const S = this.S, P = S.player; if (this.pending.some((p) => p.c === c)) return; P.act('smash', 0.34); P.faceYaw = Math.atan2(c.x - P.pos.x, c.z - P.pos.z);
    this.pending.push({ c, t: 0.13 });
  }
  /** 一片玻璃真的碎掉。出多大声由动手的人说 */
  _shatter(c, how, pop) {
    const S = this.S; if (c.done) return false; c.obj.userData.shatter?.(); S.audio.play('smash'); S.audio.play('glass'); S.engine.shake(0.45); S.hitStop(0.06); S.fx.emit('glass', _a.set(c.x, c.top.y + 0.4, c.z), 34, { speed: 5, up: 4 }); // 粒子
    S.run.smashed++; this._grab(c, 0.08, how, pop); return true;
  }
  /** (x, z) 周围 r 米的柜子全砸开，返回几个。smash 事件这里发，声音、扣钟归叫的人 */
  smashNear(x, z, r, { how = 'smash' } = {}) { let n = 0; for (const c of this.S.level.cases) if (!c.done && Math.hypot(c.x - x, c.z - z) <= r && this._shatter(c, how)) n++; if (n) this.S.bus.emit('smash', { kind: 'case', n, how }); return n; }
  _grab(c, delay, how, pop) {
    const S = this.S, P = S.player, it = S.take.make('jewel', { ...c.src, how }); c.done = true; P.faceYaw = undefined; const near = Math.hypot(c.x - P.pos.x, c.z - P.pos.z) < 4;
    if (pop) { pop(it, c.h, c.top); return; }
    if (how!=='hand' && S.api?.kit?.catchBurst?.(c.top,it,c.h) || P.held?.receive?.(it, c.h, c.top)) return;
    if (near && P.stow(it)) S.items.launch(c.h, c.top, (o) => P.back(o), { dur: 0.42, arc: 0.8, s1: 0.8, delay, done: (q) => { S.items.kill(q); P.bagPop = 1; } });
    else S.items.drop(it, c.top.x, c.top.y, c.top.z, 0, 2, 1.5, { h: c.h });
    S.audio.play('pickup'); S.fx.emit('star', c.top, 10, { speed: 2, up: 2.4, color: '#ff8fa0' }); S.ui.floatAt(_a.set(c.x, 2.3, c.z), S.camera, `${LOOT.jewel.name} ${money(S.take.worth(it),true)}`, 'gold', 1.05); S.take.got(it);
  }

  update(dt) {
    const S = this.S;
    if (this.lock) this._updateLock(dt);
    S.audio.loop('cutting', this.cutting ? 0.6 : 0); if (!this.cutting && this._wasCut) S.player.faceYaw = undefined; this._wasCut = this.cutting; this.cutting = false;
    for (let i = this.pending.length - 1; i >= 0; i--) { const p = this.pending[i]; if ((p.t -= dt) > 0) continue; this.pending.splice(i, 1); const { c } = p; if (this._shatter(c, 'hand')) { S.noise(HAZARD.smash, L('砸碎玻璃', 'Smashed the glass'), _a.set(c.x, 2, c.z), 'glass'); S.bus.emit('smash', { kind: 'case', n: 1, how: 'hand' }); } }
    for (let i = this.hovers.length - 1; i >= 0; i--) { const h = this.hovers[i]; h.t += dt; S.items.place(h.h, h.p.x, h.p.y + Math.sin(h.t * 7) * 0.05, h.p.z, h.t * 6, 0.25, 0, 1.7); if (h.t > h.dur) { this.hovers.splice(i, 1); h.give(h.it, h.h, h.p); } }
  }
}
