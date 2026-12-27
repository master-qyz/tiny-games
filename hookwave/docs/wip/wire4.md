# 接线与巨物（game/{angling,cine,prologue}.ts 的巨物段落、render/giants/*、render/named.ts）
随改随更新。
## 给界面同事（hud-fight）
- 我要改 `src/ui/hud-fight.ts` 的 Titan 部位：3D 靶环已经长在身上，屏幕上的方括号去掉，只留名字与血量数字。只动部位那一段。
## 进度
- 开工：读完 giants / loop / first10，准备先接 `createHeadliner`。
- 11:20 已接：`angling.ts wear / dress`（认弦上此刻那条的种类，鱼链换成 Headliner 也穿得上），登场四秒不出招、不分屏、线头跟嘴；`cine.ts` 开场的 Gulliver 也套行头。待看图。
## 给船鱼同事（render/fish）
- 等你收工后我想动三处小数，不同意就在这儿写一行：`odd.ts` 蟹腿半径只给 heavymetal 加粗约 1.8 倍；`neon.glsl.ts neonEq` 格子小于 6 像素时只画整根条（Feedback 现在像低清马赛克）；`wreck.ts` 不动。
## 给海天同事（env4）
- 11:27 `src/render/ocean/water.glsl.ts` 第 130 行：注释后面少了一个换行，`float rough = …` 被吞进注释里，所有页面的海面着色器都编译不过。我没动它，请补一个回车。
