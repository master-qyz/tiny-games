// 全局数据契约。纯类型 + 少量常量，不依赖 DOM / three（i18n 也不碰 DOM）。
// 约定：长度米、质量千克、角度弧度、时间秒；y 向上，海平面 y=0；-z 是北。
// 符号表（全项目唯一，拿不准就回来看）：
//  yaw=0 朝北（-z），yaw 增大是向左转；前方 = (-sin yaw, 0, -cos yaw)，右方 = (cos yaw, 0, -sin yaw)。
//  所有模型头朝 -z；鱼原点在体长中点，船原点在水线中心；rotation.set(pitch, yaw, roll, 'YXZ')：pitch>0 抬头，roll>0 左舷下沉。
//  lean.x>0 竿向屏幕右，lean.y>0 抬竿；steer>0 右舵 = yaw 减小。
//  bearing = 从船指向目标的世界 yaw；屏幕横向 = sin(viewYaw - bearing)，>0 在右。
//  windDir = 风吹去的方向（同 yaw 约定）；U.uWind = (-sin d, -cos d) * wind。
//  水深（floor、depthAt、hook.depth）为正 = -heightAt；FishBody.y 水下为负。声像 pan -1 左 +1 右。

import { t } from '../i18n';

// ───────────── 海域 ─────────────
export type ScaleName = 'major' | 'lydian' | 'mixolydian' | 'dorian' | 'minor' | 'phrygian';
export type RegionId = 'sunny' | 'stacks' | 'ember' | 'rustwater' | 'voltage' | 'neon' | 'aurora' | 'hush' | 'skysea';
export const REGION_ORDER: RegionId[] = ['sunny', 'stacks', 'ember', 'rustwater', 'voltage', 'neon', 'aurora', 'hush', 'skysea'];
export type WeatherId = 'clear' | 'cloudy' | 'mist' | 'rain' | 'storm' | 'snow' | 'aurora' | 'ash' | 'still';
export type RGB = [number, number, number]; // 线性空间 0..1（可大于 1 表示自发光）

export interface SeaLook {
  /** 每米吸收系数 RGB（Beer-Lambert），越大越快变黑。清澈热带约 [0.35,0.07,0.05] */
  absorb: RGB;
  /** 散射颜色（深水呈现的颜色，线性） */
  scatter: RGB;
  /** 能见度米数，水下雾 */
  clarity: number;
  /** 基准风速 m/s（决定 FFT 海浪能量）；天气会在此基础上加 */
  wind: number;
  /** 涌浪波高米 / 波长米 */
  swell: [height: number, length: number];
  choppy: number;
  foam: number; // 0..1.5 白沫量
  glow?: RGB;   // 荧光海：扰动处自发光
  mirror?: number; // 0..1 镜面海（压平小浪）
  cloudSea?: boolean; // 天海：海面是云
}
export interface SkyLook {
  /** 大气浊度、霾 */
  turbidity: number;
  hazeColor: RGB; hazeDensity: number; // 空气透视
  cloud: number; // 基准云量 0..1
  cloudColor?: RGB;
  /** 锁定时刻（长夜、永暮）；不填则日夜循环 */
  lockTime?: number;
  stars?: number; aurora?: number; milkyway?: number; moon?: number;
  /** 调色：色温偏移、饱和、对比 */
  grade?: { temp?: number; tint?: number; sat?: number; contrast?: number; lift?: RGB };
}
export type IslandKind = 'tropical' | 'mesa' | 'volcano' | 'wreck' | 'storm' | 'crystal' | 'ice' | 'mirror' | 'sky' | 'home';
export interface IslandDef {
  id: string; name: string; x: number; z: number;
  /** 岛屿大致半径与最高点（米） */
  r: number; h: number;
  kind: IslandKind; seed: number;
  /** 植被密度 0..1 */
  flora?: number;
  /** angle：从岛心指向港口的方向，(dx,dz)=(cos,sin)；-PI/2 即朝北。scale 1 渡口 2 村镇 3 城 */
  harbor?: { angle: number; name?: string; scale?: 1 | 2 | 3 };
  landmark?: LandmarkId;
  /** 剧情开关：为真时隐藏（负屿离开后，该岛消失） */
  hiddenIf?: string; shownIf?: string;
}
export type LandmarkId = 'lighthouse' | 'arch' | 'bandshell' | 'bigtree' | 'shipwreck' | 'crater' | 'coil' | 'whalebone' | 'stiltvillage' | 'gondola' | 'icespire' | 'soundstones' | 'waterfall' | 'giantlamp' | 'bell' | 'pools' | 'ferriswheel' | 'dome' | 'cranes';
export type ZoneKind = 'shore' | 'reef' | 'open' | 'deep' | 'wreck' | 'weed' | 'cave' | 'ice' | 'vent' | 'sky';
/** 有名字的钓点。普通开阔水面按水深归入 open/deep/shore */
export interface FishZone { id: string; name: string; x: number; z: number; r: number; kind: ZoneKind; depth: number; secret?: { time?: [number, number]; weather?: WeatherId[]; hint: string } }
export interface RegionDef {
  id: RegionId; name: string; sub: string; order: number;
  /** 可航行半径 */
  radius: number;
  sea: SeaLook; sky: SkyLook;
  weather: { id: WeatherId; w: number }[];
  seabed: { depth: number; kind: 'sand' | 'coral' | 'lava' | 'weed' | 'mud' | 'ice' | 'void' | 'cloud'; color: RGB };
  islands: IslandDef[]; zones: FishZone[];
  /** 这片海的歌：主音 MIDI、调式、速度、曲风。鱼的 riff、弦音、界面音都落在它的五音和弦上（见 audio/theory） */
  mode: { root: number; scale: ScaleName; bpm: number; genre: string };
  /** 正午（或锁定时刻）屏幕目标色，sRGB 十六进制：浅水、深水、天顶、天边、两个独占点缀色。渲染、界面、海图共用 */
  pal: { shallow: string; deep: string; zenith: string; horizon: string; a: string; b: string };
  lord?: SpeciesId; giant?: SpeciesId;
  level: [number, number]; // 建议等级
  blurb: string;
}

// ───────────── 鱼 ─────────────
export type SpeciesId = string;
export type Tier = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10;
export type Rarity = 1 | 2 | 3 | 4 | 5; // 常见 少见 稀有 珍奇 传说
/** 族类：百鳞流与食性使用 */
export type Clan = 'silver' | 'reef' | 'hunter' | 'bill' | 'eel' | 'ray' | 'bottom' | 'shell' | 'ink' | 'jelly' | 'abyss' | 'whale' | 'ancient' | 'spirit';
export type TimeSlot = 'dawn' | 'day' | 'dusk' | 'night';
export type BaitTag = 'worm' | 'shrimp' | 'fish' | 'squid' | 'plant' | 'shiny' | 'blood' | 'glow' | 'hot' | 'cold' | 'song' | 'spirit' | 'live';

/** 手法（拆招的输入判定类别），见 DESIGN 2.3 */
export type Tech = 'oppose' | 'give' | 'bow' | 'hoist' | 'pluck' | 'pump' | 'unwind' | 'still' | 'rhythm' | 'tune' | 'track' | 'chase' | 'breath' | 'arc' | 'steer' | 'doubt';
/** ch 是没有图标时的兜底缩写；手法名只在命中后、图鉴与任务里出现，单词都带语境 */
export const TECH_INFO: Record<Tech, { ch: string; name: string; tip: string }> = {
  oppose: { ch: 'CO', name: t('Counter|~technique'), tip: t('Lean the opposite way it runs, and hold.') },
  give: { ch: 'GV', name: t('Give|~technique'), tip: t('Give while it runs. Strike when it slows, and its head comes around.') },
  bow: { ch: 'DP', name: t('Dip|~technique'), tip: t('Lean down and go hands off while it jumps. Strike on the splash.') },
  hoist: { ch: 'LF', name: t('Lift|~technique'), tip: t('Lean up and Reel. Get its head up before it finds a hole.') },
  pluck: { ch: 'PK', name: t('Pluck|~technique'), tip: t('Keep the line tight and Strike on the beat until it pops loose.') },
  pump: { ch: 'PU', name: t('Pump|~technique'), tip: t('Lean up, lean down, and repeat. Peel it off the bottom.') },
  unwind: { ch: 'SP', name: t('Spin|~technique'), tip: t('Lean in circles, the opposite way it rolls.') },
  still: { ch: 'WT', name: t('Wait|~technique'), tip: t('Hands off everything until it passes.') },
  rhythm: { ch: 'BT', name: t('Beat|~technique'), tip: t('Strike along with its beat.') },
  tune: { ch: 'TN', name: t('Tune|~technique'), tip: t('Reel for higher, Give for lower. Find its note and stay there.') },
  track: { ch: 'TR', name: t('Track|~technique'), tip: t('Only one of them shakes your line. Lean toward that one.') },
  chase: { ch: 'CH', name: t('Chase|~technique'), tip: t('It wants a slack line. Reel like mad, then let go and lean aside.') },
  breath: { ch: 'BR', name: t('Breathe|~technique'), tip: t('Give when it breathes in. Reel when it breathes out.') },
  arc: { ch: 'WV', name: t('Weave|~technique'), tip: t('Lean along the curve, point by point, to walk the line free.') },
  steer: { ch: 'ST', name: t('Steer|~technique'), tip: t('It tows you. Point the bow where it goes, then Reel.') },
  doubt: { ch: 'FK', name: t('Fake-out|~technique'), tip: t('The sign is lying. Watch the body and answer that.') },
};
export type MoveId = string;
/** 鱼种所带招式：引用招式库 id，可覆写参数 */
export interface MoveRef { id: MoveId; w?: number; /** 只在该斗志阶段及之后使用 1..3 */ from?: 1 | 2 | 3; p?: Record<string, number> }

export type BodyPlan = 'fusiform' | 'slab' | 'disc' | 'eel' | 'ray' | 'flat' | 'shark' | 'bill' | 'angler' | 'puffer' | 'box' | 'squid' | 'octo' | 'jelly' | 'horse' | 'whale' | 'ribbon' | 'sunfish' | 'crab' | 'turtle' | 'catfish' | 'flying' | 'koi' | 'gar' | 'nautilus' | 'dragon';
export type PatternKind = 'plain' | 'counter' | 'stripesV' | 'stripesH' | 'spots' | 'rosette' | 'mottle' | 'net' | 'bands' | 'patch' | 'gradient' | 'scales' | 'cracks' | 'stars' | 'runes' | 'eq' | 'waveform' | 'graffiti' | 'panels';
export type LookExtra = 'barbel' | 'horn' | 'lure' | 'crest' | 'armor' | 'beard' | 'antler' | 'coral' | 'streamers' | 'sail' | 'spikes' | 'tusks' | 'halo' | 'shipwreck' | 'moss' | 'crystals' | 'lavaCracks' | 'icicles' | 'hammer' | 'saw' | 'crown' | 'wings' | 'whiskers' | 'eyespots' | 'lantern';
/** 造型参数。所有比例相对体长=1。缺省值由鱼模型模块按 body 给出 */
export interface FishLook {
  body: BodyPlan;
  h?: number; w?: number;       // 体高、体宽
  head?: number; snout?: number; jaw?: number; eye?: number; // 头长、吻长、下颌突出(-1..1)、眼径
  belly?: number; hump?: number; // 腹部下垂、背部隆起
  tail?: 'fork' | 'lunate' | 'round' | 'fan' | 'pointed' | 'hetero' | 'veil' | 'none'; tailSize?: number;
  dorsal?: { shape: 'sail' | 'spiny' | 'triangle' | 'long' | 'low' | 'split' | 'none'; size?: number; at?: number; len?: number };
  anal?: number; pectoral?: number; pelvic?: number; // 鳍大小倍率
  col: { back: RGB; side: RGB; belly: RGB; fin: RGB; accent?: RGB; eye?: RGB };
  pat?: { kind: PatternKind; scale?: number; amt?: number; col?: RGB };
  shine?: number;  // 金属感 0..1
  irid?: number;   // 虹彩 0..1
  translucent?: number;
  glow?: { col: RGB; amt: number; kind: 'spots' | 'line' | 'belly' | 'eyes' | 'all' | 'pattern' };
  extras?: LookExtra[];
  /** 游动：尾拍频率倍率、身体摆幅倍率 */
  swim?: { freq?: number; amp?: number };
}
/** 动机旋律：五声音级（0=主音，可为负或 >4 跨八度）与时值（拍） */
export interface Motif { notes: number[]; beats: number[]; bpm?: number; timbre?: 'pluck' | 'bell' | 'flute' | 'drum' | 'voice' | 'horn' | 'glass' }
export type FightStyle = 'runner' | 'diver' | 'jumper' | 'spinner' | 'clinger' | 'brawler' | 'trickster' | 'singer' | 'tower' | 'schooler' | 'shocker' | 'ghost' | 'lurker' | 'drifter';

export interface Species {
  id: SpeciesId; name: string;
  /** 一句话俏皮别称 */
  epithet: string;
  regions: RegionId[]; tier: Tier; rarity: Rarity; clan: Clan;
  /** 强度阶覆写：海主、天物必填，普通鱼不填（由海域与体型级推出） */
  pow?: number;
  len: [min: number, max: number]; // 成体长度 m
  /** 质量 = k · len^3 · 1000（k 约 0.008~0.03） */
  k: number;
  zones: ZoneKind[]; depth: [number, number]; times?: TimeSlot[]; weathers?: WeatherId[];
  baits: BaitTag[];
  /** 只能靠活饵连钓出现 */
  chainOnly?: boolean;
  /** 会来吃哪些鱼：族类或具体鱼种 id（用于连钓） */
  eats?: (Clan | SpeciesId)[];
  /** 溜鱼风格与同级倍率（1 为标准） */
  style: FightStyle;
  stat: { stam?: number; pull?: number; speed?: number; agility?: number; temper?: number; cunning?: number; posture?: number };
  moves: MoveRef[];
  /** 连段：背下它的套路才是溜这条鱼的乐趣。3~4 级至少 1 串，5~6 级 2 串，7 级以上 3 串（含一个三连）；1~2 级不写。驭类只能放串尾 */
  strings?: { seq: MoveId[]; from?: 1 | 2 | 3; w?: number }[];
  motif: Motif;
  look: FishLook;
  value: number; // 同级基准倍率，1 为标准
  /** 观察到的打法提示（精通 2 解锁） */
  tactic: string;
  lore: string;
  schooling?: number; // 群游数量，影响环境鱼群展示与「连竿」
  /** 只在这些有名钓点（FishZone.id）里咬钩，秘境专属鱼用；秘境没开时它也不来。缺省不限 */
  spots?: string[];
}

// ───────────── 环境 ─────────────
/** 世界每帧的环境状态：由 world/env 计算，渲染与模拟只读 */
export interface EnvState {
  region: RegionId; time: number; // 0..24
  /** 真实钟点 0..24。lockTime 海域里 time 恒为锁定时刻（天色不动），潮口、秘境、日历仍按 clock 走；其余海域两者相同。缺省按 time */
  clock?: number;
  sunDir: [number, number, number]; moonDir: [number, number, number];
  weather: WeatherId; next: WeatherId; mix: number;
  cloud: number; rain: number; snow: number; fog: number; lightning: number; aurora: number; ash: number;
  wind: number; windDir: number; // m/s, 朝向弧度
  slot: TimeSlot;
}
export type QualityLevel = 'low' | 'mid' | 'high' | 'ultra';

// ───────────── 装备与资源 ─────────────
export type GearSlot = 'rod' | 'reel' | 'line' | 'hook';
export type SchoolId = 'heavy' | 'flow' | 'volt' | 'frost' | 'crew' | 'drift' | 'rig' | 'remix';
export const SCHOOLS: SchoolId[] = ['heavy', 'flow', 'volt', 'frost', 'crew', 'drift', 'rig', 'remix'];
/** 材料：scale:<族类> 鳞、core:<海域> 核、relic:<海主或天物 id> 遗物、wood iron silk pearl */
export type MatId = `scale:${Clan}` | `core:${RegionId}` | `relic:${string}` | 'wood' | 'iron' | 'silk' | 'pearl';
