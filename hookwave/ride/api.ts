// 手感样片的接口。模拟（sim）只管规则与运动，不碰画面；画面、镜头、界面、声音都只读 RideState 与 RideEvent。
// 坐标与主游戏一致：y 向上，yaw=0 朝 -z，前方 = (-sin yaw, -cos yaw)，yaw 变大是左转。长度米，角度弧度，时间秒。

export type FishId = 'sardine' | 'mahi' | 'whaleshark';
/**
 * cruise 巡航找鱼 → cast 饵在天上飞 → hook 咬住、鱼蹦出来 → fight 拉扯 → dizzy 没劲了，按住蓄力 → air 在天上 → caught 在手里 → cruise
 * 抢鱼：air → hook（换成更大的那条）。跑鱼：fight → lost → cruise
 */
export type Phase = 'cruise' | 'cast' | 'hook' | 'fight' | 'dizzy' | 'air' | 'caught' | 'lost';
/** 鱼的闹法。swim 是两次闹之间的空当 */
export type ActId = 'swim' | 'cut' | 'run' | 'leap' | 'charge' | 'dive';
/** tell 前兆；go 正在闹；win 玩家做对了的那一下演出；end 收尾 */
export type ActPhase = 'tell' | 'go' | 'win' | 'end';

export interface RideInput { /** -1 左 .. 1 右，画面方向 */ steer: number; /** 那一个大键 */ hold: boolean }

export interface World {
  /** 水深，正数为水，0 或负为岸 */ depth(x: number, z: number): number;
  /** 圆柱障碍：返回推开的位移，无碰撞为 null */ collide(x: number, z: number, r: number): { x: number; z: number } | null;
  /** 海域半径，原点为心 */ radius: number;
}

export interface BoatState {
  x: number; z: number; yaw: number;
  /** 真实速度（世界系）与快慢 */ vx: number; vz: number; speed: number;
  /** 人往哪边压，-1 左 .. 1 右，已平滑；船跟着侧立 */ lean: number;
  /** 离水高度与竖直速度：小跳、被撞飞 */ hop: number; vy: number;
  /** 掀船打转：还要转多少（弧度，画面用 yaw + spin） */ spin: number;
  /** >0 时不听使唤 */ stun: number;
  /** 0..1 往前窜的劲头（借尾流、骑浪、蓄力），画面用来加速度线与翘船头 */ surge: number;
}
export interface FishState {
  id: FishId; /** 真实体长 */ len: number; /** 画多长（夸张过） */ draw: number;
  x: number; y: number; z: number; vx: number; vy: number; vz: number;
  /** 身体朝向；roll 可以累加好几圈 */ yaw: number; pitch: number; roll: number;
  /** 0..1 */ stamina: number;
  act: ActId; phase: ActPhase; /** 本阶段已过、总长 */ t: number; dur: number;
  /** cut 往哪边冲、dodge 从哪边过：-1 画面左 1 画面右 */ side: number;
  /** 本招做到几成 0..1（压住了多少、拔河拔了多少、尾流借了多少） */ k: number;
  /** 0..1 闪光：>0 时松手就是甩 */ flash: number;
  /** >0 晕着，眼冒金星 */ daze: number;
  /** 一串沙丁：除了领头的，后面还挂着几条 */ mates: number;
}
export interface LineState {
  /** none 没线；tight 连着鱼、绷直；loose 连着鱼、松开飘着；reel 脱了钩、正卷回竿上 */
  mode: 'none' | 'tight' | 'loose' | 'reel';
  /** 0..1.3，颜色与竿的弯度看它 */ tension: number;
  /** 0..1 线热，到 1 就掀船 */ heat: number;
  /** 被掀过几回，3 回就跑鱼 */ tips: number;
  /** reel 的进度 0..1 */ k: number;
}
export interface AirState {
  /** 已飞、总长 */ t: number; dur: number; /** 最高点离水 */ h: number;
  /** 落点 */ lx: number; lz: number;
  /** 船到落点的横向差（画面右为正，米）与能接住的半径 */ off: number; r: number;
  /** 弹过几次 */ bounce: number;
  /** 这一下甩得多狠 0..1，full 为满甩 */ power: number; full: boolean;
  /** 水下等着抢的大鱼：k 0..1 浮上来的程度；go 已经蹿起来了；sure 这一口躲不掉（开场那次）。有它在，钩子要到接住或被抢才脱 */ steal: { id: FishId; k: number; x: number; y: number; z: number; yaw: number; pitch: number; go: boolean; sure: boolean; draw: number } | null;
  /** 巨物：接不住，从头顶飞过去 */ over: boolean;
}
/** 海里能钓的鱼影 */
export interface Shade { id: FishId; x: number; z: number; yaw: number; r: number; /** 0..1 淡入 */ k: number }
export interface CastState { /** 蓄了几成 0..1 */ k: number; /** 落点 */ x: number; z: number; /** 吸住的鱼影在 shades 里的下标，没有为 -1 */ lock: number; /** 饵飞行进度 0..1 */ fly: number }

/** 此刻该做什么。机器人照它玩，界面照它画箭头；null 为随便 */
export interface Want { steer: -1 | 0 | 1 | null; hold: boolean | null; /** 现在松手就是甩 */ whip: boolean }

export interface RideState {
  t: number; phase: Phase; /** 本阶段已过 */ pt: number;
  boat: BoatState; fish: FishState | null; line: LineState; air: AirState | null; cast: CastState; shades: Shade[];
  /** 操舵与镜头共用的参考方向：人看着哪儿。拉扯时追着鱼，鱼冲船时定住 */ ref: number;
  /** 蓄力 0..1（dizzy） */ charge: number;
  /** 连环：这条鱼是第几环，从 1 起 */ chain: number;
  want: Want;
  /** 世界快慢，主循环拿它乘 dt */ slow: number;
  /** 手里的 */ caught: { id: FishId; len: number; n: number; grade: Grade; score: number; h: number; chain: number } | null;
  tally: { fish: number; score: number; high: number; chain: number; best: Record<FishId, number> };
}
export type Grade = 'perfect' | 'good' | 'ok';

export type RideEvent =
  | { k: 'throw' } /* 甩饵 */ | { k: 'plop'; x: number; z: number; hit: boolean } | { k: 'bite'; id: FishId }
  | { k: 'act'; id: ActId; side: number } | { k: 'go'; id: ActId } | { k: 'win'; id: ActId } | { k: 'miss'; id: ActId }
  | { k: 'whip'; /** 半空抡圆了拍回水面 */ x: number; y: number; z: number } | { k: 'slam'; x: number; z: number; size: number }
  | { k: 'leave'; x: number; z: number; size: number } /* 鱼离开水面 */ | { k: 'splash'; x: number; z: number; size: number }
  | { k: 'over' } /* 线热满，掀船 */ | { k: 'snap' } | { k: 'ram' } /* 被鱼撞飞 */ | { k: 'bump'; x: number; z: number } /* 蹭到礁石 */
  | { k: 'boost' } | { k: 'pop' } /* 瓶塞出水 */ | { k: 'mate'; n: number } /* 又挂上一条 */
  | { k: 'dizzy' } | { k: 'full' } /* 蓄满 */ | { k: 'toss'; power: number; full: boolean; id: FishId } | { k: 'apex' } | { k: 'unhook' }
  | { k: 'bounce'; x: number; z: number } | { k: 'shade' } /* 大影子浮上来 */ | { k: 'lunge'; id: FishId; x: number; z: number } /* 它蹿出水 */ | { k: 'steal'; id: FishId; chain: number }
  | { k: 'catch'; grade: Grade; id: FishId } | { k: 'overhead' } /* 巨物正从头顶过 */ | { k: 'wave' } /* 巨物落水掀起大浪 */ | { k: 'done' } /* 船落水 */ | { k: 'land'; v: number };

export interface FishSpec {
  id: FishId; name: string; len: [number, number]; /** 画出来的倍数 */ big: number;
  speed: number; /** 劲：影响线热 */ power: number; /** 只按住不放、不做别的，要多少秒磨完 */ hp: number;
  /** 线长 */ rope: number; acts: ActId[]; /** 两次闹之间的空当 */ gap: [number, number];
  /** 滞空秒数、最高点米数 */ air: number; high: number; /** 慢半拍的系数：大鱼的招前兆更长、动作更慢 */ heavy: number; score: number;
}
