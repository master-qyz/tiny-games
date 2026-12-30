# 撒币大盗 / Flat Broke Bandits（目录名还叫 vault-rush-v3）

开一辆送奶车去抢银行，把今晚最值钱的那件货抱回车上，钱花在破败的老街上，最后把被银行集团搬走的镇街金猫抢回来。中文、英文都能玩；电脑、手柄、Steam Deck、平板、手机都能玩。

第三版是单独的一份：[V1](../vault-rush/) 和 [V2](../vault-rush-v2/) 照旧能玩，这里只读一眼它们的存档好打招呼，从不往里写。

一晚怎么过：老街上看单子、装口袋 → 倒车撞开大门，几十秒里搬货 → 抱起镇店货，铃响、回车的路断一处，被保安追着跑回车上 → 开车甩掉警察 → 回街数钱，开一处工地或给猫和车升一级。

口袋能存三套。每套装两件大家伙、两件小零件，副驾再坐一位伙计。要按键的道具最多两件，按装入顺序分键。没装按键道具时，第一键扔闪光弹。大家伙的流派决定公路本事，银行里没有招牌加成。

开局只有修车铺。把老物件送回店里，店主借你一晚大家伙。归还后花钱修好店，一级当场能用，二、三级动工后下一单回街揭幕。店铺解锁道具、伙计和新招，广场摆设才给整单加钱。

- 面馆的弹簧锅架好后，按动作键把手上的货弹回车。空手长按能把猫也送回去。
- 茶馆的茶盘沿路收货。急转弯时往歪倒的方向追，端回车尾卸货。
- 杂货店的大铁锤要空手蓄力。金圈亮了松手，砸开一片柜子，跑过去收货。每一锤都会扣时间。

普通银行带上大家伙就能往车顶堆货，第二章起空手也行。车厢满了，猫老板会把便宜货挪到车顶，给更值钱的金像和柜里的货腾位置。车装得越高越难开，急转、碰撞和落地都可能甩掉货。

| | 键盘鼠标 | 手柄 | 触屏 |
|---|---|---|---|
| 移动、开车 | WASD / 方向键 | 左摇杆 | 左边的摇杆 |
| 奔跑 | Shift | LT，或按一下左摇杆 | 摇杆拖出虚线圈 |
| 拿、撬、上车 | E / 左键 | A | 大按钮 |
| 抛出、放下；路上放氮气 | 空格 / 右键 | X；RT | 中按钮 |
| 第一、第二件按键道具 | Q、R | Y、RB | 两个小按钮 |
| 往远处看 | 鼠标推到边上 | 右摇杆 | 空手时自动往前偏 |
| 暂停 | Esc | 菜单键 | 暂停按钮 |

iPad 和 iPhone 的浏览器全屏会被下滑手势退出，和摇杆冲突，所以全屏按钮在这两种设备上会引导玩家把游戏添加到主屏幕。

## 开发

```bash
npm install
npm run dev        # 本地开发
npm run build      # 产出单文件 dist/index.html，双击就能玩
npm test           # 纯逻辑加两三个开浏览器的；NOBROWSER=1 只跑不开浏览器的
npm run test:page  # 真页面：按钮、焦点、漏翻、乱码、性能、来回不漏、成品大小
npm run test:bots  # 机器人：银行、撤离、追逐、老街、道具、剧本
npm run test:all   # 上线前跑一遍全部
```

模块怎么分、接口怎么用见 [DESIGN.md](DESIGN.md)，画面方向见 [V2.md](V2.md)。`src/data/ready.js` 是“还没做完的东西”名单：在名单里的，玩家看不到；做完一样删一条。

### 工具

需要 Playwright 与 Chromium，都不渲染也能跑，数字以每个文件开头的说明为准。

```bash
node tools/bot-heist.mjs all --runs=20          # 机器人搬六家银行：装满率、几秒、有没有卡住（--skill=normal|good|novice）
node tools/bot-chase.mjs --runs=20              # 断路追逐：抱起镇店货到上车几秒、失手几成
node tools/bot-escape.mjs                       # 撤离验收：六条路的时长和逃脱率、十二条路线
node tools/bot-street.mjs line                  # 从标题开始在老街上走一整圈（--how=tap|keys|pad）
node tools/pace.mjs                             # 节奏推演：打到结局几小时、最长隔几单没新东西
node tools/sim/haul.mjs                         # 六家装满率
node tools/map/audit.mjs [地图]                 # 地图体检：路够不够宽、镇店货的房能不能断路

node tools/btn-scan.mjs                         # 每页每种屏幕：按钮够不够大、有没有压到刘海
node tools/focus-scan.mjs                       # 只按方向键，每个能点的都走得到
node tools/ui-scan.mjs                          # 界面上印出来的 null / undefined / 没换掉的 {键名}
node tools/zh-scan.mjs                          # 中文还没配英文的
node tools/perf.mjs --check                     # 绘制次数、三角形、显存对着 tools/budget.json 判红绿
node tools/leak.mjs                             # 来回十次，内存涨不涨
node tools/overlap.mjs corner,savings 2         # 追车穿模：谁和谁叠了多深、多久
node tools/shots.mjs .shots "名|scene=heist&place=corner|4"   # 批量截图
node tools/shots-ref.mjs                        # 和上次认可的样子比，变了就提醒
```

加一页界面，在 `tools/pages/*.js` 登记一条；加一个要量性能的画面，在 `tools/scenes/*.js` 登记一条；教机器人一件新活，在 `tools/bots/*.js` 里 `register`。扫描工具和机器人会自己找到它们。

## 发布

GitHub Pages 直接托管仓库根目录的 `docs/`（每个游戏一个子目录）。改完重新生成并提交，推送后一两分钟生效：

```bash
npm run build:pages   # 产出 ../docs/vault-rush-v3/index.html
```

打包成桌面版看 [desktop/README.md](desktop/README.md)。
