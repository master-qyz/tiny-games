# 主循环接线（src/game、src/main.ts）
随改随更新。
## 进度
- 05:21 开工：通读了 src/game 全部与各接口文档。
- 正在做：声画跟拍、闪光、切镜头、画质档映射。
- 已接：`feel.ts`（顿帧、慢动作、推镜）与 `tutor.ts`（控件教到才出现、停在判定点等人、头两次不扣弦）进 `angling.ts`；pts 的 head / parts / spot；镜头不钻山不钻礁（`camera.ts guard`）；uBeat、闪光设置、系统态卡（失去画面 / 别的标签页 / 存不进）、loading、sea、unlock、涂装与外观。
- 下一步：真跑 `tools/play.mjs open`，看图；再做外观选择、夜市音乐、港口机位、测试。
- 05:40 又接：参赛证（`look.ts`，外观存旗标 look_skin / look_hair / look_tint；开场后自动弹，之后在 Backbeat 港的 Tour pass 改）、夜市音乐、失焦与手柄掉线自动暂停、开场天色停在晚霞、开场不弹材料与等级、吞舟侧身横过画面、标题船让开播放圆环、`tests/loop.test.ts`（13 条）。
- 剧本：`tools/scripts/loop.mjs`（开场→参赛证→出海→搏一条→靠港→换海→Headliner）、`ports.mjs`（九海每座港口昼夜机位）。看图拼板 `.shots/loop/sheet.py`。
- 下一步：跑 loop、ports、voyage，看图调机位；九海搏鱼镜头检查；全量测试。
- 05:55 又接：`deck.ts`（自己的棚顶挡住人时镜头抬过去）、无声设备的呼吸脉动、旗舰显卡自动档可爬到 ultra、cine 闪光走限流、名鱼记号改按宽缩放。剧本：`robust`（失焦/坏存档/写满/别的标签页/丢上下文）、`finds`（瓶、箱、夜市）、`ships`（六条船三个方向的机位）。
- 在跑：`.shots/loop-run1.log`（loop voyage ports）、`.shots/loop-run2.log`（robust finds ships tour）。
## 接力（第二位）
- 09:16 deck.swing 的搜索范围放宽到 ±64°：伞沿比头还宽时原来的 ±46° 绕不出去（伞测试转绿）。progress「连钓」一条现在就是绿的。
- 在跑：`.shots/loop/run-a.log`（loop robust finds）。
- 09:21 `loop` 剧本整条跑通（零控制台错误，全部 expect 过）。看图后改了：开场电台三句不再拖到咬口之后（`story.sub` 加 now / tail）、那条大鱼 24→32 米、教学条亮着时不再叠老师的字幕、Headliner 名牌下手法盘让位、流派增益条（f-buffs）在第二次布局后跑到屏幕顶上的毛病（带记忆的 sty 被 place 清掉）。
- 请求里归界面的小事已做：iconBtn 与右上圆钮的 data-f 用 id；换海大字在港口不出现、航行时左上一叠先让开；起鱼小卡在时字幕带让到另一边；Loadout 页签旁加 Tour pass 相机钮（海上也能改样子，`game.ts mirror`）。
- 下一步：看 robust / finds / ports / ships / voyage 的图，调机位，全量测试。
- 09:29 看过图并跑通：loop、robust、ports（九海 16 港昼夜）、ships（六船三向，还差全 0）。全量 vitest 886 过 / 1 跳过。又改：归岛镜头左偏露出舞台；系统卡大字按屏高收（短屏原来顶出去）；港口人物身份两行不再被切；剪线时收走教学条；暂停时藏字幕带。
- 在跑：run-b（voyage）、run-c（finds、loop:skip=1、open）。
- 09:42 finds（雾天的夜市船、对话、货摊、换曲子）、新加的 sandbox 剧本（存储一碰就抛错也能开场、存内存、有提示）都跑通。又改：起鱼大卡三颗钮时熟练度不再钻到按钮底下。integration.md 里「按中文认字」两条复查过，打勾。
- 在排队：run-e（海上改样子、小卡与字幕带）、run-f（finds sail giant named）。之后：touch 两台机器、最后一次全量测试。
- 10:01 sail / giant / named 跑通。看图发现终章第一段（Atlas，站在归岛灯塔外廊）镜头卡在灯室墙里：灯塔重做后高了、粗了，主循环还按旧尺寸摆人。改为向造塔的那一份问（`landmark.ts lightGallery`，新加；`landmark-big.ts towerH`），人站到灯室与栏杆当中，`render/giants/atlas.ts` 的 rail 按 `d.sk` 退开。待看图。
- `tools/play.mjs`：页面只是在等一个永远不来的 Promise 时，看门狗会陪着卡死并占住截图位，已修。
- 在排队：run-e（zz 临时剧本，跑完删）、run-g（giant voyage）、run-h（touch 手机）。
- 10:12 看过图：终章 Atlas 一、三段（人站在外廊，眼睛与弦都在画里）、手机横屏 15 屏（无按钮出屏）、Freestyle 新面板全程、海上改样子、起鱼小卡与字幕。离开搏鱼时顺手停掉倒数的大数字。
- 全量 vitest：888 过 / 1 跳过。
- 10:35 最后一遍从头到尾跑通，零控制台错误、全部 expect 过：开场三条 → 归岛 → 参赛证 → 出海搏一条 → 靠港 → 换海 → Headliner（loop）；Freestyle 三海 21 站打到结算再回渡口（voyage:n=70）。拼图 `.shots/loop/final.jpg`。
- 这一轮完工。没做的：真显卡上的帧率与 ultra 档、真手柄、真浏览器切后台只在脚本里模拟过。
## 请求
- 画面（天空、海）：`--q=high` 晴天上午的海与天偏白、远岛发灰，比 low 还淡（`.shots/loop/robust/05-q-high.png`）。
- 面板（Mirage 的货箱）：960×540 时第一行竿名被标题下那根弦压住一截（`.shots/loop/finds/17-market.png`）。
- 面板（Freestyle 结算）：960×540 时最底下那排 Loops 被页脚压住（`.shots/loop/final/voyage/11-over.png`）。
- 数据：Skysea 市场的掌柜（nimbus 的头衔与 SHOPS.skysea.keeper=biscuit）仍对不上。
- 已由主循环这边改掉的界面小事见「接力」。
