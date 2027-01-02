// 说书先生的大茶盘。盘、货单和临时搭车的保安各有去处，只有货单交给装卸口。
// 货离开原位先入单，蹦上来只是画法；盘子放下、塔倒、扑车都不用等它飞完。
import * as THREE from 'three';
import { L } from '../../../i18n.js';
import { keyedText } from '../../../core/keys.js';
import { KIT } from '../../../data/tune.js';
import { TEXT, BTN } from '../../../data/kit.js';
import { BAG } from '../../../data/gear.js';
import { EPS } from '../../../game/slots.js';
import { bagOf, slotsOf } from '../../take.js';
import { LOOT } from '../../../data/loot.js';
import { pace, link, nearby, pass, receiver } from './pairs.js';
import { emptyPaws } from './wokCargo.js';
import { Once, toolHint } from './teach.js';
import { balance, catching, steady, frame, layers, under } from './trayMotion.js';
import { TrayView, scatter, pluck } from './trayView.js';

const K = KIT.tray, LOW = { h: K.sight }, _a = new THREE.Vector3(), _b = new THREE.Vector3();
const up = { text: BTN.trayUp, ic: 'tray' }, park = { text: BTN.tray, ic: 'tray' }, tip = { text: BTN.trayTip, ic: 'down' };
const bow = { L: [.61, .06, .74, .02], R: [.61, .06, .74, .02], lean: .36, headX: .25, crouch: .31 };
const allowed = (type) => !!K.size[type] && !LOOT[type].free;
const visible = (S, x, z) => !S.areas?.under(x, z) && !S.areas?.at(x, z)?.locked;
const clear = (S, p, x, z) => visible(S, x, z) && S.grid.los(p.x, p.z, x, z, 0, LOW);
const range = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
// 进得了包的按背包算，金条、钱袋和落地的画按车位折成小格。
const slots = (it) => Math.ceil((bagOf(it) || slotsOf(it)) * BAG);
const loose = (l) => !l.gone && !l.locked && !l.claim && !l.hop && l.rest && l.hold <= 0 && allowed(l.type);

export default class Tray {
  static order = 425;
  constructor(S) {
    this.S = S; const r = S.run, p = r.plan; this.lv = r.kit.lv?.tray ?? 1;
    this.idle = r.place.kind !== 'bank' || p.big || p.mini || p.act;
    this.list = []; this.visible = []; this.doors = []; this.height = this.drawH = this.saved = this.charge = this.duck = this.cool = this.acc = this.pulse = this.unloaded = this.chime = this.sink = this.mute = 0;
    this.n = { peak: 0, picked: 0, fell: 0, clipped: 0, tips: 0, rides: 0, hit: 0, loaded: 0 }; this.glide = { m: K.glide };
    this.load = 0; this.counter = { slots:0, cap:Math.round(S.player.bagCap * BAG * K.capacity[this.lv-1]), value: 0, fill: 0, tip: BTN.trayTip }; this.at = new THREE.Vector3(); this.pose = { seat: new THREE.Vector3(), lean: 0 }; this.goal = { x: 0, z: 0, y: 2, ic: 'tray' };
    this.hand = { kind: 'tray', pose: 'stack', name: TEXT.tray.name, icon: 'tray', empty: true, heft:0, counter: this.counter, h: this.list, tower: this.list,
      parkFor: id => !!S.run.kit.has[id] && !this.warn && !this.fall, release: () => this._park(), scatter: (g) => this._spill(g), impact: (tag, speed, nx, nz) => this._impact(tag, speed, nx, nz),
      pack: (l) => S.input.btn('action').down && !l.claim && clear(S, S.player.pos, l.x, l.z),
      receive: (it, h, pos) => this._receive(it, h, pos), throwKey: (dt, btn) => this._key(dt, btn), hush: () => this._cancel(),
      rest: (out, skip) => { if (!this.fall) for (const q of this.list) if (q.it !== skip) out.push(q.it); },
      unload: (box, lag) => this._unload(box, lag), board: (put) => this._board(put) };
  }
  get held() { return this.S.player.held === this.hand; }
  get packed() { return this.counter.slots >= this.counter.cap; }
  vision(r, who) { if (this.held && !this.fall && who?.kind !== 'dog') return r * (1 + K.seen * this.hand.heft / (K.heft + K.high)); }
  build() {
    if (this.idle) return;
    const S = this.S; this.view = new TrayView(this);
    S.api.kit.catchBurst ||= (p,it,h) => pass(S,p,it,h,'smash');
    S.api.kit.tray = { at:this.at, count:() => this.fall ? 0 : this.list.length, why:() => this._why(), take:n => this._pour(n),
      accept:(p,it,how) => this._accept(p,it,how), put:(p,it,h,how) => this._put(p,it,h,how) };
    this.sources = S.interact.list.filter((t) => t.sh || t.c && t.kind === 'case' || t.nook);
    for (const r of S.areas.rooms) for (const d of r.doors) this.doors.push(d);
    this.teach = new Once(S, { key: 'tray', ic: 'tray', title: TEXT.tray.name,
      text: L('按住 {action} 先装包，站稳接散货。盘歪了就往那边追，按 {throw} 倒！', 'Hold {action} to pack first. Stand still to stack loose loot. Run into the lean or press {throw} to tip!'),
      at: () => this._goal(), ok: () => this.n.picked > 0, say: L('上茶喽！站稳或慢走接得最快，冲刺最慢。', 'Tea is served! Stack fastest at a standstill or a stroll, slowest at a sprint.') });
  }
  hud(root) { this.view?.hud(root); }
  start() {
    const S = this.S;
    if (this.idle) { S.ui.toast(L('今晚办正事，大茶盘留在车上。', 'Serious business tonight. The tea tray stays in the van.'), 'info', K.notice); return; }
    this._lift();
  }
  _goal() {
    const S = this.S, p = S.player.pos; let best = null, d = Infinity;
    for (const s of S.level.shelves) if (s.n && range(p, s) < d && visible(S, s.x, s.z)) { best = s; d = range(p, s); }
    if (!best) return null; this.goal.x = best.x; this.goal.z = best.z; return this.goal;
  }
  alarm() { this.teach?.shut(); }
  label(k) { if (this.idle) return null; if (k === 'tool') return this.held ? park : up; if (k === 'throw' && this.held) return tip; }
  prompt(t) {
    if (!this.held || !t.rd) return;
    if (t.sh?.type === 'cash' && !this.packed && !this.S.player.room('cash')) {
      t.sub = L('盘里还有空，站稳接着摞', 'Room on the tray! Stand still to stack.'); return;
    }
    if (t.sh?.type === 'gold' || t.liftOpen && t.shut === false || (t.loose && allowed(t.L?.type))) { t.rd = 0; return; }
    if (t.kind==='heavy' && t.rd===1 && !t.busy) return;
    if (t.busy || t.kind === 'heavy' || t.kind === 'statue') {
      t.rd = 2; t.verb = keyedText(toolHint(this.S,'tray',L('先按 {tool} 放下茶盘', 'Press {tool} to set down the tray'))); t.sub = ''; t.val = 0;
    }
  }
  tool() {
    const S = this.S, P = S.player;
    if (this.idle || P.grab || P.busy || this.fall) {
      S.audio.play('deny'); S.floatP(this.idle ? L('今晚茶盘留在车上','The tray stayed in the van') : this.fall ? L('盘子在翻，先站稳','Tray tipping. Steady it first.') : L('先忙完手上的事','Finish that first'),'info'); return false;
    }
    if (this.held) { this._park(); S.audio.play('land'); return true; }
    // 提盘时手里的货直接摞上去。先核完每一件再松手，装不下就原封不动。
    const h = P.held;
    if (h && range(P.pos,this.at)<=K.lift && clear(S,P.pos,this.at.x,this.at.z)) {
      const a = h.kind==='sack' ? h.h.map(q=>q.it) : h.kind==='stack' ? h.bars.concat(h.air || []).map(q=>q.it).concat(h.top ? [h.top.item] : []) : h.kind==='art' ? [h.item] : [];
      if (a.length && a.every(it=>allowed(it.type))) {
        const need=a.reduce((n,it)=>n+slots(it),0);
        if (!this._fits(need)) { S.audio.play('deny'); S.floatP(this._no(need),'info'); return false; }
        for (const q of emptyPaws(S,null,true)) this._add(q.it,q.h,_b.set(q.x,q.y,q.z),true);
      }
    }
    if (P.held || range(P.pos, this.at) > K.lift || !clear(S, P.pos, this.at.x, this.at.z)) {
      const far=range(P.pos,this.at)>K.lift || !clear(S,P.pos,this.at.x,this.at.z);
      if (far) S.hud.find(this.at,'tray',()=>this.held || range(P.pos,this.at)<=K.lift && clear(S,P.pos,this.at.x,this.at.z));
      S.floatP(far ? L('走到茶盘旁再端', 'Step up to the tray') : L('先放下手里的大件','Set down big loot first'), 'info', .9); S.audio.play('deny'); return false;
    }
    S.audio.play('pickup'); this._lift(); return true;
  }
  _lift() {
    const P = this.S.player; this.S.interact.reset(); this.S.carry.hush(); P.held = this.hand; this.x = P.pos.x; this.z = P.pos.z; steady(this, P);
    if (this.lv > 1 && !P.glide) { P.glide = this.glide; P._gk = 0; }
    this.pulse = 1; this.view.rest = false; this.view.disk.visible = true;
  }
  _park() {
    const S = this.S, P = S.player; this._cancel(); this.at.copy(P.pos); this.at.y = this.lv > 1 ? K.wheelY : K.ground;
    if (P.glide === this.glide) { P.glide = null; P._gk = 0; } if (this.held) P.held = null;
    this._slow(false); this.duck = 0; steady(this, P); this.hand.posture = null; S.mult.clear('cam', 'tray');
  }

  // ------------------------------------------------------------ 收货
  _fits(n) { return this.counter.slots + n <= this.counter.cap; }
  // 已经开出的箱货、升罩后拿到的珠宝也要排队。没接住就走开箱原有的进包或落地逻辑。
  _receive(it, h, pos) {
    const S = this.S, p = S.player.pos;
    if (!this.held || this.fall || this.warn || this.cool > 0 || this.acc + EPS < 1 || !allowed(it.type) || !this._fits(slots(it)) || range(p,pos) > K.reach || !clear(S,p,pos.x,pos.z)) return false;
    this._add(it,h,pos); return true;
  }
  _accept(p,it,how) {
    const S = this.S;
    if (this.fall || this.cool>0 || this.warn || this.held && how==='crew' || !allowed(it.type) || !this._fits(slots(it))) return false;
    return nearby(S,p,this.held ? S.player.pos : this.at,how==='smash' ? KIT.pair.catch : KIT.pair.feed,how==='smash');
  }
  _put(p,it,h,how) {
    const S = this.S;
    this._add(it,h || S.items.make(it.type,it),_b.set(p.x,p.y,p.z),how==='crew');
    if (how!=='crew') link(S,how+'Tray',this.at);
  }
  _crew() {
    const S = this.S;
    for (const w of S.crew.list) {
      if (w.state!=='home' || !w.bag.length && !w.hold.length) continue;
      const all = w.hold.map(q=>q.it).concat(w.bag);
      if (!all.every(it=>allowed(it.type)) || !this._fits(all.reduce((n,it)=>n+slots(it),0)) || receiver(S,w,all[0],'crew')!==S.api.kit.tray) continue;
      const p = _a.set(w.x,K.base,w.z);
      for (const q of w.hold) { S.items.tint(q.h,null); this._put(p,q.it,q.h,'crew'); }
      for (const it of w.bag) this._put(p,it,null,'crew');
      w.hold.length = w.bag.length = 0; w.ch.setBag(0); w.state = 'idle'; w.path = null; w.t = K.jumpTime;
      link(S,w.focus && S.run.kit.has.whistle ? 'callTray' : 'crewTray',this.at);
    }
  }
  // 从最上面往下滑。截到一半时只整理剩下那截，没出手的仍在盘上。
  _pour(n) {
    if (this.fall || !this.list.length || n<=0) return [];
    const a = this.list.splice(-n).reverse();
    for (const q of a) {
      this.counter.value -= this.S.take.worth(q.it);
      if (q.hide) { q.x = this.at.x; q.y = this.at.y+q.end*Math.min(1,K.tall/this.height); q.z = this.at.z; }
    }
    layers(this); this._cancel(); this._slow(false); steady(this,this.S.player);
    this.blocked = this.view.rest = false; this.pulse = 1; this.n.tips++; this.S.player.act('throw',K.tip); return a;
  }
  _add(it, h, pos, taken=false) {
    const S = this.S, a = this.list, size = K.size[it.type];
    const bright = it.type==='gold' || it.type==='coin' || it.type==='painting', side = a.length%2 ? 1 : -1;
    a.push({ it, h, slots:slots(it), bright, side, order:a.length+1, dy: size[0], size: size[1], x: pos.x, y: pos.y, z: pos.z, from: pos.clone(), t: 0, j: Math.sin(it.id * K.scatterSeed), angle: it.id * K.twistStep });
    this.acc = Math.max(0,this.acc-1) % 1; this.short = null; layers(this);
    if (this.packed) {
      this.short = K.full; S.audio.play('bagfull');
      S.ui.toast(L('盘满了，先送一趟！升背包，盘子也更能装。','Tray full! Unload at the van. Upgrade your Backpack to stack more.'),'gold',K.notice);
    }
    this.counter.value += S.take.worth(it); this.n.picked++; this.n.peak = Math.max(this.n.peak, a.length);
    if (a.length === 1) S.bus.emit('tower:start'); if (!taken) S.take.got(it); S.hud.pop(); this.view.rest = false;
    S.audio.play('teaclink', { vol:a.length%K.cheer===0 && a.length<=K.cheer*3 ? K.louder : 1, rate: K.pitch + K.limit * (1 - Math.exp(-a.length * K.rise / K.limit)) });
  }
  /** 眼下为什么不接 */
  _why() {
    if (this.fall) return L('盘子在翻，先站稳','Tray tipping. Steady it first.');
    return this._no(this.short) || L('走近散货，站稳接盘','Stand by loose loot to stack it');
  }
  _no(n) {
    const left = this.counter.cap-this.counter.slots;
    return left<=0 ? L('盘满了，先送一趟','Tray full. Unload at the van.') : n>left ? L(`盘里剩 ${left} 格，这件要 ${n} 格`,`${left} slots left, this needs ${n}`) : '';
  }
  _one(bag) {
    const S = this.S, p = S.player.pos; let best = null, dist = K.reach, short = Infinity;
    const fits = (n) => { if (this._fits(n)) return true; short = Math.min(short,n); return false; };
    for (const l of S.items.loose) {
      if (!loose(l) || bag && LOOT[l.type].bag) continue; const d = range(l, p);
      if (d <= dist && clear(S, p, l.x, l.z) && fits(slots(l.item))) { dist = d; best = l; }
    }
    // 按住扫钞先让背包拿。站稳后两边一起装，盘上每捆仍要等一拍。
    const reserve = bag && (!S.interact.active?.sh || S.player.speed > K.steady);
    for (const t of this.sources) {
      if (t.gone || t.shut || t.locked || t.claim || t.sh && (t.sh.locked || t.sh.n <= (t.sh.res || 0) || reserve && t.sh.type === 'cash')) continue;
      if (t.c && (t.c.done || t.c.claim || !t.liftOpen || t.shut !== false || t.c.locked)) continue;
      const u = t.nook; if (u && (bag || u.locked || !u.open && u.kind !== 'heap' || u.wait > 0 || !u.items.length || !allowed(u.items[0].type))) continue;
      const type = t.sh?.type || u?.items[0]?.type || (t.c && 'jewel'); if (!allowed(type)) continue;
      const d = S.interact.dist(t, p); if (d > dist || !clear(S,p,t.x,t.z) || !fits(slots({type,slots:(t.sh || u || t.c).src?.slots}))) continue;
      dist = d; best = t;
    }
    if (!best) {
      // 走开再回来就再说一遍，不然后半趟看着像盘子坏了
      const why = short===Infinity ? null : this.packed ? K.full : short;
      if (why && this.short!==why && S.t>=this.mute) { this.mute = S.t+K.again; S.floatP(this._no(why),'info',K.short); }
      this.short = why; return false;
    }
    const t = best, sh = t.sh;
    if (sh) { const i = --sh.n; this._add(S.take.make(sh.type, sh.src), sh.h[i], sh.slots[i]); }
    else if (t.c) t.liftOpen();
    else if (t.nook) { const u = t.nook, q = u.items.shift(); this._add(S.take.make(q.type, u.src), q.h || S.items.make(q.type, { lite: true }), _a.copy(q.q)); }
    else { S.items.remove(t, true); this._add(S.take.lock(t.item, 'me'), t.h, _a.set(t.x, t.y, t.z)); }
    return true;
  }
  _scoop(dt) {
    if (this.warn) return;
    const P = this.S.player;
    const roll = this.S.run.kit.has.skates && P.speed >= KIT.pair.roll && !this.S.input.move.x && !this.S.input.move.y;
    const rate = roll ? K.rate : P.running ? K.run : P.speed > K.steady ? K.walk : K.rate;
    // 找不到货最多留一拍，跑过下一排不会把空等的几秒全补回来。掉帧也只接一件。
    this.acc += dt * rate * (this.quick || 1);
    if (this.acc + EPS < 1) return;
    const n = this.list.length;
    if (!this._one(this.S.input.btn('action').down && P.room('cash'))) this.acc = 1;
    if (roll && this.list.length>n) { this.brace = K.brace; link(this.S,'skateTray',this.at); }
  }
  _scrape(n) {
    const S = this.S, P = S.player;
    for (let i = 0; i < n; i++) {
      const q = this.list.pop(), v = i - (n - 1) / 2; this.counter.value -= S.take.worth(q.it);
      this._drop(q, P.pos.x, P.pos.z, v, -v, K.door);
    }
    layers(this); S.audio.play('scrape'); S.engine.shake(K.shake); S.floatP(L('门框留下了茶钱！', 'The door took a tip!'), 'bad', 1); this.n.clipped += n; S.bus.emit('tower:drop', { n });
  }
  _drop(q, x, z, vx, vz, y) {
    const S = this.S; S.take.returning.add(q.it);
    const l = S.carry._drop(q.it, 'topple', x, y, z, vx, K.bounce, vz, { h: q.h, yaw: q.angle, hold: K.wait, spin: q.j * 5 });
    if (y===K.ground) { l.draw = scatter; l.side = q.side; l.size = q.size; l.j = q.j; }
  }

  // ------------------------------------------------------------ 装车
  _unload(box, lag) {
    const S = this.S, C = S.carry, a = this.list; if (!a.length || this.fall || this.blocked) return null;
    for (let i = 0; i < a.length; i++) {
      const q = a[i], rest = C._rest(q.it, true);
      if (!S.van.accepts(q.it, rest, box)) continue;
      const r = S.van.load(q.it, { kit: 'tray', by:q.it.by, box, rest, from: _a.set(q.x, q.y, q.z), h: q.h, dur: K.tip + lag / K.dock, arc: K.arc, draw:pluck });
      if (!r) continue; this.n.loaded++; a.splice(i, 1); this.counter.value -= S.take.worth(q.it); layers(this); this.pulse = 1;
      // 卸货仍按每秒二十五件记账，只把鼓点从隔几件一响加速到件件响。
      this.sink += q.dy*Math.min(1,K.tall/(this.drawH+q.dy));
      const u = Math.min(1,++this.unloaded/(K.dock*K.speedUp));
      if (this.chime<=0 || !a.length) { this.chime = K.unloadStart+(K.unloadEnd-K.unloadStart)*u; S.audio.play('unload',{rate:K.ding+u*K.unloadRise}); }
      C.cashFloat += r.net; C.cashT = K.hop; return r;
    }
    this.blocked = true; S.refuse(); return null;
  }
  dock(dt) {
    if (!this.held || this.fall || !this.list.length || this.blocked) return false;
    const S = this.S, C = S.carry, p = S.player.pos, box = S.van.zone(p.x, p.z); this.tick -= dt;
    while (this.tick <= Number.EPSILON && this.list.length) {
      const r = this._unload(box, 0); if (!r) return false;
      this.tick += 1 / K.dock; C.square(r.net, box);
    }
    return true;
  }
  _board(put) {
    if (this.fall) this._land();
    while (this.list.length) { const q = this.list.shift(); put(q.it, { kit: 'tray', by:q.it.by, from: _a.set(q.x, q.y, q.z), h: q.h }); }
    layers(this); this.counter.value = 0; this._off(); this._park(); this.view.disk.visible = false;
  }

  // ------------------------------------------------------------ 一字排开
  _cancel() { this.charge = this.counter.charge = 0; }
  _mouth() {
    const S = this.S, p = S.player.pos; let best = null, d = K.range;
    for (const v of S.van.mouths) { const l = Math.hypot(v.x - p.x, v.rear - p.z); if (l <= d && S.grid.los(p.x, p.z, v.x, v.rear, 0, LOW)) { best = v; d = l; } }
    return best;
  }
  _key(dt, b) {
    if (this.fall || !this.list.length) { this._cancel(); if (b.pressed) this.S.floatP(this.fall ? L('盘子在翻，先站稳','Tray tipping. Steady it first.') : L('盘里还没货','Tray is empty'),'info'); return; }
    const S = this.S, P = S.player;
    if (b.pressed && S.api?.kit?.tramp?.tip()) return;
    if (b.pressed && this.lv >= 3 && !this.used) this.charge = Number.EPSILON;
    if (this.charge && b.down) {
      this.charge += dt; this.counter.charge = Math.min(1, this.charge / K.hold); if (this.charge + Number.EPSILON < K.hold) return;
      const m = this._mouth(); this._cancel();
      if (!m) { S.audio.play('deny'); S.floatP(L('离车尾再近点！', 'Get closer to the van!'), 'info', 1); return; }
      this.used = true; S.audio.play('parrotdao'); S.floatP(L('倒！', 'Tip!'), 'gold', 1.6);
      this._tip(m.x - P.pos.x, m.rear - P.pos.z, true, m); return;
    }
    if (b.pressed || this.charge && b.released) this._tip(Math.sin(P.yaw), Math.cos(P.yaw), true);
    if (!b.down) this._cancel();
  }
  _impact(tag, speed, nx, nz) {
    if ((tag !== 'wall' && tag !== 'lock') || speed < K.hit || !this.list.length) return;
    if (Math.hypot(this.tx, this.tz) < K.warn) { this.tx = nx; this.tz = nz; } this.hard = 1;
  }
  _spill(g) {
    const P = this.S.player, d = Math.hypot(this.tx, this.tz);
    if (d > K.warn) this._tip(this.tx, this.tz); else this._tip(g.x - P.pos.x, g.z - P.pos.z);
    if (g.kind === 'dog') this._park();
  }
  _tip(dx, dz, manual = false, mouth = null) {
    if (!this.list.length || this.fall) return;
    const S = this.S, p = this.held ? S.player.pos : this.at, d = Math.hypot(dx, dz);
    dx = d ? dx / d : 0; dz = d ? dz / d : 1;
    // 撞到墙只在墙根撒，不让末端的货穿墙跑到锁着的房间
    let len = mouth ? d : Math.min(K.range, this.height);
    if (!mouth && !S.grid.los(p.x, p.z, p.x + dx * len, p.z + dz * len, 0, LOW)) {
      let lo = 0, hi = len;
      for (let i = 0; i < 7; i++) { const m = (hi + lo) / 2; if (S.grid.los(p.x, p.z, p.x + dx * m, p.z + dz * m, 0, LOW)) lo = m; else hi = m; }
      len = Math.max(0, lo - K.pinch);
    }
    this._slow(false);
    const f = this.fall = { x: p.x, z: p.z, dx, dz, len, t: 0, mouth, y: this.at.y, ax: this.at.x, az: this.at.z, manual };
    this._cancel(); if (manual) this.n.tips++; else { this.n.fell++; S.run.stackFell += this.list.length; S.bus.emit('tower:drop', { n: this.list.length }); }
    S.audio.play(manual ? 'whoosh' : 'goldfall'); if (this.held) S.player.act('throw', K.tip);
    // 只把落点在同一车厢的货放进换货预览。现在就上账，等盘子扣下去才接着飞。
    for (const q of this.list) {
      const u = q.end / this.height * len; q.lx = f.x + dx * u; q.lz = f.z + dz * u;
      q.box = mouth ? mouth.box || 'van' : S.van.zone(q.lx, q.lz);
    }
    let net = 0; const rest = [];
    for (let i = 0; i < this.list.length; i++) {
      const q = this.list[i]; if (!q.box) continue; rest.length = 0;
      for (let j = i + 1; j < this.list.length; j++) if (this.list[j].box === q.box) rest.push(this.list[j].it);
      const r = S.van.load(q.it, { kit: 'tray', by:q.it.by, box: q.box, rest, from: _a.set(q.lx, K.ground, q.lz), h: q.h, delay: K.tip, arc: K.arc, dur: K.tip });
      if (r) { q.in = true; this.n.loaded++; net += r.net; } else if (mouth) { q.lx = mouth.x; q.lz = mouth.rear + K.reach; }
    }
    if (net) { S.carry.cashFloat += net; S.carry.cashT = K.tip; }
  }
  _land() {
    const S = this.S, f = this.fall; let hit = 0;
    for (const g of S.guards.list) {
      if (g === this.rider || g.state === 'gone' || g.state === 'sleep' || !under(f, g) || !clear(S, f, g.x, g.z)) continue;
      if (S.guards.down(g, K.stun, 'tower', f.dx * 2, f.dz * 2, 3)) { g.stun = Math.max(K.stun, g.stun); hit++; }
    }
    this._off(f);
    for (const q of this.list) if (!q.in) this._drop(q, q.lx, q.lz, q.j * f.dz * K.scatter, -q.j * f.dx * K.scatter, K.ground);
    this.list.length = 0; layers(this); this.fall = null; this.cool = K.wait; this.acc = this.counter.value = 0; steady(this, S.player);
    S.engine.shake(K.shake * (hit ? 2 : 1)); S.hitStop(hit ? K.thump : K.stop); S.audio.play('land'); this.n.hit += hit;
    _b.set(f.x + f.dx * f.len, K.ground, f.z + f.dz * f.len);
    S.fx.emit(hit ? 'star' : 'dust', _b, hit ? 20 : 9, { speed: 3, up: 3 });
    if (hit) { S.audio.play('boing'); S.ui.floatAt(_b.setY(1.6), S.camera, L('客官，趁热！', 'Served piping hot!'), 'gold', 1.3); }
  }

  // ------------------------------------------------------------ 保安只借个座，仍算场上那一个
  _off(f) {
    const g = this.rider; this.rider = null; if (!g || g.by !== this) return;
    const S = this.S, p = S.player.pos;
    g.x = f ? f.x + f.dx * f.len : p.x; g.z = f ? f.z + f.dz * f.len : p.z;
    S.guards.stunG(g, f ? K.stun : K.wake, f ? f.dx : 1, f ? f.dz : 1, K.bounce);
    g.y = f ? K.ground : Math.max(K.ground, this.pose.seat.y); g.stun = Math.max(g.stun, f ? K.stun : Math.sqrt(g.y / 8) + K.pin); this.noRide = g;
    S.audio.play('kick'); this.pulse = 1;
  }
  _guards(zone) {
    const S = this.S, p = this.held ? S.player.pos : this.at;
    if (this.rider && this.rider.by !== this) this.rider = null;
    if (this.noRide?.stun <= 0) this.noRide = null;
    if (this.rider && zone) this._off();
    if (this.rider) { this.rider.x = p.x; this.rider.z = p.z; this.rider.pin = K.pin; }
    if (this.cool > 0 || !this.held && !this.list.length) return;
    for (const g of S.guards.list) {
      if (g.kind === 'dog' || g.pin > 0 || g.state === 'gone' || g.y > K.clear) continue;
      if (this.held) {
        if (zone || this.rider || g === this.noRide || g.stun <= 0 || range(p, g) > K.ride || !clear(S, p, g.x, g.z)) continue;
        g.stun = g.y = g.vy = 0; if (!S.guards.pin(g, K.pin, this)) continue;
        this.rider = g; this.seated = 0; this.n.rides++; this.pulse = 1; g.yaw = 0; S.audio.play('panic'); S.floatP(L('这位不收钱。', 'This one rides free.'), 'gold', 1);
      } else if (!g.stun && g.state !== 'sleep' && g.state !== 'nap' && range(p, g) <= K.push && clear(S, p, g.x, g.z)) { this._tip(p.x - g.x, p.z - g.z); return; }
    }
  }
  // 追逐扑空和失手有自己的慢动作，不能在收盘时一并解掉。
  _slow(on) {
    const game = this.S.game; if (!game) return;
    if (on && game.timeScale===1) { game.timeScale = K.slow; this.slow = true; }
    if (!on && this.slow) { if (game.timeScale===K.slow) game.timeScale = 1; this.slow = false; }
  }
  update(dt) {
    this.quick = pace(this.S);
    const S = this.S, P = S.player; if (this.idle || S.phase !== 'play') return;
    this.teach.update(dt); this.cool -= dt;
    if (this.fall && (this.fall.t += dt) >= K.tip) this._land();
    const zone = this.held && S.van.zone(P.pos.x, P.pos.z);
    this.chime -= dt; if (!zone || zone!==this.zone) this.chime = this.unloaded = 0;
    if (!zone || zone !== this.zone || this.full !== S.van.full || this.count !== this.list.length) { this.blocked = false; if (!zone || zone !== this.zone) this.tick = 1 / K.dock; }
    this.zone = zone; this.full = S.van.full; this.count = this.list.length;
    if (!this.fall && this.held && !P.grab && !P.busy?.lock) {
      const n = frame(this, P.pos.x, P.pos.z); if (n) this._scrape(n); this.hand.posture = this.duck > K.pinch ? bow : null;
      if (this.list.length && !zone) {
        const warn = this.warn; if (balance(this, P, dt)) this._tip(this.tx, this.tz);
        else if (!warn && this.warn) { S.audio.play('goldwobble'); S.floatP(L('往歪的方向跑！', 'Run into the lean!'), 'bad', .9); }
        else if (warn && !this.warn) { S.audio.play('catchpaw'); this.view.say(L('好险！','Phew!')); }
      } else steady(this, P);
      if (!this.fall && this.cool <= 0 && !zone) this._scoop(dt);
    }
    if (!this.held && !this.packed && !this.fall && S.api?.kit?.tray) this._crew();
    if (!this.fall) this._guards(zone);
    const c = this.counter; c.warn = !!this.warn; c.fill = this.warn ? 1 - this.warn / K.grace : this.load;
    // 红影亮起先给一步反应，方向对了就全速追，别让慢动作拖住救塔的脚。
    this._slow(this.held && this.warn>dt && !this.fall && !P.grab && !catching(this,S.input.move)); this.view.draw(dt);
  }
  leave() { this._slow(false); this.teach?.shut(); if (this.fall) this._land(); this._off(); if (this.held) this._park(); if (this.view) this.view.hide(); }
  dispose() { this._slow(false); this._off(); if (this.held) this._park(); }
}
