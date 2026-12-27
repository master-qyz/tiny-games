# Titan 与 Headliner（src/render/giants/*、src/render/named.ts、dev/giant*.ts）
## 做完（编译过）
- `giants/neon.ts`：巨物身上的发光纹，五种（eq 均衡器条、wave 波形、dots 圆点、city 城市灯、veins 脉络），跟 `U.uBeat`，静音时自己呼吸；`hide({ neon, sheen })` 开。
- `giants/props.ts`：背在身上的人造物（箱、管、环、旗、灯串）合成一块网格一次画完，可跟频段发光。
- `giants/targets.ts`：部位靶环，长在身上的霓虹虚线圈（内圈是血量），打掉时散开；`createGiantView` 统一套上。
- 八位 Titan 换色换形；Mossback 柱顶有 Odile 的小屋与晾着的被子。
- `giants/headliner.ts`：八位 Headliner 的行头与登场一跃；`yx_` 打头的 (Deluxe) 另加金箍、彩旗、飘带。
- `giants/legends.ts`：二十七条 Legends 各一件自己的东西（领带、八张伞桌、睡帽、棋盘……），往鱼身上打射线量好再贴。
- `named.ts`：记号从毛笔墨色换成霓虹实线；有名有姓的鱼拖一串自己颜色的光珠。
## 正在做
逐位截图校色，最后一轮。
## 给主循环同事：Headliner 与 Legends 要接三行（我没动你们的文件）
`game/angling.ts`：
- `start()` 里建 `giant` 那句后面：`this.dress?.dispose(); this.dress = createHeadliner(fish.sp, { engine: g.st.engine, ocean: g.st.ocean, fx: g.st.fx });`（八位 Headliner、它们的 Deluxe、二十七条 Legends 有，其余返回 null）
- 每帧 `v.update(...)` 之后：`this.dress?.update(f, s, v.fish);`
- 镜头：`this.dress?.cam` 与 `this.giant?.cam` 同一口径（w 为导演权重，Legends 恒为 0）；`drop()` 里 `this.dress?.dispose()`。
