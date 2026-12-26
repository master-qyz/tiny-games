// 船改装：六艘船各四类，每类五级（上限由归岛船坞决定）。id = `${船}:${类}`，存进 Save.shipMods。
import type { MatId, RegionId } from '../core/types';
import type { Passive, StatMods } from '../sim/fight/api';
import { SHIPS, SHIP_IDS } from './ids';
import type { ShipDef, ShipId } from './ids';
export type ModKind = 'fan' | 'shen' | 'cang' | 'tai';
export const MOD_KINDS: ModKind[] = ['fan', 'shen', 'cang', 'tai'];
export const MOD_INFO: Record<ModKind, { ch: string; name: string; tip: string }> = {
  fan: { ch: '帆', name: '帆具', tip: '每级航速 +5%，起步 +6%' },
  shen: { ch: '身', name: '船身', tip: '每级船稳 +8%，转舵 +4%' },
  cang: { ch: '舱', name: '舱室', tip: '每级舱位 +15%（至少两格），三级起活舱多一格' },
  tai: { ch: '台', name: '钓台', tip: '每级弦长 +6 米，弦韧上限 +2；三级得看家本事，五级再进一层' },
};
export const MOD_MAX = 5;
/** 每艘船每类改装的叫法与一句话。鲁大脚起的，谁也拦不住 */
const T: Record<ShipId, { [K in ModKind]: [name: string, line: string] } & { perk: [name: string, desc: (d: number) => string, mods: (d: number) => StatMods] }> = {
  skiff: {
    fan: ['床单帆', '原来是床单。洗过了。'], shen: ['补丁船底', '补丁比船底多，所以现在补丁才是船底。'], cang: ['加高木桶', '往上摞，不倒就算容量。'], tai: ['小马扎', '坐得低，离水近，听得清。'],
    perk: ['轻舟', (d) => `船小浪不欺：咬钩快 ${10 * d}%，品相多得 ${6 * d}%。`, (d) => ({ bite: { mul: 1 + 0.1 * d }, quality: { mul: 1 + 0.06 * d } })],
  },
  sunliner: {
    fan: ['新蒲席', '蒲席吃风，也吃过老鼠。现在没有老鼠了，大概。'], shen: ['双层竹骨', '竹子会弯，弯了就不断。人也一样。'], cang: ['篷下暗格', '藏鱼的地方。以前藏过别的，不提了。'], tai: ['船头软垫', '跪着钓鱼的人，膝盖会感谢你。'],
    perk: ['篷里听雨', (d) => `隔着篷子听弦：判定窗口宽 ${4 * d}%，劲多得 ${4 * d}%。`, (d) => ({ window: { mul: 1 + 0.04 * d }, jinGain: { mul: 1 + 0.04 * d } })],
  },
  roadie: {
    fan: ['硬帆换新竹', '一格一格地升，声音像在打算盘。'], shen: ['加厚龙骨', '龙骨是请来的，花了三坛酒。'], cang: ['水密隔舱', '撞穿一间，还有十二间。鲁大脚试过。'], tai: ['尾楼钓座', '高，看得远，风也大，帽子系紧。'],
    perk: ['大富大贵', (d) => `船尾的鹢鸟开了光：卖价多 ${5 * d}%，掉落多 ${8 * d}%。`, (d) => ({ coin: { mul: 1 + 0.05 * d }, luck: { mul: 1 + 0.08 * d } })],
  },
  skipjack: {
    fan: ['斜桁快帆', '吃满风的时候，船会哼歌。'], shen: ['铁皮剖浪首', '专门用来跟浪讲道理。'], cang: ['网兜舱', '东西不会滚，因为全吊着。'], tai: ['绑腿桩', '人绑在船上，鱼绑在线上，谁也别想先走。'],
    perk: ['骑浪', (d) => `船跟着鱼跑：拖舟更稳 ${10 * d}%，收线快 ${4 * d}%。`, (d) => ({ tow: { mul: 1 + 0.1 * d }, reel: { mul: 1 + 0.04 * d } })],
  },
  headliner: {
    fan: ['三桅满帆', '全升起来的时候，后面的船会以为天黑了。'], shen: ['裹铁船腰', '冰撞上来，冰先道歉。'], cang: ['第四层', '图纸上只有三层。先别告诉别人。'], tai: ['绞盘钓台', '两个人推的绞盘，一个人用，因为只有一个人。'],
    perk: ['泰山不动', (d) => `船重压得住：弦韧上限 +${7 * d}，弦强多 ${4 * d}%。`, (d) => ({ lineHp: { add: 7 * d }, strength: { mul: 1 + 0.04 * d } })],
  },
  weightless: {
    fan: ['无帆', '拆了帆，反而更快。鲁大脚想不通，蹲在岸上抽了一宿烟。'], shen: ['无钉', '一颗钉子也没有，靠木头自己愿意。'], cang: ['虚舱', '空的，所以装得下。'], tai: ['无座', '站着，坐着，躺着，都行。'],
    perk: ['虚舟', (d) => `不较劲，也就不受伤：弦受的消耗少 ${8 * d}%，冷却快 ${5 * d}%。`, (d) => ({ redCost: { mul: 1 - 0.08 * d }, cdr: { mul: 1 + 0.05 * d } })],
  },
};
export interface ShipModDef { id: string; ship: ShipId; kind: ModKind; name: string; line: string; tip: string }
export const SHIPMODS: ShipModDef[] = SHIP_IDS.flatMap((ship) => MOD_KINDS.map((kind) => ({ id: `${ship}:${kind}`, ship, kind, name: T[ship][kind][0], line: T[ship][kind][1], tip: MOD_INFO[kind].tip })));
export const SHIPMOD_MAP: Map<string, ShipModDef> = new Map(SHIPMODS.map((m) => [m.id, m]));
const BASE_COIN: Record<ShipId, number> = { skiff: 60, sunliner: 260, roadie: 1000, skipjack: 3400, headliner: 9500, weightless: 16000 };
const CORE: Record<ShipId, RegionId> = { skiff: 'sunny', sunliner: 'stacks', roadie: 'ember', skipjack: 'voltage', headliner: 'neon', weightless: 'hush' };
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
  const tai = mods[`${id}:tai`] ?? 0, d = tai >= 5 ? 1.6 : tai >= 3 ? 1 : 0, st = shipStats(id, mods), perk = T[id].perk;
  const m: StatMods = { tow: { mul: st.tow } }; if (tai) { m.lineLen = { add: 6 * tai }; m.lineHp = { add: 2 * tai }; }
  if (d) for (const [k, v] of Object.entries(perk[2](d)) as [keyof StatMods, NonNullable<StatMods[keyof StatMods]>][]) { const o = (m[k] ??= {}); if (v.add) o.add = (o.add ?? 0) + v.add; if (v.mul) o.mul = (o.mul ?? 1) + v.mul - 1; }
  return { id: 'ship:' + id, name: d ? perk[0] : SHIPS[id].name, desc: () => (d ? perk[1](d).replace(/(\d+\.\d)\d+/g, '$1') : '还没有看家本事，钓台改到三级就有。'), mods: m };
}
export const shipPerk = (id: ShipId) => ({ name: T[id].perk[0], desc: T[id].perk[1](1) });
