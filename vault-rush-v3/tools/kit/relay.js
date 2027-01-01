import { toolKey } from '../../src/data/kit.js';
// 合带时多看一眼同伴和地上的器具。只给摇杆和按键，架不稳、没赶上或锅太烫就照原路搬。
import { space } from '../../src/heist/mods/kit/wok.js';
import { lob } from '../../src/heist/mods/kit/shot.js';
import { KIT } from '../../src/data/tune.js';
const dist=(p,q)=>Math.hypot(p.x-q.x,p.z-q.z);
export function relay(D,b,dt) {
  const S=D.S, P=S.player, p=P.pos, h=P.held, W=D.wok, t=D.tray, H=D.hammer, B=D.bed, has=S.run.kit.has;
  if (S.run.chase.took || P.grab || P.busy || S.crack.lock) return;
  const find=id=>S.mods.list.find(m=>m.id==='kit/'+id), tap=id=>D.key(b,id), k=id=>toolKey(S.run.kit,id);
  const rig=()=>{
    for(let i=0;i<16;i++) {
      const a=P.yaw+Math.PI/8*Math.ceil(i/2)*(i%2 ? 1 : -1);
      if(!space(S,p.x+Math.sin(a),p.z+Math.cos(a))) continue;
      if(!i) return tap('wok');
      b.move.x=Math.sin(a)*.38; b.move.y=-Math.cos(a)*.38; return b;
    }
    D.dock(b,{mag:.5}); return b;
  };
  // 送过一趟大件就挑轻货，不在二级锅还没好时又去推下一台。
  if (W && (has.twin || has.jack) && !D.o.skip && (W.lv<2 || W.n.heavy)) D.o.skip=[has.twin?'statue':'pallet'];
  // 二级开始，先看眼前能送走的大件。用原司机的可达性和车位判断，不改地图和背包。
  if (W?.lv>=2 && (has.twin || has.jack) && !S.alarm && S.time>40 && !D.rigged && !h && !D.job && W.st==='pack') {
    const old=D.o.only; D.o.only=[has.twin?'statue':'pallet']; const j=D.choose(); D.o.only=old;
    if(j && !S.areas.under(j.x,j.z) && !S.areas.at(j.x,j.z)?.locked) { D.job=j; D.jt=0; D.rigged=true; }
  }
  if (W && has.twin && W.lv>=2 && W.st==='down' && W.ready && !h && S.heavy.drag.some(d=>dist(d.s,W)<2.8)) {
    if(S.t<(D.hookWait??=S.t+1.4)) return b;
  }
  // 不吹哨也能在回程路上交货。副驾换成留在车里的司机做对照。
  if (D.meet && !S.alarm && S.time>18) {
    const w=S.crew.list.find(q=>q.state==='home' && q.hold.length+q.bag.length);
    if (W && !W.n.crew && w && dist(w,p)<5 && (D.meetTry=(D.meetTry||0)+1)<80) {
      // 猫端着货堵在锅沿时，先让半步，等伙计出锅再回来。
      if (W.ready && dist(w,W)<4) {
        if (W.near && (h || P.bag.length)) { b.move.x=p.x-W.x; b.move.y=W.z-p.z; }
        return b;
      }
      if (W.st==='pack' && !h?.drive && !W.cool && !S.van.inZone(p.x,p.z,1)) {
        const a=Math.atan2(w.x-p.x,w.z-p.z);
        if (Math.cos(a-P.yaw)>.6 && space(S,p.x+Math.sin(P.yaw),p.z+Math.cos(P.yaw))) return tap('wok');
        b.move.x=Math.sin(a)*.4; b.move.y=-Math.cos(a)*.4; return b;
      }
    }
    if (t && !h && !t.held && !t.fall && D.finished && t.list.length && dist(t.at,p)<1 && S.api.kit.next?.crewTray) {
      D.job=null; D.finished=false; D.back=true; D.big=null; return tap('tray');
    }
  }
  if (has.whistle) {
    const A=find('whistle');
    const back=S.crew.list.find(w=>w.focus && w.state==='home' && w.hold.length+w.bag.length);
    if (W?.ready && back && dist(back,W)<3.5 && S.time>20 && !S.alarm && S.t<(D.afterCall??=S.t+1.5)) return b;
    if (W?.st==='pack' && !W.cool && !S.alarm && S.time>20 && back && !h?.drive && dist(back,p)<3 && (D.callTry=(D.callTry||0)+1)<12) {
      if (space(S,p.x+Math.sin(P.yaw),p.z+Math.cos(P.yaw))) return tap('wok');
      b.move.x=(back.x-p.x)*.3; b.move.y=(p.z-back.z)*.3; return b;
    }
    if (!A.cd && (A.what()==='hug' || A.what()==='pile' && S.time>18 && (!W || !S.crew.list.some(w=>w.focus)))) return tap('whistle');
  }
  if (has.cape && !S.api.kit.next?.capeWok && !S.api.kit.next?.capeBed) {
    const C=find('cape');
    if (C.run.size && W?.ready || B?.st==='place') return b;
    const sees=!C.cd && !C.st && !C.spent && !h?.drive && S.guards.list.some(g=>C._sees(g));
    if (!sees && B?.st==='down' && B.near && !S.alarm && S.time>25 && !C.run.size) return tap('tramp');
    if (sees && (!S.alarm || W?.ready || B?.st==='down')) {
      if (B?.st==='pack') return tap('tramp');
      if (B?.st==='down' && !B.near && dist(p,B)<4 && S.time>20 && !S.alarm && (D.lureTry=(D.lureTry||0)+1)<15) { D.goto(b,B.x,B.z,{near:.8}); return b; }
      if (W?.st==='pack' && !W.cool && !S.alarm && S.time>20 && (D.findSpot=(D.findSpot||0)+1)<14) return rig();
      if (B?.st==='down' && B.near || W?.ready && W.near) return tap('cape');
    }
  }
  // 吸嘴每两捆才吐一块。先让它吐完，不要一架好就抢着把背包倒进去。
  if (has.vacuum && W && !S.api.kit.next?.vacWok && !S.alarm && S.time>25 && !h) {
    const V=find('vacuum');
    if (!D.sought && !D.job && !P.bag.length && W.st==='pack') {
      const old=D.o.only; D.o.only=['cash']; D.job=D.choose(); D.o.only=old; D.sought=true; D.jt=0;
    }
    if (V.free && V._shelf(KIT.vacuum.r)) {
      if (W.ready && W.near) return b;
      if (W.st==='pack' && !W.cool && (D.vacTry=(D.vacTry||0)+1)<14) return rig();
    }
  }
  if (H && (H.raising || H.fall || S.t<D.swing)) { if (H.raising) b[k('hammer')]=H.up<.5; return b; }
  if (H && !H.back && (!h || t?.held) && S.time>24 && !S.alarm && H.n.swings<1 && S.t>D.next) {
    const near=q=>!q.done && !q.claim && dist(p,q)<2.5 && S.grid.los(p.x,p.z,q.x,q.z,0,{skip:'prop'});
    if (S.level.cases.some(near) || S.level.boxes.some(q=>!q.safe && near(q)) || S.level.shelves.some(s=>s.kind==='gold' && s.n>=4 && near(s))) {
      if (W?.st==='pack' && !W.cool && (D.tryPan=(D.tryPan||0)+1)<10) return rig();
      if (W && (W.cool || W.st!=='down' && W.st!=='place')) return;
      if (W?.st==='place') return b;
      D.swing=S.t+1.35; D.next=Infinity; D.job=null; return tap('hammer');
    }
  }
  if (W && W.st==='pack' && !W.cool && !S.alarm && S.time>14) {
    const ok=()=>space(S,p.x+Math.sin(P.yaw),p.z+Math.cos(P.yaw));
    if (has.jack && W.lv>=2 && h?.kind==='push' && ok()) return tap('wok');
    const line=has.twin && W.lv>=2 && S.heavy.drag.find(d=>dist(d.s,p)<3.5);
    if (line && !h && (D.pullTry=(D.pullTry||0)+1)<40) {
      if(ok() && dist(line.s,{x:p.x+Math.sin(P.yaw),z:p.z+Math.cos(P.yaw)})<2.8) return tap('wok');
      D.dock(b,{mag:.7}); return b;
    }
    if (has.jack && W.lv>=2 && !W.n.heavy && !h && S.interact.cur?.kind==='heavy' && !S.interact.cur.dim) { b.action=true; return b; }

  }
  if (t?.held && !t.fall && !t.warn && !D.finished) {
    const n=t.list.length;
    if (W && W.st!=='pack') {
      if (W.cook || W.st==='place' || W.st==='fix') return b;
      if (!W.near) { D.goto(b,W.x,W.z,{near:.7}); return b; }
      if(W.full && W.ready && !S.alarm && (W.key || S.level.shelves.some(q=>q.type==='gold' && q.n>=6 && dist(q,W)<7 && !S.areas.under(q.x,q.z)))) { b[k('wok')]=true; return b; }
      if (W.st==='tip' || W.ready && (n || P.bag.length)) { b.action=!S.input.btn('action').down; D.back=false; D.job=null; return b; }
      return tap('wok');
    }
    if(W && !W.cool && n && (n>=5 && !t.n.tips || t.packed || t.short<Infinity && t.short!=null || D.back || S.time<32 || n>=6 && (!D.job || D.job.o.n<=0)) && !S.van.inZone(p.x,p.z,1) && S.time>12 && !S.alarm) {
      if(++D.aim<24) return rig();
      D.aim=0;
    } else D.aim=0;
    // 起码送一盘。接下来腾手做别的，空盘就放在原地等伙计装。
    if(!n && !P.bag.length && (t.n.tips || t.n.loaded || t.n.fell) && !D.parked && S.time>22 && !D.job) {
      D.job=null; D.finished=true; D.back=false; return tap('tray');
    }
    if (B && n && (D.back || t.packed || S.time<33 || n>=3) && B.near && B.st==='down' && lob(S,B.x,KIT.tramp.top,B.z,KIT.tramp.reach)) { b.action=!S.input.btn('action').down; return b; }
    if (B?.st==='pack' && n && D.vd(p)<8 && D.vd(p)>4) return tap('tramp');
    if(B?.st==='down' && D.back && n && lob(S,B.x,KIT.tramp.top,B.z,KIT.tramp.reach) && dist(B,p)<5 && !B.near && S.time>18) { D.goto(b,B.x,B.z,{near:.7}); return b; }
    if (B?.st==='place') return b;
    if (has.skates && D.job && dist(p,D.job)<1.5 && P.speed>2.5) return b;
    if (has.whistle && !D.parked && !D.job && S.crew.list.some(w=>w.focus && w.state==='home' && dist(w,p)<2.3)) return tap('tray');
  }
}
