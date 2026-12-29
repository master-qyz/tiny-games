// 机器人共用的身体：寻路、卡住换路、按键节奏、反应快慢、到点撤。怎么玩写在同目录的司机文件里，这里不认识任何一种玩法。
// 在页面里跑（开发服务器）：await import('/tools/bots/core.js') 再 import 要用的司机，然后 __bots.run({ … })。脚本那头用 drive.mjs 的 loadBots(page, ['bank','kit'])。
//
//   __bots.register('casino', {
//     order: 0,                             // 大的先问（react）；活的先后只看 score
//     when(S) → 真假                        // 这个场景归不归我管；开局问一次
//     tasks(S, mem, body) → [{ id, score, at:{x,z}, … }]    // 每 0.3 秒问一次，分最高的那件去做
//       id     哪件事；同一件事有好几个目标时带编号，'cash#3'：干不成只放一放这一个，记数时算同一件
//       r      走到多近开始动手（默认 .45）　near(S) 自己说到没到（目标是一条线、会动的时候用）　run:false 慢慢走　wide 按多宽的身子找路（推车写 .9）
//       do     'tap' 点动作键（默认）　'hold' 按住动作键　'throw' 蓄力抛　'tool' 点道具键　'walk' 走到就算　'stand' 站着等
//       sec    按住 / 蓄力 / 站多久（tap 默认点到 until 为止，最多 3 秒）　aim:{x,z} 动手前脸朝哪
//       until(S) → 真 = 干完了　　gone(S) → 真 = 不用干了（被别人拿了）
//       play(S, dt, body) → 这一帧怎么按   整件事自己从头管到尾（走路也归它），写了它上面那些都不用写。搬货的司机 bank.js 就是一件这样的活
//     home: true                          // 收工归我管：身体自带的“到点撤”不上场
//     react(S, mem, dt, body) → { move:{x,y}, run, action, throw, tool } 直接接管这一帧；返回空就照常干活。move.y 向上为正（远离镜头）
//   });
//   run({ skill:'good'|'normal'|'slow', leave:'auto'|剩几秒撤|'never', seed, max:240, hz:30, only:['bank'], each(S,t), until(S) })
//     → { ended, busted, cargo, value, secs, tasks:{id:次数}, failed:{id:次数}, stuck, errors }
// 只经 input.bot 操作，和人按键走同一条路；从不直接改场景。
const D = new Map(), SKILL = { good: { react: .12, think: .05, sway: 0, beat: .16 }, normal: { react: .3, think: .3, sway: .12, beat: .22 }, slow: { react: .6, think: .9, sway: .3, beat: .34 } };
const hyp = Math.hypot, V = () => globalThis.__vr;

export class Body {
  constructor(S, o) { this.S = S; this.o = o; this.k = SKILL[o.skill] || SKILL.good; this.n = (o.seed || 1) * 7919 + 13; this.job = null; this.t = 0; this.stuck = 0; this.tasks = {}; this.failed = {}; this.skip = new Map(); this.slow = 0; this.idle = 0; this.dodge = 0; this.side = 1; this.askT = 0; this.wait = this.k.think; this.warn = -1; this.lastX = this.lastZ = 0; this.mark = { t: 0, x: 0, z: 0, k: '' }; }
  /** 0–1，自己的一份随机数，同一个种子两次一样 */
  rnd() { this.n = (this.n * 1103515245 + 12345) & 0x7fffffff; return this.n / 0x7fffffff; }
  get pos() { return this.S.player?.pos; }
  /** 走过去要几米（绕着墙走）；到不了是 Infinity */
  dist(x, z, r = .42) { const g = this.S.grid, p = this.pos; if (!g || !p) return Infinity; const k = `${r}`; if (this._f?.k !== k || this._f.t < this.t - .3 || this._f.v !== g.ver) this._f = { k, t: this.t, v: g.ver, f: g.distField(p.x, p.z, r) }; return g.dist(this._f.f, x, z); }
  /** 朝 (x,z) 迈一步，写进 b。到了返回 true。路断了（卷闸落下、门锁上）地图版本会变，当场重找 */
  go(b, x, z, { r = .42, near = .35, run = true, mag = 1 } = {}) {
    const g = this.S.grid, p = this.pos, d = hyp(x - p.x, z - p.z); if (d < near) { b.move.x = b.move.y = 0; return true; } const key = `${x.toFixed(1)},${z.toFixed(1)},${r}`;
    if (this._k !== key || this._v !== g.ver || this._t < this.t - 1.5) { this._k = key; this._v = g.ver; this._t = this.t; this._p = g.distField(x, z, r); }
    const o = (this._o ||= {}); if (!g.steer(this._p, p.x, p.z, Math.min(r, .5), o, { x, z })) { o.x = x; o.z = z; } let dx = o.x - p.x, dz = o.z - p.z; const l = hyp(dx, dz) || 1; dx /= l; dz /= l;
    if (this.dodge > 0) { const q = dx; dx = -dz * this.side; dz = q * this.side; } else if (this.k.sway) { const a = Math.sin(this.t * 1.7 + this.n % 7) * this.k.sway, c = Math.cos(a), s = Math.sin(a), q = dx; dx = dx * c - dz * s; dz = q * s + dz * c; } // 手不稳的人走不直
    const m = Math.min(mag, d < .8 ? .55 : 1); b.move.x = dx * m; b.move.y = -dz * m; b.run = run && d > 2.5 && (this.S.player.stamina ?? 99) > 12; return false;
  }
  /** 转身朝着一点（轻轻推一下摇杆） */
  face(b, x, z) { const p = this.pos, dx = x - p.x, dz = z - p.z, l = hyp(dx, dz) || 1; b.move.x = dx / l * .25; b.move.y = -dz / l * .25; const y = this.S.player.yaw; return Math.abs(Math.atan2(Math.sin(y - Math.atan2(dx, dz)), Math.cos(y - Math.atan2(dx, dz)))) < .3; }
  /** 有节奏地点一个键：按 beat 秒，歇 beat 秒 */
  beat(b, key) { b[key] = this.t % (this.k.beat * 2) < this.k.beat; }
  /** 这会儿还剩几秒安静时间；警报响过就是负的 */
  left() { const S = this.S; return S.alarm ? -(S.run.overstay || 0) : S.time ?? Infinity; }
  drop(id, secs = 15) { this.skip.set(id, this.t + secs); this.job = null; }

  /** 一步。返回交给 input.bot 的那份操作 */
  step(dt, drivers) {
    const S = this.S, b = { move: { x: 0, y: 0 }, run: false, action: false, throw: false, tool: false }; this.t += dt; if (S.phase && S.phase !== 'play') return b;
    let hit = null; for (const d of drivers) { hit = d.react?.(S, d.mem, dt, this); if (hit) break; }
    if (hit) { if (this.warn < 0) this.warn = this.t; if (this.t - this.warn >= this.k.react) return { ...b, ...hit, move: hit.move || b.move }; } else this.warn = -1; // 反应慢的人要过一会儿才动
    if (!S.grid || !this.pos) return b; this.dodge -= dt; this._watch(dt); if ((this.wait -= dt) > 0) return b;
    if ((this.askT -= dt) <= 0 && !this.acting) { this.askT = .3; this._choose(drivers); } const j = this.job; if (!j) { this.idle += dt; return b; } this.idle = 0;
    if (j.play) return { ...b, ...j.play(S, dt, this) };
    if (j.until?.(S)) return this._done(b); if (j.gone?.(S)) { this.job = null; this.acting = null; this.askT = 0; return b; }
    const p = this.pos, at = j.at || p, close = j.near ? j.near(S) : hyp(at.x - p.x, at.z - p.z) < (j.r ?? .45); if (!close && !this.acting) { this.go(b, at.x, at.z, { r: j.wide, near: .1, run: j.run !== false, mag: j.mag }); this.want = hyp(b.move.x, b.move.y) > .3; if (this.t - j.t0 > (j.limit || 26)) this._fail(); return b; }
    if (j.aim && !this.acting && !this.face(b, j.aim.x, j.aim.z)) return b; return this._act(b, j, dt);
  }
  _act(b, j, dt) {
    const a = (this.acting ||= { t: 0 }), k = j.do || 'tap', sec = j.sec ?? { tap: 3, hold: 8, throw: .5, tool: .3, walk: 0, stand: 1 }[k]; a.t += dt; if (j.aim) this.face(b, j.aim.x, j.aim.z);
    const P = this.S.player, v = P?.glide ? hyp(P.vx, P.vz) : 0; if (v > .05 && !j.aim) { const m = Math.min(1, v * .4) / v; b.move.x = -P.vx * m; b.move.y = P.vz * m; } // 脚底下滑（滑轮鞋、地上有水）：反着推一把站住，不然按着键滑过去了
    if (k === 'walk') return this._done(b); if (k === 'tap') this.beat(b, 'action'); else if (k === 'hold') b.action = true; else if (k === 'throw') b.throw = a.t < sec; else if (k === 'tool') b.tool = a.t < Math.min(sec, .12) || (!!j.sec && a.t < sec);
    if (a.t < sec + (k === 'throw' || k === 'tool' ? .15 : 0)) return b; return j.until ? this._fail(b) : this._done(b); // 写了 until 又一直没成：这件事干不成，先放一放
  }
  _done(b) { const id = this.job.id.split('#')[0]; this.tasks[id] = (this.tasks[id] || 0) + 1; this.job.done?.(this.S); this.job = this.acting = null; this.askT = 0; this.wait = this.k.think * (.5 + this.rnd()); this.mark.t = this.t; return b; }
  _fail(b) { const id = this.job.id.split('#')[0]; this.failed[id] = (this.failed[id] || 0) + 1; this.drop(this.job.id); this.acting = null; this.askT = 0; return b; }
  _choose(drivers) {
    const S = this.S; let best = null; for (const d of drivers) for (const j of d.tasks?.(S, d.mem, this) || []) { if ((this.skip.get(j.id) || 0) > this.t) continue; const s = j.score * (this.k.sway ? 1 - this.k.sway * this.rnd() : 1); if (!best || s > best.s) best = { ...j, s }; }
    const old = this.job; if (!best) { this.job = null; return; } if (old && old.id === best.id) { this.job = { ...best, t0: old.t0, jam: old.jam }; return; } this.job = { ...best, t0: this.t }; if (old && this.k.think) this.wait = this.k.think * .5;
  }
  /** 贴着墙走不动 1 秒就侧身换条路；8 秒哪都没去、什么都没干成记一次卡住 */
  _watch(dt) {
    const p = this.pos, v = hyp(p.x - this.lastX, p.z - this.lastZ) / dt; this.lastX = p.x; this.lastZ = p.z; this.slow = this.want && !this.acting && v < .35 ? this.slow + dt : 0; if (this.slow > 1) { this.slow = .4; this.dodge = .45; this.side = -this.side; this._k = ''; if (this.job && (this.job.jam = (this.job.jam || 0) + 1) > 3) this._fail(); } // 换了三次路还顶着：那地方站不进去
    this.want = false; const m = this.mark, n = this.S.run?.cargo?.length || 0, k = `${n},${this.S.player.bag?.length || 0},${!!this.S.player.held}`; if (this.acting || !this.job || k !== m.k || hyp(p.x - m.x, p.z - m.z) > 1.5) { m.t = this.t; m.x = p.x; m.z = p.z; m.k = k; } else if (this.t - m.t > 8) { this.stuck++; m.t = this.t; this.drop(this.job.id); }
  }
}

/** 到点撤：谁都不用写。没活干了也走。leave 'auto' = 走回车要几秒再加 5 秒 */
const goHome = {
  when: (S) => !!S.grid?.van?.door, tasks(S, mem, body) {
    if (body.o.leave === 'never') return []; const d = S.grid.van.door, far = body.dist(d.x - .2, d.z), need = body.o.leave === 'auto' ? (isFinite(far) ? far / 3.6 : 8) + 5 : +body.o.leave, rush = body.left() <= need;
    return [{ id: 'leave', score: rush ? 1e9 : 1e-6, at: { x: d.x - .2, z: d.z }, r: .8, do: 'hold', sec: 4, limit: 90, until: () => S.phase !== 'play' }];
  },
};
D.set('_home', { order: -99, ...goHome });

export function register(name, d) { D.set(name, { order: 0, ...d }); }
/** 从现在这个场景跑到收工。整段同步跑完，不渲染 */
export function run(o = {}) {
  o = { skill: 'good', leave: 'auto', seed: 1, max: 240, hz: 30, ...o }; const G = V(), S = G.cur, body = new Body(S, o), errors = [], keep = [G.finishHeist, G.finishEscape]; let ended = false, i = 0; G.finishHeist = G.finishEscape = () => { ended = true; };
  const mine = [...D].filter(([n, d]) => (n === '_home' || !o.only || o.only.includes(n)) && d.when(S)).map(([name, d]) => ({ ...d, name, mem: {} })).sort((a, b) => b.order - a.order), dt = 1 / o.hz; if (mine.some((d) => d.home)) mine.splice(mine.findIndex((d) => d.name === '_home'), 1); globalThis.__body = body;
  try { for (; i < o.max * o.hz && !ended; i++) { G.input.bot = body.step(dt, mine); G.step(dt); if (S.phase === 'done' || o.each?.(S, i / o.hz) === true || o.until?.(S)) break; const p = S.player?.pos; if (p && !(isFinite(p.x) && isFinite(p.z))) throw new Error('玩家坐标不是数'); } } catch (e) { errors.push((e.stack || e.message).slice(0, 600)); }
  G.input.bot = null; [G.finishHeist, G.finishEscape] = keep; const r = S.run || {}, cargo = r.cargo || [];
  return { ended: ended || S.phase === 'done', busted: !!r.busted, cargo: cargo.length, value: cargo.reduce((a, c) => a + (c.value || 0), 0), secs: +(i / o.hz).toFixed(1), tasks: body.tasks, failed: body.failed, stuck: body.stuck, errors, drivers: mine.map((d) => d.name) };
}
globalThis.__bots = { register, run, Body, drivers: D };
