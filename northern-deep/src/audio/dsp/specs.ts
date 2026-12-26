// 采样目录：id → 合成函数。Worker 与主线程退路共用这一张表。
import type { Gen, Sample } from './core';
import * as P from './pluck'; import * as S from './sustain'; import * as D from './perc'; import * as F from './foley'; import * as B from './beds';
type M1 = (m: number) => Gen<Sample>;
/** 乐器：采样音高表 + 是否持续音 */
export interface InstDef { midis: number[]; make: M1; sus?: boolean }
const seq = (a: number, step: number, n: number) => Array.from({ length: n }, (_, i) => a + i * step);
export const INST = {
  qo: { midis: seq(33, 4, 9), make: P.qinOpen }, qs: { midis: seq(49, 4, 10), make: P.qinStop }, qh: { midis: seq(57, 5, 8), make: P.qinHarm },
  pipa: { midis: seq(45, 5, 9), make: P.pipa }, yang: { midis: seq(50, 5, 9), make: P.yangqin }, ruan: { midis: seq(26, 5, 6), make: P.daruan },
  bamboo: { midis: seq(55, 6, 6), make: D.bamboo }, chime: { midis: seq(55, 6, 6), make: D.chime }, bell: { midis: seq(72, 6, 5), make: D.bell }, tom: { midis: [52], make: () => D.tom() },
  xiao: { midis: seq(55, 5, 8), make: S.xiao, sus: true }, huqin: { midis: seq(50, 5, 8), make: S.huqin, sus: true }, guan: { midis: seq(52, 5, 7), make: S.guan, sus: true },
  voice: { midis: seq(43, 5, 9), make: S.voice, sus: true }, choir: { midis: seq(43, 6, 7), make: S.choir, sus: true }, horn: { midis: seq(33, 5, 9), make: S.horn, sus: true },
  glass: { midis: seq(60, 6, 7), make: S.glass, sus: true }, pad: { midis: seq(36, 6, 8), make: S.pad, sus: true }, bow: { midis: seq(26, 5, 6), make: S.bow, sus: true },
} satisfies Record<string, InstDef>;
export type InstId = keyof typeof INST;
/** 单发与循环 */
export const ONE: Record<string, () => Gen<Sample>> = {
  taiko: D.taiko, tang: D.tang, frame: D.frame, luo: D.luo, crash: D.crash, swell: D.swell, shaker: D.shaker, tick: D.tick, anvil: D.anvil, temple: D.temple,
  ban: () => D.wood(1180, 0.05, 1), muyu: () => D.wood(620, 0.09, 0.5, 2), zhu: () => D.wood(940, 0.12, 0.4, 3), rim: () => D.wood(1720, 0.03, 1, 4),
  splash0: () => F.splash(0, 1), splash1: () => F.splash(0.2, 5), splash2: () => F.splash(0.45, 9), splash3: () => F.splash(0.75, 13), splash4: () => F.splash(1, 17),
  plop: () => F.plop(), plopL: () => F.plop(260, 5), drops: () => F.drops(), bubS: () => F.bubble(12, 0.6, 260, 1100), bubL: () => F.bubble(22, 1.5, 70, 420, 8), surge: () => F.surge(), surgeL: () => F.surge(4.2, 9), leapS: () => F.leap(0.15), leapL: () => F.leap(0.9, 8), whirl: F.whirl,
  whoosh: () => F.whoosh(0.42, 520, 1500), whooshL: () => F.whoosh(0.95, 260, 900, 1.2, 4), whooshD: () => F.whoosh(0.6, 1500, 320, 1.4, 6, 0.2), flyline: F.flyline,
  creakA: () => F.creak(0.9, 26, 52, 210, 2), creakB: () => F.creak(0.5, 60, 38, 330, 5), creakL: () => F.creak(1.7, 13, 30, 120, 7), bump: () => F.bump(), bumpS: () => F.bump(140, 3), flap: F.flap, oar: F.oar, chain: F.chain,
  hitRock: () => F.crashHit('rock'), hitWood: () => F.crashHit('wood'), hitMetal: () => F.crashHit('metal'), scrape: F.scrape,
  iceCrack: () => F.iceCrack(), iceCrack2: () => F.iceCrack(5), iceShatter: F.iceShatter, iceGroan: F.iceGroan,
  thunderN: () => F.thunder(1), thunderF: () => F.thunder(0, 2), spark: () => F.spark(), sparkL: () => F.spark(1.1, 4), fire: F.fire, slash: F.slash, ink: F.inkBlob, spirit: F.spirit, shimmer: F.shimmer, boom: F.boom, rumble: () => F.rumble(),
  snap: F.lineSnap, lineCreak: F.lineCreak, thud: F.thud, page: () => F.page(), page2: () => F.page(6, 0.26), coin: () => F.coin(), coins: F.coins, tap: () => F.tap(), tapLo: () => F.tap(420, 0.8), stamp: F.stamp, latch: F.latch, cannon: F.cannon, sonar: F.sonar,
  gull: () => F.gull(1), gull2: () => F.gull(5), cat: () => F.cat(), cat2: () => F.cat(1), purr: F.purr, whale: () => F.whale(1), whale2: () => F.whale(3), dolphin: F.dolphin, frog: F.frog, roar: () => F.roar(), roarS: () => F.roar(0.9), cry: F.cry, foghorn: () => F.foghorn(), conch: () => F.foghorn(174.6), heart: F.heart, wing: F.wing, meteor: F.meteor,
  // 铺底
  sea: B.sea, lap: B.lap, shore: B.shore, wind: B.wind, rain: B.rain, wake: B.wake, under: B.under, night: B.night, lava: B.lava, ice: B.ice, wreck: B.wreck, abyss: B.abyss,
  lineHum: B.lineHum, lineSing: B.lineSing, lineHarm: B.lineHarm, lineTear: B.lineTear, ratchet: B.ratchet, spin: B.spin,
};
export function specOf(id: string): (() => Gen<Sample>) | null { const i = id.indexOf(':'); if (i < 0) return ONE[id] ?? null; const d = (INST as Record<string, InstDef>)[id.slice(0, i)], m = Number(id.slice(i + 1)); return d ? () => d.make(m) : null; }
export const instIds = (k: string) => (INST as Record<string, InstDef>)[k]?.midis.map((m) => `${k}:${m}`) ?? [];
/** 离目标音高最近的采样 */
export function nearest(k: InstId, midi: number): number { const a: number[] = INST[k].midis; let b = a[0]!; for (const m of a) if (Math.abs(m - midi) < Math.abs(b - midi)) b = m; return b; }
