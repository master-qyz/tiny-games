// 普通银行和四处特殊地点共用车厢口。车还在回弹时，踏板要跟实际车尾走。
import { clamp, lerp } from '../../core/util.js';
export function alight(D, r, u, x, z, height = .32, side = 0) {
  const a = clamp(u / .42,0,1), b = clamp((u - .42) / .58,0,1), rear = D.root.position.z - D.van.rear;
  r.visible = D.door >= .86;
  r.position.set(lerp(D.at.x + side,x,b),(.85 + D.van.body.position.y) * (1 - b) + Math.sin(Math.PI * b) * height,
    lerp(rear + lerp(-.5,1.62,a),z,b * b * b));
  r.scale.setScalar(.58 + .42 * b); r.rotation.x = .25 * (1 - b);
  return b;
}
export function stepOut(S, t, dt) {
  const P = S.player, r = P.ch.root;
  if (t >= .35) { r.scale.setScalar(1); r.rotation.x = 0; return false; }
  if (t >= 0 && S.van.door >= .86) { alight(S.van,r,t / .35,S.grid.van.x,S.grid.van.rear + 1.62); P.ch.animate(dt,{speed:0,action:'none',carry:'none'}); }
  return true;
}
export function crewOut(S, t, dt) {
  const D = S.van; if (D.door < .86) return;
  S.crew.list.forEach((w,i) => {
    const u = clamp((t - i * .14) / .56,0,1); if (!u || w.in) return;
    const H = w.home, r = w.ch.root, b = alight(D,r,u,H.x,H.z,.44,i & 1 ? .26 : -.26);
    w.x = r.position.x; w.z = r.position.z; r.rotation.y = w.yaw = .4 * b;
    w.ch.animate(dt,{speed:b && u < 1 ? 4 : 0,action:'none',pose:null,carry:'none'});
  });
}
export function resetExit(S) {
  for (const {ch} of [S.player,...S.crew.list]) { ch.root.scale.setScalar(1); ch.root.rotation.x = 0; }
}
