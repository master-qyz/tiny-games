# 面板·家与远航（panels/{home,home-art,pond,help,expedition,expedition-cards,expedition-map}）
写完，拍图改过六轮。成片在 `.shots/final/ui/{home,pond,help,freestyle}-*.png`。
- Backbeat 实景与 Juice Bar（home.ts、home-art.ts）、Aquarium（pond.ts，从 home.ts 拆出）、Freestyle 船票 / 路线图 / 下竿前 / 三选一 / The Afterparty / 路上的事 / 歇脚 / 回放 / Stamps 邮票（expedition*.ts）、Help 一页（help.ts）。
- Records 归巡演那位同事（records.ts 已由他写好），这边没动。暂停、存档原本就是新样子，没动。
- 1180×820、844×390、960×540（含伪语言）、1440×900 都拍过；1440×900 只看了 home / pond / help / 路线图 / 三选一 / 事件六张。

## 还没做、没验证
- 没在真机或整局里点过，只拍了静帧；鱼游动、镜头推近、幽灵拇指只看过单帧。
- 诅咒牌（exp=curse）、换牌的两段选牌、Titan 的下竿前页没拍过。
- 960×540 伪语言的 Help 下排手法曾被页脚压住约 30px，已收紧间距，没有再看图；英文同尺寸没事。伪语言比德语还长，家的地名牌在 960×540 会互相搭边。
- 手机船票第三栏要往下滑才看见 Rod。

## 接口
- Home：`arg` = 房子 id（直接推到门口）| `'tea'`（Juice Bar 吧台）| `'build'`（焦点落在能盖的那栋）。各家的门通向哪个面板写在 home.ts 的 `DOOR`。
- Aquarium：`arg` = 鱼的 uid。Help：`arg` = 手法名（Tech），其余值忽略；主按钮开 `soundcheck` 并带上手法名，次按钮开 `settings` 的 `ctrl` 页。
- Freestyle 对外动作不变：`expedition:fight`、`expedition:home`。
- `home-art.ts` 的 `houseSvg(id, lv, 'day'|'gold'|'night')` 单独出一栋房子，解锁演示可用；`glassSvg(i)` 出一杯饮料。
- `expedition-cards.ts` 的 `loopArt(c, view, 宽)` 是 Loop 的圆形波形图，`boonCard / boonRow` 是大牌与横牌。
- 面板搭建时 `c.root` 还没挂到页面上，`c.root.closest('.is-short')` 恒为空，要问 `document.querySelector('.is-short')`。
