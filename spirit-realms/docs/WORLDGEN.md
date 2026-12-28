# 世界生成与布置说明（sim / client / 内容作者共用）

## 1. 地形接口
`createTerrain(def, seed, tier?)` → `Terrain`（shared/terrain.ts）。纯函数、确定性；同 `def+seed+tier` 在服务器与浏览器结果一致。整份要数百毫秒：`stepTerrain(def, seed, tier, ms)` 可分帧推进同一份生成（重活写成生成器，`yield` 不改变结果），联机服务器据此在后台预生成，见 `Game.warm`。
- `height(x,z)`：1m 高度网格双线性插值（O(1)，约 20ns）。虚空处返回 `< void`。
- `slope(x,z)`：坡度正切值，截断到 1（1≈45°）。**建议可攀爬上限：高度差/水平距离 ≤ 1.1**，更陡视为崖壁，角色控制器应阻止上行。
- `biome(x,z)`：`grass forest sand rock snow path water void lava swamp metal crystal`。地表染色建议＝biome + 高度 + 坡度(>0.7 用 cliff 色)。
  - 霜穹界的 `crystal` = 冻实的湖面（蓝冰，可行走）；湖心冰窟与第二座不冻湖为 `water`（鱼群在此）。其他界的 `crystal` = 晶簇地带。
  - `lava`：熔岩面**就是地形面本身**（地形在此为平面），站上去会灼伤。客户端把 lava 地表画成发光流动材质即可，无需另起水面。饕餮腹渊的 `swamp` = 胃酸池（同样伤人，画成发光黄绿）；幽冥界的 `swamp` = 冥河滩（只减速，不伤人）。
- `water`：全局水平面高度(null=无水)。`height < water-0.05` 即水中；水深 < 1 可涉水。冥河在谷底，`theme.water.glow` 为自发光强度。
- `void`：虚空线，低于它就是岛外。**八个主世界全是浮岛**（null 只剩三张秘境图）。地形网格中任一顶点 `<= void` 的格子不要绘制；在边界处向下画裙边。玩家跌出岛外下坠 1.2 秒、或先掉到 `void`，即坠入云海而死（判定在 `progress/move.ts`，处置在 `death.ts` 的 `plunge`），野兽、掉落物由 sim 收在岛缘以内。
- 浮岛的可选字段 `shores / falls / sites / isles / core` 见 1.1 节；另有 `rooms: {x,z,hx,hz,y,kind}[]`（秘境房间，供小地图）、`lavaY`。
- `solids[]`：轴对齐盒构件，`walk`=顶面可站立（默认 true），`decor`=纯装饰无碰撞。`collidersForSolids` 已统一生成碰撞体。
- `pois[]`：见第 3 节。

## 1.1 浮岛
主世界边长 832 米（`WorldDef.size`），其中央原样嵌着扩岛之前的旧图（边长 `terrain.core`：512～540）。`worldgen/isle.ts` 的步骤：`buildCore`（layout.ts，旧随机数流，一步未改）→ 定岸线 → 用同一套噪声把原野往外延伸 → 塑山挖湖切崖 → 重压越界的旧平地与旧路 → 新落点与新路 → 群系、构件 → 描岸线、找瀑布口。外圈另起随机数流 `<界>:outer:<种子>`，每界长什么样写在 `worldgen/outer.ts` 的 `OUTER`。

**不许动的东西**（老存档的房屋、田地、宝箱、采尽记录都认它；`tests/isles.test.ts` 拿 `tests/fixtures/core.json` 核对）：
- 离世界中心 185 米以内的高度（差不到 1 厘米）与群系；沧溟、天浮、太初的旧图整个保留，只有深水处的海床会被通往外岛的涉水堤垫高。185 米以外、旧图环山起坡线以内也没有变，再往外的环山整圈抹去，换成往外延伸的原野。
- `pois` 与 `solids` 的旧条目原次序、原坐标排在最前（`pois.slice(0, core.pois.length)`），新增的一律接在后面。宝箱按出现次序编号 `c0 c1…`，机关按次序占槽位 `10000+n`，所以旧编号不受影响。环山里的旧构件只改 y。
- 旧环山坡上从前也能盖房、种田、站人。`sim/reseat.ts` 在头一回载入该界时按新旧地面的高差把那里的屋舍（六米内连成一片的同升同降）、田地、床榻、玩家挪到新地面上，记 `worldState['<界>:isle']=1`，只做一次；核心里高差为零，什么也不动。随后 `systems/home/salvage.ts` 查一遍 185 米以外的屋舍（记号改成 2）：差不到 0.8 米的落稳，悬空或被埋的整件拆下，材料全额连同里头的东西记进屋主的 `PlayerSave.owed`，由行囊系统送到手里。存档里停在虚空或陡坡上的人回出生点（`reseat.ts` 的 `tenable`）。
- `WorldDef.nodes` 的种类与数量（写进存档的布置指纹）。外圈另加的东西写在 `WorldDef.outer`：`lock_*` 由地形生成放置；其他资源点由撒布的第三遍撒在新添的地面上（3.1 节）。

**扩了之后的接口**（都是纯数据，坐标为世界坐标）：
| 字段 | 内容 |
|---|---|
| `shores: Shore[]` | 每块陆地的岸线，按面积从大到小，**首项即主岛**。`pts` 是 `[x,z,y]×n` 的闭合折线，间距约 4 米（描自两米网格，与真正的断口差不到两米），y＝岸边地面高度。相邻两点的走向为 (dx,dz) 时，**朝外的法线是 (dz,−dx)**。`x,z`＝形心，`r`＝等积半径，`y`＝岸线平均高度。`hole: true` 是岛身里的虚空洞（机巧界缺的街区），法线照样朝着虚空。架在虚空上的桥面不算陆地 |
| `falls: Fall[]` | 水（`lava: true` 为熔岩）从岛缘落下的口子：`x,z` 落在岸线上，`dir` 朝外（方向 = (sin dir, cos dir)，与实体的 rot 同一约定），`w` 宽，`y` 水面高度。沧溟、太初的海一圈都是口子，切成每段十几米。没有落口的岸边一定没有水露头 |
| `sites: Site[]` | 外圈有名有姓的地貌 `{id,name,x,z,r,y,kind}`，供地图标注、撒资源。`kind`：`peak` 山 · `crater` 熄火山口 · `cliff` 断崖 · `lake` 湖 · `stones` 石林 · `grove` 林原 · `mesa`/`tombs`/`tower` 台地 · `buttes` 方山群 · `pit` 坑 · `atoll` 环礁 · `isle` 岛 |
| `isles` | 沧溟、天浮的一座座岛 `{x,z,r,y}`（粗略圆）；别的界没有这一项，用 `shores` |
| `core: Terrain` | 旧图本身。凡是要照老存档的规矩重排一遍的（资源点槽位）就在它上面排，再落到新地形上，见 `progress/nodes.ts` 的 `ancient` 与 `layout` |

画法：岛身、瀑布、云海与远处浮岛见 CLIENT.md 的“浮岛的画法”；小地图轮廓直接描 `shores`；岛缘最后 8 米地势下沉约 1.5 米，零星翘起一米来高的碎石唇口，有水处不起唇。外圈成形后磨掉孤针（`blunt`）：一格比第三高的邻格还高出 0.7 米就削平，否则石林一类的噪声会冒出一脚宽、几米高的尖刺。

**各界外圈**（岸线都有三四个岬角、两三处海湾、几道细缺口，等积半径约 390 米；可走面积是旧图的两倍以上）：
| 界 | 名胜 |
|---|---|
| 青岚 | 望云崖、青鸾岭、卧云峰、苍屏山、落霞湖（短河成瀑）、石笋林、古木林；旧河一路流到岛缘落下 |
| 熔砂 | 孤烟崖、熄焰口（缺口可走进火口）、赤脊山、方山群、烽火台地；熔岩河从两头坠下 |
| 霜穹 | 断冰崖、玉龙雪峰、寒鸦岭、悬镜湖、冰棱林、雪松原 |
| 沧溟 | 外海十二座岛（三座起山）、月环礁、成片礁盘；整片海在岛缘坠成一圈瀑布 |
| 天浮 | 十七座更大的岛往四面铺开，桥都从旧岛接出去，另有几座连桥成环 |
| 幽冥 | 望乡崖、无明山、鬼脊岭、万冢台、枯骨石林、引魂林；冥河在裂谷尽头坠下 |
| 机巧 | 街区铺到岛缘，外沿错落断裂、缺块；千机塔基、铸铜台、巨轮坑、悬轨台 |
| 太初 | 混沌海外三道旋升的环臂，五座长桥相连；天柱峰、归墟岭、开天崖、龙脉晶林、初生林 |

山都坐在岛身中段（峰顶离岸 34 米以上），彼此隔开；朝岛心的一面坡缓，峰顶削成平台并立遗迹，小径通顶。主路离岛缘 12 米以上（天浮的桥头、机巧铺满街区的街面除外）。

改外圈：在 `outer.ts` 里用 `mountain mesa bluff lake stones field` 几件现成的地貌拼，选址交给 `I.spot`，动土一律走 `I.raise`（靠近旧图、旧路、岸边会自动渐隐，不会出断坎）。改完跑 `tests/isles.test.ts`，并用 `npx tsx tests/maps.ts <输出.png> [种子] [旧版源码目录]` 画俯视图自己看一眼（给了目录就画旧版，比例尺相同）。

## 2. 构件 model（Solid.model）
未知 model 请按盒体 `2hx × (y1-y0) × 2hz` 兜底绘制，颜色取 theme.ground.cliff。`seed` 用于随机变化。长边方向即构件走向（hx>hz → 沿 x）。
| model | 说明 |
|---|---|
| `pillar` / `pillar_broken` | 完整石柱（柱础+柱头）/ 残柱（顶部参差） |
| `ruin_wall` / `ruin_block` | 残垣（顶部缺口、藤蔓或积雪）/ 坍落石块 |
| `arch_leg` / `arch_top` | 石拱/牌楼的立柱 / 横梁（悬空，下方可通行） |
| `step` / `slab` | 石阶（可站立）/ 石台、祭台基座（可站立，低矮） |
| `bridge` / `rail` | 桥面板（可站立）/ 桥栏（矮，挡人） |
| `boulder` / `float_rock` | 巨岩 / 悬浮巨岩（y0 离地，顶面可站立；decor 的只作背景，可缓慢起伏） |
| `spire_ice` / `spire_crystal` / `spire_rock` | 冰棱塔 / 晶簇尖塔 / 岩柱 |
| `rib` / `skull` | 巨兽肋骨（立柱状）/ 巨兽头骨（decor） |
| `coral_big` / `shipwreck` | 大型珊瑚 / 沉船残骸 |
| `tower_metal` / `block_metal` / `pipe_big` / `gear_big` | 机巧界：塔楼 / 楼宇 / 粗管道 / 巨型齿轮（decor，水平放置并自转） |
| `lantern_post` / `tent` / `cart` / `fence` / `well` / `banner` | 营地：灯柱(夜晚发光) / 帐篷 / 货车 / 围栏 / 水井 / 旌旗 |
| `rift_ring` | 裂门背后的环形残门（decor） |
| `boss_pillar` | 界主竞技场外圈立柱（按世界主题换材质） |
| `wall_tomb` / `wall_tomb_low` / `tomb_door` / `coffin_slab` / `statue` / `sword_giant` | 葬剑古墟：高墙(6~7m) / 矮掩体墙 / 门楣横梁(悬空) / 石棺台 / 持剑石像 / 插地巨剑 |
| `wall_mirage` / `screen` / `pavilion_post` / `pavilion_roof` / `rockery` | 幻海蜃楼：白墙(4.5m) / 屏风矮墙 / 亭柱 / 飞檐屋顶(悬空, decor) / 假山 |
| `wall_flesh` / `rib` / `tooth_big` / `polyp_big` | 饕餮腹渊：肉壁(与隆起地形重合，画成鼓包肉团) / 肋骨 / 巨齿 / 息肉掩体 |

## 3. POI（Terrain.pois）
| kind | 主世界 | 秘境 |
|---|---|---|
| `spawn` | 出生点（中心附近，1 个，r8） | 小队出生点（6~8 个，散布外圈） |
| `gate` | 星门，worlds.ts 生成 `gate` 建筑实体 | — |
| `altar` | 共鸣祭坛建筑 | — |
| `rift` | 秘境裂门建筑 | — |
| `npc` | `id`=NpcDef.id，worlds.ts 生成 npc 实体；都在 `camp` 平地内 | — |
| `camp` | 平整营地(r15)，野兽请勿在 25m 内刷新 | — |
| `boss` | 界主竞技场(r22，平整)，`id`=species | — |
| `chest` | 宝箱，`id`=ContainerDef.id（worlds.ts 生成） | — |
| `lock` | 元素机关平地(r4)，`id`=NodeDef.id。**由 worlds.ts 调 `svc.spawnNode` 放置**；`WorldDef.nodes` 中也列出同 id 及数量（gather 随机撒点时请跳过 `kind==='lock'`）；外圈新增的 4 处列在 `WorldDef.outer`，次序接在旧的之后 | — |
| `ruin` | 遗迹(r8~13)；外圈的立在名胜上，`data.site/name` | 名胜房间中心 |
| `raider` | 夺宝者营地(r8)，旧图 2 处、外圈 2 处 | 夺宝者小队出生点 |
| `way` | 传送石(r1.5，直径约 3 米平地)，每界 6 处（最少 4），`id`=`way0…`，`data.name` 地名。`way0` 在出生广场旁，`way1` 在旅人营地旁，其余在外圈各方位的名胜脚下（`data.site`=名胜 id）。地形只留平地，不放构件；石头是实体（`worlds/ways.ts`，`extract` 且 `def:'way'`），亮没亮记在 `worldState['<界>:worlds'].way` | — |
| `container` | — | 容器位，`id`=ContainerDef.id |
| `guardian` | — | 守卫位（宝龛房、守卫撤离点） |
| `extract` | — | 撤离点 3 个，`id`=`open`/`timed`/`tribute` |
所有主世界 poi 保证从 spawn 步行可达（天浮界含桥）；道路 biome=`path`，宽约 3~4m。

## 3.1 资源点怎么布置（`src/sim/systems/progress/nodes.ts`）
分三遍，都由世界种子决定。前两遍都在旧图 `Terrain.core` 上排（`ancient`），槽位、种类与位置同老存档分毫不差；再由 `layout` 逐个落到浮岛上，落不下的（原先长在环山陡坡上、压着新落点）带着槽位挪到近旁。**第一遍**按 `WorldDef.nodes` 的数量全图撒点，槽位 0~4999，次序与随机数流不可改动（老存档按槽位记采尽）。**第二遍**是出生广场外的资源地 `GROVES`，另起随机数流，槽位 5000~9999：

| 界 | 资源地（份数 × 内容，中心到出生点的距离） |
| --- | --- |
| 青岚 | 草甸 8 片（各 5 丛，13~22m，八个方位）· 林子 3 片（树 6 灵草 2 香菇 2，18~23m）· 石滩 2（岚石 5，16~24m）· 莓丛 2（18~28m）· 药圃 1（22~32m）· 泥塘 2（24~34m）· 矿坡 1（铜 6 铁 5 炭 4，28~35m）· 晶坳 1（灵晶 6，28~36m）；另有草甸 12 片散在 60~190m |
| 其余七界 | 头一样要采的矿与晶各成一片，20~40m；沧溟的蚌滩在出生岛外的浅水里，55~95m |

**第三遍**（`wilds`）只撒在扩岛新添的地面上：按 `WorldDef.outer` 里 `lock_*` 以外的条目，把新地面划成六米小格，旱地与水面分开挑，槽位 30000 起，指纹单独记（存档的 `o`），与前两段互不牵连。数量按新旧陆地面积之比定，疏密不低于旧图；`tests/ways.test.ts` 核对。老存档头一次添上时，落在院子里的不长、紧挨着人的先记作采尽。

撒资源地之前先留**宅地**：逐格扫出生点外 14~42m，挑至多四块七米见方的平整空地（先挑高差三分米以内、能开田的），第二遍的资源点一律不许落进去——否则草甸和矿坡会把近处仅有的平地占光。

出生区的资源地重生用时打折：青岚草木土石 ×0.25、矿与灵晶 ×0.34，其余各界 ×0.5；90m 内每多一人再快些（除以人数的平方根）。改动 `GROVES` 只会作废资源地这一段的旧记录。玩家院落（屋舍与田地近旁、三面以上围栏）里不长资源地。`npx tsx tests/starter.ts <界> <种子数>` 打印主线所需与实际远近的对照表。

## 4. 资源点 id（NodeDef.id；species 的 `sprout` 特效 arg 可用任意非 lock id）
常用：`tree_green` 青灵树、`bush_berry` 灵莓丛、`grass_tuft` 草丛(掉种子)、`herb_spirit` 灵草、`mushroom_patch` 香菇、`mushroom_ghost` 磷火菇、`crystal_spirit` 灵晶簇、`herb_snowlotus` 雪莲、`coral_reef` 珊瑚、`kelp_bed` 灵藻、`cactus_flame` 炎掌、`herb_darklotus` 幽昙、`hive_wild` 蜂巢、`meteor_star` 星砂坠石、`bone_pile` 枯骨堆、`scrap_gear` 齿轮残堆、`spring_oil` 灵油泉、`herb_primal` 太初灵芝。
- 青岚：tree_green tree_ancient grass_tuft bush_berry rock_wind ore_copper ore_iron ore_coal mound_clay crystal_spirit herb_spirit mushroom_patch hive_wild fish_silver
- 熔砂：tree_char rock_obsidian ore_ember mound_sulfur mound_glass cactus_flame vent_magma
- 霜穹：tree_frostpine ore_frost crystal_ice herb_snowlotus rock_glacier bush_frost fish_ice
- 沧溟：tree_palm coral_reef clam_pearl kelp_bed fish_big rock_sea
- 天浮：tree_cloud ore_sky crystal_thunder bush_skyfruit meteor_star rock_float
- 幽冥：tree_nether ore_nether crystal_soul herb_darklotus mushroom_ghost bone_pile fish_ghost
- 机巧：ore_mithril scrap_gear board_circuit spring_oil cell_relic tree_copper
- 太初：crystal_chaos crystal_dragon tree_world herb_primal ore_primal rock_chaos fish_star
- 秘境：sword_mound mirage_cluster fang_growth crystal_void
- 机关：`lock_<type>_<world>`，type ∈ vine bell tree mech boulder brazier ice stele conch hidden altar furnace。任一 `need` 的作用量累计达到 `hp` 即开启并掉落奖励。
### 资源点 model（NodeDef.model，配色 c1 主体 / c2 点缀）
`tree_broad` 阔叶 · `tree_ancient` 巨木 · `tree_pine` 针叶带雪 · `tree_dead` 枯树(c2=余烬/幽光点) · `tree_palm` · `tree_cloud` 云絮树冠 · `tree_metal` 铜枝机械树 · `tree_world` 发光幼木 · `grass_tuft` · `bush_berry` · `bush_vinefruit` 藤架垂果 · `cactus` · `hive` · `rock_pile` · `rock_spike` 尖柱 · `ore_vein` 岩体嵌矿(c2) · `mound` 土丘 · `crystal_cluster` · `crystal_pillar` 大晶柱 · `vent` 喷口 · `meteor` 坠石 · `coral` · `clam` 开合巨蚌 · `kelp` · `fish_school` 水下游动鱼影 · `herb_glow` · `flower_lotus` · `mushroom_patch` · `bone_pile` · `scrap_pile` · `circuit_stele` · `oil_spring` · `power_cell` · `sword_mound` · `fang_growth` · `lock_<type>`（冰封宝箱/机括/荆棘茧/风铃塔/祭坛/枯神木/封门巨石/半透明宝匣/圣火盆/过热炉心/石碑/巨螺）。

## 5. 植被 flora（WorldTheme.flora，纯客户端装饰）
青岚 `grass tallgrass flower_wild clover fern reed(水边) lily_pad(水面) shrub` · 熔砂 `dead_bush desert_grass pebble bone_small succulent ember_flower` · 霜穹 `snow_grass ice_shard frost_fern pebble_snow pine_small` · 沧溟 `beach_grass palm_small starfish(沙滩) shell_small sea_lily(水面) hibiscus` · 天浮 `cloud_puff wind_chime_grass flower_star pinwheel_flower` · 幽冥 `ghost_grass spider_lily dead_branch soul_lamp grave_small glow_shroom` · 机巧 `bolt_grass wire_vine cog_small pipe_small lamp_small copper_fern` · 太初 `star_grass crystal_small rune_flower float_pebble dragon_fern gold_reed` · 古墟 `moss_patch sword_rusty …` · 蜃楼 `paper_lantern mirage_reed petal_drift …` · 腹渊 `polyp vein_vine tooth_small spore_sac`。
撒布建议：`path/void/lava/water` 不长草；`forest` 密、`rock/snow` 疏；避开 poi 半径。
实现（`src/client/render/world/`）：`paint.ts` 画两张 512² 贴图（地表笔触、枝叶图集，整个会话各画一次）；`flora.ts` 的草花是图集叶片卡，根部取地表色与地面法线，因此与地面同色；`Def.one` 表示远近共用一次绘制（`'far'` 用简模）；`wayside` 由客户端自动加在有小径的世界。岛缘的垂藤、冰棱、根须由 `isle.ts` 画，不进这张表。地面覆盖（草/沙雪/林下）由 `GroundColor` 写进顶点属性 `cov`，各界笔触强度见 `art.ts` 的 `gk`。岩石统一由 `stone.ts` 切面倒角生成。
可采资源与装饰的区分：灵草丛带穗与微光、矿脉外露大矿簇、浆果放大提亮；19 米内有采集闪点（`sprites.ts` 的 `hint`，所有画质都有），采尽后只剩残桩/碎石/枯茬且不再闪。装饰草不得高过灵草丛。
## 6. 粒子 particles
`pollen embers snowflakes spray clouds souls sparks motes dust petals spores`。天气另行叠加（weather）。
## 7. 容器 model（ContainerDef.model）
`crate shelf sac sarcophagus shell locker swordcase coffer stomach vault chest_wood chest_iron chest_gold bag`（`bag`=阵亡者的遗落灵囊，内容即时可见）；带 `lock` 的在 EntView.el 给出封印元素，破封后 el 消失。`data.open`=已打开，`data.sr`=已搜格数。

## 8. 世界系统（sim/systems/worlds）
- 建筑实体 `gate/altar/riftgate` 带 `data.world=true`，不可拆；宝箱全房间共享一次并存档；机关槽位号 ≥10000。
- 解锁进度写在 `save.offered`：献祭 `<界>:<物品>`、共鸣 `attune:<界>`、秘境通关 `pass:<秘境>`=最高阶位（古墟须带出冥府路引）、界核 `core:<物品>`。
- 界面（`open.ui` → 数据类型见 protocol.ts）：`gate` GateData、`altar` AltarData、`rift` RiftData、`search` SearchData。命令 `travel/offer/attune/realm/safe` 与 `interact`。
- `fx mark`：除队友标记外，`kind` 还有 `chest/lock/ore/exit`，持续 `dur` 秒。
- 环境落点（落雷、陨石、秘境落石等）：先发 `tele`（`src:0`，圆形预警），到点发 `op nova`（`src:0`，`p.env`=来源标签）。
- 流浪裂隙：`portal` 实体 `def:'stray'`，交互打开 `rift` 界面且带 `stray` 字段，免符钥，限时。

## 9. 秘境流程（sim/systems/realm）
| 阶段 | 规则 |
|---|---|
| 进入 | 裂门 6m 内；符钥 ×阶位，由任一够数的成员支付；10 秒集结，附近的人都加入则立即出发。快捷栏中的食物/药/灵符各带一组，最多 8 格；enter 带 pack（物品 id 列表）时改为带点名的那些，触屏随手键在入场界面点选 |
| 搜索 | `interact` 容器开始；逐格揭示，每格重发 `search`。`act`：`take`(arg=格) `takeAll` `close`。受击、施法、走动 >1.4m 中断。封印使搜索 ×3 时长，用同元素幻技命中即破 |
| 撤离 | `extract` 实体，`data.state`=`open/timed/locked`，`data.note` 说明、`data.prog` 0..1。站定 8 秒，走动 >1.6m 中断，受击时引导速度降至 35%（期间可以施法还击）。供奉点：`act:'tribute'` 献灵囊战利品，或击败守卫 |
| 收缩 | 总时长 45% 起收圈，85% 崩塌；圈心移向常开撤离点。圈外每秒损失 1.2%→3%，崩塌后 6% 生命 |
| 失败 | 阵亡、放弃、超时、断线超过 60 秒。保险格保留（未用满的名额自动护住最值钱的），上阵灵兽灵伤 600 秒；同局有人时其余物品留在 `fallen_bag` |
- `self.realm`（RealmHud）每秒刷新：`squads` 顺序为己方、敌对玩家、夺宝者；`extracting` 供引导条；`caught` 为本局捕获；`mutators` 查 MUTATORS。`dark`（昏暗）、`fog`（雾锁）的视野变化由客户端表现。
- 结算 `realmEnd`；音效名：`search reveal reveal_rare reveal_epic mimic extract_start dream_tide realm_shrink realm_collapse unlock`。
