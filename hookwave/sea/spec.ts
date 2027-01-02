// 手感常数。调手感只动这里。力的单位取「船的质量为 1」，所以力就是船得到的加速度（米每秒方）。
import type { Kind, Temper } from './api';

export interface FishSpec {
  name: string; /** 真实体长范围 */ len: [number, number]; /** 画面放大几倍 */ big: number; mass: number;
  /** 逃的时候使多大劲、最快多快；闲逛、跟饵、扑咬多快 */ power: number; top: number; roam: number; keen: number; dash: number;
  /** 每秒最多转多少弧度：闲逛与逃、扑咬、冲锋 */ turn: number; lunge: number; rush: number;
  /** 横着拽它，每秒超过 give 的那部分才算数，攒够 firm 就翻 */ give: number; firm: number; /** 正跑着被猛地扽住，超过多少才会栽倒 */ trip: number;
  /** 多远能看见饵 */ eye: number; /** 翻了以后躺几秒 */ belly: number;
}
export const FISH: Record<'mahi' | 'mako', FishSpec> = {
  mahi: { name: '鲯鳅', len: [0.9, 1.5], big: 2.7, mass: 1.1, power: 34, top: 13, roam: 5, keen: 13, dash: 17, turn: 3.2, lunge: 3, rush: 3, give: 60, firm: 30, trip: 999, eye: 28, belly: 9 },
  mako: { name: '鲭鲨', len: [2.4, 3.6], big: 1.75, mass: 2.1, power: 50, top: 16.5, roam: 5.5, keen: 15.5, dash: 19, turn: 1.7, lunge: 1.15, rush: 1.5, give: 10, firm: 3.4, trip: 26, eye: 34, belly: 5 },
};
export const NAME: Record<Kind, string> = { sardine: '沙丁', mahi: FISH.mahi.name, mako: FISH.mako.name };
/** 每种脾气的外号 */
export const NICK: Record<Temper, string> = { plain: '愣头青', double: '回马枪', feint: '滑头', dive: '潜水艇', high: '跳高', skip: '打水漂' };

/** 每种脾气打起来是什么路数。都是跟愣头青（全是 1）比的倍数，另外标明的除外 */
export interface Trait {
  /** 怎么磨它才管用：它喘着往后拉、它使劲时硬拽、侧着带、线每收回来一米 */ calm: number; strain: number; side: number; grind: number; /** 它使劲、乱窜的时候，线收回来的那几米算几成（别的鱼只有喘着收才算） */ quick: number;
  /** 躲过它一回冲撞、它自己跳一下、把它从深处往上提一米、从船底顶空一回，各磨掉几成体力（实数）；撞着你一回它又多一口劲（体力绝不回涨，只是接着冲得更久） */ dodge: number; leap: number; lift: number; breach: number; boast: number;
  /** 冲的劲、游得多快、一口劲撑多久、喘多久、逃多久才掉头 */ power: number; top: number; puff: number; rest: number; flee: number;
  /** 喘着的时候往下沉多快 */ sink: number;
  /** 线吃它的劲吃得多狠（直着拽时）；线松了它多快甩钩；侧拉时多久换一回边 */ heat: number; lax: number; nerve: number; /** 线红着的时候断得多快：越难缠的，留给你松手的工夫越短 */ snap: number;
  /** 红一秒，线磨毛几成：毛了的线下回断得更快，这一场里好不了 */ worn: number;
}
const T0: Trait = { calm: 1, strain: 1, side: 1, grind: 1, quick: 0, dodge: 0.04, leap: 0.03, lift: 0, breach: 0.2, boast: 0, power: 1, top: 1, puff: 1, rest: 1, flee: 1, sink: 1, heat: 1, lax: 1, nerve: 1, snap: 1, worn: 0.05 };
export const TRAIT: Record<Temper, Trait> = {
  /** 打水漂：轻、快、一碰就跑。劲小绷不断，可它贴着水连蹦，线老松，松一会儿就甩钩：拇指拉满飞快地收，几秒就上来 */
  skip: { ...T0, calm: 2, side: 0.8, grind: 7, quick: 1, leap: 0.11, power: 0.72, top: 1.12, puff: 0.55, rest: 0.6, heat: 0.7, lax: 1.9 },
  /** 跳高：每跳一下自己累一大截，遛两跳就能去落点接 */
  high: { ...T0, calm: 1.1, grind: 1.3, leap: 0.09, puff: 0.9, rest: 0.75 },
  /** 愣头青：教科书。冲、喘、冲、喘 */
  plain: T0,
  /** 回马枪：皮厚，硬磨不动它；可它每冲空一回自己就累一截。撞着你它反倒来劲，接着冲 */
  /* 第十五稿：没体力以后不再空冲，这一趟趟冲得在有体力的时候冲完 */ double: { ...T0, calm: 0.55, strain: 0.45, side: 0.25, grind: 0.5, dodge: 0.08, boast: 0.6, flee: 0.48, rest: 0.8, snap: 1.15, worn: 0.16 },
  /** 滑头：不爱冲撞，一个劲地绕着逃，换边换得勤：侧着带、跟着换才磨得动它；直着拽线红得快，还会装累，上一回当线就毛一截 */
  feint: { ...T0, calm: 0.42, strain: 0.5, side: 1.02, grind: 0.3, dodge: 0.03, flee: 1.8, heat: 1.12, nerve: 0.55, rest: 0.85, snap: 1, worn: 0.24 },
  /** 潜水艇：沉、重、慢。硬磨、侧着带都不怎么掉，得站稳了把它从深处一截一截提上来；离得越近线越直，提得越快；从浪尖上飞起来那一下提最狠 */
  dive: { ...T0, calm: 0.12, strain: 0.35, side: 0.35, grind: 0.1, lift: 0.026, breach: 0.1, dodge: 0.05, sink: 1.1, power: 1.28, top: 0.86, puff: 1.15, rest: 1.25, flee: 0.8, snap: 1.08, worn: 0.12 },
};
/** 前半场在水底下打：累到几成才头一回上水面（大家伙是过了头一段）；底下跑的时候多深、喘着至少潜多深、怎么拽也提不到比这更浅；上了水面以后跑多深、喘着潜的深度打几折；底下猛一折身抵跳一下的几成 */
export const LOW = { to: { skip: 0.54, high: 0.5, plain: 0.58, double: 0.5, feint: 0.58, dive: 0.55 } as Record<Temper, number>, run: 3.1, rest: 3.5, roof: 2.2, top: 0.95, lift: 0.8, jerk: 0.7, /** 拖着船跑，自己也每秒累几成（平常的、大家伙）：光追不收的、闭着眼乱点的，也不会没完没了 */ tow: [0.0032, 0.0045] as [number, number] };
const below = (t: Trait, k: number, more: Partial<Trait> = {}): Trait => ({ ...t, calm: k * 1.1, strain: k * 0.6 /* 它使劲时硬拉不怎么磨得动，等它喘了再收才划算 */, side: k * 1.05, grind: k, ...more });
/** 前半场照这份打：力气、快慢都没变，只是底下没有冲撞、跳跃帮着它自己累，磨它的几样另配一份 */
export const BELOW: Record<Temper, Trait> = { skip: below(TRAIT.skip, 0.6, { grind: 1.5, leap: 0.03 }), high: below(TRAIT.high, 0.29, { leap: 0.024 }), plain: below(TRAIT.plain, 0.4), double: below(TRAIT.double, 0.28, { heat: 1.03, dodge: 0.14, flee: 0.62 }), feint: below(TRAIT.feint, 0.34, { heat: 1, worn: 0.13 }), dive: below(TRAIT.dive, 0.11, { lift: 0.0132 }) };
/** 好货更经磨：四档花色各照几成算 */
export const SOFT: [number, number, number, number] = [1, 0.93, 0.84, 0.72];
/** 大家伙一段一段打：as 这一段照谁的路数，to 体力掉到几成就过了这一段。别的跟脾气一个意思 */
export interface Stage extends Trait { as: Temper; to: number }
export const GIANT: Record<'mahi' | 'mako', { len: number; /** 比平常的鱼经磨多少：磨它的都打这个折 */ soft: number; stages: Stage[] }> = {
  /** 内湾的大鲯鳅：绕着石头圈一下一下跳 → 贴着水连着蹦 → 边跳边疯跑 */
  mahi: { len: 2.1, soft: 0.34, stages: [
    { ...T0, as: 'high', to: 0.57, calm: 0.35, strain: 0.44, side: 0.4, grind: 0.42, leap: 0.03, power: 1.1 },
    { ...T0, as: 'skip', to: 0.74, leap: 0.05, calm: 0.8, side: 0.6, grind: 5, quick: 1, lax: 1.3, heat: 0.85, rest: 0.8, top: 1.1 },
    { ...T0, as: 'high', to: 1, leap: 0.06, side: 1.2, power: 1.3, top: 1.2, puff: 1.2, rest: 0.8, nerve: 0.7 }] },
  /** 远海的巨鲨：拖着船满海跑 → 沉到船底往上顶 → 拼了命一趟趟撞 */
  mako: { len: 4.8, soft: 0.24, stages: [
    { ...T0, as: 'plain', to: 0.55, side: 0.54, strain: 0.58, calm: 0.58, grind: 0.58, power: 1.3, top: 1.05, puff: 1.7, rest: 0.8, heat: 0.78, snap: 1.15, worn: 0.24 },
    { ...T0, as: 'dive', to: 0.78, calm: 0.33, strain: 0.4, grind: 0.3, side: 0.3, lift: 0.12, breach: 0.4, sink: 1.2, dodge: 0.05, power: 1.3, top: 0.95, rest: 1.1, flee: 0.6, snap: 1.25, worn: 0.24 },
    /* 第十五稿：没体力就不再冲、也提得上来了，这一段全靠有体力的时候撑：磨得慢一点、回头勤一点 */ { ...T0, as: 'double', to: 1, calm: 0.21, strain: 0.2, side: 0.2, grind: 0.24, dodge: 0.14, power: 1.35, top: 1.1, rest: 0.9, flee: 0.34, snap: 1.5, worn: 0.28 }] },
};
/** 远海巨鲨几时来：船上总共钓过几条以后头一回、这趟出海先钓几条、上来或走了以后再钓几条；离船多远浮上来；没人理它待几秒；累到几成才挑得动；进下一段时蹦多高（竖直速度）、砸下来把船推开多快 */
export const HUGE = { first: 5, warm: 3, again: [5, 7] as [number, number], far: [44, 60] as [number, number], stay: 150, tame: 0.94, /** 大鲯鳅累到几成，落点圈才接得住 */ ring: 0.8, up: 14.5, wash: 7, /** 蹿上来之前先往下沉几秒 */ dip: 0.5 };
/** 滑头装累：喘的时候有几成是装的（累过 tired 就装不动了）、装几秒、一翻脸多使几成劲 */
export const SHAM = { odds: 0.65, tired: 0.62, t: [0.8, 1.15] as [number, number], rage: 0.45, /** 它翻脸时手上还拉得这么满，就是上当了；线磨毛几成 */ greed: 0.55, worn: 0.2 };

export const G = {
  /** 天上的重力 */ g: 12,
  boat: { /** 油门多大劲、最快 */ power: 18, top: 14, /** 横着滑多快被水咬住、松油门多快停 */ grip: 2.9, coast: 0.55, /** 每秒最多转多少弧度：慢时、快时 */ turn: 3.6, fast: 2.7, /** 碰撞半径 */ r: 1.25, /** 被撞懵几秒 */ stun: 0.75, /** 被线硬拖着走时，水的阻力是平常松油门滑行的几倍劲 */ plow: 2.2,
    /** 冲刺：劲大几倍、最快快几倍；每秒费几成体力（顶着鱼使劲时再多几成）、歇着每秒回几成、停手几秒才开始回、用光了缓到几成才能再冲 */ dash: { power: 1.9, top: 1.42, cost: 0.24, strain: 0.35, back: 0.2, rest: 0.45, min: 0.3 } },
  /** 小船那根系死的绳子；还有绕柱子、鱼在天上时怎么算，钓鱼的线也用 */
  rope: { /** 绷紧时的硬度与阻尼 */ k: 72, c: 9, /** 最短 */ min: 2.4, /** 收得多快：空的、吃着劲；到多大劲就收不动 */ reel: 13, slack: 17, stall: 46, /** 每绕一弧度，柱子替你分担多少 */ hug: 0.8, /** 画面上算「到头了」的劲 */ full: 62, /** 鱼在天上时，收线每秒最多把它往船这边拉快多少 */ air: 2.4 },
  bait: { /** 收到这么近就算收回来了 */ near: 3.6, /** 空收：头一会儿慢、越收越快，每秒几米 */ reel: 6, rush: 30, /** 拇指拉着收：只按住、拉到头各每秒几米 */ hand: [6, 38] as [number, number], /** 开着船拖，线自己收到这么长 */ troll: 14, /** 水里每秒慢多少 */ water: 1.0, /** 按一下跳多高（竖直速度） */ hop: 5, gap: 0.5 },
  /** 甩竿：点一下多远、蓄满多远、几秒蓄满；松手后飞几秒（近、远）；落手后几秒不认键；砸在多近会惊着；落点离影子多近时走得慢一半 */
  cast: { near: 8, far: 60, full: 1.6, fly: [0.45, 1.05] as [number, number], wait: 0.5, splat: 1.5, slow: 4, /** 鱼刚上来、刚跑掉，手还在一下一下点：手停够 calm 秒，或者实实在在按住 firm 秒，才算真要甩 */ calm: 0.35, firm: 0.25 },
  /** 咬钩要快，像赛车起步：漂先点一下几秒、沉下去几秒内都算刺中、头几秒算完美；完美、刺中各先掉几成体力 */
  hook: { nip: 0.24, sink: 0.62, perfect: 0.36, cut: [0, 0.1, 0.2] as [number, number, number] },
  /** 上钩时离得太远：它先朝船猛窜到这么近再开打，最多几秒 */
  rush: { to: 22, v: 17, most: 2.4 },
  /** 影子：各在水下多深、怕不怕船（多近、开多快才怕；开快了多远就怕）、怕到头要几秒、窜几秒、同一片海里至少几条、多近算这片 */
  shade: { depth: { plain: 1.6, double: 2, feint: 2.8, dive: 5, high: 1.3, skip: 1 } as Record<Temper, number>, shy: { plain: null, double: [12, 9, 12], feint: [12, 0, 22], dive: null, high: [7, 5, 9], skip: [7, 5, 9] } as Record<Temper, [number, number, number] | null>, fear: 1.2, dash: 2.2, least: 5, near: 60 },
  /** 花色四档的分量；连几条没出稀有后每条多几成、第几条必出；第几条必出星辰 */
  coat: { odds: [55, 29, 13, 3] as [number, number, number, number], after: 4, more: 0.15, sure: 7, star: 40 },
  /** 揭晓的钟点（真实秒，四档），画面、声音、规则都照它：open 从揭晓算起几秒亮全，fool 滑头先装成普通货再一抖多花几秒；提在半空才揭晓的，钉在最高点等它亮全、再看 hold 秒才落手，那会儿世界慢到 slow 成 */
  show: { open: [0.15, 0.5, 0.95, 1.24], fool: 0.3, hold: [0, 0.05, 0.15, 0.3], slow: [0.6, 0.45, 0.32, 0.22], /** 回马枪擦过去、撞上以后，等水花落了几秒才亮那一截 */ pass: 0.3, ram: 0.7 },
  /** 浪：每隔几秒一道、多快、多高、多厚；飞起来时把坡度给的速度放大多少，最多多快 */ swell: { every: 6.6, v: 6, h: 2.1, w: 4.2, kick: 1.95, cap: 9.5, /** 坡把船往前推多大劲 */ push: 14, /** 浪顺着它走的方向推人：浪尖上每秒推快多少；过了浪尖还剩几成；推鱼、推漂各几成，鱼每深几米推力减到三成七；骑着浪冲时最快多几成；从浪上腾空时线往上提的劲多几倍 */ shove: 25, /** 没顺着骑上去的，最多被推到浪速的几成，浪就从底下过去了；骑上去的能跟到几成 */ carry: 0.82, keep: 1.5, rear: 0.35, /** 油门跟浪同一个方向时，多推几成 */ lend: 1.6, fish: 0.7, bob: 0.85, fade: 2.4, surf: 1.25, heave: 4.5,
    /** 远海里滚过去的：隔几秒一道、从船的上风头多远起来、滚多远、多快、多高、多厚、多宽 */ roll: { every: [12, 18] as [number, number], from: 52, run: 124, v: 12, h: 1.6, w: 5, half: 32, /** 从哪边来（离画面正上方转过几度）、各占几分：多半从前头和两边来，看得见；从背后来的少 */ ways: [[180, 3], [135, 2], [-135, 2], [90, 2], [-90, 2], [45, 0.7], [-45, 0.7], [0, 0.7]] as [number, number][], /** 正打着鱼时这八个方向各占几分：得看得见，才冲得上去；背后的不要 */ fight: [3, 2, 2, 0.7, 0.7, 0, 0, 0], /** 正打着鱼时（头一条不算）换成这套：来得勤、宽一些，一场总有一两回能飞 */ war: { every: [7.5, 9.5] as [number, number], run: 84, half: 44 } }, /** 飞出去那一下往前多给多少 */ fling: 3, /** 扫过整片海的那道：头一回在第几秒、之后隔多久、多快、多高、多厚 */ first: 80, again: 110, v2: 8.5, h2: 2.7, w2: 5 },
  /** 线的松紧：太紧会断，太松会脱钩。判定只看真实的拉力和真实多出来的线，不看鱼在干什么 */
  line: {
    /** 竿：弯 x 米时拉力 k x + k3 x^3，最多弯多少米；c 回弹阻尼 */ rod: { k: 7, k3: 5.2, c: 1.1, max: 2.2 },
    /** 拉力到多大算到头（后面几成几成都是比着它说）：鲨鱼、鲯鳅、内湾那条大的 */ full: { mako: 44, mahi: 32, big: 40, huge: 56 },
    /** 几成算太紧、退到几成才算缓过来、要连着多久才作数 */ red: 0.85, cool: 0.7, blink: 0.12,
    /** 太紧撑几秒断：头一条、往后；松开以后几秒清掉 */ snap: [3.4, 1.9] as [number, number], ease: 2,
    /** 多出几米线算太松、收回到几米以内才算不松；太松撑几秒：头一条、往后；最后那下甩头几秒；收紧以后几秒缓过来 */ lax: 0.8, snug: 0.25, shake: [6.5, 3] as [number, number], last: [0.6, 0.5] as [number, number], calm: 0.5,
    /** 松着手，鱼要多大劲才拉得出线；按着，手越压越紧，几秒压到底、最多咬住多大劲；往外滑时每快一米每秒多要多大劲：松着、按着 */ drag: 9, grip: 1.6, hold: 46, free: 0.5, thick: 2.2,
    /** 摇轮子每秒几米：空线、吃着劲、它翻了肚皮；多大劲就摇不动；手几秒才摇起来 */ slack: 18, wind: 5, haul: 6, stall: 50, ramp: 0.25, /** 拇指往外拉：只按着、拉到头时各摇多快（倍）、各使多大劲（倍） */ crank: [0.6, 2.1] as [number, number], force: [0.85, 1.3] as [number, number],
    /** 线轮上一共多少米 */ max: 30, /** 船在这根线上有多沉 */ hull: 1.9,
    /** 竿往旁边压，竿尖最多探出去几米 */ reach: 5, /** 拉力扳鱼头多灵、最快每秒几弧度、偏一点点时也有几分灵（越小越灵）；扳过去的方向它记住几成 */ nose: 0.3, stiff: 0.16, spin: 2.6, sly: 0.7, keep: 0.9,
    /** 被死死拽住时它越来越疯：几秒疯到头、手没松过时几秒才消、多使几成劲、多快几成；红得越过头断得越快 */ rage: 1.8, sulk: 8, /** 松手后几秒忘掉刚才压得多紧、几秒消一格气 */ recall: 2, soothe: 2.5, /** 手刚松开这一小会儿，闸的劲头还不忘；拉力松到几成以下，才算真缓过来 */ linger: 0.35, quiet: 0.42, fury: 1.7, mad: 1, bolt: 0.7, deaf: 1.6, over: 1.5,
  },
  /** 一口劲与体力。puff 一口劲：平时每秒、拽着时每秒再多几成、被扳一弧度、冲过去一回、跳一下各用掉多少；rest 喘几秒（不累的时候、快没劲的时候）、喘的时候还剩几成劲、游多快
   * tire 体力：平时每秒、拽着时每秒、被扳一弧度、跳一下、在船边挣扎每秒 */
  wind: { puff: { idle: 0.19, held: 0.12, turn: 0.1, pass: 0.18, leap: 0.24 }, rest: [3.2, 4] as [number, number], limp: 0.72, tire: { mako: [0.003, 0.008] as [number, number], mahi: [0.004, 0.008] as [number, number], turn: 0.006, leap: 0.03, side: 0.012 }, spent: 10 },
  /** 力气：大一号的鱼多有劲（体长比平常大一倍，劲大两倍的几次方）、累到头还剩几成、喘着剩几成；它使劲时把船往它那边拽的劲，力气一般的和特别大的各几倍 */
  might: { grow: 0.9, /** 累到头往外冲的劲掉几成（前半场几乎不掉，越往后掉得越快） */ fade: 0.7, worn: 0.5, calm: 0.55, tow: [1, 1.5] as [number, number] },
  /** 侧着拽：每秒磨它几成体力（它喘着时打几折）、线松快几成；被扳了几秒就猛一扭头换边（累了撑得更久）、换边时头转快几倍、转多久 */
  side: { wear: 0.09, calm: 0.6, /** 换边以后死扛原来那边几秒、扛着的时候多使几成劲 */ dig: 1.8, brawn: 0.55, relief: 0.4, nerve: [0.8, 1.3] as [number, number], numb: 1.6, snap: 2.2, flick: 0.5 },
  haul: { /** 磨它的体力：线绷着按住时每秒几成（再乘绷到几成，越紧越快），喘的时候、它使劲的时候；喘的时候每收回一米又几成 */ wear: 0.09, strain: 0.032, grind: 0.011, /** 绷得越紧磨得越快，快到几次方 */ steep: 1.6,
    /** 踩着油门朝它开：线上只剩几成劲；往反方向开：多添几成劲 */ soft: 0.25, hard: 1.35, /** 停着船收线时，船被它带着走的那点速度每秒刹掉多少：站稳了，线才吃得上劲 */ brace: 2.4,
    /** 喘着也一直往外游，每秒几米（还有劲、快没劲）；船追上来它就跟着加快：最快多快（还有劲、快没劲）、累到几成开始游不动到几成彻底游不动、比船快多少、多使几成劲；被倒着拽时顶得有多死；这时候摇轮子每秒几米 */ swim: [4.2, 1.5] as [number, number], flee: [16, 5] as [number, number], fade: [0.5, 0.9] as [number, number], wary: 2.4, spook: 1.2, yield: 0.12, pull: 2.8,
    /** 喘着还往下潜：每秒沉几米、各种脾气最深潜到几米（越累越浅）；线往上的那份劲提它多灵；使劲冲的时候在多深；离水面多浅才提得动 */ sink: 1.3, deep: { plain: 3.6, double: 4, feint: 4.8, dive: 7, high: 3, skip: 3 } as Record<Temper, number>, heave: 0.2, run: 1.5, shallow: 1.6,
    /** 下一阵最多抢回去几米（不累、快没劲），而且不超过刚收回来的一半 */ leash: [6, 3] as [number, number],
    /** 多近提得着：还有劲的、没体力了的（大家伙另算）、翻了肚皮又没体力的、只是拽翻摔翻晕一会儿的 */ reach: 5, near: 20, huge: 24, dead: 26, limp: 9, /** 没体力的，离水面多深以内提得动 */ sunk: 3,
    /** 累到几成就一定提得上来；没到的话，快到这个数时有几成把握，每挣脱过一回多几成、正翻着肚皮晕着多几成；它正使劲时打几折；够得着了多久以后按的才算提；挣脱一回掉几成体力、窜出去几米 */ tame: 0.7, luck: 0.8, again: 0.12, dizzy: 0.2, wild: 0.5, notice: 0.25, tax: 0.04, bolt: 10,
    /** 亮金至少亮几秒；亮了多久以后才提得走 */ glow: 1.5, blink: 0.16, /** 挑上来：至少飞几秒、最快每秒飞几米、多高；要挣脱的在顶上甩几秒 */ lift: 1.2, fly: 16, high: 8, shake: 0.42,
    /** 连着几回喘气都没收，就跑了；一口气按住这么多秒就算收过 */ bored: 3, tried: 0.6, /** 拽翻一回、从船底顶空一回，各掉几成体力 */ flip: 0.16, breach: 0.2 },
  /** 打对了没有：磨到几成才算、掉到几成才不算、要稳住几秒；手松一下、线抖一下，断了几秒之内接上的还算连着 */
  good: { /** 线至少绷到几成才算：还软着的不算；侧着带上了劲的不看这个，那会儿线本来就松快 */ taut: 0.12, on: 0.42, off: 0.28, hold: 0.05, gap: 0.3 },
  /** 猛拽：手上真磨掉这么多体力（没打折的：平常的鱼、大家伙）就攒满，再快也要 fast 秒；躲过它一回冲撞，白捡几成（再乘它冲空一回自己累多少）。
   * 攒满以后快松快按才算拽：松手不超过 gap 秒，又不是线红了才松的（松手救线、松久了再收都是常事，不能把劲白白使掉）；它正在天上、正冲过来时按的，late 秒之内腾出身子就补上。
   * 拽一下：拖多久、最近拖到离船几米、往上提几米、船被反过来带多大劲。hard 是趁它使劲拽，rest 是趁它喘着拽：平常的鱼、大家伙各掉几成体力，最远拖几米，当场至少再喘几秒，世界慢到几成、慢几秒 */
  wrench: { need: 0.15, huge: 0.3, fast: 2.4, gap: 0.6, pass: 0.35, /** 手上磨的打几折（水下：平常的、滑头；水面；大家伙头一段、后两段）：猛拽掉的那一份从这儿匀出来 */ ease: { low: [0.6, 0.7] as [number, number], top: 0.9, big: [0.75, 0.85] as [number, number] }, /** 它换边、猛折身，几秒之内跟过去算跟得快；白捡几成（换边、折身） */ keen: 0.9, swap: [0.15, 0.08] as [number, number], burnt: 0.3, late: 0.35, t: 0.42, near: 4.2, lift: 1, back: 9, /** 拽完它晕头转向、不怎么游的几秒 */ dizzy: 1.1,
    hard: { cut: 0.12, big: 0.045, far: 2.6, daze: 1.8, slow: [0.12, 0.1] as [number, number] }, rest: { cut: 0.05, big: 0.02, far: 5, daze: 1.6, slow: [0.4, 0.07] as [number, number] } },
  /** 它身上挨一下（手上实实磨掉这么一小段体力才算，它自己跳、冲空掉的不算）：平常的鱼、皮厚的两种、大家伙各几成；两下至少隔几秒；断了几秒重新数；每几下来一下重的 */
  hit: { bite: 0.024, tough: 0.02, big: 0.013, gap: 0.6, rest: 3, nth: 3 },
  /** 飞天一拽。起飞：几秒之内冲刺过才算、船头至少多正地迎着浪（点积）、离浪中线几成宽以内、离水至少多快。wait 海慢到几成、最少亮几秒才出手（头三回、往后）、最多等几秒（头一回成功之前、往后）；cool 两回隔几秒。
   * 拖：鱼最快每秒几米（相对船）、最短最长几秒；拖到离船几米（最近、最远）、高出船几米；挂几秒。船：竖直速度压到多少、这会儿重力多大、平着的速度留多少。掉几成体力（没露过头的、露过头的、大家伙）；刚上钩几秒内不算；落水后喘几秒；看见浪提前几秒亮 */
  soar: { dash: 0.6, face: 0.6, wide: 0.72, lift: 5.6, slow: 0.22, least: [0.35, 0.2] as [number, number], wait: [1.2, 0.75] as [number, number], cool: 7, v: 32, t: [0.42, 0.85] as [number, number], near: 4.6, far: 13, up: 1.2, hang: 0.22, vy: 3.2, g: 4, glide: 6, cut: [0.15, 0.2] as [number, number], big: 0.07, fresh: 5, rest: 2, out: [0.24, 0.34] as [number, number], see: 2.6, /** 一上钩，几秒之内就起一道浪，从前头来 */ soon: [3.5, 5] as [number, number] },
  /** 落点圈：画多大接多大；离船多远以内才画；空中按住每秒把它往船边拉快多少；第几跳起才接得着，前头得先遛 */
  ring: { r: 3.5, far: 17, pull: 9, from: 2, /** 磨掉几成体力以后才接得着 */ tired: 0.5 },
  /** 各爱哪种引法：静静等着、开船拖着、一下一下蹦 */
  taste: { plain: [0.5, 1, 0.3], double: [0.25, 1, 0.5], feint: [1, 0.5, 0.25], dive: [1, 0.3, 0.5], high: [0.3, 0.5, 1], skip: [0.3, 0.5, 1] } as Record<Temper, [number, number, number]>,
  /** 兴头每秒涨多少（再乘各自的口味，不爱的也不低于 least） */
  lure: { still: 1.7, drag: 1.4, hop: 2.4, least: 0.4, /** 静等、拖着、蹦的时候多远能引来 */ hear: [15, 24, 20] as [number, number, number], /** 落水后几秒没鱼理，就把最对口味的一条喊过来；喊多远；再没有就从深处浮上来一条 */ call: 1.2, far: 45 },
  skiff: { mass: 1.3, /** 多大劲才拽得动、被浪托着时省掉几成、松动得多快 */ hold: 17, lift: 0.55, give: 0.003, /** 拖出来多远他就自己开走 */ clear: 9 },
  /** 鲨鱼：逃几秒掉头、掉头瞪你几秒、撞着你几回就吐钩跑了 */ mako: { flee: [2.6, 4.2] as [number, number], turn: 0.85, /** 冲得多快；还差几秒撞上时就收不住、不再拐弯 */ rush: 20, lock: 0.8, rams: 7, /** 掉头冲之前至少离船多远；不够就先往外窜 */ room: 12, /** 回马枪：回头再冲几下 */ again: 2, /** 头几下、假动作时有多难拽翻 */ guard: 2.6, /** 一门心思往外逃时站得有多稳 */ firm: 5, /** 滑头：冲到离船多近时一拐、绕几秒 */ veer: 9.5, swing: 0.95,
    /** 潜水艇：潜多深、在船底跟几秒、认准了以后几秒顶上来、跟得多快、顶出来的地方多大 */ deep: 4.6, lurk: 1.7, /** 拼最后一回时只跟这么久；头一回顶空，摔下来喘几秒（第二回才翻肚皮） */ last: 0.6, pant: 2.6, rise: 1.25, under: 15.5, r: 2.7, /** 翻一回能躺几秒：小的久、大的短，每多翻一回多躺一会儿 */ belly: [4.8, 2.5, 1.1] as [number, number, number] },
  /** 鲯鳅：窜几秒跳一下、跳多高（竖直速度）、往前多快；每跳一次累多少 */ mahi: { dart: [1.1, 1.9] as [number, number], up: 10.6, go: 9.2, /** 打水漂的：每下多高、多远、隔多久 */ up2: 6.6, go2: 12, gap: 0.14, /** 落回水里那一下，线多出几米就算没跟上；钩子豁几成：跳高的、打水漂的 */ lag: 1.2, slip: [0.3, 0.2] as [number, number] },
  /** 接住：离船心多远、落到多高以内 */ net: { r: 1.9, /** 从高处掉下来的，看得准就算 */ high: 2.4, top: 2 }, /** 翻着肚皮的，拉到多近就上船 */ board: 3.4,
  sardine: { calm: 2.6, flee: 8.8, /** 躲得多急 */ dodge: 34, /** 怕船：多远开始躲 */ shy: 10.5, up: [4.4, 6.2] as [number, number] },
  /** 一把捞到多少条会把大鱼招来、招几秒、多远的都来 */ frenzy: { n: 16, t: 18, far: 115 }, /** 船上最多养几条活饵 */ keep: 20,
} as const;
