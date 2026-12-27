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
## 给巨物同事
- `src/ui/part-names.ts` 里 `t(ITEMS[…])` 抽不出来，`tests/text.test.ts` 的「t() 里都是抽得出来的字面量」因此不过；请按 NAME 那样写成字面量，或用 i18n 的表格取法。
