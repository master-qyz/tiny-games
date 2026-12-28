// 车厢换货：纯函数，不碰场景。单位是格（可以是小数）
export const EPS = 1e-6;
const dens = (c) => c.value / Math.max(c.slots, 1e-3), fixed = (c) => c.trophy || c.free;   // 镇店货、老物件、部件从不被踢
const cheap = (a, b) => dens(a) - dens(b) || a.value - b.value;
/**
 * 为了装下 c 要踢掉哪些旧货。cargo 车上现有的；room 还空几格；c 新货 { slots, value, n }
 * rest：同一趟还没卸的货（数组），能补进多腾出来的空，一起算账；max：最多几件（委托用）；force：镇店货，踢多少都装
 * 返回 { pick, lose }；装不下又不划算返回 null
 */
export function plan(cargo, room, c, { rest = null, max = Infinity, force = false } = {}) {
  if (c.free) return { pick: [], lose: 0 };
  const need = c.slots - room, count = cargo.reduce((a, q) => a + (q.free ? 0 : 1), 0), over = Math.max(0, count + 1 - max);
  if (need <= EPS && !over) return { pick: [], lose: 0 };
  const all = cargo.filter((q) => !fixed(q)), low = (force ? all : all.filter((q) => over ? q.value < c.value : dens(q) < dens(c) / 1.04)).sort(over ? (a, b) => a.value - b.value : cheap);
  let pick = [], got = 0; for (const q of low) { if (got >= need - EPS && pick.length >= over) break; pick.push(q); got += q.slots; }
  if (got < need - EPS || pick.length < over) return null;
  // 多踢的贵货捡回来
  let left = pick.length; pick = pick.sort((a, b) => b.value - a.value).filter((q) => { if (got - q.slots < need - EPS || left <= over) return true; got -= q.slots; left--; return false; });
  let lose = pick.reduce((a, q) => a + q.value, 0);
  if (over <= 1) for (const q of low) if (q.slots >= need - EPS && q.value < lose) { pick = [q]; lose = q.value; got = q.slots; }   // 单独一件就够、而且更便宜
  if (force || lose < c.value) return { pick, lose };
  if (!rest || over) return null;
  const worst = Math.max(...pick.map(dens)); let spare = got - need, gain = c.value;
  for (const b of rest.slice().sort((p, q) => dens(q) - dens(p))) if (b.slots <= spare + EPS && dens(b) > worst) { spare -= b.slots; gain += b.value; if (lose < gain) return { pick, lose }; }
  return null;
}
