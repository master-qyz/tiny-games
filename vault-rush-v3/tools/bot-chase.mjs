// 断路追逐的自动试玩：先搬几趟，再抱镇店货，铃响后照脚印跑新路、躲守门的、扑上车。每局打印一行 run.chase。
// 只通过 __vr.input.bot 操作，看得见的才用（脚印、保安的位置和起手）。搬货那段借 bot-heist 的机器人。
//
// node tools/bot-chase.mjs [--bank=savings|all|corner,jewel] [--cut=mix|first|auto|front,round|all] [--spot=B,C|all] [--skill=good|novice|human]
//   --cut：mix（默认）当作来过好几回，上次断在哪儿轮着换；first 头一回来（先试正门）；auto 照这家的规矩定断不断；写口的名字就先试那一处，all 把这家每一处都先试一遍。最后断哪儿由规则按路量
//   --spot：镇店货指定放哪间（房间字母），all 每间都来；不写就照种子发牌
//   human 最像真人：不寻路，只顺着屏幕里亮着的脚印走；反应慢 0.25~0.4 秒，方向有误差，键盘只有八个方向，看见保安会犹豫。每局的本事由种子抽
//   [--input=touch|key|both] both = 触屏键盘轮着来   [--lang=en]
//   [--runs=1] [--seed=5] [--take=45] 还剩几秒去抱镇店货；0 = 等钟自己走完再抱  [--none] 只搬货不碰镇店货  [--empty] 抱起时把背包倒空：和别的版本比的时候，不让“背上还有多少货”搅进来  [--trace] 打印追逐过程
//   [--tweak='{"flash":0,"dodge":9}'] 改机器人的本事（字段见 SKILL），比如不用闪光弹、完全不躲
//   [--tune='{"chaser":{"lag":{"exit":1.1}}}'] 临时改追逐的数（data/tune/chase.js 里的 CHASE），不动文件就能先试
//   [--tier=1|2|3] 第几档，二档起带上这家的规矩（data/chapters.js 的 TIER_RULES）
//   [--wait='{"secs":20,"at":[13,13.5]}'] 拿到以后先躲到那一格、过几秒才跑；不写 at 就是原地站着  [--json=文件] 原始数据
//   [--shots=目录] 边跑边在要紧的几个时刻截图（绝对路径）  [--view=ipadl|ip13|…] 用哪块屏幕截
import { openGame, install as installHeist, BANKS } from './bot-heist.mjs';
import { MAPS } from '../src/data/maps/index.js';
import { TIER_RULES } from '../src/data/chapters.js';
import { SCREENS } from './drive.mjs';
import { pathToFileURL } from 'node:url';

/** 注入页面（必须自包含）。先有 bot-heist 的 __botRun */
export function install() {
  const V = globalThis.__vr;
  const SKILL = { // 反应几秒、脚印亮了几秒才看懂（之前还往断掉的那头跑）、抱着走多用力、看见起手后几秒开始躲、扑上车前磨蹭多久、走歪多少、多近就丢闪光弹
    good: { react: 0.22, lost: 0, mag: 1, dodge: 0.2, leap: 0.08, wob: 0.05, flash: 2.6 },
    novice: { react: 0.6, lost: 1.2, mag: 0.93, dodge: 0.5, leap: 0.5, wob: 0.35, flash: 0 },
  };
  /** 像真人的那种。只看屏幕里看得见的东西，而且看到的都是 react 秒以前的 */
  const person = (o, S, C, run, P, rnd, dt, ev) => {
    const U = (a, b) => a + rnd() * (b - a), K = { react: U(0.25, 0.4), look: rnd() < 0.25 ? U(1.4, 2.6) : U(0.5, 1.1), wob: U(0.12, 0.36), mag: U(0.92, 1), ahead: U(1.8, 3), pause: U(0.2, 0.7), dodge: U(0.35, 0.85), flash: rnd() < 0.4, early: rnd() < 0.4, ...o.tweak }; // 看懂脚印前先愣多久、手抖几弧度、往前看几米、见了保安停多久、看见起手会不会躲、会不会想起闪光弹、会不会提前按
    let held = [0, 0]; const past = [], want = [], met = new Set(), rolled = new Map(), key = o.input !== 'touch', Q = {}; let old = null, wob = 0, bias = 0, slowT = 0, jukeT = 0, jx = 0, jz = 0, dir = -1, dirT = 0, jam = 0, lx = 0, lz = 0, freeT = 0, pressT = 0, sawLeap = 0, lookT = 0, tool = 0, mash = 0, tries = 0, stare = 0;
    const seen = (x, z) => { S.engine.project({ x, y: 0.1, z, clone() { return this; } }, S.camera, Q); return Q.x > 10 && Q.x < S.engine.w - 10 && Q.y > 10 && Q.y < S.engine.h - 10; };
    /** 顺着屏幕里亮着的脚印往前看 d 米；一个都看不见就返回空 */
    const trail = (d) => { const w = C.stage.paws, G = 0.36; if (!w.on) return null; let b = 1e9, bi = 0; for (let i = 0; i < w.m; i++) { const e = (w.px[i] - P.pos.x) ** 2 + (w.pz[i] - P.pos.z) ** 2; if (e < b) { b = e; bi = i; } } const lit = Math.min(w.m - 1, Math.floor(w.u.head.value / G)); let i = Math.min(lit, bi + Math.round(d / G)); while (i > bi && !seen(w.px[i], w.pz[i])) i--; return { x: w.px[i], z: w.pz[i], end: i >= w.m - 2 }; };
    return (b) => {
      const p = P.pos, now = S.t; past.push({ t: now, g: S.guards.list.map((g) => ({ g, x: g.x, z: g.z, s: g.state, dead: g.stun > 0, post: g.post })), leap: C.canLeap }); while (past.length > 1 && past[1].t <= now - K.react) past.shift(); const see = past[0];
      if (!old) old = C.ways.path(p.x, p.z) || [];
      if (P.grab) { mash += dt; if (mash > K.react) b.action = (now * 5) % 1 < 0.5; return; } mash = 0;
      let to = null, mag = K.mag; const carry = P.held?.kind === 'art';
      if (!carry && C.item && !run.cargo.some((c) => c.trophy)) { const L = S.items.loose.find((l) => l.item === C.item); if (L && seen(L.x, L.z) && Math.hypot(L.x - p.x, L.z - p.z) < 6) { to = L; if (Math.hypot(L.x - p.x, L.z - p.z) < 1.1 && S.interact.cur?.kind === 'art') b.action = true; } }
      // 到车尾：看见“扑上车”才按；有人会提前按
      const V0 = S.grid.van, dv = Math.hypot(V0.x - p.x, V0.rear + 0.3 - p.z); if (see.leap && !to) sawLeap += dt; else sawLeap = 0;
      if (pressT > 0) { pressT -= dt; b.action = true; } else if (sawLeap > 0.02 || (K.early && carry && dv < 3 && freeT <= 0)) { pressT = 0.55; freeT = 0.8; ev.press = (ev.press || 0) + 1; } freeT -= dt;
      if (!to) {
        if (C.stage.paws.on) lookT += dt; const t = lookT > K.look ? trail(jam > 0.35 ? 0.7 : K.ahead) : null;
        if (t) to = t.end ? { x: V0.x, z: V0.rear + 0.6 } : t; else if (old.length) { let i = 1; while (i < old.length - 1 && Math.hypot(old[i].x - p.x, old[i].z - p.z) < 0.8) i++; if (i > 1) old.splice(1, i - 1); to = old[1] || old[0]; if (C.cut) { const c = C.ways.bars[C.cut]; if (Math.hypot(Math.max(c.x0 - p.x, 0, p.x - c.x1), Math.max(c.z0 - p.z, 0, p.z - c.z1)) < 1.2) mag = 0.1; } } // 还没看懂：照来时的路跑，撞到卷闸跟前才停
      }
      let dx = to ? to.x - p.x : 0, dz = to ? to.z - p.z : 0; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l; if (l < 0.25) mag = 0;
      // 保安：头一回看见挡在前面的，脚下一慢；看见他起手，有时躲、有时愣住
      let g = null, bd = 9; for (const q of see.g) { if (q.dead || q.s === 'recover' || q.s === 'enter' || !seen(q.x, q.z)) continue; const d = Math.hypot(q.x - p.x, q.z - p.z); if (d < bd && S.grid.los(q.x, q.z, p.x, p.z, 0.05)) { bd = d; g = q; } }
      if (g) {
        const ux = (g.x - p.x) / bd, uz = (g.z - p.z) / bd, front = ux * dx + uz * dz > 0.4; if (front && bd < 5.5 && !met.has(g.g)) { met.add(g.g); slowT = K.pause; }
        if (K.flash && S.haz.flashes > 0 && bd < 4 && tool <= 0) tool = 0.15;
        if ((g.s === 'windup' || g.s === 'lunge') && bd < 4.2 && !rolled.has(g.g)) { rolled.set(g.g, now); if (rnd() < K.dodge) { let s = ux * dz - uz * dx > 0 ? 1 : -1; if (rnd() < 0.25) s = -s; const back = rnd() < 0.3 ? 1 : 0.25; jx = -uz * s - ux * back; jz = ux * s - uz * back; const q = Math.hypot(jx, jz); jx /= q; jz /= q; if (!S.grid.los(p.x, p.z, p.x + jx * 0.9, p.z + jz * 0.9, 0.5)) { jx = uz * s; jz = -ux * s; } jukeT = U(0.35, 0.6); } else slowT = Math.max(slowT, 0.25); }
        if (rolled.has(g.g) && now - rolled.get(g.g) > 1.1) rolled.delete(g.g);
      }
      if (tool > 0) { tool -= dt; b.flash = true; }
      if (jukeT > 0) { jukeT -= dt; dx = jx; dz = jz; mag = 1; } else if (slowT > 0) { slowT -= dt; mag = Math.min(mag, 0.35); ev.wait += dt; }
      // 卡在柜子角上：贴着脚印走；还不行就随手换个方向蹭
      if (mag > 0.4 && Math.hypot(p.x - lx, p.z - lz) < 0.9 * dt) { jam += dt; if (jam > 1) { const a = U(-2.2, 2.2), c = Math.cos(a), s = Math.sin(a), x = dx; jx = x * c - dz * s; jz = x * s + dz * c; jukeT = 0.35; jam = 0.4; tries++; } } else jam = Math.max(0, jam - dt * 0.6); lx = p.x; lz = p.z; ev.far = Math.max(ev.far, jam);
      // 手：晚 react*0.6 秒才跟上，方向有误差；键盘只有八个方向，换键也要时间
      bias += (U(-1, 1) * K.wob * 1.6 - bias) * Math.min(1, dt / 0.6); wob += (bias - wob) * (1 - 0.8 ** (dt * 30)); let a = Math.atan2(dx, dz) + wob; want.push([a, mag]); if (want.length > Math.max(1, Math.round((K.react * 0.6) / dt))) want.shift(); [a, mag] = want[0];
      if (stare > 0) { stare -= dt; [a, mag] = held; } else { held = [a, mag]; if (rnd() < 0.3 * dt) stare = U(0.2, 0.5); } // 时不时盯着保安或别处看，手上维持原样
      if (key) { dirT -= dt; const k = Math.round(a / (Math.PI / 4)), off = Math.abs(Math.atan2(Math.sin(a - (dir * Math.PI) / 4), Math.cos(a - (dir * Math.PI) / 4))); if (dir === -1 || (dirT <= 0 && off > 0.45)) { dir = k; dirT = 0.12; } a = (dir * Math.PI) / 4; mag = mag > 0.5 ? 1 : mag > 0.2 ? (now * 5) % 1 < 0.45 : 0; }
      b.move.x = Math.sin(a) * mag; b.move.y = -Math.cos(a) * mag; ev.trait = K;
    };
  };
  /** 开跑。返回 { tick(秒) 走这么久、打完了返回 false, end() 收尾出账 } */
  globalThis.__chaseStart = (o) => {
    const S = V.cur, C = S.mods.list.find((m) => m.id === 'chase'), run = S.run, P = S.player, I = V.input, keep = [V.finishHeist, I.bot, I.device, I.aimBy, I.stick.active];
    const K = { ...SKILL[o.skill === 'human' ? 'novice' : o.skill], ...o.tweak }; let ended = false, bot;
    globalThis.__botRun({ until: (_, b) => { bot = b; return true; } }); // 跟原来一样，先走一步再接手
    Object.assign(bot.o, { skill: o.skill === 'good' ? 'good' : 'novice', skip: ['trophy', 'box'], leave: o.none ? 6 : -1e4, over: o.none ? 0 : 1e4 }); bot.nov = o.skill !== 'good'; bot.plan = undefined; bot.job = null;
    let seed = (run.seed * 48271 + (o.cut === 'front' ? 7919 : 0) + (o.spot > '@' ? 104729 * o.spot.charCodeAt(0) : 0)) | 0; const rnd = () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; // 种子只差一点，本事也要完全不同
    // C.T 是所有局共用的表。只记改过的字段，收尾时原地还回去，别把别的插件拿着的引用换掉。
    const undo = [], mix = (a, b) => { for (const k in b) if (b[k] && typeof b[k] === 'object') mix(a[k], b[k]); else { const v = a[k]; undo.push(Object.hasOwn(a, k) ? () => { a[k] = v; } : () => { delete a[k]; }); a[k] = b[k]; } };
    const close = () => { for (const back of undo) back(); V.finishHeist = keep[0]; I.bot = keep[1]; I.use(keep[2]); I.aimBy = keep[3]; I.stick.active = keep[4]; };
    const hz = o.hz || 30, dt = 1 / hz, tr = [], hits = [], ev = { close: 0, winds: 0, hits: 0, min: 99, far: 0, dodge: 0, wait: 0, sn: 0, sv: 0, dead: 0, asked: 0 }, Q = {}, st = new Map(); let rT = 0, seenPhase = 'quiet', wob = 0, zone = 0, jam = 0, lx = 0, lz = 0, side = 1, baitT = 0, lostT = 0, slow = 0;
    const steer = (b, x, z, mag = 1) => { const dx = x - P.pos.x, dz = z - P.pos.z, l = Math.hypot(dx, dz) || 1, a = Math.atan2(dx, dz) + wob; b.move.x = Math.sin(a) * mag; b.move.y = -Math.cos(a) * mag; return l; };
    const free = (x, z) => S.grid.los(P.pos.x, P.pos.z, P.pos.x + x, P.pos.z + z, 0.6); // 抱着货的人有 0.6 米粗
    /** 沿折线往前看 2 米多 */
    const along = (p) => { let bi = 1, bd = 1e9, bt = 0; for (let i = 1; i < p.length; i++) { const a = p[i - 1], c = p[i], dx = c.x - a.x, dz = c.z - a.z, l = dx * dx + dz * dz || 1, t = Math.max(0, Math.min(1, ((P.pos.x - a.x) * dx + (P.pos.z - a.z) * dz) / l)), d = Math.hypot(a.x + dx * t - P.pos.x, a.z + dz * t - P.pos.z); if (d < bd - 0.01) { bd = d; bi = i; bt = t; } } const a = p[bi - 1], c = p[bi], left = Math.hypot(c.x - a.x, c.z - a.z) * (1 - bt); return left > 0.6 || bi === p.length - 1 ? c : S.grid.los(P.pos.x, P.pos.z, p[bi + 1].x, p[bi + 1].z, 0.6) ? p[bi + 1] : c; };
    const chase = (b) => {
      const p = P.pos, V0 = S.grid.van; wob += ((rnd() - 0.5) * 2 * K.wob - wob) * 0.15;
      if (P.grab) { b.action = (S.t * (o.skill === 'good' ? 6 : 4)) % 1 < 0.5; return; }
      if (C.phase !== seenPhase) { seenPhase = C.phase; rT = K.react; } rT -= dt;
      const carry = P.held?.kind === 'art'; let goal = null;
      if (!carry && C.item && !run.cargo.some((c) => c.trophy)) { const L = S.items.loose.find((l) => l.item === C.item); if (L) { goal = L; if (Math.hypot(L.x - p.x, L.z - p.z) < 1.1 && L.hold <= 0) b.action = S.interact.cur?.kind === 'art'; } } // 掉了先捡回来
      // 到了车尾：扑
      if (!goal && C.canLeap) { zone += dt; steer(b, V0.x, V0.rear + 0.5, 0.6); if (zone > K.leap) b.action = true; return; } zone = 0;
      const cutAt = C.cut && C.ways.bars[C.cut], go = goal || (C.route.length && C.step > 3 ? ((lostT += dt) < K.lost && cutAt ? { x: (cutAt.x0 + cutAt.x1) / 2, z: cutAt.z1 + 0.8 } : along(C.route)) : null);
      if (go) steer(b, go.x, go.z, K.mag); else bot.goto(b, V0.x, V0.rear + 1.4, { r: 0.62 }); // 脚印还没亮：先往来时的路跑
      if (rT > 0) return;
      // 保安：看到起手就往旁边让，没地方让就退；守门的先引他出手再绕
      let g = null, bd = 9; for (const q of S.guards.list) { if (q.stun > 0 || q.state === 'recover' || q.state === 'enter') continue; const d = Math.hypot(q.x - p.x, q.z - p.z); if (d < bd && S.grid.los(q.x, q.z, p.x, p.z, 0.05)) { bd = d; g = q; } }
      if (!g || P.inv > 0.4) return;
      if (K.flash && S.haz.flashes > 0 && bd < K.flash && (g.state === 'windup' || C.shieldLeft === 0)) { b.flash = (S.t * 6) % 1 < 0.5; }
      if (g.state === 'windup') g.seenAt = S.t - g.t; const hot = (g.state === 'windup' || g.state === 'lunge') && S.t - (g.seenAt ?? S.t) > K.dodge; // 从起手那一刻算反应时间
      if (hot && bd < 3.6) {
        const ax = (p.x - g.x) / bd, az = (p.z - g.z) / bd, m = [[ax, az]]; for (const k of [1.2, 0.5]) for (const s of [side, -side]) { const x = ax - az * k * s, z = az + ax * k * s, l = Math.hypot(x, z); m.push([x / l, z / l]); }
        if (bd < 2) m.push(m.shift()); // 近了退不开，横着让
        for (const [x, z] of m) if (free(x * 1.1, z * 1.1)) { b.move.x = x; b.move.y = -z; ev.dodge += dt; return; }
      }
      if (o.skill === 'good' && g.post && g.state === 'post' && bd < 4.6 && bd > 3) { baitT += dt; if (baitT < 0.5) b.move.x *= 0.6, b.move.y *= 0.6; } else baitT = 0; // 踩一脚边，等他先扑
      if (o.skill === 'good' && (g.state === 'post' || g.state === 'chase') && bd < 3.2 && go) { const ax = (g.x - p.x) / bd, az = (g.z - p.z) / bd, f = ax * b.move.x - az * b.move.y; if (f > 0.75) { const s = free(-az * 1.2, ax * 1.2) ? 1 : -1; b.move.x = b.move.x * 0.6 - az * 0.75 * s; b.move.y = b.move.y * 0.6 - ax * 0.75 * s; } } // 迎面的绕开
    };
    const mind = o.skill === 'human' ? person(o, S, C, run, P, rnd, dt, ev) : chase, W = o.wait, spot0 = W?.at ? { x: S.grid.X(W.at[0]), z: S.grid.Z(W.at[1]) } : null;
    /** wait：拿到以后先不跑。{ secs 等多久, at 躲到哪一格（没有就原地站着）} */
    const flee = W ? (b) => { if (C.since > W.secs && run.chase.took && (C.t > W.secs || S.run.chase.clock)) return mind(b); if (P.grab) { b.action = (S.t * 4) % 1 < 0.5; return; } if (spot0) bot.goto(b, spot0.x, spot0.z, { r: 0.42 }); } : mind; let i = 0; const n = 240 * hz;
    /** 镇店货走不走得到：锁在闸门后头的，先让搬货机器人去钻门 */
    const reach = (T) => { if (!T) return false; if (!(reachT > S.t)) { reachT = S.t + 1; const f = S.grid.distField(P.pos.x, P.pos.z, 0.42); reachOK = [[0, -1], [0, 1], [1, 0], [-1, 0]].some(([x, z]) => S.grid.dist(f, T.x + x, T.z + z) < 1e6 && S.grid.los(T.x + x, T.z + z, T.x + x * 0.7, T.z + z * 0.7, 0.05)); } return reachOK; }; let reachT = -1, reachOK = false;
    /** 这一刻想按什么。单独拿出来，让真点真按的走查也能用同一个脑子 */
    const think = () => {
      let b = { move: { x: 0, y: 0 }, run: false, action: false, throw: false, flash: false };
      if (S.phase === 'play') {
        const T0 = S.level.trophy, want = !o.none && !run.chase.took && (P.held || reach(T0)) && (o.take > 0 ? S.time < o.take : S.alarm && C.since > 2.5), T = S.level.trophy;
        if (run.chase.took) flee(b);
        else if (want && !P.held && !P.grab) { const h = S.interact.cur; if (h?.kind === 'trophy' && !h.dim && P.speed < 2) b.action = true; else { const a = S.interact.active; const q = S.grid.distField(P.pos.x, P.pos.z, 0.42, (bot.qf ||= null)); bot.qf = q; let best = null, bdd = 1e9; for (const [ex, ez] of [[0, -1], [0, 1], [1, 0], [-1, 0]]) { const x = T.x + ex, z = T.z + ez, d = S.grid.dist(q, x, z); if (d < bdd && S.grid.los(x, z, T.x + ex * 0.7, T.z + ez * 0.7, 0.05)) { bdd = d; best = [x, z]; } } if (bot.goto(b, best[0], best[1], { run: !a, near: 0.35 })) b.action = true; } if (S.alarm) bot.evade(b); }
        else b = bot.step(dt);
        // 走不动：换个方向蹭出去
        if (mind === chase && !W && run.chase.took && Math.hypot(b.move.x, b.move.y) > 0.4 && Math.hypot(P.pos.x - lx, P.pos.z - lz) < 0.012 && !P.grab) { jam += dt; if (jam > 0.35) { const x = b.move.x; b.move.x = -b.move.y * side; b.move.y = x * side; if (jam > 0.9) { jam = 0; side = -side; } } ev.far = Math.max(ev.far, jam); } else jam = Math.max(0, jam - dt * 0.5); lx = P.pos.x; lz = P.pos.z;
      }
      if (o.input !== 'touch' && run.chase.took) b.run = true; return b;
    };
    /** 站在卷闸后头，胸口以上都被两米高的闸挡住了（镜头在南边往下看） */
    const hid = (q) => { const b = C.cut && C.ways.bars[C.cut], c = S.camera.position; if (!b || q.z > b.z0 || c.z < b.z1) return false; const z = (b.z0 + b.z1) / 2, t = (z - q.z) / (c.z - q.z), x = q.x + (c.x - q.x) * t; return x > b.x0 - 0.4 && x < b.x1 + 0.4 && 1 + (c.y - 1) * t < C.stage.gate[C.cut].top; };
    const one = () => {
      const b = think(); V.input.bot = b; if (o.input === 'touch') { V.input.stick.active = Math.hypot(b.move.x, b.move.y) > 0.1; if (run.chase.took) b.run = Math.hypot(b.move.x, b.move.y) > 0.95; } // 两种操作都一路按着快跑：规则该拦得住
      V.step(dt); i++; if (ev.leap === undefined && C.phase === 'leap') ev.leap = +C.near.toFixed(1); if (V.timeScale < 0.9) slow += dt; if (S.phase === 'done') return;
      if (!isFinite(P.pos.x + P.pos.z)) throw new Error('玩家坐标 NaN'); if (P.running && P.held?.item?.type === 'trophy') throw new Error('抱着镇店货还能冲刺');
      if (run.chase.shield + run.grabs > hits.length && S.guards) { let g = null, d = 9; for (const q of S.guards.list) { const e = Math.hypot(q.x - P.pos.x, q.z - P.pos.z); if (e < d) { d = e; g = q; } } hits.push(`${C.since.toFixed(1)}秒${g?.wasPost ? '守' + (C.guarded === 'front' ? '门' : '窗') : '追'}(${P.pos.x.toFixed(0)},${P.pos.z.toFixed(0)})`); } if (S.guards) for (const q of S.guards.list) if (q.post) q.wasPost = true;
      if (S.alarm && S.phase === 'play') {
        if (run.chase.cut && ev.post === undefined && C.step > 0) ev.post = [...S.guards.list, ...S.guards.queue].some((q) => q.post); // 路一断，出口派没派人守
        for (const g of S.guards.list) { const s0 = st.get(g); if (g.state !== s0) { if (g.state === 'windup') ev.winds++; if (o.trace) tr.push(`${C.since.toFixed(1)} 保安${S.guards.list.indexOf(g)}${g.post ? '守' + g.post : ''} ${s0 || '进场'}→${g.state} 距${Math.hypot(g.x - P.pos.x, g.z - P.pos.z).toFixed(1)}`); st.set(g, g.state); } }
        if (run.chase.took && ev.mult === undefined && P.held) { if (o.empty) P.emptyBag(); ev.mult = +P.speedMult().toFixed(3); } // 抱起那一刻跑得多快（背包里还有货就慢）
        // 半秒问一次：从脚下到车尾还有没有路，地上那条脚印一段段走不走得过去
        if (C.phase === 'run' && C.step > 3 && P.held?.kind === 'art' && i % 15 === 0) { ev.asked++; const R = C.route; if (!C.way() || R.some((q, k) => k > 1 && !S.grid.los(R[k - 1].x, R[k - 1].z, q.x, q.z, 0.3))) ev.dead++; }
        if (run.chase.took) { ev.min = Math.min(ev.min, C.near); if (C.near < 3) ev.close += dt; }
        if (C.since >= 3 && C.since < 6) { ev.sn++; if (S.guards.list.some((q) => { S.engine.project({ x: q.x, y: 1, z: q.z, clone() { return this; } }, S.camera, Q); return !(q.stun > 0) && Q.x > 0 && Q.x < S.engine.w && Q.y > 0 && Q.y < S.engine.h && !hid(q); })) ev.sv++; } // 铃响后第 3 到 6 秒，屏幕里有没有保安：断圆门时这段最容易没人追
        if (o.trace && i % 15 === 0) tr.push(`${C.since.toFixed(1)} 人(${P.pos.x.toFixed(1)},${P.pos.z.toFixed(1)}) 手里${P.held?.kind || '空'} 最近${C.near.toFixed(1)} 守${C.guarded} ${C.phase} 追的${S.guards.list.filter((g) => !g.post).map((g) => `(${g.x.toFixed(1)},${g.z.toFixed(1)})距${Math.hypot(g.x - P.pos.x, g.z - P.pos.z).toFixed(1)}`)}`);
      }
    };
    const tick = (secs) => { for (let k = Math.max(1, Math.round(secs * hz)); k > 0; k--) { if (ended || i >= n || S.phase === 'done') return false; one(); } return true; };
    const end = () => { close(); const r = run.chase; return { bank: run.place.id, plan: `${run.place.id}-${run.hand.trophyRoom}-${r.cut || '不断'}`, order: C.order, cuts: run.hand.cutOrder?.length || 0, dead: ev.dead, asked: ev.asked, seed: run.seed, ended, secsAll: +(i / hz).toFixed(1), ...r, close3: +ev.close.toFixed(1), minAny: +ev.min.toFixed(1), leapNear: ev.leap, mult: ev.mult, winds: ev.winds, post: ev.post, seen: ev.sn ? +(ev.sv / ev.sn).toFixed(2) : null, hits, trait: ev.trait && Object.fromEntries(Object.entries(ev.trait).map(([k, v]) => [k, typeof v === 'number' ? +v.toFixed(2) : v])), jam: +ev.far.toFixed(1), slow: +slow.toFixed(2), scale: V.timeScale, wave: S.guards?.wave, over: +run.overT.toFixed(1), trophyRoom: r.spot, n: run.cargo.length, trace: o.trace ? tr : undefined }; };
    try { mix(C.T, o.tune || {}); V.finishHeist = () => { ended = true; }; I.use(o.input === 'touch' ? 'touch' : 'kbm'); }
    catch (e) { close(); throw e; }
    return { tick, end, think, close };
  };
  globalThis.__chaseRun = (o) => { const c = globalThis.__chaseStart(o); try { while (c.tick(10)); } catch (e) { c.close(); throw e; } return c.end(); };
}

/** 在打开着的页面里跑一局 */
export async function playChase(page, o, shot = null) {
  if (!(await page.evaluate(() => !!globalThis.__botRun))) await page.evaluate(`(${installHeist})()`); if (!(await page.evaluate(() => !!globalThis.__chaseRun))) await page.evaluate(`(${install})()`);
  return page.evaluate(async (o) => {
    const V = __vr, bank = o.bank || 'savings', hand = V.state.d.hand, cut = hand.cut; hand.cut = { ...cut, [bank]: o.last || null }; // 只在发牌和进场时假定上次断在这儿
    try { await V.debug.start({ place: bank, seed: o.seed, ...(o.tier && { tier: o.tier, ch: 6 }), plan: { ...(o.on && { on: o.on }), ...(o.cut !== 'auto' && { cuts: true }), ...(!['auto', 'mix', 'first'].includes(o.cut) && { cutAt: o.cut }), ...(/^[A-Z]/.test(o.spot || '') && { jackAt: o.spot }) } });
    } finally { hand.cut = cut; V.state.save(); }
    if (!o.shots) return __chaseRun(o); globalThis.__cr = __chaseStart(o);
  }, { cut: 'mix', ...o }).then(async (r) => {
    if (!o.shots) return r;
    // 边跑边拍：抱起前一刻、静半秒、砸闸、看清脚印、守门的起手、扑上车、开走
    const at = (code) => page.evaluate((c) => { const f = new Function('S', 'C', 'P', 'return ' + c); for (let i = 0; i < 7200; i++) { const S = __vr.cur; if (f(S, S.mods?.list.find((m) => m.id === 'chase'), S.player)) return true; if (!__cr.tick(1 / 30)) return false; const E = __vr.engine, d = Math.exp(-5.5 / 30); /* 平时由渲染每帧退掉的闪白、色散、镜头震，这里不渲染，替它退 */ for (const k in E.kick) E.kick[k] *= d; E.trauma = Math.max(0, E.trauma - 1.7 / 30); } return false; }, code);
    try { for (const [name, code] of [['1拿', 'S.interact.active?.kind === "trophy"'], ['2静', 'C.phase === "hush" && C.t > 0.3'], ['3砸', 'C.cutT > 0.3 && C.step > 0'], ['4脚印', 'C.since > 1.4'], ['5半路', 'C.since > 4'], ['6守门', 'S.guards.list.some((g) => g.state === "windup" && g.post) || S.grid.isYard(P.pos.x, P.pos.z)'], ['7院子', 'S.grid.isYard(P.pos.x, P.pos.z) && C.since > 1'], ['8扑', 'C.phase === "leap" && C.flyT > 0.12'], ['9开走', 'S.phase === "leaving" && S.leaveT > 0.5']]) if (await at(code)) await shot(`${o.shots}/${o.tag || `${o.bank}-${o.cut}${o.spot || ''}`}-${name}.png`);
      return await page.evaluate(() => { while (__cr.tick(10)); return __cr.end(); });
    } catch (e) { await page.evaluate(() => __cr.close()); throw e; }
    finally { await page.evaluate(() => { delete globalThis.__cr; }); }
  });
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  const arg = Object.fromEntries(process.argv.slice(2).map((a) => { const [k, v = '1'] = a.replace(/^--/, '').split('='); return [k, v]; })), pick = (v, all) => (!v || v === 'all' ? all : v.split(','));
  const inputs = (k) => (arg.input === 'both' ? (k & 1 ? 'key' : 'touch') : arg.input || 'key');
  const view = arg.view ? SCREENS[arg.view] : arg.shots && arg.input === 'touch' ? SCREENS.ipadl : null, g = await openGame({ params: `debug&fresh&q=${arg.q || (arg.shots ? 'mid' : 'low')}&noloop${arg.shots ? '' : '&norender'}`, ...(arg.lang && { lang: arg.lang }), ...(view && { w: view.w, h: view.h, touch: view.touch, scale: view.scale }) }), out = [];
  try {
    for (const bank of pick(arg.bank || 'savings', BANKS)) { const ids = MAPS[bank].cuts.map((c) => c.id), jack = MAPS[bank].rooms.filter((r) => r.jack).map((r) => r.id); for (const spot of arg.spot ? pick(arg.spot, jack) : ['']) for (const cut of pick(arg.cut || 'mix', ids.length ? ids : ['auto'])) for (const skill of pick(arg.skill || 'good', ['good', 'novice', 'human'])) for (let k = 0; k < (+arg.runs || 1); k++) {
      const r = await playChase(g.page, { bank, cut, spot, last: cut === 'mix' && ids.length ? ids[k % ids.length] : null, skill, input: inputs(k), seed: (+arg.seed || 5) + k * 17, take: +(arg.take ?? 45), none: !!arg.none, empty: !!arg.empty, trace: !!arg.trace, shots: arg.shots, tag: arg.tag, tweak: arg.tweak ? JSON.parse(arg.tweak) : {}, ...(arg.tier && { tier: +arg.tier, on: TIER_RULES[bank].slice(0, arg.tier - 1) }), tune: arg.tune ? JSON.parse(arg.tune) : null, wait: arg.wait ? JSON.parse(arg.wait) : null }, g.shot), { trace, ...q } = r; out.push({ skill, input: inputs(k), ...r }); if (!arg.quiet) console.log(skill, JSON.stringify(q)); if (trace) console.log(trace.map((t) => '  ' + t).join('\n'));
    } }
  const sum = (L) => { const ok = L.filter((r) => r.secs !== null), s = ok.map((r) => r.secs).sort((a, b) => a - b), P = (n, d) => `${n}/${d}`; return { 单: L.length, 秒: s.length ? `${s[0]}~${s.at(-1)}，中位 ${s[s.length >> 1]}` : '-', '8到18秒': P(ok.filter((r) => r.secs >= 8 && r.secs <= 18).length, ok.length), 近过3米: P(L.filter((r) => r.near !== null && r.near < 3).length, L.length), 失手: P(L.filter((r) => r.how === 'busted').length, L.length), 平均被扑中: +(L.reduce((a, r) => a + r.grabs + (r.shield || 0), 0) / L.length).toFixed(2), 断成: P(L.filter((r) => r.cut && r.took).length, L.filter((r) => r.cuts && r.took).length), 有人守: P(L.filter((r) => r.post).length, L.filter((r) => r.cut && r.took).length), 脚印没路: P(L.reduce((a, r) => a + (r.dead || 0), 0), L.reduce((a, r) => a + (r.asked || 0), 0)), 平均被抓: +(L.reduce((a, r) => a + r.grabs, 0) / L.length).toFixed(2), 用掉替挡: P(L.filter((r) => r.shield).length, L.length), 差一点: P(L.filter((r) => r.close).length, L.length), 扑上车: P(L.filter((r) => r.how === 'leap').length, L.length), '3到6秒看得见保安': `${Math.round((L.reduce((a, r) => a + (r.seen ?? 0), 0) / Math.max(1, L.filter((r) => r.seen !== null).length)) * 100)}%`, 抱起到开走8到18秒: P(ok.filter((r) => r.takeSecs >= 8 && r.takeSecs <= 18).length, ok.length), 保安近身秒数: +(L.reduce((a, r) => a + r.close3, 0) / L.length).toFixed(1), 最近: (() => { const a = L.map((r) => r.near).filter((v) => v !== null).sort((x, y) => x - y); return a.length ? `${a[0]}~${a.at(-1)}，中位 ${a[a.length >> 1]}` : '-'; })(), 挨在: L.flatMap((r) => r.hits).reduce((a, h) => { const k = h.replace(/^[\d.]+秒/, '').replace(/\(.*/, '') + (+h.match(/,(-?\d+)\)/)[1] < -7 ? '院' : '屋'); a[k] = (a[k] || 0) + 1; return a; }, {}), 镇店货到手: P(L.filter((r) => r.home).length, L.length) }; };
    for (const skill of new Set(out.map((r) => r.skill))) { const L = out.filter((r) => r.skill === skill); console.log(`== ${skill}`, JSON.stringify(sum(L))); if (L.length > 4) for (const p of new Set(L.map((r) => r.plan))) console.log(`   ${p}`, JSON.stringify(sum(L.filter((r) => r.plan === p)))); }
    if (arg.json) (await import('node:fs')).writeFileSync(arg.json, JSON.stringify(out));
  } finally { if (g.errors.length) console.log('错误：', [...new Set(g.errors)].slice(0, 6)); await g.close(); }
}
