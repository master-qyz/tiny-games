# 消息与界面数据（权威说明）

类型定义在 `src/shared/protocol.ts`；本文写明各字段**何时出现、取什么值、客户端该怎么用**，内容按代码逐项核对。技能特效参数见 `docs/FX.md`，构件/资源点 id 见 `docs/WORLDGEN.md`，NPC 见 `docs/NPCS.md`。
`tests/integration.test.ts` 的「文档」一项会扫描源码：新增命令、界面、音效或 magic 名而未写进本文会报错。

## 0. 总则
- 模拟 20 Hz。每 tick 每名玩家收到一批 `SMsg[]`，常见顺序 `self → ents → snap → fx`；其他消息按发生次序穿插。单机经 Worker，联机经 WebSocket(JSON)，内容完全一致。
- 坐标单位米，角度弧度，rot=0 朝 +z，方向 = (sin rot, cos rot)。时间除注明外均为秒。
- 命令先过 `src/sim/validate.ts` 的形状校验：字段类型不符、字符串超过 64 字（`chat`/`cheat` 为 200）整条丢弃且无回应。规则上被拒则回一条 `toast(kind:'bad')`。
- 上限：同步半径 单位 95m、静态物 170m（离开再加 15m 才 `del`；静物有变化当帧下发，走近了才看见的每半秒巡视一次，一下挪出 12m 如传送则当帧补）；普通交互距离 4.5m + 实体半径 + 2.5m 容差，多数设施自身再按 4.5m 判定。
- `data` 中以 `_` 开头的键不会同步。

### 接入顺序
1. 发 `join`。成功：`welcome` → `world` → 全部 `self` 分区 → `ents.add`。失败：`kick{why}`（房间不存在 / 密码错误 / 房间已满）。`welcome.you` 与 `world.you` 都是自己的实体 id。
2. 收到 `world` 就清空全部实体并按 `def + seed` 重建地形。`worldId` 主世界为 `<def>`，秘境为 `realm:<id>:<阶>:<序号>`，且带 `realm:{tier,seed}`。**可能连续收到两条 `world`**（重连时先入主世界再回秘境，或房间关闭后回到入境处），以最后一条为准。
3. 自己的位置**从不出现在 `snap.u`**。客户端要自行把 id=`you` 的实体视图维护在预测位置，否则本地的 `canPlace` / `envFromViews` 会拿旧位置判断，与服务器不一致（「有人挡在这里」）。
4. `ents.add` 为完整视图；`ents.upd` 也是**完整视图**，直接替换；`snap.u` 更新位置、朝向、动作、生命比，第八项可选，表示旁人变身时的当前格数（含清零）。`hpp` 与生命比只有真正归零才会是 0，可据此判定已毁或采尽。
5. 掉落物、资源点等一律等服务器的 `del`，客户端不要自行删除。

## 1. 命令（客户端 → 模拟）

| c | 字段 | 说明 |
|---|---|---|
| join | name pid look room? password? | 联机 room 必填（5 位房间码）。同一 pid 再次登录会顶掉旧连接 |
| setLook | look | 仅更改自己的外观。每秒至多一次，按 cleanLook 校验后保存，通过 self.profile、ents 和 party 同步 |
| ping | t | 立即回 `pong{t}` |
| move | x y z rot a seq jump? | 预测位置上报；越界或过快回 `move{why:'correct'}` |
| attack / cast | aim，key | 见 FX.md 第 5 节。key：weapon armor wing relic combo ult（变身：四主位至少两只灵兽且真气满；动作没做完时再发一次只当更新瞄准） |
| ride | on | 骑上或下来，骑的是当前阵谱 core 位那只。骑不成时回 toast 说原因（`rideWhy`，与客户端同一个函数）。骑着时发 attack cast dodge tool interact build demolish way travel reviveAlly realm，或 useItem 契符、种子、肥料，服务器先让人下来再办那件事，不必另发 ride（名单是 `shared/ride.ts` 的 `dismounts`）。出招或闪避做不成时（真气、灵力、体力不够，冷却中，被沉默）只回提示，人不下来；客户端先用同一个 `shortOf` 查一遍，明知不成就不发 |
| dodge | rot | 位移由 `impulse dash` 下发 |
| interact | id act? arg? | 见第 3 节。对资源点：身上有对应工具就等于挥一下，没有才徒手 |
| useItem | slot aim | 按物品 `use` 处理；秘境中 slot 指灵囊格。契符（throw）带 `aim.target` 时一路追随、只认它、到点必中；它已倒下、正在结契、自己上一张还在途，或离得太远（射程 24 米，另容 2.5 米的画面延迟）时不掷也不扣；冷却（0.45 秒）里按下的最后一次会在冷却到时补掷 |
| tool | item aim | 挥一下工具。`item` 只用来认是哪一种（`axe1`、`axe` 都行），用哪一阶以存档 `kit` 为准，没有就不理会；`aim.target` 可点名资源点或地块。会让 `EntView.hold` = 身上那件，停手约 1 秒（`HOLSTER`）或一出招就换回兵器；同时广播 `cast{key:'attack', name:工具 id}` |
| inv | op a b? n? | move（异物交换、同物合并）split（b 缺省找空格，n 缺省一半）drop sort trash |
| wear | slot from\|null | 自己的装备。`from`=行囊第几格：穿到 `slot`（hand head body feet wrist），换下的放回那一格；null=脱下，进行囊空格，满了就拒绝。等级不够、放错地方、倒地、身在秘境都不受理并说明。换兵器会改 `loadout.compiled.basic`，当前阵谱随之记住这一种（`profile.arms`）。对行囊里的装备发 `useItem` 等于穿上 |
| wearLook | plain | true=别人看我按捏脸的来，不显示四件衣装（兵器照样露着），属性不变 |
| hot | i item\|null | 快捷栏存**物品 id**；该物已在别格则两格互换。工具不能放 |
| chest | id op slot? n? keep? | put take putAll（跳过快捷栏物品；带 keep 时改为跳过其中的 id，触屏随手键用。穿在身上的不在行囊里，碰不到）takeAll stack（只存箱中已有的种类） |
| craft | recipe n station? | n 1~99。非手工配方不填 station 时取 7m 内最近的同类工坊。材料会从 就近箱子 一并扣除。工具已有同阶或更高的不受理，做好直接记进 `profile.kit` |
| build / demolish | bld x y z rot(0~3) / id | |
| loadout | slot uid\|null | 阵中已有者视为换位。战斗中有 8 秒换阵冷却；秘境中不能换入新灵兽 |
| tourSkip | | 仅试玩小院。跳到自由活动，未出场的六只灵兽也一并给齐 |
| attach | to? aim? | 指定附近家什或金瓜地的实体 id，入住后立即开工一次。省略 to 时按 aim 自动放出能用的一招，优先兵器。全在冷却时等玩家选招，预备时再按一次反悔 |
| palm | uid | 选择手上托着的灵兽，取消预备。若已住在别处，先从原处叫回 |
| detach | from uid? | from 给家什或地块实体 id，或 weapon、armor、wing、relic 之一。缺省叫回最后附上的一只 |
| knock | id | 敲附近家什或地块，开始一轮连锁。敲锣换人也可用 interact |
| carry | id | 附身试玩中拿起附近的井、稻草人、竹骨灯笼、石灯笼或箱子。每人限一件，搬运中停工，保留灵兽与箱内物品 |
| place | x? z? | 将手中家什放到院内平地，整件须在院内且不与其他物体重叠。省略坐标或放不下时回原处 |
| part | id uid\|null | 指定夺宝者的部位。重复点已锁定的 uid 或传 null 交回自动对准 |
| preset | i(0~2) | 切换阵谱。这套阵谱记住的兵器种类若在行囊里，自动换上等级够用的最好一把，原来那把回到那一格；秘境里不换 |
| combo | id | 多个羁绊同时成立时选定 Z 键合体技。候选：`availableCombos(beasts, preset)`（shared/morph/compile.ts） |
| beast | op uid arg? | rename(arg 名) release feed(arg 物品 id，可省) pet seal(arg 灵纹印 id) heal(arg 灵愈膏 id，可省) |
| station | bld uid\|null | 驻守或召回：灵枢柱、纹柱、牧场 |
| breed / hatch | bld a b / bld | |
| command | mode target? | follow attack gather stay；attack 带 target 为集火 |
| tech | id | 研究 |
| quest / talk | op(accept\|submit) id / id(实体) | |
| shop | id op(buy\|sell) item n | id 为 NPC 或集市的**实体 id** |
| offer / attune / travel | world | 须在星门 / 共鸣祭坛 / 星门旁；受击后 3 秒内不能传送 |
| way | id（poi `way` 的 id） | 传往本界一块点亮的传送石：须站稳、脱战 5 秒、没倒地、不在秘境，离它 6 米外才受理。受理后 `Vitals.way` 有值，站定 2 秒到达；挪动 0.8 米以上、受击、出手都会中断 |
| realm | op(enter\|abandon) realm? tier? pvp? squad? | 须在裂门 6m 内。abandon 在集结中为退出集结，在秘境中为**判负离场** |
| safe | slot | 切换灵囊格保险，上限 `profile.safe` |
| respawn / reviveAlly | — / id | 放弃等待救援 / 救起队友 |
| chat / emote / ping3d | text / id / x y z kind | chat 以 `/` 开头当作调试命令。kind：go enemy loot help mine |
| tutorial | step | 只增不减 |
| seek | item | 打听本界哪里采得到 item，回 `{m:'seek', item, def?, x?, z?, wait?}`：最近一处没采尽的；都采尽则是最快能采上的一处，`wait`=还要几秒长好；`def` 缺省=本界没有（秘境里一律没有）。0.4 秒内至多答一次。客户端只在自己视野（静态实体约 170m）里找不到时才问，约 6 秒一次，每次来回百余字节 |
| save / cheat | — / cmd | 手动存档 / 调试（单机或服务器 CHEATS=1） |

## 2. `open`：打开界面 `{m:'open', ui, id?, data?}`
id 为触发的实体 id。**同一界面会反复下发以刷新内容**：若该界面已打开，就地更新 data，不要重播打开动画。

| ui | 来源 | data | 该界面里发的命令 |
|---|---|---|---|
| chest | 储物箱 | `{items:(ItemStack\|null)[], slots, sync}`。`sync:true` 仅在该箱仍打开时更新，否则忽略 | `chest` |
| station | 各类工坊 | `{kind: StationKind}`；队列等实时状态看实体 data | `craft{station:id}`；act `collect` arg=out 下标（省略=全领）；act `cancel` arg=queue 下标（只能取消自己的，材料退回） |
| research | 研究台 | `{kind:'research'}` | `tech`；研究台配方同 station |
| pillar | 灵枢柱 | 空置：无 data。驻守中：`{owner:pid, uid, lines:{from,text}[], levels:{[WorkKind]:number}, hunger, mood}` | `station{bld,uid\|null}`；act `work` arg=WorkKind（须在实体 `data.opts` 中） |
| runepillar | 纹柱 | 空置：无 data。驻守中：`{owner, uid, hunger, mood}` | `station` |
| ranch | 牧场 | `{slots}`；名册与产物看实体 data | `station`（加入）；act `collect`；act `take` arg=uid（省略=取回自己全部） |
| trough | 食槽 | `{slots}`；内容看实体 `data.feed` | act `put` arg=物品 id；act `putAll`；act `take` arg=下标 |
| nest | 育灵巢 | 无；看实体 data | `breed`；act `hatch` 或 `hatch` |
| market | 集市 | `{sell:{id,price}[], day}`，每日轮换 | `shop{id:实体}`；出售价 = 物品 value |
| healer | 医馆 | `{hp, maxHp, cost, wounded:{uid,sp,wound,hp}[]}`；cost=每只灵伤的灵玉，wound=剩余秒，hp=0..1 | act `heal`（免费回满）；act `wound` arg=uid 或 `'all'`；每次操作后重发 |
| sign | 告示牌 | `{text, by?}` | act `text` arg=新内容（≤60 字） |
| seal | 使用灵纹印 | `{item:'seal:<species>'}`，**无 id** | 选定灵兽后 `beast{op:'seal',uid,arg:item}` |
| gate | 星门 | `GateData {world, worlds:[{id,name,title,lv,unlocked,here,players,groups}]}`；`world`=天然构件；`groups` 任一组全 ok 即解锁，`CondView {t,text,ok,cur,max,items?}` | `offer` `travel`；献祭成功后重发 |
| altar | 共鸣祭坛 | `AltarData {world, elements, worlds:[{id,name,text,element,have,count,unlocked}]}` | `attune`；成功后重发 |
| map | 亮着的传送石 | `{way: id}`，在地图上点另一块亮着的石头 | `way` |
| rift | 裂门、流浪裂隙 | `RiftData {world, keys, lv[5], realms[{id,name,title,desc,dur,exclusive,best}], stray?, lobby?}`；`stray`=免符钥且目的地固定 | `realm`；集结成员每秒收到一次刷新，`lobby.left` 为倒计时 |
| search | 秘境容器 | `SearchData {def, items:(ItemStack\|null\|'?')[], left, total, lock?, state}`；`'?'`=未搜出；`left/total`=当前格；`state` searching/paused/done | act `search`（开始或继续）`take` arg=下标 `takeAll` `close`；每搜出一格就向所有查看者重发。移动超过 1.4m、受击、出招都会转为 paused |

NPC 不走 open，而是 `dialog {npc, lines, quests:{id,state:new|active|ready}[], shop, id}`：new 发 `quest accept`，ready 发 `quest submit`；shop=true 时货单取 `getNpc(npc).shop.sell`，用 `shop{id}` 交易。

## 3. `interact` 的 act
未列出的 act 一律无效。「缺省」= 不带 act（按 F）。

| 目标 k（设施按 func.t） | 缺省 | 其他 act |
|---|---|---|
| node | 徒手采一下；`lock` 类只提示所需能力 | — |
| plot | 成熟则收获；否则 toast 显示长势 | `clear` 铲除作物；空的野地块则填平 |
| drop | 拾取 | — |
| chest（主世界宝箱） | 打开并直接掉出内容 | `open` 同缺省 |
| chest（秘境容器） | 搜索 | `open` `search` `take` `takeAll` `close` |
| npc | 对话 | — |
| player（倒地） | 救起 | `revive` 同缺省 |
| beast（野生） | 投喂；arg 可指定物品 id，省略自动挑最爱且最便宜的 | `pet` 需好感 ≥40 |
| beast（随行/牧场） | 抚摸 | 任意 act 相同 |
| beast（界主） | 仅提示 | — |
| raider（挑战者） | 接受切磋 | 任意 act 相同 |
| extract（`def:'way'`，传送石） | 亮着的打开地图；没亮的不理会，走近自己会亮 | — |
| extract（撤离点） | 开始 8 秒撤离；供奉类未开启时改为供奉 | `extract` `tribute` `cancel` |
| portal（流浪裂隙） | 打开 rift 界面；技能裂隙走近即传送，无需交互 | — |
| 门 door | 开关 | 任意 act 相同 |
| 床 bed | 首次设为归处；再次使用则就寝（仅夜间） | `sleep` |
| 其余设施 | 打开对应界面 | 见第 2 节 |

## 4. 实体视图 `EntView.data` 与相关字段
附身试玩中，夺宝者的 `parts` 给出部位和裂纹，`lit` 是发亮部位的 uid。家什和金瓜地上的 `hosts` 按入住先后排列，金瓜九格共用。`carried` 为搬运者的实体 id，搬运期间原坐标保留，撤掉碰撞，放下后同步新位置并清除此字段。`wet` 为生活侧附着的元素，约八秒消退，相遇反应后消耗。铜锣用 `brazier`，带 `data.gong=true`。详见 [附身规矩](ATTACH.md)。

**设施 k='bld'**：`def`=建筑 id，`hpp` 耐久，`core`=驻守灵兽 species。`data.uid` 人人都有；天然遗迹构件带 `world:true`（不可拆）；耗电设施带 `on`。

| func.t | data |
|---|---|
| door | `open` |
| bed | `owner?` 主人名 |
| sign | `text` `by?` |
| chest | `n` 已占格数 |
| station | `queue:{r 配方, n 剩余件数, left, total 单件工时, p 下单者 pid, q? 品质}[]`，`out:ItemStack[]`，`speed` 倍率（0=停工），`hot?` 炉火余温秒数。每 5 秒同步一次，其间用 `left - 经过时间*speed` 推算 |
| pillar | `sp name lv opts:WorkKind[] work r 半径 eff runes:string[]（生效灵纹名）interval parallel dbl mood extra? shield? note?`；`note`=停工原因 |
| runepillar | `sp name lv runes:string[] r` |
| ranch | `slots out:ItemStack[] beasts:{uid,sp,lv,mood,hunger,prog 0..1,by}[]` |
| trough | `feed:ItemStack[]` |
| nest | `a b` 双亲 species，`by`，`egg:{sp,left,total,shiny?}`；left=0 即可孵化 |

`EntView.hpp` 之外，建筑另有静态数据 `BuildingDef.glow`（照明半径）与 `warm:[半径, 升温]`：篝火、灶、熔炉兼作灯与暖炉，可据此加光源。

**其他实体**
- plot：`def`=作物 id（无=空地），data `{g 长势0..1, w 水分0..1, q 品质, bed?}`。按外观分档同步（长势 1/25、水分 1/5、品质 0.5 为一档），档内的细微变化不下发。
- player：`stance` 的低两位分别表示遁态和甲态。`ultOn` 含打法、格数及剑位，旁人雷印层数不并入自己的状态栏。`ult`=变身中（值为放开场一击的灵兽，领头的换了会跟着变），`ride`=骑着的灵兽 species，`rideShiny`=异色。`ride` 在上马那 0.5 秒开头就有。骑着时人的 `y` **已含** `rideOf(ride).hover`（飞与浮离地约半米），画的时候别再加。
- drop：`item n q`。node：`def hpp scale`。npc：`def`。
- chest：`def`=容器 id，`el`=封印元素（同元素幻技可击破），data `{open, sr 已搜格数}`。
- beast：`sp scale owner? boss? phase? shiny? mut?`，data `{mode, tame?, uid?, rare?, pity?, bond?}`（后三项供界面算准成功率：rare 精英，pity 臣服后已失败次数，bond 身上的结契加成；公式见 formulas.ts 的 bondOdds）；mode：wild boss follow ranch summon；`uid` 对应主人 `beasts` 分区。
- 界主臣服（可结契的 60 秒）：`faction:'neutral' team:'N' phase:3 mood:'sleep' hp:1` 且状态含 invuln。
- summon：`def`=外形 `sp? el owner look? gear?`，data `{form: totem|spirit|beast|clone|decoy…}`。
- wall：`r`=长 `h`=高 `rot el def`。platform：`r`=半径 `def`=ice/cloud/vine/light/rock。
- portal：技能裂隙 `def:'rift'` data `{rift:true, tx, ty, tz}`；流浪裂隙 `def:'stray'` data `{stray:true, realm, tier, left}`。
- extract 且 `def:'way'`：主世界的传送石，`r`=1.5，data `{id, name, state: open 亮着|locked 没亮}`。位置以实体为准：老存档里旧图那两块若被屋舍田地压着，会挪开几步。
- extract：`def`=open/timed/tribute，`r`=4，data `{name, state: open|locked|timed, note, prog 0..1}`，每秒刷新。

## 5. 其他消息
- 附身试玩用 `snap.v.attach` 同步掌心、预备、手边名单、去处和瞄准。`tour` 是步骤表中的当前步骤，`point` 为指引目标实体 id，`flying` 为即将自动放出的招。家中首次触发某种反应或获得某种产物，发 `array.a`，含 `react` 或 `item`，`steps` 按发生顺序列出参与的灵兽 `sp` 和家什 `perch`，没有参与者时为空数组。`earned` 记录已经摆出的目标物品。`site` 给出教学矿石、落脚圈或收成的位置，`inRing` 表示已经走进亮圈。
- `snap.v`（Vitals）：`forms` 为遁甲状态与时长，`follow` 为可接的招，`ultOn` 含本人的攒格和回剑预判。`practice` 只表示试玩便利功能。`cd[key]=[剩余, 基础冷却]`，basic 与 dodge 的第二项为 0；`temp` 体感温度，10~32 为舒适区。`downed` 是倒地剩余秒数，同时带 `fell` 的是坠入云海：没人能救，`downed` 走完或发 `respawn` 就在床或星门醒来。`way {name,left,total}` 是传送石的引导进度。`ult` 真气 0~100，`ultLeft` 变身剩余秒数；`thrown` 从坐骑上摔下来后还要几秒才能再骑，没有即无限制。
- `self`：只含变化的分区，按键覆盖。`loadout.slots`=已解锁槽位；`loadout.compiled` 为编译结果（技能、共鸣、羁绊、合体技）；`realm`=`RealmHud|null`，每秒至少一次。
- `self.sheet`：角色界面用的此刻面板。`stats` 同 `loadout.stats`，但状态、料理、光环一变就更新（`loadout` 只在换阵时发）；`temp` 逐条列出临时加成 `TempGain{ k:'food'|'potion'|'buff'|'aura'|'status', n, s, lock? }`，状态的 `n` 是 StatusId，`lock` 表示被定住。只续时长不重发，剩余时间看 `snap.v.buffs`。
- `self.ways {world, lit}`：所在世界亮着的传送石（poi id），全房间共享；进世界时与每次有新的点亮时下发。秘境里 `lit` 为空。
- `self.profile.kit`：五件工具的阶位（axe/pick/sickle/hoe/can → 1~3），可缺，缺即未制作。
- `self.profile.wear`：身上的装备 `{hand? head? body? feet? wrist?（物品 id） plain?}`；`profile.arms`：各阵谱记住的兵器种类，null=没记过。穿着的不在 `bag` 里。能不能穿、比身上那件差多少、逐件给了多少、刃由谁化，用 `shared/wear.ts` 的 `wearBlock` `wearables` `wearDiff` `describeWear` `wearGains` `bladeInfo`。
- 单位视图的 `gear.wear`：别人看得见的装备，同样是物品 id；开着“照捏脸的来”时只有 `hand` 与 `plain:true`。
- `RealmHud.squads` 顺序：己方、敌对玩家、夺宝者。`beasts` 与 `caught` 同序。`extracting` 仅引导期间存在。
- `realmEnd`：结算。`lost` 为遗落物，`reason` 仅失败时有。断线期间判负的，会在上线时补发一次。
- `party`：每秒一次，含自己。身处秘境且与你不同队者 `world:'realm'`、坐标为 0。 入队和换装时额外下发成员的 `look`，其余刷新沿用同一 pid 最近的外观。
- `chat`：`sys:true` 为系统行，`from` 为 `系统`、`调试` 或空串。
- `loot`：拾取提示，可能含 `id:'jade'`（灵玉，非物品）。
- `discover.kind`：reaction resonance species world combo。
- `move.why`：`correct` 拉回合法位置；`tp` 传送（同世界内）。`impulse` 见 FX.md 第 4 节。
- `saved`：预留。单机存档经宿主 `HostOut {t:'save'}` 交给前端，联机由服务器落盘。
- 联机连接被服务器关闭时看 WebSocket close reason（账号在其他地方登录 / 网络过慢 / 消息过于频繁 …）。

## 6. fx 名称全表
### sfx（`{f:'sfx', s, x, y, z}`）
| s | 时机 |
|---|---|
| pickup coin chest unlock | 拾取；买卖；主世界开箱或夺宝者翻箱；击破容器封印、新世界解锁 |
| eat drink | 进食；服药 |
| door_open door_close power_on power_off | 门；通电与断电 |
| roar victory | 界主登场或转阶段；击败界主 |
| raider_alert | 夺宝者发现目标 |
| parry | 弹反成功 |
| search reveal reveal_rare reveal_epic mimic | 开始搜索；搜出 普通 / 3 阶 / 4 阶以上；宝匣怪现形 |
| extract_start realm_shrink realm_collapse dream_tide | 开始撤离；缩圈；崩塌；海市梦潮。`dream_tide` 与缩圈/崩塌**不带坐标**，按界面音效播放 |
| ult_ready | 真气攒满，只发给本人；不带坐标，按界面音效播放 |
| blast thunder rockfall | 环境爆炸、落雷、落石。同名标签也在对应 `op nova` 的 `p.env`，之前必有 src=0 的 `tele` 预警 |

### magic（`{f:'magic', s, x, y, z, el?, n?}`）
| 类别 | s |
|---|---|
| 营造与设施 | build demolish upgrade work warm |
| 农牧 | till（n=块数）plant water harvest produce eat love hatch feed |
| 采集与开启 | gather unlock（n=规模）portal（n=规模） |
| 生命 | heal revive capture taunt |
| 秘境 | extract（n=引导秒数） |
| 战斗 | shatter rebirth devour souls decoyBurst dreamBurst cleanse reset coins absorb link burrowEnd portal（含义见 FX.md 第 2 节） |

### 其他
- 附身试玩用 `lit` 报发亮时长，`snatch` 报夺下部位，`attach` 报附上或叫回。`knock.hit` 是本轮碰到的实体 id，`n` 从 0 起表示连锁顺序，-1 为自行工作。副灵若有独立动作，晚 `ATTACH.echo` 秒再发一次，沿用同一件的 `n`。按 `ATTACH.delay` 对齐效果，家什不发 `op`。靶场的 `cast.arrows` 给出这次出手的实际箭数。
- `mark.kind`：队友标记 go enemy loot help mine；技能显现 chest lock ore exit（带 `dur`）。
- `capture.stage`：throw（n=飞行秒数）→ shake（n=第几下）→ ok 或 fail。未命中时 throw/fail 的 `id` 为 0；投喂至满好感会直接发 ok。
- `emote`：玩家表情为其 id；灵兽开心时为 `heart`。
- `morph`：换阵时每槽一次；技艺升阶时也会对该槽再发一次。
- `text`：`弹反` `斩` `返还` `最爱！` `好感 +`、`异变·…`、招式名与界主台词，直接按 `color` 飘字。
- `op nova` 带 `p.facility:true, p.work` 时是灵枢柱的运转脉冲（src=0），宜用轻量表现。
- `hitNode`、`die` 对建筑与召唤物也会发送。
