// 舞台说明书。分镜机（story/game.ts）每帧改这份数据；画面、镜头、界面、声音只照着它演，谁也不许反过来改。
// 分镜机不碰画面，能在 node 里空跑：机器人就是这么把整段戏走一遍的。
// 坐标跟规则一样：米，y 向上，-z 是北，yaw=0 朝北，正前方 (-sin yaw, -cos yaw)。
import type { SeaEvent, SeaInput } from '../api';
import type { Gear } from '../sea1';

export type V3 = [number, number, number];

// ───── 人 ─────
/** hero 是阿浪（show.age 说他几岁）。别的人各有一张模型 */
export type Who = 'hero' | 'dongci' | 'dad' | 'nico' | 'boss' | 'mina' | 'gus' | 'pupil1' | 'pupil2' | 'pupil3';
/** 一个人在哪儿、在干什么。on：'world' 直接用世界坐标；'me' 坐在你这条船上；或者坐在某件东西上（写它的 id），这时 x y z yaw 是船身坐标（x 右舷，-z 船头） */
export interface Actor {
  on: 'world' | 'me' | Thing; x: number; y: number; z: number; yaw: number;
  /** 在做什么，见下面 ACTS；age 这个动作做了几秒（分镜机自己走表）；k 有进度的动作做到几成 */ act: string; age: number; k: number;
  /** 眼睛看哪儿（世界坐标） */ look: V3 | null; /** 正说话 0..1 */ talk: number; /** 手里拿着什么 */ hold?: 'fry' | 'camera' | 'skewer' | 'bass' | 'phone' | '';
}
/** 每个人会的动作。没写的当 idle。hero 平时 act 是 'auto'：照规则自己站、甩、顶、收 */
export const ACTS = {
  hero: ['auto', 'sit'/* 坐船头晃脚 */, 'watch'/* 站着守，竿垂着 */, 'hop'/* k：从 (x,y,z) 跳到船头 */, 'tumble'/* 倒挂在半空 */, 'cheer', 'look'/* 空着手站着 */, 'reach'/* 伸手 */],
  dongci: ['steer', 'eat'/* 捏着小鱼正要吃 */, 'dip'/* 探出船屁股，把小鱼伸进水里涮 */, 'empty'/* 摊开一只空爪子 */, 'shrug'/* 两只空爪举过帽子 */, 'halt'/* 抬一只爪子拦人 */, 'mute'/* 伸爪子关音乐 */, 'hug'/* 抱着鱼 */, 'yank'/* 拽帽子，拧响马达 */, 'scoot'/* 往船尾挪一挪 */, 'press'/* 一爪子按住，不撒手 */, 'asleep'],
  dad: ['steer', 'point'/* 朝水里一指 */, 'splat'/* 让鱼糊了一脸 */, 'wipe'/* 擦脸 */, 'grab'/* 跑过来攥住竿 */, 'tumble', 'cheer', 'idle'],
  nico: ['idle', 'stomp'/* 直跺脚 */, 'shoot'/* 举相机，咔嚓 */, 'wave', 'steer'],
  boss: ['sleep', 'wake'/* 眼一睁，坐起来 */, 'idle', 'weigh', 'nod', 'stare'/* 站起来瞪着看 */],
  mina: ['idle', 'serve', 'give', 'call'/* 招手喊 */, 'sell'], gus: ['knead'/* 搓鱼饵 */, 'point'], pupil1: ['sit', 'grab', 'cheer'], pupil2: ['sit', 'grab', 'cheer'], pupil3: ['sit', 'grab', 'cheer'],
} as const;

// ───── 东西 ─────
/** 能单独摆、单独动的东西 */
export type Thing =
  | 'skiff'/* 动次的船，没人开它、或者飞在天上的时候；平时那条是「me」 */ | 'oldboat'/* 老爸的旧木船。分镜机说 show.hull='oldboat' 时，它就套在你脚下，不在这张表里 */ | 'fishboat' | 'bigboat'/* 学生的大船 */ | 'speedboat'/* 妮可的快船 */ | 'raft' | 'canoe'
  | 'slipper'/* 红拖鞋 */ | 'tacklebox'/* 渔具箱，k 盖子开几成 */ | 'rod'/* 光一根黄竿，漂着、躺着 */ | 'bobber'/* 黄漂 */ | 'fry'/* 一条小鱼 */ | 'mahi' | 'tuna' | 'bass' | 'star'
  | 'crate1' | 'crate2' | 'crate3' | 'crate4'/* 一筐沙丁 */ | 'scale'/* 秤，k 压下去几成 */ | 'rack'/* 架子，四样：线、轮、马达、网兜；n 是亮着的那样（0..3，-1 全暗） */ | 'line1' | 'reel1' | 'motor1' | 'net1'/* 单独一样，近镜头里换上去 */ | 'line0' | 'reel0' | 'motor0' | 'bin'/* 桶 */
  | 'stove'/* 小炭炉，k 炭有多红 */ | 'slab'/* 炉子上那块鱼，k 熟几成 */ | 'skewer' | 'stall'/* 空摊，k 白布掀开几成 */ | 'sign'/* 卖不卖、出租的牌 */ | 'rope'/* 开张拉的绳，k 拉下来几成 */ | 'lights'/* 摊上那串灯，k 亮到第几成 */ | 'freezer' | 'icebox'/* 大冰桶 */ | 'handnet' | 'coins'/* 一把贝币，n 几枚 */;
/** 一样东西摆在哪。on 跟人一样；s 放大几倍；k、n 看上面各样的说明；float 让它随浪起伏 */
export interface Prop { on: 'world' | 'me' | Thing; x: number; y: number; z: number; yaw: number; pitch: number; roll: number; s: number; k: number; n: number; float: boolean }

// ───── 手指要点、要拖的 ─────
/** tap 点一下；drag 从 at 拖到 to；pull 往下拽一截；own 往自己这边拖 */
export interface Spot { id: string; kind: 'tap' | 'drag' | 'pull' | 'own'; at: V3; to?: V3; /** 手指粗，热区半径（按 1200 宽的屏算的 u，至少 56 像素） */ r: number; /** 界面写：做到几成；手指这会儿把东西拖到世界里哪儿（null 没在拖）；这一帧刚做成 */ k: number; p: V3 | null; done: boolean; /** 要不要有一只拇指先示范 */ show: boolean; label?: string; /** 价钱，画成贝壳加数字 */ price?: number }

// ───── 镜头 ─────
/** sea 就是样片那个跟船镜头。fix 是摆好的：pos 站哪、at 看哪；on 说这两个坐标跟着谁走（'world' 不动；'me' 跟着船平移，不跟着转） */
export type Shot = { mode: 'sea' } | { mode: 'fix'; on: 'world' | 'me' | Thing; pos: V3; at: V3; fov: number; /** 竖着拿的时候往后站几倍，不写就照画面宽窄自己算 */ tall?: number };

// ───── 教手 ─────
/** 大拇指：键上按下去、抬起来、往外拉；摇杆上往哪推（画面方向），dash 是推出圈外 */
export interface Teach { key: '' | 'down' | 'up' | 'out'; stick: { x: number; y: number; dash: boolean } | null }
export type Lang = 'xiao' | 'yao' | 'jing' | 'le'; export type Dong = 'ping' | 'shui' | 'zhua' | 'bo';
export interface Line { id: number; by: Who | ''; text: string; t: number; life: number }

export interface Show {
  /** 阿浪几岁；脚下是哪条船（none 是站在石头上、岸上） */ age: 'kid' | 'teen'; hull: 'skiff' | 'oldboat' | 'none';
  /** 几点钟（0..24）。一帧差不到 0.25 就是慢慢走，超过就是跳 */ hour: number;
  /** 黑下去几成；白闪几成（按快门、换家伙那一下） */ fade: number; flash: number;
  cam: Shot; /** 换镜头用几秒推过去；0 是硬切。shotN 每换一次加一 */ ease: number; shotN: number; /** 镜头正晃几成（拖着跑、大浪） */ shake: number;
  actors: Partial<Record<Who, Actor>>; props: Partial<Record<Thing, Prop>>;
  /** 左手、右手。stick：off 不出来，on，dim 他腾不出手。any：按屏幕哪儿都算大键。key：大键露不露；bigKey 大键大一圈；wide 摇杆的圈鼓一圈 */
  hands: { stick: 'off' | 'on' | 'dim'; key: boolean; any: boolean; bigKey: boolean; wide: boolean; /** 大键上写什么；不写就照海里的意思自己写 */ word?: string };
  faces: { on: boolean; lang: Lang; dong: Dong }; /** 界面上海里那套（摇杆、大键、提示）要不要；演戏、上街的时候收掉 */ hud: boolean;
  line: Line | null; teach: Teach; spots: Spot[];
  /** 罐子露不露；底下那只正在攒的小牌子 */ purse: { on: boolean; goal: { what: keyof Gear | 'stall' | 'bigboat'; price: number } | null };
  /** 鱼跟前那道白印：左手照着往这边推（世界方向）；k 已经对上几成 */ mark: { x: number; z: number; yaw: number; k: number } | null;
  /** 把船开到这儿（只在海面上画个淡淡的圈；真给人看的时候才有） */ ring: { x: number; z: number; r: number } | null;
  /** 小银鱼：水底下一道银光，叼着一点红。从不出水 */ silver: Silver;
  /** 船让鱼掀起来：离开海面多高、前后翻、左右翻（加在规则那条船上） */ toss: { y: number; pitch: number; roll: number };
  /** 海面上一大片白花花的（掀船那一下）：中心、多大、多浓 */ boil: { x: number; z: number; r: number; k: number };
  /** 游戏名落下来几成；收尾那张牌 */ title: number; end: boolean;
  /** 声音：放哪首；音箱离得多近（null 是不从音箱里放）、在哪儿、开着没有；街上人声 */ music: 'silence' | 'dawn' | 'sail' | 'harbor' | 'night' | 'grill' | 'open'; boom: number | null; boomAt: V3 | null; power: boolean; crowd: number;
}
export interface Silver { on: boolean; x: number; y: number; z: number; yaw: number; v: number; /** 叼着红拖鞋没有 */ red: boolean; /** 亮几成 */ glow: number }

// ───── 这一帧发生的事：声音、界面、水花各取所需 ─────
export type Cue =
  | { k: 'cut' }/* 硬切镜头，别留残影 */ | { k: 'beat'; id: string } | { k: 'say'; line: Line }
  | { k: 'splash'; x: number; z: number; size: number } | { k: 'bang'; x: number; z: number; v: number }/* 轰，木头撞石头 */ | { k: 'shutter' } | { k: 'click' }/* 线轮自己转：嗒 */ | { k: 'slap' }/* 鱼糊脸：啪 */ | { k: 'gulp'; x: number; z: number }/* 水底下一口叼走 */
  | { k: 'coins'; n: number; of: number }/* 第 of 筐，n 枚 */ | { k: 'weigh' } | { k: 'clang'; what: keyof Gear }/* 旧家伙扔进桶 */ | { k: 'hush'; sec: number }/* 静半秒 */ | { k: 'new'; what: keyof Gear }/* 新家伙响一声 */
  | { k: 'quake'; v: number }/* 画面顿一下 */ | { k: 'sizzle' } | { k: 'flipped' } | { k: 'pop'; what: string }/* 东西冒出来 */ | { k: 'title' } | { k: 'lit'; i: number }/* 灯串亮到第几盏 */ | { k: 'cheer' } | { k: 'stallout' }/* 马达喘，爬不上去 */ | { k: 'heave' }/* 船让鱼掀起来 */;
/** 手：海里那套，加上点和拖（界面把 spots 里的 k、p、done 写好就行，不从这儿走） */
export interface Hands extends SeaInput { /** 手指在屏幕上按着没有（愣没愣着看它） */ touch?: boolean }
export type { SeaEvent };

/** 一格 */
export interface Beat {
  /** SEA1 里的时间，也是 ?at= 认的名字 */ id: string; name: string; kind: '剧情' | '写死' | '带着走' | '自由钓' | '指定鱼'; /** 上一格怎么走到这一格 */ why: string;
  /** 从这一格开头直接进来（跳段、关掉重开）时，把台子摆成上一格演完的样子 */ set(g: import('./game').Game): void;
  run(g: import('./game').Game): Play; /** 下一格；不写就是表里紧跟着的那一格 */ next?: (g: import('./game').Game) => string;
}
/** 一段戏：每 yield 一次就是等下一帧 */
export type Play = Generator<void, void, void>;
/** 存档：贝币、装备、船上的鱼、走到哪一格、教过哪几手 */
export interface Saved { v: 1; at: string; coins: number; gear: Gear; hold: Catch[]; has: string[]; learnt: string[]; n: Record<string, number> }
export interface Catch { sp: 'sard' | 'fry' | 'mahi' | 'tuna' | 'bass' | 'star'; /** 沙丁按桶算 */ n: number; /** 动次抱着的，不卖 */ kept?: boolean }
