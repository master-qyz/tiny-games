# 战斗特效参数表（给客户端特效/音效/输入工程师）

来源：`src/sim/combat/*`。所有事件走 `SMsg {m:'fx', e: FxEvent[]}`。坐标为世界坐标（米），时间为秒，角度为弧度（rot=0 朝 +z，方向 = (sin rot, cos rot)）。
`src` 是施法者实体 id（0 = 无施法者，例如灵枢柱设施）。`el` 决定配色（`ELEMENT_INFO`），`shape` 决定外形（可能缺省，缺省时按 op 选默认外形）。

## 1. `{f:'op'}`：每个 SkillOp 执行时广播一次
通用字段：`op src x y z rot el shape? id? p`。`id` 用于后续更新/结束同一个特效。

| op | 位置含义 | p | 生命周期 |
|---|---|---|---|
| melee | 施法者脚下（或触发点） | `reach` 半径 `angle` 扇角 `i` 第几段(0 起) `hits` 总段数 | 瞬时，每段各发一次 |
| proj（带 id） | 出手点 | `vx vy vz` 初速度 `speed` `dist` 剩余射程 `radius` `gravity?` m/s²（只作用于 vy） `homing?` rad/s `target?` 追踪实体 id `boomerang?` `grow?` 每米放大比例(上限 4 倍) `hug?` 平射弹离地高度 `pattern?`(fan/ring/rain/burst) `n` 本次总枚数；重定向时另有 `redir:true` `back?` `hold?` | 直到同 id 的 `projEnd` |
| beam（带 id） | 起点（胸口高度，离地不超过 1.6m；巨兽可视觉上从口部画到该点） | `length width dur tick follow? pitch` 俯仰 | dur 秒；`follow` 时起点与朝向跟随 src 实体 |
| nova | 圆心 | `radius` `heal?` 含治疗/护盾/增益 | 瞬时 |
| zone（带 id） | 圆心 | `radius dur tick` `follow?` 跟随 src `drift?` 沿 rot 方向的速度 `pull?` 向心牵引 `heal?` | dur 秒，或提前收到 `end` |
| orbit（带 id） | 施法者 | `count radius dur speed` 角速度(可为负=反转) | dur 秒，跟随 src；或 `end` |
| trap（带 id） | 陷阱位置 | `radius` 触发半径 `arm` 激活延迟 `dur` | dur 秒；被触发时提前收到 `end` |
| dash | 起点 | `dist time width` `trail?` 拖尾半径 | time 秒（残影/冲刺线） |
| blink | 起点 | `dist x2 y2 z2` 终点 | 瞬时（起点消散、终点显现） |
| launch | 施法者 | `up` 高度 `forward? glide? radius?` 带飞半径 | 瞬时上升气流 |
| buff | 施法者 | `radius`(0=仅自身) `dur who name?` | 瞬时光环；增益本身看 Vitals.buffs / EntView.st |
| chain | 起点 | `n` 点数 `pts:"x,y,z;x,y,z;…"` 依次经过的点（首点为起点；同一点可重复=回弹） | 瞬时折线 |
| summon（id=实体 id） | 召唤点 | `kind`(totem/spirit/beast/clone) `dur ent reach species?` | 之后由实体视图负责；这里只放登场特效 |
| wall（id=实体 id） | 墙中心 | `length height dur ent` | 实体 k='wall' 负责常驻外形；消失时另有 `end` + magic `shatter` |
| platform（id=实体 id） | 平台中心 | `kind`(ice/cloud/vine/light/rock) `radius dur ent` | 同上，实体 k='platform' |
| special | 作用点 | `id`(SpecialId) `radius dur power count? arg?` | 见第 3 节 |

**投射物外推**：每帧 `pos += v*dt`；有 `gravity` 时 `vy -= gravity*dt`；有 `homing` 且 `target` 存在时，把水平方向以 `homing` rad/s 转向目标身体中部（俯仰立即跟随）。平射弹贴地时保持离地约 0.4m 滑行；带 `hug` 的平射弹(环形弹等)遇下坡会沿地形降低，保持 `y ≤ 地面 + hug`（每前进 1m 最多下降 1.2m）。收到同 id 的 `op:'proj'` 且 `p.redir` 时，用新位置与新速度覆盖（弹射、折返）；`back` 表示正飞回施法者（追踪 src 实体直到 `projEnd`）；`hold` 表示原地冻结 hold 秒（时停）后继续。`pattern:'rain'` 是从高空落下的弹体，落地即 `projEnd{hit:true}`，爆炸半径 = `radius + 0.8`。
兜底：弹体最长存活 10 秒，超时可自行移除。

## 2. 其他战斗事件
- `projEnd {id,x,y,z,hit}`：hit=true 命中/落地，false=射程耗尽。
- `end {id}`：zone / orbit / beam / trap / wall 提前结束。
- `cast {src,key,anim,dur,name?,i?}`：出招动作。`key:'attack'` 为普攻，`i` 为连段序号，`dur` 为整段时长；其余 key 的 `dur` 是前摇时长（0 也要播动作），`name` 为招式名（可做招式名飘字）；普攻带 `name` 说明挥的是工具，值为工具物品 id。
- `dmg {id,n,crit?,el?,heal?,src?}`：同一 tick 内对同一目标的同元素伤害已合并。`n=0` 表示未命中或免疫（显示「闪避/免疫」）；`heal:true` 为治疗。`el` 缺省为无属性（流血、坠落）。
- `reaction {r,x,y,z,radius}`（每名玩家最多 8 次/秒、全场每 tick 最多 8 次）：反应 id，配色取 `getReaction(r).color`，建议飘 `name`。反应自身的爆炸/领域会以 `op` 事件另外广播，这里只需一圈闪光与文字。
- `ult {src,sp,at?}`：变身开始（sp=领头灵兽）/结束（null）。人不变形，做一套约 1.25 秒的动作，时刻见 `docs/MORPH.md` 第 3 节与 `constants.ts` 的 `RISE`；`at` 是从时间轴哪一秒接起（空中按下为 0.28），缺省从头。画面、声音、镜头收到它就各自照时间轴走，不再等别的事件；开场一击的 op 约 0.85 秒后到。特效在 `fx/surge.ts`：各元素统一用细长菱形光晶、光弧、光浪与往上走的光丝，颜色取 `gear/shells.ts` 的 `beamOf(领头灵兽)`，与灵甲的外发光同色，人的剪影始终露着；低画质减量，步骤不少。脚下光环从触地起画，收势之前不套无敌的金罩。同时还有一条 `cast {key:'ult'}`，只给旁人飘招式名，不带动作。声音分 `ult:` `ultopen:` `ultland:` 三下，对着蓄力、展开、触地。
- 木属性配 `blade` 造型的（青叶狐一系）走 `elems.ts` 的 `WOODBLADE`：落细碎光晶，不飘叶子。
- 上下马没有单独的事件：看 `EntView.ride` 的有无。骑乘的尾迹、水花、扬尘也在 `fx/surge.ts` 的 `drawRide`。
- `die {id}`：召唤物消散（灵兽死亡由 AI 系统发同名事件）。
- `text`：`弹反`、`斩`（斩杀）、`返还`（返还冷却与灵力）。`sfx`：`parry`。
- `magic {s,el?,n?}`（战斗引擎发出）：

| s | 含义 |
|---|---|
| shatter | 冻结被击碎 / 召唤墙崩碎（n=墙长） |
| rebirth | 涅槃重生 |
| devour | 吞噬成功（n=饱腹层数） |
| souls | 收魂（n=魂火数量，从四周飞向该点） |
| decoyBurst | 幻象破灭 |
| dreamBurst | 梦醒，累积伤害爆发 |
| cleanse | 净化（n=移除的减益数） |
| reset | 冷却重置（n=重置个数） |
| coins | 灵玉返还 |
| absorb | 吸收弹体（n=数量） |
| link | 灵链连接（n=人数） |
| burrowEnd | 破土而出 |
| portal | 裂隙传送落点 |

## 3. special 各 id 的表现要点
rewind 时钟倒转并残影回退（玩家位置由 impulse blink 下发）· mimic 镜面闪烁，随后依次出现邻位技能 · devour 张口虚影 · rebirth 身披凤焰（状态 rebirth 期间常驻）· parry 架势圈（dur 内）· decoy 幻象为 k='summon' 实体、外形取 look/gear · timestop 灰阶圆域 radius，dur 秒 · bubble 目标状态 float 期间包裹气泡 · magnet 磁力线向心 · soulreap 魂火汇聚 · overclock 齿轮光环 · dream 粉紫雾气，目标状态 sleep · portal 两个 k='portal' def='rift' 实体，data.tx/ty/tz 为另一端 · cleanse 白光涟漪 · reset 指针回拨 · taunt 红色音波 · scan 扩散扫描环 radius（宝藏位置由服务 reveal 下发）· sow 撒种 · revive 光柱 · sprout 嫩芽 · weather 天象更替 · capture 契印环 · coinrain 见其 proj(rain, shape=coin) · burrow 状态 invuln+stealth 且 Vitals.buffs 含「遁地」时隐去模型、显示土丘 · swap 两点互换（blink）· absorb 护罩 radius · link 队友间光链，dur 秒。

## 4. 自身位移：`SMsg {m:'impulse', kind, x,y,z, time, glide?, hop?}`
服务器同时在自己的副本里推进位移；客户端收到后按同样曲线移动本地角色并继续上报 move。
- `dash`：在 `time` 秒内匀速走完位移向量 (x,z)，途中贴地、遇墙停止。**闪避也由它下发**（5m / 0.28s），按 Shift 后只需发 `dodge` 命令并播放动作，不要自行位移。
- `blink`：立刻平移 (x,y,z)。
- `launch`：设置速度 (x,y,z)，y 为起跳初速，重力 22（世界另有 gravity 系数）；空中水平速度保持 x,z。`glide` 秒内可滑翔（同时有状态 feather）。
- `knock`：`time` 秒内被推开 (x,z)。
- 岛缘：四样位移两边都用 `shared/physics.ts` 的 `ashore` 收在岸上，谁也不会被推下岛。`hop`＝位移技能够得着对岸，允许越过中间的缺口；带 `glide` 的不拦。

## 5. 输入与手感约定
- `attack`：按住左键时每帧或每 0.1s 发送均可，服务器按连段时长限频；剩余冷却 <0.2s 时自动预输入。`cast` 同理有 0.35s 预输入，出招期间不会被普攻顶掉。前摇中可移动；闪避可取消前摇并退还灵力；被硬控打断则退还灵力并进入 35% 冷却。
- `aim`：x,y,z = 准星射线与地形/目标的交点，`target` = 准星锁定的实体 id（可空）。服务器会对准星 1.8m 内的敌人做轻微吸附。目标超过技能 range 时落点取最大距离处。
- 体力：闪避 20 点，0.45s 冷却，0.32s 无敌。停止消耗 0.8s 后每秒恢复 24。
- `Vitals.cd[key] = [剩余, 总]`；超频状态下剩余时间流速更快，直接按服务器值显示即可。
- 变身期间 `EntView.ult`/`Vitals.ultLeft` 有值；数值与招式的规则见 `docs/MORPH.md` 第 3 节。
- **灵甲显隐**（`render/entities.ts` → `HumanModel.reveal/hold/setMorph`）：平时甲、遁、器三位不画也不占绘制。收到 `cast` 就让那一位约 0.15 秒凝成，动作放完再留 1.2 秒散去；刚换上灵兽的那一位也亮相约两秒再收，让人看清换了什么；普攻照亮兵位（空手则是拳套），合击四位一齐现。`EntView.shield` 在时甲一直留着；`buff`、`orbit` 跟着 `p.dur` 留住放它的那一位（至多 20 秒）。

## 6. 状态的常驻表现（EntView.st）
burn 火苗 · poison 绿泡 · bleed 血滴 · shock 电弧 · slow 蓝足印 · root 藤蔓缠足 · stun 星星 · frozen 冰块包裹（停止动画）· sleep Zzz · blind 墨斑 · fear 惊叹 · charm 爱心 · float 离地 1.8m 气泡 · mark 破绽准星 · armorBreak 裂甲 · weaken 灰罩 · silence 封字 · haste 风痕 · regen 绿光 · might 红光 · fortify 石肤 · focus 蓝眼 · stealth 半透明（敌方看不见，队友半透明）· lucky 金星 · invuln 金边 · reflect 棱镜壳 · rebirth 凤羽 · overclock 齿轮 · farsight 鹰眼 · timestop 灰阶静止。`EntView.au` 为当前附着元素，建议在血条旁画小图标，提示可触发的反应。

## 绘制预算（改特效前先看）
混战掉帧的主因是**过绘制**：大片半透明层层叠加，每个像素重复上色十几遍。规则都在 `src/client/render/fx/`：
- **预算** `budget.ts` + `kit.ts` 的 `CFG`：贴花、体积壳、粒子各有占屏总额（屏高²），按「自己刚放的 → 自己的 → 敌方 → 队友」分配，分不到的淡出停画。`hard` 的（预警圆/扇/线、敌方区域地面、弹体、光束、环绕物、陷阱、捕捉法阵）不参与，永远画全——新增会伤人的东西记得置 `hard`。
- **只画看得见的那一块**：冲击环走 `Rings`（只有一圈带子）；粒子与精灵按贴图裁成八边形；贴花网格按圆/扇裁；球、罩、柱只画一面，由着色器补上另一面的亮度；透明度为 0 的在顶点阶段丢弃。
- **片元便宜**：雾、调色板、让路淡出在顶点里算好用 `flat`/`varying` 传下来；只有条带和实体造型（跨度大）逐像素算。
- **负载调节** `Governor`：打斗中低于 45 帧先收紧特效预算（两秒内到底），仍不够才轮到动态分辨率；自动化浏览器里不启用。
- **开打不许现编译、现捏**：造型几何与常用字在落幕时备好（`Kit.prime`）；灵兽、人物、灵装、掉落物的材质各留一份常驻（`render/warm.ts`），否则最后一只被打倒时程序被释放，下一只出现又要编译。新增一类角色材质时加到那里。
- **灵体不叠层**：灵体材质先写一遍深度再画最前一层（`gear/ghost.ts`），怎么重叠每个像素至多上色一次；外发光三档都有，走 `render/glow.ts`（见 `docs/CLIENT.md`）；没排上座的人用几何外晕代替，只在 `soulFx.rich`（中高画质）下画，绕身流光与飞行尾带低画质也省掉。
- **飘字图集**按格增量上传，不要整张 `needsUpdate`。

量：`E2E_QUALITY=low node tests/e2e/perf.mjs fx`（过绘制、战斗中新编译的着色器、上传量、每帧脚本 CPU、长卡，超预算即失败）；规则的单测在 `tests/fx.test.ts`；陈列页 `dev/fx.html?man=1` 里 `lab.stress()` 是同一套八怪围攻，配 `tests/e2e/fxmeter.mjs` 的 `__fxm.fill/cost/gpu` 可看每类特效各占多少。
