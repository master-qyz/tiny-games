// 各港货架。装备与饵的本体在 data/gear、data/baits（构筑模块），这里只管「哪儿、什么时候、什么价」。
import type { MatId, RegionId } from '../core/types';
import type { StatMods } from '../sim/fight/api';
export interface ShopDef { region: RegionId; keeper: string; name: string; hello: string[]; /** 装备阶范围 */ gear: [number, number]; /** 木铁丝的单价倍率 */ mat: number }
export const SHOPS: Record<RegionId, ShopDef> = {
  sunny: { region: 'sunny', keeper: 'biscuit', name: "Biscuit's Market", hello: ['Fish first. Then talking.', 'The scale is honest today. It was honest yesterday, too. Just more on my side.', "You owe me one shrimp. I'm not saying anything. I'm just looking at you."], gear: [1, 3], mat: 1 },
  stacks: { region: 'stacks', keeper: 'noodle', name: "Biscuit's Market, Upstairs", hello: ["Fog's in. Feel around and tell me what you found.", "I'm out of change. Is a mango okay?", "It's good strong rope. I've been hanging from it all morning."], gear: [2, 4], mat: 1.6 },
  ember: { region: 'ember', keeper: 'soot', name: "Biscuit's Market, Extra Hot", hello: ["Iron is cheap. Water isn't.", "Don't lean on that wall. That's the oven.", 'Hot deals today. I mean it. Use the gloves.'], gear: [4, 5], mat: 2.2 },
  rustwater: { region: 'rustwater', keeper: 'rivet', name: "Biscuit's Market, Secondhand", hello: ['All of this came off ships. No ship has complained.', 'This compass only points at its last owner. Half price.', 'No returns until the fog clears. It never clears.'], gear: [5, 6], mat: 3 },
  voltage: { region: 'voltage', keeper: 'fuzz', name: "Biscuit's Market, Indoors", hello: ["(from under the table) Thick rope's on the left! Take it! Just take it!", 'Speak up! No! Not like that! That sounded like thunder!', "Buy two things and I'll hold your hand. Please buy two things."], gear: [6, 7], mat: 4.2 },
  neon: { region: 'neon', keeper: 'glowstick', name: "Biscuit's Market, Open Late", hello: ["Take your time. It's not getting any lighter.", '(One paw points at the price tag. The rest of Glowstick is asleep.)', "This rock glows. That's all it does. It's very good at it."], gear: [7, 8], mat: 5.6 },
  aurora: { region: 'aurora', keeper: 'mochi', name: "Biscuit's Market, On Ice", hello: ['Door first. Then hello.', "There's ice on your eyebrows. I'll give you one clam for it.", "Hand warmers are on the left. I'm not one of them. …Fine. Five minutes."], gear: [8, 9], mat: 7.5 },
  hush: { region: 'hush', keeper: 'biscuit', name: "Biscuit's Market, North", hello: ['The island moved, so the shop moved. Nobody helped me carry it.', "You're my only customer, so you get the best price here. Also the worst.", 'This water has a second me in it. He copies everything I do. Bad for business.'], gear: [9, 10], mat: 9 },
  skysea: { region: 'skysea', keeper: 'biscuit', name: "Biscuit's Market, Top Floor", hello: ['I am now the highest cat in the world. The prices are up here too.', 'If you drop it, it drops for a very long time. Two hands, please.', "I told Nimbus to sweep. Sweep WHAT, he says. It's all cloud."], gear: [10, 10], mat: 9 },
};
/** 木铁丝的底价与每日货量 */
export const MAT_STOCK: { id: MatId; coin: number; n: number }[] = [{ id: 'wood', coin: 14, n: 20 }, { id: 'iron', coin: 26, n: 14 }, { id: 'silk', coin: 48, n: 10 }];
/** 精魄订货：价 = 该海域一条同级鱼价的若干倍 */
export const CORE_FISH = 2.2;
export interface PaintDef { id: string; name: string; desc: string; coin?: number; pearl?: number; token?: number; from?: string; hull: number; trim: number; sail: number }
/** 涂装：颜色为 sRGB 十六进制，船模块自取 */
export const PAINTS: PaintDef[] = [
  { id: 'plain', name: 'Factory Fresh', desc: 'The color it came in. Tunde calls it "Before."', coin: 0, hull: 0xfff6e6, trim: 0xff6b4a, sail: 0x23c9c4 },
  { id: 'haiqing', name: 'Lagoon', desc: 'Park it in Sunny Cay and it disappears. Remember where you left it.', coin: 400, hull: 0x12c8c0, trim: 0xffffff, sail: 0xffd23f },
  { id: 'zhusha', name: 'Hot Sauce', desc: 'Red, loud and proud. The fish are happy for you.', coin: 1200, hull: 0xff3b2f, trim: 0xffc933, sail: 0xfff3dc },
  { id: 'mo', name: 'Blackout', desc: 'Please keep a light on at night. Tunde has walked into this boat twice.', coin: 3600, hull: 0x17141f, trim: 0xff2bd6, sail: 0x4a4560 },
  { id: 'zhuqing', name: 'Lime Time', desc: 'Odile says this color grows. Water it and see.', coin: 6000, hull: 0xb6f23a, trim: 0x1e7a4c, sail: 0xf6ffd8 },
  { id: 'ouhe', name: 'Bubblegum', desc: "Tunde says it isn't pink. Nobody asked him.", coin: 14000, hull: 0xff8ac4, trim: 0x7a3bff, sail: 0xfff0f8 },
  { id: 'jinlin', name: 'Solid Gold', desc: 'On a sunny day nobody can look straight at you. Good.', pearl: 8, hull: 0xffc21a, trim: 0xfff1a8, sail: 0xff8a00 },
  { id: 'yese', name: 'Glow Up', desc: 'Paint from Neon Gulf. The darker it gets, the more it shows off.', pearl: 12, hull: 0x1a0f4a, trim: 0x19e3ff, sail: 0xff2bd6 },
  { id: 'shuangbai', name: 'Snow Day', desc: "Park next to an iceberg and you'll have to whistle for it.", pearl: 10, hull: 0xeaf6ff, trim: 0x6ec8ff, sail: 0xb9a8ff },
  { id: 'tianya', name: 'Tour Wrap', desc: 'It comes back from every Freestyle run a slightly different color. Nobody touches it.', token: 30, from: 'Freestyle', hull: 0x5b2bff, trim: 0xff7a3d, sail: 0x19e3ff },
];
/** 特别之物：不进装备栏，买了就生效 */
export interface SpecialDef { id: string; name: string; desc: string; lv: number; region?: RegionId; coin?: number; pearl?: number; token?: number; /** 只卖一次 */ once?: boolean; give?: { mats?: Partial<Record<MatId, number>>; bait?: Record<string, number>; flag?: string; coinPerLv?: number }; mods?: StatMods }
export const SPECIALS: SpecialDef[] = [
  { id: 'sp:gourd', name: "Nana's Water Bottle", desc: 'Max Line +4, for good. It still sloshes. Nobody has dared to check.', lv: 3, region: 'sunny', coin: 480, once: true, mods: { lineHp: { add: 4 } } },
  { id: 'sp:hat', name: 'Rubber Hat', desc: 'Shock, heat and cold proof +6%. Nobody has been struck by lightning in this hat. Or asked to dance.', lv: 9, region: 'stacks', coin: 3200, once: true, mods: { resShock: { add: 0.06 }, resHeat: { add: 0.06 }, resCold: { add: 0.06 } } },
  { id: 'sp:glove', name: 'Welding Mitts', desc: 'The Red costs 8% less Line. Got them dirty? Throw them in the fire. They come out cleaner.', lv: 16, region: 'ember', coin: 9800, once: true, mods: { redCost: { mul: 0.92 } } },
  { id: 'sp:bell', name: 'Know-It-All Bell', desc: 'Fish bite 10% faster. It rings right before a fish shows up, then acts like it always knew.', lv: 24, region: 'rustwater', coin: 22000, once: true, mods: { bite: { mul: 1.1 } } },
  { id: 'sp:nail', name: 'Lucky Fuse', desc: "Cooldowns 5% faster. It blew once, and it's been in a great mood ever since.", lv: 32, region: 'voltage', pearl: 5, once: true, mods: { cdr: { mul: 1.05 } } },
  { id: 'sp:prism', name: 'Fish-Eye Lens', desc: 'XXL fish show up 20% more. Or everything just looks bigger. Either way, keep it on.', lv: 40, region: 'neon', pearl: 6, once: true, mods: { big: { mul: 1.2 } } },
  { id: 'sp:ember', name: 'Pocket Heater', desc: "Hype gain +6%. Never switch it off. There isn't a switch, so that's easy.", lv: 48, region: 'aurora', pearl: 7, once: true, mods: { jinGain: { mul: 1.06 } } },
  { id: 'sp:mirror', name: 'Rear-View Mirror', desc: 'Golden fish show up 30% more. Keep an eye on what is behind you. Some of it shines.', lv: 54, region: 'hush', pearl: 9, once: true, mods: { gold: { mul: 1.3 } } },
  { id: 'sp:pearlbox', name: 'Mystery Crate', desc: '8 timber, 8 iron, 6 braid. The mystery is how it all fits.', lv: 14, pearl: 1, give: { mats: { wood: 8, iron: 8, silk: 6 } } },
  { id: 'sp:bait', name: 'Bait Grab Bag', desc: '18 baits, all mixed up, like leftovers. Fish love leftovers.', lv: 10, pearl: 1, give: { bait: { '*': 18 } } },
  { id: 'sp:drum', name: 'Signed Drum', desc: 'Guard damage +5%. Tap it, and somebody far away taps back.', lv: 14, token: 25, once: true, mods: { posture: { mul: 1.05 } } },
  { id: 'sp:knot', name: 'Backstage Knot', desc: "Line strength +5%. Nobody can untie it. That's the whole idea.", lv: 14, token: 45, once: true, mods: { strength: { mul: 1.05 } } },
  { id: 'sp:letter', name: 'Fan Mail', desc: "XP +6%. There's no name on it. Everybody who reads it is sure it's for them.", lv: 14, token: 70, once: true, mods: { xp: { mul: 1.06 } } },
];
export const SPECIAL_MAP: Map<string, SpecialDef> = new Map(SPECIALS.map((s) => [s.id, s]));
export const PAINT_MAP: Map<string, PaintDef> = new Map(PAINTS.map((p) => [p.id, p]));
