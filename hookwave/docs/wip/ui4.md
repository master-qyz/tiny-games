# 界面实测（第四轮，src/ui/*）
随改随更新。
- 剧本 `tools/scripts/ui4.mjs`（量具在 ui4-kit.mjs，流程断言在 ui4-act.mjs）：`--do=audit` 量每屏的出界、截字、热区、小字、相压、方向键走不到；`--do=act` 用鼠标、手指、键盘、手柄各按一遍，按完看存档变没变。`--set=font:2;calm:1;lefty:1`、`--lang=xx` 看大字号、减少动态、左手、长文字。
## 已改
- 小屏 Styles 分两页（整排推子 → 一个流派）；Riffs 右半是一卷谱；Market 的饵与杂货右栏写「谁吃它」「能盖什么」；第一次靠港的「可以盖了」并成一条；`PanelId` 补 soundcheck / lang / pads；招式卡的深度跟单位走。
- 海图标注：字与图钉一起避让，四个方位里挑不压的；港口和正在做的事一定写名字。Freestyle 结算在矮屏把牌收成一条横带。Workshop 说明太长时从上往下排，不顶到标题。Quests 页脚只占右栏。手机 Gigs 正文多三四行。夜里的家：窗、灯串、路灯、篝火、水上倒影。
- 全部 44px 的热区改 48px。
- 实测抓到、已修：手机上第二次打开海图是一张空图；手机 Freestyle 的船票选不了竿（column-reverse 滚不到）；底栏变高变矮后 `--pb` 不更新，铺满屏的面板被页脚压住；手机工坊没有去调音的入口；整屏大卡压着页脚时方向键走不到页脚的钮；贴存档的框里键盘出不来；暂停和设置后面透出整层港口的字；图钉的热区盖住底下的港口。
## 接口
- `PanelView.back?(): boolean`：返回键 / Esc / B 先问它；返回 true 表示面板自己退了一层，不关。
- `sim/named/call.ts` 的 `setDepthText(f)`：界面把当前单位的写法交给它，测试环境不设就是米。
## 给译者
- 新增：`Ready to build at home: {0}`、`{0} to {1} deep`、`No deeper than {0}`、`One press, or hold 0.9 s`、`One big lean`、`Every strike`、`Half a second`、`Hear it|~riff`、`Play the notes in order and the Riff goes off. The same one twice in a row gets tired: give it 8 seconds.`、`Who bites on it here`、`Nobody bites on it here`、`What it builds`。
- 去掉：`{0} to {1} m deep`、`No deeper than {0} m`、Riffs 页原来的两段说明。
## 给海天/渲染同事
- `engine.setQuality` 若在 `render()` 进行到一半时被调用（手柄的键就是在 `ui.tick` 里读的，而 `ui.tick` 挂在 render 的 pre 里），`q.taa` 已变而 `o[0]` 还没分配，`blit(h, undefined)` 会抛 `Invalid value used as weak map key`。界面这边已改成等一帧走完再通知；引擎里若能把换档也推迟到下一帧开头更稳。
## 给巨物同事
- `src/ui/part-names.ts` 里 `t(ITEMS[…])` 抽不出来，`tests/text.test.ts` 的「t() 里都是抽得出来的字面量」因此不过；请按 NAME 那样写成字面量，或用 i18n 的表格取法。
## 主控转来（12:15，前十分钟同事的请求）
- `ui/panels/school-pick.ts`：CHANGE ANYTIME 从底栏挪到三张大卡各自的卡角小签（UI.md §4）。
- iPad 上字幕的电波牌紧贴 Go Live 右缘；手机搏鱼时电波牌刚去掉，844×390 鬼头刀那段看一眼。
- 归岛第一刻有四条提示与对话叠在一起：排队，一次只出一条。
- 12:25 三条都改了：CHANGE ANYTIME 成了每张卡右上角的小签；iPad 的字幕起点从 302 挪到 336（离 Go Live 四十来点）；右上角的提示改成排队——有人说话时不出声，说完一条一条来，面板里的回话照旧当场弹（`Notices.room(talk, panel)`）。手机与 iPad 各排了一趟 first10 来看图。

## 第二程（14:13 接手）
- 改了：960×540 港口的去处只写名字、排三行，不再压到人头上；中文下的小字一律 12px 兜底；手机单流派五行旋钮每行够 48；右上角提示又收了两处——刚贴出来就有人开口的收回队首，面板刚打开那 0.35 秒里到的等面板合上再出（`Notices.room/flow`）；面板里滑出浮层时方向键只在浮层里走（`Nav.list`）；手机搏鱼的字幕抬到弦韧数字上方，提示盘跟着让（`layout().cap`），鬼头刀那段动作词不再压字；中日韩放开合成加粗（只有一档粗细的系统字体标题不再发虚）。
- 剧本：`搏鱼 继续后数三拍` 是剧本自己写错了字段（state.t 写成 state.time），游戏没毛病；弹出层只量弹出层、海图图钉放宽到 28、粗边框当裁剪边。新增 `--do=hud`（ui4-hud.mjs：对话、航行、抛竿、搏鱼、字幕、起鱼卡、断线卡）与 `--plan=`（一次载入排几趟）。机器忙时加 `--hang=240`，默认 60 秒会把正在编译着色器的页面当卡死。
- 量出来的真毛病（`--do=hud` 头一次量面板以外的屏）：**触屏抛竿屏上「返回／收回」、换饵、深度水柱，和航行时第二颗提示钮（岸边的 Cast 之类），都被铺满全屏的触屏层盖着，手指点不到**。已提到触屏层之上（hud-cast.css、hud-sail.css 末尾），`act` 的 harbor 流程末尾补了一段挨个点一遍。
- 长译文（xx）抓到、已改：手机家里的牌子折两行不压隔壁；鱼市货架的名字最多两行；How to play 的说明最多三行，手法格不再钻到底栏下；参赛证的返回钮不许被标题挤扁；手机起鱼卡的数目放不下时折成两行，不再缩到 7px；对话选项手机上 46 → 48；港口出海钮压在弦上面；比大小的名字按真宽度错开，水面跟着那条线走。
- 起鱼卡、断线卡开着时右上角的提示一样排队等（`Notices.room`）。
- 剧本补：没到位先等 1.2 秒再说找不到（机器忙时进场动画停在透明的第一帧）；排队让位时整页藏起来，不白烧处理器。
