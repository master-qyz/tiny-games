# 音乐与音效（src/audio、dev/audio.*、tests/audio.test.ts）
做完：
- 乐器与鼓机：dsp/synth（锯齿堆叠、FM、808、共振峰人声、弹拨建模等 31 件）、dsp/drums（鼓组与立管、撞击、反向镲）、dsp/ui（拨片、磁带键、气喇叭、浮标、人声咕哝、引擎）。旧乐器全删。
- 谱面：score/regions（九海）、places（标题、家、港口、Afterparty、Freestyle、结局）、lords（8 位 Headliner）、titans（8 位 Titan）。
- music.ts：主歌 / 副歌 / 落点三段，段落在小节线上换；张力走滤波与失真；BREAK 停半拍再全奏；断线磁带停转；起鱼解决和弦。
- sfx.ts：全部 id 保留，乐音跟着当前和弦；290 个逐个量过。
- 离线试渲：`node dev/audio.cli.mjs <曲目|all> [--check] [--part=v|c|d] [--story] [--stems] [--sfx] [--wav] [--sec=36]`，wav 在 .shots/audio/。
- tests/audio.test.ts 28 条全过。
给同事的接口（追加，不改旧的）：
- `audio.bands()`：[底鼓, 军鼓/拍手, 高频, 旋律] 0..1，已对齐到耳朵听见的时刻；静音或没有曲子时按 bpm 温和脉动。主循环每帧写进 `U.uBeat`（返回同一个数组，别存引用）。
- `audio.beat()`：{bpm, phase, bar, pos}，同样对齐到耳朵，判定可直接用。
- `audio.calm(true/false)`：抛竿等口时抽掉鼓；不调也会凭 cast.windup / 开船自己进出。
- 场景新增 `'afterparty'`（雾里的夜市）。
真 Chromium 里也跑过（tools/audiocheck.mjs mem live makeup fight）：两场完整搏鱼 -16.6 / -16.8 LUFS，无削波。
没做：真机（iPad、手机）实听与耗时；人耳验收。
