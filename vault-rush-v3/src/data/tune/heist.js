// 银行里的底数，现成代码里原来写死的都搬到这里。追逐的在 chase.js，房间和老物件的在 rooms.js，道具的在 kit.js
export const TIME   = { radio: [30, 15], seen: 3, first: 0, star: 15 };       // 对讲机在还剩几秒时报时；被摄像头拍到走表快几倍；第一单另加几秒；钟走完以后每多待几秒 +1 星
export const GUARD  = { speed: 4.72, perRank: .16, wave: 12, cap: 4, capMax: 10, first: 2, windup: .26, yard: .16, lunge: 8.2, patrolCalm: 6 }; // 跑多快、每难一级快多少；几秒一波；最多几个 = cap + rank，不过 capMax；第一波几个；起手几秒、在院子里多让几秒；扑多快；巡逻跟丢几秒回去
export const LOCK   = { speed: 2.5, pin: .75, rank: .12, zone: .98, zonePin: .13, zoneRank: .03, slip: 2 };  // 指针转多快、每道加多少、每难一级加多少；亮区多宽、每道减多少、每难一级减多少；撬滑扣几秒
export const HAZARD = { laser: 5, spotted: 3, topple: 1, bar: .5, smash: 6 };  // 扣几秒：碰激光、被巡逻看见、塔塌（底数，再加每根 bar）、砸玻璃
/** 交互票签（hud.js）：压住别的面板几成算挡、挡够几秒才换到另一头、跟人的快慢、目标没了再留几秒；换目标要近出几米；箭头挪过去的快慢 */
export const TIP = { cover: .25, stay: .5, ease: 18, linger: .14, keep: .5, point: 24, around: 1.2 };
export const FEEL   = { painting: .6, art: .35, trophy: .8, hook: .5, leave: .6, leaveEmpty: 1.4, mash: .5 }; // 按住几秒：摘画、从地上抱起、抱镇店货、挂钩、上车、空车上车；mash：连按挣脱以后这几秒里点按不推大件。老物件用 RELIC.hold
/**
 * 破门进场（heist/breakin.js 当导演，heist/breakin/acts.js 里一套一套的桥段）。单位都是秒，按演出自己的钟；轰的那一下有慢动作，实际再长半秒。
 *   first 六家银行头一次各演哪一套 · pool 再来时按这一单的种子挑一套，和上回一样就往后挪一个
 *   full / short：切到柜员以后的节奏——tries 按错几次在第几秒、slap 真的拍下报警钮、back 切回俯视、end 交还操作（一个接一个往后加）
 *   acts：每套桥段自己的几个点。bang 门开、人进来、全场吓一跳；cut 从 bang 起几秒切到柜员
 */
export const BREAK = {
  first: ['pull', 'knock', 'nap', 'spin', 'kick', 'solo'], pool: ['pull', 'knock', 'nap', 'spin', 'kick', 'solo', 'plant', 'parcel'],
  full: { tries: [.5, 1.1], slap: 1.8, back: .62, end: 1.05 }, short: { tries: [], slap: .34, back: .36, end: .62 }, calm: 1.3, skip: .35,
  acts: {
    pull:   { full: { hit1: .85, hit2: 1.6, out: 1.8, read: 2.25, pull: 2.85, bang: 3.35, cut: 2.05 }, short: { hit1: .5, hit2: 0, out: .62, read: .85, pull: 1.25, bang: 1.65, cut: 1.05 } },
    knock:  { full: { knock: .3, look: 1.05, bell: 1.45, away: 1.95, drive: 2.2, bang: 3.1, cut: 2.35 }, short: { knock: .1, look: .55, bell: 0, away: .8, drive: .75, bang: 1.45, cut: 1.35 } },
    nap:    { full: { drive: 1.5, bang: 2.6, cut: 2.75 }, short: { drive: .45, bang: 1.15, cut: 1.7 } },
    spin:   { full: { turns: 3.5, bang: 2.9, cut: 2.55 }, short: { turns: 2.5, bang: 1.35, cut: 1.55 } },
    kick:   { full: { kick: .75, turn: 1.75, bang: 2.75, cut: 2.5 }, short: { kick: .3, turn: .7, bang: 1.35, cut: 1.5 } },
    solo:   { full: { drive: .5, bang: 1.45, cut: 3.85 }, short: { drive: -.3, bang: .45, cut: 2.4 } },
    plant:  { short: { bang: 1.75, ram: .5, cut: 1.2 } },
    parcel: { short: { bang: 1.65, ram: .62, cut: 1.25 } },
  },
};
/** 四个特殊地点自己的进场（heist/show/*.js），单位秒。full 头一次来，short 以后；短版里 -9 = 一开始就已经是演过的样子，99 = 这回不演 */
export const SHOW = {
  /** 赌场：gear 换倒挡，clang 放侧板，dud 礼花筒哑火，fire 礼花，turn 众人扭头，run 往外跑，van 运钞车进画面，park 停稳，out 下车，look 老虎扭头，still 你装几秒雕像，end 人能动，tail 横幅和黑边收完 */
  casino: {
    full: { gear: 0.48, clang: 1, dud: 1.5, fire: 2.4, turn: 3.2, run: 3.45, van: 3.35, park: 4.5, out: 4.53, look: 5.6, still: 1.05, end: 7.45, tail: 0.8 },
    short: { gear: -9, clang: -9, dud: 99, fire: 0.1, turn: -9, run: -9, van: -0.5, park: 0.42, out: 0.45, look: 1.3, still: 0.75, end: 2.8, tail: 0.6 },
  },
  /** 豪宅：park 停稳，out 下车，door 开门，meet 你走到门口，ahem 打量，slip 蜡像往前栽，fix 拽直，bow 鞠躬，in 往里走，peek 镜头到主卧门口，breath 第一声呼噜，back 镜头往回，end 人能动，tail 黑边收完 */
  mansion: {
    full: { park: 1.15, out: 1.2, door: 1.45, meet: 2.35, ahem: 2.55, slip: 2.85, fix: 3.75, bow: 4.3, in: 4.85, peek: 6.1, breath: 5.85, back: 6.7, end: 7.5, tail: 0.6 },
    short: { park: -9, out: -9, door: -9, meet: -9, ahem: -9, slip: -9, fix: -9, bow: -9, in: -9, peek: 0, breath: 0.05, back: 0.75, end: 2.1, tail: 0.5 },
  },
  /** 印钞厂：bump 顶上保安，hold 停住让他高兴一下，go 接着顶，stop 停稳，van 运钞车进画面，park 停好，pop 你冒出来，pan 镜头顺着带子走，btn 到红钮，lit 红钮亮，back 往回拉，end 人能动，tail 横幅和黑边收完 */
  mint: {
    full: { bump: 1.1, hold: 1.7, go: 2.6, stop: 3.85, van: 3.75, park: 4.8, pop: 4.3, hop: 99, pan: 5.2, btn: 5.88, lit: 5.9, back: 6.26, end: 6.7, tail: 0.8 },
    short: { bump: -9, hold: -9, go: -9, stop: -9, van: -9, park: -9, pop: 0.06, hop: 0.72, pan: 99, btn: 99, lit: 1.5, back: 1.12, end: 2, tail: 0.6 },
  },
  /** 码头：pass 船从闸口飞过，run 看闸的追出去，leap 冲出岸，splash 落水，score 举牌打分，van 镜头切回闸口、车倒进来，park 停稳，out 下车，flash 闪电，boom 雷响，end 人能动，tail 横幅和黑边收完 */
  port: {
    full: { pass: 1.15, run: 1.35, leap: 2.2, splash: 2.62, score: 3.75, van: 5.0, park: 5.7, out: 5.7, wide: 5.9, flash: 6.15, boom: 6.45, end: 7.2, tail: 0.8 },
    short: { pass: -9, run: -9, leap: -9, splash: -9, score: 99, van: -0.4, park: 0.3, out: 0.3, wide: 0.55, flash: 0.8, boom: 1.05, end: 1.65, tail: 0.55 },
  },
};
