// 吞金港：雨夜码头六只集装箱，舱单写着六样货，不说哪箱是哪箱。看线索、敲箱听轻重，推出值钱的三只，用吊车吊到门口开。
//   箱子：yard（在原地）→ air（吊着）→ open（在落箱区开了）。known 0 没敲过 / 1 轻 / 2 中 / 3 沉。纯推理，没有运气：出题保证「线索 + 全敲一遍」只剩一种摆法。
//   雷：每 14–22 秒一次，先闪 0.6 秒再响。敲的时候撞上雷就听不清，得重敲；看见闪光先停手。带听诊器的不怕雷。
//   雨地：松手多滑一截，推车难刹住，保安扑空有三成会自己摔一跤。舱里是干的。
// 吊车的规则在 portCrane.js，看得见的在 portView.js，图外的海在 portSea.js，右上角那张舱单在 portHud.js；数字在 tune/special.js 的 CRANE。
import * as THREE from 'three';
import { L } from '../../../i18n.js';
import { CARGO, SAY } from '../../../data/special.js';
import { CRANE } from '../../../data/tune.js';
import { goldAnchor } from '../../../art/special/port.js';
import { haptics } from '../../../core/haptics.js';
import { clamp, makeRng } from '../../../core/util.js';
import { weight } from '../../../game/portPuzzle.js';
import { Crane, HD, HW, TALL } from './portCrane.js';
import { Sheet } from './portHud.js';
import { Sea, bare, wipe } from './portSea.js';
import { PortView } from './portView.js';
import { WORDS } from './portSheet.js';
import { Talk, Teach, hum, say, sound } from './kit.js';

const C = CRANE, SAID = SAY.port, _a = new THREE.Vector3(), HEARD = [null, ['轻的，嗡嗡响', 'Light. It rings'], ['不轻不重', 'Medium. Something rolls'], ['沉的，闷闷的', 'Heavy. A dull thud']], SFX = [null, 'pt_light', 'pt_mid', 'pt_heavy'], TAPS = [0.05, 0.45, 0.85]; // TAPS：三声各在第几秒，和声音对上

/** 雷：闪光 → 0.6 秒 → 响。step() 返回 'flash' | 'boom' | null */
export class Storm {
  constructor(rng) { this.rng = rng; this.t = 0; this.n = 0; this.lit = false; this._next(); }
  _next() { this.t = 0; this.lit = false; this.at = C.thunder[0] + (C.thunder[1] - C.thunder[0]) * this.rng(); }
  /** 离响雷还有几秒 */
  get left() { return this.at - this.t; }
  step(dt) { this.t += dt; if (this.t >= this.at) { this.n++; this._next(); return 'boom'; } if (!this.lit && this.t >= this.at - C.flash) { this.lit = true; return 'flash'; } return null; }
}

export default class Port {
  static order = 100;
  static words = WORDS;
  constructor(S) {
    const sp = S.run.sp, G = S.grid, map = S.level.map, R = map.crane, slots = S.level.slots.cbox || [], M = this; this.S = S; this.first = sp.first !== false; this.goods = sp.list; this.talk = new Talk(S); this.rng = makeRng((S.run.seed ^ 0x7b0a) >>> 0); this.storm = new Storm(this.rng); this.knocks = 0; this.focus = null; this.gl = { m: C.slide, brake: 1 }; this.deaf = 0; this.lift1 = 0;
    this.list = map.boxes.map((b, i) => ({ i, no: b.no, x: G.X(b.at[0]), z: G.Z(b.at[1]), y: 0, tilt: 0, id: sp.at[i], w: weight(sp.at[i]), st: 'yard', known: 0, k: 0, t: 0, q: 0, solid: slots[i]?.solid }));
    this.clues = sp.clues.map((c) => ({ ...c })); if (sp.more && S.run.kit.crew.some((c) => c.id === 'hacker')) this.clues.push({ ...sp.more, tip: true }); // 黑客多打听来一条
    this.board = { x: G.X(map.board[0]), z: G.Z(map.board[1]) }; this.desk = { x: G.X(R.cab[0]), z: G.Z(R.cab[1]) }; this.crane = new Crane(this, this.desk, { x: G.X(R.drop[0]) - 0.6, z: G.Z(R.drop[1]) }, { x: G.X(R.rail.x1) + 2.5, z: G.Z(R.rail.z0) });
    S.mods.provide('port', {
      boxes: this.list.map((c) => ({ no: c.no, x: c.x, z: c.z, get st() { return c.st; }, get known() { return c.known; } })), knock: (no, sec) => M.knock(M.list[no - 1], sec), clues: this.clues, list: this.goods, first: this.first,
      crane: { x: this.desk.x, z: this.desk.z, get left() { return M.crane.left; }, get sel() { return M.crane.on ? M.crane.sel + 1 : 0; }, get busy() { return M.crane.busy; } }, get thunder() { return M.storm.lit; }, get opened() { return M.list.filter((c) => c.st === 'open').map((c) => ({ no: c.no, id: c.id })); },
    });
  }

  // ---------------------------------------------------------------- 搭场景
  build() {
    const S = this.S, I = S.interact, V = S.level.trophy; this.L0 = S.light.L; S.light.L = { ...this.L0, hemi: [...this.L0.hemi], sun: { ...this.L0.sun } }; this.env0 = S.light.env0; // 闪电要改灯光表：换成自己的一份，公用那份不动
    this.sea = new Sea(S); bare(S); wipe(S, this.list.map((c) => [c.x - HW, c.z - HD, c.x + HW, c.z + HD])); this.view = new PortView(this); for (const c of this.list) c.target = I.add(this._box(c)); I.add(this._desk());
    if (V && !V.taken) { const m = goldAnchor(); m.position.copy(V.mesh.position); V.mesh.removeFromParent(); S.level.root.add(m); S.areas?.own(m, V.x, V.z); V.mesh = m; } // 镇店货换成纯金船锚
    const P = S.player.pos, near = (q, r) => Math.hypot(P.x - q.x, P.z - q.z) < r, box = (r) => this.list.some((c) => c.st === 'yard' && this.gap(c, P.x, P.z) < r); if (this.first) this.teach = new Teach(S, [
      { title: say(SAID.teach[0]), text: L('牌子和右上角写着六样货、三条线索。带 $ 的值钱，想吊的就是它们', 'The board and the sheet up top list six goods and three clues. Go for the ones marked $'), when: () => near(this.board, 5) || box(2), ok: () => S.t - (this.t0 ??= S.t) > 8 || this.knocks > 0 || this.crane.on },
      { title: say(SAID.teach[1]), text: L('贴着箱子按住动作键。三道杠是沉的，一道是轻的，对着舱单猜', 'Hold Use against a box. Three bars is heavy, one is light. Match it to the sheet'), when: () => box(2.6) || near(this.desk, 3.4), ok: () => this.knocks > 0 || this.crane.left < C.lifts },
      { title: say(SAID.teach[2]), text: L(`猜准了，去黄色操作台选号码。每吊一次，保安早到 ${C.sec} 秒，吊错了早到 ${C.sec + C.miss} 秒`, `Pick its number at the yellow desk. Each lift brings security ${C.sec}s closer. A wrong box, ${C.sec + C.miss}s`), when: () => this.knocks > 1 || near(this.desk, 3.4), ok: () => this.crane.left < C.lifts },
    ]);
  }
  hud() { this.sheet = new Sheet(this); }
  start() { this.lift1 = 0; this.S.audio.warmPlace?.('port'); }
  /** 人到箱子边上还有几米 */
  gap(c, px, pz) { return Math.hypot(Math.max(Math.abs(px - c.x) - HW, 0), Math.max(Math.abs(pz - c.z) - HD, 0)); }
  says(text, x, z, kind = 'info', size = 1.1) { this.S.ui.floatAt(_a.set(x, 2.6, z), this.S.camera, text, kind, size); }

  // ---------------------------------------------------------------- 敲箱
  get need() { return this.S.run.kit.has.steth ? C.steth : C.knock; }
  _box(c) {
    const S = this.S; return {
      x: c.x, z: c.z, y: TALL + 0.9, r: C.knockR, pri: -0.1, kind: 'cbox', crate: c, mode: 'hold', ic: 'rm_ear', touch: L('敲', 'Knock'), near: (px, pz) => this.gap(c, px, pz),
      ready: (t) => {
        if (c.st !== 'yard' || c.known || S.carry.toss.on) return 0; t.val = 0; t.busy = false; if (S.player.held) return S.interact.busy(t, 0); t.verb = L(`敲敲 ${c.no} 号箱`, `Knock on box ${c.no}`); t.sub = this.deaf > 0 ? say(SAID.thunder) : this.storm.lit && !S.run.kit.has.steth ? L('要打雷了，等一下', 'Thunder coming. Wait') : L('听听是沉是轻', 'Heavy or light?'); return 1;
      },
      down: () => { c.k = 0; this.cut = false; if (this.deaf <= 0) this._sound(c); }, hold: (t, dt) => this._knock(c, t, dt), up: (t) => { if (!c.known && c.k > 0 && c.k < 1) this._hush(c); c.k = 0; t.prog = 0; },
      break: () => { S.audio.play('clank', { vol: 1, rate: 0.8 }); this.says(L('当——', 'Clang'), c.x, c.z); }, // 大铁锤：砸不开，也听不出什么
    };
  }
  _sound(c) { this.S.interact.got = true; sound(this.S, SFX[c.w], { vol: 0.95, rate: clamp(C.knock / this.need, 1, 1.25) }); }
  /** 松了手、雷盖住了：把还没出来的余音掐掉，答案不能白听 */
  _hush(c) { this.S.audio.play(SFX[c.w], { vol: 0.001, delay: 0.35 }); }
  _knock(c, t, dt) {
    const S = this.S, P = S.player; P.slow = 0.15; P.faceYaw = Math.atan2(clamp(P.pos.x, c.x - HW, c.x + HW) - P.pos.x, clamp(P.pos.z, c.z - HD, c.z + HD) - P.pos.z); if (this.deaf > 0) { c.k = 0; t.prog = 0; return; }
    if (this.cut) { this.cut = false; this._sound(c); } const was = c.k; c.k += (dt * S.mult.get('act')) / this.need; t.prog = Math.min(1, c.k); P.act('pick', 0.15); for (const at of TAPS) if (was * C.knock < at && c.k * C.knock >= at) { this.view.thump(c); haptics.feel('tick'); } if (c.k >= 1) this.knock(c);
  }
  /** 听出来了：箱顶的几道杠从此一直亮着，舱单上对得上的那几样一起闪 */
  knock(c) {
    if (!c || c.st !== 'yard' || c.known) return false; const S = this.S; c.known = c.w; c.k = 0; c.q = 0; c.t = 0; this.knocks++; S.bus.emit('port:knock', { no: c.no, w: c.w }); haptics.feel('pop'); S.audio.play('stepdone', { vol: 0.5, rate: 0.8 + c.w * 0.12 }); if (!this.sheet?.small) this.says(L(...HEARD[c.w]), c.x, c.z, 'gold', 1.25); this.sheet?.hint(c.w); // 手机上这行字正好压在亮起来的舱单上：轻重看舱单
    if (this.first && this.knocks < 4) { // 头几次把这一步的推理替他说出来
      const open = new Set(this.crane.done.map((q) => q.id)), m = this.goods.filter((id) => weight(id) === c.w && !open.has(id)), en = (id) => CARGO[id].name[1].replace(/^./, (q) => q.toLowerCase());
      S.ui.toast(m.length > 1 ? L(`${c.no} 号箱不是${m.map((id) => CARGO[id].name[0]).join('，就是')}`, `Box ${c.no} holds ${m.map(en).join(' or ')}`) : L(`${c.no} 号箱就是${CARGO[m[0]].name[0]}`, `Box ${c.no} must be ${en(m[0])}`), 'gold', 3600);
    }
    return true;
  }

  // ---------------------------------------------------------------- 雷
  _storm(dt) {
    this.deaf = Math.max(0, this.deaf - dt); const e = this.storm.step(dt); if (!e) return; const S = this.S; if (e === 'flash') { this.view.flash(); return; }
    sound(S, 'pt_thunder', { vol: 1 }); S.engine.shake(0.22); S.people.flinch(S.player.pos.x, S.player.pos.z, 6); const t = S.interact.active, c = t?.kind === 'cbox' ? t.crate : null; if (!c || c.known || S.run.kit.has.steth) return;
    this._hush(c); c.k = 0; c.q = 1.6; t.prog = 0; this.deaf = 0.9; this.cut = true; haptics.feel('bump'); this.says(L('轰隆——', 'BOOM'), c.x, c.z, 'bad', 1.5); this.talk.say(say(SAID.thunder), 4); S.bus.emit('port:thunder', { no: c.no });
  }

  // ---------------------------------------------------------------- 操作台
  _desk() {
    const S = this.S, K = this.crane; return {
      x: this.desk.x, z: this.desk.z, y: 2.1, r: 1.75, pri: 0.3, kind: 'crane', mode: 'tap', ic: 'winch', touch: L('开吊车', 'Crane'),
      ready: (t) => {
        t.val = 0; t.busy = false; if (S.carry.toss.on) return 0; if (K.busy) { t.verb = L(`正在吊 ${K.cur.no} 号箱`, `Lifting box ${K.cur.no}`); t.sub = L('可以先去忙别的', 'You can walk away'); return 2; }
        if (K.left <= 0) { t.verb = L('没电了', 'Out of power'); t.sub = L('三次都吊完了', 'All three lifts used'); return 2; } if (S.player.held) return S.interact.busy(t, 0); t.verb = L('打开吊车', 'Run the crane'); t.sub = say(SAID.lift, K.left); return 1;
      },
      down: () => { if (K.enter()) S.interact.got = true; },
    };
  }
  label(n) { if (!this.crane.on) return undefined; return n === 'action' ? { text: L('吊', 'Lift'), ic: 'winch' } : n === 'throw' ? { text: L('退出', 'Back'), ic: 'close' } : { text: '', ic: 'bag', busy: true }; }
  /** 选箱时被看见：手立刻从操作台上拿开 */
  guard(g, what) {
    if ((what === 'seen' || what === 'chase') && this.crane.on) this.crane.exit();
    if (what !== 'miss' || !this.wet(g.x, g.z) || this.rng() >= C.fall) return; const S = this.S; S.guards.down(g, C.fallT / (g.kind === 'swat' ? 0.6 : 1), 'slip', g.vx * 1.15, g.vz * 1.15, 2.4); S.audio.play('rl_slip', { vol: 0.9 }); S.audio.play('rl_splash', { vol: 0.6, rate: 1.2 });
    S.fx.emit('water', _a.set(g.x, 0.15, g.z), 14, { speed: 2.6, up: 3 }); S.ui.floatAt(_a.set(g.x, 2.3, g.z), S.camera, L('哧溜——', 'Whoops!'), 'good', 1.2); S.bus.emit('port:slip', {});
  }
  /** 箱子离了地：原来那块地能走了，墙上的提示也收掉 */
  away(c) { c.target.gone = true; this.S.interact.remove(c.target); }
  opened(c, big) {
    const S = this.S; this.sheet?.found(c.id); this.view.opened(c); if (c.id === 'gold') this.talk.say(say(SAID.found)); else if (c.id === 'tub') this.talk.say(say(SAID.tub)); if (big) S.hitStop(0.06);
    if (this.first && !this.crane.left) this.teach?.stop();
  }

  // ---------------------------------------------------------------- 每帧
  /** 淋得着雨的地方：院子和码头；舱里是干的 */
  wet(x, z) { const f = this.S.grid.floorAt(x, z); return f === '.' || f === ',' || f === 'w'; }
  update(dt) {
    const S = this.S, live = S.phase === 'play', P = S.player; for (const c of this.list) { c.t += dt; if (c.q > 0) c.q = Math.max(0, c.q - dt); } if (live) { this._storm(dt); this.crane.update(dt); this._slick(); this.talk.update(); this.teach?.update(dt); }
    let f = null, d = 1.9; for (const c of this.list) if (c.st === 'yard') { const g = this.gap(c, P.pos.x, P.pos.z); if (g < d) { d = g; f = c; } } this.focus = this.crane.on ? this.list[this.crane.sel] : f; // 舱单上点亮哪一只
    const out = this.wet(P.pos.x, P.pos.z); hum(S, 'pt_rain', live ? (out ? 0.85 : 0.4) : 0); hum(S, 'pt_crane', live ? this.crane.hum * 0.8 : 0); this.view.update(dt); this.sea.update(dt); this.sheet?.update(dt);
  }
  /** 雨地：松手多滑一截；穿着溜冰鞋的再多滑一米；推着车抓地只剩七成 */
  _slick() {
    const S = this.S, P = S.player, on = this.wet(P.pos.x, P.pos.z), g = P.glide; if (on && !g) P.glide = this.gl; else if (on && g !== this.gl && !g.rain) { P.glide = { ...g, m: g.m + 1, rain: g }; } else if (!on && g === this.gl) P.glide = null; else if (!on && g?.rain) P.glide = g.rain;
    const cart = on && P.held?.kind === 'push'; if (cart !== this.cart) { this.cart = cart; if (cart) S.mult.set('grip', 'port', C.brake); else S.mult.clear('grip', 'port'); }
  }
  alarm() { this.teach?.stop(); }
  leave() { const S = this.S; this.crane.exit(true); this.teach?.stop(); hum(S, 'pt_rain', 0); hum(S, 'pt_crane', 0); S.run.port = { crates: this.crane.done.length + (this.crane.cur?.st === 'air' ? 1 : 0), knocks: this.knocks, opened: this.crane.done.map((c) => c.id) }; }
  dispose() { const S = this.S; if (this.L0) { S.light.L = this.L0; S.light.env0 = this.env0; } hum(S, 'pt_rain', 0); hum(S, 'pt_crane', 0); this.view?.dispose(); this.sea?.dispose(); }
}
