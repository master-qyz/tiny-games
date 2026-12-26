// 跨模块共用的 id 与基础参数，任何人不得另编。
import type { MatId, RegionId, Clan } from '../core/types';
import { T, t } from '../i18n';
export const SHIP_IDS = ['skiff', 'sunrunner', 'roadie', 'skimmer', 'mainstage', 'weightless'] as const;
export type ShipId = (typeof SHIP_IDS)[number];
export interface ShipDef { id: ShipId; name: string; joke: string; len: number; beam: number; /** 甲板钓位相对船原点 */ stand: [number, number, number]; speed: number; accel: number; turn: number; draft: number; tow: number; hold: number; live: number; price: number; gearReq: number; desc: string }
export const SHIPS: Record<ShipId, ShipDef> = {
  skiff: { id: 'skiff', name: 'Skiff', joke: 'Good Enough', len: 5, beam: 1.5, stand: [0, 0.35, -0.8], speed: 7, accel: 1.6, turn: 0.75, draft: 0.4, tow: 0.6, hold: 10, live: 1, price: 0, gearReq: 1, desc: 'A few planks, one outboard, three generations of opinions.' },
  sunrunner: { id: 'sunrunner', name: 'Sunrunner', joke: 'Mostly Dry II', len: 8, beam: 2.2, stand: [0, 0.55, -2.4], speed: 9, accel: 1.7, turn: 0.62, draft: 0.6, tow: 0.8, hold: 18, live: 2, price: 1800, gearReq: 2, desc: 'New canopy, new paint. Do not ask what happened to Mostly Dry I.' },
  roadie: { id: 'roadie', name: 'Roadie', joke: 'Turn It Up, Tunde', len: 15, beam: 4.6, stand: [0, 1.5, -5.2], speed: 11, accel: 1.5, turn: 0.5, draft: 1.2, tow: 1, hold: 32, live: 2, price: 9000, gearReq: 3.5, desc: 'A tour boat with a wall of speakers on the back. The fish hear you coming. They come anyway.' },
  skimmer: { id: 'skimmer', name: 'Skimmer', joke: 'Hold Onto Your Hat', len: 13, beam: 3, stand: [0, 1.1, -4.6], speed: 16, accel: 2.4, turn: 0.6, draft: 0.9, tow: 1.25, hold: 28, live: 2, price: 36000, gearReq: 5, desc: 'A hydrofoil that treats waves as a suggestion. Built for Voltage Bay.' },
  mainstage: { id: 'mainstage', name: 'Mainstage', joke: 'Bigger Than It Looks', len: 26, beam: 7.5, stand: [0, 2.6, -9.5], speed: 12.5, accel: 1.2, turn: 0.38, draft: 1.8, tow: 1.8, hold: 60, live: 3, price: 140000, gearReq: 7, desc: 'Three decks, its own stage, and room to jam with something enormous.' },
  weightless: { id: 'weightless', name: 'Weightless', joke: '(Tunde thought about it for days and left it blank.)', len: 9, beam: 2, stand: [0, 0.6, -2.8], speed: 18, accel: 2.8, turn: 0.7, draft: 0.4, tow: 2, hold: 50, live: 3, price: 0, gearReq: 9, desc: 'It does not touch the water. It does not touch anything. It just goes.' },
};
/** 起获一条鱼掉的材料：scale:<族类> × ceil(tier/2)；25% 得 core:<海域>；9 级以上首次得 relic:<id> */
export const matName = (m: MatId, regionName: (r: RegionId) => string, clanName: (c: Clan) => string, spName: (s: string) => string): string => {
  const [k, v] = m.split(':'); if (k === 'scale') return T`${clanName(v as Clan)} Scale`; if (k === 'core') return T`${regionName(v as RegionId)} Core`; if (k === 'relic') return T`${spName(v!)}'s Token`;
  return t(({ wood: 'Timber', iron: 'Iron', silk: 'Braid', pearl: 'Pearl' } as Record<string, string>)[k!] ?? k!);
};
export const FX_ELEM = ['thunder', 'ice', 'water', 'fire', 'wind', 'blood', 'ink', 'gold', 'spirit', 'sound', 'iron', 'wood'] as const;
export const FX_FORM = ['burst', 'ring', 'beam', 'rain', 'field', 'shield', 'trail', 'mark', 'shatter', 'chain'] as const;
export const SCHOOL_ELEM = { heavy: 'iron', flow: 'water', volt: 'thunder', frost: 'ice', crew: 'spirit', drift: 'wind', rig: 'gold', remix: 'sound' } as const;
export const PROP_KINDS = ['buoy', 'net', 'cannon', 'mine', 'sonar', 'autoreel', 'icefield', 'ice', 'totem', 'spirit', 'anchor', 'lantern'] as const;
/** 谱点总量：2~60 级每级 1 点，每条海主 1 点 */
export const pointsAt = (level: number, lords: number) => Math.max(0, level - 1) + lords;
