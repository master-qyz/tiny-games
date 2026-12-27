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

- 对比：晴海 1.11、voltage 1.18，写在 `src/render/sky/index.ts` 的 setLook（两海的数据文件不是本组的，等合并时可挪回 regions.ts 的 grade）。
- 潜到 3 m 以下不画陆上植被，港口隔 160 m 以上也不画（`land/index.ts`）；起因是 neon 水下 138.5 万三角，超 110 万。
- 岸边陡坡的碎浪线在潟湖里减到三分之一；榕树、阔叶树叶片改小改密。
- 验收：`q=low` 29.7 万三角、`caps=ipad` 89.3 万三角。

**没做**：细杆在 TAA 下断续（自己的文件里没找到原因，桅杆和灯架在船与建筑文件里）；残骸（parts/landmark-big.ts，港口同事的文件）没动。
**正在看**：终图 .shots/final/env/，日志 .shots/env/log7.txt、log8.txt。
