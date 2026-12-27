# 环境定稿（天空 / 海 / 地形植被）
状态：进行中，工作树可编译。

**已落地**
- `world/terrain-karst.ts`：距离场雕形 + surface nets。`Mono.form = 'karst'`（kind arch：海蚀拱，悬挑、海蚀槽、飞拱、旁边一枚石柱）与 `'horn'`（kind spire：双尖峰，中间有透天石窗）。热带岛与家岛用石灰岩（岩性号 5，奶白 + 橘锈），火山 / 锈海仍用旧拱。
- 礁坪外有露出水面的白沙洲（`terrain.ts` lagoon），渡口正面 ±0.55 弧度不放。
- 椰林改成斜伸向海的一排 + 高低成片（`clump`），新增 palmLean / palmYoung。
- 潟湖：`tune.ts` 的 `lagoon`，离岸百米内收浪、压反光、礁坪上不起浪线（只有 sunny 开）。
- 港口同事两条：云瀑避开渡口 ±0.7 弧度；地标清场半径乘 `stand().k`，上限 45 米。

- 冰拱也走 karst 骨架，换成崩解面（`cls: 1`）。
- 天空：rustwater 黄昏改青绿 → 金（原来是紫粉）；sunny 黄昏由一片死红改成蓝 → 蜜桃 → 橙金；晴海对比 1.13。改 `dev/sky.cal.ts` 的 AIM 后重跑过标定。
- 海：aurora 细浪减到 0.35（`tune.ts` 的 `fine`）；金藻成整片毯子、有厚度；hush 岸线荧光（`uKind.w`）。
- hush：树与地面加冷银轮廓光（`uRimH`，只此一海），合景 HERO 带 home_beacon:5，灯塔光束可见。
- 沙滩反照率提到 0.86,0.79,0.67，湿沙带收窄。

**正在看**：夜 / 雨 / 雾抽查一轮（.shots/env/），之后 low / ipad / 灰卡、出终图到 .shots/final/env/。
