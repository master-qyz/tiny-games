// 各件只在 S.api.kit 登记能接什么。原物和模型一起交，接不下由来处继续保管。
import { Vector3 } from 'three';
import { L } from '../../../i18n.js';
import { KIT } from '../../../data/tune.js';
import { PAIRS } from '../../../data/pairs.js';
const K = KIT.pair, v = new Vector3();
export const distance = (a,b) => Math.hypot(a.x-b.x,a.z-b.z);
/** 人脸朝着地上这件：手里有货时算专程来送，动作键才肯给它；背对、侧着都归身边别的东西 */
export function facing(S,p) {
  const P = S.player, x = p.x-P.pos.x, z = p.z-P.pos.z, d = Math.hypot(x,z);
  return x*Math.sin(P.yaw)+z*Math.cos(P.yaw)>d*K.face;
}
export function link(S,key,p) {
  const q = PAIRS[key], k = S.api.kit, seen = S.state.d.seen, id = 'pair.'+key;
  const next = k.next ||= {}; if (next[key]>S.t) return;
  next[key] = S.t+K.beat;
  // 真接上才加快下一趟，连续接力只续时间。常驻伙计自己送来一趟不算两件道具。
  if (q.a!=='crew' && S.run.kit.has[q.a] && S.run.kit.has[q.b]) {
    k.until = S.t+K.quick;
    // 这一单只有第一次接上能拖慢钟，免得一张床反复倒盘把时间拖到没边。
    if (!S.alarm && !k.clockEnd) {
      k.clockEnd = S.t+(q.b==='wok' || q.a==='cape' ? K.launch : K.span); k.slowClock = true;
      S.mult.set('clock','pair',key==='trayBed' || key==='callTray' ? K.light : K.clock);
      // 手脚变快、钟变慢都得让人知道为什么，不然像出了毛病
      S.hud?.toastGood?.(L('默契！手脚快一倍，倒计时走得慢','In sync! Work twice as fast while the clock drags'));
    }
    S.mult.set('grab','pair',K.grab); S.mult.set('stack','pair',K.grab); S.mult.set('crew','pair',K.crew);
  }
  S.audio.play(q.sound,{ rate:K.pitch }); S.fx.emit(q.fx,v.set(p.x,K.y,p.z),K.bits);
  if (!seen[id]) { seen[id] = S.run.no || 1; S.floatP(q.say,'gold',K.say); }
}
export function pace(S) {
  const k = S.api?.kit;
  if (!k) return 1;
  if (k.slowClock && (S.alarm || S.t>=k.clockEnd)) { S.mult.clear('clock','pair'); k.slowClock = false; }
  if (!k.until) return 1;
  if (S.t<k.until) return K.grab;
  k.until = 0; S.mult.clear('grab','pair'); S.mult.clear('stack','pair'); S.mult.clear('crew','pair'); return 1;
}
export function receiver(S,p,it,how) {
  const k = S.api?.kit, wok = k?.wok, tray = k?.tray;
  const a = wok?.accept(p,it,how), b = tray?.accept(p,it,how);
  return a && (!b || distance(p,wok.at)<=distance(p,tray.at)) ? wok : b ? tray : null;
}
export function pass(S,p,it,h,how) {
  const to = receiver(S,p,it,how); if (!to) return false;
  to.put(p,it,h,how); return true;
}
export function nearby(S,p,q,r,out=false) {
  return distance(p,q)<=r && S.grid.los(p.x,p.z,q.x,q.z,0,{h:KIT.tray.sight,out}) && !S.areas.under(p.x,p.z) && !S.areas.at(p.x,p.z)?.locked;
}
