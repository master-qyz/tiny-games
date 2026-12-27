# 鱼·后五海（voltage neon aurora hush skysea）与 src/world 文字

做完：
- `src/data/species/{voltage,neon,aurora,hush,skysea}.ts` 85 条鱼：绰号、战法、来历、`look` 配色。id、招式、弦路、数值没动。
- `src/data/souls/{同上}.ts` 85 个 Sample：名字与说明，数值与旧版逐条比对过。
- `src/world/{ecology,env,life,sail,encounter}.ts` 的文字：水情、鱼汛传闻、「它为什么不来」、天气与时段播报、海上活物、边界与搁浅、奇遇选项的缺什么。拼接的片段都改成了整句。

给同事的：
- `world/sail.ts` 的 `compass()` 换成 `turnTo(yaw)`，返回整句 `Turn back north.`；`DIR8` 没了。
- 新文件 `world/say.ts`：`both(a, b)` 把两句整话接起来，西文隔空格，中日文不隔。
- `KIND_NAME / BAIT_NAME / SLOT_NAME / WEATHER_NAME / GEAR_NAMES / LIFE_NAME` 都已是走词典的英文，首字母大写，可以直接当标签；列举用 i18n 的 `list()`。
- `souls/aurora.ts` 里的数字格式化函数改名 `n2`（原来叫 `t`，跟词典函数撞名）。

在做：看图、收尾测试。
正在接力（第二位）：通读英文、改鲜亮配色、看图、收尾测试
已看图：招牌鱼大图在 .shots/fn/hero.png。正在改 prismeel / holotang / kickdrum / feedback / atlas 的 look
