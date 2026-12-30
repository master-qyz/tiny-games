// 零号金库两幕和小活三的车库：八处关口走不走得通、拦不拦得住、对的道具比笨办法快多少。用法：node tools/map/zero.mjs [zero1,zero2,drill]
// 门（doors）和矮障碍（low）不是墙格，这里照 heist/finale 的办法另放实心盒：每过一关把那一道收走，再量下一段。
import { pathToFileURL } from 'node:url';
import { MAPS, world, spanOf, boxDist, overlap, plen, T } from './audit.mjs';
import { FINALE } from '../../src/data/tune/story.js';

const RUN = 5.4, CARRY = 4.4, SLOW = FINALE.slow; // 空手、提着东西跑多快（米/秒）
const CART = 1.15, YARD = [3, 3.6];              // 金猫底板车的半径（米）；第一幕院子里下车那一点（格）

/** 建一幕。q.len(a, b, 半径) 量路（走不到或停在一米二以外 = Infinity），q.free 站不站得下，q.set 收放一道门或矮障碍 */
function load(id) {
  const raw = MAPS[id], w = world({ ...raw, rooms: [], cuts: [] }), { G } = w, bad = [], lines = [], pt = (c) => (Array.isArray(c) ? w.p(c) : c), solid = {};
  if (new Set(raw.rows.map((r) => r.length)).size > 1) bad.push('每行宽度不一样');
  const S = G.solids.filter((s) => s.tag === 'prop' || s.tag === 'wall'); for (let i = 0; i < S.length; i++) for (let j = i + 1; j < S.length; j++) if ((S[i].tag === 'prop' || S[j].tag === 'prop') && overlap(S[i], S[j]) > 0.06 && !(S[i].id === 'counter' && S[j].id === 'counter')) bad.push(`重叠 ${S[i].id || S[i].tag} × ${S[j].id || S[j].tag}`);
  for (const d of raw.doors) if (d.kind !== 'cat') { const s = spanOf(G, d); solid[d.id] = G.solidBox(s.x0, s.z - 0.35, s.x1, s.z + 0.35, { tag: 'zdoor', id: d.id, h: 3 }); }
  for (const l of raw.low) { const [a, b, c, d] = l.box; solid[l.id] = G.solidBox(G.X(a), G.Z(b), G.X(c), G.Z(d), { tag: 'low', id: l.id, h: l.h }); } w.touch();
  return {
    raw, G, bad, lines, solid, pt, gate: Object.fromEntries(raw.gates.map((g) => [g.id, g])), set: (list, on) => w.set([].concat(list).map((k) => solid[k]), on),
    len(a, b, r = T.man) { const p = pt(a), q = pt(b), path = w.path(p, q, r); if (!path) return Infinity; const e = path.at(-1); return Math.hypot(e.x - q.x, e.z - q.z) > 1.2 ? Infinity : plen(path) + Math.hypot(path[0].x - p.x, path[0].z - p.z); },
    free: (c, r = T.man) => { const { x, z } = pt(c); return '.:;,'.includes(G.floorAt(x, z)) && G.solids.every((s) => !s.on || boxDist(s, x, z) >= r - 0.02); },
    /** 这几个点都要站得下 */
    room(name, list, r) { for (const c of list) if (c && !this.free(c, r)) bad.push(`${name} ${c} 被占`); }, need: (ok, s) => { if (!ok) bad.push(s); }, note: (s) => lines.push(s),
  };
}
const secs = (m, v = RUN) => m / v;

const ACT = {
  /** 小活三：三位街坊站得下，纸箱猫拖得到拖车 */
  drill() {
    const q = load('drill'), { raw, gate } = q; for (const g of raw.gates) q.room(g.id, [g.at, g.friend, ...(g.guards || [])], 0.35); q.room('出生点', [raw.spawn]); q.room('纸箱猫', [gate.rope.cat], CART);
    const l = q.len(gate.rope.cat, raw.goal, CART); q.need(isFinite(l), '纸箱猫拖不出去'); q.note(`纸箱猫到拖车 ${l.toFixed(0)}m，一个人拖 ${secs(l, 2.6).toFixed(0)} 秒`); return q;
  },
  /** 第一幕：每道关都真拦得住，过了就通；会扔的够得到踏板；排队绕得够远 */
  zero1() {
    const q = load('zero1'), { raw, gate: g, solid } = q, st = YARD; for (const v of raw.gates) q.room(v.id, [v.at, v.friend], 0.35); raw.patrol.forEach((w, i) => q.room(`巡逻 ${i}`, w)); q.room('睡着的保安', g.nap.sleepers, 0.3);
    q.need(!isFinite(q.len(st, g.keys.at)), '水池没拦住'); const pool = solid.pool.x1 - solid.pool.x0, reach = q.pt(g.plate.plate).x - solid.pool.x0; q.need(reach <= FINALE.plate.far, `踏板离池边 ${reach.toFixed(1)}m，带锅也扔不到`); q.note(`水池宽 ${pool.toFixed(1)}m，踏板离池边 ${reach.toFixed(1)}m；趟水 ${(pool / SLOW.pool).toFixed(0)} 秒`);
    q.set('pool', false); const a = q.len(st, g.keys.at); q.need(isFinite(a), '过了水池走不到六把锁'); q.need(!isFinite(q.len(st, g.queue.at)), '六锁门没拦住'); const k = q.len([g.keys.board[0], 10.2], g.keys.lock); q.note(`院子到六把锁 ${a.toFixed(0)}m；钥匙板到锁 ${k.toFixed(1)}m，空手六趟 ${(6 * (secs(2 * k) + 0.45)).toFixed(0)} 秒，托盘一趟 ${(secs(k, 4.2) + 4.7).toFixed(0)} 秒`);
    q.set('keys', false); const rails = ['rail1', 'rail2', 'rail3'], far = q.len(g.queue.at, g.queue.out); q.set(rails, false); const near = q.len(g.queue.at, g.queue.out); q.need(isFinite(far) && far > 80, `排队栏杆只绕 ${far.toFixed(0)}m，不够远`); q.note(`排队绕 ${far.toFixed(0)}m ${secs(far, CARRY).toFixed(0)} 秒，炸开 ${near.toFixed(0)}m ${(secs(near) + 3).toFixed(0)} 秒`);
    const nap = (g.nap.line[1] - g.nap.line[0]) * 2, end = q.len(g.nap.at, raw.goal), v = (SLOW.nap.v * SLOW.nap.go) / (SLOW.nap.go + SLOW.nap.stop); q.need(isFinite(end), '走不到猫头大门'); q.note(`值班室要安静走 ${nap.toFixed(0)}m：跟着呼噜 ${secs(nap, v).toFixed(0)} 秒，软垫直走 ${secs(nap, 3.9).toFixed(0)} 秒`); return q;
  },
  /** 第二幕：猫拖得出去，配重推得直，双开关一个人按不过来 */
  zero2() {
    const q = load('zero2'), { raw, gate: g, G } = q; q.room('出生点', [raw.spawn]); for (const v of raw.gates) q.room(v.id, [v.at, v.friend], 0.35); q.room('猫', g.three.cats, CART); q.room('配重块', [g.block.block], g.block.r); q.room('踏板', [g.block.plate], 0.8); q.room('操练路点', [...g.march.loop, g.march.rest]); q.room('椅子', [g.twin.chair], 0.35);
    q.need(!isFinite(q.len(g.three.cats[1], raw.goal)), '猫厅没关住'); q.set('hall', false); const out = [15.5, 21.6]; q.need(!isFinite(q.len(out, g.twin.at, CART)), '吊闸没拦住');
    const a = q.pt(g.block.block), b = q.pt(g.block.plate), d = Math.hypot(a.x - b.x, a.z - b.z); q.need(G.los(a.x, a.z, b.x, b.z, g.block.r), '配重块推不直'); q.note(`配重推 ${d.toFixed(1)}m：空手 ${secs(d, SLOW.block).toFixed(0)} 秒，地牛 ${(secs(d, 2.6) + 1).toFixed(0)} 秒`);
    q.set('lift', false); q.need(!isFinite(q.len(out, g.march.at, CART)), '双开关门没拦住'); const e = q.len([1.6, 13], [18.4, 13]); q.need(secs(e) > SLOW.twin * 2, '两个开关离得太近，一个人就按得过来'); q.note(`两个开关相距 ${e.toFixed(0)}m，跑一趟 ${secs(e).toFixed(1)} 秒，门只等 ${SLOW.twin} 秒`);
    q.set('twin', false); const far = Math.max(...g.three.cats.map((c) => q.len(c, raw.goal, CART))); q.need(isFinite(far), '有一只猫拖不出去'); q.note(`金猫到拖车最远 ${far.toFixed(0)}m：一个人拖 ${secs(far, FINALE.act2.v).toFixed(0)} 秒`);
    let r = CART; while (r < 2.4 && isFinite(q.len(g.three.cats[0], raw.goal, r + 0.05))) r += 0.05; q.need(r >= CART + 0.15, `一路最窄只有 ${(r * 2).toFixed(1)}m`); q.note(`一路最窄净宽 ${(r * 2).toFixed(1)}m，底板车 ${(CART * 2).toFixed(1)}m`); return q;
  },
};
export const ZERO = Object.keys(ACT);
/** 一幕的问题和量出来的数：{ bad, lines } */
export const auditZero = (id) => { const { bad, lines } = ACT[id](); return { bad, lines }; };

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  let n = 0; for (const id of process.argv[2]?.split(',') || ZERO) { const { bad, lines } = auditZero(id); n += bad.length; console.log(id); for (const s of lines) console.log('  ' + s); for (const s of bad) console.log('  ✗ ' + s); }
  console.log(n ? `${n} 处问题` : '全部通过'); process.exit(n ? 1 : 0);
}
