// 成长类数据的自检：归岛、货架、改装、成就、链名、委托板。
import { beforeAll, describe, expect, it } from 'vitest';
import { ACHIEVEMENTS } from '../src/data/achievements';
import { CHAINS, feasibleChain } from '../src/data/chains';
import { HOME, HOME_FX, HOME_IDS, TEAS } from '../src/data/home';
import { PAINTS, SHOPS, SPECIALS } from '../src/data/shop';
import { modCost, SHIPMODS, shipPassive, shipStats } from '../src/data/shipmods';
import { UNLOCKS } from '../src/data/unlocks';
import { SPECIES, SPECIES_MAP } from '../src/data/species';
import { CLANS } from '../src/data/clans';
import { SHIP_IDS, SHIPS } from '../src/data/ids';
import { BASE_STATS } from '../src/sim/fight/api';
import { REGION_ORDER } from '../src/core/types';
import type { StatMods } from '../src/sim/fight/api';
import { contractNeed, createProgress, newSave, useBuild } from '../src/sim/progress';
import { gigText } from '../src/sim/progress/board';
import type { Contract, Save } from '../src/sim/progress';
import { FISH_KEEPER, NPCS } from '../src/data/npcs';
import { VOICES } from '../src/sim/progress/boardText';
import { at, BUILD, fish, result } from './progress.fixture';
import { CJK, lint } from '../tools/textrules';
beforeAll(() => useBuild(BUILD));
const modsOk = (m: StatMods, where: string) => { for (const [k, v] of Object.entries(m)) { expect(k in BASE_STATS, `${where}:${k}`).toBe(true); expect(v.more, `${where} 不许用 more`).toBeUndefined(); if (v.mul !== undefined) expect((BASE_STATS as unknown as Record<string, number>)[k], `${where}:${k} 基准为 0 不能写 mul`).not.toBe(0); } };
const matOk = (k: string) => /^(wood|iron|silk|pearl)$/.test(k) || (k.startsWith('core:') && (REGION_ORDER as string[]).includes(k.slice(5))) || (k.startsWith('scale:') && k.slice(6) in CLANS);

describe('归岛', () => {
  it('十座各五级：等级与花费递增，键与材料合法，每级都有兑现', () => {
    expect(HOME.map((h) => h.id)).toEqual([...HOME_IDS]);
    for (const h of HOME) { expect(h.levels).toHaveLength(5); h.levels.forEach((l, i) => { const w = h.id + (i + 1); if (i) { expect(l.lv, w).toBeGreaterThan(h.levels[i - 1]!.lv); expect(l.cost.coin, w).toBeGreaterThan(h.levels[i - 1]!.cost.coin * 2); } expect(!!l.fx || !!l.mods, w).toBe(true); for (const k of Object.keys(l.fx ?? {})) expect(k in HOME_FX, w + k).toBe(true); for (const k of Object.keys(l.cost.mats ?? {})) expect(matOk(k), w + k).toBe(true); if (l.mods) modsOk(l.mods, w); }); }
    const used = new Set(HOME.flatMap((h) => h.levels.flatMap((l) => Object.keys(l.fx ?? {})))); for (const k of Object.keys(HOME_FX)) expect(used.has(k), '没人用的键 ' + k).toBe(true);
  });
  it('高一级不会把低一级的好处弄丢', () => { for (const h of HOME) { let last: StatMods = {}; for (const l of h.levels) if (l.mods) { for (const k of Object.keys(last)) expect(k in l.mods, h.id + k).toBe(true); last = l.mods; } } });
  it('茶与随身物', () => { for (const t of TEAS) modsOk(t.mods, t.id); for (const s of SPECIALS) { if (s.mods) modsOk(s.mods, s.id); expect(!!(s.coin || s.pearl || s.token), s.id).toBe(true); expect(!!s.mods || !!s.give, s.id).toBe(true); } expect(new Set(SPECIALS.map((s) => s.id)).size).toBe(SPECIALS.length); });
});
describe('成长类的字', () => {
  it('建筑、饮料、货架、涂装、解锁：没有中文、过文案检查、说明不超长、名字不重', () => {
    const say = (k: string, p: string, max: number) => { expect(k, p).toMatch(/[A-Za-z]/); expect(k, p).not.toMatch(/[\u3000-\u9fff]|undefined|NaN/); expect(k.length, k).toBeLessThanOrEqual(max); expect(lint({ k, p } as Parameters<typeof lint>[0]), k).toEqual([]); };
    for (const h of HOME) { say(h.name, 'home.x.name', 26); say(h.blurb, 'home.x.blurb', 110); expect(h.ch).toMatch(/^[A-Z]{1,2}$/); for (const l of h.levels) say(l.desc, 'home.x.desc', 110); }
    for (const t of [...TEAS, ...PAINTS, ...SPECIALS]) { say(t.name, 'x.name', 26); say(t.desc, 'x.desc', 110); } for (const r of REGION_ORDER) { say(SHOPS[r].name, 'x.name', 40); for (const x of SHOPS[r].hello) say(x, 'x.hello', 90); } for (const u of UNLOCKS) say(u.text, 'unlocks.text', 110);
    const names = [...HOME, ...TEAS, ...PAINTS, ...SPECIALS].map((x) => x.name); expect(new Set(names).size).toBe(names.length); const lines = HOME.flatMap((h) => [h.blurb, ...h.levels.map((l) => l.desc)]); expect(new Set(lines).size).toBe(lines.length);
  });
});
describe('船与铺子', () => {
  it('二十四项改装', () => { expect(SHIPMODS).toHaveLength(24); expect(new Set(SHIPMODS.map((m) => m.name)).size).toBe(24); for (const m of SHIPMODS) for (let l = 2; l <= 5; l++) expect(modCost(m.id, l).coin).toBeGreaterThan(modCost(m.id, l - 1).coin); });
  it('改到顶的看家本事合法且有描述', () => { for (const s of SHIP_IDS) { const full = { [`${s}:tai`]: 5, [`${s}:cang`]: 5, [`${s}:fan`]: 5, [`${s}:shen`]: 5 }, p = shipPassive(s, full); modsOk(p.mods as StatMods, s); expect(p.desc(1)).not.toMatch(/undefined|NaN|\d\.\d\d/); const st = shipStats(s, full); expect(st.hold).toBeGreaterThan(SHIPS[s].hold); expect(st.live).toBe(SHIPS[s].live + 1); } });
  it('每片海一间铺子', () => { for (const r of REGION_ORDER) expect(SHOPS[r].hello.length).toBeGreaterThanOrEqual(3); expect(new Set(PAINTS.map((p) => p.id)).size).toBe(PAINTS.length); for (const u of UNLOCKS) expect(u.lv).toBeLessThanOrEqual(60); });
});
describe('成就与链名', () => {
  it('六十个以上，不重名，有触发', () => { expect(ACHIEVEMENTS.length).toBeGreaterThanOrEqual(60); expect(new Set(ACHIEVEMENTS.map((a) => a.id)).size).toBe(ACHIEVEMENTS.length); expect(new Set(ACHIEVEMENTS.map((a) => a.name)).size).toBe(ACHIEVEMENTS.length); for (const a of ACHIEVEMENTS) expect(!!a.caught !== !!a.state, a.id).toBe(true); });
  it('名字短、条件一句话，没有中文与禁词', () => {
    const bad = ACHIEVEMENTS.flatMap((a) => [
      ...[a.name, a.desc].flatMap((k) => [...(CJK.test(k) ? [`${a.id} 有中文：${k}`] : []), ...lint({ k, p: 'achievements.x.desc' } as Parameters<typeof lint>[0]).map((x) => `${a.id} ${x.why}：${k}`)]),
      ...(a.name.length > 30 ? [`${a.id} 名字长 ${a.name.length}`] : []), ...(a.desc.length > 90 ? [`${a.id} 说明长 ${a.desc.length}`] : []), ...(/[.!?]$/.test(a.desc) ? [] : [`${a.id} 说明没写完：${a.desc}`]),
    ]);
    expect(bad).toEqual([]);
  });
  it('新档不会白得成就', () => { const p = createProgress(newSave(1)); p.run({ c: 'flag', id: 'x', v: 1 }); expect(p.s.ach).toEqual([]); });
  it('二十四条以上，形状类在现有鱼种里凑得出', () => {
    expect(CHAINS.length).toBeGreaterThanOrEqual(24); expect(new Set(CHAINS.map((c) => c.name)).size).toBe(CHAINS.length);
    const full = REGION_ORDER.every((r) => r === 'skysea' || SPECIES.filter((s) => s.regions[0] === r).length >= 14), bad = CHAINS.filter((c) => !feasibleChain(c, SPECIES, (s) => fish(s.id))).map((c) => c.name + '：' + c.hint);
    if (full) expect(bad).toEqual([]); // 内容没写完时不判
  });
});
describe('人名对得上', () => {
  it('委托人、掌柜、看铺子的都真有其人', () => { for (const v of VOICES) expect(NPCS[v.id], v.id).toBeTruthy(); for (const h of HOME) expect(NPCS[h.keeper], h.keeper).toBeTruthy(); for (const r of REGION_ORDER) { expect(NPCS[SHOPS[r].keeper], r).toBeTruthy(); expect(SHOPS[r].keeper).toBe(FISH_KEEPER[r]); } });
});
describe('委托板', () => {
  const board = (lv: number, n: number) => { const s = newSave(lv * 31 + 5); s.lv = lv; const have = REGION_ORDER.filter((r) => SPECIES.some((q) => q.regions.includes(r))); s.unlocked = have.slice(0, Math.max(1, Math.min(have.length, Math.ceil(lv / 8)))); s.region = s.unlocked[s.unlocked.length - 1]!; s.home = { juicebar: 5 }; for (const q of SPECIES) if (s.unlocked.includes(q.regions[0]!)) s.dex[q.id] = { seen: 1, n: 1, best: 1, big: 0, gold: 0, perfect: 0 }; const p = createProgress(s), all: Contract[] = []; for (let d = 0; d < n; d++) { p.arrive({ kind: 'day', id: '', v: p.s.day + 1 }); for (const b of p.s.board) if (!all.some((a) => a.id === b.id)) all.push(b); } return all; };
  it('要求合法、有报酬、文案不留空、少重样', () => {
    const givers = new Set<string>();
    for (const lv of [2, 8, 16, 28, 45, 58]) {
      const all = board(lv, 40); expect(all.length).toBeGreaterThan(60); const slips = new Set(all.map((b) => b.text + JSON.stringify(b.want))); expect(slips.size / all.length).toBeGreaterThan(0.93); expect(new Set(all.map((b) => b.text)).size / all.length).toBeGreaterThan(0.5);
      for (const b of all) { givers.add(b.giver); expect(b.text).not.toMatch(/[{}]|undefined|NaN|null|[\u3000-\u9fff]/); expect([...b.text].length).toBeLessThanOrEqual(180); expect(gigText(b)).toBe(b.text); expect(b.reward.coin).toBeGreaterThan(0); expect(contractNeed(b.want)).toBeGreaterThan(0); if (b.want.sp) { const q = SPECIES_MAP.get(b.want.sp)!; expect(q.regions).toContain(b.region); expect(q.tier).toBeLessThan(9); if (b.want.sizeMin) expect(b.want.sizeMin).toBeLessThanOrEqual(q.len[1]); } if (b.want.techN && !b.want.n) expect(b.want.tech).toBeTruthy(); }
    }
    expect(givers.size).toBeGreaterThan(14); expect(VOICES.reduce((a, v) => a + v.n.length + (v.c?.length ?? 0) + (v.t?.length ?? 0), 0)).toBeGreaterThan(90);
  });
  it('同一块板上不挂两张一样的话；旧档的条子没有编号，照原文显示', () => {
    const s = newSave(77); s.lv = 12; s.home = { juicebar: 5 }; const p = createProgress(s);
    for (let d = 0; d < 60; d++) { p.arrive({ kind: 'day', id: '', v: p.s.day + 1 }); const said = p.s.board.map((b) => `${b.giver}:${b.say![0]}:${b.want.n === 0 ? 't' : b.want.chainMin ? 'c' : 'n'}`); expect(new Set(said).size).toBe(said.length); }
    expect(gigText({ ...p.s.board[0]!, say: undefined, text: 'Old slip.' })).toBe('Old slip.');
  });
  it('报酬与难度同向', () => { const all = board(30, 60), avg = (f: (b: Contract) => boolean) => { const x = all.filter(f); return x.reduce((a, b) => a + b.reward.coin!, 0) / x.length; }; expect(avg((b) => !!b.want.noMiss || !!b.want.noSkill)).toBeGreaterThan(avg((b) => !b.want.noMiss && !b.want.noSkill)); });
  it('揽、做、交、过期、换一批', () => {
    const s = newSave(3); s.lv = 5; s.coin = 9999; const p = createProgress(s), S = p.s as Save; p.arrive({ kind: 'dock', id: 'home' }); expect(S.board.length).toBe(3); const [a, b] = S.board; Object.assign(a!, { want: { sp: 'grouper', n: 2 }, region: 'sunny', prog: 0, reward: { coin: 77, xp: 5 }, expire: S.day + 9 }); Object.assign(b!, { want: { n: 0, tech: 'oppose', techN: 3 }, prog: 0, expire: S.day + 9 });
    expect(p.can({ c: 'turnin', id: a!.id })).toMatch(/Take the Gig/); p.run({ c: 'accept', id: a!.id }); p.run({ c: 'accept', id: b!.id }); p.addCatch(result([fish('grouper')]), at()); expect(S.board.find((x) => x.id === a!.id)!.prog).toBe(1); const ev = p.addCatch(result([fish('grouper')]), at()); expect(ev.some((e) => e.k === 'contract' && e.id === a!.id && e.state === 'ready')).toBe(true); expect(S.board.find((x) => x.id === b!.id)!.prog).toBe(3);
    const c0 = S.coin; expect(p.can({ c: 'turnin', id: a!.id })).toBeNull(); p.run({ c: 'turnin', id: a!.id }); expect(S.coin).toBeGreaterThanOrEqual(c0 + 77); expect(S.board.some((x) => x.id === a!.id)).toBe(false);
    const ids = S.board.filter((x) => !x.taken).map((x) => x.id); p.run({ c: 'refreshBoard' }); expect(S.board.some((x) => ids.includes(x.id))).toBe(false); expect(S.board.some((x) => x.id === b!.id)).toBe(true); S.board[0]!.taken = true; S.board[0]!.prog = 0; S.board[0]!.expire = S.day; const old = S.board[0]!.id; p.arrive({ kind: 'day', id: '', v: S.day + 1 }); expect(S.board.some((x) => x.id === old)).toBe(false);
  });
});
