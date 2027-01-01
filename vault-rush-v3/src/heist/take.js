// 一件货从头到尾一个对象。全场只有这里能造 item，价钱也只在这里锁一次：
//   item = { id, type, n 几捆算一件, q 成色 .3–1, k 拿起倍率（0 = 还没锁）, m 插件写的记号, slots? v? seed? look?（自己的样子：() → 模型）, from:{ kind, how, room, x, z, wall? }, by }
// “按拿起那一刻算”全落在 lock()：第一次离开原位时叫插件 took → 锁价；之后掉地上、换手、扔出去，k 都不变。
import { LOOT, faceValue } from '../data/loot.js';
import { itemValue, lockTake } from '../game/price.js';

export class Take {
  constructor(S) {
    this.S = S; this.no = 0; this.returning = new WeakSet(); // 撞掉的货已经记过拿取，谁捡回都不再记
    this.f = { over: null, ticker: false, belled: false, quiet: 0, ghost: false, loupe: false, cheer: false };
    this.t = {}; // 问价用的假货，一种一件，反复用
  }
  /** 货还在原位：先建对象，不锁价（地上的钱袋进场就要有对象）。src = { kind, how, room, x, z, wall?, q?, n?, slots?, v?, seed? } */
  lay(type, src, by = 'me') { return { id: ++this.no, type, n: src.n || 1, q: src.q ?? 1, k: 0, m: {}, slots: src.slots, v: src.v, seed: src.seed, look: src.look, from: src, by }; }
  /** 第一次离开原位：插件写记号 → 锁价。已经锁过的原样返回，所以捡起地上的东西也可以放心叫 */
  lock(it, by = it.by) { if (it.k) return it; it.by = by; this.S.mods.call('took', it, by, it.from); lockTake(it, this.now()); return it; }
  /** 拿到手：建对象并锁价 */
  make(type, src, by = 'me') { return this.lock(this.lay(type, src, by), by); }
  /** 到手里、背上以后喊一声 */
  got(it, by = it.by) { if (this.returning.delete(it)) return; const S = this.S, r = S.run; if (S.alarm && by === 'me') r.afterBell++; S.bus.emit('took', it, by); }

  /** 此刻的加价因素。插件在 price 钩子里往里填；HUD 的“现在拿 ×1.4”读的也是它 */
  now() { const f = this.f, S = this.S, r = S.run; f.over = S.out ? r.overT : null; f.belled = S.alarm; f.ticker = !!r.kit.has.ticker; f.quiet = S.quiet; f.ghost = f.loupe = f.cheer = false; S.mods.call('price', f); return f; }
  /** 一件的底价，不含任何倍率 */
  unit(type) { const r = this.S.run; return faceValue(LOOT[type].value * (type === 'trophy' ? r.place.trophyMul : 1), r.notes); }
  base(it) { return it.v ?? this.unit(it.type); }
  /** 手里这件现在值多少（飘字、比价、换货预览都用它） */
  worth(it) { return itemValue(this.base(it) * it.n, it, null, null); }
  /** 还在架子上的货，此刻拿下来是什么样：问价、问装不装得下。同一种反复用同一个对象，别留着 */
  sample(type) { const it = (this.t[type] ||= { id: 0, type, n: 1, q: 1, k: 0, m: {}, by: 'me' }); it.k = 0; it.m = {}; lockTake(it, this.now()); return it; }
  price(type) { return this.worth(this.sample(type)); }
}
/** 占几格车位；占几格背包（进不了背包的是 0） */
export const slotsOf = (it) => it.slots ?? LOOT[it.type].slots;
export const bagOf = (it) => (it.type === 'gold' && it.m?.hammer ? slotsOf(it) : it.rolled ? LOOT[it.type].roll : LOOT[it.type].bag ? it.slots ?? LOOT[it.type].bag : 0);
/** 货名写进英文句子里用小写（ATM 这种缩写不动）；中文原样 */
export const lower = (s) => s.replace(/\b[A-Z][a-z]/g, (m) => m.toLowerCase());
