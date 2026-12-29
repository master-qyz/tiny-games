// 门槛坐标跟车走。下车也先沿洞口直进直出，脚离开门扇再拐弯。
import { clamp, smooth, lerp } from '../../core/util.js';
import { I } from '../people/acts.js';
export const phase = (t, a, b) => smooth(clamp((t - a) / (b - a), 0, 1));
export function aboard(p, v, x, y, z, turn, pitch, size, kick = 0) {
  const r = v.root, a = r.rotation.y, c = Math.cos(a), s = Math.sin(a);
  p.x = r.position.x + x * c + z * s; p.y = y; p.z = r.position.z - x * s + z * c; p.yaw = a + turn;
  p.ride = (T, at) => {
    at.s = size; T.fill(0); T[I.pitch] = pitch; T[I.headX] = -pitch * .19; T[0] = T[4] = .32 + pitch * 1.68; T[1] = T[5] = .14;
    T[I.swingL] = kick; T[I.swingR] = -kick; T[I.kneeL] = Math.max(0, -kick); T[I.kneeR] = Math.max(0, kick);
  };
}
export function jumpOut(folk, p, v, k, side = 0, far = 1.65) {
  if (!p) return;
  if (!p.ride) folk.place(p, 0, 0);
  const f = phase(k, .5, 1), h = (.8 + (v.body?.position.y || 0)) * (1 - f) + Math.sin(Math.PI * k) * .135;
  aboard(p, v, side, h, (v.rear ?? -2.5) + lerp(.83, -far, k), Math.PI, .32 * (1 - f), lerp(.6, 1, f));
  if (k >= 1) { p.ride = null; p.y = 0; }
}
// 挂拖斗时尾门留给绞盘，伙计从左右两扇已摇下的窗子跳出。
export function throughWindow(p, v, k, side, out, lane = 0) {
  const h = phase(k, .03, .43), d = lerp(2.62, 1.95, h) - (out ? 1.81 : 1.48) * phase(k, .43, 1);
  aboard(p, v, side * d, (1.59 + (v.body?.position.y || 0)) * h, 1.39 + lane * (1 - h), (out ? 1 : -1) * side * Math.PI / 2, h * 1.55, lerp(1, .44 / (p.spec?.scale || 1), h));
}
