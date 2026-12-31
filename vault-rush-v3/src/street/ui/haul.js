import { CASH } from '../../data/tune/eco.js';
// 结算时老街上那堆货：刚从车上卸下来，小票数一行就长高一截，搬得越多堆得越高——第一单到膝盖，后来比人还高。
// 猫站在货堆前面高兴，带了伙计就一起站；镜头压低推近，拍人和货，不拍空马路。关小票就收走。
import { clamp } from '../../core/util.js';
import { FIXED } from '../../data/town.js';
import { cashGeo, cashMat, goldGeo, goldMat } from '../../art/loot.js';
import { crewList, fix } from '../../game/kit.js';
import { heap, Pile } from '../../hub/pile.js';

const HEAVY = new Set(['gold', 'brick', 'statue', 'trophy', 'part', 'token']), BIG = 1.3; // BIG：一捆放大几倍，远处也看得清是钞票
/** 货堆的机位：比车位那个低、近。竖屏上面只有一条，再近一点 */
const BILL = { yaw: .3, pitch: .11, fov: 30, look: [-5.9, 1.15, 9.9], w: 6.6, h: 3.7, tall: { w: 4.7, h: 3 } }, FACE = BILL.yaw;
/** 货堆在车尾这一侧的地上；人站的位置：猫在最前面，伙计两边排开 [x, z] */
const PILE = [-5.75, 9.75], BARS = [-4.05, 10.05], ME = [-7.05, 10.75], TEAM = [[-4.75, 11.05], [-8.05, 10.05], [-3.35, 10.75], [-8.75, 10.75]];
/** 到手多少 → 堆多高（0–1）。钱翻十倍高一大截，前几单也看得出差别 */
export const tall = (total) => clamp(.26 + (Math.log10(Math.max(1, total / CASH)) - 4.15) * .42, .08, 1);
/** 堆到 k 那么高的一堆：又高又宽一起长，不是只堆尖 */
export const mound = (k, low = false) => heap(Math.round(4 + 6 * k), Math.round(6 + 8 * k), Math.round((low ? 2 : 3) + (low ? 8 : 11) * k), .37, .122, .21, .014, 3).slice(0, 620);
/** 高兴的样子轮着来 */
const GLAD = [['cheer', 1.8], ['proud', 2.2], ['jump', 1.4], ['proud', 2.4]], SAD = [['think', 4]];

// 回街时先备好两个实例池。等小票真的出现，才摆人、推镜头、长货堆。
export function prepareHaul(S, snap) {
  if (!S.town || !(snap?.total > 0) || snap.empty) return;
  const low = !S.engine?.tier, k = tall(snap.total), heavy = (snap.lines || []).some((l) => HEAVY.has(l.type)), list = [], add = (geo, mat, slots, at, yaw) => { const p = new Pile(geo, mat, slots, [at[0], .06, at[1]], yaw); p.mesh.scale.setScalar(BIG); S.scene.add(p.mesh); list.push(p); };
  add(cashGeo, cashMat, mound(k, low), PILE, FACE + .12); if (heavy) add(goldGeo, goldMat, heap(3, 4, Math.round(2 + (low ? 3 : 5) * k), .44, .132, .215, .006, 9), BARS, FACE - .35);
  return { snap, list, dispose() { for (const p of list) { p.mesh.removeFromParent(); p.mesh.dispose(); } } };
}

/** → { set(k) 卸了几成, update(dt), dispose() }。空车、当场被按住的没有货堆 */
export function mountHaul(S, snap) {
  const none = { set() {}, update() {}, dispose() {} }; if (!S.town || !(snap.total > 0) || snap.empty) return none;
  if (S.haul && S.haul.snap !== snap) { S.haul.dispose(); S.haul = null; }
  const piles = S.haul || prepareHaul(S, snap), { list } = piles; S.haul = null;
  // 谁站在这儿：猫，加上带着的伙计。演停车那段收尾时会把猫挪回车边，挪走了就再站回来
  const { d } = S.state, kit = d.kit ? fix(d, d.kit.sets[d.kit.cur]) : null, who = [['player', ME], ...(kit && snap.ok ? crewList(kit, d).slice(0, TEAM.length).map((c, i) => [c.id, TEAM[i]]) : [])].map(([id, at], i) => ({ p: S.folk?.find(id), at, i, t: 0, n: i })).filter((x) => x.p), mood = snap.ok ? GLAD : SAD;
  const stand = (x) => { const { p, at } = x; if (Math.hypot(p.x - at[0], p.z - at[1]) > .2 || p.s < .5) { S.folk.place(p, at[0], at[1], FACE + (at[0] < PILE[0] ? .25 : -.25)); x.t = 0; } if (x.t <= 0) { const [a, secs] = mood[x.n++ % mood.length]; p.act(a, secs); x.t = secs + x.i * .15; } };
  for (const x of who) stand(x); S.cam?.to(BILL, .7);
  return {
    set(q) { for (const p of list) p.to = Math.round(p.n * clamp(q, 0, 1)); }, update(dt) { for (const p of list) p.update(dt); for (const x of who) { x.t -= dt; stand(x); } },
    /** 数完那一下：街坊围着拍手 */
    cheer() { if (snap.ok) S.folk?.crowd('clap', { where: PILE, radius: 9, secs: 2.6, but: who.map((x) => x.p.id) }); },
    dispose() { piles.dispose(); for (const x of who) x.p.home?.(); },
  };
}
