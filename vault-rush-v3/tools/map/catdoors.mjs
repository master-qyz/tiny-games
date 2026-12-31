// 六扇猫头门（大活那一件藏在后面）：盒子摆不摆得下、门前有没有空地、那一件从门口走不走得到车尾。用法：node tools/map/catdoors.mjs [--n=每家几副牌]
// 位置在 data/maps/banks.js 每家的 cat:{ at 墙格, face 朝哪 }，左眼那晚的电闸在 data/spots.js 的 BIG_SPOTS。大活那晚照样发牌、只是不放镇店货，所以拿真牌也查一遍。
import { pathToFileURL } from 'node:url';
import { MAPS, BANKS, world, deal, overlap, plen } from './audit.mjs';
import { BIG_SPOTS } from '../../src/data/spots.js';
import { BIGJOBS } from '../../src/data/bigjobs.js';

/** 猫头宽、凸出墙面多少；门前留多深（舌头伸出来 1.2 米，人站旁边）；六样东西各多粗：滚的、抱的、扛的都按最宽的时候算（米） */
const DOOR = { w: 2.2, d: 0.9, clear: 1.6 }, WIDE = { corner: 0.55, savings: 0.5, jewel: 0.42, central: 0.62, museum: 0.82, reserve: 0.78 };
const FACE = { N: [0, -1], S: [0, 1], E: [1, 0], W: [-1, 0] }, HALF = { '%': 0.55, '#': 0.35 };
/** 墙面往外 a 到 b 米、左右各 half 米的一块 */
const slab = (c, [dx, dz], a, b, half) => { const p = [c.x + dx * a, c.x + dx * b], q = [c.z + dz * a, c.z + dz * b]; return dx ? { x0: Math.min(...p), x1: Math.max(...p), z0: c.z - half, z1: c.z + half } : { x0: c.x - half, x1: c.x + half, z0: Math.min(...q), z1: Math.max(...q) }; };
const hits = (G, box) => G.solids.filter((s) => s.on && s.tag !== 'wall' && overlap(s, box) > 0.05).map((s) => s.id || s.tag);

/** 一家一副牌（hand 可以是 null）。返回 { bad, far 那一件到车尾, walk 空手走多远, knife 电闸离门多远 | null, room 门前那块地在哪间 } */
export function check(id, hand = null) {
  const raw = MAPS[id], w = world(raw, hand, { locks: [] }), { G } = w, bad = [], [cx, cz] = raw.cat.at, dir = FACE[raw.cat.face], c = w.p(raw.cat.at), t = HALF[G.at(cx, cz)], name = Object.values(BIGJOBS).find((b) => b.place === id).name[0], r = WIDE[id];
  if (!t) return { bad: [`猫头门 ${raw.cat.at} 不在墙上`] };
  const box = slab(c, dir, t, t + DOOR.d, DOOR.w / 2), a = hits(G, box), b = hits(G, slab(c, dir, t + DOOR.d + 0.02, t + DOOR.d + DOOR.clear, 0.8)); if (a.length) bad.push(`猫头压着 ${a}`); if (b.length) bad.push(`门前被挡 ${b}`);
  for (const q of G.circles) if (overlap({ x0: q.x - q.r, x1: q.x + q.r, z0: q.z - q.r, z1: q.z + q.r }, slab(c, dir, t, t + DOOR.d + DOOR.clear, 0.8)) > 0) bad.push(`门前停着 ${q.tag}`);
  G.solidBox(box.x0, box.z0, box.x1, box.z1, { tag: 'prop', id: 'catdoor', h: 2.5 }); w.touch();
  const s = { x: c.x + dir[0] * (t + DOOR.d + r + 0.5), z: c.z + dir[1] * (t + DOOR.d + r + 0.5) }, far = plen(w.path(s, w.dock, r)), walk = plen(w.path(s, w.dock)); if (!isFinite(far)) bad.push(`${name}（半径 ${r}）走不到车尾`);
  let knife = null; const K = BIG_SPOTS[id]?.knife;
  if (K) { const k = w.p(raw.mirrored ? [G.W - 1 - K[0], K[1]] : K), at = hits(G, { x0: k.x - 0.45, x1: k.x + 0.45, z0: k.z, z1: k.z + 1.2 }); if (at.length) bad.push(`电闸前被挡 ${at}`); knife = plen(w.path(s, { x: k.x, z: k.z + 1 })); if (!(knife > 8 && knife < 20)) bad.push(`电闸离门 ${knife.toFixed(1)}m，太近或者走不到`); }
  return { bad, name, r, far, walk, knife, room: w.areas.at(s.x, s.z)?.id ?? null };
}
/** 空场一遍，再发 n 副大活那晚的牌 */
export function auditCat(id, n = 20) {
  const one = check(id), bad = new Set(one.bad), nights = deal.nightsOf(id); let far = one.far;
  for (let i = 0; i < n; i++) { const hand = deal.build(id, { map: MAPS[id], seed: i * 7919 + 5, night: nights[i % nights.length], tier: 2, plan: { jackOff: true, locks: id === 'corner' ? 0 : 2 } }), q = check(id, hand); far = Math.max(far, q.far); for (const m of q.bad) bad.add(m); if (one.room && hand.locks.includes(one.room)) bad.add(`猫头门在 ${one.room}，那间会上锁`); }
  return { ...one, far, bad: [...bad] };
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  const n = +(process.argv.find((a) => a.startsWith('--n='))?.slice(4) || 20); let bad = 0;
  for (const id of BANKS) { const q = auditCat(id, n); bad += q.bad.length; console.log(`${id}  墙格 ${MAPS[id].cat.at} 朝 ${MAPS[id].cat.face}${q.room ? ` 在 ${q.room} 房` : ''}  ${q.name} 半径 ${q.r}  到车尾最远 ${q.far?.toFixed(1)}m，空手 ${q.walk?.toFixed(1)}m${q.knife ? `  电闸离门 ${q.knife.toFixed(1)}m` : ''}  ${q.bad.join('；') || '通过'}`); }
  console.log(bad ? `${bad} 处问题` : '全部通过'); process.exit(bad ? 1 : 0);
}
