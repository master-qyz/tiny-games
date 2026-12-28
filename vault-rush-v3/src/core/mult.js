// 带名字的倍率：谁加的谁能改、谁能撤。同一个 key 里不同来源相乘
export class Mult {
  constructor() { this.t = {}; this.v = {}; }
  set(key, src, k) { k = Number.isFinite(k) ? Math.min(20, Math.max(0, k)) : 1; const t = (this.t[key] ||= {}); if (t[src] === k) return; t[src] = k; this._sum(key); }
  clear(key, src) { const t = this.t[key]; if (!t || !(src in t)) return; delete t[src]; this._sum(key); }
  get(key) { return this.v[key] ?? 1; }
  _sum(key) { let p = 1; const t = this.t[key]; for (const s in t) p *= t[s]; this.v[key] = p; }
}
