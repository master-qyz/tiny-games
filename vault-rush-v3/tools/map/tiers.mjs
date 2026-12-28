// 二、三档十二条规矩的摆位（data/spots.js 的 TIERS）：坐标压不压东西、挡不挡路、绕不绕得开。用法：node tools/map/tiers.mjs [地点,…]
//   ways 多出来的人走的圈：每个点站得下、一圈走得通        at + r 多出来的东西（狗窝、配重架）：不压东西、走得到
//   rects 铺在地上的（会响的砖、传送带、地秤）：不压东西；over:true 是盖着别的东西铺的；avoid:true 不踩它也去得了每一间
//   solid 落下来就是实心的（柜台卷帘）、turn 转门关上的那一道：落下以后每间房还去得了
import { pathToFileURL } from 'node:url';
import { MAPS, BANKS, world, rectOf, spanOf, overlap, plen } from './audit.mjs';
import { TIERS } from '../../src/data/spots.js';

const over = (G, q) => G.solids.filter((s) => s.on && s.tag !== 'window' && overlap(s, q) > 0.05).map((s) => s.id || s.tag);
const around = (p, r) => ({ x0: p.x - r, x1: p.x + r, z0: p.z - r, z1: p.z + r });
/** 从正门走到每间房正中间各多远，走不到的列出来 */
const rooms = (w) => w.raw.rooms.map((r) => ({ r, len: plen(w.path(w.G.start, w.p([(r.r[0] + r.r[2]) / 2, (r.r[1] + r.r[3]) / 2]))) }));

/** 一家的全部规矩。返回 { bad:[…], lines:[说明…] } */
export function auditTiers(id) {
  const raw = MAPS[id], w = world(raw), bad = [], lines = [], base = rooms(w), say = (s) => bad.push(s);
  const block = (k, boxes, what) => { const q = world(raw); for (const b of boxes(q.G)) q.G.solidBox(b.x0, b.z0, b.x1, b.z1, { tag: k, h: 2.4 }); q.touch(); const now = rooms(q); let worst = 0; now.forEach((v, i) => { worst = Math.max(worst, v.len - base[i].len); if (!isFinite(v.len)) say(`${k} ${what}去不了${v.r.name[0]}`); }); lines.push(`${k} ${what}：每间都去得了，最多多走 ${worst.toFixed(1)}m`); };
  for (const [k, t] of Object.entries(TIERS[id])) {
    for (const way of t.ways || []) { let lap = 0; way.forEach((c, i) => { const p = w.p(c), hit = over(w.G, around(p, 0.4)); if (hit.length) say(`${k} 路点 ${c} 压着 ${hit}`); lap += plen(w.path(p, w.p(way[(i + 1) % way.length]))); }); if (!isFinite(lap)) say(`${k} 走不成一圈`); lines.push(`${k} 走一圈 ${lap.toFixed(1)}m`); }
    for (const c of t.at || []) { const p = w.p(c), hit = over(w.G, around(p, t.r || 0.5)), len = plen(w.path(w.G.start, p)); if (hit.length) say(`${k} 的位置 ${c} 压着 ${hit}`); if (!isFinite(len)) say(`${k} 的位置 ${c} 走不到`); lines.push(`${k} 在 ${c}，离正门 ${len.toFixed(1)}m`); }
    for (const r of t.rects || []) { const q = rectOf(w.G, r), hit = t.over ? [] : over(w.G, q); if (hit.length) say(`${k} 那块 ${r} 压着 ${hit}`); if (!(q.x1 > q.x0 && q.z1 > q.z0)) say(`${k} 那块 ${r} 写反了`); }
    if (t.solid) block(k, (G) => t.solid.map((r) => rectOf(G, r)), '落下以后');
    if (t.avoid) block(k, (G) => t.rects.map((r) => rectOf(G, r)), '一块不踩');
    for (const [, shut] of t.turn || []) block(k, (G) => { const s = spanOf(G, shut); return [{ ...s, z0: s.z - 0.3, z1: s.z + 0.3 }]; }, `关上 ${shut.at} 那道时`);
  }
  return { bad, lines };
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  let n = 0; for (const id of process.argv[2]?.split(',') || BANKS) { const { bad, lines } = auditTiers(id); n += bad.length; console.log(id); for (const s of lines) console.log('  ' + s); for (const s of bad) console.log('  ✗ ' + s); }
  console.log(n ? `${n} 处问题` : '全部通过'); process.exit(n ? 1 : 0);
}
