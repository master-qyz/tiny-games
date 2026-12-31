// 同一条横街拍三张，也用同一个开法试撞、绕、钻。保留原车速、方向盘、碰撞、镜头与结账，只清掉无关车流。
export function lane(E,kind,way) {
  const v = E.van, T = E.traffic, P = E.plan, drive = v.update.bind(v);
  const lines = {
    bus:[2,-5,-1.95], icecream:[1,-5.6,-1.96], fire:[2,-5,-1.14], wedding:[1,5,-3.8], donut:[2.2,5.55,0], glass:[0,-5,4.15], carts:[-3,5,2.75],
  };
  const goal = lines[kind][way], at = 338;
  P.cross.add(8); P.items = []; P.pits = []; P.i = 0; P.wait = []; E.big = null; E.beats.update = E.police.update = T._spawn = () => {};
  for(const c of T.list) c.gone = true;
  T.list.length = T.zones.length = 0; E.solid.sort();
  T.order = [kind]; E.tipQ = []; E.wind.lv = 0;
  if(!T.reserve({s:at,side:-1})) throw Error('预约失败');
  const z = T.zones[0]; v.update = (dt,b) => { b.nitro = false; b.y = .65; b.x = Math.max(-1,Math.min(1,(goal-v.x)*.76-v.vx*.085-E.track.at(v.s).k*v.v*v.v*.018)); drive(dt,b); };
  E.input.btn('action').pressed = false;
  return z;
}
