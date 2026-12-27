# 试玩脚本与工具（随改随更新）
名下：tools/play.mjs、tools/scripts/*.mjs、tools/{gallery,audiocheck}.mjs、tools/{playtime,economy,balance,fightlab,namedlab,expedition}.ts；新加 tools/sheet.py（拼图）。

## 怎么用
- `node tools/play.mjs open misc sail`：多个剧本共用一个浏览器，各自重新载入、清空存档；单个剧本的参数写冒号后，值里的逗号写分号：`named:id=nm_sunny_1,at=8;20`。
- 现在会排队（与 shot.mjs 同一把锁），占位子超过 8 分钟就在剧本之间、`await turn()` 处让一次位。
- 找按钮只认 data-f / 类名：页面里有 `__H`（click tap key quiet leave fight over all said）。`__H.said` 是最近一次对话的原样，选项里哪条是接任务、哪条是退路由它说。
- `expect(条件, '说明')` 没成立会打 `!! 没到：…`，剧本接着跑，最后退出码 2。

## 进度
- 做完：play.mjs 重写；全部剧本去掉按中文找按钮；新加 harbor、walls、panels。
- 做完：离线工具六个去掉旧用语。playtime 原先靠认中文「缺 / 钱 / 料」分辨「差钱」，英文化以后永远认不出，等于不会补料打造，已改成「钱料管够时还做不做得成」。
- 做完：audiocheck 目标响度表按新曲目重写，删 --fit（它会把线性倍数写进现在用分贝的 trim.ts）。
- 正在跑：第一批剧本 boot open cine misc sail；playtime --mode all；namedlab、expedition 全量；audiocheck tracks。

## 请求
