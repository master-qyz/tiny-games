// 伙计：兔子(钞票)、棕熊(金条/钱袋/玩家掉的货)、浣熊(保管箱)。自动取货 → 回车尾卸货 → 循环。黑客、车神不进门。
// 这里管走路、害怕、被哨子叫、断路后等着、被掀翻；挑活、干活、卸货在 crewJobs.js。
// 一个伙计 w：state idle 找活 · go 去 · work 干 · home 回车尾 · unload 卸 · back 空手回等候点 · wait 出不去，抱着货在卷闸里侧挥手 · post 站在指定的点上
//   · scout 去翻一间 · dash 冲向保安 · hug 抱着腿 · crouch 蹲着喘气 · decoy 穿着红帽衫满场跑，引开保安 · dive 钻回车里（平时不下车的那两位）。scare（抱头）、fall（趴着）叠在上面，过完接着原来的事
// 别的插件只从 S.api.crew 进来（见 api，由 mods/skill/count.js 登记：伙计比插件先建好）。任何时候都不会丢下他们：开走时在哪都一起上车
import * as THREE from 'three';
import { L } from '../i18n.js';
import { CREW } from '../data/kit.js';
import { KIT, MATE } from '../data/tune.js';
import { createCharacter } from '../art/characters.js';
import { moveAgent, lean } from './guards.js';
import { pick, claim, free, work, unload, carry, board, spill, around, LINES } from './crewJobs.js';

const _a = new THREE.Vector3(), BODYS = { rabbit: 'runner', bear: 'muscle', raccoon: 'smith', hacker: 'hacker', driver: 'driver' }; // 伙计 → 人物模型
const BUSY = new Set(['dash', 'hug', 'crouch', 'scout', 'decoy', 'dive']), ECHO = 1.5; // 这几件事不会被别的叫走；同一句话隔几秒才能再说

export class Crew {
  constructor(S) {
    this.S = S; this.list = []; this.brave = false; this.late = null; this.shut = null; for (const c of S.run.kit.crew) if (CREW[c.id].walks) this._add(c.id, c.lv);
    S.bus.on('cut', (e) => this._cut(e));
  }
  /**
   * S.api.crew：list 全部伙计 · brave 可写，真 = 谁都不怕 · late(x,z) 可写，返回真 = 那处货留到最后拿
   * focus(x,z,sec) 都来搬这一片，那里没货就走过去站住，返回去了几个 · scout(door) 离得最近的一个冲进那间翻开，返回他 · hug(保安们,sec) 一人抱一条腿，返回抱上几个
   * free 眼下叫得动几个 · any(x,z,r) 那一圈里有没有他们搬得动的货 · recall() 都回车尾 · knock(x,z,r,sec) 掀翻 r 米内的 · hop(w) 原地蹦一下
   * guest(id, lv) 平时不下车的也造一个，藏在车里 · decoy(w, sec) 撒手扔货，满场跑 sec 秒，跑完蹲着喘气（不下车的那位钻回去），已经在跑就续上
   */
  api() {
    const C = this; return {
      get list() { return C.list; }, get brave() { return C.brave; }, set brave(v) { C.brave = !!v; }, get late() { return C.late; }, set late(f) { C.late = f; }, get free() { return C._idlers().length; }, any: (x, z, r) => around(C, x, z, r, C._idlers()),
      focus: (x, z, sec) => C.focus(x, z, sec), scout: (d) => C.scout(d), hug: (list, sec) => C.hug(list, sec), recall: () => C.recall(), knock: (x, z, r, sec) => C.knock(x, z, r, sec), hop: (w) => C.hop(w),
      guest: (id, lv) => C._add(id, lv, true), decoy: (w, sec) => C.decoy(w, sec),
    };
  }
  /** 等候点在车尾左边：右边停拖斗。guest = 不下车的那位，先藏着 */
  _add(id, lv, guest = false) {
    const S = this.S, M = guest ? {} : MATE[id], i = lv - 1, ch = lean(S, () => createCharacter({ kind: BODYS[id] || 'runner', seed: 3 })), k = this.list.length, x = S.grid.van.x - 2.6 - (k % 2) * 0.9, z = S.grid.van.rear + 0.6 + Math.floor(k / 2) * 0.9; S.scene.add(ch.root);
    this.list.push({ id, by: 'crew:' + id, lv, ch, x, z, vx: 0, vz: 0, y: 0, yaw: 0, state: 'idle', t: 0.4 + k * 0.35, bag: [], hold: [], cap: (M.cap || M.gold || [0, 0, 0])[i], sacks: M.sack?.[i] ?? 0, step: M.step ?? 0, sec: M.sec?.[i] ?? 0, speed: (M.speed || MATE.rabbit.speed) * (1 + MATE.lvSpeed * i), scare: 0, calm: 0, fall: 0, hopV: 0, path: null, stuck: 0, focus: null, home: { x, z }, guest, in: guest });
    if (guest) ch.root.visible = false; return this.list[k];
  }
  /** 从车尾量出去的距离场，走不到的地方是无穷大。墙和门一变就重新铺（S.refreshPaths 清掉） */
  field() { const S = this.S; if (!S.vanField) S.vanField = S.grid.distField(S.grid.van.x, S.grid.van.rear + 1.4, 0.42); return S.vanField; }
  /** 那间房翻开了没有：没探开的不搬 */
  open(x, z) { const R = this.S.api.rooms; if (!R) return true; const id = R.at(x, z); return id == null || R.isOpen(id); }

  // ---------------------------------------------------------------- 被人叫
  _live() { return this.list.filter((w) => !w.in); }
  /** 叫得动的：没趴下、没在抱腿探路 */
  _idlers() { return this.list.filter((w) => !w.in && !BUSY.has(w.state) && w.fall <= 0); }
  /** 放下手头的事去干别的。手里、背上的货带着走 */
  _drop(w) { free(w); w.path = null; w.stuffed = false; w.t = 0; }
  focus(x, z, sec) { let n = 0; for (const w of this._live()) { if (BUSY.has(w.state)) continue; this._drop(w); w.focus = { x, z, end: this.S.t + sec }; w.state = 'idle'; w.first = true; n++; } return n; }
  recall() { for (const w of this._live()) { if (BUSY.has(w.state)) continue; this._drop(w); w.focus = null; if (w.bag.length + w.hold.length) this._home(w); else this._go(w, w.home.x, w.home.z, 'back'); } }
  /** 冲进一间没翻开的。锁着的摇头不去 */
  scout(door) {
    const R = this.S.api.rooms, id = door?.room?.id ?? door?.room; if (!id || !R || R.isOpen(id) || door.state === 'locked') return null;
    let b = null, bd = 1e9; for (const w of this._live()) { const d = Math.hypot(w.x - door.x, w.z - door.z); if (d < bd && !BUSY.has(w.state) && w.fall <= 0) { bd = d; b = w; } } if (!b) return null;
    this._drop(b); b.door = door; b.room = id; b.scare = 0; this._go(b, door.x - (door.nx || 0) * 0.9, door.z - (door.nz || 0) * 0.9, 'scout'); if (b.state !== 'scout') { b.door = null; return null; } b.stage = 0; return b;
  }
  hug(list, sec) {
    let n = 0; const D = MATE.dash, idle = this._idlers();
    for (const g of list) { let b = -1, bd = 1e9; idle.forEach((w, i) => { const d = Math.hypot(w.x - g.x, w.z - g.z); if (d < bd) { bd = d; b = i; } }); if (b < 0) break; const w = idle.splice(b, 1)[0]; this._drop(w); w.scare = 0; w.state = 'dash'; w.g = g; w.hugT = sec; w.fx = w.x; w.fz = w.z; w.T = bd <= D[0] ? D[1] : D[2]; n++; } return n;
  }
  /** 被爆炸掀翻：趴一会儿，货不撒 */
  knock(x, z, r, sec = MATE.fall) { let n = 0; for (const w of this._live()) if (Math.hypot(w.x - x, w.z - z) < r) { if (w.state === 'hug') this._let(w); w.fall = sec; w.vx = w.vz = 0; n++; } return n; }
  /** 引开保安：手上、背上的全撒在地上，绕着圈跑。返回他 */
  decoy(w, sec) {
    if (!w || w.fall > 0) return null; const S = this.S; if (w.state === 'decoy') { w.t = Math.max(w.t, sec); return w; } if (w.state === 'hug') this._let(w);
    if (w.in) { if (!w.guest || w.gone) return null; w.in = false; w.ch.root.visible = true; w.x = S.grid.van.x; w.z = S.grid.van.rear - .45; w.pass = 0; S.van.van?.doors.open(1); }
    this._drop(w); w.focus = null; w.g = w.door = null; w.scare = 0; spill(this, w); w.state = 'decoy'; w.t = sec; w.next = 0; w.trip = 0; return w;
  }
  hop(w) { if (w.y <= 0 && w.hopV <= 0) w.hopV = 4.2; }
  scare(w, t = MATE.scareT) { if (w.scare > 0 || this.brave) return; w.scare = t; this.float(w, L('别打我！', "Don't hit me!"), 0.8); }

  // ---------------------------------------------------------------- 走路
  /** 头上冒一句。同一句话一秒半里只说一次：几个伙计一起满载的时候，一样的字会叠成三行 */
  float(w, text, size = 0.75) { const t = this.S.t, H = (this.heard ||= new Map()); if (t - H.get(text) < ECHO) return; H.set(text, t); w.said = t; w.ch?.speak(text); this.S.ui.floatAt(_a.set(w.x, 2.15, w.z), this.S.camera, text, 'info', size); }
  say(w) { const R = this.S.rng; if (R() < 0.2) { const t = LINES[w.id][Math.floor(R() * 3)]; if (!(this.S.t - w.said < 1.8)) this.float(w, t, 0.62); } } // 刚说过一句的先不闲聊，两行字会叠在一起
  fullUp(w) { if (w.told) return; w.told = true; this.float(w, L('车满了！', "Van's full!")); }
  _go(w, x, z, state) { w.path = this.S.grid.path(w.x, w.z, x, z); w.pi = 1; w.state = state; w.stuck = w.jam = 0; w.ghost = false; if (!w.path) { w.state = 'idle'; w.t = MATE.wait; } return !!w.path; }
  /** 回车尾。车厢满了、拖斗还有空，就去拖斗那头卸 */
  _home(w) { const D = this.S.van, V = this.S.grid.van, R = this.S.rng, T = D.trailer, q = T && D.cap - D.used < 1 && T.cap - T.used >= 1 ? T : V; w.dock = q === T ? T : null; if (!this._go(w, q.x + (R() - 0.5) * (w.dock ? 1.2 : 2), V.rear + 1.2 + R() * 0.8, 'home')) this._wait(w); }
  /** 镜头里看得见他吗（看得见就不许瞬移） */
  _seen(w) { if (this.open(w.x, w.z) === false) return false; _a.set(w.x, 0.8, w.z).project(this.S.camera); return Math.abs(_a.x) < 1.08 && Math.abs(_a.y) < 1.12 && _a.z < 1; }
  /** 沿折线走一步，返回 true 表示到了。卡住（看真的挪了多远，贴着柜子原地蹬腿也算）：先穿过推车，再重新找路，没人看着时挪过去；找了两回还不行就换一处活 */
  _walk(w, dt) {
    const p = w.path?.[w.pi]; if (!p) return true; const S = this.S, last = w.pi === w.path.length - 1, load = w.bag.length + w.hold.length * 3, x0 = w.x, z0 = w.z;
    const d = moveAgent(S, w, p.x, p.z, w.state === 'decoy' ? KIT.hoodie.run : (w.speed * S.mult.get('crew') * (w.focus ? MATE.focus.speed : 1) * (w.state === 'scout' ? 1.5 : 1)) / (1 + load * 0.012), dt);
    if (d < (last ? 0.55 : 0.4)) w.pi++; if (Math.hypot(w.x - x0, w.z - z0) < 0.5 * dt) { if ((w.stuck += dt) > MATE.stuck) w.ghost = true; } else w.stuck = Math.max(0, w.stuck - dt);
    if (w.stuck > 4) { const q = w.path[w.path.length - 1]; if (!this._seen(w)) { w.x = p.x; w.z = p.z; w.stuck = 0; if (last) { w.x = q.x; w.z = q.z; } } else { const f = S.grid.path(w.x, w.z, q.x, q.z); w.stuck = 1; if (f && ++w.jam < 2) { w.path = f; w.pi = 1; } else { if (w.job) w.no = { x: w.job.x, z: w.job.z, t: S.t + 20 }; this._lost(w); return false; } } }
    return !w.path?.[w.pi];
  }
  /** 走着走着路断了 */
  _lost(w) { if (w.state === 'decoy') { w.path = null; w.stuck = 0; return; } free(w); if (w.state === 'scout') w.door = null; if (w.bag.length + w.hold.length) this._home(w); else { w.path = null; w.state = 'idle'; w.t = 0.6; } }
  /** 回不到车尾：抱着货到卷闸里侧挥手等着，不接新活。每秒多看一眼路通了没有 */
  _wait(w) {
    const S = this.S, C = this.shut; w.t = MATE.wait; w.state = 'wait'; w.path = null; if (!C) return;
    for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2, x = C.x + Math.sin(a) * 1.5, z = C.z + Math.cos(a) * 1.5; if (S.grid.dist(this.field(), x, z) !== Infinity) continue; const p = S.grid.path(w.x, w.z, x, z); if (p) { w.path = p; w.pi = 1; return; } }
  }
  /** 断路：谁的路线都作废，重新量一遍还通不通 */
  _cut(e) { const x = e.exits?.[e.cut]; this.shut = x ? { x: x.x, z: x.z } : null; for (const w of this._live()) { if (BUSY.has(w.state) || w.state === 'unload') continue; free(w); w.path = null; if (w.bag.length + w.hold.length) this._home(w); else { w.state = 'idle'; w.t = this.S.rng() * 0.5; } } }

  // ---------------------------------------------------------------- 每帧
  update(dt) {
    const S = this.S, live = S.phase === 'play';
    for (const w of this.list) {
      if (w.in) continue;
      if (w.pass != null) {
        const k = Math.min(1,w.pass += dt / .4), u = w.state === 'dive' ? 1 - k : k, j = Math.max(0,u * 2 - 1);
        w.x = S.grid.van.x; w.z = S.grid.van.rear - .45 + u * 2; w.y = .92 * (1 - j) + .2 * Math.sin(Math.PI * j); w.yaw = w.state === 'dive' ? Math.PI : 0;
        this._pose(w,dt,0,'none'); w.ch.root.scale.setScalar(.6 + .4 * j);
        if (k === 1) { w.pass = null; if (!u) { w.in = true; w.ch.root.visible = false; S.audio.play('board',{vol:.5}); } } continue;
      }
      let act = 'none', still = true; w.calm = Math.max(0, w.calm - dt); if (w.hopV > 0 || w.y > 0) { w.hopV -= 16 * dt; w.y = Math.max(0, w.y + w.hopV * dt); if (w.y === 0) w.hopV = 0; }
      // 老板还没学会搬，兔子先做向导，不抢架上的钱。复用伙计原来的走路和挥手。
      const c = S.api.coach;
      if (live && c?.active && w === c.helper && (c.step < 6 || w.state === 'post' && c.help)) {
        if (c.help && c.goal && w.state === 'post') {
          if (!this._walk(w,dt)) { this._pose(w,dt,w.moved,'none'); continue; }
          w.yaw = Math.atan2(c.goal.x-w.x,c.goal.z-w.z); act = 'wave';
        } else if (w.state === 'post') { w.focus = w.path = null; w.state = 'idle'; }
        w.vx = w.vz = 0; this._pose(w,dt,0,act); continue;
      }
      if (w.focus && (S.t >= w.focus.end || !live)) w.focus = null;
      if (w.fall > 0) { w.fall -= dt; w.vx = w.vz = 0; this._pose(w, dt, 0, 'none', 'stun'); continue; }
      if (live && !this.brave && w.scare <= 0 && w.calm <= 0 && !BUSY.has(w.state) && S.guards.near(w.x, w.z, MATE.scareR)) { this.scare(w); w.calm = MATE.calm; }
      if (w.scare > 0) { w.scare -= dt; w.vx = w.vz = 0; this._pose(w, dt, 0, 'none', 'scared'); continue; }
      if (live || S.phase === 'leaving') switch (w.state) {
        case 'idle': w.vx = w.vz = 0; if ((w.t -= dt) <= 0) this._idle(w); if (w.state === 'idle' && (w.full || w.stuffed) && Math.sin(S.t * 0.9 + w.home.x) > 0.6) act = 'wave'; break;
        case 'back': if (this._walk(w, dt)) { w.state = 'idle'; w.t = 1; } still = false; break;
        case 'post': if (!w.focus) { w.state = 'idle'; w.t = 0; } else if (this._walk(w, dt)) { w.vx = w.vz = 0; w.focus.there = true; } still = false; break; // 站住，等这段时间过完
        case 'go': if (this._walk(w, dt)) { w.state = 'work'; w.t = 0; w.ax = w.x; w.az = w.z; } still = false; break;
        case 'work': if (Math.hypot(w.x - w.ax, w.z - w.az) < 0.12) { w.x = w.ax; w.z = w.az; } else { w.ax = w.x; w.az = w.z; } act = work(this, w, dt); break; // 扒着货架干活，脚下的传送带带不走他；被闸门、转门顶开的照样让
        case 'home': if (this._walk(w, dt)) { w.state = 'unload'; w.t = 0; } still = false; break;
        case 'unload': act = 'throw'; w.vx = w.vz = 0; if ((w.t -= dt) <= 0) unload(this, w); break;
        case 'wait': if (w.path && !this._walk(w, dt)) { still = false; break; } w.path = null; w.vx = w.vz = 0; act = 'wave'; if (this.shut) w.yaw = Math.atan2(this.shut.x - w.x, this.shut.z - w.z); if ((w.t -= dt) <= 0) { w.t = MATE.wait; if (S.grid.dist(this.field(), w.x, w.z) !== Infinity) this._home(w); } break;
        case 'scout': still = false; this._scout(w, dt); break;
        case 'dash': still = false; this._dash(w, dt); break;
        case 'hug': this._hug(w, dt); if (w.state === 'hug') { this._pose(w, dt, 0, 'grab', 'hug'); continue; } break;
        case 'decoy': still = false; act = 'wave'; this._decoy(w, dt); break;
        case 'dive': still = false; if (this._walk(w, dt)) { w.pass = 0; w.path = null; S.van.van?.doors.open(1); } break;
        case 'crouch': w.vx = w.vz = 0; if ((w.t -= dt) <= 0) { w.state = 'idle'; w.t = 0; } this._pose(w, dt, 0, 'none', 'scared'); continue;
        default:
      }
      this._pose(w, dt, still ? 0 : Math.hypot(w.vx, w.vz), act);
    }
  }
  _pose(w, dt, speed, action, how = '') {
    const r = w.ch.root; r.position.set(w.x, w.y, w.z); r.rotation.y = w.yaw; const c = w.hold.length ? (w.hold[0].it.type === 'coin' ? 'shoulder' : 'stack') : 'none';
    w.ch.animate(dt, { speed, carry: how ? 'none' : c, action, stun: how === 'stun', scared: how === 'scared', sit: how === 'hug', lean: 0 }); carry(this, w);
  }
  _idle(w) {
    const S = this.S, n = w.bag.length + w.hold.length; if (w.guest) { if (!this._go(w, S.grid.van.x, S.grid.van.rear + 1.55, 'dive')) w.t = 0.8; return; } // 不下车的那位：跑完就钻回去
    if (w.stuffed && w.bag.length) { if (!S.van.accepts(w.bag[0], w.bag.slice(1))) { w.t = 2; return; } w.stuffed = false; this._home(w); return; } // 抱着卸不掉的货等在车旁
    const j = pick(this, w); if (j) { w.first = false; const q = claim(this, w, j); this._go(w, q.x, q.z, 'go'); if (w.state === 'idle') free(w); return; }
    if (n) { this._home(w); return; }
    if (w.focus) { if (w.first) this._go(w, w.focus.x, w.focus.z, 'post'); else w.focus = null; w.first = false; return; } // 一来就没货 = 叫过去站着；搬空了 = 各忙各的
    w.t = 1.2; if (w.full) this.fullUp(w); if (Math.hypot(w.x - w.home.x, w.z - w.home.z) > 2) this._go(w, w.home.x, w.home.z, 'back');
  }
  /** 冲到门口 → 翻开 → 到屋里转一圈。里面有巡逻：尖叫着跑出来，把人引出来追他 */
  _scout(w, dt) {
    const S = this.S, R = S.api.rooms, d = w.door; if (!d) { w.state = 'idle'; w.t = 0; return; }
    if (w.stage === 2) { w.vx = w.vz = 0; w.yaw += 9 * dt; if ((w.t -= dt) <= 0) { w.door = null; w.state = 'idle'; w.t = 0; } return; }
    if (!this._walk(w, dt)) return;
    if (w.stage === 1) { w.stage = 2; w.t = 0.8; return; }
    R.reveal(w.room, 'whistle'); const inside = (g) => g.state === 'patrol' && R.at(g.x, g.z) === w.room;
    if (S.guards.list.some(inside)) { this.float(w, L('有人！！', 'Guard! Guard!'), 1); S.audio.play('panic'); S.guards.lure({ who: w, sec: 3, filter: inside }); w.door = null; if (!this._go(w, w.home.x, w.home.z, 'back')) w.t = 0.5; return; }
    if (this._go(w, d.x + (d.nx || 0) * 2, d.z + (d.nz || 0) * 2, 'scout')) w.stage = 1; else w.door = null;
  }
  _dash(w, dt) { // 一口气冲到腿边，不绕路，像猫一样翻过去
    const S = this.S, g = w.g, u = Math.min(1, (w.t += dt) / w.T), k = u * u * (3 - 2 * u); w.x = w.fx + (g.x - w.fx) * k; w.z = w.fz + (g.z - w.fz) * k; w.y = Math.sin(u * Math.PI) * 0.7; w.vx = 5; w.vz = 0; w.yaw = Math.atan2(g.x - w.fx, g.z - w.fz);
    if (u < 1) return; w.y = 0; if (g.stun > 0 || !S.guards.pin(g, w.hugT, w)) { this._let(w); return; } w.pose = { action: 'wave', lean: 0 }; w.state = 'hug'; w.t = w.hugT; if (!(S.t - this.gotT < 1.5)) { this.gotT = S.t; this.float(w, L('抱住了！', 'Got him!'), 0.9); } S.audio.play('land', { vol: 0.5 });
  }
  /** 挂在小腿上：保安原地单脚跳，胳膊乱挥，他跟着一颠一颠（姿势 w.pose 由 guards.js 拿去用） */
  _hug(w, dt) { const g = w.g, u = this.S.t * 7 + w.home.x; w.vx = w.vz = 0; w.pose.lean = Math.sin(u) * 0.3; if (g.y <= 0 && g.vy <= 0) g.vy = 2.1; w.y = g.y; w.x = g.x + Math.sin(g.yaw + 0.7) * 0.34; w.z = g.z + Math.cos(g.yaw + 0.7) * 0.34; w.yaw = Math.atan2(g.x - w.x, g.z - w.z); if ((w.t -= dt) <= 0 || g.state !== 'pin') this._let(w); }
  /** 满场绕着跑：挑一处离保安远、和你岔开的地方，到了再挑下一处。被追上只是绊一跤，不抓他 */
  _decoy(w, dt) {
    const S = this.S, R = S.rng, H = KIT.hoodie; w.trip = Math.max(0, w.trip - dt); if ((w.t -= dt) <= 0) { w.state = 'crouch'; w.t = MATE.crouch; w.path = null; w.vx = w.vz = 0; return; }
    if (w.trip <= 0 && S.guards.near(w.x, w.z, H.tripR)) { w.trip = H.tripT; w.fall = MATE.fall; S.audio.play('land', { vol: 0.5 }); S.fx.emit('dust', _a.set(w.x, 0.2, w.z), 6, { speed: 1.5 }); return; }
    if (w.path && !this._walk(w, dt)) return; if ((w.next -= dt) > 0 && w.path) return; w.next = 0.25;
    const P = S.player.pos, f = this.field(); let b = null, bs = -1e9, a0 = R() * 6.28; for (let i = 0; i < 12; i++) {
      const a = a0 + (i / 12) * 6.28, r = 3 + (i % 3) * 2, x = w.x + Math.sin(a) * r, z = w.z + Math.cos(a) * r; if (S.grid.dist(f, x, z) === Infinity || !this.open(x, z)) continue;
      let s = Math.min(6, Math.hypot(x - P.x, z - P.z)) * 0.6 - Math.abs(Math.atan2(Math.sin(a - w.yaw), Math.cos(a - w.yaw))) * 0.8 + (S.grid.los(w.x, w.z, x, z, 0.36) ? 1.5 : 0); for (const g of S.guards.list) if (!(g.stun > 0)) s += Math.min(0, Math.hypot(x - g.x, z - g.z) - 5) * 1.2; if (s > bs) { bs = s; b = { x, z }; }
    }
    if (b) this._go(w, b.x, b.z, 'decoy'); if (w.state !== 'decoy') { w.state = 'decoy'; w.path = null; }
  }
  /** 松手，蹲着喘两秒 */
  _let(w) { w.g = null; w.y = 0; w.state = 'crouch'; w.t = MATE.crouch; const p = _a.set(w.x, 0, w.z); this.S.grid.resolve(p, 0.36, { skip: 'door' }); w.x = p.x; w.z = p.z; }

  /** 撤离：所有人抱着手里的货跳上车（照样受车位和换货规则限制）。在哪都带走，从不丢下。返回多带上车的净值 */
  board() { let sum = 0; for (const w of this.list) { w.gone = true; if (w.in) continue; w.in = true; w.ch.root.visible = false; sum += board(this, w); } return sum; }
}
