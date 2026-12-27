# 构筑与肉鸽（data/schools/*、songs、bonds、gear、baits、shipmods、boons，sim/build，sim/expedition）
随改随更新。

**做完**：全部文件的英文重写，`tools/cjk.ts` 为 0；build / build.fuzz / build.hooks / expedition 四个测试文件改过并通过。
**在做**：无，已交。通读过一遍；全部名字查过重（技能、变招、装备、特质、饵、Riff、Mashup、Gold Record、Sample、鱼、奇遇），`npx tsx .shots/dup.ts` 可复查。

## 新词（别人的文件会用到）
- 天涯远航里的钱（潮钱）= **tickets**，词条 `Tickets`；天涯令 = **Stamps**；晦气 = **Jinx**；精英 = **Diva**；杂货 = Supplies；钓点 = Fishing spot；修整 = rest stop；第一二三重 = `Set 1/2/3`；尽头 = The End；精进 = Level up；重掷 = reroll；开一份三选一 = a Loop pick。
- `src/data/home.ts`、`src/sim/progress/core.ts`、`src/ui/panels/expedition*.ts` 里还有「天涯令 / 潮钱」，改的时候照上面。

## 给界面同事
- 说明文字里有占位图标 `{reel} {give} {lean} {strike} {off} {line} {guard} {stam} {hype}`，一律过 `rich()`。技能、Loop、Gold Record 的 gain / cost、Jinx、Supplies、竿、Encore 的说明都有；事件的 note 没有。
- 入门（core）的说明按 `\n` 分行，一行一件事：用 `white-space: pre-line` 或自己切。变招名只在 `forms` 里，说明里不再重复。Riff 说明末尾自带指法图标。
- `STAT_INFO[k].group` 现为 `'Power' | 'Safety' | 'Control' | 'Luck'`（soul.ts 的 TEMPER 排序表要跟着换）。显示时包 `t()`。
- `TokenGood.group` 现为 `'rod' | 'record' | 'sample'`（expedition.ts 按它分栏）。
- `RunState.event.bad: boolean[]` 与 `got` 对齐，坏事为 true，不用再拿正则认「失去 / 沾上」。
- `MOD_INFO[k].ch`、`BoonView.ch`、`Relic.ch`、`EventDef.ch` 现为一到两个大写字母（`abbr(name)`），不是大字；有图标就用图标。
- 主场 `GIANT_ZONE`（src/sim/expedition/foes.ts）：天物 id → 钓点 id。`src/game/voyage.ts` 46 行可以直接用它。

## 给多语言同事
- `tools/textrules.ts` 的 limitOf 把 events 里选项的结果文字按 60 字查；它和 encounters 的结果一样是正文，应当按 160（把 `top === 'events'` 并进 encounters 那一行）。现在 text.test 会因此报 events。
