// 船改装：六艘船各四类，每类五级（上限由归岛船坞决定）。id = `${船}:${类}`，存进 Save.shipMods。
import type { MatId, RegionId } from '../core/types';
import type { Passive, StatMods } from '../sim/fight/api';
import { SHIPS, SHIP_IDS } from './ids';
import { T, t } from '../i18n';
import type { ShipDef, ShipId } from './ids';
export type ModKind = 'fan' | 'shen' | 'cang' | 'tai';
export const MOD_KINDS: ModKind[] = ['fan', 'shen', 'cang', 'tai'];
export const MOD_INFO: Record<ModKind, { ch: string; name: string; tip: string }> = {
  fan: { ch: 'EN', name: t('Engine|~boat part'), tip: 'Each level: 5% faster, 6% quicker off the mark.' },
  shen: { ch: 'HU', name: t('Hull|~boat part'), tip: 'Each level: 8% steadier when towed, 4% faster turns.' },
  cang: { ch: 'HO', name: t('Hold|~boat part'), tip: 'Each level: 15% more hold, 2 slots at least. Level 3 adds a Livewell slot.' },
  tai: { ch: 'DK', name: t('Deck|~boat part'), tip: "Each level: +6 m of line, +2 max Line. Level 3 unlocks this boat's trick. Level 5 makes it better." },
};
export const MOD_MAX = 5;
/** 每艘船每类改装的叫法与一句话。Tunde 起的名，他一本正经 */
const KIT: Record<ShipId, { [K in ModKind]: [name: string, line: string] } & { perk: [name: string, desc: (d: number) => string, mods: (d: number) => StatMods] }> = {
  skiff: {
    fan: ['Borrowed Outboard', 'Starts on the third pull. The owner has stopped asking.'], shen: ['Patches on Patches', "More patch than boat by now. So it's basically new."], cang: ['Taller Bucket', "Stack it up. If it doesn't fall over, it counts as storage."], tai: ['Camping Chair', 'Low, creaky, one cup holder. The closest seat to the water anywhere.'],
    perk: [t('Light Feet'), (d) => T`Small boat, small splash: bites come ${10 * d}% faster, +${6 * d}% Quality.`, (d) => ({ bite: { mul: 1 + 0.1 * d }, quality: { mul: 1 + 0.06 * d } })],
  },
  sunrunner: {
    fan: ['New Spark Plugs', 'Purrs like Biscuit when the numbers are good.'], shen: ['Bendy Ribs', "It bends, so it doesn't break. Tunde says people should try it."], cang: ['Secret Drawer', "For fish. Don't ask what was in it before."], tai: ['Knee Cushion', "For people who fish on their knees. You're welcome, knees."],
    perk: [t('Rain on the Roof'), (d) => T`You can hear the line under that canopy: ${4 * d}% wider timing, +${4 * d}% Hype.`, (d) => ({ window: { mul: 1 + 0.04 * d }, jinGain: { mul: 1 + 0.04 * d } })],
  },
  roadie: {
    fan: ['Tour Bus Engine', 'Came out of a real bus. Still beeps when it backs up.'], shen: ['Bumper Rails', "For parking. Also for whales who don't look where they're going."], cang: ['Road Cases', 'Thirteen watertight boxes. If one floods, you have twelve. Tunde checked.'], tai: ['Back Balcony', 'High up and windy, with a great view of your own mistakes.'],
    perk: [t('Merch Table'), (d) => T`Everybody stops to look: fish sell for ${5 * d}% more, loot is ${8 * d}% better.`, (d) => ({ coin: { mul: 1 + 0.05 * d }, luck: { mul: 1 + 0.08 * d } })],
  },
  skimmer: {
    fan: ['Red Button', "The label says DON'T. Everybody does."], shen: ['Wave Splitter', 'For having a quiet word with big waves.'], cang: ['Cargo Nets', "Nothing rolls around if everything's hanging."], tai: ['Leg Straps', "You're tied to the boat, the fish is tied to you. Nobody leaves early."],
    perk: [t('Wave Rider'), (d) => T`The boat runs with the fish: ${10 * d}% steadier when towed, ${4 * d}% faster reeling.`, (d) => ({ tow: { mul: 1 + 0.1 * d }, reel: { mul: 1 + 0.04 * d } })],
  },
  mainstage: {
    fan: ['All Three Engines', 'Turn them all on and you can feel it in your teeth.'], shen: ['Ice Belt', 'You bump into an iceberg. The iceberg says sorry.'], cang: ['Deck Four', "The plans say three decks. Let's keep this between us."], tai: ['Two-Person Winch', "There's one of you. Tunde believes in you."],
    perk: [t('Not Going Anywhere'), (d) => T`Too heavy to argue with: +${7 * d} max Line, and the line is ${4 * d}% stronger.`, (d) => ({ lineHp: { add: 7 * d }, strength: { mul: 1 + 0.04 * d } })],
  },
  weightless: {
    fan: ['No Engine', 'He took it out and the boat got faster. Tunde sat on the dock all night over that.'], shen: ['No Nails', 'Not a single one. The wood just agreed to it.'], cang: ['Nothing Inside', "It's empty. That's why everything fits."], tai: ['No Seat', "Stand, sit, lie down. The boat doesn't mind."],
    perk: [t('Easy Does It'), (d) => T`It never fights back: the Red costs ${8 * d}% less Line, skills reload ${5 * d}% faster.`, (d) => ({ redCost: { mul: 1 - 0.08 * d }, cdr: { mul: 1 + 0.05 * d } })],
  },
};
export interface ShipModDef { id: string; ship: ShipId; kind: ModKind; name: string; line: string; tip: string }
export const SHIPMODS: ShipModDef[] = SHIP_IDS.flatMap((ship) => MOD_KINDS.map((kind) => ({ id: `${ship}:${kind}`, ship, kind, name: KIT[ship][kind][0], line: KIT[ship][kind][1], tip: MOD_INFO[kind].tip })));
export const SHIPMOD_MAP: Map<string, ShipModDef> = new Map(SHIPMODS.map((m) => [m.id, m]));
const BASE_COIN: Record<ShipId, number> = { skiff: 60, sunrunner: 260, roadie: 1000, skimmer: 3400, mainstage: 9500, weightless: 16000 };
const CORE: Record<ShipId, RegionId> = { skiff: 'sunny', sunrunner: 'stacks', roadie: 'ember', skimmer: 'voltage', mainstage: 'neon', weightless: 'hush' };
/** 升到 lv 级的花费（未打折） */
export function modCost(id: string, lv: number): { coin: number; mats: Partial<Record<MatId, number>> } {
  const d = SHIPMOD_MAP.get(id)!, main: MatId = d.kind === 'fan' ? 'silk' : d.kind === 'shen' ? 'iron' : 'wood';
  const mats: Partial<Record<MatId, number>> = { [main]: 2 + lv * 2 }; if (lv >= 2) mats[`core:${CORE[d.ship]}`] = lv - 1;
  return { coin: Math.round((BASE_COIN[d.ship] * Math.pow(1.7, lv - 1)) / 10) * 10, mats };
}
/** 含改装的实际船参数，直接喂给 sail.setShip，不必再传 mods */
export function shipStats(id: ShipId, mods: Record<string, number>, extraHold = 0): ShipDef {
  const b = SHIPS[id], l = (k: ModKind) => mods[`${id}:${k}`] ?? 0, fan = l('fan'), shen = l('shen'), cang = l('cang');
  return {
    ...b, speed: b.speed * (1 + 0.05 * fan), accel: b.accel * (1 + 0.06 * fan), turn: b.turn * (1 + 0.04 * shen), tow: b.tow * (1 + 0.08 * shen),
    hold: b.hold + Math.max(2 * cang, Math.round(b.hold * 0.15 * cang)) + extraHold, live: b.live + (cang >= 3 ? 1 : 0),
  };
}
/** 船带进搏斗的被动：稳性取自船，钓台给弦，三级看家本事、五级加深 */
export function shipPassive(id: ShipId, mods: Record<string, number>): Passive {
  const tai = mods[`${id}:tai`] ?? 0, d = tai >= 5 ? 1.6 : tai >= 3 ? 1 : 0, st = shipStats(id, mods), perk = KIT[id].perk;
  const m: StatMods = { tow: { mul: st.tow } }; if (tai) { m.lineLen = { add: 6 * tai }; m.lineHp = { add: 2 * tai }; }
  if (d) for (const [k, v] of Object.entries(perk[2](d)) as [keyof StatMods, NonNullable<StatMods[keyof StatMods]>][]) { const o = (m[k] ??= {}); if (v.add) o.add = (o.add ?? 0) + v.add; if (v.mul) o.mul = (o.mul ?? 1) + v.mul - 1; }
  return { id: 'ship:' + id, name: d ? perk[0] : SHIPS[id].name, desc: () => (d ? perk[1](d) : t('No trick yet. Get the Deck to level 3.')), mods: m };
}
export const shipPerk = (id: ShipId) => ({ name: KIT[id].perk[0], desc: KIT[id].perk[1](1) });
