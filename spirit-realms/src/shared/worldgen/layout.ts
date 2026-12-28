/** 旧图（岛的核心）布局：落点 → 平整 → 主路 → 小径 → 构件。随机数的次序不可改动：老存档的房屋、田地、宝箱都认这份地形。外圈见 isle.ts */
import type { WorldDef } from '../types';
import { getNode } from '../data';
import { TAU, hyp, lerp } from '../math';
import { Gen } from './field';
import { STYLES, type Style } from './styles';
import { arena, camp, roadLamps, ruin, shrine } from './decor';

/** 不住在营地里的 NPC */
const NPC_SPOT: Record<string, 'water' | 'rift'> = { npc_jiangsou: 'water', npc_dushu: 'water', npc_wuxiang: 'rift' };

export function* buildCore(def: WorldDef, seed: number): Generator<void, { g: Gen; st: Style }> {
  const g = new Gen(def, seed, 0), st = yield* STYLES[def.terrain.style](g), rng = g.rng, W = def.terrain.water, H = g.half;
  const level = (x: number, z: number, r: number) => { const y = g.mean(x, z, r); return W !== null && def.terrain.style !== 'chasm' ? Math.max(y, W + 1.1) : y; };
  const taken: { x: number; z: number; r: number }[] = [], rough = (r: number) => (x: number, z: number) => g.rough(x, z, r) + rng.next() * 1.5;
  /** 逐步放宽地找点；essential 保证一定返回 */
  const pick = (cx: number, cz: number, r0: number, r1: number, r: number, gap: number, essential = false): [number, number] | null => {
    for (let k = 0; k < 6; k++) { const p = g.find(cx, cz, Math.max(0, r0 * (1 - k * 0.12)), r1 + k * 16, st.ok, taken.map(t => ({ x: t.x, z: t.z, r: t.r + r + gap * (1 - k * 0.15) })), rough(Math.min(r, 14)), 30); if (p) return p; }
    if (!essential) return null; for (let i = 0; i < 4000; i++) { const x = rng.range(-H, H) * 0.8, z = rng.range(-H, H) * 0.8; if (st.ok(x, z) && taken.every(t => hyp(t.x - x, t.z - z) > t.r + r)) return [Math.round(x), Math.round(z)]; }
    return [Math.round(cx), Math.round(cz)];
  };
  const put = (p: [number, number], r: number, pad: number, blend: number) => { taken.push({ x: p[0], z: p[1], r }); g.pad(p[0], p[1], pad, blend, level(p[0], p[1], pad)); return p; };
  // 出生点与星门同处一片广场
  const sp = st.spawn ? (g.find(st.spawn[0], st.spawn[1], 0, 26, st.ok, [], rough(12)) ?? st.spawn) : pick(0, 0, 0, 34, 20, 0, true)!; put(sp, 19, 18, 12);
  const toC = Math.atan2(-sp[0], -sp[1]) + rng.range(-0.8, 0.8), gate: [number, number] = [sp[0] + Math.sin(toC) * 11, sp[1] + Math.cos(toC) * 11];
  g.poi('spawn', sp[0] - Math.sin(toC) * 3, sp[1] - Math.cos(toC) * 3, 6); g.poi('gate', gate[0], gate[1], 4.5);
  const boss = st.boss ? st.boss : pick(sp[0], sp[1], 150, 225, 26, 14, true)!; put(boss, 27, 23.5, 15); g.poi('boss', boss[0], boss[1], 22, def.boss?.sp); yield;
  // 主线地标
  const near = def.terrain.style === 'skyisles' ? 1.35 : 1, main: { x: number; z: number }[] = [{ x: boss[0], z: boss[1] }], put2 = (kind: Parameters<Gen['poi']>[0], r0: number, r1: number, r: number, pad: number, id?: string, essential = true, gap = 12) => { const p = pick(sp[0], sp[1], r0 * near, r1 * near, r, gap, essential); if (!p) return null; put(p, r + 1, pad, 10); const q = g.poi(kind, p[0], p[1], r, id); main.push(q); return q; };
  const cp = put2('camp', 42, 66, 14, 14.5)!; put2('altar', 48, 100, 7, 7.5); const rf = put2('rift', 95, 150, 8, 9)!; yield;
  // NPC：首位守在出生广场，其余在营地；个别按身份落在水边/裂隙旁
  const npc = (id: string, cx: number, cz: number, a: number, d: number) => g.poi('npc', cx + Math.sin(a) * d, cz + Math.cos(a) * d, 1, id, { rot: a + Math.PI }); let inCamp = 0; const campers = def.npcs.filter((id, i) => i > 0 && !NPC_SPOT[id]).length;
  def.npcs.forEach((id, i) => {
    const spot = NPC_SPOT[id]; if (!i && !spot) { npc(id, sp[0], sp[1], toC + 1.5, 9); return; } if (spot === 'rift') { npc(id, rf.x, rf.z, Math.atan2(sp[0] - rf.x, sp[1] - rf.z) + 0.8, 6); return; }
    const shore = spot === 'water' ? g.find(sp[0], sp[1], 24, 130, st.ok, taken.map(t => ({ ...t, r: t.r + 10 })), (x, z) => { let m = 60; for (let q = 4; q < 60; q += 4) { for (let w = 0; w < 8; w++) if (g.height(x + Math.sin(w * TAU / 8) * q, z + Math.cos(w * TAU / 8) * q) < W! - 0.3) { m = q; q = 99; break; } } return m + hyp(x - sp[0], z - sp[1]) * 0.08; }, 160) : null;
    if (shore) { put(shore, 4, 4, 6); main.push(g.poi('npc', shore[0], shore[1], 3, id, { rot: Math.atan2(sp[0] - shore[0], sp[1] - shore[1]) })); return; }
    npc(id, cp.x, cp.z, (inCamp++ + 0.5) / Math.max(1, campers) * TAU + 0.6, cp.r * 0.42);
  });
  yield; for (let i = 0; i < 4; i++) { put2('ruin', 70, 200, i < 2 ? 13 : 10, i < 2 ? 12 : 9, undefined, false, 8); yield; } for (let i = 0; i < 2; i++) put2('raider', 110, 205, 8, 8.5, undefined, false, 14);
  // 机关与宝箱：小径可达
  const minor: { x: number; z: number }[] = [], small = (kind: 'lock' | 'chest', r0: number, r1: number, r: number, id: string) => { const p = pick(sp[0], sp[1], r0, r1, r, 9); if (!p) return; put(p, r, r + 0.4, 5); minor.push(g.poi(kind, p[0], p[1], r, id)); };
  for (const n of def.nodes) if (getNode(n.id)?.kind === 'lock' || n.id.startsWith('lock_')) for (let i = 0; i < n.n; i++) { small('lock', lerp(36, 90, i / Math.max(1, n.n)), 215, 4, n.id); yield; }
  for (let i = 0; i < 9; i++) { small('chest', 40 + i * 9, 225, 2, i % 3 === 2 ? 'chest_old' : 'chest_wild'); yield; }
  g.applyPads(); yield; yield* g.roads(sp && { x: sp[0], z: sp[1] }, main, st.road); yield* g.roads({ x: sp[0], z: sp[1] }, minor, { ...st.road, width: def.terrain.style === 'archipelago' ? 4 : 2.4, blend: def.terrain.style === 'skyisles' ? 2.4 : 4.5, grade: 0.55, trail: true });
  // 平地再压一次，消除道路边缘对平台的侵蚀
  for (const p of g.pads) p.y = lerp(p.y, g.mean(p.x, p.z, Math.max(1.5, p.r * 0.3)), 0.5); yield; g.applyPads(); yield;
  yield* g.setBiomes(st.biome);
  for (const p of [...g.pois]) {
    if (p.kind === 'ruin') { ruin(g, p.x, p.z, p.r); const c = rng.next() * TAU; g.poi('chest', p.x + Math.sin(c) * 2, p.z + Math.cos(c) * 2, 1, 'chest_old'); }
    else if (p.kind === 'camp') camp(g, p.x, p.z, p.r); else if (p.kind === 'raider') camp(g, p.x, p.z, p.r, true); else if (p.kind === 'boss') arena(g, p.x, p.z, p.r); else if (p.kind === 'altar') shrine(g, p.x, p.z, p.r + 1);
    else if (p.kind === 'gate') for (const s of [-1, 1]) g.stand('lantern_post', p.x + Math.cos(toC) * s * 6, p.z - Math.sin(toC) * s * 6, 0.16, 0.16, 3.4, { walk: false });
    else if (p.kind === 'rift') { shrine(g, p.x, p.z, p.r + 1, 'pillar_broken'); const y = g.height(p.x, p.z); g.solid('rift_ring', p.x, p.z, 3.4, 0.6, y, y + 6.6, { decor: true }); }
  }
  yield; st.dress(); yield; roadLamps(g); return { g, st };
}
