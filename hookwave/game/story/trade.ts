// 买卖和升级的那套手：靠上收鱼船、一样一样拖上秤、点一下架子换家伙。还有船上收着的鱼。
import { clamp, lerp } from '../../src/core/math';
import type { Gear } from '../sea1';
import { ON } from '../things/spots';
import { COST, PRICE, type Game } from './game';
import type { Catch, Play, Thing, V3 } from './types';

type Sp = Catch['sp']; type Ware = keyof Gear;
const WARE: Record<Ware, [now: Thing, old: Thing | null, at: readonly number[]]> = { line: ['line1', 'line0', ON.rack.line1], reel: ['reel1', 'reel0', ON.rack.reel1], motor: ['motor1', 'motor0', ON.rack.motor1], net: ['net1', null, ON.rack.net1] };
const NTH: Ware[] = ['line', 'reel', 'motor', 'net'];
/** 鱼搁在船上哪儿（船身坐标），也是往外拖的起点 */
const LIE: Record<Sp, [Thing, number, number, number, number]> = { sard: ['icebox', 0.34, 0.42, 0.5, 0], fry: ['fry', -0.3, 0.52, 0.55, 0.4], mahi: ['mahi', -0.1, 0.56, 0.1, 0.25], tuna: ['tuna', -0.1, 0.58, 0.1, -0.2], bass: ['bass', -0.05, 0.58, 0.15, 0.15], star: ['star', 0, 0.6, 0.1, 0.1] };
/** 一桶沙丁几条 */
export const PAIL = 10;
/** 桶数上限：装了网兜能摞四桶 */
export const pails = (g: Game) => (g.save.gear.net ? 4 : 1);
/** 船上的账：捞着、钓着的记下来，鱼摆在船上看得见。整段船上的戏都挂着它 */
export function* deckhand(g: Game): Play {
  for (;;) {
    for (const e of g.sea.ev) if (e.k === 'scoop') g.load('sard', Math.min(e.n / PAIL, Math.max(0, pails(g) - g.holds('sard')))); g.sea.room = Math.round((pails(g) - g.holds('sard')) * PAIL); const f = g.caught(); if (f?.sp && f.sp in PRICE && !g.sea.fast) { g.load(f.sp as Sp); if (f.bob) { g.own('漂'); f.bob = false; } }
    if (!g.trading) stow(g); yield;
  }
}
export function stow(g: Game) { for (const sp of Object.keys(LIE) as Sp[]) { const [t, x, y, z, yaw] = LIE[sp], n = g.holds(sp); if (sp === 'sard') g.put(t, { on: 'me', x, y, z, yaw, k: clamp(n), n: Math.ceil(n) }); else if (n) g.put(t, { on: 'me', x, y, z, yaw, pitch: 0, roll: 0, s: 1, n, k: 0 }); else g.away(t); } }
/** 冰桶装得满满的 */
export function brim(g: Game) { const n = 1 - g.holds('sard'); if (n > 0) g.load('sard', n); }

// ───── 收鱼船 ─────
export function shop(g: Game, at: { x: number; z: number; yaw: number }) { g.put('fishboat', { on: 'world', x: at.x, y: 0, z: at.z, yaw: at.yaw, float: true }); const put = (t: Thing, [x, y, z, yaw]: readonly number[]) => g.put(t, { on: 'fishboat', x: x!, y: y!, z: z!, yaw: yaw!, k: 0 }); put('scale', ON.fishboat.scale); put('rack', ON.fishboat.rack).n = -1; put('stove', ON.fishboat.stove); const [x, y, z, yaw] = ON.fishboat.boss; g.who('boss', { on: 'fishboat', x, y, z, yaw, act: 'sleep' }); }
/** 你的船靠在它右舷边上哪儿 */
const BERTH: V3 = [4.3, 0, 1.2];
export const berth = (g: Game) => g.spot('fishboat', ...BERTH);
/** 靠得够近了，就着这点劲漂到边上停住，镜头推到船边。你不推，船头不转 */
export function* dock(g: Game, ease = 1.1): Play {
  const b = g.boat, S = g.show, s = g.sea; S.ring = null; S.mark = null; g.want = null; S.hud = false; g.hush(); s.calm(); const x = b.x, z = b.z; side(g, ease); yield* g.over_(1, (k) => { const [tx, , tz] = berth(g); b.vx = b.vz = b.speed = 0; b.x = lerp(x, tx, k); b.z = lerp(z, tz, k); }); g.as('moor', moored(g));
}
function* moored(g: Game): Play { for (;;) { const b = g.boat, [x, , z] = berth(g); b.vx = b.vz = b.speed = b.gas = 0; b.x = x; b.z = z; yield; } }
/** 船边镜头：你的船在前头，秤和架子在后头敞着 */
export function side(g: Game, ease = 0.9) { g.cam({ mode: 'fix', on: 'world', pos: g.spot('fishboat', 13.4, 3.5, 4.2), at: g.spot('fishboat', 1.2, 1.15, 0.5), fov: 50 }, ease); }
export function undock(g: Game, ease = 1.2) { g.end('moor'); g.trading = false; g.show.hud = true; g.cam({ mode: 'sea' }, ease); }
/** 开到收鱼船边上：海面上淡淡一个圈，愣住了拇指指一下 */
export function* steer(g: Game, near = 7.5): Play { const S = g.show; const nag = g.also(g.nag(3, () => { const [x, , z] = berth(g); g.also(function* (): Play { g.point(x - g.boat.x, z - g.boat.z); yield* g.until(() => g.push, 1.6); S.teach.stick = null; }()); })); const lost = g.also(g.astray(() => ({ x: berth(g)[0], z: berth(g)[2] }), () => { const [x, , z] = g.spot('fishboat', 17, 0, 0); return [x, z, (g.show.props.fishboat?.yaw ?? 0) + 1.57]; })); for (;;) { const [x, , z] = berth(g); S.ring = { x, z, r: 4 }; g.want = { x, z, r: 2 }; if (g.dist(x, z) < near) break; yield; } g.drop(nag); g.drop(lost); g.hush(); }

// ───── 秤 ─────
/** 把一样东西拖上秤：拖歪了自己滑回来。落秤的时候贝币进罐子 */
export function* weigh(g: Game, t: Thing, from: V3, pan: V3, cash: number, of: number, o: { show?: boolean; s?: number; n?: number } = {}): Play {
  const p = g.put(t, { on: 'world', x: from[0], y: from[1], z: from[2], yaw: g.boat.yaw, pitch: 0, roll: 0, s: o.s ?? 1, n: o.n ?? 1, k: 1, float: false }); g.cue({ k: 'pop', what: t });
  yield* g.touch({ id: `秤${of}`, kind: 'drag', at: from, to: pan, r: 150, price: cash, show: !!o.show }, (q) => { const a = q.p ?? from, k = 1 - Math.exp(-(q.p ? 40 : 9) * g.rdt); p.x += (a[0] - p.x) * k; p.y += (a[1] - p.y) * k; p.z += (a[2] - p.z) * k; p.roll = q.p ? 0 : 0.12 * Math.sin(g.clock * 7) * Math.max(0, Math.sin(g.clock * 1.6)); });
  const sc = g.show.props.scale; yield* g.fly(p, pan, 0.16, 0.1); g.cue({ k: 'weigh' }); g.save.coins += cash; g.cue({ k: 'coins', n: cash, of }); g.onSave(g.save); yield* g.over_(0.55, (k) => { const u = Math.sin(k * Math.PI * 1.5) * (1 - k * 0.45); if (sc) sc.k = clamp(0.25 + cash / 180) * Math.max(0, u + k * 0.5); p.y = pan[1] - 0.12 * Math.max(0, u); }); g.away(t); if (sc) g.also(g.over_(0.3, (k) => { sc.k *= 1 - k; }));
}
/** 船上有什么卖什么，一条一样拖；拖过三回，剩下的一把全上。quit 说这会儿不卖了（他推摇杆要走） */
export function* sell(g: Game, pan: () => V3, from: (sp: Sp) => V3 = (sp) => g.spot('me', LIE[sp][1], LIE[sp][2] + 0.15, LIE[sp][3]), quit: () => boolean = () => false): Play {
  g.trading = true; let of = 0; const all = () => g.save.hold.filter((c) => !c.kept && PRICE[c.sp] * c.n > 0);
  while (all().length && !quit()) {
    of++; const H = all(), last = of > 3, c = H[0]!, sp = c.sp, n = last ? c.n : Math.min(1, c.n), cash = last ? g.worth() : Math.round(PRICE[sp] * n), t: Thing = sp === 'sard' ? 'crate1' : LIE[sp][0]; if (sp === 'sard') g.put('icebox').k = Math.max(0, c.n - 1);
    const p = weigh(g, t, from(sp), pan(), cash, of, { show: of === 1, n: last ? Math.ceil(c.n) : 1 }); let done = false; while (!(done = !!p.next().done) && !quit()) yield; if (!done) { g.show.spots = []; g.away(t); break; }
    if (last) g.save.hold = g.save.hold.filter((q) => q.kept || !(PRICE[q.sp] > 0)); else g.unload(sp, n); g.onSave(g.save);
  }
  g.trading = false; if (g.show.hull === 'skiff') stow(g);
}
export const pan = (g: Game): V3 => g.spot('fishboat', ON.fishboat.pan[0], ON.fishboat.pan[1] + 0.1, ON.fishboat.pan[2]);

// ───── 架子 ─────
/** 架子跟前：离两米半。四样都看得见，只有能买的那样亮着 */
export function shelf(g: Game, ease = 0.9) { g.cam({ mode: 'fix', on: 'world', pos: g.spot('rack', 0.1, 1.5, -2.7), at: g.spot('rack', 0, 1.18, 0), fov: 50 }, ease); }
/** 换家伙：点一下，旧的哐当扔掉，静半秒，新的响一声，画面一顿 */
export function* upgrade(g: Game, w: Ware): Play {
  const S = g.show, rack = g.put('rack'), [now, old, at] = WARE[w], hook = (): V3 => g.spot('rack', at[0]!, at[1]! - 0.1, at[2]!); S.purse.goal = null; rack.n = NTH.indexOf(w); g.cue({ k: 'pop', what: now }); yield* g.touch({ id: w, kind: 'tap', at: hook(), r: 170, price: COST[w], show: true });
  g.save.coins = Math.max(0, g.coins - COST[w]); g.cue({ k: 'pop', what: 'paid' }); rack.n = -1; const [x, y, z] = hook(), hand = g.spot('rack', 0, 1.2, -1.15), p = g.put(now, { on: 'world', x, y, z, yaw: g.put('rack').yaw + (g.show.props.fishboat?.yaw ?? 0), pitch: 0, roll: 0, s: 1 });
  if (old) { const q = g.put(old, { on: 'world', x: hand[0], y: hand[1] - 0.05, z: hand[2], yaw: p.yaw, pitch: 0, roll: 0, s: 1 }); yield* g.wait(0.35); const B = g.spot('fishboat', ...(ON.fishboat.bin.slice(0, 3) as V3)); g.put('bin', { on: 'world', x: B[0], y: B[1], z: B[2] }); yield* g.fly(q, [B[0], B[1] + 0.1, B[2]], 0.42, 0.35, { roll: 2.4, pitch: 1 }); g.cue({ k: 'clang', what: w }); g.away(old); } else yield* g.wait(0.3);
  g.cue({ k: 'hush', sec: 0.5 }); yield* g.fly(p, hand, 0.5, 0.12); g.equip(w); g.cue({ k: 'new', what: w }); g.cue({ k: 'quake', v: w === 'motor' ? 1 : 0.6 }); g.also(g.over_(0.35, (k) => { S.flash = 0.22 * (1 - k); })); g.onSave(g.save); yield* g.over_(0.9, (k) => { p.s = 1 + 0.16 * Math.sin(k * Math.PI); p.roll = w === 'reel' ? k * k * 9 : 0.06 * Math.sin(k * 30) * (1 - k); }); g.away(now, 'bin');
}
