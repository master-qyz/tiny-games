# 桌面版

一个 Electron 壳，里面放的就是网页版那一份 `index.html`，游戏代码一行没改。依赖只装在这个目录里，网页版不受影响。

## 打包

```bash
cd desktop
npm ci && node node_modules/electron/install.js   # 只要一次。机器走代理的，后一条前面加 NODE_USE_ENV_PROXY=1
npm run pack          # Linux + Windows，放在 out/（不进版本库）。加 -- --zip 顺便压成一个文件
npm run smoke         # 真的打开、存、读、关一遍打好的 Linux 包，约 40 秒，用临时目录，不碰真存档
npm run smoke -- --ending   # 拿第七章的存档从第三幕开到家、看完回家、关掉，再只拷存档文件到另一个目录打开。约两分钟
npm test              # 存档、窗口、字体、打包脚本的测试，不开 Electron
```

改壳的时候：`npm run app` 拼一次 `app/`，之后 `npm start` 打开、`node smoke.cjs --dev` 检查。

每次打包都会重新构建游戏、重新扫一遍里面用到的字，所以改了游戏直接 `npm run pack` 就行。版本号取上一级 `package.json`。

## 各个文件

| 文件 | 干什么 |
|---|---|
| `main.cjs` | 开窗口、全屏、拦外网、接页面的话 |
| `preload.cjs` | 页面能碰到的口子：`globalThis.desktop`，游戏里只有 `src/core/platform.js` 认它 |
| `save.cjs` | 存档写成文件，坏了退回上一份（纯函数） |
| `win.cjs` | 窗口开多大、放哪（纯函数） |
| `pack.mjs` `fonts.mjs` `icon.mjs` | 打包、裁字体、画图标（网页主屏幕用的三张也是 `icon.mjs` 画的） |
| `smoke.cjs` | 冒烟 |
| `steam/shots.mjs` | 商店图：开着真游戏拍，中英各一套；`node steam/shots.mjs list` 看有哪些 |
| `steam/feats.mjs` | 印出成就清单（API 名、中英名字和说明、哪几条藏着），照着填后台 |
| `steam/upload.mjs` | 查一遍包、填好上传单、印出要自己敲的命令。不登录、不上传 |
| `licenses/` | 字体和 three.js 的许可证，跟着包走，不能删 |

## 存档在哪

| 系统 | 目录 |
|---|---|
| Windows | `%APPDATA%\FlatBrokeBandits\` |
| Linux、Steam Deck | `~/.local/share/FlatBrokeBandits/`（设了 `XDG_DATA_HOME` 就听它的） |
| 苹果 | `~/Library/Application Support/FlatBrokeBandits/` |

- 改名以前自己打的测试包，存档在旧目录 `VaultRush` 里，新包不会去读：没发给过别人，所以没写搬家的代码。要接着玩，把里面的 `saves/` 整个拷进新目录。
- `saves/vault-rush-save-v3.json` 是存档，`.bak`、`.bak2` 是上一份和再上一份；读不出来的改名成 `.broken-时间` 留着。云存档只收 `saves/*.json`。
- `prefs.json` 音量画质语言，`window.json` 窗口位置，`browser/` 浏览器缓存：都跟着机器走，不要上云。
- `crash.log` 出过什么事。玩家说“进度回退了”，先看这里有没有 `save … bak`。

## 苹果版：要在苹果电脑上打

签名和公证用的是苹果自己的工具，在 Linux、Windows 上打出来的包，苹果电脑会拒绝打开，所以 `--only=mac` 在别处直接不让跑。配置都写好了，到苹果电脑上：

1. 装 Xcode 命令行工具：`xcode-select --install`；装 Node 22。
2. 照上面装依赖，然后 `npm run pack:mac`。出来的是 Intel 和苹果芯片通用的一个 `FlatBrokeBandits.app`。
3. 不设别的，签的是临时签名，只能在这台机器上打开，自己试玩够用。
4. 要发给别人：先有苹果开发者账号，把 “Developer ID Application” 证书装进钥匙串，再设四个环境变量重打：
   `VR_MAC_ID`（证书全名）、`APPLE_ID`（账号邮箱）、`APPLE_PASSWORD`（在苹果账号页面生成的 App 专用密码，不是登录密码）、`APPLE_TEAM`（团队编号）。脚本会签名并送去公证。
   密码只放环境变量，别写进文件。

这一步还没有在真的苹果电脑上跑过。

## Steam

- Linux / Deck 的启动项填 `linux-launch.sh`，Windows 填 `FlatBrokeBandits.exe`。传的是 `out/` 里的整个文件夹，不用压缩。
- Deck 上默认全屏、大字号、手柄图标（靠 Steam 设的 `SteamDeck=1` 认出来）。
- Steam Input 的默认模板选标准手柄，保留两根摇杆和两只模拟扳机。用键鼠映射会让提示切回键盘。Deck 上 A 确定、B 返回、L1 和 R1 翻页、菜单键暂停。搬钱时 L2 跑，A 动作，按住 R2 用右摇杆瞄准，松开抛出，Y 用道具。开车时 L2 刹车、R2 氮气。外接手柄图标跟着系统报告的设备走。
- 验收在工程根目录跑 `node tools/bot-pad.mjs --only=line,street,switch --pad=deck`。去掉 `--only` 可分段走到结局，加 `--lang=en` 查英文。上机还要核对 Steam Input 报给游戏的设备名、马达和桌面存档文件框。
- 接成就：只改 `preload.cjs` 里的 `steam: null`，给一个带 `achieve(id)` 的对象。游戏那头已经接好：打完一单、换一章、开机时各报一次（开机把以前记下的全部再报一遍，所以晚接上、换机器都补得齐），`id` 就是 `src/game/feats.js` 里的那个。
- 上架前把 `pack.mjs` 里的 `MAKER` 换成发行人的真名，它写在 exe 的属性和版权里。
