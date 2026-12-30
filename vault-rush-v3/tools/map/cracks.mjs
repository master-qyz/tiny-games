// 裂缝墙（铁锤或定向炸药能打开的那一格）：炸开以后走不走得通、两边有没有东西碍事、断路时能省多少路。用法：node tools/map/cracks.mjs [地点,…] [--n=每家几副牌] [--routes 同起点量近路]
// 炸开 = 那一格墙变成地面。六家银行按真发出来的牌查，四处特殊地点按地图写的查。洞两边各留 1.2 米：炸的人要站，抱着货要拐弯。
import { pathToFileURL } from 'node:url';
import { MAPS, BANKS, SPECIALS, world, deal, clearBoth, plen, judge, stands, spanOf, T } from './audit.mjs';

const SIDE = 1.2, STEP = 1.5; // 洞两边各清多深；量穿过去的路时各站离墙多远
/** 把裂缝那几格换成地面 */
const blown = (raw, c) => ({ ...raw, rows: raw.rows.map((row, z) => [...row].map((ch, x) => { const k = c.dir === 'v' ? z - c.at[1] : x - c.at[0]; return (c.dir === 'v' ? x === c.at[0] : z === c.at[1]) && k >= 0 && k < c.n ? ':' : ch; }).join('')) });
const med = (a) => a.sort((p, q) => p - q)[a.length >> 1];

/** 一张图的全部裂缝。返回 [{ id, at, bad, pass 穿过去的路中位几米, worst 最差几米, save 断路时中位能省几米 | null }] */
export function auditCracks(id, n = 60) {
  const raw = MAPS[id], bank = BANKS.includes(id), nights = bank ? deal.nightsOf(id) : ['plain'];
  return raw.cracks.map((c) => {
    const bad = new Set(), cross = [], save = [], cells = Array.from({ length: c.n }, (_, k) => raw.rows[c.at[1] + (c.dir === 'v' ? k : 0)][c.at[0] + (c.dir === 'v' ? 0 : k)]); if (cells.some((ch) => !'#%'.includes(ch))) bad.add(`${c.at} 不在墙上`);
    for (let i = 0; i < (bank ? n : raw.spots.length); i++) {
      const plan = bank ? { locks: id === 'corner' ? 0 : 2 } : { spot: raw.spots[i] }, hand = deal.build(id, { map: raw, seed: i * 7919 + 3, night: nights[i % nights.length], relic: bank ? 'x' : null, tier: 2, slots: 20, plan });
      const w = world(blown(raw, c), hand, { open: true, locks: [] }), hit = clearBoth(w, c, SIDE); if (hit.length) bad.add(`两边 ${SIDE}m 有 ${hit}`);
      const s = spanOf(w.G, c), [x, z] = c.dir === 'v' ? [STEP, 0] : [0, STEP]; cross.push(plen(w.path({ x: s.x - x, z: s.z - z }, { x: s.x + x, z: s.z + z }, T.carry)));
      if (i < 20 && raw.cuts.length) { // 断路那一刻手里有炸药：新路能短多少
        const t = w.plan.loot.find((l) => l.kind === 'trophy'); if (!t) continue; const old = world(raw, hand, { open: true, locks: [] }), [p] = stands(old, t); if (!p) continue;
        const j = raw.cuts.flatMap((k) => judge(old, k, p)).find((v) => v.ok); if (!j) continue; w.set(j.cut, true); if (j.post !== 'window' && w.bars[j.post]) w.set(j.post, true); save.push(Math.max(0, j.len - plen(w.path(p, w.dock, T.carry))));
      }
    }
    const pass = med(cross), worst = cross.at(-1); if (!(worst < STEP * 2 + 1.5)) bad.add(`穿过去最差要走 ${worst.toFixed(1)}m`);
    return { id: c.id, at: c.at, dir: c.dir, bad: [...bad], pass, worst, save: save.length ? med(save) : null };
  });
}

// 单独量某一副牌的近路。普通搬运从库内货架旁起步；断路从镇店货旁起步，封口和守门按 judge。
// 只动目标这一格。两张图用同一个站位、同一扇窗、同样的闸，抱着重货走到同一处车尾。
export function shortcut(id, c, i) {
  const raw = MAPS[id], nights = deal.nightsOf(id), seed = i * 7919 + 3;
  const hand = deal.build(id, { map: raw, seed, night: nights[i % nights.length], relic: 'x', tier: 2, slots: 20, plan: { locks: id === 'corner' ? 0 : 2 } });
  const w = world(raw, hand, { locks: [] }), v = world(blown(raw, c), hand, { locks: [] }), ways = [];
  const measure = (p, room, cut = '', post = '') => {
    const before = plen(w.path(p, w.dock, T.carry)), after = plen(v.path(p, v.dock, T.carry));
    if (isFinite(before) && isFinite(after)) ways.push({ seed, room, cut, post, before, after, save: before - after });
  };
  w.plan.loot.forEach((l, k) => {
    const room = w.room(k); if (!room) return;
    for (const p of stands(w, l)) if (w.G.free(p.x, p.z, T.carry) && w.areas.at(p.x, p.z)?.id === room) measure(p, room);
  });
  const t = w.plan.loot.find((l) => l.kind === 'trophy'), p = t && stands(w, t)[0];
  if (p) for (const cut of raw.cuts) for (const j of judge(w, cut, p)) if (j.ok) {
    for (const a of [w, v]) { for (const k in a.bars) a.bars[k].on = k === j.cut || (!cut.exit && k === j.post); a.touch(); }
    measure(p, hand.trophyRoom, j.cut, j.post);
  }
  return ways.sort((a, b) => b.save - a.save)[0];
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  const arg = process.argv.slice(2), n = +(arg.find((a) => a.startsWith('--n='))?.slice(4) || 60); let k = 0;
  for (const id of arg.find((a) => !a.startsWith('--'))?.split(',') || [...BANKS, ...SPECIALS]) for (const q of auditCracks(id, n)) { k += q.bad.length; console.log(`${id} ${q.id} (${q.at})${q.dir}  穿过去中位 ${q.pass.toFixed(1)}m 最差 ${q.worst.toFixed(1)}m  ${q.save === null ? '不断路' : `断路时省 ${q.save.toFixed(1)}m`}  ${q.bad.join('；') || '通过'}`); }
  if (arg.includes('--routes')) for (const id of arg.find((a) => !a.startsWith('--'))?.split(',') || BANKS) {
    if (!BANKS.includes(id)) continue;
    for (const c of MAPS[id].cracks) {
      const a = Array.from({ length: n }, (_, i) => shortcut(id, c, i)).filter(Boolean), good = a.filter((q) => q.save >= 6), p = good[0];
      console.log(`${id} ${c.id} (${c.at}) 有近路 ${good.length}/${n} 副` + (p ? `  例如种子 ${p.seed}，${p.room} 库，${p.cut ? '断 ' + p.cut + ' 守 ' + p.post : '平时'}，${p.before.toFixed(1)} → ${p.after.toFixed(1)}m` : ''));
    }
  }
  console.log(k ? `${k} 处问题` : '全部通过'); process.exit(k ? 1 : 0);
}
