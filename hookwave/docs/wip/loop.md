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
## 请求
- 界面：Loadout 面板里放一个「Tour pass」钮，点了 `ui.open('look')`（ART §主角要求随时能改；面板已注册，名字还没进 PanelId）。
