// 快递先问，袋子空了再问随身件。冷却跟这趟车走，临时换成快递也照常转。
import { clamp, damp, lerp } from '../../../core/util.js';
import { keyed } from '../../../core/keys.js';
import { ROADKIT as K } from '../../../data/tune.js';
import { ROAD_BTN, ROAD_USE, TOOL_KEYS } from '../../../data/kit.js';
import { L } from '../../../i18n.js';
import { overlap } from '../../hull.js';
import { chasing } from '../../parcelPlan.js';
import { kitArt, driver, cover, bed } from './kitArt.js';
import { swing, chipHit } from './kitHammer.js';

const PI = Math.PI, W = K.wok, T = K.tray, J = K.tramp, unit = x => clamp(x,0,1);
const tips = {
  wok:L('按 {tool} 给最近的警车扣锅，撞谁传谁','Press {tool} to blind the nearest cop. Crashes pass the wok on!'),
  tray:L('按 {tool} 飞盘铲车，对准接盘赚茶钱','Press {tool} to flip cops. Line up to catch the tray for a tip!'),
  hammer:L('等车贴近，按 {tool} 抡一圈','Let them get close, then press {tool} to swing!'),
  tramp:L('按 {tool} 腾空，踩警车顶再弹','Press {tool} to jump. Land on a cop to bounce again!'),
};
// 盘沿、弹床和飞回来的锅都按车实际转过的盒子判。
function touch(p,s,x,r) {
  const h = p.hull, a = s-h.s, b = x-h.x;
  return Math.abs(a*h.c+b*h.n) <= h.hl+r && Math.abs(b*h.c-a*h.n) <= h.hw+r;
}
class Gadget {
  constructor(E,key) {
    this.E = E; this.key = key;
    this.kind = E.run.kit[key]; this.lv = E.run.kit.lv?.[this.kind] || 1;
    this.seen = 'road.'+this.kind; this.phase = ''; this.gap = 1; this.flying = false;
    this.cd = this.wide = this.t = this.uses = this.hits = this.flips = this.catch = this.pass = this.stomps = 0;
    this.struck = new Set(); this.touched = new Set(); this.chip = b => chipHit(this,b);
  }
  build() {
    const E = this.E; this.art = kitArt(E,this.kind); this.roof = K.roof[+(E.run.kit.shell === 'roadster')] + (E.van.model.tall || 0);
  }
  button() { return [this.dive ? L('下踩','Stomp') : ROAD_BTN[this.kind],this.kind]; }
  _ring() {
    const E = this.E, el = E.hud.tools?.[this.key], q = (this.cd || this.phase) && !this.dive && !this.covered ? Math.min(99,Math.round((1-this.cd/this.total)*100)) : -1;
    if (this.ring === q) return; this.ring = q;
    E.input.setRing(this.key,q < 0 ? null : q/100,q < 0 ? '' : 'cd'); E.input.setMood(this.key,q < 0 ? '' : 'idle');
    if (el) { E.hud.cls(el,'off',q >= 0); if (q >= 0) el.style.setProperty('--ready',q+'%'); }
  }
  _teach() {
    const E = this.E; if (this.tip || E.state.d.seen[this.seen] || E.teach || E.tipNow || E.noSpawn || E.say.busy || this.covered) return;
    this.tip = keyed(tips[this.kind].replace('{tool}','{'+this.key+':'+this.kind+'}')); E._tip(this.tip,K.tip);
  }
  get covered() { return this.key==='tool' && (this.E.api.parcel?.bag.length || this.E.hud.toolPic && this.E.hud.toolPic!==this.kind); }
  use() {
    const E = this.E, v = E.van, k = this.kind;
    if (E.over || this.covered) return false;
    if (this.dive && !E.fin.jumped) { v.vy = -J.dive; this.dive = false; E.audio.play('whoosh'); E.relabel(); return true; }
    if (this.cd || this.phase) { const n = Math.ceil(this.cd); E.floatVan(n ? L(`再等 ${n} 秒`,`${n}s left`) : L('还在路上','Still in play'),'info'); return true; }
    if (k === 'tramp' && (v.air || E.fin.jumped)) { E.floatVan(L('落地再弹','Land first'),'info'); return true; }
    if (k === 'wok') {
      this.target = this._nearest();
      if (!this.target) { E.floatVan(L('等警车上桌','Wait for a cop'),'info'); return true; }
    }
    this.uses++; this.cd = this.total = K.cd; this.t = this.puff = 0; this.struck.clear(); this.touched.clear();
    if (!E.state.d.seen[this.seen]) { E.state.d.seen[this.seen] = E.run.no || 1; E.state.touch(); }
    if (this.tip && E.tipNow === this.tip) { E.tipNow = null; E.tipEnd = 0; E.hud.setTip(null); }
    if (!E.rookie && !E.run.plan.act && !E.run.plan.mini) { E.api.roadkit.gap = K[k].gap ?? K.gap; E.mult.set('police','roadkit',K[k].police ?? K.police); }
    if (k === 'wok') { this.phase = 'throw'; this.bow = Math.sign(this.target.x-v.x)||1; this.fromS = v.s-v.hl; this.fromX = v.x; this.fromY = v.h+this.roof; }
    if (k === 'tray') {
      this.phase = 'out'; this.lane = this.x = v.x;
      this.dx = Math.sign((this._nearest()?.x ?? 0)-v.x) || 1;
    }
    if (k === 'hammer') this.phase = 'spin';
    if (k === 'tramp') {
      this.phase = 'place'; this.s = v.s+v.hl+v.v*(J.toss+J.roll); this.x = v.x; this.fromS = v.s; this.yaw = v.yaw; this.fromY = v.h+this.roof;
    }
    E.audio.play(k === 'hammer' ? 'hammerup' : 'whoosh'); this._ring(); return true;
  }
  _nearest() {
    const E = this.E, v = E.van; let a, d = Infinity;
    for (const p of E.police.list) if (chasing(p)) { const r = Math.hypot(p.s-v.s,p.x-v.x); if (r < d) { d = r; a = p; } }
    return a;
  }
  spark(s,x,y) { this.E.fx.emit('spark',s,x,y,K.sparks,K.spark); }
  hit(p) { if (!this.touched.has(p)) { this.hits++; this.touched.add(p); } }
  flip(p,label) {
    if (p.gone || p.wreck) return;
    this.hit(p); this.E.police._damage(p,p.hp,Math.sign(p.x-this.E.van.x)||1,label);
  }
  wreck(p) { if (this.touched.delete(p)) { this.flips++; const P = this.E.police; P.cool = Math.max(P.cool, K.calm); } } // 刚掀翻一辆，喘口气再来下一拨
  // 扣锅。真正分离车身时才传锅，绝不在两辆之间反复传。旧司机立刻交回原来的追车逻辑。
  clash(a,b) {
    if (this.phase !== 'blind') return;
    const p = this.target, q = a === p ? b : b === p ? a : null;
    if (!q || !chasing(q) || this.struck.has(q)) return;
    const next = this.chain < W.max ? q : null; this._lob(next,true);
    this.flip(p,L('碰瓷锅','Wok collision')); if (next) this.pass++;
  }
  _lob(next,hit = false) {
    const p = this.target; p.freeRoll = false; if (!hit) this.touched.delete(p);
    this.fromS = p.s; this.fromX = p.x; this.fromY = p.y+p.K.h+W.lid;
    this.bow = Math.sign((next||p).x-this.E.van.x)||1; this.target = next; this.phase = next ? 'pass' : 'back'; this.t = 0; this.E.audio.play('boing');
  }
  police(p,dt) {
    const E = this.E;
    if (p !== this.target || this.phase !== 'blind') return false;
    if (E.over || E.fin.leash(p) != null) { this._lob(null); return false; }
    E.police._set(p,'tail'); p.freeRoll = true; p.stop = null; p.slip = 0; p.cash = false;
    const wave = Math.sin(this.t*W.sway+p.phase);
    p.v = damp(p.v,E.van.v*W.speed,W.brake,dt); p.vx = W.skid*wave; p.yaw = wave; return true;
  }
  wok() {
    const E = this.E, v = E.van, p = this.target, first = this.phase === 'throw', back = !p;
    if (p && !chasing(p)) { this._lob(null); return; }
    if (this.phase === 'blind') {
      cover(this,p);
      if (this.t >= W.life) this._lob(null);
      return;
    }
    const u = unit(this.t/(first ? W.fly : back ? W.back : W.leap)), arc = Math.sin(PI*u);
    if (first) driver(this,unit(arc*2),PI+v.yaw);
    const s = lerp(first ? v.s-v.hl : this.fromS,back ? v.s-v.hl : p.s,back ? 1-(1-u)**2 : u), x = lerp(this.fromX,back ? v.x : p.x,u), y = lerp(this.fromY,back ? v.h+1 : p.y+p.K.h+W.lid,u)+arc*W.high;
    // 飞到镜头跟前时向旁边划弧。起落点和回锅判定仍用原线。
    const edge=E.track.half(s)-W.clip, bow=x+this.bow*arc*W.bow;
    const dx=E.ways?.has(s)?E.ways.clip(s,bow,W.clip,Math.sign(x)):clamp(bow,Math.min(-edge,x),Math.max(edge,x));
    E.dyn.put(this.art.prop,s,dx,y,0,PI*(1+2*u),arc*W.tilt,W.size*(back ? unit((1-u)/W.fold) : first ? unit(u*4) : 1));
    if (back) {
      // 三级：回锅路上还会捎翻一辆。
      if (this.lv >= 3 && !this.clipped) for (const q of E.police.list) if (chasing(q) && !this.struck.has(q) && touch(q,s,x,W.clip) && y < q.K.h+W.size) { this.clipped = true; this.flip(q,L('回锅车','Second helping')); break; }
      if (u === 1) { this.phase = ''; E.audio.play('rl_pot_on'); this.spark(s,x,y); }
    } else if (u === 1) {
      this.chain = first ? 1 : this.chain+1; this.clipped = false; this.struck.add(p); this.hit(p); this.phase = 'blind'; this.t = 0;
      E.audio.play('potgong'); E.engine.shake(K.shake); this.spark(p.s,p.x,p.K.h);
      E.floatVan(this.chain > 1 ? L('下一桌！','Next table!') : L('请揭盖！','Lid on!'),'gold');
      if (this.lv >= 2) { // 二级：开锅的蒸汽把旁车也呛得打滑
        E.fx.emit('smoke',p.s,p.x,p.K.h,K.sparks,K.steam);
        for (const q of E.police.list) if (q !== p && chasing(q) && Math.hypot(q.s-p.s,q.x-p.x)<W.steam) { q.slip = W.slip; q.cash = false; E.police._set(q,'tail'); }
      }
    }
  }
  tray(dt) {
    const E = this.E, v = E.van, t = this.t, out = this.phase === 'out', roll = this.phase === 'roll';
    const u = unit(t/(out ? T.out : roll ? T.roll : T.back)), f = Math.sin(PI*u);
    const s = v.s-v.hl-v.tail-(out ? T.range*u : roll ? T.over*f : T.range*(1-u));
    if (out) {
      const W=E.ways, q=W?.has(s) && W.bounds(s,W.chosen || Math.sign(v.x)), wall = (q ? this.dx>0?q.hi:-q.lo : E.track.half(s)+E.margin(s,this.dx))-T.size*T.edge;
      this.x += this.dx*T.speed*dt;
      if (this.x*this.dx >= wall) { this.x = this.dx*wall; this.dx *= -1; E.audio.play('teaclink'); this.spark(s,this.x,T.lip); }
    } else this.x = lerp(this.fromX,roll ? v.x : this.lane,u);
    if(E.ways?.has(s)) this.x=E.ways.clip(s,this.x,T.size*T.edge);
    const y = E.ground(s,this.x)+T.lip+(roll ? f : out ? (1-unit(t/T.mark))*T.launch : u*u);
    E.dyn.put(this.art.prop,s,this.x,y,roll ? 0 : E.t*T.turn,roll ? t*T.turn : .1,roll ? PI/2 : this.dx*T.yaw+T.spin*Math.sin(E.t*T.turn),T.size*(roll ? 1-u*u : 1));
    E.fx.blob(s,this.x,y,0,T.size,T.size);
    if (!roll) {
      for (const p of E.police.list) if (chasing(p) && Math.abs(y-p.y)<p.K.h && touch(p,s,this.x,T.size*T.edge)) {
        this.flip(p,L('掀桌！','Table flip!')); p.vy = T.up; p.w.set(0,0,this.dx*T.flip); this.spark(s,this.x,y);
      }
      // 二级铲飞路障，三级回程顺路端回补给。
      if (this.lv >= 2) for (const o of E.obs.list) if (!o.dead && !o.wait && Math.abs(s-o.s)<o.hl+T.lip && Math.abs(this.x-o.x)<o.hw+T.lip) {
        if (o.def.fly) E.obs.fling(o,v.v,this.dx*T.speed);
        else if (!out && o.def.pick && this.lv >= 3) { o.dead = true; E.obs.goods.take(o); }
      }
    }
    if (u < 1) return;
    this.fromX = this.x; this.t = 0;
    if (out) {
      this.phase = 'return'; const dx = this.lane-v.x;
      E.floatVan(Math.abs(dx)<T.grab ? L('稳住，接盘！','Hold steady!') : dx<0 ? L('← 左接盘','← Catch left') : L('右接盘 →','Catch right →'),'info');
    } else if (roll) { this.phase = ''; E.audio.play('pickup'); }
    else if (Math.abs(this.lane-v.x)<T.grab && !v.air) {
      this.phase = ''; this.catch++; E.audio.play('teaclink'); E.stunt(L('茶钱！','Tea money!'),T.tip,v.x); this.spark(s,v.x,y);
    } else {
      this.phase = 'roll'; this.cd += T.roll; this.total += T.roll; E.audio.play('scrape'); E.floatVan(L('盘子自己滚回来','Tray rolling back'),'info');
    }
  }
  _jump(p) {
    const E = this.E, v = E.van;
    if (p) {
      this.stomps++; this.flip(p,L('踩车顶','Roof stomp')); p.vy = 0; p.vs = 0;
      v.h = p.y+p.K.h+J.kick; E.stunt(L('再弹！','Encore!'),J.tip,v.x);
    } else { v.h += J.kick; this.phase = 'air'; this.t = 0; v.airT = 0; this.padHit = false; }
    E.api.roadkit.flying = v.air = true; v.lift = v.vy = p ? J.hop : J.up; v.fit(); E.onJump(); E.audio.play('boing'); this.spark(v.s,v.x,v.h);
    if (this.lv >= 3) { this.dive = true; E.relabel(); }
  }
  tramp() {
    const E = this.E, v = E.van;
    if (E.fin.jumped) { this.land(); return; }
    if (this.phase === 'place') {
      const u = unit(this.t/J.toss), f = Math.sin(PI*u), ground = E.ground(this.s,this.x);
      bed(this,lerp(this.fromS,this.s,u),this.x,lerp(this.fromY,ground,u)+f*J.high,unit(u*2),1,u*2*PI);
      if (u === 1 && v.s+v.hl>=this.s && touch(v,this.s,this.x,J.size*J.edge) && !v.air) this._jump(null);
      else if (v.s-v.hl>this.s || this.t>J.wait) this.phase = '';
      return;
    }
    if (this.t<J.pad+J.fold) {
      const u = unit((this.t-J.pad)/J.fold);
      bed(this,lerp(this.s,v.s-v.hl,u),lerp(this.x,v.x,u),lerp(E.ground(this.s,this.x),v.h,u)+Math.sin(u*PI),1-u,1-Math.cos(this.t*PI/J.roll)*Math.exp(-this.t/J.roll),u*PI);
      // 二级：留在路上的床还够把第一辆追兵弹翻。
      if (this.lv>=2 && !u && !this.padHit) for (const p of E.police.list) if (chasing(p) && touch(p,this.s,this.x,J.lip)) { this.padHit = true; this.flip(p,L('蹭蹦床','Free bounce')); E.audio.play('boing'); break; }
    }
    if (v.vy >= 0) return;
    for (const p of E.police.list) if (!p.gone && !p.wreck && Math.abs(v.h-p.y-p.K.h)<=J.lip && overlap(v.hull,p.hull)) { this._jump(p); break; }
  }
  land() {
    if (this.kind !== 'tramp') return;
    this.E.api.roadkit.flying = false; this.phase = ''; if (this.dive) { this.dive = false; this.E.relabel(); }
  }
  update(dt) {
    const E = this.E; if (E.over) return;
    if (this.tip && E.tipNow === this.tip && this.covered) { E.tipNow = null; E.tipEnd = 0; E.hud.setTip(null); }
    this._teach();
    if (this.cd) { this.cd = Math.max(0,this.cd-dt); if (!this.cd) E.relabel(); }
    this._ring(); this.pan = damp(this.pan || 0,this.phase ? K[this.kind].view : 0,K.pan,dt);
    if (!this.phase) return;
    this.t += dt; this.puff -= dt;
    if (this.kind === 'hammer') swing(this,dt);
    else this[this.kind](dt);
  }
  dispose() { this.struck.clear(); this.touched.clear(); this.E = this.art = this.target = this.tip = null; }
}

// 每件单算冷却和命中。车只有一辆，按最远的镜头拉开，起跳、扣锅交给对应的那件。
export default class RoadKit extends Gadget {
  static order = 400;
  constructor(E) {
    const keys = TOOL_KEYS.filter(n=>ROAD_USE[E.run.kit[n]]);
    super(E,keys[0]); E.mods.provide('roadkit',this);
    this.all = [this,...keys.slice(1).map(n=>new Gadget(E,n))];
  }
  build() { super.build(); for (const g of this.all) if (g!==this) g.build(); }
  rings() { for (const g of this.all) g._ring(); }
  buttons() { return Object.fromEntries(this.all.map(g=>[g.key,g.button()])); }
  tool(key='tool') { return this.all.find(g=>g.key===key)?.use() || false; }
  update(dt) {
    super.update(dt); this.wide = this.pan || 0;
    for (const g of this.all) if (g!==this) { g.update(dt); this.wide = Math.max(this.wide,g.pan || 0); }
  }
  police(p,dt) { return super.police(p,dt) || this.all.some(g=>g!==this && g.police(p,dt)); }
  clash(a,b) { super.clash(a,b); for (const g of this.all) if (g!==this) g.clash(a,b); }
  wreck(p) { super.wreck(p); for (const g of this.all) if (g!==this) g.wreck(p); }
  land() { super.land(); for (const g of this.all) if (g!==this) g.land(); }
  dispose() { delete this.E.api.roadkit; for (const g of this.all) if (g!==this) g.dispose(); super.dispose(); }
}
