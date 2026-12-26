// 用替身战场把每一件内容真跑一遍：不抛错、不出 NaN、不在 mod 钩子里乱来、确实有动静。
import { describe, expect, it } from 'vitest';
import { SCHOOLS } from '../src/core/types';
import type { Loadout, Passive, Zone } from '../src/sim/fight/api';
import { BASE_STATS, foldStats } from '../src/sim/fight/api';
import { SCHOOL_PACKS } from '../src/data/schools';
import { BONDS } from '../src/data/bonds';
import { GEAR } from '../src/data/gear';
import { MOVES } from '../src/data/moves';
import { SPECIES } from '../src/data/species';
import { SONGS, songsFor } from '../src/data/songs';
import { compileLoadout, registry, sampleBuild, schoolPoints } from '../src/sim/build';
import { Fake } from './build.fixture';

const packs = SCHOOLS.map((s) => SCHOOL_PACKS[s]);
const FX = /^(thunder|ice|water|fire|wind|blood|ink|gold|spirit|sound|iron|wood)\.(burst|ring|beam|rain|field|shield|trail|mark|shatter|chain)$/;
const mate = (n: number) => SPECIES.filter((s) => s.tier <= 4).slice(0, n).map((s, i) => ({ uid: 'm' + i, sp: s.id, clan: s.clan, tier: s.tier, lv: 5 }));
/** 只带指定内容的 Loadout */
function kit(o: { act?: [string, number][]; ult?: [string, number]; pas?: { def: Passive; lv: number }[]; mates?: number }): Loadout {
  const pas = o.pas ?? [], mods = pas.map((p) => (typeof p.def.mods === 'function' ? p.def.mods(p.lv) : (p.def.mods ?? {})));
  const schools = Object.fromEntries(SCHOOLS.map((s) => [s, 12])); return { gear: 5, stats: foldStats(BASE_STATS, mods.map((m) => ({ m }))), mods, songs: songsFor(20, 2, 2), actives: (o.act ?? []).map(([id, lv]) => ({ def: registry.actives.get(id)!, lv })), ...(o.ult ? { ult: { def: registry.actives.get(o.ult[0])!, lv: o.ult[1] } } : {}), passives: pas, schools, companions: mate(o.mates ?? 2), look: { rod: '', reel: '', line: '' } };
}
const MV = ['leap', 'dive', 'cut', 'dash', 'headshake'].filter((x) => MOVES.some((m) => m.id === x)); while (MV.length < 5) MV.push(MOVES[MV.length]!.id);
/** 演一场小戏：走遍全部张力区、招式结果、破势、连环 */
export function play(f: Fake, cast: () => void) {
  const zs: Zone[] = ['sweet', 'red', 'loose', 'sweet', 'over', 'loose', 'slack', 'sweet']; f.fire('start'); f.fire('hooked', { grade: 'perfect' });
  const ids = [...MV, ...MOVES.map((m) => m.id)]; let n = 0;
  for (let r = 0; r < 3; r++) {
    for (const z of zs) {
      f.zone(z); f.input = { ...f.input, reel: z === 'sweet', give: z === 'loose', lean: [Math.sin(n), Math.cos(n)] }; f.s.rod.lean = f.input.lean; cast(); f.step(0.6);
      if (!f.s.move) f.begin(ids[n++ % ids.length]!); f.step(0.3); cast(); f.step(0.7); if (f.s.move) { f.run(() => f.finish((['perfect', 'good', 'miss', 'perfect'] as const)[n % 4]!, f.s.move!.tech)); }
      f.fire('strike', { hit: z !== 'slack', broken: false }); f.note(((n * 3 + r) % 5) as 0); f.step(0.8); f.fire('jump'); f.fire('splash'); f.s.t += 0.4;
    }
    if (!f.s.move) for (const k of [[0, 1, 3], [4, 2, 3], [1, 1, 4]][r]!) { f.note(k as 0); f.s.t += 0.3; } for (const k of [[4, 2, 3], [0, 1, 3], [0, 1, 3]][r]!) { f.note(k as 0); f.s.t += 0.3; } f.input = { ...f.input, give: true, reel: false }; f.zone('loose'); f.step(4); cast(); f.input = { ...f.input, give: false, reel: true }; f.zone('sweet'); f.step(5); cast();
    f.fire('crash', { who: 'fish', kind: 'rock', v: 4 }); f.fire('crash', { who: 'boat', kind: 'rock', v: 4 }); f.hurt(12, 'miss', ['cut']); f.hurt(6, 'pest'); f.s.line.hp = 18; f.step(0.5); f.hurt(30, 'miss'); f.step(0.5); f.s.line.hp = 80;
    f.s.phase = 'broken'; delete f.s.move; f.s.fish.posture = 0; f.fire('break'); cast(); f.fire('strike', { hit: true, broken: true }); f.step(1); cast(); f.step(2.5); f.s.phase = 'fight'; f.s.fish.posture = 100; f.fire('breakEnd');
    f.fire('stage', { stage: 2 }); f.s.fish.stage = 2; f.s.fish.stamina -= 250; f.fire('chain', { n: r + 1, eaten: f.s.fish.sp }); f.step(3);
  }
  f.fire('landing'); f.step(2);
}
const clean = (f: Fake, id: string) => { expect([...new Set(f.log.bad)], id).toEqual([]); for (const x of new Set(f.log.fx)) expect(x, id).toMatch(FX); };

describe('主动技', () => {
  for (const p of packs) it(p.def.name, () => {
    for (const a of p.actives) for (let lv = 1; lv <= 4; lv++) { const f = new Fake(kit({ act: [[a.id, lv]], pas: [{ def: p.core, lv: 2 }] })); let n = 0; play(f, () => { const s = f.s; const ai = a.ai(f.view(a.id)); expect(ai, a.id).toBeGreaterThanOrEqual(0); expect(ai).toBeLessThanOrEqual(1); if (a.auto) a.auto(f.view(a.id)); if (s.t < n * 3) return; if (s.notes.length < 1) f.note(4); if (f.cast(a.id)) n++; }); expect(n, `${a.id} ${lv} 一次也没放出来`).toBeGreaterThan(0); clean(f, `${a.id} ${lv}`); }
    for (let lv = 1; lv <= 2; lv++) { const f = new Fake(kit({ ult: [p.ult.id, lv], pas: [{ def: p.core, lv: 3 }] })); let n = 0; play(f, () => { if (n < 3 && f.s.t > n * 6 && f.cast(p.ult.id)) n++; }); expect(n).toBeGreaterThan(0); clean(f, p.ult.id); }
  });
});
/** 一件被动有没有在这场戏里做过事 */
function stirs(d: Passive, lv: number, base: { def: Passive; lv: number }[], act: [string, number][], ult?: [string, number]): boolean {
  const L = kit({ act, ...(ult ? { ult } : {}), pas: [...base, { def: d, lv }] }), M = kit({ act, ...(ult ? { ult } : {}), pas: base }); const run = (l: Loadout) => { const f = new Fake(l); let i = 0; play(f, () => { const a = l.actives[i++ % Math.max(1, l.actives.length)]; if (a) f.cast(a.def.id); if (l.ult && i % 7 === 0) f.cast(l.ult.def.id); }); return f; };
  const a = run(L), b = run(M); clean(a, d.id); const k = (f: Fake) => [f.log.dmg, f.log.pos, f.log.heal, f.log.jin, f.log.hurt, f.log.pull, f.log.cancel, f.log.counter, f.s.quality, JSON.stringify(f.s.resources), f.log.fx.length].map((x) => (typeof x === 'number' ? x.toFixed(3) : x)).join('|');
  return k(a) !== k(b) || L.mods.some((m, i) => i >= base.length && Object.keys(m).length > 0);
}
describe('被动', () => {
  for (const p of packs) it(p.def.name, () => {
    const act = p.actives.map((a) => [a.id, 2] as [string, number]);
    // 替代解改的是判定路线，替身战场不判姿势，只查它不报错；两部琴谱只管解锁曲目
    for (const d of [...p.passives, p.heart]) for (let lv = 1; lv <= (d.max ?? 1); lv++) { const r = stirs(d, lv, [{ def: p.core, lv: 2 }], act, [p.ult.id, 1]); if (!d.tags?.includes('alt') && !['zy.miyin', 'zy.yiyin'].includes(d.id)) expect(r, `${d.id} ${lv} 毫无动静`).toBe(true); }
  });
  it('双修共鸣', () => {
    for (const b of BONDS) { const [x, y] = (b.school as (keyof typeof SCHOOL_PACKS)[]).map((s) => SCHOOL_PACKS[s]) as [(typeof packs)[0], (typeof packs)[0]]; const act = [x.actives[0]!, x.actives[2]!, y.actives[0]!, y.actives[2]!].map((a) => [a.id, 2] as [string, number]); for (const lv of [1, 2]) expect(stirs(b, lv, [{ def: x.core, lv: 2 }, { def: y.core, lv: 2 }], act, [x.ult.id, 1]), `${b.id} ${lv} 毫无动静`).toBe(true); }
  });
  it('器性', () => { const act: [string, number][] = [['bs.pishan', 2], ['st.suiyu', 2], ['zy.fanyin', 2], ['tg.yupao', 2]]; for (const g of GEAR) if (g.trait) for (let lv = 1; lv <= (g.trait.max ?? 1); lv++) stirs(g.trait, lv, [], act); });
});
describe('琴曲', () => {
  it('每首都能奏，都有动静', () => { for (const s of SONGS) { const f = new Fake(kit({ pas: [{ def: SCHOOL_PACKS.zhiyin.core, lv: 2 }] })); f.zone('sweet'); f.s.jin = 40; for (const n of s.seq) { f.note(n); f.s.t += 0.3; } f.step(7); expect(f.log.srcs.size + f.log.heal + f.log.jin, s.id).toBeGreaterThan(0); expect(f.s.notes.length, s.id).toBe(0); clean(f, s.id); } });
});
describe('整套方案', () => {
  it('八派各级标准方案都跑得动', () => {
    for (const s of SCHOOLS) for (const lv of [2, 10, 20, 35, 60]) { const b = sampleBuild(s, lv), L = compileLoadout(b); for (const q of Object.keys(schoolPoints(b.preset.nodes))) expect(L.passives.some((x) => x.def.id === SCHOOL_PACKS[q as 'bengshan'].core.id)).toBe(true); const f = new Fake(L); let i = 0; play(f, () => { const a = [...L.actives, ...(L.ult ? [L.ult] : [])]; f.cast(a[i++ % a.length]!.def.id); }); clean(f, `${s} ${lv}`); expect(f.log.dmg).toBeGreaterThan(0); }
  });
});
