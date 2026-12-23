# NPC 与世界/任务/科技引用表（经济与进程内容方维护）

`WorldDef.npcs` 请按下表引用；定义在 `src/shared/data/quests.ts` 的 `NPCS`。

| world | npc ids | 建议位置 |
|---|---|---|
| verdant | `npc_qingxuan` 引路师尊·青玄 | 出生点旁（主线起点，务必紧邻 spawn） |
| verdant | `npc_wantong` 行商·沈万通 | 出生点附近的路旁 |
| verdant | `npc_ouye` 铸师·欧冶青 | 出生点附近 / 矿脉边 |
| verdant | `npc_jiangsou` 渔翁·江叟 | **湖边**（「渔火故人」任务链发布者） |
| ember | `npc_saya` 驼铃商·赛雅；`npc_wuxiang` 秘境掮客·无相客 | 星门旁；裂隙遗迹旁 |
| frost | `npc_xuelan` 守灯人·雪岚 | 星门旁 |
| tide | `npc_haitang` 采珠女·海棠 | 星门旁的滩头 |
| sky | `npc_yunya` 御风匠·云崖 | 星门所在浮岛 |
| shade | `npc_mengqi` 茶棚主·孟七娘；`npc_dushu` 摆渡人·渡叔 | 星门旁；冥河边 |
| gear | `npc_yanqi` 末代偃师·偃七；`npc_xiaochi` 自醒傀儡·小齿 | 星门旁 |
| primal | `npc_taixu` 守界人·太虚 | 星门旁 |

速查：
```
verdant -> ['npc_qingxuan','npc_wantong','npc_ouye','npc_jiangsou']
ember   -> ['npc_saya','npc_wuxiang']
frost   -> ['npc_xuelan']
tide    -> ['npc_haitang']
sky     -> ['npc_yunya']
shade   -> ['npc_mengqi','npc_dushu']
gear    -> ['npc_yanqi','npc_xiaochi']
primal  -> ['npc_taixu']
```

## 世界解锁引用
- 霜穹界：科技 `tech_starfrost`「星轨校准·霜」
- 机巧界：献祭 `mechcore` ×1 + 科技 `tech_gearboot`「天工重启」
- 沧溟界：任务 `q_tide3`（链 `q_tide1` → `q_tide2` → `q_tide3`，「渔火故人」）
- 秘境保险格：科技 `tech_safe1` ~ `tech_safe4`，每研究一项 +1 格

## NPC 外观 look（供客户端）
- `hue`：0~360，发/饰品色相
- `hat`：`none` | `bun` 道髻 | `straw` 斗笠 | `turban` 头巾 | `hood` 兜帽 | `fur` 毛帽 | `flower` 簪花 | `gear` 齿轮冠 | `crown` 玉冠 | `mask` 面具
- `robe`：主袍颜色 `#rrggbb`
