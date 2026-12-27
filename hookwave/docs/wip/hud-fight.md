# 搏鱼 HUD（随改随更新）
名下：src/ui/{hud-fight.*,hud-string.ts,hud-prompt.ts,hud-judge.ts,hud-skill.ts,hud-live.ts,hud-named.*,hud-demo.ts,touch.*,touch-art.ts}、dev/ui.fight.ts、dev/ui.ts 里 fight / replay 两个视图、tests/ui-fight.test.ts。

## 做完（编译过、看过图）
- touch：版面、控件画法、cue()（盘亮哪个控件就亮哪个）、parts()（教到才出现）、ghost()（幽灵拇指）
- 提示盘、弦、判定字、技能环 + Hype 弧、鱼头顶条、Headliner / Titan 分段弦、部位、Go Live 声呐、名鱼规矩与量表
- 回放页 dev/ui.html?view=replay（左右换段，上下换海，T 换时辰；单段 &clip=oppose|break|snap|stage|titan|legend|coach|…）
## 第二轮（接力后，看过图）
- 十六手法来势 / 解法 / 将尽三格全部过目；真游戏里 844×390 触屏、1180×820 触屏各打过一条
- 两手并用的招（Lift、Pump 下半拍、Steer 对准后）：倾到位就换成轮柄形的框写 REEL，框边留一枚竿向箭头；词和框不再打架
- 手机：教学条与名鱼规矩横在屏幕顶边一条，名鱼的几样数竖排在左上角，不再盖住鱼、不再把盘子顶出屏幕
- 同一手法连错两次，下一次来时 HUD 自己请幽灵拇指在真控件上代演，做对就让开（顿：先悬着，到点才按）
- PERFECT 有一圈小爆；和 BREAK 同一下时只留 BREAK；低 Line 与重伤的红框改成两侧、四角渐染；打完控件立刻退场；增益只留最快要没的三个
- tests/ui-fight.test.ts：七种触屏尺寸 × 左右手，控件不相叠、够大、在屏内，盘子不压控件
- 九海 × 三时辰对比度全部 ≥4.5（__contrast()）；耗时：脚本 0.26 ms、样式与布局 ≤0.55 ms 一帧（无头浏览器，1180×820）
## 正在做
- 重拍 .shots/final/ui/hud-*.png
## 给同事的接口
- 主循环：`ui.fight(s, ev, pts, dt)` 的 pts 可以多给 `head`（鱼头顶屏幕坐标）、`parts`（键同 giant.parts）、`spot`（换钓位光点）。不给就估 / 不画。
- 新手引导：`ui.fightStart({ parts: ['stick','line'] })` 或中途 `ui.hudParts([...])` 只露出教到的控件，`null` 全开；`ui.ghost('stick','left')` 在真控件上演示，返回值是收走它的函数。src/game 里还没有人调用这两个接口。
- 技能数据：没有 icon 字段，图标按 id 写在 hud-skill.ts 的 ART；想换图就给 ActiveSkill 填 icon。
