# Titan 与 Headliner（src/render/giants/*、src/render/named.ts、dev/giant*.ts）
## 做完（编译过）
- `giants/neon.ts`：巨物身上的发光纹，五种（eq 均衡器条、wave 波形、dots 圆点、city 城市灯、veins 脉络），跟 `U.uBeat`，静音时自己呼吸；`hide({ neon, sheen })` 开。
- `giants/props.ts`：背在身上的人造物（箱、管、环、旗、灯串）合成一块网格一次画完，可跟频段发光。
- 八位 Titan 换色换形第一遍：Mossback（珊瑚层理蘑菇柱、绿松石壳、壳壁均衡器）、Caldera（紫黑鳞洋红缘）、The Lighthouse（海军蓝身、红白塔、灯水母）、Longwave（去鹿角龙须，换桨鳍，黄到洋红的背鳍，波形）、Nebula、Whiteout、Atlas（银白加一点红的城市灯）、Crescendo（不再变鸟：还是那头鲸，胸鳍成彩虹翅膀）。
- `giants/headliner.ts`：八位 Headliner 的行头与登场一跃。
- `named.ts`：记号从毛笔墨色换成霓虹实线；`.hw.is-calm` 与量宽缩字先前已改好。
## 正在做
逐位截图校色。
## 给主循环同事：Headliner 要接三行（我没动你们的文件）
`game/angling.ts`：
- `start()` 里建 `giant` 那句后面：`this.dress?.dispose(); this.dress = createHeadliner(fish.sp, { engine: g.st.engine, ocean: g.st.ocean, fx: g.st.fx });`（不是 Headliner 返回 null）
- 每帧 `v.update(...)` 之后：`this.dress?.update(f, s, v.fish);`
- 镜头：`this.dress?.cam` 与 `this.giant?.cam` 同一口径（w 为导演权重）；`drop()` 里 `this.dress?.dispose()`。
