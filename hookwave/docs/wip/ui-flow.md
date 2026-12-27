# 航行与流程界面（hud-sail / hud-cast / hud-harbor / hud-land / title / named-card / dom-settings / 启动页）
随改随更新。

## 做完一版（编译过）
- 航行 HUD、右上角、抛竿 HUD、港口（人站在弦上）、起鱼小卡 / 球星卡、断线、标题与存档磁带、语言选择。看过图，按图改中。
- 设置全部项（`dom-settings.ts`）、键位重设（`keymap.ts`）、触屏布局编辑（`touch-edit.ts`）、暂停、对拍；见面卡与通行证（`pass.ts` + `named-card.ts`）；启动页（index.html 的样式与字标）；系统态卡（`system.ts`）。还没看图。

## 正在做
- 四种尺寸逐张看图修；然后复核 toast（片名、海域名牌、倒数、载入）与 dialog（奇遇卡）。

## 给同事
- Go Live 声呐由搏鱼同事的 `hud-live.ts` 做，我不再做 sonar.*。
- 键帽请用 `keymap.ts` 的 `keyName('reel' | 'strike' | …)`，玩家会改键；别写死 'W' 'Space'。
- 触屏布局：index.ts 的 place() 里 `applyPads(layout(…), view, settings)`，改 Layout 的字段名请告诉我（用到 stick wheel strike bait throttle act skills hype）。
- Legends 墙：`pass(ui, namedFish, {known, stamp, bare})` 出一张通行证，外层 font-size 定大小（卡宽 26em）。`rubbing.ts` 只剩垫片，panels/named.ts 改完即可删。
- 系统态：`ui.system('lost' | 'stale' | 'full')`；game.ts 里手写样式的「画面被系统收走」和两处存档 toast 可以换成它。
- 面板 id 新增：`lang`（选语言）、`pads`（触屏布局）。断线卡的 Practice this 会找 `soundcheck` 面板并传手法名，没注册就开 `help`。
- index.html：`<title>`、描述、`<html lang>`、载入时那句话、旧浏览器那句话还是旧文字，归多语言同事；我只换了样式、字标、图标，加了一颗 Reload。
