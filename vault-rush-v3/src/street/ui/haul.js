// 结算时老街上那堆货：刚从车上卸下来，小票数一行就长高一截，搬得越多堆得越大。人也站到旁边。关小票就收走。
import { clamp } from '../../core/util.js';
import { FIXED } from '../../data/town.js';
import { cashGeo, cashMat, goldGeo, goldMat } from '../../art/loot.js';
import { heap, Pile } from '../../hub/pile.js';

const CASH = 170, GOLD = 54, HEAVY = new Set(['gold', 'brick', 'statue', 'trophy', 'part', 'token']); // 面数有数：两次绘制，最多这么多件
/** 车头朝 (sin, cos)，f 往车头几米，s 往门这一侧几米 → 地面坐标 */
const spot = (f, s) => { const [x, z, y] = FIXED.van.at; return [x + Math.sin(y) * f - Math.cos(y) * s, z + Math.cos(y) * f + Math.sin(y) * s]; };
const PILE = spot(.5, 2.75), BARS = spot(-1.05, 2.45), ME = spot(-2.1, 2.7);

/** → { set(k) 卸了几成, update(dt), dispose() }。空车、当场被按住的没有货堆 */
export function mountHaul(S, snap) {
  const none = { set() {}, update() {}, dispose() {} }; if (!S.town || !(snap.total > 0) || snap.empty) return none;
  const size = clamp((Math.log10(snap.total) - 3.3) / 3, .06, 1), heavy = (snap.lines || []).some((l) => HEAVY.has(l.type)), n = Math.round(CASH * size), g = heavy ? Math.round(10 + (GOLD - 10) * size) : 0, yaw = FIXED.van.at[2] - Math.PI / 2;
  const list = [[new Pile(cashGeo, cashMat, heap(7, 9, 7, .37, .122, .21, .014, 3).slice(0, n), [PILE[0], .06, PILE[1]], yaw), n]]; if (g) list.push([new Pile(goldGeo, goldMat, heap(4, 5, 6, .44, .132, .215, .006, 9).slice(0, g), [BARS[0], .06, BARS[1]], yaw + .5), g]); for (const [p] of list) S.scene.add(p.mesh);
  const me = S.folk?.find('player'); if (me && snap.ok) { S.folk.place(me, ME[0], ME[1], FIXED.van.at[2] - .9); me.act('proud', 3); }
  return {
    set(k) { for (const [p] of list) p.to = Math.round(p.n * clamp(k, 0, 1)); }, update(dt) { for (const [p] of list) p.update(dt); },
    dispose() { for (const [p] of list) { p.mesh.removeFromParent(); p.mesh.dispose(); } me?.home?.(); },
  };
}
