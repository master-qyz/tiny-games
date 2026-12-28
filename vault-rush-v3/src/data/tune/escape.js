// 撤离的底数。路段编排在 escape/routes.js，道具的路上本事在 kit.js 的 ROAD，连环劫正文缩到几成在 story.js 的 ROADLEN.chain。
// 改这里的数以后跑一遍 node tools/bot-wind.mjs：第 1 家一般人失手 10–20%，后几家 20–30%，熟手不超过 10%，一趟 55–75 秒。
export const ESCAPE = {
  hurt: [1.37, 1.72, 2.45, 2.18, 1.88, 2.42], star: .1, // 挨撞伤害倍率：按这家排第几；路上每多惹一颗星再加一成
  ease: .5,                                        // 从没成功撤离过的人（教学那一单）受伤、掉货打几折
  throw: .04, near: .006,                          // 撒一把钱扔掉几成、擦车一次值几成
  bustOff: .14, repair: .16,                       // 被围住时按一下松多少；工具箱修几成
  trim: .9,                                        // 正文段缩到几成（连环劫另算）
};

/**
 * 风声：这一家被搬过几次、车改得多猛、惹了几颗星，警察就来得多凶（escape/wind.js 的 windOf）。
 *   win 搬得越多涨得越慢，最多 win[0] 级，win[1] 次左右涨到六成多　van 车改满多几级　star 比这家平时多惹的星，一颗多几级
 *   heat 一级折多少热度　pay 一级多给几成钱　hurt 一级挨撞多疼几成　max 最高几级
 */
export const WIND = { max: 5, win: [3.2, 3.6], van: 1.5, star: .6, heat: 1.15, pay: .03, hurt: .05 };

/** 路上的警车：该有几辆 = 路段系数 × (base + 热度 × heat)，最多 cap 辆；gap 隔几秒补一辆 [身边少于两辆, 平时]；kill 撞毁一辆以后歇几秒，brace 它撞过来时你正往它那边打方向：伤害只算这么多 */
/*  rookie 教学那一单 [base, 最多几辆, 教完以后的 base, 第几秒算教完]　near 落后多少米以内才算“跟着”，lost 落后多少米就不要了　back 新来的从身后几米冒出来　catch 在镜头后面时多快几米每秒　front 有几成从前头插进来　blind 有几成司机只盯着面包车、不看前头的路障 */
export const CHASER = { base: 3, heat: 2.6, cap: 6, gap: [.8, 1.9], kill: [1.2, .7], rookie: [1.9, 3, 2.9, 26], floor: 1, near: 40, lost: 62, back: 27, catch: 14, front: .3, blind: .14, brace: .15 };

/** 警车打配合（escape/squad.js）：first 开出去几秒以后才有，gap 两招之间歇几秒 [平静, 热度 1]，each 每一招最多打几秒，push 贴边挤的横推力，again 没摆成的隔几秒换一招，wait 摆位置最多等几秒，late 几秒以后差一个也动手，tell 亮了牌子几秒才压上来，rub 被压着蹭一下算平常撞一下的几成 */
export const SQUAD = { first: 6.5, gap: [3.2, 1.8], again: .6, each: { relay: 6, pincer: 6.5, squeeze: 4.4, cage: 7 }, push: 15, wait: 6, late: 1.6, tell: .45, rub: .6 };

/**
 * 路上不冷场（escape/beats.js）：任何连着 6 秒里至少有一件要躲的事，教学那一单除外。
 *   plan 编排时两件事最多隔几秒 [平静, 热度 1]　live 开起来以后几秒没事就临时来一件　lead 临时来的至少提前几秒看得见　rookie 教学那一单 [隔几秒, 第几秒教完才开始]
 */
export const BEAT = { plan: [4.8, 3.7], live: 4, lead: 1.7, from: 5.5, rookie: [7, 17] };

/** 撞东西有多疼（Van.bite）：[底, 车速占全速几成再乘多少, 最少, 最多]。全速撞上去按 1.1 算，刹到半速只按 0.6 多一点 */
export const BITE = [.2, .9, .4, 1.1];
