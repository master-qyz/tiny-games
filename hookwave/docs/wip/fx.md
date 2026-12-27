# 特效、战斗演出与海上生机（render/fx、fightview）
状态：收尾中（05:50 更新）。已看过五轮图，正在出最终图（.shots/fx/r6.sh、r7.sh → .shots/final/fx/）。
做完并看过图：
- 图集 atlas/atlas_pop；粒子/带/贴花/碎块着色器的贴纸分色；columns.ts 均衡器柱；style.ts 共用画法；feedback.ts（PERFECT GOOD BREAK 断线 起鱼 暴击 等）；elem_a/b/c 十二元素×十形；loops.ts 状态。
- drops.ts：八个 Style 的 Drop 绝技（drop.heavy … drop.remix，fight.ts 按技能号自动挑）。
- propkit.ts + props.ts：十二种道具新外观，自带灯进灯池。
- ambient.ts + ambient.geo.ts：常驻海上活物，九片海昼夜各一套班底，8 次绘制 / 约 2 万三角。
- life.ts + drift.geo.ts：The Afterparty（夜市+摩天轮）、Empty Boat、航空箱、龟背草坪。
- fightview：每帧 ocean.cym、PERFECT 推圈、BREAK 绽放、闪光走 askFlash、径向模糊、跃起双灯。
预览页：dev/fx.scene.html（scene.ts 之上接特效/道具/奇遇物）；dev/fx.html?real=1&cells=id@秒,…&cols=&dist=；dev/fightshot.html?…&inj=技能号|snap。
给同事的接口：fx.ambient.enabled=false 收起常驻活物；fx.play('drop.<style>', 位置)；U.uBeat 驱动柱子、灯面、海面均衡器环。
