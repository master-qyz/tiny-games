// 车厢换货：纯函数，不碰场景。单位是格（可以是小数）
import { OVER } from '../data/tune.js';
import { ITEMS } from '../data/kit.js';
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

// 空间、车型和玩法要对得上。强开只跳过章节限制，不能拿剧情里的车试装。
export function canOver(ch, place, items, card, p = {}, force) {
  return (force ?? (ch >= OVER.chapter || items.some((id) => ITEMS[id]?.size === 2))) && place.kind === 'bank' && (card.kind || 'bank') === 'bank' && !card.script?.war && !p.big && !p.mini && !p.act && !p.lamp && !items.includes('roadster') && !items.includes('trailer');
}

/** 先用全车空位按原规矩比价，再分车厢和车顶。返回 up/down 是要挪的原件，预览不挪，不改顺序。 */
export function planOver(cargo, cap, used, roof, c, opt = {}) {
  const top = cap * OVER.slots, cabinRoom = cap - used, roofRoom = top - roof, p = plan(cargo, cabinRoom + roofRoom, c, opt);
  if (!p || c.free) return p;
  for (const q of p.pick) if (q.roof) roof -= q.slots; else used -= q.slots;
  if (used + c.slots <= cap + EPS) return p;
  // 预览只问放不放得下。真装车时，金像和柜里的贵货优先放车厢，车顶放便宜货。
  const fitsTop = !c.trophy && roof + c.slots <= top + EPS;
  if (fitsTop && (opt.preview || !OVER.inside.includes(c.type))) return { ...p, roof: true };

  // 大件不能劈开。先试只往上搬便宜货，必要时全车重排。每格八捆，按能凑到的格数记下最后一件。
  const left = cargo.filter(q => !fixed(q) && !p.pick.includes(q)), inside = left.filter(q => !q.roof).sort(cheap);
  const need = used + c.slots - cap, up = fit(inside, need, top - roof);
  if (fitsTop && (!up || up.reduce((a,q) => a + q.value,0) >= c.value)) return { ...p, roof: true };
  if (up) return { ...p, up };
  const above = left.filter(q => q.roof);
  const load = fit([...above, ...(c.trophy ? [] : [c]), ...inside], need + roof, top);
  if (load) return { ...p, roof: load.includes(c), up: inside.filter(q => load.includes(q)), down: above.filter(q => !load.includes(q)) };
  // 两头各剩一小块，怎么挪都放不下整件。各算一次能否换掉，镇店货仍只进车厢。
  const side = (on, room) => {
    const list = cargo.filter(q => !!q.roof === on), max = (opt.max ?? Infinity) - cargo.length + list.length + cargo.filter(q => q.free && !!q.roof !== on).length;
    const swap = plan(list, room, c, { ...opt, max }); return swap && { ...swap, roof: on };
  };
  const a = side(false, cabinRoom), b = !c.trophy && side(true, roofRoom);
  return b && (!a || b.lose < a.lose) ? b : a;
}
function fit(list, need, room) {
  if (need > room + EPS) return null;
  const max = Math.round(room * 8), min = Math.round(need * 8), last = new Array(max + 1); last[0] = true;
  let hi = 0;
  for (const q of list) {
    const n = Math.round(q.slots * 8); if (!n) continue;
    for (let j = Math.min(max, hi + n); j >= n; j--) if (!last[j] && last[j - n]) last[j] = q;
    hi = Math.min(max, hi + n);
    for (let j = min; j <= hi; j++) if (last[j]) {
      const out = []; while (j) { const k = last[j]; out.push(k); j -= Math.round(k.slots * 8); } return out;
    }
  }
  return null;
}

// 车顶按件赔，整车倍率跟着这件走。按剩货的整车价做差，最后一件掉完也不会差一块钱。
export const roofValue = run => Math.round(run.cargo.reduce((s,c) => s + (c.roof ? c.value : 0), 0) * (run.whole?.mul ?? 1));
export const weight = (ratio, over) => Math.min(1, ratio) + (over ? Math.min(1, Math.max(0, ratio - 1) / OVER.slots) ** OVER.curve * (OVER.slow - 1) : 0);
export function dropTop(run, n) {
  const before = roofValue(run), out = [], a = run.cargo;
  while (n-- > 0) {
    let i = -1;
    for (let j = 0; j < a.length; j++) if (a[j].roof && !fixed(a[j]) && (i < 0 || (a[j].tie ?? j) >= (a[i].tie ?? i))) i = j;
    if (i < 0) break;
    const c = a.splice(i,1)[0]; out.push(c); (run.spilled ||= []).push(c); run.count[c.type] -= c.n;
    if (c.m?.perfect) run.perfectArt--;
  }
  const lost = before - roofValue(run); run.lost += lost;
  return { out, lost };
}
