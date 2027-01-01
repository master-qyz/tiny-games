// 徒手搬法：扫钞 / 叠金（弹簧摆金塔）/ 扛袋 / 护送（完好度），以及卸货与散落。抛出去的那一下在 toss.js
// 手里的：{ kind:'stack', bars:[{ h, it, j, pop }], pend 几根还在半空, air 就是那几根, top? } 　{ kind:'sack', h:[{ h, it }] } 　{ kind:'art'|'relic', item, mesh }。top = 塔顶捆着的 { item, h }
import * as THREE from 'three';
import { L } from '../i18n.js';
import { keyedText } from '../core/keys.js';
import { LOOT } from '../data/loot.js';
import { FEEL, HAZARD, KIT, SPILL } from '../data/tune.js';
import { clamp, money } from '../core/util.js';
import { SMALL, FRONT } from './items.js';
import { lower, slotsOf } from './take.js';
import { canSpill, impact, spill } from './spill.js';
import { Toss } from './toss.js';

const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _tc = new THREE.Color();
const BAR = 0.13, HOLD = 0.25, DUMP = 0.7; // 一根金条多高；抛键按多久才算“按住”；空手按多久倒空背包
const NOKEY = { pressed: false, down: false, released: false };
const stack = () => ({ kind: 'stack', bars: [], air: [], pend: 0, top: null, tx: 0, tz: 0, vx: 0, vz: 0, creak: 0, danger: 0, live: false });
const ART = new Set(['art', 'relic']);
const tone = (k, t) => { const p = 0.75 + 0.25 * Math.sin(t * 22); return '#' + _tc.setRGB(1, 1 - k * 0.62 * p, 1 - k * 0.75 * p).getHexString(); };
/** 提示小字：大于一格的都写占几格 */
export const takes = (it) => { const n = typeof it === 'string' ? LOOT[it].slots : slotsOf(it); return n > 1 ? L(`占 ${+n.toFixed(1)} 格`, `Takes ${+n.toFixed(1)}`) : ''; };
const join = (...a) => a.filter(Boolean).join(' · ');

export class Carry {
  constructor(S) {
    this.S = S; this.acc = 0; this.combo = 0; this.comboT = 0; this.streak = 0; this.unT = 0; this.unRate = 0.1; this.zoneFull = false; this.cashFloat = 0; this.cashT = 0; this.keyT = 0; this.asked = 0;
    this.gain = 0; this.debt = 0; this.lastC = -9; this.lastG = -9; this._r = [];
    this.toss = new Toss(S); this.sack = { range: S.run.stats.throwRange, take: () => this._offShoulder() };
    this._targets();
  }

  // ---------------------------------------------------------------- 目标
  _targets() {
    const S = this.S, I = S.interact, V = S.level, P = () => S.player, own = (i) => i.k || i.v != null; // own：锁过价的、自己带着价的（吞金港箱子里的），按它自己的价说
    // 手里占着：给一条灰色提示，而不是装作没看见
    const busy = (t, v) => {
      const h = P().held; if (h.drive) return 0; t.busy = true; t.val = v; t.verb = L('手里占着', 'Paws full');
      t.sub = h.kind === 'sack' ? L('先把钱袋送上车，或抛出去', 'Load the sack or toss it first') : h.kind === 'hook' ? L('先把钢索挂到金像上', 'Hook the statue first') : keyedText(L('先送上车，或按 {throw} 放下', 'Load it, or press {throw} to drop it')); return 2;
    };
    I.busy = busy;
    // 按下的一瞬间就给第一件；但连点不会比按住更快
    const prime = (last, rate) => { this.acc = clamp((S.t - last) * rate, 0, 1); }, off = () => { this.acc = 0; };
    const gold = (t, h) => { t.busy = false; t.val = V.val('gold'); if (h && h.bars.length + h.pend >= P().st.stackMax) { t.verb = L('抱不下了', "Can't hold more"); t.sub = L('送回车上', 'Take it to the van'); return 2; } return 1; };
    for (const sh of V.shelves) {
      const cx = Math.cos(sh.yaw), sx = Math.sin(sh.yaw), half = sh.half ?? 0.8;
      const mid = sh.kind === 'till' ? 0.35 : 0, nx = sh.x - sx * mid, nz = sh.z - cx * mid; // 钱箱摆在柜台正中，柜里柜外一样好够
      const near = (px, pz) => { const dx = px - nx, dz = pz - nz, u = clamp(dx * cx - dz * sx, -half, half); return Math.hypot(dx - u * cx, dz + u * sx); };
      if (sh.type === 'cash') I.add({
        x: sh.x, z: sh.z, y: 2.15, r: 1.45, near, auto: true, kind: sh.src.kind, sh, ic: 'bag', touch: L('扫钞', 'Scoop'),
        ready: (t) => {
          if (!sh.n) { t.gone = true; return 0; } if (P().held && !P().held.pack) return busy(t, V.val('cash')); t.busy = false;
          t.val = V.val('cash'); if (!P().room('cash')) { t.verb = L('背包满了', 'Bag full'); t.sub = L('送回车上', 'Take it to the van'); return 2; }
          t.verb = L('扫进背包', 'Scoop it up'); t.sub = L(`还剩 ${sh.n} 捆`, `${sh.n} left`); return 1;
        },
        down: () => prime(this.lastC, P().st.grabRate), hold: (t, dt) => this._scoop(sh, dt), up: off,
      });
      else I.add({
        x: sh.x, z: sh.z, y: 1.5, r: 1.5, near, auto: true, kind: 'gold', sh, ic: 'stack', touch: L('叠金', 'Stack'),
        ready: (t) => {
          if (!sh.n) { t.gone = true; return 0; } const h = P().held; if (h && h.kind !== 'stack') return busy(t, V.val('gold'));
          const rd = gold(t, h); if (rd === 1) { t.verb = L('叠到怀里', 'Stack it'); t.sub = `${h ? h.bars.length : 0}/${P().st.stackMax}`; } return rd;
        },
        down: () => prime(this.lastG, P().st.stackRate), hold: (t, dt) => this._stackFrom(dt, () => { const i = --sh.n; return { h: sh.h[i], it: S.take.make('gold', sh.src), from: _a.copy(sh.slots[i]) }; }, () => sh.n > 0), up: off,
      });
    }
    // 地上的金条 / 钱袋 / 画：一个动态目标跟着最近的那件走
    const loose = (kind, r, y, test, o) => I.add({
      x: 0, z: 0, y, r, kind, loose: true, ...o,
      near: function (px, pz) { const l = S.items.nearest(px, pz, r, test); this.L = l; if (!l) return 99; this.x = l.x; this.z = l.z; return Math.hypot(l.x - px, l.z - pz); },
    });
    loose('gold', 1.25, 0.9, (l) => l.type === 'gold', {
      auto: true, ic: 'stack', touch: L('叠金', 'Stack'),
      ready: (t) => { const h = P().held; if (!t.L) return 0; if (h && h.kind !== 'stack') return busy(t, V.val('gold')); const rd = gold(t, h); t.val = S.take.worth(t.L.item); if (rd === 1) { t.verb = L('捡起金条', 'Pick it up'); t.sub = ''; } return rd; },
      down: () => prime(this.lastG, P().st.stackRate), hold: (t, dt) => this._stackFrom(dt, () => { const l = t.L; S.items.remove(l, true); t.L = S.items.nearest(P().pos.x, P().pos.z, 1.4, (q) => q.type === 'gold'); return { h: l.h, it: S.take.lock(l.item), from: _a.set(l.x, l.y, l.z) }; }, () => !!t.L && !t.L.gone), up: off,
    });
    loose('sack', 1.3, 1.2, (l) => l.type === 'coin', {
      mode: 'tap', ic: 'toss', touch: L('扛起', 'Lift'),
      ready: (t) => { const h = P().held; if (!t.L) return 0; const v = own(t.L.item) ? S.take.worth(t.L.item) : V.val('coin'); if (h && h.kind !== 'sack') return busy(t, v); if (h && (h.h.length >= P().st.sackMax || this.toss.on)) return 0; t.busy = false; t.val = v; t.verb = h ? L('再扛一袋', 'One more sack') : L('扛起钱袋', 'Shoulder the sack'); t.sub = ''; return 1; },
      down: (t) => { if (t.L && !t.L.gone) this._liftSack(t.L); },
    });
    /** 按住才抱得起来的：默认几秒先填好，插件在 lift 里改 */
    const lift = (sec, done) => ({ down: (t) => { t.prog = 0; }, up: (t) => { t.prog = 0; }, hold: (t, dt) => { t.sec = sec; S.mods.call('lift', t); t.prog = (t.prog || 0) + (dt * P().st.holdRate * S.mult.get('act')) / t.sec; P().act('grab', 0.1); if (t.prog >= 1) { t.prog = 0; done(t); } } });
    const care = () => L('抱着别跑别撞', "Don't run. Don't bump."), jack = S.run.place.trophy.name.replace(/^The /, 'the '); // 英文名放在句子中间，冠词小写
    loose('art', 1.4, 1.3, (l) => LOOT[l.type].carry === 'art', {
      mode: 'hold', ic: 'fragile', touch: L('抱起', 'Hug'),
      ready: (t) => { if (!t.L) return 0; const i = t.L.item, D = LOOT[i.type], v = D.free ? 0 : own(i) ? S.take.worth(i) : Math.round(V.val(i.type) * i.q); if (P().held) return busy(t, v); t.busy = false; t.val = v; t.verb = i.type === 'trophy' ? L(`抱起「${jack}」`, `Pick up ${jack}`) : L(`抱起${D.name}`, `Pick up the ${lower(D.name)}`); t.sub = D.free ? '' : join(L(`完好 ${Math.round(i.q * 100)}%`, `${Math.round(i.q * 100)}% intact`), takes(i)); return 1; },
      ...lift(FEEL.art, (t) => { const l = t.L; S.items.remove(l, true); this.hug(S.take.lock(l.item), l.h.mesh); }),
    });
    for (const a of V.arts) I.add({
      x: a.x, z: a.z, y: 2.3, r: 1.45, kind: 'art', ic: 'fragile', touch: L('取画', 'Take'), art: a,
      near: (px, pz) => { const dx = px - a.x, dz = pz - a.z; return dx * Math.sin(a.yaw) + dz * Math.cos(a.yaw) < -0.5 ? 99 : Math.hypot(dx, dz); }, // 挂在展墙上的，不能从背面隔墙摘
      ready: (t) => { if (a.taken) { t.gone = true; return 0; } if (P().held) return busy(t, V.val('painting')); t.busy = false; t.val = V.val('painting'); t.verb = L('取下名画', 'Take the painting'); t.sub = join(takes('painting'), care()); return 1; },
      ...lift(FEEL.painting, () => { a.taken = true; this.hug(S.take.make('painting', a.src), a.mesh); }),
    });
    V.nooks?.targets(I, busy); // 零碎点位：抽屉、饼干盒、存钱猪……写在 nook.js
    const T = V.trophy;
    if (T) I.add({
      x: T.x, z: T.z, y: 2.3, r: 1.75, pri: 0.3, kind: 'trophy', ic: 'tab_trophy', touch: L('取宝', 'Take'), trophy: T,
      ready: (t) => { if (T.taken) { t.gone = true; return 0; } if (P().held) return busy(t, V.val('trophy')); t.busy = false; t.val = V.val('trophy'); t.verb = L(`抱起「${jack}」`, `Take ${jack}`); t.sub = join(takes('trophy'), care()); return 1; },
      ...lift(FEEL.trophy, () => { T.taken = true; this.hug(S.take.make('trophy', T.src), T.mesh); S.fx.emit('star', T.top, 18, { speed: 3, up: 3 }); }), // 不弹横幅、不扣钟：拿了会怎样，听 took 的人说了算
    });
  }

  // ---------------------------------------------------------------- 扫钞
  _scoop(sh, dt) {
    const S = this.S, P = S.player, st = P.st, M = S.mult;
    const rate = st.grabRate * (1 + Math.min(1.8, this.combo * 0.03) * st.comboRate) * M.get('act') * M.get('grab');
    this.acc += dt * rate; this.comboT = 0.75; P.act('grab', 0.16); P.slow = 0.62;
    while (this.acc >= 1 && sh.n > 0 && P.room('cash')) {
      this.acc -= 1; this.combo++; this.lastC = S.t; S.interact.got = true;
      const i = --sh.n, it = S.take.make('cash', sh.src); _a.copy(sh.slots[i]);
      S.items.launch(sh.h[i], _a, (o) => P.back(o), { dur: 0.3, arc: 0.55 + S.rng() * 0.3, s1: 0.65, yaw: sh.yaw, done: (q) => { S.items.kill(q); P.bagPop = 1; } });
      P.stow(it); S.take.got(it); this.gain += S.take.worth(it);
      S.audio.play('cash', { rate: 1 + Math.min(1.1, this.combo * 0.022), vol: 0.75 }); S.hud.pop();
      if (!P.room('cash')) { this.acc = 0; S.audio.play('bagfull'); S.floatP(L('背包满了！', 'Bag full!'), 'info', 0.95); this._flushGain(); break; }
    }
    if (this.combo > 0 && this.combo % 10 === 0 && this._lastC !== this.combo) { this._lastC = this.combo; S.floatP(L(`连扫 ×${this.combo}`, `×${this.combo}!`), 'gold', 0.8 + Math.min(0.6, this.combo * 0.01)); }
  }
  _flushGain() { if (this.gain) { this.S.floatP(`+${money(this.gain,true)}`, 'good', 0.95); this.gain = 0; } }

  // ---------------------------------------------------------------- 叠金
  _stackFrom(dt, take, more) {
    const S = this.S, P = S.player, st = P.st, R = S.rng; let h = P.held;
    if (!h) h = P.held = stack();
    const rate = st.stackRate * (1 + Math.min(0.9, this.streak * 0.07)) * S.mult.get('act') * S.mult.get('stack');
    this.acc += dt * rate; P.act('grab', 0.14); P.slow = 0.5; this.comboT = 0.75;
    while (this.acc >= 1 && more() && h.bars.length + h.pend < st.stackMax) {
      this.acc -= 1; this.streak++; h.pend++; this.lastG = S.t; S.interact.got = true;
      const { h: b, it, from } = take(), air = { h: b, it }; (h.air ||= []).push(air);
      S.items.launch(b, from, (o) => this._barPos(h, h.bars.length, o), { dur: 0.24, arc: 0.7, spin: 0.6, yaw: P.yaw, done: (q) => {
        h.pend--; h.air.splice(h.air.indexOf(air), 1); if (P.held !== h) { S.items.drop(it, P.pos.x, 0.8, P.pos.z, 0, 0, 0, { h: q }); return; }
        const sway = 0.9 * P.st.sway * S.mult.get('sway'); h.bars.push({ h: q, it, j: (R() - 0.5) * 0.22, pop: 1 }); h.sq = 1; h.vx += (R() - 0.5) * sway; h.vz += (R() - 0.5) * sway; S.take.got(it);
        if (!h.live) { h.live = true; S.bus.emit('tower:start'); }
        S.audio.play('gold', { rate: 0.92 + h.bars.length * 0.055, vol: 0.85 }); S.hud.pop(); S.run.bestStack = Math.max(S.run.bestStack, h.bars.length);
        if (h.bars.length >= st.stackMax) S.floatP(L('叠满了！', 'Full tower!'), 'gold', 0.95);
      } });
      if (h.bars.length + h.pend >= st.stackMax) this.acc = 0;
    }
  }
  _barPos(h, i, out) { // 第 i 根金条中心（底面）世界坐标
    this.S.player.hug(out); const n = Math.max(5, h.bars.length), H = Math.max(0.62, n * BAR), f = Math.min(1.2, (i + 0.6) / n), k = f ** 1.7 * H * 0.62;
    const sq = 1 - (h.sq || 0) * 0.08;
    out.x += h.tx * k; out.z += h.tz * k; out.y += i * BAR * sq - (h.tx * h.tx + h.tz * h.tz) * k * 0.22;
    return out;
  }
  _tower(dt, h) {
    const S = this.S, P = S.player, n = h.bars.length; h.sq = Math.max(0, (h.sq || 0) - dt * 7);
    if (!n) { if (!h.pend) { this._untop(h, 'put'); if (P.held === h) P.held = null; } return; }
    const gain = h.brace > S.t ? 0 : (0.215 + 0.142 * n) * P.st.sway * S.mult.get('sway') * (P.running ? 1.15 : 1), K = 40 / (1 + n * 0.09), C = 2.6;
    const m = Math.hypot(h.tx, h.tz), soft = m < 0.85 ? 1 - (m / 0.95) ** 3 : Math.max(-0.42, 1 - (m / 0.95) ** 3);
    h.vx += (-h.tx * K * soft - h.vx * C - P.ax * gain) * dt; h.vz += (-h.tz * K * soft - h.vz * C - P.az * gain) * dt;
    h.tx += h.vx * dt; h.tz += h.vz * dt;
    const M = Math.hypot(h.tx, h.tz); h.danger = M;
    // 预警
    if (M > 0.62 && (h.creak -= dt) <= 0) { h.creak = 0.2; S.audio.play('goldwobble', { rate: 0.9 + M * 0.4, vol: 0.5 + M * 0.4 }); }
    if (M > 1.28) { this._topple(h, M); return; }
    const jig = Math.hypot(h.vx, h.vz) * 0.006, heat = clamp((M - 0.55) / 0.5, 0, 1);
    for (let i = 0; i < n; i++) {
      const b = h.bars[i]; this._barPos(h, i, _b); b.pop = Math.max(0, b.pop - dt * 6);
      const f = (i + 1) / Math.max(5, n), a = P.yaw + b.j + Math.sin(S.t * 21 + i * 1.7) * jig * 3;
      // 倾角：把世界方向的倾倒换算到金条自身坐标
      const lx = h.tx * Math.cos(a) - h.tz * Math.sin(a), lz = h.tx * Math.sin(a) + h.tz * Math.cos(a);
      S.items.place(b.h, _b.x + Math.sin(S.t * 26 + i) * jig, _b.y, _b.z, a, lz * f * 0.5, -lx * f * 0.5, 1 + b.pop * 0.12);
      S.items.tint(b.h, heat > 0.02 ? tone(heat, S.t) : null);
    }
  }
  _topple(h, M) {
    const S = this.S, P = S.player, R = S.rng, n = h.bars.length, k = Math.max(1, Math.ceil(n * 0.4)), dx = h.tx / M, dz = h.tz / M; this._untop(h, 'topple');
    for (let i = 0; i < k && h.bars.length; i++) { const b = h.bars.pop(); this._barPos(h, n - 1 - i, _b); S.items.tint(b.h, null); this._drop(b.it, 'topple', _b.x, _b.y, _b.z, dx * (2.4 + R() * 2) + (R() - 0.5), 1 + R() * 1.5, dz * (2.4 + R() * 2) + (R() - 0.5), { h: b.h, spin: 9, hold: 0.8 }); }
    h.tx *= 0.15; h.tz *= 0.15; h.vx = h.vz = 0; S.run.stackFell += k; S.bus.emit('tower:drop', { n: k });
    S.audio.play('goldfall'); S.engine.shake(0.25 + k * 0.04); S.hud.flash(); S.noise(HAZARD.topple + k * HAZARD.bar, k > 1 ? L(`塌了 ${k} 根`, `${k} bars fell`) : L('掉了一根', 'Dropped one'), P.pos, 'topple'); this.streak = 0;
    if (!h.bars.length && !h.pend) P.held = null;
  }
  /** 塔顶捆着的那件：捆它的插件自己处理；没人管就当普通货掉在旁边 */
  _untop(h, how) {
    const t = h.top; if (!t || this.S.mods.first('untop', h, how)) return; h.top = null; const P = this.S.player.pos, a = this.S.rng() * 6.28;
    this._drop(t.item, how, P.x, 1, P.z, Math.cos(a) * 1.4, 2, Math.sin(a) * 1.4, { h: t.h, hold: 0.8 });
  }

  // ---------------------------------------------------------------- 扛袋
  _liftSack(l) {
    const S = this.S, P = S.player; let h = P.held; S.items.remove(l, true); S.take.lock(l.item);
    if (!h) h = P.held = { kind: 'sack', h: [], charge: 0 }; h.h.push({ h: l.h, it: l.item }); S.take.got(l.item);
    P.act('grab', 0.3); S.audio.play('sack'); h.lift = 1; h.from = new THREE.Vector3(l.x, l.y, l.z);
  }
  /** 扔出去的是最上面那袋 */
  _offShoulder() { const P = this.S.player, h = P.held; if (h?.kind !== 'sack') return null; const q = h.h.pop(); if (!h.h.length) P.held = null; return q; }
  _sackFollow(dt, h) {
    const P = this.S.player, w = (h.charge = P.charge); h.lift = Math.max(0, (h.lift || 0) - dt * 5);
    P.ch.anchors.shoulder.getWorldPosition(_a);
    h.h.forEach((q, i) => {
      const top = i === h.h.length - 1, l = top ? h.lift : 0, wob = Math.sin(this.S.t * 9) * Math.min(1, P.speed / 4) * 0.03, wind = w * 0.22;
      _b.set(_a.x - Math.sin(P.yaw) * wind, _a.y + i * 0.42 + wob + (w > 0 ? Math.sin(this.S.t * 38) * 0.012 * w : 0), _a.z - Math.cos(P.yaw) * wind); if (l && h.from) { _b.lerp(h.from, l * l); _b.y += Math.sin(l * Math.PI) * 0.5; }
      this.S.items.place(q.h, _b.x, _b.y, _b.z, P.yaw + 0.4, 0, 0.35 - i * 0.2, 1);
    });
  }
  /** 飞行中的东西每一步（items.js 叫） */
  projectile(l, dt) { return this.toss.fly(l, dt); }

  // ---------------------------------------------------------------- 护送
  /** 双手抱起一件：画、镇店货、老物件。mesh 从哪飞到怀里就从哪飞 */
  hug(item, mesh) {
    const S = this.S, P = S.player; mesh.traverse((o) => { o.renderOrder = FRONT; }); mesh.updateWorldMatrix(true, false); const w = new THREE.Vector3().setFromMatrixPosition(mesh.matrixWorld);
    P.held = { kind: LOOT[item.type].free ? 'relic' : 'art', item, mesh, lift: 1, from: w, warn: 0, acc: 0 }; S.audio.play('pickup'); S.take.got(item); return P.held;
  }
  _artFollow(dt, h) {
    const S = this.S, P = S.player, it = h.item, big = it.type === 'painting'; h.lift = Math.max(0, h.lift - dt * 4.5); P.hug(_a, big ? 0.35 : 1);
    const l = h.lift * h.lift;
    _b.set(_a.x + Math.sin(P.yaw) * (big ? 0.12 : 0.06), _a.y - (big ? 0.3 : 0.08) + Math.sin(S.t * 11) * 0.014 * Math.min(1, P.speed), _a.z + Math.cos(P.yaw) * (big ? 0.12 : 0.06)).lerp(h.from, l); _b.y += Math.sin(h.lift * Math.PI) * 0.3;
    h.wig = Math.max(0, (h.wig || 0) - dt); h.mesh.position.copy(_b); h.mesh.rotation.set(big ? -0.08 : 0, P.yaw, h.wig * Math.sin(h.wig * SPILL.wave) * SPILL.tilt + Math.sin(S.t * 7) * 0.02 * P.speed * 0.25, 'YXZ'); if (h.kind !== 'art') return; // 老物件不掉成色
    // 损耗：奔跑、急转
    const f = P.st.fragile; let lose = 0, why = ''; if (Math.abs(P.turn) > 6.5 && P.speed > 1.5) { lose += 0.13 * dt; why = L('别急转！', 'Easy on the turns!'); } if (P.running && P.speed > 3) { lose += 0.085 * dt; why = L('别跑！', "Don't run!"); }
    if (lose) this.hurtArt(lose * f, null, why); h.warn = Math.max(0, h.warn - dt);
  }
  /** label：立刻飘字（磕碰）；why：持续掉损，约每秒合并飘一次。掉多少先问插件 */
  hurtArt(d, label, why, quiet = false) {
    const S = this.S, h = S.player.held; if (h?.kind !== 'art') return; d = S.mods.fold('hurt', d, label, h.item); if (!(d > 0)) return; const q0 = h.item.q; h.item.q = Math.max(0.3, q0 - d); if (quiet || h.item.q === q0) return;
    if (!label) h.acc += q0 - h.item.q;
    if (label) { S.hud.flash(); S.floatP(`${label} -${Math.max(1, Math.round((q0 - h.item.q) * 100))}%`, 'bad', 0.95); }
    else if (h.warn <= 0 && h.acc > 0.012) { h.warn = S.alarm ? 3 : 1; S.hud.flash(); S.floatP(`${why} -${Math.max(1, Math.round(h.acc * 100))}%`, 'bad', 0.95); h.acc = 0; S.audio.play('goldwobble', { vol: 0.35, rate: 1.5 }); }
  }
  /** 轻碰只晃一晃。重撞照旧问易碎品插件，别把两句飘字叠在一起。 */
  bump(v, force) {
    const S = this.S, h = S.player.held; h.wig = SPILL.wiggle;
    if (force != null && (force < SPILL.heavy || this.nextSpill > S.t)) return;
    this.hurtArt((0.05 + clamp((v - 2.6) / 5, 0, 1) * 0.12) * S.player.st.fragile, L('磕到了', 'Bumped'), null, force != null);
  }
  onStep(run) { const h = this.S.player.held; if (h?.kind === 'stack' && h.bars.length > 2) { const P = this.S.player, s = (this._foot = -(this._foot || 1)) * (run ? 0.75 : 0.28) * (0.1 + 0.05 * h.bars.length) * P.st.sway * this.S.mult.get('sway') * 2.2; h.vx += Math.cos(P.yaw) * s; h.vz -= Math.sin(P.yaw) * s; } }

  // ---------------------------------------------------------------- 放下 / 散落
  /** 货离手落地的唯一入口：扔出来、告诉插件怎么掉的。how：put topple grab dump bump */
  _drop(it, how, ...at) { const S = this.S, l = S.items.drop(it, ...at); S.mods.call('dropped', it, how, l); S.bus.emit('dropped', it, how); return l; }
  /** 放下手里的东西。自己带 release 的（推车、钢索、大活那几件）听它自己的 */
  release(how = 'put') {
    const S = this.S, P = S.player, h = P.held; if (!h) return; const fx = Math.sin(P.yaw), fz = Math.cos(P.yaw), x = P.pos.x, z = P.pos.z; this.toss.cancel();
    if (h.release) { h.release(how); if (P.held === h) P.held = null; return; } this._untop(h, how); P.held = null;
    if (h.kind === 'stack') { h.bars.forEach((b, i) => { S.items.tint(b.h, null); const u = ((i % 3) - 1) * 0.24; this._drop(b.it, how, x + fx * 0.75 + fz * u, 0.1 + Math.floor(i / 3) * 0.14, z + fz * 0.75 - fx * u, 0, 0, 0, { h: b.h, hold: 0.7, spin: 0, yaw: P.yaw + Math.PI / 2 }); }); if (h.bars.length) S.audio.play('drop'); }
    else if (h.kind === 'sack') { h.h.forEach((q, i) => this._drop(q.it, how, x + fx * 0.75 + fz * i * 0.5, 0.1, z + fz * 0.75 - fx * i * 0.5, 0, 0, 0, { h: q.h, hold: 0.7, spin: 0 })); S.audio.play('drop'); }
    else if (h.item) { this._drop(h.item, how, x + fx * 0.8, 0.12, z + fz * 0.8, 0, 0, 0, { h: { type: h.item.type, mesh: h.mesh }, hold: 0.6, spin: 0, yaw: P.yaw }); S.audio.play('drop'); }
  }
  /** 被抓：东西撒一地，保安没收一部分 */
  scatter(g) {
    const S = this.S, P = S.player, R = S.rng, h = P.held, out = []; let lost = 0; this.toss.cancel(); this.asked = 0;
    // 银行的扑抓照旧。特殊地点迎面撞人也算冲撞，站着被搜身或被追上仍走当地的没收规则。
    const dx=P.pos.x-g.x, dz=P.pos.z-g.z, face=-(P.vx*dx+P.vz*dz)/(Math.hypot(dx,dz)||1);
    if (g.kind !== 'dog' && canSpill(S.run.place) && (S.run.place.kind==='bank' || impact(P,face,Math.hypot(P.vx,P.vz),false))) {
      if (h?.scatter) h.scatter(g); else if (h?.release) h.release('grab');
      spill(this, dx, dz, 1); return;
    }
    if (h) {
      if (h.scatter) h.scatter(g); else if (h.release) h.release('grab');
      else {
        this._untop(h, 'grab'); if (h.kind === 'stack') for (const b of h.bars) { S.items.tint(b.h, null); out.push([b.it, b.h]); } else if (h.kind === 'sack') for (const q of h.h) out.push([q.it, q.h]);
        else if (h.item) { if (h.kind === 'art') h.item.q = Math.max(0.3, h.item.q - 0.2 * P.st.fragile); out.push([h.item, { type: h.item.type, mesh: h.mesh }]); }
      }
      P.held = null;
    }
    for (const b of P.emptyBag()) out.push([b, null]);
    for (const [it, hh] of out) {
      const a = R() * 6.28, s = 1.5 + R() * 2.6;
      if (LOOT[it.type].carry !== 'art' && R() < 0.3) { lost += S.take.worth(it); if (hh) S.items.kill(hh); continue; }
      this._drop(it, 'grab', P.pos.x, 0.9, P.pos.z, Math.cos(a) * s, 2 + R() * 2.5, Math.sin(a) * s, { h: hh || undefined, hold: 1.6 });
    }
    if (lost > 0) { S.run.seized += lost; S.floatP(L(`没收 -${money(lost,true)}`, `Seized -${money(lost,true)}`), 'bad', 1); } if (out.length) S.audio.play('drop');
  }

  // ---------------------------------------------------------------- 每帧
  update(dt) {
    const S = this.S, P = S.player, I = S.interact;
    if (this.comboT > 0 && (this.comboT -= dt) <= 0) { this.combo = 0; this.streak = 0; this._flushGain(); }
    if (S.phase === 'play' && !P.grab && !P.busy?.lock) { this._throwKey(dt, I.alt || S.api?.coach?.active && !S.api.coach.canToss ? NOKEY : this._tossBtn()); this._pickup(); this._dock(dt); } else this.toss.cancel();
    const k = P.held;
    if (k?.kind === 'stack') this._tower(dt, k); else if (k?.kind === 'sack') this._sackFollow(dt, k); else if (ART.has(k?.kind)) this._artFollow(dt, k);
    if (this.cashT > 0 && (this.cashT -= dt) <= 0) this._flushCash();
  }
  /** 哪个键在管抛。用鼠标瞄着的时候，手边没有别的能按，左键也管（右键一直是抛）；按下的是哪个就一直听哪个，直到松手 */
  _tossBtn() {
    const S = this.S, I = S.input, t = I.btn('throw'); if (this.toss.on) return I.btn(this.key || 'throw'); this.key = 'throw';
    if (this.leftToss() && I.btn('action').pressed && !t.down && (!S.interact.cur || S.interact.cur.busy)) this.key = 'action'; return I.btn(this.key);
  }
  /** 扛着钱袋、拿鼠标瞄着：左键也是抛。旁边的货反正“手里占着”拿不了，不拦这一下，也不响“不行” */
  leftToss() { const S = this.S, I = S.input; return S.player.held?.kind === 'sack' && I.aimBy === 'mouse' && !!I.left; }
  /** 抛键：扛着钱袋按下就蓄力，没按的时候先把靶圈亮出来；别的东西点按 = 放下，按住先问插件能不能扔，没人要才放下（空手是倒空背包） */
  _throwKey(dt, btn) {
    const S = this.S, P = S.player, h = P.held, M = S.mods; if (h?.throwKey) { this.asked = 0; return h.throwKey(dt, btn); } if (this.toss.on) return this.toss.update(dt, btn);
    if (h?.kind === 'sack') { this.asked = 0; if (h.lift) this.toss.cancel(); else if (btn.pressed) this.toss.begin((M.has('aim') && M.first('aim', h)) || this.sack); else this.toss.ready(dt, this.sack); return; } this.toss.cancel();
    if (h?.kind === 'push') return; // 推着大件时抛键空着，留给插件（跳上车头滑一段）
    if (btn.pressed) { this.keyT = 0; this.asked = 1; this.was = h; if (h && !M.has('aim')) { this.asked = 0; return this.release(); } }
    if (!this.asked) return; if (this.was !== h) { this.asked = 0; return; }
    if (!btn.down) { if (h && this.asked === 1) this.release(); this.asked = 0; return; }
    this.keyT += dt;
    if (this.asked === 1 && this.keyT >= HOLD) { this.asked = 2; const q = M.has('aim') && M.first('aim', h); if (q) { this.asked = 0; return this.toss.begin(q); } if (h) { this.asked = 0; return this.release(); } }
    if (this.asked === 2 && P.bag.length && this.keyT > DUMP) { this.asked = 0; this._dump(); }
  }
  /** 抛键按到一半作废：不扔、不放下、不倒背包 */
  hush() { this.S.player.held?.hush?.(); this.toss.cancel(); this.asked = 0; }
  _dump() { const S = this.S, P = S.player; for (const b of P.emptyBag()) { const a = S.rng() * 6.28; this._drop(b, 'dump', P.pos.x, 0.8, P.pos.z, Math.cos(a) * 1.3 + Math.sin(P.yaw) * 1.5, 1.5, Math.sin(a) * 1.3 + Math.cos(P.yaw) * 1.5, { hold: 3 }); } S.audio.play('drop'); S.floatP(L('倒空背包', 'Bag emptied'), 'info', 0.9); }
  /** 小件靠近自动捡 */
  _pickup() {
    const S = this.S, P = S.player; if (P.inv > 1.2 || S.api?.coach?.clock?.()) return; // 首趟不让路上的散钞代替按住扫钞
    for (let i = S.items.loose.length - 1; i >= 0; i--) {
      const l = S.items.loose[i]; if (l.hold > 0 || l.y > 0.8 || (l.x - P.pos.x) ** 2 + (l.z - P.pos.z) ** 2 > (l.hammer ? KIT.hammer.pick ** 2 : l.spill ? SPILL.reach ** 2 : 1.35)) continue;
      if (l.hammer) {
        if (l.claim || !S.grid.los(P.pos.x, P.pos.z, l.x, l.z, 0)) continue;
        if (l.type === 'gold' && !P.canStow(l.item, false)) {
          const h = P.held; if (P.busy || (h && (h.kind !== 'stack' || h.top || h.bars.length + h.pend >= P.st.stackMax))) continue;
          S.items.remove(l, true); const tower = P.held ||= stack(); tower.bars.push({ h: l.h, it: l.item, j: 0, pop: 1 });
          if (!tower.live) { tower.live = true; S.bus.emit('tower:start'); } S.run.bestStack = Math.max(S.run.bestStack, tower.bars.length); S.take.got(l.item); S.audio.play('gold'); continue;
        }
        if (!P.canStow(l.item, false)) continue;
      }
      if (l.spill) {
        if (!l.rest || !S.grid.los(P.pos.x, P.pos.z, l.x, l.z, 0)) continue;
        const h = P.held;
        if (l.spill.big) { if (!h && !P.busy) { S.items.remove(l, true); this.hug(l.item, l.h.mesh); } continue; }
        if (l.spill.coin) { if (!h || h.kind === 'sack' && h.h.length < P.st.sackMax && !this.toss.on) this._liftSack(l); continue; }
        if (l.type === 'gold') {
          if (h && (h.kind !== 'stack' || h.bars.length + h.pend >= P.st.stackMax)) continue;
          S.items.remove(l, true); const tower = P.held ||= stack(); tower.live = true; tower.bars.push({ h: l.h, it: l.item, j: 0, pop: 1 }); S.take.got(l.item); S.audio.play('gold'); continue;
        }
      }
      if ((!l.hammer && !SMALL.has(l.type)) || (P.held?.pack && !P.held.pack(l))) continue; S.take.lock(l.item); if (!P.canStow(l.item)) continue;
      // 特殊地点捡回散货，按物件号定翻转方向。多捡一次不能把后面的随机数都挤掉一位。
      const spinSign = l.spill && S.run.place.kind === 'special' ? (l.item.id & 1 ? 1 : -1) : null;
      S.items.remove(l, true); P.stow(l.item); S.take.got(l.item); S.items.launch(l.h, _a.set(l.x, l.y, l.z), (o) => P.back(o), { dur: 0.24, arc: 0.5, s1: 0.65, spinSign, done: (q) => { S.items.kill(q); P.bagPop = 1; } });
      S.audio.play(l.type === 'cash' ? 'cash' : 'pickup', { vol: 0.6 });
    }
  }
  /** 同一趟还没卸的货：换货按整批算账。skip：手上正要卸的那件；now：只算这一刻真卸得下来的（背包已经卸不动、钱袋刚上肩或正要扔，都不算） */
  _rest(skip, now = false) {
    const S = this.S, P = S.player, h = P.held, out = this._r; out.length = 0; if (!now || !this.zoneFull) for (const b of P.bag) if (b !== skip) out.push(b);
    if (h?.rest) h.rest(out, skip); else if (h?.kind === 'stack') { for (const b of h.bars) if (b.it !== skip) out.push(b.it); if (h.top && h.top.item !== skip) out.push(h.top.item); } else if (h?.kind === 'sack' && !(now && (h.lift || S.input.btn('throw').down))) for (const q of h.h) if (q.it !== skip) out.push(q.it); return out;
  }
  /** 车尾自动卸货：连珠炮，越卸越快 */
  _dock(dt) {
    const S = this.S, P = S.player, box = S.van.zone(P.pos.x, P.pos.z);
    if (!box) { this.unRate = 0.11; this.unT = 0; this.zoneFull = false; this.unN = 0; this.debt = 0; return; }
    if (S.mods.first('dock', dt) || this.toss.on || (this.unT -= dt) > 0) return;
    const r = this._unload(box, 0); if (r) this.square(r.net, box);
  }
  /**
   * 整批换货是按“这一摞都会卸完”算账的，头一件可能先亏好几千。亏着的这段当场接着卸，卸到不亏为止：
   * 不留“卸了一根就走开、被抓，亏就坐实”的空当。net：刚装的那件净增多少。返回最后净增多少
   */
  square(net, box) { let n = 0; while (net < 0 && ++n < 200) { const r = this._unload(box, n); if (!r) break; net += r.net; } if (n) this.unT += n * 0.026; return net; }
  /** 卸一件：塔顶的、金条、钱袋、抱着的，最后是背包。lag：同一帧里连着卸的第几件，越往后落得越晚。返回 van.load 的结果，没卸成返回 null */
  _unload(box, lag) {
    const S = this.S, P = S.player, V = S.van, h = P.held, late = lag * 0.026, snd = (n, o = {}) => { if (lag < 12) S.audio.play(n, { ...o, delay: late }); };
    const rate = () => 1 + Math.min(1.2, (this.unN || 0) * 0.03);
    const step = () => { this.unT = this.unRate; this.unRate = Math.max(0.026, this.unRate * 0.93); this.unN = (this.unN || 0) + 1; };
    const load = (it, o) => V.load(it, { box, rest: this._rest(it, true), ...o, dur: (o.dur ?? 0.38) + late }), refuse = () => { this._refused(); return null; };
    if (h?.unload) { const r = h.unload(box, lag); if (r) return r; } // 自带货单的手持物，装不下的留下，背包照卸
    if (h?.kind === 'stack' && h.top) { // 塔顶捆着的先卸
      if (S.mods.first('untop', h, 'dock')) return null; const t = h.top; this._barPos(h, h.bars.length, _a); const r = load(t.item, { from: _a, h: t.h, arc: 0.6, dur: 0.4 }); if (!r) return refuse(); h.top = null; snd('unload'); this._gain(r, '+', 1); step(); this.unT = 0.18; return r;
    }
    if (h?.kind === 'stack' && h.bars.length) {
      const b = h.bars[h.bars.length - 1]; this._barPos(h, h.bars.length - 1, _a); const r = load(b.it, { from: _a, h: b.h, arc: 0.6, dur: 0.32 });
      if (!r) return refuse(); h.bars.pop(); S.items.tint(b.h, null); snd('unload', { rate: rate() }); snd('gold', { vol: 0.5, rate: rate() }); this._gain(r, '+', 0.95); step(); return r;
    }
    if (h?.kind === 'sack' && !h.lift && !S.input.btn('throw').down) {
      const q = h.h[h.h.length - 1]; P.ch.anchors.shoulder.getWorldPosition(_a); const r = load(q.it, { from: _a, h: q.h, arc: 0.6 }); if (!r) return refuse();
      h.h.pop(); if (!h.h.length) P.held = null; snd('unload'); snd('land', { vol: 0.5 }); this._gain(r, '+', 1); step(); this.unT = 0.18; return r;
    }
    if (ART.has(h?.kind) && !h.lift) {
      const it = h.item, jack = it.type === 'trophy', whole = h.kind === 'art' && it.q >= 0.99, r = load(it, { from: h.mesh.position, h: { type: it.type, mesh: h.mesh }, dur: 0.6, arc: 0.5, spin: 0 }); if (!r) return refuse();
      P.held = null; snd('unload'); S.audio.play(jack ? 'rare' : whole ? 'stepdone' : 'land'); S.fx.emit('star', _a.copy(h.mesh.position), jack ? 24 : 12, { speed: 3, up: 3 });
      if (r.value) this._gain(r, whole ? L('完好无损！+', 'Not a scratch! +') : '+', 1.25); if (jack) S.ui.toast(L(`「${S.run.place.trophy.name}」上车了，带回家才算数`, `${S.run.place.trophy.name} is loaded. Now get it home.`), 'gold', 2600); step(); this.unT = 0.35; return r;
    }
    if (P.bag.length && !this.zoneFull) {
      let k = 0, bd = -1; P.bag.forEach((b, i) => { const d = P._dens(b); if (d > bd) { bd = d; k = i; } });
      const b = P.bag[k]; P.back(_a); const r = load(b, { from: _a, arc: 0.8, dur: 0.34 });
      if (!r) { this.zoneFull = true; return refuse(); }
      P.unstow(k); snd('unload', { rate: rate(), vol: 0.8 }); if (b.type === 'cash') { this.cashFloat += r.net; this.cashT = 0.22; } else this._gain(r, `${LOOT[b.type].name} +`, 0.95); step();
      if (!P.bag.length) snd('total', { vol: 0.5 }); return r;
    }
    return null;
  }
  /** 身上的一次全装上车：手里的先，背上的按值钱往后排；装不下又换不进的就不要了。扑车、被拉上车都走这里。返回净增多少 */
  boardAll(opt = {}) {
    const S = this.S, P = S.player, h = P.held; let sum = 0; this.toss.cancel();
    const put = (it, o) => { const r = S.van.load(it, { dur: 0.36, arc: 0.5, spin: 0.5, rest: this._rest(it), ...opt, ...o }); if (r) sum += r.net; else if (o.h) S.items.kill(o.h); };
    if (h?.board) h.board(put); else if (h?.release) h.release('board');
    else if (h?.kind === 'stack') { for (const q of h.air?.splice(0) || []) { S.items.unfly(q.h); h.pend--; h.bars.push({ h: q.h, it: q.it, j: 0, pop: 0 }); S.take.got(q.it); } /* 还在往怀里飞的那根也算抱着的 */ if (h.top && !S.mods.first('untop', h, 'dock')) { const t = h.top; h.top = null; P.hands(_a); put(t.item, { from: _a, h: t.h }); } while (h.bars.length) { this._barPos(h, h.bars.length - 1, _a); const b = h.bars.pop(); S.items.tint(b.h, null); put(b.it, { from: _a, h: b.h }); } }
    else if (h?.kind === 'sack') { P.ch.anchors.shoulder.getWorldPosition(_a); while (h.h.length) { const q = h.h.pop(); put(q.it, { from: _a, h: q.h }); } }
    else if (h?.item) put(h.item, { from: h.mesh.position, h: { type: h.item.type, mesh: h.mesh }, spin: 0 });
    P.held = null; P.back(_a); const list = P.bag.slice().sort((a, b) => P._dens(b) - P._dens(a)); for (const b of list) { P.unstow(P.bag.indexOf(b)); put(b, { from: _a }); } return sum;
  }
  /** 飘出净增值。整批换货时第一件可能先亏后赚，亏的部分记账，从后面的飘字里扣 */
  _gain(r, head, size) { const v = r.net + this.debt; if (v <= 0) { this.debt = v; return; } this.debt = 0; this.S.floatV(head + money(v,true), 'gold', size); }
  _flushCash() { this.cashFloat += this.debt; this.debt = 0; if (this.cashFloat > 0) { this.S.floatV(`+${money(this.cashFloat,true)}`, 'good', 1.05); this.cashFloat = 0; } }
  _refused() { this.unT = 1.2; this.S.refuse(); }
}
