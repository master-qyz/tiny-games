// 银行里的底数，现成代码里原来写死的都搬到这里。追逐的在 chase.js，房间和老物件的在 rooms.js，道具的在 kit.js
export const TIME   = { radio: [30, 15], seen: 3, first: 0, star: 15 };       // 对讲机在还剩几秒时报时；被摄像头拍到走表快几倍；第一单另加几秒；钟走完以后每多待几秒 +1 星
export const GUARD  = { speed: 4.72, perRank: .16, wave: 12, cap: 4, capMax: 10, first: 2, windup: .26, yard: .16, lunge: 8.2, patrolCalm: 6 }; // 跑多快、每难一级快多少；几秒一波；最多几个 = cap + rank，不过 capMax；第一波几个；起手几秒、在院子里多让几秒；扑多快；巡逻跟丢几秒回去
export const LOCK   = { speed: 2.5, pin: .75, rank: .12, zone: .98, zonePin: .13, zoneRank: .03, slip: 2 };  // 指针转多快、每道加多少、每难一级加多少；亮区多宽、每道减多少、每难一级减多少；撬滑扣几秒
export const HAZARD = { laser: 5, spotted: 3, topple: 1, bar: .5, smash: 6 };  // 扣几秒：碰激光、被巡逻看见、塔塌（底数，再加每根 bar）、砸玻璃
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
