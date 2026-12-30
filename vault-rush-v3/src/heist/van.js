import { F, plantBank } from '../art/wheelFit.js';
// 装卸口：面包车、按格子装、换货、绑车顶、切出拖斗、驶离动画。车厢里怎么摆在 stack.js，换货算账在 game/slots.js
import * as THREE from 'three';
import { LOOT } from '../data/loot.js';
import { L } from '../i18n.js';
import { DEAL, OVER } from '../data/tune.js';
import { plan, planOver } from '../game/slots.js';
import { itemValue, pieces } from '../game/price.js';
import { clamp, damp, easeInOut, lerp } from '../core/util.js';
import { createVan } from '../art/vehicles.js';
import { vanLevels } from '../data/stages.js';
import { toyTier } from '../art/toyShader.js';
import { slotsOf } from './take.js';
import { Stack, Roof, small } from './stack.js';

const _v = new THREE.Vector3(), _w = new THREE.Vector3();
const NEW = () => ({ hoop: false, board: false, far: false, perfect: false, breath: false, through: false, chain: 0, close: false });
const BIG = new Set(['push', 'winch']); // “大件”

export class VanDock {
  constructor(S) {
    this.S = S; const v = (this.at = S.grid.van), st = S.run.stats, kit = S.run.kit;
    this.van = createVan({ shell: kit.shell }); this.van.setLevel(0, vanLevels(S.state)); this.shell = kit.shell; if (kit.name) this.van.setLabel(kit.name);
    this.root = this.van.root; this.root.position.set(v.x, 0, v.rear + this.van.rear); this.root.rotation.y = Math.PI; // 车尾面对齐装卸口，加长的货厢往街那头伸
    S.scene.add(this.root); this.root.updateMatrixWorld(true); this.van.doors.open(1); this.door = 1;
    this.stack = new Stack(S, this.van.cargo, this.van.cargoSize);
    /** used / cap 几格；value 车上多少钱；base 不含加成的底价（算搬空几成）；maxPieces 最多几件（委托用） */
    this.used = 0; this.cap = st.vanSlots; this.value = 0; this.base = 0; this.maxPieces = Infinity; this.trailer = null; this.packNo = 0; // 连中记分用的整包编号，只在这趟车里认
    this.roof = S.run.over ? { used: 0, cap: this.cap * OVER.slots, stack: null } : null; this.tie = 0; this.flying = new Set();
    this.dip = 0; this.dipV = 0; this.speed = 0; this.pitch = 0; this.away = true; this.lastMe = -99;
    this.mouth = { box: null, x: v.x, rear: v.rear, y: this.van.hoop.y, r: this.van.hoop.r, stack: this.stack }; this.mouths = [this.mouth];
  }
  /** 高档也用那只简化外壳替车身投影：轮廓一样，省两万多个三角形。车模换档时会改投影开关，所以每帧看一眼 */
  _shade() { const hi = toyTier.hi; if (this._hi === hi) return; this._hi = hi; if (hi) this.root.traverse((o) => { if (o.name === 'caster') o.visible = true; else if (o.isMesh && o.castShadow && o.geometry.index?.count > 36000) o.castShadow = false; }); }

  // ---------- 几格、几件 ----------
  /** 全车（带拖斗）几格 */
  get total() { return this.cap + (this.trailer?.cap || this.roof?.cap || 0); }
  get full() { return this.used + (this.trailer?.used || this.roof?.used || 0); }
  get ratio() { return this.full / (this.roof ? this.cap : this.total); }
  get pieces() { return pieces(this.S.run.cargo); }
  _room(box) { return box ? this.trailer.cap - this.trailer.used : this.cap - this.used; }
  _list(box) { return this.trailer ? this.S.run.cargo.filter((c) => c.box === box) : this.S.run.cargo; }
  label() { const t = (n) => String(+n.toFixed(1)); return `${t(this.full)}/${t(this.total)}`; }

  // ---------- 站在哪、扔哪 ----------
  /** 站在哪个装货区里：'van' | 'trailer' | null */
  zone(x, z, m = 0) { for (const q of this.mouths) if (Math.abs(x - q.x) < 1.95 + m && z > q.rear - 0.1 && z < q.rear + 2.55 + m) return q.box || 'van'; return null; }
  inZone(x, z, m = 0) { return !!this.zone(x, z, m); }
  /** 车厢口中心（投篮目标）。给了站的地方就挑近的那个口 */
  hoop(out, x, z) { let q = this.mouth; if (this.trailer && x !== undefined) for (const k of this.mouths) if (Math.hypot(k.x - x, k.rear - z) < Math.hypot(q.x - x, q.rear - z)) q = k; return out.set(q.x, q.y, q.rear); }
  /** 飞着的东西这一步是不是进了车厢口。返回那个口 */
  enter(L) { for (const q of this.mouths) if (L.vz < 0 && L.z < q.rear + 0.6 && L.z > q.rear - 0.9 && Math.abs(L.x - q.x) < q.r + 0.02 && Math.abs(L.y - q.y) < q.r) return q; return null; }

  // ---------- 装车规则 ----------
  /** 新货的样子和价钱。预览也走这里，所以插件在 loaded 里只许写 c.m 和 c.slots，不许记数、不许出声 */
  _cargo(item, opt, preview = false) {
    const S = this.S, D = LOOT[item.type], c = { type: item.type, item, name: item.type === 'trophy' ? S.run.place.trophy.name : D.name, n: item.n, slots: slotsOf(item), base: S.take.base(item) * item.n, value: 0, m: NEW(), by: opt.by || 'me', box: opt.box === 'trailer' && this.trailer ? 'trailer' : null, trophy: item.type === 'trophy', free: !!D.free, preview };
    c.m.hoop = !!opt.hoop; c.m.board = false; /* 打板那一成要会的人才算：手艺插件在 loaded 里看 opt.board 写 */ c.m.far = !!opt.far; c.m.perfect = D.carry === 'art' && !c.free && item.q >= 0.99; if (item.q < 1) c.quality = +item.q.toFixed(3);
    S.mods.call('loaded', c, opt); c.value = c.free ? 0 : itemValue(c.base, item, c.m, this); return c;
  }
  /** 同一趟还没卸的货：换货算账时一起算 */
  _rest(list) { const S = this.S; return list.map((it) => ({ slots: slotsOf(it), value: itemValue(S.take.base(it) * it.n, it, null, this) })); }
  _plan(c, rest, preview = false) { if (this.S.run.stats.noBig && BIG.has(LOOT[c.type].carry)) return null; const opt = { preview, rest: rest && this._rest(rest), max: this.maxPieces, force: c.trophy }; return this.roof ? planOver(this.S.run.cargo, this.cap, this.used, this.roof.used, c, opt) : plan(this._list(c.box), this._room(c.box), c, opt); }
  /** 装得下吗（含换货）。只问，不动车。rest：同一趟的别的货 */
  accepts(item, rest = null, box = null) { return !!this._plan(this._cargo(item, { box }, true), rest, true); }
  /**
   * 装一件。opt：{ hoop, far, board, by, box:'van'|'trailer', rest:[item…], from, h, dur, arc, spin, landed }
   * 返回 { c, value, net 扣掉换下货物后的净增值, evicted } ；装不下又不划算返回 null
   */
  load(item, opt = {}) {
    const S = this.S, run = S.run, c = this._cargo(item, opt), p = this._plan(c, opt.rest); if (!p) { if (!c.free) run.vanFull = true; return null; }
    const out = p.pick.length ? this._evict(p.pick) : null, D = LOOT[c.type], t = c.box ? this.trailer : null;
    if (this.roof) {
      if (p.down) for (const q of p.down) { q.roof = false; this.used += q.slots; this.roof.used -= q.slots; if (!this.flying.has(q)) this.stack.put(q,this.stack.spot(q.type)); }
      if (p.up) for (const q of p.up) {
        q.roof = true; q.tie = ++this.tie; this.used -= q.slots; this.roof.used += q.slots;
        if (!this.flying.has(q)) { const at = this.stack.take(q,_w); this._show(q,{ from: at }); }
      }
      if (p.roof) { c.roof = true; c.tie = ++this.tie; this.roof.used += c.slots; }
      if (p.down || out) this.roof.stack?.rebuild(run.cargo,this.flying);
    }
    // 只在真装车时归功。锅、盘接走锤子砸出的货时，记给送到车上的那件。
    // 锤子砸出的货由锅或盘接手时，只记最后送上车的那件。
    const id = opt.kit || ((item.m?.hammer || item.from?.how === 'hammer') && 'hammer');
    if (id && !c.free) {
      const u = ((run.kitUse ||= {})[id] ||= { n: 0, value: 0 }); c.kit = id; u.n++; u.value += c.value;
      if (run.usedKit) run.usedKit[id] = 1;
    }
    run.cargo.push(c); if (t) t.used += c.slots; else if (!c.roof) this.used += c.slots; this.value += c.value; this.base += c.base;
    run.count[c.type] = (run.count[c.type] || 0) + c.n; if (c.m.hoop) run.hoops++; if (c.m.perfect) run.perfectArt++; if (BIG.has(D.carry)) run.heavyN++; if (c.trophy) run.swapped += p.pick.length; if (this.full > this.total - 1 / 16) run.vanFull = true;
    if (this.roof && (this.used >= this.cap || this.roof.used) && !S.state.d.seen['kit.roof']) {
      S.state.d.seen['kit.roof'] = run.no || 1; S.ui.toast(L('兔子：满了？往车顶上捆！', 'Rabbit: Full? Strap it to the roof!'), 'good', OVER.tip); S.audio.play('stepdone');
    }
    if (c.by === 'me') this._trip(); else { const w = c.by.split(':')[1] || c.by; run.crewN[w] = (run.crewN[w] || 0) + 1; }
    // 自己演飞行的整批货：起飞时就入账，落到车口再摆上货位。
    if (!opt.selfFly) this._show(c, opt); else if (this.roof) this.flying.add(c); if (out) this._evictFx(out); run.clear = S.clearRatio();
    S.bus.emit('loaded', c, p); if (out) for (const o of p.pick) S.bus.emit('evicted', o); return { c, value: c.value, net: c.value - p.lose, evicted: p.pick };
  }
  /** 往车里送第几趟：离开过车尾再回来算新的一趟；站在远处连着扔的，隔得久了才算下一趟 */
  _trip() { const S = this.S; if (this.away && S.t - this.lastMe > DEAL.tripGap) { S.run.trips++; S.bus.emit('trip', S.run.trips); } this.away = false; this.lastMe = S.t; }
  /** 改一件的价（只有“差一点”用） */
  reprice(c, value) { value = Math.round(value); if (c.kit) this.S.run.kitUse[c.kit].value += value - c.value; this.value += value - c.value; c.value = value; }
  _evict(pick) {
    const run = this.S.run, out = new Set(pick); run.cargo = run.cargo.filter((c) => !out.has(c));
    for (const c of pick) {
      if (c.kit) { const u = run.kitUse[c.kit]; u.value -= c.value; if (!--u.n) delete run.kitUse[c.kit]; }
      if (c.roof) this.roof.used -= c.slots; else if (c.box) this.trailer.used -= c.slots; else this.used -= c.slots; this.value -= c.value; this.base -= c.base; run.count[c.type] -= c.n; } if (Math.abs(this.used) < 1e-6) this.used = 0; return pick;
  }
  /** 被踢下来的看得见：从车厢里飞出来，落在车边 */
  _evictFx(out) {
    const S = this.S; let shown = 0;
    for (const c of out) {
      const q = c.box ? this.trailer : this.mouth, at = c.roof ? this.roof.stack?.at(c,_v) : q.stack.take(c, _v); if (shown++ > 5) continue; if (!at || (!c.roof && small(c.type))) _v.set(q.x, 1.4, q.rear);
      const h = S.items.make(c.type, c.item); if (h.pool && h.i < 0) continue; const s = S.rng() < 0.5 ? -1 : 1, big = !small(c.type);
      S.items.launch(h, _v, _w.set(q.x + s * (big ? 2.4 : 1.8 + S.rng() * 1.6), 0, q.rear + 1.7 + S.rng() * 2).clone(), { mouth: c.roof ? null : q, out: true, dur: big ? 0.85 : 0.6, arc: big ? 1.7 : 1.1, spin: big ? 0.35 : 1, s0: big ? 0.8 : 1, s1: big ? 0.5 : 0.2, done: big ? (k) => { S.audio.play('land', { vol: 0.5 }); S.fx.emit('dust', _w.set(q.x + s * 2.4, 0.2, q.rear - 1.2), 8, { speed: 2 }); S.items.kill(k); } : null });
    }
  }
  tieRoof(c) {
    const S = this.S;
    const r = this.roof; (r.stack ||= new Roof(this.van,r.cap)).rebuild(S.run.cargo,this.flying);
    this.dipV += OVER.kick; this.rock = c.tie%2 ? 1 : -1;
    if (!(this.nextTie > S.t)) { S.audio.play('hitch'); S.engine.shake(OVER.shake); this.nextTie = S.t + OVER.shake; }
  }
  _show(c, opt) {
    const S = this.S, q = c.box ? this.trailer : this.mouth, st = q.stack, from = opt.from ? _v.copy(opt.from) : _v.set(q.x, 1, q.rear + 1.5), heft = LOOT[c.type].heft, sp = c.free || c.roof ? null : st.spot(c.type), o = { draw: opt.draw, delay: opt.delay, dur: opt.dur ?? 0.38, arc: opt.arc ?? 0.7, spin: opt.spin ?? 1, s1: sp?.s ?? 1 };
    if (c.free) { const h = opt.h || S.items.make(c.type, c.item); this.root.updateMatrixWorld(true); S.items.launch(h, from, _w.set(this.at.x, 2.2 + this.van.tall, this.at.rear - 1).clone(), { ...o, spin: 0, arc: 1.2, done: (k) => { if (k.mesh) { k.mesh.position.set(0, 0, 0); k.mesh.rotation.set(0, 0, 0); /* 飞过来用的是场景坐标 */ this.mount(k.mesh); } else S.items.kill(k); this.dipV += 0.5; opt.landed?.(c); } }); return; } // 老物件、金猫的零件：绑车顶
    st.root.updateWorldMatrix(true, false); const to = _w.set(sp?.x ?? 0, sp?.y ?? st.size.y * 0.6, sp?.z ?? 0).applyMatrix4(st.root.matrixWorld).clone();
    if (this.roof) this.flying.add(c);
    if (c.roof) { const r = this.roof; (r.stack ||= new Roof(this.van,r.cap)).at(c,to); o.arc = OVER.kick; }
    const land = () => {
      this.flying.delete(c); this.dipV += 0.25 + Math.min(2.4, heft * 0.02);
      if (S.run?.cargo.includes(c)) {
        if (c.roof) this.tieRoof(c); else st.put(c,sp || (c.tie ? st.spot(c.type) : null));
      }
      opt.landed?.(c);
    };
    const h = opt.h || S.items.make(c.type, c.item); if (h.pool && h.i < 0) { land(); return; }
    S.items.launch(h, from, to, { ...o, mouth: c.roof ? null : q, done: (k) => { S.items.kill(k); land(); } });
  }
  /** 绑上车顶：开走、撤离、回街都跟着。null 解下来 */
  mount(m) { this.van.roofLoad(m); return m; }
  /** 切出拖斗：总格数不变，切走 share 份，自己一个装货口。at = { x, rear, y, r } 斗口在哪；root、size 是斗里地板中心和可用空间 */
  split(id, share, at, root, size) {
    const cap = this.total * share; this.cap -= cap; this.trailer = { id, box: 'trailer', cap, used: 0, x: at.x, rear: at.rear, y: at.y ?? this.mouth.y, r: at.r ?? this.mouth.r, stack: new Stack(this.S, root, size) }; this.mouths.push(this.trailer); return this.trailer;
  }

  // ---------- 每帧 ----------
  update(dt) {
    const P = this.S.player.pos; if (!this.away && Math.hypot(P.x - this.at.x, P.z - this.at.rear) > DEAL.tripR) this.away = true;
    this.dipV += (-this.dip * 170 - this.dipV * 11) * dt; this.dip += this.dipV * dt; this.dip = clamp(this.dip, -0.05, 0.12);
    this.stack.tidy(); this.trailer?.stack.tidy(); this.van.setLoad?.(this.ratio);
    this.van.hop = -this.dip * .5; this.van.pitch = this.dip * .25 - this.pitch;
    if (this.roof?.stack) { this.rock = damp(this.rock || 0,0,OVER.spring,dt); this.van.roll = this.rock * this.van.limits.roll; }
    this.van.animate(dt, { speed: this.speed, steer: 0, boost: this.boost || false, brake: this.speed < 0.1, damage: 0 }); this.roof?.stack?.pose(this.rock * OVER.shake, -this.dip * OVER.spring); plantBank(this.van,this.S.grid.oz - F.bankWalk); this._shade();
  }
  // 先记下演员和起跳点，再结算伙计的货。进门前先绕到踏板外，门扇扫不到。
  board(player, team) {
    this.door = 1; this.van.doors.open(1);
    this.riders = [...team.filter(w => !w.in),player].map(({ch},i) => {
      const r = ch.root; return { r, start: r.position.clone(), size: r.scale.clone(), offset: ch === player.ch ? 0 : i % 2 ? .36 : -.36, delay: i * .35 / Math.max(1,team.length) };
    });
  }
  /** 驶离。t：开始了几秒 */
  depart(t, dt) {
    for (const {r,start,size,offset,delay} of this.riders || []) {
      const k = clamp((t - delay) / .45,0,1), a = easeInOut(Math.min(1,k / .44)), u = easeInOut(clamp((k - .44) / .56,0,1)), {x,rear} = this.at;
      r.visible = k < 1;
      if (!r.visible) continue;
      const outside = Math.abs(start.x - x) > 1.1 && start.z < rear + 1.45, f = outside ? easeInOut(Math.max(0,2*a - 1)) : a;
      r.position.set(lerp(start.x,x + offset,f), lerp(start.y,.64,a) + .29 * Math.sin(Math.PI * k) + .48 * u, lerp(start.z,rear + 1.55,outside ? Math.min(1,a * 2) : a) - 2.23 * u);
      r.rotation.set(.84 * u,Math.PI,0,'YXZ'); r.scale.copy(size).multiplyScalar(1 - .4 * a);
    }
    const shut = clamp((t - .81) / .24, 0, 1); this.door = 1 - easeInOut(shut); this.van.doors.open(this.door);
    if (t > 1.05) { this.speed = damp(this.speed, 26, 1.6, dt); this.pitch = damp(this.pitch, -0.05, 6, dt); }
    this.root.position.z -= this.speed * dt;
  }
}
