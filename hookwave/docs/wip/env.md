# 环境定稿（天空 / 海 / 地形植被）
状态：进行中，工作树可编译。

**已落地**
- `world/terrain-karst.ts`：距离场雕形 + surface nets。`Mono.form = 'karst'`（kind arch：海蚀拱，悬挑、海蚀槽、飞拱、旁边一枚石柱）与 `'horn'`（kind spire：双尖峰，中间有透天石窗）。热带岛与家岛用石灰岩（岩性号 5，奶白 + 橘锈），火山 / 锈海仍用旧拱。
- 礁坪外有露出水面的白沙洲（`terrain.ts` lagoon），渡口正面 ±0.55 弧度不放。
- 椰林改成斜伸向海的一排 + 高低成片（`clump`），新增 palmLean / palmYoung。
- 潟湖：`tune.ts` 的 `lagoon`，离岸百米内收浪、压反光、礁坪上不起浪线（只有 sunny 开）。
- 港口同事两条：云瀑避开渡口 ±0.7 弧度；地标清场半径乘 `stand().k`，上限 45 米。

**正在改**：sunny 水面与主峰；下一步 rustwater → hush → aurora 水面 → 夜 / 雨 / 雾抽查。
