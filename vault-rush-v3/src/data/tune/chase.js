// 断路追逐的数：抱起镇店货 → 静半秒 → 铃响断路 → 被追着走新路 → 扑上车。没注明的都是秒、米。
// 写成 { exit, inner } 的几样按“断的是哪种口”取：exit = 断了出楼的口（正门），这时开侧窗、守侧窗；inner = 断了楼里的口（圆门），这时守正门
export const CHASE = {
  lift: .8,                                                // 镇店货按住多久抱起（和 FEEL.trophy 同一个数，机器人读这里）
  hush: .5,                                                // 抱起后静多久才响铃
  slam: .08, burst: .32, paws: .5, talk: .8, late: .25,    // 铃响后多久：卷闸砸下、侧窗弹开、脚印亮起、对讲机喊话；late：铃早就响了的，抱起后先缓一口气再断
  carry: .62,                                              // 抱货的人算多粗（寻路用）
  far: 4, brink: 2, longer: 6, ratio: 2.2, most: 70,       // 断路：抱起那一刻离人至少多远、真砸下时至少多远；至少多绕几米、最多是原路几倍、新路最长几米（再长要跑二十秒，后半程没人追，只剩拖沓：博物馆断北门、秘宝室断大厅就是被它筛掉的）
  stray: 4, again: 1,                                      // 偏离脚印这么远就重算，两次至少隔多久
  wave: 12,                                                // 铃响后第几秒来下一波，之后每波隔多久
  chaser: { speed: .95, upto: .6, pace: .9, lag: { exit: .8, inner: .8 }, min: .4, max: 7, knock: 13 }, // 追人的：速度倍率；在新路的前 upto 段里总比人慢 lag 秒（按人走 pace 成速度算，真人会犹豫、蹭墙）；最早、最晚进门；断圆门时最晚撞到第几秒就得绕过去追
  knock: { every: 1.3, hit: .12, away: .6, run: .86, by: 4.5, bump: 1.2, turn: .9 }, // 断楼里的口：追人的先冲到卷闸外面撞，几秒一轮；一轮里撞完停到几秒、退到几秒、几秒起冲。脚印要从他背后几米内经过的，他只顾砸门，等人过去了才回头（撞到几米内当场发现），回头喊一声要几秒
  startle: 1.1,                                            // 钟先走完才去抱：在场的保安愣多久
  calm: 2,                                                 // 抱起后要掉头，铃响后这么久以内不算急转；卷闸刚落下这么久以内撞上去不算磕碰。大字亮了，人还要一秒多才转得过来，短了就成了刚叫他掉头又罚他掉头
  post: { exit: 1.6, inner: 2.2, delay: .3, look: 9, see: 3.9, pass: 1.2, apart: 12, wind: .46, again: .8, bored: { exit: 11, inner: 15 }, wake: { exit: 0, inner: { min: .8, max: 2, lead: 1.5 } } }, // 守门的：站在墙里侧几米；几秒后进场、看得见多远、多近就扑（巡逻的正赶去守，路上 pass 米内才扑；离人不到 apart 米的巡逻不派去守）、起手多久、扑空后歇多久、站多久没见人就去找、人从别处出去了愣多久才追（人还要几秒到车尾，减去 lead，夹在 min 和 max 之间）
  leap: { r: 2.2, safe: 6, hold: .4, pre: .25, fly: .34 }, // 扑车：离车尾多近、多近没保安要按住、按住多久、提前按多久也算、飞多久
  linger: .7,                                              // 铃响后抱着镇店货进装卸区，等多久才自动装
  close: { r: 2.5, slow: .6, rate: .35, bonus: .05 },      // 差一点：保安多近、慢动作几秒（真实时间）、慢到几倍、镇店货多值几成
  shield: { cut: .2, stun: 3, inv: 1.2 },                  // 手里的镇店货或画挡一下：少值几成、保安晕多久、人多久不会再被扑中。一单一次
  drop: { cut: .1, back: 2, r: 1.1, stun: 2.5 },           // 被抓：货少值几成、挣脱后几秒内碰到自动抱起、多近算碰到、抓人的保安倒地多久
  place: {                                                 // 六家各自的数，进场填进 S.guards.plan。没列的（特殊地点）用 GUARD 的默认，max = GUARD.cap + run.rank
    // speed 保安速度倍率  every 几秒一波  add 一波几个（第 4 波起 +1）  max 场上最多  patrol 巡逻走多快  rush 铃响后抱着镇店货跑，快到几倍（新路长的几家才写：不然跑到后半程就拖沓了）
    // prowl 铃响以前巡逻怎么追人（有巡逻的三家）：speed 比平时慢到几倍，lost 几秒没看见人就算了。人跑出大门他就不追，车尾是歇脚的地方  upto wind wake 盖过上面 chaser.upto、post.wind、post.wake.inner（博物馆侧窗前是条窄道，起手慢一点才让得开；储备库正门就在车尾边上，守门的晚一点出来）
    corner:  { speed: 1,   every: 12, add: 1, max: 3 },
    savings: { speed: 1,   every: 12, add: 1, max: 5 },
    jewel:   { speed: 1,   every: 12, add: 1, max: 6, rush: 1.1 },
    central: { speed: .98, every: 12, add: 1, max: 6, patrol: 1.7, prowl: { speed: .78, lost: 3 } },
    museum:  { speed: .97, every: 13, add: 1, max: 6, patrol: 1.7, prowl: { speed: .85, lost: 4 }, rush: 1.12, upto: .75, wind: .58 },
    reserve: { speed: .96, every: 13, add: 1, max: 7, patrol: 1.7, prowl: { speed: .8, lost: 3 }, wake: { max: 3.2, lead: .6 } },
  },
  bite: 3,                                                 // 断了这处、窗还关着时，路至少变长几米，才算真挡住了
  near: 14,                                                // 场上几米内的巡逻直接转去追
  first: { paws: .35 },                                    // 储蓄银行第一次断路，脚印早点亮
};
