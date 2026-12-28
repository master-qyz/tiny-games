// 老物件的底子：十二件都 extends 它。放在哪、三晚怎么出、怎么拿、怎么绑上车顶、没带走怎么算，全在这里；每件自己的脾气写在自己的文件里。
// 一晚最多一件（run.relic，由 game/relics.js 定）。拿它不响铃、不占车位、不会坏，保安不没收，伙计不碰。
// 抱着走的就是地上一件普通散货（S.items.loose + carry.hug），推着走的就是一件大件（S.heavy.add）：放下、捡起、翻窗、绞盘、装车都走引擎现成的，这里不另做一套。
// 三晚：第一晚只有它自己的声音；第二晚对讲机说在哪间；第三晚店主站在门口招手，走近了他来开门，之后哪怕被抓也算到家。盖板上的波纹归 rooms/hints.js，它读 S.api.relic。
import * as THREE from 'three';
import { L } from '../../../i18n.js';
import { RELIC } from '../../../data/tune/rooms.js';
import { RELICS, SHOPS } from '../../../data/street.js';
import { keeperOf } from '../../../data/cast.js';
import { toyMat } from '../../../art/materials.js';
import { relicGeo, RELIC_SHAPE } from '../../../art/relics.js';
import { Folk } from '../../../street/people/folk.js';
import { clamp } from '../../../core/util.js';
import { FRONT } from '../../items.js';

const _v = new THREE.Vector3(), FLAT = { roof: [0, 0, 0, 0, 0] }, NEAR = 3; // NEAR：开车那一刻离车多近算带上了
const SIGHT = 9, AWAY = 5.6, GONE = 15, EYE = { h: 1.4 }; // 多近算看见它；店主跑多快、离人多远就不画了；一米四以下的柜台桌子不挡眼
const MASH = 0.5; // 挣脱以后多少秒里点按不推它

/** 第三晚来开门的人。没有碰撞、保安不理他；铃一响就往外跑 */
class Keeper {
  constructor(R) { this.R = R; this.S = R.S; this.who = keeperOf(R.rid) || 'guard'; this.m = Folk.make(this.who); this.S.scene.add(this.m.root); this.S.warm.push(this.m.root); this.x = this.z = 0; this.yaw = 0; this.path = null; this.i = 0; this.speed = 0; this.act = 'wave'; this.t = 0; this.callT = 1.2; this.done = false; this.v = new THREE.Vector3(); }
  put(x, z) { this.x = x; this.z = z; this.m.root.position.set(x, 0, z); }
  say(text, kind = 'info', size = 1.25) { this.m.root.updateMatrixWorld(true); this.S.ui.floatAt(this.m.head(this.v).setY(this.m.height + 0.55), this.S.camera, text, kind, size); this.t = 1.4; }
  update(dt) {
    const S = this.S, P = S.player.pos, d = Math.hypot(P.x - this.x, P.z - this.z); if (!this.m.root.visible) return; this.t = Math.max(0, this.t - dt); this.speed = 0;
    if (this.path) this._run(dt, d);
    else {
      this.yaw = Math.atan2(P.x - this.x, P.z - this.z); this.act = this.done ? (this.t > 0 ? 'cheer' : 'idle') : 'wave';
      if (!this.done && S.phase === 'play') { if (d < RELIC.night3R && S.grid.los(P.x, P.z, this.x, this.z, 0.05, EYE)) { this.done = true; this.R._friend(this); } else if (d < 12 && (this.callT -= dt) <= 0) { this.callT = 3.4; S.audio.play('rl_psst', { vol: clamp(1.2 - d / 12, 0.2, 1) }); this.say(L('这边，这边！', 'Over here!'), 'info', 1.05); } }
    }
    this.m.root.position.set(this.x, 0, this.z); this.m.root.rotation.y = this.yaw; this.m.animate(dt, { speed: this.speed, act: this.speed ? null : this.act, talk: this.t > 0.4 ? 0.8 : 0 });
  }
  /** 往外跑：正门、侧窗哪个走得通走哪个；都走不通就缩在原地 */
  flee(shut = false) {
    const S = this.S, G = S.grid, F = G.front, to = { x: F.x, z: F.z - 1.6 }, yard = { x: G.van.x, z: G.van.rear + 1.4 }; if (shut && this.path && G.isYard(this.x, this.z)) return;
    const p = G.path(this.x, this.z, to.x, to.z) || G.path(this.x, this.z, yard.x, yard.z); if (!this.path) this.say(L('先走一步！', "That's my cue!"), 'info', 1.1); this.done = true;
    if (!p) { this.path = null; this.act = 'idle'; return; } const e = p[p.length - 1], away = e.x < G.van.x ? -1 : 1; p.push({ x: e.x + away * 9, z: e.z - 1 }); this.path = p; this.i = 1; // 到了街上往离车远的那头跑，不挡着装车
  }
  _run(dt, d) {
    let left = AWAY * dt; while (left > 0 && this.i < this.path.length) { const q = this.path[this.i], dx = q.x - this.x, dz = q.z - this.z, l = Math.hypot(dx, dz); if (l <= left) { this.x = q.x; this.z = q.z; left -= l; this.i++; } else { this.x += (dx / l) * left; this.z += (dz / l) * left; this.yaw = Math.atan2(dx, dz); left = 0; } }
    this.speed = AWAY; if (this.i >= this.path.length || (d > GONE && this.S.grid.isYard(this.x, this.z))) this.m.root.visible = false;
  }
  dispose() { this.m.dispose(); }
}

export class Relic {
  static order = 900;
  /** 子类写 constructor(S) { super(S); … }。id 不用传：装的就是今晚那一件。this.id 是插件名（relic/pot，装的时候写上去的），哪一件要看 this.rid */
  constructor(S, id = S.run.relic?.id ?? 'pot') {
    this.S = S; this.rid = id; this.D = RELIC[id] || RELIC.pot; this.K = RELICS[id]; this.name = this.K.name; this.night = S.run.relic?.night ?? 1; this.push = this.D.how === 'push'; this.shape = RELIC_SHAPE[id] || FLAT;
    /** hint 还没见着 · seen 见着了 · held 在手上 · down 拿起过、又放下了 · roof 上了车顶 */
    this.state = 'hint'; this.room = S.run.hand?.relicRoom ?? null; this.item = null; this.p = null; this.L = null; this.x = this.z = 0; this.moved = false;
    this.tuneT = 0.6; this.sayT = 0; this.dockT = 0; this.dockAt = -9; this.told = 0; this.lostT = 0; this.squash = 0; this.keeper = null; this.calm = false; const R = this;
    S.mods.provide('relic', { id, night: this.night, room: this.room, name: this.name, get state() { return R.state; }, get mesh() { return R.box; }, get x() { return R.x; }, get z() { return R.z; }, get item() { return R.item; }, pick: () => R.pick(), put: (how) => R.put(how) });
    S.bus.on('loaded', (c) => { if (c.item === this.item) this._roof(); }); S.bus.on('took', (it) => { if (it === this.item) this._tag(); });
  }
  /** 正拿着（抱着、扛着，或者推着） */
  get held() { const h = this.S.player.held; return !!h && (h.item === this.item || (!!this.p && h.p === this.p)); }

  // ---------------------------------------------------------------- 进场
  /**
   * 三层：box 引擎拿去搬、拿去绑的那一层，位置每帧由引擎写；body 自己的姿势（扣在头上、倒扣着绑、一颠一颠）；mesh 模型。
   * 抱着走的不进全场合批：抱在身前的东西要排在主角剪影之后画，所以自己占一次绘制；推着走的跟别的大件一样进合批，不多花
   */
  build() {
    const S = this.S; this.box = new THREE.Group(); this.box.name = 'relic'; this.body = new THREE.Group(); this.box.add(this.body); this.mesh = this.part(relicGeo(this.rid)); this.dress?.();
    const lid = S.areas.rooms.find((r) => r.id === this.room), at = (this.night === 3 && this._door(lid)) || this._spot(); this._put(at);
    if (this.night === 3) { this.keeper = new Keeper(this); const k = at.keeper || this._door(lid, true)?.keeper || { x: at.x + 1.2, z: at.z }; this.keeper.put(k.x, k.z); }
  }
  /** 给身上添一块网格（配玩具材质），默认跟着 body 走 */
  part(geo, to = this.body) { const m = new THREE.Mesh(geo, toyMat); m.castShadow = m.receiveShadow = true; if (!this.push) { m.renderOrder = FRONT; m.userData.solo = true; } to.add(m); return m; }
  /** 牌桌给它留的那个点位 */
  _spot() { const l = this.S.level.plan.loot.find((q) => q.kind === 'relic'), s = this.S.grid.start; return l ? { x: l.x, z: l.z, yaw: l.yaw } : { x: s.x, z: s.z - 2, yaw: 0 }; }
  /**
   * 第三晚站在哪扇门外头：挑门外是公共地方、离正门近的那扇。店主在门一边，不挡道。
   * 那间没锁的话他已经把东西搬出来了，搁在门的另一边（at.x at.z）；锁着的只要店主的位置，东西还在屋里。
   * 门在屋子北墙上的，外头那一截被墙挡着（镜头在南边），站远一点才看得见
   */
  _door(r, only = false) {
    const S = this.S, G = S.grid; if (!r?.lid || (r.locked && !only)) return null; const rad = this.push ? this.D.r : 0.42, f = G.distField(G.van.x, G.van.rear + 1.4, rad), fit = (x, z, q) => !S.areas.at(x, z)?.lid && G.los(x, z, x, z + 0.001, q) && G.dist(f, x, z) < 1e4 && !busy.some((b) => Math.hypot(b[0] - x, b[1] - z) < b[2] + q);
    const busy = [...S.level.plan.loot.filter((l) => l.kind !== 'relic').map((l) => [l.x, l.z, 0.4]), ...(S.people?.list || []).flatMap((p) => [[p.x, p.z, 0.4], [p.hx, p.hz, 0.4]])]; // 别站在钱袋上，也别和躲着的职员叠在一起
    const out = r.doors.map((d) => ({ d, k: G.dist(f, d.x - d.nx * 1.2, d.z - d.nz * 1.2) })).filter((q) => q.k < 1e4 && !S.areas.at(q.d.x - q.d.nx * 1.2, q.d.z - q.d.nz * 1.2)?.lid).sort((a, b) => a.k - b.k);
    for (const { d } of out) {
      const spot = (s, q, taken) => { for (const o of d.nz > 0 ? [1.9, 1.6, 2.3, 1.2] : [0.95, 1.25, 1.6, 2]) for (const w of [0.55, 0.9, 1.3, 0]) { const u = s * (d.n + w), x = d.x - d.nx * o + (d.nz ? u : 0), z = d.z - d.nz * o + (d.nx ? u : 0); if (fit(x, z, q) && !(taken && Math.hypot(taken.x - x, taken.z - z) < q + 0.5)) return { x, z }; } return null; };
      const keeper = spot(1, 0.38) || spot(-1, 0.38); if (!keeper) continue; if (only) return { keeper }; const at = spot(-1, rad + 0.05, keeper) || spot(1, rad + 0.05, keeper); if (at) return { ...at, yaw: Math.atan2(-d.nx, -d.nz), keeper, out: true };
    }
    return null;
  }
  _put({ x, z, yaw, out = false }) {
    const S = this.S, D = this.D, src = S.level._src('relic', x, z); this.x = x; this.z = z; this.out = out; this.item = S.take.lay('relic', { ...src, slots: 0, v: 0 }); this.item.q = undefined; // 它没有“完好几成”这回事
    if (this.push) {
      this.p = S.heavy.add({ type: 'relic', x, z, yaw, r: D.r, v: D.v, slots: 0, base: 0, mesh: this.box, src, heft: 0, onGrab: () => { S.heavy.jack.visible = false; this._tag(); }, onDock: () => this._dockP(), onBump: (p, v) => (v >= (D.bump ?? 0) ? !!this.bump?.(v) : true), onRam: this.ram ? (_p, g) => this.ram(g) : undefined, steer: this.steer ? (_p, dt) => this.steer(dt) : undefined });
    } else { S.items.root.add(this.box); this.L = S.items.drop(this.item, x, 0, z, 0, 0, 0, { rest: true, hold: 0, spin: 0, yaw, h: { type: 'relic', mesh: this.box } }); }
    this._veil();
  }
  /** 那间还盖着就不画 */
  _veil() { const on = this.state !== 'hint' || !this.S.areas.under(this.x, this.z); if (this.box.visible !== on) this.box.visible = on; return on; }
  hud() { this.chip = this.S.hud.chip({ icon: 'rl_any', at: 'tl', cls: '.rl' }); this.chip.el.title = this.name; this.chip.on(false); if (this.tap) this._tapTarget(); }
  start() { this.on = true; this.nightT = RELIC.night2; this.mashT = 0; }

  // ---------------------------------------------------------------- 每帧
  update(dt) {
    const S = this.S, P = S.player; if (!this.on) return; this.sayT -= dt; this.mashT = P.grab ? MASH : this.mashT - dt; this.keeper?.update(dt); this.squash = Math.max(0, this.squash - dt * 4); this._pose(dt);
    if (S.phase !== 'play') { this._quiet(); return; } if (this.state === 'roof') return;
    if (this.night === 2 && this.nightT > 0 && (this.nightT -= dt) <= 0) this._radio();
    const held = this.held; if (held && this.state !== 'held') this._got(); else if (!held && this.state === 'held') this._dropped();
    const o = held && !this.p ? P.pos : this.p || this.L; if (o) { this.x = o.x; this.z = o.z; }
    if (this.state === 'hint') this._look(); if (this.state === 'hint' || this.state === 'seen') this._tune(dt); if (!S.van.inZone(P.pos.x, P.pos.z)) this.dockT = 0;
    this.tick?.(dt, held, held ? (this.p ? Math.hypot(this.p.vx, this.p.vz) : P.speed) : 0); if (this.moved && !held) this._stuck(dt);
  }
  /** 看得见了：那间翻开了，人也离得不远 */
  _look() {
    const S = this.S, P = S.player.pos; if (!this._veil() || Math.hypot(P.x - this.x, P.z - this.z) > SIGHT || !(S.areas.at(P.x, P.z) === S.areas.at(this.x, this.z) || S.grid.los(P.x, P.z, this.x, this.z, 0.02, EYE))) return; this._seen();
  }
  _seen() {
    if (this.state !== 'hint') return; const S = this.S, shop = this.K.home === 'plaza' ? null : SHOPS[this.K.home].name; this.state = S.run.relic.state = 'seen'; this._veil(); this.chip?.on(true); this.squash = 1;
    const say = shop ? L(`${shop}的${this.name}！`, `${this.name} from ${shop}!`) : L(`广场上的${this.name}！`, `${this.name} from the plaza!`), en = S.engine, q = en.project(_v.set(this.x, this.shape.size?.[1] + 0.9 || 1.8, this.z), S.camera), off = q.z > 1 || q.x < 60 || q.x > en.w - 60 || q.y < 90 || q.y > en.h * 0.72;
    if (off) S.floatP(say, 'gold', 1.25); else S.ui.floatAt(_v, S.camera, say, 'gold', 1.35); /* 刚揭开盖子时它常在屏幕底下，字会压在背包条上：改冒在自己头顶 */ S.audio.play('rl_found'); S.fx.emit('star', _v.set(this.x, 0.9, this.z), 12, { speed: 2, up: 2.4 }); S.bus.emit('relic:seen', { id: this.rid, night: this.night });
  }
  /** 它自己的声音：越近越响，偏哪边耳朵就在哪边。盖着的屋里闷一点。隔多久一声、叫什么，子类写 sound = [名字, 秒] */
  _tune(dt) {
    if ((this.tuneT -= dt) > 0) return; const S = this.S, P = S.player.pos, d = Math.hypot(this.x - P.x, this.z - P.z), [name, every] = this.sound || ['rl_hum', 2.8]; this.tuneT = every * (0.85 + S.rng() * 0.3); if (d > RELIC.soundR) return;
    const near = 1 - d / RELIC.soundR; S.audio.play(name, { vol: (0.1 + 0.9 * near ** 1.4) * (S.areas.under(this.x, this.z) ? 0.75 : 1), pan: clamp((this.x - P.x) / 9, -0.8, 0.8) }); this.squash = Math.max(this.squash, 0.35); this.heard = true;
  }
  _radio() { const S = this.S, n = S.api.rooms?.names[this.room] ?? null; if (!n || S.alarm || this.state !== 'hint') return; S.hud.radio(L(`听，${n}有动静`, `Hear that? ${n[0].toUpperCase() + n.slice(1)}.`)); S.audio.play((this.sound || ['rl_hum'])[0], { vol: 0.4, delay: 0.9 }); }
  /** 店主开门：锁着的不用钻，没锁的他早把东西搬出来了 */
  _friend(k) { const S = this.S; k.say(this.out ? L('给你搬出来啦！', 'I dragged it out for you!') : L('就在里面！', "It's in here!"), 'gold', 1.45); S.audio.play('rl_friend'); if (!this.out) S.api.rooms?.open(this.room, 'friend'); if (this.out) this._seen(); }
  _pose() { const s = Math.sin(this.squash * Math.PI * 2) * 0.07 * this.squash; this.body.scale.set(1 - s * 0.6, 1 + s, 1 - s * 0.6); }
  _quiet() {}

  // ---------------------------------------------------------------- 拿起、放下
  _got() {
    const S = this.S, first = !this.moved; this._seen(); this.state = S.run.relic.state = 'held'; this.moved = true; this.L = null; this._tag(); if (this.p) this.item = this.p.it; else if (this.D.k && this.D.k !== 1) S.mult.set('move', 'relic', this.D.k);
    this.worn?.(true); S.audio.play('rl_lift'); if (first) S.ui.toast(L('不占车位，绑在车顶带回家', 'Takes no room. It rides home on the roof.'), 'info', 2600); S.bus.emit('relic:held', { id: this.rid, first });
  }
  /** 底下那条写它的名字，不写“老物件” */
  _tag() { const h = this.S.player.held; if (h) { h.name = this.name; h.icon = 'rl_any'; } }
  _dropped() { this.state = 'down'; this.S.run.relic.state = 'seen'; this.S.mult.clear('move', 'relic'); this.worn?.(false); this.squash = 1; if (!this.p) this.L = this.S.items.loose.find((l) => l.item === this.item) || null; }
  /** 东西刚离手（放下、被扑）：在引擎摆它之前先从头上摘下来 */
  dropped(it, _how, l) { if (it !== this.item) return; this.L = l; this.worn?.(false); }
  /** 放下。how：put 自己放的 | grab 被扑掉的 */
  put(how = 'put') { if (!this.held) return false; if (how === 'grab' && !this.p) this._spill(); else this.S.carry.release(how); return true; }
  /** 直接拿到手里（剧本、机器人用）。手里有东西就不拿 */
  pick() { const S = this.S; if (S.player.held || this.state === 'roof') return false; if (this.p) { S.heavy.grab(this.p); return true; } const l = this.L; if (!l || l.gone) return false; S.items.remove(l, true); S.carry.hug(S.take.lock(l.item), this.box); return true; }
  /** 被扑到：落在脚边不到一米，不撒、不罚、不没收 */
  _spill() {
    const S = this.S, P = S.player, p = P.pos; P.held = null; let a = P.yaw + Math.PI, n = 0; while (n++ < 8 && !S.grid.los(p.x, p.z, p.x + Math.sin(a) * 0.9, p.z + Math.cos(a) * 0.9, 0.3)) a += 0.8; // 挑一个没有墙的方向
    S.carry._drop(this.item, 'grab', p.x, 0.8, p.z, Math.sin(a) * 0.9, 2.2, Math.cos(a) * 0.9, { h: { type: 'relic', mesh: this.box }, hold: 0.4, spin: 0, yaw: P.yaw });
  }
  grabbed() { if (this.held && !this.p) this._spill(); }
  /** 被扑中之前问一声：子类的 hit(g) 返回真 = 它替你挡了 */
  caught(g) { return this.held && g.kind !== 'dog' && !!this.hit?.(g); }
  /** 滚到够不着的地方三秒，就让它蹦回最近一处走得到的空地 */
  _stuck(dt) {
    const l = this.L; if (!l?.rest || l.gone || this.S.areas.under(l.x, l.z)) return; if ((this.lostT += dt) < 3) return; this.lostT = 0;
    const S = this.S, f = S.crew.field(), k = S.grid.node(f.nav, l.x, l.z); if (k < 0 || f[k] >= 1e8 || Math.hypot(S.grid.nodeX(f.nav, k) - l.x, S.grid.nodeZ(f.nav, k) - l.z) > 0.8) S.items._settle(l);
  }

  // ---------------------------------------------------------------- 提示
  prompt(t) {
    const S = this.S, mine = (t.loose && t.L && t.L.item === this.item) || (this.p && t.p === this.p);
    if (!mine) { if (t.loose && t.ic === 'rl_any') t.ic = 'fragile'; if (t.kind === 'leave' && t.rd && this.state !== 'roof' && this._beside()) t.sub = L(`${this.name}也一起带走`, `${this.name} comes along`); return; }
    if (this.p && this.mashT > 0) t.rd = 0; /* 挣脱时连按的那几下不算推它：不然刚脱身又被一件重东西粘住 */ if (!t.rd) return; this.near = t; this.nearAt = S.t; if (S.tut) S.tut.cool = Math.max(S.tut.cool || 0, S.t + 0.3); /* “奔跑会掉价”那张讲解卡说的是名画，不是它 */ if (S.player.held) { t.rd = 2; t.verb = L('先放下手里的', 'Put that down first'); return; }
    t.rd = 1; t.busy = false; t.val = 0; t.verb = this.p ? L(`推走${this.name}`, `Push ${this.low}`) : L(`抱起${this.name}`, `Pick up ${this.low}`); t.sub = L('不响铃，不占车位', 'No alarm, no room needed'); if (this.p) t.touch = L('推走', 'Push it'); else { t.ic = 'rl_any'; t.touch = L('抱起', 'Hug'); }
  }
  /** 旁边还堆着钱袋、现金的时候：脸朝着它就先拿它 */
  prefer(best) {
    const t = this.near; if (!best || best === t || !t || this.nearAt !== this.S.t || this.S.player.held) return best; const P = this.S.player, dx = this.x - P.pos.x, dz = this.z - P.pos.z, l = Math.hypot(dx, dz) || 1; return (dx * Math.sin(P.yaw) + dz * Math.cos(P.yaw)) / l > 0.6 ? t : best;
  }
  /** 英文名放在句子中间，冠词小写 */
  get low() { return this.name.replace(/^The /, 'the '); }
  /** 按住 0.6 秒抱起来 */
  lift(t) { if (t.loose && t.L?.item === this.item) t.sec = RELIC.hold; }
  /** 抱着它、旁边又没别的事时，动作键归它（鹦鹉的“嘘”）。子类写 tap() 和 tapText(t) → 真 = 现在能按 */
  _tapTarget() {
    const P = this.S.player; this.S.interact.add({ get x() { return P.pos.x; }, get z() { return P.pos.z; }, y: 2.5, r: 9, pri: -2, kind: 'relic', mode: 'tap', ic: 'rl_any', touch: '', near: () => 0, ready: (t) => { if (!this.held || this.state === 'roof' || P.busy) return 0; t.val = 0; t.sub = ''; t.quiet = false; return this.tapText(t) ? 1 : 0; }, down: () => this.tap() });
  }

  // ---------------------------------------------------------------- 脾气
  /** 它弄出来的响声。一律从这里走：响声每次都算，飘字和“发脾气”的事件 1.2 秒内只出一次 */
  say(sec, text, kind = 'relic', at = null) {
    const S = this.S, loud = this.sayT <= 0; if (loud) { this.sayT = RELIC.sayCd; S.bus.emit('relic:temper', { id: this.rid, sec }); } if (text && loud && !(sec > 0)) S.ui.floatAt(this._over(), S.camera, text, 'info', 1.2);
    return sec > 0 ? S.noise(sec, loud ? text : '', at || _v.set(this.x, 0, this.z), kind) : null;
  }
  /** 它头顶上方一点 */
  _over(up = 0.5) { return _v.set(this.x, this.held && !this.p ? 2.4 : (this.shape.size?.[1] ?? 1) + up, this.z); }
  /** 保安离它多近 */
  _guards(r, fn) { for (const g of this.S.guards.list) if (g.state !== 'gone' && Math.hypot(g.x - this.x, g.z - this.z) <= r) fn(g); }

  // ---------------------------------------------------------------- 上车顶
  /** 站进装货区半秒，自动绑上去 */
  dock(dt) { if (!this.held || this.p) return false; this.dockT += dt; return this.dockT < RELIC.dockSec; }
  /** 推着的：引擎每帧来问，头半秒先别装 */
  _dockP() { const t = this.S.t; if (t - this.dockAt > 0.25) this.dockFrom = t; this.dockAt = t; return t - this.dockFrom < RELIC.dockSec; }
  /** 装上了：摆成绑在车顶的样子（两道绑带是 van.roofLoad 画的）。脾气到此为止 */
  _roof() {
    if (this.state === 'roof') return; const S = this.S, [x, y, z, rx, ry] = this.shape.roof; this.worn?.(false); this.state = 'roof'; S.run.relic.state = 'van'; S.mult.clear('move', 'relic'); this.calm = true; this.settle?.(); this.box.visible = true;
    this.body.position.set(x, y, z - (this.shape.size?.[2] < 1.2 ? 1.15 : 0)); /* 小件靠车尾绑，站在车后头就看得见 */ this.body.rotation.set(rx, ry, 0); this.squash = 0; this.L = null; this.chip?.on(true); this.chip?.set(L('在车顶', 'On roof')); this.chip?.kick('pop'); S.audio.play('rl_tie', { delay: 0.45 });
    S.ui.toast(L(`${this.name}绑上车顶了，带它回家`, `${this.name} is on the roof. Take it home.`), 'gold', 2600); S.bus.emit('relic:roof', { id: this.rid });
  }
  /** 它就在车边上（车尾和两侧都算） */
  _beside() { const V = this.S.van.at, dz = this.z - V.rear; return this.moved && Math.hypot(Math.max(0, Math.abs(this.x - V.x) - 1), Math.max(0, dz, -5 - dz)) < NEAR; }
  /** 开走或被抓：车边上的顺手带走；第三晚怎么样都算到家 */
  leave(ok) {
    const S = this.S; if (ok && this.state !== 'roof' && this._beside()) this._toss(); if (this.state !== 'roof' && this.state !== 'hint') S.run.relic.state = this.held ? 'held' : 'seen'; if (this.night === 3) S.run.relic.state = 'van'; this._quiet();
  }
  _toss() {
    const S = this.S, from = _v.copy(this.box.getWorldPosition(_v)).clone(); this.worn?.(false); if (this.p) { S.heavy._stow(this.p, { dur: 0.35 }); return; }
    if (this.held) S.player.held = null; else if (this.L && !this.L.gone) S.items.remove(this.L, true); S.van.load(this.item, { from, h: { type: 'relic', mesh: this.box }, dur: 0.35, arc: 0.5, spin: 0 });
  }
  alarm() { this.keeper?.flee(); this.ring?.(); }
  cut() { this.keeper?.flee(true); }
  dispose() { this._quiet(); this.keeper?.dispose(); }
}
