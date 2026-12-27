import { beforeAll, describe, expect, it } from 'vitest';
import { TECH_INFO } from '../src/core/types';
import type { RegionId, SpeciesId, Tech } from '../src/core/types';
import { BOTTLES, bottleFlag, nextBottle } from '../src/data/bottles';
import { BANNERS, DIALOGS, say } from '../src/data/dialogs';
import { HOME_IDS } from '../src/data/home';
import { SHIPS, SHIP_IDS } from '../src/data/ids';
import { FISH_KEEPER, NPCS, NPC_LIST } from '../src/data/npcs';
import { CHAPTERS, chapterOf, countCatch, FINDS, flagOk, goalNeed, idleOf, L, MAIN, npcAt, playLines, QUEST_MAP, QUESTS, sameHarbor, SIDE } from '../src/data/quests';
import type { Goal, Line, QuestDef } from '../src/data/quests';
import { ask, awayText, defNow, jump, when } from '../src/data/quests/text';
import { isleUp, REGIONS, REGION_LIST } from '../src/data/regions';
import { SPECIES, SPECIES_MAP } from '../src/data/species';
import { createProgress, newSave, useBuild } from '../src/sim/progress';
import type { Progress, Save } from '../src/sim/progress';
import { eaters } from '../src/world/ecology';
import { slotOf } from '../src/world/env';
import { bucket, createPrologue } from '../src/game/prologue';
import { lint } from '../tools/textrules';
import { at as rodAt, BUILD, fish, result } from './progress.fixture';

const zoneOf = (r: RegionId, z: string) => REGIONS[r].zones.find((x) => x.id === z);
const isleOf = (r: RegionId, h: string) => REGIONS[r].islands.find((x) => x.id === h && x.harbor);
const talks: [string, Line[]][] = [
  ...QUESTS.flatMap((q): [string, Line[]][] => [[q.id + ':intro', q.intro ?? []], [q.id + ':outro', q.outro ?? []], ...q.steps.map((s, i): [string, Line[]] => [`${q.id}:${i}`, s.lines ?? []]), ...(q.later ? [[q.id + ':intro:later', q.later.intro ?? []] as [string, Line[]], ...Object.entries(q.later.steps ?? {}).map(([i, s]): [string, Line[]] => [`${q.id}:${i}:later`, s.lines ?? []])] : [])]),
  ...Object.entries(DIALOGS),
];
/** 主循环立的旗标（隐藏的 Legends 见面、应声时立），任务数据里找不到来处 */
const BY_GAME = /^(s10_yx_|yx_|nm_)/;
/** 还没改写成英文的条目（支线、漂流瓶另有人在写）：先不按英文的规矩量，改完自动就管上了；余量由 tests/cjk-pending.json 盯着 */
const CJK = /\p{Script=Han}/u;
const LORDS = SPECIES.filter((s) => s.tier === 9), GIANTS = SPECIES.filter((s) => s.tier === 10);
const main = (n: number) => MAIN.filter((q) => q.chapter === n);

describe('任务：引用与依赖', () => {
  it('数量与章节', () => {
    expect(MAIN.length).toBeGreaterThanOrEqual(58); expect(SIDE.length).toBeGreaterThanOrEqual(76);
    for (let n = 1; n <= 9; n++) { expect(main(n).length, `第${n}章`).toBeGreaterThanOrEqual(6); expect(main(n).length).toBeLessThanOrEqual(8); }
    expect(CHAPTERS.map((c) => c.region)).toEqual(REGION_LIST.map((r) => r.id)); expect(QUEST_MAP.size).toBe(QUESTS.length);
  });
  it('人、地、鱼、船、物件都存在', () => {
    const bad: string[] = [];
    for (const q of [...QUESTS, ...QUESTS.filter((x) => x.later).map((x) => defNow(x, { [x.later!.flag]: 1 }))]) {
      const no = (x: string) => bad.push(`${q.id} ${x}`);
      if (q.giver && !NPCS[q.giver]) no('giver ' + q.giver); if (!q.steps.length) no('没有步骤');
      if (q.reward.ship && !(SHIP_IDS as readonly string[]).includes(q.reward.ship)) no('船'); if (q.reward.soul && !SPECIES_MAP.has(q.reward.soul)) no('魄'); if (q.reward.unlock && !REGIONS[q.reward.unlock]) no('海域');
      for (const s of q.steps) {
        const g = s.goal as Goal & { sp?: string; end?: string; region?: RegionId; zone?: string; harbor?: string };
        for (const id of [g.sp, g.end]) if (id && !SPECIES_MAP.has(id)) no('鱼 ' + id);
        if (g.g === 'talk' && !NPCS[g.npc]) no('人 ' + g.npc); if (g.g === 'find' && !FINDS[g.id]) no('物 ' + g.id); if (g.g === 'ship' && !(g.id in SHIPS)) no('船 ' + g.id); if (g.g === 'build' && !(HOME_IDS as readonly string[]).includes(g.id)) no('建筑 ' + g.id); if (g.g === 'tech' && !(g.tech in TECH_INFO)) no('手法');
        const r = g.region ?? s.at?.region ?? q.region; if (g.zone && !zoneOf(s.at?.region ?? r, g.zone)) no('钓点 ' + g.zone); if (g.harbor && !isleOf(r, g.harbor)) no('港 ' + g.harbor);
        if (s.at?.zone && !zoneOf(s.at.region, s.at.zone)) no('标记钓点 ' + s.at.zone); if (s.at?.harbor && !isleOf(s.at.region, s.at.harbor)) no('标记港 ' + s.at.harbor);
        if (!s.text || [...s.text].length > (q.kind === 'main' ? 72 : 110)) no('步骤提示过长：' + s.text);
      }
    }
    expect(bad).toEqual([]);
    const used = new Set(QUESTS.flatMap((q) => q.steps.flatMap((s) => (s.goal.g === 'find' ? [s.goal.id] : [])))); expect(Object.keys(FINDS).filter((k) => !used.has(k))).toEqual([]);
  });
  it('指定的鱼，指定的地方、时辰里真的有', () => {
    const bad: string[] = [];
    for (const q of QUESTS) for (const s of q.steps) {
      const g = s.goal; if (g.g !== 'catch' && g.g !== 'free' && g.g !== 'giant') continue; const id = g.sp, r = s.at?.region ?? q.region;
      if (id) {
        const d = SPECIES_MAP.get(id)!; if (!d.regions.includes(r)) bad.push(`${q.id} ${d.name} 不在 ${r}`); const z = s.at?.zone && zoneOf(r, s.at.zone); if (z && d.zones?.length && !d.zones.includes(z.kind) && d.tier < 10) bad.push(`${q.id} ${d.name} 不在 ${z.name}（${z.kind} / ${d.zones.join(' ')}）`);
        if ('sizeMin' in g && g.sizeMin && d.len[1] < g.sizeMin) bad.push(q.id + ' 尺寸太大'); if ('sizeMax' in g && g.sizeMax && d.len[0] > g.sizeMax) bad.push(q.id + ' 尺寸太小');
      } else if (g.g === 'catch' || g.g === 'free') { const pool = SPECIES.filter((d) => d.regions.includes(r) && d.tier < 9 && d.tier >= (g.tierMin ?? 0) && d.tier <= ((g as { tierMax?: number }).tierMax ?? 99) && (!g.clan || d.clan === g.clan) && (!g.sizeMax || d.len[0] < g.sizeMax)); if (pool.length < ('kinds' in g && g.kinds ? g.n + 1 : 2)) bad.push(`${q.id} 可选的鱼太少 ${pool.length}`); }
    }
    expect(bad).toEqual([]);
  });
  it('时辰与天气等得到：锁了天色的海，不许要别的时辰', () => {
    const bad: string[] = [];
    for (const q of QUESTS) q.steps.forEach((s, i) => {
      const g = s.goal as Goal & { slot?: string; weather?: string[]; region?: RegionId; cond?: { slot?: string; weather?: string[] } }, R = REGIONS[g.region ?? s.at?.region ?? q.region], c = { ...g.cond, ...(g.slot && { slot: g.slot }), ...(g.weather && { weather: g.weather }) }, lock = R.sky.lockTime;
      if (c.weather && !c.weather.some((w) => R.weather.some((x) => x.id === w))) bad.push(`${q.id}:${i} ${R.name}没有这种天气`);
      if (lock !== undefined && c.slot && slotOf(lock) !== c.slot) bad.push(`${q.id}:${i} ${R.name}天色锁在 ${lock} 点`); // 钟点按 clock 走，锁海里也等得到
    });
    expect(bad).toEqual([]);
  });
  it('依赖指向真实任务且无环；旗标都有来处', () => {
    const state = new Map<string, number>(), walk = (id: string, path: string[]) => {
      const q = QUEST_MAP.get(id); expect(q, `${path.join('→')}→${id}`).toBeTruthy(); if (state.get(id) === 2) return; expect(state.get(id), '有环 ' + [...path, id].join('→')).not.toBe(1);
      state.set(id, 1); for (const d of q!.need?.done ?? []) walk(d, [...path, id]); state.set(id, 2);
    };
    for (const q of QUESTS) walk(q.id, []);
    const set = new Set<string>(['opening_done', ...LORDS.concat(GIANTS).map((s) => 'giant_' + s.id), ...BOTTLES.map(bottleFlag), ...QUESTS.flatMap((q) => q.reward.flags ?? []), ...talks.flatMap(([, ls]) => ls.flatMap((l) => (l.choices ?? []).flatMap((c) => (c.flag ? [c.flag.split('=')[0]!] : []))))]);
    const want: [string, string][] = [
      ...QUESTS.flatMap((q) => (q.need?.flags ?? []).map((f): [string, string] => [q.id, f])), ...BOTTLES.flatMap((b): [string, string][] => (b.need ? [[b.id, b.need]] : [])),
      ...talks.flatMap(([id, ls]) => ls.flatMap((l) => (l.if ?? '').split(' ').filter(Boolean).map((f): [string, string] => [id, f]))),
      ...NPC_LIST.flatMap((n) => [...(n.idleBy ?? []).map((x) => x.flag), ...(n.moves ?? []).map((x) => x.flag)].flatMap((f) => (f ?? '').split(' ').filter(Boolean)).map((f): [string, string] => [n.id, f])),
    ];
    expect(want.filter(([, f]) => !set.has(f.replace('!', '')) && !BY_GAME.test(f.replace('!', '')))).toEqual([]);
  });
  it('每章都有新东西到手，每海都能依次打开', () => {
    for (let n = 1; n <= 9; n++) expect(main(n).some((q) => q.reward.unlock || q.reward.ship || q.reward.soul || q.reward.flags?.some((f) => /^part_|^ending|^debt/.test(f))), `第${n}章`).toBe(true);
    expect(MAIN.flatMap((q) => q.reward.unlock ?? [])).toEqual(REGION_LIST.slice(1).map((r) => r.id));
    for (const l of LORDS) expect(MAIN.some((q) => q.steps.some((s) => s.goal.g === 'catch' && s.goal.sp === l.id)), l.name).toBe(true);
    for (const l of GIANTS) expect(MAIN.some((q) => q.steps.some((s) => s.goal.g === 'giant' && s.goal.sp === l.id)), l.name).toBe(true);
  });
  it('支线不是换皮：要的数量少，花样多', () => {
    for (const q of SIDE) for (const s of q.steps) if (s.goal.g === 'catch' || s.goal.g === 'free') expect(s.goal.n, q.id).toBeLessThanOrEqual(3);
    const kinds = new Set(SIDE.flatMap((q) => q.steps.map((s) => s.goal.g))); expect(kinds.size).toBeGreaterThanOrEqual(8);
    const plain = SIDE.filter((q) => q.steps.every((s) => s.goal.g === 'catch' && Object.keys(s.goal).length <= 3)); expect(plain.map((q) => q.id)).toEqual([]);
    const lines = new Map<string, number>(); for (const q of SIDE) if (q.line) lines.set(q.line, (lines.get(q.line) ?? 0) + 1); expect([...lines.values()].filter((v) => v >= 3).length).toBeGreaterThanOrEqual(8);
  });
});

/** 海主要由活饵请出，且受剧情旗标把门：任务点名时必须真的会来 */
const eatersOpen = (p: Progress, lord: SpeciesId, r: RegionId) => SPECIES.some((prey) => prey.tier < 9 && prey.regions.includes(r) && eaters(prey, r, p.seaFlags()).some((x) => x.id === lord));
/** 照着任务提示一步步做：能走到的地方、见得着的人、钓得到的鱼，才算数 */
function act(p: Progress, q: QuestDef, step: number, late = false) {
  const s = defNow(q, p.s.flags).steps[step]!, g = s.goal, S = p.s as Save, region = ('region' in g && g.region) || s.at?.region || q.region, zone = ('zone' in g && g.zone) || s.at?.zone;
  expect(S.unlocked, `${q.id}:${step} 要去还没开的 ${region}`).toContain(region);
  if (g.g === 'talk') {
    // 行踪不明的人（gone）只在任务写明的那座港口等你，见 game/story.ts 的 peopleAt
    const w = npcAt(NPCS[g.npc]!, S.flags) ?? (s.at?.region && s.at.harbor ? { region: s.at.region, harbor: s.at.harbor } : null); expect(w, `${q.id}:${step} ${g.npc} 不在任何港口`).toBeTruthy(); expect(S.unlocked, `${q.id}:${step} 见不到 ${g.npc}`).toContain(w!.region);
    if (s.at?.harbor && !late) { expect(sameHarbor(w!.harbor, s.at.harbor), `${q.id}:${step} ${g.npc} 在 ${w!.harbor}，提示写着 ${s.at.harbor}`).toBe(true); expect(w!.region === s.at.region || sameHarbor(w!.harbor, s.at.harbor)).toBe(true); }
    p.run({ c: 'talk', npc: g.npc }); return;
  }
  const hours = 'hours' in g ? g.hours : undefined, h = hours ? (hours[0] + (hours[1] > hours[0] ? (hours[1] - hours[0]) / 2 : 0.1)) % 24 : 'slot' in g && g.slot ? { dawn: 5.5, day: 12, dusk: 17.6, night: 22 }[g.slot] : 12; S.time = h; S.region = region;
  const env = { time: h, ...('slot' in g && g.slot ? { slot: g.slot } : {}), weather: ('weather' in g && g.weather?.[0]) || ('clear' as const) }, at = rodAt(region, zone, { region, ...env });
  const pool = SPECIES.filter((d) => d.regions.includes(region) && d.tier < 9);
  switch (g.g) {
    case 'catch': case 'free': {
      if (g.sp && SPECIES_MAP.get(g.sp)!.tier === 9) expect(eatersOpen(p, g.sp, region), `${q.id} 要钓 ${g.sp}，生态却不放它出来`).toBe(true);
      const c = g as Extract<Goal, { g: 'catch' }>, ok = pool.filter((d) => d.tier >= (c.tierMin ?? 0) && d.tier <= (c.tierMax ?? 9) && (!c.clan || d.clan === c.clan)), left = g.g === 'free' && g.how === 'left';
      for (let i = 0; i < g.n; i++) {
        const d = g.sp ? SPECIES_MAP.get(g.sp)! : ok[i % ok.length]!, f = fish(d.id, { len: Math.max(d.len[0], c.sizeMin ?? 0, Math.min(d.len[1], c.sizeMax ?? 99) * 0.98), gold: c.gold, big: c.big, scar: c.scar ? 1 : undefined, mood: c.mood as never });
        const n = Math.max(c.rings ?? 1, c.ringsMin ?? 1), chain = [...Array(n - 1).keys()].map(() => fish(pool[0]!.id)), t = c.tech ? { [c.tech]: { perfect: 0, good: c.techN ?? 1, miss: 0 } } : {};
        p.addCatch(result(left ? [] : [...chain, f], { time: c.atLeast ?? c.within ?? 40, misses: 0, techs: t, earlies: c.early ?? 0, songs: c.songs ?? 0, strings: c.strings ?? 0, minLineHp: 96 }, c.qualityMin ?? 80, left ? 'left' : g.g === 'free' ? 'released' : 'landed'), { ...at, ...(left ? { fish: f } : {}) });
      } break;
    }
    case 'chain': for (let i = 0; i < (g.times ?? 1); i++) p.addCatch(result([...Array(g.n - 1).keys()].map(() => fish(pool[0]!.id)).concat(fish(g.end ?? pool[1]!.id))), at); break;
    case 'giant': p.addCatch(result([fish(g.sp)], {}, 80, 'released'), at); break;
    case 'tech': p.addCatch(result([fish(pool[0]!.id)], { techs: { [g.tech]: { perfect: g.n, good: 0, miss: 0 } } as Partial<Record<Tech, { perfect: number; good: number; miss: number }>> }), at); break;
    case 'go': p.arrive(g.harbor ? { kind: 'dock', id: g.harbor } : { kind: 'zone', id: g.zone!, env: at.env }); break;
    case 'find': for (let i = 0; i < goalNeed(g); i++) p.arrive({ kind: 'find', id: g.id }); break;
    case 'watch': for (let i = 0; i < g.sec; i++) p.arrive({ kind: 'find', id: 'watch:' + g.zone, v: 1 }); break;
    case 'rest': p.arrive({ kind: 'dock', id: s.at!.harbor! }); for (let i = 0; i < g.n; i++) p.run({ c: 'rest', until: 6 }); break;
    case 'flag': p.run({ c: 'flag', id: g.id, v: g.v ?? 1 }); break;
    case 'have': if (g.mat) S.mats[g.mat] = g.n; else S.bag = { ...S.bag, [g.item!]: g.n }; p.run({ c: 'flag', id: 'tmp', v: 1 }); break;
    case 'pond': { const d = g.sp ? SPECIES_MAP.get(g.sp)! : SPECIES.find((x) => x.tier < 5 && (!g.clan || x.clan === g.clan))!; for (let i = 0; i < g.n; i++) S.pond.push({ ...fish(d.id), lv: 1, xp: 0 }); p.run({ c: 'flag', id: 'tmp', v: 1 }); break; }
    case 'coin': S.coin = Math.max(S.coin, g.n); p.run({ c: 'flag', id: 'tmp', v: 1 }); break;
    case 'level': S.lv = Math.max(S.lv, g.n); p.run({ c: 'flag', id: 'tmp', v: 1 }); break;
    case 'dex': pool.slice(0, g.n).forEach((d) => p.addCatch(result([fish(d.id)]), at)); break;
    case 'soul': case 'learn': case 'temper': case 'build': case 'ship': {
      if (g.g === 'learn') { S.lv = Math.max(S.lv, 5); for (const node of ['heavy.a1', 'heavy.a1', 'heavy.p1', 'heavy.p1'].slice(0, g.n)) p.run({ c: 'learn', node }); } else if (g.g === 'soul') { S.soulGift = { ...S.soulGift, sardine: 1 }; p.run({ c: 'slot', kind: 'soul', i: 0, id: 'sardine' }); } else if (g.g === 'temper') S.gear.rod1 = { plus: g.lv }; else if (g.g === 'build') S.home[g.id] = Math.max(S.home[g.id] ?? 0, g.lv); else if (g.g === 'ship' && !(S.ships as string[]).includes(g.id)) S.ships.push(g.id as never);
      p.run({ c: 'flag', id: 'tmp', v: 1 }); break;
    }
    default: throw new Error('走查没有覆盖目标 ' + g.g);
  }
}
describe('任务：真引擎走查', () => {
  beforeAll(() => useBuild(BUILD));
  it('从第一竿走到结局，沿途把支线全做完', () => {
    const p = createProgress(newSave(7), { quests: QUESTS, bottles: BOTTLES }), S = p.s as Save, order: RegionId[] = [], seenAt = new Map<string, number>(); let guard = 0;
    const drive = (id: string) => { const q = QUEST_MAP.get(id)!; for (let k = 0; k < 12 && !S.done.includes(id); k++) { const st = S.quests.find((x) => x.id === id); expect(st, id + ' 没在进行').toBeTruthy(); const before = st!.step; act(p, q, before); expect(S.done.includes(id) || S.quests.find((x) => x.id === id)!.step > before, `${id}:${before}「${q.steps[before]!.text}」做了却没有前进`).toBe(true); } expect(S.done).toContain(id); };
    while (guard++ < 400) {
      const m = S.quests.find((q) => QUEST_MAP.get(q.id)!.kind === 'main'); if (!m) break; drive(m.id);
      for (const r of S.unlocked) if (!order.includes(r)) order.push(r);
      for (let again = true; again;) { again = false; for (const v of p.quests()) if (v.state === 'open') { const w = npcAt(NPCS[v.def.giver!]!, S.flags); expect(w && S.unlocked.includes(w.region), `${v.def.id} 的交付人 ${v.def.giver} 找不到`).toBeTruthy(); p.run({ c: 'accept', id: v.def.id }); drive(v.def.id); seenAt.set(v.def.id, chapterOf(S.flags)); again = true; } }
    }
    expect(MAIN.filter((q) => !S.done.includes(q.id)).map((q) => q.id)).toEqual([]); expect(SIDE.filter((q) => !S.done.includes(q.id)).map((q) => q.id)).toEqual([]);
    expect(S.flags.ending).toBe(1); expect(order).toEqual(REGION_LIST.map((r) => r.id)); expect(S.ships).toContain('weightless'); expect(chapterOf(S.flags)).toBe(9);
    for (const q of SIDE) expect(seenAt.get(q.id)!, q.id + ' 出现得比所属章还早').toBeGreaterThanOrEqual(q.chapter - 1);
  });
  it('通关之后回头补支线，一条也不会卡住', () => {
    const p = createProgress(newSave(8), { quests: QUESTS, bottles: BOTTLES }), S = p.s as Save; const run = (id: string) => { for (let k = 0; k < 12 && !S.done.includes(id); k++) act(p, QUEST_MAP.get(id)!, S.quests.find((x) => x.id === id)!.step, true); expect(S.done).toContain(id); };
    for (let k = 0; k < 99 && S.quests.length; k++) run(S.quests[0]!.id);
    for (let k = 0; k < 200; k++) { const v = p.quests().find((x) => x.state === 'open'); if (!v) break; expect(npcAt(NPCS[v.def.giver!]!, S.flags), v.def.id + ' 的交付人走了').toBeTruthy(); p.run({ c: 'accept', id: v.def.id }); run(v.def.id); }
    expect(SIDE.filter((q) => !S.done.includes(q.id)).map((q) => q.id)).toEqual([]);
  });
  it('天物走后换一版说法：步数与顺序不变，旗标真有，换了版就不再指向走掉的人和岛', () => {
    const L = QUESTS.filter((q) => q.later); expect(L.length).toBeGreaterThanOrEqual(6);
    for (const q of L) {
      const f = q.later!.flag; expect(MAIN.some((m) => m.reward.flags?.includes(f)), q.id).toBe(true); const n = defNow(q, { [f]: 1 }); expect(defNow(q, {})).toBe(q); expect(defNow(q, { [f]: 1 })).toBe(n); expect(n.steps.length).toBe(q.steps.length); for (const i of Object.keys(q.later!.steps ?? {})) expect(q.steps[+i], q.id + ':' + i).toBeTruthy(); q.steps.forEach((s, i) => expect(n.steps[i]!.goal.g, `${q.id}:${i} 换版不换目标种类`).toBe(s.goal.g));
    }
    const p = createProgress(newSave(7), { quests: QUESTS }), S = p.s as Save; S.flags.giant_mossback = 1; S.unlocked.push('stacks'); S.docked = 'treetop'; S.done.push('m2_1', 's1_pj'); S.quests.push({ id: 's2_pj', step: 1, prog: 0 } as never);
    const v = p.quests().find((q) => q.def.id === 's2_pj')!; expect(v.text).toContain(NPCS.wren!.name); expect(v.away).toBeUndefined(); expect(p.talkable('odile').open).toEqual([]); p.run({ c: 'talk', npc: 'wren' }); expect(S.done.includes('s2_pj') || S.quests.find((q) => q.id === 's2_pj')!.step === 2).toBe(true); expect(p.dialog('s2_pj:1').some((l) => l.who === 'wren')).toBe(true);
  });
  it('主线走到哪儿，能办的支线都有着落：人在港里，或写明了去向', () => {
    const p = createProgress(newSave(9), { quests: MAIN, bottles: BOTTLES }), S = p.s as Save, bad = new Set<string>(), gone = new Set<string>();
    for (let k = 0; k < 400 && S.quests.length; k++) {
      const m = S.quests[0]!; act(p, QUEST_MAP.get(m.id)!, m.step); const F = S.flags, on = S.quests[0]; if (!on) break;
      for (const raw of SIDE) {
        if ((raw.need?.done ?? []).some((d) => d[0] === 'm' && !S.done.includes(d)) || !flagOk((raw.need?.flags ?? []).filter((f) => /^!?(giant_|lord_|part_|ch\d)/.test(f)).join(' '), F)) continue; const q = defNow(raw, F);
        const see = (npc: string, at: { region: RegionId; harbor?: string } | undefined, where: string) => { const n = NPCS[npc]!; if (npcAt(n, F) || (at?.harbor && (sameHarbor(at.harbor, 'home') || isleUp(at.region, at.harbor, F)))) return; const a = awayText(n, F); if (a && n.moves?.some((x) => x.say === a)) gone.add(`${npc} ${on.id.slice(0, 2)}`); else bad.add(`${where} 找不到 ${npc}（${on.id}）`); };
        if (q.giver) see(q.giver, undefined, q.id + ' 交付人'); q.steps.forEach((s, i) => { const at = s.at as { region: RegionId; harbor?: string } | undefined; if (s.goal.g === 'talk') see(s.goal.npc, at, `${q.id}:${i}`); else if (at?.harbor && !sameHarbor(at.harbor, 'home') && !isleUp(at.region, at.harbor, F)) bad.add(`${q.id}:${i} 港没了 ${at.harbor}（${on.id}）`); });
      }
    }
    expect([...bad]).toEqual([]); expect([...gone]).toEqual(['rook m5']); // 只有 Rook，Voltage Bay 那一章他失踪，去向写在任务簿上
  });
  it('只做主线也走得通', () => {
    const p = createProgress(newSave(9), { quests: MAIN, bottles: BOTTLES }), S = p.s as Save; for (let k = 0; k < 400 && S.quests.length; k++) act(p, QUEST_MAP.get(S.quests[0]!.id)!, S.quests[0]!.step); expect(S.done.length).toBe(MAIN.length);
  });
});

describe('文字', () => {
  const all: [string, string][] = [...talks.flatMap(([id, ls]) => ls.flatMap((l): [string, string][] => [[id, l.text], ...(l.choices ?? []).map((c): [string, string] => [id, c.text])])), ...NPC_LIST.flatMap((n) => [...n.idle, ...(n.idleBy ?? []).flatMap((x) => x.lines)].map((t): [string, string] => [n.id, t])), ...QUESTS.flatMap((q): [string, string][] => [[q.id, q.name], ...q.steps.map((s): [string, string] => [q.id, s.text])]), ...BOTTLES.flatMap((b): [string, string][] => [[b.id, b.title], [b.id, b.text]]), ...Object.entries(BANNERS).flatMap(([k, b]): [string, string][] => [[k, b.title], [k, b.sub]]), ...Object.values(FINDS).flatMap((f): [string, string][] => [[f.id, f.name], [f.id, f.text]])];
  it('主线、节点对白、题字、人物：没有中文，没有禁词，不超长', () => {
    const mine: [string, string, string][] = [
      ...Object.entries(DIALOGS).flatMap(([id, ls]) => ls.flatMap((l): [string, string, string][] => [[id, 'line', l.text], ...(l.choices ?? []).map((c): [string, string, string] => [id, 'choice', c.text])])),
      ...MAIN.flatMap((q): [string, string, string][] => [[q.id, 'name', q.name], ...[q.intro, q.outro, ...q.steps.map((s) => s.lines)].flatMap((ls) => (ls ?? []).flatMap((l): [string, string, string][] => [[q.id, 'line', l.text], ...(l.choices ?? []).map((c): [string, string, string] => [q.id, 'choice', c.text])]))]),
      ...NPC_LIST.flatMap((n): [string, string, string][] => [[n.id, 'name', n.name], [n.id, 'title', n.title], ...[...n.idle, ...(n.idleBy ?? []).flatMap((x) => x.lines), ...(n.moves ?? []).flatMap((m) => (m.say ? [m.say] : []))].map((t): [string, string, string] => [n.id, 'line', t])]),
      ...Object.entries(BANNERS).flatMap(([k, b]): [string, string, string][] => [[k, 'title', b.title], [k, 'sub', b.sub]]), ...CHAPTERS.flatMap((c, i): [string, string, string][] => [['ch' + (i + 1), 'title', c.name]]),
    ];
    const max: Record<string, number> = { line: 90, choice: 60, name: 40, title: 40, sub: 70 };
    expect(mine.filter(([, , t]) => !t.trim() || CJK.test(t) || /undefined|\p{Extended_Pictographic}/u.test(t))).toEqual([]);
    expect(mine.filter(([, k, t]) => [...t].length > max[k]!)).toEqual([]);
    expect(mine.flatMap(([id, , t]) => lint({ k: t, p: '', at: id }).map((x) => `${id} ${JSON.stringify(x)} ${t}`))).toEqual([]);
  });
  it('支线与漂流瓶：改成英文的那些，每句不超过九十个字符', () => {
    const lines = [...talks.flatMap(([id, ls]) => ls.map((l) => [id, l.text] as const)), ...NPC_LIST.flatMap((n) => n.idle.map((t) => [n.id, t] as const))]; expect(lines.filter(([, t]) => [...t].length > (CJK.test(t) ? 45 : 90))).toEqual([]);
    expect(all.filter(([, t]) => !t.trim() || /\p{Extended_Pictographic}|undefined/u.test(t))).toEqual([]);
  });
  it('Halvard 每句不超过六个词；Kit 只吹哨，不开口', () => {
    const say = (who: string) => [...talks.filter(([id]) => id[0] !== 's').flatMap(([, ls]) => ls.filter((l) => l.who === who).map((l) => l.text)), ...NPCS[who]!.idle, ...(NPCS[who]!.idleBy ?? []).flatMap((x) => x.lines)];
    expect(say('halvard').flatMap((t) => t.split(/[.?!…]+/)).filter((x) => x.trim().split(/\s+/).length > 6)).toEqual([]);
    expect(say('kit').filter((t) => !t.startsWith('('))).toEqual([]);
  });
  it("「You're off the hook」只在该说的地方说：放巨物、父亲对儿子、外婆对孩子", () => {
    const used = talks.filter(([id, ls]) => id[0] !== 's' && ls.some((l) => /off the hook/i.test(l.text))).map(([id]) => id).sort();
    expect(used).toEqual([...GIANTS.filter((s) => s.id !== 'crescendo' && s.id !== 'atlas').map((s) => 'giant_after_' + s.id), 'ending_leap', 'm7_7:2', 'm9_6:outro'].sort());
    expect(NPC_LIST.flatMap((n) => [...n.idle, ...(n.idleBy ?? []).flatMap((x) => x.lines)]).filter((t) => /off the hook/i.test(t))).toEqual([]);
  });
  it('一次说话不啰嗦；说话的人都存在；跳转与选项不越界', () => {
    const bad: string[] = [];
    for (const [id, ls] of talks) {
      if (ls.length > 14) bad.push(`${id} 太长 ${ls.length}`);
      ls.forEach((l, i) => { if (l.who && l.who !== 'you' && !NPCS[l.who]) bad.push(`${id} 谁是 ${l.who}`); for (const t of [l.next, ...(l.choices ?? []).map((c) => c.to)]) if (t !== undefined && t !== -1 && (t <= i || t >= ls.length)) bad.push(`${id}#${i} 跳到 ${t}`); });
    }
    expect(bad).toEqual([]);
    const len = talks.filter(([id, l]) => id.includes(':') && l.length).map(([, l]) => l.length), avg = len.reduce((a, b) => a + b, 0) / len.length; expect(avg).toBeLessThan(6.5);
  });
  it('每条分支都说得到头，没有永远说不到的句子', async () => {
    const dead: string[] = [];
    for (const [id, ls] of talks) {
      const conds = [...new Set(ls.flatMap((l) => (l.if ?? '').split(' ').filter(Boolean).map((f) => f.replace('!', ''))))], picks = ls.filter((l) => l.choices).length, seen = new Set<string>();
      for (let m = 0; m < 1 << Math.min(8, conds.length); m++) for (let c = 0; c < 4 ** Math.min(2, picks); c++) {
        let k = c; await playLines(ls, Object.fromEntries(conds.map((f, i) => [f, (m >> i) & 1])), async (b) => { b.forEach((x) => seen.add(x.text)); const n = b[b.length - 1]!.choices?.length; const v = n ? (k % 4) % n : -1; k = Math.floor(k / 4); return v; }, () => {});
      }
      for (const l of ls) if (!seen.has(l.text)) dead.push(`${id} ${l.text}`);
    }
    expect(dead).toEqual([]);
  });
});

describe('人物', () => {
  it('住处、头像、闲话', () => {
    for (const n of NPC_LIST) {
      if (!n.voice) expect(isleOf(n.home.region, n.home.harbor), n.id).toBeTruthy(); for (const m of n.moves ?? []) if (!m.gone) expect(isleOf(m.region ?? n.home.region, m.harbor ?? n.home.harbor), n.id + ' 搬家').toBeTruthy();
      expect(n.face.cloth, n.id).toBeTruthy(); if (!n.voice) expect(n.idle.length + (n.idleBy ?? []).reduce((a, g) => a + g.lines.length, 0), n.id).toBeGreaterThanOrEqual(6); for (let c = 1; c <= 9; c++) if (!n.voice) expect(idleOf(n, c, {}).length, n.id).toBeGreaterThan(0);
    }
    for (const id of ['halvard', 'juno', 'tunde', 'biscuit', 'quill', 'pip', 'rook']) expect(new Set([1, 3, 5, 7, 9].map((c) => idleOf(NPCS[id]!, c, {})[0])).size, id + ' 的闲话随章变化').toBeGreaterThanOrEqual(3);
    for (const r of REGION_LIST) if (FISH_KEEPER[r.id]) expect(NPCS[FISH_KEEPER[r.id]!]).toBeTruthy();
  });
});

describe('漂流瓶', () => {
  it('六十封以上，每海都有外婆的信，编号越往北越早', () => {
    expect(BOTTLES.length).toBeGreaterThanOrEqual(60); expect(new Set(BOTTLES.map((b) => b.id)).size).toBe(BOTTLES.length); expect(new Set(BOTTLES.map((b) => b.kind)).size).toBe(9);
    for (const r of REGION_LIST) { const b = BOTTLES.filter((x) => x.region === r.id); expect(b.length, r.name).toBeGreaterThanOrEqual(6); expect(b.some((x) => x.kind === 'nana'), r.name).toBe(true); }
    const days = BOTTLES.filter((b) => /^w_\d+$/.test(b.id)).map((b) => +b.id.slice(2)); expect(days).toEqual([...days].sort((a, b) => b - a));
  });
  it('一只一只漂来，前一封没捡到，后一封不来', () => {
    const f: Record<string, number> = {}; let n = 0; for (let b = nextBottle('sunny', f); b; b = nextBottle('sunny', f)) { if (b.need) expect(f[b.need]).toBeTruthy(); f[bottleFlag(b)] = 1; n++; } expect(n).toBe(BOTTLES.filter((b) => b.region === 'sunny').length);
  });
});

describe('节点对白', () => {
  it('每片海、每位海主与天物都有词有题字', () => {
    const need = [...REGION_LIST.map((r) => 'region_enter_' + r.id), ...LORDS.flatMap((s) => ['lord_intro_', 'lord_lose_', 'lord_after_'].map((k) => k + s.id).concat(`lord_phase_${s.id}_2`, `lord_phase_${s.id}_3`)), ...GIANTS.flatMap((s) => ['giant_intro_', 'giant_lose_', 'giant_after_'].map((k) => k + s.id).concat([1, 2, 3].map((n) => `giant_phase_${s.id}_${n}`))), ...Object.keys(TECH_INFO).map((t) => 'tech_' + t)];
    expect(need.filter((id) => !say(id).length)).toEqual([]);
    const b = [...REGION_LIST.map((r) => 'region_' + r.id), ...LORDS.flatMap((s) => ['lord_' + s.id, 'done_' + s.id]), ...GIANTS.flatMap((s) => ['giant_' + s.id, 'done_' + s.id])]; expect(b.filter((id) => !BANNERS[id])).toEqual([]);
    expect(say('没有这个')).toEqual([]);
  });
  it('前六十秒：DJ Barnacle 用三句话把巡回说清楚', () => { const ls = say('opening_radio'); expect(ls).toHaveLength(3); expect(ls.every((l) => l.who === 'barnacle' && !l.if && !l.choices)).toBe(true); expect(ls.map((l) => l.text).join(' ')).toMatch(/Nine stops.*One rod.*Let every fish go/); });
  it('题字上的名字就是图鉴上的名字', () => { expect([...LORDS, ...GIANTS].filter((s) => !BANNERS[(s.tier === 9 ? 'lord_' : 'giant_') + s.id]!.title.toLowerCase().includes(s.name.toLowerCase())).map((s) => [s.name, BANNERS[(s.tier === 9 ? 'lord_' : 'giant_') + s.id]!.title])).toEqual([]); });
  it('字幕短到不挡视线', () => { for (const [id, ls] of Object.entries(DIALOGS)) if (/_phase_|_lose_|^tech_|^opening_(?!home)/.test(id)) expect(ls.length, id).toBeLessThanOrEqual(3); });
  it('每条天物放手时都说「You\'re off the hook」', () => { for (const s of GIANTS) if (s.id !== 'crescendo') expect([...say('giant_after_' + s.id), ...(s.id === 'atlas' ? say('ending_leap') : [])].some((l) => l.who === 'you' && l.text.includes("off the hook")), s.name).toBe(true); });
  it('清单与 STORY.md 一致', async () => {
    const { readFileSync } = await import('node:fs'), md = readFileSync(new URL('../docs/STORY.md', import.meta.url), 'utf8'); const stem = (id: string) => id.replace(/_(?:\d+)$/, '').replace(/^(region_enter|lord_(?:intro|phase|lose|after)|giant_(?:intro|phase|lose|after)|rook_sea|tech|home_ch|lose|mirage)(?:_.*|\d)?$/, '$1');
    expect([...new Set(Object.keys(DIALOGS).map(stem))].filter((k) => !md.includes(k))).toEqual([]);
  });
});

describe('对白播放与计数', () => {
  it('条件、选项、跳转', async () => {
    const ls: Line[] = [...L('juno|一'), ask('juno|选', ['甲', 2, 'a'], ['乙', 3, 'b=2']), jump('|甲路', -1), when('b', '|乙路'), when('!b', '|不该出现')]; const out: string[] = [], set: [string, number][] = [];
    await playLines(ls, {}, async (b) => { out.push(...b.map((x) => x.text)); return b[b.length - 1]!.choices ? 1 : -1; }, (id, v) => set.push([id, v])); expect(out).toEqual(['一', '选', '乙路']); expect(set).toEqual([['b', 2]]);
    expect(flagOk('a !b', { a: 1 })).toBe(true); expect(flagOk('a !b', { a: 1, b: 1 })).toBe(false);
  });
  it('一竿的各种条件', () => {
    const f = (sp: SpeciesId) => fish(sp), at = rodAt('sunny', 'q2'); const C = (g: Goal, r = result([f('sardine')])) => countCatch(g, r, at);
    expect(C({ g: 'catch', n: 1, noMiss: true })).toBe(0); expect(C({ g: 'catch', n: 1, noMiss: true }, result([f('sardine')], { misses: 0 }))).toBe(1); expect(C({ g: 'catch', n: 1, zone: 'q1' })).toBe(0); expect(C({ g: 'catch', n: 1, hours: [11, 13] })).toBe(1); expect(C({ g: 'catch', n: 1, hours: [22, 4] })).toBe(0);
    const three = result([f('sardine'), f('mackerel'), f('mahi')]); expect(C({ g: 'chain', n: 3, exact: true }, three)).toBe(1); expect(C({ g: 'chain', n: 2, exact: true }, three)).toBe(0); expect(C({ g: 'chain', n: 2, end: 'mahi' }, three)).toBe(1); expect(C({ g: 'catch', n: 3, kinds: true }, three)).toBe(3);
    expect(C({ g: 'free', n: 1, how: 'released' })).toBe(0); expect(C({ g: 'free', n: 1, how: 'released' }, result([f('sardine')], {}, 60, 'released'))).toBe(1); expect(C({ g: 'giant', sp: 'mossback' }, result([f('mossback')], {}, 60, 'released'))).toBe(1);
  });
});

describe('开场的账', () => {
  const open = () => { useBuild(BUILD); const p = createProgress(newSave(3), { quests: QUESTS, bottles: BOTTLES }); p.tick(0.1); return p; };
  it('头一尾就留饵、一条没收上来过的人，落幕后照样拿着沙丁去找 Biscuit', () => {
    const p = open(), r = result([fish('sardine'), fish('mahi')], {}, 60, 'fled'); expect(p.s.hold).toHaveLength(0);
    bucket(p, r, fish('sardine', { len: 0.14 }), rodAt()); expect(p.s.hold.map((f) => f.sp)).toEqual(['sardine']); expect(p.s.fam).toEqual({});
    p.run({ c: 'flag', id: 'opening_done', v: 1 }); expect(p.s.done).toContain('m1_1'); expect(p.quests().some((q) => q.def.id === 'm1_2' && q.state === 'active')).toBe(true);
    bucket(p, r, fish('sardine'), rodAt()); expect(p.s.hold).toHaveLength(1); // 桶里有了就不再补
  });
  it('饵老被偷也走得下去：满两回鲯鳅自己来咬', () => {
    const stolen = createPrologue(); expect(stolen.next().sp).toBe('sardine'); stolen.over('stolen'); expect(stolen.next().sp).toBe('sardine'); stolen.over('stolen'); expect(stolen.next().sp).toBe('mahi');
    const kept = createPrologue(); for (const how of ['landed', 'landed', 'landed'] as const) { expect(kept.next().sp).toBe('sardine'); kept.over(how); } expect(kept.next().sp).toBe('mahi'); // 头一尾收上来是教学，不算
  });
});
