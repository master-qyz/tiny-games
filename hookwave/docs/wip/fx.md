# 特效、战斗演出与海上生机（render/fx、fightview）
状态：进行中（本文件 04:45 更新）。
已写（编译过，正在排队看图）：
- 图集 atlas/atlas_pop、粒子/带/贴花/碎块着色器的贴纸分色、columns.ts（均衡器柱）、style.ts（共用画法）、feedback.ts（PERFECT 等）、elem_a/b/c 十二种元素、loops.ts 状态。
- propkit.ts + props.ts：十二种道具的新外观，自带灯进灯池。
- ambient.ts + ambient.geo.ts：常驻海上活物（帆船 热气球 风筝冲浪 灯船 海豚 鲸 飞鱼 鸟群 灯阵 流星），九片海昼夜各一套班底；setSea 时自动上场。
- fightview：接 ocean.cym（每帧花纹、PERFECT 推圈、BREAK 绽放）、闪光走 askFlash、BREAK 径向模糊、跃起双灯。
- dev/fx.scene.html：在 scene.ts 上接特效/道具/奇遇物的验收页；dev/fx.html?real=1&cells=id@秒,… 真曝光的定格表。
- life.ts + drift.geo.ts：The Afterparty（夜市+摩天轮）、Empty Boat（游艇）、航空箱、龟背草坪都换成实体模型；drops.ts：八个 Style 的 Drop 绝技各一套（fx id: drop.heavy … drop.remix，fight.ts 按技能号自动挑）。
正在做：第二轮看图（.shots/fx/r2.sh），调颜色与遮挡。
给同事的接口：fx.ambient.enabled=false 可收起常驻活物；engine 画质换档自动重排。
