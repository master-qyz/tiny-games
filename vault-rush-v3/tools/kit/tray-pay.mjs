// 模拟页真打。node tools/kit/tray-pay.mjs [局数] [组别] [银行] [起始序号]，一行一局。
// 同一银行里每十二副轮完一次背包 × 茶盘等级，各组用同一手牌和同一个撤离司机。
import { launch } from '../sim/page.mjs';
import { loadBots } from '../drive.mjs';
import { BANKS } from '../bot-escape.mjs';
import assert from 'node:assert/strict';
const [, , rounds=24, groups='solo,tray,bag,empty,wok,tramp,jack,hammer,pack,duo', banks=BANKS.join(','), start=0] = process.argv;
const g = await launch({params:'debug&fresh&noloop&norender&nobatch&q=low',w:480,h:320}), V=globalThis.__vr;
try {
  await loadBots(g.page,['bank','road']);
  const {Delivery} = await __imp('/tools/kit/delivery.js'), {fairGear}=await __imp('/src/game/eco.js'), {fresh}=await __imp('/src/game/fresh.js'), {settle}=await __imp('/src/game/settle.js');
  const nop=()=>{}, hz=20;
  // bag 是默认空道具司机，手搬和镇店货照常。pack 限背包货，duo 加盘也不手搬大件，solo 只端盘，empty 只手搬。
  class Runner extends Delivery {
    constructor(S,group) {
      super(S,['pack','duo'].includes(group) ? {only:['cash','nook','box','jewel','key','lock']} : group==='empty' ? {only:['gold','coin','painting','pallet','statue','trophy']} : {});
      this.solo=group==='solo'; this.bed=S.mods.list.find(m=>m.id==='kit/tramp');
      // 原本会自动进包的地面零钱也别捡，背包容量仍是这局的真实等级。
      if (this.solo || group==='empty') S.player.canStow=S.player.room=()=>false;
      if (this.solo) this.o.only=[];
    }
    step(dt) {
      const S=this.S, P=S.player, p=P.pos, t=this.tray, b={move:{x:0,y:0}};
      if(S.phase!=='play' || P.grab || P.busy || S.crack.lock) return super.step(dt);
      if(this.bed?.st==='pack' && !this.keys.tool && p.z>S.van.at.rear+4) return this.key(b,'tramp');
      if(!t?.held) return super.step(dt);
      if(t.fall) return b;
      if(t.warn) { b.move={x:t.tx,y:-t.tz}; b.run=true; return b; }
      const n=t.list.length, last=S.alarm || S.time<(this.solo ? 11 : 29), home=S.van.inZone(p.x,p.z);
      if(t.blocked || (!n && !P.bag.length && (last || this.back && !this.solo))) {
        this.job=null; this.back=false; return this.key(b,'tray');
      }
      if(this.back && !n && !P.bag.length) this.back=false;
      if(this.job && (this.done(this.job) || S.t>this.until)) { this.avoid.set(this.job.o,S.t+10); this.job=null; }
      // 走到远架子往往要两秒。先看这一帧有没有拿到货，不能把赶路当成等货。
      if(n!==this.n0 || this.b0!==P.bag.length) { this.got=S.t; this.b0=P.bag.length; this.n0=n; }
      if(this.back || last || t.packed || n>=36 || P.bagSlots>=P.bagCap || (n && S.t-this.got>1.6)) {
        this.back=true; this.job=null;
        if(!home) { this.dock(b,{mag:.92}); if(t.lv===3 && !t.used && t._mouth() && n>3) b.throw=true; }
        return b;
      }
      if(!this.job) {
        const old=this.o.only;
        this.o.only=t.sources.some(q=>q.art) ? ['gold','cash','coin','painting'] : ['gold','cash','coin']; this.job=this.choose(); this.o.only=old; this.until=S.t+7;
        if(!this.job) { if(n || P.bag.length) this.back=true; else return this.key(b,'tray'); return b; }
      }
      const j=this.job;
      this.goto(b,j.x,j.z,{near:.32,mag:n ? .82 : 1,run:!n});
      if(!this.solo && S.interact.cur?.sh?.type==='cash' && P.room('cash')) b.action=true;
      return b;
    }
  }
  V.ui.instant=true; let index=0;
  for(let i=+start;i<+start + +rounds;i++) for(const place of banks.split(',')) {
    const ch=BANKS.indexOf(place)+1, seed=5+i*17, bag=[0,3,6,10][i%4], lv=i%3+1;
    let hand;
    for(const group of groups.split(',')) {
      if(process.env.SKIP && +process.env.SKIP > index++) continue;
      const id=['solo','duo'].includes(group) ? 'tray' : ['empty','bag','pack'].includes(group) ? null : group, kit={items:id?[id]:[],lv:id?{[id]:lv}:{}};
      const save=fresh(0); save.seed=seed; save.story.ch=ch; save.stat.runs=save.stat.wins=save.seen.escape=save.seen.heist=1;
      const t0=performance.now();
      await V.debug.start({save,place,ch,seed,tier:1,relic:null,gear:{...fairGear(ch),backpack:bag},kit});
      const S=V.cur,r=S.run, bot=new Runner(S,group), t1=performance.now();
      const deal=JSON.stringify(r.hand); assert.ok(!hand || deal===hand); hand=deal; assert.deepEqual(r.kit.items,kit.items);
      // 无画面跑表，跳过绘制、人物表情及 HUD 刷新，保留碰撞、付款和所有输入。
      S.hud.update=S.light.update=S.people.update=S.fx.update=S._sound=nop;
      for(const a of [S.player,...S.guards.list,...S.crew.list]) if(a.ch) a.ch.animate=nop;
      let end=false, i=0; V.finishHeist=()=>{end=true};
      for(;i<hz*260 && !end;i++) {
        V.input.bot=bot.step(1/hz); V.step(1/hz);
        if(bot.solo || group==='empty') assert.equal(S.player.bag.length,0);
      }
      V.input.bot=null; assert.ok(end);
      const n=S.van.pieces, tray=r.cargo.filter(c=>c.kit==='tray').length, money=S.van.value, secs=+(i/hz).toFixed(2);
      const t2=performance.now(); let t3=t2;
      if(!r.busted) { await V.go('escape',{run:r});
        const E=V.cur; E.crowd.art.draw=E.van.model.animate=E.hud.update=E.road.update=E.backdrop.update=E.mirror.update=E._sound=E.traffic.draw=E.police.draw=E.obs.draw=nop;
        t3=performance.now(); const road=__bots.run({skill:'normal',road:'normal',seed:seed*13+7,max:140,hz,only:['road']});
        assert.deepEqual(road.errors,[]); assert.ok(road.ended);
      }
      const s=settle(structuredClone(V.state.d),r), t4=performance.now();
      const row={place,seed,bag,lv,group,total:s.total,n,tray,share:n?tray/n:0,trips:r.trips,secs,road:+r.roadSecs.toFixed(2),money,ok:s.ok,over:r.over,peak:bot.tray?.n.peak,fell:bot.tray?.n.fell,kit:r.kitUse,tool:bot.keys.tool};
      console.log(JSON.stringify(row)); assert.deepEqual(g.errors,[]);
      if(process.env.TIMES) console.warn([t1-t0,t2-t1,t3-t2,t4-t3].map(Math.round));
    }
  }
} finally { await g.close(); }
