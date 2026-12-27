# 鱼·后五海（voltage neon aurora hush skysea）与 src/world 文字

做完：
- `src/data/species/{voltage,neon,aurora,hush,skysea}.ts` 85 条鱼：绰号、战法、来历、`look` 配色。id、招式、弦路、数值没动。
- `src/data/souls/{同上}.ts` 85 个 Sample：名字与说明，数值与旧版逐条比对过。
- `src/world/{ecology,env,life,sail,encounter}.ts` 的文字：水情、鱼汛传闻、「它为什么不来」、天气与时段播报、海上活物、边界与搁浅、奇遇选项的缺什么。拼接的片段都改成了整句。
- 第二位接力：通读 85 条文字与 85 个 Sample；低阶鱼漏写的第二招补进打法（wavecutter、flashlightfish、hatchetfish、icefish）；重调 prismeel（彩虹渐变 + 绿光线）、holotang、kickdrum（去骨甲、蓝底）、cowbell（黄铜色）、pixelfish（粉底青色马赛克）、atlas（去掉翅膀和苔：翅膀留给第 9 章）、crescendo（改成鲸的身子，看得出就是 Atlas）。
- `species-rustwater.test` 的 `done()` 已去掉，71+85 条全按新规查。

给同事的：
- `world/sail.ts` 的 `compass()` 换成 `turnTo(yaw)`，返回整句 `Turn back north.`；`DIR8` 没了。
- 新文件 `world/say.ts`：`both(a, b)` 把两句整话接起来，西文隔空格，中日文不隔。
- `KIND_NAME / BAIT_NAME / SLOT_NAME / WEATHER_NAME / GEAR_NAMES / LIFE_NAME` 都已是走词典的英文，首字母大写，可以直接当标签；列举用 i18n 的 `list()`。
- `souls/aurora.ts` 里的数字格式化函数改名 `n2`（原来叫 `t`，跟词典函数撞名）。
- 做鱼模型的同事：后五海用新花纹的鱼：`npx tsx .shots/fn/dump.ts <海> look` 一行一条。水母、海怪这类 `waveform / eq` 都配了 `glow.kind: 'pattern'`，花纹本身要亮。

看过图：85 条总表 `.shots/fn/all.png`，招牌六条 `.shots/fn/last.png`。

还差（要别人配合）：
- `src/render/fish/bake.ts` 的 `uFl.z` 给体长 15 米以上的非鲸类自动长绿苔，Feedback 的头和背因此发绿，跟 Hush「黑、银、一点红」冲突。请改成只认 `extras` 里的 `moss`。
- 英文又改了七句，译者开工前先跑一次 `npx tsx tools/i18n.ts`。

在做：无，已交。
