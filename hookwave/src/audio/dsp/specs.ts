// 采样目录：id → 合成函数。Worker 与主线程退路共用这一张表。
import type { Gen, Sample } from './core';
import * as S from './synth'; import * as D from './drums'; import * as F from './foley'; import * as B from './beds'; import * as U from './ui';
type M1 = (m: number) => Gen<Sample>;
/** 乐器：采样音高表 + 是否持续音 */
export interface InstDef { midis: number[]; make: M1; sus?: boolean }
const seq = (a: number, step: number, n: number) => Array.from({ length: n }, (_, i) => a + i * step);
export const INST = {
  saw: { midis: seq(50, 4, 11), make: S.saw, sus: true }, pad: { midis: seq(48, 5, 7), make: S.pad, sus: true }, str: { midis: seq(50, 5, 8), make: S.str, sus: true }, air: { midis: seq(50, 6, 7), make: S.air, sus: true },
  lead: { midis: seq(56, 4, 9), make: S.lead, sus: true }, sqr: { midis: seq(57, 5, 7), make: S.sqr, sus: true }, whis: { midis: seq(60, 5, 7), make: S.whis, sus: true }, brs: { midis: seq(43, 5, 8), make: S.brs, sus: true }, org: { midis: seq(40, 5, 9), make: S.org, sus: true },
  vox: { midis: seq(55, 4, 8), make: S.vox, sus: true }, voh: { midis: seq(52, 4, 9), make: S.voh, sus: true }, choir: { midis: seq(50, 5, 7), make: S.choir, sus: true },
  sub: { midis: seq(26, 6, 5), make: S.sub, sus: true }, rees: { midis: seq(28, 4, 6), make: S.rees, sus: true }, sbas: { midis: seq(28, 4, 7), make: S.sbas, sus: true }, fmb: { midis: seq(28, 4, 6), make: S.fmb, sus: true },
  b808: { midis: seq(28, 5, 5), make: S.b808 }, pbas: { midis: seq(28, 4, 7), make: S.pbas }, ebas: { midis: seq(28, 4, 7), make: S.ebas },
  ep: { midis: seq(43, 4, 10), make: S.ep }, bel: { midis: seq(62, 5, 7), make: S.bel }, mar: { midis: seq(54, 4, 10), make: S.mar }, plk: { midis: seq(50, 4, 11), make: S.plk }, acd: { midis: seq(34, 4, 8), make: S.acd }, gtr: { midis: seq(45, 4, 10), make: S.gtr }, mgt: { midis: seq(50, 4, 9), make: S.mgt }, pno: { midis: seq(43, 4, 12), make: S.pno }, tomz: { midis: seq(36, 6, 6), make: S.tomz }, blp: { midis: seq(62, 6, 6), make: S.blp },
} satisfies Record<string, InstDef>;
export type InstId = keyof typeof INST;
/** 单发与循环 */
export const ONE: Record<string, () => Gen<Sample>> = {
  kHouse: D.kHouse, k909: D.k909, kPunch: D.kPunch, kLofi: D.kLofi, kTrap: D.kTrap, kBig: D.kBig, s909: D.s909, sDnb: D.sDnb, sLofi: D.sLofi, sTrap: D.sTrap, sGate: D.sGate, clap: D.clap, snap: D.snap,
  hc: D.hc, ho: D.ho, hl: D.hl, ride: D.ride, shk: D.shk, tamb: D.tamb, rim: D.rim, cow: D.cow, conL: D.conL, conH: D.conH, bonL: D.bonL, bonH: D.bonH, tomL: () => S.tomz(41), tomH: () => S.tomz(48),
  crash: D.crash, revc: D.revc, rise: D.rise, fall: D.fall, imp: D.imp, dive: D.dive, zap: D.zap, vinyl: D.vinyl,
  pick: U.pick, pickLo: U.pickLo, keyDn: U.keyDn, keyUp: U.keyUp, spool: U.spool, tapeStop: U.tapeStop, scratch: U.scratch, pop: U.pop, airhorn: U.airhorn, spark2: U.spark2, buoy: U.buoy,
  splash0: () => F.splash(0, 1), splash1: () => F.splash(0.2, 5), splash2: () => F.splash(0.45, 9), splash3: () => F.splash(0.75, 13), splash4: () => F.splash(1, 17),
  plop: () => F.plop(), plopL: () => F.plop(260, 5), drops: () => F.drops(), bubS: () => F.bubble(12, 0.6, 260, 1100), bubL: () => F.bubble(22, 1.5, 70, 420, 8), surge: () => F.surge(), surgeL: () => F.surge(4.2, 9), leapS: () => F.leap(0.15), leapL: () => F.leap(0.9, 8), whirl: F.whirl,
  whoosh: () => F.whoosh(0.42, 520, 1500), whooshL: () => F.whoosh(0.95, 260, 900, 1.2, 4), whooshD: () => F.whoosh(0.6, 1500, 320, 1.4, 6, 0.2), flyline: F.flyline,
  creakA: () => F.creak(0.9, 26, 52, 210, 2), creakB: () => F.creak(0.5, 60, 38, 330, 5), creakL: () => F.creak(1.7, 13, 30, 120, 7), bump: () => F.bump(), bumpS: () => F.bump(140, 3), flap: F.flap, oar: F.oar, chain: F.chain,
  hitRock: () => F.crashHit('rock'), hitWood: () => F.crashHit('wood'), hitMetal: () => F.crashHit('metal'), scrape: F.scrape,
  iceCrack: () => F.iceCrack(), iceCrack2: () => F.iceCrack(5), iceShatter: F.iceShatter, iceGroan: F.iceGroan,
  thunderN: () => F.thunder(1), thunderF: () => F.thunder(0, 2), spark: () => F.spark(), sparkL: () => F.spark(1.1, 4), fire: F.fire, slash: F.slash, squelch: F.inkBlob, spirit: F.spirit, shimmer: F.shimmer, boom: F.boom, rumble: () => F.rumble(),
  twang: F.lineSnap, lineCreak: F.lineCreak, thud: F.thud, coin: () => F.coin(), coins: F.coins, latch: F.latch, cannon: F.cannon, sonar: F.sonar,
  gull: () => F.gull(1), gull2: () => F.gull(5), cat: () => F.cat(), cat2: () => F.cat(1), purr: F.purr, whale: () => F.whale(1), whale2: () => F.whale(3), dolphin: F.dolphin, frog: F.frog, roar: () => F.roar(), roarS: () => F.roar(0.9), cry: F.cry, foghorn: () => F.foghorn(), hornHi: () => F.foghorn(174.6), heart: F.heart, wing: F.wing, meteor: F.meteor,
  // 铺底
  sea: B.sea, lap: B.lap, shore: B.shore, wind: B.wind, rain: B.rain, wake: B.wake, under: B.under, night: B.night, lava: B.lava, ice: B.ice, wreck: B.wreck, abyss: B.abyss, crowd: U.crowd, engine: U.engine,
  lineHum: B.lineHum, lineSing: B.lineSing, lineHarm: B.lineHarm, lineTear: B.lineTear, ratchet: B.ratchet, spin: B.spin,
};
export function specOf(id: string): (() => Gen<Sample>) | null { const i = id.indexOf(':'); if (i < 0) return ONE[id] ?? null; const d = (INST as Record<string, InstDef>)[id.slice(0, i)], m = Number(id.slice(i + 1)); return d ? () => d.make(m) : null; }
export const instIds = (k: string) => (INST as Record<string, InstDef>)[k]?.midis.map((m) => `${k}:${m}`) ?? [];
/** 离目标音高最近的采样 */
export function nearest(k: InstId, midi: number): number { const a: number[] = INST[k].midis; let b = a[0]!; for (const m of a) if (Math.abs(m - midi) < Math.abs(b - midi)) b = m; return b; }
