// 0:00 到 5:10：老爸教你钓鱼，船让巴掌大的鱼掀上了天；十二年后你一钩子钓上来一条船；搭上伙去追它，细线断了。
// 每一格的 why 写的是「因为」：上一格怎么走到这一格。话照 SEA1 第 1 节，一个字不多。
import { clamp, lerp } from '../../src/core/math';
import type { FishState } from '../api';
import { REEF, SPOT, TIP } from '../chart';
import { face, type Game } from './game';
import type { Beat, Play } from './types';

const PI = Math.PI;
/** 小时候那一段都一样的：五岁，老爸的旧木船，没有摇杆，按哪儿都算大键 */
function kid(g: Game) {
  const S = g.show; Object.assign(S, { age: 'kid', hull: 'oldboat', hour: 6.3, music: 'dawn', hud: true }); Object.assign(S.hands, { stick: 'off', key: true, any: true }); S.faces.on = false; g.sea.helm = true;
  g.who('dad', { on: 'me', x: 0, y: 0.4, z: 1.75, yaw: 0, act: 'steer' });
}
/** 妮可站的那块圆头石头，长大以后阿浪守鱼也站这儿 */
const tip = (g: Game): [number, number, number] => [TIP.x, g.high(TIP.x, TIP.z, 1.4), TIP.z];
function nico(g: Game, act = 'idle') { const [x, y, z] = tip(g), a = g.who('nico', { on: 'world', x, y, z, act, hold: 'camera' }); a.yaw = face(g.boat.x - x, g.boat.z - z); return a; }
/** 妮可一直看着船 */
function* watch(g: Game): Play { while (g.show.actors.nico) { const a = g.show.actors.nico, b = g.boat; if (a.on === 'world') { a.look = [b.x, 1, b.z]; a.yaw += clamp(Math.atan2(Math.sin(face(b.x - a.x, b.z - a.z) - a.yaw), Math.cos(face(b.x - a.x, b.z - a.z) - a.yaw)), -3 * g.rdt, 3 * g.rdt); } yield; } }
const KID = { x: 6, z: -166 }, FRY = { x: 4, z: -150 };
/** 大拇指先做一遍：按住 hold 秒，松开 */
function* show(g: Game, hold: number): Play { g.thumb('down'); yield* g.wait(hold); g.thumb('up'); yield* g.wait(0.7); g.thumb(''); }
/** 教一手：先示范一遍，愣三秒再来一遍；他自己一动手就收起来 */
function* demo(g: Game, hold: number): Play { for (;;) { let t = 0; const p = show(g, hold); while (!p.next().done && (t < 0.5 || !g.hands.reel)) { t += g.rdt; yield; } g.thumb(''); yield* g.until(() => g.idle > 3); } }
/** 有这条就用它，没有（跳段进来的）就放一条 */
const fry = (g: Game) => g.sea.s.fish.find((f) => f.sp === 'fry' && f.mood !== 'gone') ?? g.sea.add('fry', FRY.x, FRY.z, { len: 0.42 });
/** 挂上一条，跳段进来用 */
const on = (g: Game, f: FishState, tired = 0) => { g.sea.hook(f); g.sea.fast = f; f.tired = tired; return f; };

/** 小银鱼拖着船兜的那一圈：绕一大圈，最后回到礁石跟前 */
const TOW: [number, number][] = [[12, -158], [34, -142], [44, -122], [26, -106], [2, -108], [-10, -124], [-8, -144], [4, -160]];
/** 在一圈路上走到 d 米是哪儿、朝哪 */
function along(P: [number, number][], d: number) { let L = 0; const n = P.length, seg = P.map((p, i) => { const q = P[(i + 1) % n]!, l = Math.hypot(q[0] - p[0], q[1] - p[1]); L += l; return l; }); d = ((d % L) + L) % L; let i = 0; while (d > seg[i]!) d -= seg[i++]!; const cat = (a: number, b: number, c: number, e: number, t: number) => 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - e) * t * t + (3 * b - a - 3 * c + e) * t * t * t), at = (t: number, k: 0 | 1) => cat(P[(i + n - 1) % n]![k], P[i]![k], P[(i + 1) % n]![k], P[(i + 2) % n]![k], t), t = d / seg[i]!, x = at(t, 0), z = at(t, 1); return { x, z, yaw: face(at(Math.min(1, t + 0.05), 0) - at(Math.max(0, t - 0.05), 0), at(Math.min(1, t + 0.05), 1) - at(Math.max(0, t - 0.05), 1)), L }; }

/** 线有多红照手来：按着往上绷，松了就退。base 它这会儿多大劲 */
function* redden(g: Game, o: { base: number; fray: number }): Play { let h = 0.3, red = false; for (;;) { const r = g.hands.reel; h += ((r ? o.base + 0.5 : o.base * 0.4) - h) * (1 - Math.exp(-(r ? 1.7 + o.base : 5) * g.dt)); red = red ? h > 0.62 : h > 0.88; g.sea.mock = { heat: h, red, fray: o.fray }; yield; } }

const b000: Beat = {
  id: '0:00', name: '老爸开船，带你来钓鱼', kind: '剧情', why: '老爸起了个大早，带俩孩子来礁石这儿钓鱼',
  set(g) { kid(g); g.sea.put(SPOT.kid0.x - 6, SPOT.kid0.z + 6, PI); g.show.hands.key = false; g.show.hud = false; g.who('hero', { on: 'me', x: 0, y: 0.62, z: -1.9, yaw: 0, act: 'sit' }); g.who('nico', { on: 'me', x: 0.12, y: 0.42, z: 0.35, yaw: 0, act: 'idle', hold: 'camera' }); },
  *run(g) {
    g.cam({ mode: 'sea' }, 0); g.also(g.light(0.8)); g.show.fade = 1; const boat = g.also(g.go([[40, -212], [30, -196], [10, -181.5], [-1, -180.5]], 0.3, 4.5));
    yield* g.until(() => g.dist(TIP.x, TIP.z) < 13); g.drop(boat); g.drive = { x: 0, z: 0.02 };
    const [x, y, z] = tip(g); yield* g.leap('nico', [x, y, z], face(g.boat.x - x, g.boat.z - z), 0.75, 1.3); g.also(watch(g)); g.say('我给你们拍照！说好了，一人钓一条，你钓完换我！', 'nico');
    yield* g.go([[4, -174], [KID.x, KID.z]], 0.26, 2.5); yield* g.halt(); yield* g.until(() => !g.show.line || g.show.line.t > 3.4, 3);
    g.act('dad', 'point'); g.who('dad').look = [FRY.x, -1, FRY.z]; fry(g); yield* g.wait(0.9);
  },
};
const b014: Beat = {
  id: '0:14', name: '头一竿', kind: '写死', why: '老爸指的地方有鱼',
  set(g) { kid(g); g.sea.put(KID.x, KID.z, PI); nico(g); g.act('dad', 'point'); g.also(watch(g)); },
  *run(g) {
    const S = g.show, f = fry(g); g.gone('hero'); S.hud = true; S.hands.key = true; g.also(g.pin(f, FRY.x, FRY.z)); g.say('水下那团黑影，就是鱼', 'dad', 1); g.sea.aimAt = f;
    const d = g.also(demo(g, 1)); yield* g.cast(); g.drop(d); g.hush(); g.act('dad', 'idle'); yield* g.until(() => g.hooked === f); g.sea.aimAt = null; g.sea.fast = f;
  },
};
const b032: Beat = {
  id: '0:32', name: '拉过来，松一下', kind: '写死', why: '鱼咬钩了',
  set(g) { kid(g); g.sea.put(KID.x, KID.z, PI); nico(g); g.also(watch(g)); on(g, fry(g)); },
  *run(g) {
    const f = g.hooked!, T = g.sea.s.tug; g.sea.fast = f; g.say('咬了，按住收线', 'dad'); g.thumb('down'); let held = 0, told = false, t = 0;
    while (!T.gold) { // 做完一句，再出下一句；线真红了，才说松一下
      yield; t += g.rdt; held = g.hands.reel ? held + g.rdt : 0; if (held > 0.7 && !T.red && g.show.teach.key === 'down') g.thumb('');
      if (T.red && !told) { told = true; g.say('红了，松一下', 'dad'); } if (T.red) g.thumb('up'); else if (g.show.teach.key === 'up' && !g.hands.reel) g.thumb(told ? 'down' : ''); else if (g.idle > 3) g.thumb('down');
      if (f.mood === 'hooked' && f.tired > 0.62 && !told && t < 14) f.tired = 0.62; // 头一条总得红过一回才算会
    }
  },
};
const b102: Beat = {
  id: '1:02', name: '提！', kind: '写死', why: '鱼拉到船边了，没劲了',
  set(g) { kid(g); g.sea.put(KID.x, KID.z, PI); nico(g); g.also(watch(g)); const f = fry(g); f.x = KID.x; f.z = KID.z + 7; on(g, f, 0.95); },
  *run(g) {
    g.say('它没劲了，按一下提', 'dad'); const tap = g.also(function* (): Play { for (;;) { g.thumb('down'); yield* g.wait(0.22); g.thumb('up'); yield* g.wait(0.9); } }()); yield* g.until(() => g.saw('hoist')); g.drop(tap); g.hush();
    yield* g.until(() => g.saw('catch')); g.sea.s.held = null; g.act('dad', 'splat'); g.cue({ k: 'slap' }); g.put('fry', { on: 'me', x: 0.02, y: 1.42, z: 1.45, yaw: PI / 2, roll: 0.3, s: 1 }); yield* g.wait(0.7);
    const p = g.put('fry'); g.also(function* (): Play { yield* g.fly(p, [0.35, 0.5, 1.1], 0.45, 0.25, { roll: 1.5 }); yield* g.wait(3); g.away('fry'); }()); yield* g.tell('好小子！', 'dad');
  },
};
const b112: Beat = {
  id: '1:12', name: '偷偷再来一竿', kind: '写死', why: '一人一条，该换姐姐了。可你还没过够瘾，趁老爸正擦脸',
  set(g) { kid(g); g.sea.put(KID.x, KID.z, PI); nico(g); g.also(watch(g)); },
  *run(g) {
    const s = g.sea; g.act('dad', 'wipe'); g.also(function* (): Play { s.haul = { vx: (1 - g.boat.x) / 6, vz: (-175 - g.boat.z) / 6, k: 1.2 }; yield* g.wait(5.5); s.haul = { vx: 0, vz: 0, k: 1.5 }; }());
    yield* g.wait(1); g.act('nico', 'stomp'); g.say('该我了！', 'nico'); yield* g.wait(0.9);
    const q = g.silver(g.boat.x + 26, g.boat.z + 20, PI / 2, false, 0.7), f = s.add('glim', q.x, q.z); s.puppet = f; f.show = 0; let bit = false;
    // 一道银光在船跟前来回溜，手一甩下去它就奔漂来
    g.also(function* (): Play { for (;;) { if (bit) return; const b = s.s.bait, wet = s.s.rope.tail === 'bait' && s.s.cast.phase !== 'fly'; if (wet) { q.glow = 1; if (Math.hypot(b.x - q.x, b.z - q.z) > 2.2) { const p = g.swim([[b.x, b.z]], 11); if (p.next().done) { yield; continue; } } yield; } else { const a = g.t * 0.7, w = g.swim([[g.boat.x + 3 + 5 * Math.cos(a), g.boat.z + 11 + 3 * Math.sin(a)]], 6); w.next(); yield; } f.x = q.x; f.z = q.z; f.y = q.y; f.yaw = q.yaw; } }());
    s.aimAt = q; const d = g.also(demo(g, 0.8)); const nag = g.also(function* (): Play { for (;;) { yield* g.wait(7); if (!g.show.line && !bit) g.say('该我了！', 'nico'); } }());
    for (;;) { yield* g.cast(); g.drop(d); g.hush(); yield* g.until(() => s.s.rope.tail !== 'bait' || Math.hypot(s.s.bait.x - q.x, s.s.bait.z - q.z) < 2.4, 6); if (s.s.rope.tail !== 'bait') continue; break; }
    g.drop(nag); s.s.float.sunk = true; s.s.float.dip = 1; g.cue({ k: 'gulp', x: q.x, z: q.z }); g.thumb('down'); yield* g.until(() => g.hands.reel); bit = true; g.hush(); s.aimAt = null; s.haul = null; s.s.float.sunk = false; s.hook(f); s.fast = s.puppet = f;
  },
};
const b128: Beat = {
  id: '1:28', name: '巴掌大的鱼，拖着船跑', kind: '写死', why: '咬钩的是条小银鱼，劲大得邪门',
  set(g) { kid(g); g.sea.put(1, -175, PI); nico(g, 'stomp'); g.also(watch(g)); g.silver(3, -164, PI, false); const f = g.sea.add('glim', 3, -164); on(g, f); g.sea.puppet = f; },
  *run(g) {
    const s = g.sea, S = g.show, b = g.boat, f = g.hooked!, q = S.silver, o = { base: 0.5, fray: 0.2 }; s.fast = s.puppet = f; s.haul = { vx: 0, vz: 0, k: 1 }; g.act('dad', 'grab'); g.also(redden(g, o)); g.thumb('down');
    const V = [8.5, 12.5, 16.5]; let d = 0, v = 2, pull = 0, work = 0, rest = 0, away = 9, told = false;
    // 一圈一圈兜。手上真在较劲才算数：愣着它就一直拖着你转
    for (;;) {
      yield; const dt = g.dt; away = g.hands.reel ? 0 : away + g.rdt; const live = away < 1.6; if (pull < 3 && rest <= 0 && live) work += g.rdt; rest -= g.rdt; if (work > 4.6) { work = 0; pull++; rest = 1.3; }
      const go = rest > 0 && pull < 3 ? 4.5 : V[Math.min(2, pull)]!; v += (go - v) * (1 - Math.exp(-2.4 * dt)); o.base = rest > 0 ? 0.3 : 0.45 + 0.16 * Math.min(2, pull); o.fray = 0.15 + 0.22 * pull; S.shake = clamp((v - 6) / 14) * 0.5; d += v * dt;
      const p = along(TOW, d), t = along(TOW, d - 13), wob = Math.sin(g.t * 5) * 0.8; f.x = q.x = p.x + Math.cos(p.yaw) * wob; f.z = q.z = p.z - Math.sin(p.yaw) * wob; f.yaw = q.yaw = p.yaw; f.y = q.y = -1.3; q.v = v; f.vx = -Math.sin(p.yaw) * v; f.vz = -Math.cos(p.yaw) * v; f.surge = rest <= 0;
      const pin = Math.min(1, d / 14); s.haul!.vx = -Math.sin(t.yaw) * v * pin + (t.x - b.x) * 1.4 * pin; s.haul!.vz = -Math.cos(t.yaw) * v * pin + (t.z - b.z) * 1.4 * pin; s.haul!.k = 2.5;
      const T = s.s.tug; if (T.red && !told) { told = true; g.say('红了，松一下', 'dad'); } g.thumb(T.red ? 'up' : g.idle > 2.5 || (g.t < 2.5 && !g.hands.reel) ? 'down' : '');
      if (pull >= 3 && g.dist(1, -166) < 9) return;
    }
  },
};
const b150: Beat = {
  id: '1:50', name: '船让它掀上了天', kind: '剧情', why: '你死不撒手，它在水底下猛一拽',
  set(g) { kid(g); g.sea.put(1, -168, PI); nico(g); g.also(watch(g)); g.act('dad', 'grab'); g.silver(4, -158, PI, false); const f = g.sea.add('glim', 4, -158); on(g, f); g.sea.puppet = f; g.sea.mock = { heat: 1, red: true, fray: 0.8 }; },
  *run(g) {
    const s = g.sea, S = g.show, b = g.boat, q = S.silver, w = S.toss; S.hud = false; S.hands.key = false; g.hush(); S.shake = 0; s.haul = { vx: 0, vz: 0, k: 1.6 }; s.mock = { heat: 1.1, red: true, fray: 0.9 }; const f = g.hooked;
    g.near(1.05, 24, 9, 'me', 0.9, [-4, 3.5, -3], 52); // 平着推到侧面：左边是船，右边是礁石上的妮可
    g.also(function* (): Play { yield* g.swim([[b.x + 2, b.z + 3]], 16, -2.4); q.glow = 0; }()); yield* g.over_(0.75, (k) => { S.boil = { x: b.x, z: b.z, r: 4 + 9 * k, k }; w.y = -0.35 * k; if (f) { f.x = q.x; f.z = q.z; f.y = q.y; } });
    g.cue({ k: 'heave' }); g.cue({ k: 'splash', x: b.x, z: b.z, size: 3 }); if (f) s.remove(f); s.mock = null; g.act('hero', 'tumble'); g.who('hero', { on: 'me', x: 0, y: 0, z: 0 }); g.act('dad', 'tumble');
    const up = g.also(g.over_(2.5, (k, r) => { w.y = 9.5 * 4 * r * (1 - r) * (1 + 0.25 * Math.sin(r * PI)); w.roll = PI * Math.min(1, k * 1.9); w.pitch = 0.5 * Math.sin(r * PI * 2); }, (k) => k));
    yield* g.wait(0.95); g.cue({ k: 'click' }); yield* g.wait(0.24); g.cue({ k: 'click' }); yield* g.wait(0.2); g.act('nico', 'shoot'); g.cue({ k: 'shutter' }); S.flash = 1; g.also(g.over_(0.5, (k) => { S.flash = 1 - k; })); g.slow = 0.25; yield* g.wait(0.45); g.slow = 1; yield* g.until(() => w.y < 0.3); g.drop(up);
    // 人没事，船没了
    g.cue({ k: 'splash', x: b.x, z: b.z, size: 3 }); g.cue({ k: 'bang', x: b.x, z: b.z, v: 0.8 }); const [tx, ty, tz] = tip(g), sx = b.x + 1, sz = b.z + 2; Object.assign(w, { y: 0, pitch: 0, roll: 0 }); S.hull = 'none'; s.haul = null; s.calm(); s.stand = { x: tx + 2.6, z: tz - 1.4, y: g.high(tx + 2.6, tz - 1.4, 1) }; g.gone('dad'); g.who('hero', { on: 'world', x: tx + 2.6, y: g.high(tx + 2.6, tz - 1.4, 1), z: tz - 1.4, yaw: face(sx - tx - 2.6, sz - tz + 1.4), act: 'look' });
    g.put('slipper', { on: 'world', x: sx, y: 0, z: sz, yaw: 0.7, float: true }); g.put('rod', { on: 'world', x: sx + 2.4, y: 0, z: sz - 1.5, yaw: 1.2, float: true }); g.also(g.over_(3.5, (k) => { S.boil.k = 1 - k; }));
    g.cam({ mode: 'fix', on: 'world', pos: [sx + 12, 6.5, sz - 5], at: [sx - 3, 0, sz - 1], fov: 50 }, 1.1); yield* g.wait(1.3); g.silver(sx + 3, sz + 13, 0, false); q.y = -2.4; yield* g.swim([[sx + 0.4, sz + 0.5]], 9, -1.2); g.cue({ k: 'gulp', x: sx, z: sz }); g.away('slipper'); q.red = true;
    g.cam({ mode: 'fix', on: 'world', pos: [sx + 16, 15, sz - 10], at: [-62, 0, -142], fov: 50 }, 2.2); const swim = g.also(function* (): Play { yield* g.swim([[-14, -160], [-46, -148], [-84, -140], [-112, -136], [-136, -134]], 24); yield* g.over_(0.8, (k) => { q.glow = 1 - k; }); q.on = false; }()); yield* g.until(() => q.x < -117 || !q.on, 9); void swim;
    yield* g.wait(0.5); g.cue({ k: 'title' }); yield* g.over_(0.7, (k) => { S.title = k; }); yield* g.wait(3); yield* g.dark(0.7); S.title = 0; g.away('rod'); g.gone('nico', 'hero');
  },
};

// ───── 十二年后 ─────
/** 守夜那一段：人钉在礁尖上，没有船 */
function teen(g: Game, hour: number) { const S = g.show, [x, y, z] = tip(g); Object.assign(S, { age: 'teen', hull: 'none', hour, music: 'silence', hud: true }); Object.assign(S.hands, { stick: 'off', key: true, any: true }); Object.assign(S.faces, { on: true, lang: 'yao' }); g.sea.stand = { x, y, z }; g.sea.put(x, z, PI); g.sea.fit(g.save.gear); g.put('tacklebox', { on: 'world', x: x + 1.5, y: g.high(x + 1.5, z - 1.2, 1.3), z: z - 1.2, yaw: 0.5, k: 1, n: 1 }); }
/** 大黑影绕的那一圈：它追着小银鱼，在礁尖跟前兜 */
const RING: [number, number][] = [[18, -166], [6, -153], [-14, -152], [-30, -162], [-26, -173], [-4, -171]];
function* chase(g: Game, rig: FishState, v = 9): Play { let d = 0; const q = g.show.silver; for (;;) { if (g.sea.puppet !== rig) return; d += v * g.dt; const p = along(RING, d), t = along(RING, d - 17), w = Math.sin(g.t * 3) * 0.9; q.x = p.x + Math.cos(p.yaw) * w; q.z = p.z - Math.sin(p.yaw) * w; q.yaw = p.yaw; q.v = v; q.y = -1.3; rig.x = t.x; rig.z = t.z; rig.yaw = t.yaw; rig.y = -2.2; rig.vx = -Math.sin(t.yaw) * v; rig.vz = -Math.cos(t.yaw) * v; yield; } }
const rigAt = (g: Game, x: number, z: number) => g.sea.s.fish.find((f) => f.sp === 'rig') ?? g.sea.add('rig', x, z, { len: 3 });
/** 音箱跟着这样东西走：远了只听得见鼓 */
function* boom(g: Game, at: () => { x: number; z: number } | null): Play { for (;;) { const p = at(); if (!p) { g.show.boom = null; g.show.boomAt = null; return; } g.show.boom = g.dist(p.x, p.z); g.show.boomAt = [p.x, 0, p.z]; yield; } }

const b205: Beat = {
  id: '2:05', name: '同一片礁石，长大的你', kind: '写死', why: '鞋还在它那儿，这口气憋了十二年',
  set(g) { teen(g, 4.9); },
  *run(g) {
    const S = g.show, s = g.sea; teen(g, 4.9); g.away('slipper', 'rod'); S.silver.on = false; S.boil.k = 0; S.hands.key = false; const [x, y, z] = tip(g), bx = g.put('tacklebox'); g.who('hero', { on: 'world', x, y, z, yaw: face(-0.2, 1), act: 'watch' });
    g.cam({ mode: 'fix', on: 'world', pos: [bx.x + 0.5, bx.y + 1.15, bx.z + 2.5], at: [bx.x - 0.35, bx.y + 0.4, bx.z], fov: 46 }, 0); yield* g.light(0.7); yield* g.wait(2.1); g.cam({ mode: 'sea' }, 1.3); yield* g.wait(0.9); g.gone('hero'); S.hands.key = true; s.aimAt = { x: -6, z: -160 }; const d = g.also(demo(g, 0.9)); yield* g.cast(); g.drop(d); g.hush(); s.aimAt = null;
    yield* g.wait(1.6); g.face('yao'); yield* g.tell('姐怕我再把船弄翻，死活不借！行，我就坐这儿等！');
  },
};
const b217: Beat = {
  id: '2:17', name: '它来了！还有个大家伙在追它', kind: '写死', why: '守了一宿，水底下总算有动静了',
  set(g) { teen(g, 4.95); },
  *run(g) {
    const S = g.show, s = g.sea; s.calm(); S.hands.key = true; g.gone('hero'); const q = g.silver(44, -172, PI / 2), rig = rigAt(g, 62, -176); s.puppet = rig; rig.show = 0; S.music = 'sail'; g.also(boom(g, () => s.s.fish.includes(rig) ? rig : S.props.skiff ?? null)); g.face('jing');
    { let d = 0; while (d < 26) { d += 12 * g.dt; q.x = 44 - d; q.z = -172 + 6 * (d / 26); q.yaw = PI / 2; q.v = 12; rig.x = q.x + 19; rig.z = q.z - 1; rig.yaw = PI / 2; rig.y = -2.2; rig.vx = -12; rig.vz = 0; yield; } } // 一点红飞快划过去，隔开老远一个大黑影
    const p = g.also(chase(g, rig)); s.aimAt = q; const d = g.also(demo(g, 0.8)); yield* g.cast(); g.drop(d); g.hush(); s.aimAt = null; // 它一闪，钩子挂上的是追它的那个
    const bait = s.s.bait; g.also(g.over_(0.6, (k) => { q.glow = 1 - 0.6 * k; })); g.drop(p); { const x = rig.x, z = rig.z, y = rig.yaw; yield* g.over_(0.45, (k) => { rig.x = lerp(x, bait.x, k); rig.z = lerp(z, bait.z, k); rig.yaw = y + Math.atan2(Math.sin(face(bait.x - x, bait.z - z) - y), Math.cos(face(bait.x - x, bait.z - z) - y)) * k; }); }
    s.puppet = null; on(g, rig); g.cue({ k: 'splash', x: rig.x, z: rig.z, size: 1.4 }); g.also(function* (): Play { yield* g.swim([[q.x - 30, q.z + 24], [-70, -110]], 17); q.on = false; }()); g.face('yao'); g.thumb('down'); yield* g.until(() => g.hands.reel); g.hush();
    while (!s.s.tug.gold) { yield; g.thumb(s.s.tug.red ? 'up' : g.idle > 3 ? 'down' : ''); }
  },
};
const LAND = SPOT.beach;
const b242: Beat = {
  id: '2:42', name: '一提，是条船', kind: '写死', why: '你把它拽到了礁石跟前，整根线又发金光了，跟小时候那回一样',
  set(g) { teen(g, 5.05); const r = rigAt(g, 0, -176); on(g, r, 0.97); g.show.music = 'sail'; g.also(boom(g, () => g.sea.s.fish.includes(r) ? r : g.show.props.skiff ?? null)); },
  *run(g) {
    const S = g.show, s = g.sea, rig = g.hooked!; s.send(rig.x + 4, rig.z + 26, 0, { top: 1.5, half: 14, run: 34, speed: 8 }); g.also(g.drift(5.5, 5)); const tap = g.also(function* (): Play { yield* g.wait(2.2); for (;;) { g.thumb('down'); yield* g.wait(0.22); g.thumb('up'); yield* g.wait(0.9); } }());
    yield* g.until(() => g.saw('hoist')); g.drop(tap); g.hush(); S.hands.key = false; const y = g.high(LAND.x, LAND.z, 0), from = { x: rig.x, z: rig.z, yaw: rig.yaw }, k0 = g.put('skiff', { on: 'world', x: from.x, y: -1.6, z: from.z, yaw: from.yaw, pitch: 0.5, roll: 0, s: 1, float: false }); rig.show = 0; s.puppet = rig; g.face('jing');
    g.who('dongci', { on: 'skiff', x: -0.2, y: 0.42, z: 1.86, yaw: 0, act: 'steer' }); g.cue({ k: 'splash', x: from.x, z: from.z, size: 3 }); const dy = Math.atan2(Math.sin(LAND.yaw - from.yaw), Math.cos(LAND.yaw - from.yaw));
    yield* g.over_(1.9, (k, r) => { k0.x = lerp(from.x, LAND.x, k); k0.z = lerp(from.z, LAND.z, k); k0.y = lerp(-1.6, Math.max(0.1, y), k) + 9 * 4 * k * (1 - k); k0.yaw = from.yaw + dy * k; k0.pitch = lerp(0.9, 0.16, k) - 0.5 * Math.sin(r * PI); k0.roll = 0.35 * Math.sin(r * PI * 2) * (1 - r); rig.x = k0.x; rig.y = k0.y + 0.6; rig.z = k0.z; rig.mood = 'flip'; }, (k) => k);
    s.remove(rig); s.s.held = null; s.calm(); g.cue({ k: 'bang', x: LAND.x, z: LAND.z, v: 1 }); g.cue({ k: 'quake', v: 1 }); g.cue({ k: 'splash', x: LAND.x + 1.5, z: LAND.z + 1.5, size: 2 }); S.boom = null; yield* g.over_(0.5, (k) => { k0.pitch = 0.16 + 0.1 * Math.sin(k * 9) * (1 - k); }); yield* g.wait(0.5); if (!g.has('毛')) g.own('毛'); // 细线提完一条船，起毛了
  },
};
/** 动次的船搁在礁石边上 */
function beached(g: Game) { const y = g.high(LAND.x, LAND.z, 0); g.put('skiff', { on: 'world', x: LAND.x, y: Math.max(0.1, y), z: LAND.z, yaw: LAND.yaw, pitch: 0.16, roll: 0, s: 1, float: false }); g.who('dongci', { on: 'skiff', x: -0.2, y: 0.42, z: 1.86, yaw: 0, act: 'eat', hold: 'fry' }); g.show.music = 'sail'; }
const b252: Beat = {
  id: '2:52', name: '船上坐着一只海獭', kind: '剧情', why: '太阳冒头了，你总算看清是谁在开船',
  set(g) { teen(g, 5.6); beached(g); },
  *run(g) {
    const S = g.show; beached(g); S.hands.key = false; S.hud = false; S.silver.on = false; const [x, y, z] = tip(g); g.who('hero', { on: 'world', x, y, z, yaw: face(LAND.x - x, LAND.z - z), act: 'look' }).look = [LAND.x + 1.4, 1.2, LAND.z + 1.2]; S.boom = 6; S.boomAt = [LAND.x, 1, LAND.z];
    g.cam({ mode: 'fix', on: 'world', pos: [7, 3.4, -172.6], at: [-1, 1.1, -184.5], fov: 50 }, 1.3); g.also(g.drift(6.15, 3)); yield* g.wait(2.3); g.face('le'); yield* g.tell('动次打次……那就叫你动次！'); yield* g.wait(0.4);
  },
};
const b302: Beat = {
  id: '3:02', name: '抢了你的鞋，又抢他的早饭', kind: '剧情', why: '小银鱼还惦记着他爪子里那条小鱼，又摸回来了',
  set(g) { teen(g, 6.15); beached(g); const [x, y, z] = tip(g); g.who('hero', { on: 'world', x, y, z, yaw: face(LAND.x - x, LAND.z - z), act: 'look' }); g.show.boom = 6; },
  *run(g) {
    const S = g.show; S.hands.key = false; S.hud = false; g.cam({ mode: 'fix', on: 'world', pos: [10.5, 3, -174], at: [2.5, 0.5, -182], fov: 50 }, 0.9); const d = g.who('dongci', { act: 'dip' }); const wet = g.spot('skiff', 0.1, -0.5, 3.1); yield* g.wait(0.7);
    const q = g.silver(24, -166, face(-20, -14)); q.glow = 1; yield* g.swim([[wet[0] + 0.6, wet[2] + 0.4]], 15, -0.9); g.cue({ k: 'gulp', x: wet[0], z: wet[2] }); d.hold = ''; yield* g.swim([[wet[0] - 5, wet[2] + 7]], 13, -1); const off = g.also(function* (): Play { yield* g.swim([[-10, -166], [-20, -156], [-30, -150]], 9); q.v = 0; }()); void off;
    g.act('dongci', 'empty'); g.face('yao'); g.who('hero').look = [-12, 0, -168]; yield* g.tell('又来抢！怪不得你追得那么凶！'); const h = g.who('hero'); h.look = g.spot('skiff', 0, 1, 1.8); d.look = [h.x, h.y + 1.2, h.z]; yield* g.wait(0.6); g.act('dongci', 'scoot'); yield* g.wait(1.1);
  },
};

// ───── 搭上伙 ─────
/** 两个人一条船：左手出来了 */
export function pair(g: Game, hour: number) { const S = g.show; Object.assign(S, { age: 'teen', hull: 'skiff', hour, music: 'sail', boom: null, boomAt: null, hud: true }); Object.assign(S.hands, { stick: 'on', key: true, any: false, bigKey: !!g.save.gear.reel, wide: !!g.save.gear.motor }); S.faces.on = true; g.sea.stand = null; g.sea.helm = true; g.who('dongci', { on: 'me', x: -0.2, y: 0.42, z: 1.86, yaw: 0, act: 'steer', hold: '', look: null }); g.put('slipper', { on: 'me', x: 0, y: 0.98, z: -2.35, yaw: 0, float: false }); }
/** 它一边逃一边等你：隔得远就慢下来，追得紧就快 */
const tease = (g: Game, near = 11, far = 30, lo = 3, hi = 17) => () => { const q = g.show.silver, d = g.dist(q.x, q.z); return lerp(hi, lo, clamp((d - near) / (far - near))); };
const b312: Beat = {
  id: '3:12', name: '跳上船，下水！', kind: '带着走', why: '要追它，船和竿缺一样都不行。动次把船头让给你了',
  set(g) { teen(g, 6.3); beached(g); g.act('dongci', 'steer'); const [x, y, z] = tip(g); g.who('hero', { on: 'world', x, y, z, yaw: face(LAND.x - x, LAND.z - z), act: 'look' }); g.silver(-30, -150, 0); },
  *run(g) {
    const S = g.show, s = g.sea, b = g.boat; S.hud = false; S.hands.key = false; g.gone('hero'); const h = g.who('hero', { on: 'world', x: TIP.x, y: tip(g)[1], z: TIP.z, yaw: face(LAND.x - TIP.x, LAND.z - TIP.z), act: 'hop' }), to = g.spot('skiff', 0, 0.45, -0.8); g.also(function* (): Play { yield* g.wait(0.3); g.away('tacklebox'); }()); g.act('dongci', 'steer'); g.who('dongci').hold = '';
    yield* g.leap('hero', [to[0], to[1], to[2]], LAND.yaw, 0.7, 1.3); void h; const k0 = { ...g.put('skiff') }; g.away('skiff'); g.gone('hero'); pair(g, 6.35); S.hud = false; s.put(LAND.x, LAND.z, LAND.yaw); S.toss.y = k0.y; S.toss.pitch = k0.pitch; g.cue({ k: 'pop', what: 'slipper' }); yield* g.wait(0.35);
    s.send(LAND.x + 6, LAND.z + 24, 0.2, { top: 1.3, half: 16, run: 30, speed: 9 }); g.cam({ mode: 'sea' }, 1.5); yield* g.wait(1.5); g.also(g.over_(0.9, (k) => { S.toss.y = k0.y * (1 - k) + 0.25 * Math.sin(k * PI); S.toss.pitch = k0.pitch * (1 - k); })); s.haul = { vx: 2.6, vz: 4.2, k: 1.6 }; yield* g.wait(0.8); s.haul = null;
    S.hud = true; S.hands.key = false; S.hands.stick = 'on'; const x0 = b.x, z0 = b.z, q = S.silver; q.on = true; g.also(g.drift(8, 14)); g.also(g.swim([[-20, -158]], 4)); g.want = { x: -18, z: -160, r: 6 };
    const d = g.also(function* (): Play { const way: [number, number][] = [[0, 1], [0.8, 0.5], [-0.8, 0.5]]; for (let i = 0; ; i++) { yield* g.until(() => Math.hypot(g.hands.x, g.hands.y) < 0.2 && g.idle > (i ? 2.5 : 0)); const [x, y] = way[i % 3]!; g.lead(x, y); yield* g.until(() => Math.hypot(g.hands.x, g.hands.y) > 0.3, 1.6); g.show.teach.stick = null; yield; } }());
    yield* g.until(() => Math.hypot(b.x - x0, b.z - z0) > 15); g.drop(d); g.hush();
  },
};
const WEAVE: [number, number][] = [[-20, -149], [-31, -140], [-44, -124], [-50, -112], [-52, -99], [-53, -86], [-50, -74], [-61, -68], [-70, -77], [-67, -87], [-66, -100], [-57, -118], [-40, -119]];
const b330: Beat = {
  id: '3:30', name: '钻礁柱', kind: '带着走', why: '小银鱼想甩掉你们，钻进了礁柱堆',
  set(g) { pair(g, 8); g.sea.put(-4, -166, 2.2); g.silver(-20, -156, 0.8); },
  *run(g) {
    const S = g.show, q = S.silver; S.hud = true; S.hands.key = false; g.also(g.drift(8.6, 20)); shoal(g); g.also(function* (): Play { for (;;) { const a = q.yaw; g.want = { x: q.x + Math.sin(a) * 5, z: q.z + Math.cos(a) * 5, r: 4 }; yield; } }());
    const d = g.also(g.nag(3.5, () => { const k = face(q.x - g.boat.x, q.z - g.boat.z); g.also(function* (): Play { g.lead(Math.sin(k), Math.cos(k)); yield* g.until(() => Math.hypot(g.hands.x, g.hands.y) > 0.3, 1.5); g.show.teach.stick = null; }()); })); // 愣住了，拇指朝它那边推一下
    yield* g.swim(WEAVE, tease(g, 10, 26, 0, 13)); g.drop(d); g.hush();
  },
};
const SHOAL = { x: 24, z: -116 };
/** 湾中那一大片沙丁 */
const shoal = (g: Game, n = 60) => { const s = g.sea; if (!s.s.schools.some((q) => q.id === 0)) { s.shoal(0, SHOAL.x, SHOAL.z, n); s.pen = { ...SHOAL, r: 11 }; g.put('fishboat', { on: 'world', x: SPOT.buyNear.x, y: 0, z: SPOT.buyNear.z, yaw: SPOT.buyNear.yaw, float: true }); g.who('boss', { on: 'fishboat', x: 0, y: 0.6, z: 0.4, yaw: PI / 2, act: 'sleep' }); } return s.s.schools.find((q) => q.id === 0)!; };
const b400: Beat = {
  id: '4:00', name: '冲过沙丁群', kind: '带着走', why: '礁柱没拦住你们，它又从水底下溜进一大片沙丁里',
  set(g) { pair(g, 8.8); g.sea.put(-50, -119, -1.5); g.silver(-38, -119, -1.5); },
  *run(g) {
    const S = g.show, s = g.sea, q = S.silver, c = shoal(g); S.hud = true; S.hands.key = false; g.also(g.drift(9.6, 16)); let got = 0, dashed = 0;
    g.also(function* (): Play { for (;;) { const a = face(c.cx - g.boat.x, c.cz - g.boat.z), near = Math.hypot(c.cx - g.boat.x, c.cz - g.boat.z); g.want = { x: c.cx - Math.sin(a) * 14, z: c.cz - Math.cos(a) * 14, r: 2, dash: near < 46 }; yield; } }());
    const t = g.also(function* (): Play { for (;;) { const a = face(c.cx - g.boat.x, c.cz - g.boat.z); if (!g.hands.dash) g.lead(Math.sin(a), Math.cos(a), true); else S.teach.stick = null; yield* g.until(() => g.hands.dash, 1.7); S.teach.stick = null; yield* g.until(() => !g.hands.dash, 1.4); } }());
    // 它就在鱼群最前头，贴着那一片，眼看要溜
    const lead = g.also(function* (): Play { for (;;) { const a = face(c.cx - g.boat.x, c.cz - g.boat.z); yield* g.swim([[c.cx - Math.sin(a) * 9 + 3 * Math.sin(g.t), c.cz - Math.cos(a) * 9]], tease(g, 12, 40, 4, 16)); yield; } }());
    while (got < 6) { yield; for (const e of s.ev) if (e.k === 'scoop') got += e.n; } // 擦了个边：前头的又聚成一团，再冲
    g.drop(t); g.drop(lead); s.gush = false; S.teach.stick = null; g.face('le'); g.put('icebox', { on: 'me', x: 0.34, y: 0.42, z: 0.5, k: 0, n: 1 }); g.also(g.over_(0.7, (k) => { g.put('icebox').k = k; })); if (!g.holds('sard')) g.load('sard', 1); // 不管冲得多歪，冰桶一定是满满一桶
    yield* g.wait(0.8);
  },
};
/** 船头前面那点红，旁边几条慌慌张张的沙丁 */
function bow(g: Game) { const a = g.ahead(13); return g.silver(a.x, a.z, g.boat.yaw); }
const b430: Beat = {
  id: '4:30', name: '够得着了，甩！', kind: '写死', why: '冲过鱼群，它就在跟前',
  set(g) { pair(g, 9.6); g.sea.put(30, -116, -1.57); shoal(g, 30); if (!g.holds('sard')) g.load('sard', 1); g.put('icebox', { on: 'me', x: 0.34, y: 0.42, z: 0.5, k: 1, n: 1 }); bow(g); },
  *run(g) {
    const S = g.show, s = g.sea, q = S.silver, b = g.boat; if (!q.on) bow(g); S.hud = true; S.hands.key = true; g.face('xiao'); g.want = null;
    const run = g.also(function* (): Play { let w = 0; for (;;) { w += g.dt; const a = b.yaw + 0.25 * Math.sin(w * 0.8), r = 15, x = b.x - Math.sin(a) * r, z = b.z - Math.cos(a) * r, d = Math.hypot(x - q.x, z - q.z); yield* (function* () { const p = g.swim([[x, z]], clamp(d * 1.6, 3, 20)); p.next(); yield; })(); } }());
    s.aimAt = q; const d = g.also(demo(g, 0.7)); yield* g.cast(); g.drop(d); g.drop(run); g.hush(); s.aimAt = null;
    // 它往一条沙丁身后一躲，沙丁替它挨了这一钩
    const t = s.s.bait, f = s.add('sard', t.x + 0.6, t.z + 0.4, { len: 0.32 }); f.show = 1; on(g, f); g.cue({ k: 'splash', x: t.x, z: t.z, size: 0.5 }); const a = q.yaw; g.also(function* (): Play { yield* g.swim([[q.x - Math.sin(a + 1.2) * 16, q.z - Math.cos(a + 1.2) * 16], [q.x - Math.sin(a + 0.6) * 60, q.z - Math.cos(a + 0.6) * 60]], 19); yield* g.over_(0.6, (k) => { q.glow = 1 - k; }); q.on = false; }()); g.face('yao'); yield* g.wait(1.1);
  },
};
const b442: Beat = {
  id: '4:42', name: '鱼让鱼抢了', kind: '写死', why: '沙丁在钩上扑腾，把大家伙招来了',
  set(g) { pair(g, 9.7); g.sea.put(34, -116, -1.57); shoal(g, 30); if (!g.holds('sard')) g.load('sard', 1); g.put('icebox', { on: 'me', x: 0.34, y: 0.42, z: 0.5, k: 1, n: 1 }); const a = g.ahead(13); on(g, g.sea.add('sard', a.x, a.z, { len: 0.32 })); },
  *run(g) {
    const s = g.sea, S = g.show, h = g.hooked!; s.fast = h; let side = 1; { const a = g.ahead(22, 1.1); if (g.world.depth(a.x, a.z) < 3) side = -1; } const a = g.ahead(26, 1.1 * side), f = s.add('mahi', a.x, a.z, { len: 2 }); s.puppet = f; f.show = 0;
    yield* g.wait(0.5); g.face('jing'); for (let t = 0, v = 9; ; t += g.dt) { const dx = h.x - f.x, dz = h.z - f.z, d = Math.hypot(dx, dz), y = face(dx, dz); v = Math.min(22, v + 9 * g.dt); f.yaw = y; f.y = -1.6 + 1.2 * clamp(1 - d / 8); f.vx = -Math.sin(y) * v; f.vz = -Math.cos(y) * v; f.x += f.vx * g.dt; f.z += f.vz * g.dt; if (d < 1.2 || t > 5) break; yield; } // 一条两米的大鲯鳅斜着杀过来，一口叼住钩上的沙丁
    g.cue({ k: 'splash', x: f.x, z: f.z, size: 2 }); s.puppet = null; s.fast = null; s.remove(h); s.hook(f); g.sea.ev.push({ k: 'steal', kind: 'sardine', by: 'mahi' } as never);
    s.fast = f; const o = { base: 0.62, fray: 0.3 }; let work = 0, away = 9; g.also(function* (): Play { for (;;) { const r = g.hands.reel; s.mock = { heat: clamp((s.mock?.heat ?? 1) + ((r ? 1.15 : 0.9) - (s.mock?.heat ?? 1)) * (1 - Math.exp(-5 * g.dt)), 0, 1.2), red: true, fray: o.fray }; f.t = Math.min(f.t, 0.5); f.tired = Math.min(f.tired, 0.3); yield; } }()); // 松了手，线还是红的
    while (work < 7.5) { yield; away = g.hands.reel ? 0 : away + g.rdt; if (away < 1.6) work += g.rdt; o.fray = lerp(0.3, 0.98, work / 7.5); S.shake = 0.25 * (work / 7.5); g.thumb(g.idle > 2.5 ? 'down' : g.hands.reel && g.t < 3 ? 'up' : ''); }
    S.shake = 0;
  },
};
const b502: Beat = {
  id: '5:02', name: '啪，线断了', kind: '剧情', why: '这根细线，提完那条船就起毛了，撑不住它',
  set(g) { pair(g, 9.8); g.sea.put(34, -116, -1.57); shoal(g, 30); if (!g.holds('sard')) g.load('sard', 1); g.put('icebox', { on: 'me', x: 0.34, y: 0.42, z: 0.5, k: 1, n: 1 }); const a = g.ahead(13); on(g, g.sea.add('mahi', a.x, a.z, { len: 2 })); },
  *run(g) {
    const s = g.sea, f = g.hooked!; g.hush(); s.mock = null; s.cut(); f.bob = true; g.own('断'); g.show.hands.key = false; g.face('jing'); g.cue({ k: 'quake', v: 0.5 }); g.also(function* (): Play { const a = f.yaw; for (let t = 0; t < 4; t += g.dt) { s.mindOf(f).home = { x: f.x - Math.sin(a) * 40, z: f.z - Math.cos(a) * 40 }; yield; } s.remove(f); }());
    yield* g.wait(0.8); g.face('yao'); yield* g.tell('我的漂！');
  },
};
void REEF;
export const PART1: Beat[] = [b000, b014, b032, b102, b112, b128, b150, b205, b217, b242, b252, b302, b312, b330, b400, b430, b442, b502];
