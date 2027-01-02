// 蹦床：道具键铺收，床边按动作键送一整份，空手自己跳。抛来的货照常接，够不着车就接着往前弹。
// 保安踩上去飞出去、晕 2 秒，第四次漏气，这一趟就没了；伙计和你自己踩上只是蹦一下（抱着金塔会晃）；推车压上去颠一下，不漏气。
import * as THREE from 'three';
import { L } from '../../../i18n.js';
import { KIT } from '../../../data/tune.js';
import { BTN, TEXT } from '../../../data/kit.js';
import { trampoline } from '../../../art/kitWorld.js';
import { trampPack, wear } from '../../../art/kitHero.js';
import { wrapAngle } from '../../../core/util.js';
import { facing, pace, link, nearby } from './pairs.js';
import { sink, bounceOff, lob } from './shot.js';
import { Once } from './teach.js';
import { bulky, edible, emptyPaws } from './wokCargo.js';
import { marks, miss, send, jump, fly } from './trampFlight.js';

const K = KIT.tramp, TOP = K.top, _v = new THREE.Vector3(), IN = 0.8;

export default class Tramp {
  static order = 430;
  constructor(S) { this.S = S; this.st = 'pack'; this.x = this.z = 0; this.t = 0; this.pops = 0; this.sq = 0; this.on = new Set(); this.hopT = 0; this.gasT = 0; this.n = { in: 0, on: 0, guards: 0 }; }
  build() { const S = this.S; S.api.kit.tramp = { tip:() => this._tip(), lure:p => this.st==='down' && nearby(S,p,this,KIT.pair.feed) ? this : null };
    this.mark = marks(S);
    this.target = S.interact.add({ x:0,z:0,r:K.pick,ground:true,mode:'tap',ic:'tramp',kind:'tramp',gone:true,
      near:()=>this._distance(),ready:t=>this._ready(t),down:t=>this._use(t),denied:t=>S.floatP(t.sub,'info',.85) });
    this.release = {verb:L('松手','Let go'),touch:BTN.jackOff,ic:'gloves',done:()=>S.carry.release()};
    this.goal = {x:S.van.mouth.x,y:TOP,z:S.van.mouth.rear+K.best,ic:'tramp'};
    if (S.run.place.kind==='bank') this.teach = new Once(S,{ key:'tramp',ic:'tramp',title:TEXT.tramp.name,
      text:S.input.touch ? L(`离车尾 ${K.reach} 米以内点「${BTN.tramp}」。端货到床边，点大按钮「${BTN.trampSend}」。`,`Tap ${BTN.tramp} within ${K.reach} m of the van. Bring loot and tap the big ${BTN.trampSend} button.`) : L(`离车尾 ${K.reach} 米以内按 {tool} 铺床。端货到床边，按 {action} 弹上车。`,`Set the mat with {tool} within ${K.reach} m of the van. Bring loot and press {action} to launch.`),
      at:()=>this.st==='pack' ? this.goal : this.target,ok:()=>this.sent || this.n.in>0 || this.st==='dead',say:L('床边空手按动作键，老板也能飞。','Empty paws? Press Use by the mat to jump.') });
    this.o = trampoline(); this.o.visible = false; S.scene.add(this.o); S.warm.push(this.o); this.pack = wear(S.player.ch, 'bag', trampPack(), { y: 0.02, z: S.run.kit.has.tray ? -0.56 : -0.3 }); }

  // ---------------------------------------------------------------- 铺和收
  _distance() {
    const S = this.S, P = S.player, p = P.pos, q = P.held?.p;
    const dist = a => Math.hypot(a.x-this.x,a.z-this.z), d = q && dist(q)<dist(p) ? q : p;
    return nearby(S,d,this,K.pick) ? dist(d) : Infinity;
  }
  get near() { return this._distance()<=K.pick; }
  _no(text) { this.S.audio.play('deny'); this.S.floatP(text,'info',.85); return false; }
  tool() {
    const S = this.S, P = S.player; if (this.st==='dead') return this._no(L('蹦床漏气了',"It's gone flat"));
    if (this.st==='place') return this._no(L('还在铺床','Still unfolding'));
    if (P.grab || P.busy) return this._no(L('先忙完手上的事','Finish that first'));
    if (this.st === 'down') { if (!this.near) { S.hud.find(this,'tramp',()=>this.st!=='down' || this.near); S.audio.play('deny'); S.floatP(L('走近了才收得回', 'Get closer to pack it'), 'info', 0.85); return false; } this.st = 'pack'; this.target.gone = true; this.mark.root.visible = false; this.on.clear(); this.o.visible = false; this.pack.visible = true; S.audio.play('pickup', { rate: 0.8 }); S.fx.emit('dust', _v.set(this.x, 0.1, this.z), 6, { speed: 1.5 }); P.act('grab', 0.25); return true; }
    this._spot(); this.mark.place(this); this.mark.root.visible = true; this.show = K.hint;
    S.floatP(this.plan ? L('这儿弹得到车！','The van is in range!') : miss(this),this.plan ? 'good' : 'bad',1.2);
    this.st = 'place'; this.t = 0; this.o.visible = true; this.pack.visible = false; P.act('grab', K.place); S.audio.play('whoosh', { vol: 0.4, rate: 0.8 }); return true;
  }
  /** 面前 1.2 米；前面是墙就往近处收，别铺进墙里 */
  _spot() {
    const P = this.S.player, G = this.S.grid, sx = Math.sin(P.yaw), cz = Math.cos(P.yaw); let d = K.ahead; while (d > 0.3 && !G.los(P.pos.x, P.pos.z, P.pos.x + sx * (d + 0.4), P.pos.z + cz * (d + 0.4), 0.2)) d -= 0.15;
    _v.set(P.pos.x + sx * d, 0, P.pos.z + cz * d); G.resolve(_v, K.r,{self:P.held?.p?.c}); this.x = _v.x; this.z = _v.z; this.o.position.set(this.x, 0, this.z); this.o.rotation.y = P.yaw;
  }

  _reason(h) {
    if (h?.kind==='cart' || h?.item?.type==='trophy' || h?.top?.item?.type==='trophy') return L('镇店货得亲自送上车','Escort the Showpiece yourself');
    if (h?.kind==='hook') return L('钢索钩得挂到金像上','Clip the hook to a statue');
    if (h?.kind==='push') {
      if (!bulky(h) || h.p.heft>K.heft) return L('太重了，得推到车尾','Too heavy. Roll it to the van.');
      if (this.S.run.stats.noBig) return L('小跑车装不下大件','Big stuff won’t fit the Roadster');
      return null;
    }
    if (h?.kind==='tray' && !this.S.api.kit.tray.count() && h.h.length) return L('盘子在翻，先站稳','Tray tipping. Steady it first.');
    if (h && !(h.kind==='tray' || h.kind==='stack' && (!h.top || edible(h.top.item)) || h.kind==='sack' || h.kind==='art' && edible(h.item))) return L('这件得亲自送上车','Carry this one to the van');
    return null;
  }
  _ready(t) {
    const S = this.S, P = S.player, h = P.held;
    if (this.st!=='down' || P.busy || h?.pose==='none') return 0;
    if (S.interact.active===t) return 1; // 按下已经弹走，松手前别顺手扫身旁的货架
    if (h?.kind==='tray' && !h.h.length && !P.bag.length) return 0;
    t.alt = h?.drive ? this.release : null;
    t.ride = !h && !P.bag.length;
    t.verb = t.touch = t.ride ? BTN.trampJump : BTN.trampSend;
    t.sub = this._reason(h) || '';
    if (!t.sub && !t.ride && !this.plan) t.sub = miss(this);
    t.block = !!t.sub;
    // 床只是搭把手：身边还有货架、门、散货，动作键先归它们。弹不了的、空手蹦着玩的永远排最后；
    // 推着大件是专程来的，能弹时才压过“松手”。
    t.pri = t.block || t.ride ? KIT.ground : h?.drive ? K.first : facing(S,this) ? KIT.pair.aim : KIT.ground;
    if (t.block) return 2;
    if (t.ride) t.sub = L('推方向跳，松手朝车尾跳','Steer to jump. Release to aim for the van.');
    return 1;
  }
  _use(t) {
    const S = this.S, P = S.player, h = P.held;
    if (t.ride) { jump(this); return; }
    // 墙或闸可能刚被打开，出手前再验一次。交完手里的那份才轮到背包。
    this.mark.place(this); this._ready(t);
    if (t.block) return this._no(t.sub);
    if (h?.p && !S.van.accepts(h.p.it,null,this.mouth.box)) return this._no(L('车厢放不下，先别松手','No room. Keep hold of it.'));
    const tray = h?.kind==='tray' && h.h.length, hand = h && h.kind!=='tray';
    if (!tray && !hand && !P.bag.every(edible)) return this._no(L('包里有件货得亲自送','Carry this bag to the van'));
    const list = tray ? S.api.kit.tray.take(h.h.length) : hand ? emptyPaws(S,null,true) : P.emptyBag().map(it=>({it,x:P.pos.x,y:1,z:P.pos.z}));
    if (!list.length) return this._no(L('货还没拿稳','Wait for the loot'));
    S.carry.hush(); send(this,list); this.sent = true; S.interact.got = true;
    if (tray) link(S,'trayBed',this);
    else if (h?.p && S.run.kit.has.jack) link(S,'jackBed',this);
    else if (list.some(q=>q.it.m?.vac)) link(S,'vacBed',this);
  }
  start() { this.teach?.update(0); }
  alarm() { this.teach?.shut(); }
  leave() { this.alarm(); this.mark.root.visible = false; }

  // ---------------------------------------------------------------- 弹东西
  /** 抛的时候也当靶子：铺好了、够得着、从这儿弹得进车厢，就套得上 */
  lock(x, z, yaw, range) {
    if (this.st !== 'down' || this.S.player.held?.kind === 'art') return null; const S = this.S, dx = this.x - x, dz = this.z - z, d = Math.hypot(dx, dz);
    return d > 1.2 && d < range && Math.abs(wrapAngle(Math.atan2(dx, dz) - yaw)) < 0.4 && S.grid.los(x, z, this.x, this.z, 0.12, { h: 1.2 }) && lob(S, this.x, TOP, this.z, K.reach) ? { x: this.x, y: TOP, z: this.z } : null;
  }
  _tip() {
    const S = this.S, P = S.player;
    if (this.st!=='down' || !nearby(S,P.pos,this,K.pick)) return false;
    const t = S.api.kit.tray;
    if (!t?.count()) return false;
    const list = t.take(t.count()), I = S.items, x = this.x, z = this.z, to = new THREE.Vector3(x,TOP,z), yaw = P.yaw;
    for (const [i,q] of list.entries()) {
      const a = yaw+q.j*KIT.pair.spread;
      I.place(q.h,q.x,q.y,q.z,q.angle);
      I.launch(q.h,_v.set(q.x,q.y,q.z),to,{dur:KIT.tray.tip,arc:KIT.tray.arc,delay:i*KIT.pair.bedGap,done:h=>{
        const l = I.drop(q.it,x,TOP,z,Math.sin(a),0,Math.cos(a),{h,thrown:true});
        l.by = q.it.by; l.from = Math.hypot(x-S.van.at.x,z-S.van.at.rear); l.tray = true; l.last = i===list.length-1;
        S.take.returning.add(q.it);
      }});
    }
    link(S,'trayBed',this); return true;
  }
  flying(l) {
    const S = this.S; if (l.bounce) { const q = S.van.enter(l); if (q) { if (l.it.type !== 'trophy' && !sink(S, l, [{ it: l.it, h: l.h }], q, { bounce: true })) bounceOff(S, l); if (l.it.type !== 'trophy') return true; } }
    if (this.st !== 'down' || l.vy >= 0 || l.y > TOP || l.y < -0.1 || Math.hypot(l.x - this.x, l.z - this.z) > K.r) return false; this._boing(1); this.n.on++; l.y = TOP; l.ghost = 0; l.wall = false;
    const prize = l.it.type === 'trophy', P = S.player, q = prize ? null : lob(S, l.x, l.y, l.z, K.reach); l.t = 0; l.rest = false;
    if (q) { l.vx = q.vx; l.vy = q.vy; l.vz = q.vz; l.aimed = true; l.bounce = true; l.left = l.tray ? 0 : 1; this.n.in++; return false; }
    const T = prize ? 1 : 0.8, m = prize ? K.prize : K.hop, d = Math.hypot(l.vx, l.vz) || 1, ux = prize ? Math.sin(P.yaw) : l.vx / d, uz = prize ? Math.cos(P.yaw) : l.vz / d; l.vx = (ux * m) / T; l.vz = (uz * m) / T; l.vy = (0.1 - TOP) / T + 8 * T; l.aimed = false; return false;
  }
  _boing(k, rate = 1) { this.sq = k; this.S.audio.play('boing', { rate: rate * (1 + this.S.rng() * 0.08), vol: 0.6 + k * 0.4 }); }

  // ---------------------------------------------------------------- 谁踩上来了
  /** 从外面踩进来的那一下才算 */
  _step(o, x, z, r = IN) { const inside = Math.hypot(x - this.x, z - this.z) < r, was = this.on.has(o); if (inside && !was) { this.on.add(o); return true; } if (!inside && was) this.on.delete(o); return false; }
  _feet() {
    const S = this.S, P = S.player, h = P.held; let t = 0;
    for (const g of S.guards.list) { if (g.state === 'gone' || g.stun > 0 || g.y > 0.3) continue; const dx = g.x - this.x, dz = g.z - this.z, d = Math.hypot(dx, dz) || 1; if (d > IN) continue; const sp = Math.hypot(g.vx || 0, g.vz || 0), ux = sp > 0.6 ? -g.vx / sp : dx / d, uz = sp > 0.6 ? -g.vz / sp : dz / d; const cape = g.state==='cape';
      if (S.guards.down(g, cape ? KIT.cape.stun : K.stun, 'tramp', ux * K.back * 1.9, uz * K.back * 1.9, cape ? KIT.pair.toss : 6.5)) { if (cape) link(S,'capeBed',this); t++; S.ui.floatAt(_v.set(g.x, 2.4, g.z), S.camera, L('弹飞！', 'Boing!'), 'good', 1.2); } }
    if (t) { this.n.guards += t; this.pops += t; this._boing(1.4, 0.8); S.fx.emit('star', _v.set(this.x, 0.8, this.z), 10, { speed: 3, up: 3 }); if (this.pops >= K.pops) return this._burst(); }
    if (h?.drive) { const p = h.p, x = p?.x ?? P.pos.x, z = p?.z ?? P.pos.z; if (this._step('cart', x, z, 1.1)) { const no = this._reason(h) || !this.plan && miss(this); if (no) S.floatP(no,'info',.85); this._boing(1.3, 0.7); S.engine.shake(0.3); if (p) { p.vx *= 0.35; p.vz *= 0.35; p.tilt = 0.25; } } }
    else if (this._step('me', P.pos.x, P.pos.z)) { this.hopT = 0.42; this._boing(0.8, 1.15); if (h?.kind === 'stack') { const a = S.rng() * 6.28; h.vx += Math.cos(a) * 1.3; h.vz += Math.sin(a) * 1.3; } }
    for (const w of S.api.crew?.list || []) if (this._step(w, w.x, w.z)) { S.api.crew.hop(w); this._boing(0.6, 1.3); }
  }
  _burst() { const S = this.S; this.target.gone = true; this.mark.root.visible = false; this.st = 'dead'; this.gasT = 1.1; this.on.clear(); S.audio.play('pffft'); S.fx.emit('dust', _v.set(this.x, 0.3, this.z), 14, { speed: 2.5, up: 1.5 }); S.ui.floatAt(_v.set(this.x, 1.6, this.z), S.camera, L('蹦床漏气了', "It's gone flat"), 'bad', 1.1); }

  update(dt) {
    pace(this.S); this.teach?.update(dt);
    if (this.teach?.told && this.teach.on) {
      this.S.state.d.seen['kit.tramp'] ||= this.S.run.no || 1;
      if ((this.taught=(this.taught||0)+dt)>=K.lesson) { this.teach.on = false; this.teach.shut(); }
    }
    if (this.ride) { fly(this,dt); return; }
    if (this.st==='down') {
      this.show -= dt;
      this.mark.root.visible = this.S.phase==='play' && (this.show>0 || this.near);
    }
    const S = this.S, o = this.o; if (this.hopT > 0) { this.hopT = Math.max(0, this.hopT - dt); S.player.pos.y = S.player.grab ? 0 : Math.sin((this.hopT / 0.42) * Math.PI) * 0.55; }
    if (this.st === 'pack') return;
    if (this.st === 'place') { this.t += dt; const k = Math.min(1, this.t / K.place); o.scale.setScalar(0.25 + 0.75 * k); if (k >= 1) { this.st = 'down'; this.target.x = this.x; this.target.z = this.z; this.target.gone = false; S.audio.play('land', { vol: 0.5, rate: 1.4 }); this._step('me', S.player.pos.x, S.player.pos.z); } return; }
    if (this.st === 'dead') { if (this.gasT <= 0) return; this.gasT -= dt; const k = Math.max(0, this.gasT / 1.1); o.scale.set(1, 0.12 + 0.88 * k, 1); if (this.gasT <= 0) { this.gasT = 0; } return; } // 瘪了的摊在地上，没用了
    this.sq = Math.max(0, this.sq - dt * 2.6); const c = o.userData.cloth; c.scale.y = 1 + Math.sin(this.sq * 14) * this.sq * 1.6 + this.sq * 0.8; c.position.y = 0.32 - Math.max(0, Math.sin(this.sq * 14)) * this.sq * 0.12; if (S.phase === 'play') this._feet();
  }
  label(k) {
    if (k !== 'tool') return null; if (this.st === 'dead') return { text: L('漏气了','Flat'), ic: 'tramp', busy: true };
    return { text: this.st === 'pack' ? BTN.tramp : BTN.trampOff, ic: 'tramp', busy: this.st==='place' || (this.st === 'down' && !this.near) };
  }
}
