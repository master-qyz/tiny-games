// 老街和同牌对照共用的司机。沿用 bank 选货，茶盘先跑一趟，腾出手后再架锅或举锤。
import { Bot } from '../bots/bank.js';
import { space } from '../../src/heist/mods/kit/wok.js';

export class Delivery extends Bot {
  constructor(S,o = {}) {
    super(S,o); const find = id => S.mods.list.find(m => m.id === 'kit/' + id);
    this.wok = find('wok'); this.tray = find('tray'); this.hammer = find('hammer');
    this.keys = { tool:0,tool2:0 }; this.aim = this.swing = this.sweep = this.next = 0;
  }
  key(b,id) {
    const k = this.S.run.kit.tool2 === id ? 'tool2' : 'tool';
    if (!this.S.input.btn(k).down) { b[k] = true; this.keys[k]++; }
    return b;
  }
  step(dt) {
    const S = this.S, P = S.player, p = P.pos, h = P.held, b = { move:{x:0,y:0} }, W = this.wok, T = this.tray, H = this.hammer;
    if (S.phase !== 'play' || S.run.chase.took || P.grab || P.busy || S.crack.lock) return super.step(dt);
    if (T?.held) {
      if (T.fall) return b;
      if (T.warn) { b.move.x = T.tx; b.move.y = -T.tz; b.run = true; return b; }
      if (T.n.loaded && !T.list.length || S.time < 30 || T.blocked || S.alarm) { this.job = null; return this.key(b,'tray'); }
      if (this.job && (this.done(this.job) || S.t > this.until)) { this.avoid.set(this.job.o,S.t+15); this.job = null; }
      if (T.packed || T.list.length && T.short < Infinity || T.list.length >= 16 || this.back) { this.job = null; this.back = T.list.length > 0; if (this.back) { this.dock(b,{mag:.83}); return b; } }
      if (!this.job) {
        this.o.only = ['cash','gold','coin']; this.job = this.choose(); this.o.only = null; this.until = S.t+6;
        if (!this.job) { if (T.list.length) this.back = true; else this.key(b,'tray'); return b; }
      }
      this.goto(b,this.job.x,this.job.z,{near:.12,mag:T.list.length ? .84 : 1,run:!T.list.length}); return b;
    }
    if (W && !W.closed && W.st !== 'pack') {
      if (W.st === 'place' || W.st === 'fix' || W.cook) return b;
      if (!W.near) { this.goto(b,W.x,W.z,{near:.6}); return b; }
      // 三级锅一晚只能摆一次满汉全席，等到能连架上的金条一起弹回车再按住。
      if (W.full && W.ready && !S.alarm && (W.key || S.level.shelves.some(q => q.type === 'gold' && q.n >= 6 && Math.hypot(q.x-W.x,q.z-W.z)<7 && !S.areas.under(q.x,q.z)))) {
        const k = S.run.kit.tool2 === 'wok' ? 'tool2' : 'tool'; if (!S.input.btn(k).down) this.keys[k]++; b[k] = true; return b;
      }
      if (W.st === 'tip' || W.ready && (P.bag.length || h)) { b.action = !S.input.btn('action').down; return b; }
      return this.key(b,'wok');
    }
    if (H) {
      if (H.raising) { b[S.run.kit.tool2 === 'hammer' ? 'tool2' : 'tool'] = H.up < .5; return b; }
      if (H.fall || S.t < this.swing) return b;
      if (S.t < this.sweep) {
        const near = S.items.loose.filter(l => l.hammer && !l.claim && P.room(l.it) && Math.hypot(l.x-p.x,l.z-p.z)<4 && S.grid.los(p.x,p.z,l.x,l.z,.15));
        if (near.length) { this.goto(b,near[0].x,near[0].z,{near:.55}); return b; }
      }
      if (!h && !H.back && S.t > this.next && !S.alarm && !S.out && S.time > 25 && H.n.swings < 3 && !S.van.inZone(p.x,p.z)) {
        const near = q => Math.hypot(q.x-p.x,q.z-p.z)<2.2 && S.grid.los(p.x,p.z,q.x,q.z,0,{skip:'prop'});
        if (P.bagSlots+2 <= P.bagCap && (S.level.boxes.some(q => !q.done && !q.claim && !q.safe && near(q)) || S.level.cases.some(q => !q.done && near(q))) || S.level.shelves.some(q => q.kind === 'gold' && q.n >= 5 && near(q))) {
          this.swing = S.t+1.34; this.sweep = this.swing+1.8; this.next = S.t+3.2; this.job = null; return this.key(b,'hammer');
        }
      }
    }
    const take = h ? h.kind === 'stack' ? h.bars.length+h.pend >= Math.min(9,P.st.stackMax) || !this.job || this.done(this.job) : h.kind === 'sack' || h.item?.type === 'painting'
      : P.bag.length && (!this.job || this.done(this.job) || P.bagSlots >= P.bagCap*.92);
    if (!W || W.closed || !take || S.van.inZone(p.x,p.z,1) || S.time < 8 || ++this.aim > 60) { this.aim = 0; return super.step(dt); }
    if (W.cool > 0) return super.step(dt);
    const room = a => space(S,p.x+Math.sin(a),p.z+Math.cos(a));
    if (room(P.yaw)) { if (P.speed < 1) { this.aim = 0; this.job = null; this.key(b,'wok'); } return b; }
    for (let i=1;i<=16;i++) {
      const a = P.yaw+Math.PI/8*Math.ceil(i/2)*(i%2 ? 1 : -1);
      if (room(a)) { b.move.x = Math.sin(a)*.42; b.move.y = -Math.cos(a)*.42; return b; }
    }
    this.dock(b); return b;
  }
}
