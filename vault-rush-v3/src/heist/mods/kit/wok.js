// 王婶的大铜锅。端着、架好、被踢翻是锅的状态，冷却和已出锅的货都不跟着收锅重置。
import * as THREE from 'three';
import { L } from '../../../i18n.js';
import { keyedText, keyText } from '../../../core/keys.js';
import { lerp, money, smooth, wrapAngle } from '../../../core/util.js';
import { KIT } from '../../../data/tune.js';
import { BTN, TEXT, toolKey } from '../../../data/kit.js';
import { springWok } from '../../../art/wok.js';
import { B } from '../../../art/characterKit.js';
import { WokView } from './wokView.js';
import { wear } from '../../../art/kitHero.js';
import Jack from './jack.js';
import { facing, pace, link, nearby, pass } from './pairs.js';
import { Once, toolHint } from './teach.js';
import { allowed, bulky, cooldown, edible, emptyPaws, feast, gather, parabola, seconds, serve, spillWok } from './wokCargo.js';

const K = KIT.wok, _a = new THREE.Vector3(), PI = Math.PI;
const BALL = { L:[1.45,.1,1.86,0],R:[1.45,.1,1.86,0],lean:.63,headX:-K.peek,crouch:.33 }, GLINT = { size:.16,speed:.32,up:.48 };
const WIND = { action:'grab', lean:-.34 }, KICK = { action:'kick', lean:-.24 }, STEAM = { color:'#ffffff', size:K.steamSize, speed:K.steamSpeed, up:K.steamUp };
const BAN = L('王婶交代了，传家宝不能炖！','Auntie said no heirloom stew!'), HOT = L('烫爪！','Hot!'), NO = L('这儿架不稳，换块空地','No room here. Try clear ground.');
const X = L('这单不生火，王婶只接银行的外卖','Kitchen closed. Bank deliveries only.');
const crewFood = (q) => edible(q.it);
const dist = (a,b) => Math.hypot(a.x-b.x,a.z-b.z);
const doorway = (d,x,z) => x >= d.x0 && x <= d.x1 && Math.abs(z-d.z) <= K.r || d.nx && z >= d.z0 && z <= d.z1 && Math.abs(x-d.x) <= K.r;
// 推到跟前再架锅也行。测落点时只避开即将入锅的那件，别的车和墙照常拦。
export function space(S,x,z) {
  const h = S.player.held, k = S.run.kit;
  if (k.has?.jack && k.lv?.wok>=2 && bulky(h) && h.p.c?.on && dist(h.p,{x,z})<=K.near) {
    h.p.c.on = false;
    try { return clearSpot(S,x,z); } finally { h.p.c.on = true; }
  }
  return clearSpot(S,x,z);
}
function clearSpot(S,x,z) {
  const G = S.grid, p = S.player.pos;
  if (!G.free(x,z,K.r) || !G.los(p.x,p.z,x,z,0) || S.van.inZone(x,z,K.r) || doorway(G.front,x,z) || S.areas.under(x,z)) return false;
  for (const r of S.areas.rooms) for (const d of r.doors) if (doorway(d,x,z)) return false;
  return true;
}

export default class Wok {
  static order = 425;
  constructor(S) {
    this.S = S; this.lv = S.run.kit.lv?.wok ?? 1; const r = S.run;
    this.button = toolKey(r.kit,'wok');
    this.closed = !!(r.plan.big || r.plan.act || r.plan.mini || r.place.kind !== 'bank');
    this.st = 'pack'; this.x = this.z = this.t = this.cool = this.bounce = this.steam = this.pressT = this.roll = this.ears = this.power = this.bubble = 0;
    this.n = { pots:0, mine:0, items:0, cats:0, kicks:0, fixes:0, tossed:0, feast:0, heavy:0, crew:0 };
    this.goal = { x:0,y:K.lip,z:0 }; this.mark = { x:0,y:2,z:0,ic:'wok' }; this.hat = { y:.68,z:-.1,rx:-.12,s:.61 };
    this.icon = { text:BTN.wok,ic:'wok' }; this.dim = { text:'',ic:'wok',busy:true };
  }
  build() {
    const S = this.S;
    if (this.closed) return;
    S.api.kit.catchBurst ||= (p,it,h) => pass(S,p,it,h,'smash');
    S.api.kit.wok = { at:this, accept:(p,it,how) => this._accept(p,it,how), put:(p,it,h,how) => this._put(p,it,h,how),
      lure:p => this.ready && nearby(S,p,this,KIT.pair.feed) ? this : null };
    this.o = springWok(); this._wear(); S.warm.push(this.o); this.view = new WokView(S);
    if (this.lv >= 2 && !S.run.kit.has.jack) { this.jack = new Jack(S); this.jack.movers(['atm']); }
    this.target = S.interact.add({ x:0,z:0,y:2,r:K.near,ground:true,kind:'wok',ic:'wok',mode:'tap',gone:true,
      near:() => this._range(), ready:(t) => this._ready(t), down:(t) => this._down(t),
      hold:(t,dt,held) => { if (this.jumping && t.mode === 'hold') { t.prog = Math.min(1,held/K.jump); if (t.prog >= 1) this._jump(); } },
      up:(t,held) => { if (this.jumping && held<K.jump && t.prog<1 && this.ready && this._ground() && this.near && S.phase==='play' && !S.player.held && !S.player.bag.length) this._load(); t.prog = 0; this.jumping = false; }, denied:(t) => S.floatP(t.sub || HOT,'info') });
    this.teach = new Once(S,{ key:'wok',ic:'wok',title:TEXT.wok.name,text:L('先拿货，转向空地按 {tool} 架锅。按 {action} 下锅，货自己回车！','Grab loot and face clear ground. Set the wok with {tool}, then launch with {action}!'),at:() => this._goal(),ok:() => this.n.mine > 0,say:L('出锅！','Order up!') });
  }
  _tray() {
    const S = this.S, t = S.api?.kit?.tray;
    return t?.count() && (S.player.held?.kind==='tray' || nearby(S,t.at,this,K.near)) ? t : null;
  }
  _point(dt) {
    const S = this.S;
    if (this.st!=='down' || S.player.held?.kind!=='tray' || !(this._tray()?.count()>=KIT.pair.hint) || S.state.d.seen['pair.trayWok']) { this.lesson?.shut(); return; }
    if (S.state.d.seen['kit.trayWok'] && !this.lesson?.told) return;
    this.teach.shut();
    this.lesson ||= new Once(S,{key:'trayWok',ic:'wok',title:L('王婶要加菜','Auntie wants seconds'),text:L('端到锅边按 {action}，连背包一起下锅！','Walk up and press {action} to launch the tray and Backpack together!'),at:()=>this.mark,ok:()=>false});
    this.lesson.update(dt);
    if (this.lesson.told) { this.teach.on = false; S.state.d.seen['kit.trayWok'] ||= S.run.no || 1; }
  }
  hud() { this.view?.hud(); }
  start() { if (this.closed) this.S.ui.toast(X,'info'); }
  _goal() {
    const S = this.S, P = S.player, p = P.pos, m = this.mark; let b = null, d = Infinity;
    if (this.st !== 'pack') b = this;
    else if (P.held || P.bag.length) { m.x = p.x + Math.sin(P.yaw)*K.ahead; m.z = p.z + Math.cos(P.yaw)*K.ahead; return m; }
    else {
      for (const l of S.items.loose) if (l.type === 'coin' && !l.claim && dist(l,p)<d && !S.areas.under(l.x,l.z)) { b = l; d = dist(l,p); }
      for (const s of S.level.shelves) if (s.n && dist(s,p)<d && !S.areas.under(s.x,s.z)) { b = s; d = dist(s,p); }
    }
    if (!b) return null; m.x = b.x; m.z = b.z; return m;
  }
  _wear() { wear(this.S.player.ch,'head',this.o,this.hat); }
  get near() { const S = this.S, p = S.player.pos; return dist(p,this)<=K.pick && S.grid.los(p.x,p.z,this.x,this.z,0); }
  get full() { return this.lv >= 3 && !this.n.feast; }
  get ready() { return this.st === 'down' && !this.cook && !this.cool && !this.cat; }
  _range() {
    const P = this.S.player, h = P.held, p = this.lv >= 2 && bulky(h) ? h.p : P.pos, d = dist(p,this);
    return d > K.near || !this.S.grid.los(p.x,p.z,this.x,this.z,0) ? Infinity : d;
  }
  _no(s) { this.S.audio.play('deny'); this.S.floatP(s,'info'); return false; }
  tool(key = 'tool') {
    const S = this.S, P = S.player;
    if (this.closed) return this._no(X);
    if (this.cook || this.st==='place' || this.st==='fix') return this._no(L('等锅准备好','Wait for the wok'));
    if (P.held?.drive && !(this.lv>=2 && S.run.kit.has.jack && bulky(P.held))) return this._no(bulky(P.held) ? L('大件要地牛和二级锅','Big loot needs a jack and Lv. 2 wok') : BAN);
    if (P.busy || P.grab) return this._no(L('腾出手再来','Free your paws first'));
    if (this.st !== 'pack') {
      if (!this.near) { S.hud.find(this,'wok',()=>this.st==='pack' || this.near); return this._no(L('走近了才收得回','Get closer to pack it')); }
      if (this.st === 'tip') return this._no(L('先扶正，汤要洒了','Right it first. Mind the soup!'));
      if (this.full && !this.cool) { this.key = S.input.btn(key); this.pressT = 0; return true; }
      this._pack(); return true;
    }
    const x = P.pos.x + Math.sin(P.yaw)*K.ahead, z = P.pos.z + Math.cos(P.yaw)*K.ahead;
    if (!space(S,x,z)) return this._no(NO);
    this.target.x = this.goal.x = this.x = x; this.target.z = this.goal.z = this.z = z; this.st = 'place'; this.t = 0;
    this.from = this.o.getWorldPosition(new THREE.Vector3()); S.scene.add(this.o); this.o.rotation.set(0,0,0); P.act('grab',K.place); S.audio.play('whoosh'); return true;
  }
  _pack() {
    this.st = 'pack'; this.target.gone = true; this._clear(); this._wear(); this.S.audio.play('pickup'); this.S.player.act('grab'); this.bounce = this.power = 0;
  }
  _long(dt) {
    if (!this.key) return;
    const S = this.S, P = S.player;
    if (!this.ready || !this.near || P.grab || P.busy || S.phase !== 'play') { this.key = null; return; }
    if (!this.key.down) { this.key = null; this._pack(); return; }
    this.pressT += dt;
    if (this.pressT < K.feast) return;
    this.key = null;
    if (!allowed(P,this.lv)) return this._no(BAN);
    const list = feast(S,this.x,this.z);
    if (!list.length) return this._no(L('锅里只剩空气了','Nothing but air on the menu'));
    this.n.feast++; S.floatP(BTN.wokAll,'gold',1.35); this._cook(list);
  }
  prompt(t) { this.jack?.prompt(t); }
  _ready(t) {
    t.quiet = false;
    const S = this.S, P = S.player, h = P.held;
    if (S.interact.active === t && !this.jumping) return 1; // 按下已交货，松手前别顺便扫身旁的货架
    t.pri = KIT.ground; // 锅跟床一样只搭把手：凉锅、不能炖、跳锅玩都排最后，身边的货架和门先来
    if (this.key) { t.verb = BTN.wokAll; t.touch = BTN.wokAll; t.sub = this.hint; t.prog = this.pressT/K.feast; return 2; }
    t.val = 0; t.sub = ''; if (!this.jumping) t.prog = 0;
    if (this.st === 'tip') { t.verb = t.touch = BTN.wokUp; return 1; }
    if (this.st !== 'down' || this.cook || this.cat || h?.kind === 'hook' || h?.drive && !bulky(h) && h.kind !== 'cart') return 0;
    if (!allowed(P,this.lv)) {
      if (h?.drive) return 0;
      t.verb = t.touch = L('不能炖','No stew'); t.sub = BAN; return 2;
    }
    if (this.cool > 0) {
      const s = Math.ceil(this.cool);
      if (this.last !== s) { this.last = s; this.wait = L('再等'+s+'秒',s+'s left'); }
      t.quiet = !!this.line; t.verb = t.touch = this.wait; t.sub = HOT; // 货飞出时留出锅口，触屏键照常报秒
      return 2;
    }
    if (this.full) {
      const key = keyText(this.button);
      if (this.device !== key) { this.device = key; this.hint = keyedText(toolHint(this.S,'wok',L('按住 {tool} 摆满汉全席','Hold {tool} for a feast'))); }
      t.sub = this.hint;
    }
    if (!h && !P.bag.length && !this._tray() && this._ground()) { t.mode = 'hold'; t.touch = BTN.wokIn; t.verb = L('轻按收地货，按住弹回车','Tap for loose loot, hold to ride'); }
    else if ((!h || h.kind==='tray') && !P.bag.length && !this._tray()) { t.mode = 'hold'; t.touch = BTN.wokFly; t.verb = L('跳进锅里弹回车尾','Hop in and fly back'); }
    else { t.pri = h?.drive ? K.first : facing(S,this) ? KIT.pair.aim : KIT.ground; t.mode = 'tap'; t.verb = t.touch = BTN.wokIn; }
    return 1;
  }
  _down(t) {
    const S = this.S;
    if (this.st === 'tip') { this.st = 'fix'; this.t = 0; S.player.act('grab',K.right); S.audio.play('flip'); return; }
    if (t.mode === 'hold') { this.jumping = true; return; }
    if (this.ready) this._load();
  }
  _ground() {
    const S = this.S;
    return S.items.loose.find(l=>l.rest && !l.locked && !l.claim && !l.gone && !l.hop && l.hold<=0 && edible(l.it) && nearby(S,l,this,K.r));
  }
  _load() {
    const S = this.S, tray = this._tray(), list = emptyPaws(S);
    const pile = tray?.take(K.max-list.length);
    if (pile?.length) {
      if (list[0]?.heavy) list.push(...pile); else list.unshift(...pile);
      link(S,'trayWok',this); this.lesson?.shut(); S.state.d.seen['kit.wok'] ||= S.run.no || 1;
    }
    if (list[0]?.heavy && S.run.kit.has.jack) link(S,'jackWok',this);
    if (!list.length) for (let l; list.length<K.max && (l=this._ground());) {
      S.items.remove(l,true); S.take.lock(l.it); S.take.got(l.it); list.push({it:l.it,h:l.h,x:l.x,y:l.y,z:l.z});
    }
    this._cook(list);
  }
  label(k) {
    if (k === 'action' && this.target && this.S.interact.cur === this.target && this.target.dim) { this.dim.text = this.target.touch; return this.dim; }
    if (k !== 'tool') return null;
    const b = this.icon; b.text = this.st === 'pack' ? BTN.wok : this.key ? BTN.wokAll : BTN.wokOff;
    b.busy = this.closed || this.st !== 'pack' && (!this.near || this.st !== 'down'); return b;
  }

  // ------------------------------------------------ 接抛袋和路过的伙计
  lock(x,z,yaw,range) {
    if (!this.ready || this.S.player.held?.kind !== 'sack') return null;
    const d = Math.hypot(this.x-x,this.z-z);
    return d <= Math.min(range,K.toss) && Math.abs(wrapAngle(Math.atan2(this.x-x,this.z-z)-yaw)) < K.cone && this.S.grid.los(x,z,this.x,this.z,0) ? this.goal : null;
  }
  flying(l) {
    if (!this.ready || !edible(l.it) || l.claim || l.vy >= 0 || l.y > K.lip || l.y < K.lip-K.spring || dist(l,this) > K.r) return false;
    this.S.items.remove(l,true); this.n.tossed++; this._cook([{ it:this.S.take.lock(l.it),h:l.h,x:l.x,y:l.y,z:l.z }],l.by); return true;
  }
  // 喷嘴和爆竹会一连送来好几件，第一件压住锅底，最后一起起飞。
  _accept(p,it,how) {
    return (this.ready || how!=='crew' && this.cook?.feed && this.cook.list.length<K.max) && !this.key && !this.jumping && edible(it) && nearby(this.S,p,this,how==='smash' ? KIT.pair.catch : how==='crew' ? K.near : KIT.pair.feed,how==='smash');
  }
  _put(p,it,h,how) {
    const S = this.S, q = { it,h,x:p.x,y:p.y,z:p.z };
    if (!this.cook) this.cook = {feed:true,list:[],t:0};
    const c = this.cook; c.list.push(q); c.wait = KIT.pair.wait;
    q.h ||= S.items.make(it.type,it);
    S.items.launch(q.h,_a.copy(p),new THREE.Vector3(this.x,K.lip,this.z),{dur:K.scoop,arc:K.scoopArc,done:()=>{}});
    S.take.got(it); link(S,how+'Wok',this);
  }
  _heavy() {
    const S = this.S, h = S.player.held;
    if (this.lv<2 || !this.ready || this.key || this.jumping) return;
    if (S.run.kit.has.jack && bulky(h) && allowed(S.player,this.lv) && this._range()<=K.near) { this._load(); return; }
    if (!S.run.kit.has.twin) return;
    for (const d of S.heavy.drag) {
      const s = d.s;
      if (!nearby(S,s,this,KIT.pair.feed)) continue;
      S.heavy.unhook(d); s.c.on = false; s.state = 'air'; S.refreshPaths();
      this._cook([{it:s.it,h:{type:'statue',mesh:s.mesh},heavy:s,statue:true,x:s.x,y:0,z:s.z}]);
      link(S,'twinWok',this); break;
    }
  }
  _crew(called=false) {
    const S = this.S;
    for (const w of S.crew.list) if ((!called || w.focus) && w.state === 'home' && w.hold.length+w.bag.length && w.hold.length+w.bag.length<=K.max && dist(w,this) <= (w.focus && S.run.kit.has.whistle ? KIT.pair.catch : K.near) && S.grid.los(w.x,w.z,this.x,this.z,0) && w.bag.every(edible) && w.hold.every(crewFood)) {
      const tray = S.api?.kit?.tray, goods = w.hold[0]?.it || w.bag[0];
      if (tray?.accept(w,goods,'crew') && dist(w,tray.at)<dist(w,this)) continue;
      if (S.api?.kit) link(S,w.focus && S.run.kit.has.whistle ? 'callWok' : 'crewWok',this);
      this.n.crew++; this._cook(emptyPaws(S,w),w.by); break;
    }
  }
  _cook(list,by='me') {
    if (!list.length) return;
    const S = this.S, heavy = !!list[0].heavy;
    this.cook = { list,by,heavy,t:0 }; this.key = null;
    this.pressCount = 0; this.power = heavy ? 1 : Math.min(1,list.length/K.full);
    gather(S,list,this.x,this.z); S.audio.play(heavy ? 'hammerup' : 'sack');
  }
  _fire() {
    const S = this.S, batch = this.cook; this.cook = null; this.bounce = K.rebound; this.cool = this.coolFor = cooldown(S,batch?.list);
    this.bubble = K.bubble; this.snap = true;
    S.noise(S.alarm ? K.cost : K.quiet[this.lv-1],L('出锅！','Order up!'),_a.set(this.x,K.shoutY,this.z),'wok'); S.hitStop(K.stop); this._call();
    if (!batch) return;
    if (S.run.usedKit) S.run.usedKit.wok = 1; this.n.pots++; if (batch.by === 'me') this.n.mine++; this.n.items += batch.list.length; if (batch.heavy) this.n.heavy++;
    this.line = this.view.start(this.x,this.z,batch.list,batch.by==='me' || this.near);
    serve(S,batch.list,batch.by,this.x,this.z,(net,refused) => { if (net>0) S.floatV('+'+money(net),'gold',1.2); if (refused) S.refuse(); },(i,n,gain,last) => this.view.receive(i,n,gain,last));
    if (this.teach?.on && batch.by === 'me') { if (S.alarm) { S.state.d.seen['kit.wok'] = S.run.no || 1; this.teach.on = false; } else this.teach.update(0); }
  }

  _burst() {
    const S = this.S;
    this.snap = false; this.bounce = K.rebound;
    S.audio.play('potgong'); S.audio.play('boing',{ rate:K.extra-this.power }); S.engine.shake(K.shake*(K.launch+this.power));
    S.fx.emit('star',_a.set(this.x,K.lip,this.z),14,{ speed:3,up:4 });
  }

  // ------------------------------------------------ 保安和锅
  _call() {
    const S = this.S;
    for (const g of S.guards.list) if (g.lure?.who !== this) g.wokT = 0;
    S.guards.lure({ who:this,sec:K.chase,r:K.hear,filter:(g) => g.state !== 'gone' && g.state !== 'nap' && g.kind !== 'dog' && !g.pin && S.grid.los(g.x,g.z,this.x,this.z,.1) });
  }
  _clear() { for (const g of this.S.guards.list) if (g.lure?.who === this) { g.lure = null; g.think = 0; g.wokT = 0; } }
  guard(g,what) { if (what === 'down' && g.lure?.who === this) { g.lure = null; g.wokT = 0; } }
  drive(g,dt) {
    if (g.lure?.who !== this || this.st !== 'down') return null;
    if (dist(g,this) > K.foot || !this.S.grid.los(g.x,g.z,this.x,this.z,0)) { g.wokT = 0; return null; }
    g.vx = g.vz = 0; g.yaw = Math.atan2(this.x-g.x,this.z-g.z);
    if (!g.wokT) { this.S.audio.play('signhuh'); this.S.ui.floatAt(_a.set(g.x,2.3,g.z),this.S.camera,L('查封厨房！','Kitchen closed!'),'bad'); }
    g.wokT = (g.wokT || 0)+dt;
    const swing = g.wokT >= K.kick*K.kickAt;
    if (g.wokT >= K.kick) this._tip(g);
    return swing ? KICK : WIND;
  }
  _tip(g) {
    const S = this.S; this.side = g.x < this.x ? -1 : 1; this.st = 'tip'; this.t = 0; this.n.kicks++; this._clear(); this.key = null;
    if (this.cat && !this.cat.up) {
      const P = S.player, r = P.ch.root; r.scale.copy(this.cat.size); r.position.copy(P.pos); P.pos = r.position; P.busy = null; this.cat = null;
    }
    if (this.cook) { spillWok(S,this.cook.list,this.x,this.z); this.cook = null; }
    this.bounce = 0; S.audio.play('kick'); S.audio.play('rl_pot_on'); S.engine.shake(K.shake); S.puff(this,8);
  }

  // ------------------------------------------------ 本店也送老板
  _landing(out) {
    const S = this.S, m = S.van.mouth, G = S.grid, r = S.player.r;
    for (let i=0; i<5; i++) for (let j=0; j<7; j++) {
      const x = m.x + (j%2 ? -1 : 1)*Math.ceil(j/2)*r*2, z = m.rear + K.tail + i*r;
      if (G.free(x,z,r)) return out.set(x,0,z);
    }
    out.set(m.x,0,m.rear+K.tail); G.resolve(out,r); return out;
  }
  _jump() {
    const S = this.S, P = S.player;
    if (!this.ready || P.held && P.held.kind!=='tray' || this._tray() || P.bag.length || this._range()>K.near) return;
    const dur = seconds(this.x,this.z,S.van.mouth), root = P.ch.root;
    this.cat = { t:0,dur,from:P.pos.clone(),size:root.scale.clone(),start:new THREE.Vector3(this.x,K.lip,this.z),air:true,lock:true,stay:true,face:'scream',action:'none',pose:BALL,zoom:K.catCam,glint:0 };
    // 人飞在房顶上，脚底的触发器留在原处，别替玩家开门、踩激光。
    P.pos = P.pos.clone(); P.vx = P.vz = P.speed = 0; P.busy = this.cat; P.inv = Math.max(P.inv,K.catMax); S.interact.got = true;
    this.pressCount = 0; this.power = 1; S.audio.play('wokmeow'); this.n.cats++; this.jumping = false;
  }
  _ride(dt) {
    const S = this.S, P = S.player, r = P.ch.root, c = this.cat;
    const b = P.ch.mesh.skeleton.bones;
    if (!c) {
      if (this.roll > 0) {
        this.roll = Math.max(0,this.roll-dt); const k = 1-this.roll/K.roll, wave = Math.sin(PI*k);
        r.rotation.x = this.roll ? -2*PI*k : 0; r.scale.copy(this.size).multiplyScalar(1-wave*K.flutter); r.position.y = wave*K.leap;
        if (!this.roll) this.ears = K.ears;
      } else if (this.ears>0) {
        this.ears = Math.max(0,this.ears-dt); const k = this.ears/K.ears, u = k*Math.sin(4*PI*k)*K.twitch;
        b[B.ear].rotation.x += u; b[B.head].rotation.z += u*K.flutter;
      }
      return;
    }
    c.t += dt+Number.EPSILON; r.visible = !P.hidden; r.rotation.y = 0;
    if (c.t < K.curl) {
      const k = smooth(c.t/K.curl); r.position.lerpVectors(c.from,c.start,k); r.position.y += Math.sin(k*PI)*K.flipHop-K.spring*k;
      r.scale.copy(c.size).multiplyScalar(lerp(1,K.curlScale,k)); return;
    }
    if (!c.up) { c.up = true; this._fire(); }
    // 后半程只剩演出，脚下已能从车尾起步。走动就加速俯冲，新动作直接接落地。
    if (c.lock && c.t>=K.catMax) {
      c.lock = false; this._landing(P.pos); P.airPose = c;
      if (P.busy===c) P.busy = null;
    }
    if (!c.lock) {
      if (P.speed) c.t += dt*K.dive;
      if (P.busy || P.grab || P.held || S.phase!=='play' || S.input.btn('action').pressed || S.input.btn(this.button).pressed || S.input.btn('throw').pressed) c.t = K.curl+c.dur+dt;
    }
    const k = Math.min(1,(c.t-K.curl)/c.dur), u = Math.sin(PI*k), paw = Math.sin(c.t*K.paw), kick = Math.cos(c.t*K.paw);
    r.position.copy(parabola(c.lock ? this._landing(_a) : _a.copy(P.pos),c.start,k)); r.rotation.x = -K.peek*u;
    r.scale.copy(c.size).multiplyScalar(lerp(K.curlScale,1,k)+u*K.flutter);
    b[B.armL].rotation.set(-paw*K.spread,0,K.spread+kick*K.flutter); b[B.armR].rotation.set(paw*K.spread,0,-K.spread+kick*K.flutter);
    b[B.thighL].rotation.x = kick*K.spread; b[B.thighR].rotation.x = -kick*K.spread;
    b[B.shinL].rotation.x = Math.max(0,paw); b[B.shinR].rotation.x = Math.max(0,-paw);
    b[B.hips].position.y += u*K.crush; b[B.head].rotation.x = -K.peek;
    for (const g of S.guards.list) if (g.kind!=='dog') g.lookUp = !g.stun && dist(g,r.position)<K.guardLook ? K.glance*u : 0;
    if ((c.glint -= dt) <= 0) { c.glint = K.glint; S.fx.emit('star',r.position,2,GLINT); }
    if (k < 1) return;
    this.size = c.size; this.cat = P.airPose = null; this.roll = P.grab || P.hidden ? 0 : K.roll; r.rotation.set(0,P.yaw,0); P.pos = r.position; if (P.busy === c) P.busy = null;
    S.puff(P.pos,9); S.audio.play('land'); S.engine.shake(K.shake);
  }
  _pose(dt) {
    const S = this.S, o = this.o, { pot,coil } = o.userData, c = this.cook;
    if (this.snap && S.hs<=0) this._burst();
    const k = this.bounce/K.rebound, wave = Math.sin((1-k)*4*PI)*k, force = K.launch+this.power;
    const press = this.snap ? 1 : c ? smooth(Math.min(1,c.t/(K.pour-K.fold))) : this.cat && !this.cat.up ? this.cat.t/K.curl : 0;
    coil.scale.y = Math.max(K.springMin,1-press+wave*force); pot.position.y = coil.position.y+(K.spring-coil.position.y)*coil.scale.y;
    pot.rotation.z = wave*K.sway*force; pot.scale.y = pot.scale.x*(1+wave*K.flutter-press*K.crush);
    pot.material.emissiveIntensity = Math.sqrt(this.cool/(this.coolFor || 1))*(K.heat+K.red*Math.sin(S.t*K.hiss));
    if (this.st==='down') {
      const hop = Math.max(0,Math.sin(Math.min(1,(1-k)/K.launch)*PI));
      o.position.y = hop*K.jumpY*force; o.rotation.z = wave*K.flutter*force;
    }
    if (this.st === 'pack') return;
    this.t += dt;
    if (this.st === 'place') {
      const u = Math.min(1,this.t/K.place); o.position.lerpVectors(this.from,_a.set(this.x,0,this.z),u); o.position.y += Math.sin(u*PI)*.48;
      o.scale.setScalar(this.hat.s+(1-this.hat.s)*u); o.rotation.z = Math.sin(u*PI)*.38;
      if (u >= 1) { this.st = 'down'; this.target.gone = false; this.bounce = K.rebound; S.puff(this,6); S.audio.play('land'); S.audio.play('rl_pot_on'); }
      return;
    }
    if (this.st === 'tip' || this.st === 'fix') {
      const f = this.st === 'fix', a = Math.min(1,this.t/(f ? K.right : K.topple)), u = f ? 1-a : a;
      const jump = Math.sin(PI*u), tip = smooth(u)+Math.sin(2*PI*u)*(f ? K.boot : -K.boot);
      o.rotation.z = this.side*(tip*K.tipAngle+jump*K.overshoot); o.position.set(this.x-this.side*K.flipX*u,K.flipY*u+K.flipHop*jump,this.z);
      if (f) S.player.ch.mesh.skeleton.bones[B.chest].rotation.x -= jump*K.sway;
      if (f && a >= 1) { this.st = 'down'; this.n.fixes++; this.bounce = K.rebound; S.audio.play('land'); }
    }
    if (this.cool > 0 && (this.bubble -= dt)<=0) { this.bubble = K.bubble; S.audio.play('rl_bubble',{vol:K.bubbleVol}); }
    if (this.cool > 0 && (this.steam -= dt) <= 0) { this.steam = K.puff*(2-this.cool/this.coolFor); pot.getWorldPosition(_a); _a.y += .83; S.fx.emit('smoke',_a,2,STEAM); }
  }
  update(dt,rawDt=dt) {
    pace(this.S);
    if (this.closed) return;
    const S = this.S;
    this.cool = Math.max(0,this.cool-dt); this.bounce = Math.max(0,this.bounce-dt);
    this._ride(this.cat ? rawDt : dt); this._long(dt);
    if (this.cook?.feed) {
      const c = this.cook;
      if ((c.wait-=dt)<=0 || c.list.length===K.max) {
        for (const q of c.list) { S.items.unfly(q.h); q.x = this.x; q.y = K.lip; q.z = this.z; }
        this._cook(c.list);
      }
    } else if (this.cook) {
      const c = this.cook; c.t += dt;
      const n = Math.min(c.list.length,K.show), count = Math.min(n,Math.floor((c.t-K.scoop)/(K.pour-K.scoop-K.fold)*Math.max(1,n-1))+1);
      if (count>this.pressCount) { this.pressCount = count; S.audio.play('teaclink',{rate:K.ping+K.chime*count}); }
      if (c.t >= K.pour + (c.heavy ? K.heavyPause : 0)) this._fire();
    }
    this._pose(dt);
    if (this.coolFor && S.phase==='play') {
      S.input.setRing(this.button,this.cool ? 1-this.cool/this.coolFor : null,this.cool ? 'cd' : '');
      if (!this.cool) this.coolFor = 0;
    }
    const live = this.st!=='pack' && !this.cat?.up && this.near;
    S.hud.subject = live ? this.mark : null; this.mark.x = this.x; this.mark.z = this.z;
    this.view.pile(this,live && (this.cook || this.snap) ? this.pressCount : 0);
    this.view.update(dt,this.cat); this.line = this.view.q;
    if (S.phase !== 'play') return;
    if (this.ready && S.run.kit.has.cape) for (const g of S.guards.list) {
      if (g.state!=='cape' || dist(g,this)>K.foot || !nearby(S,g,this,K.foot)) continue;
      const a = g.yaw+PI;
      if (S.guards.down(g,KIT.cape.stun,'cape',Math.sin(a)*KIT.pair.fly,Math.cos(a)*KIT.pair.fly,KIT.pair.toss)) {
        this.power = 1; this._burst(); link(S,'capeWok',this);
      }
    }
    this._heavy(); this._point(dt);
    if (this.ready && !this.key && !this.jumping && !S.input.btn('action').down) {
      const mine = this.near && !!(S.player.held || S.player.bag.length);
      if (!mine || S.run.kit.has.whistle) this._crew(mine);
    }
    if (!this.lesson?.told) this.teach.update(dt);
  }
  alarm() { this.lesson?.shut(); this.teach?.shut(); }
  leave() {
    const P = this.S.player, r = P.ch.root;
    if (this.cat) { r.scale.copy(this.cat.size); r.position.copy(P.pos); P.pos = r.position; r.rotation.x = 0; if (P.busy===this.cat) P.busy = null; P.airPose = this.cat = null; }
    this.lesson?.shut(); this.teach?.shut(); this._clear(); if (this.view?.q) this.view.clear();
  }
}
