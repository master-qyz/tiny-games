// 「一片海」样片的接口。规则（sim）只管运动与判定，不碰画面；画面、镜头、界面、声音只读 SeaState 与 SeaEvent。
// 坐标与主游戏一致：y 向上，yaw=0 朝 -z，前方 = (-sin yaw, -cos yaw)，yaw 变大是左转。米、弧度、秒。
// 镜头开局朝 map.ts 的 K，玩家能水平转（转过的角度在 SeaInput.look，画面这会儿朝哪看 map.ts 的 FACE）；(u, v) 是没转时的画面坐标，当海图坐标用：u 往右，v 往里，用 at(u, v) 换成世界坐标。
// 四样东西：船、绳、浪、鱼。所有玩法都从它们来，没有「斗牛成功」「绕柱成功」这类专用判定。

export type Kind = 'sardine' | 'mahi' | 'mako';
/** 正式游戏的鱼种：沙丁（上了钩的那条）、小鱼、大鲯鳅、金枪鱼、大海鲈、星空鱼；rig 把动次的船当鱼斗；glim 小银鱼在水底下那股劲（不画身子） */
export type Sp = 'sard' | 'fry' | 'mahi' | 'tuna' | 'bass' | 'star' | 'rig' | 'glim';

export interface SeaInput {
  /** 摇杆，画面方向：x 右为正，y 上（往屏幕里）为正，长度 0..1 */ x: number; y: number;
  /** 那一个大键：没饵在水里是甩竿（按住蓄力、松手甩），有饵有鱼是收线，整条变金是提 */ reel: boolean; /** 拇指滑出了大键：这一竿不甩了 */ cancel?: boolean; /** 长按「收竿／放走」按满了：饵不等了，或者钩着的这条不要了 */ bail?: boolean;
  /** 摇杆推出了圈外：冲刺，费自己的体力 */ dash?: boolean; /** 按着大键往外拉了多远 0..1：越远收得越快；不给就按中等快慢 */ pull?: number; /** 镜头转过去了多少弧度：摇杆永远照画面的方向走 */ look?: number;
}

export interface World { /** 水深，正数为水，0 或负为岸 */ depth(x: number, z: number): number }

/** 礁柱、礁石：圆柱。tall 高出水面，绳子会绕上去；否则只挡船 */
export interface Rock { x: number; z: number; r: number; h: number; tall: boolean }
/** 浅礁：一条胶囊形的浅滩。船贴水过不去，会被顶住；飞起来就能越过。小鱼过得去，大鱼过不去 */
export interface Reef { x0: number; z0: number; x1: number; z1: number; r: number }

export interface BoatState {
  /** 冲刺的体力 0..1；正冲到几成；用光了，得缓到三成才能再冲 */ wind: number; dash: number; spent: boolean; /** 正骑在浪前坡上往前冲几成 0..1：不费体力还更快 */ surf: number; /** 这一刻浪把船往哪推、推得多狠（米每秒平方，世界坐标） */ shoveX: number; shoveZ: number;
  x: number; z: number; vx: number; vz: number; speed: number; yaw: number;
  /** 船底离「此处平均海面」多高：贴着浪时等于浪高，飞起来更高；vy 竖直速度；air 正飞着，airT 飞了多久；hop 是钩着鱼从浪尖上飞起来的（不是被鱼撞飞、不是从石头上弹起来的） */ y: number; vy: number; air: boolean; airT: number; hop: boolean;
  /** -1 左 .. 1 右，侧倾，已平滑（画面右转为正） */ lean: number; /** 0..1 油门 */ gas: number;
  /** >0 时不听使唤（被撞懵） */ stun: number; /** 被撞得打转：还要转多少弧度，画面用 yaw + spin */ spin: number;
  /** 被绳子拽着走的劲头 0..1：速度比自己开得还快时变大，画面拿它翘船头、甩水 */ tow: number;
}

/** 绳绕在哪根柱子上。side 1 / -1 为从柱子哪边过，arc 已贴着绕了多少弧度 */
export interface Wrap { rock: Rock; side: 1 | -1; arc: number; /** 船那头的切点、尾巴那头的切点 */ ax: number; az: number; bx: number; bz: number; /** 船那头切点的角度 */ a0: number }
export interface RopeState {
  /** 尾巴上是什么。none 没饵空着 */ tail: 'none' | 'bait' | 'fish' | 'skiff';
  /** 放出去多长、此刻两头沿绳走有多远 */ len: number; span: number;
  /** 0..1.3：0 松，0.25 有点吃劲，1 到头了。颜色、竿弯看它 */ tension: number;
  /** 正按着收线 */ reeling: boolean;
  /** 0..1 绷得太狠太久，到 1 就断 */ fray: number;
  /** 从船到尾巴依次绕过的柱子 */ wraps: Wrap[];
}
/** 线此刻的松紧，全从真实拉力和真实余线来：heat 拉力到了几成（0.85 以上就是太紧）；red 真的太紧了；strain 0..1 太紧撑了多久，到 1 就断（就是 rope.fray）；
 * slack 多出来几米线；lax 真的太松了；shake 0..1 太松撑了多久，到 1 它最后甩一下头就脱钩（就是 f.loose）；gain 每秒净收回几米（负数是在往外放）；lift 0..1 躲在船底下的那条被往上拽，拽上来几成 */
export interface TugState { /** 够得着了（够近、离水面够浅、它也没在攻击你）：现在新按一下就是提。它还有劲的话可能在半空挣脱 */ grab: boolean; /** 累垮了，这时候提一定到手 */ gold: boolean; /** 侧着拽得有多管用 0..1：线跟鱼头成了角，它的头正被你扳过来，往外的劲使不上，线松快、照样磨它 */ edge: number; /** 船正被它拖着走几成 0..1（没踩油门、或踩着油门往外开还是被它拽回去） */ drag: number; lift: number; heat: number; red: boolean; strain: number; slack: number; lax: boolean; shake: number; gain: number; /** 手这会儿把摇把摇得多快 0..1：拇指拉多远就多快，线吃着大劲时沉一点；没按着是 0。跟线真的收没收进来无关 */ crank: number; /** 手在摇、线却被它拽着往外跑，滑得多厉害 0..1 */ slip: number; /** 这一场里线磨毛了几成 0..1：绷红一回毛一截，越毛断得越快 */ worn: number; /** 手上这会儿真在磨掉它的体力，磨得多快 0..1：照「这条鱼打对了该有多快」折算，难磨的鱼打对了一样是满的。没按着、没掉体力是 0。*/ eat: number; /** 打对了：磨得够快、稳住了（带一点回差，不来回闪）。线只在这时候整根亮起来、亮光往手里跑；没到这一档的只暗暗发一点金 */ good: boolean; /** 猛拽的劲攒了几成 0..1：打对了就往上攒，红了、松了只是停住；攒满了一直留着 */ pow: number; /** 攒满了，而且这会儿松开再新按一下真能拽出去（它没在天上、没冲过来，线也不是刚红过） */ ready: boolean }

/** 饵：一条活沙丁，真的拖在绳子尾巴上 */
export interface BaitState { x: number; y: number; z: number; vx: number; vy: number; vz: number; yaw: number; /** 在水面上方飞着 */ air: boolean; /** 冒着白沫滑水 0..1 */ skim: number; /** 横着甩出去的劲头 0..1，鲨鱼认这个 */ swing: number }

/**
 * roam 闲逛 → keen 看见饵了，转头跟过来 → strike 扑上来咬 → （没咬着）miss 冲过头，缓一缓
 * hooked 咬住了 → flip 翻出水面在天上 / leap 自己跳起来 → belly 肚皮朝上漂着，这会儿能收上来 → 收上船；缓过劲就又 hooked
 * gone 游远了，画面淡出，过一会儿从别处回来
 */
export type Mood = 'roam' | 'keen' | 'strike' | 'miss' | 'hooked' | 'leap' | 'flip' | 'belly' | 'gone';
/** hooked 时在干什么：flee 往外逃（拖着船跑）；burst 贴着船时猛地一窜，绳子哗哗往外跑；turn 掉头瞪着你；charge 冲过来撞船；veer 冲到一半一拐，绕着船兜；
 * sink 往下潜；lurk 躲在船底下跟着，只看得见影子；rise 认准一处往上顶（landX/landZ 是它要顶出来的地方，landT 还有几秒）；dart 乱窜（鲯鳅） */
export type Deed = 'flee' | 'burst' | 'turn' | 'charge' | 'veer' | 'sink' | 'lurk' | 'rise' | 'dart';
/** 每条鱼生来的脾气，不会变，老远就该认得出来（颜色花纹各不同）。
 * 鲨鱼：plain 愣头青，直直冲一回；double 回马枪，擦过去马上回头再来两下，头两下站得稳拽不翻；feint 滑头，冲到一半是假的，绕到旁边才真冲；dive 潜水艇，沉到船底下往上顶，头一回顶空摔得直喘，再顶空就翻肚皮。
 * 鲯鳅：high 蹦得高、一下一下跳；skip 打水漂，贴着水面连蹦三下 */
export type Temper = 'plain' | 'double' | 'feint' | 'dive' | 'high' | 'skip';
/** 花色四档：常见、少见、稀有、星辰 */
export type Coat = 0 | 1 | 2 | 3;
export interface FishState {
  /** 钩着，还在水底下打：水面上不许有它的浪头、尾流 */ low?: boolean;
  id: number; kind: Kind; /** 正式游戏的鱼种：kind 只当骨架，长什么样、怎么打看它；样片那几种不写 */ sp?: Sp; /** 嘴边还挂着他那只漂 */ bob?: boolean; /** 真实体长 */ len: number; /** 画多长（夸张过） */ draw: number; /** 内湾里那条特别大的 */ big: boolean; temper: Temper;
  x: number; y: number; z: number; vx: number; vy: number; vz: number; yaw: number; pitch: number; /** 可以累加好几圈 */ roll: number;
  mood: Mood; deed: Deed; /** 本状态已过、总长（没有定数的为 0） */ t: number; dur: number;
  /** 0..1 被横着拽得有多歪，到 1 就翻。画面让它侧过身来：玩家看得见「这么拽有用」 */ tilt: number;
  /** 0..1 体力用掉几成，到 1 就翻肚皮 */ tired: number; /** 钩着时一阵一阵的：true 正使劲猛冲，false 没劲了、在喘 */ surge: boolean; /** 0..1 正憋着劲，马上要冲：喘的最后半秒从 0 涨到 1，画面让它弓身、摆尾、水花骤起 */ brew: number; /** 0..1 嘴里的钩子松了几成：线太松、落回水里时线没跟上，就越来越松，到 1 甩钩跑掉；收紧了又挂牢 */ loose: number; /** 连着来的还剩几下：打水漂的蹦（skip）、回马枪回头再冲（double） */ hops: number;
  /** 离饵多近算进嘴、跟着饵时的兴头 0..1，画面用来张嘴、立鳍 */ appetite: number;
  /** 在天上：预计落点与还要多久 */ landX: number; landZ: number; landT: number;
  /** 0..1 现身程度（淡入淡出） */ show: number;
  /** 平时在水下多深（米）；四档花色：0 常见 1 少见 2 稀有 3 星辰，咬钩那一刻定（亮过又跑掉的，再钓上来还是那一档）；0..1 花色已经亮出来几成；亮全了没有。没亮全之前画面里只有深色剪影 */ depth: number; coat: Coat; seen: number; bared: boolean; /** 正被挑在半空，但它还有劲：到顶一甩就要挣脱 */ slip: boolean; /** 这会儿有多大力气：1 是一条普通的；大的更有劲，累了、喘着就没劲 */ might: number;
  /** 大家伙分几段打：正在第几段（从 0 数）、一共几段（平常的鱼是 1）；滑头正在装累：看着像喘，其实憋着劲 */ stage: number; stages: number; sham: boolean;
}

/** 甩竿：idle 没在甩；charge 按着蓄力，落点越走越远；fly 饵正在天上飞。k 蓄了几成；x z 会落在哪，far 离船多远，yaw 朝哪甩；t 飞了几成 */
export interface CastState { phase: 'idle' | 'charge' | 'fly'; k: number; x: number; z: number; far: number; yaw: number; t: number }
/** 漂：dip 0..1 被拖下去几成（点一下、又弹回来）；sunk 整个沉下去了：这时新按一下就是刺中，left 还剩几秒 */
export interface FloatState { dip: number; sunk: boolean; left: number }
/** 飞天一拽（从浪尖飞起来那一下，把水底的鱼一口气拽上天）走到哪一步：wait 海慢下来等你按住（t、T 是真实秒）；pull 正从水底往上拖；hang 跟船脸对脸挂在半空；hand 累垮了的直接飞进手里；fall 掉回水里（都是世界秒） */
export interface SoarState { phase: 'wait' | 'pull' | 'hang' | 'hand' | 'fall'; t: number; T: number; /** 已经破水了 */ out: boolean }
/** 前头来的、能拿来飞的那道浪：哪一道，几秒后到船底下 */
export interface CrestState { id: number; x: number; z: number; yaw: number; t: number }
/** 落点圈：只在鲯鳅自己跳、从第三跳起、而且够得着时才有。船碰到就 lock，必接。k 离落水还剩几成 */
export interface RingState { x: number; z: number; r: number; k: number; lock: boolean }
/** 哪种场面里亮的花色：face 直起身瞪你；pass 擦身三回亮全；breach 从船底飞上天；jump 跳到最高点；skip 三连蹦亮全；trick 滑头：先装成普通货再露真身；hoist 提上来到最高点 */
export type RevealHow = 'face' | 'pass' | 'breach' | 'jump' | 'skip' | 'trick' | 'hoist';

/** 一群沙丁：每条各游各的。y > 0 是蹦在空中 */
export interface School { id: number; n: number; x: Float32Array; y: Float32Array; z: Float32Array; vx: Float32Array; vy: Float32Array; vz: Float32Array; /** 0 不在了 1 在 */ on: Uint8Array; /** 群心、散得多开、慌不慌、抱团抱得多紧 0..1 */ cx: number; cz: number; spread: number; fear: number; ball: number; /** 被圈在内湾里的那群 */ bay: boolean; /** >0 剩得不多，正往下沉，沉没了就换一群新的来 */ sink: number }

/** 推过来的长浪：一道浪脊，(x, z) 是脊的中点，yaw 为推进方向，half 半宽，w 浪脊前后多厚，h 多高（已乘淡入淡出）。big 是隔一两分钟扫过整片海的那道大浪；v0→v1 从画面哪儿推到哪儿，top 最高多高 */
/** 一道长浪。big 扫过整片海的那道；open 远海里一阵阵滚过去的（不碎、比近岸的矮一点） */
export interface Swell { big: boolean; /** 守在原地的浪墙：不走、不散，当围栏 */ wall?: boolean; open?: boolean; /** 远海那种：从起浪的地方已经滚了几米（v0、v1 就是从几米到几米） */ far?: number; v0: number; v1: number; top: number; id: number; x: number; z: number; yaw: number; half: number; w: number; h: number; speed: number }

export interface SkiffState {
  x: number; z: number; yaw: number; vx: number; vz: number;
  /** stuck 卡在礁石间；tow 拖出来了、挂在绳上；home 自己开着往停船的地方去；moor 停好了，水道通了 */ mood: 'stuck' | 'tow' | 'home' | 'moor';
  /** 0..1 已经松动了几成 */ loose: number; /** 0..1 正被浪托着，这会儿最省力 */ lift: number; /** 这一下拽得晃 0..1 */ jolt: number; t: number;
}

export interface Tally { sardine: number; mahi: number; mako: number; /** 最大的那条鲨鱼、鲯鳅（米） */ bestMako: number; bestMahi: number; /** 一把捞起最多几条沙丁 */ haul: number; freed: boolean; /** 用过的本事，每样头一次才记 */ tricks: Partial<Record<Trick, number>>; /** 每种脾气各钓过几条 */ tempers: Partial<Record<Temper, number>>; /** 图鉴：脾气＋花色（如 plain2）各钓过几条 */ coats: Partial<Record<string, number>>; /** 连着几条没出稀有以上、没出星辰 */ dry: number; dryStar: number; /** 完美刺中过几回 */ perfect: number; /** 钓上来过几条远海巨鲨 */ giants: number }
/** 同一套受力判出来的，不是另写的规则：它冲过来时横着拽翻 / 它逃的时候横着拽翻、从船底下硬拽上来 / 一收一放把它遛到船边 / 翻的时候绳子绕着柱子 / 船在天上 / 冲过头自己撞上礁石 / 从船底顶上来扑了空 / 空中接住 / 大鱼抢走了钩上的小鱼 / 飞过浅礁 */
export type Trick = 'turn' | 'yank' | 'reel' | 'breach' | 'pillar' | 'wave' | 'crash' | 'aircatch' | 'steal' | 'hop';

export type SeaEvent =
  | { k: 'hopbait'; x: number; z: number } /** 饵跳出水面 */ | { k: 'plop'; x: number; z: number; v: number; /** 飞天一拽从半空掉回来的：砸得狠 */ high?: boolean } /** 东西落水，v 大小 0..1 */
  | { k: 'ready' } /** 竿空出来了，能再甩 */
  | { k: 'keen'; id: number; kind: Kind } /** 盯上饵了 */ | { k: 'strike'; id: number; kind: Kind } | { k: 'whiff'; id: number; kind: Kind; x: number; z: number } /** 扑空 */
  | { k: 'bite'; id: number; kind: Kind; x: number; z: number } | { k: 'steal'; id: number; kind: Kind; from: Kind; x: number; z: number } /** 大鱼一口吞了钩上的小鱼 */
  | { k: 'turn'; id: number } /** 鲨鱼掉头瞪着你 */ | { k: 'charge'; id: number } | { k: 'pass'; id: number; near: number } /** 从船边擦过去，差多少米 */ | { k: 'ram'; x: number; z: number; v: number } /** 撞上船了 */
  | { k: 'feint'; id: number } /** 冲到一半一拐，刚才是假的 */ | { k: 'sink'; id: number } /** 往船底下潜 */ | { k: 'rise'; id: number; x: number; z: number } /** 认准这儿往上顶，约 0.8 秒后破水 */ | { k: 'burst'; id: number } /** 贴着船时猛地往外窜，收着线也拉不住 */
  | { k: 'free'; id: number } /** 自己把它放走了 */ | { k: 'swerve'; id: number } /** 还在水底下打：猛一折身 */ | { k: 'surge'; id: number } /** 喘完了，又使上劲 */ | { k: 'spent'; id: number } /** 一口劲用完，喘上了 */ | { k: 'red' } /** 线太紧了 */ | { k: 'lax' } /** 线太松了 */ | { k: 'shake'; id: number } /** 最后甩一下头，再不收紧就脱钩 */ | { k: 'hoist'; id: number } /** 一竿子把它挑出水面 */ | { k: 'gold'; id: number } /** 整条变金：能提了 */ | { k: 'jink'; id: number; side: 1 | -1 } /** 被你侧着拽久了，它猛一扭头换到另一边 */ | { k: 'dash0' } /** 开始冲刺 */ | { k: 'giant'; id: number; x: number; z: number } /** 远海有条巨鲨浮上来了：影子特别大 */ | { k: 'stage'; id: number; stage: number; of: number; x: number; z: number } /** 大家伙进了下一段：跃出水面亮一回相，浪从它落水的地方推开 */ | { k: 'surf' } /** 骑上浪了 */ | { k: 'shove'; v: number } /** 一道浪拍过来推了船一把 */ | { k: 'puffed' } /** 冲刺的体力用光了 */ | { k: 'slip'; id: number; x: number; z: number } /** 挑到半空被它一甩挣脱了，掉回水里（线还连着） */ | { k: 'drain'; id: number; v: number; calm: boolean; half: boolean; n: number } /** 手上又磨掉它一小段体力（见 G.hit；half 是轻的那种，n 是连着第几下）：v 一共用掉几成，calm 是趁它喘着往回收磨掉的，half 是还没凑满整一成的那半下（轻一些） */
  | { k: 'ripe'; id: number } /** 猛拽的劲攒满了 */ | { k: 'wrench'; id: number; x: number; z: number; v: number; broke: boolean } /** 猛拽了一把：broke 是趁它正使劲（或正憋着、正装累）拽的：掉得多、当场泄气；不是的就是趁它喘着拽的：拖得远、多喘一会儿 */ | { k: 'crest'; id: number } /** 钩着鱼从浪尖飞起来了，海慢下来等他按住 */ | { k: 'soar'; id: number; x: number; z: number; v: number } /** 按住了：飞天一拽出手 */ | { k: 'loft'; id: number; x: number; z: number; size: number } /** 鱼从水底破水而出 */ | { k: 'swap'; id: number; side: 1 | -1; quick: number } /** 它换了边，你也跟过去了：quick 跟得多快 0..1 */
  | { k: 'charge0' } /** 按下去开始蓄力 */ | { k: 'cast'; far: number } /** 甩出去了 */ | { k: 'splash'; x: number; z: number; far: number } /** 饵落水 */ | { k: 'reeled' } /** 空竿收回来了 */ | { k: 'spook'; id: number; x: number; z: number } /** 被船或落水声吓跑 */
  | { k: 'nibble'; id: number } /** 漂点了一下 */ | { k: 'gulp'; id: number } /** 整个沉下去了 */ | { k: 'set'; id: number; grade: 0 | 1 | 2 } /** 挂上了：0 自己挂上 1 刺中 2 完美 */
  | { k: 'glint'; id: number } /** 好货在水下闪了一下冷光 */ | { k: 'bare'; id: number; seen: number } /** 又亮出来一截 */ | { k: 'reveal'; id: number; temper: Temper; coat: Coat; how: RevealHow; fresh: boolean } /** 花色亮全了 */ | { k: 'lock'; id: number } /** 船碰到落点圈：必接 */
  | { k: 'loosen'; id: number; v: number } /** 落回水里时线没跟上，钩子又松了些，v 为松了几成 */ | { k: 'frenzy'; x: number; z: number } /** 一把捞得太多，血腥味把附近的大鱼全招来了 */ | { k: 'bigwave' } /** 大浪从画面下边推过来了 */
  | { k: 'leap'; id: number; kind: Kind; x: number; z: number; size: number } | { k: 'flip'; id: number; kind: Kind; x: number; z: number; how: Trick; size: number } /** 被拽翻了 */ | { k: 'belly'; id: number; kind: Kind; x: number; z: number; size: number } /** 翻着肚皮砸在水面上 */ | { k: 'recover'; id: number; kind: Kind }
  | { k: 'catch'; id: number; kind: Kind; temper: Temper; coat: Coat; big: boolean; len: number; air: boolean; best: boolean; x: number; z: number } | { k: 'scoop'; n: number; total: number; x: number; z: number } /** 蹦进船里的沙丁，total 是这一把一共 */ | { k: 'haul'; n: number } /** 这一把捞完了 */
  | { k: 'snap' } /** 绳断了 */ | { k: 'spit'; kind: Kind } /** 鱼吐钩跑了 */ | { k: 'wrap'; x: number; z: number } | { k: 'unwrap' } | { k: 'taut'; v: number } /** 绳子猛地绷直，v 0..1 */
  | { k: 'jump'; v: number } /** 船飞起来 */ | { k: 'land'; v: number } | { k: 'bump'; x: number; z: number; v: number } | { k: 'ground'; x: number; z: number } /** 蹭上浅礁 */ | { k: 'overreef' } /** 飞过浅礁 */
  | { k: 'grab' } /** 小船上的人抓住了绳子 */ | { k: 'jolt'; v: number; loose: number } | { k: 'freed' } | { k: 'letgo' } /** 拽错了方向好一阵，他自己松了手 */ | { k: 'thanks' } /** 他自己开走了，谢你一篓饵 */ | { k: 'moor' }
  | { k: 'trick'; id: Trick } /** 头一次用出这招 */;

export interface SeaState {
  /** 世界时间；slow 此刻快慢 0..1 */ t: number; slow: number;
  boat: BoatState; rope: RopeState; tug: TugState; bait: BaitState; cast: CastState; float: FloatState; ring: RingState | null; /** 飞天一拽，没在使就是空的 */ soar: SoarState | null; /** 搏斗时前头来了一道能飞的浪，没有就是空的 */ crest: CrestState | null; /** 捞上来的沙丁还剩几条（只当收获，不再当饵用） */ baits: number;
  fish: FishState[]; /** 钩上那条，没有为 null（它也在 fish 里） */ hooked: FishState | null;
  schools: School[]; swells: Swell[]; skiff: SkiffState; rocks: Rock[]; reefs: Reef[];
  /** 大鱼正往这儿聚：还剩 t 秒 */ frenzy: { x: number; z: number; t: number } | null;
  /** 刚到手的那条，人举着它，t 秒后收进舱 */ held: { kind: Kind; temper: Temper; coat: Coat; len: number; draw: number; big: boolean; t: number } | null;
  tally: Tally;
}
