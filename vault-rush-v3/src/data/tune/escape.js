// 撤离的底数。路段编排在 escape/routes.js，道具的路上本事在 kit.js 的 ROAD，连环劫正文缩到几成在 story.js 的 ROADLEN.chain。
// 改这里的数以后跑一遍 node tools/bot-wind.mjs：第 1 家一般人失手 10–20%，后几家 20–30%，熟手不超过 10%，一趟 55–75 秒。
export const ESCAPE = {
  hurt: [1.52, 1.9, 2.5, 2.25, 1.95, 2.6], star: .1, // 挨撞伤害倍率：按这家排第几；路上每多惹一颗星再加一成
  ease: .5,                                        // 从没成功撤离过的人（教学那一单）受伤、掉货打几折
  // 头一家按一共逃掉过几次再打折（下标 = 次数，最后一格以后照最后一格；别家不管）：road 民车和横穿车，cop 警车。刚学会躲车的第 2~4 单放软，车改好了再加回来
  fresh: { road: [1, .84, .88, .94, 1, 1.02, 1.12, 1.28], cop: [1, .66, .74, .84, .92, 1, 1.1, 1.22] },
  pity: [.1, 3, 5],                                // 头一家：每失手过一次再轻一成，最多算三次；每逃掉五次抵掉一次失手，慢慢就不照顾了
  relock: 5,                                       // 探照灯锁定一次以后歇几秒才能再锁，免得一句“被锁定”连喊三遍
  first: 5, firstK: .3, firstOut: 3,               // 开出去头几秒：自己车道上不放民车，这几秒里撞了什么只算几成；之后再用几秒慢慢放到十成
  throw: .04, near: .006,                          // 撒一把钱扔掉几成、擦车一次值几成
  bustOff: .14, repair: .16, nitro: .55,           // 被围住时按一下松多少；修车包修几成；一瓶氮气加几瓶的量（满瓶是 1，改装以后更多）
  trim: .9,                                        // 正文段缩到几成（连环劫另算）
};

/**
 * 风声：这一家被搬过几次、车改得多猛、惹了几颗星，警察就来得多凶（escape/wind.js 的 windOf）。
 *   win 搬得越多涨得越慢，最多 win[0] 级，win[1] 次左右涨到六成多　van 车改满多几级　star 比这家平时多惹的星，一颗多几级
 *   heat 一级折多少热度　pay 一级多给几成钱　hurt 一级挨撞多疼几成　max 最高几级
 *   cool 连着失手 0、1、2、3 次以上，风声降几级：头一次只松一点，连输两次就松得多，得手一次照旧
 */
export const WIND = { max: 5, win: [3.2, 3.6], van: 1.5, star: .6, heat: 1.15, pay: .03, hurt: .05, cool: [0, .5, 1.6, 2.6] };

/** 路上的警车：该有几辆 = 路段系数 × (base + 热度 × heat)，最多 cap 辆；gap 隔几秒补一辆 [身边少于两辆, 平时]；kill 撞毁一辆以后歇几秒，brace 它撞过来时你正往它那边打方向：伤害只算这么多 */
/*  rookie 教学那一单 [base, 最多几辆, 教完以后的 base, 第几秒算教完]　show 那一单贴上来的警车有几成绕到车头前面去，看得见　near 落后多少米以内才算“跟着”，lost 落后多少米就不要了　back 新来的从身后几米冒出来　catch 在镜头后面时多快几米每秒　front 有几成从前头插进来　blind 有几成司机只盯着面包车、不看前头的路障 */
export const CHASER = { base: 3, heat: 2.6, cap: 6, gap: [.8, 1.9], kill: [1.2, .7], rookie: [1.9, 4, 4.4, 19], show: .5, floor: 1, near: 40, lost: 62, back: 27, catch: 14, front: .3, blind: .14, brace: .15 };

/** 警车打配合（escape/squad.js）：first 开出去几秒以后才有，gap 两招之间歇几秒 [平静, 热度 1]，slow 教学那一单歇的时间乘多少，each 每一招最多打几秒，push 贴边挤的横推力，again 没摆成的隔几秒换一招，wait 摆位置最多等几秒，late 几秒以后差一个也动手，tell 亮了牌子几秒才压上来，rub 被压着蹭一下算平常撞一下的几成 */
export const SQUAD = { first: 6.5, gap: [2.5, 1.3], slow: 1.4, again: .6, each: { relay: 6, pincer: 6.5, squeeze: 4.4, cage: 7 }, push: 15, wait: 6, late: 1.6, tell: .45, rub: .6 };

/**
 * 路上不冷场（escape/beats.js）：任何连着 6 秒里至少有一件要躲的事，教学那一单除外。
 *   plan 编排时两件事最多隔几秒 [平静, 热度 1]　live 开起来以后几秒没事就临时来一件　lead 临时来的至少提前几秒看得见　rookie 教学那一单 [隔几秒, 第几秒教完才开始]
 *   drill 教学那一单教完以后的小场面（squad.js 的 _drill）：[钉刺带摆在几秒车程以外, 给它留几秒车程的清净路]
 */
export const BEAT = { plan: [4.6, 3.5], live: 3.4, lead: 1.7, from: 5.5, rookie: [4.2, 9.5], drill: [3.3, 8] };

/** 撞东西有多疼（Van.bite）：[底, 车速占全速几成再乘多少, 最少, 最多]。全速撞上去按 1.1 算，刹到半速只按 0.6 多一点 */
export const BITE = [.2, .9, .4, 1.1];

/** 路上的提示（escape/say.js）：gap 一块至少亮几秒才换下一块，ribbon 红飘带至少亮几秒，secs 黄牌平常亮几秒，eta 没说几秒后碰面的按几秒算，late 只剩这么多秒就不说了，soon 下一件还有这么多秒以上就不抢着换 */
export const CUE = {
  gap: 2, ribbon: 2, secs: 2.1, eta: 2.3, late: .35, soon: 1.7,
  minute: 12, burst: 3, refill: 6, join: 3, note: 2, // 每分钟上限、最多连报几条、隔几秒补一个名额、同类合并秒数、小字过期秒数
  flow: { gap: 1, ribbon: 1.6, late: .5 },          // 警车和临时路况仍按原来的间隔进场
};
/** 车顶飘字（escape/floats.js）：life 一行亮几秒，join 几秒内的几笔掉钱合成一行，rows 一列最多几行 */
export const FLOAT = { life: 1.25, join: .6, rows: 4 };
/**
 * 路上的好东西怎么招呼人（escape/goods.js）：给多少在上面 ESCAPE 的 repair、nitro，这里只管看不看得见。时速 200 是每秒 38 米，提前两秒就是 76 米
 *   see 多少米开始冒出来、多少米全亮　px 牌子占屏幕高的几成 [近, 远]、最小几个像素　size 牌子最小最大几米　lift 牌子离地几米（高过车顶，不挡前车和路障）　tall 竖屏：按屏幕宽的几倍当高来算、离地几米
 *   ring 地上光圈半径几米　arrows 路面箭头最多几个，step 隔几米一个　pop 捡到那一下炸多少秒　tell 头一回见到：[最晚提前几秒说, 最早提前几秒说, 亮几秒]
 */
export const GOOD = { see: [135, 100], px: [.084, .062, 32], size: [2.2, 8.5], lift: 3.1, tall: [1.25, 2.2], ring: 1.7, arrows: 4, step: 4.6, pop: .55, tell: [1.1, 3, 2.8] };
