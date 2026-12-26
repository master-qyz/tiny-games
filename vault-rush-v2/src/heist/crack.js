// 开锁转盘（保管箱）与破柜（玻璃展柜：按住切 / 点按砸）
import * as THREE from 'three';
import { LOOT } from '../data/config.js';
import { clamp, wrapAngle, money } from '../core/util.js';
import { TIER } from './level.js';

const _a = new THREE.Vector3(), _b = new THREE.Vector3();
const RARE = { bond: ['info', 6, 0.95], watch: ['good', 10, 1.05], ledger: ['gold', 16, 1.2], diamond: ['gold', 30, 1.45] };
export const TAP = 0.25;

export class Crack {
  constructor(S) {
    this.S = S; this.lock = null; this.cutting = false; this.pending = null;
    const I = S.interact, P = () => S.player;
    for (const b of S.level.boxes) I.add({
      x: b.x, z: b.z, y: b.safe ? 1.7 : 2.45, r: 1.35, kind: 'box', mode: 'tap', touch: '开锁', b,
      ready: (t) => { if (b.done) { t.gone = true; return 0; } if (b.claim) return 0; if (P().held) return I.busy(t, 0); t.busy = false; t.verb = b.safe ? '撬小保险柜' : '撬保管箱'; t.sub = `${S.run.stats.lockPins} 道锁`; t.val = 0; t.q = '？'; return 1; },
      down: () => this.start(b),
    });
    for (const c of S.level.cases) I.add({
      x: c.x, z: c.z, y: 1.95, r: 1.5, kind: 'jewel', mode: 'dual', touch: '切/砸', c,
      ready: (t) => {
        if (c.done) { t.gone = true; return 0; } if (P().held) { t.mode = 'hold'; return I.busy(t, S.level.val('jewel')); } t.busy = false; t.val = S.level.val('jewel');
        if (!P().canStow('jewel')) { t.verb = '背包满了'; t.sub = '送回车上'; t.mode = 'hold'; return 2; }
        t.mode = 'dual'; t.verb = `切割 ${S.run.stats.cutTime.toFixed(1)} 秒`; t.alt = S.alarm ? '直接砸！' : `砸碎 -${Math.max(1, Math.round(6 * S.run.stats.noise))} 秒`; t.sub = ''; t.prog = c.prog; return 1;
      },
      hold: (t, dt, held) => { if (held >= TAP) this._cut(c, t, dt); },
      up: (t, held) => { if (held < TAP && !c.done) this._smash(c); },
    });
  }

  // ---------------------------------------------------------------- 开锁
  start(b) {
    const S = this.S, st = S.run.stats, P = S.player;
    const pins = Math.max(1, st.lockPins);
    this.lock = { b, pins, pin: 0, ang: Math.random() * 6.28, dir: Math.random() < 0.5 ? 1 : -1, perfect: 0, pause: 0.15, t: 0, neutral: false, shake: 0, flash: 0, hit: 0 };
    this._zone(); P.busy = { lock: true, yaw: b.yaw + Math.PI, action: 'pick', cancel: () => { this.lock = null; S.hud?.lock(null); } };
    P.vx = P.vz = 0; S.audio.play('lockspin', { vol: 0.6 });
  }
  _zone() {
    const k = this.lock, S = this.S, hard = S.run.bankId;
    k.speed = (2.5 + k.pin * 0.75 + hard * 0.12) * (k.perfect ? 1.03 : 1);
    k.w = clamp((0.98 - k.pin * 0.13 - hard * 0.03) * S.run.stats.lockZone, 0.4, 2.4); k.core = k.w * 0.3;
    k.c = wrapAngle(k.ang + k.dir * (1.7 + Math.random() * 2.6));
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
        S.noise(2, '撬滑了', _a.set(k.b.x, 2.2, k.b.z)); k.dir *= -1; this._zone();
      }
    }
    P.scared = S.guards.near(P.pos.x, P.pos.z, 5) ? 0.3 : 0; S.hud?.lock(k);
  }
  _open(k) {
    const S = this.S, P = S.player, b = k.b; this.lock = null; P.busy = null; S.hud?.lock(null, true);
    const perfect = k.perfect >= k.pins; if (perfect && b.type !== 'diamond') { const t = TIER.indexOf(b.type); b.type = TIER[t + 1]; }
    this.reveal(b, (h, from) => {
      const it = { type: b.type, q: 1 };
      if (P.canStow(b.type)) { P.stow(it); S.items.launch(h, from, (o) => P.back(o), { dur: 0.4, arc: 0.5, s0: 1.7, s1: 0.8, done: (q) => { S.items.kill(q); P.bagPop = 1; S.audio.play('pickup', { vol: 0.6 }); } }); }
      else { S.items.drop(it, from.x, from.y, from.z, Math.sin(b.yaw) * 2, 2, Math.cos(b.yaw) * 2, { h, hold: 0.8 }); S.floatP('背包满了，掉在地上', 'info', 0.8); }
      S.onTake?.('box');
    }, perfect);
  }
  /** 门弹开、战利品跃出并亮相，然后交给 give(handle, 位置) */
  reveal(b, give, perfect = false, quiet = false) {
    const S = this.S, t = b.type, [kind, n, size] = RARE[t], h = S.items.make(t); S.level.openBox(b); S.run.boxes++;
    S.light.pop(b.x - Math.sin(b.yaw) * 0.12, b.y + 0.1, b.z - Math.cos(b.yaw) * 0.12, b.yaw, quiet ? 0.5 : 1.7, t === 'diamond' ? '#8fd8ff' : '#ffb84a', quiet ? 0.7 : 1.2); // 箱门一弹开，里面的光泼到地上
    _a.set(b.x, b.y, b.z); _b.set(b.x + Math.sin(b.yaw) * 0.35, 2.1, b.z + Math.cos(b.yaw) * 0.35);
    const top = _b.clone();
    S.items.launch(h, _a, top, { dur: 0.26, arc: 0.35, s1: 1.7, done: (q) => { this.hover = { h: q, p: top, t: 0, dur: quiet ? 0.15 : 0.28 + TIER.indexOf(t) * 0.13, give, y: b.yaw }; (this.hovers ||= []).push(this.hover); } });
    S.audio.play('lockopen', { vol: quiet ? 0.4 : 1 }); if (t === 'ledger' || t === 'diamond') S.audio.play('rare', { rate: t === 'diamond' ? 1.12 : 0.95, vol: quiet ? 0.4 : 1 });
    if (!quiet) { S.fx.emit('star', top, n, { speed: 2 + n * 0.08, up: 2 + n * 0.05, color: t === 'diamond' ? '#bfefff' : undefined }); if (t === 'diamond') { S.engine.shake(0.2); S.hitStop(0.08); } }
    S.ui.floatAt(_b.setY(2.9), S.camera, `${perfect ? '完美！' : ''}${LOOT[t].name} ${money(S.level.val(t))}`, kind, quiet ? 0.8 : size);
  }

  // ---------------------------------------------------------------- 破柜
  _cut(c, t, dt) {
    const S = this.S, P = S.player; this.cutting = true; P.slow = 0; P.act('cut', 0.12); P.faceYaw = Math.atan2(c.x - P.pos.x, c.z - P.pos.z);
    c.prog = Math.min(1, c.prog + dt / S.run.stats.cutTime); t.prog = c.prog; c.obj.userData.cut?.(c.prog);
    if ((this.sp = (this.sp || 0) - dt) <= 0) { this.sp = 0.09; const a = c.prog * 6.28; S.fx.emit('spark', _a.set(c.x + Math.cos(a) * 0.3, c.top.y + 0.55, c.z + Math.sin(a) * 0.3), 2, { speed: 1.2, up: 1.2 }); }
    if (c.prog >= 1) { const g = c.obj.userData.glass; if (g) g.visible = false; S.audio.play('cut'); S.floatP('悄无声息', 'good', 0.9); this._grab(c, 0.05); }
  }
  _smash(c) {
    const S = this.S, P = S.player; if (this.pending) return; P.act('smash', 0.34); P.faceYaw = Math.atan2(c.x - P.pos.x, c.z - P.pos.z);
    this.pending = { c, t: 0.13 };
  }
  _grab(c, delay) {
    const S = this.S, P = S.player; c.done = true; P.faceYaw = undefined;
    if (P.stow({ type: 'jewel', q: 1 })) S.items.launch(c.h, c.top, (o) => P.back(o), { dur: 0.42, arc: 0.8, s1: 0.8, delay, done: (q) => { S.items.kill(q); P.bagPop = 1; } });
    else S.items.drop({ type: 'jewel', q: 1 }, c.top.x, c.top.y, c.top.z, 0, 2, 1.5, { h: c.h });
    S.audio.play('pickup'); S.fx.emit('star', c.top, 10, { speed: 2, up: 2.4, color: '#ff8fa0' }); S.floatP(`珠宝 ${money(S.level.val('jewel'))}`, 'gold', 1.05); S.onTake?.('jewel');
  }

  update(dt) {
    const S = this.S;
    if (this.lock) this._updateLock(dt);
    S.audio.loop('cutting', this.cutting ? 0.6 : 0); if (!this.cutting && this._wasCut) S.player.faceYaw = undefined; this._wasCut = this.cutting; this.cutting = false;
    if (this.pending && (this.pending.t -= dt) <= 0) {
      const { c } = this.pending; this.pending = null;
      if (!c.done) { c.obj.userData.shatter?.(); S.audio.play('smash'); S.audio.play('glass'); S.engine.shake(0.45); S.hitStop(0.06); S.fx.emit('glass', _a.set(c.x, c.top.y + 0.4, c.z), 34, { speed: 5, up: 4 }); this._grab(c, 0.08); S.noise(6, '砸碎玻璃', _a.set(c.x, 2, c.z)); }
    }
    if (this.hovers) for (let i = this.hovers.length - 1; i >= 0; i--) { const h = this.hovers[i]; h.t += dt; S.items.place(h.h, h.p.x, h.p.y + Math.sin(h.t * 7) * 0.05, h.p.z, h.t * 6, 0.25, 0, 1.7); if (h.t > h.dur) { this.hovers.splice(i, 1); h.give(h.h, h.p); } }
  }
}
