# 《灵幻万界》设计文档（开发总纲）

> 一句话：你是一名「幻灵师」，与灵兽结契，把它们**幻化**成剑上的刃、身外的甲、脚下的遁、腰间的法器；十来只灵兽在你身上连成一个**灵阵**，两两相扣、互相改写技能——同一套灵阵既能屠龙，也能种田、挖矿、炼铁、架桥。
> 第三人称 3D · 单人 / 联机最多 10 人 · 多世界 + 秘境搜打撤 · 简体中文。

## 0. 视角与操作
第三人称自由镜头（滚轮可拉到接近俯视，方便建造种田）。
WASD 移动 · 空格 跳/滑翔 · Shift 点按闪避、按住疾跑 · 左键 普攻(看手里的兵器)，对着树、矿、草、田时自动换上工具干活 · 右键 兵位幻技 · Q 甲 · E 遁 · R 器 · Z 合体技 · V 变身 · H 骑乘 · F 交互 · 1-8 快捷栏 · X 切换阵谱 · G 随行指令 · B 建造 · Tab 背包 · I 角色 · K 灵阵 · C 制作 · L 图鉴 · N 科技 · J 任务 · M 地图 · T 轻点一键收服、按住手动瞄准 · Enter 聊天 · Esc 菜单。

## 1. 核心：灵阵与幻化
幻化、自己的装备、变身、骑乘的完整规则在 [MORPH.md](MORPH.md)，这里只写灵阵怎么搭。
### 1.1 灵阵结构（环 + 坐骑 + 随行）
```
          兵 weapon
       r4 /      \ r1
   甲 armor  骑   遁 wing
       r3 \      / r2
          器 relic
```
- **四个主位**：兵(右键)/甲(Q)/遁 · 身法(E，代码里叫 `wing`)/器(R)。任意灵兽可放任意主位，**每只灵兽在四个位置有四个完全不同的幻化形态与幻技**；放在其「本命位」威力 +25%。左键怎么打由手里自己的兵器定，元素与被动由兵位灵兽定。灵甲平时不显，放哪一位的幻技才显哪一位。
- **四个纹位** r1..r4：放在这里的灵兽不出技能，而是把自己的**灵纹**(rune)同时赋予相邻两个主位的幻技（以及兵位普攻，减半）。灵纹是"修饰词"：多重、连锁、分裂、回响、巨化、追踪、图腾化、灌注第二元素……**任何灵纹 × 任何幻技都必须成立**。
- **坐骑位** core：放进去的灵兽就是坐骑，按 H 骑上、再按下来；它仍计入共鸣与两成半的面板。
- **变身**(V)：四主位上至少两只灵兽，真气攒满就能变身 15 秒，四位灵甲一齐上身。开场一击由兵位灵兽放（`ult.start`），每只主位灵兽给出自己 `ult.stats` 的一部分（几成见 `MORPH.share`），`ult.mods` 只加在它自己那一位。
- **随行** f1,f2：两只灵兽以本体出战，按 AI 作战/采集，并提供光环。
- 一共 11 只灵兽协同。槽位逐步解锁：开局 weapon,f1；Lv3 wing；Lv4 core；Lv5 r1；Lv7 relic；Lv10 armor、f2；科技「灵纹贯通」解锁 r2,r3,r4（分三级科技）。科技「变身·久持」让变身多撑 4 秒，「变身·化境」让真气攒得更快。
- **阵谱预设** 3 套（X 切换）：典型用法＝战斗阵 / 农耕阵 / 探索阵。脱战切换无冷却，战斗中切换 8 秒冷却。
### 1.2 幻化成长
- **熟练度**：灵兽以幻化姿态施放技能即涨熟练；2 阶、3 阶「觉醒」给该形态技能追加修饰(FormDef.awaken)。
- **传承灵纹** rune2：繁育可继承父/母的灵纹；秘境掉落「灵纹刻印」也可刻入。于是纹位上的一只灵兽可同时提供两条灵纹。
- **特性** traits(1~3 条，可遗传)、**异变** mut(仅秘境捕获)、**异色** shiny(约 1/200，繁育概率更高)。
### 1.3 编译（shared/morph/compile.ts，纯函数）
`compileLoadout(save.beasts, loadout, playerLv, opts) -> CompiledLoadout`。UI 与 sim 用同一份结果。顺序：基础技能 → 本命加成 → 觉醒 mods → 自身特性/异变 mods → 相邻纹位灵纹(rune + rune2) → 共鸣 mods → 生成 lines 说明。
修饰词对不适用的 op 必须做**等价转换**（见 types.ts 的 SkillMod 注释），保证组合永远有效、可感知。
### 1.4 共鸣与羁绊（数据 resonances.ts）
- 元素共鸣：同元素灵兽 2/3/5/7 只四档。家族共鸣：同家族 2/4/6 三档。统计范围＝灵阵全部已上阵灵兽(含纹位/坐骑/随行)。九元素齐聚「万象归一」。
- 羁绊(bond)：指定 2~3 只灵兽同时上阵触发，至少 24 组，其中至少 14 组附带**合体技**(Z)，且至少 8 组的合体技/效果是生活向（自动丰收、瞬间熔炼、架桥、降雨、寻宝……）。同时多组有合体技时取稀有度最高者（可在 UI 里切换由 compile 的 opts.combo 指定）。
### 1.5 元素附着与反应（数据 reactions.ts）
九元素：焰水冰雷风木岩影光。payload.gauge 给目标挂元素；目标已挂异元素时触发**反应**并消耗附着。反应以 SkillOp 表达，战斗/生活两用。至少 24 种，例：
焰+水 蒸腾(蒸汽云：致盲敌人、治疗友方、作物湿润) · 焰+木 燎原(扩散燃烧；把树直接烧成木炭) · 焰+冰 融解(大爆发；融开冰封宝箱) · 焰+雷 爆燃 · 焰+风 火旋 · 焰+岩 熔炼(地面熔岩；矿石直接产出锭) · 水+冰 冻结(定身；水面成冰桥) · 水+雷 感电(连锁；电鱼) · 水+木 繁生(治疗花；作物大幅催熟) · 水+岩 泥沼 · 水+风 水龙卷(大范围灌溉) · 冰+雷 超导(破甲) · 冰+风 暴雪 · 冰+岩 碎裂(采矿暴击) · 雷+木 激化 · 雷+岩 磁暴(吸引矿物与掉落) · 雷+风 雷暴 · 风+木 飞花(自动收割并播种) · 风+岩 沙暴 · 木+岩 根缚(藤桥) · 影+光 湮灭 · 影+木 枯荣 · 光+木 光合(夜间也生长) · 光+水 虹霓(品质提升) · 影+水 墨染 · 光+冰 棱镜 …
### 1.6 生活侧统一规则
**同一个技能、同一套修饰，作用于一切**：op 覆盖到非战斗实体时调用 `svc.worldHit`，覆盖地面时调用 `svc.groundFx`。作用量 = payload.world（未写则用 ELEMENT_WORLD[元素] × gauge × max(0.5,power)）× ctx.world 倍率。
于是：水系技能浇地、装「多重」就浇三块；岩系采矿、装「连锁」矿脉连采；风系收割并把掉落吹回来；冰系把海面冻成路；火系给熔炉加热、融冰箱；雷系给机括充能、电鱼；光系让夜间作物生长、显隐宝；木系催熟搭藤桥；影系揭示隐藏机关。
作物与冷热：单纯的火会轻微灼伤普通作物并烤干水分，带光照、催生或水汽的火是暖阳，不伤苗；元素反应的余热也不伤苗；寒气一律保鲜（不蒸发、野兽不啃、收割品质更好）。灵纹附带的副业不抢本职：追踪与弹射弹体先找口渴的苗、先做技能原本的活。安抚（`world.lure`）中的野兽只要没挨打就不惊逃、不寻衅。
### 1.7 灵枢柱：把灵阵搬进基地
- **灵枢柱** pillar：灵兽驻入后按 `work` 最高的一项（可手动选）在半径内持续工作：焙火/灌溉/培育/采伐/采掘/收割/发电/冷藏/匠作/牧养/照明/镇守(释放兵位幻技当炮台)/搬运。
- **纹柱** runepillar：驻入灵兽把灵纹赋予 8m 内灵枢柱。灵纹在设施上的通用换算：multi→并行+N；area/range→半径；cdr/haste→速度；echo/mirror/clone→概率双倍产出；chain/split→额外目标；infuse→附加第二工种(元素对应)；guard→建筑护盾；leech→回复心情；world→作用量；totem/trail/dur→持续；其余→效率 +15%。工种用不上的那一项会折算成用得上的（收割不讲效率→双倍产出，搬运→作业速度，焙火/供电等常开工种的次数与双倍→效率），没有白刻的灵纹。
- 基地因此也是一个可搭配的"大灵阵"。

## 2. 生存与成长
- 生命、灵力、体力、饱食、体温。饥饿为 0 缓慢掉血；体温超出 10~32℃ 按差值掉血/减速，靠对应元素灵兽(火幻化 coldRes、冰/水幻化 heatRes)、料理、暖炉解决。
- **自己的装备**（总规则见 MORPH 第 5 节，数据 `data/wear.ts`，计算 `shared/wear.ts`）：五处各一件，与灵阵互不相干。
  - 九代的穿戴等级 1/5/10/15/22/30/38/45/55，主题依次是青岚行者、赤霞匠人、铁岭镖师、熔砂旅人、霜穹猎手、云海飞客、冥河渡者、铜城机师、太初行者。兵器给攻击并各带一条小特色；帽给灵力强度与冷热抗性，衣给生命与防御，鞋给移速（最多 5%）与体力上限，腕给暴击与采集。
  - **战力守恒**：玩家的底子是 `heroBase(等级)`，比 `playerBase` 少一截，少的正好由同级一身补上：换代前一级分毫不差，其余等级略有富余，六项主属性任何等级都不低于从前、也不多出 5%。夺宝者、灵枢柱没有装备，仍用 `playerBase`。
  - 普攻的种类看手里的兵器，空着手是拳套；元素、幻技看兵位灵兽。灵兽化得了这种刃（`bladeOk`）普攻威力 +10%，化不了也照打。普攻自带的突进不算闪避，不引出「闪避时」的效果。
  - 来路：剑、巨剑、双匕、长枪、战锤、长镰、弓、法杖与四件衣装能打造（第 0 代徒手，第 1 代工作台，之后锻造台与织机，霜银兵器要科技「霜银百炼」）；几位 NPC 有少量现货，标价约是售价的六倍；夺宝者有 8% 概率掉手里那把，另外八种兵器除了老存档补发，只有这一条路。售价是材料价的一半。
  - 新角色带一把青木剑、一身第 0 代布衣。老存档载入时按等级补发：各阵谱兵位灵兽原来的兵形各一把（去重），当前那把在手里，其余进行囊，装不下的记在 `owed` 等有空格再送；衣装补一身穿上。
- 角色界面（I，或点左上头像）：立绘（可看平时、变身两种样子）、六项主属性、自己的装备五格（点一格从行囊里挑，写明换上之后各项由多少变成多少，可脱下，衣装可改成照捏脸的来）、灵兽幻化四张卡、战斗/生存/生活细项、当前效果与工具。自己的装备与灵兽幻化分成两块，各写一句说明。每个数都能点开看是谁给的：等级、身上逐件装备、上阵灵兽、幻化形态、特性、共鸣、科技、料理丹药、光环、状态，各条相加等于总数。生命、攻击、防御、灵力强度 = （等级底子 + 装备 + 灵兽）×（1 + 常驻加成）×（1 + 临时加成），两个括号各自不低于 0.1；灵力与体力上限只乘一次；其余各项直接相加。
- 等级 1~60：杀敌、捕捉、采集、制作、种植、探索都给经验。「悟性」insight 用于科技：来自新图鉴、首次反应、首次共鸣、任务、Boss。
- 经验同修：玩家获得的任何经验都同时分给当前灵阵（上限为玩家等级+3），玩家满级后灵兽仍继续成长。
- 新人保护（主世界）：4 级前不刷攻击型、领地型与精英野兽，野兽受击不呼救（4 级起来一只，8 级起三只）；低级野兽的体魄与攻击随等级渐长。
- 界主体魄按等级增厚（`spawn.ts` 的 `bossHp`），目标：同级灵阵 1~3 分钟；首位界主按六七只初成灵兽估算，另行下调。
- 倒地 20 秒内队友可救；单人直接回到床/星门。主世界死亡损失 10% 灵玉。
- **坠入云海**即死：越过岛缘掉下去，落 1.2 秒后直接进死亡面板，谁也救不了，随即在床或星门醒来，惩罚同上；随行灵兽不跟着陪葬。走跑到岛缘会自己收住脚（朝外顶住半秒多才迈得出去），闪避、击退、位移技能都停在岛缘；自己跳出去的不拦。滑翔、踏空、云垫光桥照常能过缺口、能救自己回来。
## 3. 采集 · 制作 · 建造 · 种田 · 牧养
- **工具并进攻击键**（斧 axe、镐 pick、镰 sickle、锄 hoe、壶 can；鱼竿不做，用鱼群资源点）。工具不是占格子的物品：做一次就记进存档 `PlayerSave.kit`（各记最高阶位 1~3，只升不降），永久生效，快捷栏不用切换。
  - 攻击键按情境自己决定做什么，次序是：手里的吃食、契符、肥料 → 正在交战的敌人 → 选着种子（播种、照料、翻地）→ 准星正对的野兽 → 身前的资源与田块 → 普攻。没选种子不会翻草地；一处采完要松手再按才接下一处，田里可以按着一路做过去。
  - 分工：**工具**负责能采哪一级、基础多快，稳当不费灵力；**幻技**（四位幻技、合体技、变身的开场一击、反应、随行灵兽、灵枢柱）一发抵工具三四下、一扫一片，但有冷却、费灵力；**普攻**只打架，不砍树采矿、不收割翻地，只留个别兵器的余韵（战锤修补、长鞭与折扇吹拂、琵琶安抚催熟）与元素本身的作用（浇灌、催熟、点火、通电……，机关照样能开）。
  - 兵位灵兽附在工具上：带上它的光色与拖尾，元素对口的资源点产量照样翻倍，效率乘 1.0~1.8（`toolBonus`：对口工种 chop/mine/reap/water 给大头，稀有度与等级补满，不对口最多三成；锄不吃加成）。灵阵里兵位详情、制作界面都写着数字。
  - 每秒作用量（徒手一击为 1）：徒手 2；石斧石镐 4，精铁 8.8，霜银 16.7；石镰 6.7（一挥连割五丛），精铁镰 13.3。阶位门槛：低一阶三成半并提醒，低两阶以上采不动并说明要哪一阶；幻技按灵兽等级折算阶位（12 级二阶、24 级三阶）。
  - 同阶或更低的工具不能重复做；从别处又得一件，按标价折成灵玉。老存档载入时把行囊、快捷栏、箱子里的工具收进 kit。
- 作物：开垦→播种→浇水→成长→收割；元素会让作物**变异**成新作物（灵稻+焰=赤焰稻…），需要用对应幻技命中。品质 1~5 影响料理。
- 牧场：放养灵兽定期产出；喂养/抚摸提升心情亲密。育灵巢：两只不同性别、同家族或同元素的灵兽可繁育，蛋孵化；遗传资质/特性/灵纹；同家族异种 10% 出父母之一的稀有特性，指定配方可出特殊子代。
- 建造：2m 网格地基/墙/门/窗/楼梯/屋顶/栅栏/灯 + 功能设施。只能盖在岛上，楼板不能往云海里悬挑。
## 4. 世界（八界，解锁方式各不相同）
| id | 名 | 等级 | 主题 | 解锁方式（任一） | 界核 |
|---|---|---|---|---|---|
| verdant | 青岚界 | 1-12 | 草原森林湖泊 | 初始 | core_verdant |
| ember | 熔砂界 | 10-20 | 沙漠熔岩峡谷 | **击败** 青岚界主 苍梧鹿王 | core_ember |
| frost | 霜穹界 | 16-26 | 雪原冰川极光 | **科技**「星轨校准·霜」 | core_frost |
| tide | 沧溟界 | 20-30 | 群岛珊瑚海 | **任务**「渔火故人」链 或 **献祭** 5 沧珠类物品 | core_tide |
| sky | 天浮界 | 26-36 | 浮空群岛 | **共鸣**：祭坛处上阵 ≥3 只风系 | core_sky |
| shade | 幽冥界 | 32-42 | 永夜冥河 | **秘境**：带出「冥府路引」(葬剑古墟 II 阶以上成功撤离) | core_shade |
| gear | 机巧界 | 38-48 | 上古机械都城 | **献祭+科技**：机巧核心 + 科技「天工重启」；或 **图鉴** 收录 30 种 | core_gear |
| primal | 太初界 | 46-60 | 混沌初开 | **集齐 7 枚界核** | core_primal |
八界都是悬在云海里的浮岛（832 米见方的范围，岛身直径约 780 米；沧溟是一整片坠成瀑布的海，天浮是三十来座以桥相连的岛）：岸线有岬角海湾，边上没有山墙，望出去是天。山群坐在岛的中段，彼此隔开留出宽阔通道，都能沿缓坡登顶。岛心是新人与主线的活动范围，外圈是各界的名胜：山顶遗迹与宝箱、机关、夺宝者营地，以及六块传送石（一块在出生广场旁）。各界名胜清单与地形接口见 WORLDGEN 1.1 节。
**岛内传送**：传送石走到五米内自动点亮，全房间共享；脱战时在地图上点一块亮着的，站定两秒就到。没亮的在地图上是暗的问号，到过附近才看得见。飞行开放之前，岛与岛之间靠星门。
每界有：4 种普通灵兽 + 1 稀有 + 1 界主(Boss，击败后可结契)，专属资源、环境机关(lock 节点，需要特定元素)、NPC、天气与温度压力。
## 5. 秘境（搜打撤）
- 入口：主世界「秘境裂门」建筑或各界 rift 遗迹；消耗「秘境符钥」；选秘境与阶位 I~V；可组队（同房间玩家在 10 秒集结窗口内进入同一裂门视为同行，附近的人到齐则立即出发）；可选「争锋」(PvP，奖励 +50%)。
- 三个秘境：**葬剑古墟** tomb（陵墓迷城）/ **幻海蜃楼** mirage（雾海楼阁）/ **饕餮腹渊** maw（血肉洞窟）。每次随机布局、随机 1~3 条词缀。
- 时长 10~12 分钟：安定 → 灵雾收缩(圈外持续掉血) → 崩塌。3 个撤离点：常开(远)、限时开启、需献上等值灵物或击败守卫。站定引导 8 秒撤离，会惊动附近敌人。
- 搜：容器逐格搜出物品（有搜索时间，品质色）；打：异变灵兽、守卫、**敌对夺宝者小队**(AI，使用同一套幻化系统)；撤：带出才算自己的。
- 死亡：失去灵囊(秘境背包)中未保险的一切，以及本次捕获；上阵灵兽进入「灵伤」10 分钟（可用药/医馆治疗）。**保险格**默认 2，可科技升级到 6。主世界背包不带入也不丢失（进入时可自选最多 8 格消耗品放入灵囊）。
- 高回报：秘宝(高额灵玉)、灵纹刻印、异变灵兽、专属灵兽(剑冢灵/宝匣怪/食梦貘/虚空螳)、解锁界的钥匙、极品材料。

## 6. 灵兽名册（52）
字段：编号 id 名｜元素｜家族｜body.plan｜本命位｜兵器类型｜创意方向（本命幻技要点）｜灵纹（名：mods 方向）
**每只的四形态 kind 不要雷同；同一世界内四位形态技能机制尽量互不重复；所有技能名、装备名要有中式奇幻味道，不要直译。**
### A 组（species/a.ts）：青岚界 + 熔砂界 + 剑冢灵
1 mossbun 苔团兔｜wood｜beast｜quad(圆滚小兔,背上长苔与小花)｜relic｜dagger｜月下捣药：放出药臼，持续捣药脉冲治疗友方并催熟作物｜繁生：split 命中分裂种子
2 leafox 青叶狐｜wood｜beast｜quad(狐,叶尾)｜weapon｜sword｜叶刃千旋：叶刃环绕后齐射｜多重：multi +2
3 galehawk 岚隼｜wind｜bird｜bird｜wing｜bow｜乘风破云：升空滑翔并留下上升气流带队友｜追风：homing
4 pebblehog 石甲豚｜rock｜beast｜quad(犰狳般石背小猪)｜armor｜hammer｜滚岩冲：裹成石球冲撞、沿途开垦/碎石｜巨化：area +
5 dewmoth 露光蛾｜water｜bug｜moth｜relic｜staff｜甘霖云：雨云跟随，浇灌+治疗｜绵延：dur +
6 verdantstag 苍梧鹿王｜wood,light｜beast｜quad(巨鹿,树冠角)｜weapon｜spear｜万木朝宗：巨树破土,根矛环刺,留下治疗林｜萌发：击杀/采尽处长出灵花(proc)【青岚界主】
7 cindercub 烬尾狸｜fire｜beast｜quad｜weapon｜fist｜烬火连拳：越打越快的多段火拳｜灼痕：trail 火
8 magmole 熔岩鼹｜fire,rock｜beast｜quad(矮胖,钻爪)｜relic｜hammer｜地心钻：遁地钻行,出土爆裂,路径上矿脉全部开采｜爆裂：blast
9 sandviper 沙影蝰｜rock｜scale｜serpent｜weapon｜whip｜流沙缚：流沙漩涡困敌并中毒｜淬毒：status poison
10 ashvulture 灰烬鹫｜fire｜bird｜bird｜wing｜scythe｜余烬掠：俯冲掠过,烧灼低血敌人,击杀刷新｜枭首：execute
11 glassscarab 琉璃甲虫｜light｜bug｜beetle｜armor｜ring｜琉璃折光：护盾吸收攻击后折射为光束｜折射：bounce + chain
12 magmadon 焚岳炎犀｜fire,rock｜scale｜quad(熔岩巨犀,火山背)｜armor｜cannon｜火山之怒：背负火山喷发陨石,熔岩地带可熔炼矿石｜熔心：infuse fire + heat【熔砂界主】
49 swordspirit 剑冢灵｜rock｜spirit｜swords(悬浮古剑群)｜weapon｜sword｜万剑归宗：召剑阵,随后每次普攻飞剑追击｜剑意：基础攻击/命中触发飞剑 proc【秘境 tomb 专属】
### B 组（species/b.ts）：霜穹界 + 沧溟界 + 食梦貘
13 snowpaw 雪绒貂｜ice｜beast｜quad(细长貂)｜wing｜dagger｜踏雪无痕：滑冰冲刺留冰道,冰道上加速｜迅捷：haste + cdr
14 frostowl 霜瞳鸮｜ice｜bird｜bird(大头圆眼)｜relic｜staff｜永夜凝视：寒瞳缓速领域,持续凝视者冻结｜凝时：status slow/frozen 概率
15 icicrab 冰晶蟹｜ice｜aqua｜crab｜armor｜hammer｜冰魄壁：升起冰墙(可站可挡),敲碎成冰刺｜壁垒：guard 护盾
16 auroray 极光鳐｜light｜spirit｜manta｜wing｜bow｜极光虹桥：铺出光桥平台并形成治疗光幕｜三棱：prism 元素轮换
17 yetimp 雪魈｜ice｜beast｜biped(白毛小雪怪)｜weapon｜greatsword｜滚雪天灾：越滚越大的雪球｜滚雪：grow + ramp
18 frostwyrm 玄霜烛龙｜ice,light｜scale｜dragon(细长东方冰龙)｜weapon｜greatsword｜烛龙闭目：昼夜瞬暗,冰封全场后斩碎｜绝霜：对受控目标暴击,crit【霜穹界主】
19 bubblefin 泡泡豚｜water｜aqua｜fish(圆河豚,悬空)｜relic｜gun｜泡牢：困敌于泡中升空,捕捉率大增,掉落物也被裹回｜泡影：命中附着泡泡 gravity+float
20 coralturtle 珊瑚龟｜water,wood｜scale｜turtle(背珊瑚礁)｜armor｜umbrella｜潮生结界：潮汐护罩,涨退推拉｜回潮：boomerang
21 voltel 雷鳗｜thunder｜aqua｜serpent(鳗)｜weapon｜whip｜万钧雷链：链电弹跳,水中翻倍,电鱼｜连锁：chain
22 inkoct 墨章｜shadow｜aqua｜octopus｜relic｜lute｜墨分八臂：召八条触手各自攻击/采集｜分身：clone
23 pearlclam 蜃珠贝｜light,water｜aqua｜clam｜relic｜ring｜蜃楼幻境：幻象诱敌,破灭时爆光｜镜影：mirror
24 leviakun 沧溟鲲｜water,wind｜aqua｜whale(云纹巨鲲)｜wing｜spear｜鲲化鹏程：化鲲跃空,坠落成海啸｜海纳：gravity 聚拢【沧溟界主】
51 dreamtapir 食梦貘｜shadow,light｜beast｜quad(貘,星点长鼻)｜relic｜lute｜南柯一梦：群体入眠,梦中伤害延后一次性爆发｜梦蚀：命中叠梦印,满层睡眠 proc【秘境 mirage 专属】
### C 组（species/c.ts）：天浮界 + 幽冥界 + 虚空螳
25 cloudsheep 云绵羊｜wind｜beast｜quad(云朵毛)｜armor｜umbrella｜云垫：生成可踩踏的云朵平台并减伤漂浮｜轻灵：cost↓ + range
26 thunderlark 雷羽雀｜thunder｜bird｜bird(小巧)｜weapon｜bow｜引雷箭：标记后多次落雷,可给机括充能｜落雷：skyfall
27 windkoi 风鲤｜wind,water｜aqua｜fish(飘带锦鲤,悬空)｜weapon｜fan｜逆鳞风涡：移动龙卷,卷走掉落与作物｜聚风：knock 负 + reap
28 starbeetle 星辉甲｜light｜bug｜beetle(星图甲壳)｜relic｜gun｜坠星：标记区域流星雨,落点出星砂｜天坠：skyfall(大而慢)+光
29 pinwheel 风车灵｜wind,wood｜plant｜pinwheel｜relic｜ring｜风车阵：立风车图腾,吹送箭雨/吹动收割｜图腾：totem
30 skyqilin 九霄雷麒｜thunder,wind｜beast｜quad(麒麟)｜weapon｜spear｜踏雷巡天：化雷连续瞬移突刺｜天罚：暴击触发雷击 proc + crit【天浮界主】
31 soulcat 冥灯猫｜shadow｜spirit｜quad(黑猫,尾悬灯)｜relic｜scythe｜引魂灯：收集魂火,再次释放化为魂潮｜摄魂：leech
32 gravebat 夜翼蝠｜shadow｜bird｜bat｜wing｜dagger｜影遁：瞬移隐身,破隐一击暴击｜暗袭：crit（背后/隐身更高）
33 bonewolf 骨狼｜shadow,ice｜beast｜quad(骨甲狼)｜weapon｜greatsword｜白骨狼群：召三只骨狼协猎/叼回掉落｜群猎：命中召幽狼 proc
34 lanternfungus 幽荧菇｜wood,shadow｜plant｜mushroom｜relic｜staff｜孢子迷云：孢云蔓延,阵亡处长蘑菇(可采)｜孢散：mine
35 mirrorwraith 镜魇｜light,shadow｜spirit｜ghost(持镜幽灵)｜armor｜sword｜镜返：弹反并复制敌方上一招｜回响：echo
36 ninefox 九幽烛狐｜shadow,fire｜spirit｜quad(九尾狐)｜relic｜fan｜九尾同辉：九团狐火各附不同元素环绕齐射｜九尾：orbit【幽冥界主】
52 voidmantis 虚空螳｜shadow,wind｜bug｜mantis｜weapon｜scythe｜裂空斩：开裂隙瞬斩,传送门留存｜裂空：命中点二次空间斩(delay nova)+pierce【秘境 maw 专属】
### D 组（species/d.ts）：机巧界 + 太初界 + 宝匣怪
37 gearmouse 齿轮鼠｜thunder｜mech｜quad(发条鼠)｜relic｜gun｜超频机括：自身冷却加速、设施提速、弹丸连射｜超频：cdr
38 magnetoad 磁石蟾｜rock,thunder｜mech｜toad｜armor｜hammer｜两极翻转：吸聚后反推,吸来全场掉落与矿｜磁吸：gravity
39 dronebee 蜂巢机｜thunder｜mech｜drone｜relic｜cannon｜蜂群协议：放出无人机群,自动索敌/自动采集｜蜂群：orbit/summon
40 furnagolem 炉心傀｜fire｜mech｜golem｜armor｜cannon｜过载熔炉：消耗生命爆发热浪,瞬间完成熔炼｜过载：overcharge
41 clockowl 时计枭｜light｜mech｜bird(钟面脸)｜wing｜ring｜时光回溯：回到四秒前,资源点一并复原｜倒带：refund
42 mechtitan 千机神匠｜rock,thunder｜mech｜golem(多臂巨型机关神)｜weapon｜hammer｜百工天开：召唤机关臂锤炼大地,可临时搭出炮台/桥｜装配：totem + multi【机巧界主】
43 chaosmochi 混沌团｜shadow,light｜spirit｜blob｜relic｜fist｜拟态：复制相邻两个幻技一并释放｜拟态纹：小幅 power + multi + area + crit 全能
44 phoenixling 雏凰｜fire,light｜bird｜bird(长尾小凤凰)｜armor｜fan｜涅槃：濒死重生,烈焰洗礼｜涅火：击杀/施放回复生命 proc + infuse fire
45 baize 白泽｜light｜beast｜quad(白色神兽,额间眼)｜relic｜staff｜洞悉万物：显形、标记弱点、必暴,显示稀有灵兽与宝藏｜洞悉：status mark + 掉落
46 taotiecub 小饕餮｜rock,shadow｜beast｜quad(大嘴纹饰兽)｜armor｜greatsword｜吞天噬地：吞掉残血敌人或整片矿石,叠饱腹力量｜吞噬：击杀叠攻 proc + leech
47 jadeserpent 玉螭｜water,wood｜scale｜dragon(碧玉螭龙)｜wing｜whip｜行云布雨：乘龙改变天气降灵雨,全场灌溉与治疗｜化雨：trail water + infuse water
48 primordragon 太初应龙｜light,shadow｜scale｜dragon(有翼金龙,巨大)｜weapon｜greatsword｜开天：一线开天,九元素轮转巨剑｜太初：power + prism + echo【太初界主】
50 mimicchest 宝匣怪｜shadow,rock｜mech｜chest｜relic｜hammer｜贪婪匣：掷灵玉为弹,击杀吐宝｜聚宝：掉落/产量 proc + luck【秘境 maw/tomb 专属】
### 数值与编写要求
- rarity：普通 1~2，稀有 3，界主 4（太初应龙 5），秘境 4。base 总和(hp+atk+def+spi)：普通≈400，稀有≈440，界主/秘境≈500，按特点分配，单项 60~160。spd 3~7。
- 技能 cd：主动 5~18s，强力 20~30s；cost 10~40；power 参考：单体一击 2.0~3.5，多段每段 0.4~0.9，持续每跳 0.25~0.5。总倍率/冷却 ≈ 0.35~0.55 每秒。
- 每个 FormDef 的 `life` 必须写清楚对采集/种田/建造/移动/捕捉的真实作用，并在 ops 的 payload.world 或 special/platform/launch 中有对应实现。
- weapon 形态 = 武器(右键技 + 决定普攻武器类型)；armor = 防御/反制/增益；wing = 位移/机动/腾空；relic = 召唤/领域/功能。
### 灵兽特征部件表 features（客户端建模支持的字符串，务必从这里选）
耳 `ears:long|cat|fox|round|feather|leaf|droop`；角 `horns:stag|tree|ram|single|dragon|crystal|qilin|bull`；尾 `tail:fluffy|leaf|flame|lizard|fish|scorpion|lantern|nine|feather|long|cloud|spike|ribbon`；鬃 `mane:leaf|flame|cloud|ice|fur|lightning`；背 `back:moss|flowers|spikes|crystal|volcano|coral|gear|shell|stone|mushroom|ice|stars`；翼 `wings:feather|bat|butterfly|crystal|flame|small|dragon`；面 `face:mask|beak|whiskers|tusk|bigmouth|thirdeye|clock|mirror|snout`；纹 `mark:stripes|spots|stars|rune|circuit|swirl|taotie`；环绕 `aura:flame|leaves|snow|sparks|bubbles|souls|dust|petals|stars|shadow|gears|water`；其他 `claws:big|drill|crab`、`lamp`、`collar:bell`、`scarf`、`armor:bone|plate`。

## 7. 物品 id 总表（内容数据与灵兽数据必须一致引用；可补充但不可改名）
通用材料：wood 木材, stone 石料, fiber 草纤维, clay 黏土, coal 木炭, copperore/copperbar 赤铜, ironore/ironbar 精铁, crystal 灵晶, herb 灵草, plank 木板, brick 砖, cloth 灵布, rope 绳, paper 符纸, glass 琉璃
动物材料：meat 兽肉, hide 兽皮, bone 兽骨, feather 羽毛, egg 灵禽蛋, milk 灵乳, wool 云绒, honey 花蜜, silk 灵丝, venom 毒囊, scale 灵鳞, shell 甲壳, fang 利齿, ink 墨汁
青岚：greenwood 青灵木, windstone 岚石, berry 灵莓, mushroom 香菇, dewdrop 灵露, core_verdant
熔砂：obsidian 黑曜石, emberore/emberbar 炎铜, sulfur 硫磺, glasssand 琉璃砂, cactusfruit 炎掌果, magmacore 熔核, core_ember
霜穹：frostore/frostbar 霜银, iceheart 冰心, snowlotus 雪莲, frostpine 寒松木, core_frost
沧溟：pearl 沧珠, coral 珊瑚, kelp 灵藻, fish 银鳞鱼, bigfish 沧溟鱼, core_tide
天浮：skyore/skybar 天浮金, cloudsilk 云丝, thunderjade 雷纹玉, skyfruit 浮空果, stardust 星砂, core_sky
幽冥：soulshard 魂屑, netherwood 幽木, netherore/netherbar 冥铁, darklotus 幽昙, core_shade
机巧：gearpart 齿轮, mithrilore/mithrilbar 秘银, circuit 灵路板, oil 灵油, powercell 蓄灵匣, mechcore 机巧核心, core_gear
太初：chaosstone 混沌石, dragonvein 龙脉晶, worldseed 世界种, core_primal
秘境：realmkey 秘境符钥, voiddust 虚尘, swordfrag 残剑, miragepearl 蜃影珠, mawtooth 饕餮齿, netherpass 冥府路引, relic_jade/relic_bronze/relic_mask/relic_sword/relic_crown/relic_heart 秘宝(只卖钱或兑换), `seal:<speciesId>` 灵纹刻印(动态)
契符：talisman1 结契符, talisman2 灵契符, talisman3 玄契符, talisman4 天契符
装备：arm_<兵器种类>_<代 0~8>, hat_<代>, coat_<代>, boot_<代>, cuff_<代>（由 `data/wear.ts` 的表生成，每格一件）
工具（记进 kit，不占格子）：axe1/pick1/hoe1/can1/sickle1（石），axe2/pick2/hoe2/can2/sickle2（精铁），axe3/pick3（霜银）
种子：seed_rice, seed_wheat, seed_radish, seed_cabbage, seed_pumpkin, seed_berry, seed_cotton, seed_tea, seed_moonflower, seed_ginseng, seed_chili, seed_lotus, seed_starfruit（元素变异种子为 seed_<变异作物>）
料理/丹药/肥料/饲料由内容作者定义，饲料至少 feed_grass, feed_meat, feed_fish, feed_fruit, feed_mineral, feed_spirit；药 potion_hp1..3, potion_sp1..2, salve(治灵伤), revive(复活丹), recallscroll(归乡符)；肥料 fert1..3。
