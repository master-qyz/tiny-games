# 搏鱼 HUD（随改随更新）
名下：src/ui/{hud-fight.*,hud-string.ts,hud-prompt.ts,hud-judge.ts,hud-skill.ts,hud-live.ts,hud-named.*,hud-demo.ts,touch.*,touch-art.ts}、dev/ui.fight.ts、dev/ui.ts 里 fight / replay 两个视图。

## 做完（编译过）
- touch：版面、控件画法、cue()（盘亮哪个控件就亮哪个）、parts()（教到才出现）、ghost()（幽灵拇指）
- 提示盘、弦、判定字、技能环 + Hype 弧、鱼头顶条、Headliner / Titan 分段弦、部位、Go Live 声呐、名鱼规矩与量表
- 回放页 dev/ui.html?view=replay（左右换段，上下换海，T 换时辰；单段 &clip=oppose|break|snap|stage|titan|…）
## 正在做
- 逐尺寸截图修样子（1180×820、1440×900、960×540、844×390，触屏 / 键鼠 / 左手 / 加长文字），九海对比度，耗时
## 给同事的接口
- 主循环：`ui.fight(s, ev, pts, dt)` 的 pts 可以多给 `head`（鱼头顶屏幕坐标）、`parts`（键同 giant.parts）、`spot`（换钓位光点）。不给就估 / 不画。
- 新手引导：`ui.fightStart({ parts: ['stick','line'] })` 或中途 `ui.hudParts([...])` 只露出教到的控件，`null` 全开；`ui.ghost('stick','left')` 在真控件上演示，返回值是收走它的函数。
- 技能数据：没有 icon 字段，图标按 id 写在 hud-skill.ts 的 ART；想换图就给 ActiveSkill 填 icon。
