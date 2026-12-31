// 突发 · 运钞车：安静时间走到四成，院子的押运车位倒进来一辆运钞车，后门没锁，车厢里码着几十捆现金，随便扫。
// 赚钱的机会：车尾两边各站一个押运员，看五米，三四秒扭一次头。他们不管你空手路过，只认你伸手拿钱——让他看见，扣三秒、两个一起追你八秒，追不上就回去站着。
//   趁他们扭头扫几把，或者故意让他们追出去再绕回来，都行。铃响以后他们跟别的保安一样追人，算在保安名额里。车是银行的保险柜，铁锤也砸不动。
// 数在 tune/kit.js 的 DEAL.armored，文案在 data/deals.js 的 EVENTS.armored；车模在 art/armored.js。架子在构造时就登记进 level.shelves（先是空的），伙计、吸钞机、滑铲照样认得它。
import * as THREE from 'three';
import { L } from '../../../i18n.js';
import { DEAL } from '../../../data/tune/kit.js';
import { TRUCK } from '../../../data/tune/rooms.js';
import { EVENTS } from '../../../data/deals.js';
import { clamp, damp, dampAngle, easeOutCubic } from '../../../core/util.js';
import { createArmored, cargoSlots, WORDS } from '../../../art/armored.js';
import { createCharacter } from '../../../art/characters.js';
import { bayOf } from '../../plan.js';
import { lean } from '../../guards.js';

const K = DEAL.armored, HL = 2.5, FROM = 11, OPEN = 0.5; // 半个车长；从多远倒进来；开门几秒
const NEAR = 0.95, AWAY = 3.3, LOOK = 2.1, HALF = 0.5, KEEN = 0.35, WALK = 2.6, HOT = 0.45; // 离岗位多近算到了（_walk 走到 0.9 米就停）、扭开头几秒、盯着车尾几秒；视野半角；盯多久才认出来；回岗位走多快；手停了多久还算“正在拿”
const _v = new THREE.Vector3(), POSE = { action: 'none', lean: 0 };

export default class Armored {
  static order = 700;
  static words = WORDS;
  constructor(S) {
    this.S = S; this.D = EVENTS.armored; this.st = 'wait'; this.t = 0; this.hold = 0; this.beep = 0; this.tick = -1; this.hot = 0; this.men = []; this.n = { cash: 0, took: 0, seen: 0, lost: 0 }; S.run.evOn = false; // 真搬到了钱才算有过这回事，头版才登（settle 读它）
    const b = S.level.map.truck && bayOf(S.grid, S.level.map); this.bay = b || null; if (!b) return; this.tail = b.z + HL;
    /** 车厢里的钱：车来之前 n 是 0，谁也看不见它 */
    this.sh = { type: 'cash', kind: 'truck', x: b.x, z: this.tail + 0.05, yaw: 0, slots: cargoSlots().map((v) => new THREE.Vector3(b.x - v.x, v.y, b.z - v.z)), h: [], n: 0, half: 0.85, src: { kind: 'truck', room: null, x: b.x, z: this.tail } };
    S.level.shelves.push(this.sh); this.solid = S.grid.solidBox(b.x - TRUCK.w / 2, b.z - HL, b.x + TRUCK.w / 2, this.tail, { tag: 'prop', id: 'armored', h: 2.5, on: false });
    S.bus.on('alarm', () => this._bell()); S.bus.on('cut', () => { this.hold = 4; }); // 断路正在演：等它演完
  }
  build() {
    const S = this.S, b = this.bay; if (!b) return; const T = (this.truck = createArmored()); T.root.rotation.y = Math.PI; T.root.position.set(b.x, 0, b.z - FROM); T.root.visible = false; T.open(0); S.scene.add(T.root); S.warm.push(T.root); // 车头朝街，车尾朝银行
    this.crew = [11, 12].map((seed) => { const ch = lean(S, () => createCharacter({ kind: 'swat', seed })); ch.root.visible = false; ch.root.position.set(b.x, 0, b.z - FROM); S.scene.add(ch.root); S.warm.push(ch.root); return ch; });
    this._target();
  }
  hud() { this.chip = this.S.hud.chip({ icon: this.D.ic, at: 'tl' }); this.chip.on(false); }
  /** 车尾那一片：和货架一样按住就扫 */
  _target() {
    const S = this.S, C = S.carry, sh = this.sh, z1 = this.tail;
    S.interact.add({
      x: sh.x, z: sh.z, y: 2.3, r: 1.45, auto: true, kind: 'truck', sh, hard: true, ic: 'bag', touch: L('扫钞', 'Scoop'), near: (px, pz) => (pz < z1 + 0.1 ? 9 : Math.hypot(px - clamp(px, sh.x - sh.half, sh.x + sh.half), pz - z1)),
      ready: (t) => {
        const P = S.player; if (this.st !== 'here' || !sh.n) return 0; if (P.held) return S.interact.busy(t, S.level.val('cash')); t.busy = false; t.val = S.level.val('cash');
        if (!P.room('cash')) { t.verb = L('背包满了', 'Bag full'); t.sub = L('送回车上', 'Take it to the van'); return 2; }
        const eye = this.men.some((g) => g.state === 'watch' && g.eye); t.verb = L('扫运钞车的钱', 'Rob the truck'); t.sub = eye ? L('他在看！等他扭头', 'He\'s looking! Wait') : L(`没人看，还剩 ${sh.n} 捆`, `All clear. ${sh.n} left`); return 1;
      },
      down: () => { C.acc = clamp((S.t - C.lastC) * S.player.st.grabRate, 0, 1); }, hold: (t, dt) => C._scoop(sh, dt), up: () => { C.acc = 0; },
    });
  }

  // ---------------------------------------------------------------- 流程
  update(dt) {
    const S = this.S; if (!this.bay) return; this.hold = Math.max(0, this.hold - dt); this.t += dt;
    if (this.st === 'wait') { if (S.phase === 'play' && !S.alarm && this.hold <= 0 && S.time <= S.run.time * (1 - K.at) && S.time > DEAL.warn + 4) this._warn(); return; }
    if (this.st === 'warn') { S.audio.loop('engine', 0.3 + this.t * 0.12, { rate: 0.62 }); this._beep(dt, 0.55); const n = Math.max(1, Math.ceil(DEAL.warn - this.t)); if (n !== this.tick) { this.tick = n; this.chip.set(n); } if (this.t >= DEAL.warn && this.hold <= 0) this._come(); }
    else if (this.st === 'come') this._back(dt); else if (this.st === 'open') { const k = clamp(this.t / OPEN, 0, 1); this.truck.open(easeOutCubic(k)); if (k >= 1) this._here(); } else if (this.st === 'here') this._count(dt);
  }
  _beep(dt, gap) { if ((this.beep -= dt) <= 0) { this.beep = gap; this.S.audio.play('tg_beep', { vol: 0.5, rate: 0.9 }); } }
  _warn() { const S = this.S; if (S.alarm) { this.st = 'off'; return; } this.st = 'warn'; this.t = 0; this.tick = DEAL.warn; S.hud.radio(L(...this.D.warn), DEAL.warn); this.chip.set(DEAL.warn); this.chip.on(true); this.chip.kick('pop'); }
  /** 开始倒车：先把车位清出来，再让车过来 */
  _come() {
    const S = this.S, b = this.bay, s = this.solid; this.st = 'come'; this.t = 0; this.truck.root.visible = true; s.on = true; S.refreshPaths(); const side = (x) => (x < b.x ? s.x0 - 0.45 : s.x1 + 0.45), inside = (o, m = 0) => o.x > s.x0 - m && o.x < s.x1 + m && o.z > s.z0 - m && o.z < s.z1 + m;
    const P = S.player.pos; if (inside(P, 0.3)) S.floatP(L('倒车，让开！', 'Backing up!'), 'bad', 1.2); for (const l of S.items.loose) if (inside(l, 0.2) && !l.claim) { l.x = side(l.x); l.vx = l.vz = 0; l.vy = 2.4; l.rest = false; l.y = Math.max(l.y, 0.05); } // 人由碰撞自己挤出去，地上的货往边上一扒拉
    for (const p of S.heavy.list) if (!p.loaded && inside(p, p.r)) { p.x = p.x < b.x ? s.x0 - p.r - 0.05 : s.x1 + p.r + 0.05; p.vx = p.vz = 0; p.c.x = p.x; p.mesh.position.x = p.x; }
  }
  _back(dt) {
    const S = this.S, T = this.truck, b = this.bay, k = clamp(this.t / TRUCK.back, 0, 1), z = b.z - FROM * (1 - k) * (1 - k * 0.55), was = T.root.position.z; T.root.position.z = z; T.roll(was - z); T.root.rotation.z = Math.sin(this.t * 9) * 0.006 * (1 - k); this._beep(dt, 0.4); S.audio.loop('engine', 0.7, { rate: 0.7 - k * 0.15 });
    if (this.t - this.puffT > 0.12 || this.puffT === undefined) { this.puffT = this.t; S.fx.emit('dust', _v.set(b.x + (S.rng() < 0.5 ? -1 : 1), 0.15, z + 1.4), 2, { speed: 1, up: 0.5 }); }
    if (k < 1) return; T.root.rotation.z = 0; this.st = 'open'; this.t = 0; S.audio.loop('engine', 0); S.audio.play('land', { vol: 0.7, rate: 0.7 }); S.engine.shake(0.22); this._stack(); S.audio.play('clank', { vol: 0.9, rate: 0.8 });
  }
  /** 码好钱：按这一家正常收入的几成算，最多六十捆 */
  _stack() {
    const S = this.S, sh = this.sh, n = Math.min(sh.slots.length, K.max, TRUCK.max, Math.max(12, Math.round((K.cash * S.run.par) / Math.max(1, S.level.val('cash') * S.run.mult)))), R = S.rng; sh.slots.length = n; // 从里往外码，码到几捆算几捆
    for (const v of sh.slots) { const h = S.items.make('cash'); sh.h.push(h); S.items.place(h, v.x, v.y, v.z, Math.PI + (R() - 0.5) * 0.16); } this.n.cash = n;
  }
  _here() {
    const S = this.S, b = this.bay, sh = this.sh; this.st = 'here'; this.t = 0; sh.n = this.last = sh.slots.length; this.chip.set(sh.n); this.chip.kick('stamp'); for (const s of [-1, 1]) this._man(s);
    S.audio.play('rare', { vol: 0.7 }); S.fx.emit('cash', _v.set(b.x, 1.4, this.tail), 14, { speed: 2.4, up: 2.6 }); S.fx.emit('star', _v.set(b.x, 1.6, this.tail + 0.2), 8, { speed: 2, up: 1.6 });
    S.hud.alert('truck', L(...this.D.go)); S.ui.toast(L(`趁押运员扭头，从车尾扫钱（${sh.n} 捆）`, `Grab the cash while they look away (${sh.n} stacks)`), 'gold', 3800); S.bus.emit('night:event', { id: 'armored', on: true });
  }
  /** 从驾驶室两边下来一个押运员，走去车尾他那一侧 */
  _man(s) {
    const S = this.S, b = this.bay, ch = this.crew[s < 0 ? 0 : 1], z = this.tail, free = ([x, q]) => { _v.set(x, 0, q); return !S.grid.resolve(_v, 0.38); }; // 贴着墙的车位，那一侧站不下就往前挪
    const [px, pz] = [[b.x + s * 1.95, z + 0.35], [b.x + s * 1.65, z + 0.6], [b.x + s * 1.75, z + 1.5], [b.x + s * 1.2, z + 2.2]].find(free) || [b.x + s * 1.4, z + 1.8], from = [b.x + s * 1.65, b.z - 1.6], q = free(from) ? from : [px, pz];
    ch.root.visible = true; const g = S.guards.spawn('escort', q[0], q[1], { ch, state: 'watch', way: [{ x: px, z: pz }], range: K.r, half: HALF, inCap: S.alarm, yaw: 0 }); g.fan.mesh.visible = false; Object.assign(g, { truck: this, hand: s, post0: { x: px, z: pz, f: null, ver: -1 }, eye: false }); g.speed = 0.97; this.men.push(g); if (S.alarm) S.guards._alert(g);
  }
  _count(dt) {
    const S = this.S, sh = this.sh; if (sh.n < this.last) { const P = S.player.pos, mine = S.interact.active?.sh === sh || (S.run.kit.has.vacuum && Math.hypot(P.x - sh.x, P.z - sh.z) < 3.5); this.n.took += this.last - sh.n; this.last = sh.n; S.run.evOn = true; this.chip.set(sh.n); if (mine) this.hot = HOT; if (!sh.n) this._empty(); }
    this.hot = Math.max(0, this.hot - dt);
  }
  _empty() { const S = this.S; this.chip.kick('stamp'); this.chip.on(false); S.audio.play('total'); S.fx.emit('confetti', _v.set(this.bay.x, 1.8, this.tail), 24, { speed: 4, up: 4 }); S.floatP(L('运钞车搬空了！', 'Truck cleaned out!'), 'gold', 1.4); S.bus.emit('night:event', { id: 'armored', on: false }); }

  // ---------------------------------------------------------------- 押运员
  drive(g, dt, d) {
    if (g.truck !== this) return null; if (g.state === 'patrol') this._post(g); if (g.state !== 'watch') return null; const S = this.S, P = S.player, F = g.fan; POSE.action = 'none'; POSE.lean = 0;
    const H = g.post0, off = Math.hypot(H.x - g.x, H.z - g.z), busy = !!g.lure; if (busy) S.guards._walk(g, g.lure, WALK, dt); else if (off > NEAR) S.guards._walk(g, H, WALK, dt); else {
      g.vx = damp(g.vx, 0, 10, dt); g.vz = damp(g.vz, 0, 10, dt); g.moved = 0; g.x = damp(g.x, H.x, 4, dt); g.z = damp(g.z, H.z, 4, dt); const c = (this.t + (g.hand > 0 ? 0.25 : 0)) % (AWAY + LOOK); g.eye = c > AWAY; // 先朝外看，再一起回头盯车尾
      g.yaw = dampAngle(g.yaw, g.eye ? Math.atan2(this.bay.x - g.x, this.tail + 0.8 - g.z) : g.hand * (1.15 + Math.sin(this.t * 1.7) * 0.3), g.eye ? 5 : 4, dt);
    } if (busy || off > NEAR) g.eye = false;
    F.range = g.blind > 0 ? 0 : S.vis(g); F.mesh.visible = F.range > 0.3; if (F.mesh.visible) F.update(S.grid, g.x, g.z, g.yaw);
    const see = S.phase === 'play' && this.hot > 0 && !P.grab && P.inv <= 0 && g.blind <= 0 && F.range > 0 && F.sees(S.grid, g.x, g.z, g.yaw, P.pos.x, P.pos.z); g.see = clamp(g.see + (see ? dt : -dt), 0, 1); F.mat.color.setRGB(1, 0.84 - g.see * 1.6, 0.42 - g.see); if (g.see > KEEN) this._spot(g); return POSE;
  }
  /** 看见你伸手了：扣三秒，两个一起追 */
  _spot(g) {
    const S = this.S; this.n.seen++; for (const o of this.men) if (o.state === 'watch') { o.see = 0; S.guards._alert(o); } S.mods.call('guard', g, 'seen'); S.noise(K.noise, L('押运员看见你拿钱了', 'The escort saw you'), S.player.pos, 'spotted'); if (!S.player.busy?.stay) S.cancelBusy();
  }
  guard(g, what) {
    if (g.truck !== this) return; if (what === 'chase' && !this.S.alarm) g.left = K.chase; if (what === 'lost') { this.n.lost++; this._post(g); } // 追不上就回去站着
  }
  _post(g) { g.state = 'watch'; g.see = 0; g.think = 0; g.eye = false; if (g.post0) g.post0.ver = -1; }
  /** 铃响：跟别的保安一样追，算进名额 */
  _bell() { if (this.st === 'wait') { this.st = 'off'; return; } for (const g of this.men) { g.inCap = true; if (g.state === 'watch') this.S.guards._alert(g); } }

  leave() { if (this.sh) this.sh.n = 0; this.S.audio.loop('engine', 0); } // 剩下的不算这家银行没搬完的
  dispose() { this.S.audio.loop('engine', 0); this.truck?.dispose(); }
}
