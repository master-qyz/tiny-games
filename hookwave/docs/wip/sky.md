# 天空与天气（src/render/sky/*、dev/sky.*）
状态：进行中，工作树可编译。

**做完**
- 天色 = 物理散射 × 倍率表（`palette.ts` 结点与时段、`palette.table.ts` 由 `npx tsx dev/sky.cal.ts --write` 反解生成）。九海正午天顶天边 ΔE ≤5.4。目标色改 `dev/sky.cal.ts` 的 AIM 再重跑；final.ts 曲线或曝光一改也重跑。
- 太阳高度按 ART §3 压低（sunny 62°、stacks 38°、ember 24°、rustwater 14°、aurora 18°），只在天空里压，`env.sunDir` 不变；要主光方向一律读 `U.uSunDir`。
- `final.adapt` 由天空写：正午 1.0、低日角 1.15、风暴 1.25、夜 2.3~2.4、hush 1.6。夜里月光降到正午 7%，所以自发光与灯在夜里被多抬约 2.4 倍，按这个标尺调强度。
- 积云重写（平底、菜花顶、银边）、天边五座塔云、云影写入 `U.uCloudSh / uCloudShMap`（引擎或自写材质用 `cloudShade(wp)`）。
- 闪电一次只亮一下，走 `final.askFlash()`；云里片闪只亮一小团。彩虹、火山灰云带已接进天穹。

**看过图**：九海 HERO 合景（mid）一轮，全部可用；`python3 tools/look.py` 除 voltage 彩度差一点外过线，已再调。
**正在做**：雨 / 雾 / 雪 / 灰 / 夜的合景校色，high、low、ipad 各一张。
**守门**：`npx vitest run tests/sky.test.ts`（天顶天边 ΔE、昼夜连续、灰卡锚点）。final.ts 曲线一改这里先红，重跑 `npx tsx dev/sky.cal.ts --write`。
