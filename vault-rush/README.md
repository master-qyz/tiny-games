# 金库快搬 (vault-rush)

3D 增量劫案游戏。设计与模块说明见 [DESIGN.md](DESIGN.md)。

在线玩：<https://master-qyz.github.io/tiny-games/vault-rush/>

一局约 2~3 分钟：在安保赶到前把钞票、金条、名画、金像搬上面包车，然后开车甩掉警察，回安全屋升级装备，攻下下一家银行（共六家）。

| | 金库 | 撤离 |
|---|---|---|
| WASD / 方向键 | 移动（Shift 奔跑） | 转向、加速、刹车 |
| E / 左键 | 拿、撬、切、上车 | 撒钱 |
| 空格 / 右键 | 抛出、放下 | 氮气 |
| Q | 闪光弹 | 漏油 |
| Esc | 暂停 | 暂停 |
| F | 全屏 | 全屏 |

手机用左侧摇杆和右下按钮，摇杆拖出虚线圈就是快跑。iPhone / iPad 上要全屏，请用浏览器分享菜单里的「添加到主屏幕」，从图标打开；进度会一起带过去。

```bash
npm install
npm run dev      # 本地开发
npm run build    # 产出单文件 dist/index.html，双击即可玩
npm test         # 经济曲线、存档、音频素材的单元测试
```

`tools/` 里还有无头试玩工具（需要 Playwright 与 Chromium）：

```bash
node tools/bot-heist.mjs all --skill=good   # 机器人跑六家金库
node tools/bot-escape.mjs                   # 机器人跑撤离路线
```

## 发布

GitHub Pages 直接托管仓库根目录的 `docs/`（每个游戏一个子目录）。改完代码后重新生成并提交，推送后一两分钟生效：

```bash
npm run build:pages   # 产出 ../docs/vault-rush/index.html
```
