// 第五批几样新东西的司机：运钞车、站上推车、修路。和 bank / road 一起上场，只在用得上的时候接管。
//   truck  运钞车开着门、铃没响、手空包里有地方：走到车尾，等两个押运员都扭开头才按住扫，一回头就松手；包满了让 bank 去装车
//   ride   推着大件、到车尾这一段看得见直路：按住奔跑推快，能跳了就按抛键跳上去，对着车尾滑，进了黄圈那几米就跳下来
//   pit    修路那一段：离土坡近就对正冲上去，离得远就靠到没挖的那边走
import { register } from './core.js';

const mod = (S, id) => S.mods?.list.find((m) => m.id === id), hyp = Math.hypot, lim = (v, a, b) => Math.max(a, Math.min(b, v)), abs = Math.abs;
/** 两个都没盯着车尾 */
const clear = (m) => m.men.every((g) => { if (g.state !== 'watch') return false; const d = Math.atan2(m.bay.x - g.x, m.tail + 0.8 - g.z) - g.yaw; return !g.eye && abs(Math.atan2(Math.sin(d), Math.cos(d))) > 0.75; });

register('truck', {
  order: 35, when: (S) => !!mod(S, 'night/armored')?.bay,
  tasks(S, mem, body) {
    const m = mod(S, 'night/armored'), P = S.player, room = P.bagCap - P.bagSlots; if (m.st !== 'here' || S.alarm || !m.sh.n || P.held || P.grab || room < (body.job?.id === 'truck' ? 0.12 : 1.5) || body.left() < 14) return []; const x = m.bay.x, z = m.tail + 0.8;
    return [{ id: 'truck', score: 3, play: (S, dt, body) => { const b = { move: { x: 0, y: 0 }, run: false, action: false }; if (m.men.some((g) => g.state !== 'watch') || body.t - body.job.t0 > 28) { body.drop('truck', 12); return b; } if (hyp(P.pos.x - x, P.pos.z - z) > 0.35) { body.go(b, x, z, { near: 0.3 }); return b; } if (!body.face(b, m.bay.x, m.tail - 1)) return b; b.move.x = b.move.y = 0; b.action = clear(m); return b; } }];
  },
});
register('ride', {
  order: 32, when: (S) => !!mod(S, 'skill/ride'),
  react(S, mem, dt, body) {
    const m = mod(S, 'skill/ride'), P = S.player.pos, x = S.van.at.x, z = S.van.at.rear + 1, d = hyp(x - P.x, z - P.z), dir = { x: (x - P.x) / (d || 1), y: -(z - P.z) / (d || 1) }; mem.cd = Math.max(0, (mem.cd || 0) - dt);
    if (m.on) { if (d < 2.2 && !mem.cd) { mem.cd = 0.4; return { move: dir, throw: true }; } return { move: dir, throw: false }; }
    const h = S.player.held; if (h?.kind !== 'push' || d < 3.5 || !S.grid.los(P.x, P.z, x, z, 0.8)) return null; const a = Math.atan2(x - P.x, z - P.z) - h.yaw; if (abs(Math.atan2(Math.sin(a), Math.cos(a))) > 0.6) return null; // 看得见车尾、车头也差不多对正了：跟人一样按住奔跑推起来
    if (m.can && !mem.cd) { mem.cd = 0.4; return { move: dir, run: true, throw: true }; } return { move: dir, run: true };
  },
});
register('pit', {
  order: 40, when: (S) => !!mod(S, 'night/roadwork')?.zone,
  react(S) {
    const m = mod(S, 'night/roadwork'), v = S.van; if (S.over || v.air) return null; const p = m.pits.find((q) => q.s1 > v.s && q.ramp - v.s < v.v * 1.8); if (!p) return null; const w = S.track.half(v.s + 6), past = v.s > p.ramp + 1, hop = !past && v.v > 20 && abs(v.x - p.x) < 3.2, x = hop ? p.x : -p.sd * (w * 0.4), o = S.track.at(v.s);
    return { move: { x: lim((x - v.x) * 0.7 - v.vx * 0.06 - (o.k * v.v * v.v * 0.2) / 11, -1, 1), y: 0.6 }, throw: hop && v.nitro > v.nitroMax * 0.5 };
  },
});
