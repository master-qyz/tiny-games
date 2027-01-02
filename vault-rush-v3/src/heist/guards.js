// 保安：巡逻视野、警报增援、追击/扑抓（有前摇，可闪避）、眩晕与撞飞；还有给插件用的口子（引开、按住、放倒、叫人、拴住）
import * as THREE from 'three';
import { clamp, damp, dampAngle } from '../core/util.js';
import { createCharacter } from '../art/characters.js';
import { buildCharacter, characterLOD } from '../art/characterParts.js';
import { suitLens } from '../art/characterCast.js';
import { Fan } from './hazards.js';
import { toyTier } from '../art/toyShader.js';
import { GUARD, HAZARD } from '../data/tune/heist.js';
import { CHASE } from '../data/tune/chase.js';
import { ENTRY } from '../data/tune/quality.js';
import { STORY } from '../data/tune/story.js';
import { L } from '../i18n.js';

const _a = new THREE.Vector3(), _g = { x: 0, z: 0 }, _o = { x: 0, z: 0 };
const IDLE = new Set(['patrol', 'sleep', 'nap']); // 这几种还没盯上人

/** 高档里成群的小人（保安、帮手）按中档建模：同屏最多十几个，镜头在二十米外，看不出差别，面数省一半。极致档照旧 */
export const lean = (S, fn) => { const { lod } = toyTier; if (S.engine.tier === 2) toyTier.lod = 0.74; try { return fn(); } finally { toyTier.lod = lod; } };
/** 通用小人移动：朝 (tx,tz) 走，滑墙，遇圆柱障碍侧滑。地滑的时候起步、拐弯都慢半拍 */
export function moveAgent(S, a, tx, tz, speed, dt, skip = 'door') {
  const dx = tx - a.x, dz = tz - a.z, d = Math.hypot(dx, dz), grip = 9 * S.mult.get('grip');
  const k = d > 0.05 ? speed : 0; a.vx = damp(a.vx, d ? (dx / d) * k : 0, grip, dt); a.vz = damp(a.vz, d ? (dz / d) * k : 0, grip, dt);
  a.x += a.vx * dt; a.z += a.vz * dt;
  _a.set(a.x, 0, a.z);
  if (S.grid.resolve(_a, 0.36, { skip, circles: !a.ghost })) {
    const nx = S.grid.nx, nz = S.grid.nz, tag = S.grid.hitTag, vn = a.vx * nx + a.vz * nz; if (vn < 0) { a.vx -= vn * nx; a.vz -= vn * nz; }
    if (tag === 'heavy' || tag === 'statue') { const s = (a.side ||= S.rng() < 0.5 ? 1 : -1); a.vx += -nz * s * speed * 0.5; a.vz += nx * s * speed * 0.5; }
  }
  a.x = _a.x; a.z = _a.z; const sp = Math.hypot(a.vx, a.vz); if (sp > 0.3) a.yaw = dampAngle(a.yaw, Math.atan2(a.vx, a.vz), 12, dt);
  a.moved = sp; return d;
}

/*
 * 一个保安 g：x z yaw y，kind（guard swat nap clerk dog chairman foreman escort），state：
 *   enter 进门 · patrol 巡逻 · alert 刚看见你，愣一下 · chase 追 · windup 起手 · lunge 扑 · recover 扑空收势 · stun 躺着 · pin 被按住 · sleep 不看不追
 *   别的名字 = 插件自己的状态，这里不管，由它的 drive 接着开
 *   wave 第几波来的（0 = 本来就在）· extra 另外叫来的，不占名额、不守门、不算“差一点” · inCap 占不占名额 · leash { x, z, r } 拴在一处
 *   way 巡逻走的折线 · range 看多远（米）· see 盯上了几成 · lure 被什么引着 · blind 还有几秒看不见你
 */
export class Guards {
  constructor(S) {
    this.S = S; this.list = []; this.field = null; this.ft = 0; this.fx = 1e9; this.fz = 1e9; this.wave = 0; this.waveT = 0; this.queue = [];
    const run = S.run, C = CHASE.place[run.place.id], max = Math.min(GUARD.capMax, GUARD.cap + run.rank);
    /** 进场按这一家的数填，之后随时可改：第一波几个、几秒一波、一波几个（第 4 波起再 +1）、最多几个、速度倍率、巡逻走多快 */
    this.plan = { first: GUARD.first, every: C?.every ?? GUARD.wave, add: C?.add ?? 1, max: C?.max ?? max, speed: C?.speed ?? 1, patrol: C?.patrol ?? 1.9 };
    const p = run.plan || {}; if (p.guards) this.plan.first = this.plan.max = p.guards; // 第一单只来一个
    if (p.ease) this.plan.first = Math.max(1, this.plan.first - p.ease * STORY.easeGuard); // 大活失过手：第一波少来几个
    if (run.place.features.includes('patrol')) for (const pts of S.level.map.patrol) this.spawn('guard', S.grid.X(pts[0][0]), S.grid.Z(pts[0][1]), { state: 'patrol', way: pts.map(([x, z]) => ({ x: S.grid.X(x), z: S.grid.Z(z) })) });
    if (!S.engine.mobile || run.place.kind !== 'bank') this._warm();
  }
  /** 先建好增援的模型。特警的镜片有自己的程序，桌面只借镜片参加编译，不必另备一队人。 */
  _warm() {
    lean(this.S, () => {
      buildCharacter('swat').dispose(); const lens = suitLens('swat', null, characterLOD(toyTier.lod))?.sheet;
      if (lens) { lens.visible = false; this.S.scene.add(lens); }
      const n = Math.min(GUARD.capMax, this.plan.max); for (let i = 1; i <= n; i++) buildCharacter('guard', undefined, i).dispose();
    });
  }
  // 普通增援用进门的序号定长相。先留好整个人，不提前占名额或抽巡逻的随机数。
  async prepare(pause) {
    const S = this.S, n = Math.min(GUARD.capMax, this.plan.max - this._taken()), stash = this.stash = new Map();
    for (let i = 1; i <= n; i++) for (const kind of ['guard', 'swat']) {
      if (kind === 'swat' && S.run.plan.guards === 1) continue;
      const seed = this.list.length + i, ch = createCharacter({ kind, local: S.engine.mobile, seed });
      ch.root.visible = false; S.scene.add(ch.root); stash.set(kind + seed, ch);
      const wait = pause(); if (wait) await wait;
    }
  }
  /** 平常跑多快（米/秒）。每个保安再乘自己的 speed */
  get base() { return (GUARD.speed + this.S.run.rank * GUARD.perRank) * this.S.run.stats.guardSpeed * this.plan.speed; }
  /** 摆一个。way 走的折线 [{x,z}]（有它就能巡逻）；range / half 看多远、半角多大；ch 现成的模型；inCap 占不占名额（狗、押货的写 false） */
  spawn(kind, x, z, { state = 'chase', wave = 0, way = null, range = 6.5, half = 0.46, ch = null, inCap = kind !== 'dog', yaw = 0 } = {}) {
    const S = this.S, r = S.rng, seed = this.list.length + 1, key = kind + seed;
    if (!ch && this.stash?.has(key)) { ch = this.stash.get(key); this.stash.delete(key); ch.root.visible = true; }
    ch ||= lean(S, () => createCharacter({ kind, local: S.engine.mobile, seed, outfit: kind === 'clerk' ? S.people?.list.filter((p) => p.kind === kind).length : 0 })); if (!ch.root.parent) S.scene.add(ch.root); ch.root.position.set(x, 0, z);
    if (state === 'patrol' && !way?.length) way = [{ x, z }]; // 没给路线的巡逻就守在原地张望
    const g = { ch, kind, x, z, vx: 0, vz: 0, yaw, state, t: 0, stun: 0, y: 0, vy: 0, id: r(), think: r() * 0.3, tx: x, tz: z, speed: 1, cool: 0.4, wave, inCap, extra: false, range, way, wi: way?.length > 1 ? 1 : 0, see: 0, blind: 0, lure: null, pin: 0, leash: null };
    if (way) { g.fan = new Fan(S.scene, { range, half, rays: 14 }); g.fan.mesh.visible = state === 'patrol'; } this.list.push(g); S.mods?.call('guard', g, 'spawn'); return g;
  }

  // ---------------------------------------------------------------- 增援
  startAlarm() { this.wave = 0; this.waveT = 0.7; for (const g of this.list) if (g.state === 'patrol') this._alert(g); }
  /** 占着名额的有几个：在场的加上还在门外的。睡着的、另外叫来的不算 */
  _taken() { let n = 0; for (const g of this.list) if (g.inCap && !g.extra && g.state !== 'sleep') n++; for (const q of this.queue) if (!q.extra) n++; return n; }
  /** 离玩家最远的入口排前面 */
  _ways() { const p = this.S.player.pos, D = (e) => Math.hypot(e.x - p.x, e.z - p.z); return this.S.level.entries.slice().sort((a, b) => D(b) - D(a)); }
  _waveSpawn() {
    const S = this.S, T = this.plan, n = this.wave++, k = Math.max(0, Math.min(n ? T.add + (n >= 3 ? 1 : 0) : T.first, T.max - this._taken()));
    const swat = clamp((n + S.run.rank - 2 + S.stars() - 3) * 0.16, 0, 0.7), es = this._ways();
    for (let i = 0; i < k; i++) this.queue.push({ t: i * 0.55, kind: S.rng() < swat ? 'swat' : 'guard', e: es[(i + n) % es.length], wave: n + 1 });
    if (n > 0 && k > 0) { S.audio.play('guardshout'); S.hud?.alert('wave', n % 2 ? L('增援到了！', 'Backup is here!') : L('更多保安冲进来了！', 'More guards coming in!')); }
    this.waveT = T.every * S.run.stats.waveGap; S.bus.emit('wave', n + 1);
  }
  /** 往场里再叫 n 个（老虎打嗝、赌场亮牌）：照一波的规矩进门，不受 plan.max 限制 */
  call(n, why) { const es = this._ways(), S = this.S; for (let i = 0; i < n; i++) this.queue.push({ t: 0.3 + i * 0.55, kind: 'guard', e: es[(i + this.queue.length) % es.length], wave: this.wave, extra: true, why }); if (n > 0) S.audio.play('guardshout'); }
  _enter(q) {
    const S = this.S, e = q.e, g = this.spawn(q.kind, e.x - e.s * 0.4, e.z + (S.rng() - 0.5) * 0.7, { state: 'enter', wave: q.wave, yaw: Math.atan2(e.s, 0) }); g.e = e; g.q = q; g.extra = !!q.extra;
    g.speed = (1 + 0.025 * Math.max(0, this.wave - 1)) * (q.kind === 'swat' ? 1.05 : 0.96 + S.rng() * 0.08);
    if (e.want < 1) { e.want = 1; S.audio.play('doorbang'); S.engine.shake(0.4); S.fx.emit('dust', _a.set(e.x + e.s * 0.6, 0.6, e.z), 16, { speed: 4, up: 2 }); }
    S.mods.call('guard', g, 'enter');
  }
  /** 盯上你了：愣一下就追 */
  _alert(g) { g.state = 'alert'; g.t = 0; if (g.fan) g.fan.mesh.visible = false; this.S.audio.play('guardshout'); this._shout(g, L('！', '!')); }
  wake(g) { if (IDLE.has(g.state)) this._alert(g); }
  _shout(g, text, size = 2) { this.S.ui.floatAt(_a.set(g.x, 2.3, g.z), this.S.camera, text, 'bad', size); }
  _chase(g) { g.state = 'chase'; g.t = 0; g.think = 0; g.left = this.S.alarm ? 1e9 : GUARD.patrolCalm; this.S.mods.call('guard', g, 'chase'); }

  // ---------------------------------------------------------------- 给插件用的口子
  /** 引开：r 米内、过了 filter 的，sec 秒里去追 who（伙计、滚着的东西）或者走到 (x, z)，不追你 */
  lure({ x = 0, z = 0, who = null, sec = 3, r = Infinity, filter = null }) {
    const T = { x: who ? who.x : x, z: who ? who.z : z, who, end: this.S.t + sec, f: null, ft: 0 }; let n = 0;
    for (const g of this.list) if (g.stun <= 0 && g.state !== 'sleep' && Math.hypot(g.x - T.x, g.z - T.z) <= r && (!filter || filter(g))) { this._led(g, T); n++; } return n;
  }
  _led(g, T) { g.lure = T; g.think = 0; if (g.state === 'windup' || g.state === 'alert') { g.state = 'chase'; g.t = 0; } }
  attract(g, x, z, sec) { this._led(g, { x, z, who: null, end: this.S.t + sec, f: null, ft: 0 }); }
  /** 这段时间看不见你：巡逻的不认人，追着的停在最后看见你的地方转圈 */
  fool(g, sec) { g.blind = Math.max(g.blind, sec); g.see = 0; if (!IDLE.has(g.state) && !g.lure) { const p = this.S.player.pos; this.attract(g, p.x, p.z, sec); } }
  /** 按在原地：动不了、扑不了，正在起手的作废。不算放倒，松开以后接着追。sec 0 = 马上松开 */
  pin(g, sec, by = null) { if (g.stun > 0 || g.state === 'gone') return false; if (sec <= 0) { if (g.state === 'pin') this._loose(g); return true; } g.pin = sec; g.by = by; if (g.state !== 'pin') { g.state = 'pin'; g.t = 0; } g.vx = g.vz = 0; if (g.fan) g.fan.mesh.visible = false; return true; }
  _loose(g) { g.pin = 0; g.by = null; if (g.way && !this.S.alarm) this._alert(g); else this._chase(g); }
  /** 放倒 sec 秒（特警打六折）。how：flash 晃 throw 砸 ram 撞 free 挣脱时推开 slip 滑倒……都走这里，都发 guard:down */
  down(g, sec, how = 'ram', vx = 0, vz = 0, vy = 0) {
    if (g.state === 'gone' || !(sec > 0)) return false; const fresh = g.stun <= 0, S = this.S; this.stunG(g, sec, vx, vz, vy); if (!fresh) return true;
    if (how !== 'free') S.run.downs = (S.run.downs || 0) + 1; S.mods.call('guard', g, 'down'); S.bus.emit('guard:down', { g, how }); return true;
  }
  /** 只管躺下，不记数、不发事件。开场演出用 */
  stunG(g, dur, vx = 0, vz = 0, vy = 0) { if (g.kind === 'swat') dur *= 0.6; g.stun = Math.max(g.stun, dur); g.state = 'stun'; g.t = 0; g.pin = 0; g.by = null; g.see = 0; g.vx = vx; g.vz = vz; g.vy = Math.max(g.vy, vy); if (vy) g.y = 0.01; if (g.fan) g.fan.mesh.visible = false; }
  /** 扔出去的东西砸中了谁 */
  hitBy(T, r, sec) {
    if (T.y > 2) return null; const S = this.S;
    for (const g of this.list) { if (g.stun > 0 || g.state === 'gone' || Math.hypot(g.x - T.x, g.z - T.z) > r) continue; this.down(g, sec, 'throw', T.vx * 0.35, T.vz * 0.35, 3); S.audio.play('land'); S.audio.play('kick'); S.engine.shake(0.25); S.hitStop(0.06); this._star(g, 12, L('砸晕了！', 'Bonked!'), 1.2); return g; } return null;
  }
  /** 推着的大件撞到的都飞出去。secOf(g) 这一个躺几秒，不返回数就照 sec */
  ram(x, z, r, vx, vz, sec, secOf = null) {
    let n = 0; for (const g of this.list) { const d = Math.hypot(g.x - x, g.z - z), l = d || 1; if (g.stun > 0.4 || g.state === 'gone' || d > r + 0.3) continue; const t = secOf?.(g) ?? sec; if (!(t > 0)) continue; this.down(g, t, 'ram', vx * 1.1 + ((g.x - x) / l) * 3, vz * 1.1 + ((g.z - z) / l) * 3, 5); n++; this._star(g, 10, L('撞飞！', 'Bowled over!'), 1.3); } return n;
  }
  _star(g, n, text, size) { const S = this.S; S.fx.emit('star', _a.set(g.x, 1.5, g.z), n, { speed: 3, up: 3 }); S.ui.floatAt(_a.set(g.x, 2.4, g.z), S.camera, text, 'good', size); }
  stunArea(x, z, r, sec, how = 'flash') { let n = 0; for (const g of this.list) if (Math.hypot(g.x - x, g.z - z) < r && this.down(g, sec, how)) n++; return n; }
  shove(p, r, sec) { for (const g of this.list) { const dx = g.x - p.x, dz = g.z - p.z, d = Math.hypot(dx, dz) || 1; if (d < r) { this.down(g, this.S.alarm ? sec : 3.4, 'free', (dx / d) * 5.5, (dz / d) * 5.5, 2.2); g.calm = !this.S.alarm; } } }
  /** r 米内盯着人的保安。狗、巡逻的、躺着的、被按住的不算 */
  near(x, z, r) { for (const g of this.list) if (g.stun <= 0 && g.pin <= 0 && g.kind !== 'dog' && !IDLE.has(g.state) && Math.hypot(g.x - x, g.z - z) < r) return g; return null; }
  /** 实心物变了：下一帧重新铺路（S.refreshPaths 叫） */
  stale() { this.fx = 1e9; this.ft = 0; for (const g of this.list) g.think = 0; }

  // ---------------------------------------------------------------- 每帧
  update(dt) {
    const S = this.S, P = S.player, live = S.phase === 'play', quick = S.mult.get('guardSpeed');
    if (live) {
      if (S.alarm && (this.waveT -= dt) <= 0) this._waveSpawn();
      for (let i = this.queue.length - 1; i >= 0; i--) if ((this.queue[i].t -= dt) <= 0) this._enter(this.queue.splice(i, 1)[0]);
    }
    if ((this.ft -= dt) <= 0 && this.list.length) { this.ft = 0.2; if (Math.hypot(P.pos.x - this.fx, P.pos.z - this.fz) > 0.4 || !this.field) { this.fx = P.pos.x; this.fz = P.pos.z; this.field = S.grid.distField(this.fx, this.fz, 0.42, this.field); this.bare = false; } }
    this.lunging = 0; for (const g of this.list) if (g.state === 'windup' || g.state === 'lunge') this.lunging++;
    for (let i = 0; i < this.list.length; i++) {
      const g = this.list[i]; g.t += dt; g.cool = Math.max(0, g.cool - dt); g.blind = Math.max(0, g.blind - dt); if (g.lure && S.t >= g.lure.end) { g.lure = null; g.think = 0; } const d = Math.hypot(P.pos.x - g.x, P.pos.z - g.z), air = g.y > 0 || g.vy > 0; let pose = null;
      if (air) { g.vy -= 16 * dt; g.y = Math.max(0, g.y + g.vy * dt); if (g.y === 0) g.vy = 0; }
      if (g.stun > 0) this._stunned(g, dt); // 晕着、被按住、飞在半空：自己处理完就走，不问插件
      else if (g.pin > 0) { g.vx = g.vz = 0; if ((g.pin -= dt) <= 0) this._loose(g); else pose = g.by?.pose || PIN; }
      else if (!air) pose = S.mods.first('drive', g, dt, d) || this._think(g, dt, d, this.base * g.speed * quick, live);
      if (g.state !== 'stun' && !pose?.seat) for (let j = i + 1; j < this.list.length; j++) { const o = this.list[j]; if (o.by?.pose?.seat) continue; const ex = o.x - g.x, ez = o.z - g.z, e = ex * ex + ez * ez; if (e < 0.72 && e > 1e-6) { const l = Math.sqrt(e), p = (0.85 - l) * 0.5; if (g.state !== 'sleep') { g.x -= (ex / l) * p; g.z -= (ez / l) * p; } if (o.state !== 'stun' && o.state !== 'sleep') { o.x += (ex / l) * p; o.z += (ez / l) * p; } } } // 互相推开
      const r = g.ch.root; if (pose?.seat) r.position.copy(pose.seat); else r.position.set(g.x, g.y, g.z); r.rotation.y = g.yaw;
      if (S.poseDt !== 0) g.ch.animate(S.poseDt ?? dt, { duty: g.state, sit: !!pose?.seat, elapsed: g.t, gaze: IDLE.has(g.state) ? 0 : Math.sin(Math.atan2(P.pos.x - g.x, P.pos.z - g.z) - g.yaw), speed: g.state === 'stun' || g.state === 'pin' ? 0 : Math.hypot(g.vx, g.vz), carry: 'none', action: pose?.action || 'none', stun: g.state === 'stun', scared: false, lean: pose?.lean || 0 });
      if (S.poseDt !== 0 && g.lookUp) g.ch.anchors.head.parent.rotation.x -= g.lookUp; // 只仰头，不改巡逻和视线
    }
  }
  _stunned(g, dt) {
    const S = this.S, f = Math.exp(-(g.y > 0 ? 0.6 : 5) * dt); g.stun -= dt; g.vx *= f; g.vz *= f; this._slide(g, dt);
    if (g.stun > 0) return; g.stun = 0; g.t = 0; g.cool = 0.3;
    if (g.way && !S.alarm && g.calm) { g.state = 'patrol'; g.see = -1.5; g.think = 0; } else if (g.way && !S.alarm) { g.state = 'alert'; } else this._chase(g);
    g.calm = false; S.mods.call('guard', g, 'up');
  }
  /** 只剩惯性的那几段（起手、收势、躺着滑）：照样不许滑进墙里 */
  _slide(g, dt) { g.x += g.vx * dt; g.z += g.vz * dt; _a.set(g.x, 0, g.z); if (this.S.grid.resolve(_a, 0.36, { skip: 'door', circles: false })) { g.x = _a.x; g.z = _a.z; } }
  /** 默认的状态机。返回姿势 */
  _think(g, dt, d, sp, live) {
    const S = this.S, P = S.player, dx = P.pos.x - g.x, dz = P.pos.z - g.z; POSE.action = 'none'; POSE.lean = 0;
    switch (g.state) {
      case 'enter': moveAgent(S, g, g.e.in.x, g.e.in.z, sp, dt); if (Math.abs(g.x - g.e.x) > 1.35 || g.t > 1.4) this._chase(g); break;
      case 'patrol': this._patrol(g, dt, d); break;
      case 'alert': g.vx = g.vz = 0; g.yaw = dampAngle(g.yaw, Math.atan2(dx, dz), 12, dt); if (g.t > 0.55) this._chase(g); break;
      case 'chase': this._pursue(g, dt, d, sp, live); break;
      case 'windup': g.vx = damp(g.vx, 0, 12, dt); g.vz = damp(g.vz, 0, 12, dt); this._slide(g, dt); g.yaw = dampAngle(g.yaw, Math.atan2(dx, dz), 14, dt); POSE.lean = -0.35; POSE.action = 'grab';
        if (g.t > g.wt) { g.state = 'lunge'; g.t = 0; const l = d || 1, v = Math.max(GUARD.lunge, P.speed + 3); g.lx = ((dx + P.vx * 0.1) / l) * v; g.lz = ((dz + P.vz * 0.1) / l) * v; S.audio.play('whoosh', { vol: 0.5 }); } break;
      case 'lunge': { moveAgent(S, g, g.x + g.lx, g.z + g.lz, Math.hypot(g.lx, g.lz), dt); POSE.lean = 0.5; POSE.action = 'grab';
        const got = d < 0.86 && live && P.caught(g); if (g.state !== 'lunge') break; // 挡下来的那一下可能已经把他放倒了：别再改他的状态
        if (got) { g.state = 'recover'; g.t = 0; } else if (g.t > 0.24) { g.state = 'recover'; g.t = 0; S.puff(_a.set(g.x, 0, g.z), 4); if (live) { S.run.dodges = (S.run.dodges || 0) + 1; S.mods.call('guard', g, 'miss'); } } break; }
      case 'recover': g.vx = damp(g.vx, 0, 8, dt); g.vz = damp(g.vz, 0, 8, dt); this._slide(g, dt); POSE.lean = 0.7 * (1 - clamp(g.t / 0.75, 0, 1)); if (g.t > 0.75) { g.state = 'chase'; g.t = 0; g.cool = 0.35; } break;
      default: g.vx = g.vz = 0; // 睡着的、插件自己的状态
    }
    return POSE;
  }
  _pursue(g, dt, d, sp, live) {
    const S = this.S, P = S.player, G = S.grid; if (!live) { g.vx = g.vz = 0; return; }
    if (g.way && !S.alarm && (g.left -= dt) <= 0 && !g.lure && !(d < 5 && G.los(g.x, g.z, P.pos.x, P.pos.z, 0.1))) { g.state = 'patrol'; g.see = 0; g.think = 0; g.fan.mesh.visible = true; S.mods.call('guard', g, 'lost'); return; }
    const T = g.lure, B = g.leash, far = !T && B && Math.hypot(P.pos.x - B.x, P.pos.z - B.z) > B.r; // 拴着的：你出了圈就回去站着
    if (T || far) { this._walk(g, T || B, sp, dt); return; }
    if ((g.think -= dt) <= 0) { // 重新选路：半数保安预判拦截
      g.think = 0.16 + g.id * 0.1; const lead = g.id > 0.5 && d > 3 ? 0.55 : 0; _g.x = P.pos.x + P.vx * lead; _g.z = P.pos.z + P.vz * lead;
      const o = G.los(g.x, g.z, _g.x, _g.z, 0.38) ? _g : G.steer(this.field, g.x, g.z, 0.38, _o, P.pos) || G.steer(this._bare(), g.x, g.z, 0.38, _o, P.pos) ? _o : P.pos; g.tx = o.x; g.tz = o.z;
    }
    moveAgent(S, g, g.tx, g.tz, sp * (P.grab ? 0.3 : 1), dt); if (Math.hypot(g.x - g.tx, g.z - g.tz) < 0.3) g.think = 0; this._unstick(g, dt, d);
    if (d < 1.55 && g.cool <= 0 && g.blind <= 0 && P.inv <= 0 && !P.grab && this.lunging < 2 && G.los(g.x, g.z, P.pos.x, P.pos.z, 0.05)) { g.state = 'windup'; g.t = 0; this.lunging++; g.wt = GUARD.windup + (G.isYard(P.pos.x, P.pos.z) ? GUARD.yard : 0); S.mods.call('guard', g, 'windup'); }
  }
  /** 走到 T（会动的跟着走）。T 上留着自己的路，几个保安共用一张 */
  _walk(g, T, sp, dt) {
    const S = this.S, G = S.grid; if (T.who) { T.x = T.who.x; T.z = T.who.z; }
    if (!T.f || T.ver !== G.ver || (T.who && S.t >= T.ft)) { T.ft = S.t + 0.3; T.ver = G.ver; T.f = G.distField(T.x, T.z, 0.42, T.f); }
    const d = Math.hypot(T.x - g.x, T.z - g.z); if (d < 0.9) { g.vx = damp(g.vx, 0, 10, dt); g.vz = damp(g.vz, 0, 10, dt); this._slide(g, dt); g.moved = 0; g.yaw += Math.sin(g.t * 2.6 + g.id * 6) * 1.4 * dt; return; } // 到了：东张西望
    if ((g.think -= dt) <= 0) { g.think = 0.2; const o = G.los(g.x, g.z, T.x, T.z, 0.38) ? T : G.steer(T.f, g.x, g.z, 0.38, _o, T) ? _o : T; g.tx = o.x; g.tz = o.z; }
    moveAgent(S, g, g.tx, g.tz, sp, dt); if (Math.hypot(g.x - g.tx, g.z - g.tz) < 0.3) g.think = 0; this._unstick(g, dt, d);
  }
  /** 被推车堵死就翻过去 */
  _unstick(g, dt, d) { if (g.moved < 0.7 && d > 1.7) { g.still = (g.still || 0) + dt; if (g.still > 0.5) { g.side = -(g.side || 1); g.ghost = g.still > 1.1; } } else if (g.moved > 1.6) { g.still = 0; g.ghost = false; } }
  /** 路被大件堵死时用的场：当它不存在，走到跟前再翻过去 */
  _bare() { if (!this.bare) { this.bare = true; this.field2 = this.S.grid.distField(this.fx, this.fz, 0.42, this.field2, true); } return this.field2; }
  _patrol(g, dt, d) {
    const S = this.S, P = S.player, F = g.fan, w = g.way[g.wi], v = this.plan.patrol;
    if (g.lure) { g.wait = 0; this._walk(g, g.lure, v * 1.6, dt); }
    else if (g.wait > 0) { g.wait -= dt; g.vx = g.vz = 0; g.yaw += Math.sin(g.wait * 2.6) * 1.1 * dt; }
    else {
      if ((g.think -= dt) <= 0) { g.think = 0.5; if (!w.f || w.ver !== S.grid.ver) { w.ver = S.grid.ver; w.f = S.grid.distField(w.x, w.z, 0.42, w.f); } S.grid.steer(w.f, g.x, g.z, 0.38, _o, w); g.tx = _o.x; g.tz = _o.z; }
      moveAgent(S, g, g.tx, g.tz, v, dt); if (Math.hypot(g.x - w.x, g.z - w.z) < 0.7) { g.wi = (g.wi + 1) % g.way.length; g.wait = 1 + g.id; g.think = 0; } else if (Math.hypot(g.x - g.tx, g.z - g.tz) < 0.3) g.think = 0;
    }
    F.range = g.blind > 0 ? 0 : S.vis(g); F.mesh.visible = F.range > 0.3; if (F.mesh.visible && S.poseDt !== 0) F.update(S.grid, g.x, g.z, g.yaw);
    const see = S.phase === 'play' && !P.grab && P.inv <= 0 && F.range > 0 && (F.sees(S.grid, g.x, g.z, g.yaw, P.pos.x, P.pos.z) || d < 1.3); g.see = g.see < 0 ? Math.min(0, g.see + dt) : clamp(g.see + (see ? dt : -dt), 0, 1); F.mat.color.setRGB(1, 0.84 - Math.max(0, g.see) * 1.6, 0.42 - Math.max(0, g.see));
    if (g.see > 0.32 + Math.min(d, 7) * 0.05) this.spot(g); // 越远反应越慢，给人闪开的机会
  }
  /** 被他看见了：扣钟，手上占着的事停下（撬锁除外，那是硬着头皮撬完） */
  spot(g) { const S = this.S; this._alert(g); S.mods.call('guard', g, 'seen'); S.noise(HAZARD.spotted, L('被巡逻发现', 'A patrol saw you'), S.player.pos, 'spotted'); if (!S.player.busy?.stay) S.cancelBusy(); }
}
const POSE = { action: 'none', lean: 0 }, PIN = { action: 'none', lean: 0.25 };

// 翻卡时先让现有的角色缓存做一份。每次空闲只做一种，出发后由 prepare 接手，缓存键包含细节档。
export function idleGuards(game, place) {
  if (!game.engine.mobile || game.name !== 'street') return;
  const gen = game._guardGen = (game._guardGen || 0) + 1, n = CHASE.place[place]?.first || GUARD.first;
  let i = 0;
  const next = () => { if (globalThis.requestIdleCallback) requestIdleCallback(work); else requestAnimationFrame(() => work()); };
  function work(dl) {
    if (game._guardGen !== gen || game.name !== 'street' || !game.engine.mobile) return;
    if (game.switching || document.hidden || dl && dl.timeRemaining() < ENTRY.idle) { next(); return; }
    buildCharacter('guard', undefined, ++i).dispose(); if (i < n) next();
  }
  next();
}
