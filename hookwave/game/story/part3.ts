// 12:25 到 20:00：换上大马达，翻过那道浪；浪尖上拽海鲈；一万二的大船；自己烤的一块卖四十；全放开的下午；会发光的星空鱼；不卖了，自己开。
import { clamp, lerp, wrapPi } from '../../src/core/math';
import type { FishState } from '../api';
import { PILLAR, SECOND, SPOT } from '../chart';
import type { Stock } from '../sea1';
import { ON } from '../things/spots';
import { free, market, marks, seller } from './free';
import { COST, face, type Game } from './game';
import { tease } from './part1';
import { at, crew, quay, street, sun, tied, tunas, GAP } from './part2';
import { dock, pan, sell, shelf, shop, side, steer, undock, upgrade } from './trade';
import type { Beat, Play, V3 } from './types';

const PI = Math.PI, NEAR = SPOT.buyNear, fx = (a: number) => -Math.sin(a), fz = (a: number) => -Math.cos(a);
/** 两道浪当中、离雾还远的那一片：海鲈都在这儿 */
const outer = (x: number, z: number) => x < -134 && x > -470 && z < 330 && z > -300;
/** 第二道浪跟前，那点红钻过去的地方：浪脊上那一点，往里的方向 */
const W2 = SECOND[1]!, IN = { x: fx(W2.yaw), z: fz(W2.yaw) }, CREST = { x: W2.x + IN.z * 165, z: W2.z - IN.x * 165 };
/** 浪尖那一手教过了往后，海里才会滚来能飞的浪 */
const loose = (g: Game) => { g.sea.rookie = false; g.sea.rolling = true; };
const kit = (g: Game, net = false) => { Object.assign(g.save.gear, { line: 1, reel: 1, motor: 1 }); if (net) g.save.gear.net = 1; g.sea.fit(g.save.gear); loose(g); };
/** 出了湾，镜头慢慢朝西南转一点，正前头看得见第二道浪；回湾里再转回来 */
function* gaze(g: Game): Play { let out = g.boat.x < -122; g.veer = out ? -0.62 : 0; for (;;) { const x = g.boat.x; if (out ? x > -108 : x < -130) out = !out; const to = out && !g.still ? -0.62 : 0, d = to - g.veer; g.veer += clamp(d, -0.5 * g.rdt, 0.5 * g.rdt); yield; } }
/** 浪外头养着的：大海鲈为主，大鲯鳅和沙丁也有 */
const DEEP: Stock[] = [{ sp: 'bass', n: 3, len: [1.35, 1.7], on: outer }, { sp: 'mahi', n: 1, len: [1.6, 2.1], on: outer }];
function stockAll(g: Game, home = true) { if (home) { tunas(g); g.sea.stock = [...g.sea.stock, ...DEEP]; } else g.sea.stock = [...DEEP]; const s = g.sea; if (!s.s.schools.some((q) => q.id === 3)) s.shoal(3, -210, 10, 44); }

// ───── 大马达 ─────
const b1225: Beat = {
  id: '12:25', name: '升级：大马达', kind: '带着走', why: '罐子加上船上的鱼，凑够两百了',
  set(g) { crew(g, 11.4); Object.assign(g.save.gear, { line: 1, reel: 1 }); g.sea.fit(g.save.gear); if (g.coins + g.worth() < COST.motor && !g.save.gear.motor) g.save.coins = COST.motor; shop(g, SPOT.buyPillar); const [x, , z] = g.spot('fishboat', 4.3, 0, 1.2); at(g, x, z, SPOT.buyPillar.yaw + 0.9); g.show.hud = false; side(g, 0); },
  *run(g) {
    const S = g.show; crew(g, Math.max(11.2, S.hour)); S.hud = false; S.hands.key = false; if (g.show.cam.mode === 'sea') side(g, 1); if (g.coins < COST.motor && !g.save.gear.motor) yield* sell(g, () => pan(g));
    if (!g.save.gear.motor) { shelf(g); yield* g.wait(0.7); yield* upgrade(g, 'motor'); } g.face('le'); side(g, 0.8); yield* g.wait(0.9); undock(g);
  },
};
const b1245: Beat = {
  id: '12:45', name: '同一道浪，这回翻过去', kind: '带着走', why: '大马达就是为它买的，回去找早上那道浪',
  set(g) { crew(g, 11.6); kit(g); g.sea.rolling = false; shop(g, SPOT.buyPillar); at(g, -58, -120, PI / 2); },
  *run(g) {
    const S = g.show, b = g.boat; crew(g, Math.max(11.5, S.hour)); g.sea.rolling = false; S.hands.key = false; g.face('xiao'); g.also(g.drift(12, 14)); g.as('look', gaze(g)); g.want = { x: -150, z: GAP.z, r: 2, dash: true };
    const nag = g.during(g.nag(2, () => { g.also(function* (): Play { g.point(-150 - b.x, clamp(GAP.z - b.z, -30, 30), true); yield* g.until(() => g.hands.dash, 1.6); S.teach.stick = null; }()); })); const lost = g.during(g.astray(() => ({ x: -150, z: GAP.z }), () => [-96, GAP.z, PI / 2]));
    yield* g.until(() => b.x < -122 && b.air, 400); g.face('le'); g.drop(nag); g.drop(lost); g.hush(); yield* g.until(() => b.x < -126 && !b.air); g.want = null; yield* g.wait(0.5);
  },
};

// ───── 浪外头 ─────
/** 头一回冲上浪尖：海慢下来，一直等他按住，最多等四秒 */
function* crestLesson(g: Game): Play {
  const s = g.sea, S = g.show; while (!g.learnt('soar')) {
    yield; const c = s.s.crest, o = s.s.soar, b = g.boat; if (o?.phase === 'wait') { let t = 0; g.slow = 0.25; while (s.s.soar?.phase === 'wait' && t < 4) { t += g.rdt; if (!g.hands.reel) s.s.soar.t = Math.min(s.s.soar.t, 0.5); g.thumb(t % 1 < 0.35 ? '' : 'down'); yield; } g.slow = 1; g.hush(); if (s.s.soar) g.learn('soar'); continue; }
    if (g.hooked && c && !b.air) { const q = s.s.swells.find((w) => w.id === c.id); if (q) g.point(-fx(q.yaw), -fz(q.yaw), true); } else if (S.teach.stick?.dash && !g.trading) S.teach.stick = null;
  }
  S.teach.stick = null;
}
/** 海鲈头两条：第二条一上船，动次就抱住不撒手，哪儿都不让卖 */
function* hug(g: Game): Play { for (;;) { yield; const f = g.caught(); if (f?.sp !== 'bass') continue; const n = (g.save.n.bass = (g.save.n.bass ?? 0) + 1); if (n !== 2) continue; yield; g.unload('bass', 1); g.load('bass', 1, true); clutch(g); return; } }
const clutch = (g: Game) => { g.who('dongci', { act: 'hug', hold: 'bass' }); };
const hugging = (g: Game) => g.save.hold.some((c) => c.kept);
const b1258: Beat = {
  id: '12:58', name: '浪尖上，拽上天', kind: '自由钓', why: '刚翻过来，跟前就有大家伙，先甩一竿再说',
  set(g) { crew(g, 12); kit(g); shop(g, NEAR); at(g, -150, GAP.z, PI / 2); },
  *run(g) {
    const S = g.show, s = g.sea, b = g.boat, q = S.silver; crew(g, Math.max(12, S.hour)); loose(g); S.hud = true; S.hands.key = true; S.hands.stick = 'on'; shop(g, NEAR); g.as('look', gaze(g)); g.as('marks', marks(g)); g.as('soar', crestLesson(g)); g.as('hug', hug(g)); g.as('market', market(g)); g.also(g.drift(12.8, 90)); if (hugging(g)) clutch(g);
    // 海鲈只在浪外头。转回浪里头钓不着什么，过一会儿有人给他指一指
    stockAll(g, false); const back = g.during(function* (): Play { for (let t = 0; ; ) { yield; const inn = b.x > -128 && free(g); g.want = inn ? { x: -165, z: GAP.z, r: 3, dash: true } : null; t = inn && g.push === null ? t + g.rdt : inn ? t : 0; if (t > 3) { t = 0; g.also(function* (): Play { g.point(-165 - b.x, clamp(GAP.z - b.z, -40, 40), true); yield* g.until(() => g.push, 1.6); S.teach.stick = null; }()); } } }());
    for (const [d, o, l] of [[21, 0.25, 1.65], [30, -0.5, 1.3], [38, 0.7, 1.5]] as const) { const p = g.ahead(d, o); if (g.world.depth(p.x, p.z) > 6 && p.x < -128) { const f = s.add('bass', p.x, p.z, { len: l }); f.appetite = 1; } }
    yield* g.until(() => (g.save.n.bass ?? 0) >= 2 && free(g)); g.drop(back); g.want = null; stockAll(g); yield* g.wait(0.6);
    // 那点红在前头亮起来：你跟，它就往第二道浪那边引；不跟，它就在那儿绕
    g.face('jing'); { const p = g.ahead(34, wrapPi(face(CREST.x - b.x, CREST.z - b.z) - b.yaw)); g.silver(p.x, p.z, face(CREST.x - p.x, CREST.z - p.z)); q.glow = 0; } g.also(g.over_(0.8, (k) => { q.glow = k; }));
    const lead = g.during(function* (): Play { const end = { x: CREST.x + IN.x * 30, z: CREST.z + IN.z * 30 }; yield* g.swim([[end.x, end.z]], tease(g, 20, 52, 1.5, 22)); for (let a = 0; ; a += 0.7) yield* g.swim([[end.x + Math.cos(a) * 6, end.z + Math.sin(a) * 6]], 5); }());
    g.during(function* (): Play { for (;;) { const a = q.yaw; g.want = free(g) ? { x: q.x + Math.sin(a) * 15, z: q.z + Math.cos(a) * 15, r: 3, dash: g.dist(q.x, q.z) > 34 } : null; yield; } }()); yield* g.until(() => g.dist(CREST.x, CREST.z) < 85 && free(g)); g.drop(lead); s.calm();
  },
};
/** 大船翻过去、兜一圈再翻回来。u 是离浪脊多远（正的在外头），v 是沿着浪脊往哪边错开 */
function* bigPass(g: Game): Play {
  const B = ON.bigboat, p = g.put('bigboat', { on: 'world', y: 0, float: false }), R = 15, L1 = 62, L2 = L1 + PI * R, V = 17; g.who('pupil1', { on: 'bigboat', x: B.pupil1[0], y: B.pupil1[1], z: B.pupil1[2], yaw: 0, act: 'sit' }); g.who('pupil2', { on: 'bigboat', x: B.pupil2[0], y: B.pupil2[1], z: B.pupil2[2], yaw: 0, act: 'sit' }); g.who('pupil3', { on: 'bigboat', x: B.pupil3[0], y: B.pupil3[1], z: B.pupil3[2], yaw: 0, act: 'sit' });
  const spot = (d: number): [number, number] => { if (d < 0) return [d, R]; if (d < L1) return [d, R]; if (d < L2) { const a = (d - L1) / R; return [L1 + Math.sin(a) * R, Math.cos(a) * R]; } return [L1 - (d - L2), -R]; }, high = (u: number) => W2.top * Math.exp(-((u / W2.w) ** 2)); let waved = false, wet = false;
  for (let d = -58; d < L2 + L1 + 90; d += V * g.rdt) { const [u, v] = spot(d), [u2, v2] = spot(d + 2), x = (a: number, c: number) => CREST.x - IN.x * a - IN.z * (c + 26), z = (a: number, c: number) => CREST.z - IN.z * a + IN.x * (c + 26); p.x = x(u, v); p.z = z(u, v); p.yaw = face(x(u2, v2) - p.x, z(u2, v2) - p.z); const h = high(u); p.y = h + 0.05 * Math.sin(g.clock * 1.7); p.pitch = Math.atan2(high(u2) - h, 2) * 0.8; if (Math.abs(u) < 2 !== wet) { wet = !wet; if (wet) g.cue({ k: 'splash', x: p.x, z: p.z, size: 2.4 }); }
    if (!waved && d > L2 + 20) { waved = true; for (const w of ['pupil1', 'pupil2', 'pupil3'] as const) g.act(w, 'cheer'); } yield; }
}
const leave = (g: Game) => { g.away('bigboat'); g.gone('pupil1', 'pupil2', 'pupil3'); };
const b1420: Beat = {
  id: '14:20', name: '外头还有更高的一道', kind: '带着走', why: '那点红在前头的水底下亮了起来，钓够了就去追',
  set(g) { crew(g, 12.8); kit(g); shop(g, NEAR); g.save.n.bass = Math.max(2, g.save.n.bass ?? 0); if (!hugging(g)) { g.load('bass', 1, true); if (!g.worth()) g.load('bass', 1); } at(g, CREST.x + IN.x * 80, CREST.z + IN.z * 80, face(-IN.x, -IN.z)); g.silver(CREST.x + IN.x * 32, CREST.z + IN.z * 32, face(-IN.x, -IN.z)); g.veer = -0.62; },
  *run(g) {
    const S = g.show, s = g.sea, b = g.boat, q = S.silver; crew(g, Math.max(12.8, S.hour)); loose(g); clutch(g); S.hands.key = false; s.stock = []; s.rolling = false; g.as('look', gaze(g)); for (const f of [...s.s.fish]) s.mindOf(f).home = { x: f.x + IN.x * 90, z: f.z + IN.z * 90 };
    g.also(function* (): Play { yield* g.swim([[CREST.x + IN.x * 12, CREST.z + IN.z * 12], [CREST.x - IN.x * 30, CREST.z - IN.z * 30]], tease(g, 14, 60, 9, 15), -1.1); yield* g.over_(0.6, (k) => { q.glow = 1 - k; }); q.on = false; }()); g.face('jing'); g.as('大船', bigPass(g));
    const n = s.stall, X = CREST.x - IN.x * 40, Z = CREST.z - IN.z * 40; g.want = { x: X, z: Z, r: 2, dash: true }; const nag = g.during(g.nag(2, () => { g.also(function* (): Play { g.point(X - b.x, Z - b.z, true); yield* g.until(() => g.hands.dash, 1.6); S.teach.stick = null; }()); }));
    yield* g.until(() => s.stall > n || s.slid > 0); g.cue({ k: 'stallout' }); g.drop(nag); g.hush(); g.want = null; g.face('yao', 'shui'); S.purse.goal = { what: 'bigboat', price: COST.bigboat }; yield* g.wait(2.2); g.face('xiao', 'ping'); s.rolling = true; q.on = false;
  },
};

// ───── 一万二 ─────
const b1438: Beat = {
  id: '14:38', name: '大船，一万二', kind: '带着走', why: '收鱼船又漂回了老地方，上头就贴着一张大船的画。去问问价，顺便卖海鲈',
  set(g) { crew(g, 13); kit(g); shop(g, NEAR); if (!hugging(g)) g.load('bass', 1, true); if (!g.worth()) g.load('bass', 1); at(g, -140, 40, face(150, -124)); },
  *run(g) {
    const S = g.show; crew(g, Math.max(12.9, S.hour)); loose(g); clutch(g); for (const k of ['market', 'marks', 'soar']) g.end(k); S.hud = true; S.hands.key = false; g.as('look', gaze(g)); g.also(g.drift(13.2, 30)); g.as('大船走', function* (): Play { yield* g.until(() => !S.props.bigboat || g.dist(S.props.bigboat.x, S.props.bigboat.z) > 150, 60); leave(g); }()); stockAll(g); yield* steer(g); yield* dock(g); S.hands.stick = 'on'; g.sea.stock = [];
    const P = ON.fishboat.paper; g.cam({ mode: 'fix', on: 'world', pos: g.spot('fishboat', P[0] + 4.4, 2.3, P[2] + 1.9), at: g.spot('fishboat', P[0], P[1] + 0.05, P[2] + 0.5), fov: 46 }, 0.9); yield* g.tell('画上那条大船？一万二。', 'boss'); g.face('jing'); side(g, 0.8); yield* g.wait(0.7); if (g.worth() > 0) yield* sell(g, () => pan(g)); clutch(g); S.purse.goal = { what: 'bigboat', price: COST.bigboat }; g.cue({ k: 'pop', what: 'goal' }); g.face('yao'); yield* g.wait(0.6); yield* g.tell('咕噜噜……');
  },
};
/** 小炭炉搁在你船上哪儿；那块鱼架在它上头 */
const FIRE: V3 = [0.06, 0.42, -0.12];
const moorAt = (g: Game) => { shop(g, NEAR); const [x, , z] = g.spot('fishboat', 4.3, 0, 1.2); at(g, x, z, NEAR.yaw + 0.9); };
/** 船上近镜头：小炭炉在正中 */
const grillCam = (g: Game, ease: number) => { const a = g.boat.yaw - 1.72, p = g.spot('me', ...FIRE), d = 4; g.cam({ mode: 'fix', on: 'world', pos: [p[0] + fx(a) * d, 2.6, p[2] + fz(a) * d], at: [p[0], 1.1, p[2]], fov: 50 }, ease); };
/** 近镜头里船停在原地，别让浪一点点推走 */
const still = (g: Game) => { const b = g.boat, x = b.x, z = b.z; g.sea.haul = null; g.as('锚', function* (): Play { for (;;) { b.vx = b.vz = b.speed = b.gas = 0; b.x = x; b.z = z; yield; } }()); }, loosen = (g: Game) => { g.end('锚'); g.sea.haul = null; };
const b1450: Beat = {
  id: '14:50', name: '饿了，自己烤', kind: '带着走', why: '肚子叫得老板都听见了',
  set(g) { crew(g, 13.2); kit(g); if (!hugging(g)) g.load('bass', 1, true); if (g.coins < COST.stove) g.save.coins = COST.stove; moorAt(g); g.show.hud = false; side(g, 0); },
  *run(g) {
    const S = g.show; crew(g, Math.max(13.1, S.hour)); loose(g); clutch(g); S.hud = false; S.hands.key = false; S.music = 'grill'; const stove = S.props.stove ?? g.put('stove'), home = ON.fishboat.stove; g.act('boss', 'nod'); g.say('三十，拿走。', 'boss'); g.also(g.fly(stove, [home[0] + 0.5, home[1], home[2]], 0.4, 0.05));
    yield* g.touch({ id: '小炭炉', kind: 'tap', at: g.spot('fishboat', home[0] + 0.5, home[1] + 0.3, home[2]), r: 170, price: COST.stove, show: true }, () => { S.spots[0]!.at = g.spot('fishboat', stove.x, stove.y + 0.3, stove.z); }); g.save.coins -= COST.stove; g.own('炉'); g.onSave(g.save); g.cue({ k: 'pop', what: 'stove' });
    { const from = g.spot('fishboat', stove.x, stove.y, stove.z), to = g.spot('me', ...FIRE); Object.assign(stove, { on: 'world', x: from[0], y: from[1], z: from[2], yaw: 0 }); yield* g.fly(stove, to, 0.6, 0.5); Object.assign(stove, { on: 'me', x: FIRE[0], y: FIRE[1], z: FIRE[2] }); } g.act('boss', 'sleep'); g.end('moor'); g.trading = false;
    // 船自己顺着水漂开几步，离收鱼船远一点
    { const a = NEAR.yaw - PI / 2; g.sea.haul = { vx: fx(a) * 2.4, vz: fz(a) * 2.4, k: 1.5 }; } yield* g.wait(1.3); g.sea.haul = { vx: 0, vz: 0, k: 3 }; yield* g.wait(0.7); still(g); grillCam(g, 1.1); g.also(g.over_(1.6, (k) => { stove.k = k; })); g.who('dongci', { act: 'steer', hold: '' }); g.save.hold = g.save.hold.filter((c) => !c.kept); g.away('bass'); /* 抱着的那条就是这会儿切的 */
    const slab = g.put('slab', { on: 'me', x: -0.5, y: 0.9, z: 0.3, yaw: 0.4, pitch: 0, roll: 0, s: 1.5, k: 0 }); yield* g.fly(slab, [FIRE[0], FIRE[1] + 0.52, FIRE[2]], 0.5, 0.4); g.cue({ k: 'sizzle' }); yield* g.over_(2.2, (k) => { slab.k = 0.45 * k; }, (k) => k);
    // 一冒油，大键自己亮：点一下翻面。晚了也不糊
    g.deaf = true; S.hud = true; S.hands.stick = 'off'; S.hands.key = true; S.hands.any = true; S.hands.word = '翻面'; g.cue({ k: 'pop', what: 'flip' }); const thumb = g.during(g.nag(0.6, () => { g.also(function* (): Play { g.thumb('down'); yield* g.wait(0.25); g.thumb('up'); yield* g.wait(0.3); g.thumb(''); }()); })); yield* g.until(() => g.tapped); g.drop(thumb); g.hush(); g.cue({ k: 'flipped' });
    S.hands.word = undefined; S.hands.key = false; S.hands.any = false; S.hud = false; yield* g.over_(0.42, (k) => { slab.y = FIRE[1] + 0.52 + 0.55 * 4 * k * (1 - k); slab.roll = PI * 2 * k; }); g.cue({ k: 'sizzle' }); g.deaf = false; g.face('le'); g.as('大船', visit(g)); yield* g.over_(2.4, (k) => { slab.k = 0.45 + 0.55 * k; }, (k) => k);
  },
};
/** 那条大船打旁边过，闻着香味拐了个弯，靠到你左手边 */
function* visit(g: Game): Play {
  const B = ON.bigboat, b = g.boat, a = b.yaw + PI / 2, side0 = { x: b.x + fx(a) * 4.6 - fx(b.yaw) * 1.4, z: b.z + fz(a) * 4.6 - fz(b.yaw) * 1.4 }, p = g.put('bigboat', { on: 'world', x: side0.x + fx(b.yaw) * -52 + fx(a) * 26, y: 0, z: side0.z + fz(b.yaw) * -52 + fz(a) * 26, yaw: b.yaw, pitch: 0, float: true }); for (const w of ['pupil1', 'pupil2', 'pupil3'] as const) g.who(w, { on: 'bigboat', x: B[w][0], y: B[w][1], z: B[w][2], yaw: 0, act: 'sit' });
  const x0 = p.x, z0 = p.z, far = { x: side0.x - fx(b.yaw) * 26 + fx(a) * 8, z: side0.z - fz(b.yaw) * 26 + fz(a) * 8 }; let px = x0, pz = z0; yield* g.over_(4.2, (k) => { const u = 1 - k; p.x = u * u * x0 + 2 * u * k * far.x + k * k * side0.x; p.z = u * u * z0 + 2 * u * k * far.z + k * k * side0.z; if (Math.hypot(p.x - px, p.z - pz) > 0.01) p.yaw = face(p.x - px, p.z - pz); px = p.x; pz = p.z; }, (k) => 1 - (1 - k) ** 2); p.yaw = b.yaw;
}
const b1510: Beat = {
  id: '15:10', name: '有人要买', kind: '带着走', why: '那船学生路过，闻着香味了',
  set(g) { crew(g, 13.4); kit(g); g.own('炉'); moorAt(g); g.sea.put(g.boat.x + 4, g.boat.z + 3, g.boat.yaw); still(g); g.show.hud = false; g.put('stove', { on: 'me', x: FIRE[0], y: FIRE[1], z: FIRE[2], k: 1 }); g.put('slab', { on: 'me', x: FIRE[0], y: FIRE[1] + 0.52, z: FIRE[2], yaw: 0.4, s: 1.5, k: 1 }); grillCam(g, 0); g.as('大船', visit(g)); },
  *run(g) {
    const S = g.show, slab = g.put('slab'), b = g.boat; still(g); S.hud = false; S.music = 'grill'; S.crowd = 0.3; g.who('hero', { on: 'me', x: 0.1, y: 0.42, z: -0.95, yaw: PI * 0.62, act: 'look' }); g.who('hero').look = g.spot('me', ...FIRE); yield* g.wait(0.8);
    { const a = b.yaw - 1.9, p = g.spot('me', -1.4, 0, -0.2); g.cam({ mode: 'fix', on: 'world', pos: [p[0] + fx(a) * 7.4, 3.5, p[2] + fz(a) * 7.4], at: [p[0], 1.1, p[2]], fov: 50 }, 1.2); } yield* g.wait(1.4); for (const w of ['pupil1', 'pupil2', 'pupil3'] as const) g.act(w, 'grab'); g.say('卖我们一块行不行？', 'pupil1'); slab.s = 1.2;
    yield* g.touch({ id: '递一块', kind: 'tap', at: g.spot('me', FIRE[0], FIRE[1] + 0.6, FIRE[2]), r: 160, price: 40, show: true }); g.act('hero', 'reach'); { const q = g.put('skewer', { on: 'world', x: 0, y: 0, z: 0, n: 1, k: 1, s: 1.4 }), f = g.spot('me', FIRE[0], FIRE[1] + 0.6, FIRE[2]), t = g.spot('bigboat', ON.bigboat.pupil1[0] + 0.4, 1.3, ON.bigboat.pupil1[2]); Object.assign(q, { x: f[0], y: f[1], z: f[2] }); yield* g.fly(q, t, 0.45, 0.5); g.away('skewer'); }
    g.save.coins += 40; g.cue({ k: 'coins', n: 40, of: 1 }); g.onSave(g.save); g.act('pupil1', 'cheer'); g.act('pupil2', 'cheer'); g.face('le'); yield* g.wait(1.3); g.save.n.forty = 1;
    // 一回头：剩下的全让动次吃光了，炭也烧光了
    g.away('slab'); g.save.hold = g.save.hold.filter((c) => !c.kept); g.onSave(g.save); g.also(g.over_(0.8, (k) => { S.props.stove!.k = 1 - k; })); { const p = g.spot('me', -0.1, 1, 1.5), a = b.yaw - 1.15; g.cam({ mode: 'fix', on: 'world', pos: [p[0] + fx(a) * 3.6, 2.2, p[2] + fz(a) * 3.6], at: p, fov: 48 }, 0.5); } g.who('dongci', { act: 'eat', hold: '' }); g.face('yao', 'bo'); yield* g.wait(1.7);
    const p = S.props.bigboat; if (p) g.as('大船', function* (): Play { const x = p.x, z = p.z, a = p.yaw; yield* g.over_(7, (k) => { p.x = x + fx(a) * 130 * k; p.z = z + fz(a) * 130 * k; }, (k) => k * k); leave(g); }()); loosen(g); g.gone('hero'); g.who('dongci', { act: 'steer', hold: '' }); g.face('xiao', 'ping'); S.crowd = 0;
  },
};

// ───── 一下午，全放开 ─────
const NOON = 112;
/** 妮可也在附近钓：不挡你，隔着三四十米跟着；隔一会儿钓上来一条 */
function* rival(g: Game): Play {
  const p = g.put('speedboat', { on: 'world', x: g.boat.x + 26, y: 0, z: g.boat.z + 14, yaw: 1, float: true }), N = ON.speedboat.nico; g.who('nico', { on: 'speedboat', x: N[0], y: N[1], z: N[2], yaw: 0, act: 'wave' }); g.say('马达换啦？小时候那一竿你还欠我呢！来，比谁钓得多！', 'nico', 0.8); yield* g.wait(5); g.act('nico', 'steer'); let v = 0, next = 24 + 10 * g.rng.next();
  for (let t = 0; ; t += g.rdt) { yield; const b = g.boat, d = g.dist(p.x, p.z), a = Math.atan2(p.z - b.z, p.x - b.x), X = b.x + Math.cos(a) * 36, Z = b.z + Math.sin(a) * 36, go = d > 62 || d < 20 ? clamp(Math.hypot(X - p.x, Z - p.z) * 0.5, 0, 19) : 0, y = face(X - p.x, Z - p.z); v += (go - v) * (1 - Math.exp(-1.2 * g.rdt)); if (v > 0.4) p.yaw = wrapPi(p.yaw + clamp(wrapPi(y - p.yaw), -1.3 * g.rdt, 1.3 * g.rdt)); const nx = p.x + fx(p.yaw) * v * g.rdt, nz = p.z + fz(p.yaw) * v * g.rdt; if (g.world.depth(nx, nz) > 1.6 && !g.sea.s.rocks.some((c) => Math.hypot(c.x - nx, c.z - nz) < c.r + 5)) { p.x = nx; p.z = nz; } else { v = 0; p.yaw += g.rdt; }
    if (t > next) { next += 26 + 14 * g.rng.next(); g.save.n.hers = (g.save.n.hers ?? 0) + 1; g.cue({ k: 'splash', x: p.x + 4, z: p.z, size: 1.4 }); } }
}
/** 卖完了钱够，架子上剩的那样网兜就亮；想买点一下，不买推摇杆就走 */
function* offer(g: Game): Play {
  const S = g.show; if (g.save.gear.net || g.coins < COST.net) return; shelf(g, 0.8); S.props.rack!.n = 3; g.cue({ k: 'pop', what: 'net1' }); const r = ON.rack.net1, q = { id: 'net', kind: 'tap' as const, at: g.spot('rack', r[0], r[1] - 0.1, r[2]), r: 170, price: COST.net, show: false }; let bought = false, away = 0, t = 0; const ask = g.touch(q); S.hud = false;
  while (!(bought = !!ask.next().done)) { yield; t += g.rdt; away = g.push ? away + g.rdt : 0; if (away > 0.35 || (g.idle > 30 && t > 30)) break; } S.spots = []; S.props.rack!.n = -1; if (!bought) { side(g, 0.5); return; }
  const k = upgrade(g, 'net'); k.next(); const s = S.spots[0]; if (s) s.done = true; yield* k; side(g, 0.7); g.face('le'); g.say('这回一条都别想跑！'); yield* g.wait(1);
}
const mine = (g: Game) => g.save.n.mine ?? 0;
const b1525: Beat = {
  id: '15:25', name: '随你怎么玩', kind: '自由钓', why: '鱼吃光了，炭也烧光了，离天黑还早',
  set(g) { crew(g, 13.8); kit(g); g.own('炉'); moorAt(g); g.sea.put(g.boat.x + 5, g.boat.z + 4, g.boat.yaw); g.put('stove', { on: 'me', x: FIRE[0], y: FIRE[1], z: FIRE[2], k: 0 }); },
  *run(g) {
    const S = g.show, s = g.sea; crew(g, Math.max(13.6, S.hour)); loose(g); g.deaf = false; loosen(g); S.hud = true; S.hands.key = true; S.hands.stick = 'on'; S.hands.any = false; S.music = 'sail'; g.cam({ mode: 'sea' }, 1.2); stockAll(g); S.purse.goal = { what: g.save.gear.net ? 'bigboat' : 'net', price: g.save.gear.net ? COST.bigboat : COST.net }; g.save.n.mine = g.save.n.hers = 0; { const P = g.put('stove'); P.k = 0; }
    g.as('look', gaze(g)); g.as('marks', marks(g)); g.as('soar', crestLesson(g)); g.as('nico', rival(g)); g.as('sun', sun(g, 17, NOON)); g.as('数', function* (): Play { for (;;) { yield; if (g.caught()) g.save.n.mine = mine(g) + 1; } }());
    g.as('market', market(g, undefined, () => offer(g))); g.as('seller', seller(g, () => g.worth() >= (g.save.gear.net ? 200 : Math.min(280, Math.max(140, COST.net - g.coins)))));
    // 买了网兜：跟前总有一大片沙丁，头一回捞满拖上秤的时候说一句
    g.as('满', function* (): Play { yield* g.until(() => g.save.gear.net && g.holds('sard') >= 2.5 && g.trading); g.say('炭烧光了，码头那口大烤炉，晚上才出租！'); }());
    let t = 0; for (;;) { yield; if (!g.trading && g.idle < 15 /* 人不在，太阳也等着 */) t += g.rdt; if (t > NOON && free(g)) break; } for (const k of ['marks', 'soar', 'sun', 'market', 'seller', '数', '满', 'nico']) g.end(k); s.calm(); s.stock = []; s.rolling = false; S.mark = S.ring = null; g.want = null; g.hush(); S.hands.key = false; S.hud = false;
    // 妮可靠过来，两边数鱼
    const p = g.put('speedboat'), b = g.boat; still(g); if (g.dist(p.x, p.z) > 45) { const q = g.ahead(-30, 0.6); p.x = q.x; p.z = q.z; } { const a = b.yaw - PI / 2, X = b.x + fx(a) * 6.2, Z = b.z + fz(a) * 6.2, x = p.x, z = p.z; g.near(b.yaw + 2.4, 11.5, 3.6, 'me', 1.2, [fx(a) * 2.6, 1, fz(a) * 2.6]); p.yaw = face(X - x, Z - z); yield* g.over_(1.8, (k) => { p.x = lerp(x, X, k); p.z = lerp(z, Z, k); p.yaw += wrapPi(b.yaw - p.yaw) * clamp(k * 0.2); }, (k) => 1 - (1 - k) ** 2); }
    const M = mine(g), H = g.save.n.hers ?? 0; g.who('nico', { act: 'idle', look: [b.x, 1.5, b.z] }); g.who('hero', { on: 'me', x: 0.1, y: 0.42, z: 0.2, yaw: -PI / 2, act: 'look' }); yield* g.tell(`我${num(H)}条，你呢？`, 'nico'); yield* g.tell(`${num(M)}条！`); if (M >= H) { g.face('le'); g.act('nico', 'stomp'); yield* g.tell('行，那一竿不用还了！', 'nico'); } else { g.face('yao'); g.act('nico', 'wave'); yield* g.tell('还欠着，明天接着比！', 'nico'); } g.own('数过'); g.gone('hero');
    // 动次自己把船开回收鱼船边上（一天里就这一回）
    const go = { x: p.x, z: p.z, a: p.yaw }; g.as('走', function* (): Play { yield* g.over_(5, (k) => { p.x = go.x + fx(go.a) * 120 * k; p.z = go.z + fz(go.a) * 120 * k; }, (k) => k * k); g.away('speedboat'); g.gone('nico'); }()); loosen(g); yield* home(g);
  },
};
const CN = ['零', '一', '两', '三', '四', '五', '六', '七', '八', '九', '十'], num = (n: number) => CN[n] ?? String(n);
/** 开回收鱼船边上：远了就暗一下，从近处接着开 */
function* home(g: Game): Play { const S = g.show; if (!S.props.fishboat) shop(g, NEAR); S.hud = false; g.sea.helm = true; g.cam({ mode: 'sea' }, 1); S.hands.stick = 'dim'; const [x, , z] = g.spot('fishboat', 4.3, 0, 1.2); if (g.dist(x, z) > 60) { yield* g.wait(1.2); yield* g.dark(0.4); const q = g.spot('fishboat', 30, 0, 8); g.sea.put(q[0], q[2], face(x - q[0], z - q[2])); g.veer = 0; g.cue({ k: 'cut' }); yield* g.light(0.5); } const t0 = g.t; while (g.dist(x, z) > 7 && g.t - t0 < 14) { const b = g.boat, l = Math.hypot(x - b.x, z - b.z) || 1, k = clamp(l / 30, 0.3, 0.8); g.drive = { x: ((x - b.x) / l) * k, z: ((z - b.z) / l) * k }; yield; } g.drive = null; yield* dock(g); S.hands.stick = 'on'; }
const b1710: Beat = {
  id: '17:10', name: '橘猫老板头一回睁眼', kind: '剧情', why: '妮可刚跟你数完鱼。你手里还剩几条小鱼，是活的',
  set(g) { crew(g, 17); kit(g, !!g.save.gear.net); moorAt(g); g.show.hud = false; side(g, 0); },
  *run(g) {
    const S = g.show; crew(g, Math.max(17, S.hour)); S.hud = false; S.hands.key = false; S.music = 'sail'; if (S.cam.mode === 'sea') side(g, 0.8); if (g.worth() > 0) yield* sell(g, () => pan(g)); g.who('hero', { on: 'me', x: 0.5, y: 0.42, z: 0.5, yaw: PI / 2, act: 'look', hold: 'fry' }); g.who('hero').look = g.spot('fishboat', 0, 1, 0.3); { const B = ON.fishboat.boss; g.cam({ mode: 'fix', on: 'world', pos: g.spot('fishboat', B[0] + 6.2, 2.5, B[2] + 2.6), at: g.spot('fishboat', B[0] + 0.9, 1.15, B[2] + 0.3), fov: 48 }, 0.9); }
    yield* g.wait(1); g.act('boss', 'wake'); g.cue({ k: 'quake', v: 0.3 }); g.face('jing'); yield* g.tell('等等！活的？别卖！', 'boss'); g.act('boss', 'idle'); g.who('boss').look = [PILLAR.x, 2, PILLAR.z]; yield* g.tell('天黑以后，大礁柱后头有条会发光的星空鱼，专吃活的小鱼。', 'boss'); yield* g.tell('你钓上来，我出五百！', 'boss'); g.face('le'); g.own('活饵'); yield* g.tell('五百！换大船正缺钱！'); g.gone('hero'); g.act('boss', 'sleep'); undock(g); S.hands.stick = 'on';
  },
};

// ───── 会发光的那条 ─────
const STAR = { x: PILLAR.x - 3, z: PILLAR.z - 15 };
/** 星空鱼：老在大礁柱背后那一小片慢慢转 */
function star(g: Game): FishState { const s = g.sea, o = s.s.fish.find((f) => f.sp === 'star' && f.mood !== 'gone'); if (o) return o; const f = s.add('star', STAR.x, STAR.z, { len: 2.1 }); s.tease.set(f.id, 2.4); f.seen = 0; g.also(g.pin(f, STAR.x, STAR.z, 3.2)); return f; }
/** 它试的时候，动次抬爪子拦着你；漂猛一沉，爪子一落 */
function* paw(g: Game): Play { let on = false, n = g.sea.early; for (;;) { yield; const s = g.sea.s, up = s.rope.tail === 'bait' && s.fish.some((f) => f.sp === 'star' && f.mood === 'keen') && !s.float.sunk; if (up !== on) { on = up; g.who('dongci', { act: up ? 'halt' : 'steer' }); g.face(up ? 'jing' : 'xiao', up ? 'zhua' : 'ping'); } if (s.float.sunk && !g.learnt('bait')) g.thumb('down'); else if (g.show.teach.key === 'down' && !s.float.sunk) g.thumb(''); if (g.sea.early > n) { n = g.sea.early; g.face('yao'); } } }
const b1725: Beat = {
  id: '17:25', name: '拿小鱼，钓大鱼', kind: '指定鱼', why: '天黑了，去钓老板出五百的星空鱼。它只吃活的小鱼，你船上正好留着',
  set(g) { crew(g, 17.4); kit(g, !!g.save.gear.net); g.own('活饵'); moorAt(g); g.sea.put(g.boat.x - 4, g.boat.z - 6, 1); },
  *run(g) {
    const S = g.show, s = g.sea; crew(g, Math.max(17.2, S.hour)); loose(g); s.rolling = false; s.stock = []; for (const f of [...s.s.fish]) if (f.sp !== 'star') s.remove(f); S.hud = true; S.hands.stick = 'on'; S.hands.key = true; S.music = 'night'; g.also(g.drift(19.6, 14)); S.purse.goal = { what: 'bigboat', price: COST.bigboat }; const f = star(g); g.as('look', gaze(g)); g.as('marks', marks(g)); g.as('爪', paw(g));
    const near = () => g.dist(STAR.x, STAR.z) < 27, lost = g.during(g.astray(() => STAR, () => [STAR.x - 20, STAR.z - 4, -PI / 2], 30)), nag = g.during(g.nag(3, () => { if (near()) return; g.also(function* (): Play { g.point(STAR.x - g.boat.x, STAR.z - g.boat.z); yield* g.until(() => g.push, 1.6); S.teach.stick = null; }()); }));
    g.during(function* (): Play { for (;;) { if (near()) { S.ring = null; g.want = null; s.aimAt = g.hooked ? null : f; } else { S.ring = { x: STAR.x, z: STAR.z, r: 9 }; g.want = { x: STAR.x - 15, z: STAR.z - 3, r: 5 }; s.aimAt = null; } if (!g.hooked && s.s.rope.tail === 'bait' && s.s.cast.phase !== 'fly' && Math.hypot(s.s.bait.x - f.x, s.s.bait.z - f.z) < 14) s.lure(f); yield; } }());
    g.during(g.nag(2.4, () => { if (near() && s.s.rope.tail === 'none' && !g.hooked) g.also(function* (): Play { g.thumb('down'); yield* g.wait(0.8); g.thumb('up'); yield* g.wait(0.4); g.thumb(''); }()); })); yield* g.until(() => g.hooked === f); g.drop(lost); g.drop(nag); g.learn('bait'); s.aimAt = null; S.ring = null; g.want = null; g.hush(); g.end('爪'); g.who('dongci', { act: 'steer' });
  },
};
const b1800: Beat = {
  id: '18:00', name: '星空鱼出水', kind: '指定鱼', why: '咬钩了，它一招一招来',
  set(g) { crew(g, 19.6); kit(g, !!g.save.gear.net); g.own('活饵'); shop(g, NEAR); at(g, STAR.x - 15, STAR.z - 3, -PI / 2); const f = star(g); g.sea.hook(f); },
  *run(g) {
    const S = g.show, s = g.sea; loose(g); crew(g, Math.max(19.4, S.hour)); S.hud = true; S.hands.key = true; S.music = 'night'; g.as('look', gaze(g)); g.as('marks', marks(g)); g.as('soar', crestLesson(g)); let f = g.hooked ?? star(g), got: FishState | null = null, lostN = 0, had = true; g.face('jing', 'bo');
    while (!got) { // 跑了不要紧：它累一点，绕回来；活沙丁用光了，动次再捞一条递过来
      yield; const c = g.caught(); if (c?.sp === 'star') { got = c; break; } const on = g.hooked?.sp === 'star'; if (!on && had) { lostN++; s.ease = Math.min(2.2, 1 + 0.25 * lostN); g.face('yao', 'ping'); } if (on && !had) g.face('jing', 'bo'); had = on; if (on) { s.aimAt = null; continue; } if (!s.s.fish.includes(f) || f.mood === 'gone') f = star(g); if (f.mood === 'roam' && Math.hypot(f.x - g.boat.x, f.z - g.boat.z) > 30) s.mindOf(f).home = { x: lerp(f.x, g.boat.x, 0.5), z: lerp(f.z, g.boat.z, 0.5) }; s.aimAt = s.s.rope.tail === 'none' ? f : null; if (s.s.rope.tail === 'bait') s.lure(f);
    }
    s.ease = 1; for (const k of ['marks', 'soar']) g.end(k); S.mark = null; g.hush(); g.face('le', 'bo'); g.also(g.over_(0.9, (k) => { S.flash = 0.5 * (1 - k); })); g.cue({ k: 'quake', v: 0.9 }); g.own('星'); g.onSave(g.save); s.aimAt = null; yield* g.wait(2.6); S.hands.key = false; yield* g.dark(0.6);
  },
};

// ───── 不卖了，自己开 ─────
const E = SPOT.empty, M = SPOT.mina, FS = { x: SPOT.scale.x, y: SPOT.scale.y, z: SPOT.scale.z };
/** 星空鱼搁在老板鱼摊上 */
const LAID: V3 = [FS.x + 2.3, FS.y + 1.12, FS.z - 0.25];
/** 上了岸：船上收拾鱼的那段先停下，不然每一帧都把星空鱼收走 */
const ashore = (g: Game) => { g.end('deck'); g.away('star', 'fry', 'mahi', 'tuna', 'bass', 'icebox', 'stove', 'slab', 'speedboat', 'bigboat'); g.gone('nico'); g.veer = 0; };
const b1900: Beat = {
  id: '19:00', name: '五百？不卖！', kind: '带着走', why: '钓上来了，拉回码头找老板，说好的五百',
  set(g) { tied(g, 20); kit(g, !!g.save.gear.net); g.own('星'); g.show.fade = 1; },
  *run(g) {
    const S = g.show; if (S.fade < 1) yield* g.dark(0.3); g.sea.clear(); g.trading = false; tied(g, 20); ashore(g); S.faces.on = true; S.purse.on = true; street(g, 20, 0); S.crowd = 1.5; S.music = 'night'; g.away('scale'); S.hud = false; const fish = g.put('star', { on: 'world', x: LAID[0], y: LAID[1], z: LAID[2], yaw: PI / 2, roll: PI / 2, s: 1, k: 0.15 });
    g.who('hero', { on: 'world', x: FS.x - 0.9, y: FS.y, z: FS.z - 2.1, yaw: PI, act: 'look' }); g.who('dongci', { on: 'world', x: FS.x - 2.3, y: FS.y, z: FS.z - 1.7, yaw: PI * 0.9, act: 'idle' }); g.who('boss', { on: 'world', x: FS.x + 1.1, y: FS.y, z: FS.z + 1, yaw: 0.2, act: 'stare' }); g.who('mina', { on: 'world', x: FS.x - 2.6, y: FS.y, z: FS.z + 1.6, yaw: -0.3, act: 'idle' }); for (const w of ['pupil1', 'pupil2', 'pupil3'] as const) { const i = +w.slice(-1); g.who(w, { on: 'world', x: FS.x - 4.2 + i * 2.6, y: FS.y, z: FS.z + 3 + (i % 2) * 0.5, yaw: 0.1 * (i - 2), act: 'sit' }); }
    g.cam({ mode: 'fix', on: 'world', pos: [FS.x + 1.1, FS.y + 2.4, FS.z - 6.8], at: [FS.x + 0.5, FS.y + 1.05, FS.z], fov: 50 }, 0); g.face('le', 'bo'); yield* g.light(0.7); yield* g.tell('五百！', 'boss'); g.act('mina', 'call'); g.say('卖我！我烤了卖！', 'mina'); yield* g.wait(1.2);
    // 往自己这边拖。往老板那边拖，动次一爪子按住，不撒手
    g.face('jing'); yield* g.touch({ id: '星空鱼', kind: 'own', at: LAID, r: 190, show: true, label: '五百' }, (q) => { const k = clamp(q.k), a = q.p; fish.k = 0.15 + 0.5 * Math.abs(q.k); if (a) { const e = 1 - Math.exp(-20 * g.rdt); fish.x += (lerp(LAID[0], FS.x - 0.8, k) - fish.x) * e; fish.z += (lerp(LAID[2], FS.z - 1.5, k) - fish.z) * e; } else { const e = 1 - Math.exp(-7 * g.rdt); fish.x += (LAID[0] - fish.x) * e; fish.z += (LAID[2] - fish.z) * e; } const stop = q.k < -0.04; if (stop !== (g.who('dongci').act === 'press')) { g.who('dongci', stop ? { act: 'press', x: FS.x - 1.3, z: FS.z - 1.1 } : { act: 'idle', x: FS.x - 2.3, z: FS.z - 1.7 }); g.face(null, stop ? 'zhua' : 'bo'); } });
    g.who('dongci', { act: 'idle' }); g.also(g.fly(fish, [FS.x - 0.8, FS.y + 1.1, FS.z - 1.5], 0.35, 0.2)); g.face('le', 'ping'); g.act('hero', 'cheer'); g.cue({ k: 'quake', v: 0.4 }); g.own('不卖'); yield* g.tell('不卖！我自己烤！'); g.act('boss', 'idle');
  },
};
/** 空摊那一套：摊子、烤炉、牌子、绳、灯串 */
function booth(g: Game) { const put = (t: 'sign' | 'rope' | 'lights', [x, y, z, yaw]: readonly number[], k = 0) => g.put(t, { on: 'stall', x: x!, y: y!, z: z!, yaw: yaw!, k }); g.put('stall', { on: 'world', x: E.x, y: E.y, z: E.z, yaw: E.yaw, k: g.has('摊') ? 1 : 0 }); put('sign', ON.stall.sign); put('rope', ON.stall.rope); put('lights', ON.stall.lights); }
/** 站在空摊跟前 */
function atBooth(g: Game, ease: number) {
  const S = g.show; street(g, 20.3, ease); S.hour = 20.3; g.away('scale'); g.gone('boss'); booth(g); g.who('hero', { on: 'world', x: E.x + 1.3, y: E.y, z: E.z - 2.5, yaw: PI * 0.93, act: 'look' }); g.who('dongci', { on: 'world', x: E.x + 2.5, y: E.y, z: E.z - 2, yaw: PI * 0.86, act: 'idle' }); g.who('mina', { on: 'world', x: M.x + 0.2, y: M.y, z: M.z - 1.2, yaw: 0.9, act: 'idle' });
  g.cam({ mode: 'fix', on: 'world', pos: [E.x + 1.7, E.y + 2.35, E.z - 7.4], at: [E.x + 0.5, E.y + 1.35, E.z], fov: 50 }, ease);
}
const b1925: Beat = {
  id: '19:25', name: '租下空摊', kind: '带着走', why: '小炭炉可架不下这么大一条。米娜那个空摊子，里头现成一口大烤炉',
  set(g) { tied(g, 20.2); kit(g, !!g.save.gear.net); g.own('星'); },
  *run(g) {
    const S = g.show; atBooth(g, 1.5); ashore(g); S.faces.on = S.purse.on = true; S.purse.goal = { what: 'stall', price: COST.stall }; for (const w of ['pupil1', 'pupil2', 'pupil3'] as const) g.gone(w); { const [x, y, z] = ON.stall.top, q = g.spot('stall', x - 0.1, y + 0.5, z + 0.2); g.put('star', { on: 'world', x: q[0], y: q[1], z: q[2], yaw: PI / 2, roll: PI / 2, s: 1, k: 0.1 }); } /* 先搁在空摊的油布上 */ yield* g.wait(1.6);
    const s = ON.stall.sign; yield* g.touch({ id: '租摊', kind: 'tap', at: g.spot('stall', s[0], s[1], s[2] - 0.1), r: 180, price: COST.stall, show: true }); const pay = Math.min(COST.stall, g.coins); g.save.coins -= pay; g.save.n.owe = COST.stall - pay; g.own('摊'); g.onSave(g.save); S.purse.goal = null; g.cue({ k: 'clang', what: 'net' }); if (g.save.n.owe > 0) { g.act('mina', 'call'); yield* g.tell('先开张，卖了再给我！', 'mina'); } const q = S.props.sign!; yield* g.over_(0.6, (k) => { q.y = s[1] - 1.9 * k * k; q.roll = 1.3 * k; }); g.away('sign'); const st = g.put('stall'); g.also(g.over_(0.7, (k) => { st.k = k; })); g.face('le'); yield* g.wait(0.9);
  },
};
const b1945: Beat = {
  id: '19:45', name: '拉绳，开张', kind: '带着走', why: '鱼架上大烤炉，香味飘满一条街',
  set(g) { tied(g, 20.4); kit(g, !!g.save.gear.net); g.own('星'); g.own('摊'); atBooth(g, 0); g.away('sign'); },
  *run(g) {
    const S = g.show, G = ON.stall.grill, R = ON.stall.rope; if (!S.props.stall) atBooth(g, 1); { const was = S.props.star; ashore(g); if (was) S.props.star = was; } g.away('sign'); S.faces.on = S.purse.on = true; S.music = 'grill'; const f = g.put('star', { s: 1 }), p = g.spot('stall', G[0], G[1] + 0.12, G[2]); if (f.on !== 'stall') { f.on = 'world'; if (!f.x && !f.z) Object.assign(f, { x: E.x + 0.4, y: E.y + 1, z: E.z - 2.2, yaw: PI / 2, roll: PI / 2 }); yield* g.fly(f, p, 0.7, 0.6); } Object.assign(f, { on: 'stall', x: G[0], y: G[1] + 0.12, z: G[2], yaw: PI / 2, pitch: 0, roll: PI / 2, k: 0 }); g.cue({ k: 'sizzle' }); g.gone('hero'); g.who('mina', { x: M.x - 0.9, z: M.z - 1.6, yaw: 1.2 });
    // 站到烤炉后头，从摊子里往外看：鱼在跟前，绳在头顶，一街的人挤在外头
    g.cam({ mode: 'fix', on: 'world', pos: g.spot('stall', -0.42, 2, 0.75), at: g.spot('stall', 0.02, 1.25, -0.9), fov: 64, tall: 1 /* 后头就是板壁，竖着拿也不能往后站 */ }, 1.3);
    g.also(g.over_(7, (k) => { f.k = k; }, (k) => k)); S.crowd = 1.8; const P: [number, number][] = [[0.95, -2], [1.75, -2.5], [0.2, -2.7]]; (['pupil1', 'pupil2', 'pupil3'] as const).forEach((w, i) => { g.who(w, { on: 'world', x: E.x + P[i]![0] + 3, y: E.y, z: E.z + P[i]![1] - 1, yaw: face(-3, 2), act: 'sit' }); g.also(g.leap(w, [E.x + P[i]![0], E.y, E.z + P[i]![1]], face(-P[i]![0], -P[i]![1]), 1 + 0.3 * i, 0.25)); }); g.who('dad', { on: 'world', x: E.x - 2.5, y: E.y, z: E.z - 3.1, yaw: face(2.5, 3), act: 'idle' }); yield* g.wait(2.4);
    // 远处海上，那点红又亮了一下，还在高浪那头
    yield* g.touch({ id: '拉绳', kind: 'pull', at: g.spot('stall', R[0], R[1] - 0.35, R[2] - 0.2), to: g.spot('stall', R[0], R[1] - 1.15, R[2] - 0.2), r: 190, show: true }, (q) => { S.props.rope!.k = clamp(q.k); }); g.also(g.over_(0.4, (k) => { S.props.rope!.k = 1 - k; })); g.cue({ k: 'quake', v: 0.5 }); S.music = 'open'; const L = S.props.lights!; for (let i = 1; i <= 8; i++) { L.k = i / 8; g.cue({ k: 'lit', i }); yield* g.wait(0.11); } g.cue({ k: 'cheer' }); for (const w of ['pupil1', 'pupil2', 'pupil3'] as const) g.act(w, 'cheer'); g.face('le', 'bo'); S.crowd = 2;
    g.act('pupil1', 'grab'); yield* g.tell('给我来一块！', 'pupil1'); g.save.coins += 100; g.cue({ k: 'coins', n: 100, of: 1 }); g.onSave(g.save); g.act('pupil1', 'cheer'); yield* g.wait(1); S.purse.goal = { what: 'bigboat', price: COST.bigboat }; yield* g.tell('攒够一万二，换大船，追你去！', 'hero', 0.8); yield* g.wait(1.2);
  },
};
export const PART3: Beat[] = [b1225, b1245, b1258, b1420, b1438, b1450, b1510, b1525, b1710, b1725, b1800, b1900, b1925, b1945];
