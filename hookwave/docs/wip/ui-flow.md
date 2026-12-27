# 航行与流程界面（hud-sail / hud-cast / hud-harbor / hud-land / title / named-card / dom-settings / 启动页）
随改随更新。

## 做完了（编译过，1180、960、844 三种尺寸与伪语言都看过图，按图改过）
- 航行 HUD、右上角、抛竿 HUD、港口（人站在弦上；手机上去处是页头下一横排圆钮）、起鱼小卡 / 球星卡 / 套娃、断线、标题与存档磁带、语言选择。
- 设置五页、键位重设（`keymap.ts`）、触屏布局编辑（`touch-edit.ts`）、暂停、对拍；见面卡与通行证（`pass.ts` + `named-card.ts`）；启动页（index.html 的样式与字标）；系统态卡（`system.ts`）。

## 第三棒（04:20 接手）
- 做了：角上按钮的键帽跟着改键走、鼠标下也全显示；港口右上不再重复 Loadout / Tour map；说不上话的人改成压暗（不再半透明）；球星卡采样说明只取整句（`lead.ts`）不再省略号；手机连钓牌不再压在鱼上；首次启动只剩语言钮；不支持全屏的浏览器不列那一项；罗盘取标记搬到 `marks.ts`；`tests/ui-flow.test.ts`（改键、取整句、罗盘）。
- 又做了：真游戏里 1440×900、844×390 各走一遍（标题有存档 / 航行 / 起鱼卡 / 断线 / 港口），图在 `.shots/fl3/h-*.png`；港口人多时自动站紧、只写名字；960 宽的罗盘让宽；断线卡文字改讲「最伤你的那一招」，中间一块量着放、译文再长也不压按钮；球星卡说明按按钮宽度让位；鱼像不再被撑破（`.fishpic` 是 grid，百分高的图会把格子撑大，别处若见到鱼被切掉也是这个原因）；存档叫海域名时不再念两遍。
- 正在做：用新船新人的底图重拍 `.shots/final/ui/flow-*.png`。

## 给同事
- Go Live 声呐由搏鱼同事的 `hud-live.ts` 做，我没有做 sonar.*。
- 键帽请用 `keymap.ts` 的 `keyName('reel' | 'strike' | …)`，玩家会改键；别写死 'W' 'Space'。
- 触屏布局：index.ts 的 place() 里 `applyPads(layout(…), view, settings)`，改 Layout 的字段名请告诉我（用到 stick wheel strike bait throttle act skills hype）。
- Legends 墙：`pass(ui, namedFish, {known, stamp, bare})` 出一张通行证，外层 font-size 定大小（卡宽 26em）。`rubbing.ts` 只剩垫片，panels/named.ts 改完即可删。
- 系统态：`ui.system('lost' | 'stale' | 'full')`；game.ts 里手写样式的「画面被系统收走」和两处存档 toast 可以换成它。
- 面板 id 新增：`lang`（选语言）、`pads`（触屏布局）。断线卡的 Practice this 会找 `soundcheck` 面板并传手法名，没注册就开 `help`。
- 大字撑满：`fitName(元素, 字, 宽, 最大字号)`（hud-land.ts）；幽灵拇指小演示：`ghost(tech, need)`；鱼与人、船、灯塔比大小：`scaleArt(sp, len)`。
- 类名：标题的主按钮保留 `.t-it`，tools/play.mjs 靠它进游戏；起鱼卡是 `.sc` `.qc`，断线 `.ls`，见面卡 `.nc`（tools/scripts/named.mjs 还在找旧的 `.ncard, .lossc`）。
