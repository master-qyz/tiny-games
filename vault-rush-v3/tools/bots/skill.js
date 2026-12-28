// 手艺的司机：和 bank 一起上场，只在用得上的时候接管，别的时候一声不吭。
//   滑铲：专门去滑一趟（一件活）：绕到架子正面，直着冲，按键上亮出“滑铲”就点；后头追得紧的时候不滑（起身那半秒会被扑）
//   飞砖：抱着金塔、五米内有保安追，回身按住抛半秒松手；塔只剩一根时留着，扔完四秒内不再回头
//   打板没有司机：bank 自己会投篮，撞墙进车靠运气，要对准的那种在 tools/story/skills.mjs 里逐个站位扔
import { register } from './core.js';

const mod = (S, id) => S.mods?.list.find((m) => m.id === 'skill/' + id), hyp = Math.hypot, IDLE = { patrol: 1, sleep: 1, nap: 1, gone: 1 };
/** 最近一个在追人的保安 */
const chaser = (S, r) => { let best = null, bd = r; const p = S.player.pos; for (const g of S.guards.list) { if (IDLE[g.state] || g.stun > 0) continue; const d = hyp(g.x - p.x, g.z - p.z); if (d < bd && S.grid.los(p.x, p.z, g.x, g.z, 0.15, { h: 1.15 })) { bd = d; best = g; } } return best; };
/** 架子正面的站位 */
const front = (sh) => [sh.x + Math.sin(sh.yaw || 0) * 0.75, sh.z + Math.cos(sh.yaw || 0) * 0.75];
/** 从头管到尾：绕到看得见架子正面的地方，直着冲，按键上亮出“滑铲”就点；冲到跟前还没亮就算了，留给 bank 慢慢搂 */
const dash = (sl, sh, id) => (S, dt, body) => {
  const b = { move: { x: 0, y: 0 }, run: false, action: false }, p = S.player.pos, [x, z] = front(sh), d = hyp(x - p.x, z - p.z); if (sl.on) return b; if (d < 0.35) { body.drop(id, 20); return b; }
  if (d > 4.5 || !S.grid.los(p.x, p.z, x, z, 0.3)) { body.go(b, x, z); return b; } b.move.x = (x - p.x) / d; b.move.y = -(z - p.z) / d; b.run = true; if (sl.can) body.beat(b, 'action'); return b;
};

register('skill', {
  order: 30, when: (S) => !!(mod(S, 'slide') || mod(S, 'brick')),
  tasks(S, mem, body) { // 手空、包里够装一整把、离得够远冲得起来、时间宽裕、没人追，才专门去滑一趟；冲空了的架子隔二十秒再说
    const P = S.player, sl = mod(S, 'slide'), L = S.level.shelves; if (!sl || sl.on || S.alarm || P.held || P.busy || P.grab || P.bagCap - P.bagSlots < 1.25 || body.left() < 20 || chaser(S, 6)) return [];
    const job = (i) => [{ id: 'slide#' + i, score: 2, play: dash(sl, L[i], 'slide#' + i) }], [k, i] = (body.job?.id || '').split('#'); if (k === 'slide' && L[i]?.n >= 1 && body.t - body.job.t0 < 12) return job(i); // 已经在路上：冲到底，别半道变卦
    if (P.stamina < 35) return []; let best = -1, bd = 16; L.forEach((sh, i) => { if (sh.type !== 'cash' || sh.n < 10 || (body.skip.get('slide#' + i) || 0) > body.t) return; const d = body.dist(...front(sh)); if (d > 3 && d < bd) { bd = d; best = i; } }); return best < 0 ? [] : job(best);
  },
  react(S, mem, dt, body) {
    const P = S.player, sl = mod(S, 'slide'), br = mod(S, 'brick'); mem.cool = Math.max(0, (mem.cool || 0) - dt);
    if (mem.hold > 0) { mem.hold -= dt; const g = mem.at, d = hyp(g.x - P.pos.x, g.z - P.pos.z) || 1; return { move: { x: ((g.x - P.pos.x) / d) * 0.25, y: (-(g.z - P.pos.z) / d) * 0.25 }, throw: mem.hold > 0 }; }
    if (sl?.on) return { move: { x: 0, y: 0 } }; // 滑着、起身：等着
    if (br && P.held?.kind === 'stack' && !P.held.top && P.held.bars.length > 1 && !mem.cool) { const g = chaser(S, 5); if (g) { mem.hold = 0.5 + body.k.react; mem.cool = 4; mem.at = g; return { move: { x: 0, y: 0 }, throw: false }; } } // 反应的那一下不算在按住的时间里
    return null;
  },
});
