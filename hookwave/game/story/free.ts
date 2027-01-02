// 自由钓：圈好地方和时间，钓哪条、几条、先后，全由他。碰上哪一手就在那儿教哪一手。
import { clamp, wrapPi } from '../../src/core/math';
import type { FishState } from '../api';
import { inBay } from '../chart';
import type { Stock } from '../sea1';
import { berth, dock, pan, sell, undock } from './trade';
import { face, type Game } from './game';
import type { Play } from './types';

/** 手上没鱼、没在甩、没在买卖（漂在水里空等不算）。到点了也得等这一刻，别打断他 */
export const free = (g: Game) => { const s = g.sea.s; return !s.hooked && !s.held && !g.trading && s.cast.phase !== 'charge' && s.cast.phase !== 'fly' && !s.fish.some((f) => f.mood === 'strike' || f.mood === 'leap'); };
const near = (g: Game, x: number, z: number) => g.sea.s.rocks.some((c) => Math.hypot(c.x - x, c.z - z) < c.r + 13);
/** 家岛西南角那片浅水，进去不好出来：别拿鱼把人引进去 */
const nook = (x: number, z: number) => x < -52 && x > -100 && z < -142;
/** 湾里平常有的：大鲯鳅到处游，小鱼爱在礁柱底下 */
export const BAY: Stock[] = [{ sp: 'mahi', n: 2, len: [1.6, 2.1], on: (x, z) => inBay(x, z) && z < 10 && z > -170 && !nook(x, z) }, { sp: 'fry', n: 3 }];
export function stockBay(g: Game, extra: Stock[] = []) { g.sea.stock = [BAY[0]!, { ...BAY[1]!, on: (x, z) => inBay(x, z) && !nook(x, z) && near(g, x, z) }, ...extra]; const s = g.sea; s.pen = null; s.gush = false; for (const [i, x, z] of [[0, 24, -116], [1, 70, -70], [2, -84, -124]] as const) if (!s.s.schools.some((q) => q.id === i)) s.shoal(i, x, z, 44); }

/** 鱼跟前那道白印。它歇气：往回指，左手照着往回推。它横着跑（学会扳头以后）：横着指 */
export function* marks(g: Game): Play {
  const S = g.show, s = g.sea; let side = 1, hold = 0;
  for (;;) {
    yield; const f = s.s.hooked, b = g.boat; if (f && f.mood === 'hooked' && !f.surge && s.gear.reel && s.s.tug.pow >= 1 && !g.learnt('wrench') && !g.trading) { yield* spinUp(g, f); continue; } if (!f || f.mood !== 'hooked' || g.trading || s.fast || !s.helm || f.tired >= 0.999 || s.s.soar) { S.mark = null; hold = 0; if (!f) continue; if (f.mood === 'leap') yield* caughtBy(g, f); continue; }
    const dx = b.x - f.x, dz = b.z - f.z, d = Math.hypot(dx, dz) || 1; let ux = dx / d, uz = dz / d, on = !f.surge, what = 'pull';
    if (f.surge && (f.sp === 'tuna' || g.learnt('turn')) && f.tired < 0.9 && d > 6) { const v = Math.hypot(f.vx, f.vz) || 1, cross = (f.vx / v) * -uz + (f.vz / v) * ux; if (Math.abs(cross) > 0.25) side = cross > 0 ? -1 : 1; /* 它往哪边横，就往另一边扳 */ ux = (-dz / d) * side * 0.92 + ux * 0.3; uz = (dx / d) * side * 0.92 + uz * 0.3; on = true; what = 'turn'; } if (!on) { S.mark = null; hold = 0; continue; }
    const p = g.push, ok = !!p && p.x * ux + p.z * uz > 0.55, a = face(ux, uz); hold = clamp(hold + (ok ? g.rdt / 0.7 : -g.rdt)); S.mark = { x: f.x + ux * 3.2, z: f.z + uz * 3.2, yaw: S.mark ? S.mark.yaw + wrapPi(a - S.mark.yaw) * (1 - Math.exp(-9 * g.rdt)) : a, k: hold }; if (!g.learnt(what)) yield* lesson(g, what, f);
  }
}
/** 头一回碰上：海慢下来，拇指照着白印推一下，推对了就放开 */
function* lesson(g: Game, what: string, f: FishState): Play { const S = g.show; let t = 0, ok = 0; while (t < 5 && g.hooked === f && f.mood === 'hooked' && S.mark) { const m = S.mark, ux = -Math.sin(m.yaw), uz = -Math.cos(m.yaw), p = g.push; t += g.rdt; const b = g.boat, dx = b.x - f.x, dz = b.z - f.z, d = Math.hypot(dx, dz) || 1; if (what === 'pull') { m.yaw = face(dx, dz); } m.x = f.x - Math.sin(m.yaw) * 3.2; m.z = f.z - Math.cos(m.yaw) * 3.2; void d; const good = !!p && p.x * ux + p.z * uz > 0.5; ok = good ? ok + g.rdt : 0; m.k = clamp(ok / 0.6); g.slow = 0.3; g.point(ux, uz); if (!g.hands.reel) g.thumb('down'); else g.thumb(''); if (ok > 0.6) { g.learn(what); break; } yield; } g.slow = 1; g.hush(); }
/** 金线轮亮满了：大拇指在大键上做一遍，抬起来，马上再按。不使也行，亮着等他 */
function* spinUp(g: Game, f: FishState): Play { const S = g.show; let t = 0; while (g.hooked === f && g.sea.s.tug.pow >= 1 && t < 6) { t += g.rdt; g.slow = f.mood === 'hooked' && t < 4 ? 0.35 : 1; g.thumb(t % 1.5 < 0.5 ? 'down' : t % 1.5 < 0.85 ? 'up' : 'down'); S.teach.stick = null; yield; } if (g.sea.s.tug.pow < 1) g.learn('wrench'); g.slow = 1; g.hush(); }
/** 大的拽到跟前，蹿上天了：船头前面亮起一个圈，开进去接 */
function* caughtBy(g: Game, f: FishState): Play { const s = g.sea, n = s.vaults; if (!n || f.tired < 0.9 || g.learnt('ring')) return; g.say('太沉，提不动！'); while (g.hooked === f && f.mood === 'leap') { const R = s.s.ring; if (R && !R.lock) { g.slow = 0.35; g.point(R.x - g.boat.x, R.z - g.boat.z); } else { g.slow = 1; g.show.teach.stick = null; } if (R?.lock) g.learn('ring'); yield; } g.slow = 1; g.hush(); }

/** 收鱼船在那儿漂着：船上有东西、自己靠过去停下，就一样一样拖上秤。他一推摇杆就走。ok 为真的时候卖完不走，交给后头那一格 */
export function* market(g: Game, done: () => boolean = () => false, extra?: () => Play): Play {
  let wary = false; for (;;) {
    yield; const p = g.show.props.fishboat; if (!p) return; const d = g.dist(p.x, p.z); if (d > 15) wary = false; if (wary || d > 11 || !free(g) || g.boat.speed > 4.5 || (g.worth() <= 0 && !done())) continue;
    g.trading = true; g.sea.aimAt = null; g.sea.calm(); yield* dock(g); let away = 0, idle = 0; const quit = () => { away = g.push ? away + g.rdt : 0; idle = g.idle > 40 ? 1 : 0; return away > 0.35 || !!idle; }; yield* sell(g, () => pan(g), undefined, quit); if (done()) { g.trading = true; return; } if (extra) { g.trading = true; yield* extra(); g.trading = false; } yield* g.wait(0.35); undock(g); wary = true;
  }
}
/** 船上有货又够数了：收鱼船跟前淡淡亮一个圈。机器人照着它开过去 */
export function* seller(g: Game, enough: () => boolean): Play { for (;;) { yield; if (g.trading) continue; if (!free(g) || !enough()) { g.want = null; g.show.ring = null; continue; } const [x, , z] = berth(g); g.want = { x, z, r: 2 }; g.show.ring = { x, z, r: 4 }; } }
