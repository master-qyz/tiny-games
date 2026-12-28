// 银行里的底数，现成代码里原来写死的都搬到这里。追逐的在 chase.js，房间和老物件的在 rooms.js，道具的在 kit.js
export const TIME   = { radio: [30, 15], seen: 3, first: 0, star: 15 };       // 对讲机在还剩几秒时报时；被摄像头拍到走表快几倍；第一单另加几秒；钟走完以后每多待几秒 +1 星
export const GUARD  = { speed: 4.72, perRank: .16, wave: 12, cap: 4, capMax: 10, first: 2, windup: .26, yard: .16, lunge: 8.2, patrolCalm: 6 }; // 跑多快、每难一级快多少；几秒一波；最多几个 = cap + rank，不过 capMax；第一波几个；起手几秒、在院子里多让几秒；扑多快；巡逻跟丢几秒回去
export const LOCK   = { speed: 2.5, pin: .75, rank: .12, zone: .98, zonePin: .13, zoneRank: .03, slip: 2 };  // 指针转多快、每道加多少、每难一级加多少；亮区多宽、每道减多少、每难一级减多少；撬滑扣几秒
export const HAZARD = { laser: 5, spotted: 3, topple: 1, bar: .5, smash: 6 };  // 扣几秒：碰激光、被巡逻看见、塔塌（底数，再加每根 bar）、砸玻璃
export const FEEL   = { painting: .6, art: .35, trophy: .8, hook: .5, leave: .6, leaveEmpty: 1.4, mash: .5 }; // 按住几秒：摘画、从地上抱起、抱镇店货、挂钩、上车、空车上车；mash：连按挣脱以后这几秒里点按不推大件。老物件用 RELIC.hold
