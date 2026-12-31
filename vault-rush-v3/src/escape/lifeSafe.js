// 所有街坊共用这一步。先按相对速度闪身，再拿碰撞结算后的车身复核。拥挤到两边都是车时，借风跳过车顶。
// 用旋转车身在路面两轴上的最大投影，给转弯、后门和拖斗多留一点。抢钱时还要顾到镜子里晚刹车的那辆。
import { LIFE as K } from '../data/tune.js';
import { OBS } from './hull.js';
const abs = Math.abs;
function top(p,h,s,x,y,r,tail,w=h.ex,l=h.es) {
  if (abs(p.atX-x)>w+r || p.atS-s>l+r || p.atS-s< -l-r-tail || y+r<p.atY) return;
  p.atY = Math.max(p.atY,y+r);
}
function skid(g,p,c,r) {
  const q=c.show, ext=g.storm._ext(c,q);
  top(p,c.hull,g.storm.at_(c),c.x+q.ox,c.hull.y1+q.y,r,0,ext.W,ext.L);
}
export function clearCars(g,p,s,x,y,r=K.side) {
  p.atX=x; p.atY=y; p.atS=s; p.radius=r;
  for (const c of g.solid.A) {
    if (c.gone || c.type===OBS) continue;
    const h=c.hull;
    top(p,h,h.s,h.x,h.y1+(c.roof?.height||0),r,c===g.van ? c.tail : 0);
    if (c.show?.on) skid(g,p,c,r);
    if (c.wreck && c.show?.wk>0) top(p,h,g.storm.at_(c),c.x+c.show.wx*c.show.wk,h.y1,r,0);
  }
  for (const c of g.storm.shows) if (c.ghost && c.show.on) skid(g,p,c,r);
  for (const c of g.storm.wrecks) if (c.ghost) top(p,c.hull,g.storm.at_(c),c.x+(c.show.wx*c.show.wk||0),c.hull.y1,r,0);
  return p.atY;
}
// 先看两侧空隙。车道缝里能通过就不改线。路边的人往外退，别穿过另一辆车。
export function dodge(g,p,s,x,speed,r) {
  const sd=p.side;
  for (const c of g.solid.A) {
    if (c.gone || c.type===OBS || c.hull.y0>K.dodge.high) continue;
    const h=c.hull, ds=h.s-s, ahead=ds*(speed-c.VS)>0 ? Math.abs(speed-c.VS)*K.ahead : 0;
    if (abs(ds)>ahead+h.es+r || abs(x-h.x)>h.ex+r+K.dodge.edge) continue;
    const d = Math.sign(x-h.x)||sd;
    x=h.x+d*(h.ex+r+K.rider.safe);
  }
  return x;
}
