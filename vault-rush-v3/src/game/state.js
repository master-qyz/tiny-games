// 存档的外壳：什么时候读、什么时候写、改完通知谁。规则全在 game/*.js 的纯函数里，这里只转发；界面不许直接改 state.d。
// 事件（state.bus）：change · cash {from,to} · buy {key,lv} · settled {sum} · site {id,lv} · chapter {ch} · relic {id}
import { Bus } from '../core/util.js';
import { fresh } from './fresh.js';
import { KEY, read, write, replace, backup, readBak, parse, oldTimer, toCode, fromCode, toFile, fromFile } from './save.js';
import { stats } from './stats.js';
import { buy } from './eco.js';
import { settle, depart, closeOut, resumeOut } from './settle.js';
import { cameHome } from './story.js';

const LATE = 500, KEEP = 10; // 改动攒多少毫秒再落盘；每几单留一份备份

export class State {
  /** storage 只要有 getItem / setItem / removeItem；给 null 就只活在内存里（测试、比两份存档） */
  constructor(storage) {
    this.bus = new Bus(); this.storage = storage === undefined ? safeStorage() : storage;
    /** 浏览器存档是否真的可用。沙箱 iframe、隐私模式下为 false，界面据此提示玩家用存档码 */
    this.canPersist = canWrite(this.storage);
    this.hot = false;     // 宿主有热更新接口：页面换新版本时进度能带过去（main 注入）
    this.from = 'none';   // 开机读到的是哪一份：main | bak（主档坏了，用了备份）| none（新玩家）
    this.newer = false;   // 盘上是更新的版本写的：这一页只看不写，提示刷新
    this.away = false;    // 出门了还没回来：这时别的标签页存得更新也先不换，等结算前再并
    this.d = fresh(); this._stats = null; this._t = 0;
  }

  // ---------- 读写 ----------
  /** 不给 raw 就读盘；给了就读那一份（热更新带来的、调试用的）。返回读到没有 */
  load(raw) {
    if (raw !== undefined) { let o = raw; if (typeof raw === 'string') try { o = JSON.parse(raw); } catch { o = null; } const d = parse(o); if (d) this._take(d); return !!d; }
    const r = read(this.storage); this.from = r.from === 'main' && this.storage?.healed?.(KEY) ? 'bak' : r.from; this.newer = r.newer; if (r.from === 'none' && oldTimer(this.storage)) r.d.look.gift = 1; // 玩过前两版的，送一顶旧帽兜
    this._take(r.d); return r.from !== 'none';
  }
  _take(d) { this.d = d; this.away = false; this._stats = null; this.bus.emit('change'); }
  /** 别的标签页存得更新就换成盘上那份。返回换了没有 */
  pull() {
    if (!this.storage) return false; const r = read(this.storage); if (r.newer) { this.newer = true; return false; }
    if (r.from !== 'main' || r.d.rev <= this.d.rev) return false; this._take(r.d); return true;
  }
  /** 立刻落盘，返回存上没有。没存上：盘上那份更新，在街上就换过去，出门时先放着；或者存储坏了、满了 */
  save() {
    clearTimeout(this._t); this._t = 0; if (!this.storage || this.newer) return false;
    if (write(this.storage, this.d)) return (this.canPersist = true);
    const { d, from, newer } = read(this.storage); if (newer) this.newer = true; else if (from === 'main' && d.rev > this.d.rev) { if (!this.away) this._take(d); } else this.canPersist = false; return false;
  }
  flushNow() { return this.save(); }
  /** 改了 d 以后叫：作废缓存，过一小会儿落盘，通知界面 */
  touch() { this._stats = null; if (!this._t) { this._t = setTimeout(() => this.save(), LATE); this._t.unref?.(); } this.bus.emit('change'); }
  /** 空着口袋的属性表（车库里看底子用）；一单里真正用的是 run.stats */
  get stats() { return (this._stats ||= stats(this.d, null)); }

  // ---------- 搬家、清空 ----------
  exportCode() { return toCode(this.d); }
  exportFile() { return toFile(this.d); }
  /** → { ok, why }。why：v2 上一版的码 | bad 少了一截或不是存档 | newer 更新的版本导出的 | disk 盘上写不进去 */
  importCode(txt) { return this._import(fromCode(txt)); }
  importFile(text) { return this._import(fromFile(text)); }
  _import(d) { if (d.err) return { ok: false, why: d.err }; if (this.newer) return { ok: false, why: 'newer' }; backup(this.storage, this.d); this._swap(d); return { ok: true, why: null }; }
  _swap(d) { clearTimeout(this._t); this._t = 0; if (this.storage) replace(this.storage, d); this._take(d); }
  /** 清空进度：只留送过没送过旧帽兜。清之前留一份备份，打完下一单以前都能撤销 */
  reset() { const d = fresh(); d.look.gift = this.d.look.gift; backup(this.storage, this.d); this._swap(d); }
  get canUndo() { return !this.d.stat.runs && !!readBak(this.storage)?.stat.runs; }
  undoReset() { const d = this.canUndo && readBak(this.storage); if (d) this._swap(d); return !!d; }

  // ---------- 花钱、出门、回来 ----------
  /** → { ok, why, cost }，见 eco.canBuy */
  buy(key, at = 0) {
    this.pull(); const { d } = this, from = d.cash, r = buy(d, key, at); if (!r.ok) return r;
    const [kind, id] = key.split(':'); this.touch(); this.save(); this.bus.emit('cash', { from, to: d.cash }); this.bus.emit('buy', { key, lv: r.lv ?? (kind === 'gear' ? d.gear[id] : d.street.build.at(-1)?.to ?? 1) }); return r;
  }
  /** 出门：写下“出门了”，立刻落盘。大活出门前另留一份备份 */
  depart(run) { if (run.plan.big) backup(this.storage, this.d); depart(this.d, run); this.away = true; this.save(); }
  /** 结算 → sum。先把别的标签页存的并进来，再把这一单加上去，立刻落盘 */
  settle(run) {
    if (run.settled) return run.sum; this.pull(); const { d } = this, from = d.cash, ch = d.story.ch, sum = settle(d, run); return this._home(sum, from, ch);
  }
  /** 不走结算的结局（零号金库三幕、战书）：只清“出门了” */
  close() { this.pull(); closeOut(this.d); this.away = false; this.touch(); this.save(); }
  /** 金猫到家那段演完叫一次（street/show/homecoming.js），叫两次也一样 */
  cameHome() { const ch = this.d.story.ch; cameHome(this.d); this.touch(); this.save(); if (this.d.story.ch !== ch) this.bus.emit('chapter', { ch: this.d.story.ch }); }
  /** 开机时叫一次：上一单中途关了网页的，在这里收尾。→ { kind, sum } | null */
  resumeOut() { const { d } = this, from = d.cash, ch = d.story.ch, r = resumeOut(d); if (r?.sum) this._home(r.sum, from, ch); else if (r) { this.touch(); this.save(); } return r; }
  _home(sum, from, ch) {
    const { d } = this, B = this.bus; this.away = false; if (!sum.quit && d.stat.runs % KEEP === 0) backup(this.storage, d); this.touch(); this.save();
    if (d.cash !== from) B.emit('cash', { from, to: d.cash });
    for (const x of sum.show) if (x.k === 'shop' || x.k === 'plaza') B.emit('site', { id: x.id, lv: x.to ?? 1 }); else if (x.k === 'relic') B.emit('relic', { id: x.id });
    if (d.story.ch !== ch) B.emit('chapter', { ch: d.story.ch }); B.emit('settled', { sum }); return sum;
  }
}

function safeStorage() { try { const s = globalThis.localStorage; s.getItem('x'); return s; } catch { return null; } }
function canWrite(s) { try { s.setItem(KEY + '-probe', '1'); s.removeItem?.(KEY + '-probe'); return true; } catch { return false; } }
