// 5:10 到 12:25：一桶沙丁换一卷粗线；随便钓到天黑；上街卖鱼，换上金线轮；第二天一早，那道浪翻不过去；金枪鱼。
import { clamp, lerp } from '../../src/core/math';
import { PILLAR, SPOT, TIP, inBay } from '../chart';
import { ON } from '../things/spots';
import { free, market, marks, seller, stockBay } from './free';
import { COST, face, type Game } from './game';
import { pair } from './part1';
import { brim, dock, pan, sell, shelf, shop, side, steer, undock, upgrade, weigh } from './trade';
import type { Beat, Play, V3 } from './types';

const PI = Math.PI, NEAR = SPOT.buyNear;
/** 两个人一条船，左上角两张脸，右上角罐子 */
export function crew(g: Game, hour: number) { pair(g, hour); g.show.purse.on = true; }
export const at = (g: Game, x: number, z: number, yaw = PI) => g.sea.put(x, z, yaw);
/** 已经靠在收鱼船边上（直接跳进来的时候） */
function berthed(g: Game, where: { x: number; z: number; yaw: number }) { shop(g, where); const [x, , z] = g.spot('fishboat', 4.3, 0, 1.2); at(g, x, z, where.yaw + 0.9); g.show.hud = false; g.show.hands.key = false; side(g, 0); }

const b510: Beat = {
  id: '5:10', name: '拿沙丁换钱', kind: '带着走', why: '没线就钓不了鱼。买线要钱，冰桶里正好有满满一桶沙丁',
  set(g) { crew(g, 11.5); shop(g, NEAR); brim(g); at(g, 32, -112, 1.2); },
  *run(g) {
    const S = g.show; crew(g, Math.max(11, S.hour)); brim(g); S.hands.key = false; S.purse.on = true; g.also(g.drift(12, 12)); g.face('xiao'); shop(g, NEAR); yield* steer(g); yield* dock(g); S.hour = 12; g.trading = true; yield* g.wait(0.2);
    const cash = [10, 15, 25], rest = () => g.save.n.pail ?? 0; for (let i = rest(); i < 3; i++) { S.props.icebox!.k = 1 - (i + 1) / 3; const from = g.spot('me', 0.34, 1.0, 0.5), t = (['crate1', 'crate2', 'crate3'] as const)[i]!; yield* weigh(g, t, from, pan(g), cash[i]!, i + 1, { show: i === 0 }); g.save.n.pail = i + 1; g.unload('sard', 1 / 3); g.onSave(g.save); }
    g.unload('sard', 9); g.trading = false; g.face('le'); yield* g.wait(0.4);
  },
};
const b530: Beat = {
  id: '5:30', name: '升级：粗线', kind: '带着走', why: '罐子里五十，粗线四十，买得起',
  set(g) { crew(g, 12); if (g.coins < COST.line) g.save.coins = 50; berthed(g, NEAR); },
  *run(g) { const S = g.show; S.purse.on = true; if (!g.save.gear.line) { shelf(g); yield* g.wait(0.7); yield* upgrade(g, 'line'); g.also(function* (): Play { const p = g.spot('rack', -0.57, 1, -0.9); g.put('bobber', { on: 'world', x: p[0], y: p[1], z: p[2], s: 1.2 }); g.cue({ k: 'pop', what: 'bobber' }); yield* g.fly(g.put('bobber'), g.spot('rack', 0, 1.1, -2.4), 0.8, 0.3); g.away('bobber'); }()); } side(g, 0.8); g.act('boss', 'sleep'); yield* g.tell('线粗了，收得还是慢，追不上它。金线轮，晚上上岸来拿！', 'boss'); undock(g); },
};
/** 太阳照着走：到了点先停在快落山那会儿，等他手上忙完、钱也够 */
export function* sun(g: Game, to: number, sec: number): Play { const a = g.show.hour; let t = 0; while (t < sec) { if (!g.trading) t += g.rdt; g.show.hour = lerp(a, to, clamp(t / sec)); yield; } }
const AFTERNOON = 132;
const b550: Beat = {
  id: '5:50', name: '头一个下午，随你钓', kind: '自由钓', why: '线换好了，金线轮还差一百一',
  set(g) { crew(g, 12.3); g.save.gear.line = 1; g.sea.fit({ line: 1 }); shop(g, NEAR); const [x, , z] = g.spot('fishboat', 4.3, 0, 1.2); at(g, x, z, NEAR.yaw + 0.9); },
  *run(g) {
    const S = g.show, s = g.sea, full = () => g.coins + g.worth() >= COST.reel; crew(g, Math.max(12.3, S.hour)); S.hud = true; S.hands.key = true; S.purse.goal = { what: 'reel', price: COST.reel }; stockBay(g); g.as('marks', marks(g)); g.as('market', market(g)); g.as('sun', sun(g, 17.3, AFTERNOON)); g.as('seller', seller(g, () => g.worth() >= 140)); g.face('xiao');
    // 抢了漂的那条就在附近转，老远看得见
    g.as('漂', function* (): Play { while (!g.has('漂')) { if (!s.s.fish.some((f) => f.bob && f.mood !== 'gone')) { for (const o of [0, 0.7, -0.7, 1.5, -1.5, 2.4]) { const p = g.ahead(38, o); if (g.world.depth(p.x, p.z) < 6 || !inBay(p.x, p.z)) continue; const f = s.add('mahi', p.x, p.z, { len: 2 }); f.bob = true; break; } } yield; } g.face('le'); }());
    let t = 0; for (;;) { yield; if (!g.trading) t += g.rdt; if (t > AFTERNOON && full() && free(g)) break; } s.calm();
    for (const k of ['seller', 'market', 'marks', 'sun', '漂']) g.end(k); S.mark = S.ring = null; g.want = null;
  },
};

/** 做到哪儿算哪儿，戏完了接着在湾里随便钓：天停在半下午，收鱼船就在边上，卖多少都行 */
export function* linger(g: Game): Play {
  const S = g.show; yield* g.dark(0.4); for (const w of Object.keys(S.actors) as (keyof typeof S.actors)[]) g.gone(w); for (const t of Object.keys(S.props) as (keyof typeof S.props)[]) g.away(t); g.still = false; g.slow = 1; g.sea.calm(); crew(g, 15); shop(g, NEAR); at(g, 20, -104, PI); g.cam({ mode: 'sea' }, 0); S.hud = true; S.hands.stick = 'on'; S.hands.key = true; S.hands.any = false; S.faces.on = true; S.music = 'sail'; S.crowd = 0; stockBay(g); g.as('marks', marks(g)); g.as('market', market(g)); yield* g.light(0.5); for (;;) yield;
}
// ───── 天黑，上街 ─────
const DOCK = SPOT.buyDock, LANE: [number, number][] = [[-8, -40], [-22, 10], [-26, 62], [DOCK.x - 1, DOCK.z - 6]];
/** 码头上的人、老爸的筏子、妮可的快船：傍晚和夜里都在那儿 */
export function quay(g: Game) { const r = SPOT.raft; g.put('raft', { on: 'world', x: r.x, y: 0, z: r.z, yaw: r.yaw, float: true }); g.who('gus', { on: 'raft', x: ON.raft.gus[0], y: ON.raft.gus[1], z: ON.raft.gus[2], yaw: PI, act: 'knead' }); if (!g.show.props.speedboat) g.put('speedboat', { on: 'world', x: 7, y: 0, z: 100, yaw: 1.57, float: true }); }
const b810: Beat = {
  id: '8:10', name: '跟着收鱼船进码头', kind: '带着走', why: '太阳落山，今天钓完了，老板也要收摊',
  set(g) { crew(g, 17.3); g.save.gear.line = 1; g.sea.fit({ line: 1 }); shop(g, NEAR); at(g, 14, -96, PI); },
  *run(g) {
    const S = g.show, s = g.sea; s.calm(); s.stock = []; for (const f of [...s.s.fish]) s.remove(f); crew(g, S.hour); S.hands.key = false; S.hud = true; S.music = 'harbor'; quay(g); g.also(g.drift(18.5, 16)); const p = g.put('fishboat'); g.act('boss', 'wake'); g.say('要卖鱼，跟我来！', 'boss');
    // 收鱼船在前头走，落远了它就慢下来等
    const lead = g.also(function* (): Play { let v = 0; for (const [x, z] of LANE) for (;;) { const dx = x - p.x, dz = z - p.z, d = Math.hypot(dx, dz); if (d < 4) break; const far = g.dist(p.x, p.z), go = lerp(17, 1.5, clamp((far - 16) / 26)); v += (go - v) * (1 - Math.exp(-1.5 * g.rdt)); const y = face(dx, dz), e = Math.atan2(Math.sin(y - p.yaw), Math.cos(y - p.yaw)); p.yaw += clamp(e, -0.9 * g.rdt, 0.9 * g.rdt) * clamp(v / 4); p.x -= Math.sin(p.yaw) * v * g.rdt; p.z -= Math.cos(p.yaw) * v * g.rdt; yield; } yield* g.over_(1.6, ((a) => (k: number) => { p.x = lerp(a.x, DOCK.x, k); p.z = lerp(a.z, DOCK.z, k); p.yaw = a.yaw + Math.atan2(Math.sin(DOCK.yaw - a.yaw), Math.cos(DOCK.yaw - a.yaw)) * k; })({ x: p.x, z: p.z, yaw: p.yaw })); }());
    const chase = g.during(function* (): Play { for (;;) { const a = g.spot('fishboat', 3, 0, 9); g.want = { x: a[0], z: a[2], r: 3, dash: g.dist(p.x, p.z) > 40 }; yield; } }()), nag = g.during(g.nag(3, () => { g.also(function* (): Play { g.point(p.x - g.boat.x, p.z - g.boat.z); yield* g.until(() => g.push, 1.6); S.teach.stick = null; }()); }));
    const lost = g.during(g.astray(() => p, () => { const [x, , z] = g.spot('fishboat', 3, 0, 14); return [x, z, p.yaw]; }, 25)); yield* g.until(() => g.boat.z > 48); g.drop(lost); g.cam({ mode: 'fix', on: 'world', pos: [-36, 12.5, 60], at: [0, 2.5, 116], fov: 52 }, 1.6); g.say('好小子！', 'gus'); S.crowd = 0.7; g.drop(chase); g.want = { x: SPOT.berth.x, z: SPOT.berth.z - 5, r: 3 }; yield* g.until(() => g.dist(SPOT.berth.x, SPOT.berth.z) < 15); g.drop(nag); g.hush(); g.want = null; S.hud = false; const b = g.boat, x = b.x, z = b.z;
    yield* g.over_(1.3, (k) => { b.vx = b.vz = b.speed = 0; b.x = lerp(x, SPOT.berth.x, k); b.z = lerp(z, SPOT.berth.z - 1.5, k); }); g.drop(lead); Object.assign(p, { x: DOCK.x, z: DOCK.z, yaw: DOCK.yaw }); S.hour = 18.5;
  },
};
/** 停在泊位上，收鱼船在边上 */
export function tied(g: Game, hour: number) { crew(g, hour); Object.assign(g.save.gear, { line: 1 }); g.sea.fit(g.save.gear); shop(g, DOCK); g.gone('boss'); quay(g); at(g, SPOT.berth.x, SPOT.berth.z - 1.5, SPOT.berth.yaw); g.show.hands.key = false; g.show.hud = false; }
const ROAD = { hero: [3.9, 2.2, 134.6], dong: [2.2, 2.2, 134.2] } as const;
/** 站在街口看街上：船不画，海里停住 */
export function street(g: Game, hour: number, ease: number) {
  const S = g.show, H = ROAD.hero, D = ROAD.dong, [x, y, z] = [SPOT.scale.x, SPOT.scale.y, SPOT.scale.z]; g.still = true; S.hud = false; S.hour = hour; S.crowd = 1; S.music = 'night'; S.boom = null; S.boomAt = null; g.who('hero', { on: 'world', x: H[0], y: H[1], z: H[2], yaw: PI, act: 'look' }); g.who('dongci', { on: 'world', x: D[0], y: D[1], z: D[2], yaw: PI, act: 'idle' });
  g.put('scale', { on: 'world', x, y, z, yaw: 0, k: 0 }); g.cam({ mode: 'fix', on: 'world', pos: [6, 4.1, 127.2], at: [2.2, 3.3, 138], fov: 50 }, ease);
}
const PAN = (): V3 => [SPOT.scale.x, SPOT.scale.y + 0.95, SPOT.scale.z - 0.1];
const b830: Beat = {
  id: '8:30', name: '上岸卖鱼', kind: '带着走', why: '上了岸，秤就在眼前',
  set(g) { tied(g, 18.5); if (g.worth() <= 0) { g.load('mahi'); g.load('sard'); } if (g.coins + g.worth() < COST.reel && !g.save.gear.reel) g.save.coins = COST.reel; },
  *run(g) { const S = g.show; if (g.worth() <= 0) return; street(g, 18.6, 1.5); g.who('boss', { on: 'world', x: SPOT.scale.x + 1.9, y: SPOT.scale.y, z: SPOT.scale.z + 0.3, yaw: PI * 0.9, act: 'sleep' }); g.away('mahi', 'fry', 'icebox'); g.who('hero').look = PAN(); yield* g.wait(1.3); yield* sell(g, PAN, () => [4.6, 2.75, 133.2]); g.face('le'); g.who('hero').act = 'cheer'; yield* g.wait(0.9); void S; },
};
const b843: Beat = {
  id: '8:43', name: '升级：金线轮', kind: '带着走', why: '线换粗了，线轮还是老的，鱼歇够了就跑。这下钱够了',
  set(g) { tied(g, 18.7); if (g.coins < COST.reel && !g.save.gear.reel) g.save.coins = COST.reel; },
  *run(g) { const S = g.show; g.still = true; S.hud = false; S.music = 'harbor'; if (!g.save.gear.reel) { shelf(g, 1.4); g.who('hero', { on: 'world', x: 0, y: -9, z: 90, act: 'look' }); g.say('今晚就卖这一样，大马达明天再来！', 'boss'); yield* upgrade(g, 'reel'); } g.still = false; },
};
const FAT = { x: 5.5, z: 92 };
const b857: Beat = {
  id: '8:57', name: '当场试一竿', kind: '写死', why: '刚换上，试试到底快多少',
  set(g) { tied(g, 18.9); g.save.gear.reel = 1; g.sea.fit(g.save.gear); },
  *run(g) {
    const S = g.show, s = g.sea; g.still = false; S.crowd = 0.3; g.gone('hero', 'boss'); g.away('scale', 'mahi'); crew(g, 18.9); S.music = 'sail'; S.boom = 2; S.hands.stick = 'off'; S.hands.any = true; S.hands.key = true; S.hud = true; s.haul = { vx: 0, vz: 0, k: 3 }; g.cam({ mode: 'sea' }, 1.4); g.face('xiao');
    const f = s.add('fry', FAT.x, FAT.z, { len: 0.72 }); g.also(g.pin(f, FAT.x, FAT.z, 1.4)); s.aimAt = f; const d = g.during(g.nag(2, () => { g.also(function* (): Play { g.thumb('down'); yield* g.wait(0.9); g.thumb('up'); yield* g.wait(0.5); g.thumb(''); }()); })); yield* g.until(() => g.hooked === f); s.aimAt = null; s.fast = f; yield* g.until(() => s.s.tug.gold); yield* g.until(() => g.saw('catch')); g.drop(d); g.hush(); s.s.held = null; s.fast = null;
    // 收得太快，鱼直接糊在动次脸上。他脸没变，伸爪子把音乐关了
    g.cue({ k: 'slap' }); const p = g.put('fry', { on: 'me', x: -0.2, y: 1.28, z: 1.5, yaw: PI / 2, roll: 0.3, s: 1.6, n: 1 }); S.hands.key = false; g.near(g.boat.yaw + 2.5, 7, 2.6, 'me', 0.7, [0, 1, 0.8]); yield* g.wait(0.9); g.also(g.fly(p, [0.35, 0.55, 1.1], 0.4, 0.2, { roll: 1.5 })); yield* g.wait(0.5); g.act('dongci', 'mute'); yield* g.wait(0.45); S.power = false; yield* g.wait(1.2); g.save.n.fat = 1; s.haul = null; g.away('fry');
  },
};
const MINA = SPOT.mina;
/** 米娜摊子跟前 */
function grill(g: Game, ease: number) { street(g, 19.4, ease); g.away('scale'); g.gone('boss'); const S = g.show; S.power = false; S.music = 'grill'; g.who('hero', { on: 'world', x: MINA.x + 1.5, y: MINA.y, z: MINA.z - 2.6, yaw: PI * 0.92, act: 'look' }); g.who('dongci', { on: 'world', x: MINA.x + 2.9, y: MINA.y, z: MINA.z - 2.4, yaw: PI * 0.8, act: 'idle' }); g.who('mina', { on: 'world', x: MINA.x, y: MINA.y, z: MINA.z + 0.6, yaw: 0, act: 'idle' }); g.cam({ mode: 'fix', on: 'world', pos: [MINA.x - 1, 5.2, MINA.z - 7.9] /* 从两把大阳伞当中看进来 */, at: [MINA.x + 0.3, 3.2, MINA.z - 0.4], fov: 50 }, ease); }
const b910: Beat = {
  id: '9:10', name: '一条二十，一串也二十？！', kind: '带着走', why: '音乐都关了，他是真不高兴了，得赔他点好吃的',
  set(g) { tied(g, 19.3); g.save.gear.reel = 1; g.sea.fit(g.save.gear); g.show.power = false; },
  *run(g) {
    const S = g.show, top: V3 = [MINA.x + 0.1, MINA.y + 1.25, MINA.z - 0.5]; grill(g, 1.5); g.who('hero').hold = 'fry'; yield* g.wait(1.2); g.act('mina', 'call'); g.say('我叫米娜！你那条肥的，二十卖我！', 'mina'); yield* g.touch({ id: '肥鱼', kind: 'tap', at: top, r: 150, price: 20, show: true }); g.save.coins += 20; g.cue({ k: 'coins', n: 20, of: 1 }); g.who('hero').hold = ''; g.onSave(g.save);
    g.act('mina', 'serve'); g.put('skewer', { on: 'world', x: top[0], y: top[1] - 0.2, z: top[2], yaw: 0, n: 6, k: 0 }); g.cue({ k: 'sizzle' }); yield* g.over_(1.8, (k) => { S.props.skewer!.k = k; }); S.crowd = 1.6; g.act('mina', 'sell'); for (let n = 5; n >= 1; n--) { S.props.skewer!.n = n; g.cue({ k: 'pop', what: 'skewer' }); yield* g.wait(0.22); } g.face('jing'); g.say('等会儿！一条卖你才二十，你一串就二十？！');
    yield* g.touch({ id: '最后一串', kind: 'tap', at: top, r: 150, price: 20, show: true }); g.save.coins -= 20; g.away('skewer'); g.act('mina', 'give'); g.who('dongci', { act: 'eat', hold: 'skewer' }); yield* g.wait(1.1); S.power = true; S.music = 'night'; g.face('le'); yield* g.wait(1.4); S.crowd = 0.8;
  },
};
const b932: Beat = {
  id: '9:32', name: '老爸不上船，可他指了条路', kind: '带着走', why: '小银鱼上午就跑没影了。收工前，去喊老爸明天一块儿追',
  set(g) { tied(g, 20.6); g.save.gear.reel = 1; g.sea.fit(g.save.gear); },
  *run(g) {
    const S = g.show, s = g.sea, r = SPOT.raft; g.still = false; g.gone('hero', 'mina', 'boss'); g.away('skewer', 'scale'); crew(g, 20.6); S.crowd = 0.15; S.music = 'night'; S.hands.key = false; S.hands.stick = 'on'; S.hud = true; quay(g); g.cam({ mode: 'sea' }, 1.5); const X = r.x - 3.4, Z = r.z - 2.6; s.haul = null;
    g.want = { x: X, z: Z, r: 2 }; S.ring = { x: X, z: Z, r: 4 }; const nag = g.during(g.nag(2.5, () => { g.also(function* (): Play { g.point(X - g.boat.x, Z - g.boat.z); yield* g.until(() => g.push, 1.6); S.teach.stick = null; }()); })); yield* g.until(() => g.dist(X, Z) < 6.5); g.drop(nag); g.hush(); S.ring = null; g.want = null; S.hud = false; g.also(g.halt(3)); g.cam({ mode: 'fix', on: 'world', pos: [r.x - 2, 3.5, r.z - 12.5], at: [r.x - 1.2, 1.1, r.z - 1], fov: 50 }, 1);
    g.who('gus').look = [X, 1.6, Z]; g.face('xiao'); yield* g.tell('爸！那条小银鱼，今天又回来了！上船，帮我逮它！'); yield* g.tell('不去，翻怕了！', 'gus'); g.act('gus', 'point'); g.who('gus').look = [-118, 2, -60]; yield* g.tell('那年一早，它就是钻过那道浪跑的。你去那儿堵它！', 'gus'); yield* g.dark(0.7); yield* g.wait(0.3);
  },
};

// ───── 第二天 ─────
export const GAP = { x: -118, z: -108 };
const b945: Beat = {
  id: '9:45', name: '它钻得过去，你翻不过去', kind: '带着走', why: '老爸说的就是这道浪。你们一早来堵，它真在这儿',
  set(g) { crew(g, 6.6); Object.assign(g.save.gear, { line: 1, reel: 1 }); g.sea.fit(g.save.gear); g.show.fade = 1; },
  *run(g) {
    const S = g.show, s = g.sea; for (const t of ['raft', 'speedboat', 'scale'] as const) g.away(t); g.gone('gus'); crew(g, 6.8); S.crowd = 0; S.music = 'sail'; S.hands.key = false; S.hud = true; shop(g, SPOT.buyPillar); s.calm(); at(g, -86, GAP.z, PI / 2); S.ring = null; g.cam({ mode: 'sea' }, 0); g.also(g.drift(8.6, 30)); const q = g.silver(-99, GAP.z + 4, PI / 2); yield* g.light(0.7);
    g.also(function* (): Play { yield* g.swim([[-108, GAP.z + 1], [-118, GAP.z - 1], [-132, GAP.z - 4], [-150, GAP.z - 12]], 11, -1.1); yield* g.over_(0.6, (k) => { q.glow = 1 - k; }); q.on = false; }()); yield* g.wait(0.8); g.face('jing'); const n = s.stall; g.want = { x: -140, z: GAP.z, r: 2, dash: true }; const nag = g.during(g.nag(2, () => { g.also(function* (): Play { g.point(-1, 0, true); yield* g.until(() => g.hands.dash, 1.6); S.teach.stick = null; }()); }));
    yield* g.until(() => s.stall > n || s.slid > 0); g.cue({ k: 'stallout' }); g.drop(nag); g.hush(); g.want = null; g.face('yao', 'shui'); yield* g.wait(1.6);
  },
};
const b1005: Beat = {
  id: '10:05', name: '姐姐一下就过去了', kind: '剧情', why: '妮可去外头钓鱼，也得翻这道浪',
  set(g) { crew(g, 8.6); Object.assign(g.save.gear, { line: 1, reel: 1 }); g.sea.fit(g.save.gear); shop(g, SPOT.buyPillar); at(g, -106, GAP.z, PI / 2); },
  *run(g) {
    const S = g.show, b = g.boat; S.hands.key = false; S.hands.stick = 'dim'; g.sea.haul = { vx: 2.2, vz: 0, k: 1 }; const z = b.z - 7, p = g.put('speedboat', { on: 'world', x: b.x + 34, y: 0, z, yaw: PI / 2, float: false }); g.who('nico', { on: 'speedboat', x: ON.speedboat.nico[0], y: ON.speedboat.nico[1], z: ON.speedboat.nico[2], yaw: 0, act: 'steer' }); let air = 0, vy = 0, said = false; const v = 23;
    while (p.x > -185) { yield; p.x -= v * g.rdt; const h = 2.7 * Math.exp(-(((p.x + 118) / 5) ** 2)); if (!air && p.x < -117.5) { air = 1; vy = 5.4; g.cue({ k: 'splash', x: p.x, z, size: 1.6 }); } if (air === 1) { vy -= 12 * g.rdt; p.y += vy * g.rdt; p.pitch = clamp(vy * 0.06, -0.3, 0.4); if (p.y < h && vy < 0) { air = 2; g.cue({ k: 'splash', x: p.x, z, size: 2 }); } } else { p.y = h + 0.1; p.pitch += ((air ? 0.05 : 0.08 + h * 0.13) - p.pitch) * (1 - Math.exp(-8 * g.rdt)); } if (!said && p.x < -119) { said = true; g.act('nico', 'wave'); g.say('弟，你那马达太小啦！', 'nico'); } if (p.x < -150) g.sea.haul = null; }
    g.away('speedboat'); g.gone('nico'); g.sea.haul = null; g.face('xiao', 'ping'); S.purse.goal = { what: 'motor', price: COST.motor }; g.cue({ k: 'pop', what: 'goal' }); S.hands.stick = 'on'; yield* g.until(() => !S.line || S.line.t > 2, 3);
  },
};
/** 第二天上午：湾里多了绕着大礁柱转的金枪鱼 */
const MORNING = { x: PILLAR.x, z: PILLAR.z };
export function tunas(g: Game) { stockBay(g, [{ sp: 'tuna', n: 1, len: [1.6, 1.8], on: (x, z) => { const d = Math.hypot(x - MORNING.x, z - MORNING.z); return d > 11 && d < 22 && g.world.depth(x, z) > 5; } }]); }
/** 金枪鱼不乱走，就绕着大礁柱转；头一回咬钩，先让它拖着兜一圈 */
function* circles(g: Game): Play {
  const s = g.sea, S = g.show; let had: unknown = null; for (;;) {
    yield; for (const f of s.s.fish) if (f.sp === 'tuna' && f.mood === 'roam') { const dx = f.x - MORNING.x, dz = f.z - MORNING.z, a = Math.atan2(dz, dx) + 0.5; const r = 14 - clamp(g.t / 240) * 2; s.mindOf(f).home = { x: MORNING.x + Math.cos(a) * r, z: MORNING.z + Math.sin(a) * r }; }
    const h = g.hooked; if (h && h !== had && h.sp === 'tuna' && !g.learnt('circle')) { s.post = { x: MORNING.x, z: MORNING.z, r: 13.5, tow: 10.5, turned: 0, last: null, side: 1, one: 5.6 }; g.learn('circle'); } had = h;
    if (!s.helm) { S.hands.stick = 'dim'; g.face('jing', 'zhua'); g.act('dongci', 'shrug'); } else if (S.hands.stick === 'dim') { S.hands.stick = 'on'; g.face('xiao', 'ping'); g.act('dongci', 'steer'); } if (!h) { s.post = null; s.helm = true; }
  }
}
const b1013: Beat = {
  id: '10:13', name: '大马达，两百', kind: '带着走', why: '你掉头去找收鱼船。钱够的当场就买，不够的，看老板手指头',
  set(g) { crew(g, 8.8); Object.assign(g.save.gear, { line: 1, reel: 1 }); g.sea.fit(g.save.gear); shop(g, SPOT.buyPillar); at(g, -98, GAP.z, -PI / 2); },
  *run(g) { const S = g.show; S.hands.key = false; S.hands.stick = 'on'; S.hud = true; S.purse.goal = { what: 'motor', price: COST.motor }; g.also(g.drift(9.6, 12)); tunas(g); g.as('circles', circles(g)); yield* steer(g); yield* dock(g); if (g.coins + g.worth() >= COST.motor) return; g.act('boss', 'idle'); g.who('boss').look = [PILLAR.x, 1, PILLAR.z]; yield* g.tell('金枪鱼，一条一百八。', 'boss'); yield* g.wait(0.2); g.act('boss', 'sleep'); undock(g); },
  next: (g) => (g.coins + g.worth() >= COST.motor ? '12:25' : '10:23'),
};
const b1023: Beat = {
  id: '10:23', name: '第二天上午，随你钓', kind: '自由钓', why: '老板刚说的，金枪鱼一条就差不多够换马达了',
  set(g) { crew(g, 9.6); Object.assign(g.save.gear, { line: 1, reel: 1 }); g.sea.fit(g.save.gear); shop(g, SPOT.buyPillar); const [x, , z] = g.spot('fishboat', 4.3, 0, 1.2); at(g, x, z, SPOT.buyPillar.yaw + 0.9); g.as('circles', circles(g)); },
  *run(g) {
    const S = g.show, enough = () => g.coins + g.worth() >= COST.motor; crew(g, Math.max(9.6, S.hour)); S.hud = true; S.hands.key = true; S.purse.goal = { what: 'motor', price: COST.motor }; tunas(g); g.as('sun', sun(g, 11.4, 120)); g.as('marks', marks(g)); g.as('market', market(g, enough)); g.as('seller', seller(g, enough));
    yield* g.until(() => g.trading && enough() && !S.spots.length && g.show.cam.mode === 'fix' && g.worth() <= 0); for (const k of ['seller', 'market', 'marks', 'sun', 'circles']) g.end(k); g.trading = false; S.mark = S.ring = null; g.want = null;
  },
};
void TIP;
export const PART2: Beat[] = [b510, b530, b550, b810, b830, b843, b857, b910, b932, b945, b1005, b1013, b1023];
