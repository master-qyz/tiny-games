# 天空与天气（src/render/sky/*、dev/sky.*）
状态：进行中，工作树可编译。

**做完**
- 天色 = 物理散射 × 倍率表（`palette.ts` 结点与时段、`palette.table.ts` 由 `npx tsx dev/sky.cal.ts --write` 反解生成）。九海正午天顶天边 ΔE ≤5.4。目标色改 `dev/sky.cal.ts` 的 AIM 再重跑；final.ts 曲线或曝光一改也重跑。
- 太阳高度按 ART §3 压低（sunny 62°、stacks 38°、ember 24°、rustwater 14°、aurora 18°），只在天空里压，`env.sunDir` 不变；要主光方向一律读 `U.uSunDir`。
- `final.adapt` 由天空写：正午 1.0、低日角 1.15、风暴 1.25、夜 2.3~2.4、hush 1.6。夜里月光降到正午 7%，所以自发光与灯在夜里被多抬约 2.4 倍，按这个标尺调强度。
- 积云重写（平底、菜花顶、银边）、天边五座塔云、云影写入 `U.uCloudSh / uCloudShMap`（引擎或自写材质用 `cloudShade(wp)`）。
- 闪电一次只亮一下，走 `final.askFlash()`；云里片闪只亮一小团。彩虹、火山灰云带已接进天穹。

**照明用天光已校**（回引擎同事 00:20 的请求）：环境贴图的粗糙级现在按实测归一，`scene.environmentIntensity` 就是环境光亮度本身。sunny 正午影灰 82,100,131 → 55,70,93，云多云少只差 2 级。镜面级没动，船漆与金属的反光和原来一样。**之前靠环境光撑亮的材质会变暗**，请按新光重看一眼，不要在材质里补亮。
**读数**：`dev/sky.html?card=1` 打印灰卡；`&envi=0.5` 缩放环境贴图，分得清亮度是天给的还是别处来的。
**阴天**：风暴、雨的环境光比晴天高五六成（直射光没了，云底就是灯）。
**看过图**：九海 HERO（mid 合景）两轮、雨雾雪灰夜一轮、low / high / ipad 各一张。正在拍定稿。
**守门**：`npx vitest run tests/sky.test.ts`（天顶天边 ΔE、昼夜连续、灰卡锚点）。final.ts 曲线一改，`dev/sky.cal.ts` 会报「曲线写法变了」，改完 `dev/sky.tone.ts` 重跑 `npx tsx dev/sky.cal.ts --write`。
