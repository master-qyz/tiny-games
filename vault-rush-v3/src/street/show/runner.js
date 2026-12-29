// 街上演出的放映员：一段一段放，点一下跳这一段，按住 0.4 秒全跳。不管跳没跳、报没报错，最后都叫那一段的 settle()，所以“看完”和“跳过”的终点永远一样。
// 钟是 update(dt) 推的，不用 setTimeout：切到后台就停，机器人能快进。
//
// 一段演出：{ id, pri 先后（小的先）, secs 大约几秒, run(x), settle(x), items? 演的是 street.show 里哪几条, live? 要玩家动手, stay? 按住全跳也跳不过它, input?(down, x), frame?(dt, x) }
//   settle 必写，而且多叫几次也没事：把画面、人、镜头直接摆到结束的样子，自己加的东西清干净。run 里不要用 finally 改画面（它会比 settle 晚）。
//   items 里的每一条演完由这里叫 env.shown(item)，存档里就划掉它
// x = 场景给的那些（cam town light folk talk van audio fx scene live save …）+
//   wait(秒) · at(秒) 等到这一段的第几秒 · tween(秒, fn(0→1), 缓动) · on(别人的 Promise, 最多等几秒) · cut() 这一段收了没有 · skipped 是被跳过的（settle 里看：跳过就直接摆好，正常演完可以让人自己走回去）· t 演到第几秒
//   这四个等待在被跳过时都会断掉（往外抛 CUT，runner 自己接着），后面的代码不会再跑
import { easeInOut } from '../../core/util.js';

export const CUT = Symbol('cut');
export const HOLD = .4; // 按住多久算全跳
const CALM = 1.2, LATE = 5; // 减少动态效果时一段停几秒；比说好的多拖几秒就硬收（防止哪段卡死）

export class Runner {
  /** env 场景给的那些东西；still 减少动态效果；onIdle 全放完时叫 */
  constructor(env = {}, { still = false, onIdle = null } = {}) { this.env = env; this.still = still; this.onIdle = onIdle; this.q = []; this.now = null; this.down = null; this.n = 0; }
  /** 排进去（按 pri，同样的先来先演）。返回这几段都演完（或跳过）才兑现的 Promise */
  push(...shows) { const list = shows.flat().filter(Boolean); for (const s of list) if (typeof s.settle !== 'function') throw new Error(`演出 ${s.id} 没写 settle`); return Promise.all(list.map((show) => new Promise((ok) => { const e = { show, ok, pri: show.pri ?? 50, n: this.n++ }; let i = this.q.length; while (i > 0 && this.q[i - 1].pri > e.pri) i--; this.q.splice(i, 0, e); }))); }
  /** 插到最前面马上放（正在放的那段先收尾） */
  play(show) { const p = this.push(Object.assign(Object.create(show), { pri: -1 })); if (this.now) this.skip(); return p; }
  get busy() { return !!this.now || this.q.length > 0; }
  /** 正在放哪一段、要不要玩家动手（界面决定显示“点一下跳过”还是抛键） */
  get id() { return this.now?.show.id || null; } get live() { return !!this.now?.show.live; }
  skip() { if (this.now) this._cut(this.now); return this; }
  skipAll() { for (let i = 0; this.busy && i < 99; i++) { if (!this.now) this._start(); this._cut(this.now); } return this; }
  /** 按住 0.4 秒：后面的全跳，碰上写了 stay 的那段停下来演（灯会最后那屏字，要人自己按掉） */
  hold() { for (let i = 0; this.busy && i < 99; i++) { if (!this.now) { if (this.q[0].show.stay) break; this._start(); } this._cut(this.now); } return this; }
  /** 手指、空格、手柄 A 按下 / 松开。要玩家动手的那段：按键归它，不算跳过 */
  press() { if (!this.now) return false; if (this.live) this.now.show.input?.(true, this.now.x); else this.down = 0; return true; }
  release() { const had = this.down !== null; this.down = null; if (!this.now) return false; if (this.live) this.now.show.input?.(false, this.now.x); else if (had) this.skip(); return true; }

  update(raw) {
    const dt = raw > .5 ? .05 : raw; if (this.down !== null && (this.down += raw) >= HOLD) { this.down = null; return void this.hold(); }
    if (!this.now) { if (!this.q.length) return; this._start(); } const R = this.now; if (!R) return; R.x.t += dt; try { R.show.frame?.(dt, R.x); } catch (e) { this._oops(R, e); return; }
    for (const j of R.jobs.slice()) { if (R.over) return; j.t += dt; const k = j.secs > 0 ? Math.min(1, j.t / j.secs) : 1; if (j.fn) try { j.fn(j.ease ? j.ease(k) : k); } catch (e) { this._oops(R, e); return; } if (k >= 1 && (!j.till || R.x.t >= j.till)) { R.jobs.splice(R.jobs.indexOf(j), 1); j.ok(); } }
    if (!R.show.live && R.x.t > (R.show.secs || 3) * 1.6 + LATE) this._oops(R, new Error('overran'));
  }
  _start() {
    const e = this.q.shift(), R = (this.now = { ...e, jobs: [], over: false }), add = (j) => { const p = new Promise((ok, no) => { if (R.over) no(CUT); else R.jobs.push({ t: 0, ...j, ok, no }); }); p.catch(() => {}); return p; }; // 没人等的那几条断掉时别报“没接住”
    const X = (R.x = Object.assign(Object.create(this.env), {
      t: 0, skipped: false, cut: () => R.over, wait: (secs) => add({ secs }), at: (s) => (X.t >= s && !R.over ? Promise.resolve() : add({ secs: s - X.t, till: s - 1e-6 })), tween: (secs, fn, ease = easeInOut) => add({ secs, fn, ease }),
      on: (p, max = 3) => { const q = add({ secs: max }), w = new Promise((ok, no) => { q.then(() => ok(null), no); Promise.resolve(p).then((v) => (R.over ? no(CUT) : ok(v)), no); }); w.catch(() => {}); return w; },
    }));
    if (this.still && !R.show.live) { X.skipped = true; try { R.show.settle(X); R.show.calm?.(X); } catch (err) { console.warn('演出收尾', R.show.id, err); } add({ secs: CALM }).then(() => this._end(R), () => {}); return; } // 减少动态效果：只换样子
    let p; try { p = Promise.resolve(R.show.run(X)); } catch (err) { p = Promise.reject(err); } p.then(() => this._end(R), (err) => { if (err !== CUT && !R.over) this._oops(R, err); });
  }
  _oops(R, e) { if (e !== CUT) console.warn(`演出 ${R.show.id} 出错，直接收尾`, e); this._cut(R); }
  _cut(R) { if (R.over) return; R.x.skipped = true; for (const j of R.jobs) try { j.fn?.(1); } catch { /* 反正要收尾 */ } this._end(R); }
  _end(R) {
    if (R.over) return; R.over = true; const J = R.jobs.splice(0); this.env.cam?.skip?.(); this.env.talk?.hush?.(); try { R.show.settle(R.x); } catch (e) { console.warn(`演出 ${R.show.id} 收尾出错`, e); } for (const it of R.show.items || []) this.env.shown?.(it);
    for (const j of J) j.no(CUT); if (this.now === R) this.now = null; this.down = null; R.ok(); if (!this.busy) this.onIdle?.();
  }
  /** 场景走了：剩下的全部收尾 */
  dispose() { this.skipAll(); }
}
