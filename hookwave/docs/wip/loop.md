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
## 请求
- 界面：Loadout 面板里放一个「Tour pass」钮，点了 `ui.open('look')`（ART §主角要求随时能改；面板已注册，名字还没进 PanelId）。
- 界面：换海大字（`sea`）在港口模式里会压在去处清单上（读档停在别海港口、远航归来时出现），港口里请收掉或挪开；航行 HUD 里它也压着任务条。
- 界面：起鱼小卡弹出时，底部字幕会被卡片右侧盖住半句（`.shots/loop/loop/28-result.png`）。
- 面板：Freestyle 面板（expedition）仍是旧中文与旧布局。
