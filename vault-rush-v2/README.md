# 金库快搬 V2 画质版 (vault-rush-v2)

3D 增量劫案游戏。从 [V1](../vault-rush/) 的规则出发，画面、界面、六家银行、开场、追车和改装外形都重做过，**关卡和数值已与 V1 不同**。第一次打开会带入 V1 的存档，V1 那份不受影响。

与 V1 相比：

- **银行**：六张新地图，家具围出至少两条路，货分散成几十处，好货在深处。
- **开场**：面包车倒着撞开大门，众人受惊，柜员拍下报警钮，安保在倒计时结束时赶到。第一次去某家银行演全套（约 6 秒），之后演短的，都能跳过。
- **追车**：所有车都是实心的，会跟车、让路、堵车；横穿路口的大车看得见也躲得开。
- **升级看得见**：6 种货车改装、14 件装备各有几次大变样，中间每一级也有小变化；攒够级数全车换涂装、全身换行头。买下时在车库里当场装上。

画面方向与渲染接口见 [V2.md](V2.md)，玩法设计与模块说明见 [DESIGN.md](DESIGN.md)。

在线玩：<https://master-qyz.github.io/tiny-games/vault-rush-v2/>

一局约 2~3 分钟：倒车撞开银行大门，柜员按下警报，在安保赶到前把钞票、金条、名画、金像搬上面包车，然后开车甩掉警察，回安全屋升级装备，攻下下一家银行（共六家）。

| | 金库 | 撤离 |
|---|---|---|
| WASD / 方向键 | 移动（Shift 奔跑） | 转向、加速、刹车 |
| E / 左键 | 拿、撬、切、上车 | 撒钱 |
| 空格 / 右键 | 抛出、放下 | 氮气 |
| Q | 闪光弹 | 漏油 |
| Esc | 暂停 | 暂停 |
| F | 全屏 | 全屏 |

手机用左侧摇杆和右下按钮，摇杆拖出虚线圈就是快跑。

iPad 和 iPhone 的浏览器全屏会被下滑手势退出，和摇杆冲突，所以全屏按钮在这两种设备上会引导你把游戏添加到主屏幕：从图标打开就是真全屏，进度会一起带过去。

画质有四档（低 / 中 / 高 / 极致），默认自动选择，设置里可以改。

```bash
npm install
npm run dev      # 本地开发
npm run build    # 产出单文件 dist/index.html，双击即可玩
npm test         # 经济曲线、存档、音频素材、六张地图的布局体检
```

`tools/` 里还有无头试玩工具（需要 Playwright 与 Chromium）：

```bash
node tools/bot-heist.mjs all --skill=good   # 机器人跑六家金库
node tools/bot-escape.mjs                   # 机器人跑撤离路线
node tools/shots.mjs .shots "名|scene=heist&bank=0|4"   # 截图
node tools/perf.mjs mid title,heist:5,escape:3:12      # 绘制次数、三角形、显存
node tools/layout.mjs [关卡]                # 地图体检：路够不够宽、货分不分散（不开浏览器，约 1 秒）
node tools/overlap.mjs 0,3 2                # 追车穿模测量：谁和谁叠了多深、多久
node tools/ui-scan.mjs 3                    # 已解锁 3 家时，找界面上印出来的 null / undefined
```

## 发布

GitHub Pages 直接托管仓库根目录的 `docs/`（每个游戏一个子目录）。改完代码后重新生成并提交，推送后一两分钟生效：

```bash
npm run build:pages   # 产出 ../docs/vault-rush-v2/index.html
```
