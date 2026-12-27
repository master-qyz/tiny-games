# 面板·家与远航（panels/{home,home-art,pond,help,expedition,expedition-cards,expedition-map}）
随改随更新。
- 代码写完一遍、编译过：Backbeat 实景与 Juice Bar（home.ts、home-art.ts）、Aquarium（pond.ts，从 home.ts 拆出）、Freestyle 船票 / 路线图 / 三选一 / The Afterparty / 路上的事 / 歇脚 / 回放 / Stamps 邮票（expedition*.ts）。
- Records 归巡演那位同事（records.ts 已由他写好），这边不动。暂停、存档已是新样子，不动。
- 正在做：help 重写；逐张拍图改。

## 接口
- Home：`arg` = 房子 id（直接推到门口）| `'tea'`（Juice Bar 吧台）| `'build'`（焦点落在能盖的那栋）。
- Aquarium：`arg` = 鱼的 uid。Help：`arg` = 手法名。
- `home-art.ts` 的 `houseSvg(id, lv, 'day'|'gold'|'night')` 单独出一栋房子，解锁演示可用；`glassSvg(i)` 出一杯饮料。
- `expedition-cards.ts` 的 `loopArt(c, view, 宽)` 是 Loop 的圆形波形图，`boonCard / boonRow` 是大牌与横牌。
