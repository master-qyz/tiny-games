// 插件容器：银行和撤离共用。钩子名单见 heist/mods.js、escape/mods.js；次序号、三种叫法见那两个文件头
// 插件之间不许互相 import、互相调用，只能用 host.bus（通知）和 host.api（登记过的口子）
export class Mods {
  /** host：场景；hooks：{ 钩子名: 'call'|'first'|'fold' }；list：[{ id, Cls }] */
  constructor(host, hooks, list, { strict = false } = {}) {
    this.host = host; this.hooks = hooks; this.strict = strict; this.on = {}; host.mods = this; host.api = this.api = Object.create(null); // 先挂上去：插件的构造函数里就要用 S.mods.provide
    for (const k in hooks) this.on[k] = [];
    this.list = list.slice().sort((a, b) => (a.Cls.order ?? 500) - (b.Cls.order ?? 500) || (a.id < b.id ? -1 : 1)).map(({ id, Cls }) => { const m = this._try(id, () => new Cls(host)); if (m) m.id = id; return m; }).filter(Boolean);
    for (const m of this.list) for (const k in hooks) if (typeof m[k] === 'function') this.on[k].push(m);   // 每个钩子一张现成名单，没人用的钩子零开销
  }
  _try(id, f) { try { return f(); } catch (e) { if (this.strict) throw e; console.error(`插件 ${id} 出错，已停用`, e); return null; } }
  /** 插件抛错：调试时照抛，正式版只停掉它自己，这一单照打 */
  _bad(m, k, e) { if (this.strict) throw e; console.error(`插件 ${m.id}.${k} 出错，已停用`, e); for (const q in this.on) { const i = this.on[q].indexOf(m); if (i >= 0) this.on[q] = this.on[q].filter((x) => x !== m); } try { m.dispose?.(); } catch { /* 已经坏了 */ } }
  /** 全叫一遍，返回值不要 */
  call(k, a, b, c, d) { const L = this.on[k]; for (let i = 0; i < L.length; i++) try { L[i][k](a, b, c, d); } catch (e) { this._bad(L[i], k, e); } }
  // 造景顺序不变，在两件道具之间让幕布动一下。
  async buildInParts(pause) {
    for (const m of this.on.build) {
      try { m.build(); } catch (e) { this._bad(m, 'build', e); }
      const wait = pause(); if (wait) await wait;
    }
  }
  /** 按次序问，第一个给出真值的说了算（拦截） */
  first(k, a, b, c, d) { const L = this.on[k]; for (let i = 0; i < L.length; i++) try { const r = L[i][k](a, b, c, d); if (r) return r; } catch (e) { this._bad(L[i], k, e); } return undefined; }
  /** 同时带两件主动道具，按键和按钮文字只问指定的那一件，保留其他插件对按键的拦截。 */
  gadget(id,k,key = 'tool') {
    const list = this.on[k]; for (let i = 0; i < list.length; i++) { const m = list[i]; const own = m.id === 'kit/' + id; if (!own && m.id.startsWith('kit/')) continue; try { const r = m[k](own && k === 'label' ? 'tool' : key); if (r) return r; } catch (e) { this._bad(m,k,e); } }
  }
  /** 一个值传一圈，返回 undefined = 不改 */
  fold(k, v, a, b, c) { const L = this.on[k]; for (let i = 0; i < L.length; i++) try { const r = L[i][k](v, a, b, c); if (r !== undefined) v = r; } catch (e) { this._bad(L[i], k, e); } return v; }
  has(k) { return this.on[k].length > 0; }
  /** 登记公开接口：S.api.rooms = {…}。名字撞了直接报错 */
  provide(name, obj) { if (this.api[name]) throw new Error(`S.api.${name} 登记了两次`); this.api[name] = obj; }
  dispose() { for (const m of this.list) this._try(m.id, () => m.dispose?.()); this.list = []; for (const k in this.on) this.on[k] = []; }
}
/** glob 收来的模块 → { 'kit/<道具>': Cls }。文件里没有默认导出的（工具函数、共用底子）跳过 */
export function table(files, strip = /^\.\/(mods\/)?|(\/index)?\.js$/g) { const T = {}; for (const p in files) { const Cls = files[p].default; if (typeof Cls === 'function') T[p.replace(strip, '')] = Cls; } return T; }
/** 名单 → [{ id, Cls }]。没写文件的：fall 里有替补就用替补，再没有就跳过；strict（调试）时在控制台提一句，一个 id 只说一次 */
const told = new Set();
export function resolve(ids, T, { fall = () => null, strict = false } = {}) {
  const out = []; for (const id of new Set(ids)) { const Cls = T[id] || T[fall(id)]; if (Cls) out.push({ id, Cls }); else if (strict && !told.has(id)) { told.add(id); console.warn(`插件 ${id} 还没有文件，跳过`); } } return out;
}
