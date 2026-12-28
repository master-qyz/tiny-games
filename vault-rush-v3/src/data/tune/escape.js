// 撤离的底数。路段编排在 escape/routes.js，道具的路上本事在 kit.js 的 ROAD，正文缩到几成在 story.js 的 ROADLEN
export const ESCAPE = {
  hurt: [.82, 1.4, 1.85, 2.2, 2.5, 3.5],   // 按 run.rank：挨一下掉多少车况、多少货
  star: .1,                                // 比这家的起始星每多一颗，再重一成
  throw: .04,                              // 撒一次钱掉几成
  near: .006,                              // 擦车一次赚全车的几成
  bustOff: .14,                            // 被围住时每按一下推开多少
  repair: .16,                             // 修理包回几成车况
};
